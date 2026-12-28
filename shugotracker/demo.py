"""Offline stand-in for the AION 2 endpoints: --demo fills the app with made-up characters and Nearby players."""
from __future__ import annotations

import random
import threading
import time
from urllib.parse import quote

from . import aion2api as a
from . import servers as sv

_SYL = ["ka", "ri", "mor", "vel", "dra", "nyx", "sa", "lo", "thi", "gr", "ae", "zu", "kel", "en", "lu", "na"]
_PCIDS = [6, 10, 14, 18, 22, 26, 30, 34]
_REGION_DIGIT = {"nae": 1, "naw": 2, "eu": 3, "la": 4, "as": 5}


class _Resp:
    def __init__(self, data):
        self._data, self.status_code, self.headers = data, 200, {}

    def json(self):
        return self._data

    def raise_for_status(self):
        pass


class DemoSession:
    """Answers search/info calls with deterministic fake data and realistic delays."""

    def __init__(self, slow: float = 1.0):
        self.headers = {}
        self.slow = slow
        self._lock = threading.Lock()

    def _rnd(self, *key):
        return random.Random("|".join(map(str, key)))

    def get(self, url, params=None, timeout=None):
        p = params or {}
        if url == a.SEARCH_URL:
            time.sleep(self._rnd(p.get("region"), p.get("page")).uniform(0.2, 0.7) * self.slow)
            return _Resp(self._search(p["keyword"], p["region"], int(p["page"]), int(p["size"])))
        if url == a.INFO_URL:
            time.sleep(random.uniform(0.15, 0.9) * self.slow)
            return _Resp(self._info(p["characterId"]))
        from .profile import DAEVANION_URL, EQUIPMENT_URL, ITEM_URL
        if url == DAEVANION_URL:
            time.sleep(random.uniform(0.1, 0.3) * self.slow)
            return _Resp(self._board(p))
        if url == ITEM_URL:
            time.sleep(random.uniform(0.1, 0.4) * self.slow)
            return _Resp(self._item(p))
        if url == EQUIPMENT_URL:
            time.sleep(random.uniform(0.2, 0.8) * self.slow)
            return _Resp(self._equipment(p["characterId"]))
        raise ValueError(url)

    # A real board's layout (Nezekan): U/L/R/C = Unique/Legend/Rare/Common, upper case = opened, S = start
    _BOARD = ["  Ucc rcL RCU  ", "  C Lcc CCC c  ", "  RCC cLC LCR  ", "   C  c C c c  ", "  CCLCcCCrccc  ",
              "  L  C S c  l  ", "  cccRCCCCLcc  ", "  c c C c  c   ", "  rcL CLC ccr  ", "  c CCC CCL c  ",
              "  UCR LcR CCU  "]

    def _board(self, p):
        """A board for --demo: the real layout, as much of it open as the profile says."""
        grades = {"u": "Unique", "l": "Legend", "r": "Rare", "c": "Common"}
        stats = ["Critical Hit", "Attack Bonus", "Defense Bonus", "HP", "MP", "Critical Hit Resist"]
        nodes, n = [], 0
        for r, line in enumerate(self._BOARD, start=3):
            for c, ch in enumerate(line, start=1):
                if ch == " ":
                    continue
                n += 1
                if ch == "S":
                    nodes.append({"row": r, "col": c, "type": "Start", "grade": "None", "name": "Start", "open": 0,
                                  "effectList": [{"desc": ""}]})
                    continue
                grade = grades[ch.lower()]
                skill = grade in ("Legend", "Rare")
                stat = stats[n % len(stats)]
                nodes.append({"row": r, "col": c, "type": "SkillLevel" if skill else "Stat", "grade": grade,
                              "name": f"Skill Level Up - Skill {n % 7 + 1}" if skill else stat, "open": int(ch.isupper()),
                              "effectList": [{"desc": f"Skill {n % 7 + 1} +1" if skill else f"{stat} +{5 + n % 4 * 5}"}]})
        return {"nodeList": nodes,
                "openStatEffectList": [{"desc": d} for d in ("HP +800", "MP +200", "Critical Hit +25", "Attack Bonus +15",
                                                            "Defense Bonus +180", "Combat Speed +3%")],
                "openSkillEffectList": [{"desc": f"Skill {i} +1"} for i in range(1, 7)]}

    def _item(self, p):
        r = self._rnd(p.get("characterId"), p.get("slotPos"))
        slot = int(p.get("slotPos") or 0)
        if slot >= 41:                            # an Arcana card: linked skills and a set
            return {"level": 80, "categoryName": "Arcana", "mainStats": [{"name": "Time [Siel]", "value": "20", "extra": "3"}],
                    "subSkills": [{"name": n, "level": r.randint(1, 3)} for n in ("Judgment", "Insulting Roar", "Pummel")],
                    "set": {"name": "Primal Vigor", "equippedCount": 4, "items": [{}] * 5,
                            "bonuses": [{"degree": 2, "descriptions": ["+60 PvE Attack when HP is 70% or more"]},
                                        {"degree": 4, "descriptions": ["+150 PvE Attack when HP is 70% or more"]}]}}
        stones = [{"name": r.choice(["HP", "MP", "Attack", "Accuracy"]), "value": f"+{r.choice([15, 30, 60])}",
                   "grade": r.choice(["Common", "Rare", "Legend"]), "slotPos": i} for i in range(r.randint(1, 4))]
        return {"level": r.randint(60, 90), "categoryName": "Longsword", "equipLevel": 45, "maxEnchantLevel": 15,
                "maxExceedEnchantLevel": 5, "magicStoneSlotCount": 4, "godStoneSlotCount": 1,
                "mainStats": [{"name": "Attack", "value": str(r.randint(300, 450)), "extra": str(r.randint(50, 150))},
                              {"name": "Accuracy", "value": "150", "extra": "0"}],
                "subStats": [{"name": "Might", "value": "30"}, {"name": "Combat Speed", "value": "11.9%"}],
                "magicStoneStat": stones,
                "godStoneStat": [{"name": "Freezing Strike", "desc": "Chance to freeze the target on hit", "grade": "Rare"}]
                if r.random() < 0.5 else []}

    def _search(self, kw, region, page, size):
        r = self._rnd(kw.lower(), region)
        total = r.randint(4, 140)
        items = []
        for i in range((page - 1) * size, min(page * size, total)):
            ri = self._rnd(kw.lower(), region, i)
            race = ri.choice([1, 2])
            n = ri.randint(1, 20)
            server = race * 1000 + _REGION_DIGIT[region] * 100 + n
            name = kw.capitalize() if i < 3 else (
                ri.choice(["", kw.capitalize()]) + "".join(ri.choice(_SYL) for _ in range(ri.randint(1, 2)))
                + ("" if ri.random() < .5 else kw.lower())).capitalize()
            cid = f"demo-{region}-{i}-{kw.lower()}="
            items.append({"characterId": quote(cid), "name": name.replace(kw.capitalize(), f"<strong>{kw.capitalize()}</strong>"),
                          "race": race, "pcId": ri.choice(_PCIDS), "level": ri.choice([45, 45, 45, 44, 38, 21, 1]),
                          "serverId": server, "serverName": sv.name_of(server), "profileImageUrl": None,
                          "region": region})
        return {"list": items, "pagination": {"page": page, "size": size, "total": total}}

    def _info(self, char_id):
        r = self._rnd(char_id)
        stats = [{"type": t, "name": n, "value": r.randint(0, 80), "statSecondList": [f"{n} bonus +{r.randint(1, 8)}%"]}
                 for t, n in [("STR", "Might"), ("DEX", "Dexterity"), ("INT", "Intelligence"), ("CON", "Constitution"),
                              ("AGI", "Precision"), ("WIS", "Willpower"), ("Justice", "Justice [Nezekan]"),
                              ("Freedom", "Freedom [Vaizel]"), ("Time", "Time [Siel]"), ("Space", "Space [Israphel]")]]
        stats.append({"type": "ItemLevel", "name": "Item level", "value": r.randint(600, 2900)})
        return {"profile": {"combatPower": r.randint(20_000, 230_000), "titleName": "Saint of Verteron",
                            "regionName": r.choice(["Power", "Valor", "Ember"])},
                "stat": {"statList": stats},
                "title": {"ownedCount": r.randint(20, 290), "totalCount": 297,
                          "titleList": [{"name": "Golden Glow", "equipCategory": "Attack", "grade": "Unique",
                                         "ownedPercent": 70, "equipStatList": [{"desc": "Critical Attack +45"}],
                                         "statList": [{"desc": "Critical Attack +3"}]}]},
                "daevanion": {"boardList": [{"id": 21 + i, "name": n, "openNodeCount": r.randint(0, tot),
                                             "totalNodeCount": tot}
                                            for i, (n, tot) in enumerate([("Nezekan", 88), ("Zikel", 88), ("Vaizel", 88),
                                                                          ("Triniel", 116), ("Ariel", 152), ("Azphel", 152), ("Marchutan", 152)])]}}

    def _equipment(self, char_id):
        r = self._rnd(char_id, "eq")
        from .profile import GEAR_ACCESSORIES, GEAR_ARCANA, GEAR_MAIN
        grades = ["Unique", "Unique", "Legend", "Epic", "Special"]
        pos = {"MainHand": 1, "SubHand": 2, "Helmet": 3, "Shoulder": 4, "Torso": 5, "Pants": 6, "Gloves": 7, "Boots": 8,
               "Necklace": 10, "Earring1": 11, "Earring2": 12, "Ring1": 13, "Ring2": 14, "Bracelet1": 15, "Bracelet2": 16,
               "Belt": 17, "Cape": 19, "Amulet": 22, "Rune1": 23, "Rune2": 24,
               **{f"Arcana{i}": 40 + i for i in range(1, 11)}}
        slots = GEAR_MAIN + GEAR_ACCESSORIES + GEAR_ARCANA[:7]           # 7 of the 10 Arcana slots filled
        gear = [{"slotPosName": s, "slotPos": pos.get(s, 0), "id": 100000 + pos.get(s, 0),
                 "name": (f"Enraged Kromede's Ancient Ceremonial {s}" if s in ("Necklace", "Earring1") else f"Demo {s}"),
                 "grade": r.choice(grades), "enchantLevel": r.randint(0, 15),
                 "exceedLevel": r.choice([0, 0, 1])} for s in slots]
        skills = [{"name": f"{cat} skill {i + 1}", "category": cat, "skillLevel": r.randint(0, 20),
                   "equip": int(r.random() < .5), "acquired": int(r.random() < .85), "needLevel": i}
                  for cat in ("Active", "Passive", "Dp") for i in range(6)]
        return {"equipment": {"equipmentList": gear,
                              "skinList": [{"slotPosName": s, "name": f"Demo outfit ({s})", "grade": "Legend"}
                                           for s in ("Helmet", "Torso", "Gloves", "Boots")]},
                "petwing": {"pet": {"name": "Crasaur", "level": 3}, "wing": {"name": "Forest Spirit Wings",
                                                                             "grade": "Unique"}},
                "skill": {"skillList": skills}}


