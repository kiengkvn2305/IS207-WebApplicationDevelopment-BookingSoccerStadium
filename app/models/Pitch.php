<?php

class Pitch
{
    // Chỉ sân đang mở, của chủ sân đã duyệt và đã khai báo tài khoản nhận tiền
    private const BOOKABLE = "FROM pitches p JOIN users w ON w.id=p.owner_id AND w.status='active'
        JOIN owner_profiles o ON o.user_id=p.owner_id AND o.account_no IS NOT NULL AND o.account_no<>'' WHERE p.active=1 AND p.admin_locked=0";
    public static function listBookable(): array
    {
        return Database::q("SELECT p.*, o.venue_name, o.address, o.latitude, o.longitude, w.name owner_name, w.phone owner_phone "
            . self::BOOKABLE . " ORDER BY p.owner_id, p.id")->fetchAll();
    }
    public static function bookable(int $id, bool $lock = false): ?array
    {
        return Database::q("SELECT p.* " . self::BOOKABLE . " AND p.id=?" . ($lock ? ' FOR UPDATE' : ''), [$id])->fetch() ?: null;
    }
    public static function price(array $p, int $hour): int
    {
        return $hour >= PEAK_FROM ? (int)$p['peak_price'] : (int)$p['price'];
    }
    public static function byOwner(int $uid): array
    {
        return Database::q("SELECT * FROM pitches WHERE owner_id=? ORDER BY id", [$uid])->fetchAll();
    }
    public static function unavailableMap(string $date): array
    {
        $m = [];
        foreach (Database::q("SELECT pitch_id,hour,reason FROM unavailable_slots WHERE date=?", [$date]) as $r) {
            $m[(int)$r['pitch_id']][(int)$r['hour']] = (string)($r['reason'] ?? '');
        }
        return $m;
    }
    public static function setAvailable(int $id, int $uid, string $date, int $hour): bool
    {
        return Database::q("DELETE u FROM unavailable_slots u JOIN pitches p ON p.id=u.pitch_id
            WHERE u.pitch_id=? AND p.owner_id=? AND u.date=? AND u.hour=?", [$id, $uid, $date, $hour])->rowCount() > 0;
    }
    public static function add(int $uid, string $name, string $type, int $price, int $peak): void
    {
        Database::q("INSERT INTO pitches(owner_id,name,type,price,peak_price) VALUES(?,?,?,?,?)", [$uid, $name, $type, $price, $peak]);
    }
    public static function toggle(int $id, int $uid): bool
    {
        return Database::q("UPDATE pitches SET active=1-active WHERE id=? AND owner_id=?", [$id, $uid])->rowCount() > 0;
    }
    public static function updatePrices(int $id, int $uid, int $price, int $peak, int $oldPrice, int $oldPeak): bool
    {
        return Database::transaction(function () use ($id, $uid, $price, $peak, $oldPrice, $oldPeak) {
            $pitch = Database::q('SELECT price,peak_price FROM pitches WHERE id=? AND owner_id=? FOR UPDATE', [$id, $uid])->fetch();
            if (!$pitch || (int)$pitch['price'] !== $oldPrice || (int)$pitch['peak_price'] !== $oldPeak) {
                return false;
            }
            Database::q('UPDATE pitches SET price=?,peak_price=?,edit_version=edit_version+1 WHERE id=? AND owner_id=?', [$price, $peak, $id, $uid]);
            return true;
        });
    }
    public static function setUnavailable(int $id, int $uid, string $date, int $hour, string $reason): bool
    {
        Database::beginTransaction();
        try {
            $pitch = Database::q("SELECT id FROM pitches WHERE id=? AND owner_id=? FOR UPDATE", [$id, $uid])->fetch();
            if (!$pitch) {
                Database::rollBack();
                return false;
            }
            if (Database::q("SELECT 1 FROM booking_slots WHERE pitch_id=? AND date=? AND hour=?", [$id, $date, $hour])->fetchColumn()) {
                Database::rollBack();
                return false;
            }
            Database::q("INSERT IGNORE INTO unavailable_slots(pitch_id,date,hour,reason) VALUES(?,?,?,?)", [$id, $date, $hour, $reason]);
            Database::commit();
            return true;
        } catch (Throwable $e) {
            Database::rollBack();
            throw $e;
        }
    }
    public static function saveImage(int $id, int $uid, string $path): bool
    {
        return Database::q("UPDATE pitches SET image_path=?,edit_version=edit_version+1 WHERE id=? AND owner_id=?", [$path, $id, $uid])->rowCount() > 0;
    }
    public static function edit(int $id, int $owner, int $version, string $name, string $type, int $price, int $peak, bool $clearImage): void
    {
        $row = Database::q('SELECT id,edit_version FROM pitches WHERE id=? AND owner_id=? FOR UPDATE', [$id, $owner])->fetch();
        if (!$row) { Http::error('Không tìm thấy sân của bạn.', 404); }
        if ((int)$row['edit_version'] !== $version) { Http::error('Thông tin sân đã đổi. Hãy tải lại trước khi lưu.', 409); }
        Database::q('UPDATE pitches SET name=?,type=?,price=?,peak_price=?,image_path=IF(?,NULL,image_path),edit_version=edit_version+1 WHERE id=? AND owner_id=?',
            [$name, $type, $price, $peak, $clearImage ? 1 : 0, $id, $owner]);
    }
    public static function blockMany(int $id, int $owner, string $date, array $hours, string $reason): void
    {
        Database::transaction(function () use ($id, $owner, $date, $hours, $reason) {
            if (!Database::q('SELECT id FROM pitches WHERE id=? AND owner_id=? FOR UPDATE', [$id, $owner])->fetchColumn()) {
                Http::error('Không tìm thấy sân của bạn.', 404);
            }
            foreach ($hours as $hour) {
                if (Database::q('SELECT 1 FROM booking_slots WHERE pitch_id=? AND date=? AND hour=?', [$id, $date, $hour])->fetchColumn()
                    || Database::q('SELECT 1 FROM unavailable_slots WHERE pitch_id=? AND date=? AND hour=?', [$id, $date, $hour])->fetchColumn()) {
                    Http::error('Một giờ đã có người đặt hoặc đã khóa. Không có giờ nào được khóa thêm; hãy tải lại.', 409);
                }
            }
            foreach ($hours as $hour) { Database::q('INSERT INTO unavailable_slots(pitch_id,date,hour,reason) VALUES(?,?,?,?)', [$id, $date, $hour, $reason]); }
        });
    }
}
