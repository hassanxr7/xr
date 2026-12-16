<?php
/**
 * Libdex — customer portal, shipment documents, invoice links, two-step sign-in and backups.
 * Shared by the public site (index.php) and the admin panel.
 */
declare(strict_types=1);

/* ----------------------------------------------------------------- customer portal */

/** The client signed in to the portal, or null. */
function portal_client(): ?array
{
    static $c = false;
    if ($c !== false) {
        return $c;
    }
    start_session();
    $c = !empty($_SESSION['client_id']) ? row('SELECT * FROM clients WHERE id = ? AND portal = 1', [(int) $_SESSION['client_id']]) : null;
    return $c;
}

function portal_url(string $path = ''): string
{
    return url('portal' . ($path !== '' ? '/' . ltrim($path, '/') : ''));
}

/**
 * Emails a one-time sign-in link (valid 30 minutes) to a client with portal access.
 * Returns [ok, error]. Callers must not reveal to the public whether the address exists.
 */
function portal_send_link(array $client, bool $invite = false): array
{
    if (!filter_var($client['email'], FILTER_VALIDATE_EMAIL)) {
        return [false, 'This client has no valid email address.'];
    }
    $token = bin2hex(random_bytes(24));
    q('DELETE FROM portal_tokens WHERE expires_at < ? OR (client_id = ? AND used_at IS NOT NULL)', [now(), $client['id']]);
    $hours = $invite ? 72 : 0.5;
    insert('portal_tokens', [
        'client_id' => $client['id'],
        'token_hash' => hash('sha256', $token),
        'expires_at' => date('Y-m-d H:i:s', time() + (int) ($hours * 3600)),
        'created_at' => now(),
    ]);
    $link = abs_url('portal/login/' . $token);
    $text = 'Dear ' . $client['name'] . ",\n\n"
        . ($invite
            ? "Libdex has opened a customer portal account for you. In the portal you can follow your shipments, see their documents (bill of lading, packing list and more) and view your invoices at any time.\n\nUse the button below to sign in. The link works once and is valid for 3 days. After that, request a new link at " . abs_url('portal') . " with this email address."
            : "Use the button below to sign in to the Libdex customer portal. The link works once and is valid for 30 minutes.\n\nIf you did not ask for this, you can ignore this email.")
        . "\n\nKind regards,\nLibdex Ltd";
    return send_mail($client['email'], $invite ? 'Your Libdex customer portal account' : 'Your Libdex sign-in link', $text, ['button' => ['Open the customer portal', $link]]);
}

/** Checks a sign-in link and signs the client in. */
function portal_consume(string $token): bool
{
    if (!preg_match('~^[a-f0-9]{48}$~', $token)) {
        return false;
    }
    $t = row('SELECT t.*, c.portal FROM portal_tokens t JOIN clients c ON c.id = t.client_id WHERE t.token_hash = ?', [hash('sha256', $token)]);
    if (!$t || $t['used_at'] || $t['expires_at'] < now() || (int) $t['portal'] !== 1) {
        return false;
    }
    q('UPDATE portal_tokens SET used_at = ? WHERE id = ?', [now(), $t['id']]);
    start_session();
    session_regenerate_id(true);
    $_SESSION['client_id'] = (int) $t['client_id'];
    q('UPDATE clients SET portal_last_login = ? WHERE id = ?', [now(), $t['client_id']]);
    return true;
}

/* ----------------------------------------------------------------- shipment status emails */

/** Emails the client about a new public status update. Returns [ok, error]. */
function notify_shipment_update(array $ship, array $event): array
{
    $client = $ship['client_id'] ? row('SELECT * FROM clients WHERE id = ?', [$ship['client_id']]) : null;
    if (!$client || !filter_var($client['email'], FILTER_VALIDATE_EMAIL)) {
        return [false, 'The shipment has no client with an email address.'];
    }
    $status = shipment_statuses()[$event['status']] ?? $event['status'];
    $lines = ['Dear ' . $client['name'] . ',', '', 'There is an update on your shipment ' . $ship['tracking_no'] . ' (' . ($ship['origin'] ?: '—') . ' → ' . ($ship['destination'] ?: '—') . ').', ''];
    $lines[] = 'Status: ' . $status;
    if ($event['location'] !== '') {
        $lines[] = 'Location: ' . $event['location'];
    }
    $lines[] = 'Time: ' . fmt_date($event['happened_at'], 'j F Y, H:i');
    if ($event['note'] !== '') {
        $lines[] = '';
        $lines[] = $event['note'];
    }
    if ($ship['eta'] && $event['status'] !== 'delivered') {
        $lines[] = '';
        $lines[] = 'Estimated arrival: ' . fmt_date($ship['eta']);
    }
    $lines[] = '';
    $lines[] = (int) $client['portal'] === 1
        ? 'See the full history and documents in your customer portal: ' . abs_url('portal')
        : 'Full history: ' . abs_url('track') . '?no=' . rawurlencode($ship['tracking_no']);
    $lines[] = '';
    $lines[] = "Kind regards,\nLibdex Ltd";
    return send_mail($client['email'], 'Shipment ' . $ship['tracking_no'] . ': ' . $status, implode("\n", $lines), [
        'button' => ['Track shipment ' . $ship['tracking_no'], abs_url('track') . '?no=' . rawurlencode($ship['tracking_no'])],
    ]);
}

