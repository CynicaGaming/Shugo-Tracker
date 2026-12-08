"""Wing stats bundled with the app (shugotracker/data/wings.json): NCSOFT's character API names a character's wings
but not what they give. The app's own table, keyed by the game's wing ID (the same one the API returns); add a
patch's new wings by hand, with their equipped stats and their owned effect at +0 to +10:

  "30101100": {"name": "Talisra Wings", "equip": [["Attack Bonus", "+60"], ...],
               "owned": {"stats": ["Flight Power", ...], "levels": [["+200", ...], ...]}}   (levels[0] = +0)

Cosmetic wings (no stats) are left out.
"""
from __future__ import annotations

import json
import logging
import os
import sys
import threading

log = logging.getLogger(__name__)
_lock = threading.Lock()
_wings: dict[str, dict] | None = None


def _path() -> str:
    base = getattr(sys, "_MEIPASS", None)                 # inside the exe (PyInstaller unpacks data here)
    if base:
        return os.path.join(base, "shugotracker", "data", "wings.json")
    return os.path.join(os.path.dirname(__file__), "data", "wings.json")


def _load() -> dict[str, dict]:
    global _wings
    with _lock:
        if _wings is None:
            try:
                with open(_path(), encoding="utf-8") as f:
                    _wings = json.load(f)
            except (OSError, ValueError) as e:
                log.info("no wing stats: %s", e)
                _wings = {}
        return _wings


def stats(item_id: int, enchant: int = 0) -> dict | None:
    """What these wings give: worn, and owned at their enhancement level (+0 to +10). None if they're unknown
    or give nothing (cosmetic wings)."""
    w = _load().get(str(item_id))
    if not w:
        return None
    owned = w.get("owned") or {}
    levels = owned.get("levels") or []
    lv = min(max(int(enchant or 0), 0), len(levels) - 1) if levels else 0
    return {"name": w.get("name", ""), "level": lv, "equip": w.get("equip") or [],
            "owned": list(zip(owned.get("stats") or [], levels[lv])) if levels else []}
