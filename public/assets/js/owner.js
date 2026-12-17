(async () => {
  const { $, esc, money, pad, dmy, dmyTime, api, flash } = App;
  const user = await App.init();
  if (!user || user.role !== 'owner') {
    location.replace('login');
    return;
  }
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });
  $('#accountMenu').hidden = !user;
  App.setupProfile(user);
  App.setupAccountMenu();
  let filled = false;
  let profileDirty = false;
  let profileSaving = false;
  let amenitiesFilled = false;
  const notifiedMatchAlerts = new Set();
  let pendingSlot = null;
  let ownerData = null;
  let priceEditing = null;
  let collection = null;
  let loading = false;
  let scheduleRequest = 0;
  let initialTabApplied = false;
  let ownerOrderFilter = 'all';
  let ownerBookings = [];
  const selectedBlockHours = new Set();
  let selectionScope = '';
  App.setupSectionNav('.dashboard-nav');
  const ymd = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  async function load() {
    const d = await api('owner/overview'),
      p = d.profile;
    ownerData = d;
    document.dispatchEvent(new Event('ownerready'));
    const matchAlerts = d.match_alerts || [];
    const alertNav = document.querySelector('.dashboard-nav a[href="#owner-alerts"]');
    if (alertNav) {
      const alertLabel = alertNav.querySelector('span') || alertNav;
      alertLabel.textContent = matchAlerts.length
        ? `Cảnh báo kèo (${matchAlerts.length})`
        : 'Cảnh báo kèo';
    }
    $('#matchAlerts').innerHTML = matchAlerts
      .map((alert) => {
        const id = Number(alert.id);
        const isNew = !notifiedMatchAlerts.has(id);
        notifiedMatchAlerts.add(id);
        if (isNew && 'Notification' in window && Notification.permission === 'granted') {
          new Notification('Kèo sắp bắt đầu chưa có đối thủ', {
            body: `${alert.team_name} · ${alert.venue_name} · còn khoảng ${alert.minutes_remaining} phút`,
            tag: `match-alert-${id}`,
          });
        }
        return `<article class="match-alert-card">
        <div><b>${esc(alert.team_name)}</b>${isNew ? ' <span class="tag pending">Mới</span>' : ''}
          <p>${esc(alert.venue_name)} · ${esc(alert.pitch)} (${esc(alert.pitch_type)})</p>
          <p>${dmy(alert.date)} · ${pad(alert.start_hour)}–${pad(alert.end_hour)} · Còn khoảng ${+alert.minutes_remaining} phút</p>
          <p>${esc(alert.address || 'Chưa cập nhật địa chỉ')}</p>
          ${alert.description ? `<p>${esc(alert.description)}</p>` : ''}
        </div>
        <div class="match-alert-actions">
          <a class="btn sm" href="tel:${encodeURIComponent(alert.contact_phone)}">Gọi đội ${esc(alert.contact_phone)}</a>
          <a class="btn ghost sm" href="dat-san?show=matches">Mở danh sách kèo</a>
        </div>
      </article>`;
      })
      .join('') || '<p class="empty">Không có kèo cần hỗ trợ lúc này.</p>';
    $('#paymentAutomationNotice').hidden = false;
    $('#paymentAutomationNotice').textContent = d.sepay_secret_configured
      ? 'Đã cấu hình nhận thông báo SePay. Phí hủy sẽ được xác nhận tự động khi khách chuyển khoản đúng số tiền và nội dung.'
      : 'Chưa cấu hình HMAC secret SePay. Khách vẫn đặt sân bình thường; khi phát sinh phí hủy, hãy đối chiếu giao dịch ngân hàng và xử lý thủ công.';
    if (!filled) {
      $('#bankSel').innerHTML += Object.entries(d.banks)
        .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
        .join('');
      filled = true;
    }
    const f = $('#bankForm');
    const profileVersion = Number(p.profile_version) || 1;
    const formVersion = Number(f.elements.profile_version.value) || 0;
    if (!profileDirty && !profileSaving && profileVersion >= formVersion) {
      [
        'venue_name',
        'address',
        'latitude',
        'longitude',
        'bank_bin',
        'account_no',
        'account_name',
      ].forEach((n) => {
        f.elements[n].value = p[n] ?? '';
      });
      f.elements.profile_version.value = profileVersion;
      $('#ownerLocationStatus').textContent =
        p.latitude !== null && p.longitude !== null
          ? 'Đã lưu tọa độ cụm sân.'
          : 'Cần tọa độ để khách lọc theo khoảng cách.';
    }
    $('#venueGallery').innerHTML =
      d.venue_images
        .map(
          (image) => `<figure><img src="${esc(image.url)}" alt="Ảnh cụm sân" loading="lazy">
      <button class="btn ghost sm" type="button" data-act="venue-image-delete" data-id="${+image.id}">Xóa ảnh</button></figure>`
        )
        .join('') || '<p class="empty">Chưa có ảnh cụm sân.</p>';
    if (!amenitiesFilled) {
      $('#amenityText').value = d.amenities.join('\n');
      amenitiesFilled = true;
    }
    $('#noBank').hidden = !!p.account_no;
    if (!initialTabApplied) {
      initialTabApplied = true;
      if (!location.hash && p.account_no) {
        document.querySelector('.dashboard-nav a[href="#owner-orders"]')?.click();
      }
    }
    $('#pitchRows').innerHTML = d.pitches
      .map(
        (
          x
        ) => `<tr><td>${x.image_url ? `<img class="pitch-thumb" src="${esc(x.image_url)}" alt="Ảnh ${esc(x.name)}">` : '<span class="hint">Chưa có ảnh</span>'}
      <label class="upload-btn">${x.image_url ? 'Thay ảnh' : 'Thêm ảnh'}<input type="file" accept="image/jpeg,image/png,image/webp" data-image-id="${+x.id}"></label></td>
      <td>${esc(x.name)}</td><td>${esc(x.type)}</td><td>${money(x.price)}</td><td>${money(x.peak_price)}</td>
      <td><span class="tag ${+x.admin_locked ? 'cancelled' : +x.active ? 'paid' : 'cancelled'}">${+x.admin_locked ? 'Admin đã khóa' : +x.active ? 'Đang mở' : 'Tạm ngưng'}</span>${+x.admin_locked ? `<p class="error">${esc(x.admin_lock_reason)}</p>` : ''}</td>
      <td><button class="btn sm" data-act="pitch-prices" data-id="${+x.id}">Chỉnh sửa sân</button> <button class="btn ghost sm" data-act="pitch-toggle" data-id="${+x.id}" ${+x.admin_locked ? 'disabled' : ''}>${+x.active ? 'Tạm ngưng' : 'Mở lại'}</button></td></tr>`
      )
      .join('');
    const schedulePitch = $('#schedulePitch');
    const selectedPitch = schedulePitch.value;
    schedulePitch.innerHTML = d.pitches
      .map((x) => `<option value="${+x.id}">${esc(x.name)}</option>`)
      .join('');
    schedulePitch.disabled = !d.pitches.length;
    if (d.pitches.some((x) => String(x.id) === selectedPitch)) schedulePitch.value = selectedPitch;
    await loadSchedule();
    ownerBookings = d.bookings || [];
    renderOwnerBookings();
  }

  function renderOwnerBookings() {
    const query = ($('#ownerOrderSearch')?.value || '').trim().toLocaleLowerCase('vi');
    const filtered = ownerBookings.filter((b) => {
      if (ownerOrderFilter === 'need_checkin' && !(!b.checked_in_at && b.status === 'confirmed')) return false;
      if (ownerOrderFilter === 'need_payment' && !(b.checked_in_at && (b.status === 'confirmed' || (b.status === 'pending' && +b.live)))) return false;
      if (ownerOrderFilter === 'need_refund' && b.refund_status !== 'pending') return false;
      if (ownerOrderFilter === 'paid' && b.status !== 'paid') return false;
      if (ownerOrderFilter === 'cancelled' && !['cancelled', 'expired'].includes(b.status)) return false;
      if (!query) return true;
      const hay = `${b.code} ${b.cname} ${b.cphone} ${b.pitch}`.toLocaleLowerCase('vi');
      return hay.includes(query);
    });
    $('#bookingRows').innerHTML =
      filtered
        .map((b) => {
          const act = [];
          if (b.checked_in_at && (b.status === 'confirmed' || (b.status === 'pending' && +b.live)))
            act.push(
              `<button class="btn sm" data-act="collect-payment" data-id="${+b.id}">Thanh toán</button>`
            );
          if (!b.checked_in_at && b.status === 'confirmed') act.push('<a class="btn ghost sm" href="#owner-checkin">Quét mã check-in</a>');
          if (b.status === 'cancel_fee_pending')
            act.push(
              `<button class="btn ghost sm" data-act="confirm-cancel-fee" data-id="${+b.id}">Xác nhận đã nhận phí hủy</button>`
            );
          if (b.refund_status === 'pending')
            act.push(
              `<button class="btn ghost sm" data-act="refund-done" data-id="${+b.id}">Xác nhận đã hoàn</button>`
            );
          if (
            ['confirmed', 'pending', 'paid', 'cancel_fee_pending'].includes(b.status) &&
            +b.owner_seconds_to_start > 0
          ) {
            act.push(
              `<button class="btn ghost sm" data-act="cancel-booking" data-id="${+b.id}">Hủy lịch</button>`
            );
          }
          const rf =
            b.refund_status === 'pending'
              ? `<br><small>Cần hoàn ${money(b.refund_amount)}</small>`
              : b.refund_status === 'done'
                ? `<br><small>Đã hoàn ${money(b.refund_amount)}</small>`
                : '';
          return `<tr><td>${esc(b.code)}</td><td>${esc(b.cname)}<br><small>${esc(b.cphone)}</small></td><td>${esc(b.pitch)}</td>
        <td>${dmy(b.date)}<br><small>${pad(b.start_hour)}–${pad(b.end_hour)}</small></td>
        <td>${money(b.total)}${+b.discount > 0 ? `<br><small>${esc(b.voucher_code)} · giảm ${money(b.discount)}</small>` : ''}
          ${b.status === 'cancel_fee_pending' ? `<br><small>Phí hủy: ${money(b.cancellation_fee)}</small>` : ''}</td>
        <td><span class="tag ${esc(b.status)}">${esc(b.status_text)}</span>${b.checked_in_at ? `<p>Đã checkin: ${esc(dmyTime(b.checked_in_at))}</p>` : ''}${rf}</td><td>${act.join(' ')}</td></tr>`;
        })
        .join('') || `<tr><td colspan="7" class="empty">${ownerBookings.length ? 'Không có đơn phù hợp với bộ lọc.' : 'Chưa có đơn nào.'}</td></tr>`;
  }
  $('#ownerOrderSearch')?.addEventListener('input', renderOwnerBookings);
  document.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-owner-order-filter]');
    if (!chip) return;
    ownerOrderFilter = chip.dataset.ownerOrderFilter;
    document.querySelectorAll('[data-owner-order-filter]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.ownerOrderFilter === ownerOrderFilter));
    });
    renderOwnerBookings();
  });

  async function loadSchedule() {
    const request = ++scheduleRequest;
    const box = $('#scheduleSlots'),
      pitchId = $('#schedulePitch').value,
      date = $('#scheduleDate').value;
    const scope = pitchId + ':' + date;
    if (scope !== selectionScope) { selectedBlockHours.clear(); selectionScope = scope; }
    if (!pitchId || !date) {
      box.innerHTML = `<p class="empty">${!pitchId ? 'Thêm sân để quản lý khung giờ.' : 'Chọn ngày để xem khung giờ.'}</p>`;
      $('#schedulePayments').innerHTML = '';
      return;
    }
    try {
      const { slots, bookings = [] } = await api(
        `owner/pitch-slots?pitch_id=${encodeURIComponent(pitchId)}&date=${encodeURIComponent(date)}`
      );
      if (request !== scheduleRequest || pitchId !== $('#schedulePitch').value || date !== $('#scheduleDate').value) return;
      for (const hour of selectedBlockHours) if (!slots.some((slot) => Number(slot.hour) === hour && slot.status === 'free')) selectedBlockHours.delete(hour);
      box.innerHTML = slots
        .map((s) => {
          const label = `${pad(s.hour)}–${pad(s.hour + 1)}`;
          if (s.status === 'free')
            return `<button type="button" class="schedule-slot free ${selectedBlockHours.has(Number(s.hour)) ? 'selected' : ''}" aria-pressed="${selectedBlockHours.has(Number(s.hour))}" data-slot-action="close" data-hour="${s.hour}">${label}<small>Chọn để khóa</small></button>`;
          if (s.status === 'unavailable')
            return `<button type="button" class="schedule-slot unavailable" data-slot-action="open" data-hour="${s.hour}" title="${esc(s.reason || '')}">${label}<small>${esc(s.reason || 'Đã khóa')} · Mở lại</small></button>`;
          return `<button type="button" class="schedule-slot ${s.status}" disabled>${label}<small>${s.status === 'booked' ? 'Đã đặt' : 'Đã qua'}</small></button>`;
        })
        .join('');
      updateBlockSelection();
      $('#schedulePayments').innerHTML = `<h3>Thu tiền · ${esc(ownerData?.profile.venue_name || '')} · ${esc($('#schedulePitch').selectedOptions[0]?.textContent || '')}</h3>` +
        (bookings.map((b) => `<article class="schedule-payment-row"><div><b>${esc(b.cname)} · ${esc(b.code)}</b><p>${pad(b.start_hour)}–${pad(b.end_hour)} · ${money(b.total)}</p>${b.checked_in_at ? '<span class="tag paid">Đã checkin</span>' : ''}</div>${['confirmed', 'pending'].includes(b.status) ? b.checked_in_at ? `<button class="btn sm" data-act="collect-payment" data-id="${+b.id}">Thanh toán</button>` : '<a class="btn ghost sm" href="#owner-checkin">Quét mã check-in</a>' : `<span class="tag ${esc(b.status)}">${b.status === 'paid' ? 'Đã thanh toán' : 'Chờ phí hủy'}</span>`}</article>`).join('') || '<p class="empty">Không có đơn đặt ở sân/ngày đã chọn.</p>');
    } catch (e) {
      if (request !== scheduleRequest) return;
      box.innerHTML = `<p class="error">${esc(e.message)}</p>`;
      $('#schedulePayments').innerHTML = '';
    }
  }

  const send = async (path, body, okMsg) => {
    try {
      await api(path, { method: 'POST', body });
      if (okMsg) flash(okMsg);
      await load();
      return true;
    } catch (e) {
      flash(e.message, 'err');
      return false;
    }
  };
  const data = (f) => Object.fromEntries(new FormData(f));
  const profileFields = [
    'venue_name',
    'address',
    'latitude',
    'longitude',
    'bank_bin',
    'account_no',
    'account_name',
  ];
  $('#bankForm').addEventListener('input', () => {
    profileDirty = true;
  });
  $('#bankForm').addEventListener('change', () => {
    profileDirty = true;
  });
  $('#bankForm').onsubmit = async (e) => {
    e.preventDefault();
    if (profileSaving) return;
    const submitted = data(e.target);
    profileSaving = true;
    try {
      const result = await api('owner/bank', { method: 'POST', body: submitted });
      e.target.elements.profile_version.value = result.profile_version;
      profileDirty = profileFields.some(
        (name) => e.target.elements[name].value !== submitted[name]
      );
      $('#ownerLocationStatus').textContent =
        $('#venueLatitude').value && $('#venueLongitude').value
          ? 'Đã lưu tọa độ cụm sân.'
          : 'Chưa lưu tọa độ; khách chưa thể lọc cụm sân theo khoảng cách.';
      flash('Đã lưu thông tin nhận tiền và vị trí cụm sân.');
      await load();
    } catch (error) {
      flash(error.message, 'err');
    } finally {
      profileSaving = false;
    }
  };
  $('#amenityForm').onsubmit = async (e) => {
    e.preventDefault();
    const submit = e.target.querySelector('button');
    if (submit.disabled) return;
    submit.disabled = true;
    const amenities = $('#amenityText')
      .value.split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean);
    try {
      await api('owner/venue-details', { method: 'POST', body: { amenities } });
      flash('Đã lưu tiện ích cụm sân.');
      amenitiesFilled = false;
      await load();
    } catch (error) {
      flash(error.message, 'err');
    } finally {
      submit.disabled = false;
    }
  };
  $('#pitchForm').onsubmit = async (e) => {
    e.preventDefault();
    const submit = e.target.querySelector('button');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      if (await send('owner/pitch', data(e.target), 'Đã thêm sân.')) {
        e.target.reset();
      }
    } finally {
      submit.disabled = false;
    }
  };
  $('#scheduleDate').min = ymd(new Date());
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + 13);
  $('#scheduleDate').max = ymd(maxDate);
  $('#scheduleDate').value = ymd(new Date());
  $('#scheduleDate').onchange = loadSchedule;
  $('#schedulePitch').onchange = loadSchedule;
  function updateBlockSelection() {
    $('#blockSelectedSlots').textContent = `Khóa giờ đã chọn (${selectedBlockHours.size})`;
    $('#blockSelectedSlots').disabled = !selectedBlockHours.size;
    $('#scheduleSlots').querySelectorAll('[data-slot-action="close"]').forEach((button) => {
      const selected = selectedBlockHours.has(Number(button.dataset.hour));
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }
  $('#clearSelectedSlots').onclick = () => { selectedBlockHours.clear(); updateBlockSelection(); };
  $('#blockSelectedSlots').onclick = () => {
    if (!selectedBlockHours.size) return;
    pendingSlot = {pitch_id: Number($('#schedulePitch').value), date: $('#scheduleDate').value, hours: [...selectedBlockHours].sort((a,b) => a-b)};
    $('#blockSlotInfo').textContent = `${$('#schedulePitch').selectedOptions[0]?.textContent || 'Sân'} · ${dmy(pendingSlot.date)} · ${pendingSlot.hours.map(pad).join(', ')}`;
    $('#blockSlotReason').value = '';
    $('#blockSlotError').textContent = '';
    $('#blockSlotDlg').showModal();
  };
  $('#scheduleSlots').addEventListener('click', async (e) => {
    const button = e.target.closest('button[data-slot-action]');
    if (!button) return;
    button.disabled = true;
    const closing = button.dataset.slotAction === 'close';
    const slot = {
      pitch_id: Number($('#schedulePitch').value),
      date: $('#scheduleDate').value,
      hour: Number(button.dataset.hour),
    };
    if (closing) {
      selectedBlockHours.has(slot.hour) ? selectedBlockHours.delete(slot.hour) : selectedBlockHours.add(slot.hour);
      button.disabled = false;
      updateBlockSelection();
      return;
    }
    try {
      await api('owner/available-slot', { method: 'POST', body: slot });
      flash('Đã mở lại khung giờ.');
      await loadSchedule();
    } catch (e) {
      flash(e.message, 'err');
      button.disabled = false;
    }
  });
  $('#blockSlotCancel').onclick = () => {
    pendingSlot = null;
    $('#blockSlotDlg').close();
  };
  $('#blockSlotConfirm').onclick = async () => {
    const reason = $('#blockSlotReason').value.trim();
    if (!reason) {
      $('#blockSlotError').textContent = 'Vui lòng nhập lý do khóa sân.';
      $('#blockSlotReason').focus();
      return;
    }
    const button = $('#blockSlotConfirm');
    button.disabled = true;
    try {
      await api('owner/block-slots', { method: 'POST', body: { ...pendingSlot, reason } });
      $('#blockSlotDlg').close();
      pendingSlot = null;
      selectedBlockHours.clear();
      flash('Đã khóa khung giờ kèm lý do.');
      await loadSchedule();
    } catch (error) {
      $('#blockSlotError').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  $('#ownerUseLocation').onclick = () => {
    if (!navigator.geolocation) {
      $('#ownerLocationStatus').textContent = 'Trình duyệt không hỗ trợ lấy vị trí.';
      return;
    }
    $('#ownerLocationStatus').textContent = 'Đang lấy tọa độ...';
    navigator.geolocation.getCurrentPosition(
      (position) => {
        $('#venueLatitude').value = position.coords.latitude.toFixed(7);
        $('#venueLongitude').value = position.coords.longitude.toFixed(7);
        profileDirty = true;
        $('#ownerLocationStatus').textContent =
          'Đã lấy tọa độ. Lưu thông tin để khách lọc theo khoảng cách.';
      },
      (error) => {
        $('#ownerLocationStatus').textContent =
          error.code === error.PERMISSION_DENIED
            ? 'Bạn chưa cấp quyền vị trí.'
            : 'Không lấy được vị trí. Hãy nhập tọa độ thủ công.';
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };
  $('#pitchRows').addEventListener('change', async (e) => {
    const input = e.target.closest('input[type="file"][data-image-id]');
    if (!input || !input.files.length) return;
    const form = new FormData();
    form.append('pitch_id', input.dataset.imageId);
    form.append('image', input.files[0]);
    input.disabled = true;
    try {
      await api('owner/pitch-image', { method: 'POST', body: form });
      flash('Đã cập nhật ảnh sân.');
      await load();
    } catch (error) {
      flash(error.message, 'err');
      input.value = '';
      input.disabled = false;
    }
  });
  $('#venueImageFile').addEventListener('change', async (e) => {
    const input = e.target;
    if (!input.files.length) return;
    const form = new FormData();
    form.append('image', input.files[0]);
    input.disabled = true;
    try {
      await api('owner/venue-image', { method: 'POST', body: form });
      flash('Đã tải ảnh cụm sân.');
      await load();
    } catch (error) {
      flash(error.message, 'err');
    } finally {
      input.value = '';
      input.disabled = false;
    }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const id = +b.dataset.id;
    if (b.dataset.act === 'pitch-prices') {
      priceEditing = ownerData?.pitches.find((pitch) => Number(pitch.id) === id);
      if (!priceEditing) return;
      $('#pitchPriceInfo').textContent = `${ownerData.profile.venue_name} · ${priceEditing.name}`;
      $('#pitchPriceForm').elements.price.value = priceEditing.price;
      $('#pitchPriceForm').elements.name.value = priceEditing.name;
      $('#pitchPriceForm').elements.type.value = priceEditing.type;
      $('#pitchPriceForm').elements.image_action.value = 'keep';
      $('#pitchPriceForm').elements.peak_price.value = priceEditing.peak_price;
      $('#pitchPriceError').textContent = '';
      $('#pitchPriceDlg').showModal();
    }
    if (b.dataset.act === 'collect-payment') openCollection(id, b);
    if (b.dataset.act === 'pitch-toggle')
      send('owner/pitch-toggle', { id }, 'Đã cập nhật trạng thái sân.');
    if (
      b.dataset.act === 'confirm-cancel-fee' &&
      confirm(
        'Chỉ xác nhận sau khi đã kiểm tra và nhận đủ khoản phí hủy do khách chuyển bằng mã QR.'
      )
    ) {
      send('owner/confirm-cancel-fee', { id }, 'Đã xác nhận phí hủy; khung giờ đã được mở lại.');
    }
    if (b.dataset.act === 'refund-done')
      send('owner/refund-done', { id }, 'Đã đánh dấu hoàn tiền.');
    if (
      b.dataset.act === 'cancel-booking' &&
      confirm(
        'Hủy lịch này? Khách hàng không phải chịu phí hủy. Nếu đơn đã thanh toán, bạn cần hoàn đủ tiền cho khách.'
      )
    ) {
      send('owner/cancel-booking', { id }, 'Đã hủy lịch; khung giờ đã được mở lại.');
    }
    if (b.dataset.act === 'venue-image-delete')
      send('owner/venue-image-delete', { id }, 'Đã xóa ảnh cụm sân.');
  });
  $('#pitchPriceClose').onclick = () => $('#pitchPriceDlg').close();
  $('#pitchPriceForm').onsubmit = async (event) => {
    event.preventDefault();
    const submit = event.target.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      await api('owner/pitch-details', { method: 'POST', body: {
        id: Number(priceEditing.id), price: Number(event.target.elements.price.value),
        name: event.target.elements.name.value, type: event.target.elements.type.value,
        image_action: event.target.elements.image_action.value, edit_version: Number(priceEditing.edit_version),
        peak_price: Number(event.target.elements.peak_price.value),
        old_price: Number(priceEditing.price), old_peak_price: Number(priceEditing.peak_price),
      }});
      $('#pitchPriceDlg').close();
      flash('Đã lưu thông tin sân. Đơn đã đặt vẫn giữ nguyên số tiền.');
      await load();
    } catch (error) { $('#pitchPriceError').textContent = error.message; }
    finally { submit.disabled = false; }
  };
  let collectPoll = null;
  const stopCollectPoll = () => {
    clearInterval(collectPoll);
    collectPoll = null;
  };
  async function openCollection(id, button) {
    button.disabled = true;
    try {
      collection = await api('owner/payment-info?id=' + id);
      const { booking: b, payment: p } = collection;
      $('#collectPaymentInfo').textContent = `${b.venue} · ${b.pitch} · ${dmy(b.date)} ${pad(b.start_hour)}–${pad(b.end_hour)} · Mã ${b.code} · Cần thu ${money(b.total)}`;
      $('#collectPaymentForm').reset();
      $('#collectPaymentError').textContent = '';
      $('#collectQr').src = p.qr;
      $('#collectBankInfo').textContent = `${p.bank} · ${p.account_no} · ${p.account_name} · ${money(p.amount)} · Nội dung: ${p.content}`;
      updateCollection();
      stopCollectPoll();
      if (p.sepay_secret_configured) {
        collectPoll = setInterval(async () => {
          if (!$('#collectPaymentDlg').open || $('#collectMethod').value !== 'bank_transfer') return;
          try {
            const overview = await api('owner/overview');
            const updated = overview.bookings.find((item) => Number(item.id) === Number(b.id));
            if (updated?.status === 'paid') {
              stopCollectPoll();
              $('#collectPaymentDlg').close();
              flash(`Thanh toán thành công! Tài khoản đã nhận đủ tiền cho đơn ${b.code}.`);
              document.dispatchEvent(new Event('ownerpaymentchange'));
              await load();
            }
          } catch (_) {}
        }, 3000);
      }
      $('#collectPaymentDlg').showModal();
    } catch (error) { flash(error.message, 'err'); }
    finally { button.disabled = false; }
  }
  $('#collectPaymentDlg').addEventListener('close', stopCollectPoll);
  function updateCollection() {
    const cash = $('#collectMethod').value === 'cash';
    $('#collectCashFields').hidden = !cash;
    $('#collectBankFields').hidden = cash;
    $('#collectCashReceived').required = cash;
    const amount = Number(collection?.payment.amount || 0);
    const received = Number($('#collectCashReceived').value);
    $('#collectCashReceived').min = String(amount);
    $('#collectCashChange').textContent = received >= amount ? money(received - amount) : `Còn thiếu ${money(amount - received)}`;
  }
  $('#collectMethod').onchange = updateCollection;
  $('#collectCashReceived').oninput = updateCollection;
  $('#collectPaymentClose').onclick = () => $('#collectPaymentDlg').close();
  $('#collectPaymentForm').onsubmit = async (event) => {
    event.preventDefault();
    const button = $('#collectPaymentConfirm');
    if (button.disabled) return;
    button.disabled = true;
    try {
      await api('owner/confirm-paid', { method: 'POST', body: {
        id: Number(collection.booking.id), method: $('#collectMethod').value,
        cash_received: $('#collectMethod').value === 'cash' ? Number($('#collectCashReceived').value) : null,
        reference: $('#collectReference').value.trim(),
      }});
      $('#collectPaymentDlg').close();
      flash('Đã ghi nhận phiếu thu và cập nhật doanh thu.');
      document.dispatchEvent(new Event('ownerpaymentchange'));
      await load();
    } catch (error) { $('#collectPaymentError').textContent = error.message; }
    finally { button.disabled = false; }
  };
  async function refresh() {
    if (loading) return;
    loading = true;
    try { await load(); } catch (error) { flash(error.message, 'err'); }
    finally { loading = false; }
  }
  document.addEventListener('ownercheckinchange', refresh);
  refresh();
  setInterval(() => {
    if (!document.hidden && !document.querySelector('dialog[open]')) refresh();
  }, 10000);
})().catch((error) => App.flash(error.message || 'Không thể tải trang quản lý sân.', 'err'));
