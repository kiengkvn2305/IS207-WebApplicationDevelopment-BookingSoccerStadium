<?php

class AdminController extends Controller
{
    public function overview(): void
    {
        $this->guard(['admin']);
        Booking::expireHolds();
        $logs = array_map(function ($log) {
            // Finance details remain private even when included in an owner's audit entry.
            $publicDetails = ['admin_approve', 'admin_lock', 'admin_unlock', 'admin_review_show', 'admin_review_hide',
                'admin_voucher_create', 'admin_voucher_enable', 'admin_voucher_disable',
                'admin_pitch_lock', 'admin_pitch_unlock'];
            if (!in_array($log['action'], $publicDetails, true)) {
                $log['detail'] = '';
            }
            return $log;
        }, Audit::recent());
        Http::json(['stats' => User::stats(), 'users' => User::all(), 'bookings' => array_map(fn ($b) => $b + ['status_text' => STATUS_VI[$b['status']]], Booking::recentAll()), 'logs' => $logs, 'reviews' => Venue::adminReviews(), 'vouchers' => Voucher::all()]);
    }
    public function userAction(): void
    {
        $this->guard(['admin']);
        $b = $this->body();
        $action = (string)($b['action'] ?? '');
        $id = (int)($b['id'] ?? 0);
        Http::json(Database::transaction(function () use ($action, $id) {
            if (!User::applyAction($action, $id)) {
                Http::error('Không thể thực hiện thao tác này.', 422);
            }
            $account = User::find($id);
            if ($account && $account['role'] !== 'admin') {
                $updates = [
                    'approve' => ['Tài khoản chủ sân đã được duyệt', 'Quản trị viên đã duyệt tài khoản của bạn. Bạn có thể bắt đầu sử dụng hệ thống.'],
                    'lock' => ['Tài khoản đã bị khóa', 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên nếu cần hỗ trợ.'],
                    'unlock' => ['Tài khoản đã được mở khóa', 'Quản trị viên đã mở khóa tài khoản của bạn.']
                ];
                if (isset($updates[$action])) {
                    Notification::create($id, $updates[$action][0], $updates[$action][1], $account['role'] === 'owner' ? 'chu-san' : 'dat-san');
                }
            }
            Audit::log("admin_$action", "user #$id");
            return ['ok' => true];
        }));
    }
    public function reviewAction(): void
    {
        $this->guard(['admin']);
        $body = $this->body();
        $id = (int)($body['id'] ?? 0);
        $visible = ($body['action'] ?? '') === 'show';
        Http::json(Database::transaction(function () use ($id, $visible, $body) {
            $customerId = Notification::reviewCustomer($id);
            if (!in_array($body['action'] ?? '', ['hide', 'show'], true) || !Venue::setReviewVisibility($id, $visible)) {
                Http::error('Không thể cập nhật đánh giá này.', 422);
            }
            if ($customerId !== null) {
                Notification::create(
                    $customerId,
                    $visible ? 'Đánh giá đã được hiển thị' : 'Đánh giá đã bị ẩn',
                    $visible ? 'Quản trị viên đã hiển thị lại đánh giá của bạn.' : 'Quản trị viên đã ẩn đánh giá của bạn khỏi trang công khai.',
                    'dat-san'
                );
            }
            Audit::log('admin_review_' . ($visible ? 'show' : 'hide'), "review #$id");
            return ['ok' => true];
        }));
    }

    public function createVoucher(): void
    {
        $admin = $this->guard(['admin']);
        $data = Voucher::validated($this->body());
        Http::json(Database::transaction(function () use ($data, $admin) {
            try {
                $id = Voucher::create($data, (int)$admin['id']);
            } catch (PDOException $error) {
                if ((int)($error->errorInfo[1] ?? 0) === 1062) {
                    Http::error('Mã voucher đã tồn tại.', 409);
                }
                throw $error;
            }
            Audit::log('admin_voucher_create', $data['code']);
            return ['ok' => true, 'id' => $id];
        }));
    }

    public function toggleVoucher(): void
    {
        $this->guard(['admin']);
        $body = $this->body();
        $id = (int)($body['id'] ?? 0);
        $active = filter_var($body['active'] ?? null, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
        Http::json(Database::transaction(function () use ($body, $id, $active) {
            if (!array_key_exists('active', $body) || $body['active'] === null
                || $id < 1 || $active === null || !Voucher::setActive($id, $active)) {
                Http::error('Không thể cập nhật voucher.', 422);
            }
            Audit::log('admin_voucher_' . ($active ? 'enable' : 'disable'), "voucher #$id");
            return ['ok' => true];
        }));
    }
}
