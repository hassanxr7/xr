<?php
/**
 * Libdex — SEO: titles, meta tags, Open Graph, structured data (Organization with its subsidiaries,
 * people, brand, WebSite, Breadcrumbs, Services, FAQ), sitemap.xml and robots.txt.
 * The aim: a search for "Libdex" shows libdexltd.com with its main pages underneath (sitelinks).
 */
declare(strict_types=1);

function org_id(): string
{
    return abs_url('') . '#organization';
}

function social_links(): array
{
    $out = [];
    foreach (['facebook', 'linkedin', 'x', 'instagram', 'youtube', 'tiktok'] as $k) {
        if ($v = setting('social_' . $k)) {
            $out[$k] = $v;
        }
    }
    return $out;
}

/** Every official profile of Libdex (social pages, Google Business Profile), for schema sameAs. */
function same_as(): array
{
    return array_values(array_filter(array_merge(social_links(), [setting('gbp_url'), 'https://itrackzen.net'])));
}

/** The core Organization graph shared by every page. */
function schema_organization(): array
{
    $ents = entities();
    $sub = [];
    foreach (['merchants', 'ethiopia'] as $k) {
        $en = $ents[$k];
        $node = [
            '@type' => 'Organization',
            '@id' => abs_url($en['slug']) . '#organization',
            'name' => $en['name'],
            'url' => abs_url($en['slug']),
            'parentOrganization' => ['@id' => org_id()],
            'address' => array_filter(['@type' => 'PostalAddress', 'addressCountry' => $en['country'], 'streetAddress' => $en['address'] ?: null]),
            'areaServed' => $en['country'],
        ];
        if ($en['reg_no']) {
            $node['identifier'] = $en['reg_no'];
        }
        if ($k === 'merchants') {
            $node['brand'] = ['@type' => 'Brand', 'name' => 'iTrackzen', 'url' => 'https://itrackzen.net'];
        }
        $sub[] = $node;
    }
    $people = [];
    foreach (leaders() as $p) {
        $people[] = array_filter([
            '@type' => 'Person',
            'name' => $p['name'],
            'jobTitle' => $p['title'],
            'worksFor' => ['@id' => org_id()],
            'image' => $p['photo'] ? abs_url($p['photo']) : null,
            '@id' => abs_url($p['url']) . '#person',
            'url' => abs_url($p['url']),
            'sameAs' => $p['linkedin'] ? [$p['linkedin']] : null,
        ]);
    }
    $org = [
        '@type' => ['Organization', 'Corporation'],
        '@id' => org_id(),
        'name' => 'Libdex Ltd',
        'legalName' => 'Libdex Ltd',
        'alternateName' => ['Libdex', 'Libdex Group', 'Libdex Logistics', 'Libdex Import and Export', 'LibdexLtd'],
        'url' => abs_url(''),
        'logo' => ['@type' => 'ImageObject', 'url' => abs_url('assets/img/logo-512.png'), 'width' => 512, 'height' => 512],
        'image' => abs_url('assets/img/og.png'),
        'description' => setting('site_description', default_description()),
        'email' => contact_email(),
        'slogan' => setting('tagline', 'Import · Export · Logistics'),
        'knowsAbout' => ['Import', 'Export', 'Freight forwarding', 'Customs clearance', 'Logistics', 'Road transport', 'Fleet management', 'GPS tracking', 'General trading'],
        'areaServed' => ['Kenya', 'Ethiopia', 'East Africa', 'Horn of Africa'],
        'subOrganization' => $sub,
        'brand' => ['@type' => 'Brand', 'name' => 'iTrackzen', 'url' => 'https://itrackzen.net', 'description' => 'Fleet management and GPS tracking'],
        'founder' => [['@type' => 'Person', 'name' => 'Hassan Mohamed Mohamud']],
        'employee' => $people,
        'member' => $people,
        'sameAs' => same_as(),
    ];
    if (setting('contact_phone')) {
        $org['telephone'] = setting('contact_phone');
        $org['contactPoint'] = [[
            '@type' => 'ContactPoint',
            'contactType' => 'customer service',
            'telephone' => setting('contact_phone'),
            'email' => contact_email(),
            'areaServed' => ['KE', 'ET'],
            'availableLanguage' => ['English', 'Somali', 'Swahili', 'Amharic'],
        ]];
    }
    if (setting('hq_address') || setting('hq_country')) {
        $lines = array_values(array_filter(array_map('trim', preg_split('~\R~', (string) setting('hq_address')))));
        $city = count($lines) > 1 ? array_pop($lines) : null;
        $org['address'] = array_filter(['@type' => 'PostalAddress', 'streetAddress' => $lines ? implode(', ', $lines) : null, 'addressLocality' => $city, 'addressCountry' => country_code((string) setting('hq_country')) ?: (setting('hq_country') ?: null)]);
    }
    if ($n = setting('entity_libdex_reg_no')) {
        $org['identifier'] = $n;
    }
    return $org;
}

