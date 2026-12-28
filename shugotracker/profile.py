"""Full character profile: parsed from the info + equipment endpoints (the same data Shugo.GG's profile shows)."""
from __future__ import annotations

from dataclasses import dataclass, field

EQUIPMENT_URL = "https://aion2.plaync.com/api/character/equipment"
ITEM_URL = "https://aion2.plaync.com/api/character/equipment/item"      # one worn item in full (see ItemDetail)
DAEVANION_URL = "https://aion2.plaync.com/api/character/daevanion/detail"   # one board's nodes (see BoardDetail)

# Display groups for the gear tab, in the order the game's character window uses.
GEAR_MAIN = ["MainHand", "SubHand", "Helmet", "Shoulder", "Torso", "Pants", "Gloves", "Boots", "Cape", "Belt"]
GEAR_ACCESSORIES = ["Necklace", "Earring1", "Earring2", "Ring1", "Ring2", "Bracelet1", "Bracelet2",
                    "Amulet", "Rune1", "Rune2"]
GEAR_ARCANA = [f"Arcana{i}" for i in range(1, 11)]                 # slots 41-50


@dataclass
class Item:
    slot: str
    name: str
    grade: str
    enchant: int = 0
    exceed: int = 0
    icon: str | None = None
    item_id: int = 0
    level: int | None = None   # pets
    slot_pos: int = 0          # the slot number the item-detail call wants


@dataclass
class Skill:
    name: str
    category: str
    level: int
    equipped: bool
    acquired: bool
    icon: str | None = None
    need_level: int = 0
    skill_id: int = 0          # the game's ID: finds the description in skilldata


@dataclass
class Stat:
    type: str
    name: str
    value: int
    effects: list[str] = field(default_factory=list)

@dataclass
class Board:
    name: str
    opened: int
    total: int
    icon: str | None = None
    game_percent: int | None = None   # the game's own rounding
    board_id: int = 0                 # for its full layout (DAEVANION_URL)


@dataclass
class Title:
    name: str
    category: str
    grade: str
    effects: list[str] = field(default_factory=list)          # while it's the equipped title
    owned_effects: list[str] = field(default_factory=list)    # always on, just for owning it
    owned_percent: int | None = None
    owned: int | None = None              # titles of this category the character has
    total: int | None = None              # titles of this category in the game


# The game's names and order for the three title slots.
TITLE_CATEGORIES = {"Attack": "Offensive", "Defense": "Defensive", "Etc": "Other"}
_TITLE_ORDER = {name: i for i, name in enumerate(TITLE_CATEGORIES.values())}


@dataclass
class Profile:
    name: str = ""
    class_name: str = ""
    level: int = 0
    race: int = 0
    server_id: int = 0
    server_name: str = ""
    legion: str | None = None
    title: str | None = None
    gender: str | None = None
    combat_power: int | None = None
    gear_score: int | None = None
    portrait: str | None = None
    stats: list[Stat] = field(default_factory=list)
    gear: dict[str, Item] = field(default_factory=dict)
    skins: list[Item] = field(default_factory=list)
    wing: Item | None = None
    wing_stats: dict | None = None    # what the wings give (wingdata.py): NCSOFT only names them
    wing_skin: Item | None = None
    pet: Item | None = None
    skills: list[Skill] = field(default_factory=list)
    boards: list[Board] = field(default_factory=list)
    titles: list[Title] = field(default_factory=list)
    titles_owned: int | None = None
    titles_total: int | None = None
    equipment_error: str | None = None
    equipment_pending: bool = False   # info arrived, gear/skills/cosmetics still loading
    cached_at: float | None = None    # set when this copy came from the cache


def _item(d: dict | None, slot: str | None = None) -> Item | None:
    # NCSOFT sends an empty placeholder (no name, no icon) for things a character doesn't have
    if not d or not (d.get("name") or d.get("icon")):
        return None
    return Item(slot=slot or d.get("slotPosName") or "", name=d.get("name") or "?", grade=d.get("grade") or "Common",
                enchant=int(d.get("enchantLevel") or 0), exceed=int(d.get("exceedLevel") or 0),
                icon=d.get("icon"), item_id=int(d.get("id") or 0),
                level=int(d["level"]) if d.get("level") is not None else None, slot_pos=int(d.get("slotPos") or 0))


def _portrait(img):
    """profileImage is sometimes a path on NCSOFT's image host rather than a full URL."""
    if not img:
        return None
    return ("https://profileimg.plaync.com" + img) if img.startswith("/") else img


