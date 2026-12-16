<?php
/** Enquiries from the website — quotes, messages, partnership proposals, job applications — with email replies. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$kinds = enquiry_kinds();
$statuses = ['new' => 'New', 'in_progress' => 'In progress', 'closed' => 'Closed'];

function reply_templates(array $q): array
{
    $n = $q['name'];
    $t = [
        'thanks' => ['Thank you — we will contact you', "Dear $n,\n\nThank you for contacting Libdex. We have received your message and one of our officers will call you shortly to discuss the details."],
        'details' => ['We need a few more details', "Dear $n,\n\nThank you for your request. To prepare an accurate quotation we need a few more details:\n\n- Type of goods and HS code (if known)\n- Number of packages or containers, weight and volume\n- Pick-up and delivery addresses\n- When the cargo will be ready\n\nOnce we receive these, we will send you our quotation."],
        'quote' => ['Your quotation', "Dear $n,\n\nThank you for your request. Please find our quotation below.\n\n[Write the price, what is included, validity and payment terms here]\n\nWe look forward to working with you."],
    ];
    if ($q['kind'] === 'partnership') {
        $t['p_meet'] = ['Partnership — let us meet', "Dear $n,\n\nThank you for your partnership proposal to Libdex" . ($q['company'] ? ' on behalf of ' . $q['company'] : '') . ". The management has reviewed it with interest and would like to arrange a meeting to discuss the next steps.\n\nPlease let us know two or three dates and times that suit you, and whether you prefer to meet in person or online."];
        $t['p_info'] = ['Partnership — please send more information', "Dear $n,\n\nThank you for your partnership proposal. Before we take it further, please send us:\n\n- Your company profile and registration documents\n- Details of the products or services concerned\n- The countries and volumes you have in mind\n\nWe will come back to you after reviewing them."];
        $t['p_decline'] = ['Partnership — not at this time', "Dear $n,\n\nThank you for your interest in working with Libdex. After careful review, we are not able to take this proposal further at this time. We will keep your details and contact you if an opportunity arises in the future.\n\nWe wish you every success."];
    }
    if ($q['kind'] === 'application') {
        $t['a_received'] = ['Application received', "Dear $n,\n\nThank you for applying to Libdex. We have received your application and will contact you if you are shortlisted."];
        $t['a_interview'] = ['Invitation to interview', "Dear $n,\n\nThank you for your application. We are pleased to invite you to an interview.\n\nDate and time: [ ]\nPlace: [ ]\n\nPlease confirm that you can attend and bring copies of your certificates and ID."];
        $t['a_regret'] = ['Not successful this time', "Dear $n,\n\nThank you for your interest in working at Libdex. After careful consideration, we will not take your application further on this occasion. We will keep your details for future openings.\n\nWe wish you the best in your career."];
    }
    return $t;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $eid = (int) post('id');
    $q = row('SELECT * FROM enquiries WHERE id = ?', [$eid]);
    if (!$q) {
        redirect('admin/enquiries.php');
    }
    $me = current_user();
    $action = post('action');
    if ($action === 'delete' && is_admin()) {
        q('DELETE FROM enquiry_messages WHERE enquiry_id = ?', [$eid]);
        q('DELETE FROM enquiries WHERE id = ?', [$eid]);
        audit('enquiry.delete', (string) $eid);
        flash('Deleted.');
        redirect('admin/enquiries.php');
    }
    if ($action === 'reply') {
        $subject = trim(post('subject'));
        $body = trim(post('body'));
        if ($subject === '' || $body === '') {
            flash('Write a subject and a message.', 'bad');
            redirect('admin/enquiries.php?id=' . $eid . '#reply');
        }
        $quoted = post('quote_original') ? 'On ' . fmt_date($q['created_at'], 'j F Y H:i') . ', ' . $q['name'] . " wrote:\n" . $q['message'] : '';
        [$ok, $err] = send_mail($q['email'], $subject, $body, ['quoted' => $quoted, 'bcc' => post('bcc_me') ? $me['email'] : null]);
        insert('enquiry_messages', [
            'enquiry_id' => $eid, 'direction' => 'out', 'to_email' => $q['email'], 'subject' => $subject, 'body' => $body,
            'sent_ok' => $ok ? 1 : 0, 'error' => $err, 'user_id' => $me['id'], 'user_name' => $me['name'], 'created_at' => now(),
        ]);
        if ($ok) {
            q('UPDATE enquiries SET replied_at = ?, status = ? WHERE id = ?', [now(), post('close_after') ? 'closed' : 'in_progress', $eid]);
            flash('Your reply was sent to ' . $q['email'] . '.');
        } else {
            flash('The email was NOT sent: ' . $err . ' Your text is saved in the conversation below.', 'bad');
        }
        audit('enquiry.reply', $eid . ($ok ? ' sent' : ' failed'));
        redirect('admin/enquiries.php?id=' . $eid);
    }
    if ($action === 'note' && trim(post('note')) !== '') {
        insert('enquiry_messages', ['enquiry_id' => $eid, 'direction' => 'note', 'body' => trim(post('note')), 'sent_ok' => 1, 'user_id' => $me['id'], 'user_name' => $me['name'], 'created_at' => now()]);
        flash('Note added.');
        redirect('admin/enquiries.php?id=' . $eid);
    }
    if (isset($statuses[post('status')])) {
        q('UPDATE enquiries SET status = ? WHERE id = ?', [post('status'), $eid]);
        audit('enquiry.status', $eid . ' → ' . post('status'));
        flash('Status updated.');
    }
    redirect('admin/enquiries.php?id=' . $eid);
}

/* ---------- list filters ---------- */
$kind = isset($kinds[get('kind')]) ? get('kind') : '';
$status = isset($statuses[get('status')]) || get('status') === 'unanswered' ? get('status') : '';
$term = trim(get('q'));
$where = [];
$args = [];
if ($kind !== '') {
    $where[] = 'kind = ?';
    $args[] = $kind;
}
if ($status === 'unanswered') {
    $where[] = "replied_at IS NULL AND status <> 'closed'";
} elseif ($status !== '') {
    $where[] = 'status = ?';
    $args[] = $status;
}
if ($term !== '') {
    $where[] = '(name LIKE ? OR company LIKE ? OR email LIKE ? OR phone LIKE ? OR message LIKE ? OR service LIKE ?)';
    array_push($args, ...array_fill(0, 6, '%' . $term . '%'));
}
$sqlWhere = $where ? 'WHERE ' . implode(' AND ', $where) : '';

