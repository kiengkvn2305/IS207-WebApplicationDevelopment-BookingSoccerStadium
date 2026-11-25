(() => {
  const { $, esc, api, flash } = App;
  let pitches = [], pending = null;
  function render() {
    const query = $('#managedPitchSearch').value.trim().toLocaleLowerCase('vi');
    $('#managedPitchRows').innerHTML = pitches.filter((p) =>
      [p.owner_name, p.owner_email, p.venue_name, p.name].join(' ').toLocaleLowerCase('vi').includes(query)
    ).map((p) => `<tr><td>${esc(p.owner_name)}<br><small>${esc(p.owner_email)}</small></td><td>${esc(p.venue_name)}</td>
      <td>${esc(p.name)}<br>${esc(p.type)}</td><td>${+p.admin_locked ? `<span class="tag cancelled">Admin đã khóa</span><p>${esc(p.admin_lock_reason)}</p>` : +p.active ? '<span class="tag paid">Đang mở</span>' : '<span class="tag pending">Chủ sân tạm ngừng</span>'}</td>
      <td><button class="btn ghost sm" data-admin-pitch="${+p.id}">${+p.admin_locked ? 'Gỡ khóa admin' : 'Khóa sân'}</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Không có sân phù hợp.</td></tr>';
  }
  async function load() { pitches = (await api('admin/pitches')).pitches; render(); }
  $('#managedPitchSearch').addEventListener('input', render);
  $('#managedPitchRows').addEventListener('click', (event) => {
    const button = event.target.closest('[data-admin-pitch]');
    if (!button) return;
    const p = pitches.find((row) => +row.id === +button.dataset.adminPitch);
    if (!p) return;
    pending = { id: +p.id, locked: !Number(p.admin_locked) };
    $('#adminPitchLockTitle').textContent = pending.locked ? 'Khóa sân' : 'Gỡ khóa sân';
    $('#adminPitchLockInfo').textContent = `${p.owner_name} · ${p.venue_name} · ${p.name}`;
    $('#adminPitchReasonLabel').hidden = !pending.locked;
    $('#adminPitchReason').required = pending.locked;
    $('#adminPitchReason').value = '';
    $('#adminPitchLockError').textContent = '';
    $('#adminPitchLockDlg').showModal();
  });
  $('#cancelAdminPitchLock').onclick = () => $('#adminPitchLockDlg').close();
  $('#adminPitchLockForm').onsubmit = async (event) => {
    event.preventDefault();
    if (!pending) return;
    const submit = event.target.querySelector('[type="submit"]'); submit.disabled = true;
    try {
      await api('admin/pitch-lock', { method: 'POST', body: { ...pending, reason: $('#adminPitchReason').value.trim() } });
      $('#adminPitchLockDlg').close();
      flash(pending.locked ? 'Đã khóa sân và gửi thông báo lý do.' : 'Đã gỡ khóa sân.');
      await load();
    } catch (error) { $('#adminPitchLockError').textContent = error.message; }
    finally { submit.disabled = false; }
  };
  document.addEventListener('sectionchange', (event) => {
    if (event.detail === '#managed-pitches') load().catch((error) => flash(error.message, 'err'));
  });
  // admin.js initializes the authenticated session and section navigation asynchronously.
  document.addEventListener('adminready', () => load().catch((error) => flash(error.message, 'err')));
})();
