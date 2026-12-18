<?php
/**
 * Libdex — official letters. Each type has its form fields and a writer that turns the answers
 * into a ready, professional letter. Only the signature and the company stamp are added by hand.
 */
declare(strict_types=1);

function honorifics(): array
{
    return ['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Eng.', 'Prof.', 'Hon.', ''];
}

function leave_types(): array
{
    return ['Annual Leave', 'Sick Leave', 'Maternity Leave', 'Paternity Leave', 'Compassionate Leave', 'Study Leave', 'Hajj / Religious Leave', 'Unpaid Leave', 'Special Leave', 'Official Travel (Duty Leave)'];
}

/**
 * Field kinds: text, date, number, textarea, select (options), position (rank list + "Other"),
 * honorific, person (staff picker that fills the person fields).
 */
function letter_types(): array
{
    $person = [
        ['person', 'person', 'Staff member (fills the fields below)', ''],
        ['person_title', 'honorific', 'Title', 'Mr.'],
        ['person_name', 'text', 'Full name', '', true],
        ['person_position', 'position', 'Position / rank', '', true],
        ['department', 'text', 'Department', ''],
    ];
    return [
        'leave_approval' => [
            'title' => 'Leave approval letter',
            'group' => 'Leave',
            'icon' => 'leave',
            'desc' => 'Approves an officer\'s leave — dates, number of days, return date and acting officer.',
            'fields' => array_merge($person, [
                ['leave_type', 'select', 'Type of leave', 'Annual Leave', true, leave_types()],
                ['application_date', 'date', 'Date of the leave application (optional)', ''],
                ['start_date', 'date', 'Leave starts on', '', true],
                ['end_date', 'date', 'Leave ends on (last day of leave)', '', true],
                ['day_rule', 'select', 'Count days as', 'Working days (Mon–Fri)', true, ['Working days (Mon–Fri)', 'Working days (Mon–Sat)', 'Calendar days']],
                ['approved_by', 'select', 'Approved by', 'Automatic (Board for CEO/Directors)', true, ['Automatic (Board for CEO/Directors)', 'The Management', 'The Board of Directors', 'The Chief Executive Officer', 'The Human Resources Department']],
                ['acting_name', 'text', 'Acting officer during leave (optional)', ''],
                ['acting_position', 'position', 'Acting officer\'s position', ''],
                ['contact', 'text', 'Contact during leave (optional)', ''],
                ['notes', 'textarea', 'Extra paragraph (optional)', ''],
            ]),
        ],
        'leave_notice' => [
            'title' => 'Leave notice to staff & partners',
            'group' => 'Leave',
            'icon' => 'leave',
            'desc' => 'Announces that an officer (e.g. the CEO) is on leave and who is acting in the meantime.',
            'fields' => array_merge($person, [
                ['leave_type', 'select', 'Type of leave', 'Annual Leave', true, leave_types()],
                ['start_date', 'date', 'Leave starts on', '', true],
                ['end_date', 'date', 'Leave ends on', '', true],
                ['acting_title', 'honorific', 'Acting officer — title', 'Mr.'],
                ['acting_name', 'text', 'Acting officer — full name', ''],
                ['acting_position', 'position', 'Acting officer — usual position', ''],
                ['acting_scope', 'textarea', 'What the acting officer may do (optional)', 'approve day-to-day operations, sign operational documents and represent the company in routine matters'],
                ['contact', 'text', 'Contact for urgent matters (optional)', ''],
                ['audience', 'select', 'Addressed to', 'All Staff, Clients and Partners', true, ['All Staff, Clients and Partners', 'All Staff', 'To Whom It May Concern', 'All Banks and Financial Institutions']],
            ]),
        ],
        'appointment' => [
            'title' => 'Appointment letter',
            'group' => 'Human resources',
            'icon' => 'users',
            'desc' => 'Offers a position with start date, salary, probation and leave entitlement.',
            'fields' => array_merge($person, [
                ['address', 'textarea', 'Employee address (optional)', ''],
                ['start_date', 'date', 'Start date', '', true],
                ['reports_to', 'position', 'Reports to', ''],
                ['work_place', 'text', 'Place of work', ''],
                ['salary', 'text', 'Monthly gross salary (optional, e.g. USD 1,200)', ''],
                ['probation', 'number', 'Probation (months)', '3'],
                ['leave_days', 'number', 'Annual leave (working days)', '21'],
                ['hours', 'text', 'Working hours', 'Monday to Friday, 8:00 am to 5:00 pm'],
                ['duties', 'textarea', 'Main duties (one per line, optional)', ''],
            ]),
        ],
        'promotion' => [
            'title' => 'Promotion letter',
            'group' => 'Human resources',
            'icon' => 'chart',
            'desc' => 'Promotes an employee to a new rank from a chosen date.',
            'fields' => array_merge($person, [
                ['new_position', 'position', 'New position', '', true],
                ['effective_date', 'date', 'Effective from', '', true],
                ['new_salary', 'text', 'New monthly salary (optional)', ''],
                ['reports_to', 'position', 'Will report to (optional)', ''],
            ]),
        ],
        'employment_confirmation' => [
            'title' => 'Employment confirmation',
            'group' => 'Human resources',
            'icon' => 'doc',
            'desc' => 'Formal confirmation for visas, banks and embassies — employee, CEO, director or shareholder; salary in figures and words; travel leave; verification block.',
            'fields' => [
                ['confirm_as', 'select', 'Confirm the person as', 'Employee', true, confirmation_capacities()],
                ['issued_for', 'select', 'Issued for', 'General Employment Confirmation', true, ['General Employment Confirmation', 'Visa Application', 'Bank Verification', 'Embassy Submission']],
                ['addressed_to', 'textarea', 'Addressed to', 'TO WHOM IT MAY CONCERN'],
                ['person', 'person', 'Staff member (fills the fields below)', ''],
                ['person_title', 'honorific', 'Title', 'Mr.'],
                ['person_name', 'text', 'Full name', '', true],
                ['person_position', 'position', 'Position', '', false, null, ['confirm_as' => ['Employee']]],
                ['department', 'text', 'Department', '', false, null, ['confirm_as' => ['Employee']]],
                ['nationality', 'text', 'Nationality (optional)', ''],
                ['id_number', 'text', 'Passport / ID number (optional)', ''],
                ['start_date', 'date', 'Employment start date / date of appointment', '', true],
                ['still_employed', 'select', 'Employment status', 'Currently employed', true, ['Currently employed', 'No longer employed'], ['confirm_as' => ['Employee']]],
                ['end_date', 'date', 'Last day of employment', '', false, null, ['still_employed' => ['No longer employed']]],
                ['shareholding', 'number', 'Shareholding interest (%) — optional', '', false, null, ['confirm_as' => ['Shareholder', 'Director and Shareholder', 'CEO, Director and Shareholder']]],
                ['currency', 'select', 'Salary currency', 'USD', true, array_keys(currency_names())],
                ['salary', 'text', 'Gross monthly salary — amount only, e.g. 1500 (optional)', ''],
                ['annual', 'select', 'Annual salary', 'Do not mention', true, ['Do not mention', 'Show (12 × monthly salary)', 'Show — I enter the amount']],
                ['annual_amount', 'text', 'Gross annual salary — amount', '', false, null, ['annual' => ['Show — I enter the amount']]],
                ['leave_start', 'date', 'Approved leave from (optional)', '', false, null, ['issued_for' => ['Visa Application', 'Embassy Submission']]],
                ['leave_end', 'date', 'Approved leave until', '', false, null, ['issued_for' => ['Visa Application', 'Embassy Submission']]],
                ['destination', 'text', 'Travel destination (optional)', '', false, null, ['issued_for' => ['Visa Application', 'Embassy Submission']]],
                ['extra', 'textarea', 'Additional paragraph (optional)', ''],
            ],
        ],
        'experience' => [
            'title' => 'Experience / service certificate',
            'group' => 'Human resources',
            'icon' => 'doc',
            'desc' => 'Certifies the period of service and duties of a former or current employee.',
            'fields' => array_merge($person, [
                ['start_date', 'date', 'From', '', true],
                ['end_date', 'date', 'To (leave empty if still working)', ''],
                ['duties', 'textarea', 'Main duties (one per line)', ''],
                ['remark', 'select', 'Remark on performance', 'Very good', true, ['Excellent', 'Very good', 'Good', 'No remark']],
            ]),
        ],
        'warning' => [
            'title' => 'Warning letter',
            'group' => 'Human resources',
            'icon' => 'shield',
            'desc' => 'A formal first, second or final written warning.',
            'fields' => array_merge($person, [
                ['level', 'select', 'Warning', 'First Written Warning', true, ['Verbal Warning (Confirmation)', 'First Written Warning', 'Second Written Warning', 'Final Written Warning']],
                ['incident_date', 'date', 'Date of the incident', ''],
                ['issue', 'textarea', 'What happened', '', true],
                ['expected', 'textarea', 'What is expected from now on', 'comply fully with company policies and the instructions of your supervisor'],
                ['reply_days', 'number', 'Days to respond in writing', '3'],
            ]),
        ],
        'termination' => [
            'title' => 'Termination of employment',
            'group' => 'Human resources',
            'icon' => 'doc',
            'desc' => 'Ends employment with a reason, effective date and final settlement.',
            'fields' => array_merge($person, [
                ['effective_date', 'date', 'Effective date', '', true],
                ['reason', 'textarea', 'Reason', '', true],
                ['notice', 'text', 'Notice (e.g. one month\'s salary in lieu of notice)', ''],
                ['settlement', 'textarea', 'Final dues', 'your salary up to the effective date, payment for accrued and untaken leave and any other dues in accordance with your contract and the applicable labour law'],
                ['property', 'text', 'Company property to return', 'identification card, keys, laptop, phone, documents and any other company property'],
            ]),
        ],
        'resignation_acceptance' => [
            'title' => 'Acceptance of resignation',
            'group' => 'Human resources',
            'icon' => 'doc',
            'desc' => 'Accepts a resignation and confirms the last working day.',
            'fields' => array_merge($person, [
                ['resignation_date', 'date', 'Date of the resignation letter', '', true],
                ['last_day', 'date', 'Last working day', '', true],
                ['handover_to', 'text', 'Hand over to (optional)', ''],
            ]),
        ],
        'authorization' => [
            'title' => 'Letter of authorization',
            'group' => 'Operations',
            'icon' => 'shield',
            'desc' => 'Authorizes a person to act for the company — e.g. clear and collect cargo, sign, or collect documents.',
            'fields' => [
                ['addressed_to', 'textarea', 'Addressed to', "The Manager\nCustoms Services Department", true],
                ['person', 'person', 'Staff member (optional — fills the fields below)', ''],
                ['person_title', 'honorific', 'Title', 'Mr.'],
                ['person_name', 'text', 'Authorized person — full name', '', true],
                ['person_position', 'position', 'Position (or choose Other → "Clearing Agent")', ''],
                ['id_type', 'select', 'Identity document', 'Passport', true, ['Passport', 'National ID', 'Driving Licence', 'Staff ID']],
                ['id_number', 'text', 'Document number', '', true],
                ['purpose', 'textarea', 'Authorized to', 'clear and collect the consignment described below and sign all documents related to its clearance and release', true],
                ['cargo_ref', 'textarea', 'Shipment details (B/L, container, invoice — optional)', ''],
                ['valid_from', 'date', 'Valid from', ''],
                ['valid_until', 'date', 'Valid until', ''],
            ],
        ],
        'introduction' => [
            'title' => 'Letter of introduction',
            'group' => 'Operations',
            'icon' => 'building',
            'desc' => 'Introduces Libdex (and optionally a representative) to a partner, bank, authority or client.',
            'fields' => [
                ['addressed_to', 'textarea', 'Addressed to', '', true],
                ['salutation', 'text', 'Salutation', 'Dear Sir/Madam'],
                ['purpose', 'textarea', 'Purpose of the letter', 'to explore a business partnership in import, export and logistics services', true],
                ['person_title', 'honorific', 'Representative — title (optional)', 'Mr.'],
                ['person_name', 'text', 'Representative — name (optional)', ''],
                ['person_position', 'position', 'Representative — position', ''],
            ],
        ],
        'invitation' => [
            'title' => 'Business invitation (visa support)',
            'group' => 'Operations',
            'icon' => 'plane',
            'desc' => 'Invites a business visitor and supports their visa application.',
            'fields' => [
                ['addressed_to', 'textarea', 'Addressed to', "The Consular Section\nEmbassy of ________", true],
                ['person_title', 'honorific', 'Visitor — title', 'Mr.'],
                ['person_name', 'text', 'Visitor — full name', '', true],
                ['nationality', 'text', 'Nationality', '', true],
                ['passport', 'text', 'Passport number', '', true],
                ['visitor_company', 'text', 'Visitor\'s company and position (optional)', ''],
                ['destination', 'text', 'City / country of the visit', '', true],
                ['from', 'date', 'Arrival', '', true],
                ['to', 'date', 'Departure', '', true],
                ['purpose', 'textarea', 'Purpose of the visit', 'business meetings and discussions on import, export and logistics cooperation', true],
                ['costs', 'select', 'Costs', 'Visitor pays own costs', true, ['Visitor pays own costs', 'Libdex covers accommodation', 'Libdex covers accommodation and local transport', 'Libdex covers all costs']],
            ],
        ],
        'board_resolution' => [
            'title' => 'Board resolution',
            'group' => 'Corporate',
            'icon' => 'users',
            'desc' => 'Minutes-style resolution of the Board of Directors, with signature lines for every director.',
            'fields' => [
                ['meeting_date', 'date', 'Date of the meeting', '', true],
                ['place', 'text', 'Place of the meeting', ''],
                ['chair', 'select', 'Chaired by', 'Hassan Mohamed Mohamud', true, array_values(array_map(fn ($p) => $p['name'], board()))],
                ['resolutions', 'textarea', 'Resolutions (one per line)', "THAT the company opens a bank account with ________ Bank.\nTHAT the Chief Executive Officer, Mr. Hassan Mohamed Mohamud, is authorized to sign on behalf of the company.", true],
            ],
        ],
        'memo' => [
            'title' => 'Internal memo',
            'group' => 'Corporate',
            'icon' => 'mail',
            'desc' => 'A short internal memorandum to staff or a department.',
            'fields' => [
                ['memo_to', 'text', 'To', 'All Staff', true],
                ['memo_from', 'text', 'From', 'Office of the Chief Executive Officer', true],
                ['subject_line', 'text', 'Subject', '', true],
                ['message', 'textarea', 'Message', '', true],
            ],
        ],
        'personal_statement' => [
            'title' => 'Personal letter — visa statement (study abroad)',
            'group' => 'Personal',
            'icon' => 'plane',
            'personal' => true,
            'desc' => 'Your own two-page letter to the visa officer: purpose of the visit, work and companies, approved leave, how you pay, ties at home, travel history and any previous refusal, and your commitment to return. Printed on plain paper, without the company letterhead, reference or QR code.',
            'fields' => [
                ['person', 'person', 'Applicant — pick from staff (fills the fields below)', ''],
                ['person_title', 'honorific', 'Title', 'Mr.'],
                ['person_name', 'text', 'Applicant — full name', '', true],
                ['person_position', 'position', 'Your position at the company chosen on the right, e.g. Chief Executive Officer (CEO), Director and Shareholder', '', true],
                ['nationality', 'text', 'Nationality', 'Ethiopian', true],
                ['id_number', 'text', 'Passport number', '', true],
                ['residence', 'text', 'Your right to live in Somalia (optional), e.g. holder of Somali residence permit No. 12345', ''],
                ['home_address', 'textarea', 'Your home address', 'Hodan District, Mogadishu, Somalia', true],
                ['phone', 'text', 'Your phone number(s) (optional)', ''],
                ['email', 'text', 'Your email (optional)', ''],
                ['country', 'text', 'Country of travel', 'Canada', true],
                ['visa_type', 'select', 'Visa applied for', 'Temporary Resident Visa (Visitor Visa)', true, ['Temporary Resident Visa (Visitor Visa)', 'Study Permit', 'Visitor Visa', 'Student Visa']],
                ['addressed_to', 'textarea', 'Addressed to', "The Visa Officer\nImmigration, Refugees and Citizenship Canada (IRCC)\nVisa Section, High Commission of Canada", true],
                ['course', 'text', 'Course', 'English Language Programme', true],
                ['school', 'text', 'School / institution', '', true],
                ['school_city', 'text', 'City and province (optional), e.g. Waterloo, Ontario', ''],
                ['course_start', 'date', 'Course starts', '', true],
                ['course_end', 'date', 'Course ends', '', true],
                ['course_reason', 'textarea', 'Why you chose this course', 'I already use English at work, but I need to improve my spoken fluency, listening and confidence in meetings and negotiations. I chose this programme because it is intensive and short: I can make real progress while being away from my work for only a few weeks.', true],
                ['new_role', 'text', 'Extra responsibility the company has given you (optional)', 'oversee its operations in Kenya and the wider Horn of Africa'],
                ['appointment_ref', 'text', 'Reference of the company letter that gives you this responsibility (optional)', ''],
                ['other_companies', 'textarea', 'Other companies — one per line: Position | Company | Country (optional), e.g. Chief Operating Officer (COO), Director and Shareholder | Safeway Service International Group (SSI Group) | Somalia', ''],
                ['leave_start', 'date', 'Approved leave from (optional)', ''],
                ['leave_end', 'date', 'Approved leave until', ''],
                ['work_resume', 'date', 'You resume work on (optional)', ''],
                ['after_return', 'text', 'Business commitment waiting for you after you return (optional), e.g. sign the new transport contract with … on 25 March 2027', ''],
                ['funding', 'select', 'Who pays for the course and the stay', 'Myself (personal funds)', true, ['Myself (personal funds)', 'The company (sponsorship)', 'Myself together with the company', 'Do not mention']],
                ['income', 'textarea', 'Your income and savings — one per line: Item | Amount (optional), e.g. Monthly salary — Libdex Ltd | USD 2,500', ''],
                ['costs', 'textarea', 'Estimated cost of the visit — one per line: Item | Amount (optional), e.g. Programme fees | CAD 2,024', ''],
                ['ties', 'textarea', 'More ties at home — one per line (optional), e.g. I am married and my spouse lives in Mogadishu', ''],
                ['travel', 'textarea', 'Previous trips abroad — one per line: Place | Dates (optional), e.g. Bali, Indonesia | 18–23 August 2026', ''],
                ['refused', 'select', 'Have you been refused a visa for this country before?', 'No', true, ['No', 'Yes']],
                ['refused_when', 'text', 'When were you refused? e.g. July 2026', '', false, null, ['refused' => ['Yes']]],
                ['refused_why', 'text', 'Main reasons given for the refusal', 'my funds and the temporary nature of my visit', false, null, ['refused' => ['Yes']]],
                ['return_by', 'date', 'You return home on or before', '', true],
                ['future_visits', 'select', 'Say that keeping to the visa conditions builds your travel record for future visits (business and tourism)', 'Yes', true, ['Yes', 'No']],
                ['extra', 'textarea', 'Additional paragraph (optional)', ''],
                ['enclosures', 'textarea', 'Enclosed documents — one per line (printed under your signature)', "Passport and records of previous travel\nLetter of acceptance from the school\nEmployment confirmation letter(s)\nApproved leave and return-to-work letters\nCompany registration, directorship and shareholding documents\nPersonal bank statements and official bank letter\nPayslips and salary records\nProof of residence and legal status in Somalia\nFlight itinerary and accommodation booking"],
            ],
        ],
        'general' => [
            'title' => 'General official letter',
            'group' => 'Corporate',
            'icon' => 'doc',
            'desc' => 'Any other official letter on the company letterhead — you write the subject and the text.',
            'fields' => [
                ['addressed_to', 'textarea', 'Addressed to', 'To Whom It May Concern', true],
                ['salutation', 'text', 'Salutation', 'Dear Sir/Madam'],
                ['subject', 'text', 'Subject', '', true],
                ['message', 'textarea', 'Text of the letter', '', true],
                ['closing', 'select', 'Closing', 'Yours faithfully', true, ['Yours faithfully', 'Yours sincerely', 'Best regards']],
            ],
        ],
    ];
}