function schema_website(): array
{
    return [
        '@type' => 'WebSite',
        '@id' => abs_url('') . '#website',
        'url' => abs_url(''),
        'name' => 'Libdex',
        'alternateName' => ['Libdex Ltd', 'libdexltd.com'],
        'publisher' => ['@id' => org_id()],
        'inLanguage' => 'en',
        'potentialAction' => [
            '@type' => 'SearchAction',
            'target' => ['@type' => 'EntryPoint', 'urlTemplate' => abs_url('track') . '?no={search_term_string}'],
            'query-input' => 'required name=search_term_string',
        ],
    ];
}

function schema_breadcrumbs(array $crumbs): array
{
    $items = [['@type' => 'ListItem', 'position' => 1, 'name' => 'Libdex', 'item' => abs_url('')]];
    $i = 2;
    foreach ($crumbs as $name => $path) {
        $items[] = ['@type' => 'ListItem', 'position' => $i++, 'name' => $name, 'item' => abs_url($path)];
    }
    return ['@type' => 'BreadcrumbList', 'itemListElement' => $items];
}

function schema_faq(array $faq): array
{
    return [
        '@type' => 'FAQPage',
        'mainEntity' => array_map(fn ($q) => [
            '@type' => 'Question',
            'name' => $q[0],
            'acceptedAnswer' => ['@type' => 'Answer', 'text' => $q[1]],
        ], $faq),
    ];
}

function default_description(): string
{
    return 'Libdex Ltd is an import, export and logistics company. Through Libdex Merchants Ltd (Kenya), Libdex Import and Export Ltd (Ethiopia) and the iTrackzen GPS fleet-tracking brand, Libdex handles freight forwarding, customs clearance, road transport and trading across East Africa.';
}

