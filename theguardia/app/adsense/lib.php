<?php
/**
 * The Guardia — AdSense readiness add-on.
 *
 * Everything here works on the database only (pages, categories, articles, settings), so it can be added to any
 * installed version of the site without replacing its code. Each change is recorded and can be undone.
 */
defined('APP') || exit;

const ADS_DIR = __DIR__;

/** The five focus sections: slug => [name, description, default image]. */
function ads_focus_categories(): array
{
    return [
        'legal-education'           => ['Legal Education', 'Plain-language guides to courts, legal processes, contracts and consumer rights.', 'courts'],
        'immigration-travel'        => ['Immigration & Travel', 'Practical guides to visas, travel documents, passports and travel insurance.', 'world'],
        'business-entrepreneurship' => ['Business & Entrepreneurship', 'Starting and running a small business: planning, pricing, bookkeeping and customer trust.', 'business'],
        'digital-safety'            => ['Technology & Digital Safety', 'Protect your data, accounts and family online, and avoid scams and phishing.', 'technology'],
        'somalia-east-africa'       => ['Somalia & East Africa', 'Practical insights on business, mobile money, remittances and regional developments.', 'africa'],
    ];
}

/** Pages that must be on the site and linked in the footer. */
function ads_required_pages(): array
{
    return ['about' => 'About Us', 'contact' => 'Contact Us', 'privacy' => 'Privacy Policy', 'terms' => 'Terms & Conditions', 'disclaimer' => 'Disclaimer',
        'editorial-policy' => 'Editorial Policy', 'cookie-policy' => 'Cookie Policy', 'dmca' => 'DMCA & Copyright Policy', 'write-for-us' => 'Write for Us'];
}

function ads_db(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    db()->exec("CREATE TABLE IF NOT EXISTS adsense_changes (
        id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, item_type TEXT NOT NULL, item_id TEXT NOT NULL,
        before TEXT, created_at TEXT NOT NULL)");
    db()->exec('CREATE INDEX IF NOT EXISTS idx_adsense_changes ON adsense_changes(action)');
    $done = true;
}

function ads_record(string $action, string $type, string $id, $before): void
{
    ads_db();
    insert('adsense_changes', ['action' => $action, 'item_type' => $type, 'item_id' => $id, 'before' => json_encode($before), 'created_at' => now()]);
}

function ads_done(string $action): bool
{
    ads_db();
    return (bool) val('SELECT 1 FROM adsense_changes WHERE action = ? LIMIT 1', [$action]);
}

/** Read a content file: [meta array, html body]. */
function ads_read(string $file): array
{
    $s = (string) file_get_contents($file);
    if (!preg_match('~^<!--meta (\{.*?\}) -->\s*~s', $s, $m)) {
        throw new RuntimeException('Bad content file: ' . basename($file));
    }
    return [json_decode($m[1], true) ?: [], substr($s, strlen($m[0]))];
}

/** Fill {{tokens}} in the policy pages with the site's settings (company, emails, address …). */
function ads_tokens(string $html): string
{
    $company = function_exists('legal_company') ? legal_company() : (setting('legal_company') ?: site_name());
    $email = setting('contact_email') ?: ('newsroom@' . (parse_url(site_origin(), PHP_URL_HOST) ?: 'example.com'));
    $legal = setting('legal_email') ?: $email;
    $address = trim(setting('legal_address'));
    $map = [
        '{{site}}' => e(site_name()), '{{company}}' => e($company), '{{email}}' => e($email), '{{legal_email}}' => e($legal),
        '{{domain}}' => e(preg_replace('~^www\.~', '', (string) parse_url(site_origin(), PHP_URL_HOST))), '{{date}}' => date('F j, Y'),
        '{{jurisdiction}}' => e(setting('legal_jurisdiction') ?: 'Canada'),
        '{{address_sentence}}' => $address !== '' ? ', ' . e($address) : '',
        '{{address_line}}' => $address !== '' ? ', ' . e($address) : '',
        '{{address_or_email}}' => $address !== '' ? e($address) : 'Postal address available on request',
    ];
    return strtr($html, $map);
}

