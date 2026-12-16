<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login('admin');

$files = backup_list();
$byName = [];
foreach ($files as $f) {
    $byName[basename($f)] = $f;
}

if (get('download') !== '' && isset($byName[get('download')])) {
    $f = $byName[get('download')];
    audit('backup.download', basename($f));
    while (ob_get_level()) {
        ob_end_clean();
    }
    header('Content-Type: application/gzip');
    header('Content-Length: ' . filesize($f));
    header('Content-Disposition: attachment; filename="' . basename($f) . '"');
    readfile($f);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $action = post('action');
    if ($action === 'create') {
        $f = backup_create('manual');
        audit('backup.create', $f ? basename($f) : 'failed');
        flash($f ? 'Backup made: ' . basename($f) : 'The backup failed. See app/storage/logs/error.log.', $f ? 'ok' : 'bad');
    }
    if ($action === 'delete' && isset($byName[post('file')])) {
        @unlink($byName[post('file')]);
        audit('backup.delete', post('file'));
        flash('Backup deleted.');
    }
    if ($action === 'auto') {
        set_setting('backup_auto', post('backup_auto') === '1' ? '1' : '0');
        flash('Saved.');
    }
    redirect('admin/backups.php');
}

$dbFile = STORAGE_PATH . '/libdex.sqlite';
$dbSize = is_file($dbFile) ? filesize($dbFile) : 0;
admin_header('Backups', 'backups');
?>
<div class="grid g-main">
  <div class="card">
    <h2>Database backups</h2>
    <p class="muted">Each backup is a complete, compressed copy of the database: shipments, clients, invoices, letters, staff, enquiries, articles and settings. Uploaded images are in the <code>uploads</code> folder and shipment documents in <code>app/storage/docs</code> — back those up with the Hostinger file manager or Hostinger's own backups.</p>
    <form method="post" class="form-actions"><?= csrf_field() ?><button class="btn btn-accent" name="action" value="create"><?= icon('shield', 16) ?> Make a backup now</button></form>
    <?php if (!$files): ?><p class="empty">No backups yet.</p><?php else: ?>
    <div class="table-wrap"><table class="t">
      <tr><th>File</th><th>Made</th><th>Type</th><th class="right">Size</th><th></th></tr>
      <?php foreach ($files as $f): $n = basename($f); ?><tr>
        <td class="mono small"><?= e($n) ?></td>
        <td><?= e(date('j M Y, H:i', filemtime($f))) ?></td>
        <td><?= str_ends_with($n, '-auto.sqlite.gz') ? status_badge('active', 'Daily') : status_badge('issued', 'Manual') ?></td>
        <td class="right"><?= e(fmt_bytes((int) filesize($f))) ?></td>
        <td class="actions"><a class="btn btn-sm" href="?download=<?= e(rawurlencode($n)) ?>">Download</a>
          <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="file" value="<?= e($n) ?>"><button class="btn btn-sm btn-ghost" name="action" value="delete" data-confirm="Delete this backup?">Delete</button></form></td>
      </tr><?php endforeach; ?>
    </table></div>
    <?php endif; ?>
  </div>
  <div>
    <div class="card">
      <h2>Automatic backups</h2>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="auto">
        <label class="check"><input type="checkbox" name="backup_auto" value="1" <?= setting('backup_auto', '1') === '1' ? 'checked' : '' ?>> Make one backup every day</label>
        <button class="btn btn-primary btn-sm">Save</button>
      </form>
      <p class="muted small">The daily backup is made the first time someone opens the admin panel that day — no cron job needed. The newest 14 daily and 10 manual backups are kept; older ones are deleted.<?= setting('backup_last_auto') ? ' Last daily backup: ' . e(fmt_date(setting('backup_last_auto'))) . '.' : '' ?></p>
      <p class="small">Database size now: <strong><?= e(fmt_bytes((int) $dbSize)) ?></strong></p>
    </div>
    <div class="card">
      <h2>Restoring a backup</h2>
      <ol class="small">
        <li>Download the backup and unzip it (7-Zip on Windows; double-click on Mac). You get a <code>.sqlite</code> file.</li>
        <li>In the Hostinger file manager, open <code>app/storage</code> and rename the current database file as a safety copy.</li>
        <li>Upload the unzipped file and give it the database file name (<code><?= e(basename($dbFile)) ?></code>).</li>
        <li>Delete any <code>-wal</code> and <code>-shm</code> files next to it, then open the admin panel.</li>
      </ol>
      <p class="muted small">Keep a copy of important backups off the server too (for example on Google Drive).</p>
    </div>
  </div>
</div>
<?php admin_footer();
