<?php
/**
 * Libdex — the company itself: group companies, leadership, services, positions and statuses.
 * Details that change (registration numbers, addresses, phone numbers, bios, photos) are edited
 * in Admin → Settings and override the defaults here.
 */
declare(strict_types=1);

/** The group: parent company, registered subsidiaries and brands. */
function entities(): array
{
    $base = [
        'libdex' => [
            'name' => 'Libdex Ltd',
            'short' => 'Libdex Ltd',
            'role' => 'Parent company',
            'country' => '',
            'slug' => 'about',
            'summary' => 'The parent company of the Libdex Group. Libdex Ltd leads the group\'s import, export and logistics business and sets the standards every Libdex company works to.',
        ],
        'merchants' => [
            'name' => 'Libdex Merchants Ltd',
            'short' => 'Libdex Merchants',
            'role' => 'Subsidiary — registered in Kenya',
            'country' => 'Kenya',
            'slug' => 'kenya',
            'summary' => 'Libdex Merchants Ltd is the Libdex Group company registered in the Republic of Kenya. It handles trading, import and export, and logistics for customers in Kenya and the region, and operates the iTrackzen fleet-tracking brand.',
        ],
        'ethiopia' => [
            'name' => 'Libdex Import and Export Ltd',
            'short' => 'Libdex Import & Export',
            'role' => 'Subsidiary — registered in Ethiopia',
            'country' => 'Ethiopia',
            'slug' => 'ethiopia',
            'summary' => 'Libdex Import and Export Ltd is the Libdex Group company registered in the Federal Democratic Republic of Ethiopia. It serves importers and exporters doing business in and out of Ethiopia.',
        ],
        'itrackzen' => [
            'name' => 'iTrackzen',
            'short' => 'iTrackzen',
            'role' => 'Brand of Libdex Merchants Ltd (Kenya)',
            'country' => 'Kenya',
            'slug' => 'itrackzen',
            'website' => 'https://itrackzen.net',
            'summary' => 'iTrackzen is the Libdex fleet-management and GPS-tracking brand, operated by Libdex Merchants Ltd in Kenya. It gives fleet owners live vehicle locations, trip history and alerts at itrackzen.net.',
        ],
    ];
    foreach ($base as $k => &$en) {
        $en['key'] = $k;
        $en['reg_no'] = setting("entity_{$k}_reg_no");
        $en['tax_id'] = setting("entity_{$k}_tax_id");
        $en['address'] = setting("entity_{$k}_address");
        $en['phone'] = setting("entity_{$k}_phone");
        $en['email'] = setting("entity_{$k}_email");
        if ($k === 'libdex') {
            $en['country'] = setting('hq_country', '');
        }
    }
    return $base;
}

function entity(string $key): array
{
    $all = entities();
    return $all[$key] ?? $all['libdex'];
}

/**
 * Board and management team. Names are fixed by the company; titles, bios and photos can be edited in Settings.
 * 'board' = member of the Board of Directors (signs board resolutions).
 */
