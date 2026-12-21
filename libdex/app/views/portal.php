<?php
/** Libdex — customer portal pages (/portal) and the public invoice link (/doc/invoice/{token}). */
declare(strict_types=1);

function portal_head(string $title, string $path): void
{
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: private, no-store');
    page_header([
        'title' => $title . ' | Libdex customer portal',
        'description' => 'Libdex customer portal: follow your shipments, documents and invoices.',
        'path' => $path,
        'noindex' => true,
        'body_class' => 'portal',
    ]);
}

/** Routes everything under /portal. $rest is the path after "portal/". */
function portal_route(string $rest): void
{
    if (preg_match('~^login/([a-f0-9]{48})$~', $rest, $m)) {
        if (portal_consume($m[1])) {
            redirect('portal');
        }
        portal_login_page('', 'This sign-in link has expired or was already used. Enter your email to get a new one.');
        return;
    }
    if ($rest === 'logout') {
        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            csrf_check();
            start_session();
            unset($_SESSION['client_id']);
            session_regenerate_id(true);
        }
        redirect('portal');
    }
    $c = portal_client();
    if (!$c) {
        if ($rest !== '') {
            redirect('portal');
        }
        portal_login_page();
        return;
    }
    if ($rest === '') {
        portal_dashboard($c);
    } elseif (preg_match('~^shipment/(\d+)$~', $rest, $m) && ($s = row('SELECT * FROM shipments WHERE id = ? AND client_id = ?', [(int) $m[1], $c['id']]))) {
        portal_shipment($c, $s);
    } elseif (preg_match('~^invoice/(\d+)$~', $rest, $m) && ($i = invoice_full("i.id = ? AND i.client_id = ? AND i.status <> 'draft'", [(int) $m[1], $c['id']]))) {
        header('X-Robots-Tag: noindex, nofollow');
        render_invoice($i, ['public' => true, 'back' => portal_url()]);
    } elseif (preg_match('~^doc/(\d+)$~', $rest, $m) && ($d = row('SELECT d.* FROM shipment_docs d JOIN shipments s ON s.id = d.shipment_id WHERE d.id = ? AND d.visible = 1 AND s.client_id = ?', [(int) $m[1], $c['id']]))) {
        send_doc_file($d, get('dl') === '1');
    } else {
        page_404();
    }
}

function portal_login_page(string $notice = '', string $warn = ''): void
{
    $sent = false;
    $err = '';
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        csrf_check();
        $email = trim(post('email'));
        if (post('website') !== '') {
            $sent = true; // honeypot: pretend it worked
        } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $err = 'Enter a valid email address.';
        } elseif (!throttle('portal', 5, 900)) {
            $err = 'Too many requests. Please wait 15 minutes and try again.';
        } else {
            $c = row('SELECT * FROM clients WHERE email = ? COLLATE NOCASE AND portal = 1 ORDER BY id LIMIT 1', [$email]);
            if ($c) {
                [$ok, $e] = portal_send_link($c);
                if (!$ok) {
                    error_log('Portal link not sent: ' . $e);
                }
            }
            $sent = true; // same answer whether or not the address has an account
        }
    }
    portal_head('Sign in', 'portal');
    page_hero('Customer portal', 'Your shipments, documents and invoices', 'Sign in with the email address your Libdex account manager has on file. We email you a secure link — no password to remember.', ['Customer portal' => 'portal']);
    ?>
