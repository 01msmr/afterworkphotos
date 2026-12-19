<?php
// The widget's tap, handed on to the installed app.
//
// iOS opens a home screen web app at its own start page and drops what the
// link carried (tried: webapp://…/#N and …/index.html#N both open the newest
// photograph). So the number goes round by the server instead:
//
//   tap.php?n=now   the shortcut says: the widget was tapped — the print it is
//                   showing, which is the one around.php answers with
//   tap.php?n=now&date=2026-07-04   … as it would be on that day
//   tap.php?n=309   the same for a number given
//   tap.php         the app asks, as it opens or comes back to the front:
//                   {"n": 309} once — it is forgotten as it is read — if a
//                   tap was left within the last minute, else {"n": null}
//
// One slot, no names: the site is public and the slot says only a print's
// number. The app asks only when installed (res/main.js), so a visitor in a
// browser neither takes it nor costs a request. Documented in docs/widget.md.

require __DIR__ . '/rule.php';

const TAP_WITHIN = 60;   // seconds a tap waits for the app

$file = dirname(__DIR__) . '/img/trmnl/.tap.json';

header('Content-Type: application/json');

if (isset($_GET['n'])) {
    $taken = load(dirname(__DIR__) . '/photos.json');
    $count = count($taken);
    if ($_GET['n'] === 'now') {
        $day = (string) ($_GET['date'] ?? date('Y-m-d'));   // a date, to try another day
        if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $day, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
            http_response_code(400);
            exit(json_encode(['error' => 'date must be YYYY-MM-DD']) . "\n");
        }
        $n = (widgetPhoto($taken, $day, widgetSeed(isset($_GET['date']), $day))[0]['n'] ?? 0);
    } else {
        $n = (int) $_GET['n'];
    }
    if ($n < 1 || $n > $count) {
        http_response_code(400);
        exit(json_encode(['error' => "n is now or 1 to $count"]) . "\n");
    }
    if (!is_dir(dirname($file))) {
        @mkdir(dirname($file), 0755, true);
    }
    if (@file_put_contents($file, json_encode(['n' => $n, 'at' => time()]), LOCK_EX) === false) {
        http_response_code(503);
        exit(json_encode(['error' => 'cannot write']) . "\n");
    }
    exit(json_encode(['ok' => true]) . "\n");
}

$fh = @fopen($file, 'c+');
$tap = null;
if ($fh) {
    flock($fh, LOCK_EX);
    $got = json_decode(stream_get_contents($fh), true);
    if (is_array($got) && time() - ($got['at'] ?? 0) <= TAP_WITHIN) {
        $tap = (int) $got['n'];
    }
    ftruncate($fh, 0);   // read means taken
    flock($fh, LOCK_UN);
    fclose($fh);
}
echo json_encode(['n' => $tap]), "\n";
