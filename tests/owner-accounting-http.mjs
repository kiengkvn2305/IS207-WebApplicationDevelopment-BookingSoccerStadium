// Only the isolated test server. Does not change prices, targets, or real payments.
const base = 'http://127.0.0.1:8089/';
let checks = 0;
function check(ok, message) {
  if (!ok) throw new Error('FAIL: ' + message);
  checks++;
  console.log('PASS: ' + message);
}
function client() {
  let cookie = '', csrf = '';
  async function request(path, body) {
    const response = await fetch(base + path, {method: body ? 'POST' : 'GET', redirect: 'manual',
      headers: {'Content-Type':'application/json', 'X-CSRF-Token':csrf, Cookie:cookie},
      body: body ? JSON.stringify(body) : undefined});
    const cookies = response.headers.getSetCookie();
    if (cookies.length) cookie = cookies.map((value) => value.split(';')[0]).join('; ');
    const bytes = Buffer.from(await response.arrayBuffer());
    let data;
    try { data = JSON.parse(bytes.toString()); } catch {}
    if (data?.csrf) csrf = data.csrf;
    return {response, data, bytes};
  }
  async function login(email, password) {
    await request('api/me');
    const result = await request('api/login', {email, password});
    check(result.response.status === 200, email + ' authenticates');
    await request('api/me');
  }
  return {request, login};
}
const anonymous = client();
check((await anonymous.request('api/owner/export')).response.status === 401, 'Excel cannot be downloaded anonymously');
const owner = client();
await owner.login('chusan@sannha.vn', 'Demo@12345');
const yearly = await owner.request('api/owner/reports?year=2026&month=0');
check(yearly.response.status === 200 && yearly.data.series.length === 12, 'owner report API provides 12-month chart');
const fakeOwner = await owner.request('api/owner/reports?year=2026&month=0&owner_id=999999');
check(JSON.stringify(fakeOwner.data) === JSON.stringify(yearly.data), 'query owner_id cannot change report scope');
check((await owner.request('api/owner/reports?year=2026&month=13')).response.status === 422, 'invalid report month rejected');
check((await owner.request('api/owner/kpi', {year:2026, month:1, revenue_target:-1, bookings_target:0})).response.status === 422, 'negative KPI target rejected');
check((await owner.request('api/owner/confirm-paid', {id:999999, method:'cash', cash_received:-1})).response.status === 422, 'negative cash tender rejected');
check((await owner.request('api/owner/payment-info?id=999999')).response.status === 404, 'unknown or foreign order has no payment QR');
const file = await owner.request('api/owner/export?year=2026&month=0');
check(file.response.status === 200 && file.response.headers.get('content-type').includes('spreadsheetml'), 'export serves XLSX MIME type');
check(file.response.headers.get('content-disposition').includes('.xlsx') && file.bytes.readUInt32LE(0) === 0x04034b50, 'download is an actual XLSX ZIP, not renamed CSV or HTML');
const text = file.bytes.toString('utf8');
check(text.includes('xl/worksheets/sheet5.xml') && text.includes('Phieu thu') && text.includes('Tong quan KPI'), 'workbook includes all five accounting sheets');
const admin = client();
await admin.login('admin@sannha.vn', 'Admin@12345');
const dashboard = (await admin.request('api/admin/overview')).data;
check(!('revenue' in dashboard.stats), 'admin overview omits revenue aggregation');
check(dashboard.bookings.every((row) => !['total','subtotal','discount','voucher_code','amount'].some((key) => key in row)), 'admin booking records contain no financial amounts');
check(dashboard.logs.every((row) => row.action.startsWith('admin_') || row.detail === ''), 'owner financial audit details are not exposed');
for (const path of ['api/owner/reports', 'api/owner/export', 'api/owner/payment-info?id=1']) {
  check((await admin.request(path)).response.status === 403, 'admin cannot access private ' + path);
}
const customer = client();
await customer.login('khach@sannha.vn', 'Demo@12345');
check((await customer.request('api/owner/export')).response.status === 403, 'customer cannot export owner finances');
console.log(`${checks} owner accounting HTTP checks passed.`);
