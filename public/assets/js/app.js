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

  function initDateInputs() {
    const proto = HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    document.querySelectorAll('input[type="date"], input[type="datetime-local"]').forEach((input) => {
      if (input.dataset.dmyEnhanced) return;
      input.dataset.dmyEnhanced = '1';
      const isDateTime = input.type === 'datetime-local';
      const wrap = document.createElement('span');
      wrap.className = 'date-display-wrap';
      const display = document.createElement('span');
      display.className = 'date-display-text';
      display.setAttribute('aria-hidden', 'true');
      input.parentNode.insertBefore(wrap, input);
      wrap.append(input, display);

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
      input.addEventListener('click', () => {
        try {
          if (typeof input.showPicker === 'function') input.showPicker();
        } catch (_) {}
      });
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
      themeButton.textContent = theme === 'dark' ? '☀ Sáng · Real Madrid' : '☾ Tối · Man United';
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
    $, esc, money, pad, dmy, dmyTime, api, flash, init, setupProfile, setupAccountMenu,
    rememberLoginIntent,
    peekLoginIntent: () => readLoginIntent(false),
    consumeLoginIntent: () => readLoginIntent(true),
    goToLogin,
    setupSectionNav,
  };
})();
