// afterworkphotos — Home Screen widget for iOS (Scriptable, https://scriptable.app).
//
// One photograph, full bleed, with a shade at the foot: its words in bold, and
// under them its name at the left and the date it was taken at the right. Which photograph is the API's business, not the
// widget's: api/around.php answers with one around today's date (the same day in
// any year, last year first: docs/api.md), the same one all hour.
//
// Install: Scriptable → + → paste this → name it "afterworkphotos". Home Screen
// → add a Scriptable widget (any size) → Edit Widget → Script: afterworkphotos.

const API = "https://afterworkphotos.com/api/around.php";

async function build() {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.refreshAfterDate = new Date(Math.ceil(Date.now() / 3600000) * 3600000);

  let photo;
  try {
    photo = (await new Request(API).loadJSON()).photo;
    w.backgroundImage = await new Request(photo.image).loadImage();
  } catch (e) {
    w.backgroundColor = Color.black();
    const t = w.addText("afterworkphotos: offline");
    t.textColor = Color.white();
    return w;
  }

  w.url = photo.link;
  w.addSpacer();

  // the shade: clear at the top, black at 70 % at the foot
  const foot = w.addStack();
  foot.layoutVertically();
  foot.size = new Size(0, 0);   // width 0: the whole width of the widget
  foot.setPadding(28, 14, 12, 14);
  const g = new LinearGradient();
  g.colors = [new Color("#000000", 0), new Color("#000000", 0.7)];
  g.locations = [0, 1];
  foot.backgroundGradient = g;

  // line 1: the words, bold. Where a photograph has none, its name stands there.
  const words = photo.desc_de || photo.title;
  const title = foot.addText(words);
  title.font = Font.boldSystemFont(15);
  title.textColor = Color.white();
  title.lineLimit = 1;
  title.minimumScaleFactor = 0.7;

  // line 2: the name at the left, the date at the right — the spacer in this
  // row is what carries the shade across the whole width
  const row = foot.addStack();
  row.layoutHorizontally();
  if (photo.desc_de) {
    const name = row.addText(photo.title);
    name.font = Font.systemFont(12);
    name.textColor = new Color("#ffffff", 0.8);
    name.lineLimit = 1;
  }
  row.addSpacer();
  const date = row.addText(photo.date_de);
  date.font = Font.systemFont(12);
  date.textColor = new Color("#ffffff", 0.8);
  date.lineLimit = 1;

  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