if (get('export') === 'csv') {
    $list = rows("SELECT * FROM enquiries $sqlWhere ORDER BY id DESC", $args);
    csv_download('libdex-enquiries-' . date('Y-m-d') . '.csv', ['Ref', 'Type', 'Received', 'Name', 'Company', 'Email', 'Phone', 'Country', 'Subject', 'From', 'To', 'Cargo', 'Message', 'Status', 'Replied'],
        array_map(fn ($q) => [enquiry_ref($q), $kinds[$q['kind']] ?? $q['kind'], $q['created_at'], $q['name'], $q['company'], $q['email'], $q['phone'], $q['country'], $q['service'], $q['origin'], $q['destination'], $q['cargo'], $q['message'], $q['status'], $q['replied_at']], $list));
}

$id = (int) get('id', '0');
$one = $id ? row('SELECT * FROM enquiries WHERE id = ?', [$id]) : null;

if ($one) {
    if ($one['status'] === 'new') {
        q("UPDATE enquiries SET status = 'in_progress' WHERE id = ?", [$id]);
        $one['status'] = 'in_progress';
    }
    $extra = json_decode((string) $one['extra'], true) ?: [];
    $thread = rows('SELECT * FROM enquiry_messages WHERE enquiry_id = ? ORDER BY id', [$id]);
    $ref = enquiry_ref($one);
    $label = $kinds[$one['kind']] ?? 'Message';
    $tpl = reply_templates($one);
    $sig = setting('mail_signature', "Kind regards,\n\nLibdex Ltd\nImport · Export · Logistics\nwww.libdexltd.com");
    $me = current_user();
    $mailReady = setting('smtp_host') !== '' && setting('smtp_user') !== '';
    admin_header($ref, 'enquiries');
    ?>
<p><a href="enquiries.php?kind=<?= e($one['kind']) ?>">← Back to <?= e(strtolower($label)) ?>s</a></p>
<div class="grid g-main">
  <div>
    <div class="card">
      <div class="card-head"><h2><?= e($one['company'] !== '' ? $one['company'] : $one['name']) ?></h2><?= status_badge($one['status'], $statuses[$one['status']] ?? null) ?></div>
      <p class="muted small"><?= e($label) ?> · received <?= e(fmt_date($one['created_at'], 'l j F Y, H:i')) ?> · ref <?= e($ref) ?></p>
      <div class="msg msg-in"><div class="msg-head"><strong><?= e($one['name']) ?></strong> <span class="muted">&lt;<?= e($one['email']) ?>&gt;</span></div><div class="msg-body"><?= nl2br(e($one['message'] !== '' ? $one['message'] : '(no message)')) ?></div></div>
      <?php foreach ($thread as $m): ?>
        <?php if ($m['direction'] === 'note'): ?>
          <div class="msg msg-note"><div class="msg-head"><?= icon('doc', 15) ?> Internal note by <strong><?= e($m['user_name']) ?></strong> · <?= e(fmt_date($m['created_at'], 'j M Y H:i')) ?></div><div class="msg-body"><?= nl2br(e($m['body'])) ?></div></div>
        <?php else: ?>
          <div class="msg msg-out<?= $m['sent_ok'] ? '' : ' failed' ?>"><div class="msg-head"><?= icon('mail', 15) ?> <strong><?= e($m['user_name']) ?></strong> replied to <?= e($m['to_email']) ?> · <?= e(fmt_date($m['created_at'], 'j M Y H:i')) ?> <?= $m['sent_ok'] ? status_badge('closed', 'Sent') : status_badge('cancelled', 'Not sent') ?></div><div class="msg-subj"><?= e($m['subject']) ?></div><div class="msg-body"><?= nl2br(e($m['body'])) ?></div><?php if (!$m['sent_ok']): ?><div class="small" style="color:#a11"><?= e($m['error']) ?></div><?php endif; ?></div>
        <?php endif; ?>
      <?php endforeach; ?>
    </div>

    <div class="card" id="reply">
      <div class="card-head"><h2><?= icon('mail', 20) ?> Reply by email</h2>
        <?php if ($tpl): ?><label class="fld" style="margin:0;min-width:260px"><select id="tpl-pick"><option value="">Use a ready answer…</option><?php foreach ($tpl as $k => [$t, $txt]): ?><option value="<?= e($k) ?>" data-text="<?= e($txt . "\n\n" . $sig) ?>"><?= e($t) ?></option><?php endforeach; ?></select></label><?php endif; ?>
      </div>
      <?php if (!$mailReady): ?><div class="alert warn small">The company mailbox is not set up yet, so replies go out through the server’s basic mail and may land in spam. <?php if (is_admin()): ?><a href="settings.php?tab=email">Set up the mailbox</a>.<?php endif; ?></div><?php endif; ?>
      <form method="post">
        <?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $one['id'] ?>"><input type="hidden" name="action" value="reply">
        <div class="form-grid">
          <label class="fld"><span>To</span><input value="<?= e($one['name'] . ' <' . $one['email'] . '>') ?>" readonly></label>
          <?= f_text('subject', 'Subject', 'Re: Your ' . strtolower($label) . ' to Libdex [' . $ref . ']', ['required' => true]) ?>
        </div>
        <?= f_area('body', 'Message', "Dear " . $one['name'] . ",\n\n\n\n" . $sig, ['rows' => 12, 'required' => true]) ?>
        <div class="form-actions">
          <label class="check"><input type="checkbox" name="quote_original" value="1" checked> Include their original message</label>
          <label class="check"><input type="checkbox" name="bcc_me" value="1"> Send me a copy (<?= e($me['email']) ?>)</label>
          <label class="check"><input type="checkbox" name="close_after" value="1"> Mark as closed after sending</label>
        </div>
        <div class="form-actions"><button class="btn btn-accent" data-confirm="Send this email to <?= e($one['email']) ?>?"><?= icon('mail', 16) ?> Send reply</button></div>
      </form>
    </div>

    <div class="card">
      <h2>Internal note</h2>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $one['id'] ?>"><input type="hidden" name="action" value="note">
        <?= f_area('note', 'Only staff see this (for example: called on 12 May, will send documents)', '', ['rows' => 3]) ?>
        <button class="btn">Add note</button>
      </form>
    </div>
  </div>

  <div>
    <div class="card">
      <h2>Details</h2>
      <dl class="dl">
        <dt>Name</dt><dd><?= e($one['name']) ?><?= !empty($extra['position']) ? '<br><small class="muted">' . e($extra['position']) . '</small>' : '' ?></dd>
        <?php if ($one['company']): ?><dt>Company</dt><dd><?= e($one['company']) ?></dd><?php endif; ?>
        <dt>Email</dt><dd><a href="mailto:<?= e($one['email']) ?>"><?= e($one['email']) ?></a></dd>
        <?php if ($one['phone']): ?><dt>Phone</dt><dd><a href="tel:<?= e(preg_replace('~[^+\d]~', '', $one['phone'])) ?>"><?= e($one['phone']) ?></a> · <a href="https://wa.me/<?= e(preg_replace('~\D~', '', $one['phone'])) ?>" target="_blank" rel="noopener">WhatsApp</a></dd><?php endif; ?>
        <?php if ($one['country']): ?><dt>Country</dt><dd><?= e($one['country']) ?></dd><?php endif; ?>
        <?php if (!empty($extra['website'])): ?><dt>Website</dt><dd><a href="<?= e(preg_match('~^https?://~i', $extra['website']) ? $extra['website'] : 'https://' . $extra['website']) ?>" target="_blank" rel="noopener nofollow"><?= e($extra['website']) ?></a></dd><?php endif; ?>
        <dt><?= $one['kind'] === 'partnership' ? 'Partnership' : ($one['kind'] === 'application' ? 'Position' : 'Subject') ?></dt><dd><?= e($one['service']) ?></dd>
        <?php if (!empty($extra['cv_link'])): ?><dt>CV</dt><dd><a href="<?= e($extra['cv_link']) ?>" target="_blank" rel="noopener nofollow">Open CV / profile</a></dd><?php endif; ?>
        <?php if ($one['origin']): ?><dt>Route</dt><dd><?= e($one['origin']) ?> → <?= e($one['destination']) ?></dd><?php endif; ?>
        <?php if ($one['cargo']): ?><dt>Cargo</dt><dd><?= e($one['cargo']) ?></dd><?php endif; ?>
        <dt>Replied</dt><dd><?= $one['replied_at'] ? e(fmt_date($one['replied_at'], 'j M Y H:i')) : '<span class="muted">not yet</span>' ?></dd>
      </dl>
    </div>
    <div class="card">
      <h2>Actions</h2>
      <form method="post" class="form-actions"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $one['id'] ?>">
        <?php if ($one['kind'] === 'quote'): ?><a class="btn btn-accent" href="invoice.php?kind=quotation">Prepare quotation</a><?php endif; ?>
        <?php if ($one['kind'] === 'partnership'): ?><a class="btn btn-accent" href="letter.php?type=general">Write an official letter</a><?php endif; ?>
        <button class="btn" name="status" value="in_progress">In progress</button>
        <button class="btn btn-primary" name="status" value="closed">Mark closed</button>
        <?php if (is_admin()): ?><button class="btn btn-danger" name="action" value="delete" data-confirm="Delete this enquiry and its replies?">Delete</button><?php endif; ?>
      </form>
    </div>
  </div>
</div>
<?php
    admin_footer();
    exit;
}

