<?php
/**
 * Monthly payroll register: every issued payslip for one month on one A4 landscape sheet,
 * with totals per currency and signatures, for the file, the accountant or the bank.
 * ?csv=1 downloads the same list as a spreadsheet (full account numbers: admins only).
 */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$period = preg_match('~^\d{4}-\d{2}$~', get('period')) ? get('period') : date('Y-m');
$entity = get('entity');
$ents = entities();
if ($entity !== '' && !isset($ents[$entity])) {
    $entity = '';
}

$sql = "SELECT * FROM payslips WHERE period = ? AND status = 'issued'";
$args = [$period];
if ($entity !== '') {
    $sql .= ' AND entity = ?';
    $args[] = $entity;
}
$list = rows($sql . ' ORDER BY entity, employee_name', $args);
$drafts = (int) val("SELECT COUNT(*) FROM payslips WHERE period = ? AND status = 'draft'" . ($entity !== '' ? ' AND entity = ?' : ''), $args);

/** Basic salary, other earnings, and the payment account of one payslip. */
$split = function (array $p): array {
    $earn = json_decode($p['earnings'], true) ?: [];
    $basic = 0.0;
    foreach ($earn as $l) {
        if (strcasecmp(trim($l['label']), 'Basic salary') === 0) {
            $basic += (float) $l['amount'];
        }
    }
    return ['basic' => round($basic, 2), 'other' => round((float) $p['gross'] - $basic, 2)];
};

$totals = [];
foreach ($list as $p) {
    $s = $split($p);
    $t = &$totals[$p['currency']];
    $t ??= ['n' => 0, 'basic' => 0.0, 'other' => 0.0, 'gross' => 0.0, 'ded' => 0.0, 'net' => 0.0];
    $t['n']++;
    $t['basic'] += $s['basic'];
    $t['other'] += $s['other'];
    $t['gross'] += (float) $p['gross'];
    $t['ded'] += (float) $p['total_deductions'];
    $t['net'] += (float) $p['net'];
    unset($t);
}
ksort($totals);

if (get('csv') === '1') {
    if (!is_admin()) {
        http_response_code(403);
        exit('Only administrators can download the payroll file.');
    }
    audit('payroll.csv', $period . ($entity ? ' ' . $entity : ''));
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="payroll-' . $period . ($entity ? '-' . $entity : '') . '.csv"');
    header('Cache-Control: no-store');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // so Excel reads the text as UTF-8
    $cell = fn ($v) => is_string($v) && preg_match('~^[=+\-@]~', $v) ? "'" . $v : $v; // no spreadsheet formulas from data
    fputcsv($out, ['Payslip no.', 'Company', 'Employee', 'Employee no.', 'Position', 'Department', 'Currency', 'Basic salary', 'Allowances & other', 'Gross pay', 'Deductions', 'Net pay', 'Payment method', 'Bank / provider', 'Account / mobile no.', 'Tax no.', 'Pay date', 'Emailed']);
    foreach ($list as $p) {
        $s = $split($p);
        fputcsv($out, array_map($cell, [
            $p['ref'], $ents[$p['entity']]['name'] ?? $p['entity'], $p['employee_name'], $p['employee_no'], $p['position'], $p['department'], $p['currency'],
            number_format($s['basic'], 2, '.', ''), number_format($s['other'], 2, '.', ''), number_format((float) $p['gross'], 2, '.', ''),
            number_format((float) $p['total_deductions'], 2, '.', ''), number_format((float) $p['net'], 2, '.', ''),
            $p['pay_method'], $p['bank_name'], $p['bank_account'], $p['tax_no'], $p['pay_date'], $p['sent_at'] ? 'Yes' : 'No',
        ]));
    }
    foreach ($totals as $cur => $t) {
        fputcsv($out, ['', '', 'TOTAL ' . $cur . ' (' . $t['n'] . ')', '', '', '', $cur, number_format($t['basic'], 2, '.', ''), number_format($t['other'], 2, '.', ''), number_format($t['gross'], 2, '.', ''), number_format($t['ded'], 2, '.', ''), number_format($t['net'], 2, '.', '')]);
    }
    fclose($out);
    exit;
}

audit('payroll.register', $period . ($entity ? ' ' . $entity : ''));
$en = entity($entity !== '' ? $entity : 'libdex');
$n = fn ($v) => number_format((float) $v, 2);
$me = current_user();

