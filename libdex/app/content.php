<?php
/**
 * Libdex — website content: real photographs (with credits), news & guides, careers,
 * trade-route pages, rich text, RSS and IndexNow (instant notice to Bing, Yandex and others).
 */
declare(strict_types=1);

/* ------------------------------------------------------------------ photos */

/** Places on the website that show a photograph. Each can be filled from Admin → Website & company → Images. */
function photo_slots(): array
{
    return [
        'home' => ['Home page background', 'Libdex — import, export and logistics', 'Shown behind the headline on the home page. A wide port, ship or truck photo works best.'],
        'mombasa' => ['Port of Mombasa', 'Port of Mombasa, Kenya — container ship at berth', 'Home page, Kenya page, routes.'],
        'mogadishu' => ['Port of Mogadishu', 'Port of Mogadishu, Somalia — cargo ship at the quay', 'Home page and the Somalia routes.'],
        'ship' => ['Ship at sea', 'Container ship carrying cargo for Libdex customers', 'Shipping routes page, Dubai routes, news.'],
        'containers' => ['Containers / cargo', 'Shipping containers ready for clearing and delivery', 'News & guides, China routes.'],
        'truck' => ['Truck on the road', 'Libdex truck on the road, tracked by iTrackzen', 'Careers page, road transport routes.'],
        'warehouse' => ['Warehouse', 'Libdex warehouse with goods ready for delivery', 'Optional — for articles and pages.'],
        'office' => ['Office / team', 'The Libdex team at the office', 'Optional — for articles and pages.'],
    ];
}

/** Licensed photographs bundled in assets/img/photos, described in photos.json (title, alt, author, licence, source). */
function photos(): array
{
    static $cache = null;
    if ($cache === null) {
        $file = BASE_PATH . '/assets/img/photos/photos.json';
        $cache = is_file($file) ? (json_decode((string) file_get_contents($file), true) ?: []) : [];
    }
    return $cache;
}

/** A photo for a slot: a picture uploaded in the admin first, then a bundled licensed photo. */
function photo(string $key): ?array
{
    static $memo = [];
    if (array_key_exists($key, $memo)) {
        return $memo[$key];
    }
    $slot = photo_slots()[$key] ?? null;
    $up = (string) setting('img_photo_' . $key);
    if ($up === '' && in_array($key, ['mombasa', 'mogadishu'], true)) {
        $up = (string) setting('img_port_' . $key); // uploaded before v1.1
    }
    if ($up !== '' && is_file(BASE_PATH . '/' . $up)) {
        $sz = @getimagesize(BASE_PATH . '/' . $up) ?: [1600, 900];
        return $memo[$key] = ['key' => $key, 'own' => true, 'src' => $up, 'src_small' => $up, 'w' => $sz[0], 'h' => $sz[1],
            'title' => $slot[0] ?? $key, 'alt' => (string) (setting('img_photo_' . $key . '_alt') ?: ($slot[1] ?? '')), 'author' => 'Libdex Ltd', 'license' => ''];
    }
    $p = photos()[$key] ?? null;
    if (!$p) {
        return $memo[$key] = null;
    }
    $p['key'] = $key;
    $p['own'] = false;
    $p['src'] = 'assets/img/photos/' . $key . '-1600.jpg';
    $p['src_small'] = 'assets/img/photos/' . $key . '-800.jpg';
    return $memo[$key] = $p;
}

