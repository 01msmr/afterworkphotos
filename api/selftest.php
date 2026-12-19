<?php
// Check the rule over a year: never short, never empty, never stuck.
//
//   php api/selftest.php
//
// For both settings of widen() in rule.php — the frame's and the widget's — on
// every day of the year: the pool holds at least WANT photographs, and how
// often the window stayed at ±1 and how wide it had to go. Exit 1 on a short
// pool. Run it after any change to rule.php, or after photos.json thins out.
//
// It lives in the webroot, so the web is kept from running it.

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("cli only\n");
}

require __DIR__ . '/rule.php';

$taken = load(dirname(__DIR__) . '/photos.json');
exit(selftest($taken));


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
