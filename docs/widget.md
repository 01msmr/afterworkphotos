# The Home Screen widget

`widget/afterworkphotos.js` is a [Scriptable](https://scriptable.app) script: one photograph full bleed, a shade
at the foot (clear → black at 70 %) with `afterworkphoto N` and the date taken (`11. Dezember 2022`). A tap opens
the site at that print (`#N`). It works in every widget size; the square is cropped to fill.

It reads `photos.json` and the 1200 px file live from afterworkphotos.com — nothing to deploy, nothing generated.
Videos are skipped.

## Which photograph

The first non-empty of these, narrowest first (today's date, years ignored unless said):

1. this week (±3 days) **last year**
2. this week, any year
3. this month, last year
4. this month, any year
5. anything

The pick is a hash of the hour, so it stays put within the hour and changes with the next (`refreshAfterDate`;
iOS treats it as a wish, the real refresh is at its discretion). Days are compared on a leap year, around the
calendar, so late December reaches early January.

## Installing

Scriptable → + → paste the file → name it `afterworkphotos`. Home Screen → add a Scriptable widget → long-press →
Edit Widget → Script: `afterworkphotos`. Run the script inside Scriptable to preview (large).

Checked: the pool rule against `photos.json` in node on four dates. Not checked on a device — there is none here.
