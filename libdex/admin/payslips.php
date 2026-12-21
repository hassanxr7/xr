<?php
/** Payslips: list by month, prepare a whole month for all active staff, issue the drafts. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();
$u = current_user();

$period = preg_match('~^\d{4}-\d{2}$~', get('period')) ? get('period') : date('Y-m');
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $pp = preg_match('~^\d{4}-\d{2}$~', post('period')) ? post('period') : $period;
    if (post('action') === 'prepare') {
        $made = 0;
        $skipped = [];
        foreach (rows("SELECT * FROM staff WHERE status <> 'left' ORDER BY name") as $st) {
            if (val("SELECT 1 FROM payslips WHERE staff_id = ? AND period = ? AND status <> 'revoked'", [$st['id'], $pp])) {
                continue;
            }
            if ((float) $st['salary'] <= 0 && !val('SELECT 1 FROM payslips WHERE staff_id = ?', [$st['id']])) {
                $skipped[] = $st['name']; // not on the payroll yet: no salary and no earlier payslip
                continue;
            }
            payslip_draft($st, $pp, post('pay_date'), (int) $u['id']);
            $made++;
        }
        audit('payslip.prepare', period_label($pp) . ': ' . $made);
        flash(($made ? "$made draft payslip(s) prepared for " . period_label($pp) . '. Check the amounts, then issue them.' : 'No new payslips: everyone on the payroll already has one for ' . period_label($pp) . '.')
            . ($skipped ? ' Not on the payroll (no monthly salary on the staff record): ' . implode(', ', $skipped) . '.' : ''));
        redirect('admin/payslips.php?period=' . $pp);
    }
    if (post('action') === 'email_all') {
        $sent = 0;
        $failed = [];
        $noMail = [];
        foreach (rows("SELECT * FROM payslips WHERE period = ? AND status = 'issued' AND sent_at IS NULL", [$pp]) as $ps) {
            $to = payslip_staff_email($ps);
            if ($to === '') {
                $noMail[] = $ps['employee_name'];
                continue;
            }
            [$ok, $err] = payslip_email($ps, $to);
            $ok ? $sent++ : $failed[] = $ps['employee_name'] . ' (' . $err . ')';
        }
        flash($sent . ' payslip(s) emailed.'
            . ($noMail ? ' No email on the staff record: ' . implode(', ', $noMail) . '.' : '')
            . ($failed ? ' Not sent: ' . implode('; ', $failed) . '.' : ''), $failed ? 'bad' : 'ok');
        redirect('admin/payslips.php?period=' . $pp);
    }
    if (post('action') === 'issue_all') {
        $drafts = rows("SELECT id, ref, net FROM payslips WHERE period = ? AND status = 'draft'", [$pp]);
        $n = 0;
        foreach ($drafts as $d) {
            if ((float) $d['net'] > 0) {
                q("UPDATE payslips SET status = 'issued', issued_at = ? WHERE id = ?", [now(), $d['id']]);
                $n++;
            }
        }
        audit('payslip.issue_all', period_label($pp) . ': ' . $n);
        flash($n . ' payslip(s) issued.' . (count($drafts) > $n ? ' Drafts with no net pay were left as drafts.' : ''));
        redirect('admin/payslips.php?period=' . $pp);
    }
}

$list = rows('SELECT p.*, s.name AS staff_name FROM payslips p LEFT JOIN staff s ON s.id = p.staff_id WHERE p.period = ? ORDER BY p.status, p.employee_name', [$period]);
$tot = [];
foreach ($list as $p) {
    if ($p['status'] !== 'revoked') {
        $tot[$p['currency']] = array_map(fn ($a, $b) => $a + $b, $tot[$p['currency']] ?? [0, 0, 0], [(float) $p['gross'], (float) $p['total_deductions'], (float) $p['net']]);
    }
}
$drafts = count(array_filter($list, fn ($p) => $p['status'] === 'draft'));
$unsent = count(array_filter($list, fn ($p) => $p['status'] === 'issued' && !$p['sent_at']));
$months = array_column(rows('SELECT DISTINCT period FROM payslips ORDER BY period DESC LIMIT 24'), 'period');
$activeStaff = (int) val("SELECT COUNT(*) FROM staff st WHERE status <> 'left' AND (salary > 0 OR EXISTS (SELECT 1 FROM payslips p WHERE p.staff_id = st.id))");
admin_header('Payslips — ' . period_label($period), 'payslips');
?>
<div class="grid g-main">
  <div>
    <div class="card">
      <form class="filters" method="get">
        <?= f_text('period', 'Month', $period, ['type' => 'month']) ?>
        <button class="btn btn-primary">Show</button>
        <?php if ($months): ?><span class="muted small" style="align-self:center">Recent: <?php foreach (array_slice($months, 0, 6) as $m): ?><a href="?period=<?= e($m) ?>"><?= e(date('M Y', strtotime($m . '-01'))) ?></a> <?php endforeach; ?></span><?php endif; ?>
        <a class="btn btn-accent" style="margin-left:auto" href="payslip.php?period=<?= e($period) ?>"><?= icon('cash', 16) ?> New payslip</a>
      </form>
      <?php if (!$list): ?>
        <p class="empty">No payslips for <?= e(period_label($period)) ?> yet.<?= $activeStaff ? ' Prepare them for all staff on the right, or make one with “New payslip”.' : ' First set the monthly salary of your staff under <a href="staff.php">Staff</a>.' ?></p>
      <?php else: ?>
      <div class="table-wrap"><table class="t">
        <tr><th>Payslip</th><th>Employee</th><th class="right">Gross</th><th class="right">Deductions</th><th class="right">Net pay</th><th>Status</th><th></th></tr>
        <?php foreach ($list as $p): ?><tr>
          <td><a class="strong" href="payslip.php?id=<?= (int) $p['id'] ?>"><?= e($p['ref']) ?></a><br><small class="muted"><?= e($p['verify_code']) ?></small></td>
          <td><?= e($p['employee_name']) ?><br><small class="muted"><?= e($p['position']) ?> · <?= e(entity($p['entity'])['short']) ?></small></td>
          <td class="right nowrap"><?= e(money($p['gross'], $p['currency'])) ?></td>
          <td class="right nowrap"><?= e(money($p['total_deductions'], $p['currency'])) ?></td>
          <td class="right nowrap strong"><?= e(money($p['net'], $p['currency'])) ?></td>
          <td><?= status_badge($p['status']) ?><?= $p['sent_at'] ? '<br><small class="muted">emailed</small>' : '' ?></td>
          <td class="actions"><a class="btn btn-sm" href="payslip-print.php?id=<?= (int) $p['id'] ?>" target="_blank">Print</a></td>
        </tr><?php endforeach; ?>
        <?php foreach ($tot as $cur => [$g, $d, $n]): ?><tr class="total-row"><td colspan="2" class="strong">Total <?= e(period_label($period)) ?> (<?= e($cur) ?>)</td><td class="right strong nowrap"><?= e(money($g, $cur)) ?></td><td class="right strong nowrap"><?= e(money($d, $cur)) ?></td><td class="right strong nowrap"><?= e(money($n, $cur)) ?></td><td colspan="2"></td></tr><?php endforeach; ?>
      </table></div>
      <form method="post" class="form-actions"><?= csrf_field() ?><input type="hidden" name="period" value="<?= e($period) ?>">
        <?php if ($drafts): ?><button class="btn btn-accent" name="action" value="issue_all" data-confirm="Issue all <?= $drafts ?> draft payslip(s) for <?= e(period_label($period)) ?>? They are locked and can be verified online."><?= icon('stamp', 16) ?> Issue all drafts (<?= $drafts ?>)</button><?php endif; ?>
        <?php if ($unsent): ?><button class="btn btn-primary" name="action" value="email_all" data-confirm="Email <?= $unsent ?> issued payslip(s) that were not sent yet to the staff members?"><?= icon('mail', 16) ?> Email to staff (<?= $unsent ?>)</button><?php endif; ?>
        <a class="btn" href="payroll-register.php?period=<?= e($period) ?>" target="_blank"><?= icon('doc', 16) ?> Payroll register</a>
        <a class="btn btn-ghost" href="payroll-register.php?period=<?= e($period) ?>&amp;csv=1">Download CSV</a>
      </form>
      <?php endif; ?>
    </div>
  </div>
  <div>
    <div class="card">
      <h2>Prepare a month</h2>
      <p class="muted small">Makes a draft payslip for every active staff member on the payroll (with a monthly salary on their staff record) who has none for that month. Each draft copies the person’s last payslip (bonus, overtime and other one-off lines left out) or starts from the monthly salary on their staff record.</p>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="prepare">
        <?= f_text('period', 'Month', $period, ['type' => 'month', 'required' => true]) ?>
        <?= f_text('pay_date', 'Pay date', date('Y-m-t', strtotime($period . '-01')), ['type' => 'date']) ?>
        <button class="btn btn-primary btn-block"<?= $activeStaff ? '' : ' disabled' ?>>Prepare payslips for <?= $activeStaff ?> staff on payroll</button>
      </form>
    </div>
    <div class="card">
      <h2>How it works</h2>
      <ol class="small" style="padding-left:18px;margin:0">
        <li>Set each person’s monthly salary and bank details under <a href="staff.php">Staff</a>.</li>
        <li>Prepare the month, open each draft and add allowances, overtime or deductions.</li>
        <li>Issue — the payslip is locked, gets a QR code and can be verified at <strong><?= e(preg_replace('~^https?://~', '', abs_url('verify'))) ?></strong> by banks and embassies.</li>
      </ol>
    </div>
  </div>
</div>
<?php admin_footer();
