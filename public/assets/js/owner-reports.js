(() => {
  const { $, api, esc, money, dmy, dmyTime } = App;
  let report = null;
  let requestId = 0;
  $('#reportYear').value = String(new Date().getFullYear());
  $('#reportMonth').value = String(new Date().getMonth() + 1);
  const selection = () => new URLSearchParams({ year: $('#reportYear').value, month: $('#reportMonth').value });
  const methods = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', vietqr: 'VietQR / giao dịch cũ' };
  function drawChart(rows) {
    const values = rows.flatMap((row) => [row.collected, row.refunds, row.net]);
    const low = Math.min(0, ...values);
    const high = Math.max(1, ...values);
    const y = (value) => 220 - ((value - low) / (high - low)) * 180;
    const step = 900 / rows.length;
    const baseline = y(0);
    const points = rows.map((row, index) => `${65 + (index + .5) * step},${y(row.net)}`).join(' ');
    $('#reportChart').innerHTML = `<svg viewBox="0 0 1000 275" role="img" aria-labelledby="revenueChartTitle revenueChartDesc"><title id="revenueChartTitle">Doanh thu ${report.month ? `tháng ${report.month}` : 'theo tháng'} năm ${report.year}</title><desc id="revenueChartDesc">Cột: thực thu. Đường vàng: thực thu trừ tiền đã hoàn. Bảng số liệu đầy đủ nằm phía dưới.</desc>
      <text x="12" y="20" fill="currentColor" font-size="14">VND · cao nhất ${esc(money(high))}</text>
      <line x1="65" y1="${baseline}" x2="965" y2="${baseline}" stroke="currentColor" opacity=".4"/>
      ${rows.map((row, index) => `<rect x="${65 + index * step + step * .2}" y="${y(row.collected)}" width="${step * .6}" height="${Math.max(0, baseline - y(row.collected))}" fill="var(--accent)"><title>${esc(row.label)}: thực thu ${money(row.collected)}, hoàn ${money(row.refunds)}, sau hoàn ${money(row.net)}</title></rect>${(!report.month || index % 3 === 0 || index === rows.length - 1) ? `<text x="${65 + (index + .5) * step}" y="250" text-anchor="middle" fill="currentColor" font-size="13">${esc(report.month ? row.label.split('/')[0] : String(index + 1))}</text>` : ''}`).join('')}
      <polyline points="${points}" fill="none" stroke="var(--gold)" stroke-width="3"/>
      ${rows.map((row, index) => `<circle cx="${65 + (index + .5) * step}" cy="${y(row.net)}" r="3" fill="var(--gold)"><title>${esc(row.label)}: sau hoàn ${money(row.net)}</title></circle>`).join('')}
      </svg><p class="hint"><span style="color:var(--accent)">■</span> Thực thu &nbsp; <span style="color:var(--gold)">●</span> Sau hoàn · Đơn vị VND</p>`;
  }
  function render() {
    const s = report.summary;
    $('#reportExport').href = 'api/owner/export?' + new URLSearchParams({year: report.year, month: report.month});
    $('#reportChartTitle').textContent = `${report.venue} · ${report.month ? `Tháng ${report.month}/` : 'Năm '}${report.year}`;
    $('#reportSummary').innerHTML = [
      ['Thực thu', money(s.collected)], ['Sau hoàn', money(s.net)], ['Tiền mặt', money(s.cash)],
      ['Chuyển khoản', money(s.bank_transfer)], ['VietQR / giao dịch cũ', money(s.legacy)],
      ['Đã hoàn trong kỳ', money(s.refunds)], ['Đơn đã thu tiền sân', s.paid_bookings],
      ['Còn phải thu · ngày đá trong kỳ', money(s.outstanding)], ['Phí hủy chờ thu · tất cả thời gian', money(s.fee_outstanding)], ['Chờ hoàn · tất cả thời gian', money(s.pending_refunds)],
    ].map(([label, value]) => `<div><b>${esc(value)}</b>${esc(label)}</div>`).join('');
    $('#reportMessage').textContent = `Số liệu từ ${dmy(report.start)} đến trước ${dmy(report.end_exclusive)}. Tiền khách đưa và tiền thừa không được cộng vào doanh thu.${s.legacy_refunds ? ` Có ${money(s.legacy_refunds)} tiền hoàn cũ chưa rõ ngày, không phân bổ vào kỳ này.` : ''}`;
    drawChart(report.series);
    $('#kpiRevenue').value = report.target.revenue_target;
    $('#kpiBookings').value = report.target.bookings_target;
    $('#kpiProgress').innerHTML = [
      ['Doanh thu sau hoàn', s.net, Number(report.target.revenue_target), true],
      ['Số đơn thu tiền sân', s.paid_bookings, Number(report.target.bookings_target), false],
    ].map(([label, actual, goal, currency]) => {
      const percent = goal ? Math.round(actual / goal * 1000) / 10 : null;
      return `<div class="kpi-progress"><p>${label}: <b>${currency ? money(actual) : actual}</b> / ${currency ? money(goal) : goal} · ${percent === null ? 'Chưa đặt mục tiêu' : `${percent}%`}</p><progress max="100" value="${goal ? Math.max(0, Math.min(100, percent)) : 0}" aria-label="${label}"></progress></div>`;
    }).join('');
    $('#reportPitchRows').innerHTML = report.by_pitch.map((row) => `<tr><td>${esc(row.pitch)}</td><td>${money(row.collected)}</td><td>${money(row.refunds)}</td><td>${money(row.net)}</td></tr>`).join('') || '<tr><td colspan="4">Chưa có sân.</td></tr>';
    $('#reportSeriesRows').innerHTML = report.series.map((row) => `<tr><td>${esc(row.label)}</td><td>${money(row.collected)}</td><td>${money(row.refunds)}</td><td>${money(row.net)}</td><td>${row.paid_bookings}</td></tr>`).join('');
    $('#reportPaymentRows').innerHTML = report.payments.map((p) => `<tr><td>${esc(dmyTime(p.created_at))}</td><td>${esc(p.pitch)}<br>${esc(p.code)}</td><td>${esc(p.customer)}</td><td>${esc(methods[p.method] || p.method)}</td><td>${money(p.amount)}</td><td>${p.method === 'cash' ? `${money(p.cash_received)} / ${money(p.cash_change)}` : '—'}</td><td>${esc(p.reference || '—')}</td></tr>`).join('') || '<tr><td colspan="7">Chưa có phiếu thu trong kỳ.</td></tr>';
    $('#reportRefundRows').innerHTML = report.refunds.map((p) => `<tr><td>${esc(dmyTime(p.created_at))}</td><td>${esc(p.pitch)}<br>${esc(p.code)}</td><td>${esc(p.customer)}</td><td>${money(p.amount)}</td></tr>`).join('') || '<tr><td colspan="4">Chưa có khoản hoàn trong kỳ.</td></tr>';
  }
  async function load() {
    if (!$('#reportFilters').reportValidity()) return;
    const id = ++requestId;
    $('#reportMessage').textContent = 'Đang tải thống kê...';
    try {
      const data = await api('owner/reports?' + selection());
      if (id !== requestId) return;
      report = data;
      render();
    } catch (error) { if (id === requestId) $('#reportMessage').textContent = error.message; }
  }
  $('#reportFilters').onsubmit = (event) => { event.preventDefault(); load(); };
  $('#reportYear').onchange = $('#reportMonth').onchange = load;
  $('#kpiForm').onsubmit = async (event) => {
    event.preventDefault();
    if (!report) return;
    const button = event.target.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await api('owner/kpi', {method: 'POST', body: {year: report.year, month: report.month,
        revenue_target: Number($('#kpiRevenue').value), bookings_target: Number($('#kpiBookings').value)}});
      await load();
      $('#reportMessage').textContent = 'Đã lưu KPI cho kỳ đang xem.';
    } catch (error) { $('#reportMessage').textContent = error.message; }
    finally { button.disabled = false; }
  };
  document.addEventListener('sectionchange', (event) => { if (event.detail === '#owner-reports') load(); });
  document.addEventListener('ownerpaymentchange', () => { if (!$('#ownerReportSection').hidden) load(); });
  document.addEventListener('ownerready', () => { if (!report && !$('#ownerReportSection').hidden) load(); });
})();