doc_open('Payroll register — ' . period_label($period), [
    'class' => 'register landscape', 'letterhead' => get('lh') !== '0', 'guides' => get('guides') === '1',
    'back' => url('admin/payslips.php?period=' . $period), 'keep' => ['period' => $period, 'entity' => $entity],
]);
doc_letterhead($en);
?>
  <div class="ps-band">
    <div><h1>PAYROLL REGISTER</h1><span><?= e(period_range($period)) ?><?= $entity !== '' ? '' : ' · all Libdex Group companies' ?></span></div>
    <div class="ps-band-r"><span class="ps-conf">CONFIDENTIAL</span><span><?= count($list) ?> employee<?= count($list) === 1 ? '' : 's' ?> · issued payslips</span></div>
  </div>

  <?php if (!$list): ?>
  <p>No payslips have been issued for <?= e(period_label($period)) ?> yet.</p>
  <?php else: ?>
  <table class="reg">
    <thead><tr>
      <th>#</th><th>Employee</th><th>Position</th><?php if ($entity === ''): ?><th>Company</th><?php endif; ?><th>Payslip no.</th>
      <th class="num">Basic</th><th class="num">Allowances</th><th class="num">Gross</th><th class="num">Deductions</th><th class="num">Net pay</th><th>Paid by</th>
    </tr></thead>
    <tbody>
    <?php foreach ($list as $i => $p): $s = $split($p); ?>
      <tr>
        <td><?= $i + 1 ?></td>
        <td><strong><?= e($p['employee_name']) ?></strong><?= $p['employee_no'] !== '' ? '<br><small>' . e($p['employee_no']) . '</small>' : '' ?></td>
        <td><?= e($p['position']) ?></td>
        <?php if ($entity === ''): ?><td><?= e($ents[$p['entity']]['short'] ?? $p['entity']) ?></td><?php endif; ?>
        <td class="nw"><?= e($p['ref']) ?></td>
        <td class="num"><?= $n($s['basic']) ?></td>
        <td class="num"><?= $n($s['other']) ?></td>
        <td class="num"><?= $n($p['gross']) ?></td>
        <td class="num"><?= $n($p['total_deductions']) ?></td>
        <td class="num"><strong><?= e($p['currency']) ?> <?= $n($p['net']) ?></strong></td>
        <td><?= e($p['pay_method']) ?><?php if ($p['bank_name'] !== '' || $p['bank_account'] !== ''): ?><br><small><?= e(trim($p['bank_name'] . ' ' . ($p['bank_account'] !== '' ? mask_account($p['bank_account']) : ''))) ?></small><?php endif; ?></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
    <tfoot>
    <?php foreach ($totals as $cur => $t): ?>
      <tr>
        <td></td><td colspan="<?= $entity === '' ? 4 : 3 ?>">Total <?= e($cur) ?> · <?= $t['n'] ?> employee<?= $t['n'] === 1 ? '' : 's' ?></td>
        <td class="num"><?= $n($t['basic']) ?></td><td class="num"><?= $n($t['other']) ?></td><td class="num"><?= $n($t['gross']) ?></td>
        <td class="num"><?= $n($t['ded']) ?></td><td class="num"><?= e($cur) ?> <?= $n($t['net']) ?></td><td></td>
      </tr>
    <?php endforeach; ?>
    </tfoot>
  </table>
  <?php foreach ($totals as $cur => $t): ?>
  <p class="reg-words">Total net pay <?= e($cur) ?>: <strong><?= e($cur) ?> <?= $n($t['net']) ?></strong> — <?= e(pay_words($t['net'], $cur)) ?></p>
  <?php endforeach; ?>
  <?php endif; ?>
  <?php if ($drafts): ?><p class="reg-note">Not included: <?= $drafts ?> draft payslip<?= $drafts === 1 ? '' : 's' ?> not yet issued for this month.</p><?php endif; ?>

  <div class="reg-sign">
    <div><div class="sig-line"></div><strong><?= e($me['name'] ?? '') ?></strong><span>Prepared by · Date: ____________</span></div>
    <div><div class="sig-line"></div><strong>&nbsp;</strong><span>Checked by (Finance) · Date: ____________</span></div>
    <div><div class="sig-line"></div><strong>&nbsp;</strong><span>Approved by · Date: ____________</span></div>
    <div class="ab-stamp" aria-hidden="true"><span>Stamp here</span></div>
  </div>
  <p class="reg-note">Printed <?= e(date('j F Y, H:i')) ?>. Account numbers are partly hidden; each payslip can be verified online with its own QR code.</p>
<?php
doc_footer($en);
doc_close();
