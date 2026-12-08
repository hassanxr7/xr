<?php
/**
 * The Guardia — AdSense readiness: install the trust pages, focus the sections, import the original guides for review,
 * take copied and AI-persona stories off the public site, complete author profiles, and check everything.
 */
require __DIR__ . '/_init.php';
require dirname(__DIR__) . '/app/adsense/lib.php';

require_role('admin');

if (is_post()) {
    csrf_check();
    $do = (string) input('do');
    if (strpos($do, 'undo-') === 0) {
        $_POST['what'] = substr($do, 5);
        $do = 'undo';
    }
    try {
        switch ($do) {
            case 'pages':
                flash('success', 'Policy pages installed or updated: ' . ads_install_pages() . '.');
                break;
            case 'categories':
                flash('success', 'Sections updated: ' . ads_setup_categories() . ' changes.');
                break;
            case 'guides':
                $uid = (int) input('author_id');
                if (!val("SELECT 1 FROM users WHERE id = ? AND status = 'active' AND email NOT LIKE '%@agents.invalid'", [$uid])) {
                    throw new RuntimeException('Choose the real editor who will review and sign the guides.');
                }
                $r = ads_import_guides($uid, 'pending');
                flash('success', "{$r['created']} guides added as “Waiting for review” ({$r['skipped']} already there). Review, edit and publish each one in Stories.");
                break;
            case 'links':
                $unb = ads_unbreak_guides();
                flash('success', 'Links between guides refreshed in ' . ads_fix_guide_links() . ' articles.' . ($unb ? " $unb guides removed from the Breaking bar." : ''));
                break;
            case 'suggest':
                foreach (ads_suggested_description() as $k => $v) {
                    save_setting($k, $v);
                }
                content_changed();
                flash('success', 'Tagline and description updated.');
                break;
            case 'imported':
                flash('success', fmt_num(ads_hide_imported()) . ' imported stories taken off the public site (kept as drafts). Automatic imports paused.');
                break;
            case 'ai':
                flash('success', ads_pause_ai() . ' AI newsroom stories moved to “Waiting for review”. Automatic AI publishing paused.');
                break;
            case 'undo':
                $what = (string) input('what');
                if (in_array($what, ['pages', 'categories', 'guides', 'imported', 'ai'], true)) {
                    flash('success', 'Undone: ' . ads_undo($what) . ' changes.');
                }
                break;
            case 'site':
                foreach (['tagline', 'site_description', 'footer_note', 'founding_year'] as $k) {
                    save_setting($k, trim((string) input($k)));
                }
                content_changed();
                flash('success', 'Site description saved.');
                break;
            case 'author':
                $uid = (int) input('user_id');
                $u = row('SELECT * FROM users WHERE id = ?', [$uid]);
                if (!$u) {
                    throw new RuntimeException('User not found.');
                }
                $data = ['name' => trim((string) input('name')) ?: $u['name'], 'title' => trim((string) input('title')) ?: null, 'bio' => trim((string) input('bio')) ?: null];
                if (!empty($_FILES['avatar']['name'])) {
                    $mid = media_save_upload($_FILES['avatar'], ['alt' => $data['name']]);
                    if ($m = media($mid)) {
                        $data['avatar'] = ltrim(substr(media_url($m, 400), strlen(base_url())), '/');
                    }
                }
                update('users', $data, 'id = ?', [$uid]);
                content_changed();
                flash('success', 'Author profile saved: ' . $data['name'] . '.');
                break;
        }
        audit('adsense ' . $do, (string) input('what'));
    } catch (Throwable $e) {
        flash('error', $e->getMessage());
    }
    redirect('admin/adsense.php' . ($do === 'author' ? '#authors' : ''));
}

