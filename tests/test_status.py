"""The Status tab's core: the server table from the status page, tags, change alerts, the boards, the rpc methods."""
import tempfile
import threading
import unittest

from shugotracker import status as st


def cell(text, plain=None, badges=(), width=None):
    return {"text": text, "plain": list(plain if plain is not None else [text]), "badges": list(badges), "width": width}


RAW = {"ok": True, "headers": ["Server", "Status", "Faction", "Region", "Population", "Queue"], "rows": [
    [cell("Siel"), cell("Online"), cell("Elyos"), cell("NA East"), cell("", [], width=62.5), cell("0")],
    [cell("Israphel EA Character creation blocked", ["Israphel", "Character creation blocked"], ["Advanced Access"]),
     cell("Online"), cell("Asmodian"), cell("NA East"), cell("", [], width=97), cell("1,204")],
    [cell("Nezekan New server, first seen 58 days ago", ["Nezekan", "New server, first seen 58 days ago"]),
     cell("Maintenance"), cell("Elyos"), cell("Europe"), cell("-"), cell("")],
    [cell("Zikel"), cell("Offline"), cell("Asmodian"), cell("NA West"), cell("-"), cell("")],
]}


class Parsing(unittest.TestCase):
    def test_table(self):
        s = st.normalize(RAW)
        self.assertEqual([x["state"] for x in s], ["up", "up", "maintenance", "down"])
        isr = s[1]
        self.assertEqual(isr["id"], "nae|asmodian|israphel")
        self.assertEqual([t["label"] for t in isr["tags"]], ["EA", "Creation Restricted"])
        self.assertIsNone(isr["note"])
        self.assertEqual((isr["population"], isr["queue"]), (97, 1204))
        self.assertEqual([t["label"] for t in s[2]["tags"]], ["New"])
        self.assertEqual(s[0]["population"], 62.5)
        self.assertEqual(st.summary(s), {"total": 4, "up": 2, "down": 1, "maintenance": 1, "unknown": 0, "all_up": False})

    def test_bad_pages(self):
        with self.assertRaises(ValueError):
            st.normalize({"ok": False, "challenge": True})
        with self.assertRaises(ValueError):
            st.normalize({"ok": True, "headers": ["Name"], "rows": []})

    def test_classify(self):
        self.assertEqual([st.classify(x) for x in ("Online", "Busy", "Under Maintenance", "Offline", "???")],
                         ["up", "up", "maintenance", "down", "unknown"])

    def test_tags(self):
        self.assertEqual(st.to_tags([], ["Something else"]), ([], "Something else"))


class Alerts(unittest.TestCase):
    def setUp(self):
        self.base = st.normalize(RAW)
        self.all_up = [{**s, "state": "up"} for s in self.base]

    def test_watched_only(self):
        a = st.build_alerts(self.base, self.all_up, {"eu|elyos|nezekan"}, False)
        self.assertEqual([x["title"] for x in a], ["Nezekan Is Up"])

    def test_going_down(self):
        down = [{**s, "state": "down"} if s["name"] == "Siel" else s for s in self.all_up]
        self.assertEqual([x["title"] for x in st.build_alerts(self.all_up, down, set(), True)], ["Servers Going Down"])
        self.assertEqual(st.build_alerts(self.all_up, down, set(), False), [])

    def test_first_snapshot_is_quiet(self):
        self.assertEqual(st.build_alerts([], self.all_up, {s["id"] for s in self.all_up}, True), [])

    def test_many_collapse(self):
        many = [{**self.all_up[0], "id": f"x{i}", "name": f"S{i}"} for i in range(6)]
        a = st.build_alerts(many, [{**x, "state": "maintenance"} for x in many], {x["id"] for x in many}, False)
        self.assertEqual([x["title"] for x in a], ["6 Servers Changed"])


class FakeResp:
    def __init__(self, data):
        self.data = data

    def raise_for_status(self):
        pass

    def json(self):
        return self.data


