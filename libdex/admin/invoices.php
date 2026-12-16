<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$status = get('status');
$kind = get('kind');
$where = [];
$args = [];
if ($status === 'open') {
    $where[] = "i.status IN ('unpaid','partial')";
} elseif (in_array($status, ['draft', 'unpaid', 'partial', 'paid', 'cancelled'], true)) {
    $where[] = 'i.status = ?';
    $args[] = $status;
}
if (in_array($kind, ['invoice', 'proforma', 'quotation'], true)) {
    $where[] = 'i.kind = ?';
    $args[] = $kind;
}
$w = $where ? 'WHERE ' . implode(' AND ', $where) : '';
$list = rows("SELECT i.*, c.name AS client, c.company FROM invoices i LEFT JOIN clients c ON c.id = i.client_id $w ORDER BY i.id DESC LIMIT 300", $args);
if (get('export') === 'csv') {
    csv_download('libdex-invoices-' . date('Y-m-d') . '.csv', ['Number', 'Type', 'Company', 'Client', 'Issue date', 'Due date', 'Currency', 'Subtotal', 'Tax', 'Total', 'Paid', 'Balance', 'Status'],
        array_map(fn ($r) => [$r['number'], ucfirst($r['kind']), entity($r['entity'])['name'], trim($r['client'] . ($r['company'] ? ' (' . $r['company'] . ')' : '')), $r['issue_date'], $r['due_date'], $r['currency'], $r['subtotal'], $r['tax'], $r['total'], $r['paid'], (float) $r['total'] - (float) $r['paid'], $r['status']], $list));
}
$sum = rows("SELECT currency, SUM(total) AS billed, SUM(paid) AS paid, SUM(CASE WHEN status IN ('unpaid','partial') THEN total - paid ELSE 0 END) AS due FROM invoices WHERE kind = 'invoice' AND status <> 'cancelled' AND substr(issue_date,1,4) = ? GROUP BY currency", [date('Y')]);
admin_header('Invoices & quotations', 'invoices');
?>
<?php if ($sum): ?><div class="kpis"><?php foreach ($sum as $s): ?>
  <div class="kpi"><span class="lbl"><?= icon('chart', 16) ?> <?= e(date('Y')) ?> billed (<?= e($s['currency']) ?>)</span><strong><?= number_format((float) $s['billed'], 2) ?></strong><small>paid <?= number_format((float) $s['paid'], 2) ?> · due <?= number_format((float) $s['due'], 2) ?></small></div>
<?php endforeach; ?></div><?php endif; ?>
<div class="card">
  <form class="filters" method="get">
    <?= f_select('kind', 'Document', ['invoice' => 'Invoices', 'proforma' => 'Proforma invoices', 'quotation' => 'Quotations'], $kind, ['empty' => 'All']) ?>
    <?= f_select('status', 'Status', ['open' => 'Unpaid & partly paid', 'draft' => 'Draft', 'unpaid' => 'Unpaid', 'partial' => 'Partly paid', 'paid' => 'Paid', 'cancelled' => 'Cancelled'], $status, ['empty' => 'All']) ?>
    <button class="btn btn-primary">Filter</button>
    <a class="btn btn-ghost" href="?<?= e(http_build_query(['kind' => $kind, 'status' => $status, 'export' => 'csv'])) ?>">Export CSV</a>
    <a class="btn btn-accent" style="margin-left:auto" href="invoice.php">+ New invoice</a>
    <a class="btn" href="invoice.php?kind=quotation">+ New quotation</a>
  </form>
  <?php if (!$list): ?><p class="empty">Nothing here yet.</p><?php else: ?>
  <div class="table-wrap"><table class="t"><tr><th>Number</th><th>Date</th><th>Client</th><th class="right">Total</th><th class="right">Paid</th><th>Status</th><th></th></tr>
  <?php foreach ($list as $i): ?><tr>
    <td><a class="strong" href="invoice.php?id=<?= (int) $i['id'] ?>"><?= e($i['number']) ?></a><br><small class="muted"><?= e(ucfirst($i['kind'])) ?> · <?= e(entity($i['entity'])['short']) ?></small></td>
    <td class="nowrap"><?= e(fmt_date($i['issue_date'], 'j M Y')) ?></td>
    <td><?= e($i['client'] ?? '—') ?><?= $i['company'] ? '<br><small class="muted">' . e($i['company']) . '</small>' : '' ?></td>
    <td class="right nowrap"><?= e(money($i['total'], $i['currency'])) ?></td>
    <td class="right nowrap"><?= $i['kind'] === 'invoice' ? e(number_format((float) $i['paid'], 2)) : '—' ?></td>
    <td><?= status_badge($i['status']) ?></td>
    <td class="actions"><a class="btn btn-sm" href="invoice-print.php?id=<?= (int) $i['id'] ?>" target="_blank">Print</a></td>
  </tr><?php endforeach; ?></table></div>
  <?php endif; ?>
</div>
<?php admin_footer();
