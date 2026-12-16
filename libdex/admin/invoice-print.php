<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$i = row('SELECT i.*, c.name AS cname, c.company AS ccompany, c.address AS caddress, c.phone AS cphone, c.email AS cemail, c.tax_id AS ctax, c.country AS ccountry, s.tracking_no
  FROM invoices i LEFT JOIN clients c ON c.id = i.client_id LEFT JOIN shipments s ON s.id = i.shipment_id WHERE i.id = ?', [(int) get('id', '0')]);
if (!$i) {
    redirect('admin/invoices.php');
}
$en = entity($i['entity']);
$items = json_decode($i['items'], true) ?: [];
$title = ['invoice' => 'INVOICE', 'proforma' => 'PROFORMA INVOICE', 'quotation' => 'QUOTATION'][$i['kind']] ?? 'INVOICE';
doc_open($i['number'], ['letterhead' => get('lh') !== '0', 'guides' => get('guides') === '1', 'back' => url('admin/invoice.php?id=' . $i['id']), 'keep' => ['id' => $i['id']]]);
if ($i['status'] === 'draft' || $i['status'] === 'cancelled') {
    echo '<div class="draft-mark"><span>' . ($i['status'] === 'draft' ? 'DRAFT' : 'CANCELLED') . '</span></div>';
}
doc_letterhead($en);
?>
  <div class="inv-top">
    <div class="bill">
      <p class="inv-title"><?= e($title) ?></p>
      <br><b>Bill to</b>
      <?= e($i['cname'] ?? '') ?><?= $i['ccompany'] ? '<br>' . e($i['ccompany']) : '' ?><?= $i['caddress'] ? '<br>' . nl2br(e($i['caddress'])) : '' ?><?= $i['ccountry'] ? '<br>' . e($i['ccountry']) : '' ?>
      <?= $i['cphone'] ? '<br>' . e($i['cphone']) : '' ?><?= $i['cemail'] ? '<br>' . e($i['cemail']) : '' ?><?= $i['ctax'] ? '<br>Tax PIN/TIN: ' . e($i['ctax']) : '' ?>
    </div>
    <table class="inv-meta">
      <tr><td>Number</td><td><strong><?= e($i['number']) ?></strong></td></tr>
      <tr><td>Date</td><td><?= e(fmt_date($i['issue_date'], 'j F Y')) ?></td></tr>
      <?php if ($i['due_date']): ?><tr><td><?= $i['kind'] === 'quotation' ? 'Valid until' : 'Due date' ?></td><td><?= e(fmt_date($i['due_date'], 'j F Y')) ?></td></tr><?php endif; ?>
      <?php if ($i['tracking_no']): ?><tr><td>Shipment</td><td><?= e($i['tracking_no']) ?></td></tr><?php endif; ?>
      <tr><td>Currency</td><td><?= e($i['currency']) ?></td></tr>
    </table>
  </div>
  <table class="items">
    <tr><th style="width:40px">#</th><th>Description</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr>
    <?php foreach ($items as $n => $it): ?>
      <tr><td><?= $n + 1 ?></td><td><?= e($it['description']) ?></td><td class="num"><?= e(rtrim(rtrim(number_format((float) $it['qty'], 2), '0'), '.')) ?></td><td class="num"><?= number_format((float) $it['price'], 2) ?></td><td class="num"><?= number_format($it['qty'] * $it['price'], 2) ?></td></tr>
    <?php endforeach; ?>
  </table>
  <table class="totals">
    <tr><td>Subtotal</td><td><?= number_format((float) $i['subtotal'], 2) ?></td></tr>
    <?php if ((float) $i['tax_rate'] > 0): ?><tr><td>Tax / VAT (<?= e(rtrim(rtrim((string) $i['tax_rate'], '0'), '.')) ?>%)</td><td><?= number_format((float) $i['tax'], 2) ?></td></tr><?php endif; ?>
    <tr class="grand"><td>Total <?= e($i['currency']) ?></td><td><?= number_format((float) $i['total'], 2) ?></td></tr>
    <?php if ($i['kind'] === 'invoice' && (float) $i['paid'] > 0): ?>
      <tr><td>Paid</td><td><?= number_format((float) $i['paid'], 2) ?></td></tr>
      <tr><td><strong>Balance due</strong></td><td><strong><?= number_format(max(0, $i['total'] - $i['paid']), 2) ?></strong></td></tr>
    <?php endif; ?>
  </table>
  <?php if ($i['notes']): ?><div class="inv-notes"><?= e($i['notes']) ?></div><?php endif; ?>
  <?php if ($i['signer_name']): ?><div class="sigs" style="margin-top:20px"><?= doc_signature($i['signer_name'], $i['signer_title'], $en['name']) ?></div><?php endif; ?>
<?php
doc_footer($en);
doc_close();
