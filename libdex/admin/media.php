<?php
/** Media library — pictures for articles, pages and social media. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();
$me = current_user();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if (post('action') === 'delete' && is_admin()) {
        $m = row('SELECT * FROM media WHERE id = ?', [(int) post('id')]);
        if ($m) {
            $inUse = (int) val('SELECT COUNT(*) FROM posts WHERE cover = ? OR body LIKE ?', [$m['path'], '%' . $m['path'] . '%']);
            if ($inUse) {
                flash('This picture is used in ' . $inUse . ' article(s). Remove it there first.', 'bad');
            } else {
                q('DELETE FROM media WHERE id = ?', [$m['id']]);
                if (str_starts_with($m['path'], 'uploads/')) {
                    @unlink(BASE_PATH . '/' . $m['path']);
                }
                audit('media.delete', $m['path']);
                flash('Picture deleted.');
            }
        }
    } elseif (post('action') === 'meta') {
        q('UPDATE media SET title = ?, alt = ?, credit = ? WHERE id = ?', [trim(post('title')), trim(post('alt')), trim(post('credit')), (int) post('id')]);
        flash('Saved.');
    } else {
        $n = 0;
        $files = $_FILES['files'] ?? null;
        if ($files && is_array($files['name'])) {
            foreach ($files['name'] as $i => $name) {
                if ($name === '') {
                    continue;
                }
                $one = ['name' => $name, 'type' => $files['type'][$i], 'tmp_name' => $files['tmp_name'][$i], 'error' => $files['error'][$i], 'size' => $files['size'][$i]];
                $path = save_upload_image($one, 'media', 2000);
                if (!$path) {
                    flash($name . ' could not be used (JPG, PNG or WebP up to 8 MB).', 'bad');
                    continue;
                }
                $sz = @getimagesize(BASE_PATH . '/' . $path);
                insert('media', ['path' => $path, 'title' => pathinfo($name, PATHINFO_FILENAME), 'alt' => trim(post('alt')), 'width' => $sz[0] ?? null, 'height' => $sz[1] ?? null, 'bytes' => @filesize(BASE_PATH . '/' . $path) ?: null, 'created_by' => $me['id'], 'created_at' => now()]);
                $n++;
            }
        }
        if ($n) {
            audit('media.upload', $n . ' file(s)');
            flash($n . ' picture' . ($n === 1 ? '' : 's') . ' uploaded.');
        }
    }
    redirect('admin/media.php');
}

$list = rows('SELECT * FROM media ORDER BY id DESC');
admin_header('Media library', 'media');
?>
<div class="card">
  <h2>Upload pictures</h2>
  <form method="post" enctype="multipart/form-data" class="form-actions">
    <?= csrf_field() ?>
    <input type="file" name="files[]" accept="image/jpeg,image/png,image/webp" multiple required>
    <input name="alt" placeholder="What the pictures show (optional)" style="flex:1;min-width:220px;padding:9px 11px;border:1px solid #cdd7e6;border-radius:9px">
    <button class="btn btn-accent">Upload</button>
  </form>
  <p class="small muted">Use your own photos of Libdex trucks, offices, warehouses, staff and cargo — real company photos build trust and rank in Google Images. Large photos are resized automatically.</p>
</div>
<?php if (!$list): ?>
  <div class="card"><p class="empty">No pictures yet.</p></div>
<?php else: ?>
<div class="media-grid">
  <?php foreach ($list as $m): ?>
    <div class="card media-item">
      <a href="<?= e(url($m['path'])) ?>" target="_blank"><img src="<?= e(url($m['path'])) ?>" alt="<?= e($m['alt']) ?>" loading="lazy"></a>
      <form method="post">
        <?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $m['id'] ?>"><input type="hidden" name="action" value="meta">
        <input name="title" value="<?= e($m['title']) ?>" placeholder="Title">
        <input name="alt" value="<?= e($m['alt']) ?>" placeholder="Description (alt text)">
        <input name="credit" value="<?= e($m['credit']) ?>" placeholder="Photographer / credit">
        <div class="form-actions">
          <button class="btn btn-sm">Save</button>
          <button type="button" class="btn btn-sm btn-ghost" data-copy="![<?= e($m['alt'] ?: $m['title']) ?>](<?= e($m['path']) ?>)">Copy for article</button>
          <?php if (is_admin()): ?><button class="btn btn-sm btn-danger" name="action" value="delete" data-confirm="Delete this picture?">Delete</button><?php endif; ?>
        </div>
        <small class="muted"><?= (int) $m['width'] ?>×<?= (int) $m['height'] ?> · <?= $m['bytes'] ? round($m['bytes'] / 1024) . ' KB' : '' ?></small>
      </form>
    </div>
  <?php endforeach; ?>
</div>
<?php endif; ?>
<?php admin_footer();