# ───── nearby (made-up game traffic, decoded by the real decoder) ─────
DEMO_NEARBY = [("Kraeg", 2101, 6), ("Vexa", 2101, 26), ("Morrow", 2102, 18), ("Sable", 2101, 34),
               ("Aria", 1101, 10), ("Tamsin", 1102, 22), ("Oren", 1101, 46), ("Ilsa", 1101, 14)]
def _frame(body: bytes) -> bytes:
    from .protocol import encode_varint
    return encode_varint(len(body) + 4) + body


def _name(name: str) -> bytes:
    b = name.encode()
    return bytes([0x01, len(b)]) + b


def feed_nearby(service) -> None:
    import struct
    from .protocol import encode_varint
    frames = [b"\x21\x36" + struct.pack("<II", 1, 1010) + b"\x00" * 4,      # a map load (Recent's Area)
              b"\x33\x36" + encode_varint(100) + b"\x00" * 4 + _name("Luna") + struct.pack("<HIBI", 1101, 30, 0, 45)
              + b"\x00" * 24]
    people = DEMO_NEARBY
    for i, (nm, server, cls) in enumerate(people):
        eid = 200 + i
        frames.append(b"\x45\x36" + encode_varint(eid) + b"\x10\x00\x00\x00" + _name(nm) + struct.pack("<I", cls))
        nb = nm.encode()
        frames.append(b"\x04\x8d" + encode_varint(5000 + i) + b"\x01\x02\x03\x04" + encode_varint(eid)
                      + struct.pack("<H", server) + bytes([len(nb)]) + nb + b"\x00" * 4)
    # Kraeg is hitting you
    frames.append(b"\x04\x38" + encode_varint(100) + encode_varint(0x05) + encode_varint(0) + encode_varint(200)
                  + struct.pack("<I", 12010000) + b"\x00" * 20)
    service.on_bytes(("demo", 0, "demo", 0), b"".join(_frame(f) for f in frames), False)


