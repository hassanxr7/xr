<?php
/** Libdex — public pages. */
declare(strict_types=1);

function hero_art(): string
{
    return <<<'SVG'
<svg class="hero-art" viewBox="0 0 560 440" role="img" aria-label="Containers, a cargo ship, a truck and an aircraft connected by tracked routes">
  <defs>
    <linearGradient id="hg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d4f91"/><stop offset="1" stop-color="#0d2b55"/></linearGradient>
    <linearGradient id="hg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb020"/><stop offset="1" stop-color="#f07c10"/></linearGradient>
    <linearGradient id="hg3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#19c2b0"/><stop offset="1" stop-color="#0c8f86"/></linearGradient>
    <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#ffffff" opacity=".18"/></pattern>
  </defs>
  <circle cx="300" cy="210" r="200" fill="url(#dots)"/>
  <circle cx="300" cy="210" r="150" fill="none" stroke="#ffffff" stroke-opacity=".15" stroke-dasharray="4 8"/>
  <path d="M70 120 C 200 40, 380 40, 500 110" fill="none" stroke="#ffb020" stroke-width="2.5" stroke-dasharray="6 8" class="route"/>
  <path d="M60 330 C 180 260, 360 300, 520 250" fill="none" stroke="#19c2b0" stroke-width="2.5" stroke-dasharray="6 8" class="route r2"/>
  <g transform="translate(410 70) rotate(18)"><path d="M0 18 L46 10 L60 0 L66 4 L58 16 L96 14 L100 20 L58 26 L66 36 L60 40 L46 30 L0 22 Z" fill="#ffffff"/></g>
  <circle cx="70" cy="120" r="7" fill="#ffb020"/><circle cx="70" cy="120" r="14" fill="#ffb020" opacity=".25" class="pulse"/>
  <circle cx="520" cy="250" r="7" fill="#19c2b0"/><circle cx="520" cy="250" r="14" fill="#19c2b0" opacity=".25" class="pulse"/>
  <g transform="translate(120 170)">
    <path d="M0 120 L320 120 L290 170 L30 170 Z" fill="url(#hg1)" stroke="#ffffff" stroke-opacity=".25"/>
    <rect x="230" y="60" width="50" height="60" rx="4" fill="#e9eef7"/><rect x="238" y="70" width="34" height="10" rx="2" fill="#0d2b55"/>
    <g>
      <rect x="20" y="88" width="62" height="32" fill="url(#hg2)"/><rect x="84" y="88" width="62" height="32" fill="#2a6fd1"/><rect x="148" y="88" width="62" height="32" fill="url(#hg3)"/>
      <rect x="20" y="54" width="62" height="32" fill="#2a6fd1"/><rect x="84" y="54" width="62" height="32" fill="url(#hg3)"/><rect x="148" y="54" width="62" height="32" fill="url(#hg2)"/>
      <rect x="52" y="20" width="62" height="32" fill="url(#hg2)"/><rect x="116" y="20" width="62" height="32" fill="#2a6fd1"/>
      <g stroke="#000" stroke-opacity=".18"><path d="M30 92v24M40 92v24M50 92v24M60 92v24M70 92v24M94 92v24M104 92v24M114 92v24M124 92v24M134 92v24M158 92v24M168 92v24M178 92v24M188 92v24M198 92v24M30 58v24M40 58v24M50 58v24M60 58v24M70 58v24M94 58v24M104 58v24M114 58v24M124 58v24M134 58v24M158 58v24M168 58v24M178 58v24M188 58v24M198 58v24M62 24v24M72 24v24M82 24v24M92 24v24M102 24v24M126 24v24M136 24v24M146 24v24M156 24v24M166 24v24"/></g>
    </g>
    <text x="160" y="152" text-anchor="middle" font-family="Inter,Arial" font-weight="700" font-size="18" fill="#ffffff" letter-spacing="4">LIBDEX</text>
  </g>
  <path d="M90 352 q 20 -8 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="2"/>
  <g transform="translate(372 368)">
    <rect x="0" y="0" width="96" height="40" rx="3" fill="url(#hg2)"/>
    <path d="M96 10 h26 l14 16 v14 h-40 z" fill="#ffffff"/><rect x="104" y="14" width="14" height="10" fill="#0d2b55"/>
    <circle cx="22" cy="44" r="9" fill="#0d2b55" stroke="#fff" stroke-width="3"/><circle cx="114" cy="44" r="9" fill="#0d2b55" stroke="#fff" stroke-width="3"/>
    <g transform="translate(40 -40)"><path d="M10 26s-11-9.6-11-18a11 11 0 0 1 22 0c0 8.4-11 18-11 18z" fill="#19c2b0"/><circle cx="10" cy="8" r="4" fill="#fff"/></g>
  </g>
</svg>
SVG;
}

function home_faq(): array
{
    return [
        ['What does Libdex do?', 'Libdex Ltd is an import, export and logistics company. We handle importing and exporting, freight forwarding by sea, air and road, customs clearance, road transport, warehousing, procurement and GPS fleet tracking through our iTrackzen brand.'],
        ['In which countries is Libdex registered?', 'The Libdex Group has registered companies in Kenya (Libdex Merchants Ltd) and Ethiopia (Libdex Import and Export Ltd). The parent company is Libdex Ltd.'],
        ['What is iTrackzen?', 'iTrackzen is the Libdex fleet-management and GPS-tracking system, operated by Libdex Merchants Ltd in Kenya. Fleet owners can see their vehicles live, review trips and receive alerts at itrackzen.net.'],
        ['How do I track my shipment?', 'Enter the Libdex tracking number from your booking confirmation on the Track a shipment page at libdexltd.com/track to see its current status and history.'],
        ['Did Libdex change its logo?', 'Yes. Libdex moved from its old green and black logo to a new official logo: a blue L with an orange upward arrow. Only the new logo is used on Libdex documents and communication. See libdexltd.com/brand.'],
        ['How can I check that a Libdex letter is genuine?', 'Every official Libdex letter carries a reference and a verification code with a QR code. Scan the code or enter it at libdexltd.com/verify to confirm the letter was issued by Libdex.'],
    ];
}

