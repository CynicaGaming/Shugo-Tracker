// The main process's testable parts: the updater (GitHub faked) and which pages are the app's own.
// node --test test/main.test.mjs  (no Electron needed)
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, test } from "node:test";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const { Updater, bullets } = require("../updater.js");
const { isAppPage } = require("../pages.js");

// ───── pages ─────
test("only files in the renderer folder are the app's own", () => {
  const pages = path.join(os.tmpdir(), "app.asar", "renderer");
  const url = (p) => pathToFileURL(p).href;
  assert.ok(isAppPage(url(path.join(pages, "index.html")) + "?pop=nearby", pages));
  assert.ok(isAppPage(url(path.join(pages, "tip.html")), pages));
  assert.ok(!isAppPage(url(path.join(os.tmpdir(), "Downloads", "evil.html")), pages));
  assert.ok(!isAppPage(url(path.join(pages, "..", "main.js")), pages));
  assert.ok(!isAppPage(url(pages + "-evil/x.html"), pages));
  assert.ok(!isAppPage(url(pages), pages));
  assert.ok(!isAppPage("https://shugo.gg/index.html", pages));
  assert.ok(!isAppPage("not a url", pages));
});

test("Windows paths: drive letters and case", () => {
  const w = path.win32, pages = "C:\\Games\\Shugo\\app\\resources\\app.asar\\renderer";
  assert.ok(isAppPage("file:///C:/Games/Shugo/app/resources/app.asar/renderer/index.html", pages, w));
  assert.ok(isAppPage("file:///c:/games/shugo/app/resources/app.asar/renderer/index.html", pages, w));
  assert.ok(!isAppPage("file:///C:/Users/me/Downloads/index.html", pages, w));
  assert.ok(!isAppPage("file:///D:/Games/Shugo/app/resources/app.asar/renderer/index.html", pages, w));
});

// ───── updater ─────
const EXE = Buffer.alloc(300000, 7);
const SHA = crypto.createHash("sha256").update(EXE).digest("hex");
const rel = ({ version = "99.0.0", sha = SHA, exe = true, checksum = true } = {}) => {
  const name = `Shugo-Tracker-${version}-Windows.exe`;
  return {
    tag_name: `v${version}`, body: "- Fixed: a thing\n- **Added** [a link](https://x)\n* Full Changelog: x", sha,
    assets: [exe && { name, browser_download_url: "https://x/exe", size: EXE.length },
      exe && checksum && { name: `${name}.sha256`, browser_download_url: "https://x/sha" }].filter(Boolean),
  };
};
let dir, realFetch, release, failDisk;
const fakeFetch = async (url) => {
  if (url.includes("releases/latest")) return release.status ? new Response("", { status: release.status }) : Response.json(release);
  if (url.endsWith("/sha")) return new Response(`${release.sha}  file.exe\n`);
  return new Response(EXE, { headers: { "content-length": String(EXE.length) } });
};
const updater = () => {
  const exe = path.join(dir, "Shugo-Tracker-2.0.0-Windows.exe");
  fs.writeFileSync(exe, "old version");
  const states = [];
  const u = new Updater({ exe, dir, version: "2.0.0", dev: false, onChange: (s) => states.push(s.state) });
  return { u, exe, states };
};
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "upd-"));
  realFetch = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  release = rel();
  failDisk = false;
});
afterEach(() => { globalThis.fetch = realFetch; fs.rmSync(dir, { recursive: true, force: true }); void failDisk; });

test("release notes: the bullet lines, plain text", () => {
  assert.deepEqual(bullets(rel().body), ["Fixed: a thing", "Added a link"]);
  assert.deepEqual(bullets(""), []);
});

test("check → available → download → ready → swap: the new exe takes the version's name", async () => {
  const { u, exe, states } = updater();
  await u.act("check");
  assert.equal(u.state.state, "available");
  assert.equal(u.state.latest, "99.0.0");
  assert.deepEqual(u.state.notes, ["Fixed: a thing", "Added a link"]);
  await u.act("download");
  assert.equal(u.state.state, "ready");
  assert.ok(states.includes("downloading"));
  assert.ok(u.swap());
  const now = path.join(dir, "Shugo-Tracker-99.0.0-Windows.exe");
  assert.deepEqual(fs.readFileSync(now), EXE);
  assert.equal(fs.readFileSync(`${exe}.old`, "utf8"), "old version");        // set aside, removed next start
  new Updater({ exe: now, dir, version: "99.0.0", dev: false });
  assert.ok(!fs.existsSync(`${exe}.old`));
});

test("a checksum mismatch never leaves a file to install", async () => {
  release = rel({ sha: "0".repeat(64) });
  const { u } = updater();
  await u.act("check");
  await u.act("download");
  assert.equal(u.state.state, "error");
  assert.equal(u.state.error, "checksum mismatch");
  assert.ok(!fs.existsSync(u.staged));
});

test("no checksum or no exe in the release: nothing is downloaded", async () => {
  for (const r of [rel({ checksum: false }), rel({ exe: false })]) {
    release = r;
    const { u } = updater();
    await u.act("check");
    await u.act("download");
    assert.equal(u.state.state, "error");
    assert.ok(!fs.existsSync(u.staged));
  }
});

