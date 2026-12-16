<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$qtext = get('q');
$type = get('type');
$status = get('status');
$where = [];
$args = [];
if ($qtext !== '') {
    $where[] = '(ref LIKE ? OR recipient_name LIKE ? OR subject LIKE ? OR signer_name LIKE ? OR verify_code LIKE ?)';
    array_push($args, ...array_fill(0, 5, "%$qtext%"));
}
if ($type !== '' && isset(letter_types()[$type])) {
    $where[] = 'type = ?';
    $args[] = $type;
}
if (in_array($status, ['draft', 'issued', 'revoked'], true)) {
    $where[] = 'status = ?';
    $args[] = $status;
}
$w = $where ? 'WHERE ' . implode(' AND ', $where) : '';
$total = (int) val("SELECT COUNT(*) FROM letters $w", $args);
$page = max(1, (int) get('p', '1'));
$list = rows("SELECT * FROM letters $w ORDER BY id DESC LIMIT 40 OFFSET " . (($page - 1) * 40), $args);
admin_header('Official letters', 'letters');
?>
<div class="card">
  <form class="filters" method="get">
    <?= f_text('q', 'Search', $qtext, ['placeholder' => 'Reference, name, subject, signer, code']) ?>
    <?= f_select('type', 'Type', array_map(fn ($t) => $t['title'], letter_types()), $type, ['empty' => 'All types']) ?>
    <?= f_select('status', 'Status', ['draft' => 'Draft', 'issued' => 'Issued', 'revoked' => 'Revoked'], $status, ['empty' => 'All']) ?>
    <button class="btn btn-primary">Filter</button>
    <a class="btn btn-accent" style="margin-left:auto" href="letter.php"><?= icon('doc', 16) ?> New letter</a>
  </form>
  <?php if (!$list): ?><p class="empty">No letters yet. <a href="letter.php">Write the first one</a> — leave approval, appointment, authorization, invitation, board resolution and more.</p><?php else: ?>
  <div class="table-wrap"><table class="t">
    <tr><th>Reference</th><th>Date</th><th>Type</th><th>Concerning / subject</th><th>Signed by</th><th>Company</th><th>Status</th><th></th></tr>
    <?php foreach ($list as $l): ?><tr>
      <td><a class="strong" href="letter.php?id=<?= (int) $l['id'] ?>"><?= e($l['ref']) ?></a><br><small class="muted"><?= e($l['verify_code']) ?></small></td>
      <td class="nowrap"><?= e(fmt_date($l['letter_date'], 'j M Y')) ?></td>
      <td><?= e(letter_type_title($l['type'])) ?></td>
      <td><?= e($l['recipient_name']) ?><br><small class="muted"><?= e(mb_strimwidth($l['subject'], 0, 70, '…')) ?></small></td>
      <td><?= e($l['signer_name']) ?><br><small class="muted"><?= e($l['signer_title']) ?></small></td>
      <td><small><?= e(entity($l['entity'])['short']) ?></small></td>
      <td><?= status_badge($l['status']) ?></td>
      <td class="actions"><a class="btn btn-sm" href="letter-print.php?id=<?= (int) $l['id'] ?>" target="_blank">Print</a></td>
    </tr><?php endforeach; ?>
  </table></div>
  <?= pager($total, 40, $page, array_filter(['q' => $qtext, 'type' => $type, 'status' => $status])) ?>
  <?php endif; ?>
</div>
<?php admin_footer();
