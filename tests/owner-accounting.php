<?php

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/bootstrap.php';
$checks = 0;
function accountingCheck(bool $ok, string $message): void
{
    global $checks;
    if (!$ok) { throw new RuntimeException('FAIL: ' . $message); }
    $checks++;
    echo "PASS: $message\n";
}
try {
    Database::transaction(function () {
        $prefix = 'accounting-' . bin2hex(random_bytes(5));
        User::create('Owner accounting', $prefix . '@example.test', '0900000001', 'Test@12345', 'owner', 'Accounting venue');
        $owner = (int)Database::q('SELECT id FROM users WHERE email=?', [$prefix . '@example.test'])->fetchColumn();
        Database::q("UPDATE users SET status='active' WHERE id=?", [$owner]);
        Database::q("UPDATE owner_profiles SET bank_bin='970436',account_no='123456789',account_name='TEST OWNER' WHERE user_id=?", [$owner]);
        Pitch::add($owner, '=SUM(1,1)', 'Sân 5 người', 100000, 150000);
        $pitch = Pitch::byOwner($owner)[0];
        $date = date('Y-m-d', strtotime('+5 days'));
        $before = Booking::create(3, $pitch, $date, [10]);
        accountingCheck(Pitch::updatePrices((int)$pitch['id'], $owner, 125001, 175001, 100000, 150000), 'owner can change non-rounded prices');
        accountingCheck(!Pitch::updatePrices((int)$pitch['id'], 2, 500000, 500000, 125001, 175001), 'another owner cannot change price');
        accountingCheck(!Pitch::updatePrices((int)$pitch['id'], $owner, 500000, 500000, 100000, 150000), 'stale price edit cannot overwrite newer price');
        $after = Booking::create(3, $pitch, $date, [11]);
        accountingCheck((int)Booking::mine($before['id'], 3)['total'] === 100000 && $after['total'] === 125001, 'new bookings use latest prices while old bookings retain agreed amount');
        accountingCheck(!Booking::confirmPaid($before['id'], 2, 'cash', 200000), 'foreign owner cannot collect payment');
        try { Booking::confirmPaid($before['id'], $owner, 'cash', 99999); throw new RuntimeException('Underpayment unexpectedly accepted'); }
        catch (HttpException $error) { accountingCheck($error->status === 422, 'underpaid cash rejected'); }
        accountingCheck(Booking::mine($before['id'], 3)['status'] === 'confirmed' && !(int)Database::q('SELECT COUNT(*) FROM payments WHERE booking_id=?', [$before['id']])->fetchColumn(), 'underpaid cash leaves booking and ledger unchanged');
        accountingCheck(Booking::confirmPaid($before['id'], $owner, 'cash', 200000), 'cash collection succeeds');
        $cash = Database::q('SELECT * FROM payments WHERE booking_id=?', [$before['id']])->fetch();
        accountingCheck((int)$cash['amount'] === 100000 && (int)$cash['cash_received'] === 200000 && (int)$cash['cash_change'] === 100000, 'ledger records actual charge separately from tender and change');
        accountingCheck(!Booking::confirmPaid($before['id'], $owner, 'bank_transfer'), 'repeat or alternate payment cannot double collect');
        accountingCheck(Booking::confirmPaid($after['id'], $owner, 'bank_transfer', null, 'BANK-QA-1'), 'bank transfer collection succeeds');
        $bank = Database::q('SELECT * FROM payments WHERE booking_id=?', [$after['id']])->fetch();
        accountingCheck($bank['cash_received'] === null && $bank['cash_change'] === null && $bank['reference'] === 'BANK-QA-1', 'transfer ledger has reference but no fictitious cash');
        $year = (int)date('Y'); $month = (int)date('n');
        OwnerReport::saveTarget($owner, $year, $month, 1000000, 10);
        OwnerReport::saveTarget($owner, $year, 0, 12000000, 120);
        $r = OwnerReport::get($owner, $year, $month);
        accountingCheck($r['summary']['collected'] === 225001 && $r['summary']['cash'] === 100000 && $r['summary']['bank_transfer'] === 125001 && $r['summary']['paid_bookings'] === 2, 'monthly report uses actual receipts, not tender or booking dates');
        accountingCheck((int)$r['target']['revenue_target'] === 1000000 && (int)OwnerReport::get($owner, $year, 0)['target']['revenue_target'] === 12000000, 'month and year KPI targets persist independently');
        accountingCheck(count($r['series']) === (int)date('t') && count(OwnerReport::get($owner, $year, 0)['series']) === 12, 'charts include zero-activity days and all 12 months');
        $cancellation = Booking::cancelByOwner($before['id'], $owner);
        accountingCheck((int)$cancellation['refund_amount'] === 100000 && OwnerReport::get($owner, $year, $month)['summary']['pending_refunds'] === 100000, 'pending refund is visible separately before payout');
        accountingCheck(!Booking::refundDone($before['id'], 2), 'another owner cannot confirm refund');
        accountingCheck(Booking::refundDone($before['id'], $owner) && !Booking::refundDone($before['id'], $owner), 'refund completed once');
        Database::q("UPDATE bookings SET refund_status='pending',refund_amount=70000 WHERE id=?", [$before['id']]);
        accountingCheck(Booking::refundDone($before['id'], $owner), 'new late-transfer refund is a separate payout');
        $r = OwnerReport::get($owner, $year, $month);
        accountingCheck($r['summary']['refunds'] === 170000 && $r['summary']['net'] === 55001 && count($r['refunds']) === 2, 'refund ledger preserves prior payouts when a new liability is created');
        $prior = $year - 1;
        Database::q('UPDATE payments SET created_at=? WHERE booking_id=?', [sprintf('%04d-12-31 23:59:59', $prior), $after['id']]);
        Database::q('UPDATE bookings SET paid_at=? WHERE id=?', [sprintf('%04d-12-31 23:59:59', $prior), $after['id']]);
        accountingCheck(OwnerReport::get($owner, $prior, 12)['summary']['collected'] === 125001 && OwnerReport::get($owner, $year, 0)['summary']['collected'] === 100000, 'report period boundaries exclude adjacent year');
        accountingCheck(count(OwnerReport::get($owner, 2000, 2)['series']) === 29 && OwnerReport::get($owner, 2000, 2)['summary']['collected'] === 0, 'empty leap-year period renders zero bins');
        $other = OwnerReport::get(2, $year, 0);
        accountingCheck(!array_filter($other['payments'], fn ($row) => (int)$row['pitch_id'] === (int)$pitch['id']), 'reports never include another owner transactions');
        // More than the recent bookings limit must still appear in accounting exports/reports.
        for ($i = 0; $i < 55; $i++) {
            $b = Booking::create(3, $pitch, date('Y-m-d', strtotime('+' . ($i + 20) . ' days')), [10]);
            Booking::confirmPaid($b['id'], $owner, 'cash', 200000);
        }
        accountingCheck(count(OwnerReport::get($owner, $year, $month)['payments']) === 56, 'report reads all receipts beyond the 50-order dashboard limit');
        $xlsx = Spreadsheet::build(['Tong quan' => [['Tên', 'Tiền'], ['=SUM(1,1)', 125001], ['Tiếng Việt & <test>', 0]]]);
        $path = sys_get_temp_dir() . '/sannha-accounting-' . bin2hex(random_bytes(5)) . '.zip';
        try {
            file_put_contents($path, $xlsx);
            $zip = new PharData($path);
            accountingCheck(isset($zip['[Content_Types].xml'], $zip['xl/workbook.xml'], $zip['xl/worksheets/sheet1.xml']), 'generated XLSX opens as a valid ZIP package without zip extension');
            $sheet = $zip['xl/worksheets/sheet1.xml']->getContent();
            $dom = new DOMDocument();
            accountingCheck($dom->loadXML($sheet) && str_contains($sheet, 't="inlineStr"') && !str_contains($sheet, '<f>') && str_contains($sheet, '=SUM(1,1)'), 'spreadsheet preserves Vietnamese and treats formula-like names as literal text');
        } finally { if (is_file($path)) { unlink($path); } }
        throw new RuntimeException('ACCOUNTING_ROLLBACK');
    });
} catch (RuntimeException $error) {
    if ($error->getMessage() !== 'ACCOUNTING_ROLLBACK') { throw $error; }
}
echo "$checks owner accounting checks passed. Fixtures rolled back.\n";
