<?php

class OwnerReport
{
    public static function period(int $year, int $month): array
    {
        if ($year < 2000 || $year > 2100 || $month < 0 || $month > 12) {
            Http::error('Chọn năm từ 2000 đến 2100 và tháng hợp lệ.', 422);
        }
        $start = sprintf('%04d-%02d-01', $year, $month ?: 1);
        $end = date('Y-m-d', strtotime($start . ($month ? ' +1 month' : ' +1 year')));
        return [$start, $end];
    }

    public static function get(int $owner, int $year, int $month): array
    {
        [$start, $end] = self::period($year, $month);
        $payments = Database::q("SELECT t.id,t.created_at,t.amount,t.method,t.cash_received,t.cash_change,t.reference,
            b.id booking_id,b.code,b.date,b.start_hour,b.end_hour,b.status,b.paid_at,p.id pitch_id,p.name pitch,c.name customer
            FROM payments t JOIN bookings b ON b.id=t.booking_id JOIN pitches p ON p.id=b.pitch_id JOIN users c ON c.id=b.user_id
            WHERE p.owner_id=? AND t.created_at>=? AND t.created_at<? ORDER BY t.created_at,t.id", [$owner, $start, $end])->fetchAll();
        $refunds = Database::q("SELECT r.id,r.created_at,r.amount,b.code,p.id pitch_id,p.name pitch,c.name customer
            FROM booking_refunds r JOIN bookings b ON b.id=r.booking_id JOIN pitches p ON p.id=b.pitch_id JOIN users c ON c.id=b.user_id
            WHERE p.owner_id=? AND r.created_at>=? AND r.created_at<? ORDER BY r.created_at,r.id", [$owner, $start, $end])->fetchAll();
        $liabilities = Database::q("SELECT
            COALESCE(SUM(CASE WHEN (b.status='confirmed' OR (b.status='pending' AND b.expires_at>NOW())) AND b.date>=? AND b.date<? THEN b.total ELSE 0 END),0) outstanding,
            COALESCE(SUM(CASE WHEN b.status='cancel_fee_pending' THEN b.cancellation_fee ELSE 0 END),0) fee_outstanding,
            COALESCE(SUM(CASE WHEN b.refund_status='pending' THEN b.refund_amount ELSE 0 END),0) pending_refunds,
            COALESCE(SUM(CASE WHEN b.refund_status='done' AND NOT EXISTS(SELECT 1 FROM booking_refunds r WHERE r.booking_id=b.id) THEN b.refund_amount ELSE 0 END),0) legacy_refunds
            FROM bookings b JOIN pitches p ON p.id=b.pitch_id WHERE p.owner_id=?", [$start, $end, $owner])->fetch();
        $series = [];
        $bins = $month ? (int)date('t', strtotime($start)) : 12;
        for ($i = 1; $i <= $bins; $i++) {
            $series[$i] = ['label' => $month ? sprintf('%02d/%02d', $i, $month) : 'Tháng ' . $i,
                'collected' => 0, 'refunds' => 0, 'net' => 0, 'paid_bookings' => 0];
        }
        $summary = ['collected' => 0, 'refunds' => 0, 'net' => 0, 'cash' => 0, 'bank_transfer' => 0, 'legacy' => 0, 'paid_bookings' => 0];
        $byPitch = [];
        foreach (Pitch::byOwner($owner) as $pitch) {
            $byPitch[(int)$pitch['id']] = ['pitch' => $pitch['name'], 'collected' => 0, 'refunds' => 0, 'net' => 0];
        }
        $seen = [];
        foreach ($payments as $payment) {
            $amount = (int)$payment['amount'];
            $bin = (int)date($month ? 'j' : 'n', strtotime($payment['created_at']));
            $summary['collected'] += $amount;
            $summary[in_array($payment['method'], ['cash', 'bank_transfer'], true) ? $payment['method'] : 'legacy'] += $amount;
            $series[$bin]['collected'] += $amount;
            $byPitch[(int)$payment['pitch_id']]['collected'] += $amount;
            // Cancellation fees are receipts, but are not completed rental bookings.
            if ($payment['paid_at'] !== null && !isset($seen[$payment['booking_id']])
                && $payment['paid_at'] >= $start && $payment['paid_at'] < $end) {
                $seen[$payment['booking_id']] = true;
                $summary['paid_bookings']++;
                $series[$bin]['paid_bookings']++;
            }
        }
        foreach ($refunds as $refund) {
            $amount = (int)$refund['amount'];
            $bin = (int)date($month ? 'j' : 'n', strtotime($refund['created_at']));
            $summary['refunds'] += $amount;
            $series[$bin]['refunds'] += $amount;
            $byPitch[(int)$refund['pitch_id']]['refunds'] += $amount;
        }
        $summary['net'] = $summary['collected'] - $summary['refunds'];
        foreach ($series as &$row) { $row['net'] = $row['collected'] - $row['refunds']; }
        unset($row);
        foreach ($byPitch as &$row) { $row['net'] = $row['collected'] - $row['refunds']; }
        unset($row);
        foreach ($liabilities as $key => $value) { $summary[$key] = (int)$value; }
        $target = Database::q('SELECT revenue_target,bookings_target FROM owner_kpi_targets WHERE owner_id=? AND year=? AND month=?', [$owner, $year, $month])->fetch()
            ?: ['revenue_target' => 0, 'bookings_target' => 0];
        return ['year' => $year, 'month' => $month, 'start' => $start, 'end_exclusive' => $end,
            'venue' => OwnerProfile::get($owner)['venue_name'] ?? '', 'summary' => $summary, 'target' => $target,
            'series' => array_values($series), 'by_pitch' => array_values($byPitch), 'payments' => $payments, 'refunds' => $refunds];
    }

    public static function saveTarget(int $owner, int $year, int $month, int $revenue, int $bookings): void
    {
        self::period($year, $month);
        if ($revenue < 0 || $revenue > 1000000000000 || $bookings < 0 || $bookings > 1000000) {
            Http::error('Mục tiêu doanh thu hoặc số đơn vượt giới hạn.', 422);
        }
        Database::q('INSERT INTO owner_kpi_targets(owner_id,year,month,revenue_target,bookings_target) VALUES(?,?,?,?,?)
            ON DUPLICATE KEY UPDATE revenue_target=VALUES(revenue_target),bookings_target=VALUES(bookings_target)', [$owner, $year, $month, $revenue, $bookings]);
    }
}
