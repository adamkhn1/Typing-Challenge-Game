<?php
declare(strict_types=1);
require __DIR__ . '/../db.php';

$c = config();

$mode = filter_input(INPUT_GET, 'mode', FILTER_VALIDATE_INT) ?: 30;
if (!in_array($mode, $c['allowed_modes'], true)) $mode = 30;

$period = $_GET['period'] ?? 'all';
$periodSql = match ($period) {
    'today' => 'AND created_at >= CURDATE()',
    'week'  => 'AND created_at >= (NOW() - INTERVAL 7 DAY)',
    default => '',
};

$limit = filter_input(INPUT_GET, 'limit', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100]]) ?: 20;

// Each player's single best run (highest WPM, then accuracy, then earliest).
$sql = "
    SELECT id, player_name, wpm, accuracy, created_at
    FROM (
        SELECT id, player_name, wpm, accuracy, created_at,
               ROW_NUMBER() OVER (
                   PARTITION BY LOWER(player_name)
                   ORDER BY wpm DESC, accuracy DESC, created_at ASC
               ) AS rn
        FROM scores
        WHERE mode = :mode $periodSql
    ) best
    WHERE rn = 1
    ORDER BY wpm DESC, accuracy DESC, created_at ASC
    LIMIT :lim
";

try {
    $stmt = db()->prepare($sql);
    $stmt->bindValue(':mode', $mode, PDO::PARAM_INT);
    $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
    $stmt->execute();
    $rows = $stmt->fetchAll();

    foreach ($rows as $i => &$r) {
        $r['rank']     = $i + 1;
        $r['id']       = (int)$r['id'];
        $r['wpm']      = (float)$r['wpm'];
        $r['accuracy'] = (float)$r['accuracy'];
    }

    json_response(['ok' => true, 'mode' => $mode, 'period' => $period, 'scores' => $rows]);
} catch (PDOException $e) {
    error_log('leaderboard: ' . $e->getMessage());
    json_response(['ok' => false, 'error' => 'Database error'], 500);
}
