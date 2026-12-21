<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$today = date('Y-m-d');
$monthStart = date('Y-m-01');
$k = [
    'active' => (int) val("SELECT COUNT(*) FROM shipments WHERE status NOT IN ('delivered','cancelled')"),
    'delivered_m' => (int) val("SELECT COUNT(*) FROM shipments WHERE status = 'delivered' AND delivered_at >= ?", [$monthStart]),
    'enq' => (int) val("SELECT COUNT(*) FROM enquiries WHERE status = 'new'"),
    'letters_m' => (int) val("SELECT COUNT(*) FROM letters WHERE created_at >= ?", [$monthStart]),
    'staff' => (int) val("SELECT COUNT(*) FROM staff WHERE status <> 'left'"),
    'on_leave' => (int) val("SELECT COUNT(*) FROM leave_records WHERE start_date <= ? AND end_date >= ?", [$today, $today]),
    'clients' => (int) val("SELECT COUNT(*) FROM clients"),
];
$owed = rows("SELECT currency, SUM(total - paid) AS due, COUNT(*) AS n FROM invoices WHERE kind = 'invoice' AND status IN ('unpaid','partial') GROUP BY currency ORDER BY due DESC");
$paidM = rows("SELECT currency, SUM(paid) AS amt FROM invoices WHERE kind = 'invoice' AND updated_at >= ? AND paid > 0 GROUP BY currency", [$monthStart]);

// Shipments booked per month, last 12 months
$months = [];
for ($i = 11; $i >= 0; $i--) {
    $months[date('Y-m', strtotime("first day of -$i month"))] = 0;
}
foreach (rows("SELECT substr(created_at,1,7) AS m, COUNT(*) AS n FROM shipments WHERE created_at >= ? GROUP BY m", [array_key_first($months) . '-01']) as $r) {
    if (isset($months[$r['m']])) {
        $months[$r['m']] = (int) $r['n'];
    }
}
$max = max(1, max($months));
$byStatus = rows("SELECT status, COUNT(*) AS n FROM shipments WHERE status NOT IN ('delivered','cancelled') GROUP BY status ORDER BY n DESC");
$recentShip = rows('SELECT s.*, c.name AS client FROM shipments s LEFT JOIN clients c ON c.id = s.client_id ORDER BY s.updated_at DESC LIMIT 8');
$recentLetters = rows('SELECT * FROM letters ORDER BY id DESC LIMIT 6');
$enqs = rows("SELECT * FROM enquiries WHERE status = 'new' ORDER BY id DESC LIMIT 5");
$leaveNow = rows('SELECT * FROM leave_records WHERE start_date <= ? AND end_date >= ? ORDER BY end_date', [$today, $today]);
$leaveSoon = rows('SELECT * FROM leave_records WHERE start_date > ? AND start_date <= ? ORDER BY start_date', [$today, date('Y-m-d', strtotime('+30 days'))]);
$web = [
    'unanswered' => (int) val("SELECT COUNT(*) FROM enquiries WHERE replied_at IS NULL AND status <> 'closed'"),
    'partners' => (int) val("SELECT COUNT(*) FROM enquiries WHERE kind = 'partnership' AND status = 'new'"),
    'apps' => (int) val("SELECT COUNT(*) FROM enquiries WHERE kind = 'application' AND status = 'new'"),
    'posts' => (int) val("SELECT COUNT(*) FROM posts WHERE status = 'published'"),
    'reads' => (int) val('SELECT COALESCE(SUM(views),0) FROM posts'),
    'jobs' => count(open_jobs()),
    'last_post' => val("SELECT MAX(published_at) FROM posts WHERE status = 'published'"),
];
// payroll: this month, or last month while this month has nothing yet
$payPeriod = date('Y-m');
if (!val('SELECT COUNT(*) FROM payslips WHERE period = ?', [$payPeriod])) {
    $payPeriod = date('Y-m', strtotime(date('Y-m-01') . ' -1 month'));
}
$pay = [
    'draft' => (int) val("SELECT COUNT(*) FROM payslips WHERE period = ? AND status = 'draft'", [$payPeriod]),
    'issued' => (int) val("SELECT COUNT(*) FROM payslips WHERE period = ? AND status = 'issued'", [$payPeriod]),
    'unsent' => (int) val("SELECT COUNT(*) FROM payslips WHERE period = ? AND status = 'issued' AND sent_at IS NULL", [$payPeriod]),
    'payroll' => (int) val("SELECT COUNT(*) FROM staff WHERE status <> 'left' AND salary > 0"),
    'net' => rows("SELECT currency, SUM(net) AS net FROM payslips WHERE period = ? AND status = 'issued' GROUP BY currency ORDER BY net DESC", [$payPeriod]),
];
$overdueEta = (int) val("SELECT COUNT(*) FROM shipments WHERE eta < ? AND status NOT IN ('delivered','cancelled')", [$today]);