<section class="section">
  <div class="wrap with-aside">
    <div>
      <?php if ($sent): ?>
        <div class="card success-card"><?= icon('mail', 40) ?><h2>Check your email</h2><p>If <strong><?= e(post('email')) ?></strong> has a customer portal account, a sign-in link is on its way. The link works once and is valid for 30 minutes.</p><p class="muted small">Nothing arrived after a few minutes? Check the spam folder, or <a href="<?= e(url('contact')) ?>">contact us</a>.</p></div>
      <?php else: ?>
        <form class="form card" method="post" action="<?= e(portal_url()) ?>" novalidate>
          <?= csrf_field() ?>
          <div class="hp" aria-hidden="true"><label>Leave empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
          <?php if ($warn): ?><div class="notice warn"><?= e($warn) ?></div><?php endif; ?>
          <?php if ($err): ?><div class="notice bad"><?= e($err) ?></div><?php endif; ?>
          <h2>Sign in</h2>
          <label>Email address<input type="email" name="email" required maxlength="160" autocomplete="email" value="<?= e(post('email')) ?>"></label>
          <button class="btn btn-accent btn-lg" type="submit">Email me a sign-in link <?= icon('arrow', 18) ?></button>
        </form>
      <?php endif; ?>
    </div>
    <aside class="aside">
      <div class="card"><h3>What you can do</h3>
        <ul class="ticks">
          <li><?= icon('check', 18) ?> <span>Follow every shipment with its full status history</span></li>
          <li><?= icon('check', 18) ?> <span>Download documents: bill of lading, packing list, customs entries, delivery notes</span></li>
          <li><?= icon('check', 18) ?> <span>View and print your invoices and quotations</span></li>
          <li><?= icon('check', 18) ?> <span>Get email updates when the status changes</span></li>
        </ul>
      </div>
      <div class="card"><h3>No account yet?</h3><p>The portal is for Libdex customers. Ask your account manager to open it for you, or <a href="<?= e(url('quote')) ?>">request a quote</a>.</p><p class="muted small">Only need one shipment? <a href="<?= e(url('track')) ?>">Track it by number</a>.</p></div>
    </aside>
  </div>
</section>
<?php
    page_footer();
}

function portal_bar(array $c, array $crumbs = []): void
{
    ?>
<div class="portal-bar">
  <div class="wrap pb-in">
    <nav class="pb-crumbs" aria-label="Portal"><a href="<?= e(portal_url()) ?>"><?= icon('box', 16) ?> My account</a><?php foreach ($crumbs as $label => $href): ?> <span>›</span> <a href="<?= e($href) ?>"><?= e($label) ?></a><?php endforeach; ?></nav>
    <div class="pb-user"><span><?= e($c['company'] ?: $c['name']) ?></span>
      <form method="post" action="<?= e(portal_url('logout')) ?>"><?= csrf_field() ?><button class="btn btn-sm btn-outline" type="submit">Sign out</button></form>
    </div>
  </div>
</div>
<?php
}

function invoice_status_label(string $s): string
{
    return ['unpaid' => 'Unpaid', 'partial' => 'Part paid', 'paid' => 'Paid', 'cancelled' => 'Cancelled', 'draft' => 'Draft'][$s] ?? ucfirst($s);
}

