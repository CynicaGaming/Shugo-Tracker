// A character's profile, laid out like the game's windows. The whole profile (info, gear, every item's details)
// is loaded before it's shown, so tabs and tooltips never wait.
import { MOBILE, call, on, track, trackTime } from "./bridge.js";
import { CLASS_COLORS, GRADE_COLORS, ICONS, REGION_NAMES, clear, fmtDelta, fmtInt, gradeColor, h, num, statDeltas } from "./dom.js";
import { closeMenus } from "./menu.js";

const TABS = ["Gear", "Skills", "Daevanion", "Stats", "Cosmetics", "Titles"];
const GEAR_MAIN = ["MainHand", "SubHand", "Helmet", "Shoulder", "Torso", "Pants", "Gloves", "Boots", "Cape", "Belt"];
const GEAR_ACC = ["Necklace", "Earring1", "Earring2", "Ring1", "Ring2", "Bracelet1", "Bracelet2", "Amulet", "Rune1", "Rune2"];
const GEAR_ARCANA = Array.from({ length: 10 }, (_, i) => `Arcana${i + 1}`);
const SLOT_NAMES = { MainHand: "Main Hand", SubHand: "Off Hand", Earring1: "Earring", Earring2: "Earring", Ring1: "Ring",
  Ring2: "Ring", Bracelet1: "Bracelet", Bracelet2: "Bracelet", Rune1: "Rune", Rune2: "Rune", Cape: "Cloak", Torso: "Chest",
  Pants: "Legs" };
const slotName = (s) => SLOT_NAMES[s] || (s.startsWith("Arcana") ? "Arcana" : s);
// Main stats, in the game's names; the deity stats with the game's own descriptions (shown on hover).
// the game's clockwise order, with what each does (shown on hover)
const PRIMARY = [
  ["STR", "Might", "Increase Attack."],
  ["DEX", "Dexterity", "Increase Evasion, Block, and Critical Hit Resist."],
  ["AGI", "Precision", "Increase Accuracy and Critical Hit."],
  ["WIS", "Willpower", "Increase Status Effect Resist."],
  ["INT", "Intelligence", "Increase Status Effect Chance."],
  ["CON", "Constitution", "Increase HP."],
];
const DEITY = [
  ["Destruction", "Zikel", "Increase Attack and Perfect Resist."],
  ["Death", "Triniel", "Increase Critical Hit and Regeneration Penetration."],
  ["Wisdom", "Lumiel", "Reduce MP Consumption and increase Double Chance."],
  ["Destiny", "Marchutan", "Increase MP and Endurance Chance."],
  ["Space", "Israphel", "Increase Move Speed and Block Chance."],
  ["Time", "Siel", "Increase Combat Speed and Double Resist."],
  ["Life", "Yustiel", "Increase HP and Regeneration Activation Chance."],
  ["Illusion", "Kaisinel", "Reduce Cooldown and increase Endurance Penetration."],
  ["Freedom", "Vaizel", "Increase Accuracy and Evasion."],
  ["Justice", "Nezekan", "Increase Defense and Perfect activation chance."],
];
const SKILL_CATS = [["Active", "Active"], ["Passive", "Passive"], ["Dp", "Stigma"]];
const dkey = (it) => `${it.slot}|${it.item_id}|${it.enchant}`;
const worn = (p) => [...GEAR_MAIN, ...GEAR_ACC, ...GEAR_ARCANA].map((s) => p.gear?.[s]).filter((it) => it && it.slot_pos && it.item_id);

let tipEl = null, outSeq = 0;
function hideLocalTip() { tipEl?.remove(); tipEl = null; }
function hideTip() { hideLocalTip(); outSeq++; window.shugo?.tip?.hide(); }
/** Item tooltips go in their own window beside this one, so they never cover the gear; inside the window only
 *  when there's no room on either side of it. */
async function showTipOutside(el, x, y, screenY) {
  const seq = ++outSeq;
  el.classList.add("tip");
  const ok = window.shugo?.tip && !window.tipsInWindow
    ? await window.shugo.tip.show(el.outerHTML, screenY).catch(() => false) : false;
  if (seq !== outSeq) return;
  hideLocalTip();
  if (!ok) showTip(el, x, y);
}
function showTip(el, x, y, side = "right") {
  hideLocalTip();
  el.classList.add("tip");
  el.style.position = "fixed";                         // (item cards are made static, for the tooltip window)
  document.body.append(el);
  tipEl = el;
  const r = el.getBoundingClientRect();
  if (MOBILE) {                                        // a phone: across the middle, clear of your finger
    el.style.left = `${Math.max(4, (innerWidth - r.width) / 2)}px`;
    el.style.top = `${Math.max(4, Math.min(y < innerHeight / 2 ? y + 40 : y - r.height - 40, innerHeight - r.height - 4))}px`;
    return;
  }
  let left = side === "right" ? x + 16 : x - r.width - 16;
  if (left + r.width > innerWidth - 4) left = x - r.width - 16;
  if (left < 4) left = Math.min(innerWidth - r.width - 4, x + 16);
  el.style.left = `${Math.max(4, left)}px`;
  el.style.top = `${Math.max(4, Math.min(y - 20, innerHeight - r.height - 4))}px`;
}
const smallTip = (title, lines, foot) => h("div.small", {}, h("div.t", {}, title), lines.map((l) => h("div.l", {}, l)),
  foot ? h("div.f", {}, foot) : null);

export class ProfileView {
  constructor(app, c) {
    this.app = app;
    this.c = c;
    this.profile = null;
    this.error = null;
    this.ready = false;
    this.details = new Map();          // dkey -> ItemDetail | false
    this.mine = null;                  // your profile (Alt-compare)
    this.myDetails = new Map();
    this.boards = new Map();
    this.tab = TABS.includes(app.S.cfg.profile_tab) ? app.S.cfg.profile_tab : "Gear";
    this.started = performance.now();
    this.el = h("div.profile");
    this.head = h("div");
    this.tabsEl = h("div.ptabs");
    this.body = h("div.pbody");
    this.el.append(this.head, this.tabsEl, this.body);
    this.offs = [on("profile", (d) => this.onProfile(d))];
    this.paintHead();
    this.paintTabs();
    this.paintBody();
    call("profile.open", { key: c.key });
    this.loadMine();
  }

