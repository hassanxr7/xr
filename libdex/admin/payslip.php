<?php
/** One payslip: create for a staff member, edit while draft, issue, revoke, copy to next month. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();
$u = current_user();

$id = (int) get('id', '0');
$p = $id ? row('SELECT * FROM payslips WHERE id = ?', [$id]) : null;
if ($id && !$p) {
    redirect('admin/payslips.php');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $action = post('action');

    if ($action === 'create') {
        $st = row('SELECT * FROM staff WHERE id = ?', [(int) post('staff_id')]);
        $period = preg_match('~^\d{4}-\d{2}$~', post('period')) ? post('period') : date('Y-m');
        if (!$st) {
            flash('Choose a staff member. Add new people under Staff first.', 'bad');
            redirect('admin/payslip.php?period=' . $period);
        }
        $have = val("SELECT id FROM payslips WHERE staff_id = ? AND period = ? AND status <> 'revoked'", [$st['id'], $period]);
        if ($have) {
            flash($st['name'] . ' already has a payslip for ' . period_label($period) . '.');
            redirect('admin/payslip.php?id=' . $have);
        }
        $new = payslip_draft($st, $period, post('pay_date'), (int) $u['id']);
        audit('payslip.create', $st['name'] . ' ' . $period);
        redirect('admin/payslip.php?id=' . $new);
    }

    if ($p && $p['status'] === 'draft' && in_array($action, ['save', 'issue'], true)) {
        $earn = pay_lines((array) ($_POST['earn_label'] ?? []), (array) ($_POST['earn_amount'] ?? []));
        $ded = pay_lines((array) ($_POST['ded_label'] ?? []), (array) ($_POST['ded_amount'] ?? []));
        $gross = pay_sum($earn);
        $td = pay_sum($ded);
        $entity = isset(entities()[post('entity')]) ? post('entity') : $p['entity'];
        $period = preg_match('~^\d{4}-\d{2}$~', post('period')) ? post('period') : $p['period'];
        $data = [
            'entity' => $entity, 'period' => $period, 'pay_date' => post('pay_date') ?: null,
            'currency' => in_array(post('currency'), currencies(), true) ? post('currency') : $p['currency'],
            'employee_name' => post('employee_name'), 'employee_title' => in_array(post('employee_title'), honorifics(), true) ? post('employee_title') : '',
            'employee_no' => post('employee_no'), 'position' => post('position'), 'department' => post('department'),
            'id_number' => post('id_number'), 'start_date' => post('start_date') ?: null, 'days_worked' => post('days_worked'),
            'earnings' => json_encode($earn, JSON_UNESCAPED_UNICODE), 'deductions' => json_encode($ded, JSON_UNESCAPED_UNICODE),
            'gross' => $gross, 'total_deductions' => $td, 'net' => round($gross - $td, 2),
            'pay_method' => in_array(post('pay_method'), pay_methods(), true) ? post('pay_method') : 'Bank transfer',
            'bank_name' => post('bank_name'), 'bank_account' => post('bank_account'), 'tax_no' => post('tax_no'),
            'notes' => post('notes'), 'signer_name' => post('signer_name'), 'signer_title' => post('signer_title'),
        ];
        if ($entity !== $p['entity'] || substr($period, 0, 4) !== substr($p['period'], 0, 4)) {
            $data['ref'] = payslip_ref($entity, $period);
        }
        $problems = [];
        if ($data['employee_name'] === '' || $data['position'] === '') {
            $problems[] = 'the employee name and position';
        }
        if ($action === 'issue') {
            if ($gross <= 0) {
                $problems[] = 'at least one earning';
            }
            if ($data['net'] < 0) {
                $problems[] = 'deductions that are not higher than the earnings';
            }
            if ($data['signer_name'] === '' || $data['signer_title'] === '') {
                $problems[] = 'the name and position of the person who authorizes the payslip';
            }
        }
        update('payslips', $data, (int) $p['id']);
        if ($problems) {
            flash('Saved, but please add ' . implode(', ', $problems) . ($action === 'issue' ? ' before issuing.' : '.'), 'bad');
        } elseif ($action === 'issue') {
            q("UPDATE payslips SET status = 'issued', issued_at = ? WHERE id = ?", [now(), $p['id']]);
            audit('payslip.issue', $p['ref']);
            flash('Payslip issued. It can now be printed and verified online.');
        } else {
            audit('payslip.update', $p['ref']);
            flash('Saved.');
        }
        redirect('admin/payslip.php?id=' . $p['id']);
    }
    if ($p && $action === 'email') {
        [$ok, $err] = payslip_email($p, trim(post('to')), post('note'), post('bcc_me') ? ($u['email'] ?? '') : '');
        flash($ok ? 'Payslip sent to ' . trim(post('to')) . '.' : 'Not sent: ' . $err . '.', $ok ? 'ok' : 'bad');
        redirect('admin/payslip.php?id=' . $p['id']);
    }
    if ($p && $action === 'revoke_link') {
        q('UPDATE payslips SET share_token = NULL WHERE id = ?', [$p['id']]);
        audit('payslip.revoke_link', $p['ref']);
        flash('The old link no longer works. Sending the payslip again creates a new link.');
        redirect('admin/payslip.php?id=' . $p['id']);
    }
    if ($p && $action === 'revoke' && $p['status'] === 'issued' && is_admin()) {
        q("UPDATE payslips SET status = 'revoked', revoked_at = ? WHERE id = ?", [now(), $p['id']]);
        audit('payslip.revoke', $p['ref']);
        flash('Payslip revoked. The verification page now shows it as no longer valid.');
        redirect('admin/payslip.php?id=' . $p['id']);
    }
    if ($p && $action === 'reopen' && $p['status'] === 'issued' && is_admin()) {
        q("UPDATE payslips SET status = 'draft', issued_at = NULL WHERE id = ?", [$p['id']]);
        audit('payslip.reopen', $p['ref']);
        flash('Payslip is a draft again. Issue it once corrected.');
        redirect('admin/payslip.php?id=' . $p['id']);
    }
    if ($p && $action === 'next') {
        $next = date('Y-m', strtotime($p['period'] . '-01 +1 month'));
        $st = $p['staff_id'] ? row('SELECT * FROM staff WHERE id = ?', [$p['staff_id']]) : null;
        $have = $st ? val("SELECT id FROM payslips WHERE staff_id = ? AND period = ? AND status <> 'revoked'", [$st['id'], $next]) : null;
        if ($have) {
            redirect('admin/payslip.php?id=' . $have);
        }
        if ($st) {
            $new = payslip_draft($st, $next, date('Y-m-t', strtotime($next . '-01')), (int) $u['id']);
            redirect('admin/payslip.php?id=' . $new);
        }
        flash('This payslip is not linked to a staff record.', 'bad');
        redirect('admin/payslip.php?id=' . $p['id']);
    }
    if ($p && $action === 'delete' && $p['status'] === 'draft') {
        q('DELETE FROM payslips WHERE id = ?', [$p['id']]);
        audit('payslip.delete', $p['ref']);
        flash('Draft deleted.');
        redirect('admin/payslips.php?period=' . $p['period']);
    }
}

/* ---------- new: choose the person and the month ---------- */
if (!$p) {
    $staff = rows("SELECT id, name, position, salary, salary_currency FROM staff WHERE status <> 'left' ORDER BY name");
    $period = preg_match('~^\d{4}-\d{2}$~', get('period')) ? get('period') : date('Y-m');
    admin_header('New payslip', 'payslips');
    ?>
<div class="card narrow-card">
  <h2>New payslip</h2>
  <?php if (!$staff): ?><p class="empty">No staff yet. <a href="staff.php">Add staff members</a> with their position and monthly salary first.</p><?php else: ?>
  <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="create">
    <label class="fld"><span>Staff member *</span><select name="staff_id" required><option value="">— choose —</option>
      <?php foreach ($staff as $s): ?><option value="<?= (int) $s['id'] ?>"<?= (int) get('staff') === (int) $s['id'] ? ' selected' : '' ?>><?= e($s['name'] . ' — ' . $s['position'] . ((float) $s['salary'] > 0 ? ' (' . money($s['salary'], $s['salary_currency']) . ')' : '')) ?></option><?php endforeach; ?>
    </select></label>
    <div class="form-grid">
      <?= f_text('period', 'Month', $period, ['type' => 'month', 'required' => true]) ?>
      <?= f_text('pay_date', 'Pay date', date('Y-m-t', strtotime($period . '-01')), ['type' => 'date']) ?>
    </div>
    <button class="btn btn-accent btn-block">Continue</button>
    <p class="muted small" style="margin-top:10px">The payslip starts from the person’s last payslip, or from the monthly salary on their staff record.</p>
  </form>
  <?php endif; ?>
</div>
<?php
    admin_footer();
    exit;
}