// ---------------------------------------------------------------------------
// 1. Policy pages
// ---------------------------------------------------------------------------

function ads_install_pages(): int
{
    $n = 0;
    foreach (glob(ADS_DIR . '/pages/*.html') as $f) {
        [$meta, $body] = ads_read($f);
        $body = ads_tokens($body);
        if (!val("SELECT 1 FROM pages WHERE slug = 'copyright'")) { // the licensing page exists only where the video studio is installed
            $body = str_replace('see our <a href="/copyright">Copyright &amp; licensing</a> page', 'contact us for licensing', $body);
        }
        $slug = $meta['slug'];
        $footer = $slug === 'contact' ? 0 : 1; // the footer already has its own "Contact us" link
        $old = row('SELECT * FROM pages WHERE slug = ?', [$slug]);
        if ($old) {
            if ($old['body'] === $body && $old['title'] === $meta['title'] && (int) $old['in_footer'] === $footer) {
                continue;
            }
            ads_record('pages', 'page', $slug, $old);
            update('pages', ['title' => $meta['title'], 'body' => $body, 'in_footer' => $footer, 'updated_at' => now()], 'id = ?', [$old['id']]);
        } else {
            ads_record('pages', 'page-new', $slug, null);
            insert('pages', ['title' => $meta['title'], 'slug' => $slug, 'body' => $body, 'in_footer' => $footer, 'updated_at' => now()]);
        }
        $n++;
    }
    // The old "Editorial standards" page is replaced by the Editorial Policy: send its address there.
    if ($old = row("SELECT * FROM pages WHERE slug = 'editorial-standards'")) {
        ads_record('pages', 'page-removed', 'editorial-standards', $old);
        q('DELETE FROM pages WHERE id = ?', [$old['id']]);
        insert('redirects', ['from_path' => 'editorial-standards', 'to_path' => 'editorial-policy', 'created_at' => now()], 'INSERT OR REPLACE');
        $n++;
    }
    content_changed();
    return $n;
}

// ---------------------------------------------------------------------------
// 2. Focus sections in the menu
// ---------------------------------------------------------------------------

function ads_setup_categories(): int
{
    $n = 0;
    $pos = -10;
    foreach (ads_focus_categories() as $slug => [$name, $desc, $img]) {
        $c = row('SELECT * FROM categories WHERE slug = ?', [$slug]);
        if (!$c) {
            $id = insert('categories', ['name' => $name, 'slug' => $slug, 'description' => $desc, 'position' => $pos++, 'in_menu' => 1, 'on_home' => 1,
                'image' => is_file(BASE_PATH . '/assets/img/defaults/' . $img . '.jpg') ? 'assets/img/defaults/' . $img . '.jpg' : null, 'created_at' => now()]);
            ads_record('categories', 'category-new', (string) $id, null);
            $n++;
        } elseif (!$c['in_menu'] || !$c['on_home']) {
            ads_record('categories', 'category', (string) $c['id'], $c);
            update('categories', ['in_menu' => 1, 'on_home' => 1], 'id = ?', [$c['id']]);
            $n++;
        }
    }
    // Other sections leave the menu and the home page (their pages stay reachable).
    foreach (rows('SELECT * FROM categories WHERE slug NOT IN (' . placeholders(array_keys(ads_focus_categories())) . ') AND (in_menu = 1 OR on_home = 1)', array_keys(ads_focus_categories())) as $c) {
        ads_record('categories', 'category', (string) $c['id'], $c);
        update('categories', ['in_menu' => 0, 'on_home' => 0], 'id = ?', [$c['id']]);
        $n++;
    }
    content_changed();
    return $n;
}

// ---------------------------------------------------------------------------
// 3. Original guides (imported as "waiting for review")
// ---------------------------------------------------------------------------

