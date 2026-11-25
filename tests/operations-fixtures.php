<?php
// Disposable browser fixtures, restricted to the isolated test database by bootstrap.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/bootstrap.php';
$emails = ['ops-browser-owner@example.test','ops-browser-customer@example.test'];
if (($argv[1] ?? '') === 'seed') {
    Database::transaction(function () use ($emails) {
    foreach ($emails as $email) { if (User::byEmail($email)) { throw new RuntimeException('Clean previous browser fixture first.'); } }
    User::create('Browser owner', $emails[0], '0900000001', 'Test@12345', 'owner', 'Browser test venue');
    User::create('Browser customer', $emails[1], '0900000003', 'Test@12345', 'customer', '');
    $owner = (int)User::byEmail($emails[0])['id']; $customer = (int)User::byEmail($emails[1])['id'];
    User::applyAction('approve', $owner);
    OwnerProfile::update($owner, 'Browser test venue', '', null, null, '970436', '123456789', 'BROWSER OWNER', 1);
    Pitch::add($owner, 'Browser pitch', 'Sân 5 người', 100000, 150000);
    $pitch = Pitch::byOwner($owner)[0];
    $booking = Booking::create($customer, $pitch, date('Y-m-d', strtotime('+1 day')), [20]);
    MatchChallenge::create($booking['id'], $customer, 'Browser football', '0900000003', 'Browser fixture', 3);
    $today = Booking::create($customer, $pitch, date('Y-m-d'), [21]);
    echo json_encode(['owner_id' => $owner, 'customer_id' => $customer, 'pitch_id' => $pitch['id'], 'booking_id' => $today['id'], 'code' => Booking::mine($today['id'], $customer)['code']]);
    });
} elseif (($argv[1] ?? '') === 'checkin') {
    $owner = User::byEmail($emails[0]); $customer = User::byEmail($emails[1]);
    if (!$owner || !$customer) { throw new RuntimeException('Seed browser fixtures first.'); }
    $id = (int)Database::q('SELECT id FROM bookings WHERE user_id=? AND date=CURDATE() ORDER BY id DESC LIMIT 1', [$customer['id']])->fetchColumn();
    $pass = Checkin::pass($id, (int)$customer['id']);
    Checkin::confirm($pass['payload'], (int)$owner['id']);
    echo "Browser fixture checked in.\n";
} elseif (($argv[1] ?? '') === 'cleanup') {
    foreach (array_reverse($emails) as $email) {
        $u = User::byEmail($email); if (!$u) continue;
        foreach (Database::q('SELECT id FROM bookings WHERE user_id=?', [$u['id']]) as $b) {
            Database::q('DELETE FROM payments WHERE booking_id=?', [$b['id']]);
            Database::q('DELETE FROM bookings WHERE id=?', [$b['id']]);
        }
        Database::q('DELETE FROM vouchers WHERE created_by=?', [$u['id']]);
        Database::q('DELETE FROM audit_logs WHERE user_id=?', [$u['id']]);
        Database::q('DELETE FROM users WHERE id=?', [$u['id']]); User::clearFails($email);
    }
    Database::q("DELETE FROM notifications WHERE message LIKE '%Browser test venue%'");
    echo "Browser fixtures cleaned from test DB.\n";
}
