const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync('public/assets/js/booking-checkin-sync.js', 'utf8');
let checks = 0;
function check(value, message) { assert.ok(value, message); checks++; }
function harness(initial = [{ id: 1, checked_in_at: null }]) {
  const docEvents = new Map(), winEvents = new Map(), timers = new Map();
  const document = { hidden: false, addEventListener: (k,v) => docEvents.set(k,v), removeEventListener: (k) => docEvents.delete(k) };
  const window = { addEventListener: (k,v) => winEvents.set(k,v), removeEventListener: (k) => winEvents.delete(k) };
  let next = 0, requests = 0, reloads = 0, response = initial, failure = false;
  const context = vm.createContext({ document, window, Map,
    setTimeout: (fn, wait) => { timers.set(++next, {fn,wait}); return next; }, clearTimeout: (id) => timers.delete(id) });
  vm.runInContext(source + '\nglobalThis.startSync = BookingCheckinSync.start;', context);
  const stop = context.startSync({ bookings: initial,
    fetchUpdates: async () => { requests++; if (failure) throw new Error('offline'); return {bookings:response}; },
    onCheckin: () => reloads++ });
  return { document, timers, docEvents, winEvents, stop,
    setResponse: (value) => { response = value; }, fail: (value) => { failure = value; },
    get requests() { return requests; }, get reloads() { return reloads; },
    async tick() { const entry = timers.entries().next().value; assert.ok(entry, 'expected pending poll'); timers.delete(entry[0]); await entry[1].fn(); },
    event: (name) => (docEvents.get(name) || winEvents.get(name))?.() };
}
(async () => {
  const h = harness();
  check([...h.timers.values()][0].wait === 1000, 'checks for updates every second');
  await h.tick(); check(h.reloads === 0 && h.requests === 1, 'unchanged booking does not reload');
  h.setResponse([{id:'1',checked_in_at:'2026-11-13 18:00:00'}]); await h.tick();
  check(h.reloads === 1 && h.timers.size === 0, 'new check-in reloads once and stops polling');
  check(h.docEvents.size === 0 && h.winEvents.size === 0, 'listeners removed after reload');
  const old = harness([{id:1,checked_in_at:'2026-11-13 17:00:00'}]);
  await old.tick(); check(old.reloads === 0, 'already checked-in booking does not cause reload loop'); old.stop();
  const hidden = harness(); hidden.document.hidden = true; hidden.event('visibilitychange');
  check(hidden.timers.size === 0 && hidden.requests === 0, 'hidden tab stops requesting updates');
  hidden.setResponse([{id:1,checked_in_at:'2026-11-13 18:00:00'}]);
  hidden.document.hidden = false; hidden.event('visibilitychange');
  check([...hidden.timers.values()][0].wait === 0, 'returning to tab checks immediately'); await hidden.tick();
  check(hidden.reloads === 1, 'returning tab detects check-in missed in background');
  const offline = harness(); offline.fail(true); await offline.tick();
  check(offline.reloads === 0 && [...offline.timers.values()][0].wait === 2000, 'network failure backs off without reloading');
  offline.fail(false); await offline.tick();
  check([...offline.timers.values()][0].wait === 1000, 'successful retry restores normal interval');
  offline.event('pagehide'); check(offline.timers.size === 0, 'leaving page cancels timer');
  offline.event('pageshow'); check([...offline.timers.values()][0].wait === 0, 'browser back-forward cache resumes updates');
  offline.stop(); check(offline.timers.size === 0, 'explicit cleanup cancels polling');
  console.log(`${checks} customer check-in sync checks passed.`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