$per = 30;
$pg = max(1, (int) get('p', '1'));
$total = (int) val("SELECT COUNT(*) FROM enquiries $sqlWhere", $args);
$list = rows("SELECT e.*, (SELECT COUNT(*) FROM enquiry_messages m WHERE m.enquiry_id = e.id AND m.direction = 'out' AND m.sent_ok = 1) AS replies FROM enquiries e $sqlWhere ORDER BY e.id DESC LIMIT $per OFFSET " . (($pg - 1) * $per), $args);
$counts = [];
foreach (rows("SELECT kind, COUNT(*) AS n, SUM(status = 'new') AS fresh FROM enquiries GROUP BY kind") as $r) {
    $counts[$r['kind']] = $r;
}
$unanswered = (int) val("SELECT COUNT(*) FROM enquiries WHERE replied_at IS NULL AND status <> 'closed'");
admin_header('Enquiries', 'enquiries');
?>
<div class="tabs">
  <a class="<?= $kind === '' ? 'on' : '' ?>" href="?status=<?= e($status) ?>">All</a>
  <?php foreach ($kinds as $k => $lbl): $c = $counts[$k] ?? null; ?><a class="<?= $kind === $k ? 'on' : '' ?>" href="?kind=<?= e($k) ?>&status=<?= e($status) ?>"><?= e($lbl) ?>s<?php if ($c && $c['fresh']): ?> <b class="badge"><?= (int) $c['fresh'] ?></b><?php endif; ?></a><?php endforeach; ?>
