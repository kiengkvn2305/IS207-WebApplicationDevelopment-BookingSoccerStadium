<?php

class Voucher
{
    public static function quote(string $code, int $subtotal, bool $lock = false, ?int $ownerId = null): array
    {
        $code = strtoupper(trim($code));
        if ($subtotal < 0) {
            return ['error' => 'Giá trị đơn không hợp lệ.'];
        }
        if ($code === '') {
            return ['error' => 'Nhập mã giảm giá.'];
        }
        if (!preg_match('/^[A-Z0-9_-]{3,32}$/', $code)) {
            return ['error' => 'Mã giảm giá không hợp lệ.'];
        }
        if ($lock && !Database::pdo()->inTransaction()) {
            throw new LogicException('Voucher locking requires an active transaction.');
        }
        $suffix = $lock ? ' FOR UPDATE' : '';
        $voucher = Database::q("SELECT * FROM vouchers WHERE code=?$suffix", [$code])->fetch();
        if (!$voucher || !(int)$voucher['active']) {
            return ['error' => 'Mã giảm giá không tồn tại hoặc đã bị tắt.'];
        }
        if ($voucher['owner_id'] !== null && (int)$voucher['owner_id'] !== $ownerId) {
            return ['error' => 'Mã giảm giá chỉ áp dụng tại cụm sân của chủ sân phát hành.'];
        }
        $now = time();
        $startsAt = strtotime($voucher['starts_at']);
        $endsAt = strtotime($voucher['ends_at']);
        if ($startsAt === false || $endsAt === false || $endsAt <= $startsAt
            || !in_array($voucher['discount_type'], ['percent', 'fixed'], true)
            || (int)$voucher['discount_value'] < 1
            || ($voucher['discount_type'] === 'percent' && (int)$voucher['discount_value'] > 100)) {
            return ['error' => 'Cấu hình mã giảm giá không hợp lệ.'];
        }
        if ($startsAt > $now) {
            return ['error' => 'Mã giảm giá chưa đến thời gian áp dụng.'];
        }
        if ($endsAt <= $now) {
            return ['error' => 'Mã giảm giá đã hết hạn.'];
        }
        if ($voucher['usage_limit'] !== null && (int)$voucher['usage_count'] >= (int)$voucher['usage_limit']) {
            return ['error' => 'Mã giảm giá đã hết lượt sử dụng.'];
        }
        if ($subtotal < (int)$voucher['min_total']) {
            return ['error' => 'Đơn chưa đạt giá trị tối thiểu của mã giảm giá.'];
        }
        $discount = $voucher['discount_type'] === 'percent'
            ? (int)floor($subtotal * (int)$voucher['discount_value'] / 100)
            : (int)$voucher['discount_value'];
        $discount = min($subtotal, $discount);
        return [
            'id' => (int)$voucher['id'],
            'code' => $voucher['code'],
            'discount_type' => $voucher['discount_type'],
            'discount_value' => (int)$voucher['discount_value'],
            'subtotal' => $subtotal,
            'discount' => $discount,
            'total' => $subtotal - $discount,
        ];
    }

    public static function all(): array
    {
        return Database::q("SELECT v.*,u.name creator_name FROM vouchers v
            JOIN users u ON u.id=v.created_by WHERE v.owner_id IS NULL ORDER BY v.id DESC LIMIT 100")->fetchAll();
    }

    public static function create(array $data, int $adminId, ?int $ownerId = null): int
    {
        Database::q("INSERT INTO vouchers(code,discount_type,discount_value,min_total,starts_at,ends_at,usage_limit,created_by,owner_id)
            VALUES(?,?,?,?,?,?,?,?,?)", [
            $data['code'], $data['discount_type'], $data['discount_value'], $data['min_total'],
            $data['starts_at'], $data['ends_at'], $data['usage_limit'], $adminId, $ownerId
        ]);
        return (int)Database::pdo()->lastInsertId();
    }

    public static function setActive(int $id, bool $active): bool
    {
        Database::q("UPDATE vouchers SET active=? WHERE id=? AND owner_id IS NULL", [$active ? 1 : 0, $id]);
        return (bool)Database::q("SELECT 1 FROM vouchers WHERE id=? AND owner_id IS NULL", [$id])->fetchColumn();
    }
    public static function validated(array $body): array
    {
        $code = strtoupper(trim((string)($body['code'] ?? '')));
        $type = (string)($body['discount_type'] ?? '');
        $value = filter_var($body['discount_value'] ?? null, FILTER_VALIDATE_INT);
        $minimum = filter_var($body['min_total'] ?? null, FILTER_VALIDATE_INT);
        $rawLimit = trim((string)($body['usage_limit'] ?? ''));
        $limit = $rawLimit === '' ? null : filter_var($rawLimit, FILTER_VALIDATE_INT);
        $startRaw = (string)($body['starts_at'] ?? '');
        $endRaw = (string)($body['ends_at'] ?? '');
        $start = DateTime::createFromFormat('Y-m-d\TH:i', $startRaw);
        $end = DateTime::createFromFormat('Y-m-d\TH:i', $endRaw);
        if (!preg_match('/^[A-Z0-9_-]{3,32}$/', $code) || !in_array($type, ['percent','fixed'], true)
            || $value === false || $value < 1 || $value > ($type === 'percent' ? 100 : 5000000)
            || $minimum === false || $minimum < 0 || $minimum > 100000000
            || ($rawLimit !== '' && ($limit === false || $limit < 1 || $limit > 1000000))
            || !$start || !$end || $start->format('Y-m-d\TH:i') !== $startRaw || $end->format('Y-m-d\TH:i') !== $endRaw || $end <= $start) {
            Http::error('Thông tin voucher không hợp lệ. Kiểm tra mã, mức giảm và thời hạn.', 422);
        }
        return ['code' => $code, 'discount_type' => $type, 'discount_value' => $value, 'min_total' => $minimum,
            'usage_limit' => $limit, 'starts_at' => $start->format('Y-m-d H:i:s'), 'ends_at' => $end->format('Y-m-d H:i:s')];
    }
}