$checks = ads_checks();
$ok = count(array_filter($checks, fn ($c) => $c[0] === 'ok'));
$fails = count(array_filter($checks, fn ($c) => $c[0] === 'fail'));
$people = rows("SELECT * FROM users WHERE status = 'active' AND email NOT LIKE '%@agents.invalid' ORDER BY role = 'admin' DESC, name");
$guides = ads_guides();
$inDb = (int) val("SELECT COUNT(*) FROM articles WHERE external_id LIKE 'guide:%'");
$guidesPublished = (int) val("SELECT COUNT(*) FROM articles WHERE external_id LIKE 'guide:%' AND status = 'published'");
$importedPublic = (int) val("SELECT COUNT(*) FROM articles WHERE status = 'published' AND " . ads_imported_sql());
$aiPublic = (int) val("SELECT COUNT(*) FROM articles WHERE status = 'published' AND " . ads_ai_sql());
$broken = ads_broken_links();
$icon = ['ok' => '✔', 'warn' => '!', 'fail' => '✖'];
$undo = fn (string $what) => ads_done($what) ? '<button class="a-btn a-btn-sm js-confirm" name="do" value="undo-' . e($what) . '" data-confirm="Undo these changes?">↶ Undo</button>' : '';
admin_header('AdSense readiness');
?>
<style>
.ar-check{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)}
.ar-check b{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-size:13px;color:#fff}
.ar-ok b{background:var(--green)}.ar-warn b{background:var(--amber)}.ar-fail b{background:var(--red)}
.ar-check small{display:block;color:var(--muted)}
.ar-step{border-left:4px solid var(--line-2);padding-left:14px;margin:0 0 22px}
.ar-step.done{border-color:var(--green)}
.ar-score{font-size:42px;font-weight:700;line-height:1}
.ar-author{display:grid;grid-template-columns:96px 1fr;gap:16px;padding:14px 0;border-bottom:1px solid var(--line)}
.ar-author img,.ar-author .ph{width:96px;height:96px;border-radius:50%;object-fit:cover;background:var(--bg);display:grid;place-items:center;font-size:32px;color:var(--muted)}
@media (max-width:600px){.ar-author{grid-template-columns:1fr}}
</style>
<div class="page-head"><h1>AdSense readiness</h1><a class="a-btn" href="<?= e(url('')) ?>" target="_blank" rel="noopener">View site ↗</a></div>

<section class="card">
  <div class="card-head"><h2>Checklist</h2><div><span class="ar-score"><?= $ok ?></span> <span class="muted">/ <?= count($checks) ?> passed</span></div></div>
  <?php if ($fails): ?><p class="a-flash a-flash-error">Do not resubmit to AdSense yet: <?= $fails ?> check(s) still fail. Work through the steps below.</p>
  <?php else: ?><p class="a-flash a-flash-success">All required checks pass. Wait until the new articles are indexed in Google Search Console (usually 1–3 weeks), then request a review in AdSense.</p><?php endif; ?>
  <?php foreach ($checks as [$st, $title, $detail]): ?>
    <div class="ar-check ar-<?= $st ?>"><b><?= $icon[$st] ?></b><div><?= e($title) ?><?php if ($detail !== ''): ?><small><?= e($detail) ?></small><?php endif; ?></div></div>
  <?php endforeach; ?>
</section>

<section class="card">
  <h2>Steps</h2>

  <form method="post" class="ar-step<?= ads_done('pages') ? ' done' : '' ?>"><?= csrf_field() ?>
    <h3>1. Legal and trust pages</h3>
    <p>Installs About Us, Contact Us, Privacy Policy (with the AdSense cookie wording), Terms &amp; Conditions, Disclaimer, Editorial Policy, Cookie Policy, DMCA &amp; Copyright Policy and Write for Us, all linked in the footer. Company name, emails and address come from Settings. Existing versions are kept for undo; the old “Editorial standards” page redirects to the new Editorial Policy.</p>
    <button class="a-btn a-btn-primary" name="do" value="pages">Install / update pages</button> <?= $undo('pages') ?>
  </form>

  <form method="post" class="ar-step<?= ads_done('categories') ? ' done' : '' ?>"><?= csrf_field() ?>
    <h3>2. Focus the menu on five sections</h3>
    <p><?= e(implode(' · ', array_column(ads_focus_categories(), 0))) ?>. Other sections leave the menu and the home page; their pages still work.</p>
    <button class="a-btn a-btn-primary" name="do" value="categories">Apply sections</button> <?= $undo('categories') ?>
  </form>

  <form method="post" class="ar-step<?= $inDb ? ' done' : '' ?>"><?= csrf_field() ?>
    <h3>3. Original guides (<?= count($guides) ?>) — for human review</h3>
    <p>Adds <?= count($guides) ?> original long-form guides as <strong>“Waiting for review”</strong>. They are drafts written with AI assistance: a real editor must read, fact-check, improve and then publish each one under their own name (Stories → Waiting for review). Publish them over a few days rather than all at once.</p>
    <p class="hint">In the database: <?= $inDb ?> · published: <?= $guidesPublished ?></p>
    <div class="row-inline"><select name="author_id" class="pm-select"><option value="">The editor who reviews and signs them…</option>
      <?php foreach ($people as $p): ?><option value="<?= (int) $p['id'] ?>"><?= e($p['name']) ?> (<?= e($p['role']) ?>)</option><?php endforeach; ?></select>
      <button class="a-btn a-btn-primary" name="do" value="guides">Add guides for review</button> <?= $undo('guides') ?></div>
    <p><a class="a-btn a-btn-sm" href="<?= e(url('admin/articles.php?status=pending')) ?>">Open “Waiting for review”</a>
      <button class="a-btn a-btn-sm" name="do" value="links">Refresh links between guides</button> <span class="hint">(after publishing)</span></p>
  </form>

  <form method="post" class="ar-step<?= ads_done('imported') ? ' done' : '' ?>"><?= csrf_field() ?>
    <h3>4. Take copied and aggregated stories off the public site</h3>
    <p>Stories imported from other websites (DOJ press releases, RSS feeds) are summaries of someone else’s content. Google treats them as low-value, copied content. This moves them to drafts (nothing is deleted) and pauses automatic imports. Public now: <strong><?= fmt_num($importedPublic) ?></strong>.</p>
    <button class="a-btn a-btn-primary js-confirm" name="do" value="imported" data-confirm="Take <?= fmt_num($importedPublic) ?> imported stories off the public site?">Hide imported stories</button> <?= $undo('imported') ?>
  </form>

  <form method="post" class="ar-step<?= ads_done('ai') ? ' done' : '' ?>"><?= csrf_field() ?>
    <h3>5. Stop publishing under AI personas</h3>
    <p>Stories bylined Alex, Kristov Joi or David Mario look like fake authors to Google. This moves them to “Waiting for review”, hides the persona author pages and pauses automatic AI publishing. A real editor can then check, edit and publish good stories under their own name. Public now: <strong><?= fmt_num($aiPublic) ?></strong>.</p>
    <button class="a-btn a-btn-primary js-confirm" name="do" value="ai" data-confirm="Move <?= (int) $aiPublic ?> AI stories to review and pause the AI newsroom?">Pause AI publishing</button> <?= $undo('ai') ?>
  </form>

  <form method="post" class="ar-step"><?= csrf_field() ?>
    <h3>6. Honest site description</h3>
    <p>Only claim what is true. If the site launched recently, remove phrases like “since 2015”.</p>
    <?= field('tagline', 'Tagline', setting('tagline')) ?>
    <?= field('site_description', 'Site description (home page and search results)', setting('site_description'), 'textarea', ['rows' => 2]) ?>
    <?= field('footer_note', 'Footer note', setting('footer_note')) ?>
    <?= field('founding_year', 'Year the site started (shown in the footer and copyright line)', setting('founding_year'), 'number', ['min' => 1990, 'max' => date('Y')]) ?>
    <p class="hint">The logo image also contains “Since 2015”. If that is not true, ask for a new logo file.</p>
    <button class="a-btn" name="do" value="site">Save</button>
    <button class="a-btn" name="do" value="suggest" formnovalidate>Use suggested wording</button>
    <span class="hint">“<?= e(ads_suggested_description()['tagline']) ?>” · “<?= e(ads_suggested_description()['site_description']) ?>”</span>
  </form>
</section>

<section class="card" id="authors">
  <h2>7. Authors — real names, bios and photos</h2>
  <p class="hint">Every published article shows its author with a link to the author page. Use real people only, with a true bio (role, experience, areas they cover). Do not copy biographies.</p>
  <?php foreach ($people as $p): $count = (int) val("SELECT COUNT(*) FROM articles WHERE author_id = ? AND status = 'published'", [$p['id']]); ?>
    <form method="post" enctype="multipart/form-data" class="ar-author"><?= csrf_field() ?><input type="hidden" name="user_id" value="<?= (int) $p['id'] ?>">
      <div><?php if ($p['avatar']): ?><img src="<?= e(url($p['avatar'])) ?>" alt=""><?php else: ?><span class="ph"><?= e(mb_strtoupper(mb_substr($p['name'], 0, 1))) ?></span><?php endif; ?></div>
      <div>
        <div class="row-2"><?= field('name', 'Name', $p['name'], 'text', ['required' => true]) ?><?= field('title', 'Job title', $p['title'] ?? '', 'text', ['placeholder' => 'e.g. Editor, Legal Education']) ?></div>
        <?= field('bio', 'Bio (2–4 sentences)', $p['bio'] ?? '', 'textarea', ['rows' => 3]) ?>
        <label class="f"><span>Photo</span><input type="file" name="avatar" accept="image/jpeg,image/png,image/webp"></label>
        <p class="hint"><?= $count ?> published · <a href="<?= e(author_url($p)) ?>" target="_blank" rel="noopener">Author page ↗</a></p>
        <button class="a-btn" name="do" value="author">Save author</button>
      </div>
    </form>
  <?php endforeach; ?>
</section>

<?php if ($broken): ?>
<section class="card">
  <h2>Broken internal links (<?= count($broken) ?>)</h2>
  <div class="table-wrap"><table class="list"><thead><tr><th>Where</th><th>Link</th></tr></thead><tbody>
  <?php foreach (array_slice($broken, 0, 200) as [$where, $href]): ?><tr><td><?= e(str_limit($where, 80)) ?></td><td class="small"><?= e($href) ?></td></tr><?php endforeach; ?>
  </tbody></table></div>
</section>
<?php endif; ?>

<section class="card">
  <h2>Outside this dashboard</h2>
  <ol class="small">
    <li><strong>Google Search Console:</strong> add the property for your domain, paste the verification code in Settings → SEO, verify, then submit <code><?= e(abs_url('sitemap.xml')) ?></code>.</li>
    <li><strong>AdSense → Privacy &amp; messaging:</strong> turn on the consent message for visitors from the EEA, the UK and Switzerland.</li>
    <li><strong>Human review:</strong> read and correct every guide before publishing it; ideally a qualified person checks the legal and immigration guides. Add your own original articles too.</li>
    <li><strong>Wait, then resubmit:</strong> after the checklist passes and the articles are indexed (1–3 weeks), request a new review in AdSense.</li>
  </ol>
</section>
<?php admin_footer(); ?>