/** Responsive <img> for a photo slot. */
function photo_img(string $key, string $class = '', string $sizes = '100vw', bool $eager = false): string
{
    $p = photo($key);
    if (!$p) {
        return '';
    }
    $srcset = $p['own'] ? '' : ' srcset="' . e(url($p['src_small'])) . ' 800w, ' . e(url($p['src'])) . ' 1600w" sizes="' . e($sizes) . '"';
    return '<img class="' . e($class) . '" src="' . e(url($p['src'])) . '"' . $srcset . ' width="' . (int) ($p['w'] ?? 1600) . '" height="' . (int) ($p['h'] ?? 1067) . '" alt="' . e($p['alt']) . '"' . ($eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"') . '>';
}

/** Short visible credit for licensed photos, as their licences ask: "Photo: Author · CC BY-SA 4.0". */
function photo_credit(string $key): string
{
    $p = photo($key);
    if (!$p || $p['own']) {
        return '';
    }
    return '<span class="photo-credit">Photo: ' . e($p['author']) . ' · <a href="' . e($p['license_url'] ?? '#') . '" rel="noopener license" target="_blank">' . e($p['license']) . '</a> · <a href="' . e(url('photo-credits')) . '">credits</a></span>';
}

function schema_photo(string $key): ?array
{
    $p = photo($key);
    if (!$p) {
        return null;
    }
    return array_filter([
        '@type' => 'ImageObject',
        'contentUrl' => abs_url($p['src']),
        'name' => $p['title'],
        'description' => $p['alt'],
        'creditText' => $p['author'],
        'creator' => $p['own'] ? ['@id' => org_id()] : ['@type' => 'Person', 'name' => $p['author']],
        'copyrightHolder' => $p['own'] ? ['@id' => org_id()] : null,
        'license' => $p['license_url'] ?? null,
        'acquireLicensePage' => $p['source'] ?? null,
        'copyrightNotice' => $p['own'] ? 'Libdex Ltd' : $p['author'],
    ]);
}

/* ------------------------------------------------------------- rich text */

/**
 * Turns the simple writing format used in the admin into HTML:
 *  ## Heading · ### Sub-heading · - bullet · 1. numbered · **bold** · [text](link) · ![alt](image) · > quote
 */
function rich_text(string $text): string
{
    $out = '';
    $blocks = preg_split("~\R{2,}~", trim(str_replace("\r", '', $text)));
    foreach ($blocks as $block) {
        $lines = explode("\n", trim($block));
        if (preg_match('~^(#{2,3})\s+(.+)$~', $lines[0], $m) && count($lines) === 1) {
            $tag = strlen($m[1]) === 2 ? 'h2' : 'h3';
            $out .= '<' . $tag . ' id="' . e(slugify($m[2])) . '">' . rich_inline($m[2]) . '</' . $tag . '>';
            continue;
        }
        if (preg_match('~^!\[([^\]]*)\]\(([^)\s]+)\)$~', $lines[0], $m) && count($lines) === 1) {
            $src = rich_url($m[2]);
            if ($src !== '') {
                $out .= '<figure class="post-figure"><img src="' . e($src) . '" alt="' . e($m[1]) . '" loading="lazy" decoding="async">' . ($m[1] !== '' ? '<figcaption>' . e($m[1]) . '</figcaption>' : '') . '</figure>';
            }
            continue;
        }
        $list = null;
        $items = [];
        $para = [];
        $flush = function () use (&$list, &$items, &$para, &$out) {
            if ($para) {
                $isQuote = str_starts_with($para[0], '> ');
                $txt = implode('<br>', array_map(fn ($l) => rich_inline(ltrim($l, '> ')), $para));
                $out .= $isQuote ? '<blockquote><p>' . $txt . '</p></blockquote>' : '<p>' . $txt . '</p>';
                $para = [];
            }
            if ($items) {
                $out .= '<' . $list . '>' . implode('', array_map(fn ($l) => '<li>' . rich_inline($l) . '</li>', $items)) . '</' . $list . '>';
                $items = [];
            }
        };
        foreach ($lines as $line) {
            if (preg_match('~^\s*[-•*]\s+(.*)$~u', $line, $m)) {
                if ($para || $list === 'ol') {
                    $flush();
                }
                $list = 'ul';
                $items[] = $m[1];
            } elseif (preg_match('~^\s*\d+[.)]\s+(.*)$~', $line, $m)) {
                if ($para || $list === 'ul') {
                    $flush();
                }
                $list = 'ol';
                $items[] = $m[1];
            } elseif (preg_match('~^(#{2,3})\s+(.+)$~', $line, $m)) {
                $flush();
                $tag = strlen($m[1]) === 2 ? 'h2' : 'h3';
                $out .= '<' . $tag . ' id="' . e(slugify($m[2])) . '">' . rich_inline($m[2]) . '</' . $tag . '>';
            } else {
                if ($items) {
                    $flush();
                }
                $para[] = $line;
            }
        }
        $flush();
    }
    return $out;
}

/** Only web links, site paths and mailto/tel are allowed. */
function rich_url(string $u): string
{
    $u = trim($u);
    if (preg_match('~^(https?://|mailto:|tel:)~i', $u)) {
        return $u;
    }
    if (preg_match('~^/?[a-z0-9][a-z0-9/_.#?=&-]*$~i', $u)) {
        return url(ltrim($u, '/'));
    }
    return '';
}

function rich_inline(string $s): string
{
    $s = e($s);
    $s = preg_replace('~\*\*(.+?)\*\*~', '<strong>$1</strong>', $s);
    return preg_replace_callback('~\[([^\]]+)\]\(([^)\s]+)\)~', function ($m) {
        $href = rich_url(html_entity_decode($m[2], ENT_QUOTES));
        if ($href === '') {
            return $m[1];
        }
        $ext = preg_match('~^https?://~i', $href) && !str_contains($href, (string) parse_url(abs_url(''), PHP_URL_HOST));
        return '<a href="' . e($href) . '"' . ($ext ? ' target="_blank" rel="noopener"' : '') . '>' . $m[1] . '</a>';
    }, $s);
}

/** Plain text of the writing format (for descriptions, RSS, word counts). */
function rich_plain(string $text): string
{
    $t = preg_replace('~!\[[^\]]*\]\([^)]*\)~', '', $text);
    $t = preg_replace('~\[([^\]]+)\]\([^)]*\)~', '$1', $t);
    $t = preg_replace('~^(#{2,3}|\s*[-•*]|\s*\d+[.)]|>)\s+~m', '', $t);
    return trim(preg_replace('~\s+~', ' ', str_replace('**', '', $t)));
}

function headings_toc(string $text): array
{
    preg_match_all('~^##\s+(.+)$~m', $text, $m);
    return $m[1] ?? [];
}

/* ------------------------------------------------------------ news & guides */

function post_categories(): array
{
    return ['news' => 'News', 'guide' => 'Guides', 'announcement' => 'Announcements'];
}

function post_url(array $p): string
{
    return 'news/' . $p['slug'];
}

function published_posts(int $limit = 50, int $offset = 0, string $cat = ''): array
{
    $where = "status = 'published' AND published_at <= ?";
    $args = [now()];
    if ($cat !== '' && isset(post_categories()[$cat])) {
        $where .= ' AND category = ?';
        $args[] = $cat;
    }
    return rows("SELECT * FROM posts WHERE $where ORDER BY published_at DESC, id DESC LIMIT $limit OFFSET $offset", $args);
}

function post_author(array $p): array
{
    $l = leaders()[$p['author']] ?? null;
    if ($l) {
        return ['name' => $l['name'], 'title' => $l['title'], 'url' => $l['url'], 'person' => true];
    }
    return ['name' => $p['author'] !== '' ? $p['author'] : 'Libdex team', 'title' => 'Libdex Ltd', 'url' => 'about', 'person' => $p['author'] !== ''];
}

function reading_minutes(string $body): int
{
    return max(1, (int) round(str_word_count(rich_plain($body)) / 200));
}

function post_cover(array $p): string
{
    if ($p['cover'] !== '') {
        return $p['cover'];
    }
    $fallback = ['guide' => 'containers', 'announcement' => 'mombasa', 'news' => 'ship'];
    $ph = photo($fallback[$p['category']] ?? 'ship') ?? photo('mombasa') ?? photo('home');
    if ($ph) {
        return $ph['src'];
    }
    // No photo uploaded yet: alternate between the two port illustrations.
    return 'assets/img/ports/port-of-' . ((int) ($p['id'] ?? 0) % 2 ? 'mombasa' : 'mogadishu') . '.svg';
}

/* ------------------------------------------------------------------ careers */

function employment_types(): array
{
    return ['FULL_TIME' => 'Full-time', 'PART_TIME' => 'Part-time', 'CONTRACTOR' => 'Contract', 'TEMPORARY' => 'Temporary', 'INTERN' => 'Internship'];
}

function open_jobs(): array
{
    return rows("SELECT * FROM jobs WHERE status = 'open' AND (closes_at IS NULL OR closes_at = '' OR closes_at >= ?) ORDER BY posted_at DESC, id DESC", [date('Y-m-d')]);
}

function country_code(string $country): string
{
    return ['Kenya' => 'KE', 'Ethiopia' => 'ET', 'Somalia' => 'SO', 'Djibouti' => 'DJ', 'Uganda' => 'UG', 'Tanzania' => 'TZ', 'United Arab Emirates' => 'AE'][$country] ?? $country;
}

/* --------------------------------------------------------- trade routes */

/** Shipping-route pages: each one answers a search such as "shipping from China to Kenya". */
function trade_routes(): array
{
    $kenyaDocs = [
        'Commercial invoice and packing list from the supplier',
        'Bill of lading (sea) or air waybill (air)',
        'Import Declaration Form (IDF), applied for through the KenTrade single window',
        'Certificate of Conformity (CoC) under the KEBS PVoC programme for regulated goods',
        'The importer’s KRA PIN and any permits needed for the product (for example KEPHIS, PPB or KEBS)',
    ];
    $ethDocs = [
        'Commercial invoice, packing list and certificate of origin',
        'Bill of lading — for most cargo a through bill under the multimodal system',
        'Bank permit / letter of credit from an Ethiopian commercial bank',
        'The importer’s trade licence and TIN',
        'Permits or certificates required for the product (for example from EFDA for food and medicines)',
    ];
    $somDocs = [
        'Commercial invoice and packing list',
        'Bill of lading (sea) or air waybill (air)',
        'Certificate of origin where requested',
        'The importer’s business registration and tax details',
        'Any permit the product needs from the relevant Somali ministry',
    ];
    return [
        'china-to-kenya' => [
            'title' => 'Shipping from China to Kenya',
            'from' => 'China', 'to' => 'Kenya', 'flags' => ['CN', 'KE'],
            'short' => 'Sea and air freight from Chinese ports and suppliers to Mombasa, Nairobi and the rest of Kenya — with customs clearance and delivery to your door.',
            'intro' => 'China is the biggest source of goods imported into Kenya. Libdex books your cargo with the shipping line or airline, follows it across the Indian Ocean, clears it through Kenyan customs and delivers it to your warehouse or shop — with one point of contact from the supplier’s door to yours.',
            'gateways' => ['Shanghai, Ningbo, Shenzhen, Guangzhou, Qingdao and Xiamen', 'Port of Mombasa (sea)', 'Jomo Kenyatta International Airport, Nairobi (air)'],
            'modes' => ['Full container load (FCL) — 20ft and 40ft containers', 'Less than container load (LCL) — consolidated cargo for smaller shipments', 'Air freight for urgent or high-value goods', 'Onward road or SGR rail from Mombasa to Nairobi and inland'],
            'docs' => $kenyaDocs,
            'steps' => ['Send us the supplier’s details, the goods and the Incoterm', 'We arrange pick-up in China and book the sailing or flight', 'Documents are checked and the IDF and CoC are ready before arrival', 'Customs entry is lodged and duties are confirmed with you', 'Your cargo is released and delivered, tracked by iTrackzen GPS'],
            'faq' => [
                ['How long does sea freight from China to Mombasa take?', 'It depends on the port of loading, the shipping line and the schedule. We give you the expected sailing and arrival dates with every quotation and keep you updated until delivery.'],
                ['Can Libdex combine goods from several Chinese suppliers?', 'Yes. Goods from several suppliers can be collected and consolidated into one shipment, which usually lowers the cost per item.'],
                ['Who pays Kenyan import duty and VAT?', 'The importer pays the taxes assessed by the Kenya Revenue Authority. Libdex calculates them in advance so there are no surprises, and pays them on your behalf if you wish.'],
            ],
            'services' => ['import-services', 'freight-forwarding', 'customs-clearance', 'road-transport'],
            'photo' => 'containers',
        ],
        'dubai-to-kenya' => [
            'title' => 'Shipping from Dubai (UAE) to Kenya',
            'from' => 'United Arab Emirates', 'to' => 'Kenya', 'flags' => ['AE', 'KE'],
            'short' => 'Sea freight from Jebel Ali and air freight from Dubai to Mombasa and Nairobi, with clearing and delivery anywhere in Kenya.',
            'intro' => 'Dubai is a major trading hub for Kenyan importers of vehicles, electronics, building materials and general merchandise. Libdex handles the shipment from the UAE seller to your premises in Kenya, including customs clearance and final delivery.',
            'gateways' => ['Jebel Ali Port and Dubai traders', 'Port of Mombasa (sea)', 'Jomo Kenyatta International Airport, Nairobi (air)'],
            'modes' => ['FCL and LCL sea freight from Jebel Ali', 'Air freight from Dubai', 'Road delivery across Kenya'],
            'docs' => $kenyaDocs,
            'steps' => ['Tell us what you bought and where it is in the UAE', 'We collect, pack and book the cargo', 'IDF, CoC and customs documents are prepared', 'Cargo is cleared at Mombasa or Nairobi', 'We deliver to your door and confirm delivery'],
            'faq' => [
                ['Can I ship a small amount of goods from Dubai?', 'Yes. Small shipments travel as LCL (shared container) or air freight, so you only pay for the space you use.'],
                ['Do I need a Certificate of Conformity for goods from Dubai?', 'Many products imported into Kenya need a CoC under the KEBS PVoC programme. We check this for your goods before they are shipped.'],
                ['Does Libdex deliver outside Nairobi?', 'Yes. We deliver by road to towns across Kenya, and our trucks can be tracked with iTrackzen GPS.'],
            ],
            'services' => ['import-services', 'freight-forwarding', 'customs-clearance', 'procurement-sourcing'],
            'photo' => 'ship',
        ],
        'china-to-ethiopia' => [
            'title' => 'Shipping from China to Ethiopia',
            'from' => 'China', 'to' => 'Ethiopia', 'flags' => ['CN', 'ET'],
            'short' => 'Imports from China to Addis Ababa and across Ethiopia through the Port of Djibouti — documents, clearing and inland delivery by Libdex Import and Export Ltd.',
            'intro' => 'Ethiopia has no sea port of its own, so most imports arrive through the Port of Djibouti and continue by road or by the Ethiopia–Djibouti railway. Libdex Import and Export Ltd, registered in Ethiopia, prepares the documents, follows the cargo through Djibouti and clears it into Ethiopia.',
            'gateways' => ['Chinese ports and suppliers', 'Port of Djibouti', 'Modjo dry port and Addis Ababa'],
            'modes' => ['Sea freight to Djibouti (FCL and LCL)', 'Rail on the Ethiopia–Djibouti railway or road by truck', 'Air freight to Addis Ababa Bole International Airport'],
            'docs' => $ethDocs,
            'steps' => ['We review the pro-forma invoice and bank permit with you', 'Cargo is booked from China to Djibouti', 'Transit through Djibouti is arranged', 'Customs clearance in Ethiopia is completed', 'Goods are delivered to your warehouse'],
            'faq' => [
                ['Which port is used for imports into Ethiopia?', 'Most sea cargo for Ethiopia arrives at the Port of Djibouti and then travels inland by road or rail.'],
                ['Is Libdex registered in Ethiopia?', 'Yes. Libdex Import and Export Ltd is the Libdex company registered in Ethiopia.'],
                ['Can Libdex help with the bank permit?', 'We prepare the pro-forma invoice and shipping details that your bank asks for, and keep the shipment in line with the permit.'],
            ],
            'services' => ['import-services', 'customs-clearance', 'freight-forwarding', 'procurement-sourcing'],
            'photo' => 'containers',
        ],
        'djibouti-to-addis-ababa' => [
            'title' => 'Djibouti to Addis Ababa transport',
            'from' => 'Djibouti', 'to' => 'Ethiopia', 'flags' => ['DJ', 'ET'],
            'short' => 'Road and rail transport of containers and cargo from the Port of Djibouti to Addis Ababa, Modjo and other Ethiopian cities.',
            'intro' => 'The Djibouti–Addis Ababa corridor carries most of Ethiopia’s trade. Libdex arranges the inland leg — by truck or by the electric railway — with transit documents, follow-up at every stage and GPS tracking of trucks.',
            'gateways' => ['Port of Djibouti', 'Galafi border crossing (road)', 'Modjo dry port, Addis Ababa and other cities'],
            'modes' => ['Truck transport for containers and break-bulk', 'Ethiopia–Djibouti railway', 'Delivery to the final address'],
            'docs' => $ethDocs,
            'steps' => ['Share the bill of lading and arrival details', 'We plan the inland leg by road or rail', 'Transit documents are prepared', 'Cargo moves inland and is tracked', 'Clearing and delivery are completed'],
            'faq' => [
                ['Is road or rail better from Djibouti?', 'It depends on the cargo, the timing and where it is going. We compare both and advise you.'],
                ['Can I follow my truck?', 'Trucks fitted with iTrackzen GPS can be followed live on itrackzen.net.'],
                ['Does Libdex handle empty container return?', 'Yes, we arrange the return of empty containers so you avoid extra charges.'],
            ],
            'services' => ['road-transport', 'customs-clearance', 'fleet-tracking'],
            'photo' => 'truck',
        ],
        'kenya-to-ethiopia' => [
            'title' => 'Transport from Kenya to Ethiopia',
            'from' => 'Kenya', 'to' => 'Ethiopia', 'flags' => ['KE', 'ET'],
            'short' => 'Cross-border trucking from Nairobi and Mombasa to Ethiopia through the Moyale one-stop border post — one Libdex team on both sides.',
            'intro' => 'Libdex has registered companies on both sides of this border: Libdex Merchants Ltd in Kenya and Libdex Import and Export Ltd in Ethiopia. That makes cross-border trade simpler — one team prepares the export from Kenya and the import into Ethiopia.',
            'gateways' => ['Nairobi and Mombasa', 'Moyale one-stop border post', 'Hawassa, Addis Ababa and other Ethiopian cities'],
            'modes' => ['Full truck loads', 'Groupage for smaller consignments', 'GPS-tracked trucks with iTrackzen'],
            'docs' => array_merge(['Export documents from Kenya (commercial invoice, packing list, export entry)', 'Certificate of origin, including COMESA where it applies'], array_slice($ethDocs, 2)),
            'steps' => ['Tell us the goods and the addresses', 'Export documents are prepared in Kenya', 'The truck is loaded and tracked', 'Border formalities are completed at Moyale', 'Goods are cleared and delivered in Ethiopia'],
            'faq' => [
                ['Which border crossing is used between Kenya and Ethiopia?', 'Most road cargo crosses at Moyale, where Kenya and Ethiopia run a one-stop border post.'],
                ['Does Libdex have offices in both countries?', 'Libdex has registered companies in both countries: Libdex Merchants Ltd in Kenya and Libdex Import and Export Ltd in Ethiopia.'],
                ['Can perishable goods be moved?', 'Tell us the product and we will advise on the right truck and timing.'],
            ],
            'services' => ['road-transport', 'export-services', 'customs-clearance', 'fleet-tracking'],
            'photo' => 'truck',
        ],
        'kenya-to-somalia' => [
            'title' => 'Shipping from Kenya to Somalia (Mombasa–Mogadishu)',
            'from' => 'Kenya', 'to' => 'Somalia', 'flags' => ['KE', 'SO'],
            'short' => 'Sea and air cargo between Kenya and Somalia — Mombasa to Mogadishu and other Somali ports — with documents and delivery handled by Libdex.',
            'intro' => 'Kenya and Somalia trade food, building materials, consumer goods and much more. Libdex arranges shipments from Mombasa to the Port of Mogadishu and other Somali ports, as well as air cargo, and takes care of the paperwork on the Kenyan side.',
            'gateways' => ['Port of Mombasa and Nairobi', 'Port of Mogadishu', 'Aden Adde International Airport, Mogadishu (air)'],
            'modes' => ['Container and break-bulk sea freight', 'Air freight Nairobi–Mogadishu', 'Collection from suppliers across Kenya'],
            'docs' => $somDocs,
            'steps' => ['Send us the goods and the consignee in Somalia', 'We collect and consolidate in Kenya', 'Export documents are completed', 'Cargo sails or flies to Somalia', 'Arrival is confirmed with the consignee'],
            'faq' => [
                ['Can Libdex buy goods in Kenya for me and ship them to Somalia?', 'Yes. Our procurement service sources goods from Kenyan suppliers, checks them and ships them to you.'],
                ['Do you ship to Mogadishu only?', 'Mogadishu is the main port, and we also advise on other Somali ports depending on the shipping lines available.'],
                ['Can I pay in US dollars?', 'Yes, quotations and invoices can be issued in US dollars.'],
            ],
            'services' => ['export-services', 'freight-forwarding', 'procurement-sourcing'],
            'photo' => 'mogadishu',
        ],
        'dubai-to-somalia' => [
            'title' => 'Shipping from Dubai (UAE) to Somalia',
            'from' => 'United Arab Emirates', 'to' => 'Somalia', 'flags' => ['AE', 'SO'],
            'short' => 'Sea freight from Jebel Ali to Mogadishu and other Somali ports, plus air cargo — buying, consolidation and documents handled by Libdex.',
            'intro' => 'Much of the general merchandise sold in Somalia is bought in Dubai. Libdex collects goods from UAE traders, consolidates them, books the shipping line and keeps you updated until your cargo arrives in Somalia.',
            'gateways' => ['Jebel Ali Port and Dubai traders', 'Port of Mogadishu and other Somali ports', 'Air cargo from Dubai'],
            'modes' => ['FCL and LCL sea freight', 'Air freight for urgent goods', 'Supplier payments and procurement on request'],
            'docs' => $somDocs,
            'steps' => ['Send us your order list or supplier invoices', 'We collect and check the goods in Dubai', 'Cargo is consolidated and booked', 'Documents are sent to you before arrival', 'Arrival and hand-over are confirmed'],
            'faq' => [
                ['Can Libdex collect from several shops in Dubai?', 'Yes. We collect from several suppliers and pack everything into one shipment.'],
                ['Which Somali ports can I ship to?', 'Mogadishu is the main destination; other ports depend on the shipping lines’ schedules at the time. We advise you when we quote.'],
                ['How do I know where my cargo is?', 'You receive a Libdex tracking number and can follow every stage on libdexltd.com/track.'],
            ],
            'services' => ['import-services', 'procurement-sourcing', 'freight-forwarding'],
            'photo' => 'ship',
        ],
    ];
}

function route_photo(array $r): ?array
{
    return photo($r['photo']) ?? photo('mombasa');
}

/* ------------------------------------------------------------ enquiries */

function partnership_types(): array
{
    return [
        'distribution' => 'Distribution or agency (represent your products)',
        'supplier' => 'Supplier / manufacturer',
        'shipping' => 'Shipping line, forwarder or agent network',
        'transport' => 'Transport and trucking',
        'itrackzen' => 'iTrackzen GPS reseller or installer',
        'investment' => 'Investment or joint venture',
        'government' => 'Government, NGO or project logistics',
        'other' => 'Other',
    ];
}

/** Emails the team about a new enquiry and, if switched on, sends the sender an acknowledgement. */
function notify_enquiry(int $id): void
{
    $q = row('SELECT * FROM enquiries WHERE id = ?', [$id]);
    if (!$q) {
        return;
    }
    $labels = enquiry_kinds();
    $label = $labels[$q['kind']] ?? 'Message';
    $extra = json_decode((string) $q['extra'], true) ?: [];
    if (setting('notify_email', '1') === '1') {
        $lines = ["New $label on the Libdex website", '', 'Name: ' . $q['name']];
        foreach (['company' => 'Company', 'email' => 'Email', 'phone' => 'Phone', 'country' => 'Country', 'service' => 'Subject', 'origin' => 'From', 'destination' => 'To', 'cargo' => 'Cargo'] as $k => $l) {
            if (($q[$k] ?? '') !== '') {
                $lines[] = "$l: " . $q[$k];
            }
        }
        foreach (['position' => 'Position', 'website' => 'Website', 'cv_link' => 'CV'] as $k => $l) {
            if (!empty($extra[$k])) {
                $lines[] = "$l: " . $extra[$k];
            }
        }
        $lines[] = '';
        $lines[] = $q['message'];
        $lines[] = '';
        $lines[] = 'Reply from the admin panel: ' . abs_url('admin/enquiries.php?id=' . $id);
        send_mail(setting('notify_to', contact_email()), '[Libdex] ' . $label . ' from ' . ($q['company'] !== '' ? $q['company'] : $q['name']), implode("\n", $lines), ['reply_to' => $q['email']]);
    }
    if (setting('auto_ack', '0') === '1' && filter_var($q['email'], FILTER_VALIDATE_EMAIL)) {
        $ref = enquiry_ref($q);
        send_mail($q['email'], "We received your message [$ref]", "Dear " . $q['name'] . ",\n\nThank you for contacting Libdex. We have received your " . strtolower($label) . " and a member of our team will reply to you soon.\n\nYour reference: $ref\n\nKind regards,\nLibdex Ltd");
    }
}

function enquiry_kinds(): array
{
    return ['quote' => 'Quote request', 'contact' => 'Message', 'partnership' => 'Partnership proposal', 'application' => 'Job application'];
}

function enquiry_ref(array $q): string
{
    return 'LDX-' . strtoupper(substr($q['kind'], 0, 1)) . '-' . str_pad((string) $q['id'], 5, '0', STR_PAD_LEFT);
}

function careers_email(): string
{
    return setting('careers_email') ?: contact_email();
}

/* --------------------------------------------------------- feeds & IndexNow */

function render_feed(): void
{
    header('Content-Type: application/rss+xml; charset=utf-8');
    $posts = published_posts(30);
    echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
    echo '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>';
    echo '<title>Libdex — News &amp; guides</title><link>' . e(abs_url('news')) . '</link>';
    echo '<atom:link href="' . e(abs_url('feed.xml')) . '" rel="self" type="application/rss+xml"/>';
    echo '<description>News, announcements and import/export guides from Libdex Ltd.</description><language>en</language>';
    echo '<image><url>' . e(abs_url('assets/img/logo-512.png')) . '</url><title>Libdex — News &amp; guides</title><link>' . e(abs_url('news')) . '</link></image>';
    foreach ($posts as $p) {
        $link = abs_url(post_url($p));
        echo '<item><title>' . e($p['title']) . '</title><link>' . e($link) . '</link><guid isPermaLink="true">' . e($link) . '</guid>';
        echo '<pubDate>' . date(DATE_RSS, strtotime((string) $p['published_at'])) . '</pubDate><category>' . e(post_categories()[$p['category']] ?? 'News') . '</category>';
        echo '<description>' . e($p['excerpt'] !== '' ? $p['excerpt'] : mb_substr(rich_plain($p['body']), 0, 300)) . '</description></item>';
    }
    echo '</channel></rss>';
}

function indexnow_key(): string
{
    $k = (string) setting('indexnow_key');
    if (!preg_match('~^[a-f0-9]{32}$~', $k)) {
        $k = bin2hex(random_bytes(16));
        set_setting('indexnow_key', $k);
    }
    return $k;
}

/**
 * Tells Bing, Yandex, Seznam and Naver (IndexNow) that pages were added or changed, so they are crawled quickly.
 * Google reads the sitemap instead. Returns the HTTP status (or 0 when the request could not be sent).
 */
function indexnow_ping(array $paths): int
{
    if (setting('indexnow_on', '1') !== '1' || !$paths) {
        return 0;
    }
    $host = (string) parse_url(abs_url(''), PHP_URL_HOST);
    if ($host === '' || in_array($host, ['localhost', '127.0.0.1'], true)) {
        return 0;
    }
    $key = indexnow_key();
    $body = json_encode([
        'host' => $host,
        'key' => $key,
        'keyLocation' => abs_url($key . '.txt'),
        'urlList' => array_values(array_unique(array_map('abs_url', array_slice($paths, 0, 10000)))),
    ], JSON_UNESCAPED_SLASHES);
    $code = 0;
    if (function_exists('curl_init')) {
        $ch = curl_init('https://api.indexnow.org/indexnow');
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_HTTPHEADER => ['Content-Type: application/json; charset=utf-8']]);
        curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
    } else {
        $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/json; charset=utf-8\r\n", 'content' => $body, 'timeout' => 8, 'ignore_errors' => true]]);
        @file_get_contents('https://api.indexnow.org/indexnow', false, $ctx);
        if (isset($http_response_header[0]) && preg_match('~\s(\d{3})\s~', $http_response_header[0], $m)) {
            $code = (int) $m[1];
        }
    }
    set_setting('indexnow_last', now() . ' · ' . count($paths) . ' page(s) · HTTP ' . $code);
    return $code;
}

