"""Rebuild shugotracker/data/skills.json.gz from Shugo.GG's skill pages. Run it after a patch adds or changes a class.

    python tools/fetch_skills.py              # every class (~430 pages, about 8 minutes at 1 request/second)
    python tools/fetch_skills.py fighter      # just these classes (Shugo.GG's slugs), printed, file untouched

Reads the public pages listed in https://shugo.gg/sitemap-pages.xml (/skills/<class>/<game skill id>), never
their /api/, which their robots.txt keeps bots out of. The app ships the result and never contacts Shugo.GG.
Each skill keeps its Specialty options too. Per-level text exists only where the page has a "Damage by skill level" table; other skills keep their level-1
text at every level. The file only changes when the skills do (no timestamps, gzip mtime 0).
"""
from __future__ import annotations

import gzip
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

SITEMAP = "https://shugo.gg/sitemap-pages.xml"
OUT = os.path.join(os.path.dirname(__file__), "..", "shugotracker", "data", "skills.json.gz")
UA = "ShugoTracker skill data (+https://github.com/CynicaGaming/Shugo-Tracker)"
DELAY_S = 1.0
MIN_SKILLS = 300          # fewer than this means the site changed: keep the old file rather than ship a broken one
CLASSES = {"gladiator": "Gladiator", "templar": "Templar", "assassin": "Assassin", "ranger": "Ranger",
           "sorcerer": "Sorcerer", "elementalist": "Spiritmaster", "cleric": "Cleric", "chanter": "Chanter",
           "fighter": "Brawler"}

_PAGE = re.compile(r"https://shugo\.gg/skills/([a-z]+)/(\d+)")
_DAMAGE = re.compile(r"Lv (\d+): (\d+)")


def get(url: str) -> str:
    for attempt in range(5):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                wait = int(e.headers.get("Retry-After") or 0) or 5 * (attempt + 1)
                print(f"  {e.code} on {url}, waiting {wait}s", file=sys.stderr)
                time.sleep(wait)
                continue
            raise
    raise RuntimeError(f"gave up on {url}")


def skill_pages(sitemap_xml: str, only: list[str] | None = None) -> list[tuple[str, str]]:
    """(class slug, skill id) for every skill page the sitemap lists."""
    seen = dict.fromkeys(_PAGE.findall(sitemap_xml))
    return [p for p in seen if p[0] in CLASSES and (not only or p[0] in only)]


def _text(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", fragment.replace("<br>", "\n"))).strip()


def _with_damage(text: str, lv1: int, value: int) -> str:
    """The text with level 1's damage ("159-159", or a 356-1069 range) swapped for this level's."""
    # shortcut: only the first damage number scales (a chained hit like Whirlwind's Phantom Kick keeps level 1's), as the page has one table
    def swap(m: re.Match) -> str:
        lo, hi = int(m.group(1)), int(m.group(2))
        if lo != lv1:
            return m.group(0)
        return f"{value:,}" if hi == lo else f"{value:,}-{round(hi * value / lo):,}"
    return re.sub(r"(\d+)-(\d+)", swap, text, count=1)


def parse_skill_page(page: str, cls_slug: str) -> dict | None:
    """One skill page as {name, class, text[per level], cd[], mp[], specs?}, or None if it isn't one.
    specs: the Specialty options as [skill level that unlocks it, effect]."""
    body = page[page.find("<h1>"):]
    name = re.search(r"<h1>(.*?)</h1>", body)
    paras = re.findall(r"<p>(.*?)</p>", body, re.S)
    if not name or len(paras) < 3 or name.group(1) == "Skill not found":
        return None
    meta, text = _text(paras[1]), _text(paras[2])
    # the second <p> is the facts line ("learned at level 1, 120 MP, 10s cooldown, instant, ..."); the third the effect
    cd = (re.search(r"(\d+(?:\.\d+)?s) cooldown", meta) or [None, ""])[1]
    mp = (re.search(r"(\d+) MP", meta) or [None, ""])[1]
    table = body.split("<h2>Damage by skill level</h2>", 1)
    levels = [(int(a), int(b)) for a, b in _DAMAGE.findall(table[1].split("</p>", 1)[0])] if len(table) > 1 else []
    texts = [_with_damage(text, levels[0][1], v) for _, v in levels] if levels else [text]
    entry = {"name": _text(name.group(1)), "class": CLASSES[cls_slug], "text": texts,
             "cd": [cd] * len(texts), "mp": [mp] * len(texts)}
    specs = body.split("<h2>Specialties</h2>", 1)
    if len(specs) > 1:
        items = re.findall(r"<li>Skill level (\d+): (.*?)</li>", specs[1].split("</ul>", 1)[0])
        if items:
            entry["specs"] = [[int(lv), _text(t)] for lv, t in items]
    return entry


def write(skills: dict) -> None:
    raw = json.dumps({"skills": dict(sorted(skills.items()))}, ensure_ascii=False, separators=(",", ":")).encode()
    with open(OUT, "wb") as f, gzip.GzipFile(fileobj=f, mode="wb", mtime=0, compresslevel=9) as gz:
        gz.write(raw)


def main(argv: list[str]) -> int:
    only = argv[1:]
    pages = skill_pages(get(SITEMAP), only)
    print(f"{len(pages)} skill pages", file=sys.stderr)
    skills: dict[str, dict] = {}
    failed: list[str] = []
    for i, (cls, sid) in enumerate(pages, 1):
        url = f"https://shugo.gg/skills/{cls}/{sid}"
        try:
            entry = parse_skill_page(get(url), cls)
        except Exception as e:  # noqa: BLE001
            print(f"  {url}: {e}", file=sys.stderr)
            entry = None
        if entry:
            skills[sid] = entry
        else:
            failed.append(url)
        if i % 50 == 0:
            print(f"  {i}/{len(pages)}", file=sys.stderr)
        time.sleep(DELAY_S)
    if failed:
        print(f"couldn't read {len(failed)}: {', '.join(failed)}", file=sys.stderr)
    if only:
        print(json.dumps(skills, ensure_ascii=False, indent=1)[:4000])
        return 0
    if len(skills) < MIN_SKILLS:
        print(f"only {len(skills)} skills read; keeping the existing file", file=sys.stderr)
        return 1
    write(skills)
    print(f"wrote {len(skills)} skills to {os.path.normpath(OUT)}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
