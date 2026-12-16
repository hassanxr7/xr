<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
$u = require_login();

$id = (int) get('id', '0');
$inv = $id ? row('SELECT * FROM invoices WHERE id = ?', [$id]) : null;
if ($id && !$inv) {
    redirect('admin/invoices.php');
}
$kinds = ['invoice' => 'Invoice', 'proforma' => 'Proforma invoice', 'quotation' => 'Quotation'];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if (post('action') === 'delete' && $inv && is_admin()) {
        q('DELETE FROM invoices WHERE id = ?', [$inv['id']]);
        audit('invoice.delete', $inv['number']);
        flash('Deleted.');
        redirect('admin/invoices.php');
    }
    if (post('action') === 'email' && $inv) {
        $to = trim(post('to'));
        if ($inv['status'] === 'draft') {
            flash('This is still a draft. Set the status to “Issued” and save before sending it.', 'bad');
        } elseif (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            flash('Enter a valid email address.', 'bad');
        } else {
            $link = invoice_share_url($inv);
            $label = $kinds[$inv['kind']];
            $body = trim(post('message')) . "\n\n" . $label . ' ' . $inv['number'] . ': ' . money($inv['total'], $inv['currency']) . "\nView, print or save it as PDF: " . $link;
            if (($sig = trim((string) setting('mail_signature'))) !== '') {
                $body .= "\n\n" . $sig;
            }
            [$ok, $err] = send_mail($to, $label . ' ' . $inv['number'] . ' from ' . entity($inv['entity'])['name'], $body, ['button' => ['View ' . strtolower($label) . ' ' . $inv['number'], $link], 'bcc' => post('bcc_me') ? ($u['email'] ?? '') : '']);
            if ($ok) {
                q('UPDATE invoices SET sent_at = ? WHERE id = ?', [now(), $inv['id']]);
            }
            audit('invoice.email', $inv['number'] . ' → ' . $to . ($ok ? '' : ' — failed: ' . $err));
            flash($ok ? $label . ' sent to ' . $to . '.' : 'Not sent: ' . $err, $ok ? 'ok' : 'bad');
        }
        redirect('admin/invoice.php?id=' . $inv['id']);
    }
    if (post('action') === 'revoke_link' && $inv) {
        q('UPDATE invoices SET share_token = NULL WHERE id = ?', [$inv['id']]);
        audit('invoice.revoke_link', $inv['number']);
        flash('The old link no longer works. Sending the invoice again creates a new link.');
        redirect('admin/invoice.php?id=' . $inv['id']);
    }
    $items = [];
    $desc = $_POST['desc'] ?? [];
    $qty = $_POST['qty'] ?? [];
    $price = $_POST['price'] ?? [];
    foreach ((array) $desc as $i => $d) {
        $d = trim((string) $d);
        if ($d === '') {
            continue;
        }
        $items[] = ['description' => $d, 'qty' => (float) ($qty[$i] ?? 1), 'price' => (float) ($price[$i] ?? 0)];
    }
    $subtotal = array_sum(array_map(fn ($it) => round($it['qty'] * $it['price'], 2), $items));
    $rate = max(0, (float) post('tax_rate', '0'));
    $tax = round($subtotal * $rate / 100, 2);
    $total = $subtotal + $tax;
    $paid = max(0, (float) post('paid', '0'));
    $kind = isset($kinds[post('kind')]) ? post('kind') : 'invoice';
    $status = post('status');
    if ($kind === 'invoice' && $status !== 'draft' && $status !== 'cancelled') {
        $status = $paid <= 0 ? 'unpaid' : ($paid + 0.005 >= $total ? 'paid' : 'partial');
    }
    if (!in_array($status, ['draft', 'unpaid', 'partial', 'paid', 'cancelled'], true)) {
        $status = 'draft';
    }
    $clientId = (int) post('client_id') ?: null;
    if (!$clientId && post('new_client') !== '') {
        $clientId = insert('clients', ['name' => post('new_client'), 'created_at' => now()]);
    }
    $entityKey = isset(entities()[post('entity')]) ? post('entity') : 'libdex';
    $data = [
        'kind' => $kind, 'entity' => $entityKey, 'client_id' => $clientId,
        'shipment_id' => (int) post('shipment_id') ?: null,
        'issue_date' => post('issue_date') ?: date('Y-m-d'), 'due_date' => post('due_date') ?: null,
        'currency' => in_array(post('currency'), currencies(), true) ? post('currency') : 'USD',
        'items' => json_encode($items, JSON_UNESCAPED_UNICODE), 'tax_rate' => $rate,
        'subtotal' => $subtotal, 'tax' => $tax, 'total' => $total, 'paid' => $paid, 'status' => $status,
        'notes' => post('notes'), 'signer_name' => post('signer_name'), 'signer_title' => post('signer_title'),
        'updated_at' => now(),
    ];
    if ($inv) {
        update('invoices', $data, (int) $inv['id']);
        audit('invoice.update', $inv['number']);
        flash('Saved.');
    } else {
        $prefix = ['invoice' => 'INV', 'proforma' => 'PRO', 'quotation' => 'QUO'][$kind];
        $n = next_counter('doc:' . $entityKey . ':' . $prefix . ':' . date('Y'));
        $data['number'] = entity_prefix($entityKey) . '-' . $prefix . '-' . date('Y') . '-' . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        $id = insert('invoices', $data + ['created_by' => $u['id'], 'created_at' => now()]);
        audit('invoice.create', $data['number']);
        flash($kinds[$kind] . ' ' . $data['number'] . ' created.');
    }
    redirect('admin/invoice.php?id=' . $id);
}