function ads_guides(): array
{
    $list = [];
    foreach (glob(ADS_DIR . '/guides/*.html') as $f) {
        [$meta, $body] = ads_read($f);
        $list[$meta['slug']] = ['meta' => $meta, 'body' => $body, 'file' => $f];
    }
    return $list;
}

function ads_import_guides(int $authorId, string $status = 'pending'): array
{
    $guides = ads_guides();
    $cats = [];
    foreach (ads_focus_categories() as $slug => $x) {
        $cats[$slug] = (int) val('SELECT id FROM categories WHERE slug = ?', [$slug]);
    }
    if (in_array(0, $cats, true)) {
        ads_setup_categories();
        foreach ($cats as $slug => $x) {
            $cats[$slug] = (int) val('SELECT id FROM categories WHERE slug = ?', [$slug]);
        }
    }
    $made = $skipped = 0;
    $ids = [];
    foreach ($guides as $slug => $g) {
        if ($id = (int) val('SELECT id FROM articles WHERE slug = ? OR external_id = ?', [$slug, 'guide:' . $slug])) {
            $ids[$slug] = $id;
            $skipped++;
            continue;
        }
        $m = $g['meta'];
        $time = now();
        $id = insert('articles', [
            'title' => $m['title'], 'slug' => $slug, 'standfirst' => $m['standfirst'] ?? '', 'body' => $g['body'], 'category_id' => $cats[$m['category']] ?: null,
            'author_id' => $authorId ?: null, 'status' => $status, 'published_at' => $status === 'published' ? $time : null, 'updated_at' => $time, 'created_at' => $time,
            'word_count' => str_word_count(strip_tags($g['body'])), 'seo_title' => mb_substr($m['title'], 0, 60), 'seo_description' => $m['description'] ?? '',
            'focus_keyword' => mb_strtolower($m['tags'][0] ?? ''), 'external_id' => 'guide:' . $slug, 'lang' => 'en', 'is_breaking' => 0,
        ]);
        if (function_exists('set_article_tags')) {
            set_article_tags($id, $m['tags'] ?? []);
        }
        ads_record('guides', 'article-new', (string) $id, null);
        $ids[$slug] = $id;
        $made++;
    }
    ads_fix_guide_links($ids);
    content_changed();
    return ['created' => $made, 'skipped' => $skipped];
}

/** Guides are evergreen: never shown in the red "Breaking" bar. Returns how many were changed. */
function ads_unbreak_guides(): int
{
    $n = (int) val("SELECT COUNT(*) FROM articles WHERE external_id LIKE 'guide:%' AND is_breaking = 1");
    if ($n) {
        q("UPDATE articles SET is_breaking = 0 WHERE external_id LIKE 'guide:%'");
        content_changed();
    }
    return $n;
}

/** Suggested honest wording for the home page and search results. */
function ads_suggested_description(): array
{
    return ['tagline' => 'Practical guides and independent reporting',
        'site_description' => 'Original, plain-language guides on law, immigration and travel, small business, digital safety, and Somalia and East Africa.'];
}

/** Turn [[slug]] placeholders and links between guides into their current addresses (run again after publishing). */
function ads_fix_guide_links(?array $ids = null): int
{
    $ids = $ids ?? array_column(rows("SELECT id, slug FROM articles WHERE external_id LIKE 'guide:%'"), 'id', 'slug');
    $urls = [];
    foreach ($ids as $slug => $id) {
        if ($t = article((int) $id)) {
            $urls[$slug] = article_url($t);
        }
    }
    $n = 0;
    foreach ($ids as $slug => $id) {
        $a = article((int) $id);
        if (!$a) {
            continue;
        }
        $new = preg_replace_callback('~\[\[([a-z0-9-]+)\]\]|href="[^"]*?/\d{4}/\d{2}/\d{2}/([a-z0-9-]+)"~', function ($m) use ($urls) {
            $slug = ($m[1] ?? '') !== '' ? $m[1] : $m[2];
            $u = $urls[$slug] ?? null;
            if (($m[1] ?? '') !== '') {
                return $u ?? url('search?q=' . rawurlencode(str_replace('-', ' ', $slug)));
            }
            return $u ? 'href="' . $u . '"' : $m[0];
        }, (string) $a['body']);
        if ($new !== $a['body']) {
            q('UPDATE articles SET body = ? WHERE id = ?', [$new, $id]);
            $n++;
        }
    }
    return $n;
}

