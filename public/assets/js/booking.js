/* Trang đặt sân (khách).
   Bố cục file: 1) Hằng số & trạng thái  2) Chọn ngày  3) Cụm sân & khung giờ
                4) Thanh chọn  5) Đặt sân  6) Thanh toán QR  7) Lịch của tôi  8) Hủy 2 bước */
(async () => {
  const { $, esc, money, pad, dmy, dmyTime, icon, stars, skeletonCards, skeletonRows, api, flash } = App;
  const user = await App.init();
  $('#accountMenu').hidden = !user;
  $('#loginNavBtn').hidden = !!user;
  $('#historyBtn').hidden = !user || user.role !== 'customer';
  if (user && (user.role === 'owner' || user.role === 'admin')) {
    const dashLink = document.createElement('a');
    dashLink.className = 'btn ghost light';
    dashLink.href = user.role === 'owner' ? 'chu-san' : 'admin';
    dashLink.textContent = user.role === 'owner' ? 'Trang chủ sân' : 'Trang quản trị';
    $('.who')?.insertBefore(dashLink, $('#accountMenu'));
  }
  $('#openBook').textContent = user ? 'Đặt sân' : 'Đăng nhập để đặt';
  App.setupProfile(user);
  App.setupAccountMenu();
  $('#historyBtn').onclick = () => {
    $('#accountDropdown').hidden = true;
    $('#accountBtn').setAttribute('aria-expanded', 'false');
    showCustomerView('history');
  };
  ['matchSearch', 'matchTypeFilter', 'matchDateFilter'].forEach((id) => {
    const input = $('#' + id);
    input.addEventListener(id === 'matchSearch' ? 'input' : 'change', renderPublicMatches);
  });
  $('#clearMatchFilters').onclick = () => {
    $('#matchSearch').value = '';
    $('#matchTypeFilter').value = '';
    $('#matchDateFilter').value = '';
    renderPublicMatches();
  };
  function openMatches(guest = false) {
    showCustomerView(guest === true ? 'players' : 'matches');
  }
  if ($('#matchesNavBtn')) $('#matchesNavBtn').onclick = openMatches;
  $('#heroMatches').onclick = openMatches;
  document.querySelector('.brand')?.addEventListener('click', (event) => {
    event.preventDefault();
    state.venueId = null;
    clearSelection();
    showCustomerView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('#backFromMatches').onclick = () => {
    showCustomerView('search');
  };
  $('#backToBooking').onclick = () => {
    showCustomerView('search');
  };
  let activeCustomerView = 'search';
  function showCustomerView(view, updateUrl = true) {
    if (view === 'history' && !user) {
      goToLogin({ kind: 'return', returnTo: `${location.pathname}?show=history` });
      return;
    }
    if (view === 'history' && user.role !== 'customer') {
      flash('Lịch đặt dành cho tài khoản khách hàng.', 'err');
      return;
    }
    activeCustomerView = ['home', 'search', 'matches', 'players', 'history'].includes(view) ? view : 'search';
    $('#bookingCatalog').hidden = !['home', 'search'].includes(activeCustomerView);
    $('#bookingIntro').hidden = activeCustomerView !== 'home';
    $('#bookingSearchPanel').hidden = activeCustomerView !== 'search';
    $('#matchSection').hidden = !['matches','players'].includes(activeCustomerView);
    $('#h-matches').textContent = activeCustomerView === 'players' ? 'Đá vãng lai · Tìm đội nhận người' : 'Tìm đối thủ giao hữu';
    $('#matchSectionHint').textContent = activeCustomerView === 'players' ? 'Tìm đội đang cần thêm cầu thủ và gửi yêu cầu tham gia cá nhân.' : 'Dành cho đội bóng tìm đội đối thủ. Tạo kèo từ lịch sân đã đặt trong Lịch đặt của tôi.';
    $('#bookingHistory').hidden = activeCustomerView !== 'history';
    document.querySelectorAll('[data-customer-view]').forEach((link) => {
      if (link.dataset.customerView === activeCustomerView) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('show', activeCustomerView);
      history.replaceState(null, '', url.pathname + url.search);
    }
    if (activeCustomerView === 'history') loadMine();
    if (['matches','players'].includes(activeCustomerView) && lastMatchData) renderMatches(lastMatchData);
    updateBar();
  }
  $('#customerToolbar').addEventListener('click', (event) => {
    const link = event.target.closest('[data-customer-view]');
    if (!link) return;
    event.preventDefault();
    showCustomerView(link.dataset.customerView);
  });
  $('.hero-actions a').onclick = (event) => {
    event.preventDefault();
    showCustomerView('search');
  };
  $('#bookingDate').addEventListener('change', () => {
    if ($('#bookingDate').value) selectDate($('#bookingDate').value);
  });
  $('#useCurrentLocation').onclick = () => {
    if (!navigator.geolocation) {
      $('#locationStatus').textContent = 'Trình duyệt không hỗ trợ lấy vị trí.';
      return;
    }
    $('#locationStatus').textContent = 'Đang lấy vị trí hiện tại...';
    navigator.geolocation.getCurrentPosition(
      (position) => {
        state.currentLocation = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        $('#locationStatus').textContent = 'Đang lọc các cụm sân có tọa độ trong bán kính đã chọn.';
        clearSelection();
        renderVenues();
      },
      (error) => {
        $('#locationStatus').textContent =
          error.code === error.PERMISSION_DENIED
            ? 'Bạn chưa cấp quyền vị trí. Có thể tiếp tục lọc bằng khu vực.'
            : 'Không lấy được vị trí. Hãy thử lại hoặc lọc theo khu vực.';
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  /* ========== 1) Hằng số & trạng thái ========== */
  const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const PERIODS = [
    // nhóm khung giờ theo buổi
    { label: 'Sáng', from: 6, to: 12 },
    { label: 'Chiều', from: 12, to: 17 },
    { label: 'Tối · giờ cao điểm', from: 17, to: 22 },
  ];
  const state = {
    date: null,
    venues: [], // [{id, name, address, owner_name, owner_phone, pitches:[...]}]
    venueId: null, // Chọn cụm sân trước khi hiển thị danh sách giờ
    pitchId: null, // sân đang chọn giờ
    hours: new Set(), // các giờ đang chọn
    currentLocation: null,
  };
  let pendingLoginIntent = App.peekLoginIntent();

  function captureBookingState() {
    const filterIds = [
      'pitchSearch',
      'areaSearch',
      'minPriceFilter',
      'maxPriceFilter',
      'hourFilter',
      'typeFilter',
      'distanceFilter',
      'venueSort',
    ];
    return {
      date: state.date,
      venueId: state.venueId,
      pitchId: state.pitchId,
      hours: [...state.hours],
      filters: Object.fromEntries(filterIds.map((id) => [id, $('#' + id)?.value || ''])),
    };
  }

  function captureMatchState() {
    return {
      search: $('#matchSearch')?.value || '',
      type: $('#matchTypeFilter')?.value || '',
      date: $('#matchDateFilter')?.value || '',
    };
  }

  function goToLogin(intent = {}) {
    App.goToLogin({
      ...intent,
      booking: captureBookingState(),
      matches: captureMatchState(),
    });
  }

  function restoreMatchState(matches) {
    if (!matches) return;
    if ($('#matchSearch')) $('#matchSearch').value = matches.search || '';
    if ($('#matchTypeFilter')) $('#matchTypeFilter').value = matches.type || '';
    if ($('#matchDateFilter')) $('#matchDateFilter').value = matches.date || '';
  }

  function restoreBookingState(booking) {
    if (!booking || booking.date !== state.date) return false;
    Object.entries(booking.filters || {}).forEach(([id, value]) => {
      const input = $('#' + id);
      if (input && typeof value === 'string') input.value = value;
    });
    const hasAdv = Boolean(
      $('#areaSearch')?.value.trim() ||
        $('#minPriceFilter')?.value !== '' ||
        $('#maxPriceFilter')?.value !== ''
    );
    if (hasAdv && $('#advancedFilters')) {
      $('#advancedFilters').hidden = false;
      $('#toggleAdvancedFilters')?.setAttribute('aria-expanded', 'true');
    }
    updateAdvancedFilterBadge();
    const venue = state.venues.find((item) => Number(item.id) === Number(booking.venueId));
    const pitch = venue?.pitches.find((item) => Number(item.id) === Number(booking.pitchId));
    const hours = Array.isArray(booking.hours)
      ? booking.hours
          .map(Number)
          .filter(
            (hour) =>
              pitch?.slots.some((slot) => Number(slot.hour) === hour && slot.status === 'free')
          )
      : [];
    if (!venue) {
      renderVenues();
      return false;
    }
    state.venueId = venue.id;
    if (!pitch || !hours.length) {
      state.pitchId = null;
      state.hours.clear();
      renderVenues();
      updateBar();
      return true;
    }
    state.pitchId = pitch.id;
    state.hours = new Set(hours);
    renderVenues();
    updateBar();
    return true;
  }

  async function restorePendingLoginIntent() {
    if (!pendingLoginIntent || pendingLoginIntent.kind === 'match') return;
    const intent = pendingLoginIntent;
    restoreBookingState(intent.booking);
    App.consumeLoginIntent();
    pendingLoginIntent = null;
    if (user?.role === 'customer' && intent.kind === 'booking') {
      const selection = currentSelection();
      if (selection && selection.hours.length === intent.booking?.hours?.length && selection.contiguous) {
        $('#openBook').click();
      } else {
        flash('Đã quay lại sân đã chọn. Một số giờ không còn trống; vui lòng kiểm tra và chọn lại.', 'err');
      }
    }
  }
  let myMatches = [];
  let matchCache = [];
  let lastMatchData = null;
  let matchExpiryTimer;
  let matchClock = { epoch: Date.now(), readAt: performance.now() };
  const matchNow = () => matchClock.epoch + performance.now() - matchClock.readAt;
  const kickoff = (match) => Date.parse(`${match.date}T${pad(match.start_hour)}:00+07:00`);
  const upcomingMatch = (match) => kickoff(match) > matchNow();
  const canManageMatch = (match) => Number(match.can_manage) === 1 && upcomingMatch(match);
  const ymd = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const make = (tag, cls = '', html = '') => {
    const e = document.createElement(tag);
    e.className = cls;
    e.innerHTML = html;
    return e;
  };
  const allPitches = () => state.venues.flatMap((v) => v.pitches);

  /* ========== 2) Lịch sân ========== */
  function renderDays() {
    for (let i = 0; i < 14; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const b = make(
        'button',
        'day',
        `<span>${i === 0 ? 'Hôm nay' : DOW[d.getDay()]}</span><b>${d.getDate()}</b><span>Th${d.getMonth() + 1}</span>`
      );
      b.type = 'button';
      b.dataset.date = ymd(d);
      b.onclick = () => selectDate(b.dataset.date);
      $('#days').appendChild(b);
    }
  }
  async function selectDate(date) {
    state.date = date;
    clearSelection();
    $('#bookingDate').value = date;
    document
      .querySelectorAll('.day')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.date === date));
    await loadSlots();
  }

  /* ========== 3) Cụm sân & khung giờ ========== */
  let slotsRequest = 0;
  async function loadSlots() {
    const request = ++slotsRequest;
    const date = state.date;
    const box = $('#pitches');
    box.setAttribute('aria-busy', 'true');
    box.innerHTML = state.venueId === null ? skeletonCards(3) : skeletonRows(2);
    try {
      const data = await api('slots?date=' + date);
      if (request !== slotsRequest) return;
      state.venues = data.venues;
      if (!state.venues.some((v) => v.id === state.venueId)) state.venueId = null;
      renderVenues();
    } catch (e) {
      if (request !== slotsRequest) return;
      state.venues = [];
      clearSelection();
      $('#availabilitySummary').textContent =
        'Không thể tải lịch sân. Hãy chọn lại ngày để thử lại.';
      box.innerHTML = `<p class="error">${esc(e.message)}</p>`;
    } finally {
      if (request === slotsRequest) box.setAttribute('aria-busy', 'false');
    }
  }

  async function loadTopRated() {
    const box = $('#topRatedVenues');
    box.innerHTML = skeletonCards(3);
    try {
      const { venues } = await api('top-rated');
      box.innerHTML = venues.length
        ? venues
            .map(
              (v) => `<article class="top-rated-card">
        ${v.images.length ? `<img src="${esc(v.images[0].url)}" alt="Ảnh ${esc(v.name)}" loading="lazy">` : ''}
        <div><h3>${esc(v.name)}</h3><p class="top-rated-score">${stars(v.rating_average)}
          <b>${esc(v.rating_average)} / 5</b> · ${v.rating_count} lượt</p>
          <p>${esc(v.address || 'Chưa cập nhật địa chỉ')}</p><small>${esc(v.pitch_types || '')}</small>
          ${v.amenities.length ? `<p class="hint">${v.amenities.map(esc).join(' · ')}</p>` : ''}
          <button type="button" class="btn ghost sm" data-top-venue="${+v.id}">Xem cụm sân</button></div></article>`
            )
            .join('')
        : '<p class="empty">Chưa có cụm sân được đánh giá. Hãy là người đầu tiên để lại đánh giá!</p>';
    } catch (error) {
      box.innerHTML = `<p class="error">${esc(error.message)}</p>`;
    }
  }

  function distanceKm(from, to) {
    const radians = (value) => (value * Math.PI) / 180;
    const dLat = radians(Number(to.latitude) - from.latitude);
    const dLng = radians(Number(to.longitude) - from.longitude);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(radians(from.latitude)) *
        Math.cos(radians(Number(to.latitude))) *
        Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function updateAdvancedFilterBadge() {
    const badge = $('#advancedFilterCount');
    if (!badge) return;
    let count = 0;
    if ($('#areaSearch')?.value.trim()) count++;
    if ($('#minPriceFilter')?.value !== '') count++;
    if ($('#maxPriceFilter')?.value !== '') count++;
    if (state.currentLocation) count++;
    badge.hidden = count === 0;
    badge.textContent = count > 0 ? String(count) : '';
  }

  function renderActiveFilterChips() {
    const host = $('#activeFilterChips');
    const clearBtn = $('#clearVenueFilters');
    if (!host) return;
    const chips = [];
    const pitchQ = $('#pitchSearch').value.trim();
    if (pitchQ) chips.push(['pitchSearch', `Tìm: ${pitchQ}`]);
    const typeQ = $('#typeFilter').value;
    if (typeQ) chips.push(['typeFilter', typeQ]);
    const hourQ = $('#hourFilter').value;
    if (hourQ !== '') chips.push(['hourFilter', `Khung ${pad(Number(hourQ))}–${pad(Number(hourQ) + 1)}`]);
    const sortQ = $('#venueSort').value;
    if (sortQ !== 'default') chips.push(['venueSort', sortQ === 'price' ? 'Giá tăng dần' : 'Đánh giá cao nhất']);
    const areaQ = $('#areaSearch').value.trim();
    if (areaQ) chips.push(['areaSearch', `Khu vực: ${areaQ}`]);
    const minP = $('#minPriceFilter').value;
    if (minP !== '') chips.push(['minPriceFilter', `Từ ${money(minP)}`]);
    const maxP = $('#maxPriceFilter').value;
    if (maxP !== '') chips.push(['maxPriceFilter', `Đến ${money(maxP)}`]);
    if (state.currentLocation) chips.push(['location', `Trong ${$('#distanceFilter').value} km`]);

    host.hidden = chips.length === 0;
    host.innerHTML = chips
      .map(
        ([key, label]) =>
          `<button type="button" class="filter-chip" data-clear-filter="${esc(key)}"><span>${esc(label)}</span>${icon('x', 13)}</button>`
      )
      .join('');
    if (clearBtn) clearBtn.disabled = chips.length === 0;
  }

  function renderVenues() {
    updateAdvancedFilterBadge();
    renderActiveFilterChips();
    const box = $('#pitches');
    box.innerHTML = '';
    $('#h-slot').textContent = state.venueId === null ? 'Chọn cụm sân' : 'Chọn sân và giờ đá';
    $('.legend').hidden = state.venueId === null;
    const pitchQuery = $('#pitchSearch').value.trim().toLocaleLowerCase('vi');
    const areaQuery = $('#areaSearch').value.trim().toLocaleLowerCase('vi');
    const typeFilter = $('#typeFilter').value;
    const hourFilter = $('#hourFilter').value;
    const minPrice = $('#minPriceFilter').value === '' ? null : Number($('#minPriceFilter').value);
    const maxPrice = $('#maxPriceFilter').value === '' ? null : Number($('#maxPriceFilter').value);
    const distanceLimit = Number($('#distanceFilter').value);
    const venues = state.venues
      .map((v) => ({
        ...v,
        distance:
          state.currentLocation && v.latitude !== null && v.longitude !== null
            ? distanceKm(state.currentLocation, v)
            : null,
        pitches: v.pitches.filter((p) => {
          const name = `${v.name} ${p.name}`.toLocaleLowerCase('vi');
          const area = (v.address || '').toLocaleLowerCase('vi');
          const available = p.slots.some(
            (s) =>
              s.status === 'free' &&
              (hourFilter === '' || s.hour === Number(hourFilter)) &&
              (minPrice === null || s.price >= minPrice) &&
              (maxPrice === null || s.price <= maxPrice)
          );
          return (
            name.includes(pitchQuery) &&
            area.includes(areaQuery) &&
            (!typeFilter || p.type === typeFilter) &&
            available
          );
        }),
      }))
      .filter(
        (v) =>
          v.pitches.length &&
          (!state.currentLocation || (v.distance !== null && v.distance <= distanceLimit))
      );
    const minimumPrice = (venue) =>
      Math.min(
        ...venue.pitches.flatMap((p) =>
          p.slots.filter((s) => s.status === 'free').map((s) => s.price)
        )
      );
    if ($('#venueSort').value === 'price') venues.sort((a, b) => minimumPrice(a) - minimumPrice(b));
    if ($('#venueSort').value === 'rating')
      venues.sort(
        (a, b) =>
          (b.rating_average || 0) - (a.rating_average || 0) || b.rating_count - a.rating_count
      );
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      $('#availabilitySummary').textContent = 'Giá tối thiểu không thể lớn hơn giá tối đa.';
      box.innerHTML = '<p class="empty">Vui lòng chỉnh lại khoảng giá.</p>';
      return;
    }
    const availableCount = venues.length;
    $('#availabilitySummary').textContent =
      hourFilter === ''
        ? `${dmy(state.date)} · ${availableCount} cụm sân có ít nhất một giờ còn trống. Chọn giờ cụ thể để lọc nhanh.`
        : `${dmy(state.date)} · ${availableCount} cụm sân còn giờ ${pad(Number(hourFilter))}–${pad(Number(hourFilter) + 1)}.`;
    if (state.venueId === null) {
      if (!venues.length) {
        if (state.date === ymd(new Date())) {
          box.innerHTML = `<div class="empty empty-with-action"><p>Hôm nay không còn cụm sân phù hợp hoặc các khung giờ đều đã qua/được đặt.</p><button type="button" class="btn ghost sm" data-jump-tomorrow="1"><span>Xem lịch ngày mai</span>${icon('arrow-right', 15)}</button></div>`;
        } else {
          box.innerHTML = '<p class="empty">Không tìm thấy cụm sân phù hợp với bộ lọc.</p>';
        }
        return;
      }
      venues.forEach((v) => {
        const card = make('article', 'venue-card');
        const image = v.images[0]?.url || v.pitches.find((p) => p.image_url)?.image_url;
        if (image) {
          const photo = document.createElement('img');
          photo.className = 'venue-card-image';
          photo.src = image;
          photo.alt = `Ảnh ${v.name}`;
          photo.loading = 'lazy';
          photo.width = 600;
          photo.height = 360;
          card.appendChild(photo);
        } else
          card.appendChild(make('div', 'venue-card-placeholder', 'Chủ sân chưa cập nhật hình ảnh'));
        const open = make(
          'button',
          'venue-card-open',
          `<span class="venue-card-title">${esc(v.name)}</span><span class="venue-card-address">${v.address ? `${icon('map-pin', 14)}<span>${esc(v.address)}</span>` : '<span>Chưa cập nhật địa chỉ</span>'}${v.distance === null ? '' : `<span> · ${v.distance.toFixed(1)} km</span>`}</span>` +
            `<span class="venue-card-rating">${v.rating_count ? `${icon('star-filled', 14)}<span>${esc(v.rating_average)} · ${v.rating_count} đánh giá</span>` : '<span>Chưa có đánh giá</span>'}</span>` +
            `<span class="venue-card-price">Từ <b>${money(minimumPrice(v))}</b> / giờ · ${v.pitches.length} sân còn chỗ</span>` +
            `<span class="venue-card-action"><span>Xem sân và giờ còn trống</span>${icon('arrow-right', 15)}</span>`
        );
        open.type = 'button';
        open.onclick = () => {
          state.venueId = v.id;
          clearSelection();
          renderVenues();
        };
        const contact = make(
          'a',
          'venue-contact',
          `Liên hệ ${esc(v.owner_name)} · ${esc(v.owner_phone)}`
        );
        contact.href = `tel:${encodeURIComponent(v.owner_phone)}`;
        card.append(open, contact);
        box.appendChild(card);
      });
      return;
    }

    const back = make('button', 'btn ghost back-to-venues', `${icon('arrow-left', 15)}<span>Danh sách cụm sân</span>`);
    back.type = 'button';
    back.onclick = () => {
      state.venueId = null;
      clearSelection();
      renderVenues();
    };
    box.appendChild(back);
    const venue = venues.find((v) => v.id === state.venueId);
    if (!venue) {
      box.appendChild(make('p', 'empty', 'Cụm sân không còn sân phù hợp với bộ lọc.'));
      return;
    }

    const phone = esc(venue.owner_phone);
    box.appendChild(
      make(
        'div',
        'venue-details',
        `<h3>${esc(venue.name)}</h3><p><b>Chủ sân:</b> ${esc(venue.owner_name)}</p>` +
          `<p><b>Địa chỉ:</b> ${esc(venue.address || 'Chưa cập nhật')}</p>` +
          `<p><b>Điện thoại:</b> <a href="tel:${encodeURIComponent(venue.owner_phone)}">${phone}</a></p>` +
          `<p class="venue-detail-rating"><b>Đánh giá:</b> ${venue.rating_count ? `${icon('star-filled', 14)}<span>${esc(venue.rating_average)} / 5 · ${venue.rating_count} lượt</span>` : 'Chưa có đánh giá'}</p>` +
          (venue.amenities.length
            ? `<p><b>Tiện ích:</b> ${venue.amenities.map(esc).join(' · ')}</p>`
            : '<p><b>Tiện ích:</b> Chưa cập nhật</p>') +
          (venue.images.length
            ? `<div class="venue-photo-gallery" aria-label="Ảnh cụm sân">${venue.images
                .map(
                  (image, index) =>
                    `<img src="${esc(image.url)}" alt="Góc nhìn ${index + 1} của ${esc(venue.name)}" loading="lazy">`
                )
                .join('')}</div>`
            : '')
      )
    );
    const section = make('section', 'venue');
    venue.pitches.forEach((p) => section.appendChild(renderPitch(p)));
    box.appendChild(section);
    const reviews = make('section', 'venue-reviews');
    reviews.dataset.ownerId = String(venue.id);
    reviews.innerHTML =
      '<h3 class="subheading">Đánh giá và bình luận</h3><p class="hint">Đang tải đánh giá...</p>';
    box.appendChild(reviews);
    loadVenueReviews(reviews, venue.id);
  }

  async function loadVenueReviews(container, ownerId) {
    try {
      const data = await api(`reviews?owner_id=${encodeURIComponent(ownerId)}`);
      if (!container.isConnected || Number(container.dataset.ownerId) !== ownerId) return;
      const rows = data.reviews.length
        ? data.reviews
            .map(
              (
                review
              ) => `<article class="review-card"><header><b>${esc(review.name)}</b>${stars(review.rating)}</header>
          <p>${esc(review.comment)}</p><small>${esc(dmy(review.created_at))}</small></article>`
            )
            .join('')
        : '<p class="empty">Chưa có bình luận nào cho cụm sân này.</p>';
      let form = '';
      if (user && user.role === 'customer') {
        const mine = data.my_review;
        form = `<form class="review-form" data-review-owner="${ownerId}">
          <h4>${mine ? 'Cập nhật đánh giá của bạn' : 'Chia sẻ trải nghiệm'}</h4>
          <label>Đánh giá<select name="rating" required>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${Number(mine?.rating || 5) === n ? 'selected' : ''}>${'★'.repeat(n)}${'☆'.repeat(5 - n)} · ${n} sao</option>`).join('')}</select></label>
          <label>Bình luận<textarea name="comment" rows="3" maxlength="1000" required placeholder="Chia sẻ trải nghiệm của bạn...">${esc(mine?.comment || '')}</textarea></label>
          <button class="btn sm" type="submit">${mine ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}</button>
        </form>`;
      } else if (!user) {
        form =
          '<p class="hint"><a href="login">Đăng nhập</a> để chấm sao và bình luận. Không cần đặt sân trước.</p>';
      }
      container.innerHTML = `<h3 class="subheading">Đánh giá và bình luận ${data.count ? `· ${icon('star-filled', 15)} ${esc(data.average)} (${data.count})` : ''}</h3>${form}<div class="review-list">${rows}</div>`;
    } catch (error) {
      if (container.isConnected)
        container.innerHTML = `<h3 class="subheading">Đánh giá và bình luận</h3><p class="error">${esc(error.message)}</p>`;
    }
  }

  function openCreateMatch(booking) {
    $('#matchBookingId').value = String(booking.id);
    $('#matchBookingInfo').textContent =
      `${booking.venue} · ${booking.pitch} · ${dmy(booking.date)} · ${pad(booking.from)}–${pad(booking.to)}`;
    $('#matchTeamName').value = user.name || '';
    $('#matchPhone').value = user.phone || '';
    $('#matchGuestEnabled').checked = false;
    $('#matchPlayersNeeded').value = '1';
    $('#matchPlayersNeeded').disabled = true;
    $('#matchPlayersNeededField').hidden = true;
    $('#matchDescription').value = '';
    $('#createMatchError').textContent = '';
    $('#createMatchDlg').showModal();
  }

  function openRequestMatch(match) {
    if (!upcomingMatch(match)) {
      loadMatches();
      flash('Kèo đã đến giờ đá và đã đóng nhận lời mời.', 'err');
      return;
    }
    $('#requestChallengeId').value = String(match.id);
    $('#requestMatchInfo').textContent =
      `${match.team_name} đang tìm đối thủ · ${match.venue_name} · ${match.pitch} · ${dmy(match.date)} ${pad(match.start_hour)}–${pad(match.end_hour)}`;
    $('#requestTeamName').value = user?.name || '';
    $('#requestPhone').value = user?.phone || '';
    $('#requestMessage').value = '';
    $('#requestMatchError').textContent = '';
    $('#requestMatchDlg').showModal();
  }

  function openGuestPlayer(match) {
    if (!upcomingMatch(match)) {
      loadMatches();
      flash('Kèo đã đến giờ đá và đã ngừng nhận người.', 'err');
      return;
    }
    $('#guestPlayerChallengeId').value = String(match.id);
    $('#guestPlayerInfo').textContent =
      `${match.team_name} · ${match.venue_name} · ${match.pitch} · ${dmy(match.date)} ${pad(match.start_hour)}–${pad(match.end_hour)} · Còn ${match.players_needed_remaining} chỗ`;
    $('#guestPlayerName').value = user?.name || '';
    $('#guestPlayerPhone').value = user?.phone || '';
    $('#guestPlayerMessage').value = '';
    $('#guestPlayerError').textContent = '';
    $('#guestPlayerDlg').showModal();
  }

  const matchStatuses = {
    open: 'Đang tìm đối thủ',
    matched: 'Đã ghép đội',
    cancelled: 'Đã đóng',
    pending: 'Đang chờ phản hồi',
    accepted: 'Đã được chấp nhận',
    declined: 'Không được chọn',
  };
  function visibleMatches() {
    const query = $('#matchSearch').value.trim().toLocaleLowerCase('vi');
    const pitchType = $('#matchTypeFilter').value;
    const date = $('#matchDateFilter').value;
    return matchCache.filter((match) => {
      const searchable =
        `${match.team_name} ${match.venue_name} ${match.pitch} ${match.address || ''}`.toLocaleLowerCase(
          'vi'
        );
      return (
        upcomingMatch(match) &&
        (activeCustomerView === 'players' ? Number(match.join_open) && Number(match.players_needed_remaining) > 0 : match.status === 'open') &&
        (!query || searchable.includes(query)) &&
        (!pitchType || match.pitch_type === pitchType) &&
        (!date || match.date === date)
      );
    });
  }
  function renderPublicMatches() {
    const matches = visibleMatches();
    $('#matches').innerHTML = matches.length
      ? matches
          .map((match) => {
            const action =
              match.status !== 'open'
                ? ''
                : match.request_status === 'declined'
                  ? `<button type="button" class="btn sm" data-request-match="${+match.id}">Gửi lại lời thách đấu</button>`
                  : match.request_status
                    ? `<span class="tag ${match.request_status === 'accepted' ? 'paid' : 'pending'}">${esc(matchStatuses[match.request_status] || match.request_status)}</span>`
                    : user?.role === 'customer'
                      ? `<button type="button" class="btn sm" data-request-match="${+match.id}">Gửi lời thách đấu</button>`
                      : '<a class="btn ghost sm" href="login">Đăng nhập để tham gia</a>';
            const canJoinAsPlayer =
              user?.role === 'customer' &&
              Number(match.join_open) &&
              Number(match.players_needed_remaining) > 0;
            const playerAction =
              match.player_request_status === 'declined' && canJoinAsPlayer
                ? `<button type="button" class="btn ghost sm" data-join-player="${+match.id}">Gửi lại yêu cầu đá vãng lai</button>`
                : match.player_request_status
                  ? `<span class="tag ${match.player_request_status === 'accepted' ? 'paid' : match.player_request_status === 'pending' ? 'pending' : 'cancelled'}">${match.player_request_status === 'accepted' ? 'Bạn đã được nhận vào đội' : match.player_request_status === 'pending' ? 'Đang chờ duyệt đá vãng lai' : 'Yêu cầu trước đã bị từ chối'}</span>`
                  : canJoinAsPlayer
                    ? `<button type="button" class="btn ghost sm" data-join-player="${+match.id}">Xin đá vãng lai</button>`
                    : !user && Number(match.join_open) && +match.players_needed_remaining > 0
                      ? '<a class="btn ghost sm" href="login">Đăng nhập để xin đá vãng lai</a>'
                      : '';
            return `<article class="match-card" data-public-match="${+match.id}"><div class="match-card-head"><div><p class="eyebrow">${activeCustomerView === 'players' ? 'ĐỘI ĐANG NHẬN CẦU THỦ VÃNG LAI' : 'ĐỘI ĐANG TÌM ĐỐI THỦ'}</p><h3>${esc(match.team_name)}</h3></div>${activeCustomerView === 'players' ? `<span class="tag pending">Còn ${+match.players_needed_remaining} chỗ</span>` : `<span class="tag pending">${+match.request_count} lời mời đội</span>`}</div>
        <p><b>${esc(match.venue_name)} · ${esc(match.pitch)} (${esc(match.pitch_type)})</b></p>
        <p>${dmy(match.date)} · ${pad(match.start_hour)}–${pad(match.end_hour)}</p>
        ${activeCustomerView === 'players' ? `<p>${
          +match.players_needed > 0
            ? `Đá vãng lai: ${+match.accepted_players}/${+match.players_needed} người đã được nhận${Number(match.join_open) && +match.players_needed_remaining > 0 ? ` · còn ${+match.players_needed_remaining} chỗ` : ' · hiện không nhận thêm người'}`
            : 'Đội không tìm thêm người đá vãng lai.'
        }</p>` : ''}
        <p>${esc(match.address || 'Chưa cập nhật địa chỉ')}</p>
        ${match.description ? `<p>${esc(match.description)}</p>` : ''}
        <p class="match-contact">Liên hệ đội ${esc(match.team_name)}: <a href="tel:${encodeURIComponent(match.contact_phone)}">${esc(match.contact_phone)}</a></p>
        <div class="match-actions">${activeCustomerView === 'players' ? playerAction : action}</div></article>`;
          })
          .join('')
      : '<p class="empty">Không tìm thấy kèo phù hợp. Hãy thử đổi bộ lọc.</p>';
  }
  function renderMatches(data) {
    lastMatchData = data;
    if (Number.isFinite(data.server_time))
      matchClock = { epoch: data.server_time * 1000, readAt: performance.now() };
    matchCache = data.matches || [];
    renderPublicMatches();

    myMatches = data.my_matches || [];
    const requestsByChallenge = new Map();
    (data.applications || []).forEach((request) => {
      const list = requestsByChallenge.get(Number(request.challenge_id)) || [];
      list.push(request);
      requestsByChallenge.set(Number(request.challenge_id), list);
    });
    const playerRequestsByChallenge = new Map();
    (data.player_requests || []).forEach((request) => {
      const list = playerRequestsByChallenge.get(Number(request.challenge_id)) || [];
      list.push(request);
      playerRequestsByChallenge.set(Number(request.challenge_id), list);
    });
    const ownCards = myMatches
      .map(
        (match) => `<article class="match-card my-match-card">
      <div class="match-card-head"><div><h3>${esc(match.team_name)}</h3><p>${esc(match.venue_name)} · ${esc(match.pitch)} · ${dmy(match.date)} ${pad(match.start_hour)}–${pad(match.end_hour)}</p></div>
        <span class="tag ${!upcomingMatch(match) ? 'cancelled' : match.status === 'matched' ? 'paid' : match.status === 'open' ? 'pending' : 'cancelled'}">${!upcomingMatch(match) ? 'Đã đến giờ đá · đã đóng nhận kèo' : esc(matchStatuses[match.status] || match.status)}</span></div>
      ${activeCustomerView === 'players' ? `<p>${+match.players_needed > 0 ? `Đá vãng lai: ${+(match.accepted_players || 0)}/${+match.players_needed} người đã được nhận.` : 'Đội không tìm thêm người đá vãng lai.'}</p>` : ''}
      ${
        activeCustomerView === 'players' && canManageMatch(match) && match.status !== 'cancelled'
          ? `<div class="match-player-controls">
        <label>Số chỗ cần thêm<input type="number" min="${+match.accepted_players}" max="30" value="${+match.players_needed}" data-player-capacity="${+match.id}"></label>
        <button class="btn ghost sm" type="button" data-save-player-capacity="${+match.id}">Cập nhật số chỗ</button>
        ${
          +match.join_open
            ? `<button class="btn ghost sm" type="button" data-manage-players="close" data-id="${+match.id}">Ngừng nhận người</button>`
            : +match.accepted_players < +match.players_needed
              ? `<button class="btn ghost sm" type="button" data-manage-players="open" data-id="${+match.id}">Mở nhận người</button>`
              : '<span class="hint">Đã đủ số người cần tìm</span>'
        }
      </div>`
          : ''
      }
      ${activeCustomerView !== 'players' && canManageMatch(match) && match.status === 'cancelled' ? `<button class="btn sm" type="button" data-reopen-match="${+match.booking_id}">Đăng lại kèo</button>` : ''}
      ${
        activeCustomerView !== 'players' ? '' : (playerRequestsByChallenge.get(Number(match.id)) || []).length
          ? `<h4 class="subheading">Yêu cầu đá vãng lai</h4>${(
              playerRequestsByChallenge.get(Number(match.id)) || []
            )
              .map(
                (request) => `<div class="match-request-row">
          <b>${esc(request.team_name)}</b> · <a href="tel:${encodeURIComponent(request.contact_phone)}">${esc(request.contact_phone)}</a>
          ${request.message ? `<p>${esc(request.message)}</p>` : ''}
          <span class="tag ${request.status === 'accepted' ? 'paid' : request.status === 'pending' ? 'pending' : 'cancelled'}">${request.status === 'accepted' ? 'Đã nhận' : request.status === 'pending' ? 'Chờ duyệt' : 'Đã từ chối'}</span>
          ${canManageMatch(match) && request.status === 'pending' ? `<button class="btn sm" data-player-decision="accept" data-id="${+request.request_id}">Duyệt</button><button class="btn ghost sm" data-player-decision="decline" data-id="${+request.request_id}">Từ chối</button>` : ''}
          ${canManageMatch(match) && request.status === 'accepted' ? `<button class="btn ghost sm" data-player-decision="remove" data-id="${+request.request_id}">Xóa khỏi đội</button>` : ''}
        </div>`
              )
              .join('')}`
          : '<p class="hint">Chưa có yêu cầu đá vãng lai.</p>'
      }
      ${(activeCustomerView === 'players' ? [] : requestsByChallenge.get(Number(match.id)) || [])
        .map(
          (
            request
          ) => `<div class="match-request-row"><b>${esc(request.team_name)}</b> · <a href="tel:${encodeURIComponent(request.contact_phone)}">${esc(request.contact_phone)}</a>
        ${request.message ? `<p>${esc(request.message)}</p>` : ''}
        <span class="tag ${request.status === 'accepted' ? 'paid' : request.status === 'pending' ? 'pending' : 'cancelled'}">${esc(matchStatuses[request.status] || request.status)}</span>
        ${canManageMatch(match) && match.status === 'open' && request.status === 'pending' ? `<button class="btn sm" data-match-decision="accept" data-id="${+request.request_id}">Chấp nhận</button><button class="btn ghost sm" data-match-decision="decline" data-id="${+request.request_id}">Từ chối</button>` : ''}</div>`
        )
        .join('')}
      ${activeCustomerView !== 'players' && canManageMatch(match) && match.status === 'open' ? `<button class="btn ghost sm" data-cancel-match="${+match.id}">Đóng kèo</button>` : ''}
    </article>`
      )
      .join('');
    const applications = (data.my_applications || [])
      .map(
        (application) => `<article class="match-request-row">
      Bạn đã gửi lời thách đấu cho <b>${esc(application.opponent_team)}</b> · ${esc(application.venue_name)} · ${dmy(application.date)} ${pad(application.start_hour)}–${pad(application.end_hour)}
      <span class="tag ${application.request_status === 'accepted' ? 'paid' : application.request_status === 'pending' ? 'pending' : 'cancelled'}">${esc(matchStatuses[application.request_status] || application.request_status)}</span>
      ${application.request_status === 'accepted' ? `<p>Liên hệ đội đối thủ: <a href="tel:${encodeURIComponent(application.opponent_phone)}">${esc(application.opponent_phone)}</a></p>` : ''}
    </article>`
      )
      .join('');
    const playerApplications = (data.my_player_requests || [])
      .map(
        (application) => `<article class="match-request-row">
      Xin đá vãng lai cùng <b>${esc(application.host_team)}</b> · ${esc(application.venue_name)} · ${dmy(application.date)} ${pad(application.start_hour)}–${pad(application.end_hour)}
      <span class="tag ${application.request_status === 'accepted' ? 'paid' : application.request_status === 'pending' ? 'pending' : 'cancelled'}">${application.request_status === 'accepted' ? 'Đã được nhận' : application.request_status === 'pending' ? 'Đang chờ duyệt' : 'Đã từ chối'}</span>
      ${application.request_status === 'accepted' ? `<p>Liên hệ đội trưởng: <a href="tel:${encodeURIComponent(application.host_phone)}">${esc(application.host_phone)}</a></p>` : ''}
    </article>`
      )
      .join('');
    const personalApplications = activeCustomerView === 'players' ? playerApplications : applications;
    $('#myMatches').innerHTML =
      ownCards || personalApplications
        ? `<h3 class="subheading">${activeCustomerView === 'players' ? 'Đá vãng lai của tôi' : 'Kèo và lời mời của tôi'}</h3>${ownCards}${personalApplications}`
        : user?.role === 'customer'
          ? activeCustomerView === 'players' ? '<h3 class="subheading">Đá vãng lai của tôi</h3><p class="hint">Quản lý nhận người từ lịch sân đã đăng kèo. Yêu cầu tham gia của bạn sẽ hiển thị tại đây.</p>' : '<h3 class="subheading">Kèo của tôi</h3><p class="hint">Kèo bạn đăng và lời thách đấu sẽ hiển thị tại đây.</p>'
          : '';
    clearTimeout(matchExpiryTimer);
    const nextKickoff = Math.min(
      ...[...matchCache, ...myMatches].filter(upcomingMatch).map(kickoff)
    );
    if (Number.isFinite(nextKickoff)) {
      matchExpiryTimer = setTimeout(
        () => {
          // Remove stale actions immediately, even while the refresh is in flight.
          renderMatches({ ...data, server_time: matchNow() / 1000 });
          loadMatches();
        },
        Math.min(2147483647, Math.max(1, nextKickoff - matchNow() + 50))
      );
    }
  }

  async function loadMatches() {
    const box = $('#matches');
    if (!box.querySelector('.match-card')) box.innerHTML = skeletonRows(3);
    try {
      renderMatches(await api('matches'));
      if (pendingLoginIntent?.kind === 'match' && user?.role === 'customer') {
        const action = pendingLoginIntent.action;
        const match = matchCache.find(
          (item) => Number(item.id) === Number(pendingLoginIntent.matchId)
        );
        App.consumeLoginIntent();
        pendingLoginIntent = null;
        if (match) {
          openMatches(action === 'guest');
          if (action === 'guest') openGuestPlayer(match);
          else openRequestMatch(match);
        }
      }
      if (myBookings.length) renderBookingList();
    } catch (error) {
      box.innerHTML = `<p class="error">${esc(error.message)}</p>`;
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadMatches();
  });

  function renderPitch(p) {
    const freeCount = p.slots.filter((s) => s.status === 'free').length;
    const card = make(
      'article',
      'pitch',
      `${p.image_url ? `<img class="pitch-image" src="${esc(p.image_url)}" alt="Ảnh ${esc(p.name)}" loading="lazy">` : ''}
      <div class="pitch-head"><div><h3>${esc(p.name)}</h3><span>${esc(p.type)}</span></div><b class="availability">${freeCount} giờ còn trống</b></div>`
    );
    let shown = 0;
    PERIODS.forEach((per) => {
      const slots = p.slots.filter((s) => s.hour >= per.from && s.hour < per.to);
      if (!slots.length || slots.every((s) => s.status === 'past')) return; // ẩn buổi đã qua
      const grid = make('div', 'slots');
      slots.forEach((s) => grid.appendChild(slotButton(p, s)));
      const row = make('div', 'period', `<div class="period-label">${per.label}</div>`);
      row.appendChild(grid);
      card.appendChild(row);
      shown++;
    });
    if (!shown) card.appendChild(make('p', 'empty', 'Đã hết giờ đặt trong hôm nay.'));
    return card;
  }

  function slotButton(p, s) {
    const b = make(
      'button',
      'slot ' + (s.status === 'free' ? '' : s.status),
      `<b>${pad(s.hour)}–${pad(s.hour + 1)}</b><small>${s.status === 'booked' ? 'Đã đặt' : s.status === 'unavailable' ? 'Sân đóng' : money(s.price)}</small>`
    );
    if (s.reason) b.title = `Lý do khóa: ${s.reason}`;
    b.type = 'button';
    b.disabled = s.status !== 'free';
    b.setAttribute('aria-pressed', state.pitchId === p.id && state.hours.has(s.hour));
    b.onclick = () => toggleSlot(p, s);
    return b;
  }

  /* ========== 4) Chọn giờ & thanh tổng tiền ========== */
  function clearSelection() {
    state.pitchId = null;
    state.hours.clear();
    updateBar();
  }
  function toggleSlot(p, s) {
    if (state.pitchId !== p.id) {
      state.pitchId = p.id;
      state.hours.clear();
    } // mỗi lần chỉ chọn trên 1 sân
    state.hours.has(s.hour) ? state.hours.delete(s.hour) : state.hours.add(s.hour);
    if (!state.hours.size) state.pitchId = null;
    renderVenues();
    updateBar();
  }
  function currentSelection() {
    const p = allPitches().find((x) => x.id === state.pitchId);
    if (!p) return null;
    const hours = [...state.hours].sort((a, b) => a - b);
    const total = hours.reduce((t, h) => t + p.slots.find((s) => s.hour === h).price, 0);
    return { p, hours, total, contiguous: hours.every((h, i) => !i || h === hours[i - 1] + 1) };
  }
  function updateBar() {
    const sel = currentSelection();
    $('#bar').hidden = !sel || activeCustomerView !== 'search';
    if (!sel) return;
    $('#barText').textContent = `${sel.p.name} · ${sel.hours.map(pad).join(', ')}`;
    $('#barTotal').textContent = `${sel.hours.length} giờ · ${money(sel.total)}`;
  }

  /* ========== 5) Đặt sân ========== */
  let voucherQuote = null;
  const renderBookingTotals = (subtotal, discount = 0, total = subtotal) => {
    $('#bookingTotals').innerHTML = `Tạm tính: <b>${money(subtotal)}</b>${
      discount
        ? `<br>Giảm giá: <b>−${money(discount)}</b><br>Thanh toán: <b>${money(total)}</b>`
        : ''
    }`;
  };
  $('#openBook').onclick = () => {
    const sel = currentSelection();
    if (!sel) return;
    if (!user) {
      goToLogin({ kind: 'booking' });
      return;
    }
    if (user.role !== 'customer') {
      flash('Chỉ tài khoản khách hàng mới có thể đặt sân.', 'err');
      return;
    }
    $('#summary').textContent = sel.contiguous
      ? `${sel.p.name}, ${dmy(state.date)}, ${pad(sel.hours[0])}–${pad(sel.hours.at(-1) + 1)} – ${money(sel.total)}`
      : `${sel.p.name}, ${dmy(state.date)}, ${sel.hours.map(pad).join(', ')} – ${money(sel.total)}`;
    $('#voucherCode').value = '';
    $('#voucherMessage').textContent = '';
    $('#voucherMessage').classList.remove('error');
    voucherQuote = null;
    renderBookingTotals(sel.total);
    $('#bookError').textContent = sel.contiguous ? '' : 'Vui lòng chọn các giờ liền nhau.';
    $('#bookGo').disabled = !sel.contiguous;
    $('#bookDlg').showModal();
  };
  $('#voucherCode').addEventListener('input', () => {
    voucherQuote = null;
    $('#voucherMessage').textContent = '';
    $('#voucherMessage').classList.remove('error');
    const sel = currentSelection();
    if (sel) renderBookingTotals(sel.total);
  });
  $('#applyVoucher').onclick = async () => {
    const sel = currentSelection();
    if (!sel) return;
    const button = $('#applyVoucher');
    button.disabled = true;
    $('#voucherMessage').textContent = '';
    $('#voucherMessage').classList.remove('error');
    try {
      const { quote } = await api('voucher-quote', {
        method: 'POST',
        body: {
          pitch_id: sel.p.id,
          date: state.date,
          hours: sel.hours,
          voucher_code: $('#voucherCode').value,
        },
      });
      voucherQuote = quote;
      $('#voucherCode').value = quote.code;
      $('#voucherMessage').textContent = `Đã áp dụng mã ${quote.code}.`;
      renderBookingTotals(quote.subtotal, quote.discount, quote.total);
    } catch (error) {
      voucherQuote = null;
      $('#voucherMessage').textContent = error.message;
      $('#voucherMessage').classList.add('error');
    } finally {
      button.disabled = false;
    }
  };
  $('#bookBack').onclick = () => $('#bookDlg').close();
  $('#bookGo').onclick = async () => {
    const sel = currentSelection();
    if (!sel) return;
    if ($('#voucherCode').value.trim() && !voucherQuote) {
      $('#bookError').textContent = 'Hãy áp dụng mã giảm giá hoặc xóa mã trước khi xác nhận.';
      return;
    }
    $('#bookGo').disabled = true;
    $('#bookError').textContent = '';
    try {
      const r = await api('book', {
        method: 'POST',
        body: {
          pitch_id: sel.p.id,
          date: state.date,
          hours: sel.hours,
          voucher_code: voucherQuote?.code || '',
        },
      });
      $('#bookDlg').close();
      clearSelection();
      flash(
        r.booking.discount
          ? `Đặt sân thành công, đã giảm ${money(r.booking.discount)}. Mã đặt sân: ${r.booking.code}`
          : `Đặt sân thành công. Mã đặt sân: ${r.booking.code}`
      );
      loadSlots();
      loadMine();
    } catch (e) {
      $('#bookError').textContent = e.message;
      if (e.status === 409) {
        $('#bookDlg').close();
        clearSelection();
        loadSlots();
        flash(e.message, 'err');
      }
    } finally {
      $('#bookGo').disabled = false;
    }
  };

  /* ========== 6) Thanh toán QR ========== */
  let payTimer, payPoll;
  const stopPay = () => {
    clearInterval(payTimer);
    clearInterval(payPoll);
  };

  function showPay(p, cancellationFee = false) {
    stopPay();
    $('#payState').textContent = '';
    $('#payBody').hidden = false;
    $('#qrImg').src = p.qr;
    $('#payTitle').textContent = cancellationFee
      ? 'Thanh toán phí hủy sân'
      : 'Quét mã để thanh toán';
    $('#payInfo').innerHTML =
      `Ngân hàng: <b>${esc(p.bank)}</b><br>Số tài khoản: <b>${esc(p.account_no)}</b><br>` +
      `Chủ tài khoản: <b>${esc(p.account_name)}</b><br>Số tiền: <b>${money(p.amount)}</b><br>Nội dung: <b>${esc(p.content)}</b>`;
    $('#autoPayWarning').hidden = !!p.sepay_secret_configured;
    const isConfirmed = !cancellationFee && Boolean(p.is_confirmed);
    const instruction = $('#payInstructionText').parentElement;
    instruction.hidden = cancellationFee || isConfirmed;
    if (cancellationFee) {
      $('#autoPayWarning').textContent = p.sepay_secret_configured
        ? 'Chuyển đúng số tiền và nội dung để hệ thống tự xác nhận ngay khi tài khoản nhận tiền. Lịch sẽ tự hủy và trả lại khung giờ.'
        : 'Chuyển đúng số tiền và nội dung, sau đó liên hệ chủ sân để đối chiếu giao dịch. Lịch chỉ được hủy sau khi chủ sân xác nhận đã nhận phí.';
      $('#autoPayWarning').hidden = false;
    } else if (isConfirmed) {
      $('#autoPayWarning').textContent = p.sepay_secret_configured
        ? 'Chuyển đúng số tiền và nội dung bên trên. Ngay khi tài khoản nhận được tiền, hệ thống sẽ tự động xác nhận thanh toán thành công và gửi thông báo ngay lập tức.'
        : 'Chuyển đúng số tiền và nội dung, hoặc thanh toán trực tiếp tại sân. (Máy chủ chưa bật webhook SePay nên cần chủ sân xác nhận thủ công.)';
      $('#autoPayWarning').hidden = false;
    } else {
      const holdMinutes = Math.max(1, Math.ceil(p.seconds_left / 60));
      $('#autoPayWarning').textContent =
        `Tự động xác nhận chưa hoạt động vì máy chủ chưa cấu hình HMAC secret SePay. Sau khi chuyển khoản, hãy liên hệ chủ sân để họ đối chiếu giao dịch và xác nhận thủ công. Đơn được giữ tối đa ${holdMinutes} phút.`;
      $('#payInstructionText').textContent = p.sepay_secret_configured
        ? 'Giữ chỗ còn'
        : 'Liên hệ chủ sân để đối chiếu · chỗ giữ còn';
      let left = p.seconds_left;
      const tick = () => {
        $('#countdown').textContent =
          `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        if (left-- <= 0) endPay('Đã hết thời gian giữ chỗ. Vui lòng đặt lại.');
      };
      tick();
      payTimer = setInterval(tick, 1000);
    }
    payPoll = setInterval(async () => {
      try {
        const { status, cancelled_by: cancelledBy } = await api('status?id=' + p.booking_id);
        if (cancellationFee && status === 'cancelled' && cancelledBy === 'owner')
          endPay('Chủ sân đã hủy lịch. Bạn không phải thanh toán phí hủy.');
        else if (cancellationFee && status === 'cancelled')
          endPay('Đã nhận phí hủy. Lịch đã hủy và khung giờ được mở lại.');
        else if (!cancellationFee && status === 'paid')
          endPay('Thanh toán thành công! Tài khoản đã nhận đủ tiền và đơn đặt sân đã được xác nhận.');
        else if (cancellationFee && status !== 'cancel_fee_pending')
          endPay('Lịch không còn chờ thanh toán phí hủy.');
        else if (!cancellationFee && !['pending', 'confirmed'].includes(status))
          endPay('Đơn không còn hiệu lực.');
      } catch (e) {
        /* lỗi mạng tạm thời: thử lại lần sau */
      }
    }, 3000);
    $('#payDlg').showModal();
  }
  function endPay(msg) {
    stopPay();
    $('#payBody').hidden = true;
    $('#payState').textContent = msg;
    loadMine();
    loadSlots();
  }
  $('#payClose').onclick = () => $('#payDlg').close();
  $('#payDlg').addEventListener('close', () => {
    stopPay();
    loadMine();
  });

  /* ========== 7) Lịch đặt của tôi ========== */
  const button = (text, onClick, ghost = false) => {
    const b = make('button', 'btn' + (ghost ? ' ghost' : ''), esc(text));
    b.onclick = onClick;
    return b;
  };
  let myBookings = [];
  let bookingFilter = 'all';
  const statusNames = {
    confirmed: 'Đã xác nhận · chưa thanh toán',
    paid: 'Đã thanh toán',
    pending: 'Chưa thanh toán',
    cancel_fee_pending: 'Chờ phí hủy',
    cancelled: 'Đã hủy',
    expired: 'Hết hạn giữ chỗ',
  };
  const groupedStatuses = {
    paid: ['paid'],
    pending: ['confirmed', 'pending', 'cancel_fee_pending'],
    cancelled: ['cancelled'],
    expired: ['expired'],
  };
  const dateTime = (value) => dmyTime(value);
  function renderBookingStats() {
    const counts = Object.fromEntries(
      Object.entries(groupedStatuses).map(([group, statuses]) => [
        group,
        myBookings.filter((b) => statuses.includes(b.status)).length,
      ])
    );
    $('#bookingStats').innerHTML = [
      ['all', 'Tổng lịch đặt', myBookings.length],
      ['paid', 'Đã thanh toán', counts.paid],
      ['pending', 'Chưa thanh toán', counts.pending],
      ['cancelled', 'Đã hủy', counts.cancelled],
      ['expired', 'Hết hạn', counts.expired],
    ]
      .map(
        ([status, label, count]) =>
          `<button class="booking-stat ${status}" type="button" data-booking-filter="${status}" aria-pressed="${bookingFilter === status}"><span>${esc(label)}</span><b>${count}</b></button>`
      )
      .join('');
  }
  function renderBookingList() {
    renderBookingStats();
    document
      .querySelectorAll('[data-booking-filter]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.bookingFilter === bookingFilter))
      );
    const fromDate = $('#bookingFromDate').value;
    const toDate = $('#bookingToDate').value;
    if ($('#clearBookingDates')) {
      $('#clearBookingDates').disabled = bookingFilter === 'all' && !fromDate && !toDate;
    }
    if (fromDate && toDate && fromDate > toDate) {
      $('#myBookings').innerHTML = '<p class="error">Ngày bắt đầu không thể sau ngày kết thúc.</p>';
      return;
    }
    const byStatus =
      bookingFilter === 'all'
        ? myBookings
        : myBookings.filter((b) =>
            (groupedStatuses[bookingFilter] || [bookingFilter]).includes(b.status)
          );
    const filtered = byStatus.filter(
      (b) => (!fromDate || b.date >= fromDate) && (!toDate || b.date <= toDate)
    );
    const box = $('#myBookings');
    box.innerHTML = '';
    if (!filtered.length) {
      box.innerHTML = myBookings.length
        ? `<div class="history-empty"><b>Chưa có đơn ${esc(statusNames[bookingFilter]?.toLocaleLowerCase('vi') || 'phù hợp')}.</b><span>Chọn trạng thái khác để xem các lịch đặt của bạn.</span></div>`
        : '<div class="history-empty"><b>Bạn chưa có lịch đặt nào.</b><span>Sau khi chọn sân và đặt giờ, các đơn sẽ được lưu tại đây để bạn tiện theo dõi.</span></div>';
      return;
    }
    filtered.forEach((b) => box.appendChild(bookingRow(b)));
  }
  document.addEventListener('click', (e) => {
    const filter = e.target.closest('[data-booking-filter]');
    if (filter) {
      bookingFilter = filter.dataset.bookingFilter;
      renderBookingList();
    }
  });
  ['bookingFromDate', 'bookingToDate'].forEach((id) =>
    $('#' + id).addEventListener('change', renderBookingList)
  );
  $('#clearBookingDates').onclick = () => {
    bookingFilter = 'all';
    $('#bookingFromDate').value = '';
    $('#bookingToDate').value = '';
    renderBookingList();
  };
  let stopCheckinSync = null;
  async function loadMine() {
    const box = $('#myBookings');
    box.setAttribute('aria-busy', 'true');
    box.innerHTML = skeletonRows(3);
    try {
      const { bookings } = await api('my-bookings');
      myBookings = bookings;
      renderBookingList();
      if (!stopCheckinSync && user?.role === 'customer') {
        stopCheckinSync = BookingCheckinSync.start({
          bookings,
          fetchUpdates: () => api('booking-updates'),
          onCheckin: () => location.reload(),
        });
      }
    } catch (e) {
      box.innerHTML = `<p class="error">${esc(e.message)}</p>`;
    } finally {
      box.setAttribute('aria-busy', 'false');
    }
  }
  function bookingRow(b) {
    const refund = { pending: 'Chủ sân đang xử lý hoàn tiền', done: 'Chủ sân đã hoàn tiền' }[
      b.refund
    ];
    const descriptions = {
      paid: 'Thanh toán đã được ghi nhận. Suất sân của bạn đã được xác nhận.',
      pending: 'Sân đang được giữ tạm thời. Hoàn tất thanh toán trước thời hạn bên dưới.',
      confirmed: 'Đặt sân thành công. Bạn chưa cần thanh toán; hãy thanh toán trực tiếp tại sân.',
      cancel_fee_pending: `Yêu cầu hủy đã ghi nhận. Thanh toán ${money(b.cancellation_fee)} (70% tiền sân) để hủy và mở lại khung giờ.`,
      cancelled:
        b.refund === 'pending'
          ? 'Lịch đã hủy. Chủ sân đang xử lý hoàn tiền.'
          : b.refund === 'done'
            ? 'Lịch đã hủy và khoản tiền đã được hoàn.'
            : 'Lịch đã hủy, không phát sinh hoàn tiền.',
      expired: 'Đã hết thời gian giữ chỗ mà đơn chưa được thanh toán.',
    };
    const row = make(
      'article',
      `booking-card ${esc(b.status)}`,
      `
      <header class="booking-card-head">
        <div><span class="booking-venue">${esc(b.venue)}</span><h3>${esc(b.pitch)} <small>${esc(b.pitch_type || '')}</small></h3></div>
        <span class="tag ${esc(b.status)}">${esc(b.checked_in_at && b.status === 'confirmed' ? 'Đã checkin' : statusNames[b.status] || b.status_text)}</span>
      </header>
      <div class="booking-detail-grid">
        <div><span>Ngày đá</span><b>${dmy(b.date)}</b></div>
        <div><span>Khung giờ</span><b>${pad(b.from)} – ${pad(b.to)}</b></div>
        <div><span>Thời lượng</span><b>${b.to - b.from} giờ</b></div>
        <div><span>Tổng tiền</span><b class="booking-total">${money(b.total)}</b></div>
      </div>
      ${Number(b.discount) > 0 ? `<p class="booking-discount">Mã ${esc(b.voucher_code || '')} · Giảm ${money(b.discount)} trên ${money(b.subtotal)}</p>` : ''}
      <div class="booking-meta"><span>Mã đặt sân <b>${esc(b.code)}</b></span><span>Đặt lúc ${dateTime(b.created_at)}</span></div>
      <div class="booking-status-note"><b>${esc(descriptions[b.status] || '')}</b>
        ${b.status === 'pending' ? `<span>Hạn thanh toán: ${dateTime(b.expires_at)}</span>` : ''}
        ${b.paid_at ? `<span>Thanh toán lúc: ${dateTime(b.paid_at)}</span>` : ''}
        ${b.cancelled_at ? `<span>Hủy lúc: ${dateTime(b.cancelled_at)}</span>` : ''}
        ${b.refund_amount > 0 ? `<span>${esc(refund || '')}: ${money(b.refund_amount)}</span>` : refund ? `<span>${esc(refund)}</span>` : ''}
      </div>
      <div class="booking-contact">
        <div><span>Cụm sân</span><b>${esc(b.venue)}</b><small>${esc(b.venue_address || 'Chủ sân chưa cập nhật địa chỉ')}</small></div>
        <div><span>Liên hệ chủ sân</span><b>${esc(b.owner_name)}</b><a href="tel:${encodeURIComponent(b.owner_phone)}">${esc(b.owner_phone)}</a></div>
      </div>
      <div class="booking-card-actions"></div>`
    );
    const actions = row.querySelector('.booking-card-actions');
    if (['confirmed','paid'].includes(b.status)) actions.appendChild(button('Mã QR check-in', () => showCheckinPass(b.id)));
    if (b.checked_in_at) row.querySelector('.booking-status-note').insertAdjacentHTML('beforeend', `<span>Đã checkin: ${esc(dmyTime(b.checked_in_at))}</span>`);
    if (['pending', 'confirmed'].includes(b.status) && Number(b.total) > 0)
      actions.appendChild(
        button(b.status === 'confirmed' ? 'Thanh toán QR' : 'Thanh toán', async () => {
          try {
            showPay((await api('pay?id=' + b.id)).pay);
          } catch (e) {
            flash(e.message, 'err');
            loadMine();
          }
        })
      );
    if (b.status === 'cancel_fee_pending')
      actions.appendChild(
        button('Thanh toán phí hủy', async () => {
          try {
            showPay((await api('cancel-fee-pay?id=' + b.id)).pay, true);
          } catch (e) {
            flash(e.message, 'err');
            loadMine();
          }
        })
      );
    const postedMatch = myMatches.find(
      (match) => Number(match.booking_id) === Number(b.id) && match.status !== 'cancelled'
    );
    if (
      ['confirmed', 'paid'].includes(b.status) &&
      kickoff({ date: b.date, start_hour: b.from }) > matchNow()
    ) {
      actions.appendChild(
        button(postedMatch ? 'Đã đăng tìm đối thủ' : 'Tìm đối thủ', () => openCreateMatch(b), true)
      );
      actions.lastChild.disabled = !!postedMatch;
    }
    if (b.can_cancel) actions.appendChild(button('Hủy lịch', () => openCancel(b), true));
    return row;
  }

  async function showCheckinPass(id) {
    try {
      const { pass } = await api('checkin-pass', { method: 'POST', body: { booking_id: +id } });
      const qr = qrcode(0, 'M');
      qr.addData(pass.payload);
      qr.make();
      const canvas = $('#checkinQrCanvas');
      const count = qr.getModuleCount(), cell = 7, quiet = 4;
      canvas.width = canvas.height = (count + quiet * 2) * cell;
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#000';
      for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) {
        if (qr.isDark(row, col)) context.fillRect((col + quiet) * cell, (row + quiet) * cell, cell, cell);
      }
      $('#checkinPassInfo').textContent = `${pass.code} · ${pass.venue} · ${pass.pitch} · ${dmy(pass.date)} ${pad(pass.start_hour)}–${pad(pass.end_hour)}${pass.checked_in_at ? ' · Đã checkin' : ''}`;
      $('#downloadCheckinQr').href = canvas.toDataURL('image/png');
      $('#downloadCheckinQr').download = `checkin-${pass.code}.png`;
      $('#checkinPassDlg').showModal();
    } catch (error) { flash(error.message, 'err'); }
  }
  $('#closeCheckinPass').onclick = () => $('#checkinPassDlg').close();

  /* ========== 8) Hủy lịch 2 bước ========== */
  let cancelCtx = null; // { id, token }
  function openCancel(b) {
    cancelCtx = { id: b.id, token: null };
    $('#cInfo').textContent =
      `${b.pitch}, ${dmy(b.date)}, ${pad(b.from)}–${pad(b.to)} – ${money(b.total)}` +
      (b.status === 'paid'
        ? '. Đơn cũ đã thanh toán: chủ sân sẽ hoàn lại toàn bộ tiền.'
        : b.status === 'confirmed'
          ? '. Hủy trước giờ đá hơn 2 giờ: không mất phí; còn từ 2 giờ trở xuống: cần trả 70% tiền sân.'
          : '');
    $('#cStep1').hidden = false;
    $('#cStep2').hidden = true;
    $('#cError').textContent = '';
    $('#cPass').value = '';
    $('#cPhrase').value = '';
    $('#cancelDlg').showModal();
  }
  $('#cBack1').onclick = $('#cBack2').onclick = () => $('#cancelDlg').close();
  $('#cNext').onclick = async () => {
    // bước 1: xin token dùng một lần
    const nextBtn = $('#cNext');
    if (nextBtn.disabled) return;
    nextBtn.disabled = true;
    try {
      cancelCtx.token = (
        await api('cancel-start', { method: 'POST', body: { booking_id: cancelCtx.id } })
      ).token;
      $('#cStep1').hidden = true;
      $('#cStep2').hidden = false;
      $('#cError').textContent = '';
      $('#cPass').focus();
    } catch (e) {
      $('#cError').textContent = e.message;
    } finally {
      nextBtn.disabled = false;
    }
  };
  $('#cGo').onclick = async () => {
    // bước 2: token + mật khẩu + gõ HUY
    $('#cGo').disabled = true;
    try {
      const result = await api('cancel-confirm', {
        method: 'POST',
        body: {
          booking_id: cancelCtx.id,
          token: cancelCtx.token,
          password: $('#cPass').value,
          phrase: $('#cPhrase').value,
        },
      });
      $('#cancelDlg').close();
      await loadMine();
      await loadSlots();
      if (result.cancellation_fee_due) showPay(result.pay, true);
      else
        flash(
          result.refund
            ? `Đã hủy lịch. Chủ sân sẽ hoàn ${money(result.refund_amount)}.`
            : 'Đã hủy lịch.'
        );
    } catch (e) {
      $('#cError').textContent = e.message;
    } finally {
      $('#cGo').disabled = false;
    }
  };

  $('#closeCreateMatch').onclick = () => $('#createMatchDlg').close();
  $('#closeRequestMatch').onclick = () => $('#requestMatchDlg').close();
  $('#matchGuestEnabled').addEventListener('change', () => {
    const enabled = $('#matchGuestEnabled').checked;
    $('#matchPlayersNeeded').disabled = !enabled;
    $('#matchPlayersNeededField').hidden = !enabled;
  });
  $('#createMatchForm').onsubmit = async (e) => {
    e.preventDefault();
    const submit = e.target.querySelector('button[type="submit"]');
    submit.disabled = true;
    $('#createMatchError').textContent = '';
    try {
      await api('match-create', {
        method: 'POST',
        body: {
          booking_id: Number($('#matchBookingId').value),
          team_name: $('#matchTeamName').value,
          contact_phone: $('#matchPhone').value,
          players_needed: $('#matchGuestEnabled').checked
            ? Number($('#matchPlayersNeeded').value)
            : 0,
          description: $('#matchDescription').value,
        },
      });
      $('#createMatchDlg').close();
      await loadMatches();
      await loadMine();
      flash('Đã đăng kèo tìm đối thủ.');
    } catch (error) {
      $('#createMatchError').textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
  $('#requestMatchForm').onsubmit = async (e) => {
    e.preventDefault();
    const submit = e.target.querySelector('button[type="submit"]');
    submit.disabled = true;
    $('#requestMatchError').textContent = '';
    try {
      await api('match-request', {
        method: 'POST',
        body: {
          challenge_id: Number($('#requestChallengeId').value),
          team_name: $('#requestTeamName').value,
          contact_phone: $('#requestPhone').value,
          message: $('#requestMessage').value,
        },
      });
      $('#requestMatchDlg').close();
      await loadMatches();
      flash('Đã gửi lời thách đấu. Chờ đội tạo kèo phản hồi.');
    } catch (error) {
      $('#requestMatchError').textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
  $('#closeGuestPlayer').onclick = () => $('#guestPlayerDlg').close();
  $('#guestPlayerForm').onsubmit = async (e) => {
    e.preventDefault();
    const submit = e.target.querySelector('button[type="submit"]');
    submit.disabled = true;
    $('#guestPlayerError').textContent = '';
    try {
      await api('match-player-request', {
        method: 'POST',
        body: {
          challenge_id: Number($('#guestPlayerChallengeId').value),
          team_name: $('#guestPlayerName').value,
          contact_phone: $('#guestPlayerPhone').value,
          message: $('#guestPlayerMessage').value,
        },
      });
      $('#guestPlayerDlg').close();
      await loadMatches();
      flash('Đã gửi yêu cầu đá vãng lai. Đội trưởng sẽ phản hồi sau khi xem yêu cầu.');
    } catch (error) {
      $('#guestPlayerError').textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
  document.addEventListener('click', async (e) => {
    const loginLink = e.target.closest('a[href="login"]');
    if (loginLink) {
      e.preventDefault();
      const matchCard = loginLink.closest('.match-card');
      if (matchCard) {
        const match = matchCache.find((item) => Number(item.id) === Number(matchCard.dataset.publicMatch));
        if (match) {
          goToLogin({
            kind: 'match',
            action: activeCustomerView === 'players' ? 'guest' : 'request',
            matchId: Number(match.id),
            returnTo: `${location.pathname}?show=${activeCustomerView === 'players' ? 'players' : 'matches'}`,
          });
        }
      } else {
        goToLogin({ kind: 'return' });
      }
      return;
    }
    const topVenue = e.target.closest('[data-top-venue]');
    if (topVenue) {
      showCustomerView('search');
      const ownerId = Number(topVenue.dataset.topVenue);
      if (!state.venues.some((venue) => Number(venue.id) === ownerId)) await loadSlots();
      resetVenueFilters(false);
      state.venueId = ownerId;
      clearSelection();
      renderVenues();
      $('#pitches').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const request = e.target.closest('[data-request-match]');
    if (request) {
      if (user?.role !== 'customer') {
        goToLogin({
          kind: 'match',
          action: 'request',
          matchId: Number(request.dataset.requestMatch),
          returnTo: `${location.pathname}?show=matches`,
        });
        return;
      }
      const match = matchCache.find(
        (item) => Number(item.id) === Number(request.dataset.requestMatch)
      );
      if (match) openRequestMatch(match);
      return;
    }
    const guestPlayer = e.target.closest('[data-join-player]');
    if (guestPlayer) {
      if (user?.role !== 'customer') {
        goToLogin({
          kind: 'match',
          action: 'guest',
          matchId: Number(guestPlayer.dataset.joinPlayer),
          returnTo: `${location.pathname}?show=players`,
        });
        return;
      }
      const match = matchCache.find(
        (item) => Number(item.id) === Number(guestPlayer.dataset.joinPlayer)
      );
      if (match) openGuestPlayer(match);
      return;
    }
    const reopenMatch = e.target.closest('[data-reopen-match]');
    if (reopenMatch) {
      const match = myMatches.find(
        (item) => Number(item.booking_id) === Number(reopenMatch.dataset.reopenMatch)
      );
      if (match)
        openCreateMatch({
          id: match.booking_id,
          venue: match.venue_name,
          pitch: match.pitch,
          date: match.date,
          from: match.start_hour,
          to: match.end_hour,
        });
      return;
    }
    const capacityButton = e.target.closest('[data-save-player-capacity]');
    if (capacityButton) {
      const challengeId = Number(capacityButton.dataset.savePlayerCapacity);
      const capacity = Number(
        document.querySelector(`[data-player-capacity="${challengeId}"]`).value
      );
      capacityButton.disabled = true;
      try {
        await api('match-player-manage', {
          method: 'POST',
          body: { challenge_id: challengeId, action: 'capacity', players_needed: capacity },
        });
        await loadMatches();
        flash('Đã cập nhật số chỗ đá vãng lai.');
      } catch (error) {
        flash(error.message, 'err');
        capacityButton.disabled = false;
      }
      return;
    }
    const managePlayers = e.target.closest('[data-manage-players]');
    if (managePlayers) {
      managePlayers.disabled = true;
      try {
        const action = managePlayers.dataset.managePlayers;
        await api('match-player-manage', {
          method: 'POST',
          body: { challenge_id: Number(managePlayers.dataset.id), action },
        });
        await loadMatches();
        flash(
          action === 'open' ? 'Đã mở nhận người đá vãng lai.' : 'Đã ngừng nhận người đá vãng lai.'
        );
      } catch (error) {
        flash(error.message, 'err');
        managePlayers.disabled = false;
      }
      return;
    }
    const playerDecision = e.target.closest('[data-player-decision]');
    if (playerDecision) {
      playerDecision.disabled = true;
      try {
        const action = playerDecision.dataset.playerDecision;
        await api('match-player-decision', {
          method: 'POST',
          body: { request_id: Number(playerDecision.dataset.id), action },
        });
        await loadMatches();
        flash(
          action === 'accept'
            ? 'Đã duyệt người đá vãng lai.'
            : action === 'remove'
              ? 'Đã xóa người chơi khỏi đội.'
              : 'Đã từ chối yêu cầu.'
        );
      } catch (error) {
        flash(error.message, 'err');
        playerDecision.disabled = false;
      }
      return;
    }
    const decision = e.target.closest('[data-match-decision]');
    const cancelMatch = e.target.closest('[data-cancel-match]');
    if (decision || cancelMatch) {
      const target = decision || cancelMatch;
      target.disabled = true;
      try {
        if (decision) {
          await api('match-decision', {
            method: 'POST',
            body: {
              request_id: Number(decision.dataset.id),
              action: decision.dataset.matchDecision,
            },
          });
          flash(
            decision.dataset.matchDecision === 'accept'
              ? 'Đã chấp nhận đội đối thủ.'
              : 'Đã từ chối lời thách đấu.'
          );
        } else {
          await api('match-cancel', {
            method: 'POST',
            body: { challenge_id: Number(cancelMatch.dataset.cancelMatch) },
          });
          flash('Đã đóng kèo.');
        }
        await loadMatches();
      } catch (error) {
        flash(error.message, 'err');
        target.disabled = false;
      }
    }
  });

  /* ========== Khởi động ========== */
  for (let hour = 6; hour < 22; hour++) {
    const option = document.createElement('option');
    option.value = String(hour);
    option.textContent = `${pad(hour)}–${pad(hour + 1)}`;
    $('#hourFilter').appendChild(option);
  }
  [
    'pitchSearch',
    'areaSearch',
    'minPriceFilter',
    'maxPriceFilter',
    'hourFilter',
    'typeFilter',
    'distanceFilter',
    'venueSort',
  ].forEach((id) => {
    $('#' + id).addEventListener(
      ['hourFilter', 'typeFilter', 'distanceFilter', 'venueSort'].includes(id) ? 'change' : 'input',
      () => {
        clearSelection();
        renderVenues();
      }
    );
  });
  function resetVenueFilters(rerender = true) {
    ['pitchSearch', 'areaSearch', 'minPriceFilter', 'maxPriceFilter', 'hourFilter', 'typeFilter'].forEach(
      (id) => {
        $('#' + id).value = '';
      }
    );
    $('#distanceFilter').value = '10';
    $('#venueSort').value = 'default';
    state.currentLocation = null;
    $('#locationStatus').textContent = 'Chưa bật lọc khoảng cách.';
    updateAdvancedFilterBadge();
    if (rerender) {
      clearSelection();
      renderVenues();
    }
  }
  $('#activeFilterChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-clear-filter]');
    if (!chip) return;
    const key = chip.dataset.clearFilter;
    if (key === 'location') {
      state.currentLocation = null;
      $('#distanceFilter').value = '10';
      $('#locationStatus').textContent = 'Chưa bật lọc khoảng cách.';
    } else if (key === 'venueSort') {
      $('#venueSort').value = 'default';
    } else if ($('#' + key)) {
      $('#' + key).value = '';
    }
    clearSelection();
    renderVenues();
  });
  $('#pitches').addEventListener('click', (e) => {
    if (e.target.closest('[data-jump-tomorrow]')) {
      const tmr = new Date();
      tmr.setDate(tmr.getDate() + 1);
      selectDate(ymd(tmr));
    }
  });
  $('#toggleAdvancedFilters')?.addEventListener('click', () => {
    const drawer = $('#advancedFilters');
    const btn = $('#toggleAdvancedFilters');
    if (!drawer || !btn) return;
    const opening = drawer.hidden;
    drawer.hidden = !opening;
    btn.setAttribute('aria-expanded', String(opening));
  });
  $('#clearVenueFilters')?.addEventListener('click', () => resetVenueFilters(true));
  $('#pitches').addEventListener('submit', async (e) => {
    const form = e.target.closest('.review-form');
    if (!form) return;
    e.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await api('review', {
        method: 'POST',
        body: {
          owner_id: Number(form.dataset.reviewOwner),
          rating: Number(form.elements.rating.value),
          comment: form.elements.comment.value,
        },
      });
      flash('Đã lưu đánh giá của bạn.');
      loadSlots();
      loadTopRated();
    } catch (error) {
      flash(error.message, 'err');
      button.disabled = false;
    }
  });
  renderDays();
  const maxBookingDate = new Date();
  maxBookingDate.setDate(maxBookingDate.getDate() + 13);
  $('#bookingDate').min = ymd(new Date());
  $('#bookingDate').max = ymd(maxBookingDate);
  loadTopRated();
  restoreMatchState(pendingLoginIntent?.matches);
  loadMatches();
  const pendingDate = pendingLoginIntent?.booking?.date;
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(pendingDate || '') && pendingDate >= $('#bookingDate').min && pendingDate <= $('#bookingDate').max ? pendingDate : ymd(new Date());
  selectDate(initialDate).then(restorePendingLoginIntent);
  const initialView =
    new URLSearchParams(location.search).get('show') || (pendingLoginIntent ? 'search' : 'home');
  showCustomerView(initialView, false);
  if (user?.role === 'customer' && initialView !== 'history') loadMine();
})().catch((error) => App.flash(error.message || 'Không thể tải trang đặt sân.', 'err'));
