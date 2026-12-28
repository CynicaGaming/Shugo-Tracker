// Which pages are the app's own: only the files in its renderer folder, never any other file on the computer.
// (main.js trusts these with the window controls and the core; desktop/test/main.test.mjs checks it.)
const path = require("path");
const { fileURLToPath } = require("url");

const PAGES = path.join(__dirname, "renderer");

function isAppPage(url, pages = PAGES, p = path) {
  try {
    const u = new URL(url);
    if (u.protocol !== "file:") return false;
    const rel = p.relative(pages, fileURLToPath(u, { windows: p === path.win32 }));
    return !!rel && !rel.startsWith("..") && !p.isAbsolute(rel);
  } catch { return false; }
}

module.exports = { isAppPage, PAGES };
