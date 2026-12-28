# What's new

Each release's notes come from its section here (shown in Settings → Updates). Keep each line short.

## 2.12.21
- Changed: Daevanion board tabs wrap onto a second row on narrow windows and phones, so all seven boards (Marchutan included) stay in view

## 2.12.20
- Changed: mana stones and theostones show in their grade's colour

## 2.12.19
- Added: skill tooltips list the skill's Specialty options, dimmed until the skill level unlocks them

## 2.12.18
- Added: Brawler skill descriptions
- Changed: every class's skill descriptions are now from Shugo.GG

## 2.12.17
- Removed: hover text on server rows that repeated what's already shown (status, faction, population, queue)

## 2.12.16
- Changed: the wings' Owned Effect no longer says "+0"; enhanced wings read "+N Name" like other gear

## 2.12.15
- Changed: your wings moved from Cosmetics to the end of Equipment, with a tooltip showing what they give when equipped and owned at their level
- Changed: when the Server column doesn't fit (on Android, or a narrow window), the server and region show under each name
- Changed: Philosopher's Stone lines always come last in an item's stats
- Removed: the Area column and Name This Area
- Fixed: the menu under your picture opened off to the left once you had more than one character (very noticeable on Android)

## 2.12.14
- Fixed (Android): the keyboard no longer closes after every letter while you type a search

## 2.12.13
- Added (Android): pinch to zoom the Daevanion board
- Fixed (Android): swiping on the Daevanion board now scrolls the page when it isn't zoomed in

## 2.12.12
- Changed: the Daevanion board's tiles come with the app instead of NCSOFT's website, so a change to their site can't break the board
- Changed: item and skill icons are kept once they've been seen (on Windows, in the cache folder next to the app), so they load instantly, offline too

## 2.12.11
- Changed: on the Daevanion board, the mouse wheel only zooms over the board itself; beside it, it scrolls the page
- Added: an X on the right of the open Search Nodes box clears the search and folds it
- Fixed: the zoom + and − icons sat slightly off centre

## 2.12.10
- Added: zoom on the Daevanion board: + / − buttons and a slider on its right edge, the mouse wheel zooms around the pointer, and you drag to move around when zoomed in. The zoom stays while you switch boards
- Changed: the board sits on its own lit panel, and Search Nodes folds into a spyglass in the panel's corner (Escape clears and folds it)

## 2.12.9
- Changed: the Daevanion board now uses the game's own images: each node shows its grade's tile, closed or opened, the centre shows your class's start tile, and skill nodes show the skill's icon (dimmed until opened)

## 2.12.8
- Added: Search Nodes on the Daevanion board: type a skill or stat and every matching node glows and blinks, with a count beside the box. The search stays while you switch boards

## 2.12.7
- Fixed: if a failed update download couldn't be cleaned up (antivirus holding the file), Settings stayed on "Downloading"; it now shows the error and lets you try again
- Tests: every release now passes a click-through of the real app (search, profiles, favorites, Nearby counts, pop-outs, PVP, Server Status, settings, the core restarting), plus tests for the updater and every request the window sends to the core. Live NCSOFT checks only warn, so an outage can't block a release

## 2.12.6
- Fixed: the Nearby and Recent counts under the Nearby tab now update live, instead of only when you switch tabs

## 2.12.5
- Nearby no longer restarts the whole app as administrator: Windows asks to run one small capture helper instead, and the window keeps normal rights. Declined? The Nearby tab's Try Again asks again. Ticking "Run as administrator" on the exe is no longer needed
- If the app's background core ever stops, it restarts on its own and the window picks up where it was, instead of leaving searches spinning
- Security: the app's windows only trust the app's own page files, and links in Announcements and Patch Notes open only if they're web addresses

## 2.12.4
- Fixed: an update download that hits a full disk or a locked file now stops with an error (and removes the partial file) instead of hanging on "Downloading"
- Fixed: Nearby no longer keeps the traffic state of every connection the game ever opened; long sessions with many channel changes stay lean
- Changed: turning Nearby off removes its firewall rule ("Shugo Tracker (Nearby)"); turning it on adds it again
- Android: links open in your browser only when they're web addresses
- Tidied: tooltip messages are only taken from the app's own pages, unused code and outdated comments removed

## 2.12.3
- The Server Status logo shows only the servers' state; new patch notes and announcements show on the bell instead of a second dot

