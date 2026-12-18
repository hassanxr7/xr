<?php
/** Libdex admin — shared layout and form helpers. */
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/bootstrap.php';
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');

function admin_nav(): array
{
    return [
        'index' => ['Dashboard', 'chart', 'index.php'],
        'shipments' => ['Shipments', 'ship', 'shipments.php'],
        'clients' => ['Clients', 'building', 'clients.php'],
        'invoices' => ['Invoices & quotes', 'doc', 'invoices.php'],
        'letters' => ['Official letters', 'stamp', 'letters.php'],
        'staff' => ['Staff', 'users', 'staff.php'],
        'payslips' => ['Payslips', 'cash', 'payslips.php'],
        'leave' => ['Leave register', 'leave', 'leave.php'],
        'enquiries' => ['Enquiries & partners', 'mail', 'enquiries.php'],
        'posts' => ['News & guides', 'doc', 'posts.php'],
        'jobs' => ['Careers', 'users', 'jobs.php'],
        'media' => ['Media library', 'box', 'media.php'],
        'seo' => ['SEO centre', 'search', 'seo.php'],
        'settings' => ['Website & company', 'globe', 'settings.php'],
        'users' => ['Admin users', 'shield', 'users.php'],
        'backups' => ['Backups', 'box', 'backups.php'],
        'activity' => ['Activity log', 'clock', 'activity.php'],
    ];
}

function admin_header(string $title, string $active = ''): void
{
    $u = current_user();
    if ($u) {
        try {
            backup_auto();
        } catch (Throwable $e) {
            error_log('Automatic backup: ' . $e->getMessage());
        }
    }
    $newEnq = (int) val("SELECT COUNT(*) FROM enquiries WHERE status = 'new'");
    ?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title><?= e($title) ?> · Libdex Admin</title>
<link rel="icon" href="<?= e(url('assets/img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="stylesheet" href="<?= e(asset('css/admin.css')) ?>">
</head><body class="admin">
<aside class="side" id="side">
  <a class="side-brand" href="<?= e(url('admin/')) ?>"><img src="<?= e(url('assets/img/logo-white.svg')) ?>" alt="Libdex" width="150" height="40"><span>Admin</span></a>
  <nav>
    <?php foreach (admin_nav() as $k => [$label, $ic, $href]): if (in_array($k, ['users', 'backups'], true) && !is_admin()) continue; ?>
      <a href="<?= e(url('admin/' . $href)) ?>" class="<?= $active === $k ? 'on' : '' ?>"><?= icon($ic, 19) ?> <span><?= e($label) ?></span><?php if ($k === 'enquiries' && $newEnq): ?><b class="badge"><?= $newEnq ?></b><?php endif; ?></a>
    <?php endforeach; ?>
  </nav>
  <div class="side-foot">
    <a href="<?= e(url('')) ?>" target="_blank"><?= icon('globe', 17) ?> View website</a>
    <a href="https://itrackzen.net" target="_blank" rel="noopener"><?= icon('gps', 17) ?> iTrackzen</a>
  </div>
</aside>
<div class="main">
  <header class="topnav">
    <button class="side-toggle" type="button" aria-label="Menu"><?= icon('menu', 22) ?></button>
    <h1><?= e($title) ?></h1>
    <form class="gsearch" action="<?= e(url('admin/search.php')) ?>" method="get" role="search"><?= icon('search', 16) ?><input type="search" name="q" placeholder="Search shipments, clients, letters…" value="<?= e($_GET['q'] ?? '') ?>" aria-label="Search the admin"></form>
    <div class="me">
      <a class="btn btn-sm btn-accent" href="<?= e(url('admin/letter.php')) ?>"><?= icon('doc', 16) ?> <span>New letter</span></a>
      <a class="btn btn-sm hide-sm" href="<?= e(url('admin/shipment.php')) ?>"><?= icon('ship', 16) ?> New shipment</a>
      <span class="who"><?= e($u['name'] ?? '') ?> <small><?= e($u['role'] ?? '') ?></small></span>
      <a class="btn btn-sm btn-ghost" href="<?= e(url('admin/users.php?me=1')) ?>">Profile</a>
      <a class="btn btn-sm btn-ghost" href="<?= e(url('admin/logout.php')) ?>">Sign out</a>
    </div>
  </header>
  <div class="content">
  <?php foreach (flash() as [$t, $m]): ?><div class="alert <?= e($t) ?>"><?= e($m) ?></div><?php endforeach; ?>
<?php
}

function admin_footer(): void
{
    ?>
  </div>
  <footer class="afoot">Libdex Admin · v<?= e(APP_VERSION) ?> · <?= e(date('l j F Y')) ?></footer>
</div>
<script src="<?= e(asset('js/admin.js')) ?>" defer></script>
</body></html>
<?php
}

/* ---------- form helpers ---------- */