function portal_dashboard(array $c): void
{
    $ships = rows('SELECT * FROM shipments WHERE client_id = ? ORDER BY CASE WHEN status IN (\'delivered\',\'cancelled\') THEN 1 ELSE 0 END, created_at DESC', [$c['id']]);
    $invs = rows("SELECT * FROM invoices WHERE client_id = ? AND status <> 'draft' ORDER BY issue_date DESC, id DESC", [$c['id']]);
    $docs = rows('SELECT d.*, s.tracking_no FROM shipment_docs d JOIN shipments s ON s.id = d.shipment_id WHERE s.client_id = ? AND d.visible = 1 ORDER BY d.created_at DESC LIMIT 8', [$c['id']]);
    $active = count(array_filter($ships, fn ($s) => !in_array($s['status'], ['delivered', 'cancelled'], true)));
    $balance = [];
    foreach ($invs as $i) {
        if ($i['kind'] === 'invoice' && in_array($i['status'], ['unpaid', 'partial'], true)) {
            $balance[$i['currency']] = ($balance[$i['currency']] ?? 0) + max(0, $i['total'] - $i['paid']);
        }
    }
    portal_head('My account', 'portal');
    portal_bar($c);
    ?>
<section class="section portal-main">
  <div class="wrap">
    <h1 class="portal-h1">Welcome, <?= e($c['name']) ?></h1>
    <div class="pkpis">
      <div class="card"><span class="muted">Active shipments</span><strong><?= $active ?></strong></div>
      <div class="card"><span class="muted">All shipments</span><strong><?= count($ships) ?></strong></div>
      <div class="card"><span class="muted">Balance due</span><strong><?= $balance ? e(implode(' · ', array_map(fn ($cur, $v) => money($v, $cur), array_keys($balance), $balance))) : '—' ?></strong></div>
      <div class="card"><span class="muted">Documents</span><strong><?= (int) val('SELECT COUNT(*) FROM shipment_docs d JOIN shipments s ON s.id = d.shipment_id WHERE s.client_id = ? AND d.visible = 1', [$c['id']]) ?></strong></div>
    </div>

    <h2>Shipments</h2>
    <?php if (!$ships): ?><p class="muted">No shipments yet.</p><?php else: ?>
    <div class="ptable-wrap"><table class="ptable">
      <thead><tr><th>Tracking no.</th><th>Route</th><th>Mode</th><th>Status</th><th>ETA</th></tr></thead>
      <tbody><?php foreach ($ships as $s): ?>
        <tr><td><a class="strong" href="<?= e(portal_url('shipment/' . $s['id'])) ?>"><?= e($s['tracking_no']) ?></a></td>
          <td><?= e(($s['origin'] ?: '—') . ' → ' . ($s['destination'] ?: '—')) ?></td>
          <td><?= e(shipment_modes()[$s['mode']] ?? $s['mode']) ?></td>
          <td><span class="status-pill s-<?= e($s['status']) ?>"><?= e(shipment_statuses()[$s['status']] ?? $s['status']) ?></span></td>
          <td><?= $s['status'] === 'delivered' ? 'Delivered' : e($s['eta'] ? fmt_date($s['eta'], 'j M Y') : '—') ?></td></tr>
      <?php endforeach; ?></tbody>
    </table></div>
    <?php endif; ?>

    <div class="grid-2 portal-cols">
      <div>
        <h2>Invoices &amp; quotations</h2>
        <?php if (!$invs): ?><p class="muted">No invoices yet.</p><?php else: ?>
        <div class="ptable-wrap"><table class="ptable">
          <thead><tr><th>Number</th><th>Date</th><th class="num">Total</th><th>Status</th></tr></thead>
          <tbody><?php foreach ($invs as $i): ?>
            <tr><td><a class="strong" href="<?= e(portal_url('invoice/' . $i['id'])) ?>" target="_blank" rel="noopener"><?= e($i['number']) ?></a><br><small class="muted"><?= e(['invoice' => 'Invoice', 'proforma' => 'Proforma', 'quotation' => 'Quotation'][$i['kind']] ?? '') ?></small></td>
              <td><?= e(fmt_date($i['issue_date'], 'j M Y')) ?></td>
              <td class="num"><?= e(money($i['total'], $i['currency'])) ?></td>
              <td><?= $i['kind'] === 'invoice' ? '<span class="ipill i-' . e($i['status']) . '">' . e(invoice_status_label($i['status'])) . '</span>' : '<span class="muted small">' . e($i['status'] === 'cancelled' ? 'Cancelled' : 'Issued') . '</span>' ?></td></tr>
          <?php endforeach; ?></tbody>
        </table></div>
        <?php endif; ?>
      </div>
      <div>
        <h2>Latest documents</h2>
        <?php if (!$docs): ?><p class="muted">Documents for your shipments appear here when our team uploads them.</p><?php else: ?>
        <ul class="doc-list"><?php foreach ($docs as $d): ?>
          <li><a href="<?= e(portal_url('doc/' . $d['id'])) ?>" target="_blank" rel="noopener"><?= icon('doc', 18) ?> <span><strong><?= e($d['name']) ?></strong><small class="muted"><?= e($d['tracking_no']) ?> · <?= e(strtoupper(pathinfo($d['path'], PATHINFO_EXTENSION))) ?> · <?= e(fmt_bytes((int) $d['bytes'])) ?></small></span></a></li>
        <?php endforeach; ?></ul>
        <?php endif; ?>
        <div class="card help-card"><h3>Need something?</h3><p>Reply to any of our emails, or <a href="<?= e(url('contact')) ?>">send us a message</a>. For a new shipment, <a href="<?= e(url('quote')) ?>">request a quote</a>.</p></div>
      </div>
    </div>
  </div>
</section>
<?php
    page_footer();
}

