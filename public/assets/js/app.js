// Tiện ích dùng chung cho mọi trang (View gọi API qua App.api)
const App = (() => {
  let csrf = '';
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const money = (n) => Number(n).toLocaleString('vi-VN') + 'đ';
  const pad = (h) => String(h).padStart(2, '0') + ':00';
  const dmy = (s) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? '').trim());
    return match ? `${match[3]}/${match[2]}/${match[1]}` : String(s ?? '');
  };
  const dmyTime = (s) => {
    const raw = String(s ?? '').trim();
    if (!raw) return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(raw);
    if (!match) return raw;
    return `${match[3]}/${match[2]}/${match[1]}${match[4] ? ` ${match[4]}` : ''}`;
  };
  const ICON_PATHS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    'arrow-up-right': '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    'star-filled': '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  };
  const icon = (name, size = 16) => {
    const body = ICON_PATHS[name];
    if (!body) return '';
    const extra = name === 'star-filled' ? ' star-filled' : name === 'star' ? ' star-empty' : '';
    return `<svg class="ui-icon${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  };
  const stars = (rating, max = 5) => {
    const filled = Math.max(0, Math.min(max, Math.round(Number(rating) || 0)));
    let out = '';
    for (let i = 0; i < max; i++) out += icon(i < filled ? 'star-filled' : 'star', 14);
    return `<span class="star-row" aria-label="${filled} trên ${max} sao">${out}</span>`;
  };
  const skeletonCards = (count = 3) =>
    `<div class="skeleton-grid" role="status" aria-label="Đang tải dữ liệu">${Array.from(
      { length: count },
      () =>
        '<div class="skeleton-card" aria-hidden="true"><div class="skeleton-media"></div><div class="skeleton-body"><div class="skeleton-line lg"></div><div class="skeleton-line md"></div><div class="skeleton-line sm"></div></div></div>'
    ).join('')}</div>`;
  const skeletonRows = (count = 3) =>
    `<div class="skeleton-list" role="status" aria-label="Đang tải dữ liệu">${Array.from(
      { length: count },
      () =>
        '<div class="skeleton-row" aria-hidden="true"><div class="skeleton-line md"></div><div class="skeleton-line lg"></div><div class="skeleton-line sm"></div></div>'
    ).join('')}</div>`;
  const LOGIN_INTENT_KEY = 'sannha-login-intent';

  function currentPath() {
    return location.pathname + location.search + location.hash;
  }

  function rememberLoginIntent(intent = {}) {
    try {
      sessionStorage.setItem(
        LOGIN_INTENT_KEY,
        JSON.stringify({
          ...intent,
          returnTo: intent.returnTo || currentPath(),
          createdAt: Date.now(),
        })
      );
    } catch (_) {}
  }

  function readLoginIntent(consume = false) {
    try {
      const raw = sessionStorage.getItem(LOGIN_INTENT_KEY);
      if (!raw) return null;
      const intent = JSON.parse(raw);
      if (!intent || Date.now() - Number(intent.createdAt) > 30 * 60 * 1000) {
        sessionStorage.removeItem(LOGIN_INTENT_KEY);
        return null;
      }
      if (consume) sessionStorage.removeItem(LOGIN_INTENT_KEY);
      return intent;
    } catch (_) {
      return null;
    }
  }

  function goToLogin(intent = {}) {
    rememberLoginIntent(intent);
    location.href = 'login';
  }

  async function api(path, { method = 'GET', body } = {}) {
    const formData = body instanceof FormData;
    const res = await fetch('api/' + path, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(formData ? {} : { 'Content-Type': 'application/json' }),
        'X-CSRF-Token': csrf,
      },
      body: body ? (formData ? body : JSON.stringify(body)) : undefined,
    });
    let d = {};
    try {
      d = await res.json();
    } catch (e) {}
    if (res.status === 401) {
      goToLogin();
      throw new Error('Cần đăng nhập');
    }
    if (!res.ok) {
      const error = new Error(d.error || 'Có lỗi xảy ra.');
      error.status = res.status;
      throw error;
    }
    return d;
  }
  function flash(msg, type = 'ok') {
    const el = $('#flash');
    if (!el) return alert(msg);
    el.className = 'flash ' + type;
    el.textContent = msg;
    el.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function setupProfile(user) {
    const form = $('#profileForm');
    if (!form || !user) return;
    const roles = { customer: 'Khách hàng', owner: 'Chủ sân', admin: 'Quản trị viên' };
    const resetPasswordFields = () => {
      ['profileCurrentPassword', 'profileNewPassword', 'profileConfirmPassword'].forEach((id) => {
        const input = document.getElementById(id);
        const toggle = document.querySelector(`[data-password-toggle="${id}"]`);
        input.type = 'password';
        toggle.textContent = 'Hiện';
        toggle.setAttribute('aria-label', 'Hiện mật khẩu');
        toggle.setAttribute('aria-pressed', 'false');
      });
    };
    $('#profileBtn').onclick = () => {
      $('#profileName').value = user.name || '';
      $('#profileEmail').value = user.email || '';
      $('#profilePhone').value = user.phone || '';
      form.elements.profile_version.value = user.profile_version || 1;
      $('#profileRole').value = roles[user.role] || 'Người dùng';
      resetPasswordFields();
      $('#profileCurrentPassword').value = '';
      $('#profileNewPassword').value = '';
      $('#profileConfirmPassword').value = '';
      $('#profileMessage').textContent = '';
      $('#profileMessage').className = 'profile-message';
      $('#accountDropdown').hidden = true;
      $('#accountBtn').setAttribute('aria-expanded', 'false');
      $('#profileDlg').showModal();
    };
    $('#profileClose').onclick = $('#profileCloseIcon').onclick = () => $('#profileDlg').close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const save = $('#profileSave');
      const message = $('#profileMessage');
      save.disabled = true;
      message.textContent = '';
      message.className = 'profile-message';
      try {
        const { user: updated } = await api('profile', {
          method: 'POST',
          body: {
            name: $('#profileName').value,
            email: $('#profileEmail').value,
            phone: $('#profilePhone').value,
            profile_version: Number(form.elements.profile_version.value),
            current_password: $('#profileCurrentPassword').value,
            new_password: $('#profileNewPassword').value,
            confirm_password: $('#profileConfirmPassword').value,
          },
        });
        Object.assign(user, updated);
        $('#whoami').textContent = updated.name;
        resetPasswordFields();
        $('#profileCurrentPassword').value = '';
        $('#profileNewPassword').value = '';
        $('#profileConfirmPassword').value = '';
        message.textContent = 'Thông tin cá nhân đã được cập nhật.';
        message.classList.add('success');
      } catch (error) {
        message.textContent = error.message;
        message.classList.add('error');
      } finally {
        save.disabled = false;
      }
    };
  }
  function setupAccountMenu() {
    const menu = $('#accountMenu');
    const btn = $('#accountBtn');
    const dropdown = $('#accountDropdown');
    if (!menu || !btn || !dropdown) return;
    btn.addEventListener('click', () => {
      const opening = dropdown.hidden;
      dropdown.hidden = !opening;
      btn.setAttribute('aria-expanded', String(opening));
    });
    document.addEventListener('click', (e) => {
      if (!menu.contains(e.target)) {
        dropdown.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const isLight = theme === 'light';
    document.querySelectorAll('.brand-tagline').forEach((el) => {
      el.textContent = isLight ? 'HALA MADRID · LOS BLANCOS' : 'UNITED BY FOOTBALL';
    });
    const heroEyebrow = $('#heroEyebrow');
    if (heroEyebrow) {
      heroEyebrow.textContent = isLight
        ? 'TINH THẦN HOÀNG GIA · HALA MADRID'
        : 'TINH THẦN UNITED · ĐAM MÊ KHÔNG GIỚI HẠN';
    }
  }

  let calPopover = null;
  let calInput = null;
  let calWrap = null;
  let calYear = 0;
  let calMonth = 0;

  function toYmd(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function closeCalendar(returnFocus = false) {
    if (!calPopover || calPopover.hidden) return;
    calPopover.hidden = true;
    const target = calInput;
    calInput = null;
    calWrap = null;
    if (returnFocus && target) target.focus();
  }

  function positionCalendar() {
    if (!calPopover || calPopover.hidden || !calWrap) return;
    const rect = calWrap.getBoundingClientRect();
    const popW = calPopover.offsetWidth || 292;
    const popH = calPopover.offsetHeight || 320;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top = spaceBelow >= popH || spaceBelow >= rect.top
      ? Math.min(window.innerHeight - popH - 12, rect.bottom + 6)
      : Math.max(12, rect.top - popH - 6);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - popW - 12));
    calPopover.style.top = `${Math.round(top)}px`;
    calPopover.style.left = `${Math.round(left)}px`;
  }

  function renderCalendar() {
    if (!calPopover || !calInput) return;
    const now = new Date();
    const todayStr = toYmd(now);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowStr = toYmd(tomorrow);
    const selectedStr = calInput.value || '';
    const minStr = calInput.min || '';
    const maxStr = calInput.max || '';
    const inBounds = (ymdStr) => (!minStr || ymdStr >= minStr) && (!maxStr || ymdStr <= maxStr);

    const first = new Date(calYear, calMonth, 1);
    const offset = (first.getDay() + 6) % 7; // T2 = 0 .. CN = 6
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

    let cells = '';
    for (let i = 0; i < offset; i++) cells += '<span class="cal-empty" aria-hidden="true"></span>';
    for (let d = 1; d <= daysInMonth; d++) {
      const ymdStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const disabled = !inBounds(ymdStr);
      const cls = [
        'cal-day',
        ymdStr === todayStr ? 'is-today' : '',
        ymdStr === selectedStr ? 'is-selected' : '',
      ].filter(Boolean).join(' ');
      cells += `<button type="button" class="${cls}" data-cal-date="${ymdStr}" ${disabled ? 'disabled' : ''} aria-pressed="${ymdStr === selectedStr}">${d}</button>`;
    }

    const canClear = !calInput.required && calInput.id !== 'bookingDate' && calInput.id !== 'scheduleDate';
    calPopover.innerHTML = `
      <div class="cal-head">
        <button type="button" class="cal-nav" data-cal-nav="-1" aria-label="Tháng trước">${icon('chevron-left', 16)}</button>
        <strong class="cal-title">Tháng ${calMonth + 1} / ${calYear}</strong>
        <button type="button" class="cal-nav" data-cal-nav="1" aria-label="Tháng sau">${icon('chevron-right', 16)}</button>
      </div>
      <div class="cal-weekdays" aria-hidden="true"><span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span></div>
      <div class="cal-grid">${cells}</div>
      <div class="cal-foot">
        <button type="button" class="cal-quick" data-cal-date="${todayStr}" ${inBounds(todayStr) ? '' : 'disabled'}>Hôm nay</button>
        <button type="button" class="cal-quick" data-cal-date="${tomorrowStr}" ${inBounds(tomorrowStr) ? '' : 'disabled'}>Ngày mai</button>
        ${canClear ? '<button type="button" class="cal-quick cal-clear" data-cal-clear="1">Xóa</button>' : ''}
      </div>`;
    positionCalendar();
  }

  function ensureCalendarPopover() {
    if (calPopover) return;
    calPopover = document.createElement('div');
    calPopover.className = 'cal-popover';
    calPopover.setAttribute('role', 'dialog');
    calPopover.setAttribute('aria-label', 'Chọn ngày');
    calPopover.hidden = true;
    document.body.appendChild(calPopover);

    calPopover.addEventListener('click', (e) => {
      e.stopPropagation();
      const nav = e.target.closest('[data-cal-nav]');
      if (nav) {
        calMonth += Number(nav.dataset.calNav);
        if (calMonth < 0) { calMonth = 11; calYear--; }
        if (calMonth > 11) { calMonth = 0; calYear++; }
        renderCalendar();
        return;
      }
      const pick = e.target.closest('[data-cal-date]');
      if (pick && !pick.disabled && calInput) {
        calInput.value = pick.dataset.calDate;
        calInput.dispatchEvent(new Event('change', { bubbles: true }));
        closeCalendar(true);
        return;
      }
      if (e.target.closest('[data-cal-clear]') && calInput) {
        calInput.value = '';
        calInput.dispatchEvent(new Event('change', { bubbles: true }));
        closeCalendar(true);
      }
    });

    document.addEventListener('click', (e) => {
      if (!calPopover || calPopover.hidden) return;
      if (
        calPopover.contains(e.target) ||
        (calWrap && calWrap.contains(e.target)) ||
        (calInput && calInput.closest('label')?.contains(e.target))
      ) {
        return;
      }
      closeCalendar(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && calPopover && !calPopover.hidden) closeCalendar(true);
    });
    window.addEventListener('resize', () => {
      if (calPopover && !calPopover.hidden) positionCalendar();
    });
    window.addEventListener('scroll', () => {
      if (calPopover && !calPopover.hidden) positionCalendar();
    }, { passive: true });
  }

  function openCalendar(input, wrap) {
    ensureCalendarPopover();
    if (calInput === input && !calPopover.hidden) {
      closeCalendar(false);
      return;
    }
    calInput = input;
    calWrap = wrap;
    const baseMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.value || '');
    const ref = baseMatch
      ? new Date(Number(baseMatch[1]), Number(baseMatch[2]) - 1, Number(baseMatch[3]))
      : new Date();
    calYear = ref.getFullYear();
    calMonth = ref.getMonth();
    calPopover.hidden = false;
    renderCalendar();
  }

  function initDateInputs() {
    const proto = HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    document.querySelectorAll('input[type="date"], input[type="datetime-local"]').forEach((input) => {
      if (input.dataset.dmyEnhanced) return;
      input.dataset.dmyEnhanced = '1';
      const isDateTime = input.type === 'datetime-local';
      const wrap = document.createElement('span');
      wrap.className = 'date-display-wrap' + (isDateTime ? '' : ' is-date-only');
      const display = document.createElement('span');
      display.className = 'date-display-text';
      display.setAttribute('aria-hidden', 'true');
      input.parentNode.insertBefore(wrap, input);
      wrap.append(input, display);
      if (!isDateTime) {
        const iconSpan = document.createElement('span');
        iconSpan.className = 'date-display-icon';
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.innerHTML = icon('calendar', 15);
        wrap.appendChild(iconSpan);
      }

      const sync = () => {
        const val = desc.get.call(input);
        if (!val) {
          display.textContent = isDateTime ? 'dd/mm/yyyy --:--' : 'dd/mm/yyyy';
          display.classList.add('is-empty');
        } else {
          display.textContent = isDateTime ? dmyTime(val) : dmy(val);
          display.classList.remove('is-empty');
        }
      };

      Object.defineProperty(input, 'value', {
        configurable: true,
        get() {
          return desc.get.call(this);
        },
        set(v) {
          desc.set.call(this, v);
          sync();
        },
      });

      input.addEventListener('input', sync);
      input.addEventListener('change', sync);
      if (isDateTime) {
        input.addEventListener('click', () => {
          try {
            if (typeof input.showPicker === 'function') input.showPicker();
          } catch (_) {}
        });
      } else {
        let handledByMouseDown = false;
        input.addEventListener('mousedown', (e) => {
          e.preventDefault();
          handledByMouseDown = true;
          window.addEventListener(
            'mouseup',
            () => setTimeout(() => { handledByMouseDown = false; }, 0),
            { once: true }
          );
          input.focus();
          openCalendar(input, wrap);
        });
        input.addEventListener('click', (e) => {
          e.preventDefault();
          if (handledByMouseDown) {
            handledByMouseDown = false;
            return;
          }
          input.focus();
          openCalendar(input, wrap);
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
            e.preventDefault();
            openCalendar(input, wrap);
          }
        });
      }
      input.form?.addEventListener('reset', () => setTimeout(sync, 0));
      sync();
    });
  }

  async function init() {
    initDateInputs();
    let theme = 'dark';
    try {
      theme = localStorage.getItem('sannha-theme') === 'light' ? 'light' : 'dark';
    } catch (_) {}
    applyTheme(theme);
    const themeButton = document.createElement('button');
    themeButton.type = 'button';
    themeButton.className = 'btn ghost light theme-toggle';
    const updateThemeButton = () => {
      themeButton.innerHTML =
        theme === 'dark'
          ? `${icon('sun', 16)}<span>Sáng · Real Madrid</span>`
          : `${icon('moon', 16)}<span>Tối · Man United</span>`;
      themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
      themeButton.setAttribute(
        'aria-label',
        theme === 'dark'
          ? 'Chuyển sang giao diện sáng Real Madrid'
          : 'Chuyển sang giao diện tối Manchester United'
      );
    };
    updateThemeButton();
    themeButton.onclick = () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('sannha-theme', theme);
      } catch (_) {}
      applyTheme(theme);
      updateThemeButton();
    };
    const controls = $('.who');
    if (controls) controls.prepend(themeButton);
    else {
      const dock = document.createElement('div');
      dock.className = 'theme-dock';
      dock.appendChild(themeButton);
      $('.top .wrap')?.appendChild(dock);
    }
    document.addEventListener('click', (e) => {
      const toggle = e.target.closest('[data-password-toggle]');
      if (!toggle) return;
      const input = document.getElementById(toggle.dataset.passwordToggle);
      if (!input || (input.type !== 'password' && input.type !== 'text')) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Ẩn' : 'Hiện';
      toggle.setAttribute('aria-label', `${show ? 'Ẩn' : 'Hiện'} mật khẩu`);
      toggle.setAttribute('aria-pressed', String(show));
    });
    const r = await api('me');
    csrf = r.csrf;
    if ($('#whoami') && r.user) $('#whoami').textContent = r.user.name;
    NotificationCenter.setup({ user: r.user, controls: $('.who'), api, esc });
    if ($('#logoutBtn')) {
      $('#logoutBtn').hidden = !r.user;
      if (r.user)
        $('#logoutBtn').onclick = async () => {
          await api('logout', { method: 'POST' });
          location.href = 'login';
        };
    }
    return r.user;
  }
  function setupSectionNav(selector) {
    const nav = $(selector);
    if (!nav) return;
    const items = [...nav.querySelectorAll('a[href^="#"]')].map((link) => {
      const target = document.getElementById(link.hash.slice(1));
      return { link, section: target?.closest('section') };
    }).filter((item) => item.section);
    function select(hash, updateUrl = true) {
      const active = items.find((item) => item.link.hash === hash) || items[0];
      if (!active) return;
      items.forEach(({ link, section }) => {
        section.hidden = section !== active.section;
        if (section === active.section) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
      if (updateUrl) history.replaceState(null, '', active.link.hash);
      document.dispatchEvent(new CustomEvent('sectionchange', { detail: active.link.hash }));
    }
    nav.addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (!items.some((item) => item.link === link)) return;
      event.preventDefault();
      select(link.hash);
    });
    window.addEventListener('hashchange', () => select(location.hash, false));
    select(location.hash, false);
  }
  return {
    $, esc, money, pad, dmy, dmyTime, icon, stars, skeletonCards, skeletonRows, api, flash, init, setupProfile, setupAccountMenu,
    rememberLoginIntent,
    peekLoginIntent: () => readLoginIntent(false),
    consumeLoginIntent: () => readLoginIntent(true),
    goToLogin,
    setupSectionNav,
  };
})();
