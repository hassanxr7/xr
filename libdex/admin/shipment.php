<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
$u = require_login();

$id = (int) get('id', '0');
$s = $id ? row('SELECT * FROM shipments WHERE id = ?', [$id]) : null;
if ($id && !$s) {
    redirect('admin/shipments.php');
}
if ($s && get('doc') !== '' && ($d = row('SELECT * FROM shipment_docs WHERE id = ? AND shipment_id = ?', [(int) get('doc'), $s['id']]))) {
    send_doc_file($d, get('dl') === '1');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $action = post('action', 'save');
    if ($action === 'delete' && $s && is_admin()) {
        foreach (rows('SELECT path FROM shipment_docs WHERE shipment_id = ?', [$s['id']]) as $d) {
            @unlink(docs_dir() . '/' . basename($d['path']));
        }
        q('DELETE FROM shipment_docs WHERE shipment_id = ?', [$s['id']]);
        q('DELETE FROM shipments WHERE id = ?', [$s['id']]);
        audit('shipment.delete', $s['tracking_no']);
        flash('Shipment ' . $s['tracking_no'] . ' deleted.');
        redirect('admin/shipments.php');
    }
    if ($action === 'event' && $s) {
        $st = post('ev_status');
        if (isset(shipment_statuses()[$st])) {
            $at = post('ev_at') ? date('Y-m-d H:i:s', strtotime(post('ev_at'))) : now();
            $event = ['shipment_id' => $s['id'], 'status' => $st, 'location' => post('ev_location'), 'note' => post('ev_note'), 'is_public' => post('ev_public') ? 1 : 0, 'happened_at' => $at, 'created_by' => $u['name']];
            insert('shipment_events', $event);
            $upd = ['status' => $st, 'updated_at' => now()];
            if ($st === 'delivered') {
                $upd['delivered_at'] = $at;
            }
            update('shipments', $upd, (int) $s['id']);
            audit('shipment.event', $s['tracking_no'] . ' → ' . $st);
            flash('Update added. The customer sees it on the tracking page' . (post('ev_public') ? '.' : ' (internal only — hidden).'));
            if (post('ev_public') && post('ev_notify')) {
                [$ok, $err] = notify_shipment_update(array_merge($s, $upd), $event);
                audit('shipment.notify', $s['tracking_no'] . ($ok ? '' : ' — failed: ' . $err));
                flash($ok ? 'The client was emailed about this update.' : 'The client was not emailed: ' . $err, $ok ? 'ok' : 'bad');
            }
        }
        redirect('admin/shipment.php?id=' . $s['id']);
    }
    if ($action === 'doc_upload' && $s) {
        [$ok, $err] = save_shipment_doc($_FILES['doc'] ?? [], (int) $s['id'], post('doc_name'), post('doc_visible') === '1', $u['name']);
        if ($ok) {
            audit('shipment.doc', $s['tracking_no'] . ' + ' . (post('doc_name') ?: ($_FILES['doc']['name'] ?? '')));
            flash('Document uploaded' . (post('doc_visible') === '1' ? ' — the client sees it in the customer portal.' : ' (internal only).'));
        } else {
            flash($err, 'bad');
        }
        redirect('admin/shipment.php?id=' . $s['id'] . '#docs');
    }
    if (in_array($action, ['doc_toggle', 'doc_delete'], true) && $s && ($d = row('SELECT * FROM shipment_docs WHERE id = ? AND shipment_id = ?', [(int) post('doc_id'), $s['id']]))) {
        if ($action === 'doc_toggle') {
            q('UPDATE shipment_docs SET visible = 1 - visible WHERE id = ?', [$d['id']]);
        } else {
            @unlink(docs_dir() . '/' . basename($d['path']));
            q('DELETE FROM shipment_docs WHERE id = ?', [$d['id']]);
            audit('shipment.doc_delete', $s['tracking_no'] . ' − ' . $d['name']);
            flash('Document deleted.');
        }
        redirect('admin/shipment.php?id=' . $s['id'] . '#docs');
    }
    if ($action === 'del_event' && $s) {
        q('DELETE FROM shipment_events WHERE id = ? AND shipment_id = ?', [(int) post('event_id'), $s['id']]);
        redirect('admin/shipment.php?id=' . $s['id']);
    }
    // save
    $clientId = (int) post('client_id') ?: null;
    if (!$clientId && post('new_client') !== '') {
        $clientId = insert('clients', ['name' => post('new_client'), 'phone' => post('new_client_phone'), 'created_at' => now()]);
    }
    $data = [
        'entity' => isset(entities()[post('entity')]) ? post('entity') : 'libdex',
        'client_id' => $clientId,
        'direction' => isset(shipment_directions()[post('direction')]) ? post('direction') : 'import',
        'mode' => isset(shipment_modes()[post('mode')]) ? post('mode') : 'sea',
        'origin' => post('origin'), 'destination' => post('destination'), 'cargo' => post('cargo'),
        'packages' => post('packages') !== '' ? (int) post('packages') : null,
        'weight_kg' => post('weight_kg') !== '' ? (float) post('weight_kg') : null,
        'container_no' => strtoupper(post('container_no')), 'bl_awb' => post('bl_awb'), 'vehicle' => strtoupper(post('vehicle')),
        'value' => post('value') !== '' ? (float) post('value') : null,
        'currency' => in_array(post('currency'), currencies(), true) ? post('currency') : 'USD',
        'eta' => post('eta') ?: null, 'notes' => post('notes'), 'updated_at' => now(),
    ];
    $newStatus = isset(shipment_statuses()[post('status')]) ? post('status') : 'booked';
    if ($s) {
        if ($newStatus !== $s['status']) {
            $data['status'] = $newStatus;
            insert('shipment_events', ['shipment_id' => $s['id'], 'status' => $newStatus, 'location' => '', 'note' => '', 'is_public' => 1, 'happened_at' => now(), 'created_by' => $u['name']]);
            if ($newStatus === 'delivered') {
                $data['delivered_at'] = now();
            }
        }
        update('shipments', $data, (int) $s['id']);
        audit('shipment.update', $s['tracking_no']);
        flash('Shipment saved.');
        redirect('admin/shipment.php?id=' . $s['id']);
    }
    $data += ['tracking_no' => new_tracking_no(), 'status' => $newStatus, 'created_by' => $u['id'], 'created_at' => now()];
    $nid = insert('shipments', $data);
    insert('shipment_events', ['shipment_id' => $nid, 'status' => $newStatus, 'location' => $data['origin'], 'note' => 'Shipment booked with Libdex.', 'is_public' => 1, 'happened_at' => now(), 'created_by' => $u['name']]);
    audit('shipment.create', $data['tracking_no']);
    flash('Shipment created. Tracking number: ' . $data['tracking_no']);
    redirect('admin/shipment.php?id=' . $nid);
}