function leaders(): array
{
    $list = [
        'hassan' => [
            'name' => 'Hassan Mohamed Mohamud',
            'title' => 'Director and Chief Executive Officer',
            'short' => 'Director & CEO',
            'sign' => 'Chief Executive Officer (CEO)',
            'board' => true,
            'bio' => 'Hassan Mohamed Mohamud is a Director and the Chief Executive Officer of Libdex Ltd. As CEO, Hassan Mohamed Mohamud leads the company\'s strategy and day-to-day management across its operations in the region, including Libdex Merchants Ltd in Kenya, Libdex Import and Export Ltd in Ethiopia and the iTrackzen fleet-tracking brand.',
            'duties' => [
                'Leads Libdex Ltd and its day-to-day management',
                'Sets and carries out the strategy agreed with the Board of Directors',
                'Oversees Libdex Merchants Ltd (Kenya), Libdex Import and Export Ltd (Ethiopia) and the iTrackzen brand',
                'Builds partnerships with shipping lines, suppliers, customers and authorities',
                'Signs official company documents and represents Libdex Ltd',
            ],
        ],
        'liban' => [
            'name' => 'Liban Mire Hashi',
            'title' => 'Managing Director',
            'short' => 'Managing Director',
            'sign' => 'Managing Director',
            'board' => true,
            'bio' => 'Liban Mire Hashi is the Managing Director of Libdex Ltd and a member of its Board of Directors, overseeing the management of the company\'s import, export and logistics business and its growth into new markets.',
            'duties' => [
                'Manages the business of Libdex Ltd together with the Chief Executive Officer',
                'Turns the Board\'s decisions into plans, budgets and targets',
                'Oversees the performance of the management team and the subsidiaries',
                'Represents the company with major customers, partners and banks',
                'Signs board resolutions together with the other directors',
            ],
        ],
        'ahmed' => [
            'name' => 'Ahmed Omar Nimale',
            'title' => 'Executive Director',
            'short' => 'Executive Director',
            'sign' => 'Executive Director',
            'board' => true,
            'bio' => 'Ahmed Omar Nimale is an Executive Director of Libdex Ltd and a member of its Board of Directors, responsible for the company\'s trading partnerships, compliance and service standards.',
            'duties' => [
                'Serves on the Board of Directors of Libdex Ltd',
                'Leads trading partnerships and key commercial relationships',
                'Oversees governance, compliance and service standards',
                'Supports the Chief Executive Officer and the management team',
                'Signs board resolutions together with the other directors',
            ],
        ],
        'maajid' => [
            'name' => 'Maajid Abdirahan Ali',
            'title' => 'Chief Operating Officer',
            'short' => 'COO',
            'sign' => 'Chief Operating Officer (COO)',
            'bio' => 'Maajid Abdirahan Ali is the Chief Operating Officer of Libdex Ltd, responsible for the company\'s daily operations — freight, customs clearance, transport and warehousing — so that every shipment is handled on time and to standard.',
            'duties' => [
                'Runs the daily operations of Libdex Ltd',
                'Oversees freight, customs clearance, transport and warehousing',
                'Sets operating procedures and service standards',
                'Coordinates the operations teams and logistics partners',
                'Reports on operational performance to the Chief Executive Officer',
            ],
        ],
        'amina' => [
            'name' => 'Amina Ali Omar',
            'title' => 'Head of Finance',
            'short' => 'Finance',
            'sign' => 'Head of Finance',
            'bio' => 'Amina Ali Omar leads the finance function of Libdex Ltd: budgeting, accounting, payments, financial reporting and relationships with banks.',
            'duties' => [
                'Leads budgeting, accounting and financial reporting',
                'Manages payments, collections and cash flow',
                'Maintains relationships with banks and auditors',
                'Ensures tax and financial compliance',
                'Reports the financial position to the management and the Board',
            ],
        ],
        'zakariye' => [
            'name' => 'Zakariye Jama Diini',
            'title' => 'Chief Technology Officer',
            'short' => 'CTO',
            'sign' => 'Chief Technology Officer (CTO)',
            'bio' => 'Zakariye Jama Diini is the Chief Technology Officer of Libdex Ltd, responsible for the company\'s technology, systems and digital services, including the iTrackzen fleet-tracking platform and online shipment tracking.',
            'duties' => [
                'Leads technology, systems and digital services',
                'Oversees the iTrackzen GPS fleet-tracking platform',
                'Runs the website, customer portal and online tracking',
                'Protects company data and information security',
                'Plans new technology that improves service to customers',
            ],
        ],
        'abdalla' => [
            'name' => 'Abdalla Abdulkadir Hassan',
            'title' => 'Chief Marketing Officer',
            'short' => 'CMO — Marketing & Sales',
            'sign' => 'Chief Marketing Officer (CMO)',
            'bio' => 'Abdalla Abdulkadir Hassan is the Chief Marketing Officer of Libdex Ltd, leading marketing and sales: winning new customers, growing existing accounts and building the Libdex brand across the region.',
            'duties' => [
                'Leads marketing and sales',
                'Wins new customers and grows existing accounts',
                'Builds the Libdex brand across the region',
                'Prepares quotations and commercial proposals with the operations team',
                'Reports on sales performance to the Chief Executive Officer',
            ],
        ],
        'ikram' => [
            'name' => 'Ikram Farah',
            'title' => 'Chief Legal Officer / General Counsel',
            'short' => 'Chief Legal Officer',
            'sign' => 'Chief Legal Officer / General Counsel',
            'bio' => 'Ikram Farah is the Chief Legal Officer and General Counsel of Libdex Ltd, responsible for legal risk, compliance and contracts.',
            'duties' => [
                'Manages legal risk for the company',
                'Oversees regulatory compliance in every country of operation',
                'Drafts, reviews and negotiates contracts',
                'Advises the Board and the management on legal matters',
                'Handles disputes and works with external lawyers',
            ],
        ],
    ];
    foreach ($list as $k => &$p) {
        $p['key'] = $k;
        $p['board'] = !empty($p['board']);
        $p['slug'] = slugify($p['name']);
        $p['url'] = 'leadership/' . $p['slug'];
        $p['title'] = setting("leader_{$k}_title", $p['title']);
        $p['profile'] = setting("leader_{$k}_profile");
        $p['bio'] = setting("leader_{$k}_bio", $p['bio']);
        $p['photo'] = setting("leader_{$k}_photo");
        $p['linkedin'] = setting("leader_{$k}_linkedin");
        $p['initials'] = implode('', array_map(fn ($w) => mb_substr($w, 0, 1), array_slice(explode(' ', $p['name']), 0, 2)));
    }
    return $list;
}

