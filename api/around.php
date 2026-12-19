<?php
// A photograph for a day — the one place a client asks which.
//
//   around.php                       one photograph around today, as JSON
//   around.php?date=2026-12-19       … around that day (for trying the rule)
//   around.php?format=image          the photograph's bytes, 1200 px square
//   around.php?format=open           a redirect to the site at that photograph —
//                                    the address that always opens the one the
//                                    widget is showing
//   around.php?scope=frame           the TRMNL panel's draw (a shuffled bag,
//                                    so each ask is a new picture)
//
// The JSON:
//   { "date": "2026-12-19", "scope": "auto", "window": 1, "last_year": false, "pool": 6,
//     "photo": { "n": 217, "title": "afterworkphoto 217", "desc": "…",
//                "desc_de": "…", "place": "…", "taken": "2022-12-21",
//                "date_de": "21. Dezember 2022", "image": "…", "thumb": "…",
//                "link": "…#217" } }
//
// "auto" is the widget's: the same day in any year give or take "window" days,
// from last year alone where the pool holds any, and the same photograph for
// everyone until the hour turns (or all day, given a date). "frame" is the
// panel's. The rules are in rule.php. Documented in docs/api.md.

require __DIR__ . '/rule.php';

$ROOT = dirname(__DIR__);
$IMG = $ROOT . '/img';

header('Cache-Control: no-store, no-cache, must-revalidate');
header('Access-Control-Allow-Origin: *');   // every photograph is public

function fail(int $code, string $why): void
{
    http_response_code($code);
    header('Content-Type: application/json');
    echo json_encode(['error' => $why]), "\n";
    exit;
}

$day = (string) ($_GET['date'] ?? date('Y-m-d'));
if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $day, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
    fail(400, 'date must be YYYY-MM-DD');
}
$scope = (string) ($_GET['scope'] ?? 'auto');
$format = (string) ($_GET['format'] ?? 'json');
if (!in_array($scope, ['auto', 'frame'], true) || !in_array($format, ['json', 'image', 'open'], true)) {
    fail(400, 'scope is auto or frame, format is json, image or open');
}

$taken = load($ROOT . '/photos.json');

if ($scope === 'frame') {
    [$photo, $w] = frame($taken, $day, $IMG, $IMG . '/trmnl/.bag.json');
    $count = count(widen($taken, $day, true)[0]);
    $mine = false;
} else {
    [$pool, $w] = widen($taken, $day, false);
    [$pool, $mine] = lastYear($pool, $day);
    $count = count($pool);
    // the hour, so a widget refreshing twice in an hour shows the same one;
    // a date asked for fixes it for the day
    $seed = isset($_GET['date']) ? dayNum($day) : intdiv(time(), 3600);
    $photo = $pool ? choose($pool, $seed) : null;
}
if (!$photo || !is_file($ROOT . '/' . $photo['file'])) {
    fail(503, 'no photograph');
}

if ($format === 'open') {
    header('Location: ' . record($photo)['link'], true, 302);
    exit;
}

if ($format === 'image') {
    sendPhoto($ROOT . '/' . $photo['file'], basename($photo['file']));
    exit;
}

header('Content-Type: application/json; charset=utf-8');
echo json_encode(
    ['date' => $day, 'scope' => $scope, 'window' => $w, 'last_year' => $mine, 'pool' => $count, 'photo' => record($photo)],
    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT
), "\n";
