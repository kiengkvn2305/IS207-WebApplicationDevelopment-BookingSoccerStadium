// Keep customer pages in sync across devices without requiring a push server.
const BookingCheckinSync = (() => {
  function start({ bookings, fetchUpdates, onCheckin }) {
    let previous = new Map(bookings.map((b) => [Number(b.id), b.checked_in_at || null]));
    let timer, running = false, stopped = false, suspended = false, delay = 1000;
    function schedule(wait = delay) {
      clearTimeout(timer);
      if (!stopped && !suspended && !document.hidden) timer = setTimeout(poll, wait);
    }
    async function poll() {
      if (stopped || suspended || document.hidden || running) return;
      running = true;
      try {
        const data = await fetchUpdates();
        if (stopped || suspended || document.hidden) return;
        if (data.bookings.some((b) => b.checked_in_at && previous.get(Number(b.id)) !== b.checked_in_at)) {
          stop();
          onCheckin();
          return;
        }
        previous = new Map(data.bookings.map((b) => [Number(b.id), b.checked_in_at || null]));
        delay = 1000;
      } catch (_) {
        // Keep the page usable while offline; retry without overlapping requests.
        delay = Math.min(delay * 2, 15000);
      } finally {
        running = false;
        schedule();
      }
    }
    function visibility() { schedule(0); }
    function hide() { suspended = true; clearTimeout(timer); }
    function show() { suspended = false; schedule(0); }
    function stop() {
      stopped = true; clearTimeout(timer);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
    }
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    schedule();
    return stop;
  }
  return { start };
})();
