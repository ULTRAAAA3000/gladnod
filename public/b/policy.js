/*! Gladnod cookie policy embed · https://gladnod.cc/cookie-policy-embed
 *
 * Draws the site's cookie policy inside its own page:
 *   <div data-gn-policy="YOUR-KEY"><a href="https://gladnod.cc/policy/YOUR-KEY">Cookie policy</a></div>
 *   <script src="https://gladnod.cc/b/policy.js" async></script>
 *
 * Safe on any page: text goes in with textContent only (never innerHTML), links are https: or mailto: only,
 * no cookies are read or set, and styles come as a constructed stylesheet, which a Content-Security-Policy
 * without 'unsafe-inline' still allows. If anything fails, the link inside the element stays as it is.
 */
(function (w, d) {
  'use strict';
  if (w.__gladnodPolicy) return;
  w.__gladnodPolicy = true;

  var me = d.currentScript;
  var origin = 'https://gladnod.cc';
  try { if (me && me.src) origin = new URL(me.src).origin; } catch (e) { /* keep default */ }
  var nonce = me && (me.nonce || me.getAttribute('nonce'));
  var KEY = /^[A-Za-z0-9_-]{6,40}$/;
  var LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pl', 'cs', 'pt', 'sv', 'da', 'uk', 'ru'];

  var CSS = [
    '.gnp{--gnp-line:rgba(128,128,128,.32);--gnp-soft:rgba(128,128,128,.08);line-height:1.6;max-width:100%}',
    '.gnp :where(h2,h3){line-height:1.25;margin:1.6em 0 .5em}',
    '.gnp :where(p,ul){margin:0 0 1em}',
    '.gnp-links a{color:var(--gnp-link)}',
    '.gnp-meta{display:flex;flex-wrap:wrap;gap:.25em 1.25em;font-size:.9em;opacity:.8}',
    '.gnp-choice{border:1px solid var(--gnp-line);border-left:4px solid var(--gnp-accent,currentColor);border-radius:10px;padding:1em 1.25em;margin:1.5em 0;background:var(--gnp-soft)}',
    '.gnp-choice :where(h2,h3){margin-top:0}',
    '.gnp-btn{display:inline-block;font:inherit;font-weight:600;cursor:pointer;border:0;border-radius:999px;padding:.6em 1.2em;background:var(--gnp-accent,#1D1A5C);color:var(--gnp-on,#fff)}',
    '.gnp-btn:focus-visible{outline:3px solid var(--gnp-accent,#1D1A5C);outline-offset:3px}',
    '.gnp-pill{display:inline-block;font-size:.75em;font-weight:600;border:1px solid var(--gnp-line);border-radius:999px;padding:.1em .7em;margin-left:.6em;vertical-align:middle}',
    '.gnp-n{font-size:.8em;opacity:.7;margin-left:.4em}',
    '.gnp-dot{display:inline-block;width:.6em;height:.6em;border-radius:50%;margin-right:.5em;vertical-align:.08em;background:#8A8AA0}',
    '.gnp-c-necessary{background:#3D8B5A}.gnp-c-preferences{background:#3B6FD8}.gnp-c-analytics{background:#D9A20B}.gnp-c-marketing{background:#D2483F}',
    '.gnp-wrap{overflow-x:auto}',
    '.gnp table{width:100%;border-collapse:collapse;font-size:.92em;margin:0 0 1em}',
    '.gnp :where(th,td){text-align:left;vertical-align:top;padding:.5em .6em;border-bottom:1px solid var(--gnp-line)}',
    '.gnp th{font-weight:600}',
    '.gnp code{font-size:.92em;word-break:break-all}',
    '.gnp-svc{list-style:none;padding:0;display:grid;gap:.4em}',
    '.gnp-svc li{display:flex;flex-wrap:wrap;align-items:baseline;gap:.2em .75em}',
    '.gnp-svc small{opacity:.75}',
    '.gnp-by{font-size:.85em;opacity:.75;margin-top:2em}',
    '@media (max-width:640px){.gnp table,.gnp tbody,.gnp tr,.gnp td{display:block;width:100%}.gnp thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}',
    '.gnp tr{border:1px solid var(--gnp-line);border-radius:8px;padding:.25em .5em;margin:0 0 .75em}.gnp td{border:0;padding:.3em 0}',
    '.gnp td::before{content:attr(data-l);display:block;font-size:.75em;font-weight:600;opacity:.7}}',
    '@media print{.gnp-btn{display:none}}'
  ].join('\n');

  function addStyles() {
    if (d.getElementById('gladnod-policy-css') || addStyles.done) return;
    addStyles.done = true;
    try {
      var sheet = new CSSStyleSheet(); sheet.replaceSync(CSS);
      d.adoptedStyleSheets = d.adoptedStyleSheets.concat([sheet]);
    } catch (e) {
      var st = d.createElement('style');
      st.id = 'gladnod-policy-css';
      if (nonce) st.setAttribute('nonce', nonce);
      st.textContent = CSS;
      (d.head || d.documentElement).appendChild(st);
    }
  }

  function safeHref(v) {
    if (typeof v !== 'string') return null;
    if (/^mailto:[^\s<>"]+$/i.test(v)) return v;
    try { var u = new URL(v); return u.protocol === 'https:' ? u.href : null; } catch (e) { return null; }
  }
  function str(v) { return typeof v === 'string' ? v : v == null ? '' : String(v); }

  function el(tag, cls, text) {
    var n = d.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = str(text);
    return n;
  }
  /** A run of text: strings, { a, t } links and { time, t } dates. */
  function rich(tag, list, cls) {
    var n = el(tag, cls);
    (Array.isArray(list) ? list : [list]).forEach(function (p) {
      if (typeof p === 'string') n.appendChild(d.createTextNode(p));
      else if (p && typeof p === 'object' && p.a) {
        var href = safeHref(p.a);
        if (!href) { n.appendChild(d.createTextNode(str(p.t))); return; }
        var a = el('a', null, p.t); a.href = href;
        if (/^https:/.test(href) && new URL(href).host !== location.host) a.rel = 'noopener';
        n.appendChild(a);
      } else if (p && typeof p === 'object' && p.time) {
        var t = el('time', null, p.t); t.setAttribute('datetime', str(p.time)); n.appendChild(t);
      }
    });
    return n;
  }

  function openSettings() {
    if (w.Gladnod && typeof w.Gladnod.open === 'function') { w.Gladnod.open(); return; }
    // The banner opens its settings on this hash (also from a link on the hosted policy page).
    if (location.hash === '#gladnod-settings') history.replaceState(null, '', location.pathname + location.search);
    location.hash = 'gladnod-settings';
  }

  function render(box, p) {
    var hl = box.getAttribute('data-gn-heading') === '3' ? 3 : 2;
    var H = 'h' + hl, H2 = 'h' + (hl + 1);
    var root = el('div', 'gnp');
    root.setAttribute('lang', str(p.lang));
    if (p.colours) {
      root.style.setProperty('--gnp-accent', str(p.colours.accent));
      root.style.setProperty('--gnp-on', str(p.colours.on));
      root.style.setProperty('--gnp-link', str(p.colours.onWhite));
    }
    // Links keep the site's own colours unless the element asks for the banner colour.
    if (box.getAttribute('data-gn-links') === 'accent') root.className += ' gnp-links';

    root.appendChild(rich('p', p.lede, 'gnp-lede'));
    var meta = el('p', 'gnp-meta');
    meta.appendChild(rich('span', p.checked)); meta.appendChild(el('span', null, p.cookiesN));
    root.appendChild(meta);

    var c = p.choice || {};
    var choice = el('section', 'gnp-choice');
    choice.appendChild(el(H, null, c.h));
    choice.appendChild(el('p', null, c.p));
    if (c.btn) {
      var bp = el('p'); var b = el('button', 'gnp-btn', c.btn); b.type = 'button';
      b.addEventListener('click', openSettings); bp.appendChild(b); choice.appendChild(bp);
    } else if (c.noBanner) choice.appendChild(el('p', null, c.noBanner));
    var ul = el('ul');
    (c.items || []).forEach(function (t) { ul.appendChild(el('li', null, t)); });
    choice.appendChild(ul);
    root.appendChild(choice);

    root.appendChild(el(H, null, p.listH));
    var th = Array.isArray(p.th) ? p.th : [];
    if (!p.groups || !p.groups.length) root.appendChild(el('p', null, p.none));
    (p.groups || []).forEach(function (g) {
      var sec = el('section', 'gnp-group');
      var h = el(H2);
      h.appendChild(el('span', 'gnp-dot gnp-c-' + str(g.id).replace(/[^a-z]/g, '')));
      h.appendChild(d.createTextNode(str(g.name)));
      h.appendChild(el('span', 'gnp-n', (g.rows || []).length));
      if (g.state) h.appendChild(el('span', 'gnp-pill', g.state));
      sec.appendChild(h);
      sec.appendChild(el('p', null, g.desc));
      var wrap = el('div', 'gnp-wrap'), table = el('table'), thead = el('thead'), tr = el('tr'), tbody = el('tbody');
      th.forEach(function (t) { var x = el('th', null, t); x.scope = 'col'; tr.appendChild(x); });
      thead.appendChild(tr); table.appendChild(thead);
      (g.rows || []).forEach(function (r) {
        var row = el('tr');
        for (var i = 0; i < 4; i++) {
          var td = el('td'); td.setAttribute('data-l', str(th[i]));
          if (i === 0) td.appendChild(el('code', null, r[0])); else td.textContent = str(r[i]);
          row.appendChild(td);
        }
        tbody.appendChild(row);
      });
      table.appendChild(tbody); wrap.appendChild(table); sec.appendChild(wrap);
      root.appendChild(sec);
    });

    if (p.services && p.services.items && p.services.items.length) {
      root.appendChild(el(H, null, p.services.h));
      root.appendChild(el('p', null, p.services.p));
      var list = el('ul', 'gnp-svc');
      p.services.items.forEach(function (x) {
        var li = el('li');
        var name = el('b'); name.appendChild(el('span', 'gnp-dot gnp-c-' + str(x.cat).replace(/[^a-z]/g, ''))); name.appendChild(d.createTextNode(str(x.name)));
        li.appendChild(name); li.appendChild(el('small', null, x.catName));
        var href = safeHref(x.url);
        if (href) { var a = el('a', null, p.services.privacy); a.href = href; a.rel = 'noopener noreferrer'; li.appendChild(a); }
        list.appendChild(li);
      });
      root.appendChild(list);
    }

    (p.more || []).forEach(function (m) { root.appendChild(el(H, null, m.h)); root.appendChild(rich('p', m.p)); });
    if (p.by) root.appendChild(rich('p', p.by, 'gnp-by'));

    box.textContent = '';
    box.appendChild(root);
    try { box.dispatchEvent(new CustomEvent('gladnod:policy', { bubbles: true, detail: { lang: p.lang } })); } catch (e) { /* old browser */ }
  }

  function load(box) {
    if (box.__gnp) return;
    box.__gnp = true;
    var key = box.getAttribute('data-gn-policy') || box.getAttribute('data-gn-key') || '';
    if (!KEY.test(key)) return;
    var lang = (box.getAttribute('data-gn-lang') || d.documentElement.lang || '').slice(0, 2).toLowerCase();
    var url = origin + '/api/v1/policy/' + key + (LANGS.indexOf(lang) >= 0 ? '?lang=' + lang : '');
    if (!w.fetch) return;
    w.fetch(url, { credentials: 'omit', mode: 'cors' })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (p) { if (!p || p.v !== 1) throw new Error('format'); addStyles(); render(box, p); })
      .catch(function () { /* the link inside the element stays */ });
  }

  function start() {
    var boxes = d.querySelectorAll('[data-gn-policy],#gladnod-policy[data-gn-key]');
    for (var i = 0; i < boxes.length; i++) load(boxes[i]);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
  w.GladnodPolicy = { render: start };
})(window, document);
