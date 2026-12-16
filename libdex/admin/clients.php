<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$id = (int) get('id', '0');
$c = $id ? row('SELECT * FROM clients WHERE id = ?', [$id]) : null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if (post('action') === 'delete' && $c && is_admin()) {
        q('DELETE FROM clients WHERE id = ?', [$c['id']]);
        audit('client.delete', $c['name']);
        flash('Client deleted.');
        redirect('admin/clients.php');
    }
    if (post('action') === 'invite' && $c) {
        if (!filter_var($c['email'], FILTER_VALIDATE_EMAIL)) {
            flash('Add a valid email address for this client first.', 'bad');
        } else {
            q('UPDATE clients SET portal = 1 WHERE id = ?', [$c['id']]);
            [$ok, $err] = portal_send_link(['portal' => 1] + $c, true);
            audit('client.portal_invite', $c['name'] . ' <' . $c['email'] . '>' . ($ok ? '' : ' — failed: ' . $err));
            flash($ok ? 'Portal access is on. A sign-in link was emailed to ' . $c['email'] . ' (valid 3 days).' : 'Portal access is on, but the email failed: ' . $err, $ok ? 'ok' : 'bad');
        }
        redirect('admin/clients.php?id=' . $c['id']);
    }
    $data = ['name' => post('name'), 'company' => post('company'), 'email' => post('email'), 'phone' => post('phone'), 'country' => post('country'), 'address' => post('address'), 'tax_id' => post('tax_id'), 'notes' => post('notes'), 'portal' => post('portal') === '1' ? 1 : 0];
    if ($data['name'] === '') {
        flash('Enter the client name.', 'bad');
    } elseif ($c) {
        update('clients', $data, (int) $c['id']);
        audit('client.update', $data['name']);
        flash('Client saved.');
        if ((int) $c['portal'] !== $data['portal']) {
            audit($data['portal'] ? 'client.portal_on' : 'client.portal_off', $data['name']);
        }
    } else {
        $id = insert('clients', $data + ['created_at' => now()]);
        audit('client.create', $data['name']);
        flash('Client added.');
    }
    redirect('admin/clients.php' . ($id ? '?id=' . $id : ''));
}
$qtext = get('q');
$list = rows("SELECT c.*, (SELECT COUNT(*) FROM shipments s WHERE s.client_id = c.id) AS ships, (SELECT COALESCE(SUM(total - paid),0) FROM invoices i WHERE i.client_id = c.id AND i.kind = 'invoice' AND i.status IN ('unpaid','partial')) AS due
  FROM clients c WHERE (? = '' OR c.name LIKE ? OR c.company LIKE ? OR c.phone LIKE ? OR c.email LIKE ?) ORDER BY c.name LIMIT 500", [$qtext, "%$qtext%", "%$qtext%", "%$qtext%", "%$qtext%"]);
if (get('export') === 'csv') {
    csv_download('libdex-clients-' . date('Y-m-d') . '.csv', ['Name', 'Company', 'Email', 'Phone', 'Country', 'Address', 'Tax ID', 'Shipments', 'Owes', 'Notes'],
        array_map(fn ($r) => [$r['name'], $r['company'], $r['email'], $r['phone'], $r['country'], $r['address'], $r['tax_id'], $r['ships'], $r['due'], $r['notes']], $list));
}
$c = $c ?: ['name' => '', 'company' => '', 'email' => '', 'phone' => '', 'country' => '', 'address' => '', 'tax_id' => '', 'notes' => '', 'portal' => 0, 'portal_last_login' => null];
admin_header('Clients', 'clients');
?>
<div class="grid g-main">
  <div class="card">
    <form class="filters" method="get"><?= f_text('q', 'Search', $qtext, ['placeholder' => 'Name, company, phone, email']) ?><button class="btn btn-primary">Search</button><a class="btn btn-ghost" href="?<?= e(http_build_query(['q' => $qtext, 'export' => 'csv'])) ?>">Export CSV</a><a class="btn" href="clients.php" style="margin-left:auto">+ New client</a></form>
    <?php if (!$list): ?><p class="empty">No clients yet.</p><?php else: ?>
    <div class="table-wrap"><table class="t"><tr><th>Client</th><th>Contact</th><th>Country</th><th class="right">Shipments</th><th class="right">Owes</th></tr>
      <?php foreach ($list as $r): ?><tr>
        <td><a class="strong" href="?id=<?= (int) $r['id'] ?>"><?= e($r['name']) ?></a><?= $r['portal'] ? ' <span class="st st-active" title="Customer portal access">Portal</span>' : '' ?><?= $r['company'] ? '<br><small class="muted">' . e($r['company']) . '</small>' : '' ?></td>
        <td><?= e($r['phone']) ?><br><small><?= e($r['email']) ?></small></td><td><?= e($r['country']) ?></td>
        <td class="right"><a href="shipments.php?q=<?= e(rawurlencode($r['name'])) ?>"><?= (int) $r['ships'] ?></a></td>
        <td class="right"><?= (float) $r['due'] > 0 ? '<strong>' . number_format((float) $r['due'], 2) . '</strong>' : '—' ?></td>
      </tr><?php endforeach; ?></table></div>
    <?php endif; ?>
  </div>
  <div class="card">
    <h2><?= $id ? 'Edit client' : 'New client' ?></h2>
    <form method="post"><?= csrf_field() ?>
      <?= f_text('name', 'Contact name', $c['name'], ['required' => true]) ?>
      <?= f_text('company', 'Company', $c['company']) ?>
      <?= f_text('phone', 'Phone', $c['phone']) ?>
      <?= f_text('email', 'Email', $c['email'], ['type' => 'email']) ?>
      <?= f_text('country', 'Country', $c['country']) ?>
      <?= f_area('address', 'Address', $c['address'], ['rows' => 2]) ?>
      <?= f_text('tax_id', 'Tax PIN / TIN', $c['tax_id']) ?>
      <?= f_area('notes', 'Notes', $c['notes'], ['rows' => 2]) ?>
      <label class="check"><input type="checkbox" name="portal" value="1" <?= $c['portal'] ? 'checked' : '' ?>> Customer portal access</label>
      <div class="form-actions"><button class="btn btn-accent">Save</button>
      <?php if ($id && is_admin()): ?><button class="btn btn-danger" name="action" value="delete" data-confirm="Delete this client? Shipments and invoices stay.">Delete</button><?php endif; ?></div>
    </form>
    <?php if ($id): ?>
    <div class="portal-box">
      <h3><?= icon('box', 18) ?> Customer portal</h3>
      <p class="muted small">The client signs in at <strong><?= e(preg_replace('~^https?://~', '', abs_url('portal'))) ?></strong> with a one-time link sent to their email — no password. They see their shipments, the documents you mark as visible, and their invoices.</p>
      <p class="small"><?= $c['portal'] ? status_badge('active', 'Access on') : status_badge('draft', 'No access') ?>
        <?= $c['portal_last_login'] ? ' · Last sign-in ' . e(fmt_date($c['portal_last_login'], 'j M Y, H:i')) : ($c['portal'] ? ' · Never signed in' : '') ?></p>
      <form method="post"><?= csrf_field() ?><button class="btn btn-primary" name="action" value="invite" <?= $c['email'] ? '' : 'disabled title="Add an email address first"' ?>><?= icon('mail', 16) ?> <?= $c['portal'] ? 'Email a new sign-in link' : 'Give access &amp; email an invite' ?></button></form>
    </div>
    <?php endif; ?>
  </div>
</div>
<?php admin_footer();
