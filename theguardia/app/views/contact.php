<?php
/** @var bool $sent */
defined('APP') || exit;
seo(['title' => 'Contact Us', 'description' => 'Contact ' . site_name() . ': questions, corrections, story tips and partnership enquiries. We aim to reply within two business days.']);
$info = page_by_slug('contact');
$email = setting('contact_email');
$company = function_exists('legal_company') ? legal_company() : (setting('legal_company') ?: site_name());
$social = function_exists('social_links') ? social_links() : '';
?>
<div class="wrap page-wrap">
  <article class="article static-page">
    <header class="article-head"><h1>Contact Us</h1>
      <p class="standfirst">Questions, feedback, story tips and correction requests — we read every message.</p></header>
    <?php if ($info && trim((string) $info['body']) !== ''): ?><div class="article-body"><?= $info['body'] ?></div><?php endif; ?>

    <div class="contact-facts" style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin:24px 0">
      <div><strong>Publication</strong><br><?= e(site_name()) ?><br><span class="muted">Owned and operated by <?= e($company) ?></span></div>
      <?php if ($email): ?><div><strong>Email</strong><br><a href="mailto:<?= e($email) ?>"><?= e($email) ?></a></div><?php endif; ?>
      <div><strong>Response time</strong><br>Within 2 business days</div>
      <?php if ($addr = setting('legal_address')): ?><div><strong>Address</strong><br><?= e($addr) ?></div><?php endif; ?>
    </div>

    <?php foreach (flashes() as [$type, $msg]): ?><div class="notice notice-<?= e($type) ?>"><?= e($msg) ?></div><?php endforeach; ?>
    <?php if ($sent): ?>
      <div class="notice notice-success">Thank you — your message has been sent. We aim to reply within two business days.</div>
    <?php else: ?>
    <h2>Send us a message</h2>
    <form method="post" action="<?= e(url('contact')) ?>" class="form">
      <?= csrf_field() ?>
      <label>Your name <input name="name" required maxlength="100" autocomplete="name"></label>
      <label>Email <input type="email" name="email" required autocomplete="email"></label>
      <label>Subject
        <select name="subject"><option>General question</option><option>Correction request</option><option>Story tip</option><option>Write for us</option><option>Advertising</option><option>Photo or video licensing</option><option>Copyright / DMCA</option><option>Other</option></select>
      </label>
      <label>Message <textarea name="message" rows="7" required minlength="10" maxlength="5000"></textarea></label>
      <label class="hp" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>
      <button class="btn" type="submit">Send message</button>
    </form>
    <?php endif; ?>
    <?php if ($social): ?><p class="social-row" style="margin-top:24px"><strong>Follow us:</strong> <?= $social ?></p><?php endif; ?>
    <?php if ($wa = setting('whatsapp')): ?><p class="muted">WhatsApp: <a href="https://wa.me/<?= e(preg_replace('~\D~', '', $wa)) ?>">+<?= e(preg_replace('~\D~', '', $wa)) ?></a></p><?php endif; ?>
  </article>
</div>