</div>
<div class="card">
  <form class="filters bare" method="get">
    <input type="hidden" name="kind" value="<?= e($kind) ?>">
    <select name="status"><option value="">Any status</option><option value="unanswered"<?= $status === 'unanswered' ? ' selected' : '' ?>>Not answered yet (<?= $unanswered ?>)</option><?php foreach ($statuses as $k => $l): ?><option value="<?= e($k) ?>"<?= $status === $k ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?></select>
    <input type="search" name="q" value="<?= e($term) ?>" placeholder="Search name, company, email, message…">
    <button class="btn">Filter</button>
    <a class="btn btn-ghost" href="?<?= e(http_build_query(['kind' => $kind, 'status' => $status, 'q' => $term, 'export' => 'csv'])) ?>"><?= icon('doc', 15) ?> Export CSV</a>
  </form>
  <?php if (!$list): ?><p class="empty">Nothing here yet. Quote requests, messages, partnership proposals and job applications from the website arrive here.</p><?php else: ?>
  <div class="table-wrap"><table class="t">
    <tr><th>From</th><th>Type</th><th>Subject</th><th>Received</th><th>Reply</th><th>Status</th></tr>
    <?php foreach ($list as $q): ?><tr class="<?= $q['status'] === 'new' ? 'unread' : '' ?>">
      <td><a class="strong" href="?id=<?= (int) $q['id'] ?>"><?= e($q['company'] !== '' ? $q['company'] : $q['name']) ?></a><br><small class="muted"><?= e($q['company'] !== '' ? $q['name'] . ' · ' : '') ?><?= e($q['email']) ?></small></td>
      <td><?= e($kinds[$q['kind']] ?? $q['kind']) ?></td>
      <td><?= e(mb_strimwidth($q['service'], 0, 60, '…')) ?><?= $q['origin'] ? '<br><small class="muted">' . e($q['origin'] . ' → ' . $q['destination']) . '</small>' : '' ?></td>
      <td class="nowrap"><?= e(fmt_date($q['created_at'], 'j M Y H:i')) ?></td>
      <td><?= $q['replies'] ? status_badge('closed', (int) $q['replies'] . ' sent') : '<span class="muted small">—</span>' ?></td>
      <td><?= status_badge($q['status'], $statuses[$q['status']] ?? null) ?></td>
    </tr><?php endforeach; ?>
  </table></div>
  <?= pager($total, $per, $pg, ['kind' => $kind, 'status' => $status, 'q' => $term]) ?>
  <?php endif; ?>
</div>
<?php admin_footer();