/* ------------------------------------------------------- starter articles */

/** Five useful articles so the News & guides section is not empty on day one. Editable in the admin. */
function seed_starter_posts(): void
{
    if ((int) val('SELECT COUNT(*) FROM posts') > 0) {
        return;
    }
    $t = now();
    $posts = [
        ['libdex-introduces-new-logo', 'announcement', 'Libdex introduces its new logo',
            'Libdex Ltd and the companies of the Libdex Group now use a new official logo: a blue L with an orange arrow and location dot.',
            "Libdex Ltd has moved from its old logo to a new official logo. From now on the new logo is used by **Libdex Ltd**, **Libdex Merchants Ltd** (Kenya) and **Libdex Import and Export Ltd** (Ethiopia) — on the website, letters, invoices, trucks and all communication.\n\n## What the new logo means\n\n- **The blue L** stands for Libdex: stable, trusted and reliable.\n- **The orange arrow** stands for trade moving forward: imports, exports and growth for our customers.\n- **The orange dot** is a location point, like a truck tracked on iTrackzen.\n\n## What this means for customers\n\nNothing changes in the way we work. Documents issued with the old logo before the change remain valid, and every new official Libdex letter carries a reference number and a verification code that anyone can check at [libdexltd.com/verify](verify).\n\nSee the old and the new logo side by side on our [new logo page](brand)."],
        ['importing-into-kenya-documents-you-need', 'guide', 'Importing into Kenya: the documents you need',
            'A practical checklist of the documents Kenyan importers need — IDF, Certificate of Conformity, commercial invoice, bill of lading and more.',
            "Most delays at the Port of Mombasa and at Jomo Kenyatta International Airport are caused by missing or wrong documents. This checklist helps you prepare before your goods are shipped.\n\n## The basic documents\n\n- **Commercial invoice** from the supplier, showing the buyer, the goods, quantities, prices and the Incoterm.\n- **Packing list** with the number of packages, weights and dimensions.\n- **Bill of lading** for sea freight or **air waybill** for air freight.\n- The importer’s **KRA PIN**.\n\n## Import Declaration Form (IDF)\n\nAn Import Declaration Form is applied for through the KenTrade single window before the goods arrive. The IDF number is then used for the customs entry.\n\n## Certificate of Conformity (CoC)\n\nMany products must be inspected before shipment under the Kenya Bureau of Standards (KEBS) Pre-Export Verification of Conformity (PVoC) programme. Ask your supplier to arrange the inspection early — goods that arrive without a required CoC face delays and extra costs.\n\n## Permits for special goods\n\nSome products need a permit from a specific agency — for example plants and seeds, medicines, chemicals or food products. Check before you buy.\n\n## How Libdex helps\n\nLibdex checks your documents before the goods are shipped, prepares the customs entry, confirms the duties with you and delivers the cargo to your door. [Request a quote](quote) or read about our [customs clearance service](services/customs-clearance)."],
        ['fcl-or-lcl-which-container-shipment', 'guide', 'FCL or LCL: which container shipment is right for you?',
            'Full container load or shared container? How to choose between FCL and LCL sea freight for your imports and exports.',
            "When you ship by sea you can book a whole container (**FCL — full container load**) or share a container with other shippers (**LCL — less than container load**). The right choice depends on the size of your cargo, your budget and your timing.\n\n## When FCL makes sense\n\n- Your goods fill most of a 20ft or 40ft container.\n- You want the container sealed from the supplier to your warehouse.\n- Your cargo is fragile or valuable and should be handled as little as possible.\n\n## When LCL makes sense\n\n- You ship a few pallets or cartons.\n- You buy from several suppliers and want to combine the goods.\n- You want to pay only for the space you use.\n\n## Things to keep in mind\n\n1. LCL cargo is loaded and unloaded at consolidation warehouses, so it can take a little longer.\n2. As a shipment grows, a full container can become cheaper than LCL.\n3. Good packing and labelling matter more with LCL.\n\nNot sure which one you need? Send us the size and weight of your cargo and Libdex will compare both options. [Request a quote](quote)."],
        ['incoterms-explained-for-east-african-importers', 'guide', 'Incoterms explained for importers in East Africa',
            'EXW, FOB, CFR, CIF, DAP and DDP explained simply: who pays for what, and where the risk passes from seller to buyer.',
            "Incoterms are the standard trade terms that say who pays for transport, insurance and customs, and where the risk passes from the seller to the buyer. Choosing the right term can save you money and avoid disputes.\n\n## The most common terms\n\n- **EXW (Ex Works)** — you collect the goods at the seller’s premises and handle everything from there.\n- **FOB (Free On Board)** — the seller loads the goods on the ship at the port of loading; you pay the sea freight and everything after.\n- **CFR (Cost and Freight)** — the seller pays the sea freight to your port, but the risk passes to you when the goods are loaded.\n- **CIF (Cost, Insurance and Freight)** — like CFR, and the seller also buys minimum insurance.\n- **DAP (Delivered At Place)** — the seller delivers to a named place; you pay import duties and clearance.\n- **DDP (Delivered Duty Paid)** — the seller delivers and pays the import duties.\n\n## Which term should you use?\n\nMany importers buy **FOB** and let their own forwarder handle the freight, clearing and delivery. This gives you control over costs and timing and one partner who answers to you.\n\nLibdex can quote freight for any Incoterm. Read about our [freight forwarding service](services/freight-forwarding) or [request a quote](quote)."],
        ['how-gps-fleet-tracking-cuts-transport-costs', 'guide', 'How GPS fleet tracking helps transport companies',
            'How live GPS tracking with iTrackzen helps fleet owners: fewer unauthorised trips, better planning, safer drivers and proof of delivery.',
            "For a transport company every kilometre and every hour counts. GPS fleet tracking shows where each vehicle is, where it has been and how it is being driven.\n\n## What GPS tracking gives you\n\n- **Live location** of every truck on a map, on the web and on your phone.\n- **Trip history** and route playback, useful for disputes and proof of delivery.\n- **Alerts** for speeding, ignition on/off and vehicles leaving an agreed area (geofence).\n- **Reports** on distance, stops and driving times.\n\n## How it helps the business\n\n1. Unauthorised trips and long stops become visible.\n2. Customers can be told when their cargo will arrive.\n3. Safer driving reduces wear, fuel use and accidents.\n4. A stolen vehicle can be located quickly.\n\n## iTrackzen\n\niTrackzen is the Libdex fleet-management and GPS-tracking brand in Kenya. Libdex uses it on the trucks that carry customers’ cargo, and any fleet owner can use it for their own vehicles. Visit [itrackzen.net](https://itrackzen.net) or read more about [iTrackzen](itrackzen)."],
    ];
    $i = 0;
    foreach ($posts as [$slug, $cat, $title, $excerpt, $body]) {
        insert('posts', [
            'slug' => $slug, 'title' => $title, 'category' => $cat, 'excerpt' => $excerpt, 'body' => $body,
            'author' => '', 'status' => 'published', 'published_at' => date('Y-m-d H:i:s', strtotime($t) - 3600 * (++$i)),
            'created_at' => $t, 'updated_at' => $t,
        ]);
    }
}
