"""The notifications log (the bell beside your button): enemies spotted, updates, new patch notes and announcements,
watched servers going up or down. Newest first, kept in data/notifications.json (the last 100), shared by every
window, and pushed to them as the "notifications" event ({items, unread}).

Each item: {"id", "kind", "title", "body", "t" (epoch seconds), "open" (what a click opens, or null), "read"}.
kind: enemy | update | patch | news | server_up | server_down.
"""
from __future__ import annotations

import json
import os
import threading
import time
import uuid

KINDS = ("enemy", "update", "patch", "news", "server_up", "server_down")
KEEP = 100


class Notifications:
    def __init__(self, path: str | None, emit, log=None):
        self.path, self.emit = path, emit
        self.log = log or (lambda m: None)
        self.items: list[dict] = []
        self._lock = threading.Lock()
        if path and os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as f:
                    data = json.load(f)
                self.items = [i for i in data if isinstance(i, dict) and i.get("kind") in KINDS][:KEEP]
            except (OSError, ValueError) as e:
                self.log(f"notifications: couldn't read {path}: {e}")

    def state(self) -> dict:
        with self._lock:
            return {"items": [dict(i) for i in self.items], "unread": sum(1 for i in self.items if not i.get("read"))}

    def add(self, kind: str, title: str, body: str = "", open=None, key: str | None = None) -> dict | None:  # noqa: A002
        """A new notification. key: once per key (an update's version, an article's id), so it's never logged twice."""
        if kind not in KINDS or not title:
            return None
        with self._lock:
            if key and any(i.get("key") == key for i in self.items):
                return None
            item = {"id": uuid.uuid4().hex[:12], "kind": kind, "title": str(title)[:120], "body": str(body or "")[:300],
                    "t": round(time.time(), 1), "open": open, "read": False}
            if key:
                item["key"] = key
            self.items = [item, *self.items][:KEEP]
        self._changed()
        return item

    def read_all(self) -> dict:
        with self._lock:
            for i in self.items:
                i["read"] = True
        return self._changed()

    def remove(self, nid: str) -> dict:
        with self._lock:
            self.items = [i for i in self.items if i["id"] != nid]
        return self._changed()

    def clear(self) -> dict:
        with self._lock:
            self.items = []
        return self._changed()

    def _changed(self) -> dict:
        st = self.state()
        if self.path:
            try:
                tmp = self.path + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(st["items"], f, ensure_ascii=False)
                os.replace(tmp, self.path)
            except OSError as e:
                self.log(f"notifications: couldn't save: {e}")
        self.emit("notifications", st)
        return st


def attach(core) -> Notifications:
    """Give a Core its notifications log, and the notifications.* methods."""
    n = Notifications(None if core.demo else os.path.join(core.data, "notifications.json"), core.emit, core.log)
    if core.demo:                                              # (the preview and the screenshots: a few to show)
        now = time.time()
        for kind, title, body, ago in (
                ("server_up", "Zikel Is Online", "NA East · Asmodian — was in maintenance", 26 * 3600),
                ("news", "New Announcement", "Scheduled Maintenance on December 3", 7 * 3600),
                ("update", "Update Available", "Version 2.11.0 is ready to download", 3 * 3600),
                ("patch", "New Patch Note", "Update 1.4: Dark Poeta and Class Balance", 40 * 60),
                ("enemy", "Enemies Nearby", "Kraeg, Morrow and Vexa", 90)):
            item = n.add(kind, title, body)
            item["t"] = round(now - ago, 1)
        n.items[0]["read"] = n.items[1]["read"] = False
        for i in n.items[2:]:
            i["read"] = True

    def rpc_notifications_list(**_):
        return n.state()

    def rpc_notifications_add(kind: str, title: str, body: str = "", open=None, key: str | None = None, **_):  # noqa: A002
        """From the window: what only it knows about (an enemy alert, an update found)."""
        if kind not in ("enemy", "update"):
            return False
        return n.add(kind, title, body, open, key) is not None

    def rpc_notifications_read(**_):
        return n.read_all()

    def rpc_notifications_remove(id: str, **_):              # noqa: A002
        return n.remove(id)

    def rpc_notifications_clear(**_):
        return n.clear()

    for name, fn in list(locals().items()):
        if name.startswith("rpc_"):
            setattr(core, name, fn)
    return n
