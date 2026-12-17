<?php
/** Prints an official letter on the A4 letterhead (Print → Save as PDF works too). */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$l = row('SELECT * FROM letters WHERE id = ?', [(int) get('id', '0')]);
if (!$l) {
    redirect('admin/letters.php');
}
$f = json_decode($l['fields'], true) ?: [];
$en = entity($l['entity']);
$embed = get('embed') === '1';
$lh = get('lh') !== '0';
$guides = get('guides') === '1';
if (!$embed) {
    audit('letter.print', $l['ref']);
}

$personal = !empty(letter_types()[$l['type']]['personal']);
doc_open(($personal ? '' : $l['ref'] . ' — ') . letter_type_title($l['type']), [
    'class' => $l['type'] === 'employment_confirmation' ? 'formal' : ($personal ? 'personal' : ''),
    'letterhead' => $lh, 'guides' => $guides, 'embed' => $embed,
    'back' => url('admin/letter.php?id=' . $l['id']), 'keep' => ['id' => $l['id']],
]);
if ($l['status'] !== 'issued') {
    echo '<div class="draft-mark' . ($l['status'] === 'revoked' ? ' revoked-mark' : '') . '"><span>' . ($l['status'] === 'revoked' ? 'REVOKED' : 'DRAFT') . '</span></div>';
}
if ($personal):
    // the applicant's own letter: plain paper, their name and address on top, no company letterhead, ref or QR
    $contact = array_filter([$f['phone'] ?? '', $f['email'] ?? '']); ?>
  <style>@page{margin:11mm 0 10mm}</style>
  <header class="pl-head">
    <strong><?= e($l['signer_name']) ?></strong>
    <span><?= e(trim(preg_replace('~\s*\R\s*~', ', ', $f['home_address'] ?? ''))) ?></span>
    <?php if ($contact): ?><span><?= e(implode(' · ', $contact)) ?></span><?php endif; ?>
  </header>
  <div class="pl-to">
    <div class="recipient"><?= e($l['recipient_block']) ?></div>
    <div class="pl-date"><?= e(fmt_date($l['letter_date'], 'jS F Y')) ?></div>
  </div>
  <?php if ($l['subject'] !== ''): ?><div class="subject">RE: <?= e($l['subject']) ?></div><?php endif; ?>
  <?php
    // the last paragraph stays with the closing and signature, so a second page never holds only a signature
    $blocks = preg_split('~\R{2,}~', trim($l['body']));
    $last = count($blocks) > 1 ? array_pop($blocks) : '';
  ?>
  <div class="body"><?= paragraphs(implode("\n\n", $blocks)) ?></div>
  <div class="pl-end">
  <?php if ($last !== ''): ?><div class="body"><?= paragraphs($last) ?></div><?php endif; ?>
  <p class="closing"><?= e($f['closing'] ?? 'Yours sincerely') ?>,</p>
  <?php $encl = array_filter(array_map('trim', preg_split('~\R~', (string) ($f['enclosures'] ?? '')))); ?>
  <div class="pl-tail">
  <div class="pl-sign">
    <div class="pl-space"></div>
    <div class="sig-line"></div>
    <strong><?= e($l['signer_name']) ?></strong>
    <?php if (!empty($f['id_number'])): ?><span>Passport No. <?= e($f['id_number']) ?></span><?php endif; ?>
    <?php if ($l['signer_title'] !== ''): ?><span><?= e($l['signer_title']) ?>, <?= e($en['name']) ?></span><?php endif; ?>
  </div>
  <?php if ($encl): ?><div class="pl-encl"><strong>Enclosures:</strong><ol><?php foreach ($encl as $x): ?><li><?= e($x) ?></li><?php endforeach; ?></ol></div><?php endif; ?>
  </div>
  </div>
<?php
    doc_close();
    return;
endif;
doc_letterhead($en);
$formal = $l['type'] === 'employment_confirmation';

if ($l['type'] === 'memo'): ?>
  <div class="memo-title">MEMO</div>
  <table class="memo-table">
    <tr><th>To:</th><td><?= e($f['memo_to'] ?? '') ?></td></tr>
    <tr><th>From:</th><td><?= e($f['memo_from'] ?? '') ?></td></tr>
    <tr><th>Date:</th><td><?= e(fmt_date($l['letter_date'], 'jS F Y')) ?></td></tr>
    <tr><th>Ref:</th><td><?= e($l['ref']) ?></td></tr>
    <tr><th>Subject:</th><td><strong><?= e($l['subject']) ?></strong></td></tr>
  </table>
