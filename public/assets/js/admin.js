(async () => {
  const { $, esc, money, pad, dmy, dmyTime, api, flash } = App;
  const user = await App.init();
  if (!user || user.role !== 'admin') {
    location.replace('login');
    return;
  }
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });
  $('#accountMenu').hidden = !user;
  App.setupProfile(user);
  App.setupAccountMenu();
  App.setupSectionNav('.dashboard-nav');
  document.dispatchEvent(new Event('adminready'));
  const ROLE = { customer: 'Người đặt', owner: 'Chủ sân', admin: 'Admin' };
  const ST = { active: 'Hoạt động', pending: 'Chờ duyệt', locked: 'Đã khóa' };
  const TAG = { active: 'paid', pending: 'pending', locked: 'cancelled' };
  const ACTION_VI = {
    login: 'Đăng nhập',
    logout: 'Đăng xuất',
    register: 'Đăng ký tài khoản',
    profile_update: 'Cập nhật hồ sơ',
    profile_password_update: 'Đổi mật khẩu hồ sơ',
    book: 'Khách đặt sân',
    cancel: 'Khách hủy đơn',
    cancel_bad_password: 'Nhập sai mật khẩu khi hủy đơn',
    sepay_payment: 'Thanh toán tự động SePay',
    venue_review: 'Khách gửi đánh giá cụm sân',
    match_create: 'Đăng kèo giao hữu',
    match_request: 'Gửi lời thách đấu',
    match_request_accept: 'Chấp nhận lời thách đấu',
    match_request_decline: 'Từ chối lời thách đấu',
    match_cancel: 'Đóng kèo giao hữu',
    guest_player_request: 'Gửi yêu cầu đá vãng lai',
    guest_player_accept: 'Duyệt người đá vãng lai',
    guest_player_decline: 'Từ chối người đá vãng lai',
    guest_player_remove: 'Xóa người đá vãng lai',
    guest_player_manage_capacity: 'Cập nhật số chỗ vãng lai',
    guest_player_manage_open: 'Mở nhận người đá vãng lai',
    guest_player_manage_close: 'Đóng nhận người đá vãng lai',
    owner_checkin: 'Chủ sân xác nhận check-in',
    confirm_paid: 'Chủ sân xác nhận thu tiền',
    confirm_cancel_fee: 'Chủ sân xác nhận phí hủy',
    refund_done: 'Chủ sân xác nhận hoàn tiền',
    owner_cancel_booking: 'Chủ sân hủy lịch',
    owner_slot_block: 'Chủ sân khóa khung giờ',
    owner_slots_block: 'Chủ sân khóa nhiều khung giờ',
    owner_slot_open: 'Chủ sân mở lại khung giờ',
    owner_voucher_create: 'Chủ sân tạo voucher',
    owner_voucher_toggle: 'Chủ sân bật/tắt voucher',
    owner_pitch_add: 'Chủ sân thêm sân mới',
    owner_pitch_edit: 'Chủ sân sửa thông tin sân',
    owner_pitch_prices: 'Chủ sân cập nhật giá sân',
    owner_pitch_toggle: 'Chủ sân bật/tắt sân',
    owner_bank_update: 'Chủ sân cập nhật ngân hàng',
    owner_amenities_update: 'Chủ sân cập nhật tiện ích',
    owner_kpi_update: 'Chủ sân cập nhật KPI',
    venue_image_upload: 'Chủ sân tải ảnh cụm sân',
    venue_image_delete: 'Chủ sân xóa ảnh cụm sân',
    pitch_image_upload: 'Chủ sân tải ảnh sân',
    admin_approve: 'Admin duyệt tài khoản chủ sân',
    admin_lock: 'Admin khóa tài khoản',
    admin_unlock: 'Admin mở khóa tài khoản',
    admin_voucher_create: 'Admin tạo voucher',
    admin_voucher_enable: 'Admin bật voucher',
    admin_voucher_disable: 'Admin tắt voucher',
    admin_pitch_lock: 'Admin khóa sân',
    admin_pitch_unlock: 'Admin mở khóa sân',
    admin_review_hide: 'Admin ẩn đánh giá',
    admin_review_show: 'Admin hiện đánh giá',
  };
  function filterAccounts() {
    const query = $('#accountSearch').value.trim().toLocaleLowerCase('vi');
    document.querySelectorAll('#userRows tr').forEach((row) => {
      row.hidden = !row.textContent.toLocaleLowerCase('vi').includes(query);
    });
  }
  $('#accountSearch').addEventListener('input', filterAccounts);
  function filterLogs() {
    const query = ($('#logSearch')?.value || '').trim().toLocaleLowerCase('vi');
    document.querySelectorAll('#logRows tr').forEach((row) => {
      row.hidden = !row.textContent.toLocaleLowerCase('vi').includes(query);
    });
  }
  $('#logSearch')?.addEventListener('input', filterLogs);

  async function load() {
    const d = await api('admin/overview'),
      s = d.stats;
    $('#stats').innerHTML = [
      [s.customers, 'Người đặt sân'],
      [s.owners, 'Chủ sân'],
      [s.pending_owners, 'Chủ sân chờ duyệt'],
      [s.paid, 'Đơn đã thanh toán'],
    ]
      .map(([n, l]) => `<div><b>${esc(n)}</b>${l}</div>`)
      .join('');
    const quick = $('#adminQuickAlerts');
    if (quick) {
      const pendingOwners = Number(s.pending_owners || 0);
      quick.hidden = pendingOwners <= 0;
      quick.innerHTML = pendingOwners > 0
        ? `<div class="admin-alert-card"><div><strong>Có ${pendingOwners} chủ sân mới đang chờ duyệt</strong><p class="hint">Kiểm tra thông tin cụm sân và phê duyệt để chủ sân có thể mở nhận đặt.</p></div><button type="button" class="btn sm" id="goPendingOwners">Xem &amp; duyệt ngay</button></div>`
        : '';
      $('#goPendingOwners')?.addEventListener('click', () => {
        document.querySelector('.dashboard-nav a[href="#accounts"]')?.click();
      });
    }
    $('#userRows').innerHTML = d.users
      .map((u) => {
        let act = '';
        if (u.role !== 'admin') {
          if (u.status === 'pending')
            act = `<button class="btn sm" data-act="approve" data-id="${+u.id}">Duyệt</button>`;
          if (u.status === 'active')
            act = `<button class="btn ghost sm" data-act="lock" data-id="${+u.id}">Khóa</button>`;
          if (u.status === 'locked')
            act = `<button class="btn ghost sm" data-act="unlock" data-id="${+u.id}">Mở khóa</button>`;
        }
        return `<tr><td>${esc(u.name)}${u.venue_name ? `<br><small>${esc(u.venue_name)}</small>` : ''}</td><td>${esc(u.email)}<br><small>${esc(u.phone)}</small></td>
        <td>${ROLE[u.role]}</td><td><span class="tag ${TAG[u.status]}">${ST[u.status]}</span></td><td>${act}</td></tr>`;
      })
      .join('');
    filterAccounts();
    $('#bookingRows').innerHTML = d.bookings
      .map(
        (
          b
        ) => `<tr><td>${esc(b.code)}</td><td>${esc(b.cname)}</td><td>${esc(b.wname)}</td><td>${esc(b.pitch)}</td>
      <td>${dmy(b.date)} ${pad(b.start_hour)}</td>
      <td><span class="tag ${esc(b.status)}">${esc(b.status_text)}</span></td></tr>`
      )
      .join('');
    $('#logRows').innerHTML = d.logs
      .map(
        (l) =>
          `<tr><td>${esc(dmyTime(l.created_at))}</td><td>${esc(l.email || '—')}</td><td title="${esc(l.action)}">${esc(ACTION_VI[l.action] || l.action)}</td><td>${esc(l.detail)}</td><td>${esc(l.ip)}</td></tr>`
      )
      .join('');
    filterLogs();
    $('#reviewRows').innerHTML =
      d.reviews
        .map(
          (r) => `<tr><td>${esc(r.venue_name)}</td><td>${esc(r.customer_name)}</td>
      <td>${App.stars(r.rating)}</td><td>${esc(r.comment)}</td>
      <td>${+r.visible ? 'Đang hiển thị' : 'Đã ẩn'}</td><td><button class="btn ghost sm" data-review-act="${+r.visible ? 'hide' : 'show'}" data-id="${+r.id}">${+r.visible ? 'Ẩn' : 'Hiện lại'}</button></td></tr>`
        )
        .join('') || '<tr><td colspan="6" class="empty">Chưa có đánh giá.</td></tr>';
    $('#voucherRows').innerHTML =
      d.vouchers
        .map(
          (v) => `<tr>
      <td><b>${esc(v.code)}</b></td>
      <td>${v.discount_type === 'percent' ? `${+v.discount_value}%` : money(v.discount_value)}</td>
      <td>${money(v.min_total)}</td>
      <td>${esc(dmyTime(v.starts_at))} – ${esc(dmyTime(v.ends_at))}</td>
      <td>${+v.usage_count}${v.usage_limit === null ? ' / không giới hạn' : ` / ${+v.usage_limit}`}</td>
      <td><span class="tag ${+v.active ? 'paid' : 'cancelled'}">${+v.active ? 'Đang bật' : 'Đã tắt'}</span></td>
      <td><button class="btn ghost sm" data-voucher-active="${+v.active ? 0 : 1}" data-id="${+v.id}">${+v.active ? 'Tắt mã' : 'Bật mã'}</button></td>
      </tr>`
        )
        .join('') || '<tr><td colspan="7" class="empty">Chưa có voucher.</td></tr>';
  }
  document.addEventListener('click', async (e) => {
    const reviewButton = e.target.closest('button[data-review-act]');
    if (reviewButton) {
      reviewButton.disabled = true;
      try {
        await api('admin/review', {
          method: 'POST',
          body: { id: +reviewButton.dataset.id, action: reviewButton.dataset.reviewAct },
        });
        flash('Đã cập nhật trạng thái đánh giá.');
        await load();
      } catch (err) {
        flash(err.message, 'err');
        reviewButton.disabled = false;
      }
      return;
    }
    const voucherButton = e.target.closest('button[data-voucher-active]');
    if (voucherButton) {
      voucherButton.disabled = true;
      try {
        await api('admin/voucher-toggle', {
          method: 'POST',
          body: {
            id: +voucherButton.dataset.id,
            active: voucherButton.dataset.voucherActive === '1',
          },
        });
        flash('Đã cập nhật trạng thái voucher.');
        await load();
      } catch (error) {
        flash(error.message, 'err');
        voucherButton.disabled = false;
      }
      return;
    }
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    b.disabled = true;
    try {
      await api('admin/user', {
        method: 'POST',
        body: { id: +b.dataset.id, action: b.dataset.act },
      });
      flash('Đã cập nhật tài khoản.');
      await load();
    } catch (err) {
      flash(err.message, 'err');
      b.disabled = false;
    }
  });
  $('#voucherType').addEventListener('change', () => {
    const isPercent = $('#voucherType').value === 'percent';
    $('#voucherValue').max = isPercent ? '100' : '5000000';
    $('#voucherValue').value = '';
  });
  $('#voucherForm').onsubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    const body = Object.fromEntries(new FormData(form));
    try {
      await api('admin/voucher', { method: 'POST', body });
      form.reset();
      $('#voucherType').dispatchEvent(new Event('change'));
      flash('Đã tạo voucher.');
      await load();
    } catch (error) {
      flash(error.message, 'err');
    } finally {
      submit.disabled = false;
    }
  };
  $('#voucherType').dispatchEvent(new Event('change'));
  load().catch((e) => flash(e.message, 'err'));
})().catch((error) => App.flash(error.message || 'Không thể tải trang quản trị.', 'err'));
