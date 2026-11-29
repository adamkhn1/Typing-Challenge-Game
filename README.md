# Typing Speed Challenge

A typing test with live WPM and accuracy, AJAX score saving and a global leaderboard.
Built with HTML + Tailwind CSS (CDN), vanilla JavaScript, PHP 8.1+ (PDO) and MySQL 8+ / MariaDB 10.2+.

## Structure

```
typing-challenge/
├── index.html            UI (Tailwind)
├── assets/app.js         Game engine, WPM/accuracy maths, AJAX calls
├── api/save_score.php    POST: validates and saves a run (server recomputes WPM)
├── api/leaderboard.php   GET:  best run per player, by mode and period
├── config.php            DB credentials and game rules
├── db.php                PDO connection + JSON helper
└── database/schema.sql   Database, table and demo rows
```

## Setup

1. Create the database:
   ```bash
   mysql -u root -p < database/schema.sql
   ```
2. Put your DB credentials (and a random `ip_salt`) in `config.php`, or set them as `DB_HOST`, `DB_USER`, `DB_PASS`, etc. environment variables.
3. Run it:
   ```bash
   php -S localhost:8000
   ```
   Then open http://localhost:8000. With XAMPP/WAMP/Laragon, copy the folder into `htdocs` / `www` instead.

## How scoring works

- **WPM** = (correct characters ÷ 5) ÷ minutes. Five characters count as one "word".
- **Accuracy** = (keystrokes − wrong keystrokes) ÷ keystrokes × 100. Errors you fix with backspace still count against accuracy.
- The client sends raw counts only (`correctChars`, `totalKeys`, `errors`, `mode`). The server recalculates WPM and accuracy, rejects anything over `max_wpm`, and limits each IP to one submission every 5 seconds.

## API

| Endpoint | Method | Params / Body | Response |
|---|---|---|---|
| `api/save_score.php` | POST (JSON) | `{ name, mode, correctChars, totalKeys, errors }` | `{ ok, id, wpm, accuracy, rank }` |
| `api/leaderboard.php` | GET | `mode=15\|30\|60`, `period=all\|week\|today`, `limit=1..100` | `{ ok, scores: [{rank, player_name, wpm, accuracy, created_at}] }` |

## Notes

- Any browser-based score can be faked by someone who calls the API directly. The server checks block obvious abuse. If scores matter (for prizes, say), add login and a server-issued, single-use game token that records the start time.
- Prompts live in the `PROMPTS` array at the top of `assets/app.js`. Add your own sentences there.
- For production, swap the Tailwind CDN for a compiled build.
