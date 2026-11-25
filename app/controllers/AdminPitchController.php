<?php

class AdminPitchController extends Controller
{
    public function list(): void
    {
        $this->guard(['admin']);
        Http::json(['pitches' => Database::q('SELECT p.id,p.name,p.type,p.active,p.admin_locked,p.admin_lock_reason,p.owner_id,
            u.name owner_name,u.email owner_email,o.venue_name FROM pitches p JOIN users u ON u.id=p.owner_id
            JOIN owner_profiles o ON o.user_id=p.owner_id ORDER BY p.owner_id,p.id')->fetchAll()]);
    }
    public function lock(): void
    {
        $u = $this->guard(['admin']); $b = $this->body();
        $locked = $b['locked'] ?? null; $reason = trim((string)($b['reason'] ?? ''));
        if (!is_bool($locked) || ($locked && (mb_strlen($reason) < 3 || mb_strlen($reason) > 500))) {
            Http::error('Nhập lý do khóa từ 3 đến 500 ký tự.', 422);
        }
        Database::transaction(function () use ($b, $locked, $reason, $u) {
            $p = Database::q('SELECT p.id,p.owner_id,p.name,p.admin_locked,o.venue_name FROM pitches p JOIN owner_profiles o ON o.user_id=p.owner_id WHERE p.id=? FOR UPDATE', [(int)($b['id'] ?? 0)])->fetch();
            if (!$p) { Http::error('Không tìm thấy sân.', 404); }
            if ((bool)$p['admin_locked'] === $locked) { return; }
            Database::q('UPDATE pitches SET admin_locked=?,admin_lock_reason=? WHERE id=?', [$locked ? 1 : 0, $locked ? $reason : null, $p['id']]);
            Notification::create((int)$p['owner_id'], $locked ? 'Sân đã bị quản trị viên khóa' : 'Sân đã được mở khóa',
                $p['venue_name'] . ' · ' . $p['name'] . ($locked ? ' · Lý do: ' . $reason : ' · Đã gỡ khóa của quản trị viên.'), 'chu-san#owner-pitches');
            if ($locked) {
                foreach (Database::q("SELECT DISTINCT user_id FROM bookings WHERE pitch_id=? AND status IN ('confirmed','paid') AND TIMESTAMP(date,MAKETIME(end_hour,0,0))>NOW()", [$p['id']]) as $customer) {
                    Notification::create((int)$customer['user_id'], 'Sân trong lịch đặt đang tạm khóa', $p['venue_name'] . ' · ' . $p['name'] . ' · Lý do: ' . $reason . '. Vui lòng liên hệ chủ sân để được hỗ trợ lịch đặt.', 'dat-san?show=history');
                }
            }
            Audit::log($locked ? 'admin_pitch_lock' : 'admin_pitch_unlock', 'pitch #' . $p['id'], (int)$u['id']);
        });
        Http::json(['ok' => true]);
    }
}
