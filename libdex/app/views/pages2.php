<?php
/**
 * Libdex — more public pages: News & guides, shipping routes, careers, partnerships, photo credits.
 */
declare(strict_types=1);

/* ================================================================ NEWS & GUIDES */

function post_card(array $p): void
{
    $cover = post_cover($p);
    ?>
<article class="card post-card">
  <a class="post-thumb" href="<?= e(url(post_url($p))) ?>" tabindex="-1" aria-hidden="true"><img src="<?= e(url($cover)) ?>" alt="" loading="lazy" decoding="async" width="800" height="450"></a>
  <div class="post-card-body">
    <p class="post-meta"><span class="chip"><?= e(post_categories()[$p['category']] ?? 'News') ?></span> <time datetime="<?= e(substr((string) $p['published_at'], 0, 10)) ?>"><?= e(fmt_date($p['published_at'])) ?></time></p>
    <h3><a href="<?= e(url(post_url($p))) ?>"><?= e($p['title']) ?></a></h3>
    <p><?= e($p['excerpt'] !== '' ? $p['excerpt'] : mb_strimwidth(rich_plain($p['body']), 0, 170, '…')) ?></p>
    <a class="more" href="<?= e(url(post_url($p))) ?>">Read more <?= icon('arrow', 16) ?></a>
  </div>
</article>
<?php
}