  destroy() { this.offs.forEach((f) => f()); hideTip(); this.stopAlt(); this.dead = true; }

  /* ───── data ───── */
  onProfile(d) {
    if (this.dead) return;
    if (d.key === this.c.key) {
      if (d.error && this.profile) return;            // keep what we have
      Object.assign(this.c, d.char || {});
      this.profile = d.profile; this.error = d.error;
      this.paintHead();
      if (this.profile && !this.profile.equipment_pending) this.loadItems();
      else this.paintBody();
    } else if (d.key === this.mineKey && d.profile && !d.profile.equipment_pending) {
      this.mine = d.profile;
      if (this.ready) this.loadMyItems();
    }
  }

  async loadItems() {
    const p = this.profile;
    const items = worn(p);
    this.total = items.length;
    const want = items.filter((it) => !this.details.has(dkey(it)));
    if (!this.ready) this.paintBody();
    await Promise.all(want.map(async (it) => {
      try { this.details.set(dkey(it), (await call("item.detail", { key: this.c.key, item: it })) || false); }
      catch { this.details.set(dkey(it), false); }
      if (!this.ready) this.paintRing();
    }));
    if (this.dead || p !== this.profile) return;
    const first = !this.ready;
    this.ready = true;
    if (first) trackTime("profile_ms", performance.now() - this.started);
    this.built = {};
    this.paintBody();
    if (first) this.loadMyItems();
  }

  async loadMine() {
    const me = this.app.myChar();
    if (!me || me.key === this.c.key) { this.mineKey = null; this.mine = null; return; }
    const c = await call("my.character");
    if (!c || this.dead) return;
    this.mineKey = c.key;
    call("profile.open", { key: c.key });
  }
  myChanged() { this.mine = null; this.myDetails.clear(); this.loadMine(); }

  loadMyItems() {
    if (!this.mine || !this.mineKey) return;
    for (const it of worn(this.mine)) {
      if (this.myDetails.has(dkey(it))) continue;
      this.myDetails.set(dkey(it), null);
      call("item.detail", { key: this.mineKey, item: it }).then((d) => this.myDetails.set(dkey(it), d || false)).catch(() => {});
    }
  }

  /* ───── header, stat strip, tabs ───── */
  paintHead() {
    const c = this.c, p = this.profile || {};
    const cls = p.class_name || c.class_name || "Unknown";
    const race = p.race || c.race;
    const server = p.server_name || c.server_name;
    const legion = p.legion || c.legion;
    const fav = this.app.S.favorites.some((f) => f.key === c.key);
    const portrait = p.portrait || c.portrait;
    const bits = [h("span.cls", { style: { color: CLASS_COLORS[cls] || "var(--dim)" } }, cls),
      ` · Lv ${p.level || c.level || "?"}`, server ? ` · ${server} · ${REGION_NAMES[c.region] || c.region}` : "",
      race ? ` · ${race === 1 ? "Elyos" : "Asmodian"}` : ""];
    const wait = this.profile ? "—" : "…";
    clear(this.head).append(
      h("div.phead", {},
        portrait ? h("img.portrait", { src: portrait, onError: (e) => e.target.replaceWith(h("div.portrait")) }) : h("div.portrait"),
        h("div.who", {},
          h("div.name", {}, p.name || c.name, legion ? h("span.legion", {}, `<${legion}>`) : null),
          p.title ? h("div.title", {}, p.title) : null,
          h("div.line", {}, ...bits)),
        h("button.iconbtn", { html: ICONS.refresh, onClick: () => this.reload() }),
        h("button.iconbtn", { class: fav ? "on" : "", html: fav ? ICONS.starFill : ICONS.star, onClick: () => this.app.toggleFavorite(c) })),
      h("div.statstrip", {},
        h("div", {}, h("small", {}, "Combat Power"), h("b.cp", {}, (p.combat_power ?? c.combat_power) != null ? fmtInt(p.combat_power ?? c.combat_power) : wait)),
        h("div", {}, h("small", {}, "Gear Score"), h("b", {}, (p.gear_score ?? c.gear_score) != null ? fmtInt(p.gear_score ?? c.gear_score) : wait)),
        h("div", {}, h("small", {}, "Level"), h("b", {}, p.level || c.level || wait))));
  }
  paintStar() { this.paintHead(); }

  paintTabs() {
    clear(this.tabsEl);
    for (const t of TABS) this.tabsEl.append(h("button.tab", { class: t === this.tab ? "on" : "", onClick: () => this.show(t) }, t));
  }

  show(t) {
    if (t !== this.tab) track(`ptab_${t.toLowerCase()}`);
    this.tab = t;
    this.app.save("profile_tab", t);
    this.paintTabs();
    this.paintBody();
  }

  reload() {
    this.details.clear(); this.boards.clear();
    this.profile = null; this.error = null; this.ready = false;
    this.paintHead(); this.paintBody();
    call("profile.open", { key: this.c.key, force: true });
  }

  /* ───── body ───── */
  paintBody() {
    hideTip();
    const b = clear(this.body);
    b.scrollTop = 0;
    if (this.error && !this.profile) {
      b.append(h("div.empty", {}, h("div", {}, h("b", {}, "Couldn't load this profile"), this.error,
        h("div", { style: { marginTop: "12px" } }, h("button.btn.gold", { onClick: () => this.reload() }, "Try Again")))));
      return;
    }
    if (!this.ready) { b.append(this.ringEl = this.ring()); this.paintRing(); return; }
    this.built ||= {};
    if (!this.built[this.tab]) this.built[this.tab] = this[`tab${this.tab}`](this.profile);
    b.append(this.built[this.tab]);
  }

