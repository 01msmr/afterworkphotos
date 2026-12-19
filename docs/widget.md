# The Home Screen widget

A Home Screen widget for iPhone and iPad that shows one photograph from the collection, full bleed, picked by
today's date — the same day in earlier years, last year first. Over the foot of the photograph, a shade with its
words in bold, `afterworkphoto N` and the date taken; a tap opens the installed web app at that print.

It is a [Scriptable](https://scriptable.app) script (`widget/afterworkphotos.js`, about 60 lines) that asks the
site's API ([api.md](api.md)) for one photograph and draws it. It carries no rule of its own about which one.

**What you need:** an iPhone or iPad; the free **Scriptable** and **Shortcuts** apps (Shortcuts is on the phone);
the web app installed on the Home Screen (Safari → `afterworkphotos.com` → Share → *Add to Home Screen*) — only
for the tap; the widget shows without it.

## Setting it up

**1. The script.** Open `widget/afterworkphotos.js` on GitHub on the phone, tap **Raw**, select all, copy.
In Scriptable: **+**, paste, name it `afterworkphotos` (the name is free; the widget points at it). Tap ▶ to preview:
you should see the photograph with its words (it presents the large size when run inside the app).

**2. The widget.** Home Screen → long-press → **+** → *Scriptable* → any size → *Add Widget*. Long-press it →
*Edit Widget*:

| | |
|---|---|
| Script | `afterworkphotos` |
| When Interacting | **Open URL** |
| Parameter | `shortcuts://run-shortcut?name=awp-widget` |

The tap is the widget's own setting. A `w.url` set from the script is not opened with Scriptable's default,
*Run Script*, and iOS cannot take a link into an installed web app straight from a widget (below).

**3. The shortcut `awp-widget`.** Either load the finished one —
<https://www.icloud.com/shortcuts/4f762b2ecfe94577a50496c0d817e907> (it is the author's own shortcut, so it
changes if he changes it, and it names `afterworkphotos.com`; check its two actions against the list below before
the first tap) — or make it: Shortcuts → **+** → name it exactly `awp-widget`, two actions:

1. **Get Contents of URL** (*Inhalt von URL abrufen*): `https://afterworkphotos.com/api/tap.php?n=now`
2. **Open URLs** (*URLs öffnen*): type `webapp://afterworkphotos.com/index.html` into the action — the fixed text,
   not the previous action's result.

Nothing else: no *Receive Text*, no *Stop and Output* (a leftover one makes iOS ask "may `awp-widget` output 1 text
item?"). The first tap asks to allow the shortcut; Shortcuts comes to the front for a moment before the app —
that is Shortcuts', not avoidable.

Tap the widget: the web app should open on the print the widget shows.

### Trying another day

`DATE` at the top of the script (`"2026-07-04"`; empty is today) makes the widget ask for that day; the pick is
then fixed for the day, not for the hour. In Safari the same is `…/api/around.php?date=2026-07-04`. For the tap to
follow, the shortcut's first action takes the date too: `…/api/tap.php?n=now&date=2026-07-04`. Put both back when
done, or the widget stays on that day.

### Your own collection

The script, the shortcut and the web app all name `afterworkphotos.com`. To run it on another site, deploy this
repository there (the page is static; `api/` and `trmnl/` need PHP) and change the host in four places: `API` in
the script, the two URLs in the shortcut (the shared one too: open it in Shortcuts and edit the two actions), and
the `webapp://` host. The photographs need only a `photos.json` in
the format of this one (`n`, `id`, `taken`, `desc`, `desc_de`, `place`, `file`, `thumb`, `video`).

### Apple Watch

Not from the Scriptable script: Scriptable has no watch part, and a watch face shows only what a watchOS app
(WidgetKit) or the **Photos face** brings. The Photos face needs no app, and a Shortcuts automation can feed it
from the API. **Not tried on a device** — the steps are Shortcuts as I know it; action names may differ a little
by iOS version and language (German names in brackets). It gives the photograph, full bleed; not the words over it
— the Photos face draws only the picture. For those a watch app of its own is needed (Xcode, a WidgetKit target
that asks `around.php` and draws `photo.image` with `title` and `date_de`); not built.

1. Shortcuts → **+** → `afterwork heute`: **Get Contents of URL** `https://afterworkphotos.com/api/around.php?format=image`
   (the 1200 px JPEG), then **Save to Photo Album** (*Zum Fotoalbum hinzufügen*) into an album `afterwork heute`
   (make it in Photos first).
2. Shortcuts → **Automation** → **+** → *Time of Day* (06:00, daily) → *Run Shortcut* `afterwork heute` →
   **Run Immediately** (*Sofort ausführen*), notifications off.
3. Watch app on the iPhone → *Face Gallery* → **Photos** → *Photo Source*: **Album** → `afterwork heute`.

The album grows by one photograph a day, which on a Photos face is a feature (it shuffles). To keep it to one,
add **Find Photos** (Album is `afterwork heute`) → **Delete Photos** before saving — iOS asks to confirm each
deletion, so the automation then cannot run unattended. The photograph lands in the whole library too (an album
is a view), so it shows in Recents next to the real ones.

## How it works

**Which photograph.** `api/around.php` ([api.md](api.md)): the same day in any year, give or take a day,
widened a day at a time until four qualify; from last year alone if the pool holds any. The pick is a hash of the
hour: the same one for everybody until the hour turns. The script asks again after the hour (`refreshAfterDate`;
iOS treats it as a wish, the real refresh is at its discretion).

**Layout.** One photograph, cropped to fill, and a shade (clear → black at 70 %) across the whole foot: line 1
the words in bold (`desc_de`; `photo with no name` where a photograph has none — none has today), line 2
`afterworkphoto N` at the left and the date at the right. Where the two do not fit side by side (a small widget)
the date goes on a third line, still at the right. A Scriptable script cannot measure text, so "fit" is an
estimate: about 6.3 pt a character at 12 pt against the widget's width less its padding (158 pt small, 338
otherwise). If it breaks too early or too late on a device, that factor in the script is the one to change.