/** Members of the Board of Directors. */
function board(): array
{
    return array_filter(leaders(), fn ($p) => $p['board']);
}

/** What each role is responsible for at Libdex (shown on the personal pages). */
function leader_duties(string $key): array
{
    return leaders()[$key]['duties'] ?? [];
}

/** Port pictures: an uploaded photo (Admin → Images) first, then the licensed photo in assets/img/photos, then the illustration. */
function port_images(): array
{
    return [
        'mombasa' => [
            'title' => 'Port of Mombasa, Kenya',
            'text' => 'Kenya\'s main seaport on the Indian Ocean and the gateway for cargo to Kenya, Uganda, Rwanda, South Sudan and the wider region. Libdex Merchants Ltd handles clearing, forwarding and inland transport for cargo moving through Mombasa.',
            'src' => photo('mombasa')['src'] ?? 'assets/img/ports/port-of-mombasa.svg',
            'photo' => photo('mombasa') !== null,
            'credit' => photo('mombasa') && !photo('mombasa')['own'] ? 'mombasa' : '',
        ],
        'mogadishu' => [
            'title' => 'Port of Mogadishu, Somalia',
            'text' => 'The main seaport of Somalia\'s capital on the Indian Ocean coast. Libdex arranges shipments, documentation and delivery for cargo moving to and from Mogadishu.',
            'src' => photo('mogadishu')['src'] ?? 'assets/img/ports/port-of-mogadishu.svg',
            'photo' => photo('mogadishu') !== null,
            'credit' => photo('mogadishu') && !photo('mogadishu')['own'] ? 'mogadishu' : '',
        ],
    ];
}

/** Ranks used in letters, staff records and signature blocks. "Other" lets you type any title. */
function positions(): array
{
    $extra = array_filter(array_map('trim', explode("\n", (string) setting('extra_positions'))));
    return array_values(array_unique(array_merge([
        'Chief Executive Officer (CEO)',
        'Director',
        'Managing Director',
        'Executive Director',
        'Chief Operating Officer (COO)',
        'Chief Technology Officer (CTO)',
        'Chief Marketing Officer (CMO)',
        'Chief Legal Officer / General Counsel',
        'Head of Finance',
        'Shareholder',
        'Deputy Chief Executive Officer',
        'Chairman of the Board',
        'General Manager',
        'Country Manager — Kenya',
        'Country Manager — Ethiopia',
        'Chief Financial Officer (CFO)',
        'Finance Manager',
        'Operations Manager',
        'Logistics Manager',
        'Import & Export Manager',
        'Human Resources Manager',
        'Sales & Marketing Manager',
        'Fleet Manager (iTrackzen)',
        'Customs Clearing Officer',
        'Procurement Officer',
        'Accountant',
        'Warehouse Supervisor',
        'Administrative Officer',
        'Executive Secretary',
        'IT Officer',
        'Logistics Officer',
        'Driver',
        'Intern',
    ], $extra)));
}