def parse_profile(info: dict, equipment: dict | None) -> Profile:
    prof = info.get("profile") or {}
    p = Profile(
        name=prof.get("characterName") or "",
        class_name=prof.get("className") or "",
        level=int(prof.get("characterLevel") or 0),
        race=int(prof.get("raceId") or 0),
        server_id=int(prof.get("serverId") or 0),
        server_name=prof.get("serverName") or "",
        legion=prof.get("regionName") or None,     # the API calls the legion "regionName"
        title=prof.get("titleName") or None,
        gender=prof.get("genderName") or None,
        combat_power=int(prof["combatPower"]) if prof.get("combatPower") is not None else None,
        portrait=_portrait(prof.get("profileImage")),
    )
    if p.class_name == "Elementalist":
        p.class_name = "Spiritmaster"
    for st in (info.get("stat") or {}).get("statList") or []:
        if st.get("type") == "ItemLevel":
            p.gear_score = int(st.get("value") or 0) or None
            continue
        p.stats.append(Stat(type=st.get("type") or "", name=st.get("name") or "", value=int(st.get("value") or 0),
                            effects=list(st.get("statSecondList") or [])))
    for b in (info.get("daevanion") or {}).get("boardList") or []:
        p.boards.append(Board(name=b.get("name") or "", opened=int(b.get("openNodeCount") or 0),
                              total=int(b.get("totalNodeCount") or 0), icon=b.get("icon"),
                              game_percent=int(b["openPercent"]) if b.get("openPercent") is not None else None,
                              board_id=int(b.get("id") or 0)))
    tinfo = info.get("title") or {}
    p.titles_owned, p.titles_total = tinfo.get("ownedCount"), tinfo.get("totalCount")
    for t in tinfo.get("titleList") or []:
        cat = t.get("equipCategory") or ""
        p.titles.append(Title(name=t.get("name") or "", category=TITLE_CATEGORIES.get(cat, cat),
                              grade=t.get("grade") or "", owned_percent=t.get("ownedPercent"),
                              owned=t.get("ownedCount"), total=t.get("totalCount"),
                              effects=[e.get("desc", "") for e in (t.get("equipStatList") or [])],
                              owned_effects=[e.get("desc", "") for e in (t.get("statList") or [])]))
    p.titles.sort(key=lambda t: _TITLE_ORDER.get(t.category, len(_TITLE_ORDER)))
    if equipment:
        eq = equipment.get("equipment") or {}
        for d in eq.get("equipmentList") or []:
            it = _item(d)
            if it:
                p.gear[it.slot] = it
        p.skins = [i for i in (_item(d) for d in eq.get("skinList") or []) if i]
        pw = equipment.get("petwing") or {}
        p.wing, p.wing_skin, p.pet = _item(pw.get("wing"), "Wings"), _item(pw.get("wingSkin"), "Wing skin"), \
            _item(pw.get("pet"), "Pet")
        if p.wing:
            from . import wingdata
            p.wing_stats = wingdata.stats(p.wing.item_id, p.wing.enchant)
        if p.pet:
            p.pet.grade = p.pet.grade or "Common"
        for s in (equipment.get("skill") or {}).get("skillList") or []:
            p.skills.append(Skill(name=s.get("name") or "", category=s.get("category") or "",
                                  level=int(s.get("skillLevel") or 0), equipped=bool(s.get("equip")),
                                  acquired=bool(s.get("acquired")), icon=s.get("icon"),
                                  need_level=int(s.get("needLevel") or 0), skill_id=int(s.get("id") or 0)))
    return p


@dataclass
class ItemDetail:
    """One worn item in full, from ITEM_URL: stats, mana stones, theostone, Arcana linked skills and set."""
    item_level: int | None = None
    category: str = ""
    equip_level: int | None = None
    max_enchant: int | None = None
    max_exceed: int | None = None
    main_stats: list[tuple[str, str, str]] = field(default_factory=list)    # (name, value, extra from enchanting)
    main_min: dict[str, str] = field(default_factory=dict)                  # stat name -> low end (Attack 354–442)
    exceed_stats: list[tuple[str, str]] = field(default_factory=list)       # from exceeding: shown in orange
    soul_bind: str = ""                                                     # Soul Binding Rate, e.g. "98.8"
    costumes: list[str] = field(default_factory=list)                       # appearance options
    # soul imprint: (name, value, added) — added: the extra roll a Philosopher's Stone put on (the game shows it purple)
    sub_stats: list[tuple] = field(default_factory=list)
    mana_slots: int = 0
    mana_stones: list[tuple[str, str, str, str]] = field(default_factory=list)   # (name, value, grade, icon)
    theo_slots: int = 0
    theostones: list[tuple[str, str]] = field(default_factory=list)   # (effect, grade)
    linked_skills: list[tuple[str, int, str]] = field(default_factory=list)  # (skill, level, icon)
    set_name: str = ""
    set_equipped: int = 0
    set_size: int = 0
    set_bonuses: list[tuple[int, list[str]]] = field(default_factory=list)  # (pieces needed, effects)


