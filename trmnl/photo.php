<?php
// One photograph for the TRMNL panel. The address is fixed; the picture is not.
//
// Since 2026-12-19 this is a thin front over api/rule.php, the rule the whole
// site's API shares: the pool is worked out live from photos.json — the last 30
// days plus the same day in any year, widened until four qualify — and a
// shuffled bag draws one out of it. Before, trmnl/pool.php laid the pool down
// as symlinks on a schedule and this read them.
//
// It serves the bytes rather than redirecting to them. A 302 works in TRMNL's
// markup editor, whose preview your own browser fetches, but the device screen
// is rendered on TRMNL's servers and their image fetcher does not follow it —
// the panel showed a missing-image placeholder while the preview looked right.
//
// Three modes, so the rule which picture is current lives in one place:
//
//   photo.php            draws one out of today's pool and writes it out
//   photo.php?pick=1     draws one and answers in JSON: the name and the
//                        caption the panel prints under the photograph
//   photo.php?name=X     writes X out, drawing nothing — the address the
//                        plugin's <img> carries, so the picture on the panel
//                        is the one the caption names
//
// The same draw is api/around.php?scope=frame, with the JSON of the API. This
// address stays because the plugin polls it and its markup reads this shape.
// Documented in docs/trmnl.md and docs/api.md.

require dirname(__DIR__) . '/api/rule.php';

$ROOT = dirname(__DIR__);
$IMG = $ROOT . '/img';

header('Cache-Control: no-store, no-cache, must-revalidate');
header('Pragma: no-cache');

// A name asked for by the plugin: served as it stands, the bag untouched.
// Every photograph is public, so the only question is the path — a bare
// file name of ours, nothing walked up to.
$asked = isset($_GET['name']) ? basename((string) $_GET['name']) : '';
if ($asked !== '' && preg_match('/^[\w-]+\.jpe?g$/', $asked) && is_file($IMG . '/' . $asked)) {
    sendPhoto($IMG . '/' . $asked, $asked);
    exit;
}

[$photo] = frame(load($ROOT . '/photos.json'), date('Y-m-d'), $IMG, $IMG . '/trmnl/.bag.json');
if (!$photo) {
    http_response_code(503);
    exit("no pool\n");
}
$pick = basename($photo['file']);

// The plugin polls for the pick and then asks for that name, so the caption
// and the picture are always the same photograph. Whichever is missing is left
// out, as on the site.
if (isset($_GET['pick'])) {
    $r = record($photo);
    header('Content-Type: application/json');
    header('X-Awp-Photo: ' . $pick);
    echo json_encode(['photo' => [
        'name' => $pick,
        'caption' => $r['title'],
        'meta' => implode(', ', array_filter([$r['place'], $r['taken']])),
        'desc' => $r['desc'],
    ]], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
    exit;
}

sendPhoto($IMG . '/' . $pick, $pick);
