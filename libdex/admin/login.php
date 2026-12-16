<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/bootstrap.php';
header('X-Robots-Tag: noindex, nofollow');
start_session();
if (current_user()) {
    redirect('admin/');
}
$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $email = post('email');
    q('DELETE FROM login_attempts WHERE created_at < ?', [date('Y-m-d H:i:s', time() - 900)]);
    $fails = (int) val('SELECT COUNT(*) FROM login_attempts WHERE ip = ?', [client_ip()]);
    if ($fails >= 8) {
        $error = 'Too many failed attempts. Wait 15 minutes and try again.';
    } else {
        $u = row('SELECT * FROM users WHERE email = ? AND active = 1', [$email]);
        if ($u && password_verify((string) ($_POST['password'] ?? ''), $u['password_hash'])) {
            session_regenerate_id(true);
            $_SESSION['uid'] = (int) $u['id'];
            q('UPDATE users SET last_login_at = ? WHERE id = ?', [now(), $u['id']]);
            q('DELETE FROM login_attempts WHERE ip = ?', [client_ip()]);
            if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
                q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash((string) $_POST['password'], PASSWORD_DEFAULT), $u['id']]);
            }
            audit('login', $u['email']);
            $next = get('next');
            redirect($next !== '' && str_starts_with($next, '/') && !str_starts_with($next, '//') ? base_url() . $next : 'admin/');
        }
        insert('login_attempts', ['ip' => client_ip(), 'email' => $email, 'created_at' => now()]);
        $error = 'Wrong email or password.';
    }
}
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Sign in · Libdex Admin</title><link rel="icon" href="<?= e(url('assets/img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="stylesheet" href="<?= e(asset('css/admin.css')) ?>"></head>
<body class="login-page">
<div class="login-box">
  <img src="<?= e(url('assets/img/logo.svg')) ?>" alt="Libdex" width="190" height="50">
  <h1>Admin sign in</h1>
  <p class="muted">Libdex Ltd · Libdex Merchants Ltd · Libdex Import and Export Ltd · iTrackzen</p>
  <?php if (get('installed')): ?><div class="alert ok">Installation complete. Sign in with the account you just created, then delete the <code>install</code> folder.</div><?php endif; ?>
  <?php if ($error): ?><div class="alert bad"><?= e($error) ?></div><?php endif; ?>
  <form method="post">
    <?= csrf_field() ?>
    <label class="fld"><span>Email</span><input type="email" name="email" required autofocus autocomplete="username" value="<?= e(post('email')) ?>"></label>
    <label class="fld"><span>Password</span><input type="password" name="password" required autocomplete="current-password"></label>
    <button class="btn btn-accent btn-block" type="submit">Sign in</button>
  </form>
  <p class="muted small"><a href="<?= e(url('')) ?>">← Back to libdexltd.com</a></p>
</div>
</body></html>
