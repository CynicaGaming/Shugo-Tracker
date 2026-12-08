// CI: README screenshots. Demo data plus one real character (Cynica, live from NCSOFT) so items and skills
// show their real icons. Saved as ../../shots/show-*.png; tools/readme_images.py frames them for docs/images.
const { _electron: electron } = require("playwright");
const path = require("path");
const fs = require("fs");

const W = 560, H = 720;

(async () => {
  const out = path.join(__dirname, "..", "..", "shots");
  fs.mkdirSync(out, { recursive: true });
  const app = await electron.launch({ args: [path.join(__dirname, ".."), "--showcase=Cynica@Kaisinel=Cynica"],
    cwd: path.join(__dirname, "..") });
  await app.firstWindow();
  let page;                                                // the main window (not the tooltip window)
  for (let i = 0; i < 100 && !page; i++) {
    page = app.windows().find((w) => w.url().endsWith("index.html"));
    if (!page) await new Promise((r) => setTimeout(r, 100));
  }
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [W, H]);
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); await page.screenshot({ path: path.join(out, `show-${name}.png`) }); };
  const core = (method, params) => page.evaluate(async ([m, p]) => {
    const b = await import(new URL("js/bridge.js", location.href).href);
    return b.call(m, p);
  }, [method, params]);
  await page.waitForTimeout(3000);

  // search
  await page.fill(".searchbox input", "Cynica");
  await page.keyboard.press("Enter");
  await shot("search", 9000);
  await page.click(".pill.more");                         // the Filters panel (class and level)
  await shot("filters", 600);
  await page.click(".pill.more");
  await page.click(".thead", { button: "right" });
  await shot("columns-menu", 400);
  await page.keyboard.press("Escape");

  // favorites: star a few
  for (const i of [2, 4, 5, 7]) await page.click(`.row:nth-child(${i}) .c.star`).catch(() => {});
  await page.fill(".searchbox input", "");                // an empty search box shows your favorites
  await shot("favorites", 800);
  await page.fill(".searchbox input", "Cynica");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(6000);

  // profile
  await page.click(".row");
  await page.waitForSelector(".pbody .gear", { timeout: 30000 });
  await shot("profile-gear", 800);
  await page.evaluate(() => { window.tipsInWindow = true; });   // (tooltips beside the window aren't in the page shot)
  await page.hover(".slot");
  await shot("profile-gear-tip", 900);
  await page.click(".ptabs .tab:nth-child(2)");
  await page.hover(".stile").catch(() => {});
  await shot("profile-skills-tip", 900);
  await page.click(".ptabs .tab:nth-child(3)");
  await page.click(".btabs .tab:has-text('Ariel')").catch(() => {});
  await page.waitForSelector(".board .node.tiled", { timeout: 20000 });
  await page.click(".bfind .bspy");                        // Search Nodes, mid-search: the matches glow
  await page.fill(".bfind input", "Accuracy");
  await shot("profile-daevanion", 2500);
  await page.press(".bfind input", "Escape");
  await page.click(".tab.back");

  // Nearby and Recent (demo players)
  await core("nearby.enable", { on: true });
  await page.waitForTimeout(6000);
  await page.click(".tabs .tab:has-text('Nearby')");
  await shot("nearby", 1500);
  await core("demo.teleport", {});
  await page.waitForTimeout(3000);
  await page.click(".seg.subtabs button:has-text('Recent')");
  await shot("recent", 1500);

  // PVP log and Server Status
  await page.click(".tabs .tab:has-text('PVP')");
  await shot("pvp", 1500);
  await page.click(".titlebar .st-logo");
  await page.waitForSelector(".st-row", { timeout: 20000 });
  await shot("status", 1500);
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