function page_home(): void
{
    $countries = count(company_countries());
    page_header([
        'title' => 'Libdex Ltd — Import, Export & Logistics Company | Kenya · Ethiopia',
        'description' => setting('site_description', default_description()),
        'path' => '',
        'body_class' => 'home',
        'alternates' => hreflang_home(),
        'schema' => [schema_faq(home_faq())],
    ]);
    ?>
<section class="hero<?= photo('home') ? ' has-photo' : '' ?>">
  <?php if (photo('home')): ?><div class="hero-photo" aria-hidden="true"><?= photo_img('home', '', '100vw', true) ?></div><?php endif; ?>
  <div class="hero-bg" aria-hidden="true"></div>
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="eyebrow"><span class="dot"></span> Import · Export · Logistics</p>
      <h1>Libdex — moving trade across <span class="hl">East Africa</span> and beyond</h1>
      <p class="lead">Libdex Ltd handles your imports and exports from start to finish: freight, customs clearance, road transport and delivery — with every truck tracked live by our own GPS platform, iTrackzen.</p>
      <form class="track-box" action="<?= e(url('track')) ?>" method="get" role="search">
        <label for="hero-track" class="sr">Tracking number</label>
        <?= icon('search', 20) ?>
        <input id="hero-track" name="no" placeholder="Enter your tracking number, e.g. LDX26AB123456" autocomplete="off">
        <button class="btn btn-accent" type="submit">Track</button>
      </form>
      <div class="hero-actions">
        <a class="btn btn-light btn-lg" href="<?= e(url('quote')) ?>">Request a quote <?= icon('arrow', 18) ?></a>
        <a class="btn btn-ghost-light btn-lg" href="<?= e(url('services')) ?>">Our services</a>
      </div>
      <ul class="hero-badges">
        <li><?= icon('check', 16) ?> Registered in Kenya</li>
        <li><?= icon('check', 16) ?> Registered in Ethiopia</li>
        <li><?= icon('check', 16) ?> GPS-tracked transport</li>
      </ul>
    </div>
    <div class="hero-visual"><?= hero_art() ?></div>
  </div>
</section>

<section class="stats">
  <div class="wrap stats-grid">
    <div><strong>3</strong><span>Companies &amp; brands in the Libdex Group</span></div>
    <div><strong><?= $countries ?></strong><span>Countries where the group is registered</span></div>
    <div><strong><?= count(services()) ?></strong><span>Trade &amp; logistics services under one roof</span></div>
    <div><strong>24/7</strong><span>Live GPS tracking with iTrackzen</span></div>
    <?php foreach (array_filter(array_map('trim', explode("\n", (string) setting('extra_stats')))) as $line): [$n, $l] = array_pad(explode('|', $line, 2), 2, ''); ?>
      <div><strong><?= e(trim($n)) ?></strong><span><?= e(trim($l)) ?></span></div>
    <?php endforeach; ?>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">What we do</p>
      <h2>Complete import, export and logistics services</h2>
      <p>One partner for the whole journey of your goods — from the supplier's door to yours, with the paperwork handled correctly at every border.</p>
    </div>
    <div class="cards-4">
      <?php foreach (services() as $slug => $s): ?>
        <a class="card service-card" href="<?= e(url('services/' . $slug)) ?>">
          <span class="card-ic"><?= icon($s['icon'], 28) ?></span>
          <h3><?= e($s['title']) ?></h3>
          <p><?= e($s['short']) ?></p>
          <span class="more">Learn more <?= icon('arrow', 16) ?></span>
        </a>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<?php ports_section(); ?>

<section class="section alt">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">The Libdex Group</p>
      <h2>One group, registered companies in two countries</h2>
      <p>Libdex Ltd is the parent company. Its subsidiaries are registered locally, so customers deal with a company that knows the rules of their market.</p>
    </div>
    <?php group_cards(); ?>
    <p class="center"><a class="btn btn-outline" href="<?= e(url('group')) ?>">See the group structure <?= icon('arrow', 16) ?></a></p>
  </div>
</section>

<section class="section itz-band">
  <div class="wrap split">
    <div>
      <p class="eyebrow teal">iTrackzen · a Libdex brand in Kenya</p>
      <h2>Fleet management &amp; GPS tracking you can see live</h2>
      <p>iTrackzen is our own fleet-management and GPS-tracking system. It tracks the trucks that carry Libdex cargo — and any company can use it to control its own vehicles.</p>
      <ul class="ticks">
        <li><?= icon('check', 18) ?> Live vehicle location on web and mobile</li>
        <li><?= icon('check', 18) ?> Trip history, route playback and reports</li>
        <li><?= icon('check', 18) ?> Speed, geofence, ignition and idle alerts</li>
        <li><?= icon('check', 18) ?> Device supply, installation and support</li>
      </ul>
      <div class="row-btns">
        <a class="btn btn-teal" href="https://itrackzen.net" target="_blank" rel="noopener">Visit itrackzen.net <?= icon('arrow', 16) ?></a>
        <a class="btn btn-ghost-light" href="<?= e(url('itrackzen')) ?>">About iTrackzen</a>
      </div>
    </div>
    <div class="itz-visual" aria-hidden="true"><?= itz_art() ?></div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">How it works</p>
      <h2>From quotation to delivery in four clear steps</h2>
    </div>
    <ol class="steps">
      <li><span>01</span><h3>Quotation</h3><p>Tell us the cargo, origin and destination. We send a clear, all-in quotation — freight, clearance and delivery.</p></li>
      <li><span>02</span><h3>Documents</h3><p>We check invoices, packing lists, permits and bills of lading before the cargo moves, so nothing is held up.</p></li>
      <li><span>03</span><h3>Shipping &amp; customs</h3><p>We book the freight, follow the shipment and clear it through customs at the destination.</p></li>
      <li><span>04</span><h3>Delivery &amp; tracking</h3><p>Your goods are delivered by GPS-tracked trucks, and you follow every step online with your tracking number.</p></li>
    </ol>
  </div>
</section>

<section class="section alt">
  <div class="wrap split why">
    <div>
      <p class="eyebrow">Why Libdex</p>
      <h2>A logistics partner built on trust and transparency</h2>
      <p>We know that every delay costs our customers money. That is why Libdex works with checked documents, honest quotations and real-time information.</p>
    </div>
    <div class="why-grid">
      <div><?= icon('building', 26) ?><h3>Local companies</h3><p>Registered companies in Kenya and Ethiopia that know local customs and regulations.</p></div>
      <div><?= icon('gps', 26) ?><h3>Our own tracking</h3><p>iTrackzen GPS tracking on the road, and online shipment status for every booking.</p></div>
      <div><?= icon('shield', 26) ?><h3>Compliance first</h3><p>Correct classification, valuation and documents — no shortcuts that put your cargo at risk.</p></div>
      <div><?= icon('users', 26) ?><h3>One contact</h3><p>One responsible officer for each file, from the first call to final delivery.</p></div>
    </div>
  </div>
</section>


<section class="section alt">
  <div class="wrap narrow">
    <div class="section-head">
      <p class="eyebrow">Questions</p>
      <h2>Frequently asked questions</h2>
    </div>
    <div class="faq">
      <?php foreach (home_faq() as [$qq, $a]): ?>
        <details><summary><?= e($qq) ?></summary><p><?= e($a) ?></p></details>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function itz_art(): string
{
    return <<<'SVG'
<svg viewBox="0 0 420 320" class="itz-art">
  <rect x="10" y="10" width="400" height="300" rx="18" fill="#0b2443" stroke="#1f4c80"/>
  <rect x="10" y="10" width="400" height="38" rx="18" fill="#10335e"/>
  <circle cx="34" cy="29" r="5" fill="#ff6b6b"/><circle cx="52" cy="29" r="5" fill="#ffb020"/><circle cx="70" cy="29" r="5" fill="#19c2b0"/>
  <text x="210" y="34" text-anchor="middle" font-family="Inter,Arial" font-size="13" fill="#9fb7d8">itrackzen.net · Live fleet</text>
  <g stroke="#17406f" stroke-width="1"><path d="M10 100h400M10 160h400M10 220h400M10 280h400M80 48v262M160 48v262M240 48v262M320 48v262"/></g>
  <path d="M40 270 C 90 230, 120 250, 160 200 S 240 120, 290 140 S 360 90, 390 70" fill="none" stroke="#19c2b0" stroke-width="4" stroke-linecap="round" class="route"/>
  <path d="M40 120 C 100 140, 150 100, 210 130 S 300 220, 380 230" fill="none" stroke="#ffb020" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>
  <g transform="translate(150 175)"><circle r="16" fill="#19c2b0" opacity=".25" class="pulse"/><circle r="7" fill="#19c2b0" stroke="#fff" stroke-width="2"/></g>
  <g transform="translate(290 140)"><circle r="16" fill="#ffb020" opacity=".25" class="pulse"/><circle r="7" fill="#ffb020" stroke="#fff" stroke-width="2"/></g>
  <g transform="translate(380 70)"><circle r="7" fill="#fff"/></g>
  <rect x="24" y="62" width="128" height="58" rx="10" fill="#0e2f57" stroke="#1f4c80"/>
  <text x="38" y="84" font-family="Inter,Arial" font-size="11" fill="#9fb7d8">Truck KDA 001X</text>
  <text x="38" y="105" font-family="Inter,Arial" font-size="15" font-weight="700" fill="#ffffff">62 km/h · On route</text>
</svg>
SVG;
}

function group_cards(): void
{
    $ents = entities();
    ?>
<div class="cards-4 group-cards">
  <?php foreach ($ents as $k => $en): ?>
    <a class="card entity-card ent-<?= e($k) ?>" href="<?= e(url($en['slug'])) ?>">
      <span class="ent-flag"><?= $k === 'merchants' ? flag('ke') : ($k === 'ethiopia' ? flag('et') : ($k === 'itrackzen' ? icon('gps', 26) : icon('building', 26))) ?></span>
      <span class="ent-role"><?= e($en['role']) ?></span>
      <h3><?= e($en['name']) ?></h3>
      <p><?= e($en['summary']) ?></p>
      <span class="more"><?= $k === 'itrackzen' ? 'itrackzen.net' : 'Company profile' ?> <?= icon('arrow', 16) ?></span>
    </a>
  <?php endforeach; ?>
</div>
<?php
}

function flag(string $c): string
{
    if ($c === 'ke') {
        return '<svg width="36" height="24" viewBox="0 0 36 24" aria-label="Kenya"><rect width="36" height="24" fill="#000"/><rect y="8" width="36" height="8" fill="#bb0000"/><rect y="7" width="36" height="1.4" fill="#fff"/><rect y="15.6" width="36" height="1.4" fill="#fff"/><rect y="16" width="36" height="8" fill="#006600"/><ellipse cx="18" cy="12" rx="4" ry="8" fill="#bb0000" stroke="#000" stroke-width=".8"/><path d="M18 4v16" stroke="#000" stroke-width=".8"/></svg>';
    }
    if ($c === 'et') {
        return '<svg width="36" height="24" viewBox="0 0 36 24" aria-label="Ethiopia"><rect width="36" height="8" fill="#078930"/><rect y="8" width="36" height="8" fill="#fcdd09"/><rect y="16" width="36" height="8" fill="#da121a"/><circle cx="18" cy="12" r="5.5" fill="#0f47af"/><path d="M18 8.2l1 3.1h3.2l-2.6 1.9 1 3.1-2.6-1.9-2.6 1.9 1-3.1-2.6-1.9H17z" fill="none" stroke="#fcdd09" stroke-width=".7"/></svg>';
    }
    $star = fn ($cx, $cy, $r, $fill) => '<path fill="' . $fill . '" d="' . star_path($cx, $cy, $r) . '"/>';
    return match ($c) {
        'so' => '<svg width="36" height="24" viewBox="0 0 36 24" aria-label="Somalia"><rect width="36" height="24" fill="#4189dd"/>' . $star(18, 12, 6, '#fff') . '</svg>',
        'cn' => '<svg width="36" height="24" viewBox="0 0 36 24" aria-label="China"><rect width="36" height="24" fill="#de2910"/>' . $star(7, 7, 4.2, '#ffde00') . $star(13, 3, 1.3, '#ffde00') . $star(15.5, 6, 1.3, '#ffde00') . $star(15.5, 9.6, 1.3, '#ffde00') . $star(13, 12.4, 1.3, '#ffde00') . '</svg>',
        'ae' => '<svg width="36" height="24" viewBox="0 0 36 24" aria-label="United Arab Emirates"><rect width="36" height="8" fill="#00732f"/><rect y="8" width="36" height="8" fill="#fff"/><rect y="16" width="36" height="8" fill="#000"/><rect width="9" height="24" fill="#ff0000"/></svg>',
        'dj' => '<svg width="36" height="24" viewBox="0 0 36 24" aria-label="Djibouti"><rect width="36" height="12" fill="#6ab2e7"/><rect y="12" width="36" height="12" fill="#12ad2b"/><path d="M0 0l20 12L0 24z" fill="#fff"/>' . $star(6.5, 12, 3, '#d7141a') . '</svg>',
        default => icon('globe', 26),
    };
}

function star_path(float $cx, float $cy, float $r): string
{
    $d = '';
    for ($i = 0; $i < 10; $i++) {
        $rad = $i % 2 ? $r * 0.4 : $r;
        $a = -M_PI / 2 + $i * M_PI / 5;
        $d .= ($i ? 'L' : 'M') . round($cx + $rad * cos($a), 2) . ' ' . round($cy + $rad * sin($a), 2);
    }
    return $d . 'Z';
}

function leader_cards(bool $full, ?array $people = null): void
{
    ?>
<div class="leaders <?= $full ? 'full' : '' ?>">
  <?php foreach ($people ?? leaders() as $k => $p): ?>
    <article class="leader" id="<?= e($k) ?>">
      <a class="avatar<?= $p['photo'] ? ' has-photo' : '' ?>" href="<?= e(url($p['url'])) ?>" aria-label="<?= e($p['name']) ?> — profile">
        <?php if ($p['photo']): ?>
          <img src="<?= e(url($p['photo'])) ?>" alt="<?= e($p['name']) ?>, <?= e($p['title']) ?>" loading="lazy" width="320" height="320">
        <?php else: ?>
          <span><?= e($p['initials']) ?></span>
        <?php endif; ?>
      </a>
      <div class="leader-body">
        <p class="leader-role"><?= e($p['title']) ?></p>
        <h3><a href="<?= e(url($p['url'])) ?>"><?= e($p['name']) ?></a></h3>
        <?php if ($full): ?><p><?= e($p['bio']) ?></p><?php endif; ?>
        <a class="more" href="<?= e(url($p['url'])) ?>">Full profile <?= icon('arrow', 16) ?></a>
        <?php if ($p['linkedin']): ?><a class="li" href="<?= e($p['linkedin']) ?>" rel="noopener" target="_blank"><?= icon('linkedin', 18) ?> LinkedIn</a><?php endif; ?>
      </div>
    </article>
  <?php endforeach; ?>
</div>
<?php
}

function page_about(): void
{
    $faq = [
        ['Is Libdex a registered company?', 'Yes. The group is led by Libdex Ltd, with Libdex Merchants Ltd registered in Kenya and Libdex Import and Export Ltd registered in Ethiopia.'],
        ['Is iTrackzen part of Libdex?', 'Yes. iTrackzen is the Libdex fleet-management and GPS-tracking brand, operated by Libdex Merchants Ltd in Kenya.'],
    ];
    page_header([
        'title' => 'About Libdex Ltd — Import, Export & Logistics Group',
        'description' => 'About Libdex Ltd: an import, export and logistics group with Libdex Merchants Ltd in Kenya, Libdex Import and Export Ltd in Ethiopia and the iTrackzen GPS brand. Head office in Mogadishu, Somalia.',
        'path' => 'about',
        'schema' => [schema_breadcrumbs(['About' => 'about']), schema_faq($faq), ['@type' => 'AboutPage', 'url' => abs_url('about'), 'name' => 'About Libdex Ltd', 'about' => ['@id' => org_id()]]],
    ]);
    page_hero('About Libdex', 'An import, export and logistics group you can rely on', 'Libdex Ltd connects producers, traders and businesses with markets across East Africa and the world — with registered companies in Kenya and Ethiopia and our own GPS tracking platform.', ['About' => 'about']);
    ?>
<section class="section">
  <div class="wrap split about-intro">
    <div class="prose">
      <h2>Who we are</h2>
      <p><strong>Libdex Ltd</strong> is the parent company of the Libdex Group, an import, export and logistics business. We help companies and individuals buy goods abroad, sell their products to foreign buyers and move cargo safely between countries.</p>
      <p>The group is made up of <a href="<?= e(url('kenya')) ?>"><strong>Libdex Merchants Ltd</strong></a>, registered in <strong>Kenya</strong>; <a href="<?= e(url('ethiopia')) ?>"><strong>Libdex Import and Export Ltd</strong></a>, registered in <strong>Ethiopia</strong>; and <a href="<?= e(url('itrackzen')) ?>"><strong>iTrackzen</strong></a>, our fleet-management and GPS-tracking brand operated by Libdex Merchants Ltd in Kenya (<a href="https://itrackzen.net" rel="noopener" target="_blank">itrackzen.net</a>).</p>
      <p>Our services cover the full trade chain: importing and exporting, freight forwarding by sea, air and road, customs clearance, road haulage, warehousing and distribution, procurement and general trading, and GPS fleet tracking.</p>
      <?php if (setting('about_extra')): ?><?= paragraphs(setting('about_extra')) ?><?php endif; ?>
    </div>
    <aside class="facts card">
      <h3>Company facts</h3>
      <dl>
        <dt>Legal name</dt><dd>Libdex Ltd</dd>
        <?php if (setting('entity_libdex_reg_no')): ?><dt>Registration No.</dt><dd><?= e(setting('entity_libdex_reg_no')) ?></dd><?php endif; ?>
        <?php if (setting('hq_country')): ?><dt>Head office</dt><dd><?= e(trim(setting('hq_address') ? preg_replace('~\R~', ', ', setting('hq_address')) : setting('hq_country'))) ?></dd><?php endif; ?>
        <dt>Industry</dt><dd>Import, export &amp; logistics</dd>
        <dt>Kenya</dt><dd>Libdex Merchants Ltd</dd>
        <dt>Ethiopia</dt><dd>Libdex Import and Export Ltd</dd>
        <dt>Brand</dt><dd>iTrackzen — GPS fleet tracking</dd>
        <dt>Website</dt><dd>www.libdexltd.com</dd>
        <dt>Email</dt><dd><a href="mailto:<?= e(contact_email()) ?>"><?= e(contact_email()) ?></a></dd>
      </dl>
    </aside>
  </div>
</section>

<section class="section alt">
  <div class="wrap">
    <div class="mvv">
      <div class="card"><span class="card-ic"><?= icon('chart', 26) ?></span><h3>Our mission</h3><p><?= e(setting('mission', 'To make international trade simple, reliable and transparent for every Libdex customer, by handling their imports, exports and logistics with care, honesty and modern technology.')) ?></p></div>
      <div class="card"><span class="card-ic"><?= icon('globe', 26) ?></span><h3>Our vision</h3><p><?= e(setting('vision', 'To be the most trusted import, export and logistics group in East Africa and the Horn of Africa, connecting the region\'s businesses to the world.')) ?></p></div>
      <div class="card"><span class="card-ic"><?= icon('shield', 26) ?></span><h3>Our values</h3>
        <ul class="ticks small">
          <li><?= icon('check', 16) ?> Integrity in every document and every quotation</li>
          <li><?= icon('check', 16) ?> Reliability — we do what we promise</li>
          <li><?= icon('check', 16) ?> Transparency through live tracking</li>
          <li><?= icon('check', 16) ?> Respect for the law in every country we work in</li>
          <li><?= icon('check', 16) ?> Care for our customers, staff and partners</li>
        </ul>
      </div>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow">Structure</p><h2>The Libdex Group structure</h2></div>
    <?php org_chart(); ?>
  </div>
</section>

<section class="section alt">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow">Where we are registered</p><h2>Our countries</h2></div>
    <div class="countries">
      <?php foreach (company_countries() as $c): ?>
        <div class="card country">
          <span class="ent-flag"><?= $c['country'] === 'Kenya' ? flag('ke') : ($c['country'] === 'Ethiopia' ? flag('et') : icon('globe', 26)) ?></span>
          <h3><?= e($c['country']) ?></h3>
          <p><strong><?= e($c['company']) ?></strong><br><?= e($c['note']) ?></p>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow">Brand update</p><h2>We moved to a new logo</h2><p>The old green and black Libdex logo has been replaced by our new official logo.</p></div>
    <?php brand_compare(true); ?>
    <p class="center"><a class="btn btn-outline" href="<?= e(url('brand')) ?>">About the new logo <?= icon('arrow', 16) ?></a></p>
  </div>
</section>

<section class="section alt">
  <div class="wrap narrow">
    <div class="section-head"><h2>About Libdex — questions</h2></div>
    <div class="faq"><?php foreach ($faq as [$qq, $a]): ?><details><summary><?= e($qq) ?></summary><p><?= e($a) ?></p></details><?php endforeach; ?></div>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function org_chart(): void
{
    ?>
<div class="org">
  <div class="org-node top"><span class="ent-role">Parent company</span><strong>Libdex Ltd</strong><small>Head office · Mogadishu, Somalia</small></div>
  <div class="org-branches">
    <div class="org-col">
      <a class="org-node" href="<?= e(url('kenya')) ?>"><?= flag('ke') ?><strong>Libdex Merchants Ltd</strong><small>Registered in Kenya</small></a>
      <a class="org-node brand" href="<?= e(url('itrackzen')) ?>"><?= icon('gps', 22) ?><strong>iTrackzen</strong><small>GPS fleet tracking · itrackzen.net</small></a>
    </div>
    <div class="org-col">
      <a class="org-node" href="<?= e(url('ethiopia')) ?>"><?= flag('et') ?><strong>Libdex Import and Export Ltd</strong><small>Registered in Ethiopia</small></a>
    </div>
  </div>
</div>
<?php
}

function page_leadership(): void
{
    $board = board();
    $team = array_filter(leaders(), fn ($p) => !$p['board']);
    $people = [];
    foreach (leaders() as $p) {
        $people[] = ['@type' => 'ListItem', 'position' => count($people) + 1, 'item' => ['@type' => 'Person', '@id' => abs_url($p['url']) . '#person', 'name' => $p['name'], 'jobTitle' => $p['title'], 'url' => abs_url($p['url'])]];
    }
    page_header([
        'title' => 'Leadership — Board of Directors & Management of Libdex Ltd',
        'description' => 'The Board of Directors and management team of Libdex Ltd: ' . implode(', ', array_map(fn ($p) => $p['name'] . ' (' . $p['short'] . ')', leaders())) . '.',
        'path' => 'leadership',
        'schema' => [
            schema_breadcrumbs(['Leadership' => 'leadership']),
            ['@type' => 'ItemList', 'name' => 'Leadership of Libdex Ltd', 'itemListElement' => $people],
        ],
    ]);
    page_hero('Leadership', 'Board of Directors & management', 'Libdex Ltd is governed by its Board of Directors and run day to day by its Chief Executive Officer and management team.', ['Leadership' => 'leadership']);
    ?>
<section class="section">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow">Governance</p><h2>Board of Directors</h2></div>
    <?php leader_cards(true, $board); ?>
  </div>
</section>
<section class="section alt">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow">Management</p><h2>Management team</h2><p>The executives responsible for operations, finance, technology, marketing &amp; sales and legal affairs.</p></div>
    <?php leader_cards(true, $team); ?>
  </div>
</section>
<section class="section">
  <div class="wrap narrow prose">
    <h2>How Libdex is governed</h2>
    <p>The Board of Directors of Libdex Ltd sets the company's strategy, approves major decisions and oversees its operations and subsidiaries: Libdex Merchants Ltd in Kenya, Libdex Import and Export Ltd in Ethiopia and the iTrackzen brand.</p>
    <p>The Board is made up of <?= implode(', ', array_map(fn ($p) => '<strong>' . e($p['name']) . '</strong> (' . e($p['title']) . ')', array_values($board))) ?>. The Chief Executive Officer runs the business with the management team and reports to the Board.</p>
    <p>Official letters of the company carry a reference and verification code. You can confirm any letter signed on behalf of Libdex at <a href="<?= e(url('verify')) ?>">libdexltd.com/verify</a>.</p>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function page_services(): void
{
    page_header([
        'title' => 'Services — Import, Export, Freight, Customs & Logistics | Libdex',
        'description' => 'Libdex services: import and export handling, freight forwarding, customs clearance, road transport, warehousing, procurement and iTrackzen GPS fleet tracking in Kenya, Ethiopia and East Africa.',
        'path' => 'services',
        'schema' => [schema_breadcrumbs(['Services' => 'services']), [
            '@type' => 'ItemList',
            'itemListElement' => array_values(array_map(fn ($slug, $s, $i) => ['@type' => 'ListItem', 'position' => $i + 1, 'url' => abs_url('services/' . $slug), 'name' => $s['title']], array_keys(services()), services(), array_keys(array_values(services())))),
        ]],
    ]);
    page_hero('Services', 'Trade and logistics services under one roof', 'Whether you import, export or run your own fleet, Libdex has a service that takes the work off your hands.', ['Services' => 'services']);
    ?>
<section class="section">
  <div class="wrap">
    <div class="service-list">
      <?php foreach (services() as $slug => $s): ?>
        <article class="card service-row">
          <span class="card-ic"><?= icon($s['icon'], 30) ?></span>
          <div>
            <h2><a href="<?= e(url('services/' . $slug)) ?>"><?= e($s['title']) ?></a></h2>
            <p><?= e($s['intro']) ?></p>
            <ul class="ticks small cols"><?php foreach (array_slice($s['points'], 0, 4) as $pt): ?><li><?= icon('check', 16) ?> <?= e($pt) ?></li><?php endforeach; ?></ul>
            <a class="more" href="<?= e(url('services/' . $slug)) ?>">Read more about <?= e(strtolower($s['title'])) ?> <?= icon('arrow', 16) ?></a>
          </div>
        </article>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function page_service(string $slug): void
{
    $s = services()[$slug];
    page_header([
        'title' => $s['title'] . ' | Libdex Ltd — Kenya & Ethiopia',
        'description' => $s['short'] . ' ' . 'Libdex Ltd, with Libdex Merchants Ltd (Kenya) and Libdex Import and Export Ltd (Ethiopia).',
        'path' => 'services/' . $slug,
        'schema' => [
            schema_breadcrumbs(['Services' => 'services', $s['title'] => 'services/' . $slug]),
            ['@type' => 'Service', 'name' => $s['title'], 'description' => $s['intro'], 'provider' => ['@id' => org_id()], 'areaServed' => ['Kenya', 'Ethiopia', 'East Africa'], 'url' => abs_url('services/' . $slug), 'serviceType' => $s['title']],
        ],
    ]);
    page_hero('Services', $s['title'], $s['short'], ['Services' => 'services', $s['title'] => 'services/' . $slug]);
    ?>
<section class="section">
  <div class="wrap with-aside">
    <div class="prose">
      <p class="lead-dark"><?= e($s['intro']) ?></p>
      <h2>What is included</h2>
      <ul class="ticks"><?php foreach ($s['points'] as $pt): ?><li><?= icon('check', 18) ?> <?= e($pt) ?></li><?php endforeach; ?></ul>
      <?= paragraphs($s['body']) ?>
      <?php if ($slug === 'fleet-tracking'): ?>
        <p><a class="btn btn-teal" href="https://itrackzen.net" target="_blank" rel="noopener">Go to itrackzen.net <?= icon('arrow', 16) ?></a></p>
      <?php endif; ?>
      <h2>Which Libdex company serves you</h2>
      <p>Customers in <strong>Kenya</strong> are served by <a href="<?= e(url('kenya')) ?>">Libdex Merchants Ltd</a>, customers in <strong>Ethiopia</strong> by <a href="<?= e(url('ethiopia')) ?>">Libdex Import and Export Ltd</a>, and all other customers by <a href="<?= e(url('about')) ?>">Libdex Ltd</a>.</p>
    </div>
    <aside class="aside">
      <div class="card quote-card">
        <h3>Get a quotation</h3>
        <p>Send us the details of your cargo and we will reply with a clear price.</p>
        <a class="btn btn-accent btn-block" href="<?= e(url('quote?service=' . $slug)) ?>">Request a quote</a>
        <a class="btn btn-outline btn-block" href="<?= e(url('contact')) ?>">Contact us</a>
      </div>
      <div class="card">
        <h3>Other services</h3>
        <ul class="side-links">
          <?php foreach (services() as $sl => $o): if ($sl === $slug) continue; ?>
            <li><a href="<?= e(url('services/' . $sl)) ?>"><?= icon($o['icon'], 18) ?> <?= e($o['title']) ?></a></li>
          <?php endforeach; ?>
        </ul>
      </div>
    </aside>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function page_group(): void
{
    page_header([
        'title' => 'Libdex Group Companies — Libdex Merchants Ltd (Kenya), Libdex Import and Export Ltd (Ethiopia), iTrackzen',
        'description' => 'The Libdex Group: Libdex Ltd (parent), Libdex Merchants Ltd registered in Kenya, Libdex Import and Export Ltd registered in Ethiopia, and the iTrackzen GPS fleet-tracking brand.',
        'path' => 'group',
        'schema' => [schema_breadcrumbs(['Group companies' => 'group'])],
    ]);
    page_hero('The Libdex Group', 'Group companies and brands', 'Libdex Ltd and its subsidiaries — each registered in the country it serves.', ['Group companies' => 'group']);
    ?>
<section class="section">
  <div class="wrap">
    <?php org_chart(); ?>
  </div>
</section>
<section class="section alt">
  <div class="wrap">
    <?php foreach (entities() as $k => $en): ?>
      <article class="card entity-row" id="<?= e($k) ?>">
        <span class="ent-flag"><?= $k === 'merchants' ? flag('ke') : ($k === 'ethiopia' ? flag('et') : ($k === 'itrackzen' ? icon('gps', 28) : icon('building', 28))) ?></span>
        <div>
          <p class="ent-role"><?= e($en['role']) ?></p>
          <h2><a href="<?= e(url($en['slug'])) ?>"><?= e($en['name']) ?></a></h2>
          <p><?= e($en['summary']) ?></p>
          <dl class="inline-dl">
            <?php if ($en['country']): ?><dt>Country</dt><dd><?= e($en['country']) ?></dd><?php endif; ?>
            <?php if ($en['reg_no']): ?><dt>Registration No.</dt><dd><?= e($en['reg_no']) ?></dd><?php endif; ?>
            <?php if ($en['tax_id']): ?><dt>Tax PIN / TIN</dt><dd><?= e($en['tax_id']) ?></dd><?php endif; ?>
            <?php if ($en['address']): ?><dt>Address</dt><dd><?= e(preg_replace('~\R~', ', ', $en['address'])) ?></dd><?php endif; ?>
            <?php if (!empty($en['website'])): ?><dt>Website</dt><dd><a href="<?= e($en['website']) ?>" rel="noopener" target="_blank"><?= e(preg_replace('~^https?://~', '', $en['website'])) ?></a></dd><?php endif; ?>
          </dl>
        </div>
      </article>
    <?php endforeach; ?>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function page_entity(string $key): void
{
    $en = entity($key);
    $country = $en['country'];
    $isKe = $key === 'merchants';
    $title = $en['name'] . ' — Libdex ' . $country . ' | Import, Export & Logistics';
    $desc = $en['name'] . ' is the Libdex Group company registered in ' . $country . '. Import, export, freight forwarding, customs clearance and transport' . ($isKe ? ', plus iTrackzen GPS fleet tracking' : '') . '.';
    page_header([
        'title' => $title,
        'description' => $desc,
        'path' => $en['slug'],
        'schema' => [schema_breadcrumbs(['Group companies' => 'group', $en['name'] => $en['slug']])],
    ]);
    page_hero('Libdex ' . $country, $en['name'], 'A Libdex Group company registered in ' . ($isKe ? 'the Republic of Kenya' : 'the Federal Democratic Republic of Ethiopia') . '.', ['Group companies' => 'group', $en['name'] => $en['slug']], '<div class="hero-flag">' . flag($isKe ? 'ke' : 'et') . '</div>');
    ?>
<section class="section">
  <div class="wrap with-aside">
    <div class="prose">
      <h2>About <?= e($en['name']) ?></h2>
      <p><?= e($en['summary']) ?></p>
      <?php if ($isKe): ?>
        <p>Libdex Merchants Ltd is the home of <a href="<?= e(url('itrackzen')) ?>"><strong>iTrackzen</strong></a>, the Libdex fleet-management and GPS-tracking brand. Transport companies, logistics firms and businesses in Kenya use iTrackzen at <a href="https://itrackzen.net" rel="noopener" target="_blank">itrackzen.net</a> to see their vehicles live, review trips and get alerts.</p>
        <?php $mb = port_images()['mombasa']; ?>
        <figure class="port-card inline"><img src="<?= e(url($mb['src'])) ?>" alt="<?= e(($mb['photo'] ? 'Photo: ' : 'Illustration: ') . $mb['title']) ?>" width="1920" height="1080" loading="lazy"><figcaption><strong><?= e($mb['title']) ?></strong><?php if (!$mb['photo']): ?><small>Illustration</small><?php elseif ($mb['credit']): ?><?= photo_credit($mb['credit']) ?><?php endif; ?></figcaption></figure>
        <p>In Kenya, Libdex Merchants Ltd offers import and export handling, clearing and forwarding, inland and cross-border transport, procurement and general trading, as well as GPS tracking devices and fleet management.</p>
      <?php else: ?>
        <p>In Ethiopia, Libdex Import and Export Ltd helps importers bring in goods and helps Ethiopian producers sell to buyers abroad. The company handles trade documentation, freight forwarding, customs procedures and inland transport, and sources goods on behalf of its customers.</p>
        <p>Because Ethiopia is a landlocked country, most sea cargo reaches it through neighbouring ports and then travels by road or rail. Libdex plans the full journey — sea freight, transit documents and inland trucking — so customers have one partner from the port of loading to the final destination.</p>
      <?php endif; ?>
      <h2>Services in <?= e($country) ?></h2>
      <ul class="ticks cols">
        <?php foreach (services() as $slug => $s): if (!$isKe && $slug === 'fleet-tracking') continue; ?>
          <li><?= icon('check', 18) ?> <a href="<?= e(url('services/' . $slug)) ?>"><?= e($s['title']) ?></a></li>
        <?php endforeach; ?>
      </ul>
      <h2>Part of the Libdex Group</h2>
      <p><?= e($en['name']) ?> is a subsidiary of <a href="<?= e(url('about')) ?>">Libdex Ltd</a>. Its sister company is <?= $isKe ? '<a href="' . e(url('ethiopia')) . '">Libdex Import and Export Ltd</a> in Ethiopia' : '<a href="' . e(url('kenya')) . '">Libdex Merchants Ltd</a> in Kenya, which also operates the iTrackzen brand' ?>.</p>
    </div>
    <aside class="aside">
      <div class="card facts">
        <h3>Company details</h3>
        <dl>
          <dt>Company name</dt><dd><?= e($en['name']) ?></dd>
          <dt>Registered in</dt><dd><?= e($country) ?></dd>
          <?php if ($en['reg_no']): ?><dt>Registration No.</dt><dd><?= e($en['reg_no']) ?></dd><?php endif; ?>
          <?php if ($en['tax_id']): ?><dt><?= $isKe ? 'KRA PIN' : 'TIN' ?></dt><dd><?= e($en['tax_id']) ?></dd><?php endif; ?>
          <dt>Parent company</dt><dd>Libdex Ltd</dd>
          <?php if ($isKe): ?><dt>Brand</dt><dd>iTrackzen (itrackzen.net)</dd><?php endif; ?>
          <?php if ($en['address']): ?><dt>Address</dt><dd><?= nl2br(e($en['address'])) ?></dd><?php endif; ?>
          <?php if ($en['phone']): ?><dt>Phone</dt><dd><a href="tel:<?= e(preg_replace('~[^+\d]~', '', $en['phone'])) ?>"><?= e($en['phone']) ?></a></dd><?php endif; ?>
          <dt>Email</dt><dd><a href="mailto:<?= e($en['email'] ?: contact_email()) ?>"><?= e($en['email'] ?: contact_email()) ?></a></dd>
        </dl>
        <a class="btn btn-accent btn-block" href="<?= e(url('quote')) ?>">Request a quote</a>
      </div>
    </aside>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function page_itrackzen(): void
{
    page_header([
        'title' => 'iTrackzen — GPS Fleet Tracking & Fleet Management in Kenya | A Libdex brand',
        'description' => 'iTrackzen is the Libdex GPS fleet-tracking and fleet-management system, operated by Libdex Merchants Ltd in Kenya. Live vehicle tracking, trip history, alerts and reports at itrackzen.net.',
        'path' => 'itrackzen',
        'schema' => [
            schema_breadcrumbs(['iTrackzen' => 'itrackzen']),
            ['@type' => 'Service', 'name' => 'iTrackzen GPS fleet tracking', 'brand' => ['@type' => 'Brand', 'name' => 'iTrackzen'], 'provider' => ['@id' => abs_url('kenya') . '#organization'], 'areaServed' => 'Kenya', 'url' => 'https://itrackzen.net', 'serviceType' => 'Fleet management and GPS tracking'],
        ],
        'body_class' => 'itz',
    ]);
    page_hero('A Libdex brand · Kenya', 'iTrackzen — fleet management & GPS tracking', 'Know where every vehicle is, right now. iTrackzen is operated by Libdex Merchants Ltd in Kenya.', ['iTrackzen' => 'itrackzen'], '<p class="row-btns"><a class="btn btn-teal btn-lg" href="https://itrackzen.net" target="_blank" rel="noopener">Open itrackzen.net ' . icon('arrow', 18) . '</a></p>');
    $features = [
        ['gps', 'Live tracking', 'See every vehicle on the map in real time, from a computer or a phone.'],
        ['clock', 'Trip history', 'Replay any trip: route, stops, speed and time at each location.'],
        ['shield', 'Alerts', 'Speeding, geofence entry and exit, ignition on/off, long idling and power-cut alerts.'],
        ['chart', 'Reports', 'Mileage, fuel use, working hours and driver behaviour reports for better decisions.'],
        ['truck', 'For every fleet', 'Trucks, buses, matatus, taxis, delivery vans, motorbikes, machinery and private cars.'],
        ['users', 'Installation & support', 'GPS device supply, professional installation and local support from our team in Kenya.'],
    ];
    ?>
<section class="section">
  <div class="wrap">
    <div class="section-head"><p class="eyebrow teal">Features</p><h2>Everything you need to control your fleet</h2></div>
    <div class="cards-3">
      <?php foreach ($features as [$ic, $t, $d]): ?>
        <div class="card"><span class="card-ic teal"><?= icon($ic, 26) ?></span><h3><?= e($t) ?></h3><p><?= e($d) ?></p></div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<section class="section itz-band">
  <div class="wrap split">
    <div>
      <h2>Used on Libdex cargo — available to your business</h2>
      <p>Every Libdex-managed road trip can be followed through iTrackzen, so our customers can see their cargo moving. The same platform is available to transport companies and any business that runs vehicles.</p>
      <p>iTrackzen is a brand of <a href="<?= e(url('kenya')) ?>">Libdex Merchants Ltd</a>, the Libdex Group company registered in Kenya.</p>
      <div class="row-btns"><a class="btn btn-teal" href="https://itrackzen.net" target="_blank" rel="noopener">Visit itrackzen.net <?= icon('arrow', 16) ?></a><a class="btn btn-ghost-light" href="<?= e(url('contact')) ?>">Ask for a demo</a></div>
    </div>
    <div class="itz-visual" aria-hidden="true"><?= itz_art() ?></div>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function status_progress(string $status): int
{
    $order = array_keys(shipment_statuses());
    $i = array_search($status, $order, true);
    if ($status === 'delivered') {
        return 100;
    }
    if ($i === false || in_array($status, ['on_hold', 'cancelled'], true)) {
        return 0;
    }
    return (int) round(($i + 1) / 10 * 100);
}

function page_track(): void
{
    $no = strtoupper(preg_replace('~[^A-Za-z0-9-]~', '', get('no')));
    $ship = null;
    $events = [];
    $limited = false;
    if ($no !== '') {
        if (!throttle('track', 60, 600)) {
            $limited = true;
        } else {
            $ship = row('SELECT * FROM shipments WHERE tracking_no = ?', [$no]);
            if ($ship) {
                $events = rows('SELECT * FROM shipment_events WHERE shipment_id = ? AND is_public = 1 ORDER BY happened_at DESC, id DESC', [$ship['id']]);
            }
        }
    }
    page_header([
        'title' => $no ? 'Tracking ' . $no . ' | Libdex' : 'Track a Shipment | Libdex Ltd',
        'description' => 'Track your Libdex shipment online. Enter your tracking number to see the current status and history of your cargo.',
        'path' => 'track',
        'noindex' => $no !== '',
        'schema' => [schema_breadcrumbs(['Track a shipment' => 'track'])],
    ]);
    $form = '<form class="track-box big" action="' . e(url('track')) . '" method="get" role="search">' . icon('search', 20)
        . '<label for="t-no" class="sr">Tracking number</label><input id="t-no" name="no" value="' . e($no) . '" placeholder="Tracking number, e.g. LDX26AB123456" required autocomplete="off">'
        . '<button class="btn btn-accent" type="submit">Track</button></form>';
    page_hero('Shipment tracking', 'Track your shipment', 'Enter the tracking number on your Libdex booking confirmation, invoice or SMS.', ['Track a shipment' => 'track'], $form);
    ?>
<section class="section">
  <div class="wrap narrow">
    <?php if ($limited): ?>
      <div class="notice warn">Too many searches. Please wait a few minutes and try again.</div>
    <?php elseif ($no !== '' && !$ship): ?>
      <div class="notice warn"><strong>No shipment found for “<?= e($no) ?>”.</strong> Check the number and try again, or <a href="<?= e(url('contact')) ?>">contact us</a> with your booking details.</div>
    <?php elseif ($ship):
        $st = shipment_statuses()[$ship['status']] ?? $ship['status'];
        $pct = status_progress($ship['status']); ?>
      <div class="card track-result">
        <div class="tr-head">
          <div><span class="muted">Tracking number</span><h2><?= e($ship['tracking_no']) ?></h2></div>
          <span class="status-pill s-<?= e($ship['status']) ?>"><?= e($st) ?></span>
        </div>
        <div class="tr-route">
          <div><span class="muted">From</span><strong><?= e($ship['origin'] ?: '—') ?></strong></div>
          <div class="tr-arrow"><?= icon($ship['mode'] === 'air' ? 'plane' : ($ship['mode'] === 'road' ? 'truck' : 'ship'), 26) ?></div>
          <div><span class="muted">To</span><strong><?= e($ship['destination'] ?: '—') ?></strong></div>
        </div>
        <div class="progress" role="progressbar" aria-valuenow="<?= $pct ?>" aria-valuemin="0" aria-valuemax="100"><span style="width:<?= $pct ?>%"></span></div>
        <dl class="tr-facts">
          <div><dt>Service</dt><dd><?= e(shipment_directions()[$ship['direction']] ?? '') ?> · <?= e(shipment_modes()[$ship['mode']] ?? '') ?></dd></div>
          <?php if ($ship['eta'] && $ship['status'] !== 'delivered'): ?><div><dt>Estimated arrival</dt><dd><?= e(fmt_date($ship['eta'])) ?></dd></div><?php endif; ?>
          <?php if ($ship['delivered_at']): ?><div><dt>Delivered</dt><dd><?= e(fmt_date($ship['delivered_at'], 'j F Y, H:i')) ?></dd></div><?php endif; ?>
          <?php if ($ship['packages']): ?><div><dt>Packages</dt><dd><?= (int) $ship['packages'] ?></dd></div><?php endif; ?>
          <?php if ($ship['weight_kg']): ?><div><dt>Weight</dt><dd><?= e(number_format((float) $ship['weight_kg'])) ?> kg</dd></div><?php endif; ?>
          <?php if ($ship['container_no']): ?><div><dt>Container</dt><dd><?= e($ship['container_no']) ?></dd></div><?php endif; ?>
          <div><dt>Handled by</dt><dd><?= e(entity($ship['entity'])['name']) ?></dd></div>
        </dl>
        <?php if ($ship['vehicle']): ?><p class="muted small"><?= icon('gps', 16) ?> This cargo is on a GPS-tracked vehicle (iTrackzen).</p><?php endif; ?>
        <h3>Shipment history</h3>
        <?php if (!$events): ?><p class="muted">No updates yet.</p><?php endif; ?>
        <ol class="timeline">
          <?php foreach ($events as $i => $ev): ?>
            <li class="<?= $i === 0 ? 'now' : '' ?>">
              <time><?= e(fmt_date($ev['happened_at'], 'j M Y · H:i')) ?></time>
              <strong><?= e(shipment_statuses()[$ev['status']] ?? $ev['status']) ?></strong>
              <?php if ($ev['location']): ?><span><?= icon('pin', 14) ?> <?= e($ev['location']) ?></span><?php endif; ?>
              <?php if ($ev['note']): ?><p><?= e($ev['note']) ?></p><?php endif; ?>
            </li>
          <?php endforeach; ?>
        </ol>
      </div>
    <?php else: ?>
      <div class="cards-3 small-cards">
        <div class="card"><?= icon('box', 24) ?><h3>Where is the number?</h3><p>It starts with <strong>LDX</strong> and is printed on your booking confirmation and invoice.</p></div>
        <div class="card"><?= icon('gps', 24) ?><h3>Trucks on the road</h3><p>Road cargo is tracked live by iTrackzen; status updates appear here.</p></div>
        <div class="card"><?= icon('phone', 24) ?><h3>Need help?</h3><p><a href="<?= e(url('contact')) ?>">Contact us</a> with your name and booking details.</p></div>
      </div>
    <?php endif; ?>
  </div>
</section>
<?php
    page_footer();
}

function enquiry_form(string $kind, array $old = [], array $errors = []): void
{
    $svc = $old['service'] ?? get('service');
    ?>
<form class="form card" method="post" action="<?= e(url($kind === 'quote' ? 'quote' : 'contact')) ?>" novalidate>
  <?= csrf_field() ?>
  <div class="hp" aria-hidden="true"><label>Leave empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
  <?php if ($errors): ?><div class="notice warn"><?= implode('<br>', array_map('e', $errors)) ?></div><?php endif; ?>
  <div class="grid-2">
    <label>Full name *<input name="name" required maxlength="120" value="<?= e($old['name'] ?? '') ?>" autocomplete="name"></label>
    <label>Company<input name="company" maxlength="160" value="<?= e($old['company'] ?? '') ?>" autocomplete="organization"></label>
    <label>Email *<input type="email" name="email" required maxlength="160" value="<?= e($old['email'] ?? '') ?>" autocomplete="email"></label>
    <label>Phone / WhatsApp<input name="phone" maxlength="40" value="<?= e($old['phone'] ?? '') ?>" autocomplete="tel"></label>
  </div>
  <?php if ($kind === 'quote'): ?>
    <div class="grid-2">
      <label>Service *
        <select name="service" required>
          <?php foreach (services() as $slug => $s): ?><option value="<?= e($slug) ?>"<?= $svc === $slug ? ' selected' : '' ?>><?= e($s['title']) ?></option><?php endforeach; ?>
        </select>
      </label>
      <label>Transport
        <select name="mode"><?php foreach (shipment_modes() as $k => $m): ?><option value="<?= e($m) ?>"<?= ($old['mode'] ?? '') === $m ? ' selected' : '' ?>><?= e($m) ?></option><?php endforeach; ?><option value="Not sure">Not sure — advise me</option></select>
      </label>
      <label>From (origin) *<input name="origin" required maxlength="160" placeholder="City, country" value="<?= e($old['origin'] ?? get('from')) ?>"></label>
      <label>To (destination) *<input name="destination" required maxlength="160" placeholder="City, country" value="<?= e($old['destination'] ?? get('to')) ?>"></label>
    </div>
    <label>Cargo description *<input name="cargo" required maxlength="300" placeholder="e.g. 2 × 40ft containers of building materials, 24 tonnes" value="<?= e($old['cargo'] ?? '') ?>"></label>
  <?php else: ?>
    <label>Subject
      <select name="service">
        <option>General enquiry</option><option>Import / export</option><option>Customs clearance</option><option>Transport</option><option>iTrackzen GPS tracking</option><option>Careers</option><option>Partnership</option>
      </select>
    </label>
  <?php endif; ?>
  <label><?= $kind === 'quote' ? 'Anything else we should know' : 'Message *' ?><textarea name="message" rows="5" maxlength="4000" <?= $kind === 'quote' ? '' : 'required' ?>><?= e($old['message'] ?? '') ?></textarea></label>
  <label class="check"><input type="checkbox" name="consent" value="1" required <?= !empty($old['consent']) ? 'checked' : '' ?>> I agree that Libdex may use these details to answer my request (<a href="<?= e(url('privacy')) ?>">privacy policy</a>).</label>
  <button class="btn btn-accent btn-lg" type="submit"><?= $kind === 'quote' ? 'Send quote request' : 'Send message' ?> <?= icon('arrow', 18) ?></button>
</form>
<?php
}

function handle_enquiry(string $kind): array
{
    csrf_check();
    $d = [
        'name' => mb_substr(post('name'), 0, 120),
        'company' => mb_substr(post('company'), 0, 160),
        'email' => mb_substr(post('email'), 0, 160),
        'phone' => mb_substr(post('phone'), 0, 40),
        'service' => mb_substr(post('service'), 0, 120),
        'origin' => mb_substr(post('origin', get('from')), 0, 160),
        'destination' => mb_substr(post('destination', get('to')), 0, 160),
        'cargo' => mb_substr(post('cargo'), 0, 300),
        'message' => mb_substr(post('message'), 0, 4000),
        'mode' => mb_substr(post('mode'), 0, 60),
        'consent' => post('consent'),
    ];
    $err = [];
    if (post('website') !== '') {
        return [true, $d, []]; // a bot filled the hidden field: pretend success
    }
    if ($d['name'] === '') {
        $err[] = 'Please enter your name.';
    }
    if (!filter_var($d['email'], FILTER_VALIDATE_EMAIL)) {
        $err[] = 'Please enter a valid email address.';
    }
    if ($kind === 'quote' && ($d['origin'] === '' || $d['destination'] === '' || $d['cargo'] === '')) {
        $err[] = 'Please fill in origin, destination and cargo.';
    }
    if ($kind === 'contact' && $d['message'] === '') {
        $err[] = 'Please write a message.';
    }
    if (!$d['consent']) {
        $err[] = 'Please tick the consent box.';
    }
    if (!$err && !throttle('enquiry', 5, 3600)) {
        $err[] = 'You have sent several requests already. Please try again later or email us directly.';
    }
    if ($err) {
        return [false, $d, $err];
    }
    $svcName = services()[$d['service']]['title'] ?? $d['service'];
    $id = insert('enquiries', [
        'kind' => $kind, 'name' => $d['name'], 'company' => $d['company'], 'email' => $d['email'], 'phone' => $d['phone'],
        'service' => $svcName, 'origin' => $d['origin'], 'destination' => $d['destination'],
        'cargo' => trim($d['cargo'] . ($d['mode'] ? ' (' . $d['mode'] . ')' : '')), 'message' => $d['message'],
        'ip' => client_ip(), 'created_at' => now(),
    ]);
    notify_enquiry($id);
    return [true, $d, []];
}

function page_quote(): void
{
    start_session();
    $sent = false;
    $old = [];
    $errors = [];
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        [$sent, $old, $errors] = handle_enquiry('quote');
    }
    page_header([
        'title' => 'Request a Quote — Freight, Customs & Logistics | Libdex',
        'description' => 'Request a free quotation from Libdex for import, export, freight forwarding, customs clearance, transport or iTrackzen GPS tracking.',
        'path' => 'quote',
        'schema' => [schema_breadcrumbs(['Request a quote' => 'quote'])],
    ]);
    page_hero('Quotation', 'Request a quote', 'Tell us about your cargo. A Libdex officer will reply with a clear, all-in price.', ['Request a quote' => 'quote']);
    ?>
<section class="section">
  <div class="wrap with-aside">
    <div>
      <?php if ($sent): ?>
        <div class="card success-card"><?= icon('check', 40) ?><h2>Thank you — your request has been received.</h2><p>A Libdex officer will contact you shortly at the email or phone number you gave.</p><a class="btn btn-outline" href="<?= e(url('')) ?>">Back to home</a></div>
      <?php else: enquiry_form('quote', $old, $errors); endif; ?>
    </div>
    <aside class="aside">
      <div class="card"><h3>What helps us quote fast</h3>
        <ul class="ticks small">
          <li><?= icon('check', 16) ?> Type of goods and HS code if known</li>
          <li><?= icon('check', 16) ?> Number of containers or packages, weight and volume</li>
          <li><?= icon('check', 16) ?> Pick-up and delivery addresses</li>
          <li><?= icon('check', 16) ?> Incoterm (FOB, CIF, EXW, DAP …)</li>
          <li><?= icon('check', 16) ?> When the cargo will be ready</li>
        </ul>
      </div>
      <?php contact_cards(true); ?>
    </aside>
  </div>
</section>
<?php
    page_footer();
}

function contact_cards(bool $compact = false): void
{
    ?>
<div class="card contact-card">
  <h3>Contact Libdex</h3>
  <ul class="f-contact dark">
    <li><?= icon('mail', 18) ?> <a href="mailto:<?= e(contact_email()) ?>"><?= e(contact_email()) ?></a></li>
    <?php if ($ph = setting('contact_phone')): ?><li><?= icon('phone', 18) ?> <a href="tel:<?= e(preg_replace('~[^+\d]~', '', $ph)) ?>"><?= e($ph) ?></a></li><?php endif; ?>
    <?php if ($wa = setting('whatsapp')): ?><li><?= icon('whatsapp', 18) ?> <a href="https://wa.me/<?= e(preg_replace('~\D~', '', $wa)) ?>" target="_blank" rel="noopener">WhatsApp <?= e($wa) ?></a></li><?php endif; ?>
    <?php if ($h = setting('hours')): ?><li><?= icon('clock', 18) ?> <?= e($h) ?></li><?php endif; ?>
  </ul>
</div>
<?php
}

function page_contact(): void
{
    start_session();
    $sent = false;
    $old = [];
    $errors = [];
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        [$sent, $old, $errors] = handle_enquiry('contact');
    }
    page_header([
        'title' => 'Contact Libdex Ltd — Kenya, Ethiopia & Head Office',
        'description' => 'Contact Libdex Ltd, Libdex Merchants Ltd (Kenya), Libdex Import and Export Ltd (Ethiopia) or iTrackzen. Email ' . contact_email() . '.',
        'path' => 'contact',
        'schema' => [schema_breadcrumbs(['Contact' => 'contact']), ['@type' => 'ContactPage', 'url' => abs_url('contact'), 'name' => 'Contact Libdex', 'about' => ['@id' => org_id()]]],
    ]);
    page_hero('Contact', 'Contact Libdex', 'Questions, quotations, partnerships or iTrackzen — we are here to help.', ['Contact' => 'contact']);
    ?>
<section class="section">
  <div class="wrap with-aside">
    <div>
      <?php if ($sent): ?>
        <div class="card success-card"><?= icon('check', 40) ?><h2>Thank you — your message has been sent.</h2><p>We will get back to you as soon as possible.</p></div>
      <?php else: enquiry_form('contact', $old, $errors); endif; ?>
    </div>
    <aside class="aside"><?php contact_cards(); ?></aside>
  </div>
</section>
<section class="section alt">
  <div class="wrap">
    <div class="section-head"><h2>Our offices and companies</h2></div>
    <div class="cards-3">
      <?php foreach (['libdex', 'merchants', 'ethiopia'] as $k): $en = entity($k); ?>
        <div class="card office">
          <span class="ent-flag"><?= $k === 'merchants' ? flag('ke') : ($k === 'ethiopia' ? flag('et') : icon('building', 26)) ?></span>
          <h3><?= e($en['name']) ?></h3>
          <p class="muted"><?= e($en['role']) ?></p>
          <ul class="f-contact dark">
            <?php if ($k === 'libdex' && setting('hq_address')): ?><li><?= icon('pin', 16) ?> <span><?= nl2br(e(setting('hq_address'))) ?></span></li><?php endif; ?>
            <?php if ($en['address']): ?><li><?= icon('pin', 16) ?> <span><?= nl2br(e($en['address'])) ?></span></li><?php endif; ?>
            <?php if ($en['phone']): ?><li><?= icon('phone', 16) ?> <a href="tel:<?= e(preg_replace('~[^+\d]~', '', $en['phone'])) ?>"><?= e($en['phone']) ?></a></li><?php endif; ?>
            <li><?= icon('mail', 16) ?> <a href="mailto:<?= e($en['email'] ?: contact_email()) ?>"><?= e($en['email'] ?: contact_email()) ?></a></li>
          </ul>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php
    page_footer();
}

function page_verify(string $code = ''): void
{
    $code = strtoupper(preg_replace('~[^A-Za-z0-9-]~', '', $code !== '' ? $code : get('code')));
    $letter = null;
    $limited = false;
    if ($code !== '') {
        if (!throttle('verify', 40, 600)) {
            $limited = true;
        } else {
            $letter = row("SELECT * FROM letters WHERE (verify_code = ? OR UPPER(REPLACE(ref, '/', '-')) = ?) AND status IN ('issued','revoked') AND type <> 'personal_statement'", [$code, str_replace('/', '-', $code)]);
            if (!$letter) {
                $slip = row("SELECT * FROM payslips WHERE (verify_code = ? OR UPPER(REPLACE(ref, '/', '-')) = ?) AND status IN ('issued','revoked')", [$code, str_replace('/', '-', $code)]);
                if ($slip) {
                    // shown in the same result card as a letter
                    $letter = [
                        'entity' => $slip['entity'], 'status' => $slip['status'], 'ref' => $slip['ref'], 'letter_date' => $slip['pay_date'] ?: $slip['period'] . '-01',
                        'revoked_at' => $slip['revoked_at'], 'payslip' => $slip,
                    ];
                }
            }
        }
    }
    page_header([
        'title' => 'Verify a Libdex Document',
        'description' => 'Check that a letter, payslip or document from Libdex Ltd, Libdex Merchants Ltd or Libdex Import and Export Ltd is genuine.',
        'path' => 'verify',
        'noindex' => $code !== '',
        'schema' => [schema_breadcrumbs(['Verify a document' => 'verify'])],
    ]);
    $form = '<form class="track-box big" action="' . e(url('verify')) . '" method="get">' . icon('shield', 20)
        . '<label for="v-code" class="sr">Verification code</label><input id="v-code" name="code" value="' . e($code) . '" placeholder="Verification code, e.g. AB2CD-EF3GH" required autocomplete="off">'
        . '<button class="btn btn-accent" type="submit">Verify</button></form>';
    page_hero('Document verification', 'Verify a Libdex document', 'Every official Libdex letter and payslip has a verification code and a QR code. Enter the code to confirm the document is genuine.', ['Verify a document' => 'verify'], $form);
    ?>
<section class="section">
  <div class="wrap narrow">
    <?php if ($limited): ?>
      <div class="notice warn">Too many checks. Please wait a few minutes and try again.</div>
    <?php elseif ($code !== '' && !$letter): ?>
      <div class="notice bad"><strong>Not found.</strong> No issued Libdex document matches “<?= e($code) ?>”. The document may not be genuine. Please contact us at <a href="mailto:<?= e(contact_email()) ?>"><?= e(contact_email()) ?></a>.</div>
    <?php elseif ($letter): $en = entity($letter['entity']); $revoked = $letter['status'] === 'revoked'; ?>
      <div class="card verify-result <?= $revoked ? 'revoked' : 'valid' ?>">
        <div class="vr-head"><?= icon($revoked ? 'x' : 'check', 34) ?>
          <div><h2><?= $revoked ? 'This document has been revoked' : 'Genuine document' ?></h2>
          <p><?= $revoked ? 'It was issued by ' . e($en['name']) . ' but is no longer valid.' : 'This document was issued by ' . e($en['name']) . '.' ?></p></div>
        </div>
        <?php if (!empty($letter['payslip'])): $ps = $letter['payslip']; ?>
        <dl class="tr-facts">
          <div><dt>Document</dt><dd>Payslip — <?= e(period_label($ps['period'])) ?></dd></div>
          <div><dt>Payslip no.</dt><dd><?= e($ps['ref']) ?></dd></div>
          <div><dt>Employee</dt><dd><?= e(trim($ps['employee_title'] . ' ' . $ps['employee_name'])) ?></dd></div>
          <div><dt>Position</dt><dd><?= e($ps['position']) ?></dd></div>
          <div><dt>Issued by</dt><dd><?= e($en['name']) ?></dd></div>
          <?php if ($ps['pay_date']): ?><div><dt>Pay date</dt><dd><?= e(fmt_date($ps['pay_date'])) ?></dd></div><?php endif; ?>
          <div><dt>Gross earnings</dt><dd><?= e(money($ps['gross'], $ps['currency'])) ?></dd></div>
          <div><dt>Net pay</dt><dd><?= e(money($ps['net'], $ps['currency'])) ?></dd></div>
          <?php if ($revoked): ?><div><dt>Revoked on</dt><dd><?= e(fmt_date($letter['revoked_at'])) ?></dd></div><?php endif; ?>
        </dl>
        <?php else: ?>
        <dl class="tr-facts">
          <div><dt>Reference</dt><dd><?= e($letter['ref']) ?></dd></div>
          <div><dt>Date</dt><dd><?= e(fmt_date($letter['letter_date'])) ?></dd></div>
          <div><dt>Document</dt><dd><?= e(letter_type_title($letter['type'])) ?></dd></div>
          <div><dt>Issued by</dt><dd><?= e($en['name']) ?></dd></div>
          <?php if (!$letter['confidential'] && $letter['recipient_name']): ?><div><dt>Concerning</dt><dd><?= e($letter['recipient_name']) ?></dd></div><?php endif; ?>
          <div><dt>Signed by</dt><dd><?= e($letter['signer_name']) ?>, <?= e($letter['signer_title']) ?></dd></div>
          <?php if ($revoked): ?><div><dt>Revoked on</dt><dd><?= e(fmt_date($letter['revoked_at'])) ?></dd></div><?php endif; ?>
        </dl>
        <?php endif; ?>
        <p class="muted small">Compare these details with the paper document. If anything is different, contact <?= e(contact_email()) ?>.</p>
      </div>
    <?php endif; ?>
  </div>
</section>
<?php
    page_footer();
}

function page_legal(string $which): void
{
    $isPrivacy = $which === 'privacy';
    $GLOBALS['_contact'] = contact_email();
    $title = $isPrivacy ? 'Privacy Policy' : 'Terms of Service';
    page_header([
        'title' => $title . ' | Libdex Ltd',
        'description' => $isPrivacy ? 'How Libdex Ltd collects, uses and protects personal information.' : 'The terms for using the Libdex Ltd website and services.',
        'path' => $which,
        'schema' => [schema_breadcrumbs([$title => $which])],
    ]);
    page_hero('Legal', $title, 'Effective ' . fmt_date(setting('legal_effective', '2026-12-16')) . '.', [$title => $which]);
    echo '<section class="section"><div class="wrap narrow prose">';
    if ($isPrivacy) {
        echo paragraphs(setting('privacy_text', <<<TXT
This policy explains how Libdex Ltd and its group companies — Libdex Merchants Ltd (Kenya) and Libdex Import and Export Ltd (Ethiopia), including the iTrackzen brand — ("Libdex", "we") handle personal information collected through www.libdexltd.com.

**Information we collect**
- Details you send us in the quote and contact forms: name, company, email, phone number and the information about your cargo or request.
- Shipment and tracking information needed to provide our services.
- Basic technical information such as your IP address, used to protect the site against abuse.

**How we use it**
- To answer your requests and prepare quotations.
- To provide and track the logistics services you buy from us.
- To meet legal, tax and customs obligations in the countries where we operate.

**Sharing**
We share information only with parties needed to move your cargo (for example carriers, customs authorities and port operators) or when the law requires it. We do not sell personal information.

**Retention and security**
We keep information only as long as needed for the purposes above and for legal record-keeping, and we protect it with appropriate technical and organisational measures.

**Your rights**
You may ask to see, correct or delete your personal information, subject to the law, including the Kenya Data Protection Act, 2019 and Ethiopia's Personal Data Protection Proclamation where they apply. Write to us at {$GLOBALS['_contact']} .
TXT));
    } else {
        echo paragraphs(setting('terms_text', <<<TXT
These terms apply to the use of www.libdexltd.com, operated by Libdex Ltd.

**Information on this website**
The information on this website is general. Quotations, transit times and services are confirmed only in a written quotation or contract from a Libdex company.

**Services**
Logistics services are provided by Libdex Ltd or the relevant group company — Libdex Merchants Ltd in Kenya or Libdex Import and Export Ltd in Ethiopia — under the terms of the quotation, booking confirmation or contract for each shipment.

**Tracking**
Online tracking information is provided for convenience and may not show every movement in real time.

**Document verification**
The verification page confirms whether a document was issued by Libdex. A document that cannot be verified should not be relied on.

**Intellectual property**
The Libdex and iTrackzen names and logos and the content of this website belong to the Libdex Group and may not be used without permission.

**Contact**
Questions about these terms: {$GLOBALS['_contact']} .
TXT));
    }
    echo '</div></section>';
    page_footer();
}

function page_sitemap_html(): void
{
    page_header(['title' => 'Sitemap | Libdex Ltd', 'description' => 'All pages of the Libdex Ltd website.', 'path' => 'sitemap', 'schema' => [schema_breadcrumbs(['Sitemap' => 'sitemap'])]]);
    page_hero('Sitemap', 'All pages', 'Everything on libdexltd.com in one place.', ['Sitemap' => 'sitemap']);
    echo '<section class="section"><div class="wrap narrow"><ul class="sitemap-list">';
    foreach (sitemap_pages() as $path => [$name]) {
        echo '<li><a href="' . e(url($path)) . '">' . e($name) . '</a></li>';
    }
    echo '</ul></div></section>';
    page_footer();
}

function page_404(): void
{
    http_response_code(404);
    page_header(['title' => 'Page not found | Libdex', 'description' => 'This page does not exist.', 'path' => '404', 'noindex' => true]);
    page_hero('Error 404', 'Page not found', 'The page you are looking for has moved or does not exist.');
    ?>
<section class="section"><div class="wrap narrow center">
  <p><a class="btn btn-accent" href="<?= e(url('')) ?>">Go to the home page</a> <a class="btn btn-outline" href="<?= e(url('services')) ?>">Our services</a> <a class="btn btn-outline" href="<?= e(url('contact')) ?>">Contact</a></p>
</div></section>
<?php
    page_footer();
}


function leader_by_slug(string $slug): ?array
{
    foreach (leaders() as $p) {
        if ($p['slug'] === $slug) {
            return $p;
        }
    }
    return null;
}

function page_leader(array $p): void
{
    $others = array_filter(leaders(), fn ($o) => $o['key'] !== $p['key']);
    $person = array_filter([
        '@type' => 'Person',
        '@id' => abs_url($p['url']) . '#person',
        'name' => $p['name'],
        'jobTitle' => $p['title'],
        'description' => $p['bio'],
        'worksFor' => ['@id' => org_id()],
        'affiliation' => [['@id' => org_id()]],
        'image' => $p['photo'] ? abs_url($p['photo']) : null,
        'url' => abs_url($p['url']),
        'sameAs' => $p['linkedin'] ? [$p['linkedin']] : null,
    ]);
    page_header([
        'title' => $p['name'] . ' — ' . $p['title'] . ' of Libdex Ltd',
        'description' => $p['name'] . ' is the ' . $p['title'] . ' of Libdex Ltd, the import, export and logistics group with Libdex Merchants Ltd (Kenya), Libdex Import and Export Ltd (Ethiopia) and iTrackzen.',
        'path' => $p['url'],
        'type' => 'profile',
        'image' => $p['photo'] ?: 'assets/img/og.png',
        'schema' => [
            schema_breadcrumbs(['Leadership' => 'leadership', $p['name'] => $p['url']]),
            ['@type' => 'ProfilePage', 'url' => abs_url($p['url']), 'name' => $p['name'] . ' — Libdex Ltd', 'mainEntity' => $person],
        ],
    ]);
    ?>
<section class="page-hero profile-hero">
  <div class="hero-bg" aria-hidden="true"></div>
  <div class="wrap profile-grid">
    <div class="profile-photo<?= $p['photo'] ? ' has-photo' : '' ?>">
      <?php if ($p['photo']): ?><img src="<?= e(url($p['photo'])) ?>" alt="<?= e($p['name']) ?>, <?= e($p['title']) ?> of Libdex Ltd" width="360" height="360"><?php else: ?><span><?= e($p['initials']) ?></span><?php endif; ?>
    </div>
    <div>
      <?= breadcrumbs(['Leadership' => 'leadership', $p['name'] => $p['url']]) ?>
      <p class="eyebrow"><?= e($p['title']) ?></p>
      <h1><?= e($p['name']) ?></h1>
      <p class="lead"><?= e($p['title']) ?> · Libdex Ltd<?= $p['board'] ? ' · Board of Directors' : ' · Management team' ?></p>
      <?php if ($p['linkedin']): ?><p class="row-btns"><a class="btn btn-ghost-light" href="<?= e($p['linkedin']) ?>" rel="noopener me" target="_blank"><?= icon('linkedin', 18) ?> LinkedIn</a></p><?php endif; ?>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap with-aside">
    <div class="prose">
      <h2>Profile</h2>
      <p><?= e($p['bio']) ?></p>
      <?php if ($p['profile']): ?><?= paragraphs($p['profile']) ?><?php endif; ?>
      <h2>Responsibilities at Libdex</h2>
      <ul class="ticks"><?php foreach (leader_duties($p['key']) as $d): ?><li><?= icon('check', 18) ?> <?= e($d) ?></li><?php endforeach; ?></ul>
      <h2>The Libdex Group</h2>
      <p>Libdex Ltd is an import, export and logistics group. Its companies are <a href="<?= e(url('kenya')) ?>">Libdex Merchants Ltd</a>, registered in Kenya, and <a href="<?= e(url('ethiopia')) ?>">Libdex Import and Export Ltd</a>, registered in Ethiopia, together with the <a href="<?= e(url('itrackzen')) ?>">iTrackzen</a> GPS fleet-tracking brand.</p>
      <p>Letters signed by <?= e($p['name']) ?> on behalf of Libdex carry a reference and verification code that anyone can check at <a href="<?= e(url('verify')) ?>">libdexltd.com/verify</a>.</p>
    </div>
    <aside class="aside">
      <div class="card facts">
        <h3>At a glance</h3>
        <dl>
          <dt>Name</dt><dd><?= e($p['name']) ?></dd>
          <dt>Position</dt><dd><?= e($p['title']) ?></dd>
          <dt>Company</dt><dd>Libdex Ltd</dd>
          <dt>Group</dt><dd>Libdex Merchants Ltd (Kenya) · Libdex Import and Export Ltd (Ethiopia) · iTrackzen</dd>
          <dt>Contact</dt><dd><a href="mailto:<?= e(contact_email()) ?>"><?= e(contact_email()) ?></a></dd>
        </dl>
      </div>
      <div class="card">
        <h3>Leadership team</h3>
        <ul class="side-links">
          <?php foreach ($others as $o): ?><li><a href="<?= e(url($o['url'])) ?>"><?= icon('users', 18) ?> <?= e($o['name']) ?> — <?= e($o['short']) ?></a></li><?php endforeach; ?>
          <li><a href="<?= e(url('leadership')) ?>"><?= icon('arrow', 18) ?> All leadership</a></li>
        </ul>
      </div>
    </aside>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function brand_compare(bool $compact = false): void
{
    ?>
<div class="brand-compare<?= $compact ? ' compact' : '' ?>">
  <figure class="card brand-old">
    <span class="tag tag-old">Old logo — no longer used</span>
    <img src="<?= e(url('assets/img/old-logo.jpg')) ?>" alt="The previous Libdex logo (green and black, before the rebrand)" width="531" height="379" loading="lazy">
    <figcaption>The former Libdex logo</figcaption>
  </figure>
  <div class="brand-arrow" aria-hidden="true"><?= icon('arrow', 34) ?></div>
  <figure class="card brand-new">
    <span class="tag tag-new">New logo — official</span>
    <img src="<?= e(url('assets/img/logo.svg')) ?>" alt="The new official Libdex logo: a blue L with an orange upward arrow and the words LIBDEX — Import · Export · Logistics" width="512" height="132" loading="lazy">
    <figcaption>The official Libdex logo from <?= e(setting('rebrand_date', 'December 2026')) ?></figcaption>
  </figure>
</div>
<?php
}

function page_brand(): void
{
    page_header([
        'title' => 'Our New Logo — Libdex Brand Update',
        'description' => 'Libdex has moved from its old green and black logo to a new official logo: a blue L with an orange upward arrow. Learn what it means and download the official logo files.',
        'path' => 'brand',
        'schema' => [
            schema_breadcrumbs(['About' => 'about', 'Our new logo' => 'brand']),
            ['@type' => 'ImageObject', 'contentUrl' => abs_url('assets/img/logo-512.png'), 'name' => 'Libdex official logo', 'creator' => ['@id' => org_id()], 'copyrightHolder' => ['@id' => org_id()]],
        ],
    ]);
    page_hero('Brand update', 'Libdex has a new logo', 'We have moved from our old logo to a new official logo for Libdex Ltd and all Libdex Group companies.', ['About' => 'about', 'Our new logo' => 'brand']);
    ?>
<section class="section">
  <div class="wrap">
    <?php brand_compare(); ?>
  </div>
</section>
<section class="section alt">
  <div class="wrap split">
    <div class="prose">
      <h2>Why we changed</h2>
      <p>Libdex has grown into a group with registered companies in Kenya and Ethiopia and its own GPS fleet-tracking brand, iTrackzen. The new logo is built for that group: simple, strong and clear on documents, trucks, containers, the website and mobile screens.</p>
      <p>From <strong><?= e(setting('rebrand_date', 'December 2026')) ?></strong>, the new logo is the only official Libdex logo. It is used by <strong>Libdex Ltd</strong>, <strong>Libdex Merchants Ltd</strong> (Kenya) and <strong>Libdex Import and Export Ltd</strong> (Ethiopia) on letters, invoices, the website and all communication.</p>
      <p>Documents with the old logo that were issued before the change remain valid. Every new official letter carries the new logo and a verification code you can check at <a href="<?= e(url('verify')) ?>">libdexltd.com/verify</a>.</p>
    </div>
    <div class="prose">
      <h2>What the new logo means</h2>
      <ul class="ticks">
        <li><?= icon('check', 18) ?> <span><strong>The blue L</strong> — Libdex: stable, trusted and reliable, like the ocean that carries our cargo.</span></li>
        <li><?= icon('check', 18) ?> <span><strong>The orange arrow</strong> — trade moving forward and upward: imports, exports and growth for our customers.</span></li>
        <li><?= icon('check', 18) ?> <span><strong>The orange dot</strong> — a location point, like a tracked truck on iTrackzen: we always know where your cargo is.</span></li>
        <li><?= icon('check', 18) ?> <span><strong>Import · Export · Logistics</strong> — what we do, in three words.</span></li>
      </ul>
      <div class="swatches">
        <span style="background:#1d5fbf">Libdex Blue<br>#1D5FBF</span>
        <span style="background:#0a1f3c">Navy<br>#0A1F3C</span>
        <span style="background:#f28a12">Cargo Orange<br>#F28A12</span>
        <span style="background:#12b3a3">iTrackzen Teal<br>#12B3A3</span>
      </div>
    </div>
  </div>
</section>
<section class="section">
  <div class="wrap narrow center">
    <h2>Official logo files</h2>
    <p class="muted">For partners, media and suppliers. Please do not change the colours or proportions, and do not use the old logo.</p>
    <p class="row-btns" style="justify-content:center">
      <a class="btn btn-outline" href="<?= e(url('assets/img/logo.svg')) ?>" download>Logo (SVG)</a>
      <a class="btn btn-outline" href="<?= e(url('assets/img/logo-white.svg')) ?>" download>Logo for dark backgrounds (SVG)</a>
      <a class="btn btn-outline" href="<?= e(url('assets/img/logo-512.png')) ?>" download>Icon (PNG)</a>
    </p>
  </div>
</section>
<?php
    cta_band();
    page_footer();
}

function ports_section(string $title = 'Ports and gateways for your cargo'): void
{
    ?>
<section class="section ports">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">Gateways</p>
      <h2><?= e($title) ?></h2>
      <p>Indian Ocean ports where Libdex cargo is loaded, discharged and cleared, then moved inland by GPS-tracked trucks.</p>
    </div>
    <div class="port-grid">
      <?php foreach (port_images() as $k => $img): ?>
        <figure class="port-card" id="port-<?= e($k) ?>">
          <img src="<?= e(url($img['src'])) ?>" alt="<?= e(($img['photo'] ? 'Photo: ' : 'Illustration: ') . $img['title'] . ' — container ship at berth') ?>" width="1920" height="1080" loading="lazy">
          <figcaption>
            <strong><?= e($img['title']) ?></strong>
            <span><?= e($img['text']) ?></span>
            <?php if (!$img['photo']): ?><small>Illustration</small><?php elseif ($img['credit']): ?><?= photo_credit($img['credit']) ?><?php endif; ?>
          </figcaption>
        </figure>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php
}
