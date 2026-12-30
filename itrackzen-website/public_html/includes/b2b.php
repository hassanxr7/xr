<?php
/**
 * Business-model wording shared by the whole website, and the one-time update of website content that was already saved
 * in the database (the JSON files in /data are only the first-run defaults, so a saved copy would otherwise keep the old text).
 */

/** A content value from the saved copy, or from the shipped default when the saved copy predates it. */
function cfg(string $doc, string $key, $fallback = null)
{
    $saved = data($doc);
    if (array_key_exists($key, $saved)) { return $saved[$key]; }
    $default = data_default($doc);
    return $default[$key] ?? $fallback;
}

/** The standard statements about who ITrackZen serves and how accounts are created. site.json -> b2b may override each one. */
function b2b(string $key): string
{
    static $d = [
        'statement' => 'ITrackZen is a business-to-business (B2B) GPS tracking and fleet management service for companies and organisations. Individual self-service subscriptions are not available.',
        'accounts' => 'Tracking accounts are provisioned by our authorised team for corporate customers after a written quotation is agreed. Submitting a form on this website does not create an account or activate a subscription.',
        'requirement' => 'All service plans require compatible physical GPS tracking devices installed in company vehicles, configured and activated by our authorized team. The mobile application is a companion tool for authorized corporate users to monitor their connected vehicles.',
        'hardware' => 'Every plan needs compatible GPS tracking equipment fitted to your vehicles, configuration of that equipment for the platform, and service activation by our team. The platform and the mobile app only display what those devices report.',
        'app' => 'The ITrackZen mobile app is a companion tool for authorised users of corporate customer accounts to monitor and manage the vehicles connected to their company\'s account. It is not used to register, buy or activate a subscription.',
    ];
    $custom = site('b2b.' . $key, '');
    return is_string($custom) && trim($custom) !== '' ? $custom : ($d[$key] ?? '');
}

/** A notice box. $keys: which statements to show, in order. */
function b2b_notice(array $keys = ['statement', 'accounts'], string $class = 'notice'): void
{
    echo '<div class="' . e($class) . ' reveal b2b-notice">' . icon('building') . '<p>';
    foreach ($keys as $i => $k) { echo ($i ? ' ' : '') . ($i === 0 ? '<strong>' . e(b2b($k)) . '</strong>' : e(b2b($k))); }
    echo '</p></div>';
}

/* ---------------------------------------------------------------- saved-content update */

const CONTENT_PATCH_REV = 4;

/** Run once per revision, from db(). Only documents that already have a saved copy are touched; each change is a normal content save, so the previous text stays in the version history. */
function content_patches_apply(PDO $pdo): void
{
    static $running = false;
    if ($running) { return; }
    $running = true;
    try {
        $rev = (int)($pdo->query("SELECT v FROM meta WHERE k='content_patch_rev'")->fetchColumn() ?: 0);
        if ($rev >= CONTENT_PATCH_REV) { return; }
        $ok = true;
        foreach (content_patch_docs() as $name => $patch) {
            try {
                $row = $pdo->prepare('SELECT body FROM content WHERE name=?'); $row->execute([$name]);
                $body = $row->fetchColumn();
                if ($body === false || $body === null) { continue; }   // never edited: the shipped file is already current
                $stored = json_decode((string)$body, true);
                if (!is_array($stored)) { continue; }
                $new = $patch($stored, data_default($name));
                if ($new !== $stored && !data_save($name, $new, 'system')) { $ok = false; }
            } catch (Throwable $e) { $ok = false; error_log('[ITrackZen] content patch ' . $name . ': ' . $e->getMessage()); }
        }
        if ($ok) {
            $pdo->prepare("DELETE FROM meta WHERE k='content_patch_rev'")->execute();
            $pdo->prepare("INSERT INTO meta (k, v) VALUES ('content_patch_rev', ?)")->execute([(string)CONTENT_PATCH_REV]);
        }
    } catch (Throwable $e) { error_log('[ITrackZen] content patches: ' . $e->getMessage()); }
    finally { $running = false; }
}

