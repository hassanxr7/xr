<?php
/** News & guides — list. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$cat = isset(post_categories()[get('cat')]) ? get('cat') : '';
$st = in_array(get('status'), ['draft', 'published'], true) ? get('status') : '';
$where = [];
$args = [];
if ($cat !== '') {
    $where[] = 'category = ?';
    $args[] = $cat;
}
if ($st !== '') {
    $where[] = 'status = ?';
    $args[] = $st;
}
$list = rows('SELECT * FROM posts ' . ($where ? 'WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY COALESCE(published_at, created_at) DESC, id DESC', $args);
$views = (int) val('SELECT COALESCE(SUM(views),0) FROM posts');
admin_header('News & guides', 'posts');
?>
<div class="kpis">
  <div class="kpi"><span class="lbl"><?= icon('doc', 16) ?> Published</span><strong><?= (int) val("SELECT COUNT(*) FROM posts WHERE status = 'published'") ?></strong><small>articles on the website</small></div>
  <div class="kpi"><span class="lbl"><?= icon('clock', 16) ?> Drafts</span><strong><?= (int) val("SELECT COUNT(*) FROM posts WHERE status = 'draft'") ?></strong><small>not visible yet</small></div>
  <div class="kpi"><span class="lbl"><?= icon('chart', 16) ?> Total reads</span><strong><?= number_format($views) ?></strong><small>page views of all articles</small></div>
</div>
<div class="card">
  <div class="card-head">
    <div class="tabs" style="margin:0;border:0">
      <a class="<?= $cat === '' ? 'on' : '' ?>" href="?status=<?= e($st) ?>">All</a>
      <?php foreach (post_categories() as $k => $l): ?><a class="<?= $cat === $k ? 'on' : '' ?>" href="?cat=<?= e($k) ?>&status=<?= e($st) ?>"><?= e($l) ?></a><?php endforeach; ?>
    </div>
    <a class="btn btn-accent" href="post.php"><?= icon('doc', 16) ?> New article</a>
  </div>
  <p class="muted small">Regular, useful articles are one of the strongest ways to appear in Google. Write about real Libdex news, new routes, customer tips and changes in import rules.</p>
  <?php if (!$list): ?><p class="empty">No articles yet. <a href="post.php">Write the first one</a>.</p><?php else: ?>
  <div class="table-wrap"><table class="t">
    <tr><th>Title</th><th>Category</th><th>Status</th><th>Date</th><th class="right">Reads</th><th></th></tr>
    <?php foreach ($list as $p): ?><tr>
      <td><a class="strong" href="post.php?id=<?= (int) $p['id'] ?>"><?= e($p['title']) ?></a><br><small class="muted">/news/<?= e($p['slug']) ?></small></td>
      <td><?= e(post_categories()[$p['category']] ?? '') ?></td>
      <td><?= status_badge($p['status'] === 'published' ? 'closed' : 'draft', $p['status'] === 'published' ? (strtotime((string) $p['published_at']) > time() ? 'Scheduled' : 'Published') : 'Draft') ?></td>
      <td class="nowrap"><?= e(fmt_date($p['published_at'] ?: $p['created_at'], 'j M Y')) ?></td>
      <td class="right"><?= (int) $p['views'] ?></td>
      <td class="nowrap"><?php if ($p['status'] === 'published'): ?><a href="<?= e(url(post_url($p))) ?>" target="_blank">View</a><?php endif; ?></td>
    </tr><?php endforeach; ?>
  </table></div>
  <?php endif; ?>
</div>
<?php admin_footer();