/* ---------- edit / view ---------- */
$draft = $p['status'] === 'draft';
$earn = json_decode($p['earnings'], true) ?: [];
$ded = json_decode($p['deductions'], true) ?: [];
$ytd = payslip_ytd($p['staff_id'] ? (int) $p['staff_id'] : null, $p['employee_name'], $p['period'], $p['currency']);
admin_header('Payslip', 'payslips');
$line = fn (string $k, array $l, array $presets) => '<tr><td><input name="' . $k . '_label[]" list="' . $k . '-presets" value="' . e($l['label'] ?? '') . '" placeholder="Description"></td><td><input name="' . $k . '_amount[]" type="number" step="0.01" min="0" class="right" value="' . e(isset($l['amount']) ? number_format((float) $l['amount'], 2, '.', '') : '') . '"></td><td><button type="button" class="btn btn-sm btn-ghost del-pay">×</button></td></tr>';
?>
<div class="card-head" style="margin-bottom:12px">
  <h2 style="margin:0"><?= e($p['employee_name']) ?> — <?= e(period_label($p['period'])) ?> <?= status_badge($p['status']) ?></h2>
  <div class="actions">
    <a class="btn btn-accent" href="payslip-print.php?id=<?= (int) $p['id'] ?>" target="_blank"><?= icon('doc', 16) ?> Print / PDF</a>
    <a class="btn" href="payslips.php?period=<?= e($p['period']) ?>">Back</a>
  </div>
