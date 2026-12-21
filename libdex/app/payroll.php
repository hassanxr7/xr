<?php
/** Libdex — payroll: monthly payslips for staff, printed on the company letterhead and verifiable online. */
declare(strict_types=1);

function earning_presets(): array
{
    return ['Basic salary', 'Housing allowance', 'Transport allowance', 'Communication allowance', 'Responsibility allowance', 'Overtime', 'Bonus', 'Commission', 'Per diem / travel allowance', 'Arrears'];
}

function deduction_presets(): array
{
    return ['Income tax (PAYE)', 'Social security / pension', 'Health insurance', 'Salary advance repayment', 'Loan repayment', 'Unpaid leave', 'Other deduction'];
}

function pay_methods(): array
{
    return ['Bank transfer', 'Mobile money', 'Cheque', 'Cash'];
}

/** "2026-12" → "December 2026". */
function period_label(string $period): string
{
    $t = strtotime($period . '-01');
    return $t ? date('F Y', $t) : $period;
}

/** "2026-12" → "1–31 December 2026". */
function period_range(string $period): string
{
    $t = strtotime($period . '-01');
    return $t ? '1–' . date('t F Y', $t) : $period;
}

/** Clean list of [label, amount] lines: blank labels and zero amounts are dropped. */
function pay_lines(array $labels, array $amounts): array
{
    $out = [];
    foreach ($labels as $i => $label) {
        $label = trim((string) $label);
        $amount = round((float) str_replace(',', '', (string) ($amounts[$i] ?? 0)), 2);
        if ($label !== '' && $amount != 0.0) {
            $out[] = ['label' => $label, 'amount' => $amount];
        }
    }
    return $out;
}

function pay_sum(array $lines): float
{
    return round(array_sum(array_map(fn ($l) => (float) $l['amount'], $lines)), 2);
}

function payslip_ref(string $entity, string $period): string
{
    $year = substr($period, 0, 4) ?: date('Y');
    $n = next_counter('payslip:' . $entity . ':' . $year);
    return entity_prefix($entity) . '/PAY/' . $year . '/' . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
}

/** Show only the last four digits of a bank account or phone number. */
function mask_account(string $acc): string
{
    $acc = trim($acc);
    $digits = preg_replace('~\s+~', '', $acc);
    if (strlen($digits) <= 4) {
        return $acc;
    }
    return str_repeat('•', min(8, strlen($digits) - 4)) . substr($digits, -4);
}

/** Totals of the issued payslips of one person from January up to and including $period. */
function payslip_ytd(?int $staffId, string $employeeName, string $period, string $currency): array
{
    $year = substr($period, 0, 4);
    $r = row(
        "SELECT COALESCE(SUM(gross),0) g, COALESCE(SUM(total_deductions),0) d, COALESCE(SUM(net),0) n, COUNT(*) c FROM payslips
         WHERE status = 'issued' AND currency = ? AND substr(period,1,4) = ? AND period <= ? AND " . ($staffId ? 'staff_id = ?' : 'employee_name = ?'),
        [$currency, $year, $period, $staffId ?: $employeeName]
    );
    return ['gross' => (float) $r['g'], 'deductions' => (float) $r['d'], 'net' => (float) $r['n'], 'months' => (int) $r['c']];
}

/**
 * A new draft for a staff member: copies the lines of their last payslip, or starts from the salary on the staff record.
 */
function payslip_draft(array $st, string $period, string $payDate, int $userId): int
{
    $last = row('SELECT * FROM payslips WHERE staff_id = ? ORDER BY period DESC, id DESC LIMIT 1', [$st['id']]);
    $earnings = $last ? json_decode($last['earnings'], true) : ((float) $st['salary'] > 0 ? [['label' => 'Basic salary', 'amount' => (float) $st['salary']]] : []);
    $deductions = $last ? json_decode($last['deductions'], true) : [];
    // one-off lines are not carried to the next month
    $earnings = array_values(array_filter($earnings ?: [], fn ($l) => !in_array($l['label'], ['Bonus', 'Overtime', 'Arrears', 'Commission'], true)));
    $deductions = array_values(array_filter($deductions ?: [], fn ($l) => $l['label'] !== 'Unpaid leave'));
    $gross = pay_sum($earnings);
    $ded = pay_sum($deductions);
    return insert('payslips', [
        'staff_id' => $st['id'], 'entity' => $st['entity'] ?: 'libdex', 'ref' => payslip_ref($st['entity'] ?: 'libdex', $period), 'verify_code' => verify_code(),
        'period' => $period, 'pay_date' => $payDate ?: null, 'currency' => $last['currency'] ?? ($st['salary_currency'] ?: 'USD'),
        'employee_name' => $st['name'], 'employee_title' => $st['title'], 'employee_no' => $st['staff_no'], 'position' => $st['position'], 'department' => $st['department'],
        'id_number' => $st['id_number'], 'start_date' => $st['start_date'],
        'earnings' => json_encode($earnings, JSON_UNESCAPED_UNICODE), 'deductions' => json_encode($deductions, JSON_UNESCAPED_UNICODE),
        'gross' => $gross, 'total_deductions' => $ded, 'net' => round($gross - $ded, 2),
        'pay_method' => $st['pay_method'] ?: 'Bank transfer', 'bank_name' => $st['bank_name'], 'bank_account' => $st['bank_account'], 'tax_no' => $st['tax_no'],
        'signer_name' => $last['signer_name'] ?? '', 'signer_title' => $last['signer_title'] ?? '',
        'status' => 'draft', 'created_by' => $userId, 'created_at' => now(),
    ]);
}

