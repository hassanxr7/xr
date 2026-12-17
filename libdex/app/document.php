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
<body class="<?= e($opts['class'] ?? '') ?> <?= $lh ? '' : 'no-letterhead' ?> <?= !empty($opts['guides']) ? 'guides' : '' ?> <?= !empty($opts['embed']) ? 'embed' : '' ?>">
<?php if (empty($opts['embed'])): ?>
<div class="toolbar no-print">
  <a href="<?= e($opts['back'] ?? url('admin/')) ?>">← Back</a>
  <span class="tb-title"><?= e($title) ?></span>
  <?php if (empty($opts['public'])): ?><form method="get" class="tb-opts">
    <?php foreach ($opts['keep'] ?? [] as $k => $v): ?><input type="hidden" name="<?= e($k) ?>" value="<?= e((string) $v) ?>"><?php endforeach; ?>
    <label><input type="checkbox" name="lh" value="0" <?= $lh ? '' : 'checked' ?> onchange="this.form.submit()"> Pre-printed paper (hide letterhead)</label>
    <label><input type="checkbox" name="guides" value="1" <?= !empty($opts['guides']) ? 'checked' : '' ?> onchange="this.form.submit()"> Show signature &amp; stamp guides</label>
  </form><?php endif; ?>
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
      <?php if ($en['reg_no']): ?><span class="lh-reg">Company Registration No. <?= e($en['reg_no']) ?></span><?php endif; ?>
    </div>
  </header>
  <div class="lh-rule"></div>
<?php
}

