<?php
/** Libdex — Somali-language landing page (/so). Linked to the English home page with hreflang. */
declare(strict_types=1);

function somali_services(): array
{
    return [
        'import-services' => ['Soo dejinta badeecadaha', 'Waxaan kuu soo dejinaa alaabta Shiinaha, Imaaraadka, Turkiga iyo meel kasta oo kale — dalabka, rarka, kastamka iyo gaarsiinta.'],
        'export-services' => ['Dhoofinta badeecadaha', 'Waxaan kaa caawinaa inaad alaabtaada u dhoofiso suuqyada caalamka, dukumentiyada iyo shuruudaha dhoofinta oo dhan.'],
        'freight-forwarding' => ['Rarka badda, cirka iyo dhulka', 'Konteenarro buuxa iyo kuwo la wadaago, rar cireed degdeg ah iyo rar dhul oo xuduudaha ka gudba.'],
        'customs-clearance' => ['Kastamka (customs clearance)', 'Kala saaridda saxda ah, qiimeynta iyo dukumentiyada — si alaabtaadu dekedda ugu dhaqso uga baxdo.'],
        'road-transport' => ['Gaadiidka dhulka', 'Baabuur waaweyn oo leh GPS-ka iTrackzen, kana shaqeeya Kenya, Itoobiya iyo Soomaaliya.'],
        'warehousing-distribution' => ['Bakhaar iyo qaybin', 'Kaydin ammaan ah, maareynta alaabta iyo u qaybinta macaamiishaada.'],
        'fleet-tracking' => ['iTrackzen — la socodka GPS', 'Nidaamkeenna GPS ee lagula socdo gaadiidka: goobta tooska ah, taariikhda safarka iyo digniinaha.'],
        'procurement-sourcing' => ['Iibsasho iyo ganacsi guud', 'Waxaan kuu raadinaa alaab-qeybiyeyaal la isku halleyn karo, waxaanan kuu iibsanaa alaabta aad u baahan tahay.'],
    ];
}

function somali_faq(): array
{
    return [
        ['Libdex maxay qabataa?', 'Libdex Ltd waa shirkad ka shaqeysa soo dejinta iyo dhoofinta badeecadaha, rarka badda, cirka iyo dhulka, kastamka, gaadiidka, bakhaarrada, iibsashada alaabta iyo la socodka gaadiidka ee GPS-ka (iTrackzen).'],
        ['Libdex dalal intee ah ayay ka diiwaangashan tahay?', 'Kooxda Libdex waxay shirkado ka diiwaangashan ku leedahay Kenya (Libdex Merchants Ltd) iyo Itoobiya (Libdex Import and Export Ltd). Shirkadda waalidka ah waa Libdex Ltd.'],
        ['Alaab ma ii keeni kartaan Muqdisho?', 'Haa. Waxaan alaabta u rarnaa Soomaaliya, oo ay ku jiraan Dekedda Muqdisho, anagoo ka keenayna Shiinaha, Imaaraadka (Dubai) iyo Kenya. Codso qiimo, waxaanan kuu soo diraynaa qiime dhammaystiran.'],
        ['Sideen ula socon karaa shixnaddayda?', 'Geli lambarka raadraaca (tracking number) ee ku qoran warqadda ballansashada ama qaansheegta bogga “Track”. Macaamiisha joogtada ah waxay sidoo kale isticmaali karaan bogga macaamiisha (customer portal) si ay u arkaan dhammaan shixnadaha, dukumentiyada iyo qaansheegyada.'],
        ['Waa maxay iTrackzen?', 'iTrackzen waa nidaamka GPS-ka iyo maareynta gaadiidka ee Libdex, oo ay maamusho Libdex Merchants Ltd ee Kenya. Milkiilayaasha gaadiidka waxay ku arkaan gaarigooda si toos ah itrackzen.net.'],
        ['Sideen idinkula soo xiriiri karaa?', 'Isticmaal foomka “Contact” ama “Request a quote”, ama nagu soo dir email. Waxaan kuugu jawaabaynaa Af-Soomaali ama Ingiriisi.'],
    ];
}

