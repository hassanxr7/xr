<?php
/** Libdex — A4 letterhead shared by letters, invoices and quotations (print / save as PDF). */
declare(strict_types=1);

function doc_open(string $title, array $opts = []): void
{
    $lh = $opts['letterhead'] ?? true;
    ?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title><?= e($title) ?></title>
<link rel="stylesheet" href="<?= e(asset('css/document.css')) ?>">
</head>
<body class="<?= $lh ? '' : 'no-letterhead' ?> <?= !empty($opts['guides']) ? 'guides' : '' ?> <?= !empty($opts['embed']) ? 'embed' : '' ?>">
<?php if (empty($opts['embed'])): ?>
<div class="toolbar no-print">
  <a href="<?= e($opts['back'] ?? url('admin/')) ?>">← Back</a>
  <span class="tb-title"><?= e($title) ?></span>
  <form method="get" class="tb-opts">
    <?php foreach ($opts['keep'] ?? [] as $k => $v): ?><input type="hidden" name="<?= e($k) ?>" value="<?= e((string) $v) ?>"><?php endforeach; ?>
    <label><input type="checkbox" name="lh" value="0" <?= $lh ? '' : 'checked' ?> onchange="this.form.submit()"> Pre-printed paper (hide letterhead)</label>
    <label><input type="checkbox" name="guides" value="1" <?= !empty($opts['guides']) ? 'checked' : '' ?> onchange="this.form.submit()"> Show signature &amp; stamp guides</label>
  </form>
  <button onclick="window.print()">Print / Save as PDF</button>
</div>
<?php endif; ?>
<div class="sheet">
<?php
}

function doc_letterhead(array $en, array $meta = []): void
{
    $isSub = $en['key'] !== 'libdex';
    ?>
  <header class="lh">
    <div class="lh-brand">
      <img src="<?= e(url('assets/img/logo.svg')) ?>" alt="Libdex" width="190" height="50">
    </div>
    <div class="lh-co">
      <strong><?= e($en['name']) ?></strong>
      <?php if ($isSub): ?><span class="lh-member"><?= $en['key'] === 'itrackzen' ? 'A brand of Libdex Merchants Ltd · Member of the Libdex Group' : 'A member of the Libdex Group' ?></span><?php endif; ?>
      <?php $addr = $en['address'] ?: ($en['key'] === 'libdex' ? setting('hq_address') : ''); ?>
      <?php if ($addr): ?><span><?= e(preg_replace('~\R~', ', ', $addr)) ?><?= $en['country'] && !str_contains($addr, $en['country']) ? ', ' . e($en['country']) : '' ?></span><?php elseif ($en['country']): ?><span><?= e($en['country']) ?></span><?php endif; ?>
      <span><?php $ph = $en['phone'] ?: setting('contact_phone'); ?><?= $ph ? 'Tel: ' . e($ph) . ' · ' : '' ?><?= e($en['email'] ?: contact_email()) ?></span>
      <span><?= $en['key'] === 'itrackzen' ? 'www.itrackzen.net · ' : '' ?>www.libdexltd.com</span>
    </div>
  </header>
  <div class="lh-rule"></div>
<?php
}

function doc_footer(array $en, string $verifyCode = ''): void
{
    $bits = [];
    if ($en['reg_no']) {
        $bits[] = 'Reg. No. ' . $en['reg_no'];
    }
    if ($en['tax_id']) {
        $bits[] = ($en['key'] === 'merchants' ? 'KRA PIN ' : ($en['key'] === 'ethiopia' ? 'TIN ' : 'Tax No. ')) . $en['tax_id'];
    }
    ?>
  <footer class="doc-foot">
    <div class="df-text">
      <strong><?= e($en['name']) ?></strong><?= $en['country'] ? ' · Registered in ' . e($en['country']) : '' ?><?= $bits ? ' · ' . e(implode(' · ', $bits)) : '' ?><br>
      Libdex Group: Libdex Ltd · Libdex Merchants Ltd (Kenya) · Libdex Import and Export Ltd (Ethiopia) · iTrackzen
      <?php if ($verifyCode): ?><br><span class="df-verify">Verify this document at <strong><?= e(preg_replace('~^https?://~', '', abs_url('verify'))) ?></strong> · Code <strong><?= e($verifyCode) ?></strong></span><?php endif; ?>
    </div>
    <?php if ($verifyCode): ?><div class="qr" data-qr="<?= e(abs_url('verify') . '?code=' . rawurlencode($verifyCode)) ?>"></div><?php endif; ?>
  </footer>
<?php
}

/** Signature block: blank space for the hand signature, the line, name, title; stamp area beside it. */
function doc_signature(string $name, string $title, string $company, bool $withStamp = true): string
{
    return '<div class="sig">'
        . '<div class="sig-space"></div><div class="sig-line"></div>'
        . '<div class="sig-name">' . e($name) . '</div>'
        . '<div class="sig-title">' . e($title) . '</div>'
        . '<div class="sig-co">For and on behalf of ' . e($company) . '</div>'
        . ($withStamp ? '<div class="stamp-area" aria-hidden="true"><span>Company stamp</span></div>' : '')
        . '</div>';
}

function doc_close(): void
{
    ?>
</div>
<script src="<?= e(asset('js/vendor/qrcode.js')) ?>"></script>
<script>
if (document.body.classList.contains('embed')) { document.body.style.zoom = Math.min(1, window.innerWidth / 800); }
document.querySelectorAll('[data-qr]').forEach(function (el) {
  var q = qrcode(0, 'M'); q.addData(el.dataset.qr); q.make();
  el.innerHTML = q.createSvgTag({cellSize: 2, margin: 0, scalable: true});
});
</script>
</body></html>
<?php
}
