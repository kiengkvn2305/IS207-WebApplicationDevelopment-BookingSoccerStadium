(async () => {
  const { $, api, flash } = App;
  await App.init();
  const show = (reg) => {
    $('#loginForm').hidden = reg;
    $('#registerForm').hidden = !reg;
    $('#title').textContent = reg ? 'Tạo tài khoản' : 'Đăng nhập';
    $('#flash').hidden = true;
  };
  $('#toRegister').onclick = (e) => {
    e.preventDefault();
    show(true);
  };
  $('#toLogin').onclick = (e) => {
    e.preventDefault();
    show(false);
  };
  $('#role').onchange = (e) => {
    $('#venueRow').hidden = e.target.value !== 'owner';
  };
  const data = (f) => Object.fromEntries(new FormData(f));

  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const submit = e.target.querySelector('button:not([type="button"])');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const r = await api('login', { method: 'POST', body: data(e.target) });
      const intent = App.peekLoginIntent();
      if (r.role && r.role !== 'customer') {
        App.consumeLoginIntent();
        location.href = r.redirect;
        return;
      }
      if (intent?.returnTo && !new URL(intent.returnTo, location.href).pathname.endsWith('/dat-san')) {
        App.consumeLoginIntent();
      }
      location.href = intent?.returnTo || r.redirect;
    } catch (err) {
      flash(err.message, 'err');
    } finally {
      submit.disabled = false;
    }
  };
  $('#registerForm').onsubmit = async (e) => {
    e.preventDefault();
    const submit = e.target.querySelector('button:not([type="button"])');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const r = await api('register', { method: 'POST', body: data(e.target) });
      e.target.reset();
      show(false);
      flash(r.message);
    } catch (err) {
      flash(err.message, 'err');
    } finally {
      submit.disabled = false;
    }
  };
})().catch((error) => App.flash(error.message || 'Không thể khởi tạo phiên đăng nhập.', 'err'));
