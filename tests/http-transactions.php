<?php

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/bootstrap.php';

// A separate local HTTP process exercises real controllers and signed webhook requests.
// Its bootstrap only connects to the isolated database on port 3308.
$checks = 0;
$prefix = 'HTX_' . strtoupper(bin2hex(random_bytes(4)));
$secret = bin2hex(random_bytes(32));
$userIds = [];
$voucherId = null;
$process = null;
$logPath = tempnam(sys_get_temp_dir(), 'sannha-http-tx-');
$trigger = 'qa_http_tx_failure';

function verifyHttpTransaction(bool $condition, string $message): void
{
    global $checks;
    if (!$condition) {
        throw new RuntimeException('FAIL: ' . $message);
    }
    $checks++;
    echo "PASS: $message\n";
}

function transactionRequest(array &$client, string $path, ?array $body = null, array $headers = []): array
{
    global $baseUrl;
    $raw = $body === null ? '' : json_encode($body, JSON_UNESCAPED_UNICODE);
    $context = stream_context_create(['http' => [
        'method' => $body === null ? 'GET' : 'POST',
        'header' => implode("\r\n", array_merge([
            'Content-Type: application/json',
            'Cookie: ' . ($client['cookie'] ?? ''),
            'X-CSRF-Token: ' . ($client['csrf'] ?? ''),
        ], $headers)),
        'content' => $raw,
        'ignore_errors' => true,
        'timeout' => 10,
    ]]);
    $text = file_get_contents($baseUrl . $path, false, $context);
    $status = 0;
    foreach ($http_response_header as $header) {
        if (preg_match('/^HTTP\/\S+ (\d+)/', $header, $matches)) {
            $status = (int)$matches[1];
        }
        if (preg_match('/^Set-Cookie: (PHPSESSID=[^;]+)/i', $header, $matches)) {
            $client['cookie'] = $matches[1];
        }
    }
    $data = json_decode($text, true, 512, JSON_THROW_ON_ERROR);
    if ($path === 'api/me') {
        $client['csrf'] = $data['csrf'];
    }
    return ['status' => $status, 'data' => $data];
}

function transactionLogin(string $email, string $password = 'Test@12345'): array
{
    $client = [];
    transactionRequest($client, 'api/me');
    $result = transactionRequest($client, 'api/login', ['email' => $email, 'password' => $password]);
    if ($result['status'] !== 200) {
        throw new RuntimeException('Cannot log in test account: ' . json_encode($result));
    }
    transactionRequest($client, 'api/me');
    return $client;
}

function failHttpTransactionAt(string $table): void
{
    global $trigger;
    if (!in_array($table, ['notifications', 'audit_logs'], true)) {
        throw new InvalidArgumentException('Unexpected fault injection target.');
    }
    Database::q("CREATE TRIGGER $trigger BEFORE INSERT ON $table FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected HTTP transaction failure'");
}