$prefShip = (int) get('shipment', '0');
$ship = $prefShip ? row('SELECT * FROM shipments WHERE id = ?', [$prefShip]) : null;
$inv = $inv ?: [
    'kind' => isset($kinds[get('kind')]) ? get('kind') : 'invoice', 'entity' => $ship['entity'] ?? 'libdex', 'client_id' => $ship['client_id'] ?? null,
    'shipment_id' => $ship['id'] ?? null, 'issue_date' => date('Y-m-d'), 'due_date' => date('Y-m-d', strtotime('+14 days')),
    'currency' => 'USD', 'items' => json_encode($ship ? [['description' => 'Freight & logistics — ' . $ship['tracking_no'] . ' (' . $ship['origin'] . ' → ' . $ship['destination'] . ')', 'qty' => 1, 'price' => 0]] : [['description' => '', 'qty' => 1, 'price' => 0]]),
    'tax_rate' => 0, 'paid' => 0, 'status' => 'unpaid', 'notes' => setting('invoice_notes', "Payment by bank transfer. Please quote the invoice number as the payment reference."), 'signer_name' => '', 'signer_title' => '',
];
$items = json_decode($inv['items'], true) ?: [];
$clients = rows('SELECT id, name, company FROM clients ORDER BY name');
$ships = rows('SELECT id, tracking_no, origin, destination FROM shipments ORDER BY id DESC LIMIT 200');
admin_header($id ? ($kinds[$inv['kind']] . ' ' . $inv['number']) : 'New ' . strtolower($kinds[$inv['kind']]), 'invoices');
$line = fn ($it) => '<tr><td><input name="desc[]" value="' . e($it['description'] ?? '') . '" placeholder="Description"></td><td><input name="qty[]" type="number" step="0.01" value="' . e((string) ($it['qty'] ?? 1)) . '"></td><td><input name="price[]" type="number" step="0.01" value="' . e((string) ($it['price'] ?? 0)) . '"></td><td class="right amt">0.00</td><td><button type="button" class="btn btn-sm btn-ghost del-line">×</button></td></tr>';
?>
<form method="post" class="card">
  <?= csrf_field() ?>
  <div class="form-grid g3">
    <?= f_select('kind', 'Document', $kinds, $inv['kind']) ?>
    <?= f_select('entity', 'Issued by', entity_options(), $inv['entity']) ?>
    <?= f_select('currency', 'Currency', currencies(), $inv['currency']) ?>
    <label class="fld"><span>Client</span><select name="client_id"><option value="">— new client below —</option><?php foreach ($clients as $c): ?><option value="<?= (int) $c['id'] ?>"<?= (int) $inv['client_id'] === (int) $c['id'] ? ' selected' : '' ?>><?= e($c['name'] . ($c['company'] ? ' — ' . $c['company'] : '')) ?></option><?php endforeach; ?></select></label>
    <?= f_text('new_client', '…or new client name', '') ?>
    <label class="fld"><span>Shipment (optional)</span><select name="shipment_id"><option value="">—</option><?php foreach ($ships as $s): ?><option value="<?= (int) $s['id'] ?>"<?= (int) $inv['shipment_id'] === (int) $s['id'] ? ' selected' : '' ?>><?= e($s['tracking_no'] . ' · ' . $s['origin'] . ' → ' . $s['destination']) ?></option><?php endforeach; ?></select></label>
    <?= f_text('issue_date', 'Date', $inv['issue_date'], ['type' => 'date']) ?>
    <?= f_text('due_date', $inv['kind'] === 'quotation' ? 'Valid until' : 'Due date', (string) $inv['due_date'], ['type' => 'date']) ?>
    <?= f_select('status', 'Status', ['draft' => 'Draft', 'unpaid' => 'Issued (status from payments)', 'cancelled' => 'Cancelled'], in_array($inv['status'], ['draft', 'cancelled'], true) ? $inv['status'] : 'unpaid') ?>
  </div>
  <div class="table-wrap"><table class="t" style="min-width:640px">
    <thead><tr><th style="width:55%">Description</th><th>Qty</th><th>Unit price</th><th class="right">Amount</th><th></th></tr></thead>
    <tbody id="lines"><?php foreach ($items as $it) { echo $line($it); } ?></tbody>
  </table></div>
  <template id="line-tpl"><?= $line(['qty' => 1, 'price' => 0]) ?></template>
  <p><button type="button" class="btn btn-sm" id="add-line">+ Add line</button></p>
  <div class="grid g2">
    <div>
      <?= f_area('notes', 'Notes / bank details / terms', $inv['notes'], ['rows' => 4]) ?>
      <div class="form-grid">
        <label class="fld"><span>Signed by — name</span><input name="signer_name" list="signers" value="<?= e($inv['signer_name']) ?>"></label>
        <?= f_position('signer_title', 'Position', $inv['signer_title']) ?>
      </div>
      <?= signer_suggestions() ?>
    </div>
    <div class="card" style="background:#fafcff">
      <table class="t">
        <tr><td>Subtotal</td><td class="right" id="sub">0.00</td></tr>
        <tr><td>Tax / VAT % <input name="tax_rate" type="number" step="0.01" min="0" value="<?= e((string) $inv['tax_rate']) ?>" style="width:80px;margin-left:8px;padding:4px 6px;border:1px solid #cdd7e6;border-radius:6px"></td><td class="right" id="tax">0.00</td></tr>
        <tr><td class="strong">Total</td><td class="right strong" id="tot">0.00</td></tr>
        <tr><td>Amount paid</td><td class="right"><input name="paid" type="number" step="0.01" min="0" value="<?= e((string) $inv['paid']) ?>" style="width:130px;padding:4px 6px;border:1px solid #cdd7e6;border-radius:6px;text-align:right"></td></tr>
      </table>
    </div>
  </div>
  <div class="form-actions">
    <button class="btn btn-accent">Save</button>
    <?php if ($id): ?><a class="btn" href="invoice-print.php?id=<?= $id ?>" target="_blank">Print / PDF</a>
      <?php if (is_admin()): ?><button class="btn btn-danger" name="action" value="delete" data-confirm="Delete this document?">Delete</button><?php endif; ?>
    <?php endif; ?>
    <a class="btn" href="invoices.php">Back</a>
  </div>