function page_news(string $cat = ''): void
{
    $per = 12;
    $pg = max(1, (int) get('page', '1'));
    $cats = post_categories();
    $where = "status = 'published' AND published_at <= ?" . ($cat !== '' ? ' AND category = ?' : '');
    $args = $cat !== '' ? [now(), $cat] : [now()];
    $total = (int) val("SELECT COUNT(*) FROM posts WHERE $where", $args);
    $posts = published_posts($per, ($pg - 1) * $per, $cat);
    $path = $cat !== '' ? 'news/category/' . $cat : 'news';
    $title = $cat !== '' ? $cats[$cat] . ' — Libdex News & Guides' : 'News & Guides — Import, Export and Logistics | Libdex';
    page_header([
        'title' => $title . ($pg > 1 ? ' · Page ' . $pg : ''),
        'description' => 'News from Libdex Ltd and practical guides on importing, exporting, customs clearance, freight and GPS fleet tracking in Kenya, Ethiopia and East Africa.',
        'path' => $path . ($pg > 1 ? '?page=' . $pg : ''),
        'schema' => [
            schema_breadcrumbs($cat !== '' ? ['News & guides' => 'news', $cats[$cat] => $path] : ['News & guides' => 'news']),
            ['@type' => 'CollectionPage', 'name' => $title, 'url' => abs_url($path), 'isPartOf' => ['@id' => abs_url('') . '#website'],
             'mainEntity' => ['@type' => 'ItemList', 'itemListElement' => array_map(fn ($p, $i) => ['@type' => 'ListItem', 'position' => $i + 1, 'url' => abs_url(post_url($p)), 'name' => $p['title']], $posts, array_keys($posts))]],
        ],
    ]);
    page_hero('News & guides', $cat !== '' ? $cats[$cat] : 'News & guides', 'Company news from Libdex and practical guides for importers, exporters and fleet owners in East Africa.', $cat !== '' ? ['News & guides' => 'news', $cats[$cat] => $path] : ['News & guides' => 'news'], '', 'containers');
    ?>
<section class="section">
  <div class="wrap">
    <nav class="pill-tabs" aria-label="Categories">
      <a href="<?= e(url('news')) ?>"<?= $cat === '' ? ' aria-current="page"' : '' ?>>All</a>
      <?php foreach ($cats as $k => $label): ?><a href="<?= e(url('news/category/' . $k)) ?>"<?= $cat === $k ? ' aria-current="page"' : '' ?>><?= e($label) ?></a><?php endforeach; ?>
      <a href="<?= e(url('feed.xml')) ?>" class="rss"><?= icon('doc', 15) ?> RSS</a>
    </nav>
    <?php if (!$posts): ?>
      <p class="empty-note">No articles here yet.</p>
    <?php else: ?>
      <div class="post-grid">
        <?php foreach ($posts as $p) { post_card($p); } ?>
      </div>
      <?php if ($total > $per): ?>
        <nav class="pager-site" aria-label="Pages">
          <?php for ($i = 1; $i <= (int) ceil($total / $per); $i++): ?>
            <a href="<?= e(url($path) . ($i > 1 ? '?page=' . $i : '')) ?>"<?= $i === $pg ? ' aria-current="page"' : '' ?>><?= $i ?></a>
          <?php endfor; ?>
        </nav>
      <?php endif; ?>
    <?php endif; ?>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function page_post(array $p): void
{
    if (!preg_match('~bot|crawl|spider|slurp|preview~i', $_SERVER['HTTP_USER_AGENT'] ?? '')) {
        q('UPDATE posts SET views = views + 1 WHERE id = ?', [$p['id']]);
    }
    $author = post_author($p);
    $cover = post_cover($p);
    $desc = $p['meta_description'] !== '' ? $p['meta_description'] : ($p['excerpt'] !== '' ? $p['excerpt'] : mb_strimwidth(rich_plain($p['body']), 0, 158, '…'));
    $path = post_url($p);
    $catLabel = post_categories()[$p['category']] ?? 'News';
    $toc = $p['category'] === 'guide' ? headings_toc($p['body']) : [];
    $authorNode = $author['person']
        ? ['@type' => 'Person', 'name' => $author['name'], 'url' => abs_url($author['url']), 'jobTitle' => $author['title']]
        : ['@type' => 'Organization', 'name' => 'Libdex Ltd', 'url' => abs_url('')];
    page_header([
        'title' => ($p['meta_title'] !== '' ? $p['meta_title'] : $p['title']) . ' | Libdex',
        'og_title' => $p['title'],
        'description' => $desc,
        'path' => $path,
        'type' => 'article',
        'image' => $cover,
        'schema' => [
            schema_breadcrumbs(['News & guides' => 'news', $catLabel => 'news/category/' . $p['category'], $p['title'] => $path]),
            [
                '@type' => $p['category'] === 'guide' ? 'Article' : 'NewsArticle',
                '@id' => abs_url($path) . '#article',
                'headline' => mb_substr($p['title'], 0, 110),
                'description' => $desc,
                'image' => [abs_url($cover)],
                'datePublished' => date('c', strtotime((string) $p['published_at'])),
                'dateModified' => date('c', strtotime((string) $p['updated_at'])),
                'author' => $authorNode,
                'publisher' => ['@id' => org_id()],
                'mainEntityOfPage' => abs_url($path),
                'articleSection' => $catLabel,
                'wordCount' => str_word_count(rich_plain($p['body'])),
                'inLanguage' => 'en',
            ],
        ],
    ]);
    $share = urlencode(abs_url($path));
    $shareT = urlencode($p['title']);
    ?>
<article class="post">
  <header class="post-hero">
    <div class="hero-bg" aria-hidden="true"></div>
    <div class="wrap narrow">
      <?= breadcrumbs(['News & guides' => 'news', $catLabel => 'news/category/' . $p['category'], $p['title'] => $path]) ?>
      <p class="eyebrow"><?= e($catLabel) ?></p>
      <h1><?= e($p['title']) ?></h1>
      <p class="post-byline">
        <?php if ($author['person']): ?><a href="<?= e(url($author['url'])) ?>"><?= e($author['name']) ?></a><?php else: ?><?= e($author['name']) ?><?php endif; ?>
        · <time datetime="<?= e(date('c', strtotime((string) $p['published_at']))) ?>"><?= e(fmt_date($p['published_at'])) ?></time>
        · <?= reading_minutes($p['body']) ?> min read
      </p>
    </div>
  </header>
  <div class="wrap narrow post-body">
    <figure class="post-cover"><img src="<?= e(url($cover)) ?>" alt="<?= e($p['cover_alt'] !== '' ? $p['cover_alt'] : $p['title']) ?>" width="1600" height="900" fetchpriority="high"></figure>
    <?php if ($p['excerpt'] !== ''): ?><p class="lead-dark"><?= e($p['excerpt']) ?></p><?php endif; ?>
    <?php if (count($toc) >= 3): ?>
      <nav class="toc card" aria-label="On this page"><strong>On this page</strong><ol><?php foreach ($toc as $h): ?><li><a href="#<?= e(slugify($h)) ?>"><?= e(str_replace('**', '', $h)) ?></a></li><?php endforeach; ?></ol></nav>
    <?php endif; ?>
    <div class="prose"><?= rich_text($p['body']) ?></div>
    <div class="share">
      <span>Share:</span>
      <a href="https://wa.me/?text=<?= $shareT ?>%20<?= $share ?>" target="_blank" rel="noopener"><?= icon('whatsapp', 18) ?> WhatsApp</a>
      <a href="https://www.linkedin.com/sharing/share-offsite/?url=<?= $share ?>" target="_blank" rel="noopener"><?= icon('linkedin', 18) ?> LinkedIn</a>
      <a href="https://www.facebook.com/sharer/sharer.php?u=<?= $share ?>" target="_blank" rel="noopener"><?= icon('facebook', 18) ?> Facebook</a>
      <a href="https://x.com/intent/post?text=<?= $shareT ?>&amp;url=<?= $share ?>" target="_blank" rel="noopener"><?= icon('x', 18) ?> X</a>
    </div>
  </div>
</article>
<?php
    $related = rows("SELECT * FROM posts WHERE status = 'published' AND published_at <= ? AND id <> ? ORDER BY (category = ?) DESC, published_at DESC LIMIT 3", [now(), $p['id'], $p['category']]);
    if ($related): ?>
<section class="section alt">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow">Keep reading</p><h2>More from Libdex</h2></div>
    <div class="post-grid"><?php foreach ($related as $r) { post_card($r); } ?></div>
  </div>
</section>
<?php endif;
    cta_band();
    page_footer();
}

/* ================================================================ SHIPPING ROUTES */

function route_flags(array $r): string
{
    return '<span class="route-flags">' . flag(strtolower($r['flags'][0])) . '<span class="tr-arrow">' . icon('arrow', 16) . '</span>' . flag(strtolower($r['flags'][1])) . '</span>';
}

function route_cards(?string $skip = null): void
{
    echo '<div class="route-grid">';
    foreach (trade_routes() as $slug => $r) {
        if ($slug === $skip) {
            continue;
        }
        $ph = route_photo($r);
        ?>
<a class="card route-card" href="<?= e(url('shipping/' . $slug)) ?>">
  <span class="route-img"><?= $ph ? photo_img($ph['key'], '', '(max-width: 760px) 100vw, 380px') : '<img src="' . e(url('assets/img/ports/port-of-' . (in_array($r['to'], ['Somalia'], true) ? 'mogadishu' : 'mombasa') . '.svg')) . '" alt="" loading="lazy" width="1920" height="1080">' ?></span>
  <span class="route-card-body">
    <?= route_flags($r) ?>
    <strong><?= e($r['title']) ?></strong>
    <span><?= e(mb_strimwidth($r['short'], 0, 120, '…')) ?></span>
  </span>
</a>
<?php
    }
    echo '</div>';
}

function page_routes(): void
{
    $routes = trade_routes();
    page_header([
        'title' => 'Shipping Routes — China, Dubai, Kenya, Ethiopia, Somalia | Libdex',
        'description' => 'Libdex shipping routes: China and Dubai to Kenya, Ethiopia and Somalia, Djibouti to Addis Ababa, Kenya to Ethiopia and Mombasa to Mogadishu. Freight, customs clearance and delivery.',
        'path' => 'shipping',
        'schema' => [schema_breadcrumbs(['Shipping routes' => 'shipping']), [
            '@type' => 'ItemList',
            'itemListElement' => array_map(fn ($slug, $i) => ['@type' => 'ListItem', 'position' => $i + 1, 'url' => abs_url('shipping/' . $slug), 'name' => $routes[$slug]['title']], array_keys($routes), array_keys(array_keys($routes))),
        ]],
    ]);
    page_hero('Shipping routes', 'Where Libdex moves your cargo', 'The trade lanes our customers use most — from suppliers in China and the UAE to Kenya, Ethiopia and Somalia, and across the borders between them.', ['Shipping routes' => 'shipping'], '', 'ship');
    ?>
<section class="section">
  <div class="wrap">
    <?php route_cards(); ?>
    <p class="center muted" style="margin-top:30px">Your route is not listed? We ship to and from many more places. <a href="<?= e(url('quote')) ?>">Ask for a quotation</a>.</p>
  </div>
</section>
<?php
    ports_section();
    cta_band();
    page_footer();
}

function page_route(string $slug): void
{
    $r = trade_routes()[$slug];
    $path = 'shipping/' . $slug;
    $ph = route_photo($r);
    page_header([
        'title' => $r['title'] . ' — Freight, Customs & Delivery | Libdex',
        'description' => $r['short'],
        'path' => $path,
        'image' => $ph['src'] ?? null,
        'schema' => array_values(array_filter([
            schema_breadcrumbs(['Shipping routes' => 'shipping', $r['title'] => $path]),
            [
                '@type' => 'Service',
                'name' => $r['title'],
                'serviceType' => 'Freight forwarding and customs clearance',
                'description' => $r['intro'],
                'provider' => ['@id' => org_id()],
                'areaServed' => [['@type' => 'Country', 'name' => $r['from']], ['@type' => 'Country', 'name' => $r['to']]],
                'url' => abs_url($path),
                'image' => $ph ? abs_url($ph['src']) : null,
            ],
            schema_faq($r['faq']),
            $ph ? schema_photo($ph['key']) : null,
        ])),
    ]);
    page_hero('Shipping route', $r['title'], $r['short'], ['Shipping routes' => 'shipping', $r['title'] => $path], route_flags($r), $ph['key'] ?? '');
    $svc = services();
    ?>
<section class="section">
  <div class="wrap with-aside">
    <div class="prose">
      <p class="lead-dark"><?= e($r['intro']) ?></p>
      <div class="route-facts">
        <div><h3><?= icon('pin', 20) ?> Gateways</h3><ul><?php foreach ($r['gateways'] as $g): ?><li><?= e($g) ?></li><?php endforeach; ?></ul></div>
        <div><h3><?= icon('ship', 20) ?> How it travels</h3><ul><?php foreach ($r['modes'] as $m): ?><li><?= e($m) ?></li><?php endforeach; ?></ul></div>
      </div>
      <h2>Documents you will need</h2>
      <ul class="ticks"><?php foreach ($r['docs'] as $d): ?><li><?= icon('check', 18) ?> <span><?= e($d) ?></span></li><?php endforeach; ?></ul>
      <p class="small muted">Requirements change from time to time and depend on the product. Libdex checks the current rules for your goods before they are shipped.</p>
      <h2>How Libdex handles it</h2>
      <ol class="step-list"><?php foreach ($r['steps'] as $st): ?><li><?= e($st) ?></li><?php endforeach; ?></ol>
      <?php if ($ph): ?><figure class="port-card inline"><?= photo_img($ph['key'], '', '(max-width: 900px) 100vw, 760px') ?><figcaption><strong><?= e($ph['title']) ?></strong><?= photo_credit($ph['key']) ?></figcaption></figure><?php endif; ?>
      <h2>Questions about this route</h2>
      <div class="faq"><?php foreach ($r['faq'] as [$qq, $a]): ?><details><summary><?= e($qq) ?></summary><p><?= e($a) ?></p></details><?php endforeach; ?></div>
    </div>
    <aside class="aside">
      <div class="card quote-card">
        <h3>Quote for this route</h3>
        <p>Tell us the goods, the size and the addresses. We reply with a clear price and schedule.</p>
        <a class="btn btn-accent btn-block" href="<?= e(url('quote?service=freight-forwarding&from=' . rawurlencode($r['from']) . '&to=' . rawurlencode($r['to']))) ?>">Request a quote</a>
        <a class="btn btn-outline btn-block" href="<?= e(url('contact')) ?>">Contact us</a>
      </div>
      <div class="card">
        <h3>Services on this route</h3>
        <ul class="side-links"><?php foreach ($r['services'] as $s): if (!isset($svc[$s])) continue; ?><li><a href="<?= e(url('services/' . $s)) ?>"><?= icon($svc[$s]['icon'], 18) ?> <?= e($svc[$s]['title']) ?></a></li><?php endforeach; ?></ul>
      </div>
    </aside>
  </div>
</section>
<section class="section alt">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow">More routes</p><h2>Other Libdex shipping routes</h2></div>
    <?php route_cards($slug); ?>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

/* ================================================================ CAREERS */

function page_careers(): void
{
    $jobs = open_jobs();
    page_header([
        'title' => 'Careers at Libdex — Jobs in Logistics, Kenya & Ethiopia',
        'description' => 'Work at Libdex Ltd: open positions in logistics, customs clearance, transport, sales and GPS fleet tracking in Kenya and Ethiopia.',
        'path' => 'careers',
        'schema' => [schema_breadcrumbs(['Careers' => 'careers'])],
    ]);
    page_hero('Careers', 'Build your career at Libdex', 'Join a growing import, export and logistics group with companies in Kenya and Ethiopia and its own GPS-tracking brand.', ['Careers' => 'careers'], '', 'truck');
    ?>
<section class="section">
  <div class="wrap with-aside">
    <div>
      <h2>Open positions</h2>
      <?php if (!$jobs): ?>
        <div class="card empty-card">
          <p><strong>There are no open positions at the moment.</strong></p>
          <p>We are always glad to hear from good people in logistics, customs, transport, sales and technology. Send your CV to <a href="mailto:<?= e(careers_email()) ?>?subject=<?= rawurlencode('Open application') ?>"><?= e(careers_email()) ?></a> and we will keep it for future openings.</p>
        </div>
      <?php else: ?>
        <div class="job-list">
          <?php foreach ($jobs as $j): ?>
            <a class="card job-row" href="<?= e(url('careers/' . $j['slug'])) ?>">
              <span><strong><?= e($j['title']) ?></strong><small><?= e(entity($j['entity'])['name'] ?? 'Libdex Ltd') ?><?= $j['department'] ? ' · ' . e($j['department']) : '' ?></small></span>
              <span class="job-tags"><span class="chip"><?= e(employment_types()[$j['employment_type']] ?? '') ?></span><span class="chip"><?= icon('pin', 14) ?> <?= e(trim($j['city'] . ', ' . $j['country'], ', ')) ?></span><?php if ($j['closes_at']): ?><span class="chip">Closes <?= e(fmt_date($j['closes_at'], 'j M Y')) ?></span><?php endif; ?></span>
            </a>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
      <h2 style="margin-top:44px">Why work with Libdex</h2>
      <ul class="ticks">
        <li><?= icon('check', 18) ?> <span>Real responsibility from day one in a growing regional group.</span></li>
        <li><?= icon('check', 18) ?> <span>Work across borders — Kenya, Ethiopia and the wider region.</span></li>
        <li><?= icon('check', 18) ?> <span>Learn trade, customs, freight and fleet technology (iTrackzen) in one company.</span></li>
        <li><?= icon('check', 18) ?> <span>Leadership that is close to the work: meet the <a href="<?= e(url('leadership')) ?>">CEO and directors</a>.</span></li>
      </ul>
    </div>
    <aside class="aside">
      <div class="card"><h3>How to apply</h3><p>Choose a position and use the application form, or email your CV and a short letter to <a href="mailto:<?= e(careers_email()) ?>"><?= e(careers_email()) ?></a>.</p><p class="small muted">Libdex never asks candidates to pay any fee to apply or to be hired.</p></div>
    </aside>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function page_job(array $j): void
{
    start_session();
    $sent = false;
    $old = [];
    $errors = [];
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        [$sent, $old, $errors] = handle_application($j);
    }
    $ent = entity($j['entity']);
    $path = 'careers/' . $j['slug'];
    $open = $j['status'] === 'open' && (!$j['closes_at'] || $j['closes_at'] >= date('Y-m-d'));
    $schema = [schema_breadcrumbs(['Careers' => 'careers', $j['title'] => $path])];
    if ($open) {
        $jp = [
            '@type' => 'JobPosting',
            'title' => $j['title'],
            'description' => rich_text($j['description'] . "\n\n" . ($j['requirements'] !== '' ? "## Requirements\n\n" . $j['requirements'] : '')),
            'datePosted' => substr((string) ($j['posted_at'] ?: $j['created_at']), 0, 10),
            'employmentType' => $j['employment_type'],
            'hiringOrganization' => ['@type' => 'Organization', 'name' => $ent['name'] ?? 'Libdex Ltd', 'sameAs' => abs_url(''), 'logo' => abs_url('assets/img/logo-512.png')],
            'jobLocation' => ['@type' => 'Place', 'address' => array_filter(['@type' => 'PostalAddress', 'addressLocality' => $j['city'] ?: null, 'addressCountry' => country_code($j['country'])])],
            'directApply' => true,
            'identifier' => ['@type' => 'PropertyValue', 'name' => 'Libdex', 'value' => 'LDX-JOB-' . $j['id']],
        ];
        if ($j['closes_at']) {
            $jp['validThrough'] = $j['closes_at'] . 'T23:59:59';
        }
        if ($j['salary_min']) {
            $jp['baseSalary'] = ['@type' => 'MonetaryAmount', 'currency' => $j['salary_currency'], 'value' => array_filter(['@type' => 'QuantitativeValue', 'minValue' => (float) $j['salary_min'], 'maxValue' => $j['salary_max'] ? (float) $j['salary_max'] : null, 'unitText' => $j['salary_unit']])];
        }
        $schema[] = $jp;
    }
    page_header([
        'title' => $j['title'] . ' — Job at ' . ($ent['name'] ?? 'Libdex') . ($j['city'] ? ', ' . $j['city'] : ''),
        'description' => $j['summary'] !== '' ? $j['summary'] : mb_strimwidth(rich_plain($j['description']), 0, 158, '…'),
        'path' => $path,
        'noindex' => !$open,
        'schema' => $schema,
    ]);
    page_hero('Careers · ' . ($ent['name'] ?? 'Libdex Ltd'), $j['title'], trim(implode(' · ', array_filter([employment_types()[$j['employment_type']] ?? '', trim($j['city'] . ', ' . $j['country'], ', '), $j['closes_at'] ? 'Apply by ' . fmt_date($j['closes_at']) : '']))), ['Careers' => 'careers', $j['title'] => $path]);
    ?>
<section class="section">
  <div class="wrap with-aside">
    <div class="prose">
      <?php if ($j['summary'] !== ''): ?><p class="lead-dark"><?= e($j['summary']) ?></p><?php endif; ?>
      <?= rich_text($j['description']) ?>
      <?php if ($j['requirements'] !== ''): ?><h2>Requirements</h2><?= rich_text($j['requirements']) ?><?php endif; ?>
      <?php if ($j['how_to_apply'] !== ''): ?><h2>How to apply</h2><?= rich_text($j['how_to_apply']) ?><?php endif; ?>
      <h2 id="apply">Apply for this position</h2>
      <?php if (!$open): ?>
        <div class="notice">This position is closed. See the <a href="<?= e(url('careers')) ?>">open positions</a>.</div>
      <?php elseif ($sent): ?>
        <div class="card success-card"><?= icon('check', 40) ?><h2>Thank you — your application has been received.</h2><p>Please also email your CV to <a href="mailto:<?= e(careers_email()) ?>?subject=<?= rawurlencode('CV — ' . $j['title']) ?>"><?= e(careers_email()) ?></a> with the subject “CV — <?= e($j['title']) ?>” if you have not already done so.</p></div>
      <?php else: ?>
        <form class="form card" method="post" action="<?= e(url($path)) ?>#apply" novalidate>
          <?= csrf_field() ?>
          <div class="hp" aria-hidden="true"><label>Leave empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
          <?php if ($errors): ?><div class="notice warn"><?= implode('<br>', array_map('e', $errors)) ?></div><?php endif; ?>
          <div class="grid-2">
            <label>Full name *<input name="name" required maxlength="120" value="<?= e($old['name'] ?? '') ?>" autocomplete="name"></label>
            <label>Email *<input type="email" name="email" required maxlength="160" value="<?= e($old['email'] ?? '') ?>" autocomplete="email"></label>
            <label>Phone / WhatsApp *<input name="phone" required maxlength="40" value="<?= e($old['phone'] ?? '') ?>" autocomplete="tel"></label>
            <label>Where do you live?<input name="country" maxlength="80" value="<?= e($old['country'] ?? '') ?>" placeholder="City, country"></label>
          </div>
          <label>Link to your CV or LinkedIn profile<input type="url" name="cv_link" maxlength="300" value="<?= e($old['cv_link'] ?? '') ?>" placeholder="https://…"></label>
          <label>Why are you a good fit for this role? *<textarea name="message" rows="6" maxlength="4000" required><?= e($old['message'] ?? '') ?></textarea></label>
          <label class="check"><input type="checkbox" name="consent" value="1" required> I agree that Libdex may use these details for recruitment (<a href="<?= e(url('privacy')) ?>">privacy policy</a>).</label>
          <button class="btn btn-accent btn-lg" type="submit">Send application <?= icon('arrow', 18) ?></button>
        </form>
      <?php endif; ?>
    </div>
    <aside class="aside">
      <div class="card">
        <h3>About the position</h3>
        <dl class="inline-dl">
          <dt>Company</dt><dd><?= e($ent['name'] ?? 'Libdex Ltd') ?></dd>
          <?php if ($j['department']): ?><dt>Department</dt><dd><?= e($j['department']) ?></dd><?php endif; ?>
          <dt>Location</dt><dd><?= e(trim($j['city'] . ', ' . $j['country'], ', ')) ?></dd>
          <dt>Type</dt><dd><?= e(employment_types()[$j['employment_type']] ?? '') ?></dd>
          <?php if ($j['closes_at']): ?><dt>Closing date</dt><dd><?= e(fmt_date($j['closes_at'])) ?></dd><?php endif; ?>
        </dl>
        <?php if ($open): ?><a class="btn btn-accent btn-block" href="#apply">Apply now</a><?php endif; ?>
      </div>
      <div class="card"><p class="small muted">Libdex never asks candidates to pay any fee. Report suspicious job offers to <?= e(contact_email()) ?>.</p></div>
    </aside>
  </div>
</section>
<?php
    page_footer();
}

/** Validates the common fields of a public form. Returns [data, errors]. */
function form_common(array $fields, array $required): array
{
    csrf_check();
    $d = [];
    foreach ($fields as $f => $max) {
        $d[$f] = mb_substr(post($f), 0, $max);
    }
    $err = [];
    if (post('website') !== '') {
        return [$d, ['__bot']];
    }
    foreach ($required as $f => $msg) {
        if (($d[$f] ?? '') === '') {
            $err[] = $msg;
        }
    }
    if (isset($d['email']) && $d['email'] !== '' && !filter_var($d['email'], FILTER_VALIDATE_EMAIL)) {
        $err[] = 'Please enter a valid email address.';
    }
    if (!post('consent')) {
        $err[] = 'Please tick the consent box.';
    }
    if (!$err && !throttle('enquiry', 5, 3600)) {
        $err[] = 'You have sent several requests already. Please try again later or email us directly.';
    }
    return [$d, $err];
}

function handle_application(array $j): array
{
    [$d, $err] = form_common(['name' => 120, 'email' => 160, 'phone' => 40, 'country' => 80, 'cv_link' => 300, 'message' => 4000], [
        'name' => 'Please enter your name.', 'email' => 'Please enter your email.', 'phone' => 'Please enter your phone number.', 'message' => 'Please tell us why you are a good fit.',
    ]);
    if ($err === ['__bot']) {
        return [true, $d, []];
    }
    if ($d['cv_link'] !== '' && !preg_match('~^https?://~i', $d['cv_link'])) {
        $err[] = 'The CV link must start with https://';
    }
    if ($err) {
        return [false, $d, $err];
    }
    $id = insert('enquiries', [
        'kind' => 'application', 'name' => $d['name'], 'email' => $d['email'], 'phone' => $d['phone'], 'country' => $d['country'],
        'service' => 'Job: ' . $j['title'], 'message' => $d['message'],
        'extra' => json_encode(['job_id' => $j['id'], 'job' => $j['title'], 'cv_link' => $d['cv_link']], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        'ip' => client_ip(), 'created_at' => now(),
    ]);
    notify_enquiry($id);
    return [true, $d, []];
}

/* ================================================================ PARTNERSHIPS */

function handle_partnership(): array
{
    [$d, $err] = form_common(['company' => 160, 'name' => 120, 'position' => 120, 'email' => 160, 'phone' => 40, 'country' => 80, 'site' => 200, 'type' => 40, 'message' => 5000], [
        'company' => 'Please enter the company name.', 'name' => 'Please enter the contact person.', 'email' => 'Please enter an email address.', 'country' => 'Please enter the country.', 'message' => 'Please describe the partnership you propose.',
    ]);
    if ($err === ['__bot']) {
        return [true, $d, []];
    }
    if (!isset(partnership_types()[$d['type']])) {
        $err[] = 'Please choose the type of partnership.';
    }
    if ($err) {
        return [false, $d, $err];
    }
    $id = insert('enquiries', [
        'kind' => 'partnership', 'name' => $d['name'], 'company' => $d['company'], 'email' => $d['email'], 'phone' => $d['phone'], 'country' => $d['country'],
        'service' => partnership_types()[$d['type']], 'message' => $d['message'],
        'extra' => json_encode(['position' => $d['position'], 'website' => $d['site'], 'type' => $d['type']], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        'ip' => client_ip(), 'created_at' => now(),
    ]);
    notify_enquiry($id);
    return [true, $d, []];
}

function page_partners(): void
{
    start_session();
    $sent = false;
    $old = [];
    $errors = [];
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        [$sent, $old, $errors] = handle_partnership();
    }
    page_header([
        'title' => 'Partner with Libdex — Distribution, Agency, Transport & Investment',
        'description' => 'Partner with Libdex Ltd: distribution and agency in Kenya, Ethiopia and Somalia, shipping and transport partnerships, iTrackzen GPS resellers, investment and joint ventures.',
        'path' => 'partners',
        'schema' => [schema_breadcrumbs(['Partner with us' => 'partners']), ['@type' => 'ContactPage', 'name' => 'Partner with Libdex', 'url' => abs_url('partners'), 'about' => ['@id' => org_id()]]],
    ]);
    page_hero('Partnerships', 'Partner with Libdex', 'Manufacturers, suppliers, shipping lines, transporters and investors: let us grow trade in East Africa together. Send your proposal and our management will reply directly.', ['Partner with us' => 'partners'], '', 'mombasa');
    $who = [
        ['building', 'Suppliers & manufacturers', 'Libdex can represent and distribute your products in Kenya and Ethiopia and serve buyers across the region.'],
        ['ship', 'Shipping lines & forwarders', 'Agency and network partnerships for cargo to and from Mombasa, Djibouti, Mogadishu and inland.'],
        ['truck', 'Transport companies', 'Long-term trucking contracts on our corridors, with GPS tracking by iTrackzen.'],
        ['gps', 'iTrackzen resellers', 'Sell and install iTrackzen GPS fleet tracking in your town or country.'],
        ['chart', 'Investors & joint ventures', 'Projects in logistics, warehousing, trading and fleet technology.'],
        ['shield', 'Government, NGOs & projects', 'Procurement and project logistics with clear documents and accountability.'],
    ];
    ?>
<section class="section">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow">Who we work with</p><h2>Partnerships that move trade forward</h2><p>Every proposal is read by the Libdex management. If there is a fit, we arrange a meeting and agree the terms in a written agreement signed by the company’s authorised directors.</p></div>
    <div class="cards-3">
      <?php foreach ($who as [$ic, $t, $txt]): ?><div class="card"><span class="card-ic"><?= icon($ic, 28) ?></span><h3><?= e($t) ?></h3><p><?= e($txt) ?></p></div><?php endforeach; ?>
    </div>
  </div>
</section>
<section class="section alt" id="proposal">
  <div class="wrap with-aside">
    <div>
      <h2>Send a partnership proposal</h2>
      <?php if ($sent): ?>
        <div class="card success-card"><?= icon('check', 40) ?><h2>Thank you — your proposal has been received.</h2><p>The Libdex management will review it and reply to <strong><?= e($old['email'] ?? '') ?></strong>.</p><a class="btn btn-outline" href="<?= e(url('')) ?>">Back to home</a></div>
      <?php else: ?>
      <form class="form card" method="post" action="<?= e(url('partners')) ?>#proposal" novalidate>
        <?= csrf_field() ?>
        <div class="hp" aria-hidden="true"><label>Leave empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
        <?php if ($errors): ?><div class="notice warn"><?= implode('<br>', array_map('e', $errors)) ?></div><?php endif; ?>
        <div class="grid-2">
          <label>Company name *<input name="company" required maxlength="160" value="<?= e($old['company'] ?? '') ?>" autocomplete="organization"></label>
          <label>Country *<input name="country" required maxlength="80" value="<?= e($old['country'] ?? '') ?>" autocomplete="country-name"></label>
          <label>Contact person *<input name="name" required maxlength="120" value="<?= e($old['name'] ?? '') ?>" autocomplete="name"></label>
          <label>Position<input name="position" maxlength="120" value="<?= e($old['position'] ?? '') ?>" placeholder="e.g. Managing Director" autocomplete="organization-title"></label>
          <label>Email *<input type="email" name="email" required maxlength="160" value="<?= e($old['email'] ?? '') ?>" autocomplete="email"></label>
          <label>Phone / WhatsApp<input name="phone" maxlength="40" value="<?= e($old['phone'] ?? '') ?>" autocomplete="tel"></label>
        </div>
        <div class="grid-2">
          <label>Type of partnership *
            <select name="type" required><option value="">— choose —</option><?php foreach (partnership_types() as $k => $t): ?><option value="<?= e($k) ?>"<?= ($old['type'] ?? '') === $k ? ' selected' : '' ?>><?= e($t) ?></option><?php endforeach; ?></select>
          </label>
          <label>Company website<input name="site" maxlength="200" value="<?= e($old['site'] ?? '') ?>" placeholder="https://"></label>
        </div>
        <label>Your proposal *<textarea name="message" rows="7" maxlength="5000" required placeholder="Who you are, what you propose, the products or services, the countries, and what you expect from Libdex."><?= e($old['message'] ?? '') ?></textarea></label>
        <label class="check"><input type="checkbox" name="consent" value="1" required <?= !empty($old['consent']) ? 'checked' : '' ?>> I agree that Libdex may use these details to answer this proposal (<a href="<?= e(url('privacy')) ?>">privacy policy</a>).</label>
        <button class="btn btn-accent btn-lg" type="submit">Send proposal <?= icon('arrow', 18) ?></button>
      </form>
      <?php endif; ?>
    </div>
    <aside class="aside">
      <div class="card">
        <h3>Why partner with Libdex</h3>
        <ul class="ticks small">
          <li><?= icon('check', 16) ?> <span>Registered companies in <a href="<?= e(url('kenya')) ?>">Kenya</a> and <a href="<?= e(url('ethiopia')) ?>">Ethiopia</a></span></li>
          <li><?= icon('check', 16) ?> <span>Our own GPS platform, <a href="<?= e(url('itrackzen')) ?>">iTrackzen</a></span></li>
          <li><?= icon('check', 16) ?> <span>Official documents you can <a href="<?= e(url('verify')) ?>">verify online</a></span></li>
          <li><?= icon('check', 16) ?> <span>Direct access to the <a href="<?= e(url('leadership')) ?>">CEO and directors</a></span></li>
        </ul>
      </div>
      <div class="card"><h3>How it works</h3>
        <ol class="step-list small"><li>Send your proposal</li><li>Management reviews it</li><li>We reply by email and arrange a meeting</li><li>Terms are agreed in a written agreement or MoU</li></ol>
      </div>
    </aside>
  </div>
</section>
<?php
    page_footer();
}

/* ================================================================ PHOTO CREDITS */

function page_photo_credits(): void
{
    page_header([
        'title' => 'Photo credits | Libdex',
        'description' => 'Credits and licences for the photographs used on the Libdex website.',
        'path' => 'photo-credits',
        'schema' => [schema_breadcrumbs(['Photo credits' => 'photo-credits'])],
    ]);
    page_hero('Website', 'Photo credits', 'Some photographs on this website are used under free licences. We thank the photographers.', ['Photo credits' => 'photo-credits']);
    ?>
<section class="section">
  <div class="wrap narrow">
    <?php if (!photos()): ?><p>All photographs and pictures on this website belong to Libdex Ltd.</p><?php endif; ?>
    <div class="credit-list">
    <?php foreach (photos() as $k => $p): $p['src_small'] = 'assets/img/photos/' . $k . '-800.jpg'; ?>
      <figure class="card credit-row">
        <img src="<?= e(url($p['src_small'])) ?>" alt="<?= e($p['alt']) ?>" loading="lazy" width="320" height="200">
        <figcaption>
          <strong><?= e($p['title']) ?></strong>
          <span>Photographer: <?= e($p['author']) ?></span>
          <span>Licence: <a href="<?= e($p['license_url'] ?? '#') ?>" rel="license noopener" target="_blank"><?= e($p['license']) ?></a><?= !empty($p['changes']) ? ' · ' . e($p['changes']) : '' ?></span>
          <?php if (!empty($p['source'])): ?><span>Source: <a href="<?= e($p['source']) ?>" rel="noopener" target="_blank">Wikimedia Commons</a></span><?php endif; ?>
        </figcaption>
      </figure>
    <?php endforeach; ?>
    </div>
    <p class="small muted" style="margin-top:24px">The Libdex logo, illustrations and other images belong to Libdex Ltd.</p>
  </div>
</section>
<?php
    page_footer();
}