function services(): array
{
    return [
        'import-services' => [
            'title' => 'Import Services',
            'icon' => 'import',
            'short' => 'End-to-end importing: supplier coordination, shipping, customs and delivery to your door.',
            'intro' => 'Importing goods means dealing with suppliers, carriers, ports, customs authorities and inland transport — often in different countries and time zones. Libdex manages the whole chain for you, so your cargo arrives complete, compliant and on time.',
            'points' => [
                'Supplier coordination and purchase-order follow-up',
                'Booking of sea, air and road freight from the origin',
                'Pre-arrival document checks to avoid port delays and penalties',
                'Customs declaration, duty and tax calculation and payment guidance',
                'Port or airport release and inland delivery to your warehouse',
                'Status updates and online shipment tracking from booking to delivery',
            ],
            'body' => "We work for traders, wholesalers, manufacturers, contractors, NGOs and individuals who import general merchandise, building materials, foodstuffs, vehicles and spare parts, electronics, machinery and project cargo.\n\nEvery import file has one responsible Libdex officer, so you always know who to call. Before your goods arrive we confirm the commercial invoice, packing list, bill of lading or air waybill and any permits, so clearance is not held up by missing paperwork.",
        ],
        'export-services' => [
            'title' => 'Export Services',
            'icon' => 'export',
            'short' => 'Get your products to buyers abroad with the right documents, packing and freight.',
            'intro' => 'Libdex helps producers and traders sell abroad. We prepare export documents, arrange inspection and packing, book freight and follow your goods until your buyer receives them.',
            'points' => [
                'Export documentation: commercial invoice, packing list, certificate of origin',
                'Coordination of inspections, permits and phytosanitary certificates where required',
                'Container stuffing, palletising and cargo marking',
                'Freight booking by sea, air and road',
                'Export customs declaration and port handling',
                'Shipment tracking and proof of delivery for your buyer',
            ],
            'body' => "Agricultural products, livestock products, minerals, manufactured goods and re-exports all have their own rules. Our team checks the requirements of both the exporting country and the destination market before your cargo moves, so the shipment is accepted at the other end.\n\nWe also help new exporters understand Incoterms (FOB, CIF, CFR, DAP and others) so the contract with the buyer clearly says who pays for what.",
        ],
        'freight-forwarding' => [
            'title' => 'Freight Forwarding',
            'icon' => 'ship',
            'short' => 'Sea, air and road freight — full containers, groupage and urgent air cargo.',
            'intro' => 'As your freight forwarder, Libdex books space with shipping lines, airlines and trucking companies, consolidates cargo and manages the paperwork between each leg of the journey.',
            'points' => [
                'Sea freight: full container load (FCL) and less-than-container load (LCL)',
                'Air freight for urgent and high-value cargo',
                'Road freight and cross-border trucking',
                'Multimodal shipments combining sea, road and air',
                'Cargo insurance arranged on request',
                'Project and oversized cargo planning',
            ],
            'body' => "We compare routes, transit times and costs and recommend the option that fits your budget and deadline. One quotation covers the whole journey, with no hidden charges at destination.",
        ],
        'customs-clearance' => [
            'title' => 'Customs Clearance',
            'icon' => 'customs',
            'short' => 'Fast, compliant clearance with correct classification, valuation and duties.',
            'intro' => 'Customs mistakes cost money: storage charges, demurrage, fines and seized cargo. Libdex prepares accurate declarations and follows each entry until your goods are released.',
            'points' => [
                'HS tariff classification and customs valuation',
                'Calculation of import duty, VAT and other levies before arrival',
                'Lodging declarations and supporting documents with the authorities',
                'Exemption and permit applications where they apply',
                'Transit documentation for goods moving to neighbouring countries',
                'Release, gate-out and delivery coordination',
            ],
            'body' => "Our clearing team works with Kenyan and Ethiopian customs procedures through the group companies registered in those countries, and coordinates with trusted partners elsewhere.",
        ],
        'road-transport' => [
            'title' => 'Road Transport & Haulage',
            'icon' => 'truck',
            'short' => 'Inland and cross-border trucking with GPS tracking on every trip.',
            'intro' => 'From the port to your warehouse, or across the border to the next country, Libdex arranges road transport for containers, loose cargo and bulk goods.',
            'points' => [
                'Container haulage from port to inland destinations',
                'Cross-border trucking in East Africa and the Horn of Africa',
                'Flatbed, box-body and refrigerated options through vetted transporters',
                'Live GPS location of trucks through iTrackzen',
                'Delivery confirmation with signed proof of delivery',
            ],
            'body' => "Every truck we manage can be tracked live through iTrackzen, our fleet-management platform, so you know where your cargo is at any moment and when it will arrive.",
        ],
        'warehousing-distribution' => [
            'title' => 'Warehousing & Distribution',
            'icon' => 'warehouse',
            'short' => 'Short- and long-term storage, stock control and delivery to your customers.',
            'intro' => 'When goods arrive before you need them, Libdex arranges safe storage and releases stock to your customers on your instruction.',
            'points' => [
                'Bonded and non-bonded storage arranged on request',
                'Receiving, counting and condition reports',
                'Stock records and release on written instruction',
                'Repacking, labelling and order preparation',
                'Local distribution to shops, sites and customers',
            ],
            'body' => "Storage is planned together with your import schedule, so cargo moves straight from the port to storage and on to your customers without extra handling.",
        ],
        'fleet-tracking' => [
            'title' => 'GPS Fleet Tracking — iTrackzen',
            'icon' => 'gps',
            'short' => 'Live vehicle tracking, trip history and alerts for fleet owners, by iTrackzen.',
            'intro' => 'iTrackzen is the Libdex fleet-management and GPS-tracking system, operated by Libdex Merchants Ltd in Kenya. It lets transport companies, logistics firms and businesses with vehicles see every vehicle on a live map.',
            'points' => [
                'Live location of every vehicle on the map, on the web and on your phone',
                'Trip history and route playback',
                'Speeding, geofence, ignition and idle alerts',
                'Mileage, fuel-use and driver-behaviour reports',
                'GPS device supply, installation and support',
                'Sign in and manage your fleet at itrackzen.net',
            ],
            'body' => "iTrackzen is used on Libdex-managed cargo trips and is available to any company that wants to control its own fleet. Visit itrackzen.net to see plans or ask our team for a demonstration.",
        ],
        'procurement-sourcing' => [
            'title' => 'Procurement & General Trading',
            'icon' => 'globe',
            'short' => 'We source, buy and deliver the goods your business needs.',
            'intro' => 'Through Libdex Merchants Ltd and Libdex Import and Export Ltd, the group trades in general merchandise and sources products on behalf of customers.',
            'points' => [
                'Finding and checking suppliers',
                'Price negotiation and purchase on your behalf',
                'Quality and quantity checks before shipment',
                'Consolidation of goods from several suppliers into one shipment',
                'Delivery, landed-cost reporting and after-sales follow-up',
            ],
            'body' => "Tell us what you need, the quantity and where it must be delivered. We send you a landed-cost quotation that includes the goods, freight, duties and delivery.",
        ],
    ];
}