$s = $s ?: ['tracking_no' => '', 'entity' => 'libdex', 'client_id' => null, 'direction' => 'import', 'mode' => 'sea', 'origin' => '', 'destination' => '', 'cargo' => '', 'packages' => '', 'weight_kg' => '', 'container_no' => '', 'bl_awb' => '', 'vehicle' => '', 'value' => '', 'currency' => 'USD', 'status' => 'booked', 'eta' => '', 'notes' => ''];
$clients = rows('SELECT id, name, company FROM clients ORDER BY name');
$events = $id ? rows('SELECT * FROM shipment_events WHERE shipment_id = ? ORDER BY happened_at DESC, id DESC', [$id]) : [];
$docs = $id ? rows('SELECT * FROM shipment_docs WHERE shipment_id = ? ORDER BY created_at DESC', [$id]) : [];
$client = $s['client_id'] ? row('SELECT * FROM clients WHERE id = ?', [$s['client_id']]) : null;
$canMail = $client && filter_var($client['email'], FILTER_VALIDATE_EMAIL);

admin_header($id ? 'Shipment ' . $s['tracking_no'] : 'New shipment', 'shipments');
?>
<div class="grid g-main">
  <div class="card">
    <form method="post">
      <?= csrf_field() ?>
      <fieldset><legend>Shipment</legend>
        <div class="form-grid g3">
          <?= f_select('entity', 'Handled by', entity_options(), $s['entity']) ?>
          <?= f_select('direction', 'Type', shipment_directions(), $s['direction']) ?>
          <?= f_select('mode', 'Transport', shipment_modes(), $s['mode']) ?>
          <?= f_text('origin', 'From (origin)', $s['origin'], ['placeholder' => 'e.g. Guangzhou, China']) ?>
          <?= f_text('destination', 'To (destination)', $s['destination'], ['placeholder' => 'e.g. Nairobi, Kenya']) ?>
          <?= f_text('eta', 'Estimated arrival', $s['eta'], ['type' => 'date']) ?>
          <?= f_select('status', 'Status', shipment_statuses(), $s['status']) ?>
        </div>
      </fieldset>
      <fieldset><legend>Client</legend>
        <div class="form-grid">
          <label class="fld"><span>Existing client</span><select name="client_id"><option value="">— none / new —</option><?php foreach ($clients as $c): ?><option value="<?= (int) $c['id'] ?>"<?= (int) $s['client_id'] === (int) $c['id'] ? ' selected' : '' ?>><?= e($c['name'] . ($c['company'] ? ' — ' . $c['company'] : '')) ?></option><?php endforeach; ?></select></label>
          <div class="form-grid" style="gap:0 10px"><?= f_text('new_client', '…or new client name', '') ?><?= f_text('new_client_phone', 'Phone', '') ?></div>
        </div>
      </fieldset>
      <fieldset><legend>Cargo</legend>
        <div class="form-grid g3">
          <?= f_text('cargo', 'Description', $s['cargo'], ['class' => 'full', 'placeholder' => 'e.g. 1 × 40ft container, building materials']) ?>
          <?= f_text('packages', 'Packages', (string) $s['packages'], ['type' => 'number', 'min' => '0']) ?>
          <?= f_text('weight_kg', 'Weight (kg)', (string) $s['weight_kg'], ['type' => 'number', 'step' => '0.01', 'min' => '0']) ?>
          <?= f_text('container_no', 'Container no.', $s['container_no']) ?>
          <?= f_text('bl_awb', 'B/L or AWB no.', $s['bl_awb']) ?>
          <?= f_text('vehicle', 'Truck / vehicle (iTrackzen)', $s['vehicle'], ['placeholder' => 'e.g. KDA 123X']) ?>
          <div class="form-grid" style="gap:0 10px"><?= f_text('value', 'Cargo value', (string) $s['value'], ['type' => 'number', 'step' => '0.01']) ?><?= f_select('currency', 'Currency', currencies(), $s['currency']) ?></div>
          <?= f_area('notes', 'Internal notes (not shown to the client)', $s['notes'], ['class' => 'full', 'rows' => 3]) ?>
        </div>
      </fieldset>
      <div class="form-actions">
        <button class="btn btn-accent" name="action" value="save"><?= $id ? 'Save changes' : 'Create shipment' ?></button>
        <a class="btn" href="shipments.php">Back</a>
        <?php if ($id): ?>
          <a class="btn" href="<?= e(url('track?no=' . $s['tracking_no'])) ?>" target="_blank">Open public tracking page</a>
          <a class="btn" href="invoice.php?shipment=<?= $id ?>">Create invoice</a>
          <?php if (is_admin()): ?><button class="btn btn-danger" name="action" value="delete" data-confirm="Delete this shipment and its history?">Delete</button><?php endif; ?>
        <?php endif; ?>
      </div>
    </form>
  </div>

  <div>
    <?php if ($id): ?>
    <div class="card">
      <h2>Tracking number</h2>
      <p style="font-size:1.6rem;font-weight:700;color:var(--ink);letter-spacing:.04em;margin:0"><?= e($s['tracking_no']) ?></p>
      <p class="muted small">Give this number to the client. They track at <strong>libdexltd.com/track</strong><?= $client && $client['portal'] ? ', or in the <a href="clients.php?id=' . (int) $client['id'] . '">customer portal</a>' : '' ?>.</p>
      <?php if ($s['vehicle']): ?><a class="btn btn-teal btn-sm" href="https://itrackzen.net" target="_blank" rel="noopener"><?= icon('gps', 15) ?> Locate <?= e($s['vehicle']) ?> on iTrackzen</a><?php endif; ?>
    </div>
    <div class="card">
      <h2>Add a status update</h2>
      <form method="post">
        <?= csrf_field() ?><input type="hidden" name="action" value="event">
        <?= f_select('ev_status', 'Status', shipment_statuses(), $s['status']) ?>
        <?= f_text('ev_location', 'Location', '', ['placeholder' => 'e.g. Port of Mombasa']) ?>
        <?= f_text('ev_at', 'Date & time', date('Y-m-d\TH:i'), ['type' => 'datetime-local']) ?>
        <?= f_area('ev_note', 'Note', '', ['rows' => 2]) ?>
        <label class="check"><input type="checkbox" name="ev_public" value="1" checked> Show to the client on the tracking page</label>
        <label class="check"><input type="checkbox" name="ev_notify" value="1" <?= $canMail ? 'checked' : 'disabled' ?>> Email the client<?= $canMail ? ' (' . e($client['email']) . ')' : ' — <small class="muted">' . ($client ? 'add an email to the client first' : 'no client on this shipment') . '</small>' ?></label>
        <button class="btn btn-primary btn-block">Add update</button>
      </form>
    </div>
    <div class="card" id="docs">
      <h2>Documents</h2>
      <?php if ($docs): ?><ul class="doclist">
        <?php foreach ($docs as $d): ?><li>
          <a href="?id=<?= $id ?>&amp;doc=<?= (int) $d['id'] ?>" target="_blank"><?= icon('doc', 16) ?> <?= e($d['name']) ?></a>
          <small class="muted"><?= e(strtoupper(pathinfo($d['path'], PATHINFO_EXTENSION))) ?> · <?= e(fmt_bytes((int) $d['bytes'])) ?> · <?= e(fmt_date($d['created_at'], 'j M Y')) ?></small>
          <span class="doc-acts">
            <form method="post"><?= csrf_field() ?><input type="hidden" name="doc_id" value="<?= (int) $d['id'] ?>"><button class="btn btn-sm <?= $d['visible'] ? '' : 'btn-ghost' ?>" name="action" value="doc_toggle" title="Click to change"><?= $d['visible'] ? 'Client sees it' : 'Internal' ?></button>
            <button class="btn btn-sm btn-ghost" style="color:#a11" name="action" value="doc_delete" data-confirm="Delete this document?">×</button></form>
          </span>
        </li><?php endforeach; ?>
      </ul><?php else: ?><p class="muted small">No documents yet. Upload the bill of lading, packing list, commercial invoice, customs entry or delivery note.</p><?php endif; ?>
      <form method="post" enctype="multipart/form-data" class="doc-up">
        <?= csrf_field() ?><input type="hidden" name="action" value="doc_upload">
        <?= f_text('doc_name', 'Document name', '', ['placeholder' => 'e.g. Bill of lading', 'list' => 'doc-names']) ?>
        <datalist id="doc-names"><option value="Bill of lading"><option value="Air waybill"><option value="Packing list"><option value="Commercial invoice"><option value="Certificate of origin"><option value="Customs entry"><option value="Release order"><option value="Delivery note"><option value="Proof of delivery"></datalist>
        <label class="fld"><span>File (PDF, JPG or PNG, up to 10 MB)</span><input type="file" name="doc" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required></label>
        <label class="check"><input type="checkbox" name="doc_visible" value="1" checked> Client can see it in the customer portal</label>
        <button class="btn btn-primary btn-block">Upload document</button>
      </form>
    </div>
    <div class="card">
      <h2>History</h2>
      <ol class="tl">
        <?php foreach ($events as $ev): ?>
          <li><strong><?= e(shipment_statuses()[$ev['status']] ?? $ev['status']) ?></strong><?= $ev['is_public'] ? '' : ' <small class="st st-draft">internal</small>' ?><br>
            <small class="muted"><?= e(fmt_date($ev['happened_at'], 'j M Y H:i')) ?><?= $ev['location'] ? ' · ' . e($ev['location']) : '' ?> · <?= e($ev['created_by']) ?></small>
            <?php if ($ev['note']): ?><br><small><?= e($ev['note']) ?></small><?php endif; ?>
            <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="action" value="del_event"><input type="hidden" name="event_id" value="<?= (int) $ev['id'] ?>"><button class="btn btn-sm btn-ghost" style="padding:0 4px;border:0;color:#a11" data-confirm="Remove this update?">×</button></form>
          </li>
        <?php endforeach; ?>
      </ol>
    </div>
    <?php else: ?>
    <div class="card"><h2>How it works</h2><p class="muted">When you create the shipment, a tracking number (for example <strong>LDX26AB123456</strong>) is made automatically. Every status update you add appears on the public tracking page.</p></div>
    <?php endif; ?>
  </div>
</div>
<?php admin_footer();