  ring() {
    const R = 22, C = 2 * Math.PI * R;
    const svg = h("div", { html: `<svg class="ring" width="56" height="56" viewBox="0 0 56 56"><circle class="bg" cx="28" cy="28" r="${R}"/><circle class="fg" cx="28" cy="28" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C * 0.72}"/></svg>` });
    this.ringC = C;
    return h("div.loading", {}, svg, this.ringText = h("div", {}, "Loading profile…"));
  }
  paintRing() {
    if (!this.ringEl) return;
    const ring = this.ringEl.querySelector(".ring"), fg = this.ringEl.querySelector(".fg");
    if (!this.profile || this.profile.equipment_pending) { ring.classList.add("spin"); return; }
    const items = worn(this.profile);
    const done = items.filter((it) => this.details.has(dkey(it))).length;
    ring.classList.remove("spin");
    fg.style.strokeDashoffset = String(this.ringC * (1 - (done + 2) / (items.length + 2)));
    this.ringText.textContent = `Loading gear  ${done} / ${items.length}`;
  }

  /* ───── Gear: the equipment window ───── */
  tile(it, size = 42) {
    if (!it) return h("div.itile.vacant", { style: { width: `${size}px`, height: `${size}px` } });
    return h("div.itile", { style: { "--g": gradeColor(it.grade), width: `${size}px`, height: `${size}px` } },
      it.icon ? h("img", { src: it.icon, loading: "lazy" }) : null,
      it.exceed ? h("span.exc", {}, `✦${it.exceed}`) : null,
      it.enchant ? h("span.ench", {}, `+${it.enchant}`) : null);
  }

  tabGear(p) {
    const out = h("div");
    if (p.equipment_error) return h("div.empty", {}, "Couldn't load gear");
    const col = (title, slots) => {
      const c = h("div", {}, h("div.bar", {}, title));
      for (const s of slots) {
        const it = s === "Wings" ? p.wing : p.gear[s];
        const row = h("div.slot", {}, this.tile(it),
          h("div.txt", {}, it ? h("div.n", { style: { color: gradeColor(it.grade) } }, it.name) : h("div.n", { style: { color: "var(--faint)" } }, slotName(s)),
            it ? h("div.s", {}, `${slotName(s)} · ${it.grade}`) : null));
        if (it?.slot_pos) this.itemHover(row, it);
        else if (s === "Wings" && it) this.wingHover(row, it, p.wing_stats);
        c.append(row);
      }
      return c;
    };
    out.append(h("div.gear", {}, col("Equipment", [...GEAR_MAIN, "Wings"]), col("Accessories", GEAR_ACC)));
    const arcana = GEAR_ARCANA.map((s) => p.gear[s]).filter(Boolean);
    if (arcana.length) {
      const row = h("div.arcana");
      for (const it of arcana) {
        const card = h("div.acard", { style: { "--g": gradeColor(it.grade) } }, it.icon ? h("img", { src: it.icon }) : null,
          it.enchant ? h("span.ench", {}, `+${it.enchant}`) : null);
        this.itemHover(card, it);
        row.append(card);
      }
      out.append(h("div.bar", {}, "Arcana"), row);
    }
    return out;
  }

  itemHover(el, it) {
    el.addEventListener("mouseenter", (e) => { track("tooltip"); this.hoverItem = { it, el, x: e.clientX, y: e.clientY, sy: e.screenY }; this.altState = false; this.drawItemTip(); this.startAlt(); });
    el.addEventListener("mousemove", (e) => { if (this.hoverItem) { this.hoverItem.x = e.clientX; this.hoverItem.y = e.clientY; this.hoverItem.sy = e.screenY; } });
    el.addEventListener("mouseleave", () => { this.hoverItem = null; this.stopAlt(); hideTip(); });
  }

  startAlt() {
    this.stopAlt();
    if (MOBILE) return;                                 // (no Alt key on a phone)
    const onKey = (e) => { if (e.key === "Alt") { e.preventDefault(); this.setAlt(e.type === "keydown"); } };
    addEventListener("keydown", onKey); addEventListener("keyup", onKey);
    const poll = setInterval(async () => {                 // Alt while the game has focus: ask Windows
      const v = await call("alt").catch(() => null);
      if (v != null) this.setAlt(v);
    }, 90);
    this._alt = () => { removeEventListener("keydown", onKey); removeEventListener("keyup", onKey); clearInterval(poll); };
  }
  stopAlt() { this._alt?.(); this._alt = null; }
  setAlt(v) { if (v !== this.altState) { this.altState = v; if (v && this.hoverItem) track("compare"); if (this.hoverItem) this.drawItemTip(); } }

  drawItemTip() {
    const { it, x, y, sy } = this.hoverItem;
    const det = this.details.get(dkey(it));
    const me = this.mine && this.mineKey;
    if (MOBILE) { this.drawPhoneTip(it, det, me, x, y); return; }
    if (this.altState && me) {
      const my = this.mine.gear?.[it.slot];
      const myDet = my ? this.myDetails.get(dkey(my)) : null;
      const deltas = det && myDet ? statDeltas(myDet, det) : null;
      // side by side: "Equipped" is the top of your item's card, and the other item starts level with your item
      const heading = `Equipped  ·  ${this.app.myChar()?.name || ""}`;
      const spacer = h("div.itip.spacer", {}, h("div.heading", {}, heading.toUpperCase()));
      const wrap = h("div.cmp", {},
        h("div.cmpcol", {}, spacer, itemTip(it, det, { deltas })),
        h("div.cmpcol", {}, my ? itemTip(my, myDet, { heading })
          : h("div.tip", { style: { position: "static", width: "300px" } }, h("div.itip", {}, h("div.heading", {}, heading.toUpperCase()),
            h("div.body.faint", { style: { padding: "10px 12px" } }, "Nothing equipped in this slot")))));
      showTipOutside(wrap, x, y, sy);
    } else {
      showTipOutside(itemTip(it, det, { hint: !!me }), x, y, sy);
    }
  }