function shipment_statuses(): array
{
    return [
        'booked' => 'Booked',
        'awaiting_cargo' => 'Awaiting cargo at origin',
        'picked_up' => 'Picked up',
        'departed' => 'Departed origin',
        'in_transit' => 'In transit',
        'arrived' => 'Arrived at destination port',
        'customs' => 'Customs clearance',
        'cleared' => 'Cleared by customs',
        'out_for_delivery' => 'Out for delivery',
        'delivered' => 'Delivered',
        'on_hold' => 'On hold',
        'cancelled' => 'Cancelled',
    ];
}

function shipment_directions(): array
{
    return ['import' => 'Import', 'export' => 'Export', 'transit' => 'Transit', 'local' => 'Local delivery'];
}

function shipment_modes(): array
{
    return ['sea' => 'Sea freight', 'air' => 'Air freight', 'road' => 'Road', 'rail' => 'Rail', 'multimodal' => 'Multimodal'];
}

function currencies(): array
{
    return ['USD', 'KES', 'ETB', 'EUR', 'AED', 'GBP', 'CNY', 'SOS'];
}

/** Next number in a named series, e.g. next_number('LDX/HR', 2026) → 7. */
function next_counter(string $name): int
{
    q('INSERT INTO counters (name, value) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET value = value + 1', [$name]);
    return (int) val('SELECT value FROM counters WHERE name = ?', [$name]);
}

