<?php
/**
 * Libdex Ltd — bootstrap. Required by every entry point (index.php, admin/*).
 * Plain PHP 8.1+ and SQLite: runs on Hostinger shared hosting without Composer or MySQL.
 */
declare(strict_types=1);

define('APP', true);
define('APP_VERSION', '1.4.0');
define('BASE_PATH', dirname(__DIR__));
define('APP_PATH', __DIR__);
define('STORAGE_PATH', APP_PATH . '/storage');
define('UPLOAD_PATH', BASE_PATH . '/uploads');

require APP_PATH . '/helpers.php';
require APP_PATH . '/company.php';
require APP_PATH . '/seo.php';
require APP_PATH . '/letters.php';
require APP_PATH . '/payroll.php';
require APP_PATH . '/document.php';
require APP_PATH . '/content.php';
require APP_PATH . '/mail.php';
require APP_PATH . '/portal.php';

$configFile = APP_PATH . '/config.php';
if (!is_file($configFile)) {
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, "Not installed yet: open /install/ in your browser first.\n");
        exit(1);
    }
    header('Location: ' . url('install/'));
    exit;
}
$GLOBALS['config'] = require $configFile;

error_reporting(config('debug') ? E_ALL : (E_ALL & ~E_DEPRECATED & ~E_NOTICE));
ini_set('display_errors', config('debug') ? '1' : '0');
ini_set('log_errors', '1');
@mkdir(STORAGE_PATH . '/logs', 0775, true);
ini_set('error_log', STORAGE_PATH . '/logs/error.log');

set_exception_handler(function (Throwable $e) {
    error_log($e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, (string) $e . "\n");
        exit(1);
    }
    if (!headers_sent()) {
        http_response_code(500);
    }
    if (config('debug')) {
        echo '<pre>' . htmlspecialchars((string) $e) . '</pre>';
    } else {
        echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Error</title>'
            . '<div style="font-family:system-ui,sans-serif;max-width:520px;margin:12vh auto;padding:24px;text-align:center">'
            . '<h1 style="font-size:22px">Something went wrong</h1><p style="color:#555">Please try again in a moment.</p>'
            . '<p><a href="' . htmlspecialchars(url('')) . '">&larr; Home</a></p></div>';
    }
    exit;
});

date_default_timezone_set(setting('timezone', 'Africa/Nairobi') ?: 'Africa/Nairobi');
migrate();

header_remove('X-Powered-By');
if (PHP_SAPI !== 'cli') {
    ob_start(); // lets pages start the session (forms, CSRF) after they began writing HTML
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('X-Frame-Options: SAMEORIGIN');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
}
