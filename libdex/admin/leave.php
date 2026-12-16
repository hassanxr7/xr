<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if (post('action') === 'delete' && is_admin()) {
        q('DELETE FROM leave_records WHERE id = ?', [(int) post('id')]);
        audit('leave.delete', post('id'));
        flash('Leave record removed.');
    }
    redirect('admin/leave.php');
}
$today = date('Y-m-d');
$year = get('year', date('Y'));
$list = rows("SELECT lr.*, l.ref FROM leave_records lr LEFT JOIN letters l ON l.id = lr.letter_id WHERE substr(lr.start_date,1,4) = ? OR substr(lr.end_date,1,4) = ? ORDER BY lr.start_date DESC", [$year, $year]);
admin_header('Leave register', 'leave');
?>
<div class="card">
  <div class="card-head">
    <h2>Leave in <?= e($year) ?></h2>
    <div class="form-actions" style="margin:0">
      <a class="btn btn-sm" href="?year=<?= (int) $year - 1 ?>">← <?= (int) $year - 1 ?></a>
      <a class="btn btn-sm" href="?year=<?= (int) $year + 1 ?>"><?= (int) $year + 1 ?> →</a>
      <a class="btn btn-sm btn-accent" href="letter.php?type=leave_approval"><?= icon('leave', 15) ?> New leave approval</a>
    </div>
  </div>
  <p class="muted small">Every leave approval or leave notice letter is added here automatically.</p>
  <?php if (!$list): ?><p class="empty">No leave recorded for <?= e($year) ?>.</p><?php else: ?>
  <div class="table-wrap"><table class="t"><tr><th>Officer</th><th>Leave</th><th>From</th><th>To</th><th class="right">Days</th><th>Acting</th><th>Letter</th><th>Now</th><th></th></tr>
    <?php foreach ($list as $r): $now = $r['start_date'] <= $today && $r['end_date'] >= $today; ?><tr>
      <td class="strong"><?= e($r['person_name']) ?><br><small class="muted"><?= e($r['position']) ?></small></td>
      <td><?= e($r['leave_type']) ?></td><td class="nowrap"><?= e(fmt_date($r['start_date'], 'j M Y')) ?></td><td class="nowrap"><?= e(fmt_date($r['end_date'], 'j M Y')) ?></td>
      <td class="right"><?= (int) $r['days'] ?></td><td><?= e($r['acting_name']) ?></td>
      <td><?= $r['ref'] ? '<a href="letter.php?id=' . (int) $r['letter_id'] . '">' . e($r['ref']) . '</a>' : '—' ?></td>
      <td><?= $now ? status_badge('on_leave', 'On leave') : ($r['start_date'] > $today ? status_badge('booked', 'Upcoming') : status_badge('closed', 'Done')) ?></td>
      <td class="actions"><?php if (is_admin()): ?><form method="post"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $r['id'] ?>"><button class="btn btn-sm btn-ghost" name="action" value="delete" data-confirm="Remove this leave record?">×</button></form><?php endif; ?></td>
    </tr><?php endforeach; ?></table></div>
  <?php endif; ?>
</div>
<?php admin_footer();