test("a write error (disk full, file locked) ends the download with an error", async () => {
  const { u } = updater();
  await u.act("check");
  fs.mkdirSync(u.staged);                                    // the staged path can't be written
  await u.act("download");
  assert.equal(u.state.state, "error");
  fs.rmSync(u.staged, { recursive: true, force: true });
});

test("same, older, GitHub error, dev build", async () => {
  release = rel({ version: "2.0.0" });
  let { u } = updater();
  await u.act("check");
  assert.equal(u.state.state, "uptodate");
  release = { status: 403 };
  await u.act("check");
  assert.equal(u.state.state, "error");
  assert.equal(u.state.error, "GitHub 403");
  const dev = new Updater({ exe: path.join(dir, "x.exe"), dir, version: "0.0.0-dev", dev: true });
  dev.start(3600);
  assert.equal(dev.state.state, "dev");
  await dev.act("check");
  assert.equal(dev.state.state, "dev");
});

test("quitting with an update ready installs it", async () => {
  const { u } = updater();
  await u.act("check");
  await u.act("download");
  u.onQuit();
  assert.ok(fs.existsSync(path.join(dir, "Shugo-Tracker-99.0.0-Windows.exe")));
});

// ───── bundled Daevanion tiles (profile.js tileOf) ─────
test("every Daevanion tile the board can ask for is bundled", () => {
  const src = fs.readFileSync(path.join(here, "..", "renderer", "js", "profile.js"), "utf8");
  const starts = [...src.match(/const START_TILE = \{([^}]+)\}/)[1].matchAll(/"([a-z]+)"/g)].map((m) => `start_${m[1]}`);
  const grades = ["common", "rare", "legend", "unique"].flatMap((g) => [g, `${g}_open`]);
  assert.equal(starts.length, 9);
  for (const n of [...grades, ...starts]) {
    assert.ok(fs.existsSync(path.join(here, "..", "renderer", "img", "daevanion", `board_icon_${n}.png`)), n);
  }
});

// ───── icon cache (iconcache.js) ─────
test("icons are fetched once, then served from the cache folder", async () => {
  const { iconCache } = require("../iconcache.js");
  const icons = path.join(dir, "icons");
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  let calls = 0;
  const upstream = async (req) => {
    calls++;
    if (req.url.includes("missing")) return new Response("nope", { status: 404, headers: { "content-type": "text/html" } });
    return new Response(PNG, { headers: { "content-type": "image/png" } });
  };
  const c = iconCache(icons, upstream);
  const icon = "https://assets.playnccdn.com/static-aion2-gamedata/resources/Icon_Item_Sword_01.png";
  for (let i = 0; i < 3; i++) {
    const res = await c.handle(new Request(icon));
    assert.equal(res.headers.get("content-type"), "image/png");
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), PNG);
  }
  assert.equal(calls, 1, "fetched once");
  assert.equal(fs.readdirSync(icons).length, 1);
  assert.equal(fs.readdirSync(icons).filter((f) => f.endsWith(".tmp")).length, 0);
  // the next start: still on disk, nothing fetched
  calls = 0;
  await iconCache(icons, upstream).handle(new Request(icon));
  assert.equal(calls, 0);
  // not kept: errors, other hosts, portraits, anything not an image, non-GET
  for (const url of [icon.replace("Sword", "missing"), "https://profileimg.plaync.com/game_profile_images/aion2global/x.png",
    "https://api.github.com/repos/x/releases/latest", "https://assets.playnccdn.com/static-aion2-gamedata/data.json"]) {
    await c.handle(new Request(url));
  }
  await c.handle(new Request(icon.replace("Sword", "Axe"), { method: "POST", body: "x" }));
  assert.equal(fs.readdirSync(icons).length, 1, "only good game-data images are kept");
});

test("icons are kept shrunk; a shrink that fails keeps the original", async () => {
  const { iconCache } = require("../iconcache.js");
  const up = async () => new Response(Buffer.from("a big icon"), { headers: { "content-type": "image/png" } });
  const small = iconCache(path.join(dir, "s"), up, () => Buffer.from("small"));
  const url = "https://assets.playnccdn.com/static-aion2-gamedata/resources/b.png";
  assert.equal(Buffer.from(await (await small.handle(new Request(url))).arrayBuffer()).toString(), "small");
  assert.equal(fs.readFileSync(path.join(dir, "s", fs.readdirSync(path.join(dir, "s"))[0]), "utf8"), "small");
  const broken = iconCache(path.join(dir, "b"), up, () => { throw new Error("not an image"); });
  assert.equal(Buffer.from(await (await broken.handle(new Request(url))).arrayBuffer()).toString(), "a big icon");
});

test("a cache folder that can't be written still shows the icon", async () => {
  const { iconCache } = require("../iconcache.js");
  const blocked = path.join(dir, "blocked");
  fs.writeFileSync(blocked, "a file where the folder should be");
  const c = iconCache(blocked, async () => new Response(Buffer.from("img"), { headers: { "content-type": "image/png" } }));
  const res = await c.handle(new Request("https://assets.playnccdn.com/static-aion2-gamedata/resources/a.png"));
  assert.equal(res.status, 200);
  assert.equal(Buffer.from(await res.arrayBuffer()).toString(), "img");
});
