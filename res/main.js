// Deck or list: a touch device gets the paper deck, a mouse-only machine the
// scroll list. ?touch=1|0 and ?tablet=1|0 override both, for testing only.
const TEST = new URLSearchParams(location.search);
const DECK = TEST.has('touch') ? TEST.get('touch') === '1' : navigator.maxTouchPoints > 0;
// iPad mini is 744 logical px on its short side, the largest iPhone 440
const TABLET = TEST.has('tablet') ? TEST.get('tablet') === '1'
  : Math.min(screen.width, screen.height) >= 700;
if (DECK) document.documentElement.classList.add('deck');
if (TABLET) document.documentElement.classList.add('tablet');
let PER_ROW = 2;   // desktop photos per row; derived from the window below

const main = document.querySelector('.main');
const boxes = [];
const sections = [];

/* ──────────────────────────────────────────────────────────
   Photos
   photos.json is the list, in date order: n (1 = oldest), id, taken,
   file, thumb and — for a video — video. The files carry date names
   (awp-2026-08-23-01.jpg); the site only ever shows n. Nothing is built
   until the list is here.
   ────────────────────────────────────────────────────────── */
let PHOTOS = [];

// A video is an afterworkvideo; the number is the same series as the photos
const captionOf = (p) => `afterwork${p.video ? 'video' : 'photo'} ${p.n}`;

// The quiet line under the caption: "markdorf, 2018-08-17" — the place
// (city-level, from photos.json, shown lowercase by CSS) when one is
// known, and the date taken, language-neutral
const metaOf = (p) => {
  const parts = [];
  if (p.place) parts.push(p.place);
  if (p.taken) parts.push(p.taken.slice(0, 10));
  return parts.join(', ');
};
// The caption is a line with two ends: the description at the left, the
// print's name at the right with the place and date under it. Both ends
// stand on one baseline (the row is a flex line aligned on baselines), so
// the small type sits with the large instead of hanging above it.
// In the caption the place is its own span: on the wall it belongs to the
// lit print — dimmed, only the date remains. The desc — a 1–3 word image
// description from photos.json — sits left-aligned opposite the caption,
// in the meta's size but the caption's color.
const subtitleHTML = (p) => {
  const date = p.taken ? p.taken.slice(0, 10) : '';
  const place = p.place ? `<span class="place">${p.place}${date ? ', ' : ''}</span>` : '';
  const desc = p.desc ? `<span class="desc">${p.desc}</span>` : '';
  return `<p class="subtitle">${desc}<span class="cap">${captionOf(p)}${place || date ? `<span class="meta">${place}${date}</span>` : ''}</span></p>`;
};

/* ──────────────────────────────────────────────────────────
   Deep links
   #154 opens print 154; #y2017 opens that year's newest print — the year
   always wears its y, so photo numbers and years can never collide. The
   address follows along as the shown print changes (replaceState, no
   history).
   ────────────────────────────────────────────────────────── */
// The address is the shown print, and after it the ones the visitor has
// starred: #154&f=3,17,88. Both halves are readable, so a bookmark keeps a
// whole selection — only the numbers, nothing about the person.
let FAVS = new Set();
const favList = () => [...FAVS].sort((a, b) => a - b);
function hashFavs() {
  const p = location.hash.slice(1).split('&').find(x => x.startsWith('f='));
  return p ? p.slice(2).split(',').map(Number).filter(n => n >= 1) : [];
}

function hashTarget() {
  const h = location.hash.slice(1).split('&')[0];
  if (!h) return null;
  if (/^y\d{4}$/.test(h)) return { year: h.slice(1) };
  if (/^\d+$/.test(h)) {
    const n = parseInt(h, 10);
    if (n >= 1 && n <= PHOTOS.length) return { n };
  }
  return null;
}

// the target as a photo number, or null
function targetN() {
  const t = hashTarget();
  if (!t) return null;
  if (t.n) return t.n;
  for (let i = PHOTOS.length - 1; i >= 0; i--) {
    if (PHOTOS[i].taken && PHOTOS[i].taken.slice(0, 4) === t.year) return PHOTOS[i].n;
  }
  return null;
}

function writeHash(n) {
  const h = '#' + n + (FAVS.size ? '&f=' + favList().join(',') : '');
  if (location.hash !== h) history.replaceState(null, '', h);
}

// A video does not play by itself: on the desktop it plays while the mouse
// is over it, on the phone while its sheet is the top one (see layout()).
function mediaHTML(p) {
  if (p.video) {
    return `<video src="${p.video}" poster="${p.file}" muted loop playsinline preload="metadata" width="100%"></video>`;
  }
  return `<img src="${p.file}" alt="${p.desc || captionOf(p)}" width="100%">`;
}

fetch('photos.json', { cache: 'no-cache' }).then(r => r.json()).then(data => {
  PHOTOS = data.photos;
  init();
  takeTap();
});

// The widget's tap (docs/widget.md). iOS opens the installed app at its start
// page and drops the print's number from the link, so a shortcut leaves it with
// the server and the app asks for it, once as it opens and again each time it
// comes back to the front. It then goes there as a deep link would. Only the
// installed app asks.
const INSTALLED = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
function takeTap() {
  if (!INSTALLED) return;
  fetch('api/tap.php', { cache: 'no-store' }).then(r => r.json()).then(t => {
    if (t.n) location.hash = '#' + t.n;
  }).catch(() => {});
}
if (INSTALLED) document.addEventListener('visibilitychange', () => { if (!document.hidden && PHOTOS.length) takeTap(); });

/* ──────────────────────────────────────────────────────────
   Title
   Fitted to its box: on a phone the sheet's width, centred; on a tablet and
   on the desktop a small box at the right, with the prints' own side margin
   (--side in the CSS), so its right edge is the rightmost print's.
   ────────────────────────────────────────────────────────── */
const title = document.querySelector('h1.title');

function fitTitle() {
  // On the wall the title is set in --title-type and takes the width it
  // needs: there is nothing to fit, and fitting would only drive the h1's
  // own size to the top of the search (the words never overflow a box that
  // grows with them) — which every em in the row would then inherit.
  if (!document.documentElement.classList.contains('deck')) { title.style.fontSize = ''; return; }
  const box = title.querySelector('.titlebox') || title;
  let lo = 1, hi = 200;
  while (hi - lo > 0.5) {
    const mid = (lo + hi) / 2;
    title.style.fontSize = mid + 'px';
    if (box.scrollWidth <= box.clientWidth) lo = mid;
    else hi = mid;
  }
  title.style.fontSize = lo + 'px';
}

/* The viewport height is --app-height in the CSS (100lvh) — never measured
   here: on the iPhone 17e the home screen app launches its view one status
   bar short and grows it only if the document is taller than that view; a
   height read at load pinned the short one and the sheets ended above the
   glass (2026-08-28, found with test.html–test12.html). */

/* ============================================================
   MOBILE: Card stack
   The photos lie on each other like a pile of daily prints, the newest on
   top. Swiping up lifts the top sheet off and uncovers the one before it;
   swiping down pulls the newer sheet back down over it. Either way it is the upper card that moves, travelling
   between "in place" and "off the top of the screen", with its bottom edge
   shadowing whatever lies below. The wraparound is the same move as any
   other, so there are no clones and nothing scrolls.
   ============================================================ */
