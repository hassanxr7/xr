<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/bootstrap.php';
header('X-Robots-Tag: noindex, nofollow');
start_session();
if (current_user()) {
    redirect('admin/');
}
$error = '';
$step2 = !empty($_SESSION['pending_uid']) && ($_SESSION['pending_at'] ?? 0) > time() - 300;
if (get('restart') === '1') {
    unset($_SESSION['pending_uid'], $_SESSION['pending_at'], $_SESSION['pending_next']);
    redirect('admin/login.php');
}

/** Finishes sign-in once the password (and, if on, the authenticator code) are right. */
function finish_login(array $u, string $next): never
{
    unset($_SESSION['pending_uid'], $_SESSION['pending_at'], $_SESSION['pending_next']);
    session_regenerate_id(true);
    $_SESSION['uid'] = (int) $u['id'];
    q('UPDATE users SET last_login_at = ? WHERE id = ?', [now(), $u['id']]);
    q('DELETE FROM login_attempts WHERE ip = ?', [client_ip()]);
    audit('login', $u['email'] . ((int) $u['totp_on'] === 1 ? ' (2-step)' : ''));
    redirect($next !== '' && str_starts_with($next, '/') && !str_starts_with($next, '//') ? base_url() . $next : 'admin/');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    q('DELETE FROM login_attempts WHERE created_at < ?', [date('Y-m-d H:i:s', time() - 900)]);
    $fails = (int) val('SELECT COUNT(*) FROM login_attempts WHERE ip = ?', [client_ip()]);
    if ($fails >= 8) {
        $error = 'Too many failed attempts. Wait 15 minutes and try again.';
    } elseif ($step2 && isset($_POST['code'])) {
        $u = row('SELECT * FROM users WHERE id = ? AND active = 1', [(int) $_SESSION['pending_uid']]);
        if ($u && totp_verify(secret_decrypt((string) $u['totp_secret']), post('code'))) {
            finish_login($u, (string) ($_SESSION['pending_next'] ?? ''));
        }
        insert('login_attempts', ['ip' => client_ip(), 'email' => $u['email'] ?? '', 'created_at' => now()]);
        $error = 'That code is not right. Use the newest 6-digit code from your authenticator app.';
    } else {
        $email = post('email');
        $u = row('SELECT * FROM users WHERE email = ? AND active = 1', [$email]);
        if ($u && password_verify((string) ($_POST['password'] ?? ''), $u['password_hash'])) {
            if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
                q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash((string) $_POST['password'], PASSWORD_DEFAULT), $u['id']]);
            }
            if ((int) $u['totp_on'] === 1 && $u['totp_secret'] !== '') {
                session_regenerate_id(true);
                $_SESSION['pending_uid'] = (int) $u['id'];
                $_SESSION['pending_at'] = time();
                $_SESSION['pending_next'] = get('next');
                redirect('admin/login.php');
            }
            finish_login($u, get('next'));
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
  <?php if ($step2): ?>
  <form method="post" action="<?= e(url('admin/login.php')) ?>">
    <?= csrf_field() ?>
    <p><strong>Two-step sign-in.</strong> Open your authenticator app (Google Authenticator, Microsoft Authenticator, Authy…) and enter the 6-digit code for <em>Libdex Admin</em>.</p>
    <label class="fld"><span>Code</span><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" maxlength="7" required autofocus autocomplete="one-time-code" class="otp"></label>
    <button class="btn btn-accent btn-block" type="submit">Verify and sign in</button>
  </form>
  <p class="muted small"><a href="?restart=1">← Sign in with another account</a> · Lost your phone? Ask another administrator to turn off two-step sign-in for you.</p>
  <?php else: ?>
  <form method="post">
    <?= csrf_field() ?>
    <label class="fld"><span>Email</span><input type="email" name="email" required autofocus autocomplete="username" value="<?= e(post('email')) ?>"></label>
    <label class="fld"><span>Password</span><input type="password" name="password" required autocomplete="current-password"></label>
    <button class="btn btn-accent btn-block" type="submit">Sign in</button>
  </form>
  <?php endif; ?>
  <p class="muted small"><a href="<?= e(url('')) ?>">← Back to libdexltd.com</a></p>
</div>
</body></html>