  /** On a phone (no Alt, no room side by side): the item, with ▲/▼ against what you wear in that slot, and a
   *  switch on top to flip to your own item. */
  drawPhoneTip(it, det, me, x, y) {
    const mineHere = me && this.mineKey !== this.c.key;
    if (this.tipFor !== it) { this.tipFor = it; this.tipSide = "item"; }
    const my = mineHere ? this.mine.gear?.[it.slot] : null;
    const myDet = my ? this.myDetails.get(dkey(my)) : null;
    const name = this.app.myChar()?.name || "";
    let card;
    if (this.tipSide === "mine") {
      card = my ? itemTip(my, myDet)
        : h("div.tip", { style: { position: "static" } }, h("div.itip", {},
          h("div.body.faint", { style: { padding: "14px 12px" } }, "Nothing equipped in this slot")));
    } else {
      card = itemTip(it, det, { deltas: det && myDet ? statDeltas(myDet, det) : null });
    }
    const side = (key, label) => h("button", { class: this.tipSide === key ? "on" : "",
      onClick: (e) => { e.stopPropagation(); if (key === "mine" && this.tipSide !== key) track("compare"); this.tipSide = key; this.drawItemTip(); } }, label);
    const wrap = h("div.ptip", {}, mineHere ? h("div.tipseg", {}, side("item", this.c.name || "This Item"), side("mine", `Equipped · ${name}`)) : null, card);
    showTip(wrap, x, y);
  }

  /* ───── Stats: the Stat Info window's Main Stats ───── */
  tabStats(p) {
    const by = Object.fromEntries((p.stats || []).map((st) => [st.type, st]));
    const tip = (el, title, desc, st) => {
      const fx = (st?.effects || []).map((x) => x.replace(/ increase(?= [+-])/i, ""));      // "Attack increase +5%" -> "Attack +5%"
      el.addEventListener("mouseenter", (e) => showTip(smallTip(title, desc ? [desc] : [], fx.join("  ·  ") || null), e.clientX, e.clientY));
      el.addEventListener("mouseleave", hideTip);
      return el;
    };
    const prim = h("div.mstats");
    for (const [type, name, desc] of PRIMARY) {
      const st = by[type], v = st?.value || 0;
      prim.append(tip(h("div.mstat", { class: v ? "" : "zero" }, h("span.n", {}, name), h("b", {}, fmtInt(v))), name, desc, st));
    }
    const gods = h("div.dstats");                       // bars out of 100 (50 is halfway)
    for (const [type, god, desc] of DEITY) {
      const v = by[type]?.value || 0;
      gods.append(tip(h("div.dstat", { class: v ? "" : "zero" },
        h("div.top", {}, h("span.n", {}, type, h("i", {}, god)), h("b", {}, fmtInt(v))),
        h("div.meter", {}, h("span", { style: { width: `${Math.min(100, Math.max(0, v))}%` } }))),
      `${type} [${god}]`, desc, by[type]));
    }
    return h("div.statspage", {}, prim, gods);
  }


  /* ───── Skills: the Skill window's Mastery / Stigma grids ───── */
  tabSkills(p) {
    const out = h("div");
    if (p.equipment_error) return h("div.empty", {}, "Couldn't load skills");
    for (const [cat, title] of SKILL_CATS) {
      const skills = (p.skills || []).filter((s) => s.category === cat)
        .sort((a, b) => (b.equipped - a.equipped) || (b.level - a.level) || (a.need_level - b.need_level));
      if (!skills.length) continue;
      out.append(h("div.bar", {}, title));
      const grid = h("div.sgrid");
      for (const s of skills) {
        const stigmaOn = cat === "Dp" && s.level >= 1;
        const t = h("div.stile", { class: [stigmaOn && "on", !s.level && "unlearned"].filter(Boolean).join(" ") },
          s.icon ? h("img", { src: s.icon, loading: "lazy" }) : null,
          s.level || cat === "Dp" ? h("span.lv", {}, `Lv. ${s.level}`) : null);
        this.skillHover(t, () => s);
        grid.append(t);
      }
      out.append(grid);
    }
    return out;
  }

