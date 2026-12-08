"""Collect AION 2 wing stats from MetaBot.GG into shugotracker/data/wings.json.gz.

    python tools/fetch_wings.py                  # all wings (~31 pages, about half a minute)
    python tools/fetch_wings.py talisra-wings    # just these slugs, printed (for checking the parser)

NCSOFT's character API names a character's wings but not their stats, so they come from MetaBot.GG, which reads
them from the AION 2 Global client, on the same condition as the skills: credit MetaBot.GG with a link to the page.
Their wing IDs are the game's own, the same ones NCSOFT's character API returns, so entries are keyed by ID:

  {"30101100": {"name": "Talisra Wings", "url": "...", "equip": [["Attack Bonus", "+60"], ...],
                "owned": {"stats": ["Flight Power", ...], "levels": [["+200", "+100", ...], ...]}}}   (levels[0] = +0)

Run by the "Update skill data" workflow next to fetch_skills.py; the file only changes when the wings do.
"""
from __future__ import annotations

import gzip
import html
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))
from fetch_skills import get  # noqa: E402

BASE = "https://metabot.gg"
INDEX = BASE + "/en/aion-2/wings"
OUT = os.path.join(os.path.dirname(__file__), "..", "shugotracker", "data", "wings.json.gz")
DELAY_S = 1.0
MIN_WINGS = 20            # fewer means the site changed: keep the old file rather than ship a broken one

_ID = re.compile(r'data-a2-own="own:w:(\d+)"')
_NAME = re.compile(r'<span class="[^"]*titleMain">(.*?)</span>', re.S)


def wing_slugs(index_html: str) -> list[str]:
    seen: dict[str, None] = {}
    for slug in re.findall(r'href="/en/aion-2/wings/([a-z0-9-]+)"', index_html):
        seen.setdefault(slug, None)
    return list(seen)


def _text(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", fragment)).strip()


def _section(page: str, name: str) -> str:
    """One section of the page as the server rendered it (its tables are complete there)."""
    i = page.find(f'id="{name}"')
    return page[i:page.find("</section>", i)] if i >= 0 else ""


def parse_wing_page(page: str, url: str) -> tuple[str, dict] | None:
    m = _ID.search(page)
    if not m:
        return None
    name = _text((_NAME.search(page) or [None, ""])[1])
    equip = [[_text(k), _text(v)] for k, v in re.findall(r"<dt[^>]*>(.*?)</dt>\s*<dd[^>]*>(.*?)</dd>", _section(page, "stats"), re.S)]
    owned = _section(page, "owned")
    stats = [_text(t) for t in re.findall(r'<th[^>]*scope="col"[^>]*>(.*?)</th>', owned, re.S)][1:]   # (first: Level)
    levels = {}
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", owned, re.S):
        lv = re.search(r'<th[^>]*scope="row"[^>]*>\s*\+?(\d+)', row)
        if lv:
            levels[int(lv.group(1))] = [_text(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
    if not name or not equip:
        return None
    return m.group(1), {"name": name, "url": url, "equip": equip,
                        "owned": {"stats": stats, "levels": [levels[k] for k in sorted(levels)]}}


def write(wings: dict) -> None:
    raw = json.dumps(wings, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    with open(OUT, "wb") as f, gzip.GzipFile(fileobj=f, mode="wb", mtime=0) as gz:   # (mtime 0: same bytes, same file)
        gz.write(raw)


def main(argv: list[str]) -> int:
    slugs = argv or wing_slugs(get(INDEX))
    wings = {}
    for i, slug in enumerate(slugs):
        url = f"{BASE}/en/aion-2/wings/{slug}"
        got = parse_wing_page(get(url), url)
        if got:
            wings[got[0]] = got[1]
        else:
            print(f"  no data on {url}", file=sys.stderr)
        if i < len(slugs) - 1:
            time.sleep(DELAY_S)
    if argv:
        print(json.dumps(wings, indent=1, ensure_ascii=False))
        return 0
    if len(wings) < MIN_WINGS:
        print(f"only {len(wings)} wings found: keeping the old file", file=sys.stderr)
        return 1
    write(wings)
    print(f"{len(wings)} wings -> {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
