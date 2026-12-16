<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/bootstrap.php';
start_session();
if (current_user()) {
    audit('logout');
}
$_SESSION = [];
session_destroy();
redirect('admin/login.php');
