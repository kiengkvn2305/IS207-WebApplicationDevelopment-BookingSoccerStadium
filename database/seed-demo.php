<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require dirname(__DIR__) . '/app/core/Env.php';
Env::load(dirname(__DIR__) . '/.env');
require dirname(__DIR__) . '/app/config.php';
require dirname(__DIR__) . '/app/core/Database.php';

if (!in_array('--reset', $argv ?? [], true)) {
    fwrite(STDERR, "Cách dùng: php database/seed-demo.php --reset\n");
    fwrite(STDERR, "Lệnh này sẽ làm sạch toàn bộ dữ liệu hiện tại trong database '" . DB_NAME . "' và nạp lại bộ dữ liệu mẫu phục vụ demo.\n");
    exit(1);
}

$requiredTables = [
    'users',
    'owner_profiles',
    'pitches',
    'vouchers',
    'bookings',
    'booking_slots',
    'unavailable_slots',
    'venue_amenities',
    'voucher_redemptions',
    'payments',
    'owner_kpi_targets',
    'booking_refunds',
    'cancel_requests',
    'login_attempts',
    'notifications',
    'audit_logs',
    'match_challenges',
    'match_requests',
    'venue_images',
    'venue_reviews',
    'sepay_webhook_events',
];

$pdo = Database::pdo();
$pdo->exec("SET time_zone = '+07:00'");

$existingTables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
$missing = array_values(array_diff($requiredTables, $existingTables));
if ($missing !== []) {
    fwrite(STDERR, "Database '" . DB_NAME . "' thiếu các bảng: " . implode(', ', $missing) . "\n");
    fwrite(STDERR, "Hãy import lại database/schema.sql trước khi chạy script seed demo.\n");
    exit(1);
}

// Xóa toàn bộ dữ liệu cũ theo thứ tự an toàn (TRUNCATE reset AUTO_INCREMENT)
$pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
foreach ($requiredTables as $table) {
    $pdo->exec("TRUNCATE TABLE `$table`");
}
$pdo->exec('SET FOREIGN_KEY_CHECKS = 1');

$today = new DateTimeImmutable('today', new DateTimeZone('Asia/Ho_Chi_Minh'));
$now = new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh'));
$year = (int)$today->format('Y');
$month = (int)$today->format('n');
$todayDay = (int)$today->format('j');
$currentHour = (int)$now->format('G');

$demoHash = password_hash('Demo@12345', PASSWORD_BCRYPT);
$adminHash = password_hash('Admin@12345', PASSWORD_BCRYPT);

$pdo->beginTransaction();

