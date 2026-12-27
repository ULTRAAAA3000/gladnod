/* Gladnod cookie check widget: a small form that opens the free scanner at gladnod.cc for the address typed.
   Usage: <script src="https://gladnod.cc/b/scan-widget.js" async></script> then <div data-gladnod-scan></div> where it should appear.
   Sends nothing until the visitor submits; sets no cookies; stores nothing. */
(function () {
  var hosts = document.querySelectorAll('[data-gladnod-scan]');
  for (var i = 0; i < hosts.length; i++) {
    var el = hosts[i];
    if (el.getAttribute('data-gladnod-ready')) continue;
    el.setAttribute('data-gladnod-ready', '1');
    var root = el.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = '.w{font:16px/1.4 system-ui,-apple-system,Segoe UI,Arial,sans-serif;border:2px solid #1D1A5C;border-radius:16px;padding:16px;background:#fff;color:#1D1A5C;max-width:440px}.t{font-weight:700;margin:0 0 4px}.s{margin:0 0 12px;font-size:14px;color:#5B5878}form{display:flex;gap:8px;flex-wrap:wrap}input{flex:1 1 180px;min-width:0;font:inherit;padding:10px 12px;border:2px solid #1D1A5C;border-radius:10px}button{font:inherit;font-weight:700;padding:10px 16px;border:0;border-radius:10px;background:#FFD23F;color:#1D1A5C;cursor:pointer}button:focus-visible,input:focus-visible{outline:3px solid #1D1A5C;outline-offset:2px}.b{display:block;margin-top:10px;font-size:12px;color:#5B5878}.b a{color:inherit}';
    var wrap = document.createElement('div'); wrap.className = 'w';
    wrap.innerHTML = '<p class="t">Which cookies does your site set?</p><p class="s">Free check of trackers and cookies. No sign-up.</p>' +
      '<form><input type="text" name="d" placeholder="example.com" aria-label="Website address" autocomplete="off" inputmode="url" required><button type="submit">Check</button></form>' +
      '<span class="b">Check by <a href="https://gladnod.cc/scanner" rel="noopener" target="_blank">Gladnod</a></span>';
    root.appendChild(style); root.appendChild(wrap);
    wrap.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = e.target.elements.d.value.trim().replace(/^https?:\/\//i, '').split(/[\/?#]/)[0].toLowerCase();
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(v)) { e.target.elements.d.setCustomValidity('Enter a website address like example.com'); e.target.elements.d.reportValidity(); e.target.elements.d.setCustomValidity(''); return; }
      window.open('https://gladnod.cc/scanner?domain=' + encodeURIComponent(v), '_blank', 'noopener');
    });
  }
})();