  /* ───── Daevanion: the board window ───── */
  tabDaevanion(p) {
    const out = h("div");
    const boards = p.boards || [];
    if (!boards.length) return h("div.empty", {}, "No Boards Opened");
    const sel = boards.find((b) => b.name === this.app.S.cfg.daevanion_board) || boards[0];
    const tabs = h("div.btabs");
    const pct = (b) => b.game_percent ?? (b.total ? Math.round(100 * b.opened / b.total) : 0);
    for (const b of boards) {
      tabs.append(h("button.tab", { class: b === sel ? "on" : "", onClick: () => { this.app.save("daevanion_board", b.name); this.built.Daevanion = null; this.paintBody(); } },
        b.name, h("small", {}, `${b.opened}/${b.total} · ${pct(b)}%`)));
    }
    const area = h("div");
    out.append(tabs, area);
    const draw = (d) => {
      clear(area);
      if (!d) { area.append(h("div.empty", {}, "Couldn't load this board")); return; }
      const skillOf = (n) => this.skillNamed(n.effects[0] || n.name);
      this.boardView ||= { zoom: 1 };                                     // (zoom kept while switching boards)
      const board = boardEl(d, (el, n) => this.skillHover(el, () => skillOf(n)), { cls: p.class_name || this.c.class_name, skillIcon: (n) => skillOf(n)?.icon, view: this.boardView });
      // Search: matching nodes glow and blink; the query stays while you switch boards.
      // Search: a spyglass in the panel's corner opens the box; matching nodes glow and blink. The query stays
      // while you switch boards; Escape (or emptying it and clicking away) folds it back.
      const count = h("span.bhits");
      const input = h("input", { placeholder: "Search Nodes", value: this.boardQuery || "", spellcheck: "false",
        onInput: (e) => { this.boardQuery = e.target.value; find(); },
        onKeydown: (e) => { if (e.key === "Escape") { this.boardQuery = ""; input.value = ""; find(); fold(false); } },
        onBlur: () => { if (!this.boardQuery) fold(false); } });
      const finder = h("div.bfind", {},
        h("button.iconbtn.bspy", { title: "Search Nodes", html: ICONS.search, onClick: () => { const open = !finder.classList.contains("open"); fold(open); if (open) input.focus(); } }),
        input, count,
        h("button.iconbtn.bclear", { title: "Clear Search", html: ICONS.close, onClick: () => { this.boardQuery = ""; input.value = ""; find(); fold(false); } }));
      const fold = (open) => finder.classList.toggle("open", open);
      const find = () => { const n = board.find(this.boardQuery || ""); count.textContent = this.boardQuery ? `${n} ${n === 1 ? "Node" : "Nodes"}` : ""; };
      board.append(finder);
      area.append(board);
      fold(!!this.boardQuery);
      find();
      // Board Effect, like the game's: what the opened nodes add to skills, then to stats ("Pummel +1").
      const list = (title, lines, cls) => {
        if (!lines.length) return;
        area.append(h("div.bar", {}, title));
        area.append(h("div.fxlist", { class: cls }, lines.map((e) => {
          const m = e.match(/^(.*?)\s*([+-]\s?\d[\d.,]*%?)$/);
          const row = h("div", {}, h("span", {}, m ? m[1] : e), m ? h("b", {}, m[2].replace(/\s/g, "")) : null);
          if (cls === "skills") this.skillHover(row, () => this.skillNamed(e));
          return row;
        })));
      };
      list("Skill Effect", d.skill_effects, "skills");
      list("Stat Effect", d.stat_effects, "stats");
    };
    const have = this.boards.get(sel.board_id);
    if (have !== undefined) draw(have);
    else {
      area.append(h("div.loading", {}, "Loading board…"));
      call("board", { key: this.c.key, board_id: sel.board_id, opened: sel.opened }).then((d) => {
        this.boards.set(sel.board_id, d);
        if (!this.dead) draw(d);
      });
    }
    return out;
  }

  /* ───── Cosmetics: Wings, Pets, Closet ───── */
  tabCosmetics(p) {
    const out = h("div");
    if (p.equipment_error) return h("div.empty", {}, "Couldn't load cosmetics");
    const item = (it, label) => h("div.slot", {}, this.tile(it),
      h("div.txt", {}, h("div.n", { style: { color: gradeColor(it.grade) } }, it.name),
        h("div.s", {}, [label, it.grade, it.level ? `Lv ${it.level}` : ""].filter(Boolean).join(" · "))));
    if (p.wing_skin) out.append(h("div.bar", {}, "Wing Appearance"), h("div.cgrid", {}, item(p.wing_skin, "Wing Appearance")));   // (the wings themselves: Gear)
    if (p.pet) out.append(h("div.bar", {}, "Pet"), h("div.cgrid", {}, item(p.pet, "Pet")));
    if (p.skins?.length) out.append(h("div.bar", {}, "Closet", h("span.extra", {}, `${p.skins.length} items`)),
      h("div.cgrid", {}, p.skins.map((it) => item(it, slotName(it.slot)))));
    return out;
  }

  /** Hovering `el` shows a skill's tooltip (what it does at this character's level), the same everywhere:
   *  the Skills tab, Daevanion's skill nodes and its Skill Effect list. `get` returns the skill. */
  skillHover(el, get) {
    const p = this.profile;
    const show = async (e) => {
      const s = get(), pos = { x: e.clientX, y: e.clientY };
      if (!s) return;
      el._hover = true;
      const info = await call("skill", { skill_id: s.skill_id || 0, level: s.level || 1, name: s.name, cls: p.class_name }).catch(() => null);
      if (el._hover) showTip(skillTip(s, info), pos.x, pos.y);
    };
    el.addEventListener("mouseenter", show);
    el.addEventListener("click", show);                  // (a click shows it too, e.g. after the tip was dismissed)
    el.addEventListener("mouseleave", () => { el._hover = false; hideTip(); });
  }

  /** Wings: no item detail from NCSOFT, so the tooltip shows the bundled stats (wingdata.py). Tap on a phone. */
  wingHover(el, it, ws) {
    const show = (e) => showTip(wingTip(it, ws), e.clientX, e.clientY);
    el.addEventListener("mouseenter", show);
    el.addEventListener("click", show);                  // (a phone's tap)
    el.addEventListener("mouseleave", () => hideTip());
  }

  /** The character's skill called `name` ("Skill Level Up - Annihilate", "Annihilate +1" and "Annihilate" all work). */
  skillNamed(name) {
    const n = String(name || "").replace(/^Skill Level Up - /, "").replace(/\s*[+-]\d+$/, "").trim();
    return (this.profile.skills || []).find((s) => s.name === n) || (n ? { name: n, category: "", level: 0 } : null);
  }

  /* ───── Titles: the Progression tab's title cards ───── */
  tabTitles(p) {
    const out = h("div");
    out.append(h("div.bar", {}, "Title", p.titles_total ? h("span.extra", {}, `${p.titles_owned}/${p.titles_total}`) : null));
    const cards = h("div.tcards");
    const NAMES = { Attack: "Offensive", Defense: "Defensive", Etc: "Other" };
    for (const cat of ["Offensive", "Defensive", "Other"]) {        // always the game's three slots, in its order
      const t = (p.titles || []).find((x) => (NAMES[x.category] || x.category) === cat);
      const head = h("div.cat", {}, cat);
      if (!t) { cards.append(h("div.tcard.none", {}, head, h("div.nm", {}, "None"))); continue; }
      // like the game: the equipped effect on top, the owned effect under a line, dimmer
      const fx = (cls, list) => list?.length ? h("div.tfx", { class: cls }, list.map((e) => {
        const m = /^(.*?)\s+([+-]?[\d.,]+%?)$/.exec(e);              // "Critical Attack +45": name left, value right
        return h("div.r", {}, h("span", {}, m ? m[1] : e), m ? h("span.v", {}, m[2]) : null);
      })) : null;
      cards.append(h("div.tcard", {}, head, h("div.nm", {}, t.name), fx("equip", t.effects), fx("owned", t.owned_effects)));
    }
    out.append(cards);
    return out;
  }
}