**The tap.** iOS opens a home screen web app at its start page and drops what the address carried (tried
2026-12-19, each opened the newest photograph: `webapp://afterworkphotos.com/#N`, `…/index.html#N`,
`…/api/around.php?format=open`, and an own page that redirected). So the number goes round by the server: the
shortcut tells `api/tap.php` that the widget was tapped, and the installed app asks `api/tap.php` as it opens and
again each time it comes back to the front (`takeTap()` in `res/main.js`), takes the number and goes there as a
deep link would. `tap.php?n=now` keeps the number of the photograph the widget shows (`widgetPhoto()` in
`api/rule.php`, the same choice as `around.php`) for a minute in one slot (`img/trmnl/.tap.json`, nobody's name in
it); `tap.php` without a number answers `{"n": 154}` once and forgets it. Only the installed app asks. In the first
minutes after the hour turns, before the widget has refreshed, the app can open the new hour's print while the
widget still shows the old one. The same two actions are a fixed address for a bookmark, a Home Screen icon or a
Siri phrase.

## When it does not work

| what you see | why |
|---|---|
| Tap opens Safari | *When Interacting* is not *Open URL*, or the parameter is not the `shortcuts://` address; or the shortcut's last action opens an `https://` link instead of `webapp://` |
| Tap shows "shortcut not found" | the shortcut is not named exactly `awp-widget` |
| Shortcuts asks "may `awp-widget` output 1 text item?" | a *Stop and Output* action is left in the shortcut — delete it |
| The app opens on the newest photograph | the shortcut's first action did not run (check the URL, the network), or the installed app still runs an old page: delete it from the Home Screen and add it again |
| The app does not follow a second tap a moment later | fixed 2026-12-19 for a sheet left half lifted (*A swipe the system takes away*, [details.md](details.md)); on an older copy, add the app again |
| `afterworkphotos: offline` on the widget | the API or the photograph did not load; it tries again at the next refresh |
| Widget shows a day you did not mean | `DATE` in the script is set — empty it |
| `…/api/tap.php` answers `{"error":"cannot write"}` | `img/trmnl/` is not writable on the server |

Checked: the API and `tap.php` locally with PHP's built-in server, the web app's side in Chromium (faked
installed app, a swipe cut off by `touchcancel`). Confirmed on a device (2026-12-19): the widget, the tap by
shortcut, another day by `DATE`. The Apple Watch recipe is not.
