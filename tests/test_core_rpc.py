"""
The core's contract with the window: every request the window sends (core.py rpc_*), against a demo core (no
network, no game). If a method's name, its parameters or the shape of its answer changes, a test here fails.
"""
import tempfile
import threading
import time
import unittest

from shugotracker.core import Core

RPCS = {"init", "config_set", "usage_count", "usage_time", "usage_state", "search", "search_more", "cards_want",
        "card_refresh", "favorites_toggle", "favorites_move", "my_set", "my_switch", "my_delete", "my_character",
        "profile_open", "item_detail", "board", "skill", "alt", "nearby_enable", "demo_teleport", "nearby_clear",
        "pvp_list", "pvp_feed", "pvp_clear", "pvp_detail", "recent_max", "find_mine", "servers"}


def wait_for(cond, timeout=15.0):
    end = time.time() + timeout
    while time.time() < end:
        v = cond()
        if v:
            return v
        time.sleep(0.05)
    return None


class CoreRpcTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)   # (Windows: the core's log may still be open)
        self.events: list[dict] = []
        self.core = Core(self.tmp.name, self.events.append, demo=True)

    def tearDown(self):
        self.core.close()
        self.tmp.cleanup()

    def call(self, method, **params):
        """One request as the window sends it; the answer, or the error raised as AssertionError."""
        out, done = {}, threading.Event()
        self.core.handle({"id": 1, "method": method, "params": params}, lambda m: (out.update(m), done.set()))
        self.assertTrue(done.wait(20), f"{method}: no answer")
        if out.get("error"):
            raise AssertionError(f"{method}: {out['error']}")
        return out["result"]

    def of(self, event):
        return [e["data"] for e in self.events if e.get("event") == event]

    def search(self, name="Luna"):
        gen = self.call("search", keyword=name)
        pages = wait_for(lambda: len([p for p in self.of("search") if p["gen"] == gen]) >= 5 and self.of("search"))
        self.assertTrue(pages, "search pages arrive")
        return gen, next(c for p in pages for c in p["chars"])

    # ───── the list of methods itself ─────
    def test_every_method_the_window_uses_exists_and_nothing_untested_was_added(self):
        have = {n[4:] for n in dir(Core) if n.startswith("rpc_")}
        self.assertEqual(have, RPCS, "a new rpc_ method needs a test here (and RPCS updated)")

    def test_unknown_method_and_bad_parameters_answer_with_an_error(self):
        for msg in ({"id": 1, "method": "nope"}, {"id": 2, "method": "search", "params": {}},
                    {"id": 3, "method": "profile.open", "params": {"key": "missing"}}):
            got = []
            self.core.handle(msg, got.append)
            self.assertEqual(got[0]["id"], msg["id"])
            self.assertIn("error", got[0])

    # ───── start-up, settings, usage ─────
    def test_init(self):
        r = self.call("init")
        self.assertEqual(set(r), {"version", "demo", "config", "regions", "favorites", "my", "nearby", "game"})
        self.assertTrue(r["demo"])
        self.assertEqual(set(r["regions"]), {"nae", "naw", "eu", "la", "as"})
        self.assertEqual(set(r["nearby"]) >= {"enabled", "state", "rows", "recent"}, True)

    def test_config_set_is_kept(self):
        self.assertTrue(self.call("config.set", key="clock", value="LT"))
        self.assertEqual(self.call("init")["config"]["clock"], "LT")

    def test_usage_calls_are_accepted(self):
        self.assertTrue(self.call("usage.count", name="tab_pvp"))
        self.assertTrue(self.call("usage.time", name="screen_list", ms=1500))
        self.assertTrue(self.call("usage.state", screen="list", scale=1.25))

    # ───── search and cards ─────
    def test_search_pages_cover_every_region_and_stale_searches_are_dropped(self):
        gen, ch = self.search()
        pages = [p for p in self.of("search") if p["gen"] == gen]
        self.assertEqual({p["region"] for p in pages}, {"nae", "naw", "eu", "la", "as"})
        self.assertTrue(all(set(p) == {"gen", "region", "page", "total", "error", "chars"} for p in pages))
        self.assertIn("luna", ch["name"].lower())
        newer = self.call("search", keyword="Ari")
        n = len(self.of("search"))
        self.assertTrue(self.call("search_more", gen=gen, keyword="Luna", region="la", page=2))
        time.sleep(1)
        self.assertFalse([p for p in self.of("search")[n:] if p["gen"] == gen], "an older search's pages are dropped")
        self.assertGreater(newer, gen)

    def test_cards_want_and_refresh_send_cards(self):
        _gen, ch = self.search()
        self.assertTrue(self.call("cards.want", keys=[ch["key"], "not-a-key"]))
        self.assertTrue(wait_for(lambda: any(c["key"] == ch["key"] for c in self.of("card"))))
        n = len(self.of("card"))
        self.assertTrue(self.call("card.refresh", key=ch["key"]))
        self.assertTrue(wait_for(lambda: len(self.of("card")) > n))

    # ───── favorites and your characters ─────
    def test_favorites_toggle_and_move(self):
        _gen, ch = self.search()
        keys = [c["key"] for p in self.of("search") for c in p["chars"]][:3]
        for k in keys:
            self.assertTrue(self.call("favorites.toggle", key=k)["on"])
        moved = self.call("favorites.move", key=keys[2], index=0)
        self.assertEqual(moved[0]["key"], keys[2])
        off = self.call("favorites.toggle", key=keys[2])
        self.assertFalse(off["on"])
        self.assertNotIn(keys[2], [f["key"] for f in off["favorites"]])

    def test_my_characters_set_switch_delete(self):
        _gen, ch = self.search()
        other = [c for p in self.of("search") for c in p["chars"]][1]
        self.assertIsNone(self.call("my.character"))
        st = self.call("my.set", key=ch["key"], slot=0)
        self.assertEqual(st["active"], 0)
        self.assertEqual(self.call("my.character")["key"], ch["key"])
        self.call("my.set", key=other["key"], slot=1)
        self.assertEqual(self.call("my.switch", slot=1)["active"], 1)
        self.assertEqual(self.call("my.character")["key"], other["key"])
        st = self.call("my.delete", slot=1)
        self.assertIsNone(st["slots"][1])
        self.assertEqual(self.call("find_mine", name="", server_id=1001), [])

    # ───── profiles ─────
    def test_profile_gear_item_board_and_skill(self):
        _gen, ch = self.search()
        self.assertTrue(self.call("profile.open", key=ch["key"]))
        prof = wait_for(lambda: next((p for p in self.of("profile") if p["key"] == ch["key"] and p["profile"]
                                      and p["profile"].get("gear")), None))
        self.assertTrue(prof, "a profile with gear arrives")
        self.assertIsNone(prof["error"])
        item = next(iter(prof["profile"]["gear"].values()))
        self.assertIsNotNone(self.call("item.detail", key=ch["key"], item=item))
        b = prof["profile"]["boards"][0]
        self.call("board", key=ch["key"], board_id=b["board_id"], opened=b["opened"])
        s = prof["profile"]["skills"][0]
        self.call("skill", skill_id=s["skill_id"], level=s["level"], name=s["name"])
        self.assertTrue(self.call("profile.open", key=ch["key"], force=True))
        self.call("alt")                                          # None off Windows, a bool on it

    # ───── Nearby ─────
    def test_nearby_on_lists_players_clear_recent_and_off(self):
        st = self.call("nearby.enable", on=True)
        self.assertEqual((st["enabled"], st["state"]), (True, "capturing"))
        rows = wait_for(lambda: next((d["rows"] for d in reversed(self.of("nearby")) if d["rows"]), None))
        self.assertTrue(rows, "demo players appear")
        self.assertTrue(all({"char", "side"} <= set(r) for r in rows))
        self.assertTrue(self.call("demo.teleport"))
        self.assertTrue(self.call("recent.max", n=25))
        self.assertEqual(self.call("init")["config"]["recent_max"], 25)
        self.assertTrue(self.call("nearby.clear", which="nearby"))
        self.assertTrue(self.call("nearby.clear", which="recent"))
        self.assertTrue(wait_for(lambda: self.of("nearby")[-1]["recent"] == []))
        st = self.call("nearby.enable", on=False)
        self.assertFalse(st["enabled"])

    # ───── PVP log ─────
    def test_pvp_list_feed_detail_and_clear(self):
        summary = self.call("pvp.list")
        self.assertEqual(set(summary), {"foes", "totals"})
        self.assertTrue(summary["foes"], "demo fights are seeded")
        feed = self.call("pvp.feed", limit=5)
        self.assertLessEqual(len(feed.get("fights") or feed.get("items") or []), 5)
        foe = summary["foes"][0]
        d = self.call("pvp.detail", id=foe["id"])
        self.assertIn("foe", d)
        self.assertGreater(self.call("pvp.clear"), 0)
        self.assertEqual(self.call("pvp.list")["foes"], [])
        self.assertTrue(any("cleared" in p for p in self.of("pvp")))

    def test_servers(self):
        s = self.call("servers")
        self.assertTrue(all(k.isdigit() and isinstance(v, str) for k, v in s.items()))
        self.assertGreater(len(s), 10)


if __name__ == "__main__":
    unittest.main()