/* ----------------------------------------------------------------- shipment documents */

function doc_types(): array
{
    return ['application/pdf' => 'pdf', 'image/jpeg' => 'jpg', 'image/png' => 'png'];
}

function docs_dir(): string
{
    $dir = STORAGE_PATH . '/docs';
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
        @file_put_contents($dir . '/.htaccess', "Require all denied\n");
    }
    return $dir;
}

/** Saves an uploaded shipment document. Returns [ok, error]. */
function save_shipment_doc(array $file, int $shipmentId, string $name, bool $visible, string $by): array
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        return [false, 'Choose a file to upload.'];
    }
    if ($file['size'] > 10 * 1024 * 1024) {
        return [false, 'The file is larger than 10 MB.'];
    }
    $mime = (string) (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $ext = doc_types()[$mime] ?? null;
    if (!$ext) {
        return [false, 'Only PDF, JPG and PNG files can be uploaded.'];
    }
    $stored = 'ship' . $shipmentId . '-' . bin2hex(random_bytes(10)) . '.' . $ext;
    if (!move_uploaded_file($file['tmp_name'], docs_dir() . '/' . $stored)) {
        return [false, 'The file could not be saved. Check that app/storage is writable.'];
    }
    $name = trim($name) !== '' ? trim($name) : pathinfo((string) $file['name'], PATHINFO_FILENAME);
    insert('shipment_docs', [
        'shipment_id' => $shipmentId,
        'name' => mb_substr($name, 0, 120),
        'path' => $stored,
        'mime' => $mime,
        'bytes' => (int) $file['size'],
        'visible' => $visible ? 1 : 0,
        'uploaded_by' => $by,
        'created_at' => now(),
    ]);
    return [true, ''];
}

/** Streams a stored document to the browser. */
function send_doc_file(array $doc, bool $download = false): never
{
    $file = docs_dir() . '/' . basename($doc['path']);
    if (!is_file($file)) {
        http_response_code(404);
        exit('File not found.');
    }
    while (ob_get_level()) {
        ob_end_clean();
    }
    $ext = pathinfo($file, PATHINFO_EXTENSION);
    $fname = preg_replace('~[^A-Za-z0-9._ -]~', '', $doc['name']) ?: 'document';
    header('Content-Type: ' . $doc['mime']);
    header('Content-Length: ' . filesize($file));
    header('Content-Disposition: ' . ($download ? 'attachment' : 'inline') . '; filename="' . $fname . '.' . $ext . '"');
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: private, no-store');
    readfile($file);
    exit;
}

function fmt_bytes(int $b): string
{
    return $b >= 1048576 ? number_format($b / 1048576, 1) . ' MB' : max(1, (int) round($b / 1024)) . ' KB';
}

/* ----------------------------------------------------------------- invoices: secure link */

/** The invoice row with client and shipment columns, as the invoice document needs it. */
function invoice_full(string $where, array $params): ?array
{
    return row('SELECT i.*, c.name AS cname, c.company AS ccompany, c.address AS caddress, c.phone AS cphone, c.email AS cemail, c.tax_id AS ctax, c.country AS ccountry, s.tracking_no
      FROM invoices i LEFT JOIN clients c ON c.id = i.client_id LEFT JOIN shipments s ON s.id = i.shipment_id WHERE ' . $where, $params);
}

function invoice_share_url(array $inv): string
{
    $token = $inv['share_token'] ?? '';
    if ($token === '' || $token === null) {
        $token = bin2hex(random_bytes(20));
        q('UPDATE invoices SET share_token = ? WHERE id = ?', [$token, $inv['id']]);
    }
    return abs_url('doc/invoice/' . $token);
}

/* ----------------------------------------------------------------- two-step sign-in (TOTP, RFC 6238) */

function base32_encode(string $bin): string
{
    $alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split($bin) as $c) {
        $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    }
    $out = '';
    foreach (str_split($bits, 5) as $chunk) {
        $out .= $alpha[bindec(str_pad($chunk, 5, '0'))];
    }
    return $out;
}