/** "CEO — Libdex Ltd · COO — SSI Group": short roles for the signature of a personal letter. */
function personal_roles(array $f, string $company): string
{
    $short = function (string $pos, string $co): string {
        $p = preg_match('~\(([A-Z]{2,5})\)~', $pos, $m) ? $m[1] : trim(explode(',', $pos)[0]);
        $c = preg_match('~\(([A-Za-z0-9 &]{2,20})\)~', $co, $m) ? $m[1] : $co;
        return trim($p . ($c !== '' ? ' — ' . $c : ''));
    };
    $out = [$short(lf($f, 'person_position'), $company)];
    foreach (preg_split('~\R~', lf($f, 'other_companies')) as $l) {
        $r = array_map('trim', explode('|', $l));
        if ($r[0] !== '') {
            $out[] = $short($r[0], $r[1] ?? '');
        }
    }
    return implode('  ·  ', array_filter($out));
}

function confirmation_capacities(): array
{
    return ['Employee', 'Chief Executive Officer (CEO)', 'Director', 'Shareholder', 'Director and Shareholder', 'CEO, Director and Shareholder'];
}

function currency_names(): array
{
    return ['USD' => 'United States Dollars', 'EUR' => 'Euros', 'GBP' => 'Pounds Sterling', 'AED' => 'UAE Dirhams', 'KES' => 'Kenya Shillings', 'ETB' => 'Ethiopian Birr', 'SOS' => 'Somali Shillings'];
}

