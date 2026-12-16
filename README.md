<p align="center">
  <img src="docs/images/banner.png" alt="Shugo Tracker" width="100%">
</p>

<p align="center">
  <a href="https://github.com/CynicaGaming/Shugo-Tracker/releases/download/v2.12.17/Shugo-Tracker-2.12.17-Windows.exe"><img src="docs/images/download.png" alt="Download for Windows" height="48"></a>
  &nbsp;
  <a href="https://github.com/CynicaGaming/Shugo-Tracker/releases/download/v2.12.17/Shugo-Tracker-2.12.17-Android.apk"><img src="docs/images/download-android.png" alt="Download for Android" height="48"></a>
  <br><sub><a href="https://github.com/CynicaGaming/Shugo-Tracker/releases/latest">Latest release notes</a></sub>
</p>

<p align="center">AION 2 character lookup and nearby-player tracker for Windows and Android.</p>

<p align="center">
  <img src="docs/images/hero.png" alt="Search results and a character's gear with an item tooltip" width="92%">
</p>

## Search

<p align="center"><img src="docs/images/search.png" alt="Search results" width="60%"></p>

## Profiles

<p align="center"><img src="docs/images/gear.png" alt="A character's gear with an item tooltip" width="60%"></p>

<p align="center">Hold <b>Alt</b> over an item to compare it with your own.</p>

<p align="center">
  <img src="docs/images/skills.png" alt="Skills with a skill tooltip" width="48%">
  <img src="docs/images/daevanion.png" alt="A Daevanion board, searching for Accuracy" width="48%">
</p>

## Nearby and PVP

<p align="center">
  <img src="docs/images/nearby.png" alt="Nearby players" width="32%">
  <img src="docs/images/recent.png" alt="Recent players" width="32%">
  <img src="docs/images/pvp.png" alt="The PVP log" width="32%">
</p>

<p align="center">Right-click a tab to pop it out over the game.</p>

<p align="center"><sub>Windows only, and off until you turn it on. It reads the game's traffic on your own PC and never sends or changes anything (<a href="#frequently-asked-questions">FAQ</a>).</sub></p>

## Server Status

<p align="center"><img src="docs/images/status.png" alt="Server Status" width="60%"></p>

<p align="center">Click the logo to open it. The bell on a server notifies you when it goes down or comes back.</p>

<p align="center"><sub>Server status from aion2.gaming.tools; Announcements and Patch Notes from NCSOFT.</sub></p>

## Android

<p align="center">
  <img src="docs/images/android.png" alt="The Android app: search, an item tooltip and a character's stats" width="92%">
</p>

<p align="center">Everything except Nearby and PVP.</p>

## Also

- Up to five of your own characters; switch between them from your name in the top right.
- Portable: one exe, and everything it saves stays in its folder.
- Updates itself.
- No account. Anonymous usage stats are on by default and can be turned off in Settings ([what's sent](docs/PRIVACY.md)).

<p align="center">
  <img src="docs/images/favorites.png" alt="Favorites" width="32%">
  <img src="docs/images/filters.png" alt="Filters" width="32%">
  <img src="docs/images/columns.png" alt="Choosing columns" width="32%">
</p>

---

## Getting Started

**Windows:** [download the exe](https://github.com/CynicaGaming/Shugo-Tracker/releases/download/v2.12.17/Shugo-Tracker-2.12.17-Windows.exe), put it in a folder of its own and run it.
The first time, SmartScreen may warn you: **More info → Run anyway**. Play in borderless windowed mode so the tracker can sit on top.

**Android (8.0 or newer):** [download the APK](https://github.com/CynicaGaming/Shugo-Tracker/releases/download/v2.12.17/Shugo-Tracker-2.12.17-Android.apk) on your phone and open it.
Android asks once to allow installs from your browser. If you had it before 2.12.0, uninstall that one first: it was signed with an older key.

## Frequently Asked Questions

<details>
<summary><b>Will it get me banned?</b></summary>
<br>
Search and profiles use NCSOFT's public website data, the same as looking someone up in a browser.
Nearby reads the game's network traffic on your PC. It never sends, changes or injects anything, but reading game
traffic may still be against AION 2's Terms of Service. Use Nearby at your own risk.
</details>

<details>
<summary><b>Why does Nearby ask for administrator?</b></summary>
<br>
Windows only lets administrators read network traffic. When Nearby starts, Windows asks to run one small helper
as administrator; it reads the game's traffic and hands it to the app. The app itself never runs as administrator.
While Nearby is on, the helper keeps one firewall rule ("Shugo Tracker (Nearby)") and removes it when it stops.
</details>

<details>
<summary><b>Why does Windows warn me when I run it?</b></summary>
<br>
The exe isn't code-signed yet, so SmartScreen doesn't know it. Every release is built automatically from the code here.
</details>

<details>
<summary><b>Where are my settings and favorites?</b></summary>
<br>
On Windows, in the <code>data</code>, <code>cache</code> and <code>logs</code> folders next to the exe. Updates only replace
the exe, and you can move the whole folder anywhere. On Android, inside the app.
</details>

<details>
<summary><b>Why is there a Shugo Tracker shortcut in my Start menu?</b></summary>
<br>
Windows only shows an app's notifications if a Start menu shortcut carries its id. With no installer to make one,
Shugo Tracker keeps that shortcut itself. Deleting it is harmless; it comes back the next time the app starts.
</details>

<details>
<summary><b>Why isn't the Android app on Google Play?</b></summary>
<br>
It's installed from the releases here, like the Windows app, and updates itself from Settings → Updates.
</details>

---

<p align="center">
  <a href="CHANGES.md">What's New</a> · <a href="docs/PRIVACY.md">Privacy</a> · <a href="SECURITY.md">Security</a> ·
  <a href="docs/DEVELOPMENT.md">Development</a> · <a href="LICENSE">License (GPL-3.0)</a>
</p>

<p align="center">
  <sub>Shugo Tracker is a fan-made tool and isn't affiliated with or endorsed by NCSOFT. AION is a trademark of NCSOFT Corporation.<br>
  Thanks to <a href="https://shugo.gg/">Shugo.GG</a> for their skill data and <a href="https://metabot.gg/en/aion-2">MetaBot.GG</a> for their wing data.</sub>
</p>
