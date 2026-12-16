<?php
/** Careers — job openings shown on /careers (and in Google Jobs). Applications arrive in Enquiries. */
declare(strict_types=1);
require __DIR__ . '/_layout.php';
require_login();

$edit = get('id') !== '' || get('new') !== '';
$id = (int) get('id', '0');
$j = $id ? row('SELECT * FROM jobs WHERE id = ?', [$id]) : null;
$errors = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $action = post('action', 'save');
    if ($action === 'delete' && $j && is_admin()) {
        q('DELETE FROM jobs WHERE id = ?', [$j['id']]);
        audit('job.delete', $j['title']);
        flash('Position deleted.');
        redirect('admin/jobs.php');
    }
    $d = [
        'title' => trim(post('title')),
        'slug' => substr(slugify(post('slug') !== '' ? post('slug') : post('title') . ' ' . post('city')), 0, 90),
        'entity' => isset(entities()[post('entity')]) ? post('entity') : 'libdex',
        'department' => trim(post('department')),
        'city' => trim(post('city')),
        'country' => trim(post('country')) ?: 'Kenya',
        'employment_type' => isset(employment_types()[post('employment_type')]) ? post('employment_type') : 'FULL_TIME',
        'summary' => trim(post('summary')),
        'description' => trim(str_replace("\r", '', post('description'))),
        'requirements' => trim(str_replace("\r", '', post('requirements'))),
        'how_to_apply' => trim(str_replace("\r", '', post('how_to_apply'))),
        'salary_min' => post('salary_min') !== '' ? (float) post('salary_min') : null,
        'salary_max' => post('salary_max') !== '' ? (float) post('salary_max') : null,
        'salary_currency' => post('salary_currency') ?: 'KES',
        'salary_unit' => in_array(post('salary_unit'), ['MONTH', 'YEAR', 'DAY', 'HOUR'], true) ? post('salary_unit') : 'MONTH',
        'closes_at' => post('closes_at') ?: null,
        'updated_at' => now(),
    ];
    if ($d['title'] === '' || $d['description'] === '') {
        $errors[] = 'Write the job title and the description.';
    }
    if (val('SELECT COUNT(*) FROM jobs WHERE slug = ? AND id <> ?', [$d['slug'], $j['id'] ?? 0])) {
        $d['slug'] .= '-' . date('ym');
    }
    $d['status'] = match ($action) {
        'open' => 'open',
        'close' => 'closed',
        'draft' => 'draft',
        default => $j['status'] ?? 'draft',
    };
    if ($d['status'] === 'open' && empty($j['posted_at'])) {
        $d['posted_at'] = date('Y-m-d');
    }
    if ($errors) {
        $j = array_merge($j ?? [], $d);
        $edit = true;
    } else {
        if ($j) {
            update('jobs', $d, (int) $j['id']);
            $jid = (int) $j['id'];
        } else {
            $d['created_at'] = now();
            $jid = insert('jobs', $d);
        }
        audit('job.' . $action, $d['title']);
        if ($d['status'] !== 'draft') {
            indexnow_ping(['careers/' . $d['slug'], 'careers']);
        }
        flash($d['status'] === 'open' ? 'Saved — the position is open on the website.' : 'Saved.');
        redirect('admin/jobs.php?id=' . $jid);
    }
}