/** A field with a condition (7th item, e.g. ['confirm_as' => ['Director']]) only counts when the condition is met. */
function field_active(array $fd, array $f): bool
{
    foreach ($fd[6] ?? [] as $other => $values) {
        if (!in_array((string) ($f[$other] ?? ''), $values, true)) {
            return false;
        }
    }
    return true;
}

/** 1250.5 → "One Thousand Two Hundred Fifty and 50/100". */
function amount_words(float $amount): string
{
    $ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    $tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    $chunk = function (int $n) use ($ones, $tens): string {
        $w = [];
        if ($n >= 100) {
            $w[] = $ones[intdiv($n, 100)] . ' Hundred';
            $n %= 100;
        }
        if ($n >= 20) {
            $w[] = $tens[intdiv($n, 10)] . ($n % 10 ? '-' . $ones[$n % 10] : '');
        } elseif ($n > 0) {
            $w[] = $ones[$n];
        }
        return implode(' ', $w);
    };
    $int = (int) floor(round($amount, 2));
    $cents = (int) round(($amount - $int) * 100);
    if ($int === 0) {
        $words = 'Zero';
    } else {
        $parts = [];
        foreach ([1000000000 => 'Billion', 1000000 => 'Million', 1000 => 'Thousand', 1 => ''] as $size => $name) {
            if ($int >= $size) {
                $parts[] = trim($chunk(intdiv($int, $size)) . ' ' . $name);
                $int %= $size;
            }
        }
        $words = implode(' ', $parts);
    }
    return $words . ($cents ? ' and ' . str_pad((string) $cents, 2, '0', STR_PAD_LEFT) . '/100' : '');
}

