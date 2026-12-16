<?php
/** News & guides — write or edit an article. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$id = (int) get('id', '0');
$p = $id ? row('SELECT * FROM posts WHERE id = ?', [$id]) : null;
if ($id && !$p) {
    redirect('admin/posts.php');
}
$me = current_user();
$errors = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $action = post('action', 'save');
    if ($action === 'delete' && $p && is_admin()) {
        q('DELETE FROM posts WHERE id = ?', [$p['id']]);
        audit('post.delete', $p['title']);
        flash('Article deleted.');
        redirect('admin/posts.php');
    }
    $d = [
        'title' => trim(post('title')),
        'slug' => slugify(post('slug') !== '' ? post('slug') : post('title')),
        'category' => isset(post_categories()[post('category')]) ? post('category') : 'news',
        'excerpt' => trim(post('excerpt')),
        'body' => trim(str_replace("\r", '', post('body'))),
        'cover_alt' => trim(post('cover_alt')),
        'author' => trim(post('author') === '__other' ? post('author_name') : post('author')),
        'meta_title' => trim(post('meta_title')),
        'meta_description' => trim(post('meta_description')),
        'cover' => $p['cover'] ?? '',
    ];
    $d['slug'] = substr($d['slug'], 0, 90);
    if ($d['title'] === '') {
        $errors[] = 'Write a title.';
    }
    if ($d['body'] === '') {
        $errors[] = 'Write the article.';
    }
    if (val('SELECT COUNT(*) FROM posts WHERE slug = ? AND id <> ?', [$d['slug'], $p['id'] ?? 0])) {
        $errors[] = 'Another article already uses the address /news/' . $d['slug'] . '. Change the web address.';
    }
    if (!empty($_FILES['cover_file']['name'])) {
        $path = save_upload_image($_FILES['cover_file'], 'news', 1600);
        if ($path) {
            $d['cover'] = $path;
            $sz = @getimagesize(BASE_PATH . '/' . $path);
            insert('media', ['path' => $path, 'title' => $d['title'], 'alt' => $d['cover_alt'], 'width' => $sz[0] ?? null, 'height' => $sz[1] ?? null, 'bytes' => @filesize(BASE_PATH . '/' . $path) ?: null, 'created_by' => $me['id'], 'created_at' => now()]);
        } else {
            $errors[] = 'The cover picture could not be used (JPG, PNG or WebP up to 8 MB).';
        }
    } elseif (post('cover_media') !== '' && val('SELECT COUNT(*) FROM media WHERE path = ?', [post('cover_media')])) {
        $d['cover'] = post('cover_media');
    }
    if (post('remove_cover')) {
        $d['cover'] = '';
    }
    $status = $p['status'] ?? 'draft';
    if ($action === 'publish') {
        $status = 'published';
    } elseif ($action === 'unpublish') {
        $status = 'draft';
    }
    $when = post('published_at') !== '' ? date('Y-m-d H:i:s', strtotime(str_replace('T', ' ', post('published_at')))) : null;
    $d['status'] = $status;
    $d['published_at'] = $status === 'published' ? ($when ?: ($p['published_at'] ?? null) ?: now()) : $when;
    $d['updated_at'] = now();
    if ($errors) {
        $p = array_merge($p ?? [], $d);
    } else {
        if ($p) {
            update('posts', $d, (int) $p['id']);
            $pid = (int) $p['id'];
        } else {
            $d['created_by'] = $me['id'];
            $d['created_at'] = now();
            $pid = insert('posts', $d);
        }
        audit('post.' . $action, $d['title']);
        $msg = $status === 'published' ? 'Article saved and published.' : 'Draft saved.';
        if ($status === 'published' && strtotime((string) $d['published_at']) <= time()) {
            $code = indexnow_ping(['news/' . $d['slug'], 'news', 'news/category/' . $d['category']]);
            if ($code >= 200 && $code < 300) {
                $msg .= ' Bing and other search engines were notified.';
            }
        }
        flash($msg);
        redirect('admin/post.php?id=' . $pid);
    }
}

$p = $p ?? ['title' => '', 'slug' => '', 'category' => 'news', 'excerpt' => '', 'body' => '', 'cover' => '', 'cover_alt' => '', 'author' => '', 'meta_title' => '', 'meta_description' => '', 'status' => 'draft', 'published_at' => null, 'views' => 0];
$media = rows('SELECT path, title FROM media ORDER BY id DESC LIMIT 60');
$isOtherAuthor = $p['author'] !== '' && !isset(leaders()[$p['author']]);
admin_header(($p['title'] ?? '') !== '' ? 'Edit article' : 'New article', 'posts');
?>
<p><a href="posts.php">← All articles</a><?php if (!empty($p['id']) && $p['status'] === 'published'): ?> · <a href="<?= e(url(post_url($p))) ?>" target="_blank">View on the website</a> · <?= (int) $p['views'] ?> reads<?php endif; ?></p>
<?php if ($errors): ?><div class="alert bad"><?= implode('<br>', array_map('e', $errors)) ?></div><?php endif; ?>
<form method="post" enctype="multipart/form-data">
<?= csrf_field() ?>
<div class="grid g-main">
  <div>
    <div class="card">
      <label class="fld"><span>Title *</span><input name="title" value="<?= e($p['title']) ?>" required maxlength="160" data-slug-src data-count="70" style="font-size:1.15rem;font-weight:600"></label>
      <label class="fld"><span>Web address</span><div class="slug-row"><span class="muted"><?= e(abs_url('news/')) ?></span><input name="slug" value="<?= e($p['slug']) ?>" maxlength="90" pattern="[a-z0-9-]*"></div></label>
      <?= f_area('excerpt', 'Short summary (shown under the title and in lists)', $p['excerpt'], ['rows' => 2]) ?>
      <label class="fld"><span>Article *</span><textarea name="body" rows="22" required class="mono"><?= e($p['body']) ?></textarea>
        <small>Formatting: a blank line starts a new paragraph · <code>## Heading</code> · <code>### Sub-heading</code> · <code>- bullet</code> · <code>1. numbered</code> · <code>**bold**</code> · <code>[link text](https://…)</code> or <code>[link](services/customs-clearance)</code> · <code>![description](uploads/picture.jpg)</code> for a picture from the media library · <code>&gt; quote</code></small>
      </label>
    </div>
    <div class="card">
      <h2>Google &amp; social media</h2>
      <div class="serp">
        <div class="serp-url"><?= e(preg_replace('~^https?://~', '', abs_url('news/'))) ?><span data-preview="slug"><?= e($p['slug']) ?></span></div>
        <div class="serp-title" data-preview="meta_title" data-fallback="<?= e($p['title']) ?>"><?= e($p['meta_title'] !== '' ? $p['meta_title'] : $p['title']) ?></div>
        <div class="serp-desc" data-preview="meta_description" data-fallback="<?= e($p['excerpt']) ?>"><?= e($p['meta_description'] !== '' ? $p['meta_description'] : $p['excerpt']) ?></div>
      </div>
      <label class="fld"><span>Title in Google (optional — leave empty to use the article title)</span><input name="meta_title" value="<?= e($p['meta_title']) ?>" maxlength="120" data-count="60"></label>
      <label class="fld"><span>Description in Google (optional — leave empty to use the summary)</span><textarea name="meta_description" rows="2" maxlength="300" data-count="158"><?= e($p['meta_description']) ?></textarea></label>
      <p class="small muted">Tip: put the words people search for (for example “import to Kenya”, “Mombasa”, “Libdex”) near the start of the title.</p>
    </div>
  </div>
  <div>
    <div class="card">
      <h2>Publish</h2>
      <p>Status: <?= status_badge($p['status'] === 'published' ? 'closed' : 'draft', $p['status'] === 'published' ? 'Published' : 'Draft') ?></p>
      <?= f_text('published_at', 'Publish date (optional — a future date schedules it)', $p['published_at'] ? date('Y-m-d\TH:i', strtotime((string) $p['published_at'])) : '', ['type' => 'datetime-local']) ?>
      <div class="form-actions">
        <?php if ($p['status'] === 'published'): ?>
          <button class="btn btn-accent" name="action" value="save">Update</button>
          <button class="btn" name="action" value="unpublish">Unpublish</button>
        <?php else: ?>
          <button class="btn btn-accent" name="action" value="publish">Publish</button>
          <button class="btn" name="action" value="save">Save draft</button>
        <?php endif; ?>
        <?php if (!empty($p['id']) && is_admin()): ?><button class="btn btn-danger" name="action" value="delete" data-confirm="Delete this article?" formnovalidate>Delete</button><?php endif; ?>
      </div>
    </div>
    <div class="card">
      <h2>Details</h2>
      <?= f_select('category', 'Category', post_categories(), $p['category']) ?>
      <label class="fld"><span>Author</span>
        <select name="author" onchange="this.form.author_name.style.display=this.value==='__other'?'block':'none'">
          <option value="">Libdex team</option>
          <?php foreach (leaders() as $k => $l): ?><option value="<?= e($k) ?>"<?= $p['author'] === $k ? ' selected' : '' ?>><?= e($l['name']) ?> — <?= e($l['short']) ?></option><?php endforeach; ?>
          <option value="__other"<?= $isOtherAuthor ? ' selected' : '' ?>>Someone else…</option>
        </select>
        <input name="author_name" value="<?= e($isOtherAuthor ? $p['author'] : '') ?>" placeholder="Name of the writer" style="margin-top:6px;<?= $isOtherAuthor ? '' : 'display:none' ?>">
      </label>
    </div>
    <div class="card">
      <h2>Cover picture</h2>
      <?php if ($p['cover'] !== ''): ?><img src="<?= e(url($p['cover'])) ?>" alt="" style="border-radius:10px;margin-bottom:10px;aspect-ratio:16/9;object-fit:cover;width:100%"><label class="check small"><input type="checkbox" name="remove_cover" value="1"> Remove the cover</label><?php else: ?><p class="small muted">Without a cover, a Libdex port or ship photo is used.</p><?php endif; ?>
      <label class="fld"><span>Upload a picture (landscape, at least 1200 px wide)</span><input type="file" name="cover_file" accept="image/jpeg,image/png,image/webp"></label>
      <?php if ($media): ?><label class="fld"><span>…or choose from the media library</span><select name="cover_media"><option value="">—</option><?php foreach ($media as $m): ?><option value="<?= e($m['path']) ?>"><?= e(($m['title'] ?: basename($m['path']))) ?></option><?php endforeach; ?></select></label><?php endif; ?>
      <?= f_text('cover_alt', 'Describe the picture (for Google Images and blind readers)', $p['cover_alt']) ?>
    </div>
  </div>
</div>
</form>
<?php admin_footer();