function base32_decode(string $s): string
{
    $alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split(strtoupper(preg_replace('~[^A-Za-z2-7]~', '', $s))) as $c) {
        $bits .= str_pad(decbin(strpos($alpha, $c)), 5, '0', STR_PAD_LEFT);
    }
    $out = '';
    foreach (str_split($bits, 8) as $byte) {
        if (strlen($byte) === 8) {
            $out .= chr(bindec($byte));
        }
    }
    return $out;
}

function totp_new_secret(): string
{
    return base32_encode(random_bytes(20));
}

function totp_code(string $secret, int $step): string
{
    $hash = hash_hmac('sha1', pack('J', $step), base32_decode($secret), true);
    $o = ord($hash[19]) & 0xf;
    $n = ((ord($hash[$o]) & 0x7f) << 24) | (ord($hash[$o + 1]) << 16) | (ord($hash[$o + 2]) << 8) | ord($hash[$o + 3]);
    return str_pad((string) ($n % 1000000), 6, '0', STR_PAD_LEFT);
}

/** Accepts the code for now and ±30 seconds (phone clocks drift). */
function totp_verify(string $secret, string $code): bool
{
    $code = preg_replace('~\D~', '', $code);
    if (strlen($code) !== 6 || $secret === '') {
        return false;
    }
    $step = intdiv(time(), 30);
    for ($i = -1; $i <= 1; $i++) {
        if (hash_equals(totp_code($secret, $step + $i), $code)) {
            return true;
        }
    }
    return false;
}

function totp_uri(string $secret, string $account): string
{
    return 'otpauth://totp/' . rawurlencode('Libdex Admin:' . $account) . '?secret=' . $secret . '&issuer=' . rawurlencode('Libdex Admin') . '&digits=6&period=30';
}

/* ----------------------------------------------------------------- database backups */

function backups_dir(): string
{
    $dir = STORAGE_PATH . '/backups';
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
        @file_put_contents($dir . '/.htaccess', "Require all denied\n");
    }
    return $dir;
}

/** Writes a consistent copy of the database (VACUUM INTO), gzip-compressed. Returns the file path or null. */
function backup_create(string $label = 'manual'): ?string
{
    $dir = backups_dir();
    $tmp = $dir . '/tmp-' . bin2hex(random_bytes(6)) . '.sqlite';
    try {
        db()->exec('VACUUM INTO ' . db()->quote($tmp));
    } catch (Throwable $e) {
        error_log('Backup failed: ' . $e->getMessage());
        return null;
    }
    $file = $dir . '/libdex-' . date('Y-m-d-His') . '-' . preg_replace('~[^a-z]~', '', $label) . '.sqlite.gz';
    $in = fopen($tmp, 'rb');
    $out = gzopen($file, 'wb6');
    while (!feof($in)) {
        gzwrite($out, (string) fread($in, 1 << 20));
    }
    fclose($in);
    gzclose($out);
    @unlink($tmp);
    backup_prune();
    return $file;
}

function backup_list(): array
{
    $files = glob(backups_dir() . '/libdex-*.sqlite.gz') ?: [];
    rsort($files);
    return $files;
}

/** Keeps the newest 14 automatic and 10 manual backups. */
function backup_prune(): void
{
    $keep = ['auto' => 14, 'manual' => 10];
    $seen = ['auto' => 0, 'manual' => 0];
    foreach (backup_list() as $f) {
        $kind = str_ends_with($f, '-auto.sqlite.gz') ? 'auto' : 'manual';
        if (++$seen[$kind] > $keep[$kind]) {
            @unlink($f);
        }
    }
}

/** Called on admin page loads: one automatic backup a day, without cron. */
function backup_auto(): void
{
    if (setting('backup_auto', '1') !== '1' || setting('backup_last_auto') === date('Y-m-d')) {
        return;
    }
    set_setting('backup_last_auto', date('Y-m-d'));
    backup_create('auto');
}
