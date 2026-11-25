<?php

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/bootstrap.php';

$checks = 0;
$prefix = 'TX_' . strtoupper(bin2hex(random_bytes(4)));
$userIds = [];
$bookingIds = [];
$voucherId = null;
$eventIds = [];
$triggers = ['qa_tx_audit', 'qa_tx_redemption', 'qa_tx_payment', 'qa_tx_release', 'qa_tx_notification'];

function verifyTransaction(bool $condition, string $message): void
{
    global $checks;
    if (!$condition) {
        throw new RuntimeException('FAIL: ' . $message);
    }
    $checks++;
    echo "PASS: $message\n";
}

function expectTransactionFailure(callable $operation, string $message): void
{
    try {
        $operation();
    } catch (PDOException $error) {
        verifyTransaction(($error->errorInfo[1] ?? 0) === 1644, $message);
        return;
    }
    throw new RuntimeException('Expected injected database failure: ' . $message);
}

try {
    $engines = Database::q('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()')->fetchAll(PDO::FETCH_COLUMN);
    verifyTransaction(count($engines) === 21 && array_unique($engines) === ['InnoDB'], 'all 21 schema tables support rollback');
    $routines = Database::q('SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE()')->fetchAll(PDO::FETCH_COLUMN);
    sort($routines);
    verifyTransaction($routines === ['sannha_cancel_fee', 'sannha_tx_begin', 'sannha_tx_commit', 'sannha_tx_rollback'], 'schema installs all transaction routines');

    $observer = new PDO('mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME, DB_USER, DB_PASS, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    try {
        Database::transaction(function () use ($prefix, $observer) {
            Database::transaction(fn () => Audit::log($prefix, 'nested'));
            verifyTransaction((int)$observer->query("SELECT COUNT(*) FROM audit_logs WHERE action='$prefix'")->fetchColumn() === 0, 'nested commit does not expose writes before outer commit');
            throw new RuntimeException('rollback outer');
        });
    } catch (RuntimeException $error) {
        if ($error->getMessage() !== 'rollback outer') {
            throw $error;
        }
    }
    verifyTransaction(!Database::pdo()->inTransaction() && !Database::q('SELECT 1 FROM audit_logs WHERE action=?', [$prefix])->fetchColumn(), 'outer exception undoes successful nested writes');

    Database::transaction(function () use ($prefix) {
        Audit::log($prefix, 'keep');
        try {
            Database::transaction(function () use ($prefix) {
                Audit::log($prefix, 'discard');
                Http::error('Expected conflict', 409);
            });
        } catch (HttpException $error) {
            verifyTransaction($error->status === 409 && Database::pdo()->inTransaction(), 'HTTP error rolls back its savepoint and preserves parent scope');
        }
        try {
            Venue::saveAmenities(2147483647, ['wifi']);
        } catch (RuntimeException $error) {
            verifyTransaction(Database::pdo()->inTransaction(), 'failed nested model does not roll back caller transaction twice');
        }
    });
    verifyTransaction(Database::q('SELECT detail FROM audit_logs WHERE action=?', [$prefix])->fetchAll(PDO::FETCH_COLUMN) === ['keep'], 'outer commit retains only successful nested work');

    try {
        Database::commit();
        throw new RuntimeException('Unexpected commit without transaction');
    } catch (LogicException $error) {
        verifyTransaction(!Database::pdo()->inTransaction(), 'commit without active transaction is rejected');
    }

    Database::q("CREATE TRIGGER qa_tx_audit BEFORE INSERT ON audit_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected audit failure'");
    $email = strtolower($prefix) . '-failed@example.test';
    expectTransactionFailure(fn () => User::create('Failed owner', $email, '0900000004', 'Test@12345', 'owner', 'Failed venue'), 'registration fails when audit cannot be persisted');
    Database::q('DROP TRIGGER qa_tx_audit');
    verifyTransaction(User::byEmail($email) === null, 'registration audit failure leaves no user or owner profile');

    foreach (['owner', 'customer'] as $role) {
        $email = strtolower($prefix . '-' . $role) . '@example.test';
        User::create('Transaction ' . $role, $email, '0900000004', 'Test@12345', $role, 'Transaction venue');
        $userIds[] = (int)User::byEmail($email)['id'];
    }
    [$owner, $customer] = $userIds;
    User::applyAction('approve', $owner);
    OwnerProfile::update($owner, 'Transaction venue', '', null, null, '970436', '123456789', 'TEST OWNER', 1);
    Pitch::add($owner, 'Transaction pitch', 'Sân 5 người', 100000, 150000);
    $pitch = Pitch::bookable((int)Pitch::byOwner($owner)[0]['id']);
    $voucherId = Voucher::create([
        'code' => $prefix, 'discount_type' => 'percent', 'discount_value' => 10, 'min_total' => 0,
        'starts_at' => date('Y-m-d H:i:s', strtotime('-1 day')), 'ends_at' => date('Y-m-d H:i:s', strtotime('+10 days')), 'usage_limit' => 5,
    ], 1);
    $date = date('Y-m-d', strtotime('+4 days'));
    Database::q("CREATE TRIGGER qa_tx_redemption BEFORE INSERT ON voucher_redemptions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected redemption failure'");
    expectTransactionFailure(fn () => Booking::create($customer, $pitch, $date, [10, 11], $prefix), 'redemption failure aborts booking after voucher increment');
    Database::q('DROP TRIGGER qa_tx_redemption');
    verifyTransaction((int)Database::q('SELECT usage_count FROM vouchers WHERE id=?', [$voucherId])->fetchColumn() === 0, 'failed redemption restores voucher usage');
    verifyTransaction(!Database::q('SELECT id FROM bookings WHERE user_id=?', [$customer])->fetchColumn() && !Database::q('SELECT booking_id FROM booking_slots WHERE pitch_id=?', [$pitch['id']])->fetchColumn(), 'failed redemption leaves neither booking nor reserved hours');

    $booking = Booking::create($customer, $pitch, $date, [10], $prefix);
    $bookingId = (int)$booking['id'];
    $bookingIds[] = $bookingId;
    Database::q("CREATE TRIGGER qa_tx_payment BEFORE INSERT ON payments FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected payment failure'");
    expectTransactionFailure(fn () => Booking::confirmPaid($bookingId, $owner), 'payment insert failure aborts status update');
    Database::q('DROP TRIGGER qa_tx_payment');
    verifyTransaction(Booking::mine($bookingId, $customer)['status'] === 'confirmed' && !Database::q('SELECT id FROM payments WHERE booking_id=?', [$bookingId])->fetchColumn(), 'failed payment preserves confirmed status and empty payment history');

    Database::q("UPDATE bookings SET status='pending',expires_at=NOW()+INTERVAL 1 HOUR WHERE id=?", [$bookingId]);
    $code = Booking::mine($bookingId, $customer)['code'];
    $eventId = (string)random_int(3000000000, 4000000000);
    $eventIds[] = $eventId;
    $webhook = fn () => Booking::confirmFromSepay($eventId, $booking['total'], 'in', date('Y-m-d H:i:s'), 'SAN ' . $code, 'transaction-test');
    Database::q("CREATE TRIGGER qa_tx_notification BEFORE INSERT ON notifications FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected notification failure'");
    expectTransactionFailure(function () use ($webhook, $bookingId) {
        Database::transaction(function () use ($webhook, $bookingId) {
            $webhook();
            Notification::notifyBookingCustomer($bookingId, 'Paid', 'Paid test');
        });
    }, 'notification failure aborts nested webhook payment');
    Database::q('DROP TRIGGER qa_tx_notification');
    verifyTransaction(!Database::q('SELECT transaction_id FROM sepay_webhook_events WHERE transaction_id=?', [$eventId])->fetchColumn(), 'failed webhook does not consume bank transaction ID');
    verifyTransaction(Booking::mine($bookingId, $customer)['status'] === 'pending' && !Database::q('SELECT id FROM payments WHERE booking_id=?', [$bookingId])->fetchColumn(), 'failed webhook restores status and payment history');
    verifyTransaction(Database::transaction($webhook) === 'paid' && Database::transaction($webhook) === 'duplicate', 'webhook retry succeeds once after rollback');

    $feeBooking = Booking::create($customer, $pitch, $date, [12]);
    $feeId = (int)$feeBooking['id'];
    $bookingIds[] = $feeId;
    MatchChallenge::create($feeId, $customer, 'Transaction team', '0900000004', '', 1);
    Database::q("UPDATE bookings SET status='cancel_fee_pending',cancellation_fee=70000,cancel_requested_at=NOW() WHERE id=?", [$feeId]);
    Database::q("CREATE TRIGGER qa_tx_release BEFORE DELETE ON booking_slots FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected release failure'");
    expectTransactionFailure(fn () => Booking::confirmCancellationFee($feeId, $owner), 'slot release failure rolls back fee payment and challenge closure');
    Database::q('DROP TRIGGER qa_tx_release');
    verifyTransaction(Booking::mine($feeId, $customer)['status'] === 'cancel_fee_pending' && !Database::q('SELECT id FROM payments WHERE booking_id=?', [$feeId])->fetchColumn(), 'failed fee settlement retains pending state with no payment');
    verifyTransaction(Database::q('SELECT status FROM match_challenges WHERE booking_id=?', [$feeId])->fetchColumn() === 'open' && (bool)Database::q('SELECT booking_id FROM booking_slots WHERE booking_id=?', [$feeId])->fetchColumn(), 'failed fee settlement restores match and reserved slot');

    Booking::cancelByOwner($feeId, $owner);
    $feeCode = Booking::mine($feeId, $customer)['code'];
    foreach ([1, 2, 3] as $transfer) {
        $id = (string)random_int(4000000001, 5000000000);
        $eventIds[] = $id;
        Booking::confirmFromSepay($id, 70000, 'in', date('Y-m-d H:i:s'), 'HUY SAN ' . $feeCode, 'late-fee');
        if ($transfer === 2) {
            verifyTransaction((int)Booking::mine($feeId, $customer)['refund_amount'] === 140000, 'two distinct late fee transfers accumulate pending refund');
            Booking::refundDone($feeId, $owner);
        }
    }
    verifyTransaction((int)Booking::mine($feeId, $customer)['refund_amount'] === 70000, 'new late transfer after completed refund creates only the new liability');

    Database::q('SET timestamp=1900000000');
    Database::q("UPDATE bookings SET status='pending',expires_at=NOW() WHERE id=?", [$bookingId]);
    Booking::expireHolds();
    verifyTransaction(Booking::mine($bookingId, $customer)['status'] === 'expired' && !Database::q('SELECT booking_id FROM booking_slots WHERE booking_id=?', [$bookingId])->fetchColumn(), 'hold expires and releases slot at exact expiration second');
    Database::q('SET timestamp=0');
    verifyTransaction(!Database::pdo()->inTransaction(), 'no transaction remains open after tested operations');
    echo "$checks transaction checks passed.\n";
} finally {
    if (Database::pdo()->inTransaction()) {
        Database::pdo()->rollBack();
    }
    Database::q('SET timestamp=0');
    foreach ($triggers as $trigger) {
        Database::q("DROP TRIGGER IF EXISTS $trigger");
    }
    foreach ($eventIds as $id) {
        Database::q('DELETE FROM sepay_webhook_events WHERE transaction_id=?', [$id]);
    }
    foreach ($bookingIds as $id) {
        Database::q('DELETE FROM payments WHERE booking_id=?', [$id]);
        Database::q('DELETE FROM bookings WHERE id=?', [$id]);
    }
    if ($voucherId !== null) {
        Database::q('DELETE FROM vouchers WHERE id=?', [$voucherId]);
    }
    foreach ($userIds as $id) {
        Database::q('DELETE FROM audit_logs WHERE user_id=?', [$id]);
        Database::q('DELETE FROM users WHERE id=?', [$id]);
    }
    Database::q('DELETE FROM audit_logs WHERE action=?', [$prefix]);
}
