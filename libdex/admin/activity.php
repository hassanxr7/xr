<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();
$page = max(1, (int) get('p', '1'));
$total = (int) val('SELECT COUNT(*) FROM activity');
$list = rows('SELECT * FROM activity ORDER BY id DESC LIMIT 100 OFFSET ' . (($page - 1) * 100));
admin_header('Activity log', 'activity');
?>
<div class="card">
  <p class="muted small">Every sign-in, letter, shipment, invoice and settings change is recorded here.</p>
  <div class="table-wrap"><table class="t"><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th><th>IP</th></tr>
  <?php foreach ($list as $a): ?><tr><td class="nowrap"><?= e(fmt_date($a['created_at'], 'j M Y H:i')) ?></td><td><?= e($a['user_name']) ?></td><td><code><?= e($a['action']) ?></code></td><td><?= e($a['detail']) ?></td><td><small class="muted"><?= e($a['ip']) ?></small></td></tr><?php endforeach; ?>
  </table></div>
  <?= pager($total, 100, $page) ?>
</div>
<?php admin_footer();