function f_text(string $name, string $label, $value = '', array $o = []): string
{
    $type = $o['type'] ?? 'text';
    $attrs = '';
    foreach (['placeholder', 'step', 'min', 'max', 'maxlength', 'list', 'pattern'] as $a) {
        if (isset($o[$a])) {
            $attrs .= ' ' . $a . '="' . e($o[$a]) . '"';
        }
    }
    if (!empty($o['required'])) {
        $attrs .= ' required';
    }
    return '<label class="fld ' . e($o['class'] ?? '') . '"><span>' . e($label) . (!empty($o['required']) ? ' *' : '') . '</span><input type="' . e($type) . '" name="' . e($name) . '" value="' . e((string) $value) . '"' . $attrs . '>' . (isset($o['help']) ? '<small>' . e($o['help']) . '</small>' : '') . '</label>';
}

function f_area(string $name, string $label, $value = '', array $o = []): string
{
    return '<label class="fld ' . e($o['class'] ?? '') . '"><span>' . e($label) . (!empty($o['required']) ? ' *' : '') . '</span><textarea name="' . e($name) . '" rows="' . (int) ($o['rows'] ?? 4) . '"' . (!empty($o['required']) ? ' required' : '') . (isset($o['placeholder']) ? ' placeholder="' . e($o['placeholder']) . '"' : '') . '>' . e((string) $value) . '</textarea>' . (isset($o['help']) ? '<small>' . e($o['help']) . '</small>' : '') . '</label>';
}

/** $options: [value => label] or a list of values. */
function f_select(string $name, string $label, array $options, $value = '', array $o = []): string
{
    $isList = array_is_list($options);
    $h = '<label class="fld ' . e($o['class'] ?? '') . '"><span>' . e($label) . (!empty($o['required']) ? ' *' : '') . '</span><select name="' . e($name) . '"' . (!empty($o['required']) ? ' required' : '') . (isset($o['id']) ? ' id="' . e($o['id']) . '"' : '') . '>';
    if (isset($o['empty'])) {
        $h .= '<option value="">' . e($o['empty']) . '</option>';
    }
    foreach ($options as $k => $v) {
        $val = $isList ? $v : $k;
        $h .= '<option value="' . e((string) $val) . '"' . ((string) $val === (string) $value ? ' selected' : '') . '>' . e((string) $v) . '</option>';
    }
    return $h . '</select>' . (isset($o['help']) ? '<small>' . e($o['help']) . '</small>' : '') . '</label>';
}

/** Rank picker: the list of positions plus "Other…", which shows a free-text box. */
function f_position(string $name, string $label, string $value = '', bool $required = false): string
{
    $list = positions();
    $isOther = $value !== '' && !in_array($value, $list, true);
    $h = '<div class="fld pos-pick"><span>' . e($label) . ($required ? ' *' : '') . '</span><select data-pos-for="' . e($name) . '"' . ($required ? ' required' : '') . '><option value="">— choose —</option>';
    foreach ($list as $p) {
        $h .= '<option' . ($p === $value ? ' selected' : '') . '>' . e($p) . '</option>';
    }
    $h .= '<option value="__other"' . ($isOther ? ' selected' : '') . '>Other (type it)…</option></select>';
    $h .= '<input type="text" name="' . e($name) . '" value="' . e($value) . '" class="pos-input' . ($isOther ? ' show' : '') . '" placeholder="Type the position"' . ($required ? ' required' : '') . '></div>';
    return $h;
}

function status_badge(string $status, ?string $label = null): string
{
    return '<span class="st st-' . e($status) . '">' . e($label ?? ucfirst(str_replace('_', ' ', $status))) . '</span>';
}

function pager(int $total, int $per, int $page, array $keep = []): string
{
    $pages = (int) ceil($total / $per);
    if ($pages <= 1) {
        return '';
    }
    $h = '<nav class="pager">';
    for ($i = 1; $i <= $pages; $i++) {
        if ($pages > 12 && $i > 2 && $i < $pages - 1 && abs($i - $page) > 2) {
            if (!str_ends_with($h, '…')) {
                $h .= '…';
            }
            continue;
        }
        $h .= '<a class="' . ($i === $page ? 'on' : '') . '" href="?' . e(http_build_query($keep + ['p' => $i])) . '">' . $i . '</a>';
    }
    return $h . '</nav>';
}

function entity_options(): array
{
    return array_map(fn ($e) => $e['name'] . ($e['country'] ? ' (' . $e['country'] . ')' : ''), entities());
}

function signer_suggestions(): string
{
    $names = rows("SELECT DISTINCT signer_name AS n FROM letters WHERE signer_name <> '' UNION SELECT DISTINCT signer_name FROM invoices WHERE signer_name <> '' LIMIT 50");
    $h = '<datalist id="signers">';
    foreach (leaders() as $l) {
        $h .= '<option value="' . e($l['name']) . '">';
    }
    foreach ($names as $r) {
        $h .= '<option value="' . e($r['n']) . '">';
    }
    return $h . '</datalist>';
}

/** Sends a CSV file (opens in Excel) and stops. */
function csv_download(string $filename, array $head, array $rows): never
{
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . preg_replace('~[^\w.-]~', '', $filename) . '"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // UTF-8 marker so Excel shows Somali/Amharic names correctly
    fputcsv($out, $head);
    foreach ($rows as $r) {
        // Cells starting with = + - @ could run as formulas in Excel.
        fputcsv($out, array_map(fn ($v) => is_string($v) && preg_match('~^[=+\-@]~', $v) ? "'" . $v : $v, $r));
    }
    fclose($out);
    audit('export.csv', $filename);
    exit;
}