def _stone_text(d) -> str:
    """A theostone entry, whatever shape it comes in: its description, else name + value."""
    if isinstance(d, str):
        return d
    if not isinstance(d, dict):
        return ""
    desc = d.get("desc") or d.get("description") or ""
    if isinstance(desc, list):
        desc = " ".join(str(x) for x in desc)
    name = d.get("name") or ""
    value = d.get("value") or ""
    return str(desc or f"{name} {value}".strip())


def parse_item_detail(d: dict) -> ItemDetail:
    d = d.get("data", d) if isinstance(d, dict) else {}
    num = lambda v: int(v) if isinstance(v, (int, float)) or (isinstance(v, str) and v.isdigit()) else None  # noqa: E731
    det = ItemDetail(item_level=num(d.get("level")), category=d.get("categoryName") or "",
                     equip_level=num(d.get("equipLevel")), max_enchant=num(d.get("maxEnchantLevel")),
                     max_exceed=num(d.get("maxExceedEnchantLevel")),
                     mana_slots=num(d.get("magicStoneSlotCount")) or 0, theo_slots=num(d.get("godStoneSlotCount")) or 0)
    for st in d.get("mainStats") or []:
        extra = str(st.get("extra") or "")
        name, value = st.get("name") or "", str(st.get("value") or "")
        if st.get("exceed"):
            det.exceed_stats.append((name, value))
            continue
        det.main_stats.append((name, value, "" if extra in ("", "0") else extra))
        if st.get("minValue") not in (None, "", value):
            det.main_min[name] = str(st["minValue"])
    det.soul_bind = str(d.get("soulBindRate") or "")
    det.costumes = [str(x) for x in d.get("costumes") or [] if x]
    det.sub_stats = [(st.get("name") or "", str(st.get("value") or ""), bool(st.get("added")))
                     for st in d.get("subStats") or []]
    det.sub_stats.sort(key=lambda st: st[2])              # a Philosopher's Stone's line always last (stable otherwise)
    det.mana_stones = [(m.get("name") or "", str(m.get("value") or ""), m.get("grade") or "", m.get("icon") or "")
                       for m in sorted(d.get("magicStoneStat") or [], key=lambda m: m.get("slotPos") or 0)]
    theo = d.get("godStoneStat") or []
    det.theostones = [(t, (x.get("grade") or "") if isinstance(x, dict) else "")
                      for x in (theo if isinstance(theo, list) else [theo]) if (t := _stone_text(x))]
    det.linked_skills = [(sk.get("name") or "", int(sk.get("level") or 0), sk.get("icon") or "")
                         for sk in d.get("subSkills") or []]
    st = d.get("set") or d.get("SetItem") or {}
    if st.get("name"):
        det.set_name, det.set_equipped = st["name"], int(st.get("equippedCount") or 0)
        det.set_size = len(st.get("items") or [])
        det.set_bonuses = [(int(b.get("degree") or 0), list(b.get("descriptions") or [])) for b in st.get("bonuses") or []]
    return det


# ───── Daevanion board layout ─────
@dataclass
class Node:
    row: int                 # 1-15, like the game's grid
    col: int
    kind: str                # "Stat", "SkillLevel" or "Start"
    grade: str               # Common / Rare / Legend / Unique ("None" for Start)
    name: str
    opened: bool
    effects: list[str] = field(default_factory=list)


@dataclass
class BoardDetail:
    nodes: list[Node] = field(default_factory=list)          # only real nodes (the grid's empty cells left out)
    stat_effects: list[str] = field(default_factory=list)    # everything the opened nodes add, summed by the game
    skill_effects: list[str] = field(default_factory=list)

    @property
    def opened(self) -> int:
        return sum(n.opened for n in self.nodes)


def open_count(raw: dict) -> int:
    """How many nodes a saved board response has open (to tell whether the board has changed since)."""
    return sum(1 for n in (raw or {}).get("nodeList") or [] if n.get("open"))


def parse_board(raw: dict) -> BoardDetail:
    d = BoardDetail()
    for n in (raw or {}).get("nodeList") or []:
        kind = n.get("type") or "None"
        if kind == "None":
            continue
        d.nodes.append(Node(row=int(n.get("row") or 0), col=int(n.get("col") or 0), kind=kind,
                            grade=n.get("grade") or "None", name=n.get("name") or "", opened=bool(n.get("open")),
                            effects=[e["desc"] for e in n.get("effectList") or [] if e.get("desc")]))
    d.stat_effects = [e["desc"] for e in (raw or {}).get("openStatEffectList") or [] if e.get("desc")]
    d.skill_effects = [e["desc"] for e in (raw or {}).get("openSkillEffectList") or [] if e.get("desc")]
    return d
