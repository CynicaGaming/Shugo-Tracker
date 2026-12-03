"""Server status and the official Announcements / Patch Notes boards (the Status tab), on desktop and Android.

Servers: NCSOFT publishes no status endpoint, so the community page aion2.gaming.tools/server-status is read. It
sits behind Cloudflare, which a plain request can't pass, so the app's host loads it in a real browser engine and
reads the table out of the page: Electron's main process on the desktop (desktop/main.js), a hidden WebView on
Android (MainActivity.kt). The core asks with the "status.fetch" event and gets the raw table back through
rpc_status_table, then does everything else here: parsing, tags in the game's words, change alerts.

Boards: NCSOFT's community API (no sign-in): update_en is Patch Notes, notice_en is Announcements.

Alerts go out as the "status.alert" event: the host shows a system notification and the window plays your alert sound.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
from typing import Any

SOURCE_URL = "https://aion2.gaming.tools/server-status"
BOARD_API = "https://api-global-community.plaync.com/aion2_global"
BOARD_WEB = "https://aion2.plaync.com/en-us"
BOARDS = {"notice_en": ("Announcements", "notice"), "update_en": ("Patch Notes", "update")}

INTERVAL_S = 120              # servers: every 2 minutes
NOTES_EVERY_S = 600           # boards: every 10 minutes
HOST_TIMEOUT_S = 75           # the host's page load (Cloudflare can take a few seconds)

REGION_CODES = {
    "na east": "nae", "na-east": "nae", "north america east": "nae",
    "na west": "naw", "na-west": "naw", "north america west": "naw",
    "europe": "eu", "eu": "eu",
    "south america": "la", "latin america": "la", "sa": "la", "la": "la",
    "asia": "as", "as": "as",
}
REGION_NAMES = {"nae": "NA East", "naw": "NA West", "eu": "Europe", "la": "Latin America", "as": "Asia"}
WAS = {"up": "online", "down": "offline", "maintenance": "in maintenance", "unknown": "unknown"}
STATE_TEXT = {"up": "Is Online", "down": "Is Offline", "maintenance": "Is In Maintenance", "unknown": "Status Unknown"}

# The JavaScript the host runs inside the status page: the server table as plain data. (The hosts read it from
# here, through rpc_status_init, so there is one copy.)
EXTRACT_JS = r"""(() => {
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  for (const table of document.querySelectorAll('table')) {
    let hc = Array.from(table.querySelectorAll('thead th'));
    if (!hc.length) { const f = table.querySelector('tr'); hc = f ? Array.from(f.querySelectorAll('th')) : []; }
    const headers = hc.map((th) => clean(th.textContent));
    const lower = headers.map((x) => x.toLowerCase());
    if (!lower.includes('server') || !lower.includes('status')) continue;
    let trs = Array.from(table.querySelectorAll('tbody tr'));
    if (!trs.length) trs = Array.from(table.querySelectorAll('tr')).slice(1);
    const rows = [];
    for (const tr of trs) {
      const tds = Array.from(tr.querySelectorAll('td'));
      if (!tds.length) continue;
      rows.push(tds.map((td) => {
        const plain = [];
        const w = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          const t = clean(n.nodeValue);
          if (!t) continue;
          if (n.parentElement && n.parentElement.closest('button, a')) continue;
          const titled = n.parentElement && n.parentElement.closest('[title]');
          if (!titled || !td.contains(titled) || titled === td) plain.push(t);
        }
        const badges = Array.from(td.querySelectorAll('[title]')).filter((el) => !el.closest('button, a'))
          .map((el) => clean(el.getAttribute('title'))).filter(Boolean);
        let width = null;
        for (const el of [td, ...td.querySelectorAll('[style]')]) {
          const m = /width:\s*([\d.]+)%/.exec(el.getAttribute('style') || '');
          if (m) { width = parseFloat(m[1]); break; }
        }
        return { text: clean(td.textContent), plain, badges, width };
      }));
    }
    return { ok: true, headers, rows };
  }
  const title = document.title || '';
  const body = document.body ? (document.body.textContent || '').slice(0, 400) : '';
  return { ok: false, challenge: /just a moment|attention required|checking your browser/i.test(title + ' ' + body), title };
})()"""


# ───── parsing ─────
def region_code(name: str) -> str:
    n = (name or "").lower().strip()
    return REGION_CODES.get(n) or re.sub(r"[^a-z]", "", n) or "other"


def classify(status: str) -> str:
    s = (status or "").lower()
    if "maint" in s:
        return "maintenance"
    if re.search(r"offline|down|closed|unavailable|error", s):
        return "down"
    if re.search(r"online|up\b|available|open|smooth|normal|busy|crowded|full|congest|high|medium|low|good", s):
        return "up"
    return "unknown"


def _int(text) -> int | None:
    d = re.sub(r"[^\d]", "", str(text or ""))
    return int(d) if d else None


def to_tags(badges: list[str], notes: list[str]) -> tuple[list[dict], str | None]:
    """The site's badges and notes as tags in the game's words: EA, New, Creation Restricted."""
    tags, rest = [], []
    for b in badges or []:
        if re.search(r"advanced access|early access", b, re.I):
            tags.append({"key": "ea", "label": "EA", "title": "Early Access server"})
        else:
            tags.append({"key": "other", "label": "".join(w[0] for w in b.split()).upper(), "title": b})
    for n in notes or []:
        if re.search(r"creation (is )?(blocked|restricted|closed|locked)", n, re.I):
            tags.append({"key": "restricted", "label": "Creation Restricted", "title": "Character creation is restricted"})
        elif re.match(r"new server", n, re.I):
            tags.append({"key": "new", "label": "New", "title": "New server"})
        else:
            rest.append(n)
    order = {"ea": 0, "new": 1, "restricted": 2, "other": 3}
    tags.sort(key=lambda t: order[t["key"]])
    out, seen = [], set()
    for t in tags:
        if (t["key"], t["label"]) not in seen:
            seen.add((t["key"], t["label"]))
            out.append(t)
    return out, (" · ".join(rest) or None)


def normalize(raw: dict | None) -> list[dict]:
    """The raw table (EXTRACT_JS) as server records."""
    if not raw or not raw.get("ok"):
        raise ValueError("No server table found on the status page")
    idx = {h.lower(): i for i, h in enumerate(raw.get("headers") or [])}

    def col(*names):
        return next((idx[n] for n in names if n in idx), None)
    i_name, i_status = col("server", "world"), col("status")
    i_faction, i_region = col("faction", "race"), col("region")
    i_pop, i_cur, i_max, i_queue = col("population", "congestion", "load"), col("current", "online", "players"), col("max", "capacity"), col("queue")
    if i_name is None or i_status is None:
        raise ValueError("Status table layout changed")

    def cell(row, i):
        return row[i] if i is not None and i < len(row) else None
    servers = []
    for row in raw.get("rows") or []:
        nc = cell(row, i_name)
        if not nc:
            continue
        plain = nc.get("plain") or []
        name = plain[0] if plain else nc.get("text")
        if not name:
            continue
        status = (cell(row, i_status) or {}).get("text", "")
        faction = (cell(row, i_faction) or {}).get("text", "")
        region = (cell(row, i_region) or {}).get("text", "")
        pop = None
        pc = cell(row, i_pop)
        if pc:
            pop = pc.get("width") if pc.get("width") is not None else _int(pc.get("text"))
        cur, mx = _int((cell(row, i_cur) or {}).get("text")), _int((cell(row, i_max) or {}).get("text"))
        if pop is None and cur is not None and mx:
            pop = round(cur / mx * 100)
        fk = "asmodian" if re.search(r"asmo", faction, re.I) else "elyos" if re.search(r"elyo", faction, re.I) else faction.lower()
        reg = region_code(region)
        tags, note = to_tags(nc.get("badges") or [], plain[1:])
        servers.append({
            "id": f"{reg}|{fk}|{name.lower()}", "name": name, "region": region, "region_code": reg,
            "faction": faction, "faction_key": fk, "status": status, "state": classify(status),
            "population": pop, "queue": _int((cell(row, i_queue) or {}).get("text")), "tags": tags, "note": note,
        })
    if not servers:
        raise ValueError("Status table was empty")
    return servers


def summary(servers: list[dict]) -> dict:
    c = {"up": 0, "down": 0, "maintenance": 0, "unknown": 0}
    for s in servers:
        c[s["state"]] += 1
    return {"total": len(servers), **c, "all_up": bool(servers) and c["up"] == len(servers)}


def diff(prev: list[dict] | None, nxt: list[dict]) -> list[dict]:
    if not prev:
        return []
    before = {s["id"]: s for s in prev}
    return [{"server": s, "from": before[s["id"]]["state"], "to": s["state"]}
            for s in nxt if s["id"] in before and before[s["id"]]["state"] != s["state"]]


def label(s: dict) -> str:
    return f"{s['name']} ({REGION_NAMES.get(s['region_code'], s['region'])}{' · ' + s['faction'] if s['faction'] else ''})"


def build_alerts(prev: list[dict] | None, nxt: list[dict], watched: set[str]) -> list[dict]:
    """Alerts for a new snapshot: your watched servers (the bells) changing."""
    if not prev:
        return []
    alerts = []
    changes = [c for c in diff(prev, nxt) if c["server"]["id"] in watched]
    if len(changes) > 4:
        up = sum(1 for c in changes if c["to"] == "up")
        parts = ([f"{up} Online"] if up else []) + ([f"{len(changes) - up} Offline Or In Maintenance"] if len(changes) - up else [])
        alerts.append({"title": f"{len(changes)} Servers Changed", "body": ", ".join(parts), "kind": "down" if len(changes) - up else "up"})
    else:
        for c in changes:
            alerts.append({"title": f"{c['server']['name']} {STATE_TEXT[c['to']]}", "body": f"{label(c['server'])} — was {WAS.get(c['from'], c['from'])}",
                           "kind": "up" if c["to"] == "up" else "down"})
    return alerts


# ───── boards ─────
def _text(s: str) -> str:
    s = re.sub(r"<[^>]*>", " ", s or "")
    for a, b in (("&nbsp;", " "), ("&amp;", "&"), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", '"'), ("&#39;", "'"), ("​", ""), ("﻿", "")):
        s = s.replace(a, b)
    return re.sub(r"\s+", " ", s).strip()


def article_url(board: str, aid: str) -> str:
    return f"{BOARD_WEB}/board/{BOARDS[board][1]}/view?articleId={aid}"


def board_item(board: str, it: dict) -> dict:
    return {"id": it.get("id"), "board": board, "title": re.sub(r"^\[Notice\]\s*", "", _text(it.get("title")), flags=re.I),
            "posted_at": (it.get("timestamps") or {}).get("postedAt"), "url": article_url(board, it.get("id"))}


class Status:
    """The Status tab's data, shared by every window: polled in the background, pushed as the "status" event."""

    def __init__(self, core):
        self.core, self.log = core, core.log
        self.path = os.path.join(core.data, "status.json")
        self.servers: list[dict] = []
        self.checked_at = 0.0
        self.error: str | None = None
        self.checking = False
        self.notes: dict[str, dict] = {}
        self._asked = 0.0                      # when the host was last asked for the page
        self._notes_at = 0.0
        self._wake = threading.Event()
        self._lock = threading.Lock()
        if core.demo:
            self._demo()
        else:
            try:
                with open(self.path, encoding="utf-8") as f:
                    saved = json.load(f)
                self.servers, self.checked_at, self.notes = saved.get("servers") or [], saved.get("checked_at") or 0, saved.get("notes") or {}
            except (OSError, ValueError):
                pass

    # ───── state ─────
    def state(self) -> dict:
        cfg = self.core.cfg
        return {"servers": self.servers, "summary": summary(self.servers) if self.servers else None,
                "checked_at": self.checked_at, "error": self.error, "checking": self.checking,
                "notes": {b: (self.notes.get(b) or {}).get("items") or [] for b in BOARDS},
                "seen": cfg.get("status_seen") or {}, "watched": cfg.get("status_watched") or [], "source": SOURCE_URL}

    def _push(self) -> None:
        self.core.emit("status", self.state())

    def _save(self) -> None:
        if self.core.demo:
            return
        tmp = self.path + ".tmp"
        try:
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump({"servers": self.servers, "checked_at": self.checked_at, "notes": self.notes}, f)
            os.replace(tmp, self.path)
        except OSError:
            pass

    # ───── polling ─────
    def start(self) -> None:
        if not self.core.demo:
            threading.Thread(target=self._loop, name="status", daemon=True).start()

    def refresh(self) -> None:
        self._notes_at = 0
        self._asked = 0
        self._wake.set()

    def _loop(self) -> None:
        stop = self.core._stop
        time.sleep(1.5)                                   # let the window come up first
        while not stop.is_set():
            now = time.time()
            if self.checking and now - self._asked > HOST_TIMEOUT_S:
                self.checking, self.error = False, "The status page didn't load"
                self.log("status: no answer from the host")
                self._push()
            if not self.checking and now - max(self._asked, self.checked_at) >= INTERVAL_S:
                self._ask_host()
            if now - self._notes_at >= NOTES_EVERY_S:
                self._notes_at = now
                self._check_notes()
            self._wake.wait(5)
            self._wake.clear()

    def _ask_host(self) -> None:
        self._asked = time.time()
        self.checking = True
        self._push()
        self.core.emit("status.fetch", {"url": SOURCE_URL, "js": EXTRACT_JS})

    def table(self, raw: dict | None, error: str | None, ms: int = 0) -> None:
        """The host's answer: the page's table (or why it couldn't get it)."""
        with self._lock:
            self.checking = False
            try:
                if error:
                    raise ValueError(error)
                servers = normalize(raw)
            except ValueError as e:
                self.error = str(e)
                self.log(f"status: {e}")
                self._push()
                return
            cfg = self.core.cfg
            alerts = build_alerts(self.servers, servers, set(cfg.get("status_watched") or []))
            for c in diff(self.servers, servers):
                self.log(f"status: {c['server']['id']} {c['from']} -> {c['to']}")
            self.servers, self.checked_at, self.error = servers, time.time(), None
            s = summary(servers)
            self.log(f"status: {s['up']}/{s['total']} up, {s['down']} down, {s['maintenance']} maintenance ({ms} ms)")
            self._save()
        for a in alerts:
            self._alert(a)
        self._push()

    def _alert(self, a: dict, popup: bool = True, kind: str | None = None, key: str | None = None) -> None:
        """Into the notifications log, and (popup) a system notification with your notification sound."""
        notes = getattr(self.core, "notes", None)
        if notes:
            notes.add(kind or ("server_up" if a.get("kind") == "up" else "server_down"), a["title"], a.get("body", ""),
                      a.get("open"), key)
        if popup:
            self.log(f"status alert: {a['title']} — {a['body']}")
            self.core.emit("status.alert", a)

    # ───── boards ─────
    def _get(self, url: str, section: str) -> dict:
        r = self.core.api.session.get(url, timeout=15, headers={
            "Accept": "application/json, text/plain, */*", "Referer": f"{BOARD_WEB}/board/{section}/list"})
        r.raise_for_status()
        return r.json()

    def _check_notes(self) -> None:
        cfg, changed = self.core.cfg, False
        for board, (name, section) in BOARDS.items():
            try:
                data = self._get(f"{BOARD_API}/board/{board}/article/search/moreArticle?isVote=true&moreSize=20"
                                 f"&moreDirection=BEFORE&previousArticleId=0", section)
                items = [board_item(board, it) for it in data.get("contentList") or [] if it.get("id")]
            except Exception as e:  # noqa: BLE001
                self.log(f"status: {board} failed: {e}")
                continue
            prev = (self.notes.get(board) or {}).get("items")
            if prev:
                known = {i["id"] for i in prev}
                fresh = [i for i in items if i["id"] not in known]
                want = cfg.get("status_notify_patch", True) if board == "update_en" else cfg.get("status_notify_news", False)
                for it in fresh[:3]:
                    self.log(f"status: new {board} {it['id']} {it['title']!r}")
                    # always in the log; a popup only when Settings → Server Status asks for one
                    self._alert({"title": f"New {name[:-1]}", "body": it["title"], "kind": "up", "open": {"board": board, "id": it["id"]}},
                                popup=bool(want), kind="patch" if board == "update_en" else "news", key=f"{board}:{it['id']}")
            seen = dict(cfg.get("status_seen") or {})
            if items and not seen.get(board):                # first time: everything already posted counts as read
                seen[board] = items[0]["id"]
                self.core.set_config("status_seen", seen)
            if items != prev:
                self.notes[board] = {"items": items, "checked_at": time.time()}
                changed = True
        if changed:
            self._save()
            self._push()

    def article(self, board: str, aid: str) -> dict:
        if board not in BOARDS or not re.fullmatch(r"[A-Fa-f0-9]{8,40}", aid or ""):
            raise ValueError("bad article")
        if self.core.demo:
            meta = next((i for i in (self.notes.get(board) or {}).get("items") or [] if i["id"] == aid), {})
            return {"id": aid, "board": board, "title": meta.get("title", ""), "posted_at": meta.get("posted_at"),
                    "url": article_url(board, aid), "html": DEMO_ARTICLE}
        a = (self._get(f"{BOARD_API}/board/{board}/article/{aid}", BOARDS[board][1]).get("article") or {})
        meta = a.get("contentMeta") or {}
        return {"id": aid, "board": board, "title": re.sub(r"^\[Notice\]\s*", "", _text(meta.get("title")), flags=re.I),
                "posted_at": (meta.get("timestamps") or {}).get("postedAt"), "url": article_url(board, aid),
                "html": (a.get("content") or {}).get("content") or ""}

    # ───── demo data (screenshots, browser preview) ─────
    def _demo(self) -> None:
        try:
            with open(os.path.join(os.path.dirname(__file__), "data", "status_demo.json"), encoding="utf-8") as f:
                d = json.load(f)
        except (OSError, ValueError):
            return
        self.servers, self.checked_at = d.get("servers") or [], time.time() - 40
        self.notes = {b: {"items": d.get(b) or []} for b in BOARDS}


