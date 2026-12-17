<?php

class OwnerController extends Controller
{
    public function overview(): void
    {
        $u = $this->guard(['owner']);
        Booking::expireHolds();
        $id = (int)$u['id'];
        $bookings = array_map(fn ($b) => $b + ['status_text' => $b['status'] === 'confirmed' && $b['checked_in_at'] ? 'Đã checkin' : STATUS_VI[$b['status']]], Booking::listByOwner($id));
        $pitches = array_map(fn ($p) => $p + ['image_url' => $p['image_path'] ? BASE . '/' . $p['image_path'] : null], Pitch::byOwner($id));
        $images = array_map(fn ($image) => ['id' => (int)$image['id'], 'url' => BASE . '/' . $image['image_path']], Venue::images($id));
        Http::json(['banks' => BANKS, 'profile' => OwnerProfile::get($id), 'pitches' => $pitches, 'bookings' => $bookings,
            'venue_images' => $images, 'amenities' => Venue::amenities($id),
            'sepay_secret_configured' => SEPAY_WEBHOOK_SECRET !== '',
            'match_alerts' => MatchChallenge::ownerAlerts($id)]);
    }
    public function saveVenueDetails(): void
    {
        $u = $this->guard(['owner']);
        $body = $this->body();
        $amenities = $body['amenities'] ?? [];
        if (!is_array($amenities) || count($amenities) > 20) {
            Http::error('Tối đa 20 tiện ích.', 422);
        }
        foreach ($amenities as $amenity) {
            if (!is_string($amenity) || mb_strlen(trim($amenity)) > 80) {
                Http::error('Mỗi tiện ích không được vượt quá 80 ký tự.', 422);
            }
        }
        Http::json(Database::transaction(function () use ($u, $amenities) {
            Venue::saveAmenities((int)$u['id'], $amenities);
            Audit::log('owner_amenities_update');
            return ['ok' => true];
        }));
    }
    private function storeUploadedImage(string $subDir, string $failMessage): array
    {
        $file = $_FILES['image'] ?? null;
        if (!$file || $file['error'] === UPLOAD_ERR_NO_FILE) {
            Http::error('Vui lòng chọn ảnh để tải lên.', 422);
        }
        if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
            Http::error('Ảnh vượt quá giới hạn tải lên của máy chủ.', 422);
        }
        if ($file['error'] !== UPLOAD_ERR_OK) {
            Http::error('Tải ảnh thất bại. Vui lòng thử lại.', 422);
        }
        if ($file['size'] > 5 * 1024 * 1024) {
            Http::error('Ảnh không được vượt quá 5 MB.', 422);
        }
        $info = @getimagesize($file['tmp_name']);
        $extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        if (!$info || !isset($extensions[$info['mime']])) {
            Http::error('Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.', 422);
        }
        if (($info[0] ?? 0) > 8000 || ($info[1] ?? 0) > 8000) {
            Http::error('Kích thước ảnh không được vượt quá 8000×8000 px.', 422);
        }
        $directory = dirname(__DIR__, 2) . '/public/uploads/' . $subDir;
        if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
            Http::error('Không thể tạo thư mục lưu ảnh.', 500);
        }
        $filename = bin2hex(random_bytes(16)) . '.' . $extensions[$info['mime']];
        $fullPath = $directory . '/' . $filename;
        if (!move_uploaded_file($file['tmp_name'], $fullPath)) {
            Http::error($failMessage, 500);
        }
        return ['path' => 'uploads/' . $subDir . '/' . $filename, 'filename' => $filename, 'full_path' => $fullPath];
    }

    private function validSlotWindow(string $date, ?int $hour = null): bool
    {
        $parsed = DateTime::createFromFormat('!Y-m-d', $date);
        if (!$parsed || $parsed->format('Y-m-d') !== $date || $date < date('Y-m-d') || $date > date('Y-m-d', strtotime('+13 days'))) {
            return false;
        }
        if ($hour !== null && ($hour < OPEN_HOUR || $hour >= CLOSE_HOUR || ($date === date('Y-m-d') && $hour <= (int)date('G')))) {
            return false;
        }
        return true;
    }

    public function venueImage(): void
    {
        $u = $this->guard(['owner']);
        $upload = $this->storeUploadedImage('venues', 'Không thể lưu ảnh cụm sân.');
        try {
            Database::transaction(function () use ($u, $upload) {
                if (!Venue::addImage((int)$u['id'], $upload['path'])) {
                    Http::error('Mỗi cụm sân được tải tối đa 8 ảnh.', 422);
                }
                Audit::log('venue_image_upload', $upload['filename']);
            });
        } catch (Throwable $error) {
            if (is_file($upload['full_path'])) {
                unlink($upload['full_path']);
            }
            throw $error;
        }
        Http::json(['ok' => true, 'image_url' => BASE . '/' . $upload['path']]);
    }
    public function deleteVenueImage(): void
    {
        $u = $this->guard(['owner']);
        $id = (int)($this->body()['id'] ?? 0);
        $path = Database::transaction(function () use ($id, $u) {
            $path = Venue::deleteImage($id, (int)$u['id']);
            if ($path === null) {
                Http::error('Không tìm thấy ảnh.', 404);
            }
            Audit::log('venue_image_delete', (string)$id);
            return $path;
        });
        $fullPath = dirname(__DIR__, 2) . '/public/' . $path;
        $stillUsed = (bool)Database::q('SELECT 1 FROM venue_images WHERE image_path=? LIMIT 1', [$path])->fetchColumn();
        if (!$stillUsed && !str_starts_with(basename($path), 'demo-') && is_file($fullPath) && !unlink($fullPath)) {
            error_log('Venue image removed from database; file cleanup failed: ' . $path);
        }
        Http::json(['ok' => true]);
    }
    public function saveBank(): void
    {
        $u = $this->guard(['owner']);
        $b = $this->body();
        $bin = (string)($b['bank_bin'] ?? '');
        $no = preg_replace('/\s+/', '', (string)($b['account_no'] ?? ''));
        $nm = strtoupper(trim((string)($b['account_name'] ?? '')));
        $venue = trim((string)($b['venue_name'] ?? ''));
        $latitudeRaw = trim((string)($b['latitude'] ?? ''));
        $longitudeRaw = trim((string)($b['longitude'] ?? ''));
        $latitude = $latitudeRaw === '' ? null : filter_var($latitudeRaw, FILTER_VALIDATE_FLOAT);
        $longitude = $longitudeRaw === '' ? null : filter_var($longitudeRaw, FILTER_VALIDATE_FLOAT);
        if (!isset(BANKS[$bin])) {
            Http::error('Chọn ngân hàng hợp lệ.', 422);
        }
        if (!preg_match('/^\d{6,19}$/', $no)) {
            Http::error('Số tài khoản gồm 6–19 chữ số.', 422);
        }
        if (!preg_match('/^[A-Z ]{3,60}$/', $nm)) {
            Http::error('Tên chủ tài khoản viết HOA, không dấu.', 422);
        }
        if (mb_strlen($venue) < 2 || mb_strlen($venue) > 100) {
            Http::error('Tên cụm sân từ 2–100 ký tự.', 422);
        }
        if (($latitudeRaw === '') !== ($longitudeRaw === '') || $latitude === false || $longitude === false
            || ($latitude !== null && ($latitude < -90 || $latitude > 90))
            || ($longitude !== null && ($longitude < -180 || $longitude > 180))) {
            Http::error('Vị trí phải có đủ vĩ độ (-90 đến 90) và kinh độ (-180 đến 180).', 422);
        }
        $address = trim((string)($b['address'] ?? ''));
        if (mb_strlen($address) > 200) {
            Http::error('Địa chỉ không được vượt quá 200 ký tự.', 422);
        }
        $version = filter_var($b['profile_version'] ?? null, FILTER_VALIDATE_INT);
        if ($version === false || $version < 1) {
            Http::error('Thông tin cụm sân đã cũ. Hãy tải lại trang rồi thử lại.', 409);
        }
        Http::json(Database::transaction(function () use ($u, $venue, $address, $latitude, $longitude, $bin, $no, $nm, $version) {
            if (!OwnerProfile::update((int)$u['id'], $venue, $address, $latitude, $longitude, $bin, $no, $nm, $version)) {
                Http::error('Thông tin cụm sân đã được cập nhật ở nơi khác. Tải lại trang để xem thay đổi rồi thử lại.', 409);
            }
            Audit::log('owner_bank_update', BANKS[$bin] . ' ****' . substr($no, -4));
            return ['ok' => true, 'profile_version' => $version + 1];
        }));
    }
    public function addPitch(): void
    {
        $u = $this->guard(['owner']);
        $b = $this->body();
        $name = trim((string)($b['name'] ?? ''));
        $type = (string)($b['type'] ?? '');
        $price = filter_var($b['price'] ?? null, FILTER_VALIDATE_INT);
        $peak = filter_var($b['peak_price'] ?? null, FILTER_VALIDATE_INT);
        if ($name === '' || mb_strlen($name) > 60 || !in_array($type, ['Sân 5 người', 'Sân 7 người', 'Sân 11 người'], true)
            || $price === false || $peak === false
            || $price < 10000 || $peak < 10000 || $price > 5000000 || $peak > 5000000) {
            Http::error('Thông tin sân không hợp lệ (giá 10.000–5.000.000đ).', 422);
        }
        Database::transaction(function () use ($u, $name, $type, $price, $peak) {
            Pitch::add((int)$u['id'], $name, $type, $price, $peak);
            Audit::log('owner_pitch_add', $name);
        });
        Http::json(['ok' => true]);
    }
    public function updatePrices(): void
    {
        $u = $this->guard(['owner']);
        $b = $this->body();
        $values = [];
        foreach (['price', 'peak_price', 'old_price', 'old_peak_price'] as $key) {
            $values[$key] = filter_var($b[$key] ?? null, FILTER_VALIDATE_INT);
            if ($values[$key] === false || $values[$key] < 10000 || $values[$key] > 5000000) {
                Http::error('Giá sân phải là số nguyên từ 10.000 đến 5.000.000đ mỗi giờ.', 422);
            }
        }
        Http::json(Database::transaction(function () use ($b, $u, $values) {
            if (!Pitch::updatePrices((int)($b['id'] ?? 0), (int)$u['id'], $values['price'], $values['peak_price'], $values['old_price'], $values['old_peak_price'])) {
                Http::error('Sân không thuộc quyền quản lý hoặc giá đã thay đổi. Hãy tải lại và thử lại.', 409);
            }
            Audit::log('owner_pitch_prices', 'pitch #' . (int)$b['id']);
            return ['ok' => true];
        }));
    }
    public function unavailableSlot(): void
    {
        $u = $this->guard(['owner']);
        $b = $this->body();
        $date = (string)($b['date'] ?? '');
        $hour = (int)($b['hour'] ?? -1);
        $reason = trim((string)($b['reason'] ?? ''));
        if (!$this->validSlotWindow($date, $hour)) {
            Http::error('Ngày hoặc khung giờ không hợp lệ.', 422);
        }
        if ($reason === '' || mb_strlen($reason) > 255) {
            Http::error('Nhập lý do khóa sân (tối đa 255 ký tự).', 422);
        }
        $pitchId = (int)($b['pitch_id'] ?? 0);
        Http::json(Database::transaction(function () use ($pitchId, $u, $date, $hour, $reason) {
            if (!Pitch::setUnavailable($pitchId, (int)$u['id'], $date, $hour, $reason)) {
                Http::error('Không tìm thấy sân hoặc khung giờ đã có người đặt.', 409);
            }
            Audit::log('owner_slot_block', "pitch #$pitchId $date $hour:00 · $reason");
            return ['ok' => true];
        }));
    }
    public function availableSlot(): void
    {
        $u = $this->guard(['owner']);
        $b = $this->body();
        $date = (string)($b['date'] ?? '');
        $hour = (int)($b['hour'] ?? -1);
        if (!$this->validSlotWindow($date, $hour)) {
            Http::error('Ngày hoặc khung giờ không hợp lệ.', 422);
        }
        $pitchId = (int)($b['pitch_id'] ?? 0);
        Http::json(Database::transaction(function () use ($pitchId, $u, $date, $hour) {
            if (!Pitch::setAvailable($pitchId, (int)$u['id'], $date, $hour)) {
                Http::error('Khung giờ không tìm thấy hoặc đã được gỡ trước đó.', 404);
            }
            Audit::log('owner_slot_open', "pitch #$pitchId $date $hour:00");
            return ['ok' => true];
        }));
    }
    public function pitchSlots(): void
    {
        $u = $this->guard(['owner']);
        Booking::expireHolds();
        $id = (int)($_GET['pitch_id'] ?? 0);
        $date = (string)($_GET['date'] ?? '');
        if (!$this->validSlotWindow($date)) {
            Http::error('Ngày không hợp lệ.', 422);
        }
        $pitch = null;
        foreach (Pitch::byOwner((int)$u['id']) as $p) {
            if ((int)$p['id'] === $id) {
                $pitch = $p;
                break;
            }
        }
        if (!$pitch) {
            Http::error('Không tìm thấy sân.', 404);
        }
        $booked = Booking::bookedMap($date)[$id] ?? [];
        $unavailable = Pitch::unavailableMap($date)[$id] ?? [];
        $slots = [];
        $now = (int)date('G');
        $today = $date === date('Y-m-d');
        for ($hour = OPEN_HOUR; $hour < CLOSE_HOUR; $hour++) {
            $status = !empty($booked[$hour]) ? 'booked' : (array_key_exists($hour, $unavailable) ? 'unavailable' : (($today && $hour <= $now) ? 'past' : 'free'));
            $slots[] = ['hour' => $hour, 'status' => $status, 'reason' => (string)($unavailable[$hour] ?? '')];
        }
        $bookings = Database::q("SELECT b.id,b.code,b.date,b.start_hour,b.end_hour,b.total,b.status,b.checked_in_at,c.name cname,p.name pitch,o.venue_name venue
            FROM bookings b JOIN pitches p ON p.id=b.pitch_id JOIN users c ON c.id=b.user_id
            JOIN owner_profiles o ON o.user_id=p.owner_id
            WHERE p.owner_id=? AND p.id=? AND b.date=? AND b.status IN ('confirmed','pending','paid','cancel_fee_pending')
            ORDER BY b.start_hour", [(int)$u['id'], $id, $date])->fetchAll();
        Http::json(['slots' => $slots, 'bookings' => $bookings]);
    }
    public function pitchImage(): void
    {
        $u = $this->guard(['owner']);
        $id = (int)($_POST['pitch_id'] ?? 0);
        $upload = $this->storeUploadedImage('pitches', 'Không thể lưu ảnh sân.');
        try {
            $oldImage = Database::transaction(function () use ($id, $u, $upload) {
                $row = Database::q(
                    'SELECT image_path FROM pitches WHERE id=? AND owner_id=? FOR UPDATE',
                    [$id, (int)$u['id']]
                )->fetch();
                if (!$row) {
                    Http::error('Không tìm thấy sân.', 404);
                }
                if (!Pitch::saveImage($id, (int)$u['id'], $upload['path'])) {
                    Http::error('Không thể cập nhật ảnh sân.', 500);
                }
                Audit::log('pitch_image_upload', $upload['filename']);
                return !empty($row['image_path']) ? (string)$row['image_path'] : null;
            });
        } catch (Throwable $error) {
            if (is_file($upload['full_path'])) {
                unlink($upload['full_path']);
            }
            throw $error;
        }
        if ($oldImage && $oldImage !== $upload['path']) {
            $stillUsed = (bool)Database::q('SELECT 1 FROM pitches WHERE image_path=? LIMIT 1', [$oldImage])->fetchColumn();
            $oldFullPath = dirname(__DIR__, 2) . '/public/' . $oldImage;
            if (!$stillUsed && !str_starts_with(basename($oldImage), 'demo-') && is_file($oldFullPath) && !unlink($oldFullPath)) {
                error_log('Previous pitch image cleanup failed: ' . $oldImage);
            }
        }
        Http::json(['ok' => true, 'image_url' => BASE . '/' . $upload['path']]);
    }
    public function togglePitch(): void
    {
        $u = $this->guard(['owner']);
        $id = (int)($this->body()['id'] ?? 0);
        Database::transaction(function () use ($id, $u) {
            if (!Pitch::toggle($id, (int)$u['id'])) {
                Http::error('Không tìm thấy sân.', 404);
            }
            Audit::log('owner_pitch_toggle', "pitch #$id");
        });
        Http::json(['ok' => true]);
    }
    public function confirmPaid(): void
    {
        $u = $this->guard(['owner']);
        $b = $this->body();
        $id = (int)($b['id'] ?? 0);
        $method = (string)($b['method'] ?? 'vietqr');
        $received = isset($b['cash_received']) ? filter_var($b['cash_received'], FILTER_VALIDATE_INT) : null;
        $reference = trim((string)($b['reference'] ?? ''));
        if (!in_array($method, ['cash', 'bank_transfer', 'vietqr'], true)
            || ($method === 'cash' && ($received === null || $received === false || $received < 0 || $received > 1000000000))
            || mb_strlen($reference) > 100) {
            Http::error('Thông tin thu tiền không hợp lệ.', 422);
        }
        Http::json(Database::transaction(function () use ($id, $u, $method, $received, $reference) {
            if (!Booking::confirmPaid($id, (int)$u['id'], $method, $method === 'cash' ? $received : null, $reference, true)) {
                Http::error('Đơn không còn ở trạng thái có thể xác nhận thanh toán.', 422);
            }
            Notification::notifyBookingCustomer($id, 'Đã xác nhận thanh toán', 'Chủ sân đã xác nhận khoản thanh toán cho đơn đặt sân của bạn.');
            Audit::log('confirm_paid', (string)$id);
            return ['ok' => true];
        }));
    }
    public function paymentInfo(): void
    {
        $u = $this->guard(['owner']);
        $booking = Database::q(Booking::SEL . ' WHERE b.id=? AND p.owner_id=?', [(int)($_GET['id'] ?? 0), (int)$u['id']])->fetch();
        if (!$booking) {
            Http::error('Không tìm thấy đơn đặt sân.', 404);
        }
        if (!$booking['checked_in_at']) {
            Http::error('Khách chưa check-in. Hãy quét mã của khách trong mục Quét mã check-in.', 409);
        }
        if ($booking['status'] !== 'confirmed' && !($booking['status'] === 'pending' && (int)$booking['left_s'] > 0)) {
            Http::error('Đơn không còn chờ thanh toán.', 409);
        }
        $profile = OwnerProfile::get((int)$u['id']);
        if (empty($profile['bank_bin']) || empty($profile['account_no'])) {
            Http::error('Hãy cập nhật ngân hàng nhận tiền trong mục Cụm sân.', 409);
        }
        Http::json(['booking' => array_intersect_key($booking, array_flip(['id','code','date','start_hour','end_hour','pitch','venue','total'])), 'payment' => Booking::payInfo($booking)]);
    }
    public function confirmCancellationFee(): void
    {
        $u = $this->guard(['owner']);
        $id = (int)($this->body()['id'] ?? 0);
        Http::json(Database::transaction(function () use ($id, $u) {
            if (!Booking::confirmCancellationFee($id, (int)$u['id'])) {
                Http::error('Đơn không còn chờ xác nhận phí hủy.', 422);
            }
            Notification::notifyBookingCustomer($id, 'Đã xác nhận phí hủy', 'Chủ sân đã xác nhận phí hủy. Lịch đặt sân đã được hủy.');
            Notification::notifyBookingChallenges($id);
            Audit::log('confirm_cancel_fee', (string)$id);
            return ['ok' => true];
        }));
    }
    public function refundDone(): void
    {
        $u = $this->guard(['owner']);
        $id = (int)($this->body()['id'] ?? 0);
        Http::json(Database::transaction(function () use ($id, $u) {
            if (!Booking::refundDone($id, (int)$u['id'])) {
                Http::error('Không thể cập nhật đơn này.', 422);
            }
            Notification::notifyBookingCustomer($id, 'Đã hoàn tiền', 'Chủ sân xác nhận đã hoàn tiền cho lịch đặt bị hủy.');
            Audit::log('refund_done', (string)$id);
            return ['ok' => true];
        }));
    }
    public function cancelBooking(): void
    {
        $u = $this->guard(['owner']);
        $id = (int)($this->body()['id'] ?? 0);
        Http::json(Database::transaction(function () use ($id, $u) {
            $booking = Booking::cancelByOwner($id, (int)$u['id']);
            if (!$booking) {
                Http::error('Không thể hủy đơn này (đơn đã xử lý hoặc giờ đá đã bắt đầu).', 422);
            }
            $refundMessage = $booking['refund_amount'] > 0
                ? 'Chủ sân đã hủy lịch; bạn sẽ được hoàn đủ tiền theo quy định.'
                : 'Chủ sân đã hủy lịch đặt sân của bạn. Bạn không phải trả phí hủy.';
            Notification::notifyBookingParties(
                $id,
                'Chủ sân đã hủy lịch',
                $refundMessage,
                'Đã hủy lịch đặt sân',
                'Bạn đã hủy lịch đặt sân của khách hàng.'
            );
            Notification::notifyBookingChallenges($id);
            Audit::log('owner_cancel_booking', (string)$id);
            return ['ok' => true, 'refund_amount' => (int)$booking['refund_amount']];
        }));
    }
}
