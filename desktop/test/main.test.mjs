// The main process's testable parts: the updater (GitHub faked) and which pages are the app's own.
// node --test test/main.test.mjs  (no Electron needed)
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, test } from "node:test";

const require = createRequire(import.meta.url);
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
