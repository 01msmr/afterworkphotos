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
const SHORTCUT = "afterwork öffnen";   // the shortcut a tap runs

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

  // A tap runs a shortcut that opens the installed app at this photograph:
  // Scriptable cannot open webapp:// itself (it lands in Safari), Shortcuts can.
  // The shortcut gets the photograph's number as its input (docs/widget.md).
  w.url = "shortcuts://run-shortcut?name=" + encodeURIComponent(SHORTCUT) +
    "&input=text&text=" + photo.n;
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

  // line 1: the words, bold
  const title = foot.addText(photo.desc_de || "photo with no name");
  title.font = Font.boldSystemFont(15);
  title.textColor = Color.white();
  title.lineLimit = 1;
  title.minimumScaleFactor = 0.7;

  // line 2: the name at the left, the date at the right. Where the two do not
  // fit side by side they stack: the name on line 2, the date on line 3, still
  // at the right. Text cannot be measured here, so it is estimated: about 6.3 pt
  // a character at 12 pt, against the widget's width less its padding (a small
  // widget is about 158 pt wide, the others 338 or more; the preview is large).
  // The spacer in each row is what carries the shade across the whole width.
  const width = (config.widgetFamily === "small" ? 158 : 338) - 28;
  const side = (photo.title.length + photo.date_de.length) * 6.3 + 8 <= width;

  const small = (stack, text) => {
    const t = stack.addText(text);
    t.font = Font.systemFont(12);
    t.textColor = new Color("#ffffff", 0.8);
    t.lineLimit = 1;
  };
  const row = foot.addStack();
  row.layoutHorizontally();
  small(row, photo.title);
  row.addSpacer();
  if (side) {
    small(row, photo.date_de);
  } else {
    const below = foot.addStack();
    below.layoutHorizontally();
    below.addSpacer();
    small(below, photo.date_de);
  }

  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