// ---------------------------------------------------------------------------
// 4. Hide aggregated stories, pause the automatic AI newsroom
// ---------------------------------------------------------------------------

/** Stories copied or summarised from other sites (official releases, RSS feeds). */
function ads_imported_sql(): string
{
    return "(external_id LIKE 'doj:%' OR external_id LIKE 'rss:%' OR (source_url IS NOT NULL AND source_url != '' AND (external_id IS NULL OR external_id NOT LIKE 'guide:%')))";
}

function ads_agent_ids(): array
{
    return array_map('intval', array_column(rows("SELECT id FROM users WHERE email LIKE '%@agents.invalid'"), 'id'));
}

function ads_ai_sql(): string
{
    $ids = ads_agent_ids();
    return "(external_id LIKE 'ai:%'" . ($ids ? ' OR author_id IN (' . implode(',', $ids) . ')' : '') . ')';
}

function ads_hide_imported(): int
{
    ads_db();
    $time = now();
    $ids = array_column(rows("SELECT id FROM articles WHERE status = 'published' AND " . ads_imported_sql()), 'id');
    db()->beginTransaction();
    foreach (array_chunk($ids, 500) as $chunk) {
        $stmt = db()->prepare("INSERT INTO adsense_changes (action, item_type, item_id, before, created_at) VALUES ('imported', 'article-status', ?, '\"published\"', ?)");
        foreach ($chunk as $id) {
            $stmt->execute([(string) $id, $time]);
        }
        q("UPDATE articles SET status = 'draft' WHERE id IN (" . implode(',', array_map('intval', $chunk)) . ')');
    }
    if (setting('imports_auto', '1') === '1') {
        ads_record('imported', 'setting', 'imports_auto', '1');
        save_setting('imports_auto', '0');
    }
    db()->commit();
    content_changed();
    return count($ids);
}

function ads_pause_ai(): int
{
    $ids = array_column(rows("SELECT id FROM articles WHERE status = 'published' AND " . ads_ai_sql()), 'id');
    foreach ($ids as $id) {
        ads_record('ai', 'article-status', (string) $id, 'published');
    }
    if ($ids) {
        q("UPDATE articles SET status = 'pending' WHERE id IN (" . implode(',', array_map('intval', $ids)) . ')');
    }
    if (setting('ai_newsroom_enabled', '0') === '1') {
        ads_record('ai', 'setting', 'ai_newsroom_enabled', '1');
        save_setting('ai_newsroom_enabled', '0');
    }
    foreach (rows("SELECT id FROM ai_assignments WHERE status = 'open'") as $r) {
        ads_record('ai', 'assignment', (string) $r['id'], 'open');
        q("UPDATE ai_assignments SET status = 'paused' WHERE id = ?", [$r['id']]);
    }
    foreach (ads_agent_ids() as $uid) {
        if (val('SELECT status FROM users WHERE id = ?', [$uid]) === 'active') {
            ads_record('ai', 'user-status', (string) $uid, 'active');
            q("UPDATE users SET status = 'inactive' WHERE id = ?", [$uid]);
        }
    }
    content_changed();
    return count($ids);
}

