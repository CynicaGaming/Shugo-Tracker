// The Status tab: every AION 2 server's status (with a bell per server to get an alert when it changes), and the
// official Announcements and Patch Notes boards with an in-app reader. The data comes from the core
// (shugotracker/status.py), which keeps it up to date in the background and pushes it as the "status" event.
import { call } from "./bridge.js";
import { openLink } from "./about.js";
import { clear, h, icon } from "./dom.js";

const REGIONS = [["nae", "NA East"], ["naw", "NA West"], ["eu", "Europe"], ["la", "South America"], ["as", "Asia"]];
const SUBS = [["servers", "Servers"], ["notice_en", "Announcements"], ["update_en", "Patch Notes"]];
const STATE_LABEL = { up: "Online", down: "Offline", maintenance: "Maintenance", unknown: "Unknown" };
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
const BELL_ON = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0" fill="none"/></svg>';
const QUEUE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/></svg>';

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const fmtTime = (t) => (t ? new Date(t * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "");

/** The headline for the whole list: All Servers Up, 3 Servers Down, Maintenance… and its colour. */
export function overall(sum) {
  if (!sum) return { cls: "unknown", text: "Waiting for Data" };
  if (sum.down && sum.down === sum.total) return { cls: "down", text: "All Servers Down" };
  if (sum.maintenance && sum.maintenance + sum.down === sum.total) return { cls: "maintenance", text: "Maintenance" };
  if (sum.down) return { cls: "down", text: `${sum.down} Server${sum.down > 1 ? "s" : ""} Down` };
  if (sum.maintenance) return { cls: "maintenance", text: `${sum.maintenance} in Maintenance` };
  if (!sum.all_up) return { cls: "unknown", text: "Status Unclear" };
  return { cls: "up", text: "All Servers Up" };
}

/** How many posts on a board are newer than the newest one you've seen (the tab's green dot). */
export function unread(st, board) {
  const items = st?.notes?.[board] || [], seen = st?.seen?.[board];
  if (!seen) return 0;
  const i = items.findIndex((x) => x.id === seen);
  return i === -1 ? items.length : i;
}

/** NCSOFT's article HTML with anything active taken out. */
function sanitize(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,form,input,button,link,meta,video,audio").forEach((n) => n.remove());
  doc.querySelectorAll("*").forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      const n = a.name.toLowerCase();
      if (n.startsWith("on") || n === "contenteditable" || n.startsWith("data-")) el.removeAttribute(a.name);
      if ((n === "href" || n === "src") && /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
    }
    if (el.tagName === "IMG" && !/^https:\/\//i.test(el.getAttribute("src") || "")) el.remove();
  });
  doc.querySelectorAll("div").forEach((d) => { if (!d.children.length && !d.textContent.replace(/[\s​]/g, "")) d.remove(); });
  return doc.body.firstChild.innerHTML;
}

export class StatusView {
  constructor(app) {
    this.app = app;
    this.el = h("div.status");
    this.sub = "servers";
    this.query = "";
    this.watchedOnly = false;
    this.reading = null;                     // {board, id, …article} while a post is open
    this.seenAtOpen = {};                    // what was read when the board opened: its new posts stay marked
  }

  get st() { return this.app.S.status || {}; }

  /** Opened from a notification: the board's post, or the server list. */
  open(target) {
    if (target?.board) { this.setSub(target.board); this.openPost(target.board, target.id); } else this.setSub("servers");
  }

  setSub(sub) {
    if (sub !== this.sub) { this.sub = sub; this.reading = null; }
    if (sub !== "servers") this.markSeen(sub);
    this.paint();
  }

  markSeen(board) {
    this.seenAtOpen[board] = this.st.seen?.[board];
    const newest = this.st.notes?.[board]?.[0];
    if (newest && this.st.seen?.[board] !== newest.id) {
      call("status.seen", { board, id: newest.id }).then((seen) => { this.app.S.status = { ...this.st, seen }; this.app.paintTitlebar?.(); this.paint(); });
    }
  }

  /** New data from the core: the headline and the list (the filters and what you typed stay as they are). */
  update() {
    if (this.reading) return;
    if (this.sub !== "servers" || !this.headEl?.isConnected) { this.paint(); return; }
    const oldHead = this.headEl, oldList = this.list;
    this.servers();                          // (new headline and list; the filters it also makes go unused)
    oldHead.replaceWith(this.headEl);
    oldList.replaceWith(this.list);
  }