/* ═════ pieces ═════ */

const GRADE_HEAD = { Common: "#34373e", Rare: "#1e3d27", Legend: "#1b3350", Unique: "#4a3a16", Epic: "#4a2814", Special: "#163f3c", Mythic: "#4a1a2c" };


/** The wings' tooltip: the item card's head, then what they give worn and owned. */
function wingTip(it, ws) {
  const t = itemTip(it, {});
  const body = t.querySelector(".body");
  if (!ws) { body.append(h("div.faint", { style: { padding: "8px 0", textAlign: "center" } }, "No stats: these wings are for looks")); return t; }
  const label = (text) => h("div", { style: { color: "var(--dim)", fontSize: "11px", margin: "2px 0" } }, text.toUpperCase());
  const rows = (list) => list.map(([n, v]) => h("div.r", {}, h("span", {}, n), h("span.v", {}, v)));
  body.append(label("When Equipped"), ...rows(ws.equip));
  // the level shows in the head ("+N Name") like other gear, so the label doesn't repeat it
  if (ws.owned.length) body.append(h("div.hr"), label("Owned Effect"), ...rows(ws.owned));
  return t;
}

function itemTip(it, det, { heading, deltas, hint } = {}) {
  const col = gradeColor(it.grade), hb = GRADE_HEAD[it.grade] || "#2a2d34";
  deltas ||= {};
  const t = h("div.tip", { style: { position: "static" } });
  const box = h("div.itip");
  t.append(box);
  if (heading) box.append(h("div.heading", {}, heading.toUpperCase()));
  const ilv = det?.item_level != null ? h("div.ilv", {}, `${det.item_level}${it.exceed ? `   ✦${it.exceed}` : ""}`,
    deltas["Item Level"] ? h("span", { class: deltas["Item Level"][0] > 0 ? "up" : "down", style: { fontSize: "13px" } }, fmtDelta(deltas["Item Level"][0])) : null) : null;
  box.append(h("div.head", { style: { background: `linear-gradient(180deg, ${hb}, #121722)` } },
    h("div.t", {}, h("div.nm", { style: { color: col } }, `${it.enchant ? `+${it.enchant} ` : ""}${it.name}`),
      h("div.kind", {}, h("span", { style: { color: col } }, it.grade), det?.category ? ` ${det.category}` : ""),
      ilv ? h("div.il", {}, "Item Level") : null, ilv),
    h("div.itile", { style: { "--g": col, width: "46px", height: "46px" } }, it.icon ? h("img", { src: it.icon }) : null)));
  const body = h("div.body");
  box.append(body);
  if (det === undefined || det === null) { body.append(h("div.faint", { style: { padding: "10px 0", textAlign: "center" } }, "Loading…")); return t; }
  if (det === false) { body.append(h("div.faint", { style: { padding: "10px 0", textAlign: "center" } }, "Couldn't load details")); return t; }
  const shown = new Set();
  const row = (name, value, cls = "", delta) => h("div.r", { class: cls }, h("span", {}, name),
    h("span", { style: { display: "flex", gap: "4px" } }, h("span.v", { class: cls }, value),
      delta ? h("span.delta", { class: delta[0] > 0 ? "up" : "down" }, fmtDelta(...delta)) : null));
  for (const [name, value, extra] of det.main_stats || []) {
    const low = det.main_min?.[name];
    body.append(row(name, `${low ? `${low}–` : ""}${value}${extra ? `(+${extra})` : ""}`, "", shown.has(name) ? null : deltas[name]));
    shown.add(name);
  }
  for (const [name, value] of det.exceed_stats || []) { body.append(row(name, value, "exceed", shown.has(name) ? null : deltas[name])); shown.add(name); }
  const hr = () => body.append(h("div.hr"));
  if (det.soul_bind || det.sub_stats?.length) hr();
  if (det.soul_bind) {
    body.append(row("Soul Binding Rate", `${det.soul_bind}%`, "soul"));
    body.append(h("div", { style: { height: "3px", background: "var(--panel-3)", borderRadius: "2px", margin: "2px 0 4px" } },
      h("div", { style: { height: "100%", width: `${Math.min(100, num(det.soul_bind) || 0)}%`, background: "#5aa9ff", borderRadius: "2px" } })));
  }
  // the extra roll a Philosopher's Stone added: purple, like the game
  for (const [name, value, added] of det.sub_stats || []) body.append(row(name, value, added ? "philo" : ""));
  if (!det.set_name) for (const [name, lv] of det.linked_skills || []) body.append(row(name, `Lvl. +${lv}`));
  if (det.mana_slots || det.mana_stones?.length) {
    hr();
    const st = h("div.stones");
    const stones = [...(det.mana_stones || [])];
    while (stones.length < det.mana_slots) stones.push(null);
    for (const s of stones) {
      if (!s) { st.append(h("span.faint", {}, "◇ Empty")); continue; }
      const [name, value, grade, icon] = s;
      st.append(h("span", { style: { color: gradeColor(grade) } }, icon ? h("img", { src: icon }) : null, `${name}${value}`));
    }
    body.append(st);
  }
  if (det.theo_slots || det.theostones?.length) {
    hr();
    if (!det.theostones?.length) body.append(h("div.theo.faint", {}, "◇  Theostone Engravable"));
    for (const [x, grade] of det.theostones || []) body.append(h("div.theo", { style: { color: gradeColor(grade) } }, `◇  ${x}`));
  }
  if (det.set_name) {
    if (det.linked_skills?.length) {
      hr();
      body.append(h("div", { style: { color: "var(--dim)", fontSize: "11px" } }, "LINKED SKILLS"));
      for (const [name, lv, icon] of det.linked_skills) body.append(h("div.r", {}, h("span", { style: { display: "flex", gap: "6px", alignItems: "center" } }, icon ? h("img", { src: icon, style: { width: "18px", height: "18px" } }) : null, name), h("span.v", {}, `Lvl. +${lv}`)));
    }
    hr();
    body.append(h("div", { style: { textAlign: "center", fontWeight: 600, margin: "2px 0 6px" } }, "Set Effects"));
    body.append(h("div", { style: { display: "flex", alignItems: "center", marginBottom: "4px" } }, h("span.setname", {}, det.set_name),
      h("span.badge", { style: { marginLeft: "8px", color: "#fff" } }, h("i", {}, det.set_equipped))));
    for (const [need, effects] of det.set_bonuses || []) {
      const onSet = det.set_equipped >= need;
      effects.forEach((e, i) => body.append(h("div", { style: { display: "flex", alignItems: "flex-start", color: onSet ? "var(--text)" : "var(--faint)", fontSize: "12px", margin: "3px 0" } },
        i === 0 ? h("span.badge", {}, h("i", {}, need)) : h("span", { style: { width: "21px", flex: "none" } }), e)));
    }
  }
  if (det.costumes?.length) { hr(); body.append(h("div", { style: { color: "#4fd1c5" } }, "Skin Info")); det.costumes.slice(0, 3).forEach((c) => body.append(h("div", { style: { color: "var(--gold)", fontSize: "12px" } }, c))); }
  box.append(h("div.foot", {}, h("span", {}, det.equip_level ? `Required Level ${det.equip_level}` : ""),
    h("span", {}, det.max_enchant ? `Max +${det.max_enchant}${det.max_exceed ? ` · ✦${det.max_exceed}` : ""}` : "")));
  if (hint) box.append(h("div.hint", {}, "Hold ALT to compare"));
  return t;
}

