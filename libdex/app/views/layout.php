<?php
/** Libdex — public site layout: <head>, header with navigation, footer. */
declare(strict_types=1);

function nav_active(string $path, string $current): string
{
    if ($path === '') {
        return $current === '' ? ' aria-current="page"' : '';
    }
    return ($current === $path || str_starts_with($current, $path . '/')) ? ' aria-current="page"' : '';
}

function page_header(array $page): void
{
    $cur = $page['path'] ?? '';
    $phone = setting('contact_phone');
    $wa = setting('whatsapp');
    ?><!doctype html>
<html lang="<?= e($page['lang'] ?? 'en') ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?= seo_head($page) ?>
<meta name="theme-color" content="#0a1f3c">
<link rel="icon" href="<?= e(url('assets/img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="icon" href="<?= e(url('assets/img/favicon-32.png')) ?>" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="<?= e(url('assets/img/apple-touch-icon.png')) ?>">
<link rel="preload" href="<?= e(url('assets/fonts/inter-latin-400-normal.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="<?= e(url('assets/fonts/inter-latin-700-normal.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="<?= e(asset('css/site.css')) ?>">
<link rel="alternate" type="application/rss+xml" title="Libdex — News &amp; guides" href="<?= e(abs_url('feed.xml')) ?>">
<?php if ($ga = setting('ga_id')): ?>
<script async src="https://www.googletagmanager.com/gtag/js?id=<?= e($ga) ?>"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',<?= json_encode($ga) ?>);</script>
<?php endif; ?>
</head>
<body class="<?= e($page['body_class'] ?? '') ?>">
<a class="skip" href="#main">Skip to content</a>
<div class="topbar">
  <div class="wrap topbar-in">
    <div class="tb-left">
      <a href="mailto:<?= e(contact_email()) ?>"><?= icon('mail', 15) ?> <?= e(contact_email()) ?></a>
      <?php if ($phone): ?><a href="tel:<?= e(preg_replace('~[^+\d]~', '', $phone)) ?>"><?= icon('phone', 15) ?> <?= e($phone) ?></a><?php endif; ?>
      <span class="tb-countries"><?= icon('globe', 15) ?> Kenya · Ethiopia<?= setting('hq_country') && !in_array(setting('hq_country'), ['Kenya', 'Ethiopia'], true) ? ' · ' . e(setting('hq_country')) : '' ?></span>
    </div>
    <div class="tb-right">
      <?php if (($page['lang'] ?? 'en') === 'so'): ?><a href="<?= e(url('')) ?>" hreflang="en" lang="en">English</a><?php else: ?><a href="<?= e(url('so')) ?>" hreflang="so" lang="so">Soomaali</a><?php endif; ?>
      <a href="<?= e(url('track')) ?>"><?= icon('search', 15) ?> Track shipment</a>
      <a href="<?= e(url('portal')) ?>"><?= icon('box', 15) ?> Customer portal</a>
      <a href="https://itrackzen.net" rel="noopener" target="_blank"><?= icon('gps', 15) ?> iTrackzen login</a>
    </div>
  </div>
</div>
<header class="site-header" id="top">
  <div class="wrap header-in">
    <a class="brand" href="<?= e(url('')) ?>" aria-label="Libdex Ltd — home">
      <img src="<?= e(url('assets/img/logo.svg')) ?>" alt="Libdex Ltd" width="178" height="44">
    </a>
    <button class="nav-toggle" aria-expanded="false" aria-controls="nav" aria-label="Menu"><?= icon('menu', 26) ?></button>
    <nav id="nav" class="nav" aria-label="Main">
      <ul>
        <li><a href="<?= e(url('')) ?>"<?= nav_active('', $cur) ?>>Home</a></li>
        <li class="has-sub">
          <a href="<?= e(url('about')) ?>"<?= nav_active('about', $cur) ?>>About</a>
          <ul class="sub">
            <li><a href="<?= e(url('about')) ?>">About Libdex</a></li>
            <li><a href="<?= e(url('leadership')) ?>">Leadership — CEO &amp; Directors</a></li>
            <li><a href="<?= e(url('group')) ?>">Group companies</a></li>
            <li><a href="<?= e(url('kenya')) ?>">Libdex Merchants Ltd — Kenya</a></li>
            <li><a href="<?= e(url('ethiopia')) ?>">Libdex Import &amp; Export Ltd — Ethiopia</a></li>
            <?php foreach (leaders() as $p): ?><li><a href="<?= e(url($p['url'])) ?>"><?= e($p['name']) ?> — <?= e($p['short']) ?></a></li><?php endforeach; ?>
            <li><a href="<?= e(url('careers')) ?>">Careers</a></li>
            <li><a href="<?= e(url('brand')) ?>">Our new logo</a></li>
          </ul>
        </li>
        <li class="has-sub">
          <a href="<?= e(url('services')) ?>"<?= nav_active('services', $cur) ?>>Services</a>
          <ul class="sub">
            <?php foreach (services() as $slug => $s): ?>
              <li><a href="<?= e(url('services/' . $slug)) ?>"><?= e($s['title']) ?></a></li>
            <?php endforeach; ?>
          </ul>
        </li>
        <li class="has-sub">
          <a href="<?= e(url('shipping')) ?>"<?= nav_active('shipping', $cur) ?>>Shipping</a>
          <ul class="sub">
            <li><a href="<?= e(url('shipping')) ?>">All shipping routes</a></li>
            <?php foreach (trade_routes() as $slug => $r): ?><li><a href="<?= e(url('shipping/' . $slug)) ?>"><?= e($r['title']) ?></a></li><?php endforeach; ?>
            <li><a href="<?= e(url('track')) ?>">Track a shipment</a></li>
          </ul>
        </li>
        <li><a href="<?= e(url('itrackzen')) ?>"<?= nav_active('itrackzen', $cur) ?>>iTrackzen</a></li>
        <li><a href="<?= e(url('news')) ?>"<?= nav_active('news', $cur) ?>>News</a></li>
        <li><a href="<?= e(url('partners')) ?>"<?= nav_active('partners', $cur) ?>>Partners</a></li>
        <li><a href="<?= e(url('contact')) ?>"<?= nav_active('contact', $cur) ?>>Contact</a></li>
      </ul>
      <a class="btn btn-accent nav-cta" href="<?= e(url('quote')) ?>">Get a quote <?= icon('arrow', 18) ?></a>
    </nav>
  </div>
</header>
<main id="main">
<?php
}

function breadcrumbs(array $crumbs): string
{
    $h = '<nav class="crumbs" aria-label="Breadcrumb"><a href="' . e(url('')) . '">Home</a>';
    $n = count($crumbs);
    $i = 0;
    foreach ($crumbs as $name => $path) {
        $i++;
        $h .= ' <span aria-hidden="true">/</span> ' . ($i === $n ? '<span aria-current="page">' . e($name) . '</span>' : '<a href="' . e(url($path)) . '">' . e($name) . '</a>');
    }
    return $h . '</nav>';
}

function page_hero(string $eyebrow, string $title, string $lead, array $crumbs = [], string $extra = '', string $photo = ''): void
{
    $ph = $photo !== '' ? photo($photo) : null;
    ?>
<section class="page-hero<?= $ph ? ' has-photo' : '' ?>">
  <?php if ($ph): ?><div class="hero-photo" aria-hidden="true"><?= photo_img($photo, '', '100vw', true) ?></div><?php endif; ?>
  <div class="hero-bg" aria-hidden="true"></div>
  <div class="wrap">
    <?= $crumbs ? breadcrumbs($crumbs) : '' ?>
    <p class="eyebrow"><?= e($eyebrow) ?></p>
    <h1><?= e($title) ?></h1>
    <p class="lead"><?= e($lead) ?></p>
    <?= $extra ?>
  </div>
</section>
<?php
}

function cta_band(): void
{
    ?>
<section class="cta-band">
  <div class="wrap cta-in">
    <div>
      <h2>Ready to move your cargo?</h2>
      <p>Tell us what you are shipping, from where and to where. A Libdex officer will reply with a clear quotation.</p>
    </div>
    <div class="cta-actions">
      <a class="btn btn-accent btn-lg" href="<?= e(url('quote')) ?>">Request a quote <?= icon('arrow', 18) ?></a>
      <a class="btn btn-ghost-light btn-lg" href="<?= e(url('contact')) ?>">Talk to us</a>
    </div>
  </div>
</section>
<?php
}

function page_footer(): void
{
    $phone = setting('contact_phone');
    $wa = setting('whatsapp');
    $social = social_links();
    ?>
</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div class="f-brand">
      <img src="<?= e(url('assets/img/logo-white.svg')) ?>" alt="Libdex Ltd" width="160" height="42" loading="lazy">
      <p><?= e(setting('footer_text', 'Libdex Ltd is an import, export and logistics group with registered companies in Kenya and Ethiopia and the iTrackzen GPS fleet-tracking brand.')) ?></p>
      <?php if ($social): ?>
      <div class="social">
        <?php foreach ($social as $k => $link): ?>
          <a href="<?= e($link) ?>" rel="noopener me" target="_blank" aria-label="Libdex on <?= e(ucfirst($k)) ?>"><?= icon(in_array($k, ['facebook', 'linkedin', 'x'], true) ? $k : 'globe', 18) ?></a>
        <?php endforeach; ?>
      </div>
      <?php endif; ?>
    </div>
    <div>
      <h3>Company</h3>
      <ul>
        <li><a href="<?= e(url('about')) ?>">About Libdex</a></li>
        <li><a href="<?= e(url('leadership')) ?>">CEO &amp; Directors</a></li>
        <li><a href="<?= e(url('group')) ?>">Group companies</a></li>
        <li><a href="<?= e(url('news')) ?>">News &amp; guides</a></li>
        <li><a href="<?= e(url('partners')) ?>">Partner with us</a></li>
        <li><a href="<?= e(url('careers')) ?>">Careers</a></li>
        <li><a href="<?= e(url('track')) ?>">Track a shipment</a></li>
        <li><a href="<?= e(url('portal')) ?>">Customer portal</a></li>
        <li><a href="<?= e(url('verify')) ?>">Verify a document</a></li>
        <li><a href="<?= e(url('so')) ?>" hreflang="so" lang="so">Soomaali</a></li>
        <li><a href="<?= e(url('brand')) ?>">Our new logo</a></li>
        <li><a href="<?= e(url('contact')) ?>">Contact</a></li>
      </ul>
    </div>
    <div>
      <h3>Leadership</h3>
      <ul class="f-group">
        <?php foreach (leaders() as $p): ?>
          <li><a href="<?= e(url($p['url'])) ?>"><strong><?= e($p['name']) ?></strong><span><?= e($p['short']) ?></span></a></li>
        <?php endforeach; ?>
        <li><a href="<?= e(url('leadership')) ?>">All leadership →</a></li>
      </ul>
    </div>
    <div>
      <h3>Services</h3>
      <ul>
        <?php foreach (services() as $slug => $s): ?>
          <li><a href="<?= e(url('services/' . $slug)) ?>"><?= e($s['title']) ?></a></li>
        <?php endforeach; ?>
        <li><a href="<?= e(url('shipping')) ?>"><strong>Shipping routes →</strong></a></li>
      </ul>
    </div>
    <div>
      <h3>The Libdex Group</h3>
      <ul class="f-group">
        <li><a href="<?= e(url('about')) ?>"><strong>Libdex Ltd</strong><span>Parent company</span></a></li>
        <li><a href="<?= e(url('kenya')) ?>"><strong>Libdex Merchants Ltd</strong><span>Registered in Kenya</span></a></li>
        <li><a href="<?= e(url('ethiopia')) ?>"><strong>Libdex Import and Export Ltd</strong><span>Registered in Ethiopia</span></a></li>
        <li><a href="<?= e(url('itrackzen')) ?>"><strong>iTrackzen</strong><span>GPS fleet tracking · itrackzen.net</span></a></li>
      </ul>
    </div>
    <div>
      <h3>Contact</h3>
      <ul class="f-contact">
        <li><?= icon('mail', 16) ?> <a href="mailto:<?= e(contact_email()) ?>"><?= e(contact_email()) ?></a></li>
        <?php if ($phone): ?><li><?= icon('phone', 16) ?> <a href="tel:<?= e(preg_replace('~[^+\d]~', '', $phone)) ?>"><?= e($phone) ?></a></li><?php endif; ?>
        <?php if ($wa): ?><li><?= icon('whatsapp', 16) ?> <a href="https://wa.me/<?= e(preg_replace('~\D~', '', $wa)) ?>" rel="noopener" target="_blank">WhatsApp</a></li><?php endif; ?>
        <?php if (setting('hq_address')): ?><li><?= icon('pin', 16) ?> <span><?= nl2br(e(setting('hq_address'))) ?></span></li><?php endif; ?>
        <li><?= icon('globe', 16) ?> <a href="<?= e(abs_url('')) ?>">www.libdexltd.com</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap footer-bottom">
    <p>© <?= date('Y') ?> Libdex Ltd. All rights reserved. Libdex Merchants Ltd (Kenya) and Libdex Import and Export Ltd (Ethiopia) are members of the Libdex Group. iTrackzen is a brand of Libdex Merchants Ltd.</p>
    <p><a href="<?= e(url('privacy')) ?>">Privacy</a> · <a href="<?= e(url('terms')) ?>">Terms</a> · <a href="<?= e(url('sitemap')) ?>">Sitemap</a> · <a href="<?= e(url('photo-credits')) ?>">Photo credits</a> · <a href="<?= e(url('feed.xml')) ?>">RSS</a></p>
  </div>
</footer>
<?php if ($wa): ?>
<a class="wa-float" href="https://wa.me/<?= e(preg_replace('~\D~', '', $wa)) ?>" rel="noopener" target="_blank" aria-label="Chat with Libdex on WhatsApp"><?= icon('whatsapp', 26) ?></a>
<?php endif; ?>
<script src="<?= e(asset('js/site.js')) ?>" defer></script>
</body>
</html>
<?php
}