  /** The window is back on this tab. */
  paint() {
    if (this.sub !== "servers" && !this.reading) this.seenAtOpen[this.sub] ??= this.st.seen?.[this.sub];
    const top = this.el.querySelector(".scroll")?.scrollTop || 0;
    clear(this.el);
    if (this.reading) { this.el.append(this.reader()); return; }
    const subs = h("div.seg.st-subs", {}, SUBS.map(([k, label]) => h("button", { class: this.sub === k ? "on" : "", onClick: () => this.setSub(k) },
      label, k !== "servers" && unread(this.st, k) ? h("i.st-dot") : null)));
    this.el.append(h("div.filters.st-top", {}, subs));
    const body = this.sub === "servers" ? this.servers() : this.board(this.sub);
    this.el.append(...body);
    const sc = this.el.querySelector(".scroll");
    if (sc) sc.scrollTop = top;
  }

  /* ───── servers ───── */
  servers() {
    const { S, save } = this.app;
    const st = this.st, sum = st.summary, o = overall(sum);
    const C = 2 * Math.PI * 14;
    const frac = sum?.total ? (o.cls === "maintenance" && !sum.up ? 1 : sum.up / sum.total) : 0;
    const card = h("div.st-card", { class: o.cls },
      h("svg.st-ring", { viewBox: "0 0 34 34", html: `<circle class="track" cx="17" cy="17" r="14"/><circle class="val" cx="17" cy="17" r="14" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/>` }),
      h("div.grow", {}, h("div.st-big", {}, o.text),
        sum ? h("div.st-sub", {}, h("b", {}, sum.up), ` of ${sum.total} up`, sum.maintenance ? [" · ", h("b", {}, sum.maintenance), " in maintenance"] : null,
          sum.down ? [" · ", h("b", {}, sum.down), " down"] : null) : null),
      h("div.st-when", {}, st.checking ? "Checking…" : st.checked_at ? `Checked ${fmtTime(st.checked_at)}` : "",
        h("button.iconbtn.st-refresh", { class: st.checking ? "spin" : "", html: icon("refresh").innerHTML, title: "Refresh", onClick: () => call("status.refresh") })));
    const err = st.error ? h("div.st-error", {}, `Last check failed: ${st.error}`) : null;

    const region = S.cfg.status_region || "", faction = S.cfg.status_faction || "";
    const toggleSave = (key, v) => { save(key, S.cfg[key] === v ? "" : v); this.paint(); };
    const filters = h("div.filters.st-filters", {},
      h("div.seg", {}, REGIONS.map(([k, label]) => h("button", { class: region === k ? "on" : "", onClick: () => toggleSave("status_region", k) }, label))),
      h("div.frow2", {},
        h("button.pill.elyos", { class: faction === "elyos" ? "on" : "", style: { "--fc": "var(--elyos)" }, onClick: () => toggleSave("status_faction", "elyos") }, h("span.dia"), "Elyos"),
        h("button.pill.asmo", { class: faction === "asmodian" ? "on" : "", style: { "--fc": "var(--asmo)" }, onClick: () => toggleSave("status_faction", "asmodian") }, h("span.dia"), "Asmodian"),
        h("label.searchbox.st-search", {}, icon("search"), h("input", { placeholder: "Search", value: this.query, spellcheck: "false",
          onInput: (e) => { this.query = e.target.value; this.paintRows(); } })),
        h("button.iconbtn.st-watched", { class: this.watchedOnly ? "on" : "", html: BELL, title: "Watched Servers Only",
          onClick: () => { this.watchedOnly = !this.watchedOnly; this.paint(); } })));
    const old = this.rows?.scrollTop || 0;
    this.rows = h("div.scroll.st-list");
    this.paintRows();
    this.rows.scrollTop = old;
    this.headEl = h("div.st-head", {}, card, err);
    this.list = this.rows;
    return [this.headEl, filters, this.rows];
  }

  paintRows() {
    const { S } = this.app;
    const st = this.st, q = this.query.trim().toLowerCase();
    const watched = new Set(st.watched || []);
    const region = S.cfg.status_region || "", faction = S.cfg.status_faction || "";
    const servers = (st.servers || []).filter((s) => (!region || s.region_code === region) && (!faction || s.faction_key === faction)
      && (!this.watchedOnly || watched.has(s.id)) && (!q || s.name.toLowerCase().includes(q)));
    const top = this.rows.scrollTop;
    clear(this.rows);
    if (!st.servers?.length) { this.rows.append(h("div.empty", {}, h("b", {}, st.checking ? "Loading Servers…" : "No Data Yet"))); return; }
    if (!servers.length) { this.rows.append(h("div.empty", {}, h("b", {}, this.watchedOnly && !watched.size ? "No Watched Servers" : "No Matching Servers"))); return; }
    const order = { down: 0, maintenance: 1, unknown: 2, up: 3 };
    const codes = [...REGIONS.map(([k]) => k), ...new Set(servers.map((s) => s.region_code).filter((c) => !REGIONS.some(([k]) => k === c)))];
    for (const code of codes) {
      const g = servers.filter((s) => s.region_code === code)
        .sort((a, b) => order[a.state] - order[b.state] || a.faction_key.localeCompare(b.faction_key) || a.name.localeCompare(b.name));
      if (!g.length) continue;
      const up = g.filter((s) => s.state === "up").length;
      this.rows.append(h("div.st-group", {}, h("span", {}, REGIONS.find(([k]) => k === code)?.[1] || g[0].region || code),
        h("span.gc", { class: up < g.length ? "bad" : "" }, `${up}/${g.length} Up`)));
      for (const s of g) this.rows.append(this.row(s, watched.has(s.id)));
    }
    this.rows.scrollTop = top;
  }

