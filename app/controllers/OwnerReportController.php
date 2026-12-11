<?php

class OwnerReportController extends Controller
{
    private function selection(array $input): array
    {
        $year = filter_var($input['year'] ?? date('Y'), FILTER_VALIDATE_INT);
        $month = filter_var($input['month'] ?? 0, FILTER_VALIDATE_INT);
        if ($year === false || $month === false) { Http::error('Kỳ báo cáo không hợp lệ.', 422); }
        OwnerReport::period($year, $month);
        return [$year, $month];
    }
    public function overview(): void
    {
        $u = $this->guard(['owner']);
        [$year, $month] = $this->selection($_GET);
        Http::json(Database::transaction(fn () => OwnerReport::get((int)$u['id'], $year, $month)));
    }
    public function saveTarget(): void
    {
        $u = $this->guard(['owner']);
        $b = $this->body();
        [$year, $month] = $this->selection($b);
        $revenue = filter_var($b['revenue_target'] ?? null, FILTER_VALIDATE_INT);
        $bookings = filter_var($b['bookings_target'] ?? null, FILTER_VALIDATE_INT);
        if ($revenue === false || $bookings === false) { Http::error('Mục tiêu phải là số nguyên không âm.', 422); }
        Database::transaction(function () use ($u, $year, $month, $revenue, $bookings) {
            OwnerReport::saveTarget((int)$u['id'], $year, $month, $revenue, $bookings);
            Audit::log('owner_kpi_update');
        });
        Http::json(['ok' => true]);
    }
    public function export(): void
    {
        $u = $this->guard(['owner']);
        [$year, $month] = $this->selection($_GET);
        $r = Database::transaction(fn () => OwnerReport::get((int)$u['id'], $year, $month));
        $s = $r['summary'];
        $summary = [['Chỉ tiêu', 'Giá trị (VND nếu là tiền)'], ['Cụm sân', $r['venue']], ['Năm', $year], ['Tháng (0 = cả năm)', $month],
            ['Tổng thực thu', $s['collected']], ['Tiền mặt', $s['cash']], ['Chuyển khoản', $s['bank_transfer']], ['Giao dịch cũ / VietQR', $s['legacy']],
            ['Đã hoàn trong kỳ', $s['refunds']], ['Thực thu sau hoàn', $s['net']], ['Số đơn đã thu tiền sân', $s['paid_bookings']],
            ['Còn phải thu (ngày đá trong kỳ)', $s['outstanding']], ['Phí hủy còn phải thu toàn bộ thời gian', $s['fee_outstanding']], ['Chờ hoàn toàn bộ thời gian', $s['pending_refunds']], ['Hoàn cũ chưa rõ ngày', $s['legacy_refunds']],
            ['KPI doanh thu kỳ đã chọn', (int)$r['target']['revenue_target']], ['KPI số đơn', (int)$r['target']['bookings_target']],
            ['Cơ sở', 'Theo ngày thu/hoàn, không theo ngày đá. Tiền khách đưa/tiền thừa không cộng vào doanh thu.']];
        $series = [['Kỳ', 'Thực thu', 'Đã hoàn', 'Sau hoàn', 'Đơn đã thu']];
        foreach ($r['series'] as $row) { $series[] = array_values($row); }
        $pitches = [['Sân', 'Thực thu', 'Đã hoàn', 'Sau hoàn']];
        foreach ($r['by_pitch'] as $row) { $pitches[] = array_values($row); }
        $fmtDate = static fn ($v) => ($ts = strtotime((string)$v)) !== false ? date('d/m/Y', $ts) : (string)$v;
        $fmtDateTime = static fn ($v) => ($ts = strtotime((string)$v)) !== false ? date('d/m/Y H:i', $ts) : (string)$v;
        $payments = [['Thời gian thu', 'Cụm sân', 'Sân', 'Mã đơn', 'Khách', 'Ngày đá', 'Từ giờ', 'Đến giờ', 'Phương thức', 'Thực thu (VND)', 'Khách đưa', 'Trả lại', 'Tham chiếu']];
        foreach ($r['payments'] as $p) {
            $payments[] = [$fmtDateTime($p['created_at']), $r['venue'], $p['pitch'], $p['code'], $p['customer'], $fmtDate($p['date']), (int)$p['start_hour'], (int)$p['end_hour'],
                $p['method'], (int)$p['amount'], $p['cash_received'] === null ? '' : (int)$p['cash_received'], $p['cash_change'] === null ? '' : (int)$p['cash_change'], $p['reference'] ?? ''];
        }
        $refunds = [['Thời gian hoàn', 'Sân', 'Mã đơn', 'Khách', 'Tiền hoàn (VND)']];
        foreach ($r['refunds'] as $p) { $refunds[] = [$fmtDateTime($p['created_at']), $p['pitch'], $p['code'], $p['customer'], (int)$p['amount']]; }
        $file = Spreadsheet::build(['Tong quan KPI' => $summary, 'Bieu do so lieu' => $series, 'Theo san' => $pitches, 'Phieu thu' => $payments, 'Tien hoan' => $refunds]);
        header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        header('Content-Disposition: attachment; filename="doanh-thu-' . $year . '-' . sprintf('%02d', $month) . '.xlsx"');
        header('Cache-Control: no-store');
        header('Content-Length: ' . strlen($file));
        echo $file;
        exit;
    }
}
