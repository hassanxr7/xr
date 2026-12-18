<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

if (get('seed') === '1' && !(int) val('SELECT COUNT(*) FROM staff')) {
    foreach (leaders() as $l) {
        insert('staff', ['name' => $l['name'], 'title' => '', 'position' => $l['sign'], 'department' => $l['board'] ? 'Board of Directors' : 'Management', 'entity' => 'libdex', 'created_at' => now()]);
    }
    audit('staff.seed', 'board and management');
    flash('The board and the management team were added. Set each person\'s title (Mr./Ms.) on their record.');
    redirect('admin/staff.php');
}

$id = (int) get('id', '0');
$s = $id ? row('SELECT * FROM staff WHERE id = ?', [$id]) : null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if (post('action') === 'delete' && $s && is_admin()) {
        q('DELETE FROM staff WHERE id = ?', [$s['id']]);
        audit('staff.delete', $s['name']);
        flash('Staff record deleted.');
        redirect('admin/staff.php');
    }
    $data = [
        'name' => post('name'), 'title' => in_array(post('title'), honorifics(), true) ? post('title') : '',
        'position' => post('position'), 'department' => post('department'),
        'entity' => isset(entities()[post('entity')]) ? post('entity') : 'libdex',
        'staff_no' => post('staff_no'), 'id_number' => post('id_number'), 'nationality' => post('nationality'),
        'phone' => post('phone'), 'email' => post('email'),
        'start_date' => post('start_date') ?: null, 'end_date' => post('end_date') ?: null,
        'leave_days_per_year' => max(0, (int) post('leave_days_per_year', '21')),
        'status' => in_array(post('status'), ['active', 'left'], true) ? post('status') : 'active', 'notes' => post('notes'),
        'salary' => max(0, round((float) str_replace(',', '', post('salary', '0')), 2)),
        'salary_currency' => in_array(post('salary_currency'), currencies(), true) ? post('salary_currency') : 'USD',
        'pay_method' => in_array(post('pay_method'), pay_methods(), true) ? post('pay_method') : 'Bank transfer',
        'bank_name' => post('bank_name'), 'bank_account' => post('bank_account'), 'tax_no' => post('tax_no'),
    ];
    if ($data['name'] === '' || $data['position'] === '') {
        flash('Enter the name and the position.', 'bad');
    } elseif ($s) {
        update('staff', $data, (int) $s['id']);
        audit('staff.update', $data['name']);
        flash('Saved.');
    } else {
        $id = insert('staff', $data + ['created_at' => now()]);
        audit('staff.create', $data['name']);
        flash('Staff member added.');
    }
    redirect('admin/staff.php' . ($id ? '?id=' . $id : ''));
}
$today = date('Y-m-d');
$year = date('Y');
$list = rows("SELECT st.*,
  (SELECT COUNT(*) FROM leave_records lr WHERE lr.staff_id = st.id AND lr.start_date <= ? AND lr.end_date >= ?) AS on_leave,
  (SELECT COALESCE(SUM(days),0) FROM leave_records lr WHERE lr.staff_id = st.id AND lr.leave_type = 'Annual Leave' AND substr(lr.start_date,1,4) = ?) AS used
  FROM staff st ORDER BY st.status, CASE WHEN st.position LIKE '%CEO%' OR st.position LIKE '%Chief Executive%' THEN 0 WHEN st.position LIKE '%Director%' THEN 1 ELSE 2 END, st.name", [$today, $today, $year]);
$s = $s ?: ['name' => '', 'title' => 'Mr.', 'position' => '', 'department' => '', 'entity' => 'libdex', 'staff_no' => '', 'id_number' => '', 'nationality' => '', 'phone' => '', 'email' => '', 'start_date' => '', 'end_date' => '', 'leave_days_per_year' => 21, 'status' => 'active', 'notes' => '', 'salary' => 0, 'salary_currency' => 'USD', 'pay_method' => 'Bank transfer', 'bank_name' => '', 'bank_account' => '', 'tax_no' => ''];
$letters = $id ? rows('SELECT * FROM letters WHERE staff_id = ? ORDER BY id DESC', [$id]) : [];
$slips = $id ? rows('SELECT * FROM payslips WHERE staff_id = ? ORDER BY period DESC, id DESC LIMIT 24', [$id]) : [];
admin_header('Staff', 'staff');
?>
<div class="grid g-main">
  <div>
    <div class="card">
      <div class="card-head"><h2>Staff register</h2><a class="btn btn-sm" href="staff.php">+ Add staff</a></div>
      <?php if (!$list): ?><p class="empty">No staff yet. Add the CEO, directors and employees here — letters can then be filled in with one click.</p>
      <p class="center"><a class="btn btn-sm" href="staff.php?seed=1">Add the board and management team now</a></p><?php else: ?>
      <div class="table-wrap"><table class="t"><tr><th>Name</th><th>Position</th><th>Company</th><th>Since</th><th>Annual leave <?= e($year) ?></th><th>Status</th><th></th></tr>
        <?php foreach ($list as $r): ?><tr>
          <td><a class="strong" href="?id=<?= (int) $r['id'] ?>"><?= e(trim($r['title'] . ' ' . $r['name'])) ?></a><br><small class="muted"><?= e($r['phone']) ?></small></td>
          <td><?= e($r['position']) ?><?= $r['department'] ? '<br><small class="muted">' . e($r['department']) . '</small>' : '' ?></td>
          <td><small><?= e(entity($r['entity'])['short']) ?></small></td>
          <td class="nowrap"><?= e(fmt_date($r['start_date'], 'M Y')) ?></td>
          <td><?= (int) $r['used'] ?> / <?= (int) $r['leave_days_per_year'] ?> days</td>
          <td><?= $r['status'] === 'left' ? status_badge('left', 'Left') : ($r['on_leave'] ? status_badge('on_leave', 'On leave') : status_badge('active', 'Active')) ?></td>
          <td class="actions"><a class="btn btn-sm" href="letter.php?type=leave_approval&staff=<?= (int) $r['id'] ?>">Leave letter</a></td>
        </tr><?php endforeach; ?></table></div>
      <?php endif; ?>
    </div>
    <?php if ($id): ?>
    <div class="card"><div class="card-head"><h2>Payslips for <?= e($s['name']) ?></h2><a class="btn btn-sm btn-accent" href="payslip.php?staff=<?= $id ?>"><?= icon('cash', 15) ?> New payslip</a></div>
      <?php if (!$slips): ?><p class="muted small">No payslips yet<?= (float) $s['salary'] > 0 ? '' : ' — set the monthly salary in the form, then make the first payslip' ?>.</p><?php else: ?>
      <table class="t"><?php foreach ($slips as $sl): ?><tr><td><a href="payslip.php?id=<?= (int) $sl['id'] ?>"><?= e(period_label($sl['period'])) ?></a><br><small class="muted"><?= e($sl['ref']) ?></small></td><td class="right"><?= e(money($sl['net'], $sl['currency'])) ?></td><td><?= status_badge($sl['status']) ?></td><td class="actions"><a class="btn btn-sm" href="payslip-print.php?id=<?= (int) $sl['id'] ?>" target="_blank">Print</a></td></tr><?php endforeach; ?></table>
      <?php endif; ?>
    </div>
    <?php endif; ?>
    <?php if ($letters): ?>
    <div class="card"><h2>Letters for <?= e($s['name']) ?></h2>
      <table class="t"><?php foreach ($letters as $l): ?><tr><td><a href="letter.php?id=<?= (int) $l['id'] ?>"><?= e($l['ref']) ?></a></td><td><?= e(letter_type_title($l['type'])) ?></td><td><?= e(fmt_date($l['letter_date'], 'j M Y')) ?></td><td><?= status_badge($l['status']) ?></td></tr><?php endforeach; ?></table>
    </div>
    <?php endif; ?>
  </div>
  <div class="card">
    <h2><?= $id ? 'Edit staff member' : 'Add staff member' ?></h2>
    <form method="post"><?= csrf_field() ?>
      <div class="form-grid"><?= f_select('title', 'Title', honorifics(), $s['title']) ?><?= f_select('status', 'Status', ['active' => 'Active', 'left' => 'Left the company'], $s['status']) ?></div>
      <?= f_text('name', 'Full name', $s['name'], ['required' => true]) ?>
      <?= f_position('position', 'Position / rank', $s['position'], true) ?>
      <div class="form-grid"><?= f_text('department', 'Department', $s['department']) ?><?= f_select('entity', 'Company', entity_options(), $s['entity']) ?></div>
      <div class="form-grid"><?= f_text('staff_no', 'Staff no.', $s['staff_no']) ?><?= f_text('id_number', 'Passport / ID no.', $s['id_number']) ?></div>
      <div class="form-grid"><?= f_text('phone', 'Phone', $s['phone']) ?><?= f_text('email', 'Email', $s['email'], ['type' => 'email']) ?></div>
      <div class="form-grid"><?= f_text('nationality', 'Nationality', $s['nationality']) ?><?= f_text('leave_days_per_year', 'Annual leave days', (string) $s['leave_days_per_year'], ['type' => 'number', 'min' => '0']) ?></div>
      <div class="form-grid"><?= f_text('start_date', 'Start date', (string) $s['start_date'], ['type' => 'date']) ?><?= f_text('end_date', 'End date', (string) $s['end_date'], ['type' => 'date']) ?></div>
      <fieldset><legend>Pay (used for payslips)</legend>
        <div class="form-grid"><?= f_text('salary', 'Gross monthly salary', (float) $s['salary'] > 0 ? number_format((float) $s['salary'], 2, '.', '') : '', ['type' => 'number', 'step' => '0.01', 'min' => '0']) ?><?= f_select('salary_currency', 'Currency', currencies(), $s['salary_currency']) ?></div>
        <div class="form-grid"><?= f_select('pay_method', 'Paid by', pay_methods(), $s['pay_method']) ?><?= f_text('tax_no', 'Tax no. (optional)', $s['tax_no']) ?></div>
        <div class="form-grid"><?= f_text('bank_name', 'Bank / mobile money', $s['bank_name']) ?><?= f_text('bank_account', 'Account / number', $s['bank_account']) ?></div>
      </fieldset>
      <?= f_area('notes', 'Notes', $s['notes'], ['rows' => 2]) ?>
      <div class="form-actions"><button class="btn btn-accent">Save</button>
      <?php if ($id && is_admin()): ?><button class="btn btn-danger" name="action" value="delete" data-confirm="Delete this staff record?">Delete</button><?php endif; ?></div>
    </form>
  </div>
</div>
<?php admin_footer();
