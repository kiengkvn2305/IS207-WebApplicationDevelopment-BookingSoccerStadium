<?php
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/bootstrap.php';
$checks = 0; $ids = []; $prefix = 'OPS_' . strtoupper(bin2hex(random_bytes(4)));
function opCheck(bool $ok, string $message): void {
    global $checks;
    if (!$ok) { throw new RuntimeException('FAIL: ' . $message); }
    $checks++; echo "PASS: $message\n";
}
function opRequest(array &$client, string $path, ?array $body = null): array {
    $context = stream_context_create(['http' => ['method' => $body === null ? 'GET' : 'POST',
        'header' => "Content-Type: application/json\r\nCookie: " . ($client['cookie'] ?? '') . "\r\nX-CSRF-Token: " . ($client['csrf'] ?? ''),
        'content' => $body === null ? '' : json_encode($body), 'ignore_errors' => true, 'timeout' => 10]]);
    $raw = file_get_contents('http://127.0.0.1:8089/' . $path, false, $context); $status = 0;
    foreach ($http_response_header as $header) {
        if (preg_match('/^HTTP\/\S+ (\d+)/', $header, $m)) { $status = (int)$m[1]; }
        if (preg_match('/^Set-Cookie: (PHPSESSID=[^;]+)/i', $header, $m)) { $client['cookie'] = $m[1]; }
    }
    $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
    if ($path === 'api/me') { $client['csrf'] = $data['csrf']; }
    return ['status' => $status, 'data' => $data];
}
function opLogin(string $email, string $password = 'Test@12345'): array {
    $client = []; opRequest($client, 'api/me');
    opCheck(opRequest($client, 'api/login', compact('email','password'))['status'] === 200, 'login ' . $email);
    opRequest($client, 'api/me'); return $client;
}
try {
    foreach (['owner','customer','customer2','owner2'] as $role) {
        $email = strtolower($prefix . '-' . $role) . '@example.test';
        User::create('Operations ' . $role . ' ' . $prefix, $email, '0900000001', 'Test@12345', str_starts_with($role, 'owner') ? 'owner' : 'customer', 'Operations venue ' . $role);
        $ids[$role] = (int)User::byEmail($email)['id'];
    }
    foreach (['owner','owner2'] as $role) {
        User::applyAction('approve', $ids[$role]);
        OwnerProfile::update($ids[$role], 'Operations venue ' . $role, '', null, null, '970436', '123456789', 'TEST OWNER', 1);
        Pitch::add($ids[$role], 'Operations pitch', 'Sân 5 người', 100000, 150000);
    }
    $p = Pitch::byOwner($ids['owner'])[0]; $p2 = Pitch::byOwner($ids['owner2'])[0];
    $owner = opLogin(User::find($ids['owner'])['email']); $other = opLogin(User::find($ids['owner2'])['email']);
    $customer = opLogin(User::find($ids['customer'])['email']); $customer2 = opLogin(User::find($ids['customer2'])['email']);
    $admin = opLogin('admin@sannha.vn', 'Admin@12345');
    $edit = ['id' => (int)$p['id'], 'name' => 'Sân đổi tên', 'type' => 'Sân 7 người', 'price' => 125000, 'peak_price' => 175000, 'edit_version' => 1, 'image_action' => 'keep'];
    opCheck(opRequest($other, 'api/owner/pitch-details', $edit)['status'] === 404, 'foreign owner cannot edit pitch');
    Pitch::saveImage((int)$p['id'], $ids['owner'], 'uploads/pitches/fixture.png'); $edit['edit_version'] = 2;
    opCheck(opRequest($owner, 'api/owner/pitch-details', $edit)['status'] === 200, 'owner edits name type and both prices');
    $fresh = Pitch::byOwner($ids['owner'])[0];
    opCheck($fresh['name'] === $edit['name'] && $fresh['type'] === $edit['type'] && (int)$fresh['price'] === 125000 && $fresh['image_path'] === 'uploads/pitches/fixture.png', 'keep photo while editing metadata');
    opCheck(opRequest($owner, 'api/owner/pitch-details', $edit)['status'] === 409, 'stale version rejected');
    $edit['edit_version'] = 3; $edit['image_action'] = 'delete';
    opCheck(opRequest($owner, 'api/owner/pitch-details', $edit)['status'] === 200 && Pitch::byOwner($ids['owner'])[0]['image_path'] === null, 'owner removes pitch photo');
    $date = date('Y-m-d', strtotime('+3 days'));
    $block = ['pitch_id' => (int)$p['id'], 'date' => $date, 'hours' => [8,10], 'reason' => 'Bảo trì mặt cỏ'];
    opCheck(opRequest($other, 'api/owner/block-slots', $block)['status'] === 404, 'foreign owner cannot block slots');
    opCheck(opRequest($owner, 'api/owner/block-slots', $block)['status'] === 200, 'multiple non-adjacent hours blocked together');
    $block['hours'] = [9,10];
    opCheck(opRequest($owner, 'api/owner/block-slots', $block)['status'] === 409 && !isset(Pitch::unavailableMap($date)[$p['id']][9]), 'one unavailable hour rolls back entire batch');
    $block['hours'] = [9,9];
    opCheck(opRequest($owner, 'api/owner/block-slots', $block)['status'] === 422, 'duplicate block hours rejected');
    $v = ['code' => $prefix, 'discount_type' => 'percent', 'discount_value' => 20, 'min_total' => 0, 'starts_at' => date('Y-m-d\TH:i', strtotime('-1 day')), 'ends_at' => date('Y-m-d\TH:i', strtotime('+5 days')), 'usage_limit' => 5];
    $result = opRequest($owner, 'api/owner/voucher', $v); $voucher = $result['data']['id'] ?? 0;
    opCheck($result['status'] === 200 && $voucher > 0, 'owner creates scoped voucher');
    opCheck(!isset(Voucher::quote($prefix, 100000, false, $ids['owner'])['error']) && isset(Voucher::quote($prefix, 100000, false, $ids['owner2'])['error']), 'voucher valid only for issuing owner');
    opCheck(opRequest($other, 'api/owner/voucher-toggle', ['id' => $voucher, 'active' => false])['status'] === 404, 'owner cannot disable another owner voucher');
    opCheck(opRequest($admin, 'api/admin/voucher-toggle', ['id' => $voucher, 'active' => false])['status'] === 422, 'admin cannot modify private voucher');
    opCheck(!in_array($voucher, array_column(Voucher::all(), 'id')), 'private voucher use counts excluded from admin');
    $book = Booking::create($ids['customer'], $p, $date, [11], $prefix);
    opCheck($book['total'] === 100000, 'booking uses latest price and owner discount');
    $pass = opRequest($customer, 'api/checkin-pass', ['booking_id' => $book['id']]); $payload = $pass['data']['pass']['payload'];
    opCheck($pass['status'] === 200 && str_starts_with($payload, 'SANNHA-CHECKIN:'), 'customer receives QR payload');
    opCheck(opRequest($customer, 'api/checkin-pass', ['booking_id' => $book['id']])['data']['pass']['payload'] === $payload, 'pass remains stable on reload');
    opCheck(opRequest($customer2, 'api/checkin-pass', ['booking_id' => $book['id']])['status'] === 404, 'customer cannot read another booking QR');
    $snapshot = opRequest($customer, 'api/booking-updates');
    opCheck($snapshot['status'] === 200 && count($snapshot['data']['bookings']) === 1 && $snapshot['data']['bookings'][0]['checked_in_at'] === null, 'customer live snapshot starts before check-in');
    opCheck(opRequest($customer2, 'api/booking-updates')['data']['bookings'] === [], 'live snapshot never exposes other customer bookings');
    opCheck(opRequest($owner, 'api/owner/checkin-lookup', ['payload' => $payload])['status'] === 409, 'wrong booking day rejected');
    // A date fixture permits deterministic same-day check-in, even when run after closing time.
    // MySQL session timestamp applies only to CLI, so use a future hour 24 for HTTP validation.
    Database::q('UPDATE bookings SET date=CURDATE(),end_hour=24 WHERE id=?', [$book['id']]);
    opCheck(opRequest($owner, 'api/owner/payment-info?id=' . $book['id'])['status'] === 409, 'payment info requires check-in');
    opCheck(opRequest($owner, 'api/owner/confirm-paid', ['id' => $book['id'], 'method' => 'cash', 'cash_received' => 200000])['status'] === 409, 'collection requires check-in');
    opCheck(opRequest($owner, 'api/owner/checkin-lookup', ['payload' => $pass['data']['pass']['code']])['status'] === 422, 'guessing short booking code is insufficient');
    opCheck(opRequest($other, 'api/owner/checkin-lookup', ['payload' => $payload])['status'] === 404, 'wrong owner cannot scan booking');
    $bad = substr($payload, 0, -1) . (str_ends_with($payload, 'a') ? 'b' : 'a');
    opCheck(opRequest($owner, 'api/owner/checkin', ['payload' => $bad])['status'] === 404, 'modified QR token rejected');
    opCheck(opRequest($owner, 'api/owner/checkin-lookup', ['payload' => $payload])['status'] === 200 && Booking::mine($book['id'], $ids['customer'])['checked_in_at'] === null, 'scan preview does not check in automatically');
    Database::q("CREATE TRIGGER qa_ops_notice BEFORE INSERT ON notifications FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected operation failure'");
    opCheck(opRequest($owner, 'api/owner/checkin', ['payload' => $payload])['status'] === 500, 'check-in notification failure reported');
    Database::q('DROP TRIGGER qa_ops_notice');
    opCheck(Booking::mine($book['id'], $ids['customer'])['checked_in_at'] === null, 'failed check-in fully rolled back');
    $result = opRequest($owner, 'api/owner/checkin', ['payload' => $payload]);
    opCheck($result['status'] === 200 && !$result['data']['already_checked_in'] && $result['data']['booking']['checked_in_at'], 'correct QR confirms arrival');
    opCheck(opRequest($customer, 'api/booking-updates')['data']['bookings'][0]['checked_in_at'] === $result['data']['booking']['checked_in_at'], 'customer live snapshot immediately reflects committed check-in');
    opCheck(opRequest($owner, 'api/owner/checkin', ['payload' => $payload])['data']['already_checked_in'], 'repeated scan is idempotent');
    opCheck(opRequest($customer, 'api/cancel-start', ['booking_id' => $book['id']])['status'] === 422, 'customer cannot cancel after arrival');
    opCheck(opRequest($owner, 'api/owner/payment-info?id=' . $book['id'])['status'] === 200, 'check-in enables payment dialog');
    opCheck(opRequest($owner, 'api/owner/confirm-paid', ['id' => $book['id'], 'method' => 'cash', 'cash_received' => 200000])['status'] === 200, 'checked-in booking can collect cash');
    $paid = Booking::mine($book['id'], $ids['customer']);
    opCheck($paid['status'] === 'paid' && $paid['checked_in_at'], 'payment changes status while preserving check-in');
    $lock = ['id' => (int)$p['id'], 'locked' => true, 'reason' => 'Sân cần kiểm tra an toàn'];
    opCheck(opRequest($admin, 'api/admin/pitch-lock', $lock + ['extra' => 'test'])['status'] === 200, 'admin locks individual pitch with reason');
    opCheck(Pitch::bookable((int)$p['id']) === null && Pitch::bookable((int)$p2['id']) !== null, 'admin lock removes only selected pitch from booking');
    Pitch::toggle((int)$p['id'], $ids['owner']); Pitch::toggle((int)$p['id'], $ids['owner']);
    opCheck(Pitch::bookable((int)$p['id']) === null, 'owner toggle cannot bypass admin lock');
    opCheck(opRequest($owner, 'api/owner/checkin', ['payload' => $payload])['status'] === 409, 'locked pitch cannot accept check-in');
    $adminPitches = opRequest($admin, 'api/admin/pitches')['data']['pitches'];
    opCheck((bool)array_filter($adminPitches, fn($r) => (int)$r['id'] === (int)$p['id'] && $r['admin_lock_reason'] === $lock['reason'] && $r['owner_name']), 'admin sees owner venue pitch and lock reason');
    opCheck(!array_filter($adminPitches, fn($r) => isset($r['price']) || isset($r['revenue']) || isset($r['total'])), 'admin pitch list has no financial data');
    $lock['locked'] = false;
    opCheck(opRequest($admin, 'api/admin/pitch-lock', $lock)['status'] === 200 && Pitch::bookable((int)$p['id']) !== null, 'admin unlock restores pitch');
    $lock['locked'] = true; $lock['reason'] = '';
    opCheck(opRequest($admin, 'api/admin/pitch-lock', $lock)['status'] === 422, 'admin lock requires reason');
    Database::q("UPDATE bookings SET status='cancelled' WHERE id=?", [$book['id']]);
    opCheck(opRequest($owner, 'api/owner/checkin', ['payload' => $payload])['status'] === 409, 'cancelled booking QR rejected');
    opCheck(opRequest($customer, 'api/checkin-pass', ['booking_id' => $book['id']])['status'] === 404, 'cancelled booking cannot retrieve pass');
    foreach ([['actor' => &$owner, 'id' => $ids['owner']], ['actor' => &$customer, 'id' => $ids['customer']], ['actor' => &$admin, 'id' => 1]] as &$noticeTest) {
        Notification::create($noticeTest['id'], $prefix, 'Delete test');
        $notice = (int)Database::pdo()->lastInsertId();
        opCheck(opRequest($customer2, 'api/notifications/delete', ['id' => $notice])['status'] === 404, 'other user cannot delete notification');
        opCheck(opRequest($noticeTest['actor'], 'api/notifications/delete', ['id' => $notice])['status'] === 200 && !Database::q('SELECT id FROM notifications WHERE id=?', [$notice])->fetchColumn(), 'role deletes only its own notification');
    }
    opCheck(opRequest($admin, 'api/notifications')['status'] === 200, 'admin has notification center');
    echo "$checks operations HTTP/database checks passed.\n";
} finally {
    Database::q('DROP TRIGGER IF EXISTS qa_ops_notice');
    foreach ($ids as $id) {
        foreach (Database::q('SELECT id FROM bookings WHERE user_id=?', [$id]) as $b) {
            Database::q('DELETE FROM payments WHERE booking_id=?', [$b['id']]);
            Database::q('DELETE FROM bookings WHERE id=?', [$b['id']]);
        }
    }
    foreach ($ids as $id) {
        Database::q('DELETE FROM vouchers WHERE created_by=?', [$id]);
        Database::q('DELETE FROM audit_logs WHERE user_id=?', [$id]);
        $u = User::find($id); User::clearFails($u['email']);
        Database::q('DELETE FROM users WHERE id=?', [$id]);
    }
    Database::q('DELETE FROM notifications WHERE title=? OR message LIKE ?', [$prefix, '%' . $prefix . '%']);
    // Admin fixture logs only; do not remove other administrators' activity.
    if (isset($p['id'])) { Database::q("DELETE FROM audit_logs WHERE action IN ('admin_pitch_lock','admin_pitch_unlock') AND detail=?", ['pitch #' . $p['id']]); }
}
