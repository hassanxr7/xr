<?php
/** Search everything in the admin: shipments, clients, invoices, letters, staff, enquiries, articles. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$term = trim(get('q'));
$like = '%' . $term . '%';
$groups = [];
if (mb_strlen($term) >= 2) {
    $groups = [
        'Shipments' => array_map(fn ($r) => ['shipment.php?id=' . $r['id'], $r['tracking_no'], trim($r['origin'] . ' → ' . $r['destination'] . ' · ' . ($r['client'] ?? '') . ' · ' . (shipment_statuses()[$r['status']] ?? $r['status']), ' ·')],
            rows('SELECT s.*, c.name AS client FROM shipments s LEFT JOIN clients c ON c.id = s.client_id WHERE s.tracking_no LIKE ? OR s.container_no LIKE ? OR s.bl_awb LIKE ? OR s.vehicle LIKE ? OR s.origin LIKE ? OR s.destination LIKE ? OR s.cargo LIKE ? OR c.name LIKE ? ORDER BY s.id DESC LIMIT 20', array_fill(0, 8, $like))),
        'Clients' => array_map(fn ($r) => ['clients.php?id=' . $r['id'], $r['name'], trim($r['company'] . ' · ' . $r['email'] . ' · ' . $r['phone'], ' ·')],
            rows('SELECT * FROM clients WHERE name LIKE ? OR company LIKE ? OR email LIKE ? OR phone LIKE ? OR tax_id LIKE ? ORDER BY name LIMIT 20', array_fill(0, 5, $like))),
        'Invoices & quotations' => array_map(fn ($r) => ['invoice.php?id=' . $r['id'], $r['number'], ucfirst($r['kind']) . ' · ' . ($r['client'] ?? '') . ' · ' . money($r['total'], $r['currency']) . ' · ' . $r['status']],
            rows('SELECT i.*, c.name AS client FROM invoices i LEFT JOIN clients c ON c.id = i.client_id WHERE i.number LIKE ? OR c.name LIKE ? OR i.notes LIKE ? ORDER BY i.id DESC LIMIT 20', array_fill(0, 3, $like))),
        'Official letters' => array_map(fn ($r) => ['letter.php?id=' . $r['id'], $r['ref'], letter_type_title($r['type']) . ' · ' . $r['recipient_name'] . ' · ' . $r['status']],
            rows('SELECT * FROM letters WHERE ref LIKE ? OR verify_code LIKE ? OR recipient_name LIKE ? OR subject LIKE ? OR signer_name LIKE ? ORDER BY id DESC LIMIT 20', array_fill(0, 5, $like))),
        'Staff' => array_map(fn ($r) => ['staff.php?id=' . $r['id'], $r['name'], trim($r['position'] . ' · ' . $r['department'] . ' · ' . $r['phone'], ' ·')],
            rows('SELECT * FROM staff WHERE name LIKE ? OR position LIKE ? OR staff_no LIKE ? OR phone LIKE ? OR email LIKE ? OR id_number LIKE ? ORDER BY name LIMIT 20', array_fill(0, 6, $like))),
        'Enquiries & partners' => array_map(fn ($r) => ['enquiries.php?id=' . $r['id'], ($r['company'] !== '' ? $r['company'] . ' — ' : '') . $r['name'], (enquiry_kinds()[$r['kind']] ?? $r['kind']) . ' · ' . $r['email'] . ' · ' . fmt_date($r['created_at'], 'j M Y')],
            rows('SELECT * FROM enquiries WHERE name LIKE ? OR company LIKE ? OR email LIKE ? OR phone LIKE ? OR message LIKE ? ORDER BY id DESC LIMIT 20', array_fill(0, 5, $like))),
        'Articles' => array_map(fn ($r) => ['post.php?id=' . $r['id'], $r['title'], (post_categories()[$r['category']] ?? '') . ' · ' . $r['status']],
            rows('SELECT * FROM posts WHERE title LIKE ? OR body LIKE ? ORDER BY id DESC LIMIT 20', array_fill(0, 2, $like))),
    ];
    $groups = array_filter($groups);
}
admin_header('Search', '');
?>
<div class="card">
  <form method="get" class="filters bare"><input type="search" name="q" value="<?= e($term) ?>" placeholder="Tracking no., container, client, letter reference, staff name, email…" autofocus style="flex:1"><button class="btn btn-accent">Search</button></form>
  <?php if ($term !== '' && mb_strlen($term) < 2): ?><p class="muted">Type at least 2 characters.</p><?php endif; ?>
  <?php if (mb_strlen($term) >= 2 && !$groups): ?><p class="empty">Nothing found for “<?= e($term) ?>”.</p><?php endif; ?>
</div>
<?php foreach ($groups as $title => $items): ?>
  <div class="card">
    <h2><?= e($title) ?> <small class="muted">(<?= count($items) ?>)</small></h2>
    <ul class="results"><?php foreach ($items as [$href, $main, $sub]): ?><li><a class="strong" href="<?= e($href) ?>"><?= e($main) ?></a> <span class="muted small"><?= e($sub) ?></span></li><?php endforeach; ?></ul>
  </div>
<?php endforeach; ?>
<?php admin_footer();