/** Undo one group of changes, newest first. */
function ads_undo(string $action): int
{
    ads_db();
    $n = 0;
    foreach (rows('SELECT * FROM adsense_changes WHERE action = ? ORDER BY id DESC', [$action]) as $c) {
        $before = json_decode((string) $c['before'], true);
        switch ($c['item_type']) {
            case 'article-status':
                q('UPDATE articles SET status = ? WHERE id = ?', [$before, (int) $c['item_id']]);
                break;
            case 'article-new':
                $a = article((int) $c['item_id']);
                if ($a && $a['status'] !== 'published') { // never delete a guide an editor has published
                    q('DELETE FROM articles WHERE id = ?', [$a['id']]);
                }
                break;
            case 'setting':
                save_setting($c['item_id'], (string) $before);
                break;
            case 'assignment':
                q('UPDATE ai_assignments SET status = ? WHERE id = ?', [$before, (int) $c['item_id']]);
                break;
            case 'user-status':
                q('UPDATE users SET status = ? WHERE id = ?', [$before, (int) $c['item_id']]);
                break;
            case 'page':
                update('pages', ['title' => $before['title'], 'body' => $before['body'], 'in_footer' => $before['in_footer']], 'slug = ?', [$c['item_id']]);
                break;
            case 'page-new':
                q('DELETE FROM pages WHERE slug = ?', [$c['item_id']]);
                break;
            case 'page-removed':
                unset($before['id']);
                insert('pages', $before, 'INSERT OR REPLACE');
                q('DELETE FROM redirects WHERE from_path = ?', [$c['item_id']]);
                break;
            case 'category':
                update('categories', ['in_menu' => $before['in_menu'], 'on_home' => $before['on_home']], 'id = ?', [(int) $c['item_id']]);
                break;
            case 'category-new':
                if (!val('SELECT 1 FROM articles WHERE category_id = ? LIMIT 1', [(int) $c['item_id']])) {
                    q('DELETE FROM categories WHERE id = ?', [(int) $c['item_id']]);
                }
                break;
        }
        q('DELETE FROM adsense_changes WHERE id = ?', [$c['id']]);
        $n++;
    }
    content_changed();
    return $n;
}

// ---------------------------------------------------------------------------
// 5. Readiness checks
// ---------------------------------------------------------------------------

/** Internal links in published stories and pages that lead nowhere. Returns [[where, href], …]. */
function ads_broken_links(int $limit = 2000): array
{
    $host = (string) parse_url(site_origin(), PHP_URL_HOST);
    $known = ['', 'contact', 'search', 'latest', 'feed', 'sitemap.xml', 'robots.txt', 'ads.txt', 'photos', 'studio', 'archive', 'manifest.webmanifest', 'admin'];
    $bad = [];
    $check = function (string $where, string $html) use (&$bad, $host, $known) {
        if (!preg_match_all('~href="([^"#]*)~i', $html, $m)) {
            return;
        }
        foreach (array_unique($m[1]) as $href) {
            if (preg_match('~^(mailto|tel|javascript):~i', $href) || $href === '') {
                continue;
            }
            if (preg_match('~^https?://~i', $href)) {
                $h = preg_replace('~^www\.~', '', strtolower((string) parse_url($href, PHP_URL_HOST)));
                if ($h !== preg_replace('~^www\.~', '', strtolower($host))) {
                    continue; // external links are not checked here
                }
            }
            $path = trim((string) parse_url($href, PHP_URL_PATH), '/');
            $base = trim(base_url(), '/');
            if ($base !== '' && strpos($path, $base) === 0) {
                $path = trim(substr($path, strlen($base)), '/');
            }
            if (strpos($href, '[[') !== false) {
                $bad[] = [$where, $href];
                continue;
            }
            $first = explode('/', $path)[0];
            $ok = in_array($path, $known, true) || in_array($first, ['feed', 'archive', 'assets', 'uploads', 'studio', 'photos', 'sitemap', 'search'], true)
                || preg_match('~^sitemap~', $path)
                || (preg_match('~^\d{4}/\d{2}/\d{2}/([a-z0-9\-]+)$~', $path, $am) && val("SELECT 1 FROM articles WHERE slug = ? AND status = 'published'", [$am[1]]))
                || (preg_match('~^tag/([a-z0-9\-]+)$~', $path, $tm) && val('SELECT 1 FROM tags WHERE slug = ?', [$tm[1]]))
                || (preg_match('~^author/([a-z0-9\-]+)$~', $path, $um) && val("SELECT 1 FROM users WHERE slug = ? AND status = 'active'", [$um[1]]))
                || val('SELECT 1 FROM categories WHERE slug = ?', [$path]) || val('SELECT 1 FROM pages WHERE slug = ?', [$path])
                || val('SELECT 1 FROM redirects WHERE from_path = ?', [$path]);
            if (!$ok) {
                $bad[] = [$where, $href];
            }
        }
    };
    foreach (rows("SELECT id, title, slug, body, published_at, created_at FROM articles WHERE status = 'published' ORDER BY id DESC LIMIT ?", [$limit]) as $a) {
        $check($a['title'], (string) $a['body']);
    }
    foreach (rows('SELECT title, body FROM pages') as $p) {
        $check('Page: ' . $p['title'], (string) $p['body']);
    }
    return $bad;
}