## 2.12.2
- Android: the profile menu opens under the profile button instead of jumping to the left; Switch Character drops down below its row

## 2.12.1
- Cleaner look: status lights and tiles no longer glow, group headings and tags use normal capitals, server tags (EA, New, Creation Restricted) are quiet outlines, and PVP rows drop their colored washes

## 2.12.0
- Android: Shugo Tracker is now signed with a new, private key. **Uninstall the Android app and install this version once**: the update from inside the app can't install over the old one. Your favorites and settings on the phone start fresh; Windows isn't affected

## 2.11.3
- Submenus stay open while you head into them: moving diagonally across the rows below no longer swaps or closes the submenu, and resting on a row still switches right away

## 2.11.2
- Security: Electron updated (33 → 45, with a current Chromium); windows can only show the app's own pages, links open only web addresses in your browser, and updates are never installed without a matching checksum
- Tidied: unused code and styles removed; new Privacy, Security and Development pages on GitHub

## 2.11.1
- Server Status: All Servers Online / Offline (and servers Online / Offline in notifications); the up counts are gone; Last Checked
- The clock shows AM/PM

## 2.11.0
- New: notifications, on the bell beside your button: enemies spotted (with Enemy Alert on), updates, new patch notes and announcements, and your watched servers going up or down. The number shows how many are new; click one to go to it, or clear them
- Changed: an update no longer puts a blip on your button (it's in the notifications, and marked on Settings)

## 2.10.2
- Fixed: Windows notifications for Server Status show again (the app now keeps a Start menu shortcut, which Windows needs to show them)
- Settings: Enemy Alert Cooldown, Notification Volume and Notification Sound (the volume and sound are used by every notification)
- Removed: the Servers Going Down notification; the bell on a server is how to follow it

## 2.10.1
- Changed: Server Status opens from the logo (top left); its corner dot shows the servers, a blip marks new posts
- Changed: an update shows as a blip on your button and a mark on Settings in its menu
- Clicking your button again closes its menu

## 2.10.0
- Changed: four tabs instead of six: Search, Nearby, PVP and Server Status (Status is now Server Status)
- Favorites live in Search: they show whenever the search box is empty, and the ☆ in the search box shows only favorites (typing then narrows them by name)
- Recent lives in Nearby: switch between Nearby and Recent at the top; right-click the tabs to pop either list out
- Server Status: the summary is one line, so the servers start higher; "South America" is now Latin America, like everywhere else

## 2.9.0
- New: the Status tab shows every server (up, down or in maintenance, how full it is, the login queue) with EA, New and Creation Restricted tags, and Announcements and Patch Notes you can read in the app. It replaces the separate AION 2 Server Status app
- New: ring a server's bell to get a notification when it goes down or comes back. Settings → Server Status can also notify you when servers start going down and when there are new Announcements or Patch Notes. On Android too
- Fixed: in a narrow window, the tabs no longer push the pin, minimize and close buttons out of view

## 2.8.3
- Expanded usage statistics

## 2.8.2
- Changed: updates are checked every hour (plus at start, when Settings opens, and Check Now); Check for Updates shows when it last checked again

## 2.8.1
- Changed: updates are checked every 15 minutes (and at start and when Settings opens); the Check Automatically setting is gone
- Changed: settings explain themselves on a ? beside their name (hover, or tap on Android) instead of a line underneath

## 2.8.0
- New: anonymous usage statistics, so we can see how many people use Shugo Tracker and which features matter. A random id, the version, the platform and how often features are used; never names, searches or anything from the game. Turn it off in Settings → Privacy

## 2.7.6
- About: shows just the version, and the credits list only NCSOFT

## 2.7.5
- New: About, in the menu under your name: the version, links to GitHub, release notes and issues, credits and the disclaimers

## 2.7.4
- Changed: Nearby, Recent and the Nearby pop-out group players only as Elyos and Asmodian; anyone whose side isn't known goes under Unknown (no more Enemies / Allies groups)
- Releases only carry the versioned files now (Shugo-Tracker-<version>-Windows.exe / -Android.apk)

## 2.7.3
- Fixed: after a map change (leaving an arena, teleporting), players you'd already seen came back under a stray "Allies" group instead of with their side

## 2.7.2
- Changed: downloads carry their version in the name (Shugo-Tracker-2.7.2-Windows.exe, Shugo-Tracker-2.7.2-Android.apk), and on Windows each update renames the exe to its new version
- If you ticked "Run this program as an administrator" on the exe, or pinned it to the taskbar, redo it after an update (Windows ties both to the file name)

## 2.7.1
- Android: tap an item and it shows ▲/▼ against what you wear in that slot; switch to your own item at the top of the tooltip (no more "Hold ALT")

## 2.7.0
- New: Shugo Tracker for Android. Install ShugoTracker.apk from this release on your phone: search, profiles, gear tooltips (tap an item) and favorites, with updates from Settings like the desktop app. Nearby and PVP stay on the desktop app
- Fixed: an item tooltip shown inside the window (when there's no room beside it) appeared at the bottom of the window

## 2.6.10
- New: in item tooltips, the extra roll a Philosopher's Stone added is painted purple, like the game (NCSOFT marks that roll, so it works whatever the number of rolls)

## 2.6.9
- New: hovering a main stat (Might, Dexterity…) says what it does, like the deity stats

## 2.6.8
- Changed: Alert Sound's Test button is a play button; while the sound plays it turns into a stop button (handy for long custom sounds)

## 2.6.7
- Changed: the Enemy Alert settings have their own Notifications section in Settings

## 2.6.6
- Removed: the Server filter (back to how 2.6.4 was)

## 2.6.5
- New: a Server filter (Filters → Server): pick one server, e.g. Kaisinel · NA East, and Search asks NCSOFT for that server only (so totals are right); Favorites, Nearby and Recent show just that server too

## 2.6.4
- Fixed: "A JavaScript error occurred in the main process" (the 'screen' module…) that could pop up while the app was starting

## 2.6.3
- Changed: the column menu (right-click the headers) only lists the columns that tab has: Last Seen and Area only on Recent

## 2.6.2
- New: an Area column on Recent: the map each player was last seen in. The game only sends a number (Map 1010), so right-click a player → Name This Area to call it what it is; your names stick
- Area is blank where the game loads you in without a map number (Shugo, some instances and returns)

## 2.6.1
- Fixed: with Click Through on, a pop-out's title bar couldn't be clicked either (so there was no way back). The app now watches the cursor itself: over the title bar the pop-out takes the mouse, anywhere else the game does; Alt still makes the whole pop-out clickable
- New: right-click a popped-out tab in the main window to show its pop-out, turn off its Click Through, or close it

## 2.6.0
- New: Click Through for each pop-out (its gear): your clicks go to the game, except on its title bar; hold Alt to use the whole pop-out
- New: Lock Position for each pop-out (its gear): it can't be moved or resized until you unlock it
- New: pop out any tab: right-click Search, Favorites or Recent → Pop Out (clicking a player opens them in the main window)
- New: Clear PVP Log (right-click the PVP tab) to start fresh; the cleared fights are kept aside in the data folder, just in case
- Nearby is out of beta
- Behind the scenes: real arena, open-world, duel, Abyss and PvE fights now run as tests before every release

## 2.5.9
- Changed: Alert Every is now called Alert Cooldown

## 2.5.8
- Changed: Alert Sound is a dropdown: Chime, Ping, Bell, Beeps, Alarm, War Drum, or Custom… to pick your own file (it then stays in the list); each plays when you pick it

## 2.5.7
- New: Enemy Alert (Settings → Nearby): a sound when an enemy shows up on Nearby, at most once per 10s … 10m, at the volume you set
- New: use your own sound for it (Choose… picks an mp3, wav, ogg or m4a; it's kept in the data folder beside the app), or the built-in chime; Test plays it

## 2.5.6
- Fixed: a sliver of the list showed above the Nearby pop-out's headers when scrolled

## 2.5.5
- Fixed: after entering a new area (the Abyss especially), Nearby and the PVP Log could miss that you're you, so your kills and deaths there went unlogged

## 2.5.5
- New: duels go in the PVP Log (marked Duel): the game says who won, so a lost duel is a death and a won one a kill
- Fixed: a killer named by the game is logged with their exact server
- The core log now notes each id the game gives you and every kill record about you or a player near you, so a missed fight can be traced

## 2.5.4
- Fixed: the PVP Log missed kills and deaths outside arenas. In the open world the game's kill record also names the killer (and their server), which the log now reads, so even a killer you never saw is logged

## 2.5.3
- New: each pop-out has a gear with its own Opacity and Always on Top
- New: the Nearby pop-out has column headers: click one to sort, right-click to add or remove Legion, Class, Level, Server, Gear Score and Combat Power
- New: K/D in the PVP pop-out's title, beside today's kills, deaths and assists
- Changed: no Elyos / Asmodian headings in the Nearby pop-out (the coloured stripe shows the side; enemies stay on top)

## 2.5.2
- New: Pop Out PVP (right-click the PVP tab): today's kills, deaths and assists, then your latest fights as a kill feed; click one to open that opponent in the main window
- Removed: the gear button on pop-outs

## 2.5.1
- Changed: the HUD is now its own window: right-click the Nearby tab → Pop Out Nearby. It stays on top over the game while the main window does whatever you like; it reopens next time if you left it open
- Changed: clicking a player in the pop-out (or its gear) opens their profile (or Settings) in the main window
- Changed: gear score is shortened in the pop-out too (1.9k)
- Removed: the Style setting (the pop-out replaces it; if you used the HUD style, Nearby pops out on its own)

## 2.5.0
- New: HUD style (Settings → Window → Style): a slim, always-on-top Nearby list to keep over the game, with each player's class, combat power and gear score, enemies first
- New: in the HUD, click a player (or the gear) and the window opens full size for their profile (or Settings); Back returns to the HUD
- Each style remembers its own window size and place

## 2.4.5
- New: the logo (in the window and on the taskbar) turns grey while AION 2 isn't running, and back to gold when it starts

## 2.4.4
- New: resize columns on Search, Favorites, Nearby and Recent: drag the line between two headers (double-click it to undo; Reset Columns in the header's right-click menu resets them all)

## 2.4.3
- Changed: the PVP Log's dates are one pill like the other tabs' Filters: Today, Last 7 Days, Last 30 Days, All Time, or pick your own From and To dates; Clear resets it

## 2.4.2
- Fixed: the PVP Log missed kills and deaths: it now reads the game's own kill record, which names the killing blow

## 2.4.1
- Changed: the tab is called PVP
- Changed: each fight reads like a kill feed: the winner, crossed swords, then the one who fell, in green when you won and red when you didn't
- Changed: an opponent's page shows who they are at a glance: legion, class, server, faction, combat power, gear score and level

## 2.4.0
- New: PVP Log — who you killed, who killed you, and assists, recorded while Nearby is on
- New: click someone in the PVP Log to see every fight with them, filtered to the last 24h, 7d, 30d or all time

## 2.3.30
- Changed: no mark at 50 on the deity stat bars (they still run 0 to 100)

## 2.3.29
- Fixed: 2.3.28 wouldn't open (a typo in the Stats page)
- Changed: deity stat bars run 0 to 100, with a mark at 50

## 2.3.28
- Changed: deity stat bars run 0 to 100, with a mark at 50

## 2.3.27
- Changed: main stats in the game's order: Might, Dexterity, Precision, Willpower, Intelligence, Constitution

## 2.3.26
- Fixed: clearing the search box goes back to the start instead of leaving the old results
- Changed: "Asmodian" everywhere (filters, Nearby headers), matching Elyos and the game

## 2.3.25
- Fixed: empty gear slots showed as tall boxes instead of square tiles

## 2.3.24
- Changed: Switch Profile is now Switch Character, and Set Profile is Set as My Character

## 2.3.23
- Changed: Switch Profile always opens to the right (the menu makes room for it)

## 2.3.22
- Changed: title effects read like stat rows (name left, value right) instead of a bulleted list

## 2.3.21
- Changed: with both clocks shown, LT always shows its date too

## 2.3.20
- Changed: titles show the equipped effect on top and the owned effect under a line, dimmer, like the game (no labels)

## 2.3.19
- Fixed: hovering an item sometimes showed no tooltip at all
- Changed: comparing with ALT keeps Equipped on your item's card, with both items level side by side
- Changed: titles show their Equipped Effect and Owned Effect separately
- Changed: click the footer clock to cycle ST, LT, or both
- Removed: the Clear button for Recent Players in Settings (right-click Recent to clear it)

## 2.3.18
- Changed: item tooltips open beside the window instead of over your gear
- Changed: comparing with ALT shows both items side by side, tops level, with Equipped above yours

## 2.3.17
- Changed: Clear Nearby works like it used to: anyone still around comes back on their next move, and those who left stay on Recent

## 2.3.16
- Fixed: Nearby froze (looked slow or missing people) whenever someone nearby had a Chinese, Korean or other non-Latin name
- Fixed: searching for a non-Latin name works the same way

## 2.3.15
- Fixed: closing the app could show "A JavaScript error occurred in the main process" (write EPIPE)
- Fixed: the window's size and position are saved reliably when the app closes

## 2.3.14
- Nearby's "showing arrivals" footer note is gone

## 2.3.13
- Nearby starts fresh again after a restart (2.3.12's saved list is undone)

## 2.3.12
- Fixed: restarting the app (an update, say) no longer empties Nearby; its list comes back if you're still in the same area, and Recent is kept too

## 2.3.11
- Nearby says when its list is partial: players already around when it started only appear once you change area

## 2.3.10
- Fixed: with a region, class or level filter on, Nearby no longer hides players whose details haven't loaded yet

## 2.3.9
- Settings: Check Automatically without the note under it

## 2.3.8
- An update now shows as a small green blip on the logo; click the logo for Settings → Updates
- Menus, buttons, headings and settings use Title Case throughout (My Profile, Add to Favorites, Always on Top)
- Settings ends with the NCSOFT notice

## 2.3.7
- Fixed: Nearby in Shugo Festival lists the match's players (from its scoreboard), even when Nearby starts mid-match
- Fixed: entering an instance moves the town crowd to Recent, even when the game sends no map change
- Logs are one file a day (shugo-core_2026-11-15.log, nearby_2026-11-15.bin): every start that day adds to it;
  text logs are kept 14 days, Nearby's traffic 7 days; the logs also note each player seen and every area change

## 2.3.6
- Daevanion: hover a skill node, or a skill under Skill Effect, for that skill's tooltip at the character's level
- Stats: bonuses read "Attack +5.6%" instead of "Attack increase +5.6%"
- Skill tooltips no longer carry a credit line

## 2.3.5
- Fixed: restarting for an update starts the new version again (the administrator restart from 2.3.1 is undone)
- An update now shows as a small arrow beside the logo; click it for Settings → Updates
- Check automatically: Never, 30m, 1h, 6h, 12h or 24h; it also checks when the app starts and when Settings opens

## 2.3.4
- Daevanion: every board fits the window without scrolling; Board Effect below it, split into Skill Effect and Stat Effect like the game
- Daevanion node tooltips show just the node and what it gives

## 2.3.3
- New Stats tab: main stats as tiles and the ten deity stats as meters, each with the game's description on hover

## 2.3.2
- An update now shows as a dot on your profile picture (green: ready, gold: installing); its button is at the top of that menu

## 2.3.1
- Fixed: with Nearby on, restarting for an update starts the new version as administrator, so Nearby keeps working

## 2.3.0
- Smoother lists: scrolling and live updates reuse rows instead of rebuilding them, so portraits no longer reload
- The title bar only redraws when something on it changes
- Lighter background work: requests share a small pool of workers, and settings are saved safely
- Cleanup: about 1,000 lines left over from the old window removed, and settings code in one place

## 2.2.8
- The region switch spells out Europe and Latin America; pick none to search every region

## 2.2.7
- New look for the filters: one region switch, Elyos and Asmodians toggles, and a Filters button (with a count) for class and level
- Region names tidied up: NA East, NA West, Europe, Latin America, Asia

## 2.2.6
- Updates is now first in Settings, with simpler buttons: Download, Installing…, Restart

## 2.2.5
- Settings is shorter: no Data section or Nearby status

## 2.2.4
- Logs are named by when they started (for example shugo-core_2026-11-14_22-51-03.log); the newest few are kept, none older than 14 days
- Every log line starts with the full date and time, to the millisecond

## 2.2.3
- Nearby groups players as Elyos and Asmodians (the enemy faction first), in the filters' colours
- Nearby keeps a running log of what it reads, so there's nothing to record when something goes wrong
- Fixed: turning on Nearby from its tab shows the filters straight away

## 2.2.2
- Fixed: Nearby works again after a normal start (it restarts as administrator by itself, as before)
- New: Nearby's status in Settings
- Titles no longer show how many players own them

## 2.2.1
- Fixed: with the pin on, the window no longer slips under other apps or the game

## 2.2.0
- New: Settings → Updates shows your version, what's new, and when it last checked
- New: find your character on first start (region, server, name), or Add character from your name
- New: portraits in every list; Titles in the game's order; the stat wheel laid out like the game
- Fixed: Clear Nearby stays cleared; the window can always be brought back by starting the exe again
- Faster: starts in about a second after the first launch of each version
