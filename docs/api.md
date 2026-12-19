# The API

One endpoint answers "which photograph for this day": `api/around.php`. No key, no auth — every photograph is
public — and `Access-Control-Allow-Origin: *`. It is PHP (the host has PHP, no shell, no Python) and reads
`photos.json` live; nothing is generated, nothing is scheduled.

    GET /api/around.php                    one photograph around today, JSON
    GET /api/around.php?date=2026-12-19    … around that day (to try the rule; fixes the pick for the day)
    GET /api/around.php?format=image       the photograph's bytes, 1200 px square, JPEG
    GET /api/around.php?format=open        a 302 to the site at that photograph (`/#309`) — see below
    GET /api/around.php?scope=frame        the TRMNL panel's draw — see below

```json
{ "date": "2026-12-19", "scope": "auto", "window": 1, "last_year": false, "pool": 7,
  "photo": { "n": 309, "title": "afterworkphoto 309", "desc": "white square lamp",
             "desc_de": "Weiße quadratische Lampe", "place": "Markdorf",
             "taken": "2022-12-22", "date_de": "22. Dezember 2022",
             "image": "https://afterworkphotos.com/img/awp-2022-12-22-01.jpg",
             "thumb": "https://afterworkphotos.com/img/thumb/awp-2022-12-22-01.jpg",
             "link": "https://afterworkphotos.com/#309" } }
```

`title` is the deck's name for a print; `place` and `desc` are empty strings where unknown. `image` is the 1200 px
file, `thumb` 200 px. Errors are `{"error": …}` with 400 (bad date, scope or format) or 503 (nothing to show).
`format=image` serves the bytes rather than redirecting: some fetchers (TRMNL's) do not follow a 302.

## An address that always opens the photograph

`https://afterworkphotos.com/api/around.php?format=open` redirects to `https://afterworkphotos.com/#N` for the photograph
the widget is showing — the pick is the same for everybody all hour, so the widget and this address agree except in
the first minutes after the hour turns, before the widget has refreshed. Fixed address, always valid: put it where a
static URL is wanted (a Shortcut, a bookmark). `&scope=frame` does *not* belong on it: the frame's draw is a new
picture each ask.

**In the installed app rather than the browser**: the scheme `webapp://` — `webapp://afterworkphotos.com/#309` —
opens a home screen web app (Shortcuts' *Open URLs* takes it; found by Uli on the Zettel app). The widget cannot open it
itself (Scriptable lands in Safari), so its tap runs a shortcut that does ([widget.md](widget.md#the-tap)); the
page's `hashchange` does the rest. The fixed address as an app link,
`webapp://afterworkphotos.com/api/around.php?format=open`, **does not work** (tried by Uli, 2026-12-19): the app
opens, but on the newest photograph — it does not follow the redirect, or the `#N` is lost on the way. What works
is the app address with the number in it, so a client that wants the current photograph asks the JSON first and
builds `webapp://afterworkphotos.com/#N` itself ([widget.md](widget.md#the-tap)). `format=open` is for the browser.

## The rule — `api/rule.php`

All the knowledge of "which photographs belong to a day" lives in `api/rule.php`, included by `around.php`,
`trmnl/photo.php` and `api/selftest.php`. **One rule, `widen()`**: the same day in any year, give or take a day,
widened a day at a time until four qualify, never past 30 days (about a month). The collection is thin in recent
years and the plain rule runs empty on 77 days of the year. `window` in the JSON is the ± that was needed.

It has two settings:

| | `scope=frame` (TRMNL) | `scope=auto` (default; the widget) |
|---|---|---|
| the last 30 days also count | yes | no |
| videos (their jpg is a still) | included | left out |
| last year | no preference | **if the pool holds any, only those** (`last_year: true`) |
| how one is drawn | a **shuffled bag** (each picture once before any repeats, `img/trmnl/.bag.json`): each ask is a new picture, so only the panel should ask | a hash of the hour: the same photograph for everybody until the hour turns; with `?date=` fixed for the day |

Days are compared as month-day, so 29 February and the turn of the year need no special care. Over a year
(`php api/selftest.php`): the frame's pool holds 4–27, median 6, window ±1 on 242 days, worst ±9; the
widget's stays at ±1 on 159 days, worst ±9, and last year answers on 37.

Until 2026-12-19 the widget had its own rule — tiers of this week (±3 days) last year, this week, this month last
year, this month, anything — and the frame this one. They were one question asked twice and have been folded into
one pool with two ways of drawing from it.

## Clients

| | |
|---|---|
| iOS widget | [widget.md](widget.md) — Scriptable script, one request to `around.php` |
| TRMNL panel | [trmnl.md](trmnl.md) — `trmnl/photo.php`, the address the plugin polls, runs the same `frame()` |
| Apple Watch | [widget.md](widget.md#apple-watch) |

A new client asks `around.php` and does not copy the rule. A new rule goes into `rule.php` and `--selftest`.
