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
    if (!is_admin()) {
        redirect('admin/');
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
      <td class="strong"><?= e($usr['name']) ?><br><small class="muted"><?= e($usr['email']) ?></small></td>
      <td><?= e($usr['role']) ?><?= $usr['active'] ? '' : ' ' . status_badge('cancelled', 'Disabled') ?></td>
      <td class="nowrap"><?= e(fmt_date($usr['last_login_at'], 'j M Y H:i')) ?></td>
      <td class="actions"><?php if ((int) $usr['id'] !== (int) $me['id']): ?>
        <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $usr['id'] ?>"><button class="btn btn-sm" name="action" value="toggle"><?= $usr['active'] ? 'Disable' : 'Enable' ?></button></form>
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
</div>
<?php admin_footer();