/** Renders everything that goes into <head> for SEO. $page: title, description, path, type, image, schema[], noindex */
function seo_head(array $page): string
{
    $title = $page['title'] ?? 'Libdex Ltd — Import, Export & Logistics Company';
    $desc = $page['description'] ?? setting('site_description', default_description());
    $canonical = abs_url($page['path'] ?? '');
    $image = abs_url($page['image'] ?? 'assets/img/og.png');
    $h = [];
    $h[] = '<title>' . e($title) . '</title>';
    $h[] = '<meta name="description" content="' . e($desc) . '">';
    $h[] = '<link rel="canonical" href="' . e($canonical) . '">';
    $h[] = '<meta name="robots" content="' . (!empty($page['noindex']) ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1') . '">';
    $h[] = '<meta property="og:site_name" content="Libdex">';
    $h[] = '<meta property="og:type" content="' . e($page['type'] ?? 'website') . '">';
    $h[] = '<meta property="og:title" content="' . e($page['og_title'] ?? $title) . '">';
    $h[] = '<meta property="og:description" content="' . e($desc) . '">';
    $h[] = '<meta property="og:url" content="' . e($canonical) . '">';
    $h[] = '<meta property="og:image" content="' . e($image) . '">';
    $h[] = '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">';
    $h[] = '<meta property="og:locale" content="' . (($page['lang'] ?? 'en') === 'so' ? 'so_SO' : 'en_GB') . '">';
    foreach ($page['alternates'] ?? [] as $lang => $altPath) {
        $h[] = '<link rel="alternate" hreflang="' . e($lang) . '" href="' . e(abs_url($altPath)) . '">';
    }
    $h[] = '<meta name="twitter:card" content="summary_large_image">';
    $h[] = '<meta name="twitter:title" content="' . e($page['og_title'] ?? $title) . '">';
    $h[] = '<meta name="twitter:description" content="' . e($desc) . '">';
    $h[] = '<meta name="twitter:image" content="' . e($image) . '">';
    if ($v = setting('google_verification')) {
        $h[] = '<meta name="google-site-verification" content="' . e($v) . '">';
    }
    if ($v = setting('bing_verification')) {
        $h[] = '<meta name="msvalidate.01" content="' . e($v) . '">';
    }
    if ($v = setting('yandex_verification')) {
        $h[] = '<meta name="yandex-verification" content="' . e($v) . '">';
    }
    $graph = [schema_organization(), schema_website()];
    foreach ($page['schema'] ?? [] as $s) {
        $graph[] = $s;
    }
    $h[] = '<script type="application/ld+json">' . json_encode(['@context' => 'https://schema.org', '@graph' => $graph], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) . '</script>';
    return implode("\n", $h) . "\n";
}

/** The home page exists in English and Somali; both point at each other (hreflang). */
function hreflang_home(): array
{
    return ['en' => '', 'so' => 'so', 'x-default' => ''];
}

/** All public pages, with priority — used for sitemap.xml and the HTML sitemap. */
function sitemap_pages(): array
{
    $pages = [
        '' => ['Home', '1.0', 'weekly'],
        'about' => ['About Libdex', '0.9', 'monthly'],
        'leadership' => ['Leadership — CEO & Directors', '0.9', 'monthly'],
        'services' => ['Services', '0.9', 'monthly'],
        'group' => ['Group companies', '0.9', 'monthly'],
        'kenya' => ['Libdex Merchants Ltd — Kenya', '0.8', 'monthly'],
        'ethiopia' => ['Libdex Import and Export Ltd — Ethiopia', '0.8', 'monthly'],
        'itrackzen' => ['iTrackzen GPS fleet tracking', '0.8', 'monthly'],
        'track' => ['Track a shipment', '0.7', 'monthly'],
        'quote' => ['Request a quote', '0.8', 'monthly'],
        'contact' => ['Contact', '0.8', 'monthly'],
        'shipping' => ['Shipping routes', '0.9', 'monthly'],
        'news' => ['News & guides', '0.8', 'daily'],
        'partners' => ['Partner with Libdex', '0.8', 'monthly'],
        'careers' => ['Careers', '0.7', 'weekly'],
        'brand' => ['Our new logo', '0.6', 'yearly'],
        'verify' => ['Verify a Libdex document', '0.5', 'yearly'],
        'privacy' => ['Privacy policy', '0.3', 'yearly'],
        'terms' => ['Terms of service', '0.3', 'yearly'],
        'photo-credits' => ['Photo credits', '0.2', 'yearly'],
        'so' => ['Libdex — Soomaali (Somali)', '0.8', 'monthly'],
    ];
    foreach (services() as $slug => $s) {
        $pages['services/' . $slug] = [$s['title'], '0.8', 'monthly'];
    }
    foreach (leaders() as $p) {
        $pages[$p['url']] = [$p['name'] . ' — ' . $p['title'], $p['key'] === 'hassan' ? '0.8' : '0.7', 'monthly'];
    }
    foreach (trade_routes() as $slug => $r) {
        $pages['shipping/' . $slug] = [$r['title'], '0.8', 'monthly'];
    }
    try {
        foreach (array_keys(post_categories()) as $c) {
            $pages['news/category/' . $c] = ['News & guides — ' . post_categories()[$c], '0.5', 'weekly'];
        }
        foreach (published_posts(1000) as $p) {
            $pages[post_url($p)] = [$p['title'], '0.7', 'monthly', substr((string) $p['updated_at'], 0, 10), post_cover($p)];
        }
        foreach (open_jobs() as $j) {
            $pages['careers/' . $j['slug']] = [$j['title'] . ' (job)', '0.6', 'weekly', substr((string) $j['updated_at'], 0, 10)];
        }
    } catch (Throwable $e) {
    }
    return $pages;
}

function render_sitemap_xml(): void
{
    header('Content-Type: application/xml; charset=utf-8');
    $lastmod = date('Y-m-d', (int) max(filemtime(APP_PATH . '/company.php'), filemtime(APP_PATH . '/views/pages.php'), strtotime((string) setting('content_updated_at', '2026-01-01'))));
    echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
    echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">' . "\n";
    $alt = '';
    foreach (hreflang_home() as $lang => $altPath) {
        $alt .= '<xhtml:link rel="alternate" hreflang="' . $lang . '" href="' . e(abs_url($altPath)) . '"/>';
    }
    $images = ['' => ['assets/img/logo-512.png', 'assets/img/og.png'], 'brand' => ['assets/img/logo-512.png', 'assets/img/old-logo.jpg']];
    foreach (port_images() as $img) {
        $images[''][] = $img['src'];
    }
    foreach (leaders() as $p) {
        if ($p['photo']) {
            $images[$p['url']][] = $p['photo'];
            $images['leadership'][] = $p['photo'];
        }
    }
    foreach (['home', 'ship', 'containers', 'truck'] as $k) {
        if (($ph = photo($k)) && $ph['own']) {
            $images[''][] = $ph['src'];
        }
    }
    foreach (photos() as $k => $ph) {
        $images['photo-credits'][] = 'assets/img/photos/' . $k . '-1600.jpg';
    }
    foreach (trade_routes() as $slug => $r) {
        if ($ph = route_photo($r)) {
            $images['shipping/' . $slug][] = $ph['src'];
        }
    }
    foreach (sitemap_pages() as $path => $info) {
        [$name, $prio, $freq] = $info;
        if (!empty($info[4])) {
            $images[$path][] = $info[4];
        }
        $img = '';
        foreach (array_unique($images[$path] ?? []) as $src) {
            $img .= '<image:image><image:loc>' . e(abs_url($src)) . '</image:loc></image:image>';
        }
        echo '  <url><loc>' . e(abs_url($path)) . '</loc><lastmod>' . ($info[3] ?? $lastmod) . '</lastmod><changefreq>' . $freq . '</changefreq><priority>' . $prio . '</priority>' . (in_array($path, hreflang_home(), true) ? $alt : '') . $img . "</url>\n";
    }
    echo "</urlset>\n";
}

function render_robots(): void
{
    header('Content-Type: text/plain; charset=utf-8');
    echo "User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /install/\nDisallow: /track?\nDisallow: /verify/\nDisallow: /portal\nDisallow: /doc/\nDisallow: /uploads/*.php\n\nSitemap: " . abs_url('sitemap.xml') . "\n";
}