</div>
<?php if ($draft): ?>
<form method="post" class="paysheet" id="paysheet">
  <?= csrf_field() ?>
  <div class="grid g-main">
    <div>
      <div class="card">
        <h2>Earnings and deductions</h2>
        <div class="pay-stack">
          <div>
            <table class="t pay-lines" data-kind="earn"><thead><tr><th>Earnings</th><th class="right" style="width:130px">Amount</th><th></th></tr></thead>
              <tbody><?php foreach ($earn ?: [['label' => 'Basic salary']] as $l) { echo $line('earn', $l, earning_presets()); } ?></tbody>
              <tfoot><tr><td class="strong">Gross earnings</td><td class="right strong" data-total="earn">0.00</td><td></td></tr></tfoot></table>
            <template id="earn-tpl"><?= $line('earn', [], []) ?></template>
            <button type="button" class="btn btn-sm add-pay" data-kind="earn">+ Add earning</button>
          </div>
          <div>
            <table class="t pay-lines" data-kind="ded"><thead><tr><th>Deductions</th><th class="right" style="width:130px">Amount</th><th></th></tr></thead>
              <tbody><?php foreach ($ded as $l) { echo $line('ded', $l, deduction_presets()); } ?></tbody>
              <tfoot><tr><td class="strong">Total deductions</td><td class="right strong" data-total="ded">0.00</td><td></td></tr></tfoot></table>
            <template id="ded-tpl"><?= $line('ded', [], []) ?></template>
            <button type="button" class="btn btn-sm add-pay" data-kind="ded">+ Add deduction</button>
          </div>
        </div>
        <datalist id="earn-presets"><?php foreach (earning_presets() as $x): ?><option value="<?= e($x) ?>"><?php endforeach; ?></datalist>
        <datalist id="ded-presets"><?php foreach (deduction_presets() as $x): ?><option value="<?= e($x) ?>"><?php endforeach; ?></datalist>
        <div class="net-box"><span>Net pay</span><strong><span data-cur><?= e($p['currency']) ?></span> <span data-total="net">0.00</span></strong></div>
        <p class="muted small">Lines with no amount are left off the payslip. Type a description or pick one from the list.</p>
      </div>
      <div class="card">
        <h2>Employee</h2>
        <div class="form-grid g3">
          <?= f_select('employee_title', 'Title', honorifics(), $p['employee_title']) ?>
          <?= f_text('employee_name', 'Full name', $p['employee_name'], ['required' => true]) ?>
          <?= f_text('employee_no', 'Employee no.', $p['employee_no']) ?>
          <?= f_text('position', 'Position', $p['position'], ['required' => true]) ?>
          <?= f_text('department', 'Department', $p['department']) ?>
          <?= f_text('id_number', 'Passport / ID no.', $p['id_number']) ?>
          <?= f_text('start_date', 'Date of joining', (string) $p['start_date'], ['type' => 'date']) ?>
          <?= f_text('tax_no', 'Tax no. (optional)', $p['tax_no']) ?>
          <?= f_text('days_worked', 'Days worked (optional)', $p['days_worked'], ['placeholder' => 'e.g. 22 / 22']) ?>
        </div>
        <p class="muted small">Copied from the staff record. Changes here apply to this payslip only.</p>
      </div>
    </div>
    <div>
      <div class="card">
        <h2>Payslip</h2>
        <?= f_select('entity', 'Company (letterhead)', entity_options(), $p['entity']) ?>
        <div class="form-grid">
          <?= f_text('period', 'Month', $p['period'], ['type' => 'month', 'required' => true]) ?>
          <?= f_text('pay_date', 'Pay date', (string) $p['pay_date'], ['type' => 'date']) ?>
        </div>
        <?= f_select('currency', 'Currency', currencies(), $p['currency']) ?>
        <?= f_select('pay_method', 'Payment method', pay_methods(), $p['pay_method']) ?>
        <div class="form-grid">
          <?= f_text('bank_name', 'Bank / provider', $p['bank_name']) ?>
          <?= f_text('bank_account', 'Account / number', $p['bank_account'], ['help' => 'Only the last 4 digits are printed.']) ?>
        </div>
        <?= f_area('notes', 'Note on the payslip (optional)', $p['notes'], ['rows' => 2]) ?>
        <label class="fld"><span>Authorized by — name</span><input name="signer_name" list="signers" value="<?= e($p['signer_name']) ?>" data-signer="<?= e(json_encode(array_column(array_map(fn ($l) => ['n' => $l['name'], 't' => $l['sign']], leaders()), 't', 'n'))) ?>" data-title-field="signer_title"></label>
        <?= f_position('signer_title', 'Position', $p['signer_title']) ?>
        <?= signer_suggestions() ?>
        <div class="form-actions" style="flex-direction:column;align-items:stretch">
          <button class="btn btn-primary" name="action" value="save">Save draft</button>
          <button class="btn btn-accent" name="action" value="issue" data-confirm="Issue this payslip? It is locked and can be verified online."><?= icon('stamp', 16) ?> Save &amp; issue</button>
          <button class="btn btn-danger btn-sm" name="action" value="delete" data-confirm="Delete this draft payslip?" formnovalidate>Delete draft</button>
        </div>
        <p class="muted small">Ref. <?= e($p['ref']) ?> · code <?= e($p['verify_code']) ?></p>
      </div>
    </div>
  </div>
