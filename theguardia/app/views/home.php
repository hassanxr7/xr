<?php
/** @var array $top @var array $latest @var array $sections @var array $mostRead @var array $photos */
defined('APP') || exit;
$lead = $top[0] ?? null;
$side = array_slice($top, 1, 4);
$videos = $videos ?? [];
$mainCats = array_values(array_filter(menu_categories(), fn ($c) => (int) val("SELECT COUNT(*) FROM articles a WHERE a.category_id = ? AND a.status = 'published'", [$c['id']]) > 0));
$company = function_exists('legal_company') ? legal_company() : (setting('legal_company') ?: site_name());
$editors = rows("SELECT u.name, u.slug, u.title, u.avatar, COUNT(a.id) n FROM users u JOIN articles a ON a.author_id = u.id AND a.status = 'published'
    WHERE u.status = 'active' AND u.email NOT LIKE '%@agents.invalid' GROUP BY u.id ORDER BY n DESC LIMIT 4");
?>
<?php include __DIR__ . '/_ticker.php'; ?>
<style>
.home-intro{padding:28px 0 8px}.home-intro h1{font-size:clamp(1.6rem,3.5vw,2.4rem);margin:0 0 .4rem;line-height:1.15}
.home-intro p{max-width:760px;font-size:1.08rem;color:var(--muted,#555);margin:.2rem 0 .8rem}.home-intro .links a{margin-right:1rem;font-weight:600}
.cat-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));margin-bottom:28px}
.cat-tile{display:block;border:1px solid var(--line,#e3ded5);border-radius:10px;padding:16px;text-decoration:none;color:inherit;background:var(--paper,#fff)}
.cat-tile:hover{border-color:currentColor}.cat-tile strong{display:block;font-size:1.05rem;margin-bottom:4px}.cat-tile span{font-size:.92rem;color:var(--muted,#555)}
.publisher{border-top:3px solid var(--ink,#121212);padding:22px 0;margin:24px auto 8px;display:grid;gap:20px;grid-template-columns:1.2fr 1fr}
.publisher h2{margin-top:0}.editors{display:grid;gap:12px}.editor{display:flex;gap:12px;align-items:center;text-decoration:none;color:inherit}
.editor img,.editor .ph{width:52px;height:52px;border-radius:50%;object-fit:cover;background:#eee;display:grid;place-items:center;font-weight:700;flex:none}
.editor small{display:block;color:var(--muted,#555)}
@media (max-width:760px){.publisher{grid-template-columns:1fr}}
</style>

<section class="wrap home-intro" aria-labelledby="home-title">
  <h1 id="home-title">Practical guides and independent reporting</h1>
  <p><?= e(setting('site_description') ?: 'Original, plain-language guides on law, immigration and travel, small business, digital safety, and Somalia and East Africa.') ?></p>
  <p class="links"><a href="<?= e(url('about')) ?>">About us</a><a href="<?= e(url('editorial-policy')) ?>">Editorial policy</a><a href="<?= e(url('contact')) ?>">Contact</a></p>
</section>

<?php if (!$lead): ?>
  <section class="wrap empty-state">
    <h2>New articles are on the way</h2>
    <p>Our editors are reviewing our first guides. In the meantime, read <a href="<?= e(url('about')) ?>">about us</a> or <a href="<?= e(url('contact')) ?>">get in touch</a>.</p>
  </section>
<?php else: ?>

<section class="wrap top-stories" aria-label="Featured articles">
  <div class="lead-col"><?= card($lead, 'lead', ['eager' => true]) ?></div>
  <div class="side-col">
    <?php foreach ($side as $i => $a): ?><?= card($a, $i < 1 ? 'standard' : 'compact', ['standfirst' => true]) ?><?php endforeach; ?>
  </div>
</section>

<?php if ($mainCats): ?>
<section class="wrap" aria-labelledby="cats-title">
  <header class="section-head"><h2 id="cats-title">Explore our sections</h2></header>
  <div class="cat-grid">
    <?php foreach ($mainCats as $c): ?>
      <a class="cat-tile" href="<?= e(category_url($c)) ?>"><strong><?= e($c['name']) ?></strong><span><?= e($c['description']) ?></span></a>
    <?php endforeach; ?>
  </div>
</section>
<?php endif; ?>

<section class="wrap layout-2col">
  <div class="col-main">
    <?= section_head('Latest articles', url('latest'), 'All articles') ?>
    <div class="latest-list">
      <?php foreach ($latest as $a): ?><?= card($a, 'compact') ?><?php endforeach; ?>
    </div>
  </div>
  <aside class="col-side">
    <?php if ($mostRead): ?>
      <section class="box most-read">
        <h2 class="box-title">Most read</h2>
        <ol><?php foreach ($mostRead as $a): ?><?= card($a, 'number') ?><?php endforeach; ?></ol>
      </section>
    <?php endif; ?>
    <?= ad('sidebar') ?>
  </aside>
</section>

<?= ($ad = ad('home_middle')) ? '<div class="wrap ad-wrap">' . $ad . '</div>' : '' ?>

<?php foreach ($sections as $i => $s): $items = $s['items']; ?>
  <section class="wrap home-section" aria-labelledby="sec-<?= (int) $s['cat']['id'] ?>">
    <header class="section-head"><h2 id="sec-<?= (int) $s['cat']['id'] ?>"><a href="<?= e(category_url($s['cat'])) ?>"><?= e($s['cat']['name']) ?></a></h2>
      <a class="more" href="<?= e(category_url($s['cat'])) ?>">More <?= icon('arrow') ?></a></header>
    <div class="section-grid">
      <div class="section-lead"><?= card($items[0], 'standard', ['standfirst' => true]) ?></div>
      <div class="section-rest">
        <?php foreach (array_slice($items, 1) as $a): ?><?= card($a, 'text') ?><?php endforeach; ?>
      </div>
    </div>
  </section>
<?php endforeach; ?>

<?php endif; ?>

<?php if ($videos && function_exists('video_url')): ?>
<section class="wrap photo-promo">
  <?= section_head(function_exists('studio_name') ? studio_name() : 'Video studio', url('studio'), 'Browse videos') ?>
  <p class="muted">Original commercial and advertising videos available to license.</p>
  <div class="photo-strip">
    <?php foreach (array_slice($videos, 0, 4) as $v): ?>
      <a href="<?= e(video_url($v)) ?>"><?php if (!empty($v['poster'])): ?><img src="<?= e(url($v['poster'])) ?>" alt="<?= e($v['title']) ?>" loading="lazy" width="400" height="225"><?php endif; ?><span><?= e($v['title']) ?></span></a>
    <?php endforeach; ?>
  </div>
</section>
<?php endif; ?>

<?php if ($photos): ?>
<section class="wrap photo-promo">
  <?= section_head('Photo store for media', url('photos'), 'Browse photos') ?>
  <p class="muted">Original news photography available to license for broadcasters, newspapers and websites.</p>
  <div class="photo-strip">
    <?php foreach ($photos as $p): ?>
      <a href="<?= e(url('photos/' . $p['slug'])) ?>"><img src="<?= e(url($p['thumb'])) ?>" alt="<?= e($p['title']) ?>" loading="lazy" width="400" height="267"><span><?= e($p['title']) ?></span></a>
    <?php endforeach; ?>
  </div>
</section>
<?php endif; ?>

<section class="wrap publisher" aria-labelledby="publisher-title">
  <div>
    <h2 id="publisher-title">About the publisher</h2>
    <p><?= e(site_name()) ?> is owned and operated by <strong><?= e($company) ?></strong>. We publish original, plain-language guides and reporting to help readers understand the law, travel and immigration, small business, online safety, and life in Somalia and East Africa.</p>
    <p>Every article is reviewed by a named editor, shows when it was published and last updated, and links to reliable sources. Read our <a href="<?= e(url('editorial-policy')) ?>">editorial policy</a>, <a href="<?= e(url('corrections')) ?>">corrections policy</a> and <a href="<?= e(url('disclaimer')) ?>">disclaimer</a>.</p>
  </div>
  <?php if ($editors): ?>
  <div>
    <h3>Our editors and writers</h3>
    <div class="editors">
      <?php foreach ($editors as $u): ?>
        <a class="editor" href="<?= e(author_url($u)) ?>"><?php if ($u['avatar']): ?><img src="<?= e(url($u['avatar'])) ?>" alt="" loading="lazy" width="52" height="52"><?php else: ?><span class="ph"><?= e(mb_strtoupper(mb_substr($u['name'], 0, 1))) ?></span><?php endif; ?>
          <span><strong><?= e($u['name']) ?></strong><small><?= e($u['title'] ?: (int) $u['n'] . ' articles') ?></small></span></a>
      <?php endforeach; ?>
    </div>
  </div>
  <?php endif; ?>
</section>
