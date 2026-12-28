# Development

How Shugo Tracker is put together, and how to run, test, build and release it.

## How it fits together

```
desktop/                 the Windows app (Electron)
  main.js                windows, pop-outs, tooltips window, notifications, the hidden Server Status page, IPC
  preload.js             the only bridge from the page to main.js and the core (window.shugo)
  updater.js             self-update from GitHub Releases (checksum-verified)
  pages.js               which pages are the app's own (trusted with the window controls and the core)
  iconcache.js           item and skill icons kept in cache\icons (shrunk to 128 px); main.js routes https through it; Android: IconCache.kt
  renderer/              the page: index.html, js/*.js (ES modules), css/*.css. Shared with the Android app
  launcher/Launcher.cs   the small exe users run: unpacks the app once per version and starts it
  build-exe.ps1          builds desktop/dist/ShugoTracker.exe
  test/                  *.test.mjs (npm test), ui.e2e.mjs (click-through), shots.js and readme.js (screenshots)
shugotracker/            the core (Python): everything that isn't drawing the window
  core.py                the core: JSON lines over stdin/stdout, one rpc_* method per request
  aion2api.py, store.py  NCSOFT's search and character API; the profile cache (SQLite)
  profile.py, skilldata.py, wingdata.py  profiles, skill descriptions (data/skills.json.gz), wing stats (data/wings.json)
  nearby.py, capture.py, protocol.py, tracker.py, reassembly.py, lz4block.py   Nearby: reading the game's traffic
  capturehelper.py       Nearby's capture helper: the only part run as administrator (shugo-core --capture)
  pvplog.py              the PVP Log
  status.py              Server Status: the server table, the official boards, alerts
  notifications.py       the notifications log (the bell)
  usage.py               anonymous usage statistics (docs/PRIVACY.md)
  mobile.py              the Android app's core (Chaquopy) and its updater
  config.py, favorites.py, profiles.py, servers.py, logfiles.py, demo.py
  devserver.py           the page in a normal browser, for previewing without Electron
  cli.py                 command-line search, benchmark and Nearby replay (used by CI)
android/                 the Android app: a WebView showing desktop/renderer, the core through Chaquopy
tools/                   README images, icons, skill data, turning Nearby recordings into test fixtures
tests/                   Python tests; tests/fixtures holds real (distilled) Nearby recordings
```

The window and the core talk in JSON lines. The page sends `{"id", "method", "params"}`. The core answers with
`{"id", "result"}` or `{"id", "error"}`, and pushes `{"event", "data"}` (search results, Nearby, status,
notifications…). On Windows the lines travel over the core process's stdin and stdout. On Android they go through
`AndroidCore.send` and `window.__shugoIn`.

## Running from source

You need Python 3.12 and Node 22.

```
pip install -r requirements.txt
cd desktop && npm install && npm start          # the Windows app, running the core with your Python
npm run demo                                    # demo data: no network, sample players and fights
```

To preview the page in a browser instead of Electron:

```
python -m shugotracker.devserver --demo --port 8790    # then open http://127.0.0.1:8790 (add ?mobile for the phone layout)
```

## Tests

```
python tools/check.py          # every offline test: core, window and click-through (see TESTING.md)
```

[TESTING.md](TESTING.md) has the test layers, what blocks a release, and what to check by hand before one.

## Building

- **Windows:** `python -m PyInstaller --noconfirm --clean ShugoCore.spec` from the repository root, then
  `desktop/build-exe.ps1`.
- **Android:** `gradle -p android assembleRelease` (needs the Android SDK). The core and the page are copied in at
  build time. Built on your own machine, the APK is signed with the debug key. Releases are signed in CI with the
  release key, which lives only in the repository's Actions secrets (`ANDROID_KEYSTORE_B64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`). Every release must use that same key, or Android won't install it
  as an update.

## Releasing

1. Add a `## <version>` section at the top of `CHANGES.md`. Its lines become the release notes and the update notes
   in the app.
2. Push to `main` and wait for **Tests** to pass.
3. Run the **Publish release** workflow with the version, for example from the Actions tab or with
   `gh workflow run release.yml -f version=2.12.0`.

The release workflow does the rest:
- builds the Windows exe and the Android APK;
- attaches them with their checksums;
- updates the README's download links.

It refuses to publish a commit whose tests haven't passed. Copies of the app already installed pick the release
up within the hour.

## Notes

- The usage statistics server (a Cloudflare Worker) and its admin panel are kept outside this repository.
- Server ids and names come from the GPL-3.0 A2Tools-DPS-Meter project (see `shugotracker/server_table.py`).
- Skill descriptions (`shugotracker/data/skills.json.gz`) and wing stats (`shugotracker/data/wings.json`) ship with
  the app, keyed by the game's IDs. After a patch that adds or changes a class, run `python tools/fetch_skills.py`
  (Shugo.GG's public skill pages) and commit the file. Wings are edited by hand: `wingdata.py` shows an entry's shape.
