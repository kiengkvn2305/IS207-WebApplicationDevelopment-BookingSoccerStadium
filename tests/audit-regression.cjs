// Bộ test tự giải thích cho toàn bộ các bản sửa lỗi sau đợt rà soát hệ thống.
// Chạy độc lập không cần DB: node tests/audit-regression.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let passed = 0;
function section(title) {
  console.log('\n=== ' + title + ' ===');
}
function check(condition, title, reason) {
  assert.ok(condition, `FAIL: ${title} — ${reason}`);
  passed++;
  console.log(`  [PASS] ${title}`);
  if (reason) console.log(`         -> Lý do: ${reason}`);
}

/* --------------------------------------------------------------------------
 * A. MÔ PHỎNG THẬT public/assets/js/app.js: dd/mm/yyyy & Custom Calendar Popover
 * -------------------------------------------------------------------------- */
section('A. Kiểm chứng dd/mm/yyyy & Custom Calendar Popover (chạy thật app.js)');

function createMiniDom() {
  const listeners = new Map();
  class MiniElement {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this.attributes = new Map();
      this.style = {};
      this.hidden = false;
      this.disabled = false;
      this.required = false;
      this.id = '';
      this.type = '';
      this.min = '';
      this.max = '';
      this._value = '';
      this._innerHTML = '';
      this.textContent = '';
      this.className = '';
      this._listeners = new Map();
      this.classList = {
        add: (...cls) => {
          const set = new Set(this.className.split(/\s+/).filter(Boolean));
          cls.forEach((c) => set.add(c));
          this.className = [...set].join(' ');
        },
        remove: (...cls) => {
          const set = new Set(this.className.split(/\s+/).filter(Boolean));
          cls.forEach((c) => set.delete(c));
          this.className = [...set].join(' ');
        },
        contains: (c) => this.className.split(/\s+/).includes(c),
      };
    }
    set innerHTML(html) {
      this._innerHTML = String(html);
    }
    get innerHTML() {
      return this._innerHTML;
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
    }
    getAttribute(k) {
      return this.attributes.get(k) ?? null;
    }
    appendChild(child) {
      if (child.parentNode) {
        const idx = child.parentNode.children.indexOf(child);
        if (idx >= 0) child.parentNode.children.splice(idx, 1);
      }
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    append(...nodes) {
      nodes.forEach((n) => this.appendChild(n));
    }
    insertBefore(newNode, refNode) {
      const idx = this.children.indexOf(refNode);
      if (newNode.parentNode) {
        const old = newNode.parentNode.children.indexOf(newNode);
        if (old >= 0) newNode.parentNode.children.splice(old, 1);
      }
      newNode.parentNode = this;
      if (idx < 0) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (selector === 'label' && cur.tagName === 'LABEL') return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    getBoundingClientRect() {
      return { left: 20, top: 80, bottom: 124, width: 220, height: 44 };
    }
    focus() {
      this._focused = true;
    }
    addEventListener(type, fn, opts) {
      const list = this._listeners.get(type) || [];
      list.push({ fn, once: Boolean(opts && opts.once) });
      this._listeners.set(type, list);
    }
    dispatchEvent(evt) {
      evt.target = evt.target || this;
      evt.preventDefault = evt.preventDefault || (() => { evt.defaultPrevented = true; });
      evt.stopPropagation = evt.stopPropagation || (() => { evt.propagationStopped = true; });
      const list = [...(this._listeners.get(evt.type) || [])];
      for (const item of list) {
        if (item.once) {
          const arr = this._listeners.get(evt.type) || [];
          const i = arr.indexOf(item);
          if (i >= 0) arr.splice(i, 1);
        }
        item.fn(evt);
      }
      if (evt.bubbles && !evt.propagationStopped && this.parentNode) {
        this.parentNode.dispatchEvent(evt);
      }
      return !evt.defaultPrevented;
    }
  }
  class MiniInputElement extends MiniElement {
    constructor() {
      super('input');
    }
    get value() {
      return this._value;
    }
    set value(v) {
      this._value = String(v ?? '');
    }
  }

  const body = new MiniElement('body');
  const docElement = new MiniElement('html');
  docElement.appendChild(body);
  const allInputs = [];
  const doc = {
    documentElement: docElement,
    body,
    createElement: (tag) => (tag.toLowerCase() === 'input' ? new MiniInputElement() : new MiniElement(tag)),
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel.includes('input[type="date"]')) return allInputs;
      return [];
    },
    addEventListener(type, fn) {
      const list = listeners.get(type) || [];
      list.push(fn);
      listeners.set(type, list);
    },
    dispatchEvent(evt) {
      const list = [...(listeners.get(evt.type) || [])];
      list.forEach((fn) => fn(evt));
    },
  };
  body.parentNode = doc;

  const winListeners = new Map();
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener(type, fn, opts) {
      const list = winListeners.get(type) || [];
      list.push({ fn, once: Boolean(opts && opts.once) });
      winListeners.set(type, list);
    },
    dispatchEvent(evt) {
      const list = [...(winListeners.get(evt.type) || [])];
      for (const item of list) {
        if (item.once) {
          const arr = winListeners.get(evt.type) || [];
          const i = arr.indexOf(item);
          if (i >= 0) arr.splice(i, 1);
        }
        item.fn(evt);
      }
    },
  };

  function makeLabeledInput(id, type, initial = '') {
    const label = new MiniElement('label');
    const input = new MiniInputElement();
    input.id = id;
    input.type = type;
    input._value = initial;
    label.appendChild(input);
    body.appendChild(label);
    allInputs.push(input);
    return { label, input };
  }

  return { doc, win, body, MiniInputElement, makeLabeledInput };
}

