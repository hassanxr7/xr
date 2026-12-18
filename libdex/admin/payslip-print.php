<?php
/** Prints a payslip on the company letterhead (A4, Print → Save as PDF), with a QR code for verification. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$p = row('SELECT * FROM payslips WHERE id = ?', [(int) get('id', '0')]);
if (!$p) {
    redirect('admin/payslips.php');
}
$en = entity($p['entity']);
$embed = get('embed') === '1';
if (!$embed) {
    audit('payslip.print', $p['ref']);
}
$earn = json_decode($p['earnings'], true) ?: [];
$ded = json_decode($p['deductions'], true) ?: [];
$cur = $p['currency'];
$ytd = payslip_ytd($p['staff_id'] ? (int) $p['staff_id'] : null, $p['employee_name'], $p['period'], $cur);
if ($p['status'] !== 'issued') {
    // a draft is not in the year-to-date figures yet: show them as they will be once issued
    $ytd = ['gross' => $ytd['gross'] + $p['gross'], 'deductions' => $ytd['deductions'] + $p['total_deductions'], 'net' => $ytd['net'] + $p['net'], 'months' => $ytd['months'] + 1];
}
$n = fn ($v) => number_format((float) $v, 2);
$rows = max(count($earn), count($ded), 1);
$name = trim($p['employee_title'] . ' ' . $p['employee_name']);
$year = substr($p['period'], 0, 4);

doc_open($p['ref'] . ' — Payslip ' . period_label($p['period']) . ' — ' . $p['employee_name'], [
    'class' => 'payslip', 'letterhead' => get('lh') !== '0', 'guides' => get('guides') === '1', 'embed' => $embed,
    'back' => url('admin/payslip.php?id=' . $p['id']), 'keep' => ['id' => $p['id']],
]);
if ($p['status'] !== 'issued') {
    echo '<div class="draft-mark' . ($p['status'] === 'revoked' ? ' revoked-mark' : '') . '"><span>' . ($p['status'] === 'revoked' ? 'REVOKED' : 'DRAFT') . '</span></div>';
}
doc_letterhead($en);
?>
  <div class="ps-band">
    <div><h1>PAYSLIP</h1><span><?= e(period_label($p['period'])) ?></span></div>
    <div class="ps-band-r"><span class="ps-conf">PRIVATE &amp; CONFIDENTIAL</span><span>No. <strong><?= e($p['ref']) ?></strong></span></div>
  </div>

  <div class="ps-info">
    <table>
      <tr><th>Employee name</th><td><strong><?= e($name) ?></strong></td></tr>
      <?php if ($p['employee_no'] !== ''): ?><tr><th>Employee no.</th><td><?= e($p['employee_no']) ?></td></tr><?php endif; ?>
      <tr><th>Position</th><td><?= e($p['position']) ?></td></tr>
      <?php if ($p['department'] !== ''): ?><tr><th>Department</th><td><?= e($p['department']) ?></td></tr><?php endif; ?>
      <?php if ($p['id_number'] !== ''): ?><tr><th>Passport / ID no.</th><td><?= e($p['id_number']) ?></td></tr><?php endif; ?>
      <?php if ($p['start_date']): ?><tr><th>Date of joining</th><td><?= e(fmt_date($p['start_date'], 'j F Y')) ?></td></tr><?php endif; ?>
    </table>
    <table>
      <tr><th>Pay period</th><td><?= e(period_range($p['period'])) ?></td></tr>
      <?php if ($p['pay_date']): ?><tr><th>Pay date</th><td><?= e(fmt_date($p['pay_date'], 'j F Y')) ?></td></tr><?php endif; ?>
      <tr><th>Payment method</th><td><?= e($p['pay_method']) ?></td></tr>
      <?php if ($p['bank_name'] !== '' || $p['bank_account'] !== ''): ?><tr><th><?= $p['pay_method'] === 'Mobile money' ? 'Mobile money' : 'Bank account' ?></th><td><?= e(trim($p['bank_name'] . ' ' . ($p['bank_account'] !== '' ? mask_account($p['bank_account']) : ''))) ?></td></tr><?php endif; ?>
      <?php if ($p['tax_no'] !== ''): ?><tr><th>Tax no.</th><td><?= e($p['tax_no']) ?></td></tr><?php endif; ?>
      <?php if ($p['days_worked'] !== ''): ?><tr><th>Days worked</th><td><?= e($p['days_worked']) ?></td></tr><?php endif; ?>
      <tr><th>Currency</th><td><?= e($cur) ?></td></tr>
    </table>
  </div>

  <table class="ps-lines">
    <thead><tr><th>Earnings</th><th class="num">Amount (<?= e($cur) ?>)</th><th>Deductions</th><th class="num">Amount (<?= e($cur) ?>)</th></tr></thead>
    <tbody>
    <?php for ($i = 0; $i < $rows; $i++): $a = $earn[$i] ?? null; $b = $ded[$i] ?? null; ?>
      <tr>
        <td><?= $a ? e($a['label']) : '' ?></td><td class="num"><?= $a ? $n($a['amount']) : '' ?></td>
        <td><?= $b ? e($b['label']) : ($i === 0 && !$ded ? '<span class="muted-print">No deductions</span>' : '') ?></td><td class="num"><?= $b ? $n($b['amount']) : '' ?></td>
      </tr>
    <?php endfor; ?>
    </tbody>
    <tfoot><tr><td>Gross earnings</td><td class="num"><?= $n($p['gross']) ?></td><td>Total deductions</td><td class="num"><?= $n($p['total_deductions']) ?></td></tr></tfoot>
  </table>

  <div class="ps-net">
    <div><span class="ps-net-l">Net pay</span><span class="ps-words"><?= e(pay_words((float) $p['net'], $cur)) ?> only</span></div>
    <strong><?= e($cur) ?> <?= $n($p['net']) ?></strong>
  </div>

  <table class="ps-ytd">
    <tr><th colspan="3">Year to date — <?= e($year) ?> (<?= (int) $ytd['months'] ?> month<?= $ytd['months'] === 1 ? '' : 's' ?>)</th></tr>
    <tr><td><span>Gross earnings</span><?= e($cur) ?> <?= $n($ytd['gross']) ?></td><td><span>Total deductions</span><?= e($cur) ?> <?= $n($ytd['deductions']) ?></td><td><span>Net pay</span><?= e($cur) ?> <?= $n($ytd['net']) ?></td></tr>
  </table>

  <?php if (trim($p['notes']) !== ''): ?><p class="ps-note"><strong>Note:</strong> <?= e($p['notes']) ?></p><?php endif; ?>

  <div class="ps-sign">
    <div class="ps-sig">
      <div class="ps-sig-space"></div>
      <div class="sig-line"></div>
      <strong><?= e($p['signer_name'] ?: '________________________') ?></strong>
      <span><?= e($p['signer_title'] ?: 'Authorized signatory') ?>, <?= e($en['name']) ?></span>
    </div>
    <div class="ab-stamp" aria-hidden="true"><span>Stamp here</span></div>
    <p class="ps-legal">This payslip is issued by <?= e($en['name']) ?> and is confidential to the employee named above. Its authenticity can be confirmed by scanning the QR code or entering the code below at <?= e(preg_replace('~^https?://~', '', abs_url('verify'))) ?>.</p>
  </div>
<?php
doc_footer($en, $p['status'] === 'draft' ? '' : $p['verify_code'], $p['status'] === 'draft');
doc_close();
