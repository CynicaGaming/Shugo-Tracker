// Right-click and dropdown menus: one open at a time, submenus beside their row, an optional × per row.
import { h } from "./dom.js";

export const menuOpen = () => open.length > 0;
let open = [];                       // [top menu, its submenu]

export function closeMenus() {
  open.forEach((m) => m.remove());
  open = [];
  endGrace();
}

/* ───── the five-point safe area ─────
   Heading from a row to its submenu, the pointer cuts across the rows below or above it. So when it leaves a row
   whose submenu is open, the area between where it left (one point) and the submenu's four corners (four more) is
   safe: while the pointer travels inside it, the rows it crosses don't take over, so any straight path into the
   submenu keeps it open. Leaving the area, or resting on a row for SETTLE_MS, hands over at once. */
const SETTLE_MS = 50;
let grace = null;                    // {poly, pending: the row under the pointer, waiting to take over, timer}
let pointer = { x: 0, y: 0 };

function hull(pts) {                 // the convex hull (Andrew's monotone chain), counter-clockwise
  pts = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(pts), ...half([...pts].reverse())];
}
function inside(p, poly) {           // ray casting
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
function startGrace(exit, sub) {
  const r = sub.getBoundingClientRect();
  grace = { poly: hull([exit, { x: r.left, y: r.top }, { x: r.right, y: r.top }, { x: r.right, y: r.bottom }, { x: r.left, y: r.bottom }]),
    pending: null, timer: 0 };
}
function endGrace() {
  if (!grace) return;
  clearTimeout(grace.timer);
  const p = grace.pending;
  grace = null;
  p?.();
}
function settle() {                  // the pointer came to rest on a row: that row takes over
  clearTimeout(grace.timer);
  grace.timer = setTimeout(endGrace, SETTLE_MS);
}
addEventListener("mousemove", (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  if (!grace) return;
  if (!inside(pointer, grace.poly)) endGrace();
  else if (grace.pending) settle();
}, true);

function place(el, x, y, alignRight, besideOf, roomRight = 0) {
  document.body.append(el);
  const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  if (besideOf) {
    const p = besideOf.getBoundingClientRect();
    y = Math.min(p.top - 4, H - r.height - 4);
    if (p.right + 2 + r.width <= W - 4) x = p.right + 2;
    else if (p.left - r.width - 2 >= 4) x = p.left - r.width - 2;
    else { x = p.right - r.width; y = Math.min(p.bottom + 2, H - r.height - 4); }   // no room either side (a phone): drop below its row
  } else {
    if (alignRight) x -= r.width;
    // a right-click menu leaves room for its submenu on the right; one opened from a button stays under the button
    // (its submenu opens to the left), else a narrow window (a phone) slides it away from what was tapped
    if (!alignRight && r.width + roomRight <= W - 8) x = Math.min(x, W - 4 - r.width - roomRight);
    if (y + r.height > H - 4) y = Math.max(4, y - r.height);
  }
  el.style.left = `${Math.max(4, Math.min(x, W - r.width - 4))}px`;
  el.style.top = `${Math.max(4, y)}px`;
}

function build(items, level) {
  const el = h("div.menu");
  for (const it of items) {
    if (it === "-") { el.append(h("div.sep")); continue; }
    const off = it.disabled;
    const row = h("div.item", { class: [off && "off", it.selected && "sel"].filter(Boolean).join(" ") },
      it.check !== undefined ? h("span.check", {}, it.check ? "✓" : "") : null,
      h("span.lab", {}, it.label),
      it.badge ? h("span.badge", { class: it.badgeClass || "", html: it.badge }) : null,
      it.submenu ? h("span.arrow", {}, "›") : null,
      it.onRemove ? h("span.x", { title: "", onClick: (e) => { e.stopPropagation(); it.onRemove(); } }, "×") : null);
    if (!off) {
      const take = () => {               // this row takes over: its submenu opens, any other closes
        el.querySelectorAll(".item.open").forEach((r) => r.classList.remove("open"));
        if (open[level + 1]) { open[level + 1].remove(); open.length = level + 1; }
        if (it.submenu) {
          row.classList.add("open");
          const sub = build(typeof it.submenu === "function" ? it.submenu() : it.submenu, level + 1);
          sub.addEventListener("mouseenter", () => { if (grace) { grace.pending = null; endGrace(); } });
          open[level + 1] = sub;
          place(sub, 0, 0, false, row);
        }
      };
      row.addEventListener("mouseenter", (e) => {
        pointer = { x: e.clientX, y: e.clientY };
        if (grace && open[level + 1] && !row.classList.contains("open") && inside(pointer, grace.poly)) {
          grace.pending = take;            // crossing on the way to the submenu: wait (see the safe area above)
          settle();
          return;
        }
        if (grace) { grace.pending = null; endGrace(); }
        take();
      });
      row.addEventListener("mouseleave", (e) => {
        if (grace?.pending === take) grace.pending = null;   // (passed over without stopping)
        if (row.classList.contains("open") && open[level + 1]) startGrace({ x: e.clientX, y: e.clientY }, open[level + 1]);
      });
      if (!it.submenu) row.addEventListener("click", () => { closeMenus(); it.onClick?.(); });
    }
    el.append(row);
  }
  el.addEventListener("mousedown", (e) => e.stopPropagation());
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  return el;
}

/** Show a menu at (x, y). items: {label, onClick, disabled, selected, check, submenu, onRemove, badge (an icon)} or "-". */
export function showMenu(items, x, y, { alignRight = false } = {}) {
  closeMenus();
  const el = build(items, 0);
  open = [el];
  // submenus open to the right: move the menu left for the widest one, if the window is wide enough for both
  let subW = 0;
  for (const it of items) {
    if (!it?.submenu) continue;
    const probe = build(typeof it.submenu === "function" ? it.submenu() : it.submenu, 1);
    probe.style.visibility = "hidden";
    document.body.append(probe);
    subW = Math.max(subW, probe.getBoundingClientRect().width + 2);
    probe.remove();
  }
  place(el, x, y, alignRight, null, subW);
  return el;
}

/** A panel (any element) placed like a menu, and closed like one (a click elsewhere, Esc). */
export function showPanel(el, x, y, { alignRight = false } = {}) {
  closeMenus();
  el.addEventListener("mousedown", (e) => e.stopPropagation());
  open = [el];
  place(el, x, y, alignRight, null, 0);
  return el;
}

/** Redraw an open submenu after its items changed (e.g. a row removed with ×). */
export function refreshOpenSub(items) {
  const sub = open[1];
  if (!sub) return;
  if (!items.length) { closeMenus(); return; }
  const anchor = open[0].querySelector(".item.open");
  const fresh = build(items, 1);
  sub.replaceWith(fresh);
  open[1] = fresh;
  if (anchor) place(fresh, 0, 0, false, anchor);
}

// a click anywhere else, Esc, or the window losing focus closes the menu
addEventListener("mousedown", () => closeMenus());
addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenus(); });
addEventListener("blur", () => closeMenus());
addEventListener("resize", () => closeMenus());
