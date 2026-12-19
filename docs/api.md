# The API

One endpoint answers "which photograph for this day": `api/around.php`. No key, no auth — every photograph is
public — and `Access-Control-Allow-Origin: *`. It is PHP (the host has PHP, no shell, no Python) and reads
`photos.json` live; nothing is generated, nothing is scheduled.

    GET /api/around.php                    one photograph around today, JSON
    GET /api/around.php?date=2026-12-19    … around that day (to try the rule; fixes the pick for the day)
    GET /api/around.php?format=image       the photograph's bytes, 1200 px square, JPEG
    GET /api/around.php?scope=frame        the TRMNL panel's draw — see below

```json
{ "date": "2026-12-19", "scope": "auto", "tier": "week", "pool": 7,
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

## The rules — `api/rule.php`

All the knowledge of "which photographs belong to a day" lives in `api/rule.php`, included by `around.php`,
`trmnl/photo.php` and `trmnl/pool.php`. Two rules, because two questions:

**`scope=auto` (the default) — `around()`**: the first non-empty of

| tier | |
|---|---|
| `week-last-year` | this week (±3 days around the calendar, years ignored) in last year |
| `week` | this week, any year |
| `month-last-year` | this month, last year |
| `month` | this month, any year |
| `any` | anything |

Videos are left out (their jpg is a still). One of the pool is chosen by a hash of the hour, so every client gets
the same photograph until the hour turns; with `?date=` it is fixed for the day. Days are compared on a leap year,
so 29 February has a place, and round the turn of the year. Over a year the tiers answer 302 days at `week`, 61 at
`week-last-year`, 2 at `month` (`php trmnl/pool.php --selftest`).

**`scope=frame` — `widen()` + the bag**: the panel's rule, unchanged: the last 30 days plus the same day in any
year, give or take a day, widened until four qualify; one drawn from a **shuffled bag** (each picture once before
any repeats, `img/trmnl/.bag.json`), so *each ask is a new picture* — only the panel should ask. Details:
[trmnl.md](trmnl.md).

## Clients

| | |
|---|---|
| iOS widget | [widget.md](widget.md) — Scriptable script, one request to `around.php` |
| TRMNL panel | [trmnl.md](trmnl.md) — `trmnl/photo.php`, the address the plugin polls, runs the same `frame()` |
| Apple Watch | [widget.md](widget.md#apple-watch) |

A new client asks `around.php` and does not copy the rule. A new rule goes into `rule.php` and `--selftest`.
