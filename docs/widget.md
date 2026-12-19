# The Home Screen widget

`widget/afterworkphotos.js` is a [Scriptable](https://scriptable.app) script: one photograph full bleed, a shade
across the whole foot (clear → black at 70 %): the photograph's words in bold on the first line (`Weiße
quadratische Lampe`; `photo with no name` where it has none), and under them `afterworkphoto N` at the left and the date taken
(`22. Dezember 2022`) at the right; where the two do not fit side by side (a small widget) the date goes on a
third line, still at the right — by an estimate of the text's width, since a Scriptable script cannot measure it.
A tap runs the shortcut `awp-widget`,
which opens the installed app at that print ([below](#the-tap)). It works in every widget size; the square is cropped to fill.

It asks `api/around.php` ([api.md](api.md)) — one request, JSON with the name, the date and the 1200 px file —
and loads that file. Which photograph is the API's rule (the same day in any year, give or take a day, widening until four qualify; from
last year alone if there are any), the same for everybody until the hour turns; the widget asks again after the hour
(`refreshAfterDate`; iOS treats it as a wish, the real refresh is at its discretion). It carries no rule of its own.

## Installing

Scriptable → + → paste the file → name it `afterworkphotos`. Home Screen → add a Scriptable widget → long-press →
Edit Widget → Script: `afterworkphotos`. Run the script inside Scriptable to preview (large).

Checked: the endpoint with PHP's built-in server. Not checked on a device — there is none here.

## The tap

A tap runs a shortcut, `awp-widget`, which opens the installed app. **iOS opens a home screen app at its start page
and drops what the link carried** — `webapp://afterworkphotos.com/#N` and `…/index.html#N` both opened the newest
photograph (tried by Uli, 2026-12-19). So the number goes round by the server: the shortcut leaves it at
`api/tap.php`, and the app, which asks once as it opens and again whenever it comes back to the front, takes it
and goes there as a deep link would (`takeTap()` in `res/main.js`).

The widget calls `shortcuts://run-shortcut?name=awp-widget&input=text&text=N` with the number of the photograph it
shows. Shortcuts → **+** → `awp-widget`:

1. **Receive Text** from Nowhere, *if there is no input: Continue* (Shortcuts puts this first itself).
2. **Text**: `https://afterworkphotos.com/api/tap.php?n=` and, right behind it, the variable **Shortcut Input**.
3. **Get Contents of URL** (*Inhalt von URL abrufen*): that text. This leaves the number.
4. **Open URLs** (*URLs öffnen*): the fixed text `webapp://afterworkphotos.com/index.html`.

**An address of its own, to try first (not tried on a device):** `webapp://afterworkphotos.com/api/widget.html`. The
page asks `around.php` which print the widget shows and sends the app on to `index.html#N`; with `?n=N` it takes the
number given. If the app opens on *this* page — "afterworkphotos …" for a moment, then the print — the path survives
the launch and the shortcut shrinks to one action, **Open URLs** with that address, and `tap.php` can go. If it opens
on the newest print, the path does not survive, or the app was running and iOS only brought it forward (close it
fully first: swipe it away in the app switcher). `tap.php` below is the way round both.

`tap.php?n=N` keeps the number for a minute in one slot (`img/trmnl/.tap.json`, nobody's name in it); `tap.php`
without a number answers `{"n": 154}` once and forgets it. Only the installed app asks (a visitor in a browser
neither takes the number nor costs a request). The first tap asks to allow the shortcut; Shortcuts comes to the
front for a moment before the app — that is Shortcuts', not avoidable. Checked: the endpoint and the page's side in
Chromium with a faked installed app (the app jumps to 154, a browser does not, the slot is empty afterwards).
Not checked on a device.

### A fixed address, without the widget

The same with no widget: a shortcut `awp-heute` — **Get Contents of URL** `https://afterworkphotos.com/api/around.php`,
**Get Dictionary Value** `photo.n`, **Text** `https://afterworkphotos.com/api/tap.php?n=` + that value, **Get Contents
of URL** with it, **Open URLs** `webapp://afterworkphotos.com/index.html`. For a bookmark, a Home Screen icon or a
Siri phrase. `webapp://…/api/around.php?format=open` does not do it: the app opens on the newest photograph.

## Apple Watch

Not from the Scriptable script: Scriptable has no watch part, and a watch face shows only what a watchOS app
(WidgetKit) or the **Photos face** brings. The Photos face needs no app at all, and a Shortcuts automation can
feed it from the API. **Not tried on a device** (none here) — the steps are what Shortcuts offers as I know it;
action names may differ a little by iOS version and language (German names in brackets).

What it gives: the photograph, full bleed, from around today's date. What it cannot: the title and the date over
it — the Photos face draws only the picture. For those a watch app of its own is needed (Xcode, a WidgetKit
target that asks `around.php` and draws `photo.image` with `title` and `date_de`); not built.

### The shortcut

Shortcuts → **+** → name it `afterwork heute`:

1. **Get Contents of URL** (*Inhalt von URL abrufen*): `https://afterworkphotos.com/api/around.php?format=image`
   — Method GET. The result is the 1200 px JPEG; the API gives everybody the same photograph for the hour.
2. **Save to Photo Album** (*Zum Fotoalbum hinzufügen*): album **afterwork heute** (make it in Photos first, or pick
   *Recents* once and move it).

That is the whole shortcut. Run it once by hand and look in Photos.

### The automation

Shortcuts → **Automation** → **+** → *Time of Day* (*Tageszeit*): say 06:00, *Daily* → *Run Shortcut*
`afterwork heute` → **Run Immediately** (*Sofort ausführen*, not *Run After Confirmation*), notifications off.

### The watch face

Watch app on the iPhone → *Face Gallery* → **Photos** (*Fotos*) → *Photo Source*: **Album** → `afterwork heute`
→ Add. The face shows a photograph from the album and changes it as the wrist is raised or by the content setting
(*Shuffle* / *On Tap*); the iPhone syncs the album to the watch, which can take a while (and may need the
watch on its charger for the first sync).

### Two things to decide

- **The album grows**, one photograph a day: after a year it is a year's worth of "around that date", which on a
  Photos face is a feature (it shuffles among them). To keep it to one, add after step 1 **Find Photos**
  (*Fotos suchen*, Album is `afterwork heute`) → **Delete Photos** *before* step 2 — iOS asks for confirmation
  on each deletion, so an automation cannot run unattended with it.
- **The photograph lands in the whole library** as well, not only the album (an album is a view), so it also shows
  in iCloud Photos and in "Recents" next to the real ones. A saved photograph carries no title; if it should be
  told apart, sort by the album.