try {
    // 1. Tài khoản người dùng (9 tài khoản: 1 admin, 3 owner active, 1 owner pending, 4 customer)
    $users = [
        [1, 'Quản trị viên', 'admin@sannha.vn', '0900000001', $adminHash, 'admin', 'active', $today->modify('-60 days')->format('Y-m-d 08:00:00')],
        [2, 'Nguyễn Văn Hùng', 'chusan@sannha.vn', '0901234561', $demoHash, 'owner', 'active', $today->modify('-55 days')->format('Y-m-d 09:00:00')],
        [3, 'Trần Minh Khang', 'khach@sannha.vn', '0902345678', $demoHash, 'customer', 'active', $today->modify('-50 days')->format('Y-m-d 10:15:00')],
        [4, 'Lê Thành Đạt', 'chusan2@sannha.vn', '0903456789', $demoHash, 'owner', 'active', $today->modify('-45 days')->format('Y-m-d 11:00:00')],
        [5, 'Phạm Gia Huy', 'chusan3@sannha.vn', '0904567890', $demoHash, 'owner', 'active', $today->modify('-40 days')->format('Y-m-d 14:30:00')],
        [6, 'Võ Hoàng Long', 'chusan.moi@sannha.vn', '0905678901', $demoHash, 'owner', 'pending', $today->modify('-1 days')->format('Y-m-d 16:40:00')],
        [7, 'Nguyễn Minh Quân', 'quan.nguyen@sannha.vn', '0911223344', $demoHash, 'customer', 'active', $today->modify('-35 days')->format('Y-m-d 18:20:00')],
        [8, 'Trần Hoàng Nam', 'nam.tran@sannha.vn', '0912334455', $demoHash, 'customer', 'active', $today->modify('-28 days')->format('Y-m-d 19:05:00')],
        [9, 'Lê Quốc Bảo', 'bao.le@sannha.vn', '0913445566', $demoHash, 'customer', 'active', $today->modify('-20 days')->format('Y-m-d 20:10:00')],
    ];
    $stmtUser = $pdo->prepare(
        'INSERT INTO users(id, name, email, phone, password_hash, role, status, profile_version, created_at) VALUES(?,?,?,?,?,?,?,1,?)'
    );
    foreach ($users as $u) {
        $stmtUser->execute($u);
    }

    // 2. Hồ sơ cụm sân & tài khoản ngân hàng (chủ sân active có đủ ngân hàng & tọa độ)
    $profiles = [
        [2, 'Cụm sân Thủ Đức Arena', '128 Võ Văn Ngân, TP. Thủ Đức, TP.HCM', 10.8505120, 106.7719040, '970436', '0123456789012', 'NGUYEN VAN HUNG'],
        [4, 'Cụm sân Làng Đại Học Sport', 'Khu phố 6, Linh Trung, TP. Thủ Đức, TP.HCM', 10.8700150, 106.8030540, '970422', '0987654321098', 'LE THANH DAT'],
        [5, 'Cụm sân Bình Thạnh Turf', '45 Điện Biên Phủ, Bình Thạnh, TP.HCM', 10.8012340, 106.7114560, '970407', '19034567890123', 'PHAM GIA HUY'],
        [6, 'Cụm sân Tân Bình Park', '210 Cộng Hòa, Tân Bình, TP.HCM', 10.8015000, 106.6490000, null, null, null],
    ];
    $stmtProfile = $pdo->prepare(
        'INSERT INTO owner_profiles(user_id, venue_name, address, latitude, longitude, bank_bin, account_no, account_name, profile_version) VALUES(?,?,?,?,?,?,?,?,1)'
    );
    foreach ($profiles as $p) {
        $stmtProfile->execute($p);
    }

    // 3. Ảnh cụm sân (dùng bộ ảnh mẫu 16:9 WebP trong public/uploads/venues/)
    $venueImages = [
        [2, 'uploads/venues/demo-thuduc-arena-1.webp'],
        [2, 'uploads/venues/demo-thuduc-arena-2.webp'],
        [4, 'uploads/venues/demo-langdaihoc-sport.webp'],
        [5, 'uploads/venues/demo-binhthanh-turf.webp'],
    ];
    $stmtVenueImg = $pdo->prepare('INSERT INTO venue_images(owner_id, image_path) VALUES(?,?)');
    foreach ($venueImages as $img) {
        $stmtVenueImg->execute($img);
    }

    // 4. Tiện ích cụm sân
    $amenitiesByOwner = [
        2 => ['parking', 'toilet', 'changing_room', 'showers', 'drinks', 'lighting', 'wifi'],
        4 => ['parking', 'toilet', 'changing_room', 'drinks', 'lighting', 'seating'],
        5 => ['parking', 'toilet', 'showers', 'drinks', 'lighting', 'seating', 'wifi'],
    ];
    $stmtAmenity = $pdo->prepare('INSERT INTO venue_amenities(owner_id, amenity) VALUES(?,?)');
    foreach ($amenitiesByOwner as $ownerId => $list) {
        foreach ($list as $item) {
            $stmtAmenity->execute([$ownerId, $item]);
        }
    }

    // 5. Danh sách sân (9 sân đang mở across 3 cụm sân)
    $pitches = [
        1 => ['owner_id' => 2, 'name' => 'Sân 5A', 'type' => 'Sân 5 người', 'price' => 220000, 'peak_price' => 320000, 'image_path' => 'uploads/pitches/demo-pitch-5v5.webp'],
        2 => ['owner_id' => 2, 'name' => 'Sân 5B', 'type' => 'Sân 5 người', 'price' => 220000, 'peak_price' => 320000, 'image_path' => 'uploads/pitches/demo-pitch-5v5.webp'],
        3 => ['owner_id' => 2, 'name' => 'Sân 7A', 'type' => 'Sân 7 người', 'price' => 360000, 'peak_price' => 520000, 'image_path' => 'uploads/pitches/demo-pitch-7v7.webp'],
        4 => ['owner_id' => 2, 'name' => 'Sân 7B', 'type' => 'Sân 7 người', 'price' => 380000, 'peak_price' => 540000, 'image_path' => 'uploads/pitches/demo-pitch-7v7.webp'],
        5 => ['owner_id' => 4, 'name' => 'Sân UIT 5-1', 'type' => 'Sân 5 người', 'price' => 180000, 'peak_price' => 280000, 'image_path' => 'uploads/pitches/demo-pitch-5v5.webp'],
        6 => ['owner_id' => 4, 'name' => 'Sân UIT 7-1', 'type' => 'Sân 7 người', 'price' => 320000, 'peak_price' => 460000, 'image_path' => 'uploads/pitches/demo-pitch-7v7.webp'],
        7 => ['owner_id' => 4, 'name' => 'Sân UIT 11', 'type' => 'Sân 11 người', 'price' => 700000, 'peak_price' => 950000, 'image_path' => 'uploads/pitches/demo-pitch-11v11.webp'],
        8 => ['owner_id' => 5, 'name' => 'Sân BT 5A', 'type' => 'Sân 5 người', 'price' => 250000, 'peak_price' => 360000, 'image_path' => 'uploads/pitches/demo-pitch-5v5.webp'],
        9 => ['owner_id' => 5, 'name' => 'Sân BT 7A', 'type' => 'Sân 7 người', 'price' => 400000, 'peak_price' => 580000, 'image_path' => 'uploads/pitches/demo-pitch-7v7.webp'],
    ];
    $stmtPitch = $pdo->prepare(
        'INSERT INTO pitches(id, owner_id, name, type, price, peak_price, image_path, active, edit_version, admin_locked) VALUES(?,?,?,?,?,?,?,1,1,0)'
    );
    foreach ($pitches as $id => $p) {
        $stmtPitch->execute([$id, $p['owner_id'], $p['name'], $p['type'], $p['price'], $p['peak_price'], $p['image_path']]);
    }

    // 6. Voucher (2 mã admin active, 1 mã riêng chủ sân 2, 1 mã hết hạn)
    $vouchers = [
        1 => ['code' => 'CHAOHE20', 'type' => 'percent', 'value' => 20, 'min_total' => 200000, 'starts' => $today->modify('-30 days')->format('Y-m-d 00:00:00'), 'ends' => $today->modify('+60 days')->format('Y-m-d 23:59:59'), 'limit' => 100, 'created_by' => 1, 'owner_id' => null],
        2 => ['code' => 'GIAM50K', 'type' => 'fixed', 'value' => 50000, 'min_total' => 300000, 'starts' => $today->modify('-15 days')->format('Y-m-d 00:00:00'), 'ends' => $today->modify('+45 days')->format('Y-m-d 23:59:59'), 'limit' => 50, 'created_by' => 1, 'owner_id' => null],
        3 => ['code' => 'THUDUC15', 'type' => 'percent', 'value' => 15, 'min_total' => 200000, 'starts' => $today->modify('-10 days')->format('Y-m-d 00:00:00'), 'ends' => $today->modify('+30 days')->format('Y-m-d 23:59:59'), 'limit' => 40, 'created_by' => 2, 'owner_id' => 2],
        4 => ['code' => 'HETHAN10', 'type' => 'percent', 'value' => 10, 'min_total' => 0, 'starts' => $today->modify('-60 days')->format('Y-m-d 00:00:00'), 'ends' => $today->modify('-5 days')->format('Y-m-d 23:59:59'), 'limit' => 20, 'created_by' => 1, 'owner_id' => null],
    ];
    $stmtVoucher = $pdo->prepare(
        'INSERT INTO vouchers(id, code, discount_type, discount_value, min_total, starts_at, ends_at, usage_limit, usage_count, active, created_by, owner_id, created_at) VALUES(?,?,?,?,?,?,?,?,0,1,?,?,?)'
    );
    foreach ($vouchers as $id => $v) {
        $stmtVoucher->execute([$id, $v['code'], $v['type'], $v['value'], $v['min_total'], $v['starts'], $v['ends'], $v['limit'], $v['created_by'], $v['owner_id'], $v['starts']]);
    }

    // Helper tính tiền & insert đơn đặt
    $calcSubtotal = static function (int $pitchId, int $startHour, int $endHour) use ($pitches): int {
        $pitch = $pitches[$pitchId];
        $sum = 0;
        for ($h = $startHour; $h < $endHour; $h++) {
            $sum += $h >= PEAK_FROM ? $pitch['peak_price'] : $pitch['price'];
        }
        return $sum;
    };

    $calcDiscount = static function (?int $voucherId, int $subtotal) use ($vouchers): int {
        if ($voucherId === null || !isset($vouchers[$voucherId])) {
            return 0;
        }
        $v = $vouchers[$voucherId];
        if ($subtotal < $v['min_total']) {
            return 0;
        }
        $discount = $v['type'] === 'percent'
            ? (int)floor($subtotal * $v['value'] / 100)
            : (int)$v['value'];
        return min($subtotal, max(0, $discount));
    };

    $usedSlots = [];
    $voucherUses = [];
    $nextBookingId = 1;
    $owner2MonthNet = 0;
    $owner2MonthPaidCount = 0;
    $owner2YearNet = 0;
    $owner2YearPaidCount = 0;

    $stmtBooking = $pdo->prepare(
        'INSERT INTO bookings(id, code, user_id, pitch_id, date, start_hour, end_hour, total, subtotal, discount, voucher_id, status, refund_status, refund_amount, refunded_at, cancellation_fee, cancel_requested_at, expires_at, paid_at, checkin_token, checked_in_at, checked_in_by, confirmed_by, cancelled_at, cancelled_by, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    );
    $stmtSlot = $pdo->prepare('INSERT INTO booking_slots(booking_id, pitch_id, date, hour) VALUES(?,?,?,?)');
    $stmtRedeem = $pdo->prepare('INSERT INTO voucher_redemptions(voucher_id, booking_id, user_id, discount, created_at) VALUES(?,?,?,?,?)');
    $stmtPayment = $pdo->prepare('INSERT INTO payments(booking_id, amount, method, cash_received, cash_change, reference, confirmed_by, created_at) VALUES(?,?,?,?,?,?,?,?)');
    $stmtRefund = $pdo->prepare('INSERT INTO booking_refunds(booking_id, amount, confirmed_by, created_at) VALUES(?,?,?,?)');

    $addBooking = static function (array $cfg) use (
        $pdo,
        $pitches,
        $calcSubtotal,
        $calcDiscount,
        &$usedSlots,
        &$voucherUses,
        &$nextBookingId,
        &$owner2MonthNet,
        &$owner2MonthPaidCount,
        &$owner2YearNet,
        &$owner2YearPaidCount,
        $year,
        $month,
        $stmtBooking,
        $stmtSlot,
        $stmtRedeem,
        $stmtPayment,
        $stmtRefund
    ): int {
        $id = $nextBookingId++;
        $pitchId = $cfg['pitch_id'];
        $date = $cfg['date'];
        $start = $cfg['start'];
        $end = $cfg['end'];
        $status = $cfg['status'];
        $voucherId = $cfg['voucher_id'] ?? null;

        $subtotal = $calcSubtotal($pitchId, $start, $end);
        $discount = $calcDiscount($voucherId, $subtotal);
        $total = $subtotal - $discount;

        $reserveSlots = in_array($status, ['confirmed', 'paid', 'pending', 'cancel_fee_pending'], true);
        if ($reserveSlots) {
            for ($h = $start; $h < $end; $h++) {
                $key = "$pitchId|$date|$h";
                if (isset($usedSlots[$key])) {
                    throw new RuntimeException("Trùng giờ seed tại $key cho đơn {$cfg['code']}");
                }
                $usedSlots[$key] = true;
            }
        }

        $createdAt = $cfg['created_at'] ?? "$date 08:30:00";
        $paidAt = $cfg['paid_at'] ?? ($status === 'paid' ? sprintf('%s %02d:05:00', $date, min(21, $start)) : null);
        $expiresAt = $cfg['expires_at'] ?? "$date 08:31:00";
        $checkedInAt = $cfg['checked_in_at'] ?? ($status === 'paid' ? sprintf('%s %02d:55:00', $date, max(6, $start - 1)) : null);
        $checkedInBy = $checkedInAt !== null ? $pitches[$pitchId]['owner_id'] : null;
        $confirmedBy = $paidAt !== null ? $pitches[$pitchId]['owner_id'] : null;
        $refundStatus = $cfg['refund_status'] ?? 'none';
        $refundAmount = $cfg['refund_amount'] ?? 0;
        $refundedAt = $cfg['refunded_at'] ?? null;
        $cancelledAt = $cfg['cancelled_at'] ?? null;
        $cancelledBy = $cfg['cancelled_by'] ?? null;
        $checkinToken = $cfg['checkin_token'] ?? ($status === 'confirmed' || $status === 'paid' ? bin2hex(random_bytes(32)) : null);

        $stmtBooking->execute([
            $id,
            $cfg['code'],
            $cfg['user_id'],
            $pitchId,
            $date,
            $start,
            $end,
            $total,
            $subtotal,
            $discount,
            $voucherId,
            $status,
            $refundStatus,
            $refundAmount,
            $refundedAt,
            $cfg['cancellation_fee'] ?? 0,
            null,
            $expiresAt,
            $paidAt,
            $checkinToken,
            $checkedInAt,
            $checkedInBy,
            $confirmedBy,
            $cancelledAt,
            $cancelledBy,
            $createdAt,
        ]);

        if ($reserveSlots) {
            for ($h = $start; $h < $end; $h++) {
                $stmtSlot->execute([$id, $pitchId, $date, $h]);
            }
        }

        if ($voucherId !== null && $discount > 0 && $status !== 'expired') {
            $stmtRedeem->execute([$voucherId, $id, $cfg['user_id'], $discount, $createdAt]);
            $voucherUses[$voucherId] = ($voucherUses[$voucherId] ?? 0) + 1;
        }

        $ownerId = $pitches[$pitchId]['owner_id'];
        if (isset($cfg['payment'])) {
            $pm = $cfg['payment'];
            $pmCreated = $pm['created_at'] ?? ($paidAt ?? $createdAt);
            $stmtPayment->execute([
                $id,
                $total,
                $pm['method'],
                $pm['cash_received'] ?? null,
                $pm['cash_change'] ?? null,
                $pm['reference'] ?? null,
                $pm['confirmed_by'] ?? $ownerId,
                $pmCreated,
            ]);
            if ($ownerId === 2) {
                $pmDt = new DateTimeImmutable($pmCreated);
                if ((int)$pmDt->format('Y') === $year) {
                    $owner2YearNet += $total;
                    if ($paidAt !== null) {
                        $owner2YearPaidCount++;
                    }
                    if ((int)$pmDt->format('n') === $month) {
                        $owner2MonthNet += $total;
                        if ($paidAt !== null) {
                            $owner2MonthPaidCount++;
                        }
                    }
                }
            }
        }

        if (isset($cfg['refund_record'])) {
            $rf = $cfg['refund_record'];
            $stmtRefund->execute([$id, $refundAmount, $ownerId, $rf['created_at']]);
            if ($ownerId === 2) {
                $rfDt = new DateTimeImmutable($rf['created_at']);
                if ((int)$rfDt->format('Y') === $year) {
                    $owner2YearNet -= $refundAmount;
                    if ((int)$rfDt->format('n') === $month) {
                        $owner2MonthNet -= $refundAmount;
                    }
                }
            }
        }

        return $id;
    };

    // Tính các ngày an toàn trong tháng hiện tại (xử lý được cả khi hôm nay là ngày mùng 1)
    $monthStart = $today->setDate($year, $month, 1);
    $dayInMonth = static function (int $targetDay, int $fallbackOffset = 0) use ($monthStart, $today, $todayDay): string {
        if ($todayDay === 1) {
            return $today->format('Y-m-d');
        }
        $capped = max(1, min($todayDay - 1, $targetDay));
        if ($fallbackOffset > 0 && $capped === $todayDay - 1) {
            $capped = max(1, $todayDay - $fallbackOffset);
        }
        return $monthStart->modify('+' . ($capped - 1) . ' days')->format('Y-m-d');
    };

    $dM1 = $dayInMonth(2, 1);
    $dM2 = $dayInMonth(4, 1);
    $dM3 = $dayInMonth(6, 1);
    $dM4 = $dayInMonth(9, 1);
    $dM5 = $dayInMonth(11, 1);
    $dM6 = $dayInMonth(max(1, $todayDay - 2), 1);
    $dM7 = $dayInMonth(max(1, $todayDay - 1), 1);

    // Nếu hôm nay > ngày 1 thì thêm 2 đơn thuộc tháng trước (trong cùng năm) để biểu đồ năm có nhiều tháng
    if ($month > 1) {
        $prevMonthDate1 = $monthStart->modify('-12 days')->format('Y-m-d');
        $prevMonthDate2 = $monthStart->modify('-5 days')->format('Y-m-d');
    } else {
        $prevMonthDate1 = $dM1;
        $prevMonthDate2 = $dM2;
    }

    // 7. Các đơn đã thanh toán trong quá khứ (lịch sử + doanh thu + đối soát)
    // Sử dụng giờ 8..16 khi ngày trùng nhau (ví dụ ngày 1 đầu tháng) để không bao giờ đụng giờ check-in 20..22 hôm nay
    $addBooking([
        'code' => 'DM100001', 'user_id' => 3, 'pitch_id' => 1, 'date' => $prevMonthDate1, 'start' => 8, 'end' => 10,
        'status' => 'paid', 'voucher_id' => null,
        'payment' => ['method' => 'cash', 'cash_received' => 500000, 'cash_change' => 60000],
    ]);
    $addBooking([
        'code' => 'DM100002', 'user_id' => 7, 'pitch_id' => 3, 'date' => $prevMonthDate2, 'start' => 19, 'end' => 21,
        'status' => 'paid', 'voucher_id' => 1,
        'payment' => ['method' => 'bank_transfer', 'reference' => 'VCB990112'],
    ]);

    // 8 đơn tháng hiện tại cho Chủ sân 2 (Thủ Đức Arena)
    $addBooking([
        'code' => 'DM200001', 'user_id' => 3, 'pitch_id' => 1, 'date' => $dM1, 'start' => 10, 'end' => 12,
        'status' => 'paid', 'voucher_id' => 3,
        'payment' => ['method' => 'cash', 'cash_received' => 400000, 'cash_change' => 26000],
    ]);
    $addBooking([
        'code' => 'DM200002', 'user_id' => 7, 'pitch_id' => 2, 'date' => $dM2, 'start' => 14, 'end' => 16,
        'status' => 'paid', 'voucher_id' => null,
        'payment' => ['method' => 'vietqr', 'reference' => 'VQ102341'],
    ]);
    $addBooking([
        'code' => 'DM200003', 'user_id' => 8, 'pitch_id' => 3, 'date' => $dM3, 'start' => 17, 'end' => 19,
        'status' => 'paid', 'voucher_id' => 2,
        'payment' => ['method' => 'bank_transfer', 'reference' => 'VCB221409'],
    ]);
    $addBooking([
        'code' => 'DM200004', 'user_id' => 9, 'pitch_id' => 4, 'date' => $dM4, 'start' => 19, 'end' => 21,
        'status' => 'paid', 'voucher_id' => null,
        'payment' => ['method' => 'cash', 'cash_received' => 1100000, 'cash_change' => 20000],
    ]);
    $addBooking([
        'code' => 'DM200005', 'user_id' => 3, 'pitch_id' => 3, 'date' => $dM5, 'start' => 15, 'end' => 17,
        'status' => 'paid', 'voucher_id' => 1,
        'payment' => ['method' => 'bank_transfer', 'reference' => 'TCB784512'],
    ]);
    $addBooking([
        'code' => 'DM200006', 'user_id' => 7, 'pitch_id' => 1, 'date' => $dM6, 'start' => 16, 'end' => 18,
        'status' => 'paid', 'voucher_id' => null,
        'payment' => ['method' => 'cash', 'cash_received' => 600000, 'cash_change' => 60000],
    ]);
    $addBooking([
        'code' => 'DM200007', 'user_id' => 8, 'pitch_id' => 2, 'date' => $dM6, 'start' => 17, 'end' => 19,
        'status' => 'paid', 'voucher_id' => 3,
        'payment' => ['method' => 'bank_transfer', 'reference' => 'MBB550819'],
    ]);
    $addBooking([
        'code' => 'DM200008', 'user_id' => 9, 'pitch_id' => 4, 'date' => $dM7, 'start' => 17, 'end' => 19,
        'status' => 'paid', 'voucher_id' => null,
        'payment' => ['method' => 'cash', 'cash_received' => 1100000, 'cash_change' => 20000],
    ]);

    // 4 đơn đã thanh toán ở Chủ sân 4 & Chủ sân 5 để khách/admin thấy dữ liệu đa cụm sân
    $addBooking([
        'code' => 'DM300001', 'user_id' => 3, 'pitch_id' => 6, 'date' => $dM2, 'start' => 18, 'end' => 20,
        'status' => 'paid', 'voucher_id' => 2,
        'payment' => ['method' => 'bank_transfer', 'reference' => 'MB312098'],
    ]);
    $addBooking([
        'code' => 'DM300002', 'user_id' => 7, 'pitch_id' => 7, 'date' => $dM4, 'start' => 17, 'end' => 19,
        'status' => 'paid', 'voucher_id' => null,
        'payment' => ['method' => 'cash', 'cash_received' => 2000000, 'cash_change' => 100000],
    ]);
    $addBooking([
        'code' => 'DM300003', 'user_id' => 3, 'pitch_id' => 8, 'date' => $dM5, 'start' => 18, 'end' => 20,
        'status' => 'paid', 'voucher_id' => null,
        'payment' => ['method' => 'vietqr', 'reference' => 'VQ884120'],
    ]);
    $addBooking([
        'code' => 'DM300004', 'user_id' => 8, 'pitch_id' => 9, 'date' => $dM7, 'start' => 19, 'end' => 21,
        'status' => 'paid', 'voucher_id' => 1,
        'payment' => ['method' => 'bank_transfer', 'reference' => 'TCB662019'],
    ]);

    // 8. Đơn hủy có hoàn tiền (trong tháng hiện tại của Chủ sân 2) + đơn hết hạn của khách
    $refundDoneTime = $dM3 . ' 15:20:00';
    $addBooking([
        'code' => 'DM400001', 'user_id' => 8, 'pitch_id' => 1, 'date' => $dM3, 'start' => 19, 'end' => 20,
        'status' => 'cancelled', 'refund_status' => 'done', 'refund_amount' => 320000,
        'paid_at' => $dM3 . ' 10:00:00',
        'refunded_at' => $refundDoneTime, 'cancelled_at' => $dM3 . ' 14:10:00', 'cancelled_by' => 'owner',
        'payment' => ['method' => 'bank_transfer', 'reference' => 'VCB400001', 'created_at' => $dM3 . ' 10:00:00'],
        'refund_record' => ['created_at' => $refundDoneTime],
    ]);
    $addBooking([
        'code' => 'DM400002', 'user_id' => 3, 'pitch_id' => 2, 'date' => $dM5, 'start' => 10, 'end' => 11,
        'status' => 'cancelled', 'refund_status' => 'pending', 'refund_amount' => 220000,
        'paid_at' => $dM4 . ' 19:00:00',
        'cancelled_at' => $dM5 . ' 08:40:00', 'cancelled_by' => 'owner',
        'payment' => ['method' => 'cash', 'cash_received' => 220000, 'cash_change' => 0, 'created_at' => $dM4 . ' 19:00:00'],
    ]);
    $addBooking([
        'code' => 'DM400003', 'user_id' => 3, 'pitch_id' => 5, 'date' => $dM1, 'start' => 16, 'end' => 17,
        'status' => 'expired',
        'expires_at' => $dM1 . ' 09:05:00',
        'created_at' => $dM1 . ' 09:04:00',
    ]);

    // 9. Đơn HÔM NAY của khach@sannha.vn dùng để demo QR Check-in -> Thanh toán tại sân
    $todayStr = $today->format('Y-m-d');
    $checkinStart = $currentHour >= 20 ? 21 : 20;
    $checkinEnd = 22;
    $checkinCode = 'DM500001';
    $checkinBookingId = $addBooking([
        'code' => $checkinCode, 'user_id' => 3, 'pitch_id' => 1, 'date' => $todayStr,
        'start' => $checkinStart, 'end' => $checkinEnd,
        'status' => 'confirmed',
        'created_at' => $today->modify('-1 days')->format('Y-m-d 15:20:00'),
        'expires_at' => $todayStr . ' ' . sprintf('%02d:00:00', $checkinEnd),
    ]);

    // 10. Đơn tương lai (ngày mai, +2 ngày, +3 ngày) phục vụ demo hủy 2 bước & ghép kèo giao hữu / đá vãng lai
    $tomorrowStr = $today->modify('+1 days')->format('Y-m-d');
    $day2Str = $today->modify('+2 days')->format('Y-m-d');
    $day3Str = $today->modify('+3 days')->format('Y-m-d');

    // Đơn ngày mai của khach@sannha.vn (chưa check-in, có thể dùng demo Hủy 2 bước)
    $addBooking([
        'code' => 'DM500002', 'user_id' => 3, 'pitch_id' => 3, 'date' => $tomorrowStr,
        'start' => 18, 'end' => 20, 'status' => 'confirmed',
        'created_at' => $now->modify('-3 hours')->format('Y-m-d H:i:s'),
        'expires_at' => $tomorrowStr . ' 20:00:00',
    ]);

    // Đơn ngày mai của Nguyễn Minh Quân (mở kèo giao hữu & tuyển vãng lai cho khach@sannha.vn xin vào)
    $openChallengeBookingId = $addBooking([
        'code' => 'DM500003', 'user_id' => 7, 'pitch_id' => 6, 'date' => $tomorrowStr,
        'start' => 19, 'end' => 21, 'status' => 'confirmed',
        'created_at' => $now->modify('-5 hours')->format('Y-m-d H:i:s'),
        'expires_at' => $tomorrowStr . ' 21:00:00',
    ]);

    // Đơn +2 ngày của khach@sannha.vn (đã đăng kèo và có sẵn lời mời đang chờ khach@sannha.vn duyệt)
    $myChallengeBookingId = $addBooking([
        'code' => 'DM500004', 'user_id' => 3, 'pitch_id' => 2, 'date' => $day2Str,
        'start' => 18, 'end' => 20, 'status' => 'confirmed',
        'created_at' => $now->modify('-4 hours')->format('Y-m-d H:i:s'),
        'expires_at' => $day2Str . ' 20:00:00',
    ]);

    // Đơn +3 ngày của Trần Hoàng Nam (đã matched kèo, còn mở nhận thêm 1 cầu thủ vãng lai)
    $matchedChallengeBookingId = $addBooking([
        'code' => 'DM500005', 'user_id' => 8, 'pitch_id' => 9, 'date' => $day3Str,
        'start' => 17, 'end' => 19, 'status' => 'confirmed',
        'created_at' => $now->modify('-2 hours')->format('Y-m-d H:i:s'),
        'expires_at' => $day3Str . ' 19:00:00',
    ]);

    // Cập nhật đúng usage_count của từng voucher
    $stmtVoucherCount = $pdo->prepare('UPDATE vouchers SET usage_count=? WHERE id=?');
    foreach ($voucherUses as $vId => $cnt) {
        $stmtVoucherCount->execute([$cnt, $vId]);
    }

    // 11. Khung giờ khóa bảo trì mẫu (ngày mai 09:00 & 10:00 trên Sân 5B)
    $stmtBlock = $pdo->prepare('INSERT INTO unavailable_slots(pitch_id, date, hour, reason) VALUES(?,?,?,?)');
    $stmtBlock->execute([2, $tomorrowStr, 9, 'Bảo trì mặt cỏ và lưới khung thành']);
    $stmtBlock->execute([2, $tomorrowStr, 10, 'Bảo trì mặt cỏ và lưới khung thành']);

    // 12. KPI mục tiêu tháng & năm cho Chủ sân 2 (~135% doanh thu đã thu để thanh tiến độ trực quan)
    $round500k = static fn (int $val): int => max(2000000, (int)(ceil(($val * 1.35) / 500000) * 500000));
    $stmtKpi = $pdo->prepare('INSERT INTO owner_kpi_targets(owner_id, year, month, revenue_target, bookings_target) VALUES(?,?,?,?,?)');
    $stmtKpi->execute([2, $year, $month, $round500k($owner2MonthNet), $owner2MonthPaidCount + 3]);
    $stmtKpi->execute([2, $year, 0, $round500k($owner2YearNet), $owner2YearPaidCount + 5]);

    // 13. Kèo giao hữu & Đá vãng lai
    $stmtChallenge = $pdo->prepare(
        'INSERT INTO match_challenges(id, booking_id, creator_id, team_name, contact_phone, description, players_needed, join_open, status, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?)'
    );
    $stmtChallenge->execute([
        1, $openChallengeBookingId, 7, 'FC Làng Đại Học', '0911223344',
        'Đội văn phòng đá giao lưu vui vẻ, trình độ trung bình, chia đều tiền sân 50/50.',
        2, 1, 'open', $now->modify('-4 hours')->format('Y-m-d H:i:s'),
    ]);
    $stmtChallenge->execute([
        2, $myChallengeBookingId, 3, 'FC Thủ Đức United', '0902345678',
        'Cần tìm đối thủ đá 7 người hoặc ghép 2 bạn đá vãng lai vị trí hậu vệ/tiền vệ.',
        2, 1, 'open', $now->modify('-3 hours')->format('Y-m-d H:i:s'),
    ]);
    $stmtChallenge->execute([
        3, $matchedChallengeBookingId, 8, 'Bình Thạnh FC', '0912334455',
        'Đã chốt đối thủ, cần tuyển thêm 2 bạn đá vãng lai cho đủ đội hình 7v7.',
        2, 1, 'matched', $now->modify('-2 hours')->format('Y-m-d H:i:s'),
    ]);

    $stmtMatchReq = $pdo->prepare(
        'INSERT INTO match_requests(challenge_id, applicant_id, request_type, team_name, contact_phone, message, status, created_at)
         VALUES(?,?,?,?,?,?,?,?)'
    );
    $stmtMatchReq->execute([2, 8, 'opponent', 'FC Linh Trung', '0912334455', 'Đội mình 7 người xin giao hữu đúng khung giờ này, chia tiền sân nhé!', 'pending', $now->modify('-90 minutes')->format('Y-m-d H:i:s')]);
    $stmtMatchReq->execute([2, 9, 'player', 'Lê Quốc Bảo (Tiền vệ)', '0913445566', 'Mình ở gần Võ Văn Ngân, xin tham gia đá vãng lai 1 suất.', 'pending', $now->modify('-60 minutes')->format('Y-m-d H:i:s')]);
    $stmtMatchReq->execute([3, 9, 'opponent', 'FC Sài Gòn Xanh', '0913445566', 'Xin kèo giao lưu tối.', 'accepted', $now->modify('-70 minutes')->format('Y-m-d H:i:s')]);
    $stmtMatchReq->execute([3, 7, 'player', 'Nguyễn Minh Quân', '0911223344', 'Mình xin 1 slot đá cánh.', 'accepted', $now->modify('-40 minutes')->format('Y-m-d H:i:s')]);

    // 14. Đánh giá sao & bình luận (7 đánh giá cho 3 cụm sân)
    $reviews = [
        [2, 3, 5, 'Mặt cỏ mới, đèn pha sáng rõ, chủ sân hỗ trợ nhiệt tình và check-in QR rất nhanh.', $today->modify('-5 days')->format('Y-m-d 21:00:00')],
        [2, 7, 5, 'Có bãi giữ xe rộng và nước uống mát, đặt khung giờ tối không bị trùng lịch.', $today->modify('-3 days')->format('Y-m-d 20:15:00')],
        [2, 9, 4, 'Sân 7A thoát nước tốt, giá hợp lý khi áp dụng mã giảm giá của cụm sân.', $today->modify('-1 days')->format('Y-m-d 19:40:00')],
        [4, 3, 5, 'Sân rộng gần Làng Đại Học, giá sinh viên, rất phù hợp để đá giao hữu cuối tuần.', $today->modify('-4 days')->format('Y-m-d 21:30:00')],
        [4, 8, 4, 'Có sân 11 người hiếm trong khu vực, phòng thay đồ sạch sẽ.', $today->modify('-2 days')->format('Y-m-d 20:00:00')],
        [5, 3, 5, 'Vị trí trung tâm Bình Thạnh dễ tìm, mặt sân êm và có khán đài ngồi chờ.', $today->modify('-3 days')->format('Y-m-d 22:00:00')],
        [5, 7, 4, 'Chất lượng sân ổn định, nhân viên hỗ trợ tìm đối thủ rất nhanh.', $today->modify('-1 days')->format('Y-m-d 21:10:00')],
    ];
    $stmtReview = $pdo->prepare(
        'INSERT INTO venue_reviews(owner_id, user_id, booking_id, rating, comment, visible, created_at) VALUES(?,?,NULL,?,?,1,?)'
    );
    foreach ($reviews as $rv) {
        $stmtReview->execute($rv);
    }

    // 15. Thông báo cho cả 3 vai trò (có cả chưa đọc & đã đọc)
    $notifs = [
        [1, 'Chủ sân mới chờ duyệt', 'Võ Hoàng Long (Cụm sân Tân Bình Park) vừa đăng ký tài khoản chủ sân.', 'admin#accounts', $now->modify('-3 hours')->format('Y-m-d H:i:s'), null],
        [1, 'Hệ thống vận hành ổn định', 'Đã tổng hợp nhật ký giao dịch và mã giảm giá trong tháng.', 'admin#overview', $today->modify('-2 days')->format('Y-m-d 09:00:00'), $today->modify('-1 days')->format('Y-m-d 10:00:00')],
        [2, 'Đơn đặt sân hôm nay chờ check-in', "Khách Trần Minh Khang đã đặt Sân 5A ($checkinStart:00–$checkinEnd:00, mã $checkinCode).", 'chu-san#owner-checkin', $now->modify('-2 hours')->format('Y-m-d H:i:s'), null],
        [2, 'Có đơn hủy cần hoàn tiền', 'Đơn DM400002 (220.000đ) đang chờ chủ sân xác nhận đã hoàn tiền.', 'chu-san#owner-orders', $today->modify('-1 days')->format('Y-m-d 16:00:00'), null],
        [2, 'Đặt sân mới', 'Khách Trần Minh Khang vừa đặt Sân 7A ngày mai (18:00–20:00).', 'chu-san#owner-orders', $now->modify('-3 hours')->format('Y-m-d H:i:s'), $now->modify('-1 hours')->format('Y-m-d H:i:s')],
        [3, 'Có lời thách đấu mới', 'FC Linh Trung vừa gửi lời mời giao hữu cho kèo FC Thủ Đức United.', 'dat-san?show=matches', $now->modify('-90 minutes')->format('Y-m-d H:i:s'), null],
        [3, 'Có cầu thủ xin đá vãng lai', 'Lê Quốc Bảo xin tham gia đội FC Thủ Đức United của bạn.', 'dat-san?show=players', $now->modify('-60 minutes')->format('Y-m-d H:i:s'), null],
        [3, 'Đặt sân thành công', "Đơn $checkinCode tại Cụm sân Thủ Đức Arena hôm nay ($checkinStart:00–$checkinEnd:00) đã được xác nhận. Nhớ mang mã QR để check-in!", 'dat-san?show=history', $now->modify('-4 hours')->format('Y-m-d H:i:s'), $now->modify('-3 hours')->format('Y-m-d H:i:s')],
    ];
    $stmtNotif = $pdo->prepare('INSERT INTO notifications(user_id, title, message, link, created_at, read_at) VALUES(?,?,?,?,?,?)');
    foreach ($notifs as $nf) {
        $stmtNotif->execute($nf);
    }

    // 16. Nhật ký hoạt động (Audit logs)
    $logs = [
        [1, 'admin_voucher_create', 'CHAOHE20', '127.0.0.1', $today->modify('-30 days')->format('Y-m-d 08:15:00')],
        [1, 'admin_voucher_create', 'GIAM50K', '127.0.0.1', $today->modify('-15 days')->format('Y-m-d 09:00:00')],
        [2, 'owner_voucher_create', 'THUDUC15', '127.0.0.1', $today->modify('-10 days')->format('Y-m-d 10:00:00')],
        [3, 'book', 'DM200005', '127.0.0.1', $dM5 . ' 08:30:00'],
        [2, 'owner_checkin', 'DM200005', '127.0.0.1', $dM5 . ' 14:55:00'],
        [2, 'confirm_paid', 'DM200005 (bank_transfer)', '127.0.0.1', $dM5 . ' 15:05:00'],
        [8, 'book', 'DM200007', '127.0.0.1', $dM6 . ' 09:10:00'],
        [2, 'confirm_paid', 'DM200007 (bank_transfer)', '127.0.0.1', $dM6 . ' 17:05:00'],
        [9, 'book', 'DM200008', '127.0.0.1', $dM7 . ' 10:20:00'],
        [2, 'confirm_paid', 'DM200008 (cash)', '127.0.0.1', $dM7 . ' 17:05:00'],
        [6, 'register', 'chusan.moi@sannha.vn (owner)', '127.0.0.1', $today->modify('-1 days')->format('Y-m-d 16:40:00')],
        [2, 'owner_slots_block', "Sân 5B $tomorrowStr 09:00-11:00", '127.0.0.1', $now->modify('-4 hours')->format('Y-m-d H:i:s')],
        [3, 'book', $checkinCode, '127.0.0.1', $today->modify('-1 days')->format('Y-m-d 15:20:00')],
        [3, 'book', 'DM500002', '127.0.0.1', $now->modify('-3 hours')->format('Y-m-d H:i:s')],
    ];
    $stmtAudit = $pdo->prepare('INSERT INTO audit_logs(user_id, action, detail, ip, created_at) VALUES(?,?,?,?,?)');
    foreach ($logs as $lg) {
        $stmtAudit->execute($lg);
    }

    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Seed demo thất bại: ' . $e->getMessage() . "\n");
    exit(1);
}

echo "=== ĐÃ NẠP DỮ LIỆU DEMO THÀNH CÔNG ===\n";
echo "Thời gian chuẩn : " . $now->format('d/m/Y H:i') . " (Asia/Ho_Chi_Minh)\n";
echo "Tài khoản       : " . $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() . " (gồm 1 chủ sân chờ duyệt: chusan.moi@sannha.vn)\n";
echo "Cụm sân / Sân   : " . $pdo->query("SELECT COUNT(*) FROM owner_profiles o JOIN users u ON u.id=o.user_id WHERE u.status='active'")->fetchColumn()
    . " cụm sân active / " . $pdo->query('SELECT COUNT(*) FROM pitches')->fetchColumn() . " sân\n";
echo "Đơn đặt sân     : " . $pdo->query('SELECT COUNT(*) FROM bookings')->fetchColumn()
    . " | Phiếu thu: " . $pdo->query('SELECT COUNT(*) FROM payments')->fetchColumn()
    . " | Hoàn tiền: " . $pdo->query('SELECT COUNT(*) FROM booking_refunds')->fetchColumn() . "\n";
echo "Kèo giao hữu    : " . $pdo->query('SELECT COUNT(*) FROM match_challenges')->fetchColumn()
    . " | Đánh giá: " . $pdo->query('SELECT COUNT(*) FROM venue_reviews')->fetchColumn()
    . " | Voucher: " . $pdo->query('SELECT COUNT(*) FROM vouchers')->fetchColumn() . "\n";
echo "Đơn QR Check-in : Mã $checkinCode | Hôm nay ($todayStr) {$checkinStart}:00–{$checkinEnd}:00 | Sân 5A (khach@sannha.vn)\n";
if ($currentHour >= CLOSE_HOUR) {
    echo "Lưu ý           : Đã qua giờ đóng cửa (" . CLOSE_HOUR . ":00); đơn check-in hôm nay chỉ quét được trước " . CLOSE_HOUR . ":00.\n";
}
