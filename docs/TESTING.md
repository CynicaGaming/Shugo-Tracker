# Testing

One command runs every offline test, in the order CI runs them:

```
python tools/check.py          # core, window and click-through tests (--fast: skip the click-through)
```

## The layers

| Layer | Where | What it proves |
|---|---|---|
| Core | `tests/` (`python -m unittest discover -s tests -t .`) | The Python core: search, profiles, favorites, settings, Server Status, notifications, usage stats, the PVP log, Nearby (decoding, tracking, capture, the elevated helper) and the Android core and its updater. `test_core_rpc.py` is the contract with the window: every request it can send, against a demo core. A new `rpc_` method fails it until it has a test. |
| Recordings | `tests/test_real_fights.py`, `tests/fixtures/*.bin` | Real game traffic (open world, arena, a duel, PvE) replayed through Nearby and the PVP log. Add a recording when a bug comes from the game. |
| Window | `desktop/test/*.test.mjs` (`npm test` in `desktop/`) | The page's helpers (columns, sorting, Alt-compare), the updater (check, download, checksum, swap, errors) and which pages the app trusts. No Electron needed. |
| Click-through | `desktop/test/ui.e2e.mjs` (`npm run test:ui`) | The real app in demo mode, driven by Playwright: search, a profile and its tooltip window, favorites, Nearby and its counts, pop-outs, PVP, Server Status, settings surviving a reload, and the core restarting after a crash. Any error in any window fails it. |
| Built app | CI only (Windows) | The core built with PyInstaller answers over its pipe, the exe builds, starts three times, sets its icon and its notification shortcut. |
| Live | CI only, warns | A real search and profile against NCSOFT, a loading-speed benchmark, README screenshots. They don't block a release, so an NCSOFT outage can't stop one. |

The demo (`--demo`) has no network and no game: search, profiles, Nearby, PVP and Server Status all run on made-up
data from `shugotracker/demo.py`.

## The release gate

**Publish release** only runs on a commit whose **Tests** workflow passed. Tests passes when the core, window,
click-through and built-app layers pass, and Python coverage stays at 80% or more. The **Android** workflow builds
the APK and starts it in an emulator.

## Before a release: what only a person can check

CI can't play AION 2 or answer a Windows permission prompt. When a release changes Nearby, the updater or Android,
check these by hand:

- **Nearby:** with the game running, turn Nearby on. Windows asks once, players appear, and saying No shows Try
  Again.
- **Update:** from the previous version, Settings → Updates downloads the new one, and clicking Restart opens it.
- **Android:** the update installs over the previous version.

## Adding a test

- A bug fix gets a test that fails without the fix. The 2.12.6 Nearby count test does this: it moves the crowd to
  Recent with `demo.teleport` and compares every count.
- A new request from the window to the core: a case in `tests/test_core_rpc.py`, and its name in `RPCS`.
- A new screen or control: a step in `desktop/test/ui.e2e.mjs`, using the demo data.