/** Path like "plans/[name=Starter]/tagline": keys, list positions and [field=value] selectors. */
function cp_tokens(string $path): array { return explode('/', $path); }

function cp_step(array $node, string $tok): ?array
{
    if (preg_match('/^\[(\w+)=(.*)\]$/u', $tok, $m)) {
        foreach ($node as $k => $item) { if (is_array($item) && ($item[$m[1]] ?? null) === $m[2]) { return [$k]; } }
        return null;
    }
    $key = ctype_digit($tok) ? (int)$tok : $tok;
    return array_key_exists($key, $node) ? [$key] : null;
}

function cp_get(array $doc, string $path)
{
    $cur = $doc;
    foreach (cp_tokens($path) as $tok) {
        if (!is_array($cur) || ($s = cp_step($cur, $tok)) === null) { return null; }
        $cur = $cur[$s[0]];
    }
    return $cur;
}

function cp_set(array &$doc, string $path, $value): bool
{
    $ref = &$doc;
    foreach (cp_tokens($path) as $i => $tok) {
        if (!is_array($ref)) { return false; }
        $s = cp_step($ref, $tok);
        if ($s === null) {
            if (preg_match('/^\[/', $tok)) { return false; }
            $s = [ctype_digit($tok) ? (int)$tok : $tok];
        }
        $ref = &$ref[$s[0]];
    }
    $ref = $value;
    return true;
}

/** Copy the listed paths from the shipped default into the saved copy. */
function cp_copy(array $stored, array $default, array $paths): array
{
    foreach ($paths as $p) { $v = cp_get($default, $p); if ($v !== null) { cp_set($stored, $p, $v); } }
    return $stored;
}

/** Insert default list items the saved copy lacks, after the item named $after (or at the end). */
function cp_insert_missing(array $stored, array $default, string $list, string $key, array $values, ?string $afterValue = null): array
{
    $have = array_column($stored[$list] ?? [], $key);
    foreach ($default[$list] ?? [] as $item) {
        if (!in_array($item[$key] ?? null, $values, true) || in_array($item[$key], $have, true)) { continue; }
        $pos = $afterValue === null ? count($stored[$list]) : array_search($afterValue, array_column($stored[$list], $key), true);
        $pos = $pos === false ? count($stored[$list]) : ($afterValue === null ? $pos : $pos + 1);
        array_splice($stored[$list], (int)$pos, 0, [$item]);
        $have[] = $item[$key];
        $afterValue = $item[$key];
    }
    return $stored;
}

/** Privacy: add the B2B paragraph at the top of "Who we are" when the saved copy lacks it. */
function cp_insert_text(array $s, array $d): array
{
    $para = $d['sections'][0]['p'][0] ?? '';
    foreach ($s['sections'] ?? [] as $i => $sec) {
        if (($sec['h'] ?? '') === 'Who we are' && $para !== '' && !in_array($para, $sec['p'], true) && str_contains($para, 'business-to-business')) { array_unshift($s['sections'][$i]['p'], $para); }
    }
    return $s;
}

