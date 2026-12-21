<?php
/** Libdex — shared helpers: config, database, settings, escaping, sessions, CSRF, auth, uploads. */
declare(strict_types=1);

function config(string $key, $default = null)
{
    return $GLOBALS['config'][$key] ?? $default;
}

function e($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Absolute site address without a trailing slash, e.g. https://libdexltd.com */
function base_url(): string
{
    $b = rtrim((string) config('base_url', ''), '/');
    if ($b !== '') {
        return $b;
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    return ($https ? 'https' : 'http') . '://' . $host;
}

/** Path relative to the site root (works when the site lives in a sub-folder). */
function url(string $path = ''): string
{
    $prefix = rtrim((string) parse_url(base_url_guess(), PHP_URL_PATH), '/');
    return $prefix . '/' . ltrim($path, '/');
}

function base_url_guess(): string
{
    return $GLOBALS['config']['base_url'] ?? '';
}

function abs_url(string $path = ''): string
{
    $origin = preg_replace('~^(https?://[^/]+).*$~', '$1', base_url());
    return $origin . url($path);
}

function asset(string $path): string
{
    $file = BASE_PATH . '/assets/' . $path;
    $v = is_file($file) ? substr(md5((string) filemtime($file)), 0, 8) : APP_VERSION;
    return url('assets/' . $path) . '?v=' . $v;
}

function redirect(string $to, int $code = 302): never
{
    header('Location: ' . (preg_match('~^https?://~', $to) ? $to : url($to)), true, $code);
    exit;
}

/* ----------------------------------------------------------------- database */

function db(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }
    @mkdir(STORAGE_PATH, 0775, true);
    $pdo = new PDO('sqlite:' . STORAGE_PATH . '/libdex.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

function row(string $sql, array $params = []): ?array
{
    $r = q($sql, $params)->fetch();
    return $r === false ? null : $r;
}

function rows(string $sql, array $params = []): array
{
    return q($sql, $params)->fetchAll();
}

function val(string $sql, array $params = [])
{
    $v = q($sql, $params)->fetchColumn();
    return $v === false ? null : $v;
}

function insert(string $table, array $data): int
{
    $cols = array_keys($data);
    q('INSERT INTO ' . $table . ' (' . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($data));
    return (int) db()->lastInsertId();
}

function update(string $table, array $data, int $id): void
{
    $set = implode(',', array_map(fn ($c) => $c . ' = ?', array_keys($data)));
    q('UPDATE ' . $table . ' SET ' . $set . ' WHERE id = ?', [...array_values($data), $id]);
}

function migrate(): void
{
    $have = (int) db()->query('PRAGMA user_version')->fetchColumn();
    $target = 5;
    if ($have >= $target) {
        return;
    }
    // Every statement in schema.sql is "IF NOT EXISTS", so running it again only adds what is new.
    db()->exec(file_get_contents(APP_PATH . '/schema.sql'));
    $add = [
        'enquiries' => ['extra' => "TEXT NOT NULL DEFAULT ''", 'country' => "TEXT NOT NULL DEFAULT ''", 'replied_at' => 'TEXT'],
        'clients' => ['portal' => 'INTEGER NOT NULL DEFAULT 0', 'portal_last_login' => 'TEXT'],
        'invoices' => ['share_token' => 'TEXT', 'sent_at' => 'TEXT'],
        'users' => ['totp_secret' => "TEXT NOT NULL DEFAULT ''", 'totp_on' => 'INTEGER NOT NULL DEFAULT 0'],
        'payslips' => ['share_token' => 'TEXT', 'sent_at' => 'TEXT'],
        'staff' => ['salary' => 'REAL NOT NULL DEFAULT 0', 'salary_currency' => "TEXT NOT NULL DEFAULT 'USD'", 'pay_method' => "TEXT NOT NULL DEFAULT 'Bank transfer'", 'bank_name' => "TEXT NOT NULL DEFAULT ''", 'bank_account' => "TEXT NOT NULL DEFAULT ''", 'tax_no' => "TEXT NOT NULL DEFAULT ''"],
    ];
    foreach ($add as $table => $columns) {
        $have_cols = array_column(rows("PRAGMA table_info($table)"), 'name');
        foreach ($columns as $col => $def) {
            if (!in_array($col, $have_cols, true)) {
                db()->exec("ALTER TABLE $table ADD COLUMN $col $def");
            }
        }
    }
    db()->exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_share ON invoices(share_token)');
    db()->exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_payslips_share ON payslips(share_token)');
    db()->exec('PRAGMA user_version = ' . $target);
    if ($have < 2 && function_exists('seed_starter_posts')) {
        seed_starter_posts();
    }
}

/* ----------------------------------------------------------------- settings */

function settings_all(): array
{
    static $cache = null;
    if ($cache === null || !empty($GLOBALS['_settings_dirty'])) {
        $cache = [];
        try {
            foreach (rows('SELECT key, value FROM settings') as $r) {
                $cache[$r['key']] = $r['value'];
            }
        } catch (Throwable $e) {
        }
        $GLOBALS['_settings_dirty'] = false;
    }
    return $cache;
}

function setting(string $key, $default = '')
{
    $all = settings_all();
    if (isset($all[$key]) && $all[$key] !== '') {
        return $all[$key];
    }
    return ($default === '' && isset(setting_defaults()[$key])) ? setting_defaults()[$key] : $default;
}

/** Company facts used when the admin has not entered anything else (Libdex Ltd, Mogadishu, Somalia). */
function setting_defaults(): array
{
    return [
        'hq_country' => 'Somalia',
        'hq_address' => "Caananuug Tower, Floor 8, Unit B-8\nTaleex Road, Hodan District\nMogadishu",
        'contact_phone' => '+252 61 302 5084',
        'entity_libdex_reg_no' => 'UBI: 13082476244',
    ];
}

function set_setting(string $key, string $value): void
{
    q('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [$key, $value]);
    $GLOBALS['_settings_dirty'] = true;
}

/* ----------------------------------------------------------------- sessions, CSRF, auth */

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $secure = str_starts_with(base_url(), 'https://');
    session_name('ldx_sid');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Lax']);
    @mkdir(STORAGE_PATH . '/sessions', 0775, true);
    session_save_path(STORAGE_PATH . '/sessions');
    session_start();
}

function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="_csrf" value="' . e(csrf_token()) . '">';
}

function csrf_check(): void
{
    start_session();
    $t = $_POST['_csrf'] ?? '';
    if (!is_string($t) || !hash_equals($_SESSION['csrf'] ?? '', $t)) {
        http_response_code(419);
        exit('Your session expired. Go back, reload the page and try again.');
    }
}

function flash(?string $msg = null, string $type = 'ok')
{
    start_session();
    if ($msg !== null) {
        $_SESSION['flash'][] = [$type, $msg];
        return null;
    }
    $f = $_SESSION['flash'] ?? [];
    unset($_SESSION['flash']);
    return $f;
}

function current_user(): ?array
{
    static $u = false;
    if ($u !== false) {
        return $u;
    }
    start_session();
    $u = !empty($_SESSION['uid']) ? row('SELECT * FROM users WHERE id = ? AND active = 1', [$_SESSION['uid']]) : null;
    return $u;
}

function require_login(?string $role = null): array
{
    $u = current_user();
    if (!$u) {
        redirect('admin/login.php?next=' . rawurlencode($_SERVER['REQUEST_URI'] ?? ''));
    }
    if ($role === 'admin' && $u['role'] !== 'admin') {
        http_response_code(403);
        exit('Only administrators can open this page.');
    }
    return $u;
}

function is_admin(): bool
{
    return (current_user()['role'] ?? '') === 'admin';
}

function audit(string $action, string $detail = ''): void
{
    $u = current_user();
    insert('activity', [
        'user_id' => $u['id'] ?? null,
        'user_name' => $u['name'] ?? 'system',
        'action' => $action,
        'detail' => mb_substr($detail, 0, 500),
        'ip' => client_ip(),
        'created_at' => now(),
    ]);
}

function client_ip(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}

function now(): string
{
    return date('Y-m-d H:i:s');
}

/* ----------------------------------------------------------------- formatting */

function fmt_date(?string $d, string $f = 'j F Y'): string
{
    if (!$d) {
        return '';
    }
    $t = strtotime($d);
    return $t ? date($f, $t) : '';
}

function money($amount, string $cur = 'USD'): string
{
    return $cur . ' ' . number_format((float) $amount, 2);
}

function post(string $key, string $default = ''): string
{
    $v = $_POST[$key] ?? $default;
    return is_string($v) ? trim($v) : $default;
}

function get(string $key, string $default = ''): string
{
    $v = $_GET[$key] ?? $default;
    return is_string($v) ? trim($v) : $default;
}

function slugify(string $s): string
{
    $s = strtolower(trim(preg_replace('~[^A-Za-z0-9]+~', '-', $s), '-'));
    return $s !== '' ? $s : 'item';
}

function paragraphs(string $text): string
{
    $out = '';
    foreach (preg_split("~\R{2,}~", trim($text)) as $block) {
        $lines = preg_split("~\R~", trim($block));
        if (count($lines) === 1 && str_starts_with($lines[0], '## ')) {
            // "## Heading" on its own: a small section heading inside the letter
            $out .= '<h3 class="sec">' . inline_fmt(substr($lines[0], 3)) . '</h3>';
            continue;
        }
        if (count(array_filter($lines, fn ($l) => str_starts_with(trim($l), '|'))) === count($lines)) {
            // "| Label | Value" lines: a two-column particulars table
            // shown two pairs per row so a long list still fits one A4 page
            $pairs = array_map(fn ($l) => array_map('trim', explode('|', trim(trim($l), '|'), 2)), $lines);
            $out .= '<table class="particulars">';
            foreach (array_chunk($pairs, 2) as $row) {
                $out .= '<tr>';
                foreach ($row as $i => $c) {
                    $span = (count($row) === 1) ? ' colspan="3"' : '';
                    $out .= '<th>' . inline_fmt($c[0]) . '</th><td' . $span . '>' . inline_fmt($c[1] ?? '') . '</td>';
                }
                $out .= '</tr>';
            }
            $out .= '</table>';
            continue;
        }
        $buf = [];
        $items = [];
        $flush = function () use (&$buf, &$items, &$out) {
            if ($buf) {
                $out .= '<p>' . implode('<br>', array_map('inline_fmt', $buf)) . '</p>';
                $buf = [];
            }
            if ($items) {
                $out .= '<ul>' . implode('', array_map(fn ($l) => '<li>' . inline_fmt($l) . '</li>', $items)) . '</ul>';
                $items = [];
            }
        };
        foreach (preg_split("~\R~", trim($block)) as $line) {
            if (preg_match('~^\s*[-•]\s+(.*)$~u', $line, $m)) {
                if ($buf) {
                    $keep = $items;
                    $items = [];
                    $flush();
                    $items = $keep;
                }
                $items[] = $m[1];
            } else {
                if ($items) {
                    $flush();
                }
                $buf[] = $line;
            }
        }
        $flush();
    }
    return $out;
}

/** Escapes text, then turns **bold** into <strong>. */
function inline_fmt(string $s): string
{
    return preg_replace('~\*\*(.+?)\*\*~', '<strong>$1</strong>', e($s));
}

/** Saves an uploaded image (JPEG/PNG/WebP), re-encoded through GD when available. Returns the public path or null. */
function save_upload_image(array $file, string $prefix = 'img', int $maxW = 1400): ?string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || $file['size'] > 8 * 1024 * 1024) {
        return null;
    }
    $info = @getimagesize($file['tmp_name']);
    $types = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'];
    if (!$info || !isset($types[$info[2]])) {
        return null;
    }
    @mkdir(UPLOAD_PATH, 0775, true);
    $ext = $types[$info[2]];
    $name = $prefix . '-' . bin2hex(random_bytes(6)) . '.' . $ext;
    $dest = UPLOAD_PATH . '/' . $name;
    if (function_exists('imagecreatefromstring')) {
        $img = @imagecreatefromstring((string) file_get_contents($file['tmp_name']));
        if (!$img) {
            return null;
        }
        $w = imagesx($img);
        $h = imagesy($img);
        if ($w > $maxW) {
            $nh = (int) round($h * $maxW / $w);
            $res = imagecreatetruecolor($maxW, $nh);
            imagealphablending($res, false);
            imagesavealpha($res, true);
            imagecopyresampled($res, $img, 0, 0, 0, 0, $maxW, $nh, $w, $h);
            $img = $res;
        }
        $ok = match ($ext) {
            'jpg' => imagejpeg($img, $dest, 86),
            'png' => (imagesavealpha($img, true) && imagepng($img, $dest, 7)),
            'webp' => imagewebp($img, $dest, 84),
        };
        if (!$ok) {
            return null;
        }
    } elseif (!move_uploaded_file($file['tmp_name'], $dest)) {
        return null;
    }
    return 'uploads/' . $name;
}

/** Simple per-IP throttle stored in the database. */
function throttle(string $bucket, int $max, int $seconds): bool
{
    $key = $bucket . ':' . client_ip();
    q('DELETE FROM throttle WHERE created_at < ?', [date('Y-m-d H:i:s', time() - $seconds)]);
    $n = (int) val('SELECT COUNT(*) FROM throttle WHERE key = ?', [$key]);
    if ($n >= $max) {
        return false;
    }
    insert('throttle', ['key' => $key, 'created_at' => now()]);
    return true;
}
