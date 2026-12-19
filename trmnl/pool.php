<?php
// The TRMNL pool, on the command line: lay it down as symlinks, or check it.
//
// The rule — the last 30 days plus the same day in any year, give or take a
// day, widened a day at a time until four qualify — is api/rule.php's, shared
// with api/around.php and trmnl/photo.php. Since 2026-12-19 photo.php asks the
// rule live and no longer reads the directories laid here, so the scheduled
// task is not needed for the panel; what stays is --selftest, which checks both
// rules over a year, and the links, which show a day's pool as a folder
// (img/trmnl/YYYY-MM-DD/, gitignored, pointing at the plain 1200 px files).
//
//   php trmnl/pool.php --days 40
//   php trmnl/pool.php --days 7 --date 2026-07-01 --pool /tmp/try
//   php trmnl/pool.php --selftest

// it lives in the webroot, so make sure the web cannot set it running
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("cli only\n");
}

const DAYS = 40;          // how far ahead to lay pools down
const KEEP_BACK = 3;      // and how many past days to leave standing

require dirname(__DIR__) . '/api/rule.php';

$ROOT = dirname(__DIR__);
$PHOTOS = $ROOT . '/photos.json';
$IMG = $ROOT . '/img';
$POOL = $IMG . '/trmnl';


// Every entry a symlink — the guard before anything is removed.
function linksOnly(string $dir): void
{
    foreach (array_diff(scandir($dir), ['.', '..']) as $e) {
        if (!is_link($dir . '/' . $e)) {
            fwrite(STDERR, "$dir/$e is not a symlink — refusing to touch $dir\n");
            exit(1);
        }
    }
}


// Where $target lies as seen from the directory $from. Both absolute.
function relpath(string $target, string $from): string
{
    $t = explode('/', trim($target, '/'));
    $f = explode('/', trim($from, '/'));
    while ($t && $f && $t[0] === $f[0]) {
        array_shift($t);
        array_shift($f);
    }
    return rtrim(str_repeat('../', count($f)) . implode('/', $t), '/');
}


// Replace the day's links with one per photograph.
function relink(string $dir, array $photos, string $img): void
{
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    linksOnly($dir);
    foreach (array_diff(scandir($dir), ['.', '..']) as $e) {
        unlink($dir . '/' . $e);
    }
    $up = relpath(realpath($img), realpath($dir));
    foreach ($photos as $p) {
        $name = basename($p['file']);
        if (!file_exists($img . '/' . $name)) {
            fwrite(STDERR, "  " . basename($dir) . ": skipped {$p['n']}, $name is missing\n");
            continue;
        }
        symlink($up . '/' . $name, $dir . '/' . $name);
    }
}


// Drop the day directories now behind us.
function prune(string $root, string $before): int
{
    $gone = 0;
    foreach (glob($root . '/20??-??-??', GLOB_ONLYDIR) ?: [] as $d) {
        if (dayNum(basename($d)) < dayNum($before)) {
            linksOnly($d);
            array_map('unlink', glob($d . '/*') ?: []);
            rmdir($d);
            $gone++;
        }
    }
    return $gone;
}


// The rule's promises, over a year: never short, never empty, never stuck.
function selftest(array $taken): int
{
    $first = dayNum(date('Y') . '-01-01');
    $sizes = [];
    $windows = [];
    for ($i = 0; $i < 365; $i++) {
        $day = gmdate('Y-m-d', ($first + $i) * 86400);
        [$got, $w] = widen($taken, $day, true);
        if (count($got) < WANT) {
            fwrite(STDERR, "$day: only " . count($got) . " photos at window $w\n");
            return 1;
        }
        $sizes[] = count($got);
        $windows[] = $w;
    }
    sort($sizes);
    $atWindow = count(array_keys($windows, WINDOW, true));
    printf("365 days checked: pool %d-%d, median %d\n", min($sizes), max($sizes), $sizes[182]);
    printf("window stayed at %d on %d days, worst %d\n", WINDOW, $atWindow, max($windows));

    // the widget's setting: never short either, and how often last year answers
    $mine = 0;
    $wide = [];
    for ($i = 0; $i < 365; $i++) {
        $day = gmdate('Y-m-d', ($first + $i) * 86400);
        [$got, $w] = widen($taken, $day, false);
        if (count($got) < WANT) {
            fwrite(STDERR, "$day: widget pool only " . count($got) . " photos at window $w\n");
            return 1;
        }
        $mine += lastYear($got, $day)[1] ? 1 : 0;
        $wide[] = $w;
    }
    printf("widget: window stayed at %d on %d days, worst %d; last year answers on %d days\n",
        WINDOW, count(array_keys($wide, WINDOW, true)), max($wide), $mine);
    return 0;
}


// ---- command line ----------------------------------------------------------

$opts = getopt('', ['days:', 'date:', 'pool:', 'selftest']);
$taken = load($PHOTOS);

if (isset($opts['selftest'])) {
    exit(selftest($taken));
}

$days = isset($opts['days']) ? (int) $opts['days'] : DAYS;
$start = $opts['date'] ?? date('Y-m-d');
$pool = $opts['pool'] ?? $POOL;

if (!is_dir($pool)) {
    mkdir($pool, 0755, true);
}

$startNum = dayNum($start);
$total = 0;
for ($i = 0; $i < $days; $i++) {
    $day = gmdate('Y-m-d', ($startNum + $i) * 86400);
    [$photos, $w] = widen($taken, $day, true);
    relink($pool . '/' . $day, $photos, $IMG);
    $total += count($photos);
    if ($i < 3) {
        $ns = array_map(fn($p) => $p['n'], array_slice($photos, 0, 6));
        printf("  %s  ±%d  %2d photos  %s\n", $day, $w, count($photos), implode(', ', $ns));
    }
}
$dropped = prune($pool, gmdate('Y-m-d', ($startNum - KEEP_BACK) * 86400));
printf("%s: %d days laid down, %d links, %d old days dropped\n", $pool, $days, $total, $dropped);
