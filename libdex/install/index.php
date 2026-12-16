<?php
/** Libdex Ltd — one-time installer. Delete the install/ folder after installing. */
declare(strict_types=1);

define('APP', true);
define('APP_VERSION', '1.0.0');
define('BASE_PATH', dirname(__DIR__));
define('APP_PATH', BASE_PATH . '/app');
define('STORAGE_PATH', APP_PATH . '/storage');
define('UPLOAD_PATH', BASE_PATH . '/uploads');
require APP_PATH . '/helpers.php';
require APP_PATH . '/company.php';

$GLOBALS['config'] = [];
$configFile = APP_PATH . '/config.php';
if (is_file($configFile)) {
    exit('<p style="font-family:system-ui;padding:40px">Libdex is already installed. <a href="../admin/">Open the admin panel</a>. For safety, delete the <code>install</code> folder.</p>');
}

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
$guess = ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'libdexltd.com') . rtrim(str_replace('/install', '', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');
$err = [];
$checks = [
    'PHP 8.1 or newer' => version_compare(PHP_VERSION, '8.1.0', '>='),
    'PDO SQLite' => extension_loaded('pdo_sqlite'),
    'mbstring' => extension_loaded('mbstring'),
    'GD (photos)' => extension_loaded('gd'),
    'app/storage is writable' => is_writable(STORAGE_PATH) || @mkdir(STORAGE_PATH, 0775, true),
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $name = trim($_POST['name'] ?? '');
    $email = trim($_POST['email'] ?? '');
    $pass = (string) ($_POST['password'] ?? '');
    $base = rtrim(trim($_POST['base_url'] ?? ''), '/');
    $contact = trim($_POST['contact_email'] ?? '');
    if ($name === '') $err[] = 'Enter your name.';
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $err[] = 'Enter a valid email.';
    if (strlen($pass) < 10) $err[] = 'The password must have at least 10 characters.';
    if (!preg_match('~^https?://~', $base)) $err[] = 'The site address must start with https://';
    if (in_array(false, $checks, true)) $err[] = 'Fix the server requirements first.';
    if (!$err) {
        $GLOBALS['config'] = ['base_url' => $base];
        db()->exec(file_get_contents(APP_PATH . '/schema.sql'));
        db()->exec('PRAGMA user_version = 1');
        insert('users', ['name' => $name, 'email' => $email, 'password_hash' => password_hash($pass, PASSWORD_DEFAULT), 'role' => 'admin', 'active' => 1, 'created_at' => now()]);
        set_setting('contact_email', $contact ?: 'info@libdexltd.com');
        set_setting('installed_at', now());
        set_setting('content_updated_at', date('Y-m-d'));
        $cfg = "<?php\n// Libdex Ltd — configuration written by the installer.\nreturn " . var_export(['base_url' => $base, 'debug' => false, 'installed' => date('c'), 'app_key' => bin2hex(random_bytes(32))], true) . ";\n";
        file_put_contents($configFile, $cfg);
        header('Location: ' . $base . '/admin/login.php?installed=1');
        exit;
    }
}
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Install Libdex</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0a1f3c;margin:0;color:#0f1d33}
.box{max-width:520px;margin:6vh auto;background:#fff;border-radius:16px;padding:32px;box-shadow:0 20px 60px rgba(0,0,0,.35)}
h1{margin:0 0 4px;font-size:24px}p{color:#4a5872}label{display:block;font-weight:600;font-size:14px;margin:14px 0 6px}
input{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #c9d3e3;border-radius:10px;font-size:15px}
button{margin-top:22px;width:100%;padding:13px;border:0;border-radius:10px;background:#f28a12;color:#fff;font-weight:700;font-size:16px;cursor:pointer}
.err{background:#fdecec;color:#8a1c1c;padding:10px 12px;border-radius:10px;margin:10px 0}.chk{font-size:13px;margin:12px 0;padding:0;list-style:none}.chk li{padding:2px 0}
</style></head><body><div class="box">
<img src="../assets/img/logo.svg" alt="Libdex" width="150" height="40">
<h1>Install the Libdex website</h1><p>Create the first administrator account. You will manage the website, shipments and official letters from <strong>/admin/</strong>.</p>
<ul class="chk"><?php foreach ($checks as $k => $ok): ?><li><?= $ok ? '✅' : '❌' ?> <?= e($k) ?></li><?php endforeach; ?></ul>
<?php foreach ($err as $x): ?><div class="err"><?= e($x) ?></div><?php endforeach; ?>
<form method="post">
<label>Website address<input name="base_url" value="<?= e($_POST['base_url'] ?? $guess) ?>" required></label>
<label>Your full name<input name="name" value="<?= e($_POST['name'] ?? 'Hassan Mohamed Mohamud') ?>" required></label>
<label>Your email (to sign in)<input type="email" name="email" value="<?= e($_POST['email'] ?? '') ?>" required></label>
<label>Password (at least 10 characters)<input type="password" name="password" required minlength="10" autocomplete="new-password"></label>
<label>Public contact email shown on the website<input type="email" name="contact_email" value="<?= e($_POST['contact_email'] ?? 'info@libdexltd.com') ?>"></label>
<button type="submit">Install now</button>
</form></div></body></html>
