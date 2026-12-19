// afterworkphotos — Home Screen widget for iOS (Scriptable, https://scriptable.app).
//
// One photograph, full bleed, with a shade at the foot carrying its name and
// the date it was taken. The photograph is chosen by today's date, widening
// step by step until something is found (how: docs/widget.md):
//   1. this week (±3 days) last year
//   2. this week in any year
//   3. this month last year
//   4. this month in any year
//   5. anything
// It changes every hour, and stays put within the hour.
//
// Install: Scriptable → + → paste this → name it "afterworkphotos". Home Screen
// → add a Scriptable widget (any size) → Edit Widget → Script: afterworkphotos.

const BASE = "https://afterworkphotos.com/";
const WEEK = 3;   // days either side of today that count as "this week"

const now = new Date();

// "2025-12-11T18:07:01" → { y, m, d } as written; no timezone, none was recorded
function parts(taken) {
  const [y, m, d] = taken.slice(0, 10).split("-").map(Number);
  return { y, m, d };
}

// Day of the year on a fixed leap year, so 29 February has a place
const DAYS = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
const doy = (m, d) => DAYS[m - 1] + d;

// Distance in days around the calendar, years ignored
function apart(a, b) {
  const x = Math.abs(doy(a.m, a.d) - doy(b.m, b.d));
  return Math.min(x, 366 - x);
}

// The first non-empty pool, narrowest first
function pool(photos) {
  const today = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  const at = photos.map(p => ({ p, t: parts(p.taken) }));
  const last = e => e.t.y === today.y - 1;
  const week = e => apart(e.t, today) <= WEEK;
  const month = e => e.t.m === today.m;
  const tiers = [
    e => last(e) && week(e),
    week,
    e => last(e) && month(e),
    month,
    () => true,
  ];
  for (const keep of tiers) {
    const got = at.filter(e => keep(e) && e.p.file && !e.p.video).map(e => e.p);
    if (got.length) return got;
  }
  return [];
}

// Same photograph all hour, a different one the next
function pick(list) {
  const hour = Math.floor(now.getTime() / 3600000);
  return list[(hour * 2654435761 >>> 0) % list.length];
}

function dateLine(taken) {
  const { y, m, d } = parts(taken);
  const f = new DateFormatter();
  f.locale = "de_DE";
  f.dateFormat = "d. MMMM yyyy";
  return f.string(new Date(y, m - 1, d));
}

async function build() {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.refreshAfterDate = new Date(Math.ceil(now.getTime() / 3600000) * 3600000);

  let photo;
  try {
    const index = await new Request(BASE + "photos.json").loadJSON();
    photo = pick(pool(index.photos));
    w.backgroundImage = await new Request(BASE + photo.file).loadImage();
  } catch (e) {
    w.backgroundColor = Color.black();
    const t = w.addText("afterworkphotos: offline");
    t.textColor = Color.white();
    return w;
  }

  w.url = BASE + "#" + photo.n;
  w.addSpacer();

  // the shade: clear at the top, black at 70 % at the foot
  const foot = w.addStack();
  foot.layoutVertically();
  foot.setPadding(28, 14, 12, 14);
  const g = new LinearGradient();
  g.colors = [new Color("#000000", 0), new Color("#000000", 0.7)];
  g.locations = [0, 1];
  foot.backgroundGradient = g;

  const title = foot.addText("afterworkphoto " + photo.n);
  title.font = Font.semiboldSystemFont(15);
  title.textColor = Color.white();
  title.lineLimit = 1;
  title.minimumScaleFactor = 0.7;

  const date = foot.addText(dateLine(photo.taken));
  date.font = Font.systemFont(12);
  date.textColor = new Color("#ffffff", 0.8);
  date.lineLimit = 1;

  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
