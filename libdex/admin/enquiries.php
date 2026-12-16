<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $eid = (int) post('id');
    if (post('action') === 'delete' && is_admin()) {
        q('DELETE FROM enquiries WHERE id = ?', [$eid]);
        flash('Deleted.');
    } elseif (in_array(post('status'), ['new', 'in_progress', 'closed'], true)) {
        q('UPDATE enquiries SET status = ? WHERE id = ?', [post('status'), $eid]);
        audit('enquiry.status', $eid . ' → ' . post('status'));
    }
    redirect('admin/enquiries.php' . (post('back') ? '?id=' . $eid : ''));
}
$id = (int) get('id', '0');
$one = $id ? row('SELECT * FROM enquiries WHERE id = ?', [$id]) : null;
if ($one && $one['status'] === 'new') {
    q("UPDATE enquiries SET status = 'in_progress' WHERE id = ?", [$id]);
    $one['status'] = 'in_progress';
}
$filter = get('status');
$list = rows('SELECT * FROM enquiries ' . (in_array($filter, ['new', 'in_progress', 'closed'], true) ? 'WHERE status = ?' : '') . ' ORDER BY id DESC LIMIT 300', in_array($filter, ['new', 'in_progress', 'closed'], true) ? [$filter] : []);
admin_header('Enquiries', 'enquiries');
?>
<div class="grid <?= $one ? 'g2' : '' ?>">
  <div class="card">
    <div class="tabs">
      <?php foreach (['' => 'All', 'new' => 'New', 'in_progress' => 'In progress', 'closed' => 'Closed'] as $k => $lbl): ?><a class="<?= $filter === $k ? 'on' : '' ?>" href="?status=<?= e($k) ?>"><?= e($lbl) ?></a><?php endforeach; ?>
    </div>
    <?php if (!$list): ?><p class="empty">No enquiries yet. Quote requests and messages from the website arrive here.</p><?php else: ?>
    <div class="table-wrap"><table class="t"><tr><th>From</th><th>Type</th><th>Subject</th><th>Received</th><th>Status</th></tr>
      <?php foreach ($list as $q): ?><tr>
        <td><a class="strong" href="?id=<?= (int) $q['id'] ?>&status=<?= e($filter) ?>"><?= e($q['name']) ?></a><br><small class="muted"><?= e($q['company']) ?></small></td>
        <td><?= $q['kind'] === 'quote' ? 'Quote request' : 'Message' ?></td>
        <td><?= e($q['service']) ?><?= $q['origin'] ? '<br><small class="muted">' . e($q['origin'] . ' → ' . $q['destination']) . '</small>' : '' ?></td>
        <td class="nowrap"><?= e(fmt_date($q['created_at'], 'j M Y H:i')) ?></td>
        <td><?= status_badge($q['status']) ?></td>
      </tr><?php endforeach; ?></table></div>
    <?php endif; ?>
  </div>
  <?php if ($one): ?>
  <div class="card">
    <div class="card-head"><h2><?= e($one['name']) ?></h2><?= status_badge($one['status']) ?></div>
    <dl class="dl">
      <dt>Type</dt><dd><?= $one['kind'] === 'quote' ? 'Quote request' : 'Message' ?></dd>
      <?php if ($one['company']): ?><dt>Company</dt><dd><?= e($one['company']) ?></dd><?php endif; ?>
      <dt>Email</dt><dd><a href="mailto:<?= e($one['email']) ?>?subject=<?= e(rawurlencode('Re: your ' . ($one['kind'] === 'quote' ? 'quote request' : 'message') . ' to Libdex')) ?>"><?= e($one['email']) ?></a></dd>
      <?php if ($one['phone']): ?><dt>Phone</dt><dd><a href="tel:<?= e($one['phone']) ?>"><?= e($one['phone']) ?></a> · <a href="https://wa.me/<?= e(preg_replace('~\D~', '', $one['phone'])) ?>" target="_blank" rel="noopener">WhatsApp</a></dd><?php endif; ?>
      <dt>Service</dt><dd><?= e($one['service']) ?></dd>
      <?php if ($one['origin']): ?><dt>Route</dt><dd><?= e($one['origin']) ?> → <?= e($one['destination']) ?></dd><?php endif; ?>
      <?php if ($one['cargo']): ?><dt>Cargo</dt><dd><?= e($one['cargo']) ?></dd><?php endif; ?>
      <dt>Received</dt><dd><?= e(fmt_date($one['created_at'], 'l j F Y, H:i')) ?></dd>
    </dl>
    <?php if ($one['message']): ?><div style="margin-top:14px;padding:14px;background:#f6f8fc;border-radius:10px;white-space:pre-wrap"><?= e($one['message']) ?></div><?php endif; ?>
    <form method="post" class="form-actions" style="margin-top:16px"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $one['id'] ?>"><input type="hidden" name="back" value="1">
      <?php if ($one['kind'] === 'quote'): ?><a class="btn btn-accent" href="invoice.php?kind=quotation">Prepare quotation</a><?php endif; ?>
      <button class="btn" name="status" value="in_progress">In progress</button>
      <button class="btn btn-primary" name="status" value="closed">Mark closed</button>
      <?php if (is_admin()): ?><button class="btn btn-danger" name="action" value="delete" data-confirm="Delete this enquiry?">Delete</button><?php endif; ?>
    </form>
  </div>
  <?php endif; ?>
</div>
<?php admin_footer();