/** "USD 1,500.00 (One Thousand Five Hundred United States Dollars)"; non-numeric text is used as typed. */
function money_phrase(string $raw, string $cur): string
{
    $num = str_replace([',', ' '], '', preg_replace('~^[A-Za-z$€£]+\s*~', '', trim($raw)));
    if (!is_numeric($num)) {
        return '**' . trim($raw) . '**';
    }
    $v = (float) $num;
    return '**' . $cur . ' ' . number_format($v, 2) . '** (' . amount_words($v) . ' ' . (currency_names()[$cur] ?? $cur) . ')';
}

/** He / She from the title the admin chose; otherwise the person's name. */
function pronoun(array $f, bool $capital = true): string
{
    $t = lf($f, 'person_title');
    $p = $t === 'Mr.' ? 'he' : (in_array($t, ['Ms.', 'Mrs.'], true) ? 'she' : '');
    return $p !== '' ? ($capital ? ucfirst($p) : $p) : person_full($f);
}

/* --------------------------------------------------------------- writing the letter */

function lf(array $f, string $k, string $d = ''): string
{
    return trim((string) ($f[$k] ?? $d));
}

function person_full(array $f, string $prefix = 'person'): string
{
    return trim(lf($f, $prefix . '_title') . ' ' . lf($f, $prefix . '_name'));
}

function ldate(string $d): string
{
    return $d ? fmt_date($d, 'jS F Y') : '';
}

/** Counts leave days by the chosen rule and works out the date of return. */
function leave_days(string $start, string $end, string $rule): array
{
    $s = strtotime($start);
    $e = strtotime($end);
    if (!$s || !$e || $e < $s) {
        return [0, ''];
    }
    $isWorking = function (int $t) use ($rule): bool {
        $dow = (int) date('N', $t); // 1 = Mon … 7 = Sun
        if (str_contains($rule, 'Mon–Fri')) {
            return $dow <= 5;
        }
        if (str_contains($rule, 'Mon–Sat')) {
            return $dow <= 6;
        }
        return true;
    };
    $days = 0;
    for ($t = $s; $t <= $e; $t = strtotime('+1 day', $t)) {
        if ($isWorking($t)) {
            $days++;
        }
    }
    $r = strtotime('+1 day', $e);
    for ($i = 0; $i < 7 && !$isWorking($r); $i++) {
        $r = strtotime('+1 day', $r);
    }
    return [$days, date('Y-m-d', $r)];
}

function number_words(int $n): string
{
    $w = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    $t = [2 => 'twenty', 3 => 'thirty', 4 => 'forty', 5 => 'fifty', 6 => 'sixty', 7 => 'seventy', 8 => 'eighty', 9 => 'ninety'];
    if ($n < 20) {
        return $w[$n];
    }
    if ($n < 100) {
        return $t[intdiv($n, 10)] . ($n % 10 ? '-' . $w[$n % 10] : '');
    }
    return (string) $n;
}

function is_senior(string $position): bool
{
    return (bool) preg_match('~CEO|Chief Executive|Director|Chairman|Managing~i', $position);
}

function lines_to_list(string $text): string
{
    $lines = array_filter(array_map('trim', preg_split('~\R~', $text)));
    return implode("\n", array_map(fn ($l) => '- ' . ltrim($l, "-• \t"), $lines));
}

/**
 * Builds the letter from the form answers.
 * Returns: subject, body (plain text: blank line = new paragraph, "- " = list item, **bold**),
 * recipient (name), recipient_block (address lines), closing.
 */
