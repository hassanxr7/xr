<?php
declare(strict_types=1);
require __DIR__ . '/_layout.php';
$me = require_login();

$self = get('me') === '1' || !is_admin();
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $action = post('action');
    if ($action === 'password') {
        $cur = (string) ($_POST['current'] ?? '');
        $new = (string) ($_POST['new'] ?? '');
        if (!password_verify($cur, $me['password_hash'])) {
            flash('The current password is wrong.', 'bad');
        } elseif (strlen($new) < 10) {
            flash('The new password must have at least 10 characters.', 'bad');
        } else {
            q('UPDATE users SET password_hash = ?, name = ? WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), post('name') ?: $me['name'], $me['id']]);
            audit('user.password');
            flash('Password changed.');
        }
        redirect('admin/users.php?me=1');
    }
    if ($action === 'totp_start') {
        $_SESSION['totp_pending'] = totp_new_secret();
        redirect('admin/users.php?me=1#twostep');
    }
    if ($action === 'totp_enable' && !empty($_SESSION['totp_pending'])) {
        if (totp_verify($_SESSION['totp_pending'], post('code'))) {
            q('UPDATE users SET totp_secret = ?, totp_on = 1 WHERE id = ?', [secret_encrypt($_SESSION['totp_pending']), $me['id']]);
            unset($_SESSION['totp_pending']);
            audit('user.2fa_on');
            flash('Two-step sign-in is on. From now on you need your password and a code from the app.');
        } else {
            flash('That code is not right. Check that the phone clock is correct and use the newest code.', 'bad');
        }
        redirect('admin/users.php?me=1#twostep');
    }
    if ($action === 'totp_cancel') {
        unset($_SESSION['totp_pending']);
        redirect('admin/users.php?me=1');
    }
    if ($action === 'totp_disable') {
        if (!password_verify((string) ($_POST['current'] ?? ''), $me['password_hash'])) {
            flash('The password is wrong.', 'bad');
        } else {
            q("UPDATE users SET totp_secret = '', totp_on = 0 WHERE id = ?", [$me['id']]);
            audit('user.2fa_off');
            flash('Two-step sign-in is off.');
        }
        redirect('admin/users.php?me=1#twostep');
    }
    if (!is_admin()) {
        redirect('admin/');
    }
    if ($action === 'totp_reset' && (int) post('id') !== (int) $me['id']) {
        q("UPDATE users SET totp_secret = '', totp_on = 0 WHERE id = ?", [(int) post('id')]);
        audit('user.2fa_reset', post('id'));
        flash('Two-step sign-in was turned off for that account. Ask the person to turn it on again.');
    }
    if ($action === 'create') {
        $email = post('email');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen((string) $_POST['password']) < 10 || post('name') === '') {
            flash('Enter a name, a valid email and a password of at least 10 characters.', 'bad');
        } elseif (val('SELECT 1 FROM users WHERE email = ?', [$email])) {
            flash('That email already has an account.', 'bad');
        } else {
            insert('users', ['name' => post('name'), 'email' => $email, 'password_hash' => password_hash((string) $_POST['password'], PASSWORD_DEFAULT), 'role' => post('role') === 'admin' ? 'admin' : 'staff', 'active' => 1, 'created_at' => now()]);
            audit('user.create', $email);
            flash('Account created for ' . $email . '.');
        }
    }
    if ($action === 'toggle' && (int) post('id') !== (int) $me['id']) {
        q('UPDATE users SET active = 1 - active WHERE id = ?', [(int) post('id')]);
        audit('user.toggle', post('id'));
    }
    if ($action === 'reset' && strlen((string) $_POST['password']) >= 10) {
        q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash((string) $_POST['password'], PASSWORD_DEFAULT), (int) post('id')]);
        audit('user.reset', post('id'));
        flash('Password reset.');
    }
    redirect('admin/users.php');
}
admin_header($self ? 'My profile' : 'Admin users', $self ? '' : 'users');
?>
<div class="grid g2">
  <?php if (!$self): ?>
  <div class="card">
    <h2>Accounts</h2>
    <table class="t"><tr><th>Name</th><th>Role</th><th>Last sign-in</th><th></th></tr>
    <?php foreach (rows('SELECT * FROM users ORDER BY role, name') as $usr): ?><tr>
      <td class="strong"><?= e($usr['name']) ?><?= (int) $usr['totp_on'] === 1 ? ' <span class="st st-active" title="Two-step sign-in is on">2-step</span>' : '' ?><br><small class="muted"><?= e($usr['email']) ?></small></td>
      <td><?= e($usr['role']) ?><?= $usr['active'] ? '' : ' ' . status_badge('cancelled', 'Disabled') ?></td>
      <td class="nowrap"><?= e(fmt_date($usr['last_login_at'], 'j M Y H:i')) ?></td>
      <td class="actions"><?php if ((int) $usr['id'] !== (int) $me['id']): ?>
        <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $usr['id'] ?>"><button class="btn btn-sm" name="action" value="toggle"><?= $usr['active'] ? 'Disable' : 'Enable' ?></button></form>
        <?php if ((int) $usr['totp_on'] === 1): ?><form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $usr['id'] ?>"><button class="btn btn-sm" name="action" value="totp_reset" data-confirm="Turn off two-step sign-in for this account (for example, a lost phone)?">Reset 2-step</button></form><?php endif; ?>
        <details style="display:inline-block"><summary class="btn btn-sm">Reset password</summary><form method="post"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $usr['id'] ?>"><input type="password" name="password" minlength="10" placeholder="New password" required style="padding:6px;margin:6px 0"><button class="btn btn-sm" name="action" value="reset">Set</button></form></details>
      <?php endif; ?></td>
    </tr><?php endforeach; ?></table>
  </div>
  <div class="card">
    <h2>Add an account</h2>
    <p class="muted small"><strong>Admin</strong>: everything, including settings and deleting. <strong>Staff</strong>: shipments, clients, letters, invoices and enquiries.</p>
    <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="create">
      <?= f_text('name', 'Full name', '', ['required' => true]) ?>
      <?= f_text('email', 'Email', '', ['type' => 'email', 'required' => true]) ?>
      <?= f_text('password', 'Password (min. 10 characters)', '', ['type' => 'password', 'required' => true]) ?>
      <?= f_select('role', 'Role', ['staff' => 'Staff', 'admin' => 'Admin'], 'staff') ?>
      <button class="btn btn-accent">Create account</button>
    </form>
  </div>
  <?php endif; ?>
  <div class="card">
    <h2>My account</h2>
    <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="password">
      <?= f_text('name', 'Name', $me['name']) ?>
      <?= f_text('current', 'Current password', '', ['type' => 'password', 'required' => true]) ?>
      <?= f_text('new', 'New password (min. 10 characters)', '', ['type' => 'password', 'required' => true]) ?>
      <button class="btn btn-primary">Change password</button>
    </form>
  </div>
  <div class="card" id="twostep">
    <h2><?= icon('shield', 18) ?> Two-step sign-in</h2>
    <?php if ((int) $me['totp_on'] === 1): ?>
      <p><?= status_badge('active', 'On') ?> Signing in needs your password <strong>and</strong> a 6-digit code from your authenticator app.</p>
      <details><summary class="btn btn-sm">Turn off</summary>
        <form method="post" style="margin-top:10px"><?= csrf_field() ?><input type="hidden" name="action" value="totp_disable">
          <?= f_text('current', 'Your password', '', ['type' => 'password', 'required' => true]) ?>
          <button class="btn btn-danger btn-sm">Turn off two-step sign-in</button>
        </form>
      </details>
    <?php elseif (!empty($_SESSION['totp_pending'])): $sec = $_SESSION['totp_pending']; ?>
      <ol class="small">
        <li>Install an authenticator app on your phone: Google Authenticator, Microsoft Authenticator or Authy.</li>
        <li>In the app, add an account and scan this QR code:</li>
      </ol>
      <div class="totp-qr" data-qr="<?= e(totp_uri($sec, $me['email'])) ?>"></div>
      <p class="small muted">Cannot scan? Enter this key by hand: <code class="mono"><?= e(trim(chunk_split($sec, 4, ' '))) ?></code></p>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="totp_enable">
        <?= f_text('code', '3. Enter the 6-digit code the app shows', '', ['required' => true, 'maxlength' => '7', 'pattern' => '[0-9 ]{6,7}']) ?>
        <div class="form-actions"><button class="btn btn-accent">Confirm and turn on</button>
          <button class="btn btn-ghost" name="action" value="totp_cancel" formnovalidate>Cancel</button></div>
      </form>
      <script src="<?= e(asset('js/vendor/qrcode.js')) ?>"></script>
      <script>document.querySelectorAll('[data-qr]').forEach(function (el) { var q = qrcode(0, 'M'); q.addData(el.dataset.qr); q.make(); el.innerHTML = q.createSvgTag({cellSize: 5, margin: 2, scalable: true}); });</script>
    <?php else: ?>
      <p><?= status_badge('draft', 'Off') ?> Protect the admin panel even if someone learns your password: after the password you also enter a code from your phone.</p>
      <form method="post"><?= csrf_field() ?><button class="btn btn-primary" name="action" value="totp_start">Set up two-step sign-in</button></form>
    <?php endif; ?>
  </div>
</div>
<?php admin_footer();
