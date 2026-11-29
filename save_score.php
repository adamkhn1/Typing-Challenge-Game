<?php
declare(strict_types=1);
require __DIR__ . '/../db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error' => 'POST required'], 405);
}

$input = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($input)) {
    json_response(['ok' => false, 'error' => 'Invalid JSON body'], 400);
}

$c = config();

// ---- Validate input ---------------------------------------------------------
$name = trim((string)($input['name'] ?? ''));
$name = preg_replace('/\s+/u', ' ', $name);
if ($name === '' || mb_strlen($name) > 30 || !preg_match('/^[\p{L}\p{N} _.\-]+$/u', $name)) {
    json_response(['ok' => false, 'error' => 'Name must be 1–30 letters, numbers, spaces, _ . -'], 422);
}

$mode         = filter_var($input['mode'] ?? null, FILTER_VALIDATE_INT);
$correctChars = filter_var($input['correctChars'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
$totalKeys    = filter_var($input['totalKeys'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$errors       = filter_var($input['errors'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);

if (!in_array($mode, $c['allowed_modes'], true)) {
    json_response(['ok' => false, 'error' => 'Invalid mode'], 422);
}
if ($correctChars === false || $totalKeys === false || $errors === false
    || $correctChars > $totalKeys || $errors > $totalKeys) {
    json_response(['ok' => false, 'error' => 'Invalid score data'], 422);
}

// ---- Recompute stats on the server (never trust client WPM) -----------------
$wpm      = round(($correctChars / 5) / ($mode / 60), 2);
$accuracy = round((($totalKeys - $errors) / $totalKeys) * 100, 2);

if ($wpm > $c['max_wpm']) {
    json_response(['ok' => false, 'error' => 'Score rejected as implausible'], 422);
}

// ---- Rate limit by hashed IP ------------------------------------------------
$ipHash = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0') . $c['ip_salt']);

try {
    $pdo = db();

    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM scores WHERE ip_hash = ? AND created_at > (NOW() - INTERVAL ? SECOND)'
    );
    $stmt->execute([$ipHash, $c['min_seconds_between_submits']]);
    if ((int)$stmt->fetchColumn() > 0) {
        json_response(['ok' => false, 'error' => 'Slow down — try again in a few seconds'], 429);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO scores (player_name, mode, wpm, accuracy, correct_chars, total_keys, errors, ip_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([$name, $mode, $wpm, $accuracy, $correctChars, $totalKeys, $errors, $ipHash]);
    $id = (int)$pdo->lastInsertId();

    // Rank of this run among all runs in the same mode
    $stmt = $pdo->prepare('SELECT COUNT(*) + 1 FROM scores WHERE mode = ? AND wpm > ?');
    $stmt->execute([$mode, $wpm]);
    $rank = (int)$stmt->fetchColumn();

    json_response([
        'ok'       => true,
        'id'       => $id,
        'wpm'      => $wpm,
        'accuracy' => $accuracy,
        'rank'     => $rank,
    ], 201);
} catch (PDOException $e) {
    error_log('save_score: ' . $e->getMessage());
    json_response(['ok' => false, 'error' => 'Database error'], 500);
}