$setup = [
    'Company phone number on the website' => setting('contact_phone') !== '',
    'Registration numbers of the companies' => setting('entity_merchants_reg_no') !== '' && setting('entity_ethiopia_reg_no') !== '',
    'Office addresses' => setting('hq_address') !== '' || setting('entity_merchants_address') !== '',
    'Photos of the CEO and directors' => setting('leader_hassan_photo') !== '',
    'Google Search Console verification' => setting('google_verification') !== '',
    'At least one staff member added' => $k['staff'] > 0,
    'Company mailbox for email replies' => setting('smtp_host') !== '' && setting('smtp_user') !== '',
    'Two-step sign-in on your account (My profile)' => (int) (current_user()['totp_on'] ?? 0) === 1,
];

admin_header('Dashboard', 'index');
?>
<?php if (in_array(false, $setup, true)): ?>
<div class="card">
  <div class="card-head"><h2>Finish setting up</h2><a class="btn btn-sm" href="settings.php">Open settings</a></div>
  <ul class="checklist">
    <?php foreach ($setup as $label => $ok): ?><li><span class="<?= $ok ? 'ok' : 'no' ?>"><?= icon($ok ? 'check' : 'clock', 18) ?></span> <?= e($label) ?></li><?php endforeach; ?>
  </ul>
</div>
<?php endif; ?>

<div class="kpis">
  <a class="kpi" href="shipments.php?status=open"><span class="lbl"><?= icon('ship', 16) ?> Active shipments</span><strong><?= $k['active'] ?></strong><small><?= $overdueEta ? $overdueEta . ' past ETA' : 'none past ETA' ?></small></a>
  <a class="kpi" href="shipments.php?status=delivered"><span class="lbl"><?= icon('check', 16) ?> Delivered this month</span><strong><?= $k['delivered_m'] ?></strong><small><?= e(date('F Y')) ?></small></a>
  <a class="kpi" href="enquiries.php"><span class="lbl"><?= icon('mail', 16) ?> New enquiries</span><strong><?= $k['enq'] ?></strong><small>quotes, messages, partners, jobs</small></a>
  <a class="kpi" href="letters.php"><span class="lbl"><?= icon('doc', 16) ?> Letters this month</span><strong><?= $k['letters_m'] ?></strong><small>official documents</small></a>
  <a class="kpi" href="staff.php"><span class="lbl"><?= icon('users', 16) ?> Staff</span><strong><?= $k['staff'] ?></strong><small><?= $k['on_leave'] ?> on leave today</small></a>
  <a class="kpi" href="invoices.php?status=open"><span class="lbl"><?= icon('chart', 16) ?> Unpaid invoices</span><strong><?= $owed ? e($owed[0]['currency']) . ' ' . number_format((float) $owed[0]['due'], 0) : '0' ?></strong><small><?= $owed ? implode(' · ', array_map(fn ($o) => (int) $o['n'] . ' in ' . $o['currency'], $owed)) : 'all paid' ?></small></a>
</div>

