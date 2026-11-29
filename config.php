<?php
// Edit these to match your MySQL setup.
return [
    'db_host'    => getenv('DB_HOST') ?: '127.0.0.1',
    'db_port'    => getenv('DB_PORT') ?: '3306',
    'db_name'    => getenv('DB_NAME') ?: 'typing_challenge',
    'db_user'    => getenv('DB_USER') ?: 'root',
    'db_pass'    => getenv('DB_PASS') ?: '',

    // Change this to any random string; used to hash IPs for rate limiting.
    'ip_salt'    => getenv('IP_SALT') ?: 'change-me-to-a-random-string',

    // Game rules enforced on the server
    'allowed_modes'   => [15, 30, 60],
    'max_wpm'         => 250,   // anything above is rejected as implausible
    'min_seconds_between_submits' => 5,
];
