<?php
/**
 * Official letters: 1) choose the type, 2) answer the questions, 3) the letter is written for you —
 * check or edit it, 4) issue and print. Only the signature and the company stamp are added by hand.
 */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
$u = require_login();

$types = letter_types();
$id = (int) get('id', '0');
$letter = $id ? row('SELECT * FROM letters WHERE id = ?', [$id]) : null;
if ($id && !$letter) {
    redirect('admin/letters.php');
}
$type = $letter['type'] ?? get('type');
$regen = $letter && (get('regen') === '1');

/** Saves the leave in the leave register (once per letter). */
function record_leave(int $letterId, string $type, array $f): void
{
    if (!in_array($type, ['leave_approval', 'leave_notice'], true) || !lf($f, 'start_date') || !lf($f, 'end_date')) {
        return;
    }
    [$days] = leave_days(lf($f, 'start_date'), lf($f, 'end_date'), lf($f, 'day_rule', 'Working days (Mon–Fri)'));
    $data = [
        'staff_id' => (int) lf($f, 'person') ?: null,
        'person_name' => person_full($f),
        'position' => lf($f, 'person_position'),
        'leave_type' => lf($f, 'leave_type', 'Annual Leave'),
        'start_date' => lf($f, 'start_date'),
        'end_date' => lf($f, 'end_date'),
        'days' => $days,
        'acting_name' => lf($f, 'acting_name'),
        'letter_id' => $letterId,
    ];
    $existing = val('SELECT id FROM leave_records WHERE letter_id = ? OR (person_name = ? AND start_date = ?)', [$letterId, $data['person_name'], $data['start_date']]);
    if ($existing) {
        update('leave_records', $data, (int) $existing);
    } else {
        insert('leave_records', $data + ['created_at' => now()]);
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $action = post('action');

    if ($action === 'generate' && isset($types[$type])) {
        // Collect the answers
        $f = [];
        foreach ($types[$type]['fields'] as $fd) {
            $f[$fd[0]] = post($fd[0], '');
        }
        foreach ($types[$type]['fields'] as $fd) {
            if (!field_active($fd, $f)) {
                $f[$fd[0]] = ''; // hidden by the form: not part of this letter
            }
        }
        $entityKey = isset(entities()[post('entity')]) ? post('entity') : 'libdex';
        $common = [
            'entity' => $entityKey,
            'letter_date' => post('letter_date') ?: date('Y-m-d'),
            'signer_name' => post('signer_name'),
            'signer_title' => post('signer_title'),
            'second_signer_name' => post('second_signer_name'),
            'second_signer_title' => post('second_signer_title'),
            'cc' => post('cc'),
            'confidential' => post('confidential') ? 1 : 0,
        ];
        $missing = [];
        foreach ($types[$type]['fields'] as $fd) {
            if (!empty($fd[4]) && $f[$fd[0]] === '' && field_active($fd, $f)) {
                $missing[] = $fd[2];
            }
        }
        if ($type === 'employment_confirmation') {
            if (($f['confirm_as'] ?? '') === 'Employee' && $f['person_position'] === '') {
                $missing[] = 'Position';
            }
            if (($f['still_employed'] ?? '') === 'No longer employed' && $f['end_date'] === '') {
                $missing[] = 'Last day of employment';
            }
            if (($f['leave_start'] ?? '') !== '' xor ($f['leave_end'] ?? '') !== '') {
                $missing[] = 'both leave dates (from and until)';
            }
        }
        if (!empty($types[$type]['personal'])) {
            // a personal letter is signed by the applicant, not by the company
            $common['signer_name'] = trim($f['person_name'] ?? ''); // your own name, without Mr./Ms.
            $common['signer_title'] = $f['person_position'] ?? '';
            $common['second_signer_name'] = $common['second_signer_title'] = $common['cc'] = '';
            if (($f['course_start'] ?? '') !== '' && ($f['course_end'] ?? '') !== '' && $f['course_end'] < $f['course_start']) {
                $missing[] = 'a course end date after the start date';
            }
            if (($f['leave_start'] ?? '') !== '' xor ($f['leave_end'] ?? '') !== '') {
                $missing[] = 'both leave dates (from and until)';
            }
            if (($f['return_by'] ?? '') !== '' && ($f['course_end'] ?? '') !== '' && $f['return_by'] < $f['course_end']) {
                $missing[] = 'a return date after the course ends';
            }
        }
        if ($type !== 'board_resolution' && ($common['signer_name'] === '' || $common['signer_title'] === '')) {
            $missing[] = 'Signed by — name and position';
        }
        if ($missing) {
            flash('Please fill in: ' . implode(', ', $missing), 'bad');
            $_SESSION['letter_old'] = $f + $common;
            redirect('admin/letter.php?' . ($letter ? 'id=' . $letter['id'] . '&regen=1' : 'type=' . $type));
        }
        $c = compose_letter($type, $f, entity($entityKey));
        $f['closing'] = $c['closing'];
        $row = $common + [
            'type' => $type,
            'staff_id' => (int) ($f['person'] ?? 0) ?: null,
            'recipient_name' => $c['recipient'],
            'recipient_block' => $c['recipient_block'],
            'subject' => $c['subject'],
            'body' => $c['body'],
            'fields' => json_encode($f, JSON_UNESCAPED_UNICODE),
            'updated_at' => now(),
        ];
        if ($letter && $letter['status'] === 'draft') {
            if ($letter['entity'] !== $entityKey) {
                $row['ref'] = letter_ref($entityKey, $type);
            }
            update('letters', $row, (int) $letter['id']);
            $lid = (int) $letter['id'];
            audit('letter.regenerate', $letter['ref']);
        } else {
            $row += ['ref' => letter_ref($entityKey, $type), 'verify_code' => verify_code(), 'status' => 'draft', 'created_by' => $u['id'], 'created_at' => now()];
            $lid = insert('letters', $row);
            audit('letter.create', $row['ref'] . ' ' . $type);
        }
        record_leave($lid, $type, $f);
        flash('The letter is ready. Check the text, then click “Issue & print”.');
        redirect('admin/letter.php?id=' . $lid);
    }

    if ($letter && $action === 'save' && $letter['status'] === 'draft') {
        $f = json_decode($letter['fields'], true) ?: [];
        $f['closing'] = post('closing');
        $entityKey = isset(entities()[post('entity')]) ? post('entity') : $letter['entity'];
        $upd = [
            'entity' => $entityKey,
            'letter_date' => post('letter_date') ?: $letter['letter_date'],
            'recipient_block' => post('recipient_block'),
            'subject' => post('subject'),
            'body' => post('body'),
            'signer_name' => post('signer_name'),
            'signer_title' => post('signer_title'),
            'second_signer_name' => post('second_signer_name'),
            'second_signer_title' => post('second_signer_title'),
            'cc' => post('cc'),
            'confidential' => post('confidential') ? 1 : 0,
            'fields' => json_encode($f, JSON_UNESCAPED_UNICODE),
            'updated_at' => now(),
        ];
        if ($entityKey !== $letter['entity']) {
            $upd['ref'] = letter_ref($entityKey, $letter['type']);
        }
        if ($letter['type'] !== 'board_resolution' && ($upd['signer_name'] === '' || $upd['signer_title'] === '')) {
            flash('Enter the name and position of the person who signs.', 'bad');
            redirect('admin/letter.php?id=' . $letter['id']);
        }
        update('letters', $upd, (int) $letter['id']);
        audit('letter.edit', $letter['ref']);
        if (post('then') === 'issue') {
            q("UPDATE letters SET status = 'issued', issued_at = ? WHERE id = ?", [now(), $letter['id']]);
            audit('letter.issue', $letter['ref']);
            redirect('admin/letter-print.php?id=' . $letter['id']);
        }
        flash('Saved.');
        redirect('admin/letter.php?id=' . $letter['id']);
    }

    if ($letter && $action === 'revoke' && $letter['status'] === 'issued') {
        q("UPDATE letters SET status = 'revoked', revoked_at = ?, revoke_reason = ? WHERE id = ?", [now(), post('reason'), $letter['id']]);
        audit('letter.revoke', $letter['ref'] . ' ' . post('reason'));
        flash('The letter is revoked. The verification page now says it is no longer valid.');
        redirect('admin/letter.php?id=' . $letter['id']);
    }
    if ($letter && $action === 'reopen' && $letter['status'] === 'issued' && is_admin()) {
        q("UPDATE letters SET status = 'draft', issued_at = NULL WHERE id = ?", [$letter['id']]);
        audit('letter.reopen', $letter['ref']);
        flash('The letter is a draft again and can be edited. Issue it again when done.');
        redirect('admin/letter.php?id=' . $letter['id']);
    }
    if ($letter && $action === 'duplicate') {
        $copy = $letter;
        unset($copy['id']);
        $copy['ref'] = letter_ref($letter['entity'], $letter['type']);
        $copy['verify_code'] = verify_code();
        $copy['status'] = 'draft';
        $copy['issued_at'] = $copy['revoked_at'] = null;
        $copy['revoke_reason'] = '';
        $copy['letter_date'] = date('Y-m-d');
        $copy['created_by'] = $u['id'];
        $copy['created_at'] = $copy['updated_at'] = now();
        $nid = insert('letters', $copy);
        audit('letter.duplicate', $letter['ref'] . ' → ' . $copy['ref']);
        flash('Copy created as ' . $copy['ref'] . '.');
        redirect('admin/letter.php?id=' . $nid);
    }
    if ($letter && $action === 'delete' && $letter['status'] === 'draft') {
        q('DELETE FROM leave_records WHERE letter_id = ?', [$letter['id']]);
        q('DELETE FROM letters WHERE id = ?', [$letter['id']]);
        audit('letter.delete', $letter['ref']);
        flash('Draft deleted.');
        redirect('admin/letters.php');
    }
    redirect('admin/letter.php' . ($letter ? '?id=' . $letter['id'] : ''));
}

$signerMap = [];
foreach (leaders() as $l) {
    $signerMap[$l['name']] = $l['sign'];
}
foreach (rows("SELECT name, position FROM staff WHERE status <> 'left' AND position <> ''") as $s) {
    $signerMap[$s['name']] = $s['position'];
}

/* ---------------- step 1: choose the type ---------------- */
if (!$letter && !isset($types[$type])) {
    admin_header('New official letter', 'letters');
    ?>
<div class="card">
  <h2>What kind of letter?</h2>
  <p class="muted">Choose a type. You answer a few questions and the full letter is written on the company letterhead, with reference number, date and a QR verification code. After printing, only the <strong>signature</strong> and the <strong>company stamp</strong> are added by hand.</p>
  <?php $groups = [];
  foreach ($types as $k => $t) {
      $groups[$t['group']][$k] = $t;
  }
  foreach ($groups as $g => $list): ?>
    <h3 class="type-group"><?= e($g) ?></h3>
    <div class="types">
      <?php foreach ($list as $k => $t): ?>
        <a class="type" href="?type=<?= e($k) ?>"><?= icon($t['icon'], 24) ?><span><strong><?= e($t['title']) ?></strong><small><?= e($t['desc']) ?></small></span></a>
      <?php endforeach; ?>
    </div>
  <?php endforeach; ?>
</div>
<?php
    admin_footer();
    exit;
}

/* ---------------- step 2: the questions ---------------- */
if (!$letter || $regen) {
    start_session();
    $old = $_SESSION['letter_old'] ?? null;
    unset($_SESSION['letter_old']);
    if (!$old && $letter) {
        $old = (json_decode($letter['fields'], true) ?: []) + $letter;
    }
    $old = $old ?: [];
    if (!$old && ($st = row('SELECT * FROM staff WHERE id = ?', [(int) get('staff', '0')]))) {
        $old = ['person' => $st['id'], 'person_title' => $st['title'], 'person_name' => $st['name'], 'person_position' => $st['position'], 'department' => $st['department'], 'id_number' => $st['id_number'], 'entity' => $st['entity']];
        if ((float) $st['salary'] > 0) {
            $amt = rtrim(rtrim(number_format((float) $st['salary'], 2, '.', ''), '0'), '.');
            $old += $type === 'employment_confirmation'
                ? ['salary' => $amt, 'currency' => $st['salary_currency'] ?: 'USD']
                : ['salary' => ($st['salary_currency'] ?: 'USD') . ' ' . number_format((float) $st['salary'], 2)];
        }
    }
    $t = $types[$type];
    $staff = rows("SELECT * FROM staff WHERE status <> 'left' ORDER BY name");
    $ceo = leaders()['hassan'];
    admin_header(($letter ? 'Rewrite ' . $letter['ref'] : 'New letter') . ' — ' . $t['title'], 'letters');
    ?>
<form method="post" data-type="<?= e($type) ?>">
  <?= csrf_field() ?><input type="hidden" name="action" value="generate">
  <div class="grid g-main">
    <div class="card">
      <div class="card-head"><h2><?= icon($t['icon'], 20) ?> <?= e($t['title']) ?></h2><a class="btn btn-sm" href="letter.php">Change type</a></div>
      <p class="muted"><?= e($t['desc']) ?></p>
      <div class="form-grid">
      <?php foreach ($t['fields'] as $fd):
          [$name, $kind, $label] = $fd;
          $def = $fd[3] ?? '';
          $req = !empty($fd[4]);
          $val = (string) ($old[$name] ?? $def);
          $full = in_array($kind, ['textarea'], true) ? 'full' : '';
          if (!empty($fd[6])) {
              echo '<div class="cond" data-show="' . e(json_encode($fd[6])) . '">';
          }
          switch ($kind) {
              case 'person':
                  if (!$staff) {
                      echo '<div class="fld full"><span>' . e($label) . '</span><small>No staff yet — type the details below, or <a href="staff.php">add staff</a> to pick them here next time.</small></div>';
                      break;
                  }
                  echo '<label class="fld full"><span>' . e($label) . '</span><select name="person" data-staff-fill="1"><option value="">— type the details below —</option>';
                  foreach ($staff as $s) {
                      echo '<option value="' . (int) $s['id'] . '" data-name="' . e($s['name']) . '" data-title="' . e($s['title']) . '" data-pos="' . e($s['position']) . '" data-dept="' . e($s['department']) . '" data-idno="' . e($s['id_number']) . '" data-start="' . e((string) $s['start_date']) . '" data-salary="' . ((float) $s['salary'] > 0 ? e(rtrim(rtrim(number_format((float) $s['salary'], 2, '.', ''), '0'), '.')) : '') . '" data-cur="' . e((string) $s['salary_currency']) . '"' . ((string) $s['id'] === $val ? ' selected' : '') . '>' . e($s['name'] . ' — ' . $s['position']) . '</option>';
                  }
                  echo '</select></label>';
                  break;
              case 'honorific':
                  echo f_select($name, $label, honorifics(), $val);
                  break;
              case 'position':
                  echo f_position($name, $label, $val, $req);
                  break;
              case 'select':
                  echo f_select($name, $label, $fd[5], $val, ['required' => $req]);
                  break;
              case 'textarea':
                  echo f_area($name, $label, $val, ['required' => $req, 'rows' => 3, 'class' => 'full']);
                  break;
              case 'date':
                  echo f_text($name, $label, $val, ['type' => 'date', 'required' => $req]);
                  break;
              case 'number':
                  echo f_text($name, $label, $val, ['type' => 'number', 'min' => '0', 'required' => $req]);
                  break;
              default:
                  echo f_text($name, $label, $val, ['required' => $req]);
          }
          if (!empty($fd[6])) {
              echo '</div>';
          }
      endforeach; ?>
      </div>
    </div>
    <div>
      <div class="card">
        <?php $personal = !empty($types[$type]['personal']); ?>
        <h2><?= $personal ? 'Company &amp; date' : 'Letterhead &amp; signature' ?></h2>
        <?= f_select('entity', $personal ? 'Company named in the letter' : 'Issued by (letterhead)', entity_options(), $old['entity'] ?? 'libdex') ?>
        <?= f_text('letter_date', 'Date of the letter', $old['letter_date'] ?? date('Y-m-d'), ['type' => 'date']) ?>
        <?php if ($personal): ?>
          <p class="muted small">This is your own letter. It prints on plain paper with your name and address at the top — no company letterhead, reference number or QR code — and you sign it yourself. Only write facts you can prove with your documents.</p>
        <?php elseif ($type !== 'board_resolution'): ?>
          <label class="fld"><span>Signed by — full name *</span><input name="signer_name" list="signers" required value="<?= e($old['signer_name'] ?? '') ?>" placeholder="Type the name of the person who signs" data-signer="<?= e(json_encode($signerMap)) ?>" data-title-field="signer_title"></label>
          <?= f_position('signer_title', 'Signed by — position / rank', (string) ($old['signer_title'] ?? ''), true) ?>
          <details <?= !empty($old['second_signer_name']) ? 'open' : '' ?>><summary class="muted small">Add a second signature (optional)</summary>
            <label class="fld" style="margin-top:10px"><span>Second signer — name</span><input name="second_signer_name" list="signers" value="<?= e($old['second_signer_name'] ?? '') ?>" data-signer="<?= e(json_encode($signerMap)) ?>" data-title-field="second_signer_title"></label>
            <?= f_position('second_signer_title', 'Second signer — position', (string) ($old['second_signer_title'] ?? '')) ?>
          </details>
        <?php else: ?>
          <p class="muted small">A board resolution gets signature lines for every director: <?= e(implode(', ', array_map(fn ($l) => $l['name'], board()))) ?>.</p>
        <?php endif; ?>
        <?php if (!$personal): ?>
        <?= f_area('cc', 'Copy to (cc) — one per line, optional', $old['cc'] ?? '', ['rows' => 2]) ?>
        <label class="check"><input type="checkbox" name="confidential" value="1" <?= !empty($old['confidential']) ? 'checked' : '' ?>> Mark as CONFIDENTIAL (hides the name on the public verification page)</label>
        <?php endif; ?>
        <?= signer_suggestions() ?>
        <button class="btn btn-accent btn-block" type="submit"><?= icon('doc', 16) ?> Write the letter</button>
        <p class="muted small" style="margin-top:10px">Next you can read and change every word before issuing.</p>
      </div>
    </div>
  </div>
</form>
<?php
    admin_footer();
    exit;
}

/* ---------------- step 3: check, edit, issue ---------------- */
$f = json_decode($letter['fields'], true) ?: [];
$draft = $letter['status'] === 'draft';
admin_header('Letter ' . $letter['ref'], 'letters');
?>
<div class="grid g2">
  <div>
    <div class="card">
      <div class="card-head">
        <h2><?= e(letter_type_title($letter['type'])) ?> <?= status_badge($letter['status']) ?></h2>
        <span class="muted small">Ref <strong><?= e($letter['ref']) ?></strong> · Verify code <strong><?= e($letter['verify_code']) ?></strong></span>
      </div>
      <?php if ($draft): ?>
      <form method="post">
        <?= csrf_field() ?><input type="hidden" name="action" value="save">
        <div class="form-grid">
          <?= f_select('entity', 'Letterhead', entity_options(), $letter['entity']) ?>
          <?= f_text('letter_date', 'Date', $letter['letter_date'], ['type' => 'date']) ?>
        </div>
        <?php if (!in_array($letter['type'], ['memo', 'board_resolution'], true)): ?>
          <?= f_area('recipient_block', 'Addressed to', $letter['recipient_block'], ['rows' => 3]) ?>
        <?php endif; ?>
        <?= f_text('subject', 'Subject', $letter['subject']) ?>
        <?= f_area('body', 'Text of the letter', $letter['body'], ['rows' => 18, 'help' => 'Empty line = new paragraph · line starting with "- " = bullet · **text** = bold']) ?>
        <?php if (!in_array($letter['type'], ['memo', 'board_resolution'], true)): ?>
          <?= f_select('closing', 'Closing', ['Yours sincerely', 'Yours faithfully', 'Best regards', 'Respectfully'], $f['closing'] ?? 'Yours sincerely') ?>
        <?php else: ?><input type="hidden" name="closing" value=""><?php endif; ?>
        <?php if ($letter['type'] !== 'board_resolution'): ?>
        <fieldset><legend>Signature</legend>
          <div class="form-grid">
            <label class="fld"><span>Signed by — name *</span><input name="signer_name" list="signers" required value="<?= e($letter['signer_name']) ?>" data-signer="<?= e(json_encode($signerMap)) ?>" data-title-field="signer_title"></label>
            <?= f_position('signer_title', 'Position / rank', $letter['signer_title'], true) ?>
            <label class="fld"><span>Second signer (optional)</span><input name="second_signer_name" list="signers" value="<?= e($letter['second_signer_name']) ?>" data-signer="<?= e(json_encode($signerMap)) ?>" data-title-field="second_signer_title"></label>
            <?= f_position('second_signer_title', 'Second signer position', $letter['second_signer_title']) ?>
          </div>
        </fieldset>
        <?php else: ?><input type="hidden" name="signer_name" value="Board of Directors"><input type="hidden" name="signer_title" value="Directors"><?php endif; ?>
        <?= f_area('cc', 'Copy to (cc)', $letter['cc'], ['rows' => 2]) ?>
        <label class="check"><input type="checkbox" name="confidential" value="1" <?= $letter['confidential'] ? 'checked' : '' ?>> Confidential</label>
        <?= signer_suggestions() ?>
        <div class="form-actions">
          <button class="btn btn-accent" name="then" value="issue" data-confirm="<?= !empty($types[$letter['type']]['personal']) ? 'Finalise this letter? It is locked for editing and the DRAFT mark is removed.' : 'Issue this letter? It becomes official, is locked for editing and can be verified online.' ?>"><?= icon('stamp', 16) ?> Issue &amp; print</button>
          <button class="btn btn-primary" name="then" value="save">Save draft</button>
          <a class="btn" href="letter-print.php?id=<?= (int) $letter['id'] ?>" target="_blank">Preview</a>
          <a class="btn" href="?id=<?= (int) $letter['id'] ?>&regen=1">Change answers &amp; rewrite</a>
        </div>
      </form>
      <form method="post" style="margin-top:10px"><?= csrf_field() ?><button class="btn btn-danger btn-sm" name="action" value="delete" data-confirm="Delete this draft?">Delete draft</button></form>
      <?php else: ?>
        <dl class="dl">
          <dt>Letterhead</dt><dd><?= e(entity($letter['entity'])['name']) ?></dd>
          <dt>Date</dt><dd><?= e(fmt_date($letter['letter_date'])) ?></dd>
          <dt>Subject</dt><dd><?= e($letter['subject']) ?></dd>
          <dt>Concerning</dt><dd><?= e($letter['recipient_name'] ?: '—') ?></dd>
          <dt>Signed by</dt><dd><?= e($letter['signer_name']) ?>, <?= e($letter['signer_title']) ?><?= $letter['second_signer_name'] ? ' and ' . e($letter['second_signer_name']) . ', ' . e($letter['second_signer_title']) : '' ?></dd>
          <dt>Issued</dt><dd><?= e(fmt_date($letter['issued_at'], 'j M Y H:i')) ?></dd>
          <?php if ($letter['status'] === 'revoked'): ?><dt>Revoked</dt><dd><?= e(fmt_date($letter['revoked_at'], 'j M Y H:i')) ?> — <?= e($letter['revoke_reason']) ?></dd><?php endif; ?>
        </dl>
        <div class="form-actions" style="margin-top:16px">
          <a class="btn btn-accent" href="letter-print.php?id=<?= (int) $letter['id'] ?>" target="_blank"><?= icon('doc', 16) ?> Print / PDF</a>
          <a class="btn" href="<?= e(url('verify?code=' . $letter['verify_code'])) ?>" target="_blank">Public verification page</a>
          <form method="post" style="display:inline"><?= csrf_field() ?><button class="btn" name="action" value="duplicate">Duplicate as new draft</button></form>
          <?php if ($letter['status'] === 'issued' && is_admin()): ?><form method="post" style="display:inline"><?= csrf_field() ?><button class="btn" name="action" value="reopen" data-confirm="Turn this issued letter back into a draft? Printed copies keep the same reference and code.">Re-open for editing</button></form><?php endif; ?>
        </div>
        <?php if ($letter['status'] === 'issued'): ?>
        <form method="post" class="card" style="margin-top:18px;background:#fff8f8">
          <?= csrf_field() ?><input type="hidden" name="action" value="revoke">
          <h3>Revoke this letter</h3>
          <p class="muted small">Use this if the letter was cancelled or replaced. Anyone who checks the code will see that it is no longer valid.</p>
          <?= f_text('reason', 'Reason', '', ['required' => true]) ?>
          <button class="btn btn-danger" data-confirm="Revoke this letter?">Revoke</button>
        </form>
        <?php endif; ?>
      <?php endif; ?>
    </div>
  </div>
  <div class="card" style="padding:0;overflow:hidden">
    <iframe src="letter-print.php?id=<?= (int) $letter['id'] ?>&embed=1" title="Letter preview" style="width:100%;height:900px;border:0;display:block"></iframe>
  </div>
</div>
<?php admin_footer();
