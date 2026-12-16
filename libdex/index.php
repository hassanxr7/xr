<?php
/** Libdex Ltd — public website front controller. */
declare(strict_types=1);

require __DIR__ . '/app/bootstrap.php';
require APP_PATH . '/views/layout.php';
require APP_PATH . '/views/pages.php';

$path = trim((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH), '/');
$prefix = trim((string) parse_url((string) config('base_url', ''), PHP_URL_PATH), '/');
if ($prefix !== '' && str_starts_with($path, $prefix)) {
    $path = trim(substr($path, strlen($prefix)), '/');
}
$path = preg_replace('~^index\.php/?~', '', $path);

// One address per page: drop trailing slashes and upper-case letters.
if ($path !== '' && (str_ends_with((string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/') || $path !== strtolower($path))) {
    $qs = $_SERVER['QUERY_STRING'] ?? '';
    redirect(strtolower($path) . ($qs !== '' ? '?' . $qs : ''), 301);
}

$aliases = [
    'about-us' => 'about', 'our-team' => 'leadership', 'team' => 'leadership', 'management' => 'leadership', 'directors' => 'leadership', 'ceo' => 'leadership',
    'libdex-merchants' => 'kenya', 'libdex-merchants-ltd' => 'kenya', 'libdex-kenya' => 'kenya',
    'libdex-import-and-export' => 'ethiopia', 'libdex-import-export' => 'ethiopia', 'libdex-ethiopia' => 'ethiopia',
    'tracking' => 'track', 'logo' => 'brand', 'new-logo' => 'brand', 'hassan-mohamed-mohamud' => 'leadership/hassan-mohamed-mohamud', 'liban-mire-hashi' => 'leadership/liban-mire-hashi', 'ahmed-omar-nimale' => 'leadership/ahmed-omar-nimale', 'contact-us' => 'contact', 'get-a-quote' => 'quote', 'companies' => 'group',
];
if (isset($aliases[$path])) {
    redirect($aliases[$path], 301);
}

switch (true) {
    case $path === '':
        page_home();
        break;
    case $path === 'about':
        page_about();
        break;
    case $path === 'leadership':
        page_leadership();
        break;
    case $path === 'services':
        page_services();
        break;
    case (bool) preg_match('~^services/([a-z0-9-]+)$~', $path, $m) && isset(services()[$m[1]]):
        page_service($m[1]);
        break;
    case (bool) preg_match('~^leadership/([a-z0-9-]+)$~', $path, $m) && leader_by_slug($m[1]):
        page_leader(leader_by_slug($m[1]));
        break;
    case $path === 'brand':
        page_brand();
        break;
    case $path === 'group':
        page_group();
        break;
    case $path === 'kenya':
        page_entity('merchants');
        break;
    case $path === 'ethiopia':
        page_entity('ethiopia');
        break;
    case $path === 'itrackzen':
        page_itrackzen();
        break;
    case $path === 'track':
        page_track();
        break;
    case $path === 'quote':
        page_quote();
        break;
    case $path === 'contact':
        page_contact();
        break;
    case $path === 'verify':
        page_verify();
        break;
    case (bool) preg_match('~^verify/([a-z0-9-]+)$~', $path, $m):
        page_verify($m[1]);
        break;
    case $path === 'privacy' || $path === 'terms':
        page_legal($path);
        break;
    case $path === 'sitemap':
        page_sitemap_html();
        break;
    case $path === 'sitemap.xml':
        render_sitemap_xml();
        break;
    case $path === 'robots.txt':
        render_robots();
        break;
    default:
        page_404();
}
