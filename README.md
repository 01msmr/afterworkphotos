# afterworkphotos

[afterworkphotos.com](https://afterworkphotos.com) — square photos, taken after work. Two static pages, the site and a VR gallery: no build step, no framework. A third place the photos hang is a TRMNL X e-paper panel on the wall ([docs/trmnl.md](docs/trmnl.md)). Photos arrive in `inbox/` — from the phone through the **afterworksnap** app (repo [`afterworkphotos-snap`](https://github.com/01msmr/afterworkphotos-snap), posting to `snap.afterworkphotos.com`) — and a GitHub workflow does the rest. How everything works, in depth: [docs/details.md](docs/details.md).

## Widget and API

A **Home Screen widget** (iPhone/iPad, [Scriptable](https://scriptable.app)) shows one photograph from around today's date — the same day in earlier years, last year first — full bleed, with its words, name and date over it; a tap opens the installed web app at that print. Setup, step by step: [docs/widget.md](docs/widget.md). It asks a small **API**, [docs/api.md](docs/api.md): `api/around.php` (a photograph for a day, as JSON or the image itself) and `api/tap.php` (the widget's tap handed on to the installed app); the TRMNL panel's pool is the same rule.

The page itself is static. **`api/` and `trmnl/` are PHP** — they need a host with PHP (afterworkphotos.com runs on shared hosting with Plesk, which has it) and write one small file, `img/trmnl/` (the panel's bag, the widget's tap slot; gitignored). Locally: `php -S 127.0.0.1:8765` serves the page and the PHP together; `php api/selftest.php` checks the rule over a year.

## Files

| | |
|---|---|
| `index.html`, `res/main.css`, `res/main.js` | the page |
| `photos.json` | generated index of all photos in date order — the page is built from it |
| `img/` | **1200 px** squares, `awp-YYYY-MM-DD-NN` — the one set the site and the gallery's walls share; `img/2000/` the larger file a print swaps to close up, `img/thumb/` 200 px for the tablet; a video is an `.mp4` of the same name |
| `inbox/` | drop photos here; the ingest workflow empties it |
| `scripts/ingest.sh`, `.github/workflows/ingest.yml` | the ingest |
| `manifest.json` | web app manifest — makes the home screen icon an app |
| `gallery/`, `res/gallery.*` | the VR gallery (Meta Quest), branch `vr-view` |
| `trmnl/`, `docs/trmnl-plugin.html` | the photo frame — a TRMNL X e-paper panel on the wall, one photograph with the deck's caption around it: [docs/trmnl.md](docs/trmnl.md) |
| `widget/afterworkphotos.js` | the iOS Home Screen widget (Scriptable): a photograph from around today's date, name and date over it: [docs/widget.md](docs/widget.md) |
| `api/around.php`, `api/rule.php` | the API: a photograph around a day, and the one place that rule lives; the panel and the widget ask it: [docs/api.md](docs/api.md) |
| `docs/` | details, design specs and plans |
| `tests/deck.html` | the deck's checks, in the browser |
| `CLAUDE.md` | rules for working on the code |

The site never shows file names: photos are numbered 1…N in date order.

## The page

**Desktop** — a wall of prints, newest first, switched screen by screen with the wheel; two knobs at the lower right turn the year and the print; `Tab` walks the stations, `?` shows the keys, `f` keeps a print, `j` jumps to a number, `m` opens the map of places.

**Phone and iPad** — a pile of paper sheets, newest on top. Swipe up to lift the top sheet off, down to put it back; a tap above or below the dotted line does the same. The right edge is the pile seen edge-on: touch it to run through the years, slide the finger in from the edge for the finer gears, let go and the pile cuts to that photo. Dark mode follows the system.

**Deep links** — `#154` opens print 154, `#y2017` a year's newest; the address follows as you move.

## How large a picture is loaded

One set of photographs, at **1200 px** (`img/`), shown by the site and hung on the gallery's walls. That is already
finer than a Quest's panel can resolve at any distance a visitor stands: a 90 cm print's 1200 is 1.4× what the screen
shows at 1.3 m, and only falls under it inside 0.9 m — where the gallery's guard has begun objecting anyway (0.55 m).

So the **2000 px file** (`img/2000/`) is not a second set to load, but a sheet laid over the first for the short while
it earns its keep. It is **fetched inside 1.6 m, shown inside 1.2 m, given back past 3.2 m**, and every one of them is
handed back at once the moment the lift's doors shut on a ride — before the next floor's are read, so two floors never
hold their big files at the same time. The picture underneath never changes, so nothing flickers when the sheet comes
and goes.

The **label cards** are drawn at 1280 px so a card doubled and read at arm's length is sharp, which used to mean one
canvas per photograph and 229 MB in the 74-frame room — the largest thing in a room. Their ink is grey on paper, so a
card needs one byte a pixel rather than four: every card whose piece faces the same way, on a wall or a middle row,
is drawn on **one canvas per looking direction**, at most four in a room. The same pixels, a quarter of the memory,
and four uploads instead of seventy-four.

The worst room in the gallery holds about **290 MB** of 1200s (mipmaps counted), some 60 MB of sheets at peak and
about 60 MB of label atlases — near **410 MB** altogether. Years split into parts when they will not fit a floor,
so a room cannot grow without bound and neither can that figure.

## Adding photos

Put an image (or a video up to 30 s) into `inbox/` on `main`. The workflow names it by date taken, makes the square, the thumbnail and the index, commits, and the server pulls. From the phone this is the afterworksnap app (repo `afterworkphotos-snap`) sending to `snap.afterworkphotos.com`, which writes to `inbox/` through the GitHub API; from the Mac, drop the files in and run `scripts/ingest.sh` (needs ImageMagick; videos need ffmpeg).

## Deployment

Push to `main`; the server pulls within seconds. The server sends no cache headers, so **bump the `?v=` on the CSS and JS links in `index.html` with every change to them**, or the installed app keeps the old code.

Local:

```sh
python3 -m http.server 8765 --bind 0.0.0.0     # open http://<LAN IP>:8765 on the phone
```

On a desktop browser `?touch=1` (and `?tablet=1`) force the deck. The page must be served — it fetches `photos.json`. **`tests/deck.html`** checks the deck at phone size with synthetic touches (open it from the server, window on screen); `CLAUDE.md` has the working rules.

## iOS, learned the hard way

- The manifest with `display: standalone` is what makes the icon an app; install from the real HTTPS domain.
- Keep the sheets `position: fixed` on the viewport; inside a transformed container iOS gets their height wrong.
- The app's view **launches one status bar short** and iOS extends it only past a taller document: the viewport height is `100lvh` in the CSS, never `100dvh` and never read from JS at load — otherwise a black band stays under the sheets (17e; the 16's first launch).
- The status bar's colour and blur cannot be controlled from a page; `--top-gap` keeps the blur off the paper.

## The photo frame

A TRMNL X e-paper panel on the wall, showing one photograph at a time out of the pool the day owns — the last 30 days plus the same day in other years, worked out live by `trmnl/photo.php` from the shared rule in `api/rule.php` ([docs/api.md](docs/api.md)). The pick is a shuffled bag, so every picture is shown once before any comes round again: on e-paper a repeat reads as a failed refresh rather than as chance.

It is laid out as a sheet of the deck: the print's name in the band over the photograph, its right edge on the photograph's, and under it one line with the description at the left and the place and date at the right. The plugin polls `trmnl/photo.php?pick=1` for a name and those words and then asks for that name, so the caption and the picture are always the same photograph. The whole of it, the geometry and what the panel taught us: [docs/trmnl.md](docs/trmnl.md); the plugin's markup is [docs/trmnl-plugin.html](docs/trmnl-plugin.html).

## The gallery: how the rooms come to be

The VR gallery (`gallery/`, for a Meta Quest) is a house of floors joined by a lift, and every floor is a year of photographs.

- **A floor is a year.** The lift's console lists them newest at the top. A thin year (five pieces or fewer) shares a floor with its neighbours (`2009 · 2010 · 2012 · 2014`), and a year with more than one room's worth is split into `2018.1`, `2018.2`, as few parts as fit. One more floor, above the newest year, holds the visitor's favourites: the prints marked with a red dot — and it splits the same way when it has to, into `favourites 1`, `favourites 2`, which happens in a scanned room too small to hold every dot on one floor. The lift's console gets a button for each, and they appear and merge again as dots are stuck and taken off.
- **A room's size and shape** start from the settings (6 × 4 × 3 m by default) and vary by floor: a hash of the floor's name picks one of a few proportions, wider or deeper, rounded to the half metre. On the bench the room grows in steps until the whole year hangs. In the headset, a scanned room is the room for every floor: an L, a U or a chamfered corner is hung along its real walls, and what does not fit is left out.
- **The floor is the year's.** Each year stands on its own material, so a year is remembered by what one walks on: grey lacquer, herringbone parquet, polished concrete, worn planks, terrazzo, checker plate, marble, shop tiles. The walls follow the floor: each floor has its paint and, under it, a dado, a skirting or wood panelling in a matching tone.
- **The lift** stands in the north-east corner of every room, doors to the west. Its console lays the years out like a calendar, ten across, the same year always in the same place; a press lights the year, closes the doors, and the shaft passes in the door seam while the next room is hung. A steel plate outside names the floor.
- **The guard** stands in a corner and speaks, in English or German, when one comes too close to a print, and small talk when nothing happens. A sheet of paper on the floor at the start, or on a wall on a press of B, carries the options; it stands where you point, and where you point under a dado rail it fits the band beneath it.

## How the gallery hangs a room

Within a floor, the pieces are hung by these rules:

1. **Pieces.** Each photo is judged `single` or `group` (`photos.json`, `hang`). Singles hang alone at 90 cm. Group photos are pooled by date (a gap of six weeks or more starts a new pool) and each pool is cut, in date order, into grids of 6 and 4, a row of 3 or a pair — a mix, most photos covered, fewest grids; a grid of 9 only where it saves a floor. A grid takes its place in the sequence at its first photo's date; a lone group photo left over hangs single at 60 cm. In a roomy year every fifth group photo hangs loose as a 60 instead.
2. **Walls first.** The room's walls are walked clockwise from the lift — the cabin's plastered face, then east, south, west, north. Grids go up first, then singles, each in date order (newest from the lift), at 1.2 m spacing that tightens to 0.6 m before the middle is used; corners and the lift's exit stay empty (0.6 m margins, 0.25 m on a short wall). A grid of four or more keeps 40 cm of bare wall beside it; a pair too wide for its stretch turns upright.
3. **The middle.** What the walls cannot take hangs back to back on slabs in rows across the room, rows and walkways sharing the depth evenly, every walkway at least 1.2 m, and a row ends 1.2 m short of the wall so one gets round it; nothing in the two rectangles where one steps out of the lift.
4. **Every frame can be reached.** The floor is a 10 cm grid with the rows, the wall pieces and the cabin blocked round the body; a piece whose standing spot cannot be walked to from the lift's exit is not hung (on the bench the room grows until everything hangs; a real room leaves it out).
5. **Height.** A piece's centre hangs on the 1.5 m line, or just high enough to clear the room's dado, never above 1.65 m; a dado that would push it higher is lowered instead.
6. **Videos.** A video hangs as an LED panel the size of a framed print, in the rhythm of its wall. It plays while you look at it and stops when you look away, and its diodes are only drawn within about a metre and a half — further off a grid that fine is finer than the headset can resolve, and the pattern crawls instead of reading as diodes.
7. **Labels.** A single's card hangs under its frame at the right; a grid's cards stand beside it in the grid's own pattern (2 cm between columns, 3.5 cm between rows), in one column where the pattern does not fit, and under it where the wall has no room.

The layout is planned from the pieces' sizes alone (`hang.js`: `rooms()`, `layout()`, `layoutFor(key)`), so every floor is known before a single frame exists; `?top=1` on the bench draws the plan.

## The instant lift

A on the right controller pins a strip on the wall: the black strip scrubs the whole collection by the pointer's height with the trigger held, the grey one beside it scrubs one year over its length, and you may cross between them while scrubbing. The print shown, pressed, lays chalk on the floor to a circle where an 80 cm circle is free both on this floor and on the print's, and the guard says so. Standing in the circle the room goes dark round you (4 s), stays dark while the other floor is hung (2 s) and lights again over 4 s once the pictures in view are there; only the floor, at a fifth, and the chalk show meanwhile. You stay where you stood, and the chalk leads on to the print, round every row and frame, with an arrow at the end that stays half a minute after you arrive.

## Open

- `secret.php` (the old upload password) was removed on 2026-08-29 but stays in the git history; it unlocks nothing any more, the endpoint it guarded is gone — see `docs/details.md`, *Security note*.
- iPad on the device: rotation with a move in flight, the corner-radius fallback, trackpad Safari counting as touch.
- Next: the contact sheet (pinch to spread the pile into a grid).
- Snap next: uploading photographs taken on other devices, not only the one shot in the app — the same endpoint and the same `inbox/`, so nothing here changes but the volume (planned 2026-09-20).
- Gallery next: memory and the big pictures — a 2000 px texture pool, compressed textures (KTX2/Basis), the 1200s dropped behind you in a large room, progressive JPEGs with a bitmap LRU. The label atlases, the fourth of the five, are done. The plan is `docs/superpowers/specs/2026-09-20-gallery-memory-design.md`, the list `docs/details.md`, *Known issues*.
