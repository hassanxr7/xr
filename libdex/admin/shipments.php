<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$status = get('status');
$qtext = get('q');
$entity = get('entity');
$where = [];
$args = [];
if ($status === 'open') {
    $where[] = "s.status NOT IN ('delivered','cancelled')";
} elseif ($status !== '' && isset(shipment_statuses()[$status])) {
    $where[] = 's.status = ?';
    $args[] = $status;
}
if ($entity !== '' && isset(entities()[$entity])) {
    $where[] = 's.entity = ?';
    $args[] = $entity;
}
if ($qtext !== '') {
    $where[] = '(s.tracking_no LIKE ? OR s.origin LIKE ? OR s.destination LIKE ? OR s.cargo LIKE ? OR s.container_no LIKE ? OR s.bl_awb LIKE ? OR c.name LIKE ? OR c.company LIKE ?)';
    array_push($args, ...array_fill(0, 8, '%' . $qtext . '%'));
}
$sqlWhere = $where ? 'WHERE ' . implode(' AND ', $where) : '';
if (get('export') === 'csv') {
    $all = rows("SELECT s.*, c.name AS client, c.company FROM shipments s LEFT JOIN clients c ON c.id = s.client_id $sqlWhere ORDER BY s.id DESC", $args);
    csv_download('libdex-shipments-' . date('Y-m-d') . '.csv', ['Tracking no.', 'Company', 'Client', 'Direction', 'Mode', 'From', 'To', 'Cargo', 'Packages', 'Weight kg', 'Container', 'B/L / AWB', 'Truck', 'Value', 'Currency', 'Status', 'ETA', 'Delivered', 'Created'],
        array_map(fn ($r) => [$r['tracking_no'], entity($r['entity'])['name'], trim($r['client'] . ($r['company'] ? ' (' . $r['company'] . ')' : '')), shipment_directions()[$r['direction']] ?? $r['direction'], shipment_modes()[$r['mode']] ?? $r['mode'], $r['origin'], $r['destination'], $r['cargo'], $r['packages'], $r['weight_kg'], $r['container_no'], $r['bl_awb'], $r['vehicle'], $r['value'], $r['currency'], shipment_statuses()[$r['status']] ?? $r['status'], $r['eta'], $r['delivered_at'], $r['created_at']], $all));
}
$total = (int) val("SELECT COUNT(*) FROM shipments s LEFT JOIN clients c ON c.id = s.client_id $sqlWhere", $args);
$page = max(1, (int) get('p', '1'));
$per = 30;
$list = rows("SELECT s.*, c.name AS client, c.company FROM shipments s LEFT JOIN clients c ON c.id = s.client_id $sqlWhere ORDER BY s.updated_at DESC LIMIT $per OFFSET " . (($page - 1) * $per), $args);

admin_header('Shipments', 'shipments');
?>
<div class="card">
  <form class="filters" method="get">
    <?= f_text('q', 'Search', $qtext, ['placeholder' => 'Tracking no., client, place, container…']) ?>
    <?= f_select('status', 'Status', ['open' => 'All open'] + shipment_statuses(), $status, ['empty' => 'All']) ?>
    <?= f_select('entity', 'Company', entity_options(), $entity, ['empty' => 'All companies']) ?>
    <button class="btn btn-primary">Filter</button>
    <a class="btn btn-ghost" href="?<?= e(http_build_query(['q' => $qtext, 'status' => $status, 'entity' => $entity, 'export' => 'csv'])) ?>"><?= icon('doc', 15) ?> Export CSV</a>
    <a class="btn btn-accent" href="shipment.php" style="margin-left:auto"><?= icon('ship', 16) ?> New shipment</a>
  </form>
  <?php if (!$list): ?><p class="empty">No shipments found.</p><?php else: ?>
  <div class="table-wrap"><table class="t">
    <tr><th>Tracking no.</th><th>Client</th><th>Type</th><th>From → To</th><th>Cargo</th><th>Status</th><th>ETA</th><th>Company</th></tr>
    <?php foreach ($list as $s): ?>
    <tr>
      <td><a class="strong" href="shipment.php?id=<?= (int) $s['id'] ?>"><?= e($s['tracking_no']) ?></a></td>
      <td><?= e($s['client'] ?? '—') ?><?= $s['company'] ? '<br><small class="muted">' . e($s['company']) . '</small>' : '' ?></td>
      <td class="nowrap"><?= e(shipment_directions()[$s['direction']] ?? '') ?><br><small class="muted"><?= e(shipment_modes()[$s['mode']] ?? '') ?></small></td>
      <td><?= e($s['origin']) ?> → <?= e($s['destination']) ?></td>
      <td><?= e(mb_strimwidth($s['cargo'], 0, 60, '…')) ?></td>
      <td><?= status_badge($s['status'], shipment_statuses()[$s['status']] ?? null) ?></td>
      <td class="nowrap"><?= e(fmt_date($s['eta'], 'j M Y')) ?></td>
      <td><small><?= e(entity($s['entity'])['short']) ?></small></td>
    </tr>
    <?php endforeach; ?>
  </table></div>
  <?= pager($total, $per, $page, array_filter(['q' => $qtext, 'status' => $status, 'entity' => $entity])) ?>
  <?php endif; ?>
</div>
<?php admin_footer();
