(() => {
  let theme = 'dark';
  try {
    theme = localStorage.getItem('sannha-theme') === 'light' ? 'light' : 'dark';
  } catch (_) {}
  document.documentElement.dataset.theme = theme;
})();
