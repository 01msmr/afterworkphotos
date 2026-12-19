<?php
// The one place that knows which photographs belong to a day.
//
// Included by api/around.php (the API), trmnl/photo.php (the panel's address,
// kept as it was) and trmnl/pool.php (the pool's command line). It prints
// nothing and sets nothing but the timezone.
//
// Two rules live here, because there are two questions:
//
//   widen()   the frame's pool — the last 30 days plus the same day in any
//             year, give or take a day, widened a day at a time until four
//             qualify. Short and tight, for a panel that shows a new one each
//             quarter hour.
//   around()  the first non-empty of: this week last year, this week in any
//             year, this month last year, this month in any year, anything.
//             Wide and narrowest-first, for a widget that shows one at a time.
//
// PHP rather than Python: the host's scheduled tasks run in a chroot holding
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
const WEEK = 3;           // "this week": this many days either side of the day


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


// ---- the frame's pool ------------------------------------------------------

// The photographs in range on $day, newest first.
function poolFor(array $taken, string $day, int $window): array
{
    $dayNum = dayNum($day);
    $md = [];
    for ($k = -$window; $k <= $window; $k++) {
        $md[gmdate('m-d', ($dayNum + $k) * 86400)] = true;
    }

    $picked = [];
    foreach ($taken as [$d, $p]) {
        $back = $dayNum - dayNum($d);
        if ($back >= 0 && $back <= RECENT_DAYS) {
            $picked[$p['n']] = $p;
        } elseif (isset($md[substr($d, 5)])) {
            $picked[$p['n']] = $p;
        }
    }
    krsort($picked, SORT_NUMERIC);
    return array_values($picked);
}


// Grow the window until the pool holds WANT, or WINDOW_MAX gives up.
function widen(array $taken, string $day): array
{
    $got = [];
    for ($w = WINDOW; $w <= WINDOW_MAX; $w++) {
        $got = poolFor($taken, $day, $w);
        if (count($got) >= WANT) {
            break;
        }
    }
    return [$got, min($w, WINDOW_MAX)];
}


// ---- around a day ----------------------------------------------------------

// Days around the calendar between two dates, years ignored. Counted on a leap
// year so 29 February has a place, and round the turn so late December reaches
// early January.
function apart(string $a, string $b): int
{
    $doy = fn(string $d) => (int) gmdate('z', strtotime('2000-' . substr($d, 5) . ' 12:00:00 UTC'));
    $x = abs($doy($a) - $doy($b));
    return min($x, 366 - $x);
}


// The first non-empty pool, narrowest first: [photos newest first, tier].
// Videos are left out: their jpg is a still of the film.
function around(array $taken, string $day): array
{
    $year = (int) substr($day, 0, 4);
    $month = substr($day, 5, 2);
    $last = fn(string $d) => (int) substr($d, 0, 4) === $year - 1;
    $week = fn(string $d) => apart($d, $day) <= WEEK;
    $mon = fn(string $d) => substr($d, 5, 2) === $month;
    $tiers = [
        'week-last-year' => fn($d) => $last($d) && $week($d),
        'week' => $week,
        'month-last-year' => fn($d) => $last($d) && $mon($d),
        'month' => $mon,
        'any' => fn($d) => true,
    ];
    foreach ($tiers as $name => $keep) {
        $got = [];
        foreach ($taken as [$d, $p]) {
            if (empty($p['video']) && $keep($d)) {
                $got[$p['n']] = $p;
            }
        }
        if ($got) {
            krsort($got, SORT_NUMERIC);
            return [array_values($got), $name];
        }
    }
    return [[], 'none'];
}


// One of them, the same one for everybody for as long as $seed stands.
function choose(array $list, int $seed): array
{
    return $list[(($seed * 2654435761) & 0xFFFFFFFF) % count($list)];
}


// ---- the frame's draw ------------------------------------------------------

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
// widen() makes, over photographs whose file is there.
function frame(array $taken, string $day, string $img, string $bag): array
{
    [$pool, $w] = widen($taken, $day);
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