try {
    $socket = stream_socket_server('tcp://127.0.0.1:0', $errorCode, $errorMessage);
    if (!$socket) {
        throw new RuntimeException($errorMessage);
    }
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    $baseUrl = "http://$address/";
    $environment = getenv();
    $environment['SANNHA_TEST_WEBHOOK_SECRET'] = $secret;
    $pipes = [];
    $process = proc_open([PHP_BINARY, '-S', $address, '-t', 'public', 'tests/http-router.php'], [
        0 => ['pipe', 'r'], 1 => ['file', $logPath, 'a'], 2 => ['file', $logPath, 'a'],
    ], $pipes, dirname(__DIR__), $environment);
    if (!is_resource($process)) {
        throw new RuntimeException('Cannot start HTTP transaction test server.');
    }
    fclose($pipes[0]);
    $ready = false;
    for ($attempt = 0; $attempt < 40; $attempt++) {
        if (!proc_get_status($process)['running']) {
            throw new RuntimeException('HTTP transaction server exited: ' . file_get_contents($logPath));
        }
        $connection = @stream_socket_client('tcp://' . $address, $errorCode, $errorMessage, 0.1);
        if ($connection) {
            fclose($connection);
            $ready = true;
            break;
        }
        usleep(100000);
    }
    if (!$ready) {
        throw new RuntimeException('HTTP transaction server did not become ready.');
    }
    $anonymous = [];
    $missing = transactionRequest($anonymous, 'api/missing-transaction-test');
    verifyHttpTransaction($missing['status'] === 404 && isset($missing['data']['error']), 'unknown API route still returns a JSON 404');

    foreach (['owner', 'customer'] as $role) {
        $email = strtolower($prefix . '-' . $role) . '@example.test';
        User::create('HTTP transaction ' . $role, $email, '0900000004', 'Test@12345', $role, 'HTTP transaction venue');
        $userIds[] = (int)User::byEmail($email)['id'];
    }
    [$ownerId, $customerId] = $userIds;
    User::applyAction('approve', $ownerId);
    OwnerProfile::update($ownerId, 'HTTP transaction venue', '', null, null, '970436', '123456789', 'TEST OWNER', 1);
    Pitch::add($ownerId, 'HTTP transaction pitch', 'Sân 5 người', 100000, 150000);
    $pitch = Pitch::bookable((int)Pitch::byOwner($ownerId)[0]['id']);
    $customerEmail = User::find($customerId)['email'];
    $customer = transactionLogin($customerEmail);
    $owner = transactionLogin(User::find($ownerId)['email']);
    $admin = transactionLogin('admin@sannha.vn', 'Admin@12345');
    $voucherId = Voucher::create([
        'code' => $prefix, 'discount_type' => 'percent', 'discount_value' => 10, 'min_total' => 0,
        'starts_at' => date('Y-m-d H:i:s', strtotime('-1 day')), 'ends_at' => date('Y-m-d H:i:s', strtotime('+10 days')), 'usage_limit' => 5,
    ], 1);
    $selection = ['pitch_id' => $pitch['id'], 'date' => date('Y-m-d', strtotime('+5 days')), 'hours' => [10, 11], 'voucher_code' => $prefix];

    failHttpTransactionAt('notifications');
    verifyHttpTransaction(transactionRequest($customer, 'api/book', $selection)['status'] === 500, 'booking API reports injected notification failure');
    Database::q("DROP TRIGGER $trigger");
    verifyHttpTransaction(!Database::q('SELECT id FROM bookings WHERE user_id=?', [$customerId])->fetchColumn(), 'booking API failure leaves no committed booking');
    verifyHttpTransaction((int)Database::q('SELECT usage_count FROM vouchers WHERE id=?', [$voucherId])->fetchColumn() === 0 && !Database::q('SELECT booking_id FROM booking_slots WHERE pitch_id=?', [$pitch['id']])->fetchColumn(), 'booking API restores voucher and all reserved hours');
    verifyHttpTransaction(!Database::q("SELECT id FROM audit_logs WHERE user_id=? AND action='book'", [$customerId])->fetchColumn(), 'booking API rolls back its preceding audit write');
    $result = transactionRequest($customer, 'api/book', $selection);
    verifyHttpTransaction($result['status'] === 200, 'booking retry succeeds after database recovers');
    $bookingId = (int)$result['data']['booking']['id'];
    verifyHttpTransaction((int)Database::q('SELECT COUNT(*) FROM notifications WHERE user_id IN (?,?)', [$customerId, $ownerId])->fetchColumn() === 2, 'successful booking commits both party notifications');
    verifyHttpTransaction(transactionRequest($customer, 'api/book', $selection)['status'] === 409 && (int)Database::q('SELECT usage_count FROM vouchers WHERE id=?', [$voucherId])->fetchColumn() === 1, 'overlapping booking returns conflict without consuming another voucher use');

    // This suite isolates payment rollback; QR validation is covered by operations tests.
    Database::q('UPDATE bookings SET checked_in_at=NOW(),checked_in_by=? WHERE id=?', [$ownerId, $bookingId]);
    failHttpTransactionAt('notifications');
    verifyHttpTransaction(transactionRequest($owner, 'api/owner/confirm-paid', ['id' => $bookingId])['status'] === 500, 'payment API reports injected notification failure');
    Database::q("DROP TRIGGER $trigger");
    verifyHttpTransaction(Booking::mine($bookingId, $customerId)['status'] === 'confirmed' && !Database::q('SELECT id FROM payments WHERE booking_id=?', [$bookingId])->fetchColumn(), 'payment API rolls back status and payment together');
    verifyHttpTransaction(transactionRequest($owner, 'api/owner/confirm-paid', ['id' => $bookingId])['status'] === 200, 'payment retry succeeds');
    verifyHttpTransaction(transactionRequest($owner, 'api/owner/confirm-paid', ['id' => $bookingId])['status'] === 422 && (int)Database::q('SELECT COUNT(*) FROM payments WHERE booking_id=?', [$bookingId])->fetchColumn() === 1, 'payment retry cannot create a second payment');

    failHttpTransactionAt('audit_logs');
    verifyHttpTransaction(transactionRequest($owner, 'api/owner/cancel-booking', ['id' => $bookingId])['status'] === 500, 'cancellation API reports injected audit failure');
    Database::q("DROP TRIGGER $trigger");
    verifyHttpTransaction(Booking::mine($bookingId, $customerId)['status'] === 'paid' && (int)Database::q('SELECT COUNT(*) FROM booking_slots WHERE booking_id=?', [$bookingId])->fetchColumn() === 2, 'cancellation API restores paid booking and both reserved hours');
    verifyHttpTransaction(transactionRequest($owner, 'api/owner/cancel-booking', ['id' => $bookingId])['status'] === 200, 'cancellation retry succeeds');

    failHttpTransactionAt('audit_logs');
    verifyHttpTransaction(transactionRequest($admin, 'api/admin/voucher-toggle', ['id' => $voucherId, 'active' => false])['status'] === 500, 'voucher API reports audit failure');
    verifyHttpTransaction((int)Database::q('SELECT active FROM vouchers WHERE id=?', [$voucherId])->fetchColumn() === 1, 'voucher API restores prior active state');
    $profile = User::find($customerId);
    $profileBody = ['name' => 'Changed name', 'email' => $customerEmail, 'phone' => $profile['phone'], 'profile_version' => $profile['profile_version']];
    verifyHttpTransaction(transactionRequest($customer, 'api/profile', $profileBody)['status'] === 500, 'profile API reports audit failure');
    verifyHttpTransaction(User::find($customerId)['name'] === $profile['name'] && User::find($customerId)['profile_version'] === $profile['profile_version'], 'profile API restores name and optimistic version');
    $registrationEmail = strtolower($prefix) . '-failed@example.test';
    $anonymous = [];
    transactionRequest($anonymous, 'api/me');
    verifyHttpTransaction(transactionRequest($anonymous, 'api/register', ['name' => 'Failed registration', 'email' => $registrationEmail, 'phone' => '0900000004', 'password' => 'Test@12345', 'role' => 'owner', 'venue' => 'Failed venue'])['status'] === 500 && User::byEmail($registrationEmail) === null, 'registration API rolls back account when audit fails');
    Database::q("DROP TRIGGER $trigger");

    $anonymous = [];
    transactionRequest($anonymous, 'api/me');
    verifyHttpTransaction(transactionRequest($anonymous, 'api/login', ['email' => $customerEmail, 'password' => 'wrong'])['status'] === 422, 'failed login remains a normal validation error');
    failHttpTransactionAt('audit_logs');
    verifyHttpTransaction(transactionRequest($anonymous, 'api/login', ['email' => $customerEmail, 'password' => 'Test@12345'])['status'] === 500, 'login does not succeed if audit cannot commit');
    Database::q("DROP TRIGGER $trigger");
    verifyHttpTransaction(transactionRequest($anonymous, 'api/me')['data']['user'] === null && User::failedAttempts($customerEmail, '127.0.0.1') > 0, 'failed login audit preserves throttle history and anonymous session');

    $legacy = Booking::create($customerId, $pitch, $selection['date'], [14]);
    $legacyId = (int)$legacy['id'];
    Database::q("UPDATE bookings SET status='pending',expires_at=NOW()+INTERVAL 1 HOUR WHERE id=?", [$legacyId]);
    $payload = [
        'id' => random_int(6000000000, 7000000000), 'transferType' => 'in', 'transferAmount' => $legacy['total'],
        'transactionDate' => date('Y-m-d H:i:s'), 'content' => 'SAN ' . Booking::mine($legacyId, $customerId)['code'],
    ];
    $timestamp = (string)time();
    $signature = 'sha256=' . hash_hmac('sha256', $timestamp . '.' . json_encode($payload, JSON_UNESCAPED_UNICODE), $secret);
    $headers = ['X-Sepay-Timestamp: ' . $timestamp, 'X-Sepay-Signature: ' . $signature];
    verifyHttpTransaction(transactionRequest($anonymous, 'api/webhooks/sepay', $payload)['status'] === 401, 'unsigned webhook rejected before writes');
    failHttpTransactionAt('notifications');
    verifyHttpTransaction(transactionRequest($anonymous, 'api/webhooks/sepay', $payload, $headers)['status'] === 500, 'signed webhook reports injected notification failure');
    Database::q("DROP TRIGGER $trigger");
    verifyHttpTransaction(Booking::mine($legacyId, $customerId)['status'] === 'pending' && !Database::q('SELECT transaction_id FROM sepay_webhook_events WHERE transaction_id=?', [$payload['id']])->fetchColumn(), 'webhook API rolls back booking and idempotency event');
    verifyHttpTransaction(!Database::q('SELECT id FROM payments WHERE booking_id=?', [$legacyId])->fetchColumn(), 'webhook API rolls back inserted payment');
    verifyHttpTransaction(transactionRequest($anonymous, 'api/webhooks/sepay', $payload, $headers)['status'] === 200 && Booking::mine($legacyId, $customerId)['status'] === 'paid', 'signed webhook retry commits payment after rollback');
    $notifications = (int)Database::q('SELECT COUNT(*) FROM notifications WHERE user_id IN (?,?)', [$customerId, $ownerId])->fetchColumn();
    verifyHttpTransaction(transactionRequest($anonymous, 'api/webhooks/sepay', $payload, $headers)['status'] === 200 && (int)Database::q('SELECT COUNT(*) FROM payments WHERE booking_id=?', [$legacyId])->fetchColumn() === 1, 'replayed signed webhook does not duplicate payment');
    verifyHttpTransaction((int)Database::q('SELECT COUNT(*) FROM notifications WHERE user_id IN (?,?)', [$customerId, $ownerId])->fetchColumn() === $notifications, 'replayed signed webhook does not duplicate notifications');
    echo "$checks HTTP transaction checks passed.\n";
} finally {
    Database::q("DROP TRIGGER IF EXISTS $trigger");
    if ($process !== null && is_resource($process)) {
        proc_terminate($process);
        proc_close($process);
    }
    if (is_file($logPath)) {
        unlink($logPath);
    }
    if (count($userIds) === 2) {
        foreach (Database::q('SELECT id FROM bookings WHERE user_id=?', [$userIds[1]]) as $booking) {
            Database::q('DELETE FROM sepay_webhook_events WHERE booking_id=?', [$booking['id']]);
            Database::q('DELETE FROM payments WHERE booking_id=?', [$booking['id']]);
            Database::q('DELETE FROM bookings WHERE id=?', [$booking['id']]);
        }
    }
    if ($voucherId !== null) {
        Database::q('DELETE FROM vouchers WHERE id=?', [$voucherId]);
    }
    foreach ($userIds as $id) {
        Database::q('DELETE FROM audit_logs WHERE user_id=?', [$id]);
        $user = User::find($id);
        User::clearFails($user['email']);
        Database::q('DELETE FROM users WHERE id=?', [$id]);
    }
    if (isset($payload['id'])) {
        Database::q("DELETE FROM audit_logs WHERE action='sepay_payment' AND detail=?", [(string)$payload['id']]);
    }
}
