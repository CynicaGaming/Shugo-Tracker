# Security

## Reporting a problem

Please report security problems privately, through **GitHub → Security → Report a vulnerability** on this
repository, rather than in a public issue. Include what you found, how to reproduce it, and which version you're on
(Settings → Updates, or About).

## How the app protects you

**Downloads**
- Every release is built from this repository by GitHub Actions. Nothing is built or uploaded by hand.
- A release is only published after the test run for that exact commit has passed.
- The Windows exe and Android APK come with `.sha256` checksums. The built-in updater downloads only from this
  repository's releases, over HTTPS, and refuses a file whose checksum doesn't match.

**Windows app (Electron)**
- The app's windows only ever show the app's own pages. They can't be navigated anywhere else.
- Links open in your browser. Only web addresses are opened, never local files or other programs.
- The pages run sandboxed, with no Node.js access and a strict Content Security Policy: no outside scripts,
  frames, plugins or forms.
- The pages reach the rest of the app through a small bridge, and only the app's own pages can use it.
- Pages get no permissions except copying a name to the clipboard.
- The Server Status page is read in a separate, sandboxed session that can only reach that site.
- Nearby's capture runs in its own small helper, the only part that runs as administrator. It only sends the game's
  traffic to the app over a local connection, after a one-time secret, and stops when the app closes that connection.
  The windows never run as administrator.
- Announcement and patch-note articles have scripts, frames, forms and event handlers removed before they're shown.

**Android app**
- The app's page is served from the app's own assets. It has no file or content access.
- Links open in your browser.
- Updates are verified the same way as on Windows. Android only installs an update signed with the same key as the
  installed app.

**Your data**
- See [docs/PRIVACY.md](docs/PRIVACY.md) for everything the app keeps and sends.

## Known limitations

- The Windows exe isn't code-signed yet, so Windows SmartScreen warns the first time it runs.
- Until 2.11.3 the Android signing key was kept in this repository, so it's public. From 2.12.0 the app is signed
  with a new key kept only as a GitHub Actions secret. An APK signed with the old key can't install over 2.12.0 or
  later. Install Shugo Tracker only from this repository's releases.
