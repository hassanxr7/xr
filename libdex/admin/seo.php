<?php
/** SEO centre — what Google needs, what is done, and quick tools. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

if ($_SERVER['REQUEST_METHOD'] === 'POST' && post('action') === 'indexnow') {
    csrf_check();
    $code = indexnow_ping(array_keys(sitemap_pages()));
    $ok = $code >= 200 && $code < 300;
    flash($ok ? 'Search engines were notified of ' . count(sitemap_pages()) . ' pages (Bing, Yandex, Seznam, Naver). Google reads your sitemap instead.' : ($code === 0 ? 'Could not notify (IndexNow is off, or the site is not on its real domain yet).' : 'The search engines answered HTTP ' . $code . '. Try again later.'), $ok ? 'ok' : 'bad');
    audit('seo.indexnow', (string) $code);
    redirect('admin/seo.php');
}

$site = abs_url('');
$host = (string) parse_url($site, PHP_URL_HOST);
$enc = rawurlencode($site);
$pages = sitemap_pages();
$posts = rows("SELECT * FROM posts WHERE status = 'published' ORDER BY published_at DESC");
$recent = (int) val("SELECT COUNT(*) FROM posts WHERE status = 'published' AND published_at >= ?", [date('Y-m-d', strtotime('-60 days'))]);
$leadersWithPhoto = count(array_filter(leaders(), fn ($l) => $l['photo'] !== ''));

$checks = [
    ['Google Search Console connected', setting('google_verification') !== '', 'Add the site in Search Console, paste the code in Website & company → SEO, then submit the sitemap.', 'settings.php?tab=seo', 3],
    ['Bing Webmaster Tools connected', setting('bing_verification') !== '', 'Bing also powers other search engines and ChatGPT search. You can import the site from Search Console.', 'settings.php?tab=seo', 2],
    ['Google Business Profile linked', setting('gbp_url') !== '', 'Create the free “Libdex Ltd” profile on Google Maps and paste its link. It is the box that appears on the right when people search “Libdex”.', 'settings.php?tab=seo', 3],
    ['Social media pages linked', count(social_links()) >= 2, 'Add at least two official pages (Facebook, LinkedIn …). Google uses them to confirm who Libdex is.', 'settings.php?tab=seo', 2],
    ['Phone number on the website', setting('contact_phone') !== '', 'A phone number makes the company look real to customers and to Google.', 'settings.php?tab=general', 2],
    ['Office address', setting('hq_address') !== '' || setting('entity_merchants_address') !== '', 'Add the physical address of the offices.', 'settings.php?tab=general', 2],
    ['Company registration numbers', setting('entity_merchants_reg_no') !== '' && setting('entity_ethiopia_reg_no') !== '', 'Registration numbers on the website build trust.', 'settings.php?tab=companies', 1],
    ['Photos of the CEO and directors', $leadersWithPhoto === 3, $leadersWithPhoto . ' of 3 leaders have a photo. Real photos help the leadership pages appear in Google.', 'settings.php?tab=leaders', 2],
    ['Real photos of the ports', port_images()['mombasa']['photo'] && port_images()['mogadishu']['photo'], 'Use real photographs instead of the illustrations.', 'settings.php?tab=images', 1],
    ['At least 8 published articles', count($posts) >= 8, count($posts) . ' published. Each good article is another way for customers to find Libdex.', 'post.php', 2],
    ['An article in the last 60 days', $recent > 0, 'Google favours websites that are kept up to date.', 'post.php', 2],
    ['Company mailbox for replies', setting('smtp_host') !== '' && setting('smtp_user') !== '', 'Replies from the admin are more reliable from the company mailbox.', 'settings.php?tab=email', 1],
    ['IndexNow switched on', setting('indexnow_on', '1') === '1', 'Bing and others are told instantly when you publish.', 'settings.php?tab=seo', 1],
    ['Google Analytics (optional)', setting('ga_id') !== '', 'See how many people visit and from where.', 'settings.php?tab=seo', 1],
];
$max = array_sum(array_column($checks, 4));
$got = array_sum(array_map(fn ($c) => $c[1] ? $c[4] : 0, $checks));
$score = (int) round($got / $max * 100);

admin_header('SEO centre', 'seo');
?>
<div class="grid g-main">
  <div>
    <div class="card">
      <div class="card-head"><h2>Search readiness</h2><span class="score <?= $score >= 80 ? 'good' : ($score >= 50 ? 'mid' : 'low') ?>"><?= $score ?>%</span></div>
      <div class="meter"><i style="width:<?= $score ?>%"></i></div>
      <ul class="checklist big">
        <?php foreach ($checks as [$label, $ok, $help, $link]): ?>
          <li><span class="<?= $ok ? 'ok' : 'no' ?>"><?= icon($ok ? 'check' : 'clock', 18) ?></span><div><strong><?= e($label) ?></strong><?php if (!$ok): ?><br><small class="muted"><?= e($help) ?></small> <a class="small" href="<?= e($link) ?>">Fix →</a><?php endif; ?></div></li>
        <?php endforeach; ?>
      </ul>
    </div>

    <div class="card">
      <h2>Articles</h2>
      <?php if (!$posts): ?><p class="empty">No published articles.</p><?php else: ?>
      <div class="table-wrap"><table class="t">
        <tr><th>Article</th><th>Title</th><th>Description</th><th>Cover</th><th>Words</th><th class="right">Reads</th></tr>
        <?php foreach ($posts as $p):
            $t = mb_strlen($p['meta_title'] ?: $p['title']) + 9;
            $d = mb_strlen($p['meta_description'] ?: $p['excerpt']);
            $w = str_word_count(rich_plain($p['body'])); ?>
          <tr>
            <td><a class="strong" href="post.php?id=<?= (int) $p['id'] ?>"><?= e(mb_strimwidth($p['title'], 0, 50, '…')) ?></a></td>
            <td><?= $t <= 65 ? status_badge('closed', $t . ' ch') : status_badge('on_hold', $t . ' — long') ?></td>
            <td><?= $d >= 70 && $d <= 160 ? status_badge('closed', $d . ' ch') : status_badge('on_hold', $d ? $d . ' ch' : 'missing') ?></td>
            <td><?= $p['cover'] !== '' ? ($p['cover_alt'] !== '' ? status_badge('closed', 'yes') : status_badge('on_hold', 'no alt')) : '<span class="muted small">default</span>' ?></td>
            <td><?= $w >= 300 ? status_badge('closed', (string) $w) : status_badge('on_hold', $w . ' — short') ?></td>
            <td class="right"><?= (int) $p['views'] ?></td>
          </tr>
        <?php endforeach; ?>
      </table></div>
      <p class="small muted">Good targets: title up to about 60 characters, description 70–160 characters, at least 300 words, a cover picture with a description.</p>
      <?php endif; ?>
    </div>

    <div class="card">
      <h2>Pages Google can find (<?= count($pages) ?>)</h2>
      <details><summary class="muted">Show all pages in the sitemap</summary>
        <ul class="small" style="columns:2"><?php foreach ($pages as $path => $info): ?><li><a href="<?= e(url($path)) ?>" target="_blank"><?= e($info[0]) ?></a></li><?php endforeach; ?></ul>
      </details>
    </div>
  </div>

  <div>
    <div class="card">
      <h2>Notify search engines</h2>
      <p class="small">Tell Bing, Yandex, Seznam and Naver right away that the website has changed (IndexNow). New articles and job openings are sent automatically.</p>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="indexnow"><button class="btn btn-accent btn-block"><?= icon('globe', 16) ?> Notify now (<?= count($pages) ?> pages)</button></form>
      <p class="small muted" style="margin-top:8px">Last: <?= e(setting('indexnow_last') ?: 'never') ?></p>
    </div>
    <div class="card">
      <h2>Google &amp; Bing tools</h2>
      <ul class="side-links">
        <li><a href="https://search.google.com/search-console/sitemaps?resource_id=<?= $enc ?>" target="_blank" rel="noopener"><?= icon('search', 16) ?> Search Console — sitemaps</a></li>
        <li><a href="https://www.bing.com/webmasters/sitemaps?siteUrl=<?= $enc ?>" target="_blank" rel="noopener"><?= icon('search', 16) ?> Bing Webmaster — sitemaps</a></li>
        <li><a href="https://search.google.com/test/rich-results?url=<?= $enc ?>" target="_blank" rel="noopener"><?= icon('check', 16) ?> Rich results test (home page)</a></li>
        <li><a href="https://validator.schema.org/#url=<?= $enc ?>" target="_blank" rel="noopener"><?= icon('check', 16) ?> Schema validator</a></li>
        <li><a href="https://pagespeed.web.dev/analysis?url=<?= $enc ?>" target="_blank" rel="noopener"><?= icon('chart', 16) ?> PageSpeed Insights</a></li>
        <li><a href="https://www.google.com/search?q=site%3A<?= rawurlencode($host) ?>" target="_blank" rel="noopener"><?= icon('globe', 16) ?> Pages Google has indexed</a></li>
        <li><a href="https://www.google.com/search?q=libdex" target="_blank" rel="noopener"><?= icon('globe', 16) ?> Search “Libdex” on Google</a></li>
        <li><a href="https://business.google.com/create" target="_blank" rel="noopener"><?= icon('pin', 16) ?> Create Google Business Profile</a></li>
      </ul>
    </div>
    <div class="card">
      <h2>Your files for search engines</h2>
      <ul class="side-links small">
        <li><a href="<?= e(url('sitemap.xml')) ?>" target="_blank">sitemap.xml</a></li>
        <li><a href="<?= e(url('robots.txt')) ?>" target="_blank">robots.txt</a></li>
        <li><a href="<?= e(url('feed.xml')) ?>" target="_blank">feed.xml (RSS)</a></li>
        <li><a href="<?= e(url(indexnow_key() . '.txt')) ?>" target="_blank">IndexNow key</a></li>
      </ul>
    </div>
    <div class="card">
      <h2>What brings Libdex up in Google</h2>
      <ol class="small" style="padding-left:1.2em;margin:0">
        <li>The domain verified in Search Console with the sitemap submitted.</li>
        <li>A Google Business Profile named exactly “Libdex Ltd”.</li>
        <li>The website link on every Libdex social page, email signature, letter and truck.</li>
        <li>New, useful articles every month.</li>
        <li>Links from partners, chambers of commerce and directories in Kenya and Ethiopia.</li>
      </ol>
    </div>
  </div>
</div>
<?php admin_footer();
