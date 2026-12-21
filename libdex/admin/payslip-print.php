<?php
/** Prints a payslip on the company letterhead (A4, Print → Save as PDF), with a QR code for verification. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$p = row('SELECT * FROM payslips WHERE id = ?', [(int) get('id', '0')]);
if (!$p) {
    redirect('admin/payslips.php');
}
$embed = get('embed') === '1';
if (!$embed) {
    audit('payslip.print', $p['ref']);
}
render_payslip($p, [
    'letterhead' => get('lh') !== '0', 'guides' => get('guides') === '1', 'embed' => $embed,
    'back' => url('admin/payslip.php?id=' . $p['id']), 'keep' => ['id' => $p['id']],
]);
