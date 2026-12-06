# Privacy

Shugo Tracker has no account and no sign-in. This page lists everything it keeps on your device and everything it
sends anywhere.

## What it keeps on your device

On Windows, everything lives in the folders next to the exe. On Android, it lives inside the app.

| Where | What |
|---|---|
| `data/config.json` | Your settings, your own characters, the area names you gave, which servers you watch |
| `data/favorites.json` | Your favorites, in your order |
| `data/pvp_log.jsonl` | The PVP Log: your kills, deaths, assists and duels. **Clear PVP Log** moves them aside to `pvp_log_cleared_<date>.jsonl` |
| `data/notifications.json` | The last 100 notifications |
| `data/status.json` | The last server status and board posts, so Server Status opens instantly |
| `data/sounds/` | Your custom notification sound, if you picked one (Windows) |
| `cache/shugo.db` | Characters and profiles you've looked up, so they open instantly next time |
| `logs/` | Daily logs of what the app did, for troubleshooting. Nothing in them is sent anywhere |
| `logs/diagnostics/` | While Nearby runs, a copy of the game traffic it read, so a Nearby or PVP problem can be replayed from a bug report you choose to send. The last 7 days are kept (Windows) |

On Windows the app also adds two things outside its folder:
- one firewall rule, "Shugo Tracker (Nearby)", while Nearby is on, so Windows passes the game's traffic to it (turning
  Nearby off removes it);
- a **Shugo Tracker** shortcut in your Start menu, which Windows needs before it will show the app's notifications.

## What it sends, and where

| To | When | What |
|---|---|---|
| NCSOFT (`plaync.com`) | You search, or open a profile | The name you searched, or the character you opened. This is the same public data as the official website |
| NCSOFT's official boards | Every few minutes | Asks for the newest Announcements and Patch Notes |
| `aion2.gaming.tools` | Every few minutes | Loads the community server status page |
| GitHub | Every hour, and when Settings opens | Checks for a new release and downloads it when you click Download |
| The Shugo Tracker stats server | Twice a day, unless you turn it off | Anonymous usage statistics (below) |

**Nearby** reads the game's network traffic on your PC, through Windows itself. It never sends, changes or injects
anything, and nothing it reads leaves your PC.

## Anonymous usage statistics

This is **Settings → Privacy → Share Usage Statistics**. It's on unless you turn it off, and turning it off stops it at
once and drops anything not yet sent. About twice a day the app sends one small message with:

- a random id the app made up for itself on first start, which isn't tied to you, your PC or your characters;
- the app version; Windows or Android and its version; the display language; the screen size and scale;
- how many times things were used since the last message: searches, profiles and their tabs, item tooltips and
  comparisons, filters, sorting, columns, favorites, Nearby and Recent, the PVP Log, pop-outs, Settings and About,
  updates installed;
- how long the app was open, and how long searches and profiles took to load;
- how many errors happened;
- a few settings: Nearby on, always on top, opacity, clock, Enemy Alert, Auto-Clear, which pop-outs are open, how many
  favorites and own characters are saved.

It **never** sends character names (yours or anyone's), what you search for, your server, or anything from the game.
The server keeps no IP addresses. It keeps only the two-letter country Cloudflare reports for each message. The data
is used to see how many people use Shugo Tracker and which features matter, and it is never shared with anyone.

Test builds and the demo mode never send anything.
