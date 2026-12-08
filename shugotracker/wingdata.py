"""Wing stats bundled with the app (shugotracker/data/wings.json.gz, made by tools/fetch_wings.py).

NCSOFT's character API names a character's wings but not what they give. The stats come from MetaBot.GG, which
reads them from the AION 2 Global client; like the skills, each entry keeps its page's URL so the app credits it.
"""
from __future__ import annotations

import gzip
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
        return os.path.join(base, "shugotracker", "data", "wings.json.gz")
    return os.path.join(os.path.dirname(__file__), "data", "wings.json.gz")


def _load() -> dict[str, dict]:
    global _wings
    with _lock:
        if _wings is None:
            try:
                with gzip.open(_path(), "rt", encoding="utf-8") as f:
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
    return {"name": w.get("name", ""), "url": w.get("url", ""), "level": lv, "equip": w.get("equip") or [],
            "owned": list(zip(owned.get("stats") or [], levels[lv])) if levels else []}