function doc_footer(array $en, string $verifyCode = '', bool $verifyLater = false): void
{
    $bits = [];
    if ($en['reg_no']) {
        $bits[] = 'Company Registration No. ' . $en['reg_no'];
    }
    if ($en['tax_id']) {
        $bits[] = ($en['key'] === 'merchants' ? 'KRA PIN ' : ($en['key'] === 'ethiopia' ? 'TIN ' : 'Tax No. ')) . $en['tax_id'];
    }
    $isHq = $en['key'] === 'libdex';
    $addr = $en['address'] ?: ($isHq ? setting('hq_address') : '');
    $addr = trim(preg_replace('~\R~', ', ', $addr));
    if ($addr !== '' && $en['country'] && !str_contains($addr, $en['country'])) {
        $addr .= ', ' . $en['country'];
    }
    $phone = $en['phone'] ?: setting('contact_phone');
    $contact = array_filter([$addr, $phone ? 'Tel ' . $phone : '', $en['email'] ?: contact_email(), 'www.libdexltd.com']);
    ?>
  <footer class="doc-foot">
    <div class="df-text">
      <strong><?= e($en['name']) ?></strong><?= $en['country'] ? ' · Registered in ' . e($en['country']) : '' ?><?= $bits ? ' · ' . e(implode(' · ', $bits)) : '' ?><br>
      <?php if ($isHq): ?><?= e(implode(' · ', $contact)) ?>
      <?php else: ?>Libdex Group: Libdex Ltd · Libdex Merchants Ltd (Kenya) · Libdex Import and Export Ltd (Ethiopia) · iTrackzen<?php endif; ?>
      <?php if ($verifyCode): ?><br><span class="df-verify">Verify this document: scan the QR code or go to <strong><?= e(preg_replace('~^https?://~', '', abs_url('verify'))) ?></strong> · Code <strong><?= e($verifyCode) ?></strong></span><?php endif; ?>
    </div>
    <?php if ($verifyCode): ?><div class="qr-box"><div class="qr" data-qr="<?= e(abs_url('verify') . '?code=' . rawurlencode($verifyCode)) ?>"></div><span>Scan to verify</span></div>
    <?php elseif ($verifyLater): ?><div class="qr-box qr-later no-print"><div class="qr"></div><span>QR code is added when the letter is issued</span></div><?php endif; ?>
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


/** An invoice, proforma or quotation as a printable A4 document. $i comes from invoice_full(). */
function render_invoice(array $i, array $opts = []): void
{
    $en = entity($i['entity']);
    $items = json_decode($i['items'], true) ?: [];
    $title = ['invoice' => 'INVOICE', 'proforma' => 'PROFORMA INVOICE', 'quotation' => 'QUOTATION'][$i['kind']] ?? 'INVOICE';
    doc_open($i['number'], $opts);
    if ($i['status'] === 'draft' || $i['status'] === 'cancelled') {
        echo '<div class="draft-mark"><span>' . ($i['status'] === 'draft' ? 'DRAFT' : 'CANCELLED') . '</span></div>';
    }
    doc_letterhead($en);
    ?>
  <div class="inv-top">
    <div class="bill">
      <p class="inv-title"><?= e($title) ?></p>
      <br><b>Bill to</b>
      <?= e($i['cname'] ?? '') ?><?= $i['ccompany'] ? '<br>' . e($i['ccompany']) : '' ?><?= $i['caddress'] ? '<br>' . nl2br(e($i['caddress'])) : '' ?><?= $i['ccountry'] ? '<br>' . e($i['ccountry']) : '' ?>
      <?= $i['cphone'] ? '<br>' . e($i['cphone']) : '' ?><?= $i['cemail'] ? '<br>' . e($i['cemail']) : '' ?><?= $i['ctax'] ? '<br>Tax PIN/TIN: ' . e($i['ctax']) : '' ?>
    </div>
    <table class="inv-meta">
      <tr><td>Number</td><td><strong><?= e($i['number']) ?></strong></td></tr>
      <tr><td>Date</td><td><?= e(fmt_date($i['issue_date'], 'j F Y')) ?></td></tr>
      <?php if ($i['due_date']): ?><tr><td><?= $i['kind'] === 'quotation' ? 'Valid until' : 'Due date' ?></td><td><?= e(fmt_date($i['due_date'], 'j F Y')) ?></td></tr><?php endif; ?>
      <?php if ($i['tracking_no']): ?><tr><td>Shipment</td><td><?= e($i['tracking_no']) ?></td></tr><?php endif; ?>
      <tr><td>Currency</td><td><?= e($i['currency']) ?></td></tr>
    </table>
  </div>
  <table class="items">
    <tr><th style="width:40px">#</th><th>Description</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr>
    <?php foreach ($items as $n => $it): ?>
      <tr><td><?= $n + 1 ?></td><td><?= e($it['description']) ?></td><td class="num"><?= e(rtrim(rtrim(number_format((float) $it['qty'], 2), '0'), '.')) ?></td><td class="num"><?= number_format((float) $it['price'], 2) ?></td><td class="num"><?= number_format($it['qty'] * $it['price'], 2) ?></td></tr>
    <?php endforeach; ?>
  </table>
  <table class="totals">
    <tr><td>Subtotal</td><td><?= number_format((float) $i['subtotal'], 2) ?></td></tr>
    <?php if ((float) $i['tax_rate'] > 0): ?><tr><td>Tax / VAT (<?= e(rtrim(rtrim((string) $i['tax_rate'], '0'), '.')) ?>%)</td><td><?= number_format((float) $i['tax'], 2) ?></td></tr><?php endif; ?>
    <tr class="grand"><td>Total <?= e($i['currency']) ?></td><td><?= number_format((float) $i['total'], 2) ?></td></tr>
    <?php if ($i['kind'] === 'invoice' && (float) $i['paid'] > 0): ?>
      <tr><td>Paid</td><td><?= number_format((float) $i['paid'], 2) ?></td></tr>
      <tr><td><strong>Balance due</strong></td><td><strong><?= number_format(max(0, $i['total'] - $i['paid']), 2) ?></strong></td></tr>
    <?php endif; ?>
  </table>
  <?php if ($i['notes']): ?><div class="inv-notes"><?= e($i['notes']) ?></div><?php endif; ?>
  <?php if ($i['signer_name']): ?><div class="sigs" style="margin-top:20px"><?= doc_signature($i['signer_name'], $i['signer_title'], $en['name']) ?></div><?php endif; ?>
<?php
    doc_footer($en);
    doc_close();
}
