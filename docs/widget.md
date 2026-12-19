# The Home Screen widget

`widget/afterworkphotos.js` is a [Scriptable](https://scriptable.app) script: one photograph full bleed, a shade
at the foot (clear → black at 70 %) with `afterworkphoto N` and the date taken (`11. Dezember 2022`). A tap opens
the site at that print (`#N`). It works in every widget size; the square is cropped to fill.

It asks `api/around.php` ([api.md](api.md)) — one request, JSON with the name, the date and the 1200 px file —
and loads that file. Which photograph is the API's rule (the same day in any year, give or take a day, widening until four qualify; from
last year alone if there are any), the same for everybody until the hour turns; the widget asks again after the hour
(`refreshAfterDate`; iOS treats it as a wish, the real refresh is at its discretion). It carries no rule of its own.

## Installing

Scriptable → + → paste the file → name it `afterworkphotos`. Home Screen → add a Scriptable widget → long-press →
Edit Widget → Script: `afterworkphotos`. Run the script inside Scriptable to preview (large).

Checked: the endpoint with PHP's built-in server. Not checked on a device — there is none here.

## Apple Watch

Not from this script: Scriptable has no watch part, and a watch face shows only what a watchOS app (WidgetKit)
or the Photos face brings. What the API makes possible:

- **Photos face, no app**: a Shortcuts automation on the iPhone (daily) — *Get Contents of URL*
  `…/api/around.php?format=image` → *Save to Photo Album* "afterwork today" — and that album as the watch face's
  source. Photos faces sync from the iPhone. Not tried; clearing the album each day is the open point.
- **A real complication / Smart Stack widget**: a watchOS target in the afterworksnap app
  (`afterworkphotos-snap`), a WidgetKit timeline that calls `around.php` and draws `photo.thumb` or `photo.image`
  with `title` and `date_de` over it. Needs Xcode; the API is already what it needs.

