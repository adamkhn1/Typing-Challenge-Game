-- Typing Speed Challenge - database schema (MySQL 8+ / MariaDB 10.2+)

CREATE DATABASE IF NOT EXISTS typing_challenge
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE typing_challenge;

CREATE TABLE IF NOT EXISTS scores (
    id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    player_name    VARCHAR(30)      NOT NULL,
    mode           TINYINT UNSIGNED NOT NULL,           -- test length in seconds: 15, 30 or 60
    wpm            DECIMAL(6,2)     NOT NULL,           -- computed on the server
    accuracy       DECIMAL(5,2)     NOT NULL,           -- 0.00 - 100.00
    correct_chars  INT UNSIGNED     NOT NULL,
    total_keys     INT UNSIGNED     NOT NULL,
    errors         INT UNSIGNED     NOT NULL,
    ip_hash        CHAR(64)         NOT NULL,           -- sha256 of IP + salt (for rate limiting, not tracking)
    created_at     TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_mode_wpm (mode, wpm DESC),
    INDEX idx_created  (created_at),
    INDEX idx_ip_time  (ip_hash, created_at)
) ENGINE=InnoDB;

-- Optional demo rows so the leaderboard isn't empty on first run
INSERT INTO scores (player_name, mode, wpm, accuracy, correct_chars, total_keys, errors, ip_hash) VALUES
('Ayesha',  30, 92.40, 97.80, 462, 472, 10, REPEAT('a', 64)),
('Bilal',   30, 78.00, 95.10, 390, 410, 20, REPEAT('b', 64)),
('Sara',    60, 85.50, 98.20, 855, 871, 16, REPEAT('c', 64)),
('Hamza',   15, 101.20, 96.00, 253, 264, 11, REPEAT('d', 64));