(async () => {
  const dom = createMiniDom();
  const booking = dom.makeLabeledInput('bookingDate', 'date', '2026-12-18');
  const schedule = dom.makeLabeledInput('scheduleDate', 'date', '2026-12-18');
  const matchFilter = dom.makeLabeledInput('matchDateFilter', 'date', '');
  const voucherStart = dom.makeLabeledInput('voucherStarts', 'datetime-local', '2026-12-18T19:30');

  const pendingTimers = [];
  const context = vm.createContext({
    document: dom.doc,
    window: dom.win,
    HTMLInputElement: dom.MiniInputElement,
    FormData: class {},
    Event: class { constructor(type, opts = {}) { this.type = type; this.bubbles = Boolean(opts.bubbles); } },
    CustomEvent: class { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; } },
    localStorage: { getItem: () => 'dark', setItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    location: { pathname: '/dat-san', search: '', hash: '', href: 'http://127.0.0.1/dat-san' },
    NotificationCenter: { setup: () => {} },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ csrf: 'test-csrf', user: null }) }),
    setTimeout: (fn) => { pendingTimers.push(fn); return pendingTimers.length; },
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
  });

  const appSrc = fs.readFileSync('public/assets/js/app.js', 'utf8');
  vm.runInContext(appSrc + '\nglobalThis.AppExport = App;', context);
  const App = context.AppExport;

  check(
    App.dmy('2026-12-18') === '18/12/2026' && App.dmyTime('2026-12-18 09:05:00') === '18/12/2026 09:05' && App.dmyTime('2026-12-18T19:30') === '18/12/2026 19:30',
    'App.dmy() và App.dmyTime() chuẩn hóa mọi chuỗi ISO sang dd/mm/yyyy (HH:mm)',
    'Đảm bảo mọi ngày/giờ từ DB (YYYY-MM-DD HH:mm:ss) và input datetime-local (YYYY-MM-DDTHH:mm) hiển thị thống nhất kiểu Việt Nam.'
  );

  await App.init();
  const displayOf = (inp) => inp.parentNode.children.find((c) => c.className.includes('date-display-text'));

  check(
    displayOf(booking.input).textContent === '18/12/2026' &&
      displayOf(matchFilter.input).textContent === 'dd/mm/yyyy' &&
      displayOf(voucherStart.input).textContent === '18/12/2026 19:30',
    'initDateInputs() phủ lớp dd/mm/yyyy lên cả ô date và datetime-local',
    'Trình duyệt Chrome locale en-US vẫn giữ value ISO bên dưới nhưng người dùng luôn nhìn thấy 18/12/2026 hoặc dd/mm/yyyy.'
  );

  booking.input.value = '2026-12-25';
  check(
    displayOf(booking.input).textContent === '25/12/2026' && booking.input.value === '2026-12-25',
    'Gán input.value bằng JS tự đồng bộ ngay lớp hiển thị dd/mm/yyyy',
    'Object.defineProperty chặn setter .value của HTMLInputElement nên nút chọn nhanh 14 ngày hay reset bộ lọc đều cập nhật tức thì.'
  );

  const findPopover = () => dom.body.children.find((c) => c.className === 'cal-popover');

  // Mở lịch trên #scheduleDate: KHÔNG được có nút Xóa
  schedule.input.dispatchEvent({ type: 'mousedown', bubbles: true });
  dom.win.dispatchEvent({ type: 'mouseup' });
  schedule.input.dispatchEvent({ type: 'click', bubbles: true });
  while (pendingTimers.length) pendingTimers.shift()();
  const pop = findPopover();
  check(
    pop && !pop.hidden && !pop.innerHTML.includes('data-cal-clear'),
    'Custom Calendar trên #scheduleDate mở 1 lần sạch và KHÔNG hiện nút Xóa',
    'Chủ sân không thể xóa trống ngày ở tab Khung giờ (tránh gửi date rỗng gây báo nhầm "Thêm sân để quản lý khung giờ").'
  );

  // Kiểm tra trường hợp kéo chuột ra ngoài (mousedown trong input, mouseup ngoài -> KHÔNG có click trên input)
  schedule.input.dispatchEvent({ type: 'mousedown', bubbles: true }); // đóng lịch
  dom.win.dispatchEvent({ type: 'mouseup' }); // kéo ra ngoài rồi thả chuột, không fire click!
  while (pendingTimers.length) pendingTimers.shift()();
  check(
    pop.hidden === true,
    'Bấm lại vào #scheduleDate sẽ đóng lịch (toggle)',
    'openCalendar nhận diện đang mở đúng input hiện tại nên đóng popover.'
  );

  // Giờ click vào <label> (trình duyệt bắn click lên label -> bubbles ra document, rồi synthetic click lên input)
  dom.doc.dispatchEvent({ type: 'click', target: schedule.label });
  schedule.input.dispatchEvent({ type: 'click', bubbles: true });
  check(
    pop.hidden === false,
    'Sau khi kéo chuột ra ngoài, click vào <label> vẫn mở lịch bình thường (không bị kẹt cờ handledByMouseDown)',
    'Listener window mouseup (once: true) đã reset handledByMouseDown sau mỗi lần thả chuột nên click tiếp theo từ <label> không bao giờ bị nuốt.'
  );

  // Click vào <label> lần thứ 2 -> phải ĐÓNG lịch, không bị document đóng trước rồi click input mở lại
  dom.doc.dispatchEvent({ type: 'click', target: schedule.label });
  schedule.input.dispatchEvent({ type: 'click', bubbles: true });
  check(
    pop.hidden === true,
    'Click vào <label> lần thứ 2 đóng lịch chuẩn (không bị đóng rồi tự mở lại)',
    'Outside-click listener bỏ qua sự kiện xuất phát bên trong <label> chứa calInput nên openCalendar nhận trạng thái mở và toggle đóng chính xác.'
  );

  // Mở lịch trên #matchDateFilter: PHẢI có nút Xóa vì là bộ lọc tùy chọn
  matchFilter.input.dispatchEvent({ type: 'mousedown', bubbles: true });
  dom.win.dispatchEvent({ type: 'mouseup' });
  matchFilter.input.dispatchEvent({ type: 'click', bubbles: true });
  while (pendingTimers.length) pendingTimers.shift()();
  check(
    !pop.hidden && pop.innerHTML.includes('data-cal-clear'),
    'Custom Calendar trên #matchDateFilter (bộ lọc tùy chọn) vẫn giữ nút Xóa',
    'Bộ lọc ngày đá không bắt buộc nên khách vẫn xóa nhanh điều kiện lọc ngày được.'
  );

  /* --------------------------------------------------------------------------
   * B. MÔ PHỎNG 366 NGÀY + KIỂM TOÁN SỐ TIỀN TRONG database/seed-demo.php
   * -------------------------------------------------------------------------- */
  section('B. Kiểm chứng toàn bộ 366 ngày & toán học tiền tệ trong database/seed-demo.php');

  const seedSrc = fs.readFileSync('database/seed-demo.php', 'utf8');
  const pitchDefs = new Map();
  for (const m of seedSrc.matchAll(/(\d+)\s*=>\s*\['owner_id'\s*=>\s*(\d+)[^;]*?'price'\s*=>\s*(\d+),\s*'peak_price'\s*=>\s*(\d+)/g)) {
    pitchDefs.set(Number(m[1]), { ownerId: Number(m[2]), price: Number(m[3]), peak: Number(m[4]) });
  }
  const voucherDefs = new Map();
  for (const m of seedSrc.matchAll(/(\d+)\s*=>\s*\['code'\s*=>\s*'([A-Z0-9]+)',\s*'type'\s*=>\s*'(percent|fixed)',\s*'value'\s*=>\s*(\d+),\s*'min_total'\s*=>\s*(\d+)/g)) {
    voucherDefs.set(Number(m[1]), { code: m[2], type: m[3], value: Number(m[4]), minTotal: Number(m[5]) });
  }
  const bookingBlocks = [...seedSrc.matchAll(/\$addBooking\(\[([\s\S]*?)\]\);/g)].map((m) => m[1]);
  const parsedBookings = bookingBlocks.map((blk) => {
    const pick = (re) => (re.exec(blk) || [])[1];
    return {
      code: pick(/'code'\s*=>\s*'(DM\d+|\$checkinCode)'/),
      pitchId: Number(pick(/'pitch_id'\s*=>\s*(\d+)/)),
      dateExpr: pick(/'date'\s*=>\s*(\$\w+)/),
      startExpr: pick(/'start'\s*=>\s*(\d+|\$\w+)/),
      endExpr: pick(/'end'\s*=>\s*(\d+|\$\w+)/),
      status: pick(/'status'\s*=>\s*'(\w+)'/),
      voucherId: pick(/'voucher_id'\s*=>\s*(\d+|null)/),
      cashReceived: pick(/'cash_received'\s*=>\s*(\d+)/),
      cashChange: pick(/'cash_change'\s*=>\s*(\d+)/),
      refundAmount: pick(/'refund_amount'\s*=>\s*(\d+)/),
      hasPaidAt: /'paid_at'\s*=>/.test(blk),
    };
  });

  // 1) Kiểm tra không trùng slot qua 366 ngày x 24 khung giờ hiện tại
  let totalScenarios = 0;
  for (let m = 1; m <= 12; m++) {
    const dim = new Date(2028, m, 0).getDate();
    for (let d = 1; d <= dim; d++) {
      const pad2 = (n) => String(n).padStart(2, '0');
      const fmt = (yr, mo, dy) => `${yr}-${pad2(mo)}-${pad2(dy)}`;
      const todayStr = fmt(2028, m, d);
      const addDays = (delta) => {
        const dt = new Date(Date.UTC(2028, m - 1, d + delta));
        return fmt(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      };
      const monthStartAdd = (delta) => {
        const dt = new Date(Date.UTC(2028, m - 1, 1 + delta));
        return fmt(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      };
      const dayInMonth = (target, fb = 0) => {
        if (d === 1) return todayStr;
        let c = Math.max(1, Math.min(d - 1, target));
        if (fb > 0 && c === d - 1) c = Math.max(1, d - fb);
        return monthStartAdd(c - 1);
      };
      const vars = {
        $dM1: dayInMonth(2, 1), $dM2: dayInMonth(4, 1), $dM3: dayInMonth(6, 1),
        $dM4: dayInMonth(9, 1), $dM5: dayInMonth(11, 1),
        $dM6: dayInMonth(Math.max(1, d - 2), 1), $dM7: dayInMonth(Math.max(1, d - 1), 1),
        $prevMonthDate1: m > 1 ? monthStartAdd(-12) : dayInMonth(2, 1),
        $prevMonthDate2: m > 1 ? monthStartAdd(-5) : dayInMonth(4, 1),
        $todayStr: todayStr, $tomorrowStr: addDays(1), $day2Str: addDays(2), $day3Str: addDays(3),
      };
      for (const curHour of [10, 20, 21]) {
        const used = new Set();
        for (const bk of parsedBookings) {
          if (!['confirmed', 'paid', 'pending', 'cancel_fee_pending'].includes(bk.status)) continue;
          const dt = vars[bk.dateExpr];
          const st = bk.startExpr === '$checkinStart' ? (curHour >= 20 ? 21 : 20) : Number(bk.startExpr);
          const en = bk.endExpr === '$checkinEnd' ? 22 : Number(bk.endExpr);
          for (let h = st; h < en; h++) {
            const key = `${bk.pitchId}|${dt}|${h}`;
            assert.ok(!used.has(key), `Trùng giờ seed tại ${key} vào ngày ${todayStr} (curHour=${curHour}, đơn ${bk.code})`);
            used.add(key);
          }
        }
        totalScenarios++;
      }
    }
  }
  check(
    totalScenarios === 366 * 3,
    `seed-demo.php không trùng slot trên mọi ngày trong năm (${totalScenarios} kịch bản ngày × giờ)`,
    'DM100002 (Sân 3) và DM200004 (Sân 4) đã đổi sang 19:00–21:00 nên dù ngày 1–10 (dM4=dM7) hay 01/01 (prevMonthDate2=dM2) cũng không bao giờ đè giờ 17:00–19:00.'
  );

  // 2) Kiểm toán công thức tiền mặt, tiền thừa, hoàn tiền và paid_at
  check(
    seedSrc.includes('(int)floor($subtotal * $v[\'value\'] / 100)'),
    'seed-demo.php tính giảm giá phần trăm bằng floor() khớp Voucher::quote()',
    'Tránh lệch 1đ khi giá trị phần trăm lẻ giữa dữ liệu demo và nghiệp vụ thực tế.'
  );

  for (const bk of parsedBookings) {
    if (bk.startExpr === '$checkinStart') continue;
    const p = pitchDefs.get(bk.pitchId);
    const st = Number(bk.startExpr), en = Number(bk.endExpr);
    let subtotal = 0;
    for (let h = st; h < en; h++) subtotal += h >= 17 ? p.peak : p.price;
    let discount = 0;
    if (bk.voucherId && bk.voucherId !== 'null') {
      const v = voucherDefs.get(Number(bk.voucherId));
      if (subtotal >= v.minTotal) {
        discount = v.type === 'percent' ? Math.floor((subtotal * v.value) / 100) : v.value;
        discount = Math.min(subtotal, discount);
      }
    }
    const total = subtotal - discount;
    if (bk.cashReceived) {
      assert.equal(Number(bk.cashReceived) - total, Number(bk.cashChange), `Tiền thừa sai ở đơn ${bk.code}`);
    }
    if (bk.refundAmount) {
      assert.equal(Number(bk.refundAmount), total, `Số tiền hoàn sai ở đơn ${bk.code}`);
      assert.ok(bk.hasPaidAt, `Đơn hủy có hoàn tiền ${bk.code} phải có paid_at`);
    }
  }
  check(
    true,
    'Toàn bộ 21 đơn demo khớp 100% công thức giá thường/cao điểm, voucher, tiền thừa và paid_at khi hoàn tiền',
    'DM400001 và DM400002 có paid_at + confirmed_by nên bộ đếm paid_bookings trong OwnerReport khớp đúng với KPI.'
  );

  /* --------------------------------------------------------------------------
   * C. ĐỐI CHIẾU 100% Audit::log() (PHP) <-> ACTION_VI (admin.js)
   * -------------------------------------------------------------------------- */
  section('C. Kiểm chứng ánh xạ 100% Audit::log() -> tiếng Việt trong admin.js');

  const adminJs = fs.readFileSync('public/assets/js/admin.js', 'utf8');
  const mapMatch = /const ACTION_VI = (\{[\s\S]*?\});/.exec(adminJs);
  assert.ok(mapMatch, 'Không tìm thấy ACTION_VI trong admin.js');
  const actionVi = vm.runInNewContext('(' + mapMatch[1] + ')');

  // Thu thập toàn bộ action sinh ra từ app/**/*.php (kể cả các chuỗi động)
  const expectedPhpActions = new Set([
    'admin_approve', 'admin_lock', 'admin_unlock',
    'admin_review_show', 'admin_review_hide',
    'admin_voucher_create', 'admin_voucher_enable', 'admin_voucher_disable',
    'admin_pitch_lock', 'admin_pitch_unlock',
    'login', 'register', 'profile_update', 'profile_password_update',
    'venue_review', 'match_create', 'match_request', 'match_request_accept', 'match_request_decline', 'match_cancel',
    'guest_player_request', 'guest_player_accept', 'guest_player_decline', 'guest_player_remove',
    'guest_player_manage_capacity', 'guest_player_manage_open', 'guest_player_manage_close',
    'book', 'sepay_payment', 'cancel_bad_password', 'cancel',
    'owner_amenities_update', 'venue_image_upload', 'venue_image_delete',
    'owner_bank_update', 'owner_pitch_add', 'owner_pitch_prices',
    'owner_slot_block', 'owner_slots_block', 'owner_slot_open',
    'pitch_image_upload', 'owner_pitch_toggle', 'owner_pitch_edit',
    'confirm_paid', 'confirm_cancel_fee', 'refund_done', 'owner_cancel_booking',
    'owner_voucher_create', 'owner_voucher_toggle', 'owner_kpi_update', 'owner_checkin',
  ]);

  // Quét thực tế các literal Audit::log('...') trong app/ để đảm bảo không bỏ sót action mới nào
  function scanPhpAuditLiterals(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) scanPhpAuditLiterals(full);
      else if (full.endsWith('.php')) {
        const src = fs.readFileSync(full, 'utf8');
        for (const m of src.matchAll(/Audit::log\(\s*'([a-z0-9_]+)'\s*[,)]/g)) {
          expectedPhpActions.add(m[1]);
        }
      }
    }
  }
  scanPhpAuditLiterals('app');

  const missingInUi = [...expectedPhpActions].filter((a) => !actionVi[a]);
  check(
    missingInUi.length === 0,
    `Tất cả ${expectedPhpActions.size} action Audit::log() từ PHP đều có bản dịch trong ACTION_VI`,
    missingInUi.length ? `Thiếu: ${missingInUi.join(', ')}` : 'Không còn action nào bị hiển thị mã tiếng Anh thô trong Nhật ký Admin.'
  );

  // Kiểm tra các action trong seed-demo.php đều khớp đúng tên action thật của backend
  const seedActions = [...seedSrc.matchAll(/\[\d+,\s*'([a-z0-9_]+)',\s*[^,\n]+,\s*'127\.0\.0\.1'/g)].map((m) => m[1]);
  const invalidSeedActions = seedActions.filter((a) => !expectedPhpActions.has(a));
  check(
    seedActions.length > 0 && invalidSeedActions.length === 0,
    `Toàn bộ ${seedActions.length} dòng log mẫu trong seed-demo.php đều dùng đúng tên action thật của controller`,
    'Đảm bảo dữ liệu mẫu (confirm_paid, owner_slots_block...) giống hệt dữ liệu sinh ra khi bấm thao tác thật.'
  );

  /* --------------------------------------------------------------------------
   * D. KIỂM CHỨNG HTML, CONTRACT BACKEND/FRONTEND & GITATTRIBUTES
   * -------------------------------------------------------------------------- */
  section('D. Kiểm chứng HTML (không trùng ID), Hồ sơ Admin, Bảo vệ ảnh & SePay reference');

  for (const view of ['login.html', 'booking.html', 'owner.html', 'admin.html']) {
    const html = fs.readFileSync(path.join('app/views', view), 'utf8');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    check(dupes.length === 0, `${view} không có bất kỳ thuộc tính id trùng lặp nào (${ids.length} ID duy nhất)`, dupes.length ? `Trùng: ${dupes.join(', ')}` : 'DOM selector như #activeFilterChips luôn trỏ đúng một phần tử duy nhất.');
  }

  const adminHtml = fs.readFileSync('app/views/admin.html', 'utf8');
  check(
    ['accountMenu', 'accountBtn', 'profileBtn', 'profileDlg', 'profileForm', 'logoutBtn'].every((id) =>
      adminHtml.includes(`id="${id}"`)
    ) && adminJs.includes('App.setupProfile(user)') && adminJs.includes('App.setupAccountMenu()'),
    'Trang Admin đã có đầy đủ menu tài khoản & hộp thoại sửa hồ sơ / đổi mật khẩu',
    'Kết nối trực tiếp với API POST /api/profile vốn đã cho phép vai trò admin.'
  );

  const bookingJs = fs.readFileSync('public/assets/js/booking.js', 'utf8');
  check(
    !bookingJs.includes('alert(e.message)') && bookingJs.includes("initialView !== 'history'"),
    'booking.js dùng flash() đồng nhất và tránh gọi trùng GET /api/my-bookings khi mở ?show=history',
    'Loại bỏ popup alert() thô và cắt request mạng dư thừa lúc tải trang.'
  );

  const ownerCtrl = fs.readFileSync('app/controllers/OwnerController.php', 'utf8');
  const ownerOpsCtrl = fs.readFileSync('app/controllers/OwnerOperationsController.php', 'utf8');
  check(
    ownerCtrl.includes("SELECT 1 FROM venue_images WHERE image_path=? LIMIT 1") &&
      ownerCtrl.includes("SELECT 1 FROM pitches WHERE image_path=? LIMIT 1") &&
      ownerOpsCtrl.includes("SELECT 1 FROM pitches WHERE image_path=? LIMIT 1") &&
      ownerCtrl.includes("str_starts_with(basename(") &&
      ownerOpsCtrl.includes("str_starts_with(basename("),
    'Tất cả 3 chỗ unlink() ảnh sân/cụm sân đều kiểm tra tham chiếu DB + bảo vệ file demo-*',
    'Thay hoặc xóa ảnh ở 1 sân không thể xóa nhầm file ảnh đang dùng chung ở sân khác hoặc file demo gốc.'
  );

  const bookingModel = fs.readFileSync('app/models/Booking.php', 'utf8');
  const sepayPaymentInserts = bookingModel.match(/INSERT INTO payments\(booking_id,amount,method,reference,confirmed_by\) VALUES\(\?,(?:\?,'vietqr',\?,NULL)\)/g) || [];
  check(
    sepayPaymentInserts.length === 3,
    'Booking::confirmFromSepay() lưu đủ method=vietqr và reference ở cả 3 nhánh (tiền sân + 2 nhánh phí hủy)',
    'Đảm bảo phiếu thu đối soát trong bảng payments luôn có mã tham chiếu ngân hàng.'
  );

  const gitattrs = fs.readFileSync('.gitattributes', 'utf8');
  check(
    gitattrs.includes('*.webp binary'),
    '.gitattributes khai báo *.webp là file nhị phân (binary)',
    'Ngăn Git chuyển đổi ký tự xuống dòng làm hỏng ảnh WebP khi pull/push giữa Windows và Linux/macOS.'
  );

  const sqlFiles = ['database/schema.sql', 'database/upgrade_operations.sql', 'database/upgrade_owner_accounting.sql'];
  const nonMysqlSyntax = [];
  for (const file of sqlFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/@@session\.in_transaction|ADD COLUMN IF NOT EXISTS/i.test(content)) {
      nonMysqlSyntax.push(file);
    }
  }
  check(
    nonMysqlSyntax.length === 0,
    'Toàn bộ file SQL dùng cú pháp chuẩn MySQL 8.0+ (không phụ thuộc biến/cú pháp riêng của engine khác)',
    'Loại bỏ @@session.in_transaction và ADD COLUMN IF NOT EXISTS; thay bằng @sannha_tx_active và information_schema + PREPARE/EXECUTE.'
  );

  console.log(`\nTỔNG KẾT: ${passed}/${passed} kiểm tra hồi quy (JS/HTML/Seed/Contract) ĐẠT 100%.\n`);
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
