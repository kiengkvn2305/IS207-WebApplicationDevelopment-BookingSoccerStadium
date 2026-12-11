(() => {
  const { $, api, esc, pad, dmy, dmyTime, money } = App;
  let stream = null, timer = null, confirmedPayload = '', looking = false;
  const canvas = $('#checkinCanvas');
  const context = canvas.getContext('2d', {willReadFrequently: true});
  function stopCamera() {
    clearTimeout(timer);
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    $('#checkinVideo').srcObject = null;
    $('#checkinVideo').hidden = true;
    $('#stopCheckinCamera').hidden = true;
    $('#startCheckinCamera').disabled = false;
  }
  function message(text, error = false) { $('#checkinMessage').textContent = text; $('#checkinMessage').className = error ? 'error' : 'hint'; }
  function clearResult() { confirmedPayload = ''; $('#checkinResult').hidden = true; $('#confirmCheckin').hidden = true; }
  function renderBooking(b, done = false) {
    $('#checkinResult').hidden = false;
    $('#checkinResult').innerHTML = `<h3>${esc(b.venue)} · ${esc(b.pitch)}</h3><p><b>${esc(b.customer)}</b> · ${esc(b.phone)}</p><p>Mã đơn: <b>${esc(b.code)}</b> · ${dmy(b.date)} · ${pad(b.start_hour)}–${pad(b.end_hour)}</p><p>${b.checked_in_at ? `Đã checkin: ${esc(dmyTime(b.checked_in_at))}` : 'Mã hợp lệ · khách chưa check-in'}</p>${done && b.status === 'confirmed' ? `<button class="btn" type="button" data-act="collect-payment" data-id="${+b.id}">Thanh toán sân này</button>` : b.status === 'paid' ? '<span class="tag paid">Đã thanh toán</span>' : ''}`;
  }
  async function lookup(payload) {
    if (looking) return;
    looking = true; clearResult();
    $('#checkinPayload').value = payload;
    try {
      const {booking} = await api('owner/checkin-lookup', {method:'POST', body:{payload}});
      if ($('#checkinPayload').value.trim() !== payload.trim()) return;
      confirmedPayload = payload;
      renderBooking(booking, !!booking.checked_in_at);
      $('#confirmCheckin').hidden = !!booking.checked_in_at;
      message(booking.checked_in_at ? 'Đơn này đã check-in trước đó; không tạo check-in trùng.' : 'Kiểm tra đúng khách, sân và giờ đá rồi xác nhận.');
    } catch (error) { message(error.message, true); }
    finally { looking = false; }
  }
  function decodeFrame(source, width, height) {
    const scale = Math.min(1, 1000 / Math.max(width, height));
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(frame.data, frame.width, frame.height, {inversionAttempts:'attemptBoth'});
  }
  async function tick() {
    if (!stream) return;
    const video = $('#checkinVideo');
    if (video.readyState >= 2 && video.videoWidth) {
      const result = decodeFrame(video, video.videoWidth, video.videoHeight);
      if (result?.data) { stopCamera(); await lookup(result.data); return; }
    }
    timer = setTimeout(tick, 180);
  }
  $('#startCheckinCamera').onclick = async () => {
    clearResult();
    if (!navigator.mediaDevices?.getUserMedia) { message('Camera cần HTTPS hoặc localhost. Bạn có thể tải ảnh QR hoặc dùng máy quét nhập mã vào ô bên dưới.', true); return; }
    $('#startCheckinCamera').disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}, audio:false});
      if ($('#owner-checkin').closest('section').hidden) { stopCamera(); return; }
      $('#checkinVideo').srcObject = stream; $('#checkinVideo').hidden = false; $('#stopCheckinCamera').hidden = false;
      await $('#checkinVideo').play(); message('Đưa QR của khách vào camera.'); tick();
    } catch (_) { stopCamera(); message('Không mở được camera. Kiểm tra quyền truy cập hoặc chọn ảnh QR để quét.', true); }
  };
  $('#stopCheckinCamera').onclick = stopCamera;
  $('#checkinImage').onchange = async (event) => {
    const file = event.target.files[0]; if (!file) return;
    stopCamera(); clearResult();
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Chọn ảnh QR không quá 10 MB.');
      const bitmap = await createImageBitmap(file);
      const result = decodeFrame(bitmap, bitmap.width, bitmap.height); bitmap.close();
      if (!result?.data) throw new Error('Không tìm thấy QR trong ảnh. Chọn ảnh rõ và đầy đủ bốn góc mã.');
      await lookup(result.data);
    } catch (error) { message(error.message || 'Không đọc được ảnh QR.', true); }
    finally { event.target.value = ''; }
  };
  $('#checkinPayload').oninput = clearResult;
  $('#checkinLookupForm').onsubmit = (event) => { event.preventDefault(); stopCamera(); lookup($('#checkinPayload').value.trim()); };
  $('#confirmCheckin').onclick = async () => {
    if (!confirmedPayload) return;
    const button = $('#confirmCheckin'); button.disabled = true;
    try {
      const result = await api('owner/checkin', {method:'POST', body:{payload:confirmedPayload}});
      renderBooking(result.booking, true); button.hidden = true;
      message(result.already_checked_in ? 'Khách đã check-in trước đó.' : 'Đã checkin. Bạn có thể thanh toán tiền sân.');
      document.dispatchEvent(new Event('ownercheckinchange'));
    } catch (error) { clearResult(); message(error.message, true); }
    finally { button.disabled = false; }
  };
  document.addEventListener('sectionchange', (event) => {
    if (event.detail !== '#owner-checkin') stopCamera();
    if (event.detail === '#owner-vouchers') loadVouchers();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });
  document.addEventListener('ownerpaymentchange', () => { if (confirmedPayload) lookup(confirmedPayload); });
  window.addEventListener('pagehide', stopCamera);
  function setVoucherMessage(text, isError = false) {
    $('#ownerVoucherMessage').textContent = text;
    $('#ownerVoucherMessage').className = isError ? 'error' : 'hint';
  }
  async function loadVouchers() {
    try {
      const {vouchers} = await api('owner/vouchers');
      $('#ownerVoucherRows').innerHTML = vouchers.map((v) => `<tr><td>${esc(v.code)}</td><td>${v.discount_type === 'percent' ? `${+v.discount_value}%` : money(v.discount_value)}</td><td>${money(v.min_total)}</td><td>${esc(dmyTime(v.starts_at))} – ${esc(dmyTime(v.ends_at))}</td><td>${+v.usage_count}${v.usage_limit === null ? '' : ` / ${+v.usage_limit}`}</td><td>${+v.active ? 'Đang bật' : 'Đã tắt'}</td><td><button class="btn ghost sm" type="button" data-owner-voucher="${+v.id}" data-enable="${+v.active ? '0' : '1'}">${+v.active ? 'Tắt' : 'Bật'}</button></td></tr>`).join('') || '<tr><td colspan="7">Bạn chưa tạo voucher.</td></tr>';
    } catch (error) { setVoucherMessage(error.message, true); }
  }
  const form = $('#ownerVoucherForm');
  form.elements.discount_type.onchange = () => {
    const isPercent = form.elements.discount_type.value === 'percent';
    form.elements.discount_value.max = isPercent ? '100' : '5000000';
    if (isPercent && Number(form.elements.discount_value.value) > 100) {
      form.elements.discount_value.value = '';
    }
  };
  form.onsubmit = async (event) => {
    event.preventDefault(); const button = form.querySelector('[type="submit"]'); button.disabled = true;
    try {
      await api('owner/voucher', {method:'POST', body:Object.fromEntries(new FormData(form))});
      form.reset(); form.elements.discount_type.onchange(); setVoucherMessage('Đã tạo voucher chỉ áp dụng cho cụm sân của bạn.'); await loadVouchers();
    } catch (error) { setVoucherMessage(error.message, true); }
    finally { button.disabled = false; }
  };
  $('#ownerVoucherRows').onclick = async (event) => {
    const button = event.target.closest('[data-owner-voucher]'); if (!button) return; button.disabled = true;
    try { await api('owner/voucher-toggle', {method:'POST', body:{id:Number(button.dataset.ownerVoucher),active:button.dataset.enable === '1'}}); await loadVouchers(); }
    catch (error) { setVoucherMessage(error.message, true); button.disabled = false; }
  };
  document.addEventListener('ownerready', () => { if (!$('#owner-vouchers').closest('section').hidden) loadVouchers(); });
})();