<div class="grid g-main">
  <div>
    <div class="card">
      <div class="card-head"><h2>Shipments booked per month</h2><span class="muted small">last 12 months · total <?= array_sum($months) ?></span></div>
      <div class="bars" role="img" aria-label="Bar chart of shipments booked per month">
        <?php foreach ($months as $m => $n): ?>
          <div class="b" data-tip="<?= e(date('M Y', strtotime($m . '-01')) . ': ' . $n . ' shipment' . ($n === 1 ? '' : 's')) ?>"><i style="height:<?= round($n / $max * 100, 1) ?>%"></i></div>
        <?php endforeach; ?>
      </div>
      <div class="bar-labels"><?php foreach (array_keys($months) as $m): ?><span><?= e(date('M', strtotime($m . '-01'))) ?></span><?php endforeach; ?></div>
      <details class="small" style="margin-top:10px"><summary class="muted">Show as table</summary>
        <table class="t"><tr><th>Month</th><th class="right">Shipments</th></tr><?php foreach ($months as $m => $n): ?><tr><td><?= e(date('F Y', strtotime($m . '-01'))) ?></td><td class="right"><?= $n ?></td></tr><?php endforeach; ?></table>
      </details>
    </div>

    <div class="card">
      <div class="card-head"><h2>Latest shipment activity</h2><a class="btn btn-sm" href="shipments.php">All shipments</a></div>
      <?php if (!$recentShip): ?><p class="empty">No shipments yet. <a href="shipment.php">Create the first one</a>.</p><?php else: ?>
      <div class="table-wrap"><table class="t">
        <tr><th>Tracking</th><th>Client</th><th>Route</th><th>Status</th><th>ETA</th></tr>
        <?php foreach ($recentShip as $s): ?>
          <tr><td><a class="strong" href="shipment.php?id=<?= (int) $s['id'] ?>"><?= e($s['tracking_no']) ?></a><br><small class="muted"><?= e(shipment_directions()[$s['direction']] ?? '') ?> · <?= e(shipment_modes()[$s['mode']] ?? '') ?></small></td>
          <td><?= e($s['client'] ?? '—') ?></td><td><?= e($s['origin']) ?> → <?= e($s['destination']) ?></td>
          <td><?= status_badge($s['status'], shipment_statuses()[$s['status']] ?? null) ?></td><td class="nowrap"><?= e(fmt_date($s['eta'], 'j M')) ?></td></tr>
        <?php endforeach; ?>
      </table></div>
      <?php endif; ?>
    </div>

    <div class="card">
      <div class="card-head"><h2>Recent official letters</h2><a class="btn btn-sm btn-accent" href="letter.php">New letter</a></div>
      <?php if (!$recentLetters): ?><p class="empty">No letters yet.</p><?php else: ?>
      <table class="t"><tr><th>Reference</th><th>Type</th><th>Concerning</th><th>Status</th></tr>
        <?php foreach ($recentLetters as $l): ?><tr><td><a class="strong" href="letter.php?id=<?= (int) $l['id'] ?>"><?= e($l['ref']) ?></a></td><td><?= e(letter_type_title($l['type'])) ?></td><td><?= e($l['recipient_name']) ?></td><td><?= status_badge($l['status']) ?></td></tr><?php endforeach; ?>
      </table>
      <?php endif; ?>
    </div>
  </div>

  <div>
    <div class="card">
      <h2>Open shipments by status</h2>
      <?php if (!$byStatus): ?><p class="muted">Nothing open.</p><?php endif; ?>
      <table class="t"><?php foreach ($byStatus as $b): ?><tr><td><a href="shipments.php?status=<?= e($b['status']) ?>"><?= e(shipment_statuses()[$b['status']] ?? $b['status']) ?></a></td><td class="right strong"><?= (int) $b['n'] ?></td></tr><?php endforeach; ?></table>
    </div>
    <div class="card">
      <div class="card-head"><h2>Payroll · <?= e(period_label($payPeriod)) ?></h2><a class="btn btn-sm" href="payslips.php?period=<?= e($payPeriod) ?>">Payslips</a></div>
      <?php if (!$pay['draft'] && !$pay['issued']): ?>
        <p class="muted"><?= $pay['payroll'] ? 'No payslips yet. Open Payslips and use “Prepare a month”.' : 'Add each staff member’s monthly salary (Staff → Pay) to start payroll.' ?></p>
      <?php else: ?>
      <table class="t">
        <tr><td>Issued</td><td class="right strong"><?= $pay['issued'] ?></td></tr>
        <?php if ($pay['draft']): ?><tr><td><a href="payslips.php?period=<?= e($payPeriod) ?>">Drafts waiting to be issued</a></td><td class="right strong"><?= $pay['draft'] ?></td></tr><?php endif; ?>
        <?php if ($pay['unsent']): ?><tr><td>Issued but not emailed</td><td class="right strong"><?= $pay['unsent'] ?></td></tr><?php endif; ?>
        <?php foreach ($pay['net'] as $r): ?><tr><td>Net pay</td><td class="right strong nowrap"><?= e(money($r['net'], $r['currency'])) ?></td></tr><?php endforeach; ?>
      </table>
      <?php if ($pay['issued']): ?><p class="small" style="margin-top:8px"><a href="payroll-register.php?period=<?= e($payPeriod) ?>" target="_blank">Print the payroll register →</a></p><?php endif; ?>
      <?php endif; ?>
    </div>
    <div class="card">
      <div class="card-head"><h2>On leave today</h2><a class="btn btn-sm" href="leave.php">Register</a></div>
      <?php if (!$leaveNow): ?><p class="muted">Nobody is on leave today.</p><?php endif; ?>
      <?php foreach ($leaveNow as $l): ?><p><strong><?= e($l['person_name']) ?></strong> <small class="muted"><?= e($l['position']) ?></small><br><small><?= e($l['leave_type']) ?> until <?= e(fmt_date($l['end_date'], 'j M')) ?><?= $l['acting_name'] ? ' · acting: ' . e($l['acting_name']) : '' ?></small></p><?php endforeach; ?>
      <?php if ($leaveSoon): ?><h3 style="margin-top:14px">Starting in the next 30 days</h3><?php foreach ($leaveSoon as $l): ?><p class="small"><strong><?= e($l['person_name']) ?></strong> — <?= e(fmt_date($l['start_date'], 'j M')) ?> to <?= e(fmt_date($l['end_date'], 'j M')) ?></p><?php endforeach; endif; ?>
    </div>
    <div class="card">
      <div class="card-head"><h2>New enquiries</h2><a class="btn btn-sm" href="enquiries.php">All</a></div>
      <?php if (!$enqs): ?><p class="muted">No new enquiries.</p><?php endif; ?>
      <?php foreach ($enqs as $q): ?><p><a class="strong" href="enquiries.php?id=<?= (int) $q['id'] ?>"><?= e($q['name']) ?></a> <?= status_badge($q['kind'] === 'quote' ? 'new' : 'draft', enquiry_kinds()[$q['kind']] ?? 'Message') ?><br><small class="muted"><?= e($q['service']) ?> · <?= e(fmt_date($q['created_at'], 'j M H:i')) ?></small></p><?php endforeach; ?>
    </div>
    <div class="card">
      <div class="card-head"><h2>Website &amp; partners</h2><a class="btn btn-sm" href="seo.php">SEO centre</a></div>
      <div class="web-kpis">
        <a href="enquiries.php?status=unanswered"><strong><?= $web['unanswered'] ?></strong><small>waiting for a reply</small></a>
        <a href="enquiries.php?kind=partnership"><strong><?= $web['partners'] ?></strong><small>new partnership proposals</small></a>
        <a href="enquiries.php?kind=application"><strong><?= $web['apps'] ?></strong><small>new job applications</small></a>
        <a href="jobs.php"><strong><?= $web['jobs'] ?></strong><small>open positions</small></a>
        <a href="posts.php"><strong><?= $web['posts'] ?></strong><small>articles published</small></a>
        <a href="posts.php"><strong><?= number_format($web['reads']) ?></strong><small>article reads</small></a>
      </div>
      <p class="small muted" style="margin:10px 0 0">Last article: <?= $web['last_post'] ? e(fmt_date($web['last_post'])) : 'none yet' ?> · <a href="post.php">Write one</a></p>
    </div>
    <div class="card">
      <h2>Quick links</h2>
      <p><a class="btn btn-block" href="letter.php?type=leave_approval"><?= icon('leave', 16) ?> Leave approval letter</a>
      <a class="btn btn-block" href="letter.php?type=authorization"><?= icon('shield', 16) ?> Authorization letter</a>
      <a class="btn btn-block" href="invoice.php"><?= icon('doc', 16) ?> New invoice / quotation</a>
      <a class="btn btn-block btn-teal" href="https://itrackzen.net" target="_blank" rel="noopener"><?= icon('gps', 16) ?> Open iTrackzen fleet</a></p>
    </div>
  </div>
</div>
<?php admin_footer();
