/* Setzt die Farbwelt vor dem ersten Bild. Extern, damit die CSP ohne Inline-Skript auskommt. */
(function () {
  try {
    if (localStorage.getItem('einrichtungsfuchs_farbwelt_v1') === 'night') {
      document.documentElement.dataset.theme = 'night';
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', '#0b0a1a');
    }
  } catch (_e) { /* Pastell-Tag bleibt */ }
})();
