<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$i = invoice_full('i.id = ?', [(int) get('id', '0')]);
if (!$i) {
    redirect('admin/invoices.php');
}
render_invoice($i, ['letterhead' => get('lh') !== '0', 'guides' => get('guides') === '1', 'back' => url('admin/invoice.php?id=' . $i['id']), 'keep' => ['id' => $i['id']]]);
