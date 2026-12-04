// Runs before first paint so the window never flashes the wrong theme.
(function () {
  try {
    var theme = 'system';
    var prefs = JSON.parse(localStorage.getItem('mdot.prefs') || 'null');
    if (prefs && (prefs.theme === 'dark' || prefs.theme === 'light')) theme = prefs.theme;
    if (theme === 'system') theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
  } catch (e) {
    /* storage unavailable: the stylesheet's dark default applies */
  }
})();
