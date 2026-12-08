// The real app, clicked through: Electron + the Python core in demo mode (no network, no game). Every check
// fails the run. npm run test:ui   (CI: windows-latest; Linux needs a display: xvfb-run npm run test:ui)
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { _electron: electron } = require("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.join(here, "..");

let app, page;
const errors = [];
const byUrl = async (part, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
    const w = app.windows().find((x) => x.url().includes(part));
    if (w) return w;
  }
  return null;
};
const watch = (p) => {
  p.on("pageerror", (e) => errors.push(`${p.url()}: ${e}`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${p.url()}: ${m.text()}`); });
};
const text = (sel, p = page) => p.locator(sel).first().innerText();
const backToList = async () => { while (await page.locator(".tab.back").count()) await page.click(".tab.back"); };

before(async () => {
  const args = [desktop, "--demo", ...(process.platform === "linux" ? ["--no-sandbox"] : [])];
  app = await electron.launch({ args, cwd: desktop });
  page = await byUrl("index.html", 20000);
  assert.ok(page, "the main window opens");
  watch(page);
  await page.setViewportSize({ width: 600, height: 760 }).catch(() => {});
  await page.waitForFunction(() => window.__app?.S?.cfg, null, { timeout: 20000 });
});

beforeEach(async () => {                                              // every test starts on the list, no menus open
  await page.keyboard.press("Escape").catch(() => {});
  await backToList().catch(() => {});
});

after(async () => {
  await app?.close();
  assert.deepEqual(errors, [], "no errors in any window");
});

test("starts: the tabs, your button and the demo", async () => {
  for (const t of ["Search", "Nearby", "PVP"]) assert.equal(await page.locator(`.tabs .tab:has-text('${t}')`).count(), 1, t);
  assert.ok(await page.evaluate(() => window.__app.S.demo));
});

test("search lists every region and opens a profile with gear, tabs and tooltips", async () => {
  await page.fill(".searchbox input", "Luna");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".row:not(.skeleton)", { timeout: 15000 });
  assert.ok(await page.locator(".row:not(.skeleton)").count() > 5);
  await page.click(".row:not(.skeleton) >> nth=0");
  await page.waitForSelector(".pbody .gear", { timeout: 20000 });
  assert.ok(await page.locator(".pbody .slot").count() > 5, "gear slots");
  for (const i of [2, 3, 4, 5, 6]) {                                  // Skills, Daevanion, Stats, Cosmetics, Titles
    await page.click(`.ptabs .tab:nth-child(${i})`);
    await page.waitForTimeout(300);
    assert.ok((await text(".pbody")).trim().length > 0, `profile tab ${i} shows something`);
  }
  await page.click(".ptabs .tab:nth-child(1)");
  await page.evaluate(() => { window.tipsInWindow = false; });
  assert.ok(await byUrl("tip.html", 3000), "the tooltip window");
  const tipState = () => app.evaluate(({ BrowserWindow }) => {         // (found by its page, not by window order)
    const t = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith("tip.html"));
    return { shown: t.isVisible(), ...t.getBounds() };
  });
  // Beside the window when the screen has room (moved to the left edge to make some), else inside it (main.js).
  const room = await app.evaluate(({ BrowserWindow, screen }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes("index.html"));
    const wa = screen.getDisplayMatching(w.getBounds()).workArea;
    w.setPosition(wa.x, wa.y);
    return wa.width - w.getBounds().width >= 340;
  });
  const shown = async () => room ? (await tipState()).shown && (await tipState()).width >= 200
    : page.locator("body > .tip").first().isVisible().catch(() => false);
  let ok = false;
  for (let i = 0; i < 30 && !ok; i++) {
    await page.hover(`.slot >> nth=${i % 3}`);
    await page.waitForTimeout(250);
    ok = await shown();
  }
  assert.ok(ok, `tooltip shown (${room ? "its own window" : "inside the window"}): ${JSON.stringify(await tipState())}`);
  await page.mouse.move(5, 5);
  for (let i = 0; i < 20 && await shown(); i++) await page.waitForTimeout(150);
  assert.ok(!(await shown()), "the tooltip hides when the mouse leaves");
  await backToList();
});

const openBoard = async () => {
  await page.fill(".searchbox input", "Luna");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".row:not(.skeleton)", { timeout: 15000 });
  await page.click(".row:not(.skeleton) >> nth=0");
  await page.waitForSelector(".ptabs .tab:has-text('Daevanion')", { timeout: 20000 });     // (it may reopen on the last tab)
  await page.click(".ptabs .tab:has-text('Daevanion')");
  await page.waitForSelector(".board .node", { timeout: 10000 });
};

test("Daevanion: Search Nodes lights up the matching nodes and counts them", async () => {
  await openBoard();
  const all = await page.locator(".board .node").count();
  assert.equal(await page.locator(".board .node.tiled").count(), all, "every node uses the game's tile");
  const tile = await page.evaluate(async () => {                       // bundled with the app, not fetched from NCSOFT
    const u = getComputedStyle(document.querySelector(".node.tiled")).getPropertyValue("--tile").match(/url\("?([^")]+)"?\)/)[1];
    const img = new Image(); img.src = u; await img.decode();
    return { url: img.src, width: img.naturalWidth };
  });
  assert.ok(tile.url.startsWith("file:") && tile.width > 0, JSON.stringify(tile));
  assert.ok(!(await page.locator(".bfind input").isVisible()), "the search starts folded into the spyglass");
  await page.click(".bfind .bspy");
  assert.ok(await page.locator(".bfind input").evaluate((e) => e === document.activeElement), "the spyglass opens the box, ready to type");
  await page.fill(".bfind input", "zzz-nothing");
  assert.equal(await page.locator(".node.hit").count(), 0);
  assert.equal(await page.innerText(".bhits"), "0 Nodes");
  const word = (await page.locator(".fxlist div span").first().innerText()).split(/\s+/)[0];   // a Board Effect's name
  await page.fill(".bfind input", word.toUpperCase());                       // any case
  const hits = await page.locator(".node.hit").count();
  assert.ok(hits > 0 && hits < all, `${hits} of ${all} nodes match "${word}"`);
  assert.equal(await page.innerText(".bhits"), `${hits} ${hits === 1 ? "Node" : "Nodes"}`);
  assert.notEqual(await page.locator(".node.hit").first().evaluate((e) => getComputedStyle(e).animationName), "none", "it blinks");
  await page.fill(".bfind input", "");
  assert.equal(await page.locator(".node.hit").count(), 0);
  assert.equal(await page.innerText(".bhits"), "");
  await page.fill(".bfind input", word);
  await page.press(".bfind input", "Escape");
  assert.ok(!(await page.locator(".bfind.open").count()) && !(await page.locator(".node.hit").count()), "Escape clears and folds it");
  assert.ok(!(await page.locator(".bfind .bclear").isVisible()), "no X while folded");
  await page.click(".bfind .bspy");
  await page.fill(".bfind input", word);
  await page.click(".bfind .bclear");
  assert.ok(!(await page.locator(".bfind.open").count()) && !(await page.locator(".node.hit").count()), "the X clears and folds it");
  assert.equal(await page.inputValue(".bfind input"), "");
});

test("Daevanion: zoom with + / −, the slider and the mouse wheel; drag pans", async () => {
  await openBoard();
  const size = () => page.locator(".board").evaluate((e) => e.offsetWidth);
  const zoom = () => page.locator(".bzslider").evaluate((e) => +e.value);
  const fit = await size();
  const offCentre = await page.evaluate(() => [...document.querySelectorAll(".bzoom .iconbtn, .bfind .bspy")].map((b) => {
    const r = b.getBoundingClientRect(), i = b.querySelector("svg").getBoundingClientRect();
    return Math.max(Math.abs(i.x + i.width / 2 - (r.x + r.width / 2)), Math.abs(i.y + i.height / 2 - (r.y + r.height / 2)));
  }));
  assert.ok(offCentre.every((d) => d < 0.6), `icons centred in their round buttons: ${offCentre}`);
  const panel = await page.locator(".bpanel").boundingBox(), grid = await page.locator(".board").boundingBox();
  await page.mouse.move(panel.x + 22, grid.y + grid.height / 2);              // the panel's empty edge, beside the grid
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(100);
  assert.equal(await zoom(), 1, "the wheel beside the board leaves the zoom alone (it scrolls the page)");
  await page.click(".bzoom .iconbtn[title='Zoom In']");
  assert.ok(await size() > fit * 1.2 && await zoom() > 1.2, "+ zooms in");
  await page.locator(".bzslider").evaluate((e) => { e.value = 3; e.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.ok(Math.abs(await size() - fit * 3) < 2, "the slider sets the zoom");
  const view = await page.locator(".bview").boundingBox();
  const before = await page.locator(".bview").evaluate((e) => [e.scrollLeft, e.scrollTop]);
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width / 2 - 60, view.y + view.height / 2 - 40, { steps: 5 });
  await page.mouse.up();
  const after = await page.locator(".bview").evaluate((e) => [e.scrollLeft, e.scrollTop]);
  assert.ok(after[0] > before[0] && after[1] > before[1], `dragging pans: ${before} → ${after}`);
  for (let i = 0; i < 10 && await zoom() > 1; i++) await page.mouse.wheel(0, 200);   // wheel down: out to the whole board
  assert.equal(await zoom(), 1);
  assert.ok(Math.abs(await size() - fit) < 2);
  const v = await page.locator(".bview").boundingBox();
  await page.mouse.move(v.x + v.width / 2, v.y + v.height / 2);
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(100);
  assert.ok(await zoom() > 1, "wheel up zooms in");
  await page.click(".bzoom .iconbtn[title='Zoom Out']");
  await page.click(".bzoom .iconbtn[title='Zoom Out']");
  assert.equal(await zoom(), 1, "− stops at the whole board");
});

test("Daevanion on a touch screen: pinch zooms, one finger on the whole board scrolls the page", async () => {
  await openBoard();
  const zoom = () => page.locator(".bzslider").evaluate((e) => +e.value);
  // simulated fingers: pointer events with pointerType "touch", as Android's WebView sends them
  const touch = (type, id, x, y) => page.locator(".bview").evaluate((v, [type, id, x, y]) => {
    const r = v.getBoundingClientRect();
    v.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", isPrimary: id === 1, button: type === "pointermove" ? -1 : 0,
      clientX: r.left + x, clientY: r.top + y, bubbles: true }));
  }, [type, id, x, y]);
  await touch("pointerdown", 1, 100, 120);
  await touch("pointerdown", 2, 140, 120);
  for (let i = 1; i <= 5; i++) { await touch("pointermove", 1, 100 - i * 4, 120); await touch("pointermove", 2, 140 + i * 4, 120); }
  await touch("pointerup", 1, 80, 120);
  await touch("pointerup", 2, 160, 120);
  const z = await zoom();
  assert.ok(Math.abs(z - 2) < 0.06, `fingers 40 px apart spread to 80: twice the zoom, got ${z}`);
  for (let i = 0; i < 6; i++) await page.click(".bzoom .iconbtn[title='Zoom Out']");
  assert.equal(await zoom(), 1);
  const before = await page.locator(".pbody").evaluate((e) => e.scrollTop);
  await touch("pointerdown", 1, 150, 200);
  for (let i = 1; i <= 5; i++) await touch("pointermove", 1, 150, 200 - i * 20);
  await touch("pointerup", 1, 150, 100);
  const after = await page.locator(".pbody").evaluate((e) => e.scrollTop);
  assert.ok(after > before, `one finger swiping up scrolls the page: ${before} → ${after}`);
  assert.equal(await zoom(), 1, "and leaves the zoom alone");
});

test("typing a search never takes the search box out of the page (a phone would close its keyboard)", async () => {
  await page.fill(".searchbox input", "");
  await page.evaluate(() => {
    const box = document.querySelector(".searchbox");
    window.__boxOut = 0;
    window.__boxWatch = new MutationObserver((ms) => { for (const m of ms) if ([...m.removedNodes].includes(box)) window.__boxOut++; });
    window.__boxWatch.observe(box.parentNode, { childList: true });
  });
  await page.click(".searchbox input");
  await page.keyboard.type("Luna", { delay: 120 });
  await page.waitForSelector(".row:not(.skeleton)", { timeout: 15000 });
  await page.keyboard.type("r", { delay: 120 });
  await page.waitForTimeout(800);                                            // the search for "Lunar" runs and redraws
  const [out, typing] = await page.evaluate(() => { window.__boxWatch.disconnect(); return [window.__boxOut, document.activeElement?.closest(".searchbox") != null]; });
  assert.equal(out, 0, "the search box left the page during a search");
  assert.ok(typing, "the cursor is still in the search box");
  await page.fill(".searchbox input", "");
});

test("phone width: server and region under each name; no Area column anywhere", async () => {
  await page.fill(".searchbox input", "Luna");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".row:not(.skeleton)", { timeout: 15000 });
  const wide = await page.evaluate(() => [document.querySelectorAll(".row .name .sub").length, [...document.querySelectorAll(".thead *")].some((e) => e.textContent.trim() === "Server")]);
  assert.deepEqual(wide, [0, true], "with a Server column, nothing under the names");
  await page.setViewportSize({ width: 400, height: 760 });
  await page.waitForTimeout(400);
  const subs = await page.locator(".row:not(.skeleton) .name .sub").allInnerTexts();
  assert.ok(subs.length > 3 && subs.every((t) => / · (NA East|NA West|Europe|Latin America|Asia)$/.test(t)), JSON.stringify(subs.slice(0, 3)));
  await page.setViewportSize({ width: 600, height: 760 });
  await page.waitForTimeout(300);
  await page.click(".thead", { button: "right" });
  const items = await page.locator(".menu .item").allInnerTexts();
  assert.ok(items.length > 4 && !items.some((t) => /Area/.test(t)), `column menu: ${items}`);
  await page.keyboard.press("Escape");
});

test("favorites: the star adds and removes, the favorites list shows it", async () => {
  await page.fill(".searchbox input", "Luna");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".row:not(.skeleton) .star", { timeout: 15000 });
  const name = await text(".row:not(.skeleton) >> nth=0");
  await page.click(".row:not(.skeleton) >> nth=0 >> .star");
  await page.waitForFunction(() => window.__app.S.favorites.length === 1);
  await page.click(".favonly");
  await page.waitForSelector(".listlabel");
  assert.ok((await text(".view")).includes(name.split("\n")[0]));
  await page.click(".row:not(.skeleton) >> nth=0 >> .star");
  await page.waitForFunction(() => window.__app.S.favorites.length === 0);
  await page.click(".favonly");
});

test("Nearby: players appear and every count stays in step with the list (2.12.6)", async () => {
  await page.evaluate(() => window.__app.enableNearby());
  await page.click(".tabs .tab:has-text('Nearby')");
  await page.waitForFunction(() => window.__app.S.nearby.rows.length > 0, null, { timeout: 15000 });
  const counts = () => page.evaluate(() => [window.__app.S.nearby.rows.length, window.__app.S.nearby.recent.length,
    document.querySelector(".tabs .tab.on .count")?.textContent ?? "", document.querySelector(".subtabs [data-sub=nearby]")?.textContent,
    document.querySelector(".subtabs [data-sub=recent]")?.textContent]);
  const before = await counts();
  await page.evaluate(() => window.__app.call("demo.teleport"));   // a new area: the crowd moves to Recent, live, no tab switch
  await page.waitForFunction((r) => window.__app.S.nearby.recent.length !== r, before[1], { timeout: 10000 });
  await page.waitForTimeout(500);
  const [n, recent, tab, sub, rsub] = await counts();
  assert.equal(tab, n ? String(n) : "", "the Nearby tab's count");
  assert.equal(sub, String(n), "the Nearby sub-tab's count");
  assert.equal(rsub, String(recent), "the Recent sub-tab's count");
  await page.click(".subtabs button:has-text('Recent')");
  assert.equal(await page.evaluate(() => window.__app.S.mode), "recent");
  await page.click(".subtabs button:has-text('Nearby')");
});

test("Pop Out Nearby: its own slim window; a click opens the profile in the main window", async () => {
  await page.click(".tabs .tab:has-text('Nearby')", { button: "right" });
  await page.click(".menu .item:has-text('Pop Out Nearby')");
  const pop = await byUrl("pop=nearby");
  assert.ok(pop, "the pop-out opens");
  watch(pop);
  await pop.waitForSelector(".hudrow", { timeout: 10000 });
  const sizes = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.getTitle(), ...w.getContentSize()]));
  assert.ok(sizes.some(([t, w]) => t.includes("Nearby") && w <= 320), JSON.stringify(sizes));
  await pop.click(".hudrow >> nth=0");
  await page.waitForSelector(".pbody", { timeout: 5000 });
  await backToList();
  await pop.close();
});

test("PVP: the log lists fights and opens an opponent; Pop Out PVP locks and clicks through", async () => {
  await page.click(".tabs .tab:has-text('PVP')");
  await page.waitForSelector(".pvprow", { timeout: 5000 });
  await page.click(".pvprow >> nth=0");
  await page.waitForSelector(".pvp .phead", { timeout: 5000 });
  await backToList();
  await page.click(".tabs .tab:has-text('PVP')", { button: "right" });
  await page.click(".menu .item:has-text('Pop Out PVP')");
  const pvp = await byUrl("pop=pvp");
  assert.ok(pvp);
  watch(pvp);
  await pvp.waitForTimeout(800);
  await pvp.click(".titlebar .iconbtn >> nth=0");
  await pvp.click(".prow:has-text('Lock Position') .toggle");
  await pvp.click(".prow:has-text('Click Through') .toggle");
  await pvp.waitForTimeout(300);
  const movable = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.getTitle().includes("PVP")).map((w) => w.isMovable()));
  if (process.platform !== "linux") assert.ok(movable.length && !movable.some(Boolean), "Lock Position holds");   // (Linux can't lock)
  await pvp.click(".titlebar .iconbtn >> nth=0");
  await page.click(".tabs .tab:has-text('PVP')", { button: "right" });
  await page.click(".menu .item:has-text('Turn Off Click Through')");
  await pvp.waitForTimeout(400);
  assert.ok(!(await pvp.evaluate(() => window.__app.S.cfg.pop_pvp?.click_through)), "the main window turns click-through off");
  await pvp.close();
});

test("Server Status: servers, filters, a bell, and a post opens", async () => {
  await page.click(".titlebar .st-logo");
  await page.waitForSelector(".st-row", { timeout: 5000 });
  await page.click(".st-row .st-bell >> nth=0");
  await page.waitForSelector(".st-row .st-bell.on", { timeout: 2000 });
  await page.click(".st-filters .pill:has-text('Asmodian')");
  assert.ok(await page.$$eval(".st-row .side", (els) => els.length && els.every((e) => e.classList.contains("asmodian"))));
  await page.click(".st-filters .pill:has-text('Asmodian')");
  await page.click(".st-subs button:has-text('Patch Notes')");
  await page.click(".st-note >> nth=0");
  await page.waitForSelector(".st-reader h1", { timeout: 5000 });
  await backToList();
  await page.click(".tabs .tab:has-text('Search')");
});

test("your menu opens under your button, on a phone-width window too; Switch Character opens beside it", async () => {
  await page.fill(".searchbox input", "Luna");                               // two characters of your own: Switch Character
  await page.keyboard.press("Enter");
  await page.waitForSelector(".row:not(.skeleton)", { timeout: 15000 });
  for (const i of [0, 1]) {
    await page.click(`.row:not(.skeleton) >> nth=${i}`, { button: "right" });
    await page.hover(".menu .item:has-text('Set as My Character')");
    await page.click(`.menu >> nth=1 >> .item >> nth=${i}`);
  }
  await page.waitForFunction(() => window.__app.S.my.slots.filter(Boolean).length === 2);
  for (const width of [600, 400]) {                                          // (400: about a phone's width)
    await page.setViewportSize({ width, height: 760 });
    await page.waitForTimeout(200);
    await page.click(".mebtn");
    const [btn, menu] = [await page.locator(".mebtn").boundingBox(), await page.locator(".menu").first().boundingBox()];
    assert.ok(Math.abs(menu.x + menu.width - (btn.x + btn.width)) < 6, `at ${width} px the menu's right edge meets the button's: ${JSON.stringify({ btn, menu })}`);
    assert.ok(menu.y >= btn.y + btn.height - 2, "below the button");
    await page.hover(".menu .item:has-text('Switch Character')");
    const sub = await page.locator(".menu").nth(1).boundingBox();
    assert.ok(sub && sub.x >= 0 && sub.x + sub.width <= width, `the submenu fits on screen: ${JSON.stringify(sub)}`);
    await page.keyboard.press("Escape");
  }
  await page.setViewportSize({ width: 600, height: 760 });
});

test("Settings: a change is saved by the core and survives a reload", async () => {
  await page.click(".mebtn");
  await page.click(".menu .item:has-text('Settings')");
  const toggle = ".setting:has(.grow:text-is('Enemy Alert')) .toggle";
  await page.waitForSelector(toggle);
  const was = await page.evaluate(() => !!window.__app.S.cfg.alert_enemy);
  await page.click(toggle);
  await page.waitForTimeout(300);
  await page.reload();
  await page.waitForFunction(() => window.__app?.S?.cfg, null, { timeout: 20000 });
  assert.equal(await page.evaluate(() => !!window.__app.S.cfg.alert_enemy), !was);
});

test("the core restarts on its own if it stops, and search works again (2.12.5)", async () => {
  const pid = await app.evaluate(() => process.pid);                         // (the core is main.js's child)
  assert.ok(pid);
  const kill = process.platform === "win32"
    ? `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"ParentProcessId=${pid}\\" | Where-Object { $_.CommandLine -match 'shugotracker\\.core|shugo-core' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"`
    : `pkill -9 -P ${pid} -f 'shugotracker[.]core'`;
  execSync(kill);
  await page.waitForTimeout(2500);                                              // restarted, window reloaded
  page = await byUrl("index.html", 10000);
  await page.waitForFunction(() => window.__app?.S?.cfg, null, { timeout: 20000 });
  await page.click(".tabs .tab:has-text('Search')");
  await page.fill(".searchbox input", "Ari");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".row:not(.skeleton)", { timeout: 15000 });
});
