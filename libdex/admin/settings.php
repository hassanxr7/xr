<?php
/** Website & company settings: contact details, registered companies, leadership, SEO and texts. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login('admin');

$tabs = ['general' => 'Contact & head office', 'companies' => 'Registered companies', 'leaders' => 'CEO & directors', 'seo' => 'SEO & Google', 'texts' => 'Website texts', 'images' => 'Images', 'letters' => 'Letters & invoices'];
$tab = isset($tabs[get('tab')]) ? get('tab') : 'general';

$fields = [
    'general' => ['contact_email', 'contact_phone', 'whatsapp', 'hours', 'hq_country', 'hq_address', 'timezone', 'notify_email', 'notify_to'],
    'companies' => [],
    'leaders' => [],
    'seo' => ['site_description', 'google_verification', 'bing_verification', 'yandex_verification', 'ga_id', 'social_facebook', 'social_linkedin', 'social_x', 'social_instagram', 'social_youtube', 'social_tiktok'],
    'images' => [],
    'texts' => ['rebrand_date', 'tagline', 'about_extra', 'mission', 'vision', 'footer_text', 'extra_stats'],
    'letters' => ['extra_positions', 'invoice_notes'],
];
foreach (array_keys(entities()) as $k) {
    foreach (['reg_no', 'tax_id', 'address', 'phone', 'email'] as $f) {
        $fields['companies'][] = "entity_{$k}_{$f}";
    }
}
foreach (array_keys(leaders()) as $k) {
    $fields['leaders'][] = "leader_{$k}_bio";
    $fields['leaders'][] = "leader_{$k}_linkedin";
    $fields['leaders'][] = "leader_{$k}_profile";
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    foreach ($fields[$tab] as $key) {
        if ($key === 'notify_email') {
            set_setting($key, post($key) ? '1' : '0');
            continue;
        }
        $v = post($key);
        if (in_array($key, ['google_verification', 'bing_verification', 'yandex_verification'], true) && preg_match('~content="([^"]+)"~', $v, $m)) {
            $v = $m[1]; // pasted the whole <meta> tag
        }
        set_setting($key, $v);
    }
    if ($tab === 'leaders') {
        foreach (array_keys(leaders()) as $k) {
            if (!empty($_FILES["photo_$k"]['name'])) {
                $p = save_upload_image($_FILES["photo_$k"], 'leader-' . $k);
                if ($p) {
                    set_setting("leader_{$k}_photo", $p);
                } else {
                    flash('The photo for ' . leaders()[$k]['name'] . ' could not be used (JPG, PNG or WebP up to 6 MB).', 'bad');
                }
            }
            if (post("remove_photo_$k")) {
                set_setting("leader_{$k}_photo", '');
            }
        }
    }
    if ($tab === 'images') {
        foreach (array_keys(port_images()) as $k) {
            if (!empty($_FILES["port_$k"]['name'])) {
                $p = save_upload_image($_FILES["port_$k"], 'port-' . $k);
                $p ? set_setting("img_port_$k", $p) : flash('That photo could not be used (JPG, PNG or WebP up to 6 MB).', 'bad');
            }
            if (post("reset_port_$k")) {
                set_setting("img_port_$k", '');
            }
        }
    }
    set_setting('content_updated_at', date('Y-m-d'));
    audit('settings.' . $tab);
    flash('Settings saved.');
    redirect('admin/settings.php?tab=' . $tab);
}

$s = fn (string $k, string $d = '') => setting($k, $d);
admin_header('Website & company', 'settings');
?>
<div class="tabs"><?php foreach ($tabs as $k => $label): ?><a class="<?= $tab === $k ? 'on' : '' ?>" href="?tab=<?= e($k) ?>"><?= e($label) ?></a><?php endforeach; ?></div>
<form method="post" enctype="multipart/form-data" class="card">
<?= csrf_field() ?>
<?php if ($tab === 'general'): ?>
  <div class="form-grid">
    <?= f_text('contact_email', 'Public email', $s('contact_email', 'info@libdexltd.com'), ['type' => 'email']) ?>
    <?= f_text('contact_phone', 'Main phone number', $s('contact_phone'), ['placeholder' => '+254 …']) ?>
    <?= f_text('whatsapp', 'WhatsApp number (shows a WhatsApp button)', $s('whatsapp'), ['placeholder' => '+254 …']) ?>
    <?= f_text('hours', 'Opening hours', $s('hours'), ['placeholder' => 'Mon–Fri 8:00–17:00, Sat 9:00–13:00']) ?>
    <?= f_text('hq_country', 'Head office country (Libdex Ltd)', $s('hq_country'), ['help' => 'Leave empty to show only Kenya and Ethiopia.']) ?>
    <?= f_select('timezone', 'Time zone', ['Africa/Nairobi' => 'East Africa (Nairobi, Addis Ababa, Mogadishu)', 'Asia/Dubai' => 'Gulf (Dubai)', 'Europe/London' => 'London', 'UTC' => 'UTC'], $s('timezone', 'Africa/Nairobi')) ?>
    <?= f_area('hq_address', 'Head office address', $s('hq_address'), ['rows' => 3, 'class' => 'full']) ?>
  </div>
  <label class="check"><input type="checkbox" name="notify_email" value="1" <?= $s('notify_email', '1') === '1' ? 'checked' : '' ?>> Email me when a quote request or message arrives</label>
  <?= f_text('notify_to', 'Send notifications to', $s('notify_to', contact_email()), ['type' => 'email']) ?>

<?php elseif ($tab === 'companies'): ?>
  <p class="muted">These details appear on the website, the company pages, in Google's structured data and on every letterhead and invoice. Leave a field empty to hide it.</p>
  <?php foreach (entities() as $k => $en): ?>
    <fieldset><legend><?= e($en['name']) ?> <small class="muted">— <?= e($en['role']) ?></small></legend>
      <div class="form-grid g3">
        <?= f_text("entity_{$k}_reg_no", 'Registration / certificate no.', $s("entity_{$k}_reg_no")) ?>
        <?= f_text("entity_{$k}_tax_id", $k === 'merchants' ? 'KRA PIN' : ($k === 'ethiopia' ? 'TIN' : 'Tax number'), $s("entity_{$k}_tax_id")) ?>
        <?= f_text("entity_{$k}_phone", 'Phone', $s("entity_{$k}_phone")) ?>
        <?= f_text("entity_{$k}_email", 'Email', $s("entity_{$k}_email"), ['type' => 'email']) ?>
        <?= f_area("entity_{$k}_address", 'Address', $s("entity_{$k}_address"), ['rows' => 2, 'class' => 'full']) ?>
      </div>
    </fieldset>
  <?php endforeach; ?>

<?php elseif ($tab === 'leaders'): ?>
  <p class="muted">The names and roles are fixed: <strong>Hassan Mohamed Mohamud</strong> (CEO &amp; Director), <strong>Liban Mire Hashi</strong> (Director) and <strong>Ahmed Omar Nimale</strong> (Director). Add photos and edit the short biographies here.</p>
  <?php foreach (leaders() as $k => $p): ?>
    <fieldset><legend><?= e($p['name']) ?> — <?= e($p['title']) ?></legend>
      <div class="grid" style="grid-template-columns:120px 1fr;gap:18px">
        <div><?php if ($p['photo']): ?><img src="<?= e(url($p['photo'])) ?>" alt="" style="width:120px;height:120px;object-fit:cover;border-radius:12px"><label class="check small"><input type="checkbox" name="remove_photo_<?= e($k) ?>" value="1"> Remove</label><?php else: ?><div style="width:120px;height:120px;border-radius:12px;background:#0a1f3c;color:#fff;display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:700"><?= e($p['initials']) ?></div><?php endif; ?></div>
        <div>
          <label class="fld"><span>Photo (JPG/PNG/WebP, square looks best)</span><input type="file" name="photo_<?= e($k) ?>" accept="image/jpeg,image/png,image/webp"></label>
          <?= f_area("leader_{$k}_bio", 'Biography', $p['bio'], ['rows' => 4]) ?>
          <?= f_text("leader_{$k}_linkedin", 'LinkedIn profile URL (optional)', $p['linkedin']) ?>
          <?= f_area("leader_{$k}_profile", 'More about this person — shown on the personal page ' . $p['url'] . ' (education, experience, achievements)', $p['profile'], ['rows' => 5]) ?>
        </div>
      </div>
    </fieldset>
  <?php endforeach; ?>

<?php elseif ($tab === 'seo'): ?>
  <div class="alert">To make <strong>libdexltd.com</strong> appear first when people search “Libdex”: (1) add the site to <a href="https://search.google.com/search-console" target="_blank" rel="noopener">Google Search Console</a> and paste the verification code below, (2) submit <code><?= e(abs_url('sitemap.xml')) ?></code>, (3) create a <a href="https://business.google.com" target="_blank" rel="noopener">Google Business Profile</a> named “Libdex Ltd” with this website, and (4) add the website link to every Libdex social media page. The site already sends Google the company name, logo, subsidiaries, directors and a full sitemap.</div>
  <?= f_area('site_description', 'Description shown in Google (about 155 characters)', $s('site_description', default_description()), ['rows' => 3]) ?>
  <div class="form-grid">
    <?= f_text('google_verification', 'Google Search Console verification code', $s('google_verification'), ['help' => 'You can paste the whole <meta …> tag.']) ?>
    <?= f_text('bing_verification', 'Bing Webmaster verification code', $s('bing_verification')) ?>
    <?= f_text('yandex_verification', 'Yandex verification code (optional)', $s('yandex_verification')) ?>
    <?= f_text('ga_id', 'Google Analytics 4 ID (optional)', $s('ga_id'), ['placeholder' => 'G-XXXXXXXXXX']) ?>
  </div>
  <fieldset><legend>Social media pages (linked from the site and sent to Google)</legend>
    <div class="form-grid">
      <?php foreach (['facebook', 'linkedin', 'x', 'instagram', 'youtube', 'tiktok'] as $k): ?><?= f_text('social_' . $k, ucfirst($k === 'x' ? 'X (Twitter)' : $k), $s('social_' . $k), ['placeholder' => 'https://…']) ?><?php endforeach; ?>
    </div>
  </fieldset>

<?php elseif ($tab === 'images'): ?>
  <p class="muted">The site shows drawn illustrations of the ports. Upload your own real photos here and they replace the illustrations everywhere (home page, Kenya page, Google image sitemap). Wide landscape photos (16:9) look best.</p>
  <?php foreach (port_images() as $k => $img): ?>
    <fieldset><legend><?= e($img['title']) ?></legend>
      <div class="grid" style="grid-template-columns:320px 1fr;gap:18px;align-items:start">
        <img src="<?= e(url($img['src'])) ?>" alt="" style="width:320px;aspect-ratio:16/9;object-fit:cover;border-radius:10px">
        <div>
          <p class="small"><?= $img['photo'] ? '<strong>Your photo</strong> is shown.' : 'The <strong>illustration</strong> is shown.' ?></p>
          <label class="fld"><span>Upload a photo (JPG/PNG/WebP, up to 6 MB)</span><input type="file" name="port_<?= e($k) ?>" accept="image/jpeg,image/png,image/webp"></label>
          <?php if ($img['photo']): ?><label class="check"><input type="checkbox" name="reset_port_<?= e($k) ?>" value="1"> Go back to the illustration</label><?php endif; ?>
        </div>
      </div>
    </fieldset>
  <?php endforeach; ?>

<?php elseif ($tab === 'texts'): ?>
  <?= f_text('rebrand_date', 'Date of the change to the new logo (shown on the "Our new logo" page)', $s('rebrand_date', 'December 2026')) ?>
  <?= f_text('tagline', 'Slogan', $s('tagline', 'Import · Export · Logistics')) ?>
  <?= f_area('mission', 'Mission', $s('mission'), ['rows' => 3, 'placeholder' => 'Leave empty to use the default text']) ?>
  <?= f_area('vision', 'Vision', $s('vision'), ['rows' => 3, 'placeholder' => 'Leave empty to use the default text']) ?>
  <?= f_area('about_extra', 'Extra paragraphs for the About page (history, achievements…)', $s('about_extra'), ['rows' => 6]) ?>
  <?= f_area('footer_text', 'Footer text', $s('footer_text'), ['rows' => 2]) ?>
  <?= f_area('extra_stats', 'Extra numbers on the home page — one per line as  number | label', $s('extra_stats'), ['rows' => 3, 'placeholder' => "500+ | Shipments delivered\n120 | Trucks tracked on iTrackzen", 'help' => 'Only add real figures.']) ?>

<?php elseif ($tab === 'letters'): ?>
  <?= f_area('extra_positions', 'Extra positions / ranks for letters and staff (one per line)', $s('extra_positions'), ['rows' => 5, 'help' => 'These are added to the built-in list (CEO, Director, Managing Director, General Manager …).']) ?>
  <?= f_area('invoice_notes', 'Default notes on invoices (bank details, payment terms)', $s('invoice_notes'), ['rows' => 5]) ?>
<?php endif; ?>
  <div class="form-actions"><button class="btn btn-accent">Save settings</button></div>
</form>
<?php admin_footer();
