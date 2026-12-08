// Item and skill icons from NCSOFT's game-data image server, kept for good in cache\icons next to the exe: an icon
// seen once loads from disk after that, offline too, and survives Chromium clearing its own cache.
// main.js routes the windows' https requests through handle(); everything else goes straight through.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const CACHEABLE = /^https:\/\/assets\.playnccdn\.com\/static-aion2-gamedata\/[^?#]+\.(png|jpe?g|webp|gif)$/i;
const TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

// shrink(buffer) -> smaller buffer: NCSOFT's icons are 256-512 px and shown at about 40, so main.js keeps 128.
function iconCache(dir, upstream, shrink = (b) => b) {
  const fileFor = (url) => {
    const ext = url.match(CACHEABLE)[1].toLowerCase();
    return { file: path.join(dir, `${crypto.createHash("sha1").update(url).digest("hex")}.${ext}`), type: TYPES[ext] };
  };
  const cacheable = (req) => req.method === "GET" && CACHEABLE.test(req.url);

  async function handle(req) {
    if (!cacheable(req)) return upstream(req);
    const { file, type } = fileFor(req.url);
    try {
      return new Response(await fs.promises.readFile(file), { headers: { "content-type": type } });
    } catch { /* not cached yet */ }
    const res = await upstream(req);
    if (!res.ok || !(res.headers.get("content-type") || "").startsWith("image/")) return res;
    const original = Buffer.from(await res.arrayBuffer());
    let body = original;
    try { body = shrink(original) || original; } catch { /* keep the original */ }
    try {                                                  // written whole, then renamed: never a half file
      await fs.promises.mkdir(dir, { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmp, body);
      await fs.promises.rename(tmp, file);
    } catch { /* disk full or read-only folder: still shown, just not kept */ }
    return new Response(body, { status: res.status, headers: { "content-type": body === original ? res.headers.get("content-type") : "image/png" } });
  }

  return { handle, cacheable };
}

module.exports = { iconCache, CACHEABLE };
