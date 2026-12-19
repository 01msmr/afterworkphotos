<?php
// The one place that knows which photographs belong to a day.
//
// Included by api/around.php (the API), trmnl/photo.php (the panel's address,
// kept as it was) and api/selftest.php (the check). It prints
// nothing and sets nothing but the timezone.
//
// One rule lives here, in two settings, and two ways of drawing from it.
//
// widen() — the photographs around a day: the same day in any year, give or take
// a day, widened a day at a time until four qualify (never past 30 days: about a
// month). The collection is thin in recent years and the plain rule runs empty
// on 77 days of the year. The two settings:
//
//   frame   the TRMNL panel: the last 30 days count too, videos' stills as well;
//           drawn from a shuffled bag, a new picture each ask
//   widget  (the API's default) neither the last 30 days nor videos; if the
//           pool holds any from last year, it is those alone (lastYear()); the
//           same one for everybody until the hour turns
//
// PHP rather than Python: the host has no shell and its scheduled tasks run in a chroot holding
// /bin and /usr/bin only, and there is no Python in it.

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    http_response_code(403);
    exit("include only\n");
}

// The clock the panel's task has always run on; "today" is Berlin's.
date_default_timezone_set('Europe/Berlin');

const SITE = 'https://afterworkphotos.com/';
const RECENT_DAYS = 30;   // how far back "lately" reaches
const WINDOW = 1;         // the same day in any year, give or take this many
const WANT = 4;           // widen the window until at least this many qualify
const WINDOW_MAX = 30;    // and no further


// A date as a whole number of days, fixed at noon UTC so daylight saving and
// the host's timezone cannot shift it across a boundary.
function dayNum(string $ymd): int
{
    return intdiv(strtotime($ymd . ' 12:00:00 UTC'), 86400);
}


// [[YYYY-MM-DD, photo], …] in photos.json's order.
function load(string $path): array
{
    $json = json_decode(file_get_contents($path), true);
    $out = [];
    foreach ($json['photos'] as $p) {
        $out[] = [substr($p['taken'], 0, 10), $p];
    }
    return $out;
}


// ---- around a day ----------------------------------------------------------

// The photographs in range on $day, newest first. $frame says which setting.
function poolFor(array $taken, string $day, int $window, bool $frame): array
{
    $dayNum = dayNum($day);
    $md = [];
    for ($k = -$window; $k <= $window; $k++) {
        $md[gmdate('m-d', ($dayNum + $k) * 86400)] = true;
    }

    $picked = [];
    foreach ($taken as [$d, $p]) {
        if (!$frame && !empty($p['video'])) {
            continue;   // a video's jpg is a still of the film
        }
        $back = $dayNum - dayNum($d);
        if ($frame && $back >= 0 && $back <= RECENT_DAYS) {
            $picked[$p['n']] = $p;
        } elseif (isset($md[substr($d, 5)])) {
            $picked[$p['n']] = $p;
        }
    }
    krsort($picked, SORT_NUMERIC);
    return array_values($picked);
}


// Grow the window until the pool holds WANT, or WINDOW_MAX gives up.
function widen(array $taken, string $day, bool $frame): array
{
    $got = [];
    for ($w = WINDOW; $w <= WINDOW_MAX; $w++) {
        $got = poolFor($taken, $day, $w, $frame);
        if (count($got) >= WANT) {
            break;
        }
    }
    return [$got, min($w, WINDOW_MAX)];
}


// From last year alone, if the pool holds any from last year: [pool, whether].
function lastYear(array $pool, string $day): array
{
    $year = (int) substr($day, 0, 4) - 1;
    $mine = array_values(array_filter($pool, fn($p) => (int) substr($p['taken'], 0, 4) === $year));
    return $mine ? [$mine, true] : [$pool, false];
}


// The pick's seed: the hour, so a widget refreshing twice in an hour shows the
// same one; a date asked for fixes it for the day.
function widgetSeed(bool $dateGiven, string $day): int
{
    return $dateGiven ? dayNum($day) : intdiv(time(), 3600);
}


// The photograph the widget shows on $day, for everybody until $seed turns (the
// hour): [photo or null, window, from last year, pool size]. Asked by around.php
// and by tap.php, so the two cannot disagree.
function widgetPhoto(array $taken, string $day, int $seed): array
{
    [$pool, $w] = widen($taken, $day, false);
    [$pool, $mine] = lastYear($pool, $day);
    return [$pool ? choose($pool, $seed) : null, $w, $mine, count($pool)];
}


