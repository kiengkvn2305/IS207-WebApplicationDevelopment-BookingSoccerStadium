<?php

class OwnerOperationsController extends Controller
{
    public function editPitch(): void
    {
        $u = $this->guard(['owner']); $b = $this->body();
        $name = trim((string)($b['name'] ?? '')); $type = (string)($b['type'] ?? '');
        $price = filter_var($b['price'] ?? null, FILTER_VALIDATE_INT); $peak = filter_var($b['peak_price'] ?? null, FILTER_VALIDATE_INT);
        $version = filter_var($b['edit_version'] ?? null, FILTER_VALIDATE_INT);
        $clear = ($b['image_action'] ?? 'keep') === 'delete';
        if ($name === '' || mb_strlen($name) > 60 || !in_array($type, ['Sân 5 người','Sân 7 người','Sân 11 người'], true)
            || $price === false || $peak === false || $price < 10000 || $peak < 10000 || $price > 5000000 || $peak > 5000000
            || $version === false || $version < 1 || !in_array($b['image_action'] ?? 'keep', ['keep','delete'], true)) {
            Http::error('Kiểm tra tên, loại sân và giá 10.000–5.000.000đ/giờ.', 422);
        }
        $removedImage = Database::transaction(function () use ($u, $b, $version, $name, $type, $price, $peak, $clear) {
            $oldPath = Pitch::edit((int)($b['id'] ?? 0), (int)$u['id'], $version, $name, $type, $price, $peak, $clear);
            Audit::log('owner_pitch_edit', 'pitch #' . (int)$b['id']);
            return $oldPath;
        });
        if ($removedImage !== null) {
            $stillUsed = (bool)Database::q('SELECT 1 FROM pitches WHERE image_path=? LIMIT 1', [$removedImage])->fetchColumn();
            $fullPath = dirname(__DIR__, 2) . '/public/' . $removedImage;
            if (!$stillUsed && !str_starts_with(basename($removedImage), 'demo-') && is_file($fullPath) && !unlink($fullPath)) {
                error_log('Pitch image removed from database; file cleanup failed: ' . $removedImage);
            }
        }
        Http::json(['ok' => true]);
    }
    public function blockSlots(): void
    {
        $u = $this->guard(['owner']); $b = $this->body();
        $date = (string)($b['date'] ?? ''); $reason = trim((string)($b['reason'] ?? '')); $hours = $b['hours'] ?? null;
        $d = DateTime::createFromFormat('!Y-m-d', $date);
        if (!$d || $d->format('Y-m-d') !== $date || $date < date('Y-m-d') || $date > date('Y-m-d', strtotime('+13 days'))
            || !is_array($hours) || !$hours || count($hours) > CLOSE_HOUR - OPEN_HOUR || $reason === '' || mb_strlen($reason) > 255) {
            Http::error('Chọn giờ hợp lệ và nhập lý do khóa tối đa 255 ký tự.', 422);
        }
        $clean = [];
        foreach ($hours as $hour) {
            $hour = filter_var($hour, FILTER_VALIDATE_INT);
            if ($hour === false || $hour < OPEN_HOUR || $hour >= CLOSE_HOUR || ($date === date('Y-m-d') && $hour <= (int)date('G')) || in_array($hour, $clean, true)) {
                Http::error('Khung giờ bị lặp, đã qua hoặc không hợp lệ.', 422);
            }
            $clean[] = $hour;
        }
        sort($clean);
        Database::transaction(function () use ($u, $b, $date, $clean, $reason) {
            Pitch::blockMany((int)($b['pitch_id'] ?? 0), (int)$u['id'], $date, $clean, $reason);
            Audit::log('owner_slots_block', 'pitch #' . (int)$b['pitch_id'] . ' ' . $date . ' hours ' . implode(',', $clean));
        });
        Http::json(['ok' => true, 'hours' => $clean]);
    }
    public function vouchers(): void
    {
        $u = $this->guard(['owner']);
        Http::json(['vouchers' => Database::q('SELECT * FROM vouchers WHERE owner_id=? ORDER BY id DESC', [(int)$u['id']])->fetchAll()]);
    }
    public function createVoucher(): void
    {
        $u = $this->guard(['owner']); $data = Voucher::validated($this->body());
        $id = Database::transaction(function () use ($u, $data) {
            try { $id = Voucher::create($data, (int)$u['id'], (int)$u['id']); }
            catch (PDOException $error) {
                if ((int)($error->errorInfo[1] ?? 0) === 1062) { Http::error('Mã voucher đã tồn tại. Hãy chọn mã khác.', 409); }
                throw $error;
            }
            Audit::log('owner_voucher_create');
            return $id;
        });
        Http::json(['ok' => true, 'id' => $id]);
    }
    public function toggleVoucher(): void
    {
        $u = $this->guard(['owner']); $b = $this->body(); $id = (int)($b['id'] ?? 0);
        if (!is_bool($b['active'] ?? null)) { Http::error('Trạng thái voucher không hợp lệ.', 422); }
        Database::transaction(function () use ($u, $b, $id) {
            if (!Database::q('SELECT id FROM vouchers WHERE id=? AND owner_id=? FOR UPDATE', [$id, (int)$u['id']])->fetchColumn()) { Http::error('Không tìm thấy voucher của bạn.', 404); }
            Database::q('UPDATE vouchers SET active=? WHERE id=? AND owner_id=?', [$b['active'] ? 1 : 0, $id, (int)$u['id']]);
            Audit::log('owner_voucher_toggle');
        });
        Http::json(['ok' => true]);
    }
}