/** "USD 1,500.00" → "One Thousand Five Hundred United States Dollars". */
function pay_words(float $amount, string $cur): string
{
    $names = currency_names() + ['CNY' => 'Chinese Yuan'];
    return amount_words($amount) . ' ' . ($names[$cur] ?? $cur);
}

/** The payslip on the company letterhead: admin print, and the personal link emailed to the employee. */
function render_payslip(array $p, array $opts = []): void
{
    $en = entity($p['entity']);
    $earn = json_decode($p['earnings'], true) ?: [];
    $ded = json_decode($p['deductions'], true) ?: [];
    $cur = $p['currency'];
    $ytd = payslip_ytd($p['staff_id'] ? (int) $p['staff_id'] : null, $p['employee_name'], $p['period'], $cur);
    if ($p['status'] === 'draft') {
        // a draft is not in the year-to-date figures yet: show them as they will be once issued
        $ytd = ['gross' => $ytd['gross'] + $p['gross'], 'deductions' => $ytd['deductions'] + $p['total_deductions'], 'net' => $ytd['net'] + $p['net'], 'months' => $ytd['months'] + 1];
    }
    $n = fn ($v) => number_format((float) $v, 2);
    $rows = max(count($earn), count($ded), 1);
    $name = trim($p['employee_title'] . ' ' . $p['employee_name']);
    $year = substr($p['period'], 0, 4);

    doc_open($p['ref'] . ' — Payslip ' . period_label($p['period']) . ' — ' . $p['employee_name'], ['class' => 'payslip'] + $opts);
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
}

function payslip_share_url(array $p): string
{
    $token = (string) ($p['share_token'] ?? '');
    if ($token === '') {
        $token = bin2hex(random_bytes(20));
        q('UPDATE payslips SET share_token = ? WHERE id = ?', [$token, $p['id']]);
    }
    return abs_url('doc/payslip/' . $token);
}

/** Emails the employee a personal link to their payslip. Returns [ok, error]. */
function payslip_email(array $p, string $to, string $note = '', string $bcc = ''): array
{
    if ($p['status'] !== 'issued') {
        return [false, 'only issued payslips can be sent'];
    }
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
        return [false, 'no valid email address'];
    }
    $en = entity($p['entity']);
    $link = payslip_share_url($p);
    $first = trim(explode(' ', trim($p['employee_name']))[0] ?? '');
    $body = 'Dear ' . ($first !== '' ? $first : 'colleague') . ",\n\n"
        . 'Your payslip for ' . period_label($p['period']) . ' from ' . $en['name'] . ' is ready.' . "\n"
        . 'Net pay: ' . money($p['net'], $p['currency']) . ($p['pay_date'] ? ', paid on ' . fmt_date($p['pay_date'], 'j F Y') : '') . ".\n\n"
        . (trim($note) !== '' ? trim($note) . "\n\n" : '')
        . 'View, print or save it as PDF: ' . $link . "\n\n"
        . 'This link is personal to you. Please do not forward it. If anything on the payslip is not correct, reply to this email.';
    if (($sig = trim((string) setting('mail_signature'))) !== '') {
        $body .= "\n\n" . $sig;
    }
    [$ok, $err] = send_mail($to, 'Your payslip — ' . period_label($p['period']) . ' — ' . $en['name'], $body, ['button' => ['View my payslip', $link], 'bcc' => $bcc]);
    if ($ok) {
        q('UPDATE payslips SET sent_at = ? WHERE id = ?', [now(), $p['id']]);
    }
    audit('payslip.email', $p['ref'] . ' → ' . $to . ($ok ? '' : ' — failed: ' . $err));
    return [$ok, $err];
}

/** The email address on the staff record of the payslip, if any. */
function payslip_staff_email(array $p): string
{
    return $p['staff_id'] ? (string) val('SELECT email FROM staff WHERE id = ?', [$p['staff_id']]) : '';
}