function skillTip(s, info) {
  const t = h("div.stip");
  const kind = { Active: ["Active", "#a3342c"], Passive: ["Passive", "#2e6e4c"], Dp: ["Stigma", "#7a3a9a"] }[s.category] || [s.category, "#444"];
  t.append(h("div.head", {}, h("div.t", {}, h("div.nm", {}, s.name),
    s.level || s.category === "Dp" ? h("div.slv", { style: { color: s.level ? "var(--gold)" : "var(--dim)" } }, `Level ${s.level}`) : null,
    kind[0] ? h("div.tags", {}, h("span", { style: { background: kind[1] } }, kind[0])) : null),
    s.icon ? h("img", { src: s.icon }) : null));
  if (info) {
    const desc = h("div.desc");
    let pos = 0;
    for (const [a, b] of info.spans || []) { desc.append(info.text.slice(pos, a), h("b", {}, info.text.slice(a, b))); pos = b; }
    desc.append(info.text.slice(pos));
    t.append(desc);
    const rows = [["Cooldown", info.cooldown], ["MP Cost", info.mp]].filter(([, v]) => v);
    if (rows.length) t.append(h("div.rows", {}, rows.map(([k, v]) => h("div.itip", {}, h("div.r", {}, h("span", {}, k), h("span.v", {}, v))))));
    // every option the skill offers: NCSOFT doesn't say which ones the character picked; dim until the skill level unlocks it
    if (info.specialties?.length) t.append(h("div.specs", {}, h("div.lbl", {}, "SPECIALTIES"),
      info.specialties.map(([lv, txt]) => h("div.sp", { class: (s.level || 0) >= lv ? "" : "locked" }, h("span.lv", {}, `Lv ${lv}`), h("span", {}, txt)))));
  }
  return t;
}

// node colours as the game's board draws them (Unique corners are orange there, not item gold)
const NODE_COLORS = { Common: "#a39d84", Rare: GRADE_COLORS.Rare, Legend: GRADE_COLORS.Legend, Unique: "#e8792b" };
// The game's own node tiles, as NCSOFT's character page shows them: one per grade, closed and opened, and a
// start tile per class (named as the game names classes inside). Bundled in img/daevanion, so a redesign of
// NCSOFT's site can't break the board (source: assets.playnccdn.com/static-aion2/characters/img/daevanion/).
const TILE = new URL("../img/daevanion/board_icon_", import.meta.url).href;   // (absolute: a CSS variable resolves url() against the stylesheet)
const START_TILE = { Gladiator: "gladiator", Templar: "templar", Ranger: "ranger", Assassin: "assassin", Spiritmaster: "elementalist",
  Sorcerer: "sorcerer", Cleric: "cleric", Chanter: "chanter", Brawler: "fighter" };
const tileOf = (n, cls) => n.kind === "Start" ? (START_TILE[cls] ? `${TILE}start_${START_TILE[cls]}.png` : null)
  : NODE_COLORS[n.grade] ? `${TILE}${n.grade.toLowerCase()}${n.opened ? "_open" : ""}.png` : null;