function compose_letter(string $type, array $f, array $entity): array
{
    $co = $entity['name'];
    $name = person_full($f);
    $pos = lf($f, 'person_position');
    $dept = lf($f, 'department');
    $posDept = $pos . ($dept ? ', ' . (preg_match('~Department|Board|Office|Unit|Division|Team~i', $dept) ? $dept : $dept . ' Department') : '');
    $dear = 'Dear ' . ($name ?: 'Sir/Madam') . ',';
    $recipientBlock = trim($name . "\n" . $posDept);
    $closing = 'Yours sincerely';
    $subject = '';
    $p = [];

    switch ($type) {
        case 'leave_approval':
            [$days, $return] = leave_days(lf($f, 'start_date'), lf($f, 'end_date'), lf($f, 'day_rule'));
            $unit = str_contains(lf($f, 'day_rule'), 'Calendar') ? 'calendar' : 'working';
            $lt = lf($f, 'leave_type', 'Annual Leave');
            $by = lf($f, 'approved_by');
            if ($by === '' || str_starts_with($by, 'Automatic')) {
                $by = is_senior($pos) ? 'the Board of Directors' : 'the Management';
            } else {
                $by = lcfirst($by);
            }
            $subject = 'APPROVAL OF ' . strtoupper($lt);
            $p[] = $dear;
            if (lf($f, 'application_date')) {
                $p[] = 'We refer to your application for ' . strtolower($lt) . ' dated ' . ldate(lf($f, 'application_date')) . '.';
            }
            $p[] = 'We are pleased to inform you that ' . $by . ' of ' . $co . ' has approved your ' . strtolower($lt) . ' of **' . number_words($days) . ' (' . $days . ') ' . $unit . ' days**, starting on **' . ldate(lf($f, 'start_date')) . '** and ending on **' . ldate(lf($f, 'end_date')) . '**.';
            $p[] = 'You are expected to resume your duties as ' . $pos . ' on **' . ldate($return) . '**.';
            if (lf($f, 'acting_name')) {
                $p[] = 'During your absence, ' . lf($f, 'acting_name') . (lf($f, 'acting_position') ? ', ' . lf($f, 'acting_position') . ',' : '') . ' will act in your position and will handle the duties of your office. Please make sure that a complete handover of pending work, files and responsibilities is done before your leave begins.';
            } else {
                $p[] = 'Please make sure that a complete handover of pending work, files and responsibilities is done before your leave begins.';
            }
            if (lf($f, 'contact')) {
                $p[] = 'For urgent matters during your leave you may be contacted on ' . lf($f, 'contact') . '.';
            }
            if (lf($f, 'notes')) {
                $p[] = lf($f, 'notes');
            }
            $p[] = 'We wish you a restful and enjoyable leave.';
            break;

        case 'leave_notice':
            [$days, $return] = leave_days(lf($f, 'start_date'), lf($f, 'end_date'), 'Calendar days');
            $lt = strtolower(lf($f, 'leave_type', 'Annual Leave'));
            $aud = lf($f, 'audience', 'All Staff, Clients and Partners');
            $recipientBlock = $aud === 'To Whom It May Concern' ? 'TO WHOM IT MAY CONCERN' : 'To: ' . $aud;
            $subject = 'NOTICE OF ' . strtoupper(lf($f, 'leave_type', 'Annual Leave')) . ' — ' . strtoupper($pos);
            $p[] = $aud === 'To Whom It May Concern' ? 'Dear Sir/Madam,' : 'Dear all,';
            $p[] = 'This is to inform you that ' . $name . ', ' . $posDept . ' of ' . $co . ', will be on ' . $lt . ' from **' . ldate(lf($f, 'start_date')) . '** to **' . ldate(lf($f, 'end_date')) . '** and will resume duty on **' . ldate($return) . '**.';
            if (lf($f, 'acting_name')) {
                $acting = person_full($f, 'acting');
                $p[] = 'During this period, ' . $acting . (lf($f, 'acting_position') ? ', ' . lf($f, 'acting_position') . ',' : '') . ' has been appointed **Acting ' . $pos . '**' . (lf($f, 'acting_scope') ? ' and is authorized to ' . rtrim(lf($f, 'acting_scope'), '.') : '') . '.';
                $p[] = 'All matters normally addressed to the ' . $pos . ' should be directed to ' . $acting . ' until ' . ldate($return) . '.';
            }
            if (lf($f, 'contact')) {
                $p[] = 'For urgent matters please contact ' . lf($f, 'contact') . '.';
            }
            $p[] = 'We thank you for your continued cooperation.';
            $closing = $aud === 'To Whom It May Concern' ? 'Yours faithfully' : 'Yours sincerely';
            break;

        case 'appointment':
            $subject = 'LETTER OF APPOINTMENT — ' . strtoupper($pos);
            if (lf($f, 'address')) {
                $recipientBlock = trim($name . "\n" . lf($f, 'address'));
            } else {
                $recipientBlock = $name;
            }
            $p[] = $dear;
            $p[] = 'We are pleased to offer you appointment to the position of **' . $pos . '**' . ($dept ? ' in the ' . (preg_match('~Department|Board|Office|Unit|Division|Team~i', $dept) ? $dept : $dept . ' Department') : '') . ' of ' . $co . ', with effect from **' . ldate(lf($f, 'start_date')) . '**, on the following terms:';
            $terms = ['Position: ' . $pos];
            if (lf($f, 'reports_to')) {
                $terms[] = 'Reporting to: ' . lf($f, 'reports_to');
            }
            if (lf($f, 'work_place')) {
                $terms[] = 'Place of work: ' . lf($f, 'work_place');
            }
            if (lf($f, 'salary')) {
                $terms[] = 'Monthly gross salary: ' . lf($f, 'salary');
            }
            if ((int) lf($f, 'probation') > 0) {
                $terms[] = 'Probation period: ' . number_words((int) lf($f, 'probation')) . ' (' . (int) lf($f, 'probation') . ') months';
            }
            $terms[] = 'Annual leave: ' . (int) lf($f, 'leave_days', '21') . ' working days per year';
            if (lf($f, 'hours')) {
                $terms[] = 'Working hours: ' . lf($f, 'hours');
            }
            $p[] = implode("\n", array_map(fn ($t) => '- ' . $t, $terms));
            if (lf($f, 'duties')) {
                $p[] = 'Your main duties will include:';
                $p[] = lines_to_list(lf($f, 'duties'));
            }
            $p[] = 'This appointment is subject to the policies, rules and regulations of the company as amended from time to time, and to the applicable labour laws. You are required to keep all company information confidential during and after your employment.';
            $p[] = 'Please confirm your acceptance of this offer by signing and returning a copy of this letter.';
            $p[] = 'We welcome you to the Libdex Group and look forward to working with you.';
            $p[] = "**Acceptance by the employee**\nI, ________________________________, accept the appointment on the terms stated above.\nSignature: ____________________   Date: ____________________";
            break;

        case 'promotion':
            $subject = 'PROMOTION TO THE POSITION OF ' . strtoupper(lf($f, 'new_position'));
            $p[] = $dear;
            $p[] = 'In recognition of your performance, commitment and contribution to ' . $co . ', we are pleased to inform you that you have been promoted from the position of ' . $pos . ' to the position of **' . lf($f, 'new_position') . '**, with effect from **' . ldate(lf($f, 'effective_date')) . '**.';
            if (lf($f, 'new_salary')) {
                $p[] = 'Your new monthly salary will be **' . lf($f, 'new_salary') . '**. All other terms of your employment remain unchanged.';
            }
            if (lf($f, 'reports_to')) {
                $p[] = 'In your new role you will report to the ' . lf($f, 'reports_to') . '.';
            }
            $p[] = 'Congratulations on this well-deserved promotion. We are confident that you will continue to serve the company with the same dedication.';
            break;

        case 'employment_confirmation':
            $as = lf($f, 'confirm_as', 'Employee');
            $isEmp = $as === 'Employee';
            $current = !$isEmp || lf($f, 'still_employed') !== 'No longer employed';
            $isDir = str_contains($as, 'Director');
            $isSh = str_contains($as, 'Shareholder');
            $isCeo = str_contains($as, 'CEO');
            $cur = lf($f, 'currency', 'USD');
            $deptFull = $dept ? (preg_match('~Department|Board|Office|Unit|Division|Team~i', $dept) ? $dept : $dept . ' Department') : '';
            $recipientBlock = lf($f, 'addressed_to', 'TO WHOM IT MAY CONCERN') ?: 'TO WHOM IT MAY CONCERN';
            $subject = match ($as) {
                'Chief Executive Officer (CEO)' => 'CONFIRMATION OF POSITION — CHIEF EXECUTIVE OFFICER',
                'Director' => 'CONFIRMATION OF DIRECTORSHIP',
                'Shareholder' => 'CONFIRMATION OF SHAREHOLDING',
                'Director and Shareholder' => 'CONFIRMATION OF DIRECTORSHIP AND SHAREHOLDING',
                'CEO, Director and Shareholder' => 'CONFIRMATION OF POSITION, DIRECTORSHIP AND SHAREHOLDING',
                default => 'CONFIRMATION OF EMPLOYMENT',
            } . ' — ' . strtoupper($name);
            $closing = 'Yours faithfully';
            $who = $isEmp ? 'The employee' : pronoun($f);

            // Particulars table
            $rows = ['Full name' => $name];
            if (lf($f, 'nationality')) {
                $rows['Nationality'] = lf($f, 'nationality');
            }
            if (lf($f, 'id_number')) {
                $rows['Passport / ID No.'] = lf($f, 'id_number');
            }
            if ($isEmp) {
                $rows['Position'] = $pos;
                if ($deptFull) {
                    $rows['Department'] = $deptFull;
                }
                $rows['Date of employment'] = ldate(lf($f, 'start_date'));
                $rows['Employment status'] = $current ? 'Active — in service' : 'Former employee (until ' . ldate(lf($f, 'end_date')) . ')';
            } else {
                $rows['Capacity'] = str_replace(['CEO, Director and Shareholder', 'Director and Shareholder'], ['Chief Executive Officer (CEO), Director and Shareholder', 'Director and Shareholder'], $as);
                $rows[$as === 'Shareholder' ? 'Shareholder since' : 'Date of appointment'] = ldate(lf($f, 'start_date'));
            }
            if ($isSh && lf($f, 'shareholding') !== '') {
                $rows['Shareholding Interest'] = rtrim(rtrim(number_format((float) lf($f, 'shareholding'), 2), '0'), '.') . '%';
            }
            $rows['Issued for'] = lf($f, 'issued_for', 'General Employment Confirmation');

            $p[] = 'Dear Sir/Madam,';
            $idTxt = lf($f, 'id_number') ? ', holder of ' . (lf($f, 'nationality') ? lf($f, 'nationality') . ' ' : '') . 'Passport/ID No. ' . lf($f, 'id_number') . ',' : '';
            $since = ldate(lf($f, 'start_date'));
            switch ($as) {
                case 'Chief Executive Officer (CEO)':
                    $p[] = 'This is to formally confirm that ' . $name . $idTxt . ' serves as the **Chief Executive Officer (CEO)** of ' . $co . ', effective from **' . $since . '**. ' . pronoun($f) . ' leads the day-to-day management of the company and remains actively involved in its strategic operations.';
                    break;
                case 'Director':
                    $p[] = 'This is to formally confirm that ' . $name . $idTxt . ' serves as a **Director** of ' . $co . ', effective from **' . $since . '**. ' . pronoun($f) . ' remains actively involved in the company\'s management and strategic operations.';
                    break;
                case 'Shareholder':
                    $p[] = 'This is to formally confirm that ' . $name . $idTxt . ' is a **shareholder** of ' . $co . ' and has held shares in the company since **' . $since . '**.';
                    break;
                case 'Director and Shareholder':
                    $p[] = 'This is to formally confirm that ' . $name . $idTxt . ' serves as a **Director** of ' . $co . ' and is also a **shareholder** of the company. ' . pronoun($f) . ' remains actively involved in the company\'s management and strategic operations.';
                    break;
                case 'CEO, Director and Shareholder':
                    $p[] = 'This is to formally confirm that ' . $name . $idTxt . ' serves as the **Chief Executive Officer (CEO)** and a **Director** of ' . $co . ', and is also a **shareholder** of the company. ' . pronoun($f) . ' leads the day-to-day management of the company and remains actively involved in its strategic operations.';
                    break;
                default:
                    $p[] = $current
                        ? 'This is to formally confirm that ' . $name . $idTxt . ' is employed by ' . $co . ' as **' . $pos . '**' . ($deptFull ? ' in the **' . $deptFull . '**' : '') . ', effective from **' . $since . '**. The employee is currently in active service with the company.'
                        : 'This is to formally confirm that ' . $name . $idTxt . ' was employed by ' . $co . ' as **' . $pos . '**' . ($deptFull ? ' in the **' . $deptFull . '**' : '') . ' from **' . $since . '** to **' . ldate(lf($f, 'end_date')) . '**.';
            }
            $p[] = implode("\n", array_map(fn ($k, $v) => '| ' . $k . ' | ' . $v, array_keys($rows), $rows));
            if (lf($f, 'salary') !== '') {
                $p[] = $who . ' ' . ($current ? 'receives' : 'received') . ' a gross monthly salary of ' . money_phrase(lf($f, 'salary'), $cur) . '.';
                $annual = lf($f, 'annual');
                if (str_starts_with($annual, 'Show (12')) {
                    $num = (float) str_replace([',', ' '], '', preg_replace('~^[A-Za-z$€£]+\\s*~', '', lf($f, 'salary')));
                    if ($num > 0) {
                        $p[] = 'This amounts to a gross annual salary of ' . money_phrase((string) ($num * 12), $cur) . '.';
                    }
                } elseif (str_starts_with($annual, 'Show — I enter') && lf($f, 'annual_amount') !== '') {
                    $p[] = 'The gross annual salary is ' . money_phrase(lf($f, 'annual_amount'), $cur) . '.';
                }
            }
            if (lf($f, 'leave_start') && lf($f, 'leave_end')) {
                $p[] = $who . ' has been granted approved leave from **' . ldate(lf($f, 'leave_start')) . '** to **' . ldate(lf($f, 'leave_end')) . '** for their planned travel' . (lf($f, 'destination') ? ' to ' . lf($f, 'destination') : '') . ' and is expected to resume their duties upon return.';
            }
            if (lf($f, 'extra')) {
                $p[] = lf($f, 'extra');
            }
            $p[] = 'This letter has been issued ' . ($isEmp ? 'at the employee\'s request' : 'at the request of ' . $name) . ' for official purposes. For verification, please contact ' . $co . ' using the official contact details stated on this letter or verify this document using the reference number above.';
            break;

        case 'experience':
            $recipientBlock = 'TO WHOM IT MAY CONCERN';
            $subject = 'CERTIFICATE OF SERVICE — ' . strtoupper($name);
            $closing = 'Yours faithfully';
            $p[] = 'This is to certify that ' . $name . ' has worked with ' . $co . ' as **' . $posDept . '** from **' . ldate(lf($f, 'start_date')) . '**' . (lf($f, 'end_date') ? ' to **' . ldate(lf($f, 'end_date')) . '**.' : ' to date.');
            if (lf($f, 'duties')) {
                $p[] = 'During this period the main duties included:';
                $p[] = lines_to_list(lf($f, 'duties'));
            }
            $rem = lf($f, 'remark', 'Very good');
            if ($rem !== 'No remark') {
                $p[] = 'During the period of service, the conduct and performance were found to be **' . strtolower($rem) . '**.';
            }
            $p[] = 'We wish ' . $name . ' every success in future endeavours.';
            break;

        case 'warning':
            $lvl = lf($f, 'level', 'First Written Warning');
            $subject = strtoupper($lvl);
            $p[] = $dear;
            $p[] = 'This letter is a formal **' . strtolower($lvl) . '** concerning the following matter' . (lf($f, 'incident_date') ? ' that occurred on ' . ldate(lf($f, 'incident_date')) : '') . ':';
            $p[] = lf($f, 'issue');
            $p[] = 'This conduct is contrary to the policies and standards of ' . $co . '. You are required to ' . rtrim(lf($f, 'expected'), '.') . '.';
            $p[] = 'Please note that any further breach may lead to further disciplinary action, up to and including termination of employment.';
            $p[] = 'You may submit a written response to this letter within ' . number_words((int) lf($f, 'reply_days', '3')) . ' (' . (int) lf($f, 'reply_days', '3') . ') working days of receiving it. A copy of this letter will be kept in your personnel file.';
            $p[] = "**Acknowledgement of receipt**\nName: ____________________   Signature: ____________________   Date: ____________________";
            break;

        case 'termination':
            $subject = 'TERMINATION OF EMPLOYMENT';
            $p[] = $dear;
            $p[] = 'We regret to inform you that your employment with ' . $co . ' as ' . $posDept . ' is terminated with effect from **' . ldate(lf($f, 'effective_date')) . '**.';
            $p[] = 'Reason: ' . lf($f, 'reason');
            if (lf($f, 'notice')) {
                $p[] = 'Notice: ' . lf($f, 'notice') . '.';
            }
            $p[] = 'You will be paid ' . rtrim(lf($f, 'settlement'), '.') . ', after clearance with all departments.';
            $p[] = 'You are requested to return all company property in your possession, including ' . rtrim(lf($f, 'property'), '.') . ', to the Human Resources office on or before the effective date.';
            $p[] = 'We thank you for your service to the company and wish you well in the future.';
            break;

        case 'resignation_acceptance':
            $subject = 'ACCEPTANCE OF RESIGNATION';
            $p[] = $dear;
            $p[] = 'We acknowledge receipt of your letter of resignation dated ' . ldate(lf($f, 'resignation_date')) . ' from the position of ' . $posDept . '.';
            $p[] = 'The management of ' . $co . ' has accepted your resignation. Your last working day will be **' . ldate(lf($f, 'last_day')) . '**.';
            $p[] = 'Before your departure, please hand over all files, pending work and company property' . (lf($f, 'handover_to') ? ' to ' . lf($f, 'handover_to') : '') . ' and complete the clearance process. Your final dues will be paid after clearance, in accordance with your contract.';
            $p[] = 'We thank you for your contribution to the company and wish you success in your future career.';
            break;

        case 'authorization':
            $recipientBlock = lf($f, 'addressed_to');
            $subject = 'LETTER OF AUTHORIZATION';
            $closing = 'Yours faithfully';
            $p[] = 'Dear Sir/Madam,';
            $who = $name . ($pos ? ', ' . $pos . ',' : '') . ' holder of ' . lf($f, 'id_type', 'Passport') . ' No. **' . lf($f, 'id_number') . '**,';
            $p[] = $co . ' hereby authorizes ' . $who . ' to ' . rtrim(lf($f, 'purpose'), '.') . ' on behalf of the company.';
            if (lf($f, 'cargo_ref')) {
                $p[] = "Details:\n" . lines_to_list(lf($f, 'cargo_ref'));
            }
            if (lf($f, 'valid_from') || lf($f, 'valid_until')) {
                $p[] = 'This authorization is valid' . (lf($f, 'valid_from') ? ' from ' . ldate(lf($f, 'valid_from')) : '') . (lf($f, 'valid_until') ? ' until ' . ldate(lf($f, 'valid_until')) : '') . '.';
            }
            $p[] = 'Kindly accord the authorized person the necessary assistance. The company takes full responsibility for all actions carried out by the authorized person within the scope of this letter.';
            $p[] = "Specimen signature of the authorized person: ______________________________";
            break;

        case 'introduction':
            $recipientBlock = lf($f, 'addressed_to');
            $subject = 'LETTER OF INTRODUCTION — ' . strtoupper($co);
            $p[] = (lf($f, 'salutation') ?: 'Dear Sir/Madam') . ',';
            $p[] = 'We are pleased to introduce ' . $co . ', ' . ($entity['key'] === 'libdex' ? 'the parent company of the Libdex Group' : 'a member of the Libdex Group') . '. Libdex is an import, export and logistics group whose companies include Libdex Merchants Ltd, registered in Kenya, and Libdex Import and Export Ltd, registered in Ethiopia, together with the iTrackzen GPS fleet-tracking brand (itrackzen.net).';
            $p[] = 'Our services include import and export handling, freight forwarding by sea, air and road, customs clearance, road transport, warehousing, procurement and GPS fleet tracking.';
            $p[] = 'The purpose of this letter is ' . rtrim(lf($f, 'purpose'), '.') . '.';
            if (lf($f, 'person_name')) {
                $p[] = 'We hereby introduce ' . $name . ($pos ? ', our ' . $pos . ',' : '') . ' who is authorized to discuss this matter with you on behalf of the company. Any assistance given to our representative will be highly appreciated.';
            }
            $p[] = 'We look forward to a fruitful relationship. For further information, please contact us using the details below.';
            break;

        case 'invitation':
            $recipientBlock = lf($f, 'addressed_to');
            $subject = 'INVITATION LETTER — ' . strtoupper($name) . ' (PASSPORT NO. ' . strtoupper(lf($f, 'passport')) . ')';
            $closing = 'Yours faithfully';
            $p[] = 'Dear Sir/Madam,';
            $p[] = $co . ' is pleased to invite ' . $name . ', a national of ' . lf($f, 'nationality') . ', holder of passport number **' . lf($f, 'passport') . '**' . (lf($f, 'visitor_company') ? ', ' . lf($f, 'visitor_company') : '') . ', to visit ' . lf($f, 'destination') . ' from **' . ldate(lf($f, 'from')) . '** to **' . ldate(lf($f, 'to')) . '**.';
            $p[] = 'The purpose of the visit is ' . rtrim(lf($f, 'purpose'), '.') . '.';
            $cost = lf($f, 'costs');
            $p[] = match ($cost) {
                'Libdex covers accommodation' => 'During the visit, ' . $co . ' will cover the cost of accommodation. All other costs will be met by the visitor.',
                'Libdex covers accommodation and local transport' => 'During the visit, ' . $co . ' will cover the cost of accommodation and local transport. All other costs will be met by the visitor.',
                'Libdex covers all costs' => $co . ' will cover the costs of the visit, including travel, accommodation and local transport.',
                default => 'All costs of travel and accommodation will be met by the visitor.',
            };
            $p[] = 'We confirm that the visit is for business purposes only. We kindly request you to grant the necessary visa. Please do not hesitate to contact us should you need any further information.';
            break;

        case 'board_resolution':
            $recipientBlock = '';
            $subject = 'RESOLUTION OF THE BOARD OF DIRECTORS OF ' . strtoupper($co);
            $closing = '';
            $directors = array_values(array_map(fn ($l) => $l['name'], board()));
            $p[] = 'Minutes of the meeting of the Board of Directors of ' . $co . ' held on **' . ldate(lf($f, 'meeting_date')) . '**' . (lf($f, 'place') ? ' at ' . lf($f, 'place') : '') . '.';
            $p[] = "**Present:**\n" . implode("\n", array_map(fn ($d) => '- ' . $d . ($d === lf($f, 'chair') ? ' (Chairperson of the meeting)' : ''), $directors));
            $p[] = 'Having confirmed that a quorum was present, the Board of Directors **RESOLVED** as follows:';
            $i = 1;
            $res = [];
            foreach (array_filter(array_map('trim', preg_split('~\R~', lf($f, 'resolutions')))) as $line) {
                $res[] = $i++ . '. ' . $line;
            }
            $p[] = implode("\n", $res);
            $p[] = 'There being no other business, the meeting was closed. Certified as a true record of the resolutions of the Board.';
            break;

        case 'memo':
            $recipientBlock = '';
            $subject = strtoupper(lf($f, 'subject_line', '')) ?: 'MEMO';
            $closing = '';
            $p[] = lf($f, 'message');
            break;

        case 'personal_statement':
            $recipientBlock = lf($f, 'addressed_to');
            $country = lf($f, 'country', 'Canada');
            $nat = lf($f, 'nationality');
            $home = trim(preg_replace('~\s*\R\s*~', ', ', lf($f, 'home_address')));
            $pairs = fn (string $k) => array_values(array_filter(array_map(fn ($l) => array_map('trim', explode('|', $l)), preg_split('~\R~', lf($f, $k))), fn ($r) => $r[0] !== ''));
            $others = $pairs('other_companies');
            $income = $pairs('income');
            $costs = $pairs('costs');
            $trips = $pairs('travel');
            $refused = lf($f, 'refused') === 'Yes';
            $future = lf($f, 'future_visits', 'Yes') === 'Yes';
            $fund = lf($f, 'funding');
            $subject = 'PURPOSE OF VISIT' . ($fund !== 'Do not mention' ? ', FINANCIAL CAPACITY' : '') . ' AND COMMITMENT TO RETURN — ' . strtoupper(lf($f, 'visa_type')) . ' APPLICATION';
            $closing = 'Yours sincerely';
            $n = 0;
            $h = function (string $t) use (&$n): string {
                return '## ' . (++$n) . '. ' . $t;
            };
            $table = fn (array $rows) => implode("\n", array_map(fn ($r) => '| ' . $r[0] . ' | ' . ($r[1] ?? ''), $rows));

            $p[] = 'Dear Visa Officer,';
            $p[] = 'I, **' . lf($f, 'person_name') . '**, ' . (preg_match('~^[AEIOU]~i', $nat) ? 'an ' : 'a ') . $nat . ' national holding Passport No. **' . lf($f, 'id_number') . '** and residing in ' . $home
                . ', respectfully submit this letter in support of my application for a ' . lf($f, 'visa_type') . '. It explains the purpose of my visit'
                . ($fund !== 'Do not mention' ? ', how I will pay for it' : '') . ', my ties to Somalia and why I will return on time.';

            // 1. purpose
            $p[] = $h('Purpose of my visit');
            $start = lf($f, 'course_start');
            $end = lf($f, 'course_end');
            $short = $start && $end && strtotime($end) <= strtotime($start . ' +6 months');
            $p[] = 'I will attend the **' . lf($f, 'course') . '** at **' . lf($f, 'school') . (lf($f, 'school_city') ? ', ' . lf($f, 'school_city') : '') . '**, from **' . ldate($start) . ' to ' . ldate($end) . '**.'
                . ($short && stripos(lf($f, 'visa_type'), 'visitor') !== false ? ' As the programme lasts less than six months, I am applying as a visitor.' : '');
            $p[] = 'My work requires me to deal in English with international partners, suppliers, banks and government authorities. ' . rtrim(lf($f, 'course_reason'), '.') . '.'
                . ($future ? ' Outside class hours I plan only limited sightseeing.' : '') . ' My letter of acceptance and travel bookings are enclosed.';

            // 2. work and companies
            $p[] = $h(count($others) ? 'My work and businesses' : 'My work');
            $about = $entity['key'] === 'libdex'
                ? ', an import, export and logistics company headquartered in Mogadishu with registered business interests in Kenya and Ethiopia'
                : ', a member of the Libdex Group of companies, headquartered in Mogadishu, Somalia';
            $ref = lf($f, 'appointment_ref');
            $p[] = 'I am **' . $pos . ' of ' . $co . '**' . $about . '.'
                . (lf($f, 'new_role') ? ' Under the company\'s regional plan, I have also been entrusted to ' . rtrim(lf($f, 'new_role'), '.') . ($ref ? ' (company letter Ref. ' . $ref . ')' : '') . '.' : '');
            $company = fn ($o) => $o[1] ?? '';
            if (count($others) === 1) {
                $o = $others[0];
                $p[] = 'I am also **' . $o[0] . ' of ' . $company($o) . '**' . (!empty($o[2]) ? ', ' . $o[2] : '') . '. Both companies depend on my direct involvement. Employment letters, company registration certificates and evidence of my positions and shareholdings are enclosed.';
            } elseif ($others) {
                $p[] = "I also hold the following positions:\n" . implode("\n", array_map(fn ($o) => '- **' . $o[0] . '** — ' . $company($o) . (!empty($o[2]) ? ', ' . $o[2] : ''), $others));
                $p[] = 'These companies depend on my direct involvement. Employment letters, company registration certificates and evidence of my positions and shareholdings are enclosed.';
            } else {
                $p[] = 'The company depends on my direct involvement. My employment letter and supporting company documents are enclosed.';
            }

            // 3. leave
            if (lf($f, 'leave_start') && lf($f, 'leave_end')) {
                $p[] = $h('Approved leave and return to work');
                $p[] = 'I have been granted official leave from **' . ldate(lf($f, 'leave_start')) . ' to ' . ldate(lf($f, 'leave_end')) . '**. Temporary arrangements are in place during my absence'
                    . (lf($f, 'work_resume') ? ', and I am expected to resume my duties on **' . ldate(lf($f, 'work_resume')) . '**' : '')
                    . (lf($f, 'after_return') ? ', when I am scheduled to ' . rtrim(lf($f, 'after_return'), '.') : '')
                    . '. Letters confirming my leave and my return date are enclosed.';
            }

            // 4. money
            if ($fund !== 'Do not mention' || $income || $costs) {
                $p[] = $h('How I will pay for the visit');
                $p[] = match ($fund) {
                    'The company (sponsorship)' => $co . ' will pay the cost of my tuition, travel and stay, as this training is directly connected to my responsibilities with the company.',
                    'Myself together with the company' => 'The cost of my tuition, travel and stay will be covered by my own income and savings together with the support of ' . $co . '.',
                    'Do not mention' => '',
                    default => 'I will pay the entire cost of the visit myself, from my own income and savings.',
                };
                if ($income) {
                    $p[] = '**My income and savings:**';
                    $p[] = $table($income);
                }
                if ($costs) {
                    $p[] = '**Estimated cost of the visit:**';
                    $p[] = $table($costs);
                }
                $p[] = ($fund === 'Do not mention' ? '' : 'My funds cover the full cost while I continue to meet my obligations at home. ')
                    . 'I will not work in ' . $country . ' or need support from anyone there. Bank statements and salary records are enclosed.';
            }

            // 5. ties
            $p[] = $h('My ties to Somalia');
            $ties = ['My home in ' . ($home ?: 'Somalia') . (lf($f, 'residence') ? ', where I live legally as the ' . preg_replace('~^(the|a|an)\s+~i', '', rtrim(lf($f, 'residence'), '.')) : '') . '.'];
            $ties[] = 'My position at ' . $co . ($others ? ' and my positions in my other companies' : '') . '.';
            foreach (array_filter(array_map('trim', preg_split('~\R~', lf($f, 'ties')))) as $t) {
                $ties[] = rtrim($t, '.') . '.';
            }
            $ties[] = 'My ongoing financial, contractual and business commitments in Somalia and the region.';
            $p[] = "My life, family and work are in Somalia and the region. I will return because of:\n" . implode("\n", array_map(fn ($t) => '- ' . $t, $ties));

            // 6. travel history / previous refusal
            if ($trips || $refused) {
                $p[] = $h($trips && $refused ? 'Travel history and previous application' : ($trips ? 'Travel history' : 'Previous application'));
                if ($trips) {
                    $p[] = "My recent travel abroad:\n" . implode("\n", array_map(fn ($t) => '- ' . $t[0] . (!empty($t[1]) ? ' (' . $t[1] . ')' : ''), $trips))
                        . "\nOn each trip I returned home as planned. Passport stamps, visas and itineraries are enclosed.";
                }
                if ($refused) {
                    $p[] = 'My previous application for a ' . $country . ' visa was refused' . (lf($f, 'refused_when') ? ' in **' . lf($f, 'refused_when') . '**' : '')
                        . (lf($f, 'refused_why') ? ', mainly over ' . rtrim(lf($f, 'refused_why'), '.') : '')
                        . '. This application answers those points directly with new and verifiable evidence, listed at the end of this letter.';
                }
            }

            // 7. return
            $p[] = $h('My commitment to return');
            $p[] = 'My visit is temporary and limited to this programme. After the course ends on ' . ldate($end) . ', I will leave ' . $country . ' and **return to Somalia on or before ' . ldate(lf($f, 'return_by')) . '** to resume my duties, my business commitments and my family responsibilities. I will not work, study beyond this programme or stay beyond my authorised period, and I will respect every condition of my visa.'
                . ($future ? ' This matters to me: I hope to visit ' . $country . ' again in the future for business and tourism, and a good travel record is essential for that.' : '');
            $p[] = lf($f, 'extra');
            $p[] = 'All information in this letter is true and supported by the enclosed documents. I respectfully request your favourable consideration of my application and remain available to provide any further information.';
            break;

        case 'general':
        default:
            $recipientBlock = lf($f, 'addressed_to');
            $subject = strtoupper(lf($f, 'subject'));
            $closing = lf($f, 'closing', 'Yours faithfully');
            $p[] = (lf($f, 'salutation') ?: 'Dear Sir/Madam') . ',';
            $p[] = lf($f, 'message');
            break;
    }

    return [
        'subject' => $subject,
        'body' => implode("\n\n", array_filter($p, fn ($x) => trim($x) !== '')),
        'recipient' => $name,
        'recipient_block' => $recipientBlock,
        'closing' => $closing,
    ];
}

function letter_ref(string $entity, string $type): string
{
    $dept = match (true) {
        in_array($type, ['leave_approval', 'leave_notice', 'appointment', 'promotion', 'employment_confirmation', 'experience', 'warning', 'termination', 'resignation_acceptance'], true) => 'HR',
        in_array($type, ['board_resolution'], true) => 'BRD',
        in_array($type, ['memo'], true) => 'MEMO',
        default => 'ADM',
    };
    $year = date('Y');
    $n = next_counter('letter:' . $entity . ':' . $dept . ':' . $year);
    return entity_prefix($entity) . '/' . $dept . '/' . $year . '/' . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
}

function verify_code(): string
{
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    do {
        $c = '';
        for ($i = 0; $i < 10; $i++) {
            $c .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
        $c = substr($c, 0, 5) . '-' . substr($c, 5);
    } while (val('SELECT 1 FROM letters WHERE verify_code = ? UNION SELECT 1 FROM payslips WHERE verify_code = ?', [$c, $c]));
    return $c;
}

function letter_type_title(string $type): string
{
    return letter_types()[$type]['title'] ?? ucfirst(str_replace('_', ' ', $type));
}