function page_somali(): void
{
    $routesSo = [
        'china-to-kenya' => 'Shiinaha → Kenya (Mombasa)',
        'dubai-to-kenya' => 'Dubai → Kenya',
        'china-to-ethiopia' => 'Shiinaha → Itoobiya',
        'djibouti-to-addis-ababa' => 'Jabuuti → Addis Ababa',
        'kenya-to-ethiopia' => 'Kenya → Itoobiya',
        'kenya-to-somalia' => 'Kenya → Soomaaliya',
        'dubai-to-somalia' => 'Dubai → Soomaaliya (Muqdisho)',
    ];
    $titles = ['hassan' => 'Agaasimaha Guud (CEO) iyo Agaasime', 'liban' => 'Agaasime', 'ahmed' => 'Agaasime'];
    page_header([
        'title' => 'Libdex Ltd — Shirkadda Soo Dejinta, Dhoofinta iyo Saadka | Kenya · Itoobiya · Soomaaliya',
        'description' => 'Libdex Ltd waa shirkad ka shaqeysa soo dejinta iyo dhoofinta badeecadaha, kastamka, gaadiidka iyo saadka Bariga Afrika — Kenya, Itoobiya iyo Soomaaliya. Codso qiimo maanta.',
        'path' => 'so',
        'lang' => 'so',
        'alternates' => hreflang_home(),
        'body_class' => 'lang-so',
        'schema' => [
            ['@type' => 'WebPage', '@id' => abs_url('so') . '#webpage', 'url' => abs_url('so'), 'name' => 'Libdex Ltd — Af-Soomaali', 'inLanguage' => 'so', 'isPartOf' => ['@id' => abs_url('') . '#website'], 'about' => ['@id' => abs_url('') . '#organization']],
            schema_faq(somali_faq()) + ['inLanguage' => 'so'],
            schema_breadcrumbs(['Af-Soomaali' => 'so']),
        ],
    ]);
    page_hero(
        'Soo dejin · Dhoofin · Saad',
        'Libdex — ganacsigaaga waxaan ka gudbinaa xuduudaha Bariga Afrika',
        'Libdex Ltd waxay kuu qabataa soo dejinta iyo dhoofinta badeecadahaaga bilow ilaa dhammaad: rarka badda iyo cirka, kastamka, gaadiidka dhulka iyo gaarsiinta — iyadoo baabuur kasta lagula socdo GPS-ka iTrackzen.',
        ['Af-Soomaali' => 'so'],
        '<div class="hero-actions"><a class="btn btn-accent btn-lg" href="' . e(url('quote')) . '">Codso qiimo ' . icon('arrow', 18) . '</a> <a class="btn btn-ghost-light btn-lg" href="' . e(url('track')) . '">Raac shixnaddaada</a></div>',
        'home'
    );
    ?>
<section class="section">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">Adeegyadeena</p>
      <h2>Adeegyo dhammaystiran oo soo dejin, dhoofin iyo saad ah</h2>
      <p>Hal shirkad oo kuu qabata socdaalka alaabtaada oo dhan — laga bilaabo albaabka alaab-qeybiyaha ilaa albaabkaaga, iyadoo dukumentiyada si sax ah loo diyaariyo xuduud kasta.</p>
    </div>
    <div class="cards-4">
      <?php foreach (services() as $slug => $s): [$t, $d] = somali_services()[$slug] ?? [$s['title'], $s['short']]; ?>
        <a class="card service-card" href="<?= e(url('services/' . $slug)) ?>">
          <span class="card-ic"><?= icon($s['icon'], 28) ?></span>
          <h3><?= e($t) ?></h3>
          <p><?= e($d) ?></p>
          <span class="more">Wax badan ka ogow <?= icon('arrow', 16) ?></span>
        </a>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<section class="section alt">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">Kooxda Libdex</p>
      <h2>Hal koox, shirkado ka diiwaangashan laba dal</h2>
      <p>Libdex Ltd waa shirkadda waalidka ah. Shirkadaheeda hoose waxay ka diiwaangashan yihiin dalalka ay ka shaqeeyaan, si macaamiishu ula shaqeeyaan shirkad garanaysa sharciyada suuqooda.</p>
    </div>
    <div class="cards-4 group-cards">
      <a class="card" href="<?= e(url('about')) ?>"><span class="card-ic"><?= icon('building', 26) ?></span><h3>Libdex Ltd</h3><p>Shirkadda waalidka ah ee kooxda.</p></a>
      <a class="card" href="<?= e(url('kenya')) ?>"><span class="card-ic"><?= flag('ke') ?></span><h3>Libdex Merchants Ltd</h3><p>Waxay ka diiwaangashan tahay Kenya. Waxay maamushaa summadda iTrackzen.</p></a>
      <a class="card" href="<?= e(url('ethiopia')) ?>"><span class="card-ic"><?= flag('et') ?></span><h3>Libdex Import and Export Ltd</h3><p>Waxay ka diiwaangashan tahay Itoobiya — soo dejinta iyo dhoofinta Itoobiya.</p></a>
      <a class="card" href="<?= e(url('itrackzen')) ?>"><span class="card-ic"><?= icon('gps', 26) ?></span><h3>iTrackzen</h3><p>Nidaamka GPS-ka iyo maareynta gaadiidka · itrackzen.net</p></a>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">Waddooyinka rarka</p>
      <h2>Waddooyinka aan sida joogtada ah ugu shaqeyno</h2>
    </div>
    <div class="so-routes">
      <?php foreach (trade_routes() as $slug => $r): ?>
        <a class="card" href="<?= e(url('shipping/' . $slug)) ?>"><?= icon('ship', 22) ?> <strong><?= e($routesSo[$slug] ?? $r['title']) ?></strong><span class="more"><?= icon('arrow', 16) ?></span></a>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<section class="section alt">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">Sida aan u shaqeyno</p>
      <h2>Laga bilaabo qiimaynta ilaa gaarsiinta — afar tallaabo</h2>
    </div>
    <ol class="steps">
      <li><span>01</span><h3>Qiimayn</h3><p>Noo sheeg alaabta, meesha ay ka imanayso iyo meesha ay u socoto. Waxaan kuu soo diraynaa qiime cad oo dhammaystiran.</p></li>
      <li><span>02</span><h3>Dukumentiyo</h3><p>Waxaan hubinaa qaansheegyada, liiska xirmooyinka, ruqsadaha iyo bill of lading-ka ka hor inta aan alaabtu dhaqaaqin.</p></li>
      <li><span>03</span><h3>Rar iyo kastam</h3><p>Waxaan ballansanaa rarka, la soconaa shixnadda, kana saaraa kastamka dekedda la gaarayo.</p></li>
      <li><span>04</span><h3>Gaarsiin iyo raadraac</h3><p>Alaabtaada waxaa keena baabuur leh GPS, adiguna tallaabo kasta onlayn ayaad kala socotaa.</p></li>
    </ol>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">Hoggaanka</p>
      <h2>Dadka hoggaamiya Libdex</h2>
    </div>
    <div class="cards-3">
      <?php foreach (leaders() as $p): ?>
        <a class="card" href="<?= e(url($p['url'])) ?>"><h3><?= e($p['name']) ?></h3><p class="muted"><?= e($titles[$p['key']] ?? $p['title']) ?></p><span class="more">Bogga <?= icon('arrow', 16) ?></span></a>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<section class="section alt">
  <div class="wrap narrow">
    <div class="section-head"><p class="eyebrow">Su'aalaha inta badan la is weydiiyo</p><h2>Su'aalo iyo jawaabo</h2></div>
    <div class="faq">
      <?php foreach (somali_faq() as [$qq, $a]): ?>
        <details><summary><?= e($qq) ?></summary><p><?= e($a) ?></p></details>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<section class="section cta-band">
  <div class="wrap center">
    <h2>Ma leedahay alaab aad rabto inaad soo dejiso ama dhoofiso?</h2>
    <p>Codso qiimo, waxaana kuugu jawaabaynaa sida ugu dhakhsaha badan — Af-Soomaali ama Ingiriisi.</p>
    <p class="row-btns center">
      <a class="btn btn-accent btn-lg" href="<?= e(url('quote')) ?>">Codso qiimo <?= icon('arrow', 18) ?></a>
      <a class="btn btn-ghost-light btn-lg" href="<?= e(url('contact')) ?>">Nala soo xiriir</a>
      <a class="btn btn-ghost-light btn-lg" href="<?= e(url('partners')) ?>">Noqo shuraako</a>
      <a class="btn btn-ghost-light btn-lg" href="<?= e(url('portal')) ?>">Bogga macaamiisha</a>
    </p>
  </div>
</section>
<?php
    page_footer();
}