<?php else: ?>
  <div class="meta"><div><b>Ref:</b> <?= e($l['ref']) ?></div><div><b>Date:</b> <?= e(fmt_date($l['letter_date'], 'jS F Y')) ?></div></div>
  <?php if ($l['confidential']): ?><div class="confidential">CONFIDENTIAL</div><?php endif; ?>
  <?php if (trim($l['recipient_block']) !== ''): ?><div class="recipient<?= $formal && strtoupper(trim($l['recipient_block'])) === 'TO WHOM IT MAY CONCERN' ? ' twimc' : '' ?>"><?= e($l['recipient_block']) ?></div><?php endif; ?>
  <?php if ($formal && $l['subject'] !== ''): ?><h1 class="doc-title"><?= e($l['subject']) ?></h1>
  <?php elseif ($l['type'] === 'board_resolution'): ?><h2 class="subject" style="text-align:center;text-decoration:none;font-size:13pt"><?= e($l['subject']) ?></h2>
  <?php elseif ($l['subject'] !== ''): ?><div class="subject">RE: <?= e($l['subject']) ?></div><?php endif; ?>
<?php endif; ?>

  <div class="body"><?= paragraphs($l['body']) ?></div>

<?php if ($l['type'] === 'board_resolution'): ?>
  <p class="closing"><strong>Signed by the Directors:</strong></p>
  <div class="sigs three">
    <?php foreach (board() as $p): ?><?= doc_signature($p['name'], $p['title'], $en['name'], false) ?><?php endforeach; ?>
  </div>
  <div class="sig" style="margin-top:6px"><div class="stamp-area" style="position:relative;left:0;top:0"><span>Company stamp</span></div></div>
<?php elseif ($formal):
    $phone = $en['phone'] ?: setting('contact_phone');
    $mail = $en['email'] ?: contact_email(); ?>
  <p class="closing"><?= e($f['closing'] ?? 'Yours faithfully') ?>,<br><strong>For and on behalf of <?= e($en['name']) ?></strong></p>
  <div class="auth-block">
    <div class="ab-head">Authorized signatory</div>
    <div class="ab-body">
      <table class="ab-fields">
        <tr><th>Name</th><td><strong><?= e($l['signer_name']) ?></strong></td><th>Position</th><td><?= e($l['signer_title']) ?></td></tr>
        <tr><th>Official email</th><td><?= e($mail) ?></td><th>Telephone</th><td><?= e($phone) ?></td></tr>
        <tr class="ab-sign"><th>Signature</th><td colspan="3"><span class="ab-line"></span></td></tr>
      </table>
      <div class="ab-stamp" aria-hidden="true"><span>Stamp here</span></div>
    </div>
    <?php if ($l['second_signer_name'] !== ''): ?>
    <div class="ab-body ab-second">
      <table class="ab-fields">
        <tr><th>Name</th><td><strong><?= e($l['second_signer_name']) ?></strong></td><th>Position</th><td><?= e($l['second_signer_title']) ?></td></tr>
        <tr class="ab-sign"><th>Signature</th><td colspan="3"><span class="ab-line"></span></td></tr>
      </table>
    </div>
    <?php endif; ?>
  </div>
<?php else: ?>
  <?php if (!empty($f['closing'])): ?><p class="closing"><?= e($f['closing']) ?>,</p><?php endif; ?>
  <div class="sigs">
    <?= doc_signature($l['signer_name'], $l['signer_title'], $en['name'], $l['second_signer_name'] === '') ?>
    <?php if ($l['second_signer_name'] !== ''): ?><?= doc_signature($l['second_signer_name'], $l['second_signer_title'], $en['name'], true) ?><?php endif; ?>
  </div>
<?php endif; ?>
<?php if (trim($l['cc']) !== ''): ?><div class="cc"><strong>cc:</strong>
<?= e($l['cc']) ?></div><?php endif; ?>
<?php
doc_footer($en, $l['status'] === 'draft' ? '' : $l['verify_code'], $l['status'] === 'draft');
doc_close();
