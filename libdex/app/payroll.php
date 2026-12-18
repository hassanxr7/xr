<?php
/** Libdex — payroll: monthly payslips for staff, printed on the company letterhead and verifiable online. */
declare(strict_types=1);

function earning_presets(): array
{
    return ['Basic salary', 'Housing allowance', 'Transport allowance', 'Communication allowance', 'Responsibility allowance', 'Overtime', 'Bonus', 'Commission', 'Per diem / travel allowance', 'Arrears'];
}

function deduction_presets(): array
{
    return ['Income tax (PAYE)', 'Social security / pension', 'Health insurance', 'Salary advance repayment', 'Loan repayment', 'Unpaid leave', 'Other deduction'];
}

function pay_methods(): array
{
    return ['Bank transfer', 'Mobile money', 'Cheque', 'Cash'];
}

/** "2026-12" → "December 2026". */
function period_label(string $period): string
{
    $t = strtotime($period . '-01');
    return $t ? date('F Y', $t) : $period;
}

/** "2026-12" → "1–31 December 2026". */
function period_range(string $period): string
{
    $t = strtotime($period . '-01');
    return $t ? '1–' . date('t F Y', $t) : $period;
}

/** Clean list of [label, amount] lines: blank labels and zero amounts are dropped. */
function pay_lines(array $labels, array $amounts): array
{
    $out = [];
    foreach ($labels as $i => $label) {
        $label = trim((string) $label);
        $amount = round((float) str_replace(',', '', (string) ($amounts[$i] ?? 0)), 2);
        if ($label !== '' && $amount != 0.0) {
            $out[] = ['label' => $label, 'amount' => $amount];
        }
    }
    return $out;
}

function pay_sum(array $lines): float
{
    return round(array_sum(array_map(fn ($l) => (float) $l['amount'], $lines)), 2);
}

function payslip_ref(string $entity, string $period): string
{
    $year = substr($period, 0, 4) ?: date('Y');
    $n = next_counter('payslip:' . $entity . ':' . $year);
    return entity_prefix($entity) . '/PAY/' . $year . '/' . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
}

/** Show only the last four digits of a bank account or phone number. */
function mask_account(string $acc): string
{
    $acc = trim($acc);
    $digits = preg_replace('~\s+~', '', $acc);
    if (strlen($digits) <= 4) {
        return $acc;
    }
    return str_repeat('•', min(8, strlen($digits) - 4)) . substr($digits, -4);
}

/** Totals of the issued payslips of one person from January up to and including $period. */
function payslip_ytd(?int $staffId, string $employeeName, string $period, string $currency): array
{
    $year = substr($period, 0, 4);
    $r = row(
        "SELECT COALESCE(SUM(gross),0) g, COALESCE(SUM(total_deductions),0) d, COALESCE(SUM(net),0) n, COUNT(*) c FROM payslips
         WHERE status = 'issued' AND currency = ? AND substr(period,1,4) = ? AND period <= ? AND " . ($staffId ? 'staff_id = ?' : 'employee_name = ?'),
        [$currency, $year, $period, $staffId ?: $employeeName]
    );
    return ['gross' => (float) $r['g'], 'deductions' => (float) $r['d'], 'net' => (float) $r['n'], 'months' => (int) $r['c']];
}

/**
 * A new draft for a staff member: copies the lines of their last payslip, or starts from the salary on the staff record.
 */
function payslip_draft(array $st, string $period, string $payDate, int $userId): int
{
    $last = row('SELECT * FROM payslips WHERE staff_id = ? ORDER BY period DESC, id DESC LIMIT 1', [$st['id']]);
    $earnings = $last ? json_decode($last['earnings'], true) : ((float) $st['salary'] > 0 ? [['label' => 'Basic salary', 'amount' => (float) $st['salary']]] : []);
    $deductions = $last ? json_decode($last['deductions'], true) : [];
    // one-off lines are not carried to the next month
    $earnings = array_values(array_filter($earnings ?: [], fn ($l) => !in_array($l['label'], ['Bonus', 'Overtime', 'Arrears', 'Commission'], true)));
    $deductions = array_values(array_filter($deductions ?: [], fn ($l) => $l['label'] !== 'Unpaid leave'));
    $gross = pay_sum($earnings);
    $ded = pay_sum($deductions);
    return insert('payslips', [
        'staff_id' => $st['id'], 'entity' => $st['entity'] ?: 'libdex', 'ref' => payslip_ref($st['entity'] ?: 'libdex', $period), 'verify_code' => verify_code(),
        'period' => $period, 'pay_date' => $payDate ?: null, 'currency' => $last['currency'] ?? ($st['salary_currency'] ?: 'USD'),
        'employee_name' => $st['name'], 'employee_title' => $st['title'], 'employee_no' => $st['staff_no'], 'position' => $st['position'], 'department' => $st['department'],
        'id_number' => $st['id_number'], 'start_date' => $st['start_date'],
        'earnings' => json_encode($earnings, JSON_UNESCAPED_UNICODE), 'deductions' => json_encode($deductions, JSON_UNESCAPED_UNICODE),
        'gross' => $gross, 'total_deductions' => $ded, 'net' => round($gross - $ded, 2),
        'pay_method' => $st['pay_method'] ?: 'Bank transfer', 'bank_name' => $st['bank_name'], 'bank_account' => $st['bank_account'], 'tax_no' => $st['tax_no'],
        'signer_name' => $last['signer_name'] ?? '', 'signer_title' => $last['signer_title'] ?? '',
        'status' => 'draft', 'created_by' => $userId, 'created_at' => now(),
    ]);
}

/** "USD 1,500.00" → "One Thousand Five Hundred United States Dollars". */
function pay_words(float $amount, string $cur): string
{
    $names = currency_names() + ['CNY' => 'Chinese Yuan'];
    return amount_words($amount) . ' ' . ($names[$cur] ?? $cur);
}