function portal_shipment(array $c, array $s): void
{
    $events = rows('SELECT * FROM shipment_events WHERE shipment_id = ? AND is_public = 1 ORDER BY happened_at DESC, id DESC', [$s['id']]);
    $docs = rows('SELECT * FROM shipment_docs WHERE shipment_id = ? AND visible = 1 ORDER BY created_at DESC', [$s['id']]);
    $invs = rows("SELECT * FROM invoices WHERE shipment_id = ? AND client_id = ? AND status <> 'draft' ORDER BY issue_date DESC", [$s['id'], $c['id']]);
    $pct = status_progress($s['status']);
    portal_head('Shipment ' . $s['tracking_no'], 'portal');
    portal_bar($c, [$s['tracking_no'] => portal_url('shipment/' . $s['id'])]);
    ?>
<section class="section portal-main">
  <div class="wrap with-aside">
    <div class="card track-result">
      <div class="tr-head">
        <div><span class="muted">Tracking number</span><h1 class="h2"><?= e($s['tracking_no']) ?></h1></div>
        <span class="status-pill s-<?= e($s['status']) ?>"><?= e(shipment_statuses()[$s['status']] ?? $s['status']) ?></span>
      </div>
      <div class="tr-route">
        <div><span class="muted">From</span><strong><?= e($s['origin'] ?: '—') ?></strong></div>
        <div class="tr-arrow"><?= icon($s['mode'] === 'air' ? 'plane' : ($s['mode'] === 'road' ? 'truck' : 'ship'), 26) ?></div>
        <div><span class="muted">To</span><strong><?= e($s['destination'] ?: '—') ?></strong></div>
      </div>
      <div class="progress" role="progressbar" aria-valuenow="<?= $pct ?>" aria-valuemin="0" aria-valuemax="100"><span style="width:<?= $pct ?>%"></span></div>
      <dl class="tr-facts">
        <div><dt>Service</dt><dd><?= e(shipment_directions()[$s['direction']] ?? '') ?> · <?= e(shipment_modes()[$s['mode']] ?? '') ?></dd></div>
        <?php if ($s['cargo']): ?><div><dt>Cargo</dt><dd><?= e($s['cargo']) ?></dd></div><?php endif; ?>
        <?php if ($s['eta'] && $s['status'] !== 'delivered'): ?><div><dt>Estimated arrival</dt><dd><?= e(fmt_date($s['eta'])) ?></dd></div><?php endif; ?>
        <?php if ($s['delivered_at']): ?><div><dt>Delivered</dt><dd><?= e(fmt_date($s['delivered_at'], 'j F Y, H:i')) ?></dd></div><?php endif; ?>
        <?php if ($s['packages']): ?><div><dt>Packages</dt><dd><?= (int) $s['packages'] ?></dd></div><?php endif; ?>
        <?php if ($s['weight_kg']): ?><div><dt>Weight</dt><dd><?= e(number_format((float) $s['weight_kg'])) ?> kg</dd></div><?php endif; ?>
        <?php if ($s['container_no']): ?><div><dt>Container</dt><dd><?= e($s['container_no']) ?></dd></div><?php endif; ?>
        <?php if ($s['bl_awb']): ?><div><dt>B/L / AWB</dt><dd><?= e($s['bl_awb']) ?></dd></div><?php endif; ?>
        <div><dt>Handled by</dt><dd><?= e(entity($s['entity'])['name']) ?></dd></div>
      </dl>
      <h2 class="h3">Shipment history</h2>
      <?php if (!$events): ?><p class="muted">No updates yet.</p><?php endif; ?>
      <ol class="timeline">
        <?php foreach ($events as $i => $ev): ?>
          <li class="<?= $i === 0 ? 'now' : '' ?>">
            <time><?= e(fmt_date($ev['happened_at'], 'j M Y · H:i')) ?></time>
            <strong><?= e(shipment_statuses()[$ev['status']] ?? $ev['status']) ?></strong>
            <?php if ($ev['location']): ?><span><?= icon('pin', 14) ?> <?= e($ev['location']) ?></span><?php endif; ?>
            <?php if ($ev['note']): ?><p><?= e($ev['note']) ?></p><?php endif; ?>
          </li>
        <?php endforeach; ?>
      </ol>
    </div>
    <aside class="aside">
      <div class="card"><h3>Documents</h3>
        <?php if (!$docs): ?><p class="muted small">No documents yet.</p><?php else: ?>
        <ul class="doc-list"><?php foreach ($docs as $d): ?>
          <li><a href="<?= e(portal_url('doc/' . $d['id'])) ?>" target="_blank" rel="noopener"><?= icon('doc', 18) ?> <span><strong><?= e($d['name']) ?></strong><small class="muted"><?= e(strtoupper(pathinfo($d['path'], PATHINFO_EXTENSION))) ?> · <?= e(fmt_bytes((int) $d['bytes'])) ?> · <?= e(fmt_date($d['created_at'], 'j M Y')) ?></small></span></a>
            <a class="dl" href="<?= e(portal_url('doc/' . $d['id'])) ?>?dl=1" aria-label="Download <?= e($d['name']) ?>">↓</a></li>
        <?php endforeach; ?></ul>
        <?php endif; ?>
      </div>
      <?php if ($invs): ?><div class="card"><h3>Invoices</h3>
        <ul class="doc-list"><?php foreach ($invs as $i): ?>
          <li><a href="<?= e(portal_url('invoice/' . $i['id'])) ?>" target="_blank" rel="noopener"><span><strong><?= e($i['number']) ?></strong><small class="muted"><?= e(money($i['total'], $i['currency'])) ?><?= $i['kind'] === 'invoice' ? ' · ' . e(invoice_status_label($i['status'])) : '' ?></small></span></a></li>
        <?php endforeach; ?></ul></div><?php endif; ?>
      <?php if ($s['vehicle']): ?><div class="card"><p class="small"><?= icon('gps', 16) ?> This cargo is on a GPS-tracked vehicle (iTrackzen).</p></div><?php endif; ?>
      <p><a class="btn btn-outline" href="<?= e(portal_url()) ?>">← All shipments</a></p>
    </aside>
  </div>
</section>
<?php
    page_footer();
}

/** /doc/invoice/{token}: the invoice link emailed to a client. */
function public_invoice(string $token): void
{
    $i = preg_match('~^[a-f0-9]{40}$~', $token) ? invoice_full("i.share_token = ? AND i.status <> 'draft'", [$token]) : null;
    if (!$i) {
        page_404();
        return;
    }
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: private, no-store');
    render_invoice($i, ['public' => true, 'back' => url('')]);
}

/** /doc/payslip/{token}: the payslip link emailed to an employee. */
function public_payslip(string $token): void
{
    $p = preg_match('~^[a-f0-9]{40}$~', $token) ? row("SELECT * FROM payslips WHERE share_token = ? AND status IN ('issued','revoked')", [$token]) : null;
    if (!$p) {
        page_404();
        return;
    }
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: private, no-store');
    render_payslip($p, ['public' => true, 'back' => url('')]);
}