class FakeSession:
    def __init__(self):
        self.boards = {"notice_en": [{"id": "aaaa1111", "title": "[Notice] Maintenance", "timestamps": {"postedAt": "2026-12-01T00:00:00Z"}}],
                       "update_en": [{"id": "bbbb2222", "title": "Patch Notes Dec 2", "timestamps": {"postedAt": "2026-12-02T00:00:00Z"}}]}
        self.urls = []

    def get(self, url, timeout=0, headers=None):
        self.urls.append(url)
        board = "notice_en" if "/notice_en/" in url else "update_en"
        if "/article/search/" in url:
            return FakeResp({"contentList": self.boards[board]})
        return FakeResp({"article": {"contentMeta": {"title": "Patch Notes Dec 2", "timestamps": {"postedAt": "x"}},
                                     "content": {"content": "<h1>Hi</h1>"}}})


class FakeCore:
    def __init__(self, demo=False):
        self.data = tempfile.mkdtemp()
        self.demo, self.cfg, self.events, self.logs = demo, {}, [], []
        self.log = self.logs.append
        self._stop = threading.Event()
        self.api = type("A", (), {"session": FakeSession()})()

    def emit(self, event, data):
        self.events.append((event, data))

    def set_config(self, k, v):
        self.cfg[k] = v


class StatusFlow(unittest.TestCase):
    def test_host_round_trip_and_alerts(self):
        core = FakeCore()
        s = st.attach(core)
        s._ask_host()
        self.assertEqual(core.events[-1][0], "status.fetch")
        self.assertIn("querySelectorAll('table')", core.events[-1][1]["js"])
        core.rpc_status_table(raw=RAW, ms=1200)
        self.assertEqual(len(s.servers), 4)
        self.assertFalse(s.checking)
        core.rpc_status_watch(id="eu|elyos|nezekan", on=True)
        up = {**RAW, "rows": [r if r[0]["plain"][0] != "Nezekan" else [r[0], cell("Online"), *r[2:]] for r in RAW["rows"]]}
        core.events.clear()
        core.rpc_status_table(raw=up)
        self.assertIn(("status.alert", {"title": "Nezekan Is Up", "body": "Nezekan (Europe · Elyos) — was maintenance", "kind": "up"}), core.events)
        self.assertEqual(core.events[-1][0], "status")
        # a broken answer keeps the last good list and says why
        core.rpc_status_table(error="Blocked by Cloudflare")
        self.assertEqual((len(s.servers), s.error), (4, "Blocked by Cloudflare"))
        # saved, and read back by the next start
        self.assertEqual(len(st.Status(core).servers), 4)

    def test_boards(self):
        core = FakeCore()
        s = st.attach(core)
        s._check_notes()
        self.assertEqual(s.state()["notes"]["notice_en"][0]["title"], "Maintenance")
        self.assertEqual(core.cfg["status_seen"], {"notice_en": "aaaa1111", "update_en": "bbbb2222"})   # first look: all read
        self.assertFalse([e for e in core.events if e[0] == "status.alert"])
        core.api.session.boards["update_en"].insert(0, {"id": "cccc3333", "title": "Patch Notes Dec 9", "timestamps": {}})
        core.cfg["status_notify_patch"] = True
        s._check_notes()
        alerts = [d for e, d in core.events if e == "status.alert"]
        self.assertEqual(alerts, [{"title": "New Patch Note", "body": "Patch Notes Dec 9", "kind": "up", "open": {"board": "update_en", "id": "cccc3333"}}])
        got = []
        core.rpc_status_article(board="update_en", id="cccc3333", answer=lambda r=None, error=None: got.append(r or error))
        for _ in range(50):
            if got:
                break
            threading.Event().wait(0.05)
        self.assertEqual(got[0]["html"], "<h1>Hi</h1>")
        self.assertEqual(core.rpc_status_seen(board="update_en", id="cccc3333")["update_en"], "cccc3333")

    def test_demo_has_data(self):
        s = st.attach(FakeCore(demo=True))
        self.assertGreater(len(s.servers), 50)
        self.assertTrue(s.state()["notes"]["update_en"])


class InCore(unittest.TestCase):
    def test_rpc_through_core(self):
        from shugotracker.core import Core
        out = []
        core = Core(tempfile.mkdtemp(), out.append, demo=True)
        try:
            replies = []
            core.handle({"id": 1, "method": "status.state", "params": {}}, replies.append)
            self.assertGreater(len(replies[0]["result"]["servers"]), 50)
            core.handle({"id": 2, "method": "status.watch", "params": {"id": "nae|elyos|siel", "on": True}}, replies.append)
            self.assertEqual(replies[1]["result"], ["nae|elyos|siel"])
        finally:
            core.close()


if __name__ == "__main__":
    unittest.main()