function boardEl(d, skillHover, look = {}) {
  const rows = d.nodes.map((n) => n.row), cols = d.nodes.map((n) => n.col);
  const r0 = Math.min(...rows), c0 = Math.min(...cols), nr = Math.max(...rows) - r0 + 1, nc = Math.max(...cols) - c0 + 1;
  const state = look.view || { zoom: 1 };
  const ZMIN = 1, ZMAX = 4;
  const wrap = h("div.bpanel");                                   // the board's own lit panel, like the game's window
  const view = h("div.bview");                                    // what's in sight of the board; scrolls when zoomed in
  const el = h("div.board");
  view.append(el);
  // Zoom: + / − and a vertical slider on the right; the mouse wheel zooms around the pointer; drag to pan.
  const slider = h("input.bzslider", { type: "range", min: ZMIN, max: ZMAX, step: 0.05, value: state.zoom, "aria-label": "Zoom",
    onInput: (e) => zoomTo(+e.target.value) });
  const zbtn = (ic, f, t) => h("button.iconbtn", { html: ICONS[ic], title: t, onClick: () => zoomTo(state.zoom * f) });
  wrap.append(view, h("div.bzoom", {}, zbtn("plus", 1.25, "Zoom In"), slider, zbtn("min", 1 / 1.25, "Zoom Out")));
  let fit = 14;
  // At zoom 1 the whole board fits in the window (width and height); Board Effect is below it, a scroll away.
  const layout = () => {
    const body = wrap.closest(".pbody");
    const cs = getComputedStyle(wrap), padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const w = (wrap.clientWidth || 560) - padX;
    let hAvail = Infinity;
    if (body) {
      const top = wrap.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
      hAvail = body.clientHeight - top - 10 - padY;
    }
    fit = Math.max(14, Math.min(w / nc, hAvail / nr, 44));
    view.style.height = `${fit * nr}px`;
    const cell = fit * state.zoom;
    el.style.width = `${cell * nc}px`; el.style.height = `${cell * nr}px`;
    for (const [n, node] of nodes) {
      const k = n.kind === "Start" ? cell * 0.86 : cell * 0.84;
      Object.assign(node.style, { left: `${(n.col - c0) * cell + (cell - k) / 2}px`, top: `${(n.row - r0) * cell + (cell - k) / 2}px`, width: `${k}px`, height: `${k}px` });
    }
    wrap.classList.toggle("zoomed", state.zoom > ZMIN);
  };
  // keeps the board point under (x, y) — view coordinates, the centre by default — where it was
  const zoomTo = (z, x = view.clientWidth / 2, y = view.clientHeight / 2) => {
    z = Math.min(ZMAX, Math.max(ZMIN, z));
    if (Math.abs(z - state.zoom) < 1e-3) return;
    const bx = view.scrollLeft + x - el.offsetLeft, by = view.scrollTop + y - el.offsetTop, k = z / state.zoom;
    state.zoom = z;
    slider.value = z;
    layout();
    view.scrollLeft = bx * k + el.offsetLeft - x;
    view.scrollTop = by * k + el.offsetTop - y;
  };
  view.addEventListener("wheel", (e) => {
    const out = e.deltaY > 0;
    if (out ? state.zoom <= ZMIN : state.zoom >= ZMAX) return;   // nothing left to zoom: the page scrolls as usual
    // only over the board's own grid: the panel's empty sides and edges leave the wheel to the page
    const b = el.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return;
    e.preventDefault();
    const r = view.getBoundingClientRect();
    zoomTo(state.zoom * (out ? 1 / 1.15 : 1.15), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  // Drag pans a zoomed board. Touch: two fingers pinch-zoom around their midpoint, and one finger on an unzoomed
  // board scrolls the page (the view takes all touches, touch-action: none, so the page can't on its own).
  let drag = null, pinch = null;
  const touches = new Map();
  const spread = () => { const [a, b] = [...touches.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  view.addEventListener("pointerdown", (e) => {
    const touch = e.pointerType === "touch";
    if (touch) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { pinch = { d: spread().d, z: state.zoom }; drag = null; hideTip(); return; }
    if (e.button !== 0 || (state.zoom <= ZMIN && !touch)) return;
    const page = wrap.closest(".pbody");
    drag = { x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop, moved: false, id: e.pointerId,
      page: state.zoom <= ZMIN ? page : null, top: page?.scrollTop ?? 0 };
  });
  view.addEventListener("pointermove", (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size >= 2) {
      const s = spread(), r = view.getBoundingClientRect();
      zoomTo(pinch.z * s.d / pinch.d, s.x - r.left, s.y - r.top);
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      try { view.setPointerCapture(drag.id); } catch { /* already gone */ }
      view.classList.add("panning"); hideTip();
    }
    if (drag.page) drag.page.scrollTop = drag.top - dy;
    else { view.scrollLeft = drag.l - dx; view.scrollTop = drag.t - dy; }
  });
  const endDrag = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (drag?.moved) view.classList.remove("panning");
    drag = null;
  };
  view.addEventListener("pointerup", endDrag);
  view.addEventListener("pointercancel", endDrag);
  const nodes = [];
  for (const n of d.nodes) {
    const g = n.grade.toLowerCase();
    const node = h("div.node", { class: [n.kind === "Start" ? "start" : n.kind === "SkillLevel" ? "skill" : "", n.opened ? "open" : "closed", `g-${g}`].join(" "),
      style: { "--g": NODE_COLORS[n.grade] || "#8d8a7c" } });
    const tile = tileOf(n, look.cls);
    if (tile) { node.classList.add("tiled"); node.style.setProperty("--tile", `url("${tile}")`); }
    const sicon = n.kind === "SkillLevel" && look.skillIcon?.(n);        // skill nodes show the skill, like the game
    if (sicon) node.append(h("img.sicon", { src: sicon, alt: "", draggable: "false" }));
    if (n.kind === "SkillLevel" && skillHover) skillHover(node, n);      // the skill itself, at this character's level
    else {
      node.addEventListener("mouseenter", (e) => showTip(smallTip(n.name || n.kind, n.effects), e.clientX, e.clientY));
      node.addEventListener("mouseleave", hideTip);
    }
    nodes.push([n, node]);
    el.append(node);
  }
  // Light up the nodes whose name or effects contain the text (any case); returns how many.
  wrap.find = (q) => {
    const t = q.trim().toLowerCase();
    let n = 0;
    for (const [d2, node] of nodes) {
      const hit = !!t && [d2.name, d2.kind, ...(d2.effects || [])].some((x) => String(x || "").toLowerCase().includes(t));
      node.classList.toggle("hit", hit);
      n += hit;
    }
    return n;
  };
  const ro = new ResizeObserver(() => layout());
  ro.observe(wrap);
  requestAnimationFrame(() => { const body = wrap.closest(".pbody"); if (body) ro.observe(body); layout(); });
  return wrap;
}
