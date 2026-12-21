<?php
/** Libdex Ltd — public website front controller. */
declare(strict_types=1);

require __DIR__ . '/app/bootstrap.php';
require APP_PATH . '/views/layout.php';
require APP_PATH . '/views/pages.php';
require APP_PATH . '/views/pages2.php';
require APP_PATH . '/views/portal.php';
require APP_PATH . '/views/somali.php';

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
    'tracking' => 'track', 'logo' => 'brand', 'new-logo' => 'brand', 'hassan-mohamed-mohamud' => 'leadership/hassan-mohamed-mohamud', 'liban-mire-hashi' => 'leadership/liban-mire-hashi', 'ahmed-omar-nimale' => 'leadership/ahmed-omar-nimale', 'contact-us' => 'contact', 'blog' => 'news', 'insights' => 'news', 'guides' => 'news/category/guide', 'jobs' => 'careers', 'vacancies' => 'careers', 'partner' => 'partners', 'partnership' => 'partners', 'partnerships' => 'partners', 'become-a-partner' => 'partners', 'partner-with-us' => 'partners', 'routes' => 'shipping', 'shipping-routes' => 'shipping', 'rss' => 'feed.xml', 'feed' => 'feed.xml', 'get-a-quote' => 'quote', 'companies' => 'group', 'customer-portal' => 'portal', 'client-portal' => 'portal', 'my-account' => 'portal', 'account' => 'portal', 'somali' => 'so', 'soomaali' => 'so', 'af-soomaali' => 'so',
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
    case $path === 'news':
        page_news();
        break;
    case (bool) preg_match('~^news/category/([a-z]+)$~', $path, $m) && isset(post_categories()[$m[1]]):
        page_news($m[1]);
        break;
    case (bool) preg_match('~^news/([a-z0-9-]+)$~', $path, $m) && ($post = row("SELECT * FROM posts WHERE slug = ? AND status = 'published' AND published_at <= ?", [$m[1], now()])):
        page_post($post);
        break;
    case $path === 'shipping':
        page_routes();
        break;
    case (bool) preg_match('~^shipping/([a-z0-9-]+)$~', $path, $m) && isset(trade_routes()[$m[1]]):
        page_route($m[1]);
        break;
    case $path === 'careers':
        page_careers();
        break;
    case (bool) preg_match('~^careers/([a-z0-9-]+)$~', $path, $m) && ($job = row("SELECT * FROM jobs WHERE slug = ? AND status <> 'draft'", [$m[1]])):
        page_job($job);
        break;
    case $path === 'partners':
        page_partners();
        break;
    case $path === 'photo-credits':
        page_photo_credits();
        break;
    case $path === 'portal' || str_starts_with($path, 'portal/'):
        portal_route(substr($path, 7));
        break;
    case (bool) preg_match('~^doc/invoice/([a-z0-9]+)$~', $path, $m):
        public_invoice($m[1]);
        break;
    case (bool) preg_match('~^doc/payslip/([a-z0-9]+)$~', $path, $m):
        public_payslip($m[1]);
        break;
    case $path === 'so':
        page_somali();
        break;
    case $path === 'feed.xml':
        render_feed();
        break;
    case $path === indexnow_key() . '.txt':
        header('Content-Type: text/plain; charset=utf-8');
        echo indexnow_key();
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