if ($edit) {
    $j = $j ?? ['title' => '', 'slug' => '', 'entity' => 'merchants', 'department' => '', 'city' => 'Nairobi', 'country' => 'Kenya', 'employment_type' => 'FULL_TIME', 'summary' => '', 'description' => '', 'requirements' => '', 'how_to_apply' => '', 'salary_min' => null, 'salary_max' => null, 'salary_currency' => 'KES', 'salary_unit' => 'MONTH', 'status' => 'draft', 'closes_at' => null];
    $apps = !empty($j['id']) ? (int) val("SELECT COUNT(*) FROM enquiries WHERE kind = 'application' AND extra LIKE ?", ['%"job_id":' . (int) $j['id'] . ',%']) : 0;
    admin_header(!empty($j['id']) ? 'Edit position' : 'New position', 'jobs');
    ?>
<p><a href="jobs.php">← All positions</a><?php if (!empty($j['id']) && $j['status'] !== 'draft'): ?> · <a href="<?= e(url('careers/' . $j['slug'])) ?>" target="_blank">View on the website</a><?php endif; ?><?php if ($apps): ?> · <a href="enquiries.php?kind=application"><?= $apps ?> application<?= $apps === 1 ? '' : 's' ?></a><?php endif; ?></p>
<?php if ($errors): ?><div class="alert bad"><?= implode('<br>', array_map('e', $errors)) ?></div><?php endif; ?>
<form method="post">
<?= csrf_field() ?>
<div class="grid g-main">
  <div class="card">
    <label class="fld"><span>Job title *</span><input name="title" value="<?= e($j['title']) ?>" required maxlength="120" data-slug-src placeholder="e.g. Customs Clearing Officer"></label>
    <input type="hidden" name="slug" value="<?= e($j['slug']) ?>">
    <?= f_area('summary', 'One-sentence summary', $j['summary'], ['rows' => 2]) ?>
    <?= f_area('description', 'About the job — duties and what the person will do *', $j['description'], ['rows' => 10, 'help' => 'Use "- " for bullet points and "## " for headings.']) ?>
    <?= f_area('requirements', 'Requirements (education, experience, skills, languages)', $j['requirements'], ['rows' => 7]) ?>
    <?= f_area('how_to_apply', 'Extra instructions for applying (optional)', $j['how_to_apply'], ['rows' => 3, 'placeholder' => 'The application form is always shown. Add anything else here, e.g. documents to bring.']) ?>
  </div>
  <div>
    <div class="card">
      <h2>Publish</h2>
      <p>Status: <?= status_badge(['open' => 'closed', 'closed' => 'cancelled', 'draft' => 'draft'][$j['status']] ?? 'draft', ucfirst($j['status'])) ?></p>
      <div class="form-actions">
        <?php if ($j['status'] !== 'open'): ?><button class="btn btn-accent" name="action" value="open">Open position</button><?php else: ?><button class="btn btn-accent" name="action" value="save">Update</button><button class="btn" name="action" value="close">Close position</button><?php endif; ?>
        <?php if ($j['status'] === 'draft'): ?><button class="btn" name="action" value="draft">Save draft</button><?php endif; ?>
        <?php if (!empty($j['id']) && is_admin()): ?><button class="btn btn-danger" name="action" value="delete" formnovalidate data-confirm="Delete this position?">Delete</button><?php endif; ?>
      </div>
      <p class="small muted">Open positions appear on <a href="<?= e(url('careers')) ?>" target="_blank">libdexltd.com/careers</a> and can appear in Google’s job search.</p>
    </div>
    <div class="card">
      <h2>Details</h2>
      <?= f_select('entity', 'Hiring company', entity_options(), $j['entity']) ?>
      <?= f_text('department', 'Department', $j['department'], ['placeholder' => 'e.g. Operations']) ?>
      <div class="form-grid">
        <?= f_text('city', 'City', $j['city']) ?>
        <?= f_text('country', 'Country', $j['country']) ?>
      </div>
      <?= f_select('employment_type', 'Type', employment_types(), $j['employment_type']) ?>
      <?= f_text('closes_at', 'Closing date', $j['closes_at'] ?? '', ['type' => 'date']) ?>
      <fieldset><legend>Salary (optional — Google shows it in job search)</legend>
        <div class="form-grid">
          <?= f_text('salary_min', 'From', $j['salary_min'] ?? '', ['type' => 'number', 'step' => 'any']) ?>
          <?= f_text('salary_max', 'To', $j['salary_max'] ?? '', ['type' => 'number', 'step' => 'any']) ?>
          <?= f_select('salary_currency', 'Currency', ['KES' => 'KES', 'ETB' => 'ETB', 'USD' => 'USD'], $j['salary_currency']) ?>
          <?= f_select('salary_unit', 'Per', ['MONTH' => 'Month', 'YEAR' => 'Year', 'DAY' => 'Day', 'HOUR' => 'Hour'], $j['salary_unit']) ?>
        </div>
      </fieldset>
    </div>
  </div>
</div>
</form>
<?php
    admin_footer();
    exit;
}

$list = rows("SELECT j.*, (SELECT COUNT(*) FROM enquiries e WHERE e.kind = 'application' AND e.extra LIKE '%\"job_id\":' || j.id || ',%') AS apps FROM jobs j ORDER BY (status = 'open') DESC, id DESC");
admin_header('Careers', 'jobs');
?>
<div class="card">
  <div class="card-head"><h2>Positions</h2><a class="btn btn-accent" href="jobs.php?new=1"><?= icon('users', 16) ?> New position</a></div>
  <?php if (!$list): ?><p class="empty">No positions yet. When you open one, it appears on the Careers page and applications arrive in <a href="enquiries.php?kind=application">Enquiries → Job applications</a>.</p><?php else: ?>
  <table class="t"><tr><th>Position</th><th>Company</th><th>Location</th><th>Closes</th><th class="right">Applications</th><th>Status</th></tr>
    <?php foreach ($list as $r): ?><tr>
      <td><a class="strong" href="jobs.php?id=<?= (int) $r['id'] ?>"><?= e($r['title']) ?></a><br><small class="muted"><?= e(employment_types()[$r['employment_type']] ?? '') ?></small></td>
      <td><?= e(entity($r['entity'])['name']) ?></td>
      <td><?= e(trim($r['city'] . ', ' . $r['country'], ', ')) ?></td>
      <td class="nowrap"><?= e(fmt_date($r['closes_at'], 'j M Y')) ?></td>
      <td class="right"><a href="enquiries.php?kind=application"><?= (int) $r['apps'] ?></a></td>
      <td><?= status_badge(['open' => 'closed', 'closed' => 'cancelled', 'draft' => 'draft'][$r['status']] ?? 'draft', ucfirst($r['status'])) ?></td>
    </tr><?php endforeach; ?>
  </table>
  <?php endif; ?>
</div>
<?php admin_footer();