function entity_prefix(string $entity): string
{
    return ['libdex' => 'LDX', 'merchants' => 'LML', 'ethiopia' => 'LIE', 'itrackzen' => 'ITZ'][$entity] ?? 'LDX';
}

function new_tracking_no(): string
{
    do {
        $no = 'LDX' . date('y') . strtoupper(substr(str_shuffle('ABCDEFGHJKLMNPQRSTUVWXYZ23456789'), 0, 2)) . random_int(100000, 999999);
    } while (val('SELECT 1 FROM shipments WHERE tracking_no = ?', [$no]));
    return $no;
}

function contact_email(): string
{
    return setting('contact_email', 'info@libdexltd.com');
}

function company_countries(): array
{
    $list = [];
    if (setting('hq_country')) {
        $list[] = ['country' => setting('hq_country'), 'company' => 'Libdex Ltd', 'note' => 'Group head office'];
    }
    $list[] = ['country' => 'Kenya', 'company' => 'Libdex Merchants Ltd', 'note' => 'Registered company · operates iTrackzen'];
    $list[] = ['country' => 'Ethiopia', 'company' => 'Libdex Import and Export Ltd', 'note' => 'Registered company'];
    return $list;
}

/** Inline SVG icons (stroke style). */
function icon(string $name, int $size = 24): string
{
    $p = [
        'import' => '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 17v3h16v-3"/>',
        'export' => '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 17v3h16v-3"/>',
        'ship' => '<path d="M3 17l2 4h14l2-4"/><path d="M5 17V9h14v8"/><path d="M9 9V5h6v4"/><path d="M2 21c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1"/>',
        'customs' => '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/><path d="m15 16 1.5 1.5L19 15"/>',
        'truck' => '<path d="M2 6h11v10H2z"/><path d="M13 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
        'warehouse' => '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8"/><path d="M7 17h10"/>',
        'gps' => '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
        'globe' => '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
        'plane' => '<path d="M10 14 3 11l1-2 8 1 5-6c1-1 3-1 3 0s0 2-1 3l-6 5 1 8-2 1-3-7z"/>',
        'shield' => '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
        'clock' => '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        'users' => '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c2.6.2 4.4 1.9 5 4.5"/>',
        'doc' => '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/>',
        'chart' => '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
        'mail' => '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
        'phone' => '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
        'pin' => '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
        'arrow' => '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
        'check' => '<path d="m5 12 5 5L20 7"/>',
        'search' => '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
        'building' => '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M8 7h2M14 7h2M8 11h2M14 11h2M8 15h2M14 15h2M10 21v-3h4v3"/>',
        'box' => '<path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',
        'whatsapp' => '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1 0-2.5-1.5-2.5-2.5l1-1-1-2z"/>',
        'linkedin' => '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>',
        'facebook' => '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V8z"/>',
        'x' => '<path d="M4 4l16 16M20 4 4 20"/>',
        'leave' => '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
        'cash' => '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
        'stamp' => '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>',
        'menu' => '<path d="M4 6h16M4 12h16M4 18h16"/>',
    ][$name] ?? '<circle cx="12" cy="12" r="9"/>';
    return '<svg class="ic" width="' . $size . '" height="' . $size . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . $p . '</svg>';
}
