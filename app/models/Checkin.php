<?php

class Checkin
{
    public static function pass(int $id, int $customer): array
    {
        return Database::transaction(function () use ($id, $customer) {
            $b = Database::q(Booking::SEL . ' WHERE b.id=? AND b.user_id=? FOR UPDATE', [$id, $customer])->fetch();
            if (!$b || !in_array($b['status'], ['confirmed','paid'], true)) {
                Http::error('Đơn không có mã check-in hợp lệ.', 404);
            }
            if (!$b['checkin_token']) {
                $b['checkin_token'] = bin2hex(random_bytes(32));
                Database::q('UPDATE bookings SET checkin_token=? WHERE id=?', [$b['checkin_token'], $id]);
            }
            return ['payload' => 'SANNHA-CHECKIN:' . $b['code'] . ':' . $b['checkin_token'],
                'code' => $b['code'], 'venue' => $b['venue'], 'pitch' => $b['pitch'], 'date' => $b['date'],
                'start_hour' => (int)$b['start_hour'], 'end_hour' => (int)$b['end_hour'], 'checked_in_at' => $b['checked_in_at']];
        });
    }
    public static function lookup(string $payload, int $owner, bool $lock = false): array
    {
        if (!preg_match('/^SANNHA-CHECKIN:([A-Z0-9]{8}):([a-f0-9]{64})$/', trim($payload), $parts)) {
            Http::error('Mã check-in không hợp lệ. Hãy quét QR trong lịch đặt của khách.', 422);
        }
        $b = Database::q("SELECT b.id,b.code,b.date,b.start_hour,b.end_hour,b.status,b.checkin_token,b.checked_in_at,
            p.name pitch,p.admin_locked,o.venue_name venue,c.name customer,c.phone,
            (b.date=CURDATE() AND NOW()<TIMESTAMP(b.date,MAKETIME(b.end_hour,0,0))) valid_time
            FROM bookings b JOIN pitches p ON p.id=b.pitch_id JOIN owner_profiles o ON o.user_id=p.owner_id
            JOIN users c ON c.id=b.user_id WHERE b.code=? AND p.owner_id=?" . ($lock ? ' FOR UPDATE' : ''), [$parts[1], $owner])->fetch();
        if (!$b || !$b['checkin_token'] || !hash_equals($b['checkin_token'], $parts[2])) {
            Http::error('Mã không đúng hoặc không thuộc sân của bạn.', 404);
        }
        if (!in_array($b['status'], ['confirmed','paid'], true) || (int)$b['admin_locked']) {
            Http::error('Đơn đã hủy/hết hiệu lực hoặc sân đang bị quản trị viên khóa.', 409);
        }
        if (!(int)$b['valid_time']) {
            Http::error('Chỉ check-in trong đúng ngày đá và trước khi hết giờ đặt sân.', 409);
        }
        unset($b['checkin_token'], $b['admin_locked'], $b['valid_time']);
        return $b;
    }
    public static function confirm(string $payload, int $owner): array
    {
        return Database::transaction(function () use ($payload, $owner) {
            $b = self::lookup($payload, $owner, true);
            $already = $b['checked_in_at'] !== null;
            if (!$already) {
                Database::q('UPDATE bookings SET checked_in_at=NOW(),checked_in_by=? WHERE id=?', [$owner, $b['id']]);
                $b['checked_in_at'] = Database::q('SELECT checked_in_at FROM bookings WHERE id=?', [$b['id']])->fetchColumn();
                Notification::notifyBookingCustomer((int)$b['id'], 'Đã checkin', 'Chủ sân đã xác nhận bạn đến sân.');
                Audit::log('owner_checkin', $b['code']);
            }
            return ['booking' => $b, 'already_checked_in' => $already];
        });
    }
}
