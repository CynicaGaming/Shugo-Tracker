<p align="center">
  <img src="docs/images/banner.png" alt="Shugo Tracker" width="100%">
</p>

<p align="center">
  <a href="https://github.com/CynicaGaming/Shugo-Tracker/releases/download/v2.12.11/Shugo-Tracker-2.12.11-Windows.exe"><img src="docs/images/download.png" alt="Download for Windows" height="48"></a>
  &nbsp;
  <a href="https://github.com/CynicaGaming/Shugo-Tracker/releases/download/v2.12.11/Shugo-Tracker-2.12.11-Android.apk"><img src="docs/images/download-android.png" alt="Download for Android" height="48"></a>
  <br><sub><a href="https://github.com/CynicaGaming/Shugo-Tracker/releases/latest">Latest release notes</a></sub>
</p>

<p align="center">Look up any AION 2 character, see what they're wearing, and know who's around you.<br>
A small window that sits on top of the game. Also on Android.</p>

<p align="center">
  <img src="docs/images/hero.png" alt="Search results and a character's gear with an item tooltip" width="92%">
</p>

## Search

<table>
<tr>
<td width="52%"><img src="docs/images/search.png" alt="Search results"></td>
<td>

Every Global region at once, as you type.

Filter by faction, class and level, sort by any column, and pick which columns you see.

</td>
</tr>
</table>

## Profiles

<table>
<tr>
<td>

Hover anything for the game's own tooltip: gear, mana stones, Arcana sets, skills at that character's level.

Hold **Alt** over an item to compare it with yours.

</td>
<td width="52%"><img src="docs/images/gear.png" alt="A character's gear with an item tooltip"></td>
</tr>
</table>

<p align="center">
  <img src="docs/images/skills.png" alt="Skills with a skill tooltip" width="48%">
  <img src="docs/images/daevanion.png" alt="A Daevanion board, searching for Accuracy" width="48%">
</p>

<p align="center">Daevanion boards in the game's own art. <b>Search a board</b> and every match lights up; zoom in to look closer.</p>

## Nearby and PVP

<table>
<tr>
<td width="52%"><img src="docs/images/nearby.png" alt="Nearby players"></td>
<td>

The players around you, enemies and allies, with their combat power and gear score. **Recent** remembers everyone you've crossed paths with.

The **PVP** log keeps every kill, death, assist and duel, and every fight with each player.

Right-click a tab to **pop it out** as a slim overlay over the game.

<sub>Windows only, and off until you turn it on. It reads the game's traffic on your own PC and never sends or changes anything. See <a href="#frequently-asked-questions">the FAQ</a>.</sub>

</td>
</tr>
</table>

<p align="center">
  <img src="docs/images/pvp.png" alt="The PVP log" width="48%">
  <img src="docs/images/recent.png" alt="Recent players" width="48%">
</p>

## Server Status

<table>
<tr>
<td>

Click the logo for every server's status, population and login queue.

Ring a server's **bell** to know when it goes down or comes back. Announcements and Patch Notes open right in the app.

<sub>Server status comes from aion2.gaming.tools; Announcements and Patch Notes from NCSOFT's official boards.</sub>

</td>
<td width="52%"><img src="docs/images/status.png" alt="Server Status"></td>
</tr>
</table>

## Android

<p align="center">
  <img src="docs/images/android.png" alt="The Android app: search, an item tooltip and a character's stats" width="92%">
</p>

<p align="center">Search, profiles, favorites and Server Status on your phone. Nearby and PVP stay on Windows, beside the game.</p>

## Also

- Star favorites, and save up to five of your own characters to switch between.
- Always on top, any opacity, resizable from any edge.
- One portable exe. Everything it keeps stays in its own folder.
- Updates itself.
- No account. Anonymous usage statistics can be turned off in Settings ([what it sends](docs/PRIVACY.md)).

<p align="center">
  <img src="docs/images/favorites.png" alt="Favorites" width="32%">
  <img src="docs/images/filters.png" alt="Filters" width="32%">
  <img src="docs/images/columns.png" alt="Choosing columns" width="32%">
</p>

---

## Getting Started

**Windows:** [download the exe](https://github.com/CynicaGaming/Shugo-Tracker/releases/download/v2.12.11/Shugo-Tracker-2.12.11-Windows.exe), put it in a folder of its own and run it.
The first time, SmartScreen may warn you: **More info → Run anyway**. Play in borderless windowed mode so the tracker can sit on top.

**Android (8.0 or newer):** [download the APK](https://github.com/CynicaGaming/Shugo-Tracker/releases/download/v2.12.11/Shugo-Tracker-2.12.11-Android.apk) on your phone and open it.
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
  Skill descriptions courtesy of <a href="https://metabot.gg/en/aion-2/skills">MetaBot.GG</a>.</sub>
</p>