function init() {
if (DECK) {

  const track = document.createElement('div');
  track.className = 'carousel-track';
  main.appendChild(track);

  // ── The pile ──
  // Photo index 0 is the newest (the last in PHOTOS), N-1 the oldest; sheet
  // index 0 is the top sheet. A sheet carries K photos: one upright, two
  // side by side when the device is held sideways. "Forward" is towards the
  // older ones; the last sheet wraps to the first.
  const N = PHOTOS.length;                      // photos
  const photoAt = (i) => PHOTOS[N - 1 - i];     // by photo index
  function sheetsPer() { return window.innerWidth > window.innerHeight ? 2 : 1; }
  let K = sheetsPer();
  let S = Math.ceil(N / K);                     // sheets
  const wrap = (i) => ((i % S) + S) % S;
  // sheet i's photos, newest first; the oldest sheet may be short
  function photosOf(i) {
    const out = [];
    for (let j = 0; j < K; j++) { const p = PHOTOS[N - 1 - K * i - j]; if (p) out.push(p); }
    return out;
  }
  const sheetOf = (photoIndex) => Math.floor(photoIndex / K);

  // Only a window of seven sheets exists in the DOM at any time: the top one
  // and three either side. Sheets are built as they enter the window and
  // thrown away as they leave it, so a pile of hundreds costs what a pile of
  // seven does — and the three beyond the visible ones have their image
  // loaded before they are needed. A sheet in motion is always inside it.
  const WINDOW = 3;
  const sheets = new Map();     // index → section

  function buildSheet(i) {
    const section = document.createElement('section');
    section.classList.add(`k${K}`);
    section.innerHTML = photosOf(i).map(p => `
      <div class="awbox" data-n="${p.n}">
        <div class="awphoto" style="background-image: url('${p.thumb}')">${mediaHTML(p)}</div>
        ${subtitleHTML(p)}
      </div>`).join('');
    track.appendChild(section);
    sheets.set(i, section);
    return section;
  }

  function sheet(i) {
    i = wrap(i);
    return sheets.get(i) || buildSheet(i);
  }

  // Live window height — the part you can actually see and touch
  function H() { return window.innerHeight; }

  /* ── Screen corner radius ──
     The phone's real corner, so the backdrop's corner fills and the sheets'
     corners match the glass. No browser reports it, so known models are
     looked up by logical screen size and pixel ratio (Apple's published
     display radii, in points). Unlisted devices keep the CSS fallback. */
  const SCREEN_RADII = [
    // [portrait width, portrait height, dpr, radius]
    [375, 667, 2, 0],       // SE 2nd/3rd, 8
    [414, 736, 3, 0],       // 8 Plus
    [375, 812, 3, 44],      // 12/13 mini (X, XS, 11 Pro share this size at 39)
    [414, 896, 2, 42],      // XR, 11
    [414, 896, 3, 39],      // XS Max, 11 Pro Max
    [390, 844, 3, 47],      // 12, 12 Pro, 13, 13 Pro, 14, 16e, 17e
    [428, 926, 3, 53],      // 12 Pro Max, 13 Pro Max, 14 Plus
    [393, 852, 3, 55],      // 14 Pro, 15, 15 Pro, 16
    [430, 932, 3, 55],      // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
    [402, 874, 3, 62],      // 16 Pro, 17, 17 Pro
    [420, 912, 3, 62],      // Air
    [440, 956, 3, 62]       // 16 Pro Max, 17 Pro Max
  ];

  (function applyScreenRadius() {
    const w = Math.min(screen.width, screen.height);
    const h = Math.max(screen.width, screen.height);
    const dpr = Math.round(window.devicePixelRatio);
    const hit = SCREEN_RADII.find(r => r[0] === w && r[1] === h && r[2] === dpr);
    if (hit) document.documentElement.style.setProperty('--screen-radius', hit[3] + 'px');
  })();

  // ── Stack state ──
  const startN = targetN();
  let current = startN ? sheetOf(N - startN) : 0;   // sheet on top
  let mover = null;         // the sheet being lifted off or put back
  let under = null;         // the sheet it reveals / covers
  let dir = 0;              // +1 forward (lift off), -1 backward (put back)
  let landing = 0;          // the index a committed move lands on
  let travel = 0;           // how far the mover goes to clear the screen
  let moverBottom = 0;      // the mover's resting bottom edge (its shadow hangs below)
  let revealAt = 0;         // how far up it must be before the sheet beneath is dealt in
  let animating = false;
  let committed = false;    // does the pending move land on the neighbour?
  let finishTimer = 0;

  // Keeps the window of sheets around `current`, then assigns the stack
  // positions: the top sheet, the one beneath it and the one beneath that
  // are on view — beneath ones full size, so the top sheet's edge always
  // shows paper around it, never desk
  function layout() {
    const keep = new Set();
    for (let d = -WINDOW; d <= WINDOW; d++) keep.add(wrap(current + d));
    for (const [i, el] of sheets) {
      if (!keep.has(i)) { el.remove(); sheets.delete(i); }
    }
    keep.forEach(i => sheet(i));
    for (const [i, el] of sheets) {
      el.classList.toggle('current', i === current);
      el.classList.toggle('next', S > 1 && i === wrap(current + 1));
      el.classList.toggle('next2', S > 2 && i === wrap(current + 2));
      // a video plays only while its sheet is the top one
      el.querySelectorAll('video').forEach(v => { if (i === current) v.play().catch(() => {}); else v.pause(); });
    }
    writeHash(photosOf(current)[0].n);
  }
  layout();

  // Where the moving sheet rests at each end of its travel
  function homeY() { return dir > 0 ? 0 : -travel; }   // where it starts
  function awayY() { return dir > 0 ? -travel : 0; }   // where a committed move ends

  // Pick the moving sheet: the top one to lift off, the newer one to put
  // back. Normally the neighbour; the scrubber lands anywhere — then the
  // top sheet lifts off straight onto an older target, or a newer target
  // comes down straight onto the top sheet, as if the pile were cut there.
  const SHADE_IN = 100;   // px of entry over which the incoming sheet's shadow rises
  function startMove(direction, target) {
    dir = direction;
    landing = target === undefined ? wrap(current + dir) : target;
    if (dir > 0) {
      mover = sheet(current);                 // lift the top sheet off
      under = sheet(landing);
    } else {
      mover = sheet(landing);                 // put the newer sheet back on
      under = sheet(current);
    }
    under.classList.add('under');
    mover.classList.add('mover');
    // Measured in place. Lifting off, the sheet travels its own height plus
    // the shadow it casts below itself, so nothing of it is left showing
    // once it is "away". Coming back it starts with its bottom edge just
    // above the screen — paper from the first pixel of the swipe, the long
    // shadow rising with its entry (--shade-in); starting it a
    // shadow's length higher would spend 220 px of the swipe on nothing.
    mover.style.transform = '';
    const bottom = mover.getBoundingClientRect().bottom;
    moverBottom = bottom;
    travel = dir > 0 ? bottom + 220 : bottom + 2;   // the lifted shadow reaches ~180px below the sheet
    // The sheet beneath shows its edges only once the mover's bottom edge is
    // 30% of the way up the screen — and loses them again on the way back down
    revealAt = bottom * 0.3;
    mover.style.transform = `translateY(${homeY()}px)`;
    updateReveal();
  }

  function moverY() {
    return new DOMMatrixReadOnly(getComputedStyle(mover).transform).m42;
  }

  function updateReveal() {
    if (!mover) return;
    const y = moverY();
    under.classList.toggle('revealed', -y >= revealAt);
    // A sheet coming down enters as paper: its long shadow rises with the
    // first SHADE_IN px of its entry, by its position, not by time
    if (dir < 0) mover.style.setProperty('--shade-in', Math.min(1, Math.max(0, (y + moverBottom) / SHADE_IN)));
  }

  // During an animated settle the position lives in CSS, so poll it per frame
  function trackReveal() {
    if (!animating) return;
    updateReveal();
    requestAnimationFrame(trackReveal);
  }

  // Follow the finger, no animation
  function dragTo(dy) {
    const pos = Math.min(0, Math.max(-travel, homeY() + dy));
    mover.classList.remove('animating');
    mover.style.transform = `translateY(${pos}px)`;
    updateReveal();
  }

  // Animate the rest of the way — through (commit) or back home (cancel),
  // in `seconds` (default: the CSS's 0.84 s)
  const SETTLE = 0.84;
  function settle(commit, seconds = SETTLE) {
    committed = commit;
    animating = true;
    // Flush the current position first, otherwise there is nothing to animate from
    void mover.offsetHeight;
    mover.style.setProperty('--settle', seconds + 's');
    mover.classList.add('animating');
    mover.style.transform = `translateY(${commit ? awayY() : homeY()}px)`;
    requestAnimationFrame(trackReveal);
    clearTimeout(finishTimer);
    // transitionend can be skipped when the tab is backgrounded mid-slide;
    // well past the 0.84 s settle so it never cuts a real one short
    finishTimer = setTimeout(finish, 2500);
  }

  function finish() {
    if (!mover) return;
    clearTimeout(finishTimer);
    if (committed) current = landing;
    mover.classList.remove('mover', 'animating');
    mover.style.transform = '';
    mover.style.removeProperty('--settle');
    mover.style.removeProperty('--shade-in');
    under.classList.remove('under', 'revealed');
    layout();
    mover = under = null;
    dir = 0;
    animating = false;
  }

  track.addEventListener('transitionend', (e) => {
    if (!animating || e.target !== mover || e.propertyName !== 'transform') return;
    finish();
  });

  // A touch the system takes away never ends: the swipe up to the home screen
  // is the swipe that lifts a sheet, so the sheet stands half lifted and `mover`
  // stays set — and every deep link after it (the widget's tap) is refused, for
  // `mover` is what says a move is on. No touchend comes, only touchcancel — and
  // when the app goes to the background mid-settle, no transitionend either.
  // Whatever hangs is put away: a drag goes back, a settle lands where it was going.
  function unstick() {
    if (!mover) return;
    dragging = false;
    if (!animating) committed = false;
    finish();
  }
  main.addEventListener('touchcancel', unstick, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) unstick(); });
  window.addEventListener('pagehide', unstick);

  window.addEventListener('hashchange', () => {
    const n = targetN();
    if (n === null) return;
    if (mover && !animating) unstick();   // a drag left hanging; never a finger still down
    const t = sheetOf(N - n);
    if (t === current || mover) return;
    startMove(t > current ? 1 : -1, t);
    settle(true);
  });

  // A tap goes quicker than the paper's own pace
  const TAP_SETTLE = 0.7;
  function goForward(seconds) { if (!mover) { startMove(1); settle(true, seconds); } }
  function goBackward(seconds) { if (!mover) { startMove(-1); settle(true, seconds); } }

  // Turning the iPad changes K: the deck is rebuilt with the same photo on
  // top. Only a handful of sheets exist, so this is cheap.
  function rebuild() {
    const k = sheetsPer();
    if (k === K) return;
    if (mover) { committed = true; finish(); }   // land the move that is in flight first
    const topN = photosOf(current)[0].n;
    for (const el of sheets.values()) el.remove();
    sheets.clear();
    K = k;
    S = Math.ceil(N / K);
    current = sheetOf(N - topN);                 // photo index of n is N - n
    layout();
  }
  window.addEventListener('resize', rebuild);

  fitTitle();
  window.addEventListener('resize', fitTitle);

  // A tap lights the title for a moment, then it fades back — iOS would
  // otherwise hold :hover until the next tap elsewhere
  let titleTimer = 0;
  title.addEventListener('touchstart', () => {
    title.classList.add('lit');
    clearTimeout(titleTimer);
    titleTimer = setTimeout(() => title.classList.remove('lit'), 2500);
  }, { passive: true });

  // ── Edge scrubber ──
  // The pile seen edge-on, along the right edge of the screen. A touch
  // there opens it; dragging runs through the pile (top = newest) with the
  // finger's sheet shown as a small print and its number and month; years
  // are marked along the edge. Letting go cuts the deck to that sheet.
  // Two strips, one at either edge — the same pile seen edge-on from the
  // right or from the left, for whichever hand holds the phone. `scrub`
  // and `strip` are the one in use; `side` is +1 at the right, -1 at the
  // left, and mirrors the label and the gears.
  const scrubs = [1, -1].map(side => {
    const el = document.createElement('div');
    el.className = 'scrub' + (side < 0 ? ' left' : '');
    el.innerHTML = '<div class="scrub-strip"></div>';
    el.dataset.side = side;
    return el;
  });
  let scrub = scrubs[0], strip = scrub.querySelector('.scrub-strip'), side = 1;
  const scrubLabel = document.createElement('div');
  scrubLabel.className = 'scrub-label';
  // The label is one print — the one that lands on top when the finger
  // lets go — with its number on it, and the gear hint under it
  scrubLabel.innerHTML = `
    <div class="scrub-card"><img alt=""><b></b><span class="year"></span></div>`;
  const labelCard = scrubLabel.querySelector('.scrub-card');
  const labelN = scrubLabel.querySelector('.scrub-card b');
  const labelYear = scrubLabel.querySelector('.scrub-card .year');
  const labelPrint = scrubLabel.querySelector('.scrub-card img');
  document.body.append(...scrubs, scrubLabel);
  const labelRight = 56;   // the label's least distance from the edge

  // year dividers in the rail: a thick line where a year begins, counted
  // from the top — the rail's own pattern is thin lines, one per sheet.
  // Years with few sheets sit close together at the bottom; a divider
  // that would land within 4px of the previous one is left out.
  function markYears() {
    scrubs.forEach(el => markYearsOn(el.querySelector('.scrub-strip')));
  }
  function markYearsOn(strip) {
    strip.querySelectorAll('.scrub-div').forEach(m => m.remove());
    const h = strip.getBoundingClientRect().height || 1;
    let last = null, lastY = -Infinity;
    for (let i = 0; i < N; i++) {
      const p = photoAt(i);
      const year = p.taken ? p.taken.slice(0, 4) : null;
      if (!year || year === last) continue;
      last = year;
      const f = N > 1 ? i / (N - 1) : 0;
      if (f * h - lastY < 4) continue;
      lastY = f * h;
      const mark = document.createElement('div');
      mark.className = 'scrub-div';
      mark.style.top = (f * 100) + '%';
      strip.appendChild(mark);
    }
  }
  markYears();
  window.addEventListener('resize', markYears);

  let scrubbing = false;
  let scrubPos = 0;        // photo index, fractional while scrubbing
  let scrubIndex = 0;      // the photo shown

  // Nothing should appear empty while scrubbing. The thumbnails are fetched
  // once, in the background, as soon as the page is up — so the small print
  // under the finger is always there. The full photo of the sheet the finger
  // rests on is fetched ahead, so it is in the cache by the time the pile
  // is cut to it.
  const warm = new Map();          // url → Image, once requested
  function warmUp(url) {
    let img = warm.get(url);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = url;
      warm.set(url, img);
    }
    return img;
  }
  (function preloadThumbs() {
    let i = 0;
    const step = () => {
      for (let k = 0; k < 8 && i < N; k++, i++) warmUp(PHOTOS[i].thumb);
      if (i < N) setTimeout(step, 50);
    };
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    idle(step);
  })();

  // Whether the strip resolves single photos: 1 when a finger-width of strip
  // is one photo or less, more when it skips — then the finer gear is
  // worth pointing at. px = strip pixels per photo at the current gear.
  function neighbourCount(px) { return px >= 6 ? 1 : px >= 2 ? 3 : 5; }

  // Never the wrong picture: an <img> keeps showing its old image until the
  // new one has loaded, so only a thumbnail that is already there goes in;
  // otherwise the print stays blank paper until it arrives — and only if it
  // is still the wanted one by then
  function setPrint(img, p) {
    const thumb = warmUp(p.thumb);
    img.dataset.want = p.thumb;
    if (thumb.complete && thumb.naturalWidth) { img.src = p.thumb; img.style.visibility = ''; return; }
    img.style.visibility = 'hidden';
    thumb.addEventListener('load', () => {
      if (scrubbing && img.dataset.want === p.thumb) { img.src = p.thumb; img.style.visibility = ''; }
    }, { once: true });
  }

  // The finger's photo: its print, its number on it, its year across the top
  function renderLabel(index) {
    const p = photoAt(index);
    labelN.textContent = p.n;
    labelYear.textContent = p.taken ? p.taken.slice(0, 4) : '';
    setPrint(labelPrint, p);
  }

  // The card at the finger's height; the whole label kept on screen
  // The label stands clear of the rail (labelRight) and of the thumb on
  // it: a thumb pad is a good 50px wide, so beside the rail the print
  // keeps THUMB px from the strip. In the finer gear it jumps GEAR_JUMP
  // further in and grows a fifth — the gear made visible. Both places
  // are fixed; the print never follows the finger's x.
  const THUMB = 44, GEAR_JUMP = 63, STRIP_W = 28;   // the rail's visual width (the touch area is twice that)
  function placeLabel(clientX, clientY, rate = 1) {
    const r = strip.getBoundingClientRect();
    const h = scrubLabel.offsetHeight;
    const cardMid = labelCard.offsetHeight / 2;
    const top = Math.min(r.bottom - h, Math.max(r.top, clientY - cardMid));
    scrubLabel.style.top = top + 'px';
    scrubLabel.classList.toggle('left', side < 0);
    // a gear change: a tick where the device can give one (Android; iOS
    // Safari has no vibrate API — there the jump and the growth are the tick)
    if ((rate < 1) !== scrubLabel.classList.contains('fine') && 'vibrate' in navigator) navigator.vibrate(8);
    scrubLabel.classList.toggle('fine', rate < 1);
    // on the strip a fixed distance — the strip's width plus the thumb's
    // room — so the print stands still whatever the finger does on the
    // rail; in the finer gear it keeps clear of the finger wherever it is
    // two places, both fixed: beside the rail, and GEAR_JUMP further in
    // for the finer gear — the print jumps between them and never
    // follows the finger's x
    const fromEdge = rate < 1 ? labelRight + GEAR_JUMP : Math.max(labelRight, STRIP_W + THUMB);
    if (side > 0) { scrubLabel.style.left = 'auto'; scrubLabel.style.right = fromEdge + 'px'; }
    else { scrubLabel.style.right = 'auto'; scrubLabel.style.left = fromEdge + 'px'; }
  }

  // Precision gear: when the strip gives less than GEAR_NEEDED_PX per photo,
  // sliding the finger left off the strip slows the scrub — ¼ from 60px in,
  // 1/16 from 160px. The touch-down sets the position from the strip; once a
  // finer gear has been used the position follows the finger's travel
  const GEAR_NEEDED_PX = 6;
  let gearsOn = false, fineUsed = false, lastY = 0;
  function gearRate(clientX) {
    if (!gearsOn) return 1;
    // how far the finger has gone in from the strip, towards the middle
    // measured from the rail's visual edge (STRIP_W), not the wider touch area
    const d = side > 0 ? (window.innerWidth - STRIP_W) - clientX : clientX - STRIP_W;
    // two gears: the strip, and ¼ from 30 px in. A third (1/16 from
    // 160 px) is not needed while single sheets are reachable in ¼ —
    // 4 · stripHeight / N ≥ 3 px, to ≈ 900 photos on an iPhone:
    // return d < 60 ? 1 : d < 160 ? 0.25 : 1 / 16;
    return d < 30 ? 1 : 0.25;
  }

  let restTimer = 0;

  function scrubTo(clientX, clientY, first = false) {
    const r = strip.getBoundingClientRect();
    const rate = gearRate(clientX);
    if (rate < 1) fineUsed = true;
    if (first || !fineUsed) {
      const f = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
      scrubPos = f * (N - 1);
    } else {
      scrubPos += (clientY - lastY) * (N - 1) / r.height * rate;
      scrubPos = Math.min(N - 1, Math.max(0, scrubPos));
    }
    lastY = clientY;
    scrubIndex = Math.round(scrubPos);
    renderLabel(scrubIndex);
    placeLabel(clientX, clientY, rate);
    // the finger resting on a photo for a moment is enough to fetch it
    clearTimeout(restTimer);
    restTimer = setTimeout(() => warmUp(photoAt(scrubIndex).file), 200);
  }

  // A touch on the strip only arms it; it scrubs once the finger has been
  // down for ARM_MS, from wherever it is then — no movement limit. A
  // finger that lifts before that was never a scrub: if it moved, it was
  // a swipe (the touch area reaches 28 px inside the rail, where swipes
  // begin too) and is replayed to the deck — the same events, re-sent on
  // .main — so nothing near the edge is lost.
  const ARM_MS = 150;
  let armTimer = 0, armX = 0, armY = 0, armT = 0, lastTouch = null;

  function engage() {
    armTimer = 0;
    scrubbing = true;
    scrub.classList.add('active');
    document.body.classList.add('scrubbing');
    gearsOn = strip.getBoundingClientRect().height / N < GEAR_NEEDED_PX;
    fineUsed = false;
    scrubTo(lastTouch.clientX, lastTouch.clientY, true);
  }

  function disarm() { clearTimeout(armTimer); armTimer = 0; }

  scrubs.forEach(el => {
  el.addEventListener('touchstart', (e) => {
    if (scrubbing) return;
    if (animating) finish();                  // a cut still landing: land it, take the touch
    scrub = el; strip = el.querySelector('.scrub-strip'); side = +el.dataset.side;
    lastTouch = e.touches[0];
    armX = lastTouch.clientX; armY = lastTouch.clientY; armT = Date.now();
    disarm();
    armTimer = setTimeout(engage, ARM_MS);
  }, { passive: true });

  el.addEventListener('touchmove', (e) => {
    lastTouch = e.touches[0];
    if (!scrubbing) { if (armTimer) e.preventDefault(); return; }
    e.preventDefault();
    scrubTo(lastTouch.clientX, lastTouch.clientY);
  }, { passive: false });

  el.addEventListener('touchend', (e) => {
    const armed = !!armTimer;
    disarm();
    if (armed && !scrubbing) {
      // Lifted before the time was up: if it moved, it was a swipe — the
      // deck's own move, judged by the same two rules a swipe is (how far
      // it came, how fast it left), so a brush does nothing and a flick
      // turns the pile
      const t = e.changedTouches[0];
      const dy = t.clientY - armY;
      if (Math.abs(dy) > 10 && !mover) {
        startMove(dy < 0 ? 1 : -1);
        const elapsed = Math.max(1, Date.now() - armT);
        settle(Math.abs(dy) / travel > 0.2 || Math.abs(dy) / elapsed > 0.4);
      }
      return;
    }
    if (!scrubbing) return;
    scrubbing = false;
    scrub.classList.remove('active');
    document.body.classList.remove('scrubbing');
    const target = sheetOf(scrubIndex);
    if (target === current || mover) return;
    // older (further down the pile): lift the top sheet off onto it;
    // newer: bring it down onto the top sheet
    startMove(target > current ? 1 : -1, target);
    settle(true);
  }, { passive: true });
  el.addEventListener('touchcancel', () => { disarm(); if (scrubbing) { scrubbing = false; scrub.classList.remove('active'); document.body.classList.remove('scrubbing'); } }, { passive: true });
  });

  // ── Tap zones ──
  // Where the screen splits into "tap here to go on" and "tap here to go back".
  // The sheets print a dotted line there (see section::after in the CSS).
  let dividerY = null;

  function computeDivider() {
    const box = sheet(current).querySelector('.awbox');
    if (!box) return;
    const boxRect = box.getBoundingClientRect();
    const wh = H() - boxRect.bottom;
    dividerY = wh > 0 ? boxRect.bottom + wh * 0.6 : H() * 0.6;
    document.documentElement.style.setProperty('--divider-y', dividerY + 'px');
  }

  function setDivider() { requestAnimationFrame(computeDivider); }

  // Straight away as well as on the events: a cached image fires no load event
  // and a backgrounded tab defers rAF — either would leave taps dead
  computeDivider();
  setDivider();
  // the top sheet may be a video, which has no img and no load event
  const topMedia = sheet(current).querySelector('img, video');
  topMedia.addEventListener(topMedia.tagName === 'VIDEO' ? 'loadeddata' : 'load', setDivider);
  window.addEventListener('load', setDivider);
  window.addEventListener('resize', setDivider);
  // iOS's late launch correction (see --app-height) fires only this one
  if (window.visualViewport) visualViewport.addEventListener('resize', setDivider);

  // ── Touch: drag + tap ──
  let touchStartX = 0, touchStartY = 0, touchStartTime = 0;
  let dragging = false;
  // The finger's last positions, to read its speed at the moment it lets go
  const samples = [];
  function sample(y) {
    const now = performance.now();
    samples.push({ y, t: now });
    while (samples.length > 1 && now - samples[0].t > 100) samples.shift();
  }
  // px/ms over the last ~100 ms, 0 if the finger had stopped
  function releaseVelocity(y) {
    const now = performance.now();
    const past = samples.find(s => now - s.t <= 100) || samples[0];
    if (!past || now - past.t < 8) return 0;
    return Math.abs(y - past.y) / (now - past.t);
  }

  // A finger that comes down while a sheet is still settling: in the last
  // 15% of its way the move is landed at once and the new gesture taken —
  // one is never held up by a swipe made early. Earlier than that the
  // touch is ignored, as before.
  const EARLY = 0.15;
  function landIfNearlyThere() {
    if (!animating || !mover) return false;
    const target = committed ? awayY() : homeY();
    if (Math.abs(target - moverY()) > EARLY * travel) return false;
    finish();
    return true;
  }

  main.addEventListener('touchstart', (e) => {
    if (animating && !landIfNearlyThere()) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchStartTime = Date.now();
    dragging = false;
    samples.length = 0;
    sample(touchStartY);
  }, { passive: true });

  main.addEventListener('touchmove', (e) => {
    if (animating) return;
    e.preventDefault();
    const dy = e.touches[0].clientY - touchStartY;
    const dx = e.touches[0].clientX - touchStartX;

    if (!dragging) {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      if (Math.abs(dx) > Math.abs(dy)) return;
      dragging = true;
    }

    // Swiping up lifts the current card off, down pulls the previous one over
    const wanted = dy < 0 ? 1 : -1;
    if (mover && wanted !== dir) {
      // The finger changed its mind — put that card back and take the other one
      committed = false;
      finish();
    }
    if (!mover) startMove(wanted);
    dragTo(dy);
    sample(e.touches[0].clientY);
  }, { passive: false });

  main.addEventListener('touchend', (e) => {
    const dy = e.changedTouches[0].clientY - touchStartY;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const elapsed = Date.now() - touchStartTime;

    if (dragging) {
      dragging = false;
      if (!mover) return;
      const absDy = Math.abs(dy);
      const velocity = absDy / Math.max(1, elapsed);
      const progress = absDy / travel;
      const commit = progress > 0.2 || velocity > 0.4;
      // The sheet goes on at the speed the finger let it go: the rest of
      // the way at the finger's last speed — a flick lands fast, a slow
      // push slowly — between a quarter second and the paper's own pace
      const v = releaseVelocity(e.changedTouches[0].clientY);
      const y = moverY();
      const left = commit ? Math.abs(awayY() - y) : Math.abs(homeY() - y);
      const seconds = v > 0 ? Math.min(SETTLE, Math.max(0.25, left / v / 1000)) : SETTLE;
      settle(commit, seconds);
      return;
    }

    // ── Tap ──
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10 || elapsed > 300) return;
    if (animating) return;
    if (dividerY === null) computeDivider();
    if (dividerY === null) return;

    if (e.changedTouches[0].clientY > dividerY) goBackward(TAP_SETTLE);
    else goForward(TAP_SETTLE);
  }, { passive: true });

} else {

  /* ============================================================
     DESKTOP: scroll-snap + keyboard + mouse
     Same order as mobile: newest first, scrolling down goes back in time.
     ============================================================ */
  // Photos per row by the window's shape: taller than wide one, wider two,
  // wider than 2:1 three
  // How many prints share a row — from the shape of the room they actually
  // have: with the map open the wall keeps only what is left of the width,
  // so the prints stay as large as the screen allows instead of shrinking
  // to make space. The widths come from the CSS variables, nothing is
  // measured.
  // These three mirror the CSS (--map-grown, --towns-w and the 0.8 of --gap
  // the section's padding-left adds up): a custom property that holds a
  // calc() or a min() comes back unresolved from getComputedStyle, so the
  // numbers are done here rather than read.
  const MAP_GROWN = 44 * 5 * 1.8;
  function usableWidth() {
    const w = window.innerWidth;
    if (!document.documentElement.classList.contains('map-on')) return w;
    return w - (MAP_GROWN + 32 + Math.min(490, w * 0.34) + w * 0.026 * 0.6);
  }
  function perRow() {
    const aspect = usableWidth() / window.innerHeight;
    return aspect < 1 ? 1 : aspect < 2 ? 2 : 3;
  }
  PER_ROW = perRow();

  // The boxes are built once; sections are only the rows they are grouped into
  for (let j = PHOTOS.length - 1; j >= 0; j--) {
    const p = PHOTOS[j];
    const box = document.createElement('div');
    box.className = 'awbox';
    box.dataset.n = p.n;
    box.innerHTML = `
      <div class="awphoto">${mediaHTML(p)}</div>
      ${subtitleHTML(p)}`;
    boxes.push(box);
  }

  // A video plays only while it is the lit print: under the mouse, or the
  // one selected from the keyboard. At most one plays at a time — and a
  // leaving one keeps running while its print dims, the pause landing only
  // once the 0.2s fade has finished (lit again in time, it never stops)
  function playVideo(box) {
    boxes.forEach(b => {
      const v = b.querySelector('video');
      if (!v) return;
      if (b === box) {
        clearTimeout(v._stop); v._stop = 0;
        v.play().catch(() => {});
      } else if (!v.paused && !v._stop) {
        v._stop = setTimeout(() => { v._stop = 0; v.pause(); }, 250);
      }
    });
  }
  boxes.forEach(box => {
    box.addEventListener('mouseenter', () => { if (mode === 'mouse') playVideo(box); });
    box.addEventListener('mouseleave', () => { if (mode === 'mouse') playVideo(null); });
  });

  // ── The map: the MAP icon itself, grown ──
  // No second map object: the little MAP square at the lower left grows to
  // four times its size, its left and bottom edges staying put, so it
  // unfolds towards the top right — and on it stands the plain list of the
  // towns the archive knows, alphabetical, in the descriptions' small type.
  // The prints shrink the same way (their top and right edges stay), with a
  // wide margin between them and the map. Shown and hidden by the icon, its
  // Tab station or the key m; the choice is kept in localStorage.
  const placeCursor = new Map();     // per town: the box last walked to
  // dir 1 walks the town's prints newest to oldest, -1 the other way
  function goToPlace(name, dir = 1) {
    const idx = [];
    boxes.forEach((b, i) => { if (photoOfBox(i).place === name) idx.push(i); });
    if (!idx.length) return 0;
    const last = placeCursor.has(name) ? idx.indexOf(placeCursor.get(name)) : (dir > 0 ? -1 : 0);
    const at = (last + dir + idx.length) % idx.length;
    goIdx = idx[at];
    placeCursor.set(name, goIdx);
    goTouched = true;
    showGoto();
    goNow();
    return at + 1;                       // the print's place in that town: 1 … max
  }
  // The plan is not a thing one switches on: it is large while it has
  // attention. Tab into its station and it unfolds, Tab (or Escape) away
  // and it folds up again — the knob unit has always behaved this way. The
  // mouse has no Tab, so for the mouse a click on the plan opens and shuts
  // it, and nothing else does: moving the mouse elsewhere leaves it alone.
  function setMap(v) {
    if (document.documentElement.classList.contains('map-on') === v) return;
    document.documentElement.classList.toggle('map-on', v);
    if (!v && typeof clearTown === 'function') clearTown();   // shut: no town held
    const n = perRow();                 // the room changed: the row may hold fewer
    if (n !== PER_ROW) { PER_ROW = n; regroup(); }
  }
  const mapOpen = () => document.documentElement.classList.contains('map-on');
  // the navigation — the knob unit — can be put away entirely (html.nav-off,
  // kept in localStorage); Tab still walks its stations, and the unit shows
  // while one of them is focused
  function toggleNav() {
    const off = !document.documentElement.classList.contains('nav-off');
    document.documentElement.classList.toggle('nav-off', off);
    try { localStorage.setItem('nav', off ? 'off' : 'on'); } catch (e) {}
  }
  try { if (localStorage.getItem('nav') === 'off') document.documentElement.classList.add('nav-off'); } catch (e) {}

  // Rows of PER_ROW boxes. Moving the existing boxes keeps their images;
  // the photo that was on screen stays on screen.
  function regroup() {
    const onScreen = sections.length
      ? sections.find(s => s.getBoundingClientRect().right > 0)?.querySelector('.awbox')
      : null;
    sections.forEach(s => s.remove());
    sections.length = 0;
    for (let i = 0; i < boxes.length; i += PER_ROW) {
      const section = document.createElement('section');
      boxes.slice(i, i + PER_ROW).forEach(b => section.appendChild(b));
      main.appendChild(section);
      sections.push(section);
    }
    main.dataset.perRow = PER_ROW;
    document.documentElement.dataset.perRow = PER_ROW;   // the map's share of the width follows
    if (onScreen) onScreen.closest('section').scrollIntoView({ inline: 'start', block: 'nearest' });
  }
  regroup();
  fitTitle();
  window.addEventListener('resize', fitTitle);

  let gliding = false;        // the wall is on its way to a chosen print: the windows hold still
  let glideTarget = 0, glideTimer = 0;
  let approachLeft = -1;       // where the wall is headed: the undim starts on approach
  let settledNear = false;    // the tail of the motion must not re-dim what has lit

  // A glide ends on arrival (or a safety timeout) — not on a pause in the
  // scroll events: a long smooth scroll starts so slowly that none fire for
  // a while, which must not count as "rested"
  // The glide is driven by hand: the browser's smooth scroll eases in and
  // out at its own slow pace — this one starts promptly and lands softly
  // (cubic ease-out), about 450ms per screen and capped, so a step is
  // brisk and an arrival calm.
  let glideRaf = 0;
  function animateTo(left) {
    cancelAnimationFrame(glideRaf);
    const from = main.scrollLeft, dist = left - from;
    if (!dist) return;
    const screenW = sections[0] ? sections[0].offsetWidth : main.clientWidth;
    const dur = Math.min(700, 250 + 350 * Math.abs(dist) / screenW);
    let t0;
    const tick = (ts) => {
      if (t0 === undefined) t0 = ts;
      const t = Math.min(1, (ts - t0) / dur);
      main.scrollLeft = from + dist * (1 - Math.pow(1 - t, 3));
      if (t < 1) glideRaf = requestAnimationFrame(tick);
    };
    glideRaf = requestAnimationFrame(tick);
  }

  // A far target is not a long ride: the wall cuts to one screen short of
  // it and glides only that last screen in — the same move as the deck's
  // scrubber cutting the pile, and every arrival looks the same, from the
  // right direction. Nearby targets keep the full honest glide.
  function glideTo(left) {
    gliding = true;
    glideTarget = left;
    approachLeft = left;
    settledNear = false;
    clearTimeout(glideTimer);
    glideTimer = setTimeout(() => { gliding = false; }, 6000);
    const screenW = sections[0] ? sections[0].offsetWidth : main.clientWidth;
    const d = left - main.scrollLeft;
    if (Math.abs(d) > screenW * 1.5) {
      main.scrollTo({ left: left - Math.sign(d) * screenW, behavior: 'instant' });
    }
    animateTo(left);
  }

  // ── The wall's material ──
  // Plaster or concrete; clicking on empty wall (not a print, not the
  // knobs) switches, and the choice is kept
  try { if (localStorage.getItem('wall') === 'concrete') document.documentElement.classList.add('wall-concrete'); } catch (e) {}
  function toggleWall() {
    const concrete = document.documentElement.classList.toggle('wall-concrete');
    try { localStorage.setItem('wall', concrete ? 'concrete' : 'plaster'); } catch (e) {}
  }
  main.addEventListener('click', (e) => {
    if (e.target.closest('.awbox')) return;
    toggleWall();
  });

  // ── Single screen ──
  // A gallery walk: the wall never free-scrolls — it shows one screen and
  // is switched screen by screen, sideways. The newest print hangs at the
  // left; walking right goes back in time. A wheel notch (or one trackpad
  // gesture, its inertia tail swallowed) moves one screen; so do Page
  // Up/Down and Space; arrows, digits and the knobs as before. The glide
  // to the next screen is the only motion.
  const rowOf = () => Math.round(main.scrollLeft / (sections[0] ? sections[0].offsetWidth : 1));
  function stepRow(d) {
    const target = Math.max(0, Math.min(sections.length - 1, rowOf() + d));
    gliding = false;                                   // the user moves the wall: the windows follow again
    approachLeft = sections[target].offsetLeft;
    settledNear = false;
    clearTimeout(glideTimer);
    animateTo(sections[target].offsetLeft);
  }
  let wheelAcc = 0, wheelLockUntil = 0;
  main.addEventListener('wheel', (e) => {
    e.preventDefault();
    const now = Date.now();
    if (now < wheelLockUntil) { wheelAcc = 0; return; }            // the tail of a gesture
    // a wheel has only deltaY, a sideways trackpad swipe speaks deltaX —
    // the dominant axis counts, both step the walk
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const notch = e.deltaMode !== 0 || Math.abs(delta) >= 50;   // a mouse wheel notch
    wheelAcc += delta;
    if (!notch && Math.abs(wheelAcc) < 40) return;                  // a trackpad: wait for enough travel
    stepRow(Math.sign(notch ? delta : wheelAcc));
    wheelAcc = 0;
    wheelLockUntil = now + 350;
  }, { passive: false });

  window.addEventListener('resize', () => {
    const n = perRow();
    if (n === PER_ROW) return;
    PER_ROW = n;
    regroup();
  });

  let selected = -1;
  let lastMouseIndex = 0;
  let mode = 'mouse';
  let mouseHasMoved = false;

  const cursor = document.createElement('div');
  cursor.id = 'cursor';
  document.body.appendChild(cursor);

  let idleTimer;
  document.addEventListener('mousemove', (e) => {
    goto.classList.remove('quiet');
    // The latest input wins: real mouse movement (not over the knobs, not
    // jitter) takes over from the keyboard — the selection light yields to
    // hover, exactly as a keypress takes over from the mouse
    const real = Math.abs(e.movementX) + Math.abs(e.movementY) > 2;
    if (mode === 'kbd' && real
        && !(e.target instanceof Element
             && (e.target.closest('.goto') || e.target.closest('.mapgo') || e.target.closest('.towns')))) {
      if (selected >= 0) boxes[selected].classList.remove('kbd-focus');
      selected = -1;
      document.body.classList.remove('kbd-active');
      mode = 'mouse';
      station = 0;
      applyStation();
      goto.classList.remove('quiet');
    }
    cursor.style.left = e.clientX + 'px';
    cursor.style.top = e.clientY + 'px';
    cursor.style.opacity = '0.65';
    if (real) mouseHasMoved = true;     // not Chrome's still move after a scroll
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { cursor.style.opacity = '0'; }, 2000);
  });

  boxes.forEach((box, i) => {
    box.addEventListener('mouseenter', () => {
      if (!mouseHasMoved) return;
      lastMouseIndex = i;
      if (mode === 'kbd') {
        if (selected >= 0) boxes[selected].classList.remove('kbd-focus');
        selected = -1;
        document.body.classList.remove('kbd-active');
        mode = 'mouse';
        playVideo(box);
      }
    });
  });

  // Light a print as the keyboard does, without scrolling
  function light(i) {
    if (selected >= 0) boxes[selected].classList.remove('kbd-focus');
    selected = Math.max(0, Math.min(boxes.length - 1, i));
    boxes[selected].classList.add('kbd-focus');
    playVideo(boxes[selected]);
    writeHash(+boxes[selected].dataset.n);
  }

  function select(i) {
    light(i);
    glideTo(boxes[selected].closest('section').offsetLeft);
  }

  // ── Go-to: two knobs under the wall ──
  // A small machine centred below the prints: a year knob under its
  // window, a print knob under a window with number and date, and beside
  // them the print's image in a window (white paper until the first turn).
  // Scrolling on a knob turns it: the year knob steps a year, the print
  // knob a print (carrying into the next year at the ends). When the mouse
  // then leaves the unit — or clicks the print knob or the image — the wall
  // scrolls to the print and lights it, as a key would. Like the prints,
  // the unit is dim until the mouse is on it.
  const photoOfBox = (i) => PHOTOS[PHOTOS.length - 1 - i];
  const yearOf = (p) => p.taken ? p.taken.slice(0, 4) : 'undated';
  const years = [...new Set(PHOTOS.map(yearOf))].sort().reverse();      // newest first
  const goto = document.createElement('div');
  goto.className = 'goto';
  goto.innerHTML = `
    <div class="goto-col"><div class="goto-win goto-year">${`<span class="drum"><span class="strip">${'0123456789–'.split('').map(ch => `<i>${ch}</i>`).join('')}</span></span>`.repeat(4)}</div><div class="knob knob-year"><div class="face"><div class="ptr"></div></div></div></div>
    <div class="goto-col"><div class="goto-win goto-date"><b></b><span></span></div><div class="knob knob-print"><div class="face"><div class="ptr"></div></div></div></div>
    <div class="goto-win goto-img"><img alt=""></div>`;
  document.body.appendChild(goto);

  // ── The MAP button: the plan, shown or hidden ──
  // A dark square at the lower left, mirroring the knobs at the right:
  // the word MAP set askew and pressed into the square, its strokes
  // transparent lines like the streets of a town plan. Click, Enter on
  // its Tab station, or the key m show and hide the map.
  const mapgo = document.createElement('div');
  mapgo.className = 'mapgo';
  mapgo.title = 'map';
  // A quarter of a town seen from above, drawn in streets alone. Three of
  // them fill the square — a serpentine with switchbacks, a triangular
  // block with its connecting lane, a dead end whose bowl returns to the
  // stem — each running between the through roads north and south the way
  // a street does. The lanes of the quarter run up to them and stop there:
  // nothing crosses them, nothing runs parallel beside them, and only the
  // width of the line tells the three apart. Read as letters they say MAP.
  // All of it is cut out of the dark square, so the wall shows through the
  // streets.
  mapgo.innerHTML = `<svg viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg">
    <defs><mask id="mapgo-m"><rect width="44" height="44" fill="#fff"/>
      <g fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="0.55">
        <path d="M-2 3.4 C12 4.6 30 2.6 46 4" stroke-width="0.8"/>
        <path d="M-2 40.4 C12 41.6 30 39.6 46 41" stroke-width="0.8"/>
        <path d="M-2 44.6 C12 42 26 46.4 46 43.4" stroke-width="1.2"/>
        <path d="M-1 21.8 L3.3 21.8"/>
        <path d="M-1 33 L3.3 33"/>
        <path d="M14.7 12 L21.3 12"/>
        <path d="M14.7 31.4 L18.1 31.4"/>
        <path d="M23.7 11.6 L30.8 11.6"/>
        <path d="M27.3 33.4 L30.8 33.4"/>
        <path d="M31.2 27.4 L45 27.4"/>
        <path d="M31.2 34.6 L45 34.6"/>
        <g stroke-width="1.7">
          <path d="M3.4 40.2 L3.4 3.6 L9 18.4 L14.6 3.5 L14.6 40.1"/>
          <path d="M17 40 L22.5 3.5 L28 39.9"/>
          <path d="M18.9 27 L26.1 26.9" stroke-width="0.85"/>
          <path d="M31 39.8 L31 3.4 L36 3.4 C40.8 3.4 40.9 17.4 36.1 17.5 L31 17.5"/>
        </g>
      </g></mask></defs>
    <rect width="44" height="44" fill="#3a3a3a" mask="url(#mapgo-m)"/></svg>`;
  const towns = [...new Set(PHOTOS.map(p => p.place).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'en'));
  // the list stands beside the grown plan, not on it — its own element, so
  // the map's 1.8 zoom does not reach it
  const townCount = new Map();
  PHOTOS.forEach(p => { if (p.place) townCount.set(p.place, (townCount.get(p.place) || 0) + 1); });
  const list = document.createElement('div');
  list.className = 'towns';
  // The count and the Enter key show on the town the arrows stand on: the
  // count starts at how many prints the town has and then tells which of
  // them one is looking at, 1 … max, over and over. The key is drawn as the
  // key is the return sign itself in a thin frame, no taller than the
  // line, so no line ever jumps; it takes the list's ink and inverts with
  // everything else.
  list.innerHTML = towns.map(t => `<span data-place="${t}"><b>${t.toLowerCase()}</b><i class="n">${townCount.get(t)}</i><i class="go">\u23ce</i></span>`).join('');
  document.body.appendChild(mapgo);
  document.body.appendChild(list);

  // ── Favourites: what the visitor keeps ──
  // The key f stars the print that is lit. The count stands at the top
  // left, on the header's own line, and says favs; the numbers live
  // in localStorage and in the address, so a bookmark carries a whole
  // selection from one visit to the next — or to someone else.
  try { (JSON.parse(localStorage.getItem('favs') || '[]') || []).forEach(n => FAVS.add(+n)); } catch (e) {}
  hashFavs().forEach(n => FAVS.add(n));      // a bookmark brings its own along
  const favMark = document.createElement('div');
  favMark.className = 'favmark';
  // the title's line is where it stands: one row, the mark at its left end
  // and the name of the place at its right, sharing the row's baseline
  const titleRow = document.createElement('div');
  titleRow.className = 'titlerow';
  titleRow.appendChild(favMark);
  titleRow.appendChild(title.querySelector('.titlebox'));
  title.appendChild(titleRow);
  fitTitle();                    // the words are in their real box now
  // The count is two pieces — where one stands among them, and how many
  // there are. The first is folded away while one is not walking, so it
  // opens and closes rather than appearing and vanishing. The
  // pieces are built once and only their figures change: a fresh element
  // has nothing to move from, and the fold would never be seen.
  let favParts = null;
  function drawFavs(at) {
    if (!FAVS.size) {
      favMark.innerHTML = '';
      favParts = null;
    } else {
      // The position is one number and moves as one: a slot of animated
      // width holds it whole, and when the number takes one figure more or
      // less the slot opens or closes by exactly one figure — one width
      // transition, and stroke and total ride along on it. The number is
      // set to the right in the slot, so its figures keep their places
      // while the slot moves at its left edge.
      if (!favParts) {
        favMark.innerHTML = '<b>favs</b><span class="count"><span class="pos"><span class="num"></span></span><i class="slash">/</i><em></em></span>';
        favParts = { pos: favMark.querySelector('.pos'), num: favMark.querySelector('.num'), total: favMark.querySelector('em') };
      }
      favParts.total.textContent = FAVS.size;
      const digits = at > 0 ? String(at) : '';
      favParts.num.textContent = digits;
      favParts.pos.style.width = digits.length + 'ch';
    }
    favMark.classList.toggle('walking', at > 0);
    favMark.classList.toggle('some', FAVS.size > 0);
    boxes.forEach(b => b.classList.toggle('fav', FAVS.has(+b.dataset.n)));
  }
  function keepFavs() {
    try { localStorage.setItem('favs', JSON.stringify(favList())); } catch (e) {}
    if (selected >= 0) writeHash(+boxes[selected].dataset.n);
    drawFavs();
  }
  function starPrint() {
    const i = station === 1 ? goIdx : selected >= 0 ? selected : lastMouseIndex;
    const box = boxes[i];
    if (!box) return;
    const n = +box.dataset.n;
    if (FAVS.has(n)) FAVS.delete(n); else FAVS.add(n);
    keepFavs();
  }
  favMark.addEventListener('click', () => { if (FAVS.size) goFav(0); });
  // Walking the starred prints, in the wall's own order: newest first,
  // oldest last — the numbers run the other way, so the walk does too. The
  // mark counts along while one steps.
  const favWalk = () => favList().reverse();
  let favAt = -1;
  function goFavTo(at) {
    const list = favWalk();
    if (!list.length) return;
    favAt = (at + list.length) % list.length;
    const i = boxes.findIndex(b => +b.dataset.n === list[favAt]);
    if (i >= 0) select(i);
    // the number a fav wears counts the way the prints do — the oldest is
    // 1 — while the walk itself still runs the wall's way, newest first
    drawFavs(list.length - favAt);
  }
  function goFav(d) {
    const list = favWalk();
    if (!list.length) return;
    goFavTo(favAt < 0 ? (d > 0 ? 0 : list.length - 1) : favAt + d);
  }
  // the fav wearing number k — 1 is the oldest — lives at the far end of
  // the walk, which runs newest first
  function goFavNumber(k) {
    const list = favWalk();
    if (!list.length) return;
    goFavTo(list.length - Math.max(1, Math.min(k, list.length)));
  }
  // stepping in among them starts at the kept print nearest the one in
  // view, so the walk carries on from where one stands
  function nearestFav() {
    const list = favWalk();
    const box = boxes[selected >= 0 ? selected : goIdx];
    const here = box ? +box.dataset.n : 0;
    if (!here) return 0;
    let best = 0, near = Infinity;
    list.forEach((n, i) => { const d = Math.abs(n - here); if (d < near) { near = d; best = i; } });
    return best;
  }

  // ── The guide: the keys of whatever is in hand ──
  // No panel that covers anything, and no mark on the wall either: a line
  // of key caps at the foot of the wall. It shows itself at the first
  // station — the wall's own, where one arrives — with every group at
  // once, and goes again after five seconds; twice a day is enough, so it
  // keeps a count. The knobs and the map show their own group while the
  // round is new to the visit. The key ? calls it up whenever one likes,
  // and the count does not apply to that.
  // Each group says where it belongs before it says what it does, and
  // every key gets its own cap — two keys are two caps, as on the board.
  const HINTS = {
    print: ['on the wall', [[['\u23ce'], 'next'], [['\u21e7', '\u23ce'], 'back'], [['j', '0\u20139'], 'jump'], [['f'], 'favorite']]],
    knobs: ['at the knobs', [[['\u2191', '\u2193'], 'year'], [['\u2190', '\u2192'], 'print'], [['\u23ce'], 'go']]],
    map: ['on the map', [[['\u2190', '\u2191', '\u2193', '\u2192'], 'towns'], [['\u23ce'], 'visit'], [['\u21e7', '\u23ce'], 'back']]],
    favs: ['at the favs', [[['\u2190', '\u2191', '\u2193', '\u2192'], 'walk'], [['\u23ce'], 'next'], [['j', '0\u20139'], 'jump'], [['f'], 'drop']]],
    keys: ['anywhere', [[['m'], 'map'], [['n'], 'knobs'], [['b'], 'wall']]]
  };
  const hints = document.createElement('div');
  hints.className = 'hints';
  document.body.appendChild(hints);
  // The stations show their keys while the round is new to this visit:
  // after one full turn of Tab the hand knows them.
  let tabsWalked = 0;
  const taught = () => tabsWalked >= 3;
  // Twice a day the wall greets one with the whole guide; the tally lives
  // under the day it belongs to, so it starts over tomorrow.
  const TODAY = () => new Date().toISOString().slice(0, 10);
  function guideLeft() {
    try {
      const [day, n] = (localStorage.getItem('guide') || '').split(':');
      return day === TODAY() ? Math.max(0, 2 - (+n || 0)) : 2;
    } catch (e) { return 0; }
  }
  function spendGuide() {
    try {
      const [day, n] = (localStorage.getItem('guide') || '').split(':');
      localStorage.setItem('guide', TODAY() + ':' + (day === TODAY() ? (+n || 0) + 1 : 1));
    } catch (e) {}
  }
  // the full guide names the favourites only once there are some
  const favGroups = () => FAVS.size
    ? ['print', 'knobs', 'map', 'favs', 'keys']
    : ['print', 'knobs', 'map', 'keys'];
  let hintTimer = 0;
  function showHints(groups) {
    clearTimeout(hintTimer);
    if (!groups.length) { hints.classList.remove('on'); return; }
    hints.innerHTML = groups.map(g => `<span class="hint-group"><i class="where">${HINTS[g][0]}</i>` +
      HINTS[g][1].map(([keys, what]) => `<span class="hint"><span class="caps">${keys.map(k => `<i class="keycap">${k}</i>`).join('')}</span>${what}</span>`).join('') +
      `</span>`).join('');
    // one station speaks in a line; the guide itself sets its four
    // neighbourhoods side by side, each under its own heading
    hints.classList.toggle('full', groups.length > 1);
    hints.classList.add('on');
    hintTimer = setTimeout(() => hints.classList.remove('on'), 5000);   // it says its piece and goes
  }

  mapgo.addEventListener('click', () => setMap(!mapOpen()));
  list.addEventListener('click', (e) => {
    const t = e.target.closest('[data-place]');
    if (t) goToPlace(t.dataset.place);              // the map stays up
  });

  // From the map's Tab station the arrows walk the list and Space or Enter
  // goes to the town under the mark — the same move the click makes.
  let townIdx = -1;
  // leaving a town sets its count back and forgets where one was in it, so
  // coming back starts at its first print again
  function releaseTown(span) {
    if (!span) return;
    span.classList.remove('here');
    const n = span.querySelector('.n');
    if (n) n.textContent = townCount.get(span.dataset.place);
    placeCursor.delete(span.dataset.place);
  }
  function markTown(i) {
    const spans = list.children;
    if (townIdx >= 0 && spans[townIdx]) releaseTown(spans[townIdx]);
    townIdx = spans.length ? (i + spans.length) % spans.length : -1;
    if (townIdx >= 0) spans[townIdx].classList.add('here');
  }
  function clearTown() {
    if (townIdx >= 0) releaseTown(list.children[townIdx]);
    townIdx = -1;
  }
  // the key goes down as the real one does: a couple of pixels along its
  // own diagonal, into the little shadow it stands on
  function pressKey(key) {
    if (!key) return;
    key.classList.remove('down');
    void key.offsetWidth;                 // so a second press starts over
    key.classList.add('down');
    setTimeout(() => key.classList.remove('down'), 150);
  }
  // how many names one column holds — asked of the list itself, since the
  // browser decides the column count from the width it is given
  function townRows() {
    const items = list.children;
    if (!items.length) return 1;
    const left = items[0].getBoundingClientRect().left;
    let n = 0;
    for (const it of items) {
      if (Math.abs(it.getBoundingClientRect().left - left) > 1) break;
      n++;
    }
    return Math.max(1, n);
  }

  const yearDrums = [...goto.querySelectorAll('.goto-year .strip')];
  const gotoImg = goto.querySelector('.goto-img img');
  const gotoN = goto.querySelector('.goto-date b');
  const gotoDate = goto.querySelector('.goto-date span');
  const knobYear = goto.querySelector('.knob-year');
  const knobPrint = goto.querySelector('.knob-print');

  let goIdx = 0;              // the box the knobs point at
  let goTouched = false;      // the image window stays paper until a knob is turned
  let goPending = false;      // a turn happened; the wall follows when the mouse leaves

  function showGoto() {
    const p = photoOfBox(goIdx);
    // four digit drums roll to the year's figures ('–' for an undated one)
    const y = yearOf(p).padStart(4, '–').slice(-4);
    yearDrums.forEach((d, i) => { const ch = y[i]; d.style.setProperty('--d', /[0-9]/.test(ch) ? +ch : 10); });
    // Both angles are functions of the shown print alone, so a print always
    // sits at the same angle however it was reached — scrolled to, deep-
    // linked, typed — and the newest, the start, is at the top. One
    // revolution of the year knob spans the full range of calendar years
    // (an empty year keeps its share of the circle, so a gap costs as much
    // rotation as the years it skips); the print knob turns 3.6° per print,
    // 100 per revolution, older clockwise.
    const yr = +yearOf(p) || +years[0];
    const yr0 = +years[years.length - 1], spanY = +years[0] - yr0 + 1;
    knobYear.style.setProperty('--a', (360 * (+years[0] - yr) / spanY) + 'deg');
    knobPrint.style.setProperty('--a', (goIdx * 3.6) + 'deg');
    if (goTouched) {
      gotoImg.src = p.thumb;
      gotoImg.style.visibility = '';
      gotoN.textContent = p.n;
      gotoDate.textContent = metaOf(p) || 'undated';
    } else {
      gotoImg.style.visibility = 'hidden';
      gotoN.textContent = '—';
      gotoDate.textContent = 'turn a knob';
    }
  }

  function goNow() {
    goPending = false;
    if (mode === 'mouse') { mode = 'kbd'; mouseHasMoved = false; document.body.classList.add('kbd-active'); }
    select(goIdx);
  }
  function armGoto() { goPending = true; }
  goto.addEventListener('mouseleave', () => { if (goPending) goNow(); });

  function turnYear(d) {
    // past either end the years wrap around
    const yi = (years.indexOf(yearOf(photoOfBox(goIdx))) + d + years.length) % years.length;
    goIdx = boxes.findIndex((b, i) => yearOf(photoOfBox(i)) === years[yi]);
    goTouched = true;
    showGoto();
    armGoto();
  }

  function turnPrint(d) {
    // past either end the pile wraps around; 100 prints make one revolution
    goIdx = (goIdx + d + boxes.length) % boxes.length;
    goTouched = true;
    showGoto();
    armGoto();
  }

  // The wheel over the unit reads the same two axes the arrows do: turning
  // it up and down is the year, sideways is the print — whichever knob the
  // pointer happens to be on. One notch of a mouse wheel (a delta of 50 or
  // more, or a line/page delta) is one step; a trackpad sends many small
  // deltas, which accumulate to steps, each axis for itself.
  function knobWheel(knob) {
    const acc = { x: 0, y: 0 };
    knob.addEventListener('wheel', (e) => {
      e.preventDefault();
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const delta = sideways ? e.deltaX : e.deltaY;
      const turn = sideways ? turnPrint : turnYear;
      const axis = sideways ? 'x' : 'y';
      if (e.deltaMode !== 0 || Math.abs(delta) >= 50) { acc[axis] = 0; turn(Math.sign(delta)); return; }
      acc[axis] += delta;
      while (acc[axis] >= 24) { acc[axis] -= 24; turn(1); }
      while (acc[axis] <= -24) { acc[axis] += 24; turn(-1); }
    }, { passive: false });
  }
  knobWheel(knobYear);
  knobWheel(knobPrint);

  // Dragging a knob turns it too: press and pull up or down, ~14px per
  // step, the pointer captured so the pull may leave the knob. A real drag
  // swallows the release's click, so it cannot commit by accident.
  function knobDrag(knob, turn) {
    let dragging = false, acc = 0, lastY = 0, moved = 0;
    knob.addEventListener('pointerdown', (e) => {
      dragging = true; moved = 0; acc = 0; lastY = e.clientY;
      knob.setPointerCapture(e.pointerId);
    });
    knob.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = e.clientY - lastY;
      lastY = e.clientY;
      moved += Math.abs(dy);
      acc += dy;
      while (acc >= 14) { acc -= 14; turn(1); }
      while (acc <= -14) { acc += 14; turn(-1); }
    });
    knob.addEventListener('pointerup', () => { dragging = false; });
    knob.addEventListener('click', (e) => { if (moved > 5) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }
  knobDrag(knobYear, turnYear);
  knobDrag(knobPrint, turnPrint);

  // Tab walks three stations: the wall's lit print, the go-to knobs, the
  // map — full circle. The two knobs share one station and the arrows tell
  // them apart: up and down turn the year, left and right the print, the
  // way the two axes lie on the unit. Enter commits the ride; the map
  // unfolds while it holds the station.
  // The wall's own material and the print knob each had a station of their
  // own; both are out of the round now (the lines marked "station 4" and
  // the old station 2 below), while the key b still switches plaster and
  // concrete as it always did.
  let station = 0;            // 0 print, 1 the knobs, 2 the map, 3 the favs
  // the favourites join the round only once there are some
  const stops = () => (FAVS.size ? 4 : 3);
  function applyStation() {
    knobYear.classList.toggle('kfocus', station === 1);
    knobPrint.classList.toggle('kfocus', station === 1);
    mapgo.classList.toggle('kfocus', station === 2);
    favMark.classList.toggle('kfocus', station === 3);
    // arriving among them lights the kept print nearest the one in view;
    // leaving lets go
    if (station === 3 && favAt < 0) goFavTo(nearestFav());
    if (station !== 3 && favAt >= 0) { favAt = -1; drawFavs(); }   // done walking
    if (station !== 2) clearTown();
    goto.classList.toggle('kbd-open', station === 1);
    // document.documentElement.classList.toggle('bg-focus', station === 4);   // station 4: the wall
    if (station === 1) goto.classList.remove('quiet');
    else goto.classList.add('quiet');
    // the wall's own station shows the whole guide — twice a day, no more;
    // the knobs and the map show their group while the round is new
    if (station === 0) {
      if (guideLeft() > 0) { showHints(favGroups()); spendGuide(); }
      else showHints([]);
    } else if (station === 3) {
      showHints(['favs']);                    // its own stop always says its keys
    } else {
      showHints(taught() ? [] : station === 1 ? ['knobs'] : station === 2 ? ['map'] : []);
    }
  }
  // clicking the print knob or the image commits at once, without leaving
  goto.querySelector('.goto-img').addEventListener('click', () => { if (goTouched) goNow(); });
  knobPrint.addEventListener('click', () => { if (goTouched) goNow(); });

  // The windows show the row on screen — the chosen print if it is in that
  // row, else the row's first
  function syncGoto(top) {
    if (boxes[goIdx] && boxes[goIdx].closest('section') === top) return;
    goIdx = boxes.indexOf(top.querySelector('.awbox'));
    goPending = false;
    showGoto();
  }

  // The windows follow the wall when the user moves it — but hold still
  // while the wall glides to a print they chose. A moment after any
  // scrolling has come to rest, the row on screen lights up as if selected
  // from the keyboard (with the print's own slow fade-in)
  // Sync the windows to a row and light its first print (unless the
  // selected print already lives in that row)
  function lightRow(top) {
    syncGoto(top);
    const i = boxes.indexOf(top.querySelector('.awbox'));
    if (mode === 'mouse') { mode = 'kbd'; mouseHasMoved = false; document.body.classList.add('kbd-active'); }
    if (selected !== i && !(selected >= 0 && boxes[selected].closest('section') === top)) light(i);
  }

  // The motion has arrived: hover may light prints again
  function settle(target) {
    gliding = false;
    settledNear = true;
    document.body.classList.remove('moving');
    const top = target || sections.find(s => s.getBoundingClientRect().right > 0);
    if (top) lightRow(top);
  }

  let scrollTick = 0, scrollEndTimer = 0;
  main.addEventListener('scroll', () => {
    if (!settledNear) document.body.classList.add('moving');   // nothing undims while the wall moves
    if (gliding && Math.abs(main.scrollLeft - glideTarget) < 2) { gliding = false; clearTimeout(glideTimer); }
    clearTimeout(scrollEndTimer);
    // nothing undims before the wall has come to rest: the step's target
    // only marks the arrival, the light comes from the rest-settle below
    if (approachLeft >= 0 && Math.abs(main.scrollLeft - approachLeft) < 2) approachLeft = -1;
    scrollEndTimer = setTimeout(() => {
      // a pause on the way is not the end: while a step or glide still has
      // a target, only the fully-inside check may light anything
      if (gliding || approachLeft >= 0) return;
      settle();
    }, 300);
    if (gliding || scrollTick) return;
    scrollTick = requestAnimationFrame(() => {
      scrollTick = 0;
      const top = sections.find(s => s.getBoundingClientRect().right > 0);
      if (top) syncGoto(top);
    });
  }, { passive: true });
  showGoto();

  drawFavs();                 // whatever the address and the store brought along

  // arriving at the wall is arriving at the first station: the guide
  // greets whoever has not had it twice today
  if (guideLeft() > 0) { showHints(favGroups()); spendGuide(); }

  // a deep link opens on its print, instantly and lit
  const startN = targetN();
  if (startN !== null) {
    goIdx = PHOTOS.length - startN;
    goTouched = true;
    main.scrollTo({ left: boxes[goIdx].closest('section').offsetLeft, behavior: 'instant' });
    if (mode === 'mouse') { mode = 'kbd'; document.body.classList.add('kbd-active'); }
    light(goIdx);
    showGoto();
  }


  window.addEventListener('hashchange', () => {
    const n = targetN();
    if (n === null) return;
    goIdx = PHOTOS.length - n;
    goTouched = true;
    showGoto();
    goNow();
  });

  // j asks for a number: the digits that follow name a print — or, at the
  // favs, a fav — and Enter jumps. On the wall digits alone do the same
  // (the date window shows them); at the favs the number takes shape in
  // the mark's own count, which is where it will land.
  let jump = null;             // null, 'print' or 'favs'
  let favTyped = '', favTypedTimer = 0;
  // The number is typed into a real input: after j it takes the focus, so
  // the digits are the field's and never the browser's. The field stands in
  // the title's own row, between the favs and the name of the place, so it
  // shares that row's baseline outright; its right edge is the left print's
  // right edge (the row's column width, from the same variables the prints
  // use). It looks like nothing but the figures, and is there only while
  // one is typing.
  const jumpBox = document.createElement('div');
  jumpBox.className = 'jumpbox';
  // the key that opened it stands before the figures, as a cap of the
  // guide's kind; the cursor blinks in the field beside it
  jumpBox.innerHTML = '<i class="keycap" aria-hidden="true">j</i><input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" spellcheck="false" aria-label="jump to number">';
  const jumpNum = jumpBox.querySelector('input');
  titleRow.insertBefore(jumpBox, titleRow.querySelector('.titlebox'));
  function showJump(what, digits) {
    jumpNum.value = digits;
    jumpBox.classList.toggle('on', !!what);
    if (what) {
      jumpNum.focus();
      jumpNum.setSelectionRange(digits.length, digits.length);
    } else if (document.activeElement === jumpNum) {
      jumpNum.blur();
    }
  }
  function endJump() { jump = null; typed = ''; favTyped = ''; showJump(null, ''); }
  // what is typed into the field is what the jump reads — the key handler
  // below only ever sees j, Enter and Escape from here
  jumpNum.addEventListener('input', () => {
    const digits = jumpNum.value.replace(/[^0-9]/g, '').slice(-4);
    jumpNum.value = digits;
    clearTimeout(typedTimer); typedTimer = setTimeout(endJump, 4000);
    if (jump === 'favs') {
      favTyped = digits;
      const k = parseInt(digits, 10);
      if (k >= 1 && k <= FAVS.size) drawFavs(k);
    } else {
      typed = digits;
      const n = parseInt(digits, 10);
      if (n >= 1 && n <= PHOTOS.length) { goIdx = PHOTOS.length - n; goTouched = true; showGoto(); }
    }
  });
  jumpNum.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault(); e.stopPropagation();
      const k = parseInt(jumpNum.value, 10), what = jump;
      endJump();
      if (!(k >= 1)) return;
      if (what === 'favs') goFavNumber(k); else if (k <= PHOTOS.length) { goIdx = PHOTOS.length - k; goTouched = true; showGoto(); goNow(); }
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation(); endJump();
    } else if (!/^[0-9]$|^Backspace$|^Delete$|^Arrow/.test(e.key)) {
      e.preventDefault();               // the field takes figures only
    } else {
      e.stopPropagation();              // and keeps them from the wall
    }
  });
  function typeFavDigit(ch) {
    // a digit at the favs without j: open the field with it
    jump = 'favs';
    showJump('fav', ch);
    jumpNum.dispatchEvent(new Event('input'));
  }

  // digits type a number into the date window; Enter goes at once
  let typed = '', typedTimer = 0;
  function typeDigit(ch) {
    clearTimeout(typedTimer);
    typed = (typed + ch).slice(-4);
    typedTimer = setTimeout(endJump, 2500);
    if (jump === 'print') showJump('print', typed);
    const n = parseInt(typed, 10);
    if (n < 1 || n > PHOTOS.length) return;
    goIdx = PHOTOS.length - n;
    goTouched = true;
    showGoto();
    armGoto();
  }

  document.addEventListener('keydown', (e) => {
    cursor.style.opacity = '0';
    if (station === 0) goto.classList.add('quiet');   // keyboard in use: the knobs stay dim even under the mouse

    if (e.key === 'Escape') {
      endJump();
      station = 0;
      applyStation();
      setMap(false);
      if (selected >= 0) boxes[selected].classList.remove('kbd-focus');
      playVideo(null);
      selected = -1;
      document.body.classList.remove('kbd-active');
      mode = 'mouse';
      mouseHasMoved = false;
      return;
    }

    // three toggles: b the background (the wall's material), n the
    // navigation (the knob unit), m the map
    if (e.key === 'b' || e.key === 'B') { toggleWall(); return; }
    if (e.key === 'n' || e.key === 'N') { toggleNav(); return; }
    // the guide on demand, whatever station one stands on and however
    // often one asks
    if (e.key === '?') { showHints(favGroups()); return; }

    // f keeps the lit print, or lets it go again
    if (e.key === 'f' || e.key === 'F') { starPrint(); return; }

    if (e.key === 'm' || e.key === 'M') {
      if (mode === 'mouse') { mode = 'kbd'; mouseHasMoved = false; document.body.classList.add('kbd-active'); }
      station = station === 2 ? 0 : 2;
      applyStation();
      setMap(station === 2);
      return;
    }

    if (e.key === 'j' || e.key === 'J') {
      e.preventDefault();
      jump = station === 3 ? 'favs' : 'print';
      typed = ''; favTyped = '';
      showJump(jump === 'favs' ? 'fav' : 'print', '');
      clearTimeout(typedTimer); typedTimer = setTimeout(endJump, 4000);
      if (mode === 'mouse') { mode = 'kbd'; mouseHasMoved = false; document.body.classList.add('kbd-active'); }
      return;
    }

    if (/^[0-9]$/.test(e.key)) {
      if (jump === 'favs' || (station === 3 && jump !== 'print')) typeFavDigit(e.key);
      else typeDigit(e.key);
      return;
    }

    if (e.key === 'PageDown') { e.preventDefault(); stepRow(e.shiftKey ? -1 : 1); return; }
    if (e.key === 'PageUp') { e.preventDefault(); stepRow(-1); return; }
    // Space is a second Enter (it does not page)
    const enter = e.key === 'Enter' || e.key === ' ';

    if (enter && favTyped) {
      e.preventDefault();
      const k = parseInt(favTyped, 10);
      endJump();
      if (k >= 1) goFavNumber(k);
      return;
    }

    if (enter && typed) {
      e.preventDefault();
      endJump();
      goNow();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      if (mode === 'mouse') { mode = 'kbd'; mouseHasMoved = false; document.body.classList.add('kbd-active'); }
      tabsWalked++;
      station = (station + (e.shiftKey ? stops() - 1 : 1)) % stops();
      applyStation();
      setMap(station === 2);
      if (station === 0 && selected < 0) {
        const top = sections.find(s => s.getBoundingClientRect().right > 0);
        if (top) lightRow(top);
      }
      return;
    }

    if (enter && station === 1) {
      e.preventDefault();
      station = 0;
      applyStation();
      goNow();
      return;
    }

    // station 4: the wall
    // if (enter && station === 4) { e.preventDefault(); toggleWall(); return; }

    // standing at the favs, every step stays among them
    if (enter && station === 3) {
      e.preventDefault();
      goFav(e.shiftKey ? -1 : 1);
      return;
    }

    if (enter && station === 2) {
      e.preventDefault();
      // The plan is already up — the station holds it. Enter and Space go
      // to the town under the mark, or take hold of the first one.
      if (townIdx < 0) { markTown(0); return; }
      const span = list.children[townIdx];
      const at = goToPlace(span.dataset.place, e.shiftKey ? -1 : 1);
      if (at) span.querySelector('.n').textContent = at;
      pressKey(span.querySelector('.go'));
      return;
    }

    if (enter) {
      e.preventDefault();
      if (mode === 'mouse') {
        mode = 'kbd';
        mouseHasMoved = false;
        document.body.classList.add('kbd-active');
      }
      const dir = e.shiftKey ? -1 : 1;
      const next = selected < 0
        ? (dir === 1 ? 0 : boxes.length - 1)
        : (selected + dir + boxes.length) % boxes.length;
      select(next);
      return;
    }

    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();

    // if (station === 4) { toggleWall(); return; }   // station 4: the wall

    if (station === 3) {
      goFav(e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1);
      return;
    }

    if (station === 2) {
      if (!document.documentElement.classList.contains('map-on')) return;
      // up and down walk the column, left and right change column — the
      // list is read in columns, so the arrows follow the reading
      const rows = townRows();
      const d = (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1
        : e.key === 'ArrowRight' ? rows : -rows);
      markTown(townIdx < 0 ? (d > 0 ? 0 : -1) : townIdx + d);
      return;
    }

    if (station === 1) {
      // the axes of the unit: the year knob answers to up and down, the
      // print knob to left and right — down and right go back in time
      const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
      const d = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
      (vertical ? turnYear : turnPrint)(d);
      return;
    }

    if (mode === 'mouse') {
      mode = 'kbd';
      mouseHasMoved = false;
      document.body.classList.add('kbd-active');
      selected = lastMouseIndex;
    }

    if (e.key === 'ArrowDown') {
      if (selected + PER_ROW < boxes.length) select(selected + PER_ROW);
    } else if (e.key === 'ArrowUp') {
      if (selected - PER_ROW >= 0) select(selected - PER_ROW);
    } else if (e.key === 'ArrowRight') select(selected + 1);
    else if (e.key === 'ArrowLeft') select(selected - 1);
  });
}
}