function cp_replace_text(array $doc, array $pairs): array
{
    $s = json_encode($doc, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    foreach ($pairs as [$old, $new]) {
        $s = str_replace(substr(json_encode($old, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 1, -1), substr(json_encode($new, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 1, -1), $s);
    }
    $out = json_decode($s, true);
    return is_array($out) ? $out : $doc;
}

function content_patch_docs(): array
{
    return [
        'pricing' => fn($s, $d) => cp_copy($s, $d, ['intro', 'note', 'addons_text', 'model_heading', 'model_points', 'plans/[name=Starter]/tagline', 'plans/[name=Starter]/description',
            'plans/[name=Starter]/features', 'plans/[name=Enterprise]/cta']),
        'terms' => function ($s, $d) {
            $s = cp_copy($s, $d, ['intro', 'sections/[h=Eligibility and accounts]/p', 'sections/[h=The Services]/p', 'sections/[h=Hardware and third-party devices]/p', 'sections/[h=Fees and payment]/p', 'sections/[h=Equipment, configuration and service activation]/p', 'sections/[h=Mobile application]/p']);
            return cp_insert_missing($s, $d, 'sections', 'h', ['Equipment, configuration and service activation', 'Mobile application'], 'The Services');
        },
        'faq' => function ($s, $d) {
            $qs = ['What is ITrackZen?', 'Is this website the tracking platform?', 'Can I use trackers I already own?', 'Do you provide the tracking hardware and installation?', 'Is there a mobile app?', 'How do I get a demo or a quote?'];
            $s = cp_copy($s, $d, array_map(fn($q) => "items/[q=$q]/a", $qs));
            $s = cp_copy($s, $d, ['items/[q=Can I use trackers I already own?]/pricing', 'items/[q=Do you provide the tracking hardware and installation?]/pricing']);
            $s = cp_insert_missing($s, $d, 'items', 'q', ['Can an individual sign up or buy a subscription?', 'How does a company get an ITrackZen account?'], 'Is this website the tracking platform?');
            $s = cp_copy($s, $d, ['items/[q=What do all ITrackZen service plans require?]/a']);
            $s = cp_insert_missing($s, $d, 'items', 'q', ['What do all ITrackZen service plans require?'], 'How does a company get an ITrackZen account?');
            return cp_insert_missing($s, $d, 'items', 'q', ['How do the GPS devices and the platform work together?'], 'Do you provide the tracking hardware and installation?');
        },
        'trackers' => function ($s, $d) {
            $s = cp_copy($s, $d, ['notice', 'disclaimer', 'relationship']);
            $s['filters'] = array_values(array_filter($s['filters'] ?? [], fn($f) => ($f['key'] ?? '') !== 'personal'));
            $default = array_column($d['brands'] ?? [], null, 'name');
            foreach ($s['brands'] ?? [] as $i => $b) {
                if (($b['name'] ?? '') === 'Smartphones & Generic Protocols' && isset($default['Generic Protocol Devices'])) { $s['brands'][$i] = $default['Generic Protocol Devices']; continue; }
                $s['brands'][$i]['models'] = array_values(array_filter($b['models'] ?? [], fn($m) => !preg_match('/\[personal\]\s*$/', (string)$m)));
                if (isset($default[$b['name'] ?? '']['desc']) && preg_match('/personal/i', (string)($b['desc'] ?? ''))) { $s['brands'][$i]['desc'] = $default[$b['name']]['desc']; }
            }
            return $s;
        },
        'solutions' => function ($s, $d) { $s['items'] = array_values(array_filter($s['items'] ?? [], fn($i) => ($i['id'] ?? '') !== 'personal')); return $s; },
        'home' => fn($s, $d) => cp_copy($s, $d, ['overview_text', 'hero/subtext', 'steps/0/text']),
        'about' => fn($s, $d) => cp_replace_text(cp_copy($s, $d, ['intro']), [
            ['Web and mobile access to your fleet', 'Web dashboard and a companion mobile app for your authorised users'],
            ['Plans for single vehicles, mixed fleets and multi-country operations', 'Plans for small business fleets, mixed commercial fleets and multi-country operations']]),
        'screens' => fn($s, $d) => cp_replace_text($s, [['Track your fleet from your phone.', 'Companion app for authorised users to monitor their company\'s fleet.']]),
        'privacy' => fn($s, $d) => cp_replace_text(cp_insert_text($s, $d), [
            ['(the company or individual that owns the account)', '(the company or organisation that owns the account)'],
            ['ITrackZen services are intended for businesses and adults.', 'ITrackZen services are intended for businesses and organisations and their authorised adult users.']]),
        'site' => fn($s, $d) => cp_replace_text(cp_copy($s, $d, ['legal_updated']), [['Motorcycle tracking', 'Motorcycle fleet tracking']]),
        'pages' => fn($s, $d) => cp_copy($s, $d, ['pricing/description', 'pricing/keywords', 'pricing/h1', 'quote/description']),
        'countries' => function ($s, $d) {
            $step = $d['items'][0]['steps'][2] ?? null;
            if ($step) { foreach ($s['items'] ?? [] as $i => $it) { if (isset($it['steps'][2])) { $s['items'][$i]['steps'][2] = $step; } } }
            return $s;
        },
    ];
}
