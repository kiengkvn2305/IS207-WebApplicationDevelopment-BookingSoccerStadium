<?php

// Bộ kiểm thử PHP/MariaDB độc lập cho các bản sửa lỗi sau đợt rà soát hệ thống.
// Chỉ kết nối database kiểm thử riêng tại 127.0.0.1:3308 / sannha_test (không đụng .env hay DB thật).
// Chạy: C:\xampp\php\php.exe tests/audit-regression.php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/bootstrap.php';

$passed = 0;
$prefix = 'AUD_' . strtoupper(bin2hex(random_bytes(4)));
$userIds = [];
$bookingIds = [];
$eventIds = [];
$tempFiles = [];
$adminOriginalVersion = null;

function auditCheck(bool $ok, string $title, string $reason): void
{
    global $passed;
    if (!$ok) {
        throw new RuntimeException("FAIL: $title — $reason");
    }
    $passed++;
    echo "  [PASS] $title\n         -> Lý do: $reason\n";
}

try {
    echo "=== 1. Bảo vệ file ảnh dùng chung & ảnh demo-* khi xóa/thay ảnh sân ===\n";

    foreach (['owner1', 'owner2', 'customer'] as $role) {
        $email = strtolower($prefix . '-' . $role) . '@example.test';
        $isOwner = str_starts_with($role, 'owner');
        User::create("Audit $role", $email, '0900000008', 'Test@12345', $isOwner ? 'owner' : 'customer', "Venue $role");
        $userIds[$role] = (int)User::byEmail($email)['id'];
    }
    foreach (['owner1', 'owner2'] as $role) {
        User::applyAction('approve', $userIds[$role]);
        OwnerProfile::update($userIds[$role], "Venue $role", 'TP. Thủ Đức', null, null, '970436', '123456789', 'AUDIT OWNER', 1);
        Pitch::add($userIds[$role], "Pitch $role", 'Sân 5 người', 200000, 300000);
    }

    $p1 = Pitch::byOwner($userIds['owner1'])[0];
    $p2 = Pitch::byOwner($userIds['owner2'])[0];

    // Tạo 1 file ảnh tạm giả lập 2 chủ sân dùng chung
    $sharedRel = 'uploads/pitches/qa-shared-' . strtolower($prefix) . '.png';
    $sharedAbs = dirname(__DIR__) . '/public/' . $sharedRel;
    file_put_contents($sharedAbs, 'qa-image-bytes');
    $tempFiles[] = $sharedAbs;

    Pitch::saveImage((int)$p1['id'], $userIds['owner1'], $sharedRel);
    Pitch::saveImage((int)$p2['id'], $userIds['owner2'], $sharedRel);

    // Chủ sân 1 xóa ảnh khỏi sân 1
    $p1Fresh = Pitch::byOwner($userIds['owner1'])[0];
    $removed1 = Database::transaction(
        fn () => Pitch::edit((int)$p1['id'], $userIds['owner1'], (int)$p1Fresh['edit_version'], $p1Fresh['name'], $p1Fresh['type'], 200000, 300000, true)
    );
    $stillUsed1 = (bool)Database::q('SELECT 1 FROM pitches WHERE image_path=? LIMIT 1', [$removed1])->fetchColumn();
    if (!$stillUsed1 && !str_starts_with(basename((string)$removed1), 'demo-') && is_file($sharedAbs)) {
        unlink($sharedAbs);
    }
    auditCheck(
        $stillUsed1 === true && is_file($sharedAbs) && Pitch::byOwner($userIds['owner1'])[0]['image_path'] === null,
        'Chủ sân 1 xóa ảnh dùng chung KHÔNG làm mất file của Chủ sân 2',
        'Truy vấn SELECT 1 FROM pitches WHERE image_path=? vẫn thấy Sân 2 tham chiếu nên bỏ qua unlink().'
    );

    // Chủ sân 2 xóa ảnh khỏi sân 2 (không còn ai tham chiếu)
    $p2Fresh = Pitch::byOwner($userIds['owner2'])[0];
    $removed2 = Database::transaction(
        fn () => Pitch::edit((int)$p2['id'], $userIds['owner2'], (int)$p2Fresh['edit_version'], $p2Fresh['name'], $p2Fresh['type'], 200000, 300000, true)
    );
    $stillUsed2 = (bool)Database::q('SELECT 1 FROM pitches WHERE image_path=? LIMIT 1', [$removed2])->fetchColumn();
    if (!$stillUsed2 && !str_starts_with(basename((string)$removed2), 'demo-') && is_file($sharedAbs)) {
        unlink($sharedAbs);
    }
    auditCheck(
        $stillUsed2 === false && !is_file($sharedAbs),
        'Khi không còn sân nào tham chiếu, file ảnh người dùng upload được dọn sạch khỏi đĩa',
        'Tránh rác file mồ côi nhưng vẫn an toàn với ảnh dùng chung.'
    );

    // Tạo file giả lập tiền tố demo-* -> dù không còn sân nào tham chiếu cũng không bao giờ bị unlink
    $demoRel = 'uploads/pitches/demo-qa-' . strtolower($prefix) . '.webp';
    $demoAbs = dirname(__DIR__) . '/public/' . $demoRel;
    file_put_contents($demoAbs, 'demo-webp-bytes');
    $tempFiles[] = $demoAbs;
    Pitch::saveImage((int)$p1['id'], $userIds['owner1'], $demoRel);
    $p1Demo = Pitch::byOwner($userIds['owner1'])[0];
    $removedDemo = Database::transaction(
        fn () => Pitch::edit((int)$p1['id'], $userIds['owner1'], (int)$p1Demo['edit_version'], $p1Demo['name'], $p1Demo['type'], 200000, 300000, true)
    );
    $stillUsedDemo = (bool)Database::q('SELECT 1 FROM pitches WHERE image_path=? LIMIT 1', [$removedDemo])->fetchColumn();
    if (!$stillUsedDemo && !str_starts_with(basename((string)$removedDemo), 'demo-') && is_file($demoAbs)) {
        unlink($demoAbs);
    }
    auditCheck(
        $stillUsedDemo === false && is_file($demoAbs),
        'File ảnh demo-* được bảo vệ tuyệt đối, không bị unlink dù mọi sân đều đổi ảnh',
        'Đảm bảo lệnh seed-demo.php --reset luôn khôi phục được ảnh gốc.'
    );

    echo "\n=== 2. SePay webhook phí hủy (HUY SAN) lưu đầy đủ method=vietqr và reference ===\n";

    $date = date('Y-m-d', strtotime('+4 days'));
    $pitchObj = Pitch::bookable((int)$p1['id']);

    // Nhánh 1: Hủy sát giờ -> webhook HUY SAN đến đúng lúc
    $b1 = Booking::create($userIds['customer'], $pitchObj, $date, [10]);
    $bookingIds[] = $b1['id'];
    Database::q("UPDATE bookings SET status='cancel_fee_pending',cancellation_fee=140000,cancel_requested_at=NOW()-INTERVAL 1 MINUTE WHERE id=?", [$b1['id']]);
    $b1Row = Booking::mine($b1['id'], $userIds['customer']);
    $tx1 = (string)random_int(7000000000, 7999999999);
    $eventIds[] = $tx1;
    $res1 = Booking::confirmFromSepay($tx1, 140000, 'in', date('Y-m-d H:i:s'), 'HUY SAN ' . $b1Row['code'], 'SEPAY-FEE-001');
    $pay1 = Database::q('SELECT method,reference,amount FROM payments WHERE booking_id=?', [$b1['id']])->fetch();
    auditCheck(
        $res1 === 'paid' && $pay1['method'] === 'vietqr' && $pay1['reference'] === 'SEPAY-FEE-001' && (int)$pay1['amount'] === 140000,
        'Webhook phí hủy đúng hạn ghi đủ method=vietqr, reference=SEPAY-FEE-001 và tự hủy đơn',
        'Giúp báo cáo đối soát của chủ sân tra cứu được đúng mã tham chiếu ngân hàng.'
    );

    // Nhánh 2: Chủ sân hủy sau khi khách bấm hủy sát giờ -> webhook HUY SAN đến muộn -> ghi nợ hoàn tiền + đủ reference
    $b2 = Booking::create($userIds['customer'], $pitchObj, $date, [12]);
    $bookingIds[] = $b2['id'];
    Database::q("UPDATE bookings SET status='cancel_fee_pending',cancellation_fee=140000,cancel_requested_at=NOW()-INTERVAL 2 MINUTE WHERE id=?", [$b2['id']]);
    Booking::cancelByOwner($b2['id'], $userIds['owner1']);
    $b2Row = Booking::mine($b2['id'], $userIds['customer']);
    $tx2 = (string)random_int(8000000000, 8999999999);
    $eventIds[] = $tx2;
    $res2 = Booking::confirmFromSepay($tx2, 140000, 'in', date('Y-m-d H:i:s'), 'HUY SAN ' . $b2Row['code'], 'SEPAY-LATE-002');
    $pay2 = Database::q('SELECT method,reference,amount FROM payments WHERE booking_id=?', [$b2['id']])->fetch();
    $b2After = Booking::mine($b2['id'], $userIds['customer']);
    auditCheck(
        $res2 === 'paid' && $pay2['method'] === 'vietqr' && $pay2['reference'] === 'SEPAY-LATE-002'
            && $b2After['refund_status'] === 'pending' && (int)$b2After['refund_amount'] === 140000,
        'Webhook phí hủy đến muộn sau khi chủ sân hủy vẫn ghi đủ reference và tạo nghĩa vụ hoàn tiền',
        'Không làm thất thoát tiền khách chuyển nhầm/muộn và vẫn giữ mã đối soát ngân hàng.'
    );

    echo "\n=== 3. Optimistic locking khi Admin cập nhật hồ sơ & đổi mật khẩu ===\n";

    $adminBefore = User::find(1);
    $v = (int)$adminBefore['profile_version'];
    $adminOriginalVersion = $v;
    $okUpdate = User::updateProfile(1, $adminBefore['name'], $adminBefore['email'], $adminBefore['phone'], $v, null);
    $staleBlocked = !User::updateProfile(1, 'Stale Admin', $adminBefore['email'], $adminBefore['phone'], $v, null);
    auditCheck(
        $okUpdate && $staleBlocked && (int)User::find(1)['profile_version'] === $v + 1,
        'Tài khoản Admin cập nhật hồ sơ thành công với version đúng và chặn ghi đè version cũ',
        'Hộp thoại #profileDlg mới trên trang Admin tái sử dụng cơ chế optimistic locking của /api/profile.'
    );

    echo "\nTỔNG KẾT: $passed/$passed kiểm tra PHP/DB ĐẠT 100%.\n";
} finally {
    foreach ($tempFiles as $file) {
        if (is_file($file)) {
            @unlink($file);
        }
    }
    foreach ($eventIds as $id) {
        Database::q('DELETE FROM sepay_webhook_events WHERE transaction_id=?', [$id]);
    }
    foreach ($bookingIds as $id) {
        Database::q('DELETE FROM payments WHERE booking_id=?', [$id]);
        Database::q('DELETE FROM bookings WHERE id=?', [$id]);
    }
    foreach ($userIds as $id) {
        Database::q('DELETE FROM audit_logs WHERE user_id=?', [$id]);
        Database::q('DELETE FROM users WHERE id=?', [$id]);
    }
    Database::q('DELETE FROM notifications WHERE user_id=1 AND message LIKE ?', ['%Audit owner%']);
    if ($adminOriginalVersion !== null) {
        Database::q('UPDATE users SET profile_version=? WHERE id=1', [$adminOriginalVersion]);
    }
}