def feed_teleport(service) -> None:
    """--demo: you load into a new area; the old crowd moves to Recent."""
    import struct
    from .protocol import encode_varint
    for dec in service._decoders.values():
        dec._self_at.clear()
    frames = [b"\x21\x36" + struct.pack("<II", 2, 600082) + b"\x00" * 4,      # into another map
              b"\x33\x36" + encode_varint(100) + b"\x00" * 4 + _name("Luna") + struct.pack("<HIBI", 1101, 30, 0, 45)
              + b"\x00" * 24]
    for i, (nm, server, cls) in enumerate([("Aria", 1101, 10), ("Kraeg", 2101, 6)]):
        eid = 900 + i
        frames.append(b"\x45\x36" + encode_varint(eid) + b"\x10\x00\x00\x00" + _name(nm) + struct.pack("<I", cls))
    service.on_bytes(("demo", 0, "demo", 0), b"".join(_frame(f) for f in frames), False)


def find_nearby(session):
    """find_by_name for --demo: like NCSOFT, the exact name in that region."""
    import random
    from .aion2api import Character, class_pc_ids
    from . import servers as sv
    home = {n: srv for n, srv, _ in DEMO_NEARBY}
    home["Luna"] = 1101

    def find(name: str, region: str, classes=None, pc_ids=None, race=None):
        srv = home.get(name)
        if srv is None or sv.REGION_PREFIX.get(sv.region_of(srv)) != region:
            return []
        r = random.Random(name)
        cls = r.choice(["Gladiator", "Templar", "Ranger", "Assassin", "Spiritmaster", "Sorcerer", "Cleric",
                        "Chanter", "Brawler"])
        return [Character(char_id=f"demo-{name}", name=name, race=sv.race_of(srv), pc_id=class_pc_ids([cls])[0],
                          level=45, server_id=srv, server_name=sv.name_of(srv), region=region)]
    return find