</form>
<?php else: ?>
<div class="grid g-main">
  <div class="card">
    <iframe class="doc-preview" src="payslip-print.php?id=<?= (int) $p['id'] ?>&embed=1" title="Payslip preview" style="width:100%;height:900px;border:1px solid #dde4ee;border-radius:10px;background:#eef2f7"></iframe>
  </div>
  <div>
    <div class="card">
      <h2>Summary</h2>
      <table class="t">
        <tr><td>Gross</td><td class="right"><?= e(money($p['gross'], $p['currency'])) ?></td></tr>
        <tr><td>Deductions</td><td class="right"><?= e(money($p['total_deductions'], $p['currency'])) ?></td></tr>
        <tr><td class="strong">Net pay</td><td class="right strong"><?= e(money($p['net'], $p['currency'])) ?></td></tr>
        <tr><td>Year to date — net (<?= (int) $ytd['months'] ?> mo.)</td><td class="right"><?= e(money($ytd['net'], $p['currency'])) ?></td></tr>
      </table>
      <p class="small">Ref. <strong><?= e($p['ref']) ?></strong> · verification code <strong><?= e($p['verify_code']) ?></strong><?= $p['issued_at'] ? '<br>Issued ' . e(fmt_date($p['issued_at'], 'j M Y, H:i')) : '' ?></p>
      <form method="post" class="form-actions" style="flex-direction:column;align-items:stretch"><?= csrf_field() ?>
        <?php if ($p['staff_id']): ?><button class="btn" name="action" value="next">Next month’s payslip →</button><?php endif; ?>
        <?php if ($p['status'] === 'issued' && is_admin()): ?>
          <button class="btn btn-sm" name="action" value="reopen" data-confirm="Make this payslip a draft again to correct it? Printed copies stay valid only after it is issued again.">Correct (back to draft)</button>
          <button class="btn btn-sm btn-danger" name="action" value="revoke" data-confirm="Revoke this payslip? The verification page will show it as no longer valid.">Revoke</button>
        <?php endif; ?>
      </form>
    </div>
    <?php if ($p['status'] === 'issued'): ?>
    <div class="card send-card">
      <h2><?= icon('mail', 18) ?> Email to the employee</h2>
      <?php if ($p['sent_at']): ?><p class="small"><?= status_badge('issued', 'Sent') ?> last sent <?= e(fmt_date($p['sent_at'], 'j M Y, H:i')) ?></p><?php endif; ?>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="email">
        <?= f_text('to', 'To', payslip_staff_email($p), ['type' => 'email', 'required' => true]) ?>
        <?= f_area('note', 'Short note (optional)', '', ['rows' => 2]) ?>
        <label class="check"><input type="checkbox" name="bcc_me" value="1"> Send me a copy</label>
        <button class="btn btn-primary btn-block" style="margin-top:8px"><?= icon('mail', 16) ?> Send payslip</button>
      </form>
      <p class="muted small">The employee gets a personal, private link to the payslip — they open it in the browser and can print it or save it as PDF. No attachment and no login.</p>
      <?php if ($p['share_token']): ?>
      <form method="post"><?= csrf_field() ?><button class="btn btn-sm btn-ghost" name="action" value="revoke_link" data-confirm="Stop the link that was emailed? Sending again creates a new link.">Stop the emailed link</button></form>
      <?php endif; ?>
    </div>
    <?php endif; ?>
  </div>
</div>
<?php endif;
admin_footer();