</form>
<?php if ($id):
    $cl = $inv['client_id'] ? row('SELECT name, email FROM clients WHERE id = ?', [$inv['client_id']]) : null; ?>
<div class="card send-card">
  <h2><?= icon('mail', 18) ?> Email to the client</h2>
  <?php if ($inv['sent_at']): ?><p class="small"><?= status_badge('issued', 'Sent') ?> last sent <?= e(fmt_date($inv['sent_at'], 'j M Y, H:i')) ?></p><?php endif; ?>
  <form method="post">
    <?= csrf_field() ?>
    <div class="form-grid">
      <?= f_text('to', 'To', $cl['email'] ?? '', ['type' => 'email', 'required' => true]) ?>
      <label class="check" style="align-self:end"><input type="checkbox" name="bcc_me" value="1"> Send me a copy</label>
    </div>
    <?= f_area('message', 'Message', 'Dear ' . ($cl['name'] ?? 'customer') . ",\n\nPlease find your " . strtolower($kinds[$inv['kind']]) . ' ' . $inv['number'] . ' from ' . entity($inv['entity'])['name'] . ($inv['kind'] === 'invoice' && $inv['due_date'] ? ', due on ' . fmt_date($inv['due_date']) : '') . ".\n\nThank you for your business.", ['rows' => 5]) ?>
    <p class="muted small">The email has a secure link to the document — the client opens it in the browser and can print it or save it as PDF. No attachment, no login needed. <?= $inv['status'] === 'draft' ? '<strong>Drafts cannot be sent.</strong>' : '' ?></p>
    <div class="form-actions">
      <button class="btn btn-primary" name="action" value="email" <?= $inv['status'] === 'draft' ? 'disabled' : '' ?>><?= icon('mail', 16) ?> Send by email</button>
      <?php if ($inv['share_token']): $link = abs_url('doc/invoice/' . $inv['share_token']); ?>
        <button type="button" class="btn" data-copy="<?= e($link) ?>">Copy secure link</button>
        <a class="btn btn-ghost" href="<?= e($link) ?>" target="_blank">Open link</a>
        <button class="btn btn-ghost" name="action" value="revoke_link" data-confirm="Turn off the current link? Anyone who has it can no longer open the document.">Turn off link</button>
      <?php endif; ?>
    </div>
  </form>
</div>
<?php endif; ?>
<style>#lines input{width:100%;padding:7px 9px;border:1px solid #cdd7e6;border-radius:8px;font:inherit}</style>
<?php admin_footer();