# ───── showcase: demo data around one real character, shown under another name (README screenshots) ─────
class ShowcaseSession(DemoSession):
    """--showcase Real=Alias: searching Alias finds the real character (live from NCSOFT, renamed to Alias)
    among made-up ones; their profile, gear and item details are live too. Everyone else is demo data."""

    def __init__(self, real: str, alias: str, live=None, slow: float = 1.0):
        """real may name a server too: Cynica@Kaisinel."""
        super().__init__(slow)
        import requests
        self.real, _, self.server = real.partition("@")
        self.alias = alias
        self.live = live or requests.Session()
        self._ids: set[str] = set()

    def _rename(self, v):
        if isinstance(v, str):
            return v.replace(self.real, self.alias)
        if isinstance(v, list):
            return [self._rename(x) for x in v]
        if isinstance(v, dict):
            return {k: self._rename(x) for k, x in v.items()}
        return v

    def _live(self, url, params, timeout):
        r = self.live.get(url, params=params, timeout=timeout or 10)
        r.raise_for_status()
        return _Resp(self._rename(r.json()))

    def get(self, url, params=None, timeout=None):
        p = dict(params or {})
        from urllib.parse import unquote
        cid = unquote(str(p.get("characterId", "")))
        if url != a.SEARCH_URL and cid and cid in self._ids:
            return self._live(url, params, timeout)
        if url == a.SEARCH_URL and p.get("keyword", "").casefold() == self.alias.casefold():
            data = super().get(url, params, timeout).json()
            ends = ["tte", "ius", "ine", "on", "ia", "rin"]
            for n, it in enumerate(data["list"]):         # the alias belongs to the real character alone
                plain = it["name"].replace("<strong>", "").replace("</strong>", "")
                if plain.casefold() == self.alias.casefold():
                    it["name"] += ends[(n + len(p.get("region", ""))) % len(ends)]
            if int(p.get("page", 1)) == 1:
                try:
                    found = self._live(url, {**p, "keyword": self.real}, timeout).json().get("list") or []
                except Exception:  # noqa: BLE001 - offline: plain demo data
                    found = []
                for it in found:
                    plain = it["name"].replace("<strong>", "").replace("</strong>", "")
                    if plain == self.alias and not self._ids and (
                            not self.server or str(it.get("serverName", "")).casefold() == self.server.casefold()):
                        self._ids.add(unquote(it["characterId"]))
                        data["list"].insert(0, it)
                        data["pagination"]["total"] += 1
            return _Resp(data)
        return super().get(url, params, timeout)


def seed_pvp(log) -> None:
    """--demo: a few days of fights against the demo Asmodians, for the PvP Log."""
    import random
    from .aion2api import class_pc_ids
    r = random.Random(7)
    now = time.time()
    foes = [(n, srv) for n, srv, _ in DEMO_NEARBY if srv // 1000 == 2] + [("Drevin", 2102), ("Kassia", 2101)]
    for name, srv in foes:
        cls = random.Random(name).choice(["Gladiator", "Templar", "Ranger", "Assassin", "Spiritmaster", "Sorcerer",
                                          "Cleric", "Chanter", "Brawler"])
        card = {"char_id": f"demo-{name}", "name": name, "race": 2, "pc_id": class_pc_ids([cls])[0], "level": 45,
                "server_id": srv, "server_name": sv.name_of(srv), "region": "nae", "class_name": cls,
                "key": f"{srv}:demo-{name}"}
        for _ in range(r.randint(2, 9)):
            kind = r.choices(["kill", "death", "assist"], [5, 3, 2])[0]
            ally = r.choice(["Aria", "Tamsin"])
            log.add(kind, "Luna", card, [ally] if kind == "assist" else [],
                    t=now - r.uniform(60, 40 * 86400) ** r.uniform(0.7, 1.0), by=ally if kind == "assist" else None)
    log.records.sort(key=lambda x: x["t"])