// One of them, the same one for everybody for as long as $seed stands.
function choose(array $list, int $seed): array
{
    return $list[(($seed * 2654435761) & 0xFFFFFFFF) % count($list)];
}


// ---- drawing ------------------------------------------------------

// A shuffled bag, not a coin toss. A pool holds four or five pictures, so a
// fair choice would land on the one already showing about a fifth of the time,
// and a repeat on e-paper reads as a failed refresh. Every picture is shown
// once before any is shown again, in a fresh order each pass, and a pass never
// opens on the picture the last one ended on. What is left lives in $path; a
// changed pool opens a new bag, and if the file cannot be written the draw is
// a plain random pick.
function draw(array $names, string $path): string
{
    $dir = dirname($path);
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    $fh = @fopen($path, 'c+');
    if (!$fh) {
        return $names[random_int(0, count($names) - 1)];
    }
    flock($fh, LOCK_EX);

    $bag = json_decode(stream_get_contents($fh), true);
    $bag = is_array($bag) ? $bag : [];
    $key = implode(',', $names);          // a changed pool opens a new bag
    $last = $bag['last'] ?? null;

    if (($bag['key'] ?? null) !== $key || empty($bag['left'])) {
        $left = $names;
        shuffle($left);
        if (count($left) > 1 && $left[0] === $last) {
            $left[] = array_shift($left);
        }
        $bag = ['key' => $key, 'left' => $left];
    }

    $pick = array_shift($bag['left']);
    $bag['last'] = $pick;

    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($bag));
    flock($fh, LOCK_UN);
    fclose($fh);
    return $pick;
}


// The frame's photograph for $day: [photo, window] — drawn out of the pool
// widen() makes for the frame, over photographs whose file is there.
function frame(array $taken, string $day, string $img, string $bag): array
{
    [$pool, $w] = widen($taken, $day, true);
    $byName = [];
    foreach ($pool as $p) {
        $name = basename($p['file']);
        if (is_file($img . '/' . $name)) {
            $byName[$name] = $p;
        }
    }
    if (!$byName) {
        return [null, $w];
    }
    $names = array_keys($byName);
    sort($names);
    return [$byName[draw($names, $bag)], $w];
}


// ---- what a client is told -------------------------------------------------

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
    'August', 'September', 'Oktober', 'November', 'Dezember'];

function dateDe(string $ymd): string
{
    return (int) substr($ymd, 8, 2) . '. ' . MONTHS[(int) substr($ymd, 5, 2) - 1] . ' ' . substr($ymd, 0, 4);
}


// A photograph as the deck names it: "afterworkphoto 217", the words, the
// place, the date taken, and where the picture is. Whichever is missing is
// empty, as on the site.
function record(array $p): array
{
    $day = substr($p['taken'] ?? '', 0, 10);
    return [
        'n' => $p['n'],
        'id' => $p['id'],
        'title' => 'afterwork' . (!empty($p['video']) ? 'video' : 'photo') . ' ' . $p['n'],
        'desc' => (string) ($p['desc'] ?? ''),
        'desc_de' => (string) ($p['desc_de'] ?? ''),
        'place' => (string) ($p['place'] ?? ''),
        'taken' => $day,
        'date_de' => $day === '' ? '' : dateDe($day),
        'image' => SITE . $p['file'],   // 1200 px square
        'thumb' => SITE . ($p['thumb'] ?? $p['file']),   // 200 px
        'link' => SITE . '#' . $p['n'],
    ];
}


// photos.json's photograph by file name, or null.
function byName(string $name, string $index): ?array
{
    $id = preg_replace('/\.jpe?g$/', '', $name);
    $data = json_decode((string) @file_get_contents($index), true);
    foreach ($data['photos'] ?? [] as $p) {
        if (($p['id'] ?? null) === $id) {
            return $p;
        }
    }
    return null;
}


// The photograph's own bytes. The webserver never follows a symlink and a 302
// is not followed by TRMNL's image fetcher, so PHP reads the file and writes it.
function sendPhoto(string $file, string $name): void
{
    header('Content-Type: image/jpeg');
    header('Content-Length: ' . filesize($file));
    header('X-Awp-Photo: ' . $name);   // a HEAD says which one without pulling it
    readfile($file);
}