/** [status ok|warn|fail, title, detail, fix-hint] for each check. */
function ads_checks(): array
{
    $c = [];
    $add = function (string $st, string $title, string $detail = '') use (&$c) {
        $c[] = [$st, $title, $detail];
    };
    $pub = "status = 'published'";
    $origin = site_origin();
    $add(strpos($origin, 'https://') === 0 ? 'ok' : 'fail', 'HTTPS', $origin);

    // Pages
    $missing = $thin = $notFooter = [];
    foreach (ads_required_pages() as $slug => $title) {
        $p = row('SELECT * FROM pages WHERE slug = ?', [$slug]);
        if (!$p) {
            $missing[] = $title;
            continue;
        }
        if ($slug !== 'contact' && str_word_count(strip_tags((string) $p['body'])) < 150) {
            $thin[] = $title;
        }
        if (!$p['in_footer'] && $slug !== 'contact') {
            $notFooter[] = $title;
        }
    }
    $add($missing ? 'fail' : ($thin || $notFooter ? 'warn' : 'ok'), 'Legal and trust pages in the footer',
        $missing ? 'Missing: ' . implode(', ', $missing) : ($thin ? 'Too short: ' . implode(', ', $thin) : ($notFooter ? 'Not in footer: ' . implode(', ', $notFooter) : count(ads_required_pages()) . ' pages present')));
    $coming = (int) val("SELECT COUNT(*) FROM pages WHERE body LIKE '%coming soon%' OR body LIKE '%under construction%' OR TRIM(COALESCE(body, '')) = ''");
    $add($coming ? 'fail' : 'ok', 'No empty or “coming soon” pages', $coming ? "$coming page(s)" : '');

    // Content
    $original = (int) val("SELECT COUNT(*) FROM articles WHERE $pub AND NOT " . ads_imported_sql() . ' AND NOT ' . ads_ai_sql() . ' AND word_count >= 600');
    $waiting = (int) val("SELECT COUNT(*) FROM articles WHERE status IN ('pending', 'draft') AND external_id LIKE 'guide:%'");
    $add($original >= 25 ? 'ok' : 'fail', 'At least 25 original, reviewed long-form articles published',
        "$original published" . ($waiting ? " · $waiting guides waiting for review (Stories → Waiting for review)" : ''));
    $imp = (int) val("SELECT COUNT(*) FROM articles WHERE $pub AND " . ads_imported_sql());
    $add($imp ? 'fail' : 'ok', 'No copied or aggregated stories on the public site', $imp ? fmt_num($imp) . ' imported stories are public' : '');
    $ai = (int) val("SELECT COUNT(*) FROM articles WHERE $pub AND " . ads_ai_sql());
    $add($ai ? 'fail' : 'ok', 'No stories published under AI personas', $ai ? "$ai stories by Alex / Kristov Joi / David Mario" : '');
    $add(setting('ai_newsroom_enabled', '0') === '1' ? 'warn' : 'ok', 'Automatic AI publishing paused', setting('ai_newsroom_enabled', '0') === '1' ? 'The AI newsroom still publishes on its own' : '');
    $add(setting('imports_auto', '1') === '1' ? 'warn' : 'ok', 'Automatic imports paused', setting('imports_auto', '1') === '1' ? 'New imported stories are still published by cron' : '');
    $brk = (int) val("SELECT COUNT(*) FROM articles WHERE $pub AND is_breaking = 1 AND external_id LIKE 'guide:%'");
    $add($brk ? 'fail' : 'ok', 'Guides are not labelled “Breaking”', $brk ? "$brk guides show in the Breaking bar — press “Refresh links between guides”" : '');
    $thinA = (int) val("SELECT COUNT(*) FROM articles WHERE $pub AND word_count < 300");
    $add($thinA ? 'warn' : 'ok', 'No thin articles (under 300 words)', $thinA ? "$thinA published" : '');
    $dup = (int) val("SELECT COUNT(*) FROM (SELECT LOWER(title) t FROM articles WHERE $pub GROUP BY t HAVING COUNT(*) > 1)");
    $add($dup ? 'warn' : 'ok', 'No duplicate article titles', $dup ? "$dup titles used more than once" : '');

    // Sections
    $empty = array_column(rows("SELECT c.name FROM categories c WHERE c.in_menu = 1 AND NOT EXISTS (SELECT 1 FROM articles a WHERE a.category_id = c.id AND a.$pub)"), 'name');
    $add($empty ? 'fail' : 'ok', 'No empty sections in the menu', $empty ? implode(', ', $empty) : '');
    $menu = (int) val('SELECT COUNT(*) FROM categories WHERE in_menu = 1 AND parent_id IS NULL');
    $add($menu >= 3 && $menu <= 8 ? 'ok' : 'warn', 'A few clear sections in the menu', "$menu sections");

    // Authors
    $noBio = array_column(rows("SELECT DISTINCT u.name FROM users u JOIN articles a ON a.author_id = u.id AND a.$pub WHERE COALESCE(u.bio, '') = '' OR u.email LIKE '%@agents.invalid'"), 'name');
    $add($noBio ? 'fail' : 'ok', 'Every author has a real name and bio', $noBio ? 'Missing bio: ' . implode(', ', $noBio) : '');
    $noPic = array_column(rows("SELECT DISTINCT u.name FROM users u JOIN articles a ON a.author_id = u.id AND a.$pub WHERE COALESCE(u.avatar, '') = ''"), 'name');
    $add($noPic ? 'warn' : 'ok', 'Author photos', $noPic ? 'No photo: ' . implode(', ', $noPic) : '');

    // Links
    $broken = ads_broken_links();
    $add($broken ? 'fail' : 'ok', 'No broken internal links', $broken ? count($broken) . ' found (list below)' : 'Published stories and pages checked');

    // Honesty and technical
    $claims = trim(setting('tagline') . ' ' . setting('site_description') . ' ' . setting('footer_note'));
    $add(preg_match('~since\s+20(0|1)\d|20\d\d\s*(–|-)\s*present~i', $claims) ? 'warn' : 'ok', 'No unverifiable claims about the site’s history', $claims);
    $add(adsense_client() !== '' ? 'ok' : 'fail', 'AdSense code installed (publisher ID set)', adsense_client() ?: 'Settings → Advertising');
    $add(setting('google_verification') !== '' ? 'ok' : 'warn', 'Google Search Console verification', setting('google_verification') !== '' ? 'Verification code set' : 'Add the code in Settings → SEO, then verify and submit sitemap.xml');
    $ads = (int) val("SELECT COUNT(*) FROM ads WHERE active = 1");
    $add($ads <= 6 ? 'ok' : 'warn', 'Moderate number of ad placements', "$ads active ad slots");
    return $c;
}