  row(s, on) {
    const sub = [s.state === "up" ? "" : (s.status || STATE_LABEL[s.state]), s.note].filter(Boolean).join(" · ");
    const pop = s.population == null ? h("span") : h("div.st-pop", { title: `${Math.round(s.population)}% full` },
      h("div.st-popbar", {}, h("i", { class: s.population >= 85 ? "high" : s.population >= 60 ? "mid" : "", style: { width: `${Math.min(100, s.population)}%` } })),
      h("span.pct", {}, `${Math.round(s.population)}%`));
    return h("div.st-row", { class: s.state },
      h("span.side", { class: s.faction_key, title: s.faction }),
      h("span.st-dotstate", { class: s.state, title: s.status || STATE_LABEL[s.state] }),
      h("div.st-name", {}, h("div.nl", {}, h("span.n", {}, s.name),
        (s.tags || []).map((t) => h("span.tag", { class: t.key, title: t.title || t.label }, t.label))),
        sub ? h("div.st-note", {}, sub) : null),
      s.queue ? h("span.st-queue", { title: "Login queue" }, h("span", { html: QUEUE }), s.queue.toLocaleString("en-US")) : h("span"),
      pop,
      h("button.iconbtn.st-bell", { class: on ? "on" : "", html: on ? BELL_ON : BELL, title: on ? "Stop Watching" : "Watch",
        onClick: async () => {
          if (!on) window.AndroidCore?.askNotify?.();
          const watched = await call("status.watch", { id: s.id, on: !on });
          this.app.S.status = { ...this.st, watched };
          this.paintRows();
        } }));
  }

  /* ───── boards ───── */
  board(b) {
    const items = this.st.notes?.[b] || [];
    const list = h("div.scroll.st-notes");
    if (!items.length) list.append(h("div.empty", {}, h("b", {}, "Loading…")));
    const seen = this.seenAtOpen[b], idx = seen ? items.findIndex((x) => x.id === seen) : 0;
    const fresh = idx === -1 ? items.length : idx;
    items.forEach((it, i) => list.append(h("button.st-note", { class: i < fresh ? "unread" : "", onClick: () => this.openPost(b, it.id) },
      h("div.t", {}, it.title), h("div.d", {}, fmtDate(it.posted_at)))));
    return [list];
  }

  async openPost(board, id) {
    const meta = (this.st.notes?.[board] || []).find((x) => x.id === id) || {};
    this.reading = { board, id, title: meta.title || "Loading…", posted_at: meta.posted_at, url: meta.url, html: null };
    this.paint();
    try {
      const a = await call("status.article", { board, id });
      if (this.reading?.id !== id) return;
      this.reading = { ...a };
    } catch {
      if (this.reading?.id !== id) return;
      this.reading.error = true;
    }
    this.paint();
  }

  /** Back from a post (Android's back button too): true when there was one to close. */
  back() {
    if (!this.reading) return false;
    this.reading = null;
    this.paint();
    return true;
  }

  reader() {
    const r = this.reading;
    const head = h("div.st-rhead", {},
      h("button.iconbtn", { html: icon("back").innerHTML, title: "Back", onClick: () => this.back() }),
      h("div.grow", {}, h("div.t", {}, r.title || ""), h("div.d", {}, fmtDate(r.posted_at))),
      r.url ? h("button.iconbtn", { html: icon("external").innerHTML, title: "Open on Website", onClick: () => openLink(r.url) }) : null);
    const body = h("div.scroll.st-reader");
    if (r.error) body.append(h("div.empty", {}, h("b", {}, "Couldn't Load This Post")));
    else if (r.html == null) body.append(h("div.empty", {}, h("b", {}, "Loading…")));
    else {
      body.innerHTML = sanitize(r.html);
      body.addEventListener("click", (e) => {
        const a = e.target.closest("a[href]");
        if (!a) return;
        e.preventDefault();
        const href = a.getAttribute("href");
        if (href.startsWith("#")) document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView({ behavior: "smooth", block: "start" });
        else if (/^https:\/\//i.test(a.href)) openLink(a.href);
      });
    }
    return h("div.st-readerwrap", {}, head, body);
  }
}