DEMO_ARTICLE = ("<h1>Update Notes</h1><p>Here's what changed this week.</p><h2>Events</h2><ul><li>A new seasonal event "
                "begins after maintenance.</li></ul><h2>Bug Fixes</h2><ul><li>Fixed an issue where some quests "
                "could not be completed.</li></ul>")


def attach(core) -> Status:
    """Give a Core its Status, and the status.* methods the window and the hosts call."""
    st = Status(core)

    def rpc_status_state(**_):
        return st.state()

    def rpc_status_refresh(**_):
        st.refresh()
        return True

    def rpc_status_table(raw=None, error=None, ms=0, **_):
        st.table(raw, error, ms)
        return True

    def rpc_status_watch(id: str, on: bool = True, **_):   # noqa: A002
        w = [x for x in (core.cfg.get("status_watched") or []) if x != id] + ([id] if on else [])
        core.set_config("status_watched", w)
        return w

    def rpc_status_seen(board: str, id: str, **_):          # noqa: A002
        seen = {**(core.cfg.get("status_seen") or {}), board: id}
        core.set_config("status_seen", seen)
        return seen

    def rpc_status_article(board: str, id: str, answer=None, **_):   # noqa: A002
        def run():
            try:
                answer(st.article(board, id))
            except Exception as e:  # noqa: BLE001
                answer(error=f"{e.__class__.__name__}: {e}")
        threading.Thread(target=run, daemon=True).start()
    rpc_status_article.deferred = True

    for name, fn in list(locals().items()):
        if name.startswith("rpc_"):
            setattr(core, name, fn)
    return st


def as_json(o: Any) -> str:
    return json.dumps(o, ensure_ascii=True, separators=(",", ":"))
