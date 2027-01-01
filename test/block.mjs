// Tracker hold-back in the banner script (cfg.block), in a real Chromium, with the real public/b/core.js
// and the real hold list from src/lib/vendors.ts. No server needed: every address is answered by a stub.
// Checks the three things that matter: held trackers never run before consent, they run once after it,
// and nothing else on the page changes (scripts of other services, DOM, errors).
// Run: npm run test:block
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = fs.readFileSync(path.join(ROOT, 'public/b/core.js'), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-block-'));
execFileSync('npx', ['esbuild', path.join(ROOT, 'src/lib/vendors.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${tmp}/vendors.mjs`, '--log-level=error'], { cwd: ROOT });
const { HOLD_LIST, IMG_HOLD_LIST } = await import(pathToFileURL(`${tmp}/vendors.mjs`).href);

const HELD = {
  meta: 'https://connect.facebook.net/en_US/fbevents.js',
  hotjar: 'https://static.hotjar.com/c/hotjar-123.js?sv=6',
  clarity: 'https://www.clarity.ms/tag/abc',
  bing: 'https://bat.bing.com/bat.js',
  linkedin: 'https://snap.licdn.com/li.lms-analytics/insight.min.js',
  tiktok: 'https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=X',
  pinterest: 'https://s.pinimg.com/ct/core.js',
  x: 'https://static.ads-twitter.com/uwt.js',
};
const OTHER = {
  'fb-sdk': 'https://connect.facebook.net/en_US/sdk.js',
  gtm: 'https://www.googletagmanager.com/gtm.js?id=GTM-X',
  gtag: 'https://www.googletagmanager.com/gtag/js?id=G-X',
  jquery: 'https://cdn.jsdelivr.net/npm/jquery@3/dist/jquery.min.js',
  yt: 'https://www.youtube.com/iframe_api',
  recaptcha: 'https://www.google.com/recaptcha/api.js',
  chat: 'https://widget.intercom.io/widget/abc',
  stripe: 'https://js.stripe.com/v3/',
  app: 'https://t.test/assets/app.js',
  lookalike: 'https://t.test/js/connect.facebook.net.fbevents.js',
  otherhost: 'https://evil.example/connect.facebook.net/en_US/fbevents.js',
};
const BY_URL = {};
for (const [id, u] of Object.entries({ ...HELD, ...OTHER })) BY_URL[u.split('?')[0]] = id;
const HELD_IDS = Object.keys(HELD), OTHER_IDS = Object.keys(OTHER);

const FB_STUB = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','${HELD.meta}');fbq('init','1');fbq('track','PageView');`;
const HJ_STUB = `(function(h,o,t,j,a,r){h.hj=h.hj||function(){(h.hj.q=h.hj.q||[]).push(arguments)};h._hjSettings={hjid:123,hjsv:6};a=o.getElementsByTagName('head')[0];r=o.createElement('script');r.async=1;r.src=t+h._hjSettings.hjid+j+h._hjSettings.hjsv;a.appendChild(r);})(window,document,'https://static.hotjar.com/c/hotjar-','.js?sv=');`;
const dyn = (url, how = 'prop', append = 'document.head.appendChild(s)') => `var s=document.createElement('script');${how === 'attr' ? `s.setAttribute('src','${url}')` : how === 'type-after' ? `s.src='${url}';s.type='text/javascript'` : how === 'type-before' ? `s.type='text/javascript';s.src='${url}'` : `s.src='${url}'`};${append};`;
const pad = (n) => `<!-- ${'x'.repeat(n)} -->`;

const baseCfg = () => ({
  mode: 'optin', layout: 'box', position: 'left', theme: 'light', accent: '#1D1A5C', radius: 16, lang: 'en', texts: {},
  categories: { preferences: true, analytics: true, marketing: true }, policyUrl: '', gcm: false, gpc: true, block: true, reopen: true, icon: true, expiryDays: 182,
  key: 'testkey', dom: 't.test', home: 'https://t.test', api: 'https://t.test/api/v1/consent', sapi: 'https://t.test/api/v1/c.js', rev: 1, hash: 'h', badge: false, cookies: [], bl: HOLD_LIST, bi: IMG_HOLD_LIST,
});

const browser = await chromium.launch();
let failures = 0, step = 0;
const ok = (msg) => console.log(`  ✓ ${++step}. ${msg}`);
const fail = (msg, detail) => { failures++; console.log(`  ✗ ${++step}. ${msg}${detail ? ` — ${detail}` : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const check = (cond, msg, detail) => (cond ? ok(msg) : fail(msg, detail));
const sorted = (a) => [...a].sort();

async function visit(o = {}) {
  const cfg = { ...baseCfg(), ...(o.cfg || {}) };
  const ctx = await browser.newContext();
  if (o.cookie) await ctx.addCookies([{ name: 'gn_consent', value: encodeURIComponent(JSON.stringify(o.cookie)), url: 'https://t.test/' }]);
  await ctx.addInitScript(`window.__ran=[];${o.init || ''}`);
  const page = await ctx.newPage();
  const errors = [], warns = [], reqs = [];
  page.on('request', (r) => reqs.push(r.url()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warns.push(m.text()); });
  const nonce = o.nonce ? ` nonce="${o.nonce}"` : '';
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>t</title>${o.noCore ? '' : `<script${nonce}${o.coreAttr || ''} src="https://t.test/s/testkey.js"></script>`}${o.head || ''}</head><body>${o.body || '<h1>Shop</h1><p id="p">Hello</p>'}</body></html>`;
  await page.route('**/*', (route) => {
    const u = route.request().url(), bare = u.split('?')[0];
    if (u === 'https://t.test/') return route.fulfill({ contentType: 'text/html', body: html, headers: o.csp ? { 'Content-Security-Policy': o.csp } : {} });
    if (bare === 'https://t.test/s/testkey.js') return route.fulfill({ contentType: 'application/javascript', body: `window.__gn_cfg=${JSON.stringify(cfg)};\n${CORE}` });
    if (BY_URL[bare]) {
      const id = BY_URL[bare];
      return route.fulfill({ contentType: 'application/javascript', body: `window.__ran.push('${id}');${id === 'meta' ? 'window.__fbQueued=(window.fbq&&window.fbq.queue&&window.fbq.queue.length)||0;' : ''}` });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('https://t.test/');
  await page.waitForTimeout(o.wait || 250);
  const api = {
    page, errors, warns, reqs,
    ran: () => page.evaluate(() => window.__ran.slice()),
    click: async (act) => { await page.locator(`#gladnod button[data-gn-act="${act}"]`).first().click(); await page.waitForTimeout(400); },
    close: () => ctx.close(),
  };
  return api;
}
const count = (arr, id) => arr.filter((x) => x === id).length;

console.log('Tracker hold-back');

{
  const v = await visit({ cfg: { block: false, bl: undefined }, head: `<script>${FB_STUB}</script><script>${HJ_STUB}</script><script async src="${HELD.clarity}"></script>` });
  const ran = await v.ran();
  check(sorted(ran).join() === 'clarity,hotjar,meta', 'switched off: trackers run as they always did', ran.join());
  const probe = await v.page.evaluate(() => {
    const P = HTMLScriptElement.prototype;
    return { own: Object.prototype.hasOwnProperty.call(P, 'setAttribute'), srcNative: /\[native code\]/.test(Object.getOwnPropertyDescriptor(P, 'src').set.toString()), typeNative: /\[native code\]/.test(Object.getOwnPropertyDescriptor(P, 'type').set.toString()) };
  });
  check(!probe.own && probe.srcNative && probe.typeNative, 'switched off: the browser\'s script functions are left untouched', JSON.stringify(probe));
  check(v.errors.length === 0, 'switched off: no errors', v.errors.join(' | '));
  await v.close();
}

const everything = [
  `<script>${FB_STUB}</script>`,
  `<script>${HJ_STUB}</script>`,
  `<script async src="${HELD.clarity}"></script>`,
  `<script defer src="${HELD.linkedin}"></script>`,
  pad(300000),
  `<script>${dyn(HELD.tiktok, 'attr')}</script>`,
  `<script>${dyn(HELD.pinterest, 'type-after')}</script>`,
  `<script>${dyn(HELD.x, 'type-before', 'document.head.appendChild(s)')}</script>`,
  `<script src="${OTHER['fb-sdk']}"></script>`,
  `<script src="${OTHER.gtm}"></script>`,
  `<script src="${OTHER.gtag}"></script>`,
  `<script src="${OTHER.jquery}"></script>`,
  `<script src="${OTHER.yt}"></script>`,
  `<script src="${OTHER.recaptcha}"></script>`,
  `<script>${dyn(OTHER.chat, 'prop', 'document.head.appendChild(s)')}</script>`,
  `<script src="${OTHER.stripe}"></script>`,
  `<script src="${OTHER.app}"></script>`,
  `<script src="${OTHER.lookalike}"></script>`,
  `<script src="${OTHER.otherhost}"></script>`,
].join('\n');
const bodyEnd = `<p id="p">Hello</p><script src="${HELD.bing}"></script>`;

{
  const v = await visit({ head: everything, body: bodyEnd });
  const ran = await v.ran();
  const held = HELD_IDS.filter((id) => ran.includes(id));
  check(held.length === 0, 'no answer yet: none of the 8 trackers run (page tags, async, defer, set from code, type set before or after src)', `ran: ${held.join()}`);
  check(same(sorted(ran), sorted(OTHER_IDS)), 'no answer yet: every other script runs (Facebook login SDK, Tag Manager, gtag, jQuery, YouTube, reCAPTCHA, chat, Stripe, own files, look-alike addresses)', `ran: ${sorted(ran).join()}`);
  const stub = await v.page.evaluate(() => ({ fbq: typeof window.fbq, queued: window.fbq && window.fbq.queue.length, hj: typeof window.hj }));
  check(stub.fbq === 'function' && stub.queued === 2 && stub.hj === 'function', 'no answer yet: vendor stubs still work, so calls like fbq() cannot throw', JSON.stringify(stub));
  const marks = await v.page.evaluate(() => document.querySelectorAll('script[type="text/plain"][data-gn][data-gn-auto]').length);
  check(marks === 8, 'no answer yet: 8 held tags are marked in the page', String(marks));
  check(v.errors.length === 0, 'no answer yet: no errors on the page', v.errors.join(' | '));
  await v.click('accept');
  const after = await v.ran();
  check(HELD_IDS.every((id) => count(after, id) === 1), 'accept all: each tracker runs exactly once', HELD_IDS.map((id) => `${id}:${count(after, id)}`).join(' '));
  check(OTHER_IDS.every((id) => count(after, id) === 1), 'accept all: no other script runs twice', OTHER_IDS.map((id) => `${id}:${count(after, id)}`).join(' '));
  check(await v.page.evaluate(() => window.__fbQueued) === 2, 'accept all: Meta receives the calls queued before consent');
  const left = await v.page.evaluate(() => document.querySelectorAll('script[type="text/plain"][data-gn-auto]').length);
  check(left === 0, 'accept all: no held tag is left behind', String(left));
  check(v.errors.length === 0, 'accept all: no errors on the page', v.errors.join(' | '));
  await v.close();
}

{
  const v = await visit({ head: everything, body: bodyEnd });
  await v.click('reject');
  const ran = await v.ran();
  check(HELD_IDS.every((id) => !ran.includes(id)), 'reject all: trackers stay off');
  check(OTHER_IDS.every((id) => count(ran, id) === 1), 'reject all: all other scripts still run once');
  await v.close();
}

{
  const v = await visit({ head: everything, body: bodyEnd, cookie: { i: 'abc', r: 1, c: { p: 0, a: 1, m: 0 }, t: Date.now() } });
  const ran = await v.ran();
  check(same(sorted(HELD_IDS.filter((id) => ran.includes(id))), ['clarity', 'hotjar']), 'returning visitor who allowed analytics: Hotjar and Clarity run at once, advertising pixels stay held', sorted(ran).join());
  await v.close();
}

{
  const v = await visit({ head: everything, body: bodyEnd, cookie: { i: 'abc', r: 1, c: { p: 1, a: 1, m: 1 }, t: Date.now() } });
  const ran = await v.ran();
  const marks = await v.page.evaluate(() => document.querySelectorAll('[data-gn-auto]').length);
  check(HELD_IDS.every((id) => count(ran, id) === 1) && marks === 0, 'returning visitor who allowed everything: nothing is held or touched', `marks ${marks}`);
  await v.close();
}

{
  const v = await visit({ cfg: { mode: 'optout' }, head: everything, body: bodyEnd });
  const ran = await v.ran();
  check(HELD_IDS.every((id) => count(ran, id) === 1), 'opt-out region: nothing is held');
  await v.close();
  const g = await visit({ cfg: { mode: 'optout' }, head: everything, body: bodyEnd, init: 'Object.defineProperty(navigator,"globalPrivacyControl",{value:true});' });
  const r2 = await g.ran();
  check(same(sorted(HELD_IDS.filter((id) => r2.includes(id))), ['clarity', 'hotjar']), 'opt-out region with Global Privacy Control: advertising pixels held, analytics run', sorted(r2).join());
  await g.close();
}

{
  const v = await visit({ head: `<script data-gn-allow src="${HELD.meta}"></script><script type="text/plain" data-gn="marketing" src="${HELD.x}"></script>` });
  const ran = await v.ran();
  check(ran.includes('meta') && !ran.includes('x'), 'data-gn-allow lets a script through; scripts the owner marked with data-gn keep their own rules', ran.join());
  await v.click('accept');
  check(count(await v.ran(), 'x') === 1, 'owner-marked script starts after accept, once');
  await v.close();
}

{
  const v = await visit({ head: `<script>${FB_STUB}</script>`, init: 'window.URL=function(){throw new Error("no URL")};' });
  const ran = await v.ran();
  check(ran.includes('meta') && v.errors.length === 0, 'if address parsing fails, the script is let through and nothing breaks', `${ran.join()} ${v.errors.join(' | ')}`);
  await v.close();
}

{
  const csp = `script-src 'nonce-n0nce' https://t.test https://connect.facebook.net https://static.hotjar.com https://www.clarity.ms; connect-src https://t.test; object-src 'none'`;
  const v = await visit({ nonce: 'n0nce', csp, head: `<script nonce="n0nce">${FB_STUB}</script><script nonce="n0nce">${HJ_STUB}</script><script nonce="n0nce" async src="${HELD.clarity}"></script>` });
  const ran = await v.ran();
  check(ran.length === 0, 'strict CSP with nonces: trackers held', ran.join());
  await v.click('accept');
  const after = await v.ran();
  check(same(sorted(after), ['clarity', 'hotjar', 'meta']), 'strict CSP with nonces: they start after accept (nonce is kept)', `${sorted(after).join()} ${v.errors.join(' | ')}`);
  await v.close();
}

{
  const csp = `require-trusted-types-for 'script'; trusted-types tt`;
  const v = await visit({ csp, head: `<script>var p=trustedTypes.createPolicy('tt',{createScriptURL:function(u){return u}});var s=document.createElement('script');s.src=p.createScriptURL('${HELD.meta}');document.head.appendChild(s);</script>` });
  check((await v.ran()).length === 0, 'Trusted Types site: tracker held');
  await v.click('accept');
  check(v.errors.filter((e) => !/TrustedScript|Trusted Type/i.test(e)).length === 0, 'Trusted Types site: accepting does not break the page', v.errors.join(' | '));
  await v.close();
}

for (let i = 0; i < 6; i++) {
  const v = await visit({ head: `<link rel="preload" as="script" href="${HELD.meta}">${pad(i % 2 ? 300000 : 10)}<script src="${HELD.meta}"></script>`, wait: 400 });
  const ran = await v.ran();
  if (ran.includes('meta')) { fail(`tag after a preload hint (run ${i + 1}): tracker ran before consent`); await v.close(); break; }
  if (i === 5) ok('tag after a preload hint: tracker held (6 runs)');
  await v.close();
}

{
  const v = await visit({ head: `<script>document.write('<script src="${HELD.x}"><\\/script>');</script>` });
  const ran = await v.ran();
  check(v.errors.length === 0, 'tag written with document.write (known limit, runs before the guard can see it): page is not broken', v.errors.join(' | '));
  await v.close();
}

{
  const v = await visit({ coreAttr: ' async', head: `<script>${FB_STUB}</script>` });
  check(v.warns.some((w) => /first in <head>/.test(w)) && v.errors.length === 0, 'snippet loaded with async: a console hint says where to put it, no errors', v.warns.join(' | '));
  await v.close();
}

{
  const page = `<h1>Shop</h1><p id="p">Hello</p><div id="box" style="width:300px;height:80px;background:#eee">box</div>`;
  const fixed = `<script src="${OTHER.jquery}"></script><script src="${OTHER.app}"></script><script>${dyn(OTHER.chat)}</script><iframe id="yt" src="about:blank" width="200" height="100"></iframe>`;
  const snap = async (block) => {
    const v = await visit({ cfg: { block }, head: fixed, body: page, wait: 300 });
    const out = await v.page.evaluate(() => {
      const strip = (h) => h.replace(/<div id="gladnod"[\s\S]*?<\/div>/, '');
      const rect = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
      return { body: strip(document.body.innerHTML), head: [...document.head.querySelectorAll('script')].map((s) => `${s.getAttribute('src') || 'inline'}|${s.type}|${s.async}`), rects: ['#p', '#box', '#yt'].map(rect) };
    });
    const errs = v.errors.slice();
    await v.close();
    return { out, errs };
  };
  const a = await snap(false), b = await snap(true);
  check(same(a.out.body, b.out.body) && same(a.out.rects, b.out.rects), 'a page without trackers looks identical with the switch on or off (same HTML, same layout boxes)');
  check(same(a.out.head, b.out.head), 'a page without trackers: same scripts, same order, same types and async flags');
  check(a.errs.length === 0 && b.errs.length === 0, 'a page without trackers: no errors either way', `${a.errs.join()} ${b.errs.join()}`);
}

console.log('\nReview 2026-12-17: edge cases');

{
  const v = await visit({ head: `<script>document.head.appendChild(document.createRange().createContextualFragment('<script src="${HELD.meta}"><\\/script>'));</script>` });
  check(!(await v.ran()).includes('meta'), 'tag added as an HTML fragment (createContextualFragment): tracker held', (await v.ran()).join());
  await v.click('accept');
  check(count(await v.ran(), 'meta') === 1, 'tag added as an HTML fragment: runs once after accept');
  await v.close();
}

{
  const v = await visit({ head: `<script>var s=document.createElement('script');s.setAttributeNS(null,'src','${HELD.x}');document.head.appendChild(s);</script>` });
  check(!(await v.ran()).includes('x'), 'src set with setAttributeNS: tracker held', (await v.ran()).join());
  await v.close();
}

{
  // The WordPress plugin holds a library and its inline "after" script together; they must start in page order.
  const body = `<script type="text/plain" data-gn="marketing" src="${HELD.x}"></script><script type="text/plain" data-gn="marketing">window.__ran.push('after:'+(window.__ran.indexOf('x')>=0))</script>`;
  const v = await visit({ body });
  await v.click('accept');
  const ran = await v.ran();
  check(same(ran, ['x', 'after:true']), 'held library and its inline script start in page order after accept', ran.join());
  await v.close();
}

{
  const v = await visit({ body: `<script type="text/plain" data-gn="constructor">window.__ran.push('proto')</script><script type="text/plain" data-gn="toString">window.__ran.push('proto2')</script>` });
  check((await v.ran()).length === 0, 'unknown category names (constructor, toString) never start without consent', (await v.ran()).join());
  await v.close();
}

{
  const v = await visit({ body: `<iframe id="f" data-gn="marketing" data-gn-src="javascript:parent.__ran.push('xss')" width="300" height="150"></iframe>` });
  await v.click('accept');
  await v.page.waitForTimeout(200);
  const ran = await v.ran();
  const src = await v.page.evaluate(() => document.getElementById('f').getAttribute('src'));
  check(!ran.includes('xss') && !/^javascript:/i.test(src || ''), 'embed with a javascript: address is never loaded', `${ran.join()} src=${src}`);
  await v.close();
}

{
  const v = await visit({ body: `<div id="app"></div>` });
  await v.click('reject');
  await v.page.evaluate(() => { const f = document.createElement('iframe'); f.setAttribute('data-gn', 'marketing'); f.setAttribute('data-gn-src', 'https://www.youtube.com/embed/abc'); f.width = 320; f.height = 180; document.getElementById('app').appendChild(f); });
  await v.page.waitForTimeout(300);
  const st = await v.page.evaluate(() => ({ ph: document.querySelectorAll('.gladnod-embed').length, src: document.querySelector('iframe').getAttribute('src') }));
  check(st.ph === 1 && !st.src, 'single-page app, after reject: a new embed gets a placeholder and does not load', JSON.stringify(st));
  await v.page.locator('.gladnod-embed button').click();
  await v.page.waitForTimeout(300);
  const st2 = await v.page.evaluate(() => ({ ph: document.querySelectorAll('.gladnod-embed').length, src: document.querySelector('iframe').getAttribute('src'), m: window.Gladnod.get().marketing }));
  check(st2.ph === 0 && st2.src === 'https://www.youtube.com/embed/abc' && st2.m === true, 'placeholder button: allows marketing and loads the embed', JSON.stringify(st2));
  await v.close();
}

{
  const v = await visit({ head: `<script>${FB_STUB}</script>`, cookie: { i: 'abc', r: 1, c: { p: 1, a: 1, m: 1 }, t: Date.now() } });
  check(count(await v.ran(), 'meta') === 1, 'withdrawal: tracker runs for a visitor who allowed it');
  await v.page.evaluate(() => window.Gladnod.open());
  await v.page.waitForTimeout(200);
  await v.page.locator('#gladnod input[data-gn-cat="marketing"]').evaluate((e) => e.click());
  await Promise.all([v.page.waitForNavigation({ timeout: 3000 }).catch(() => null), v.click('save')]);
  await v.page.waitForTimeout(400);
  const ran = await v.ran();
  check(!ran.includes('meta'), 'withdrawal: after the visitor turns marketing off, the page reloads and the tracker stays held', ran.join());
  await v.close();
}

console.log('Microsoft UET and Clarity consent');

{
  // Clarity's own snippet after ours: it keeps our stub (c[a]=c[a]||...) and its queue.
  const CL = 'window.clarity=window.clarity||function(){(window.clarity.q=window.clarity.q||[]).push(arguments)};';
  const v = await visit({ cfg: { ms: true }, head: `<script>${CL}</script>` });
  const st = () => v.page.evaluate(() => ({ uet: JSON.parse(JSON.stringify(window.uetq || [])), cl: (window.clarity && window.clarity.q || []).map((a) => Array.from(a)) }));
  const a = await st();
  check(same(a.uet, ['consent', 'default', { ad_storage: 'denied' }]), 'opt-in: UET consent default is denied before an answer', JSON.stringify(a.uet));
  check(same(a.cl, [['consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }]]), 'opt-in: Clarity consentv2 denied before an answer', JSON.stringify(a.cl));
  await v.click('accept');
  const b = await st();
  check(same(b.uet.slice(3), ['consent', 'update', { ad_storage: 'granted' }]), 'accept: UET update granted', JSON.stringify(b.uet));
  check(same(b.cl.at(-1), ['consentv2', { ad_Storage: 'granted', analytics_Storage: 'granted' }]), 'accept: Clarity granted', JSON.stringify(b.cl));
  check(!v.errors.length, 'no page errors', v.errors.join(' | '));
  await v.close();
}

{
  const v = await visit({ cfg: { ms: true }, cookie: { i: 'abc', r: 1, c: { p: 0, a: 1, m: 0 }, t: Date.now() } });
  const s = await v.page.evaluate(() => ({ uet: JSON.parse(JSON.stringify(window.uetq || [])), cl: (window.clarity.q || []).map((a) => Array.from(a)) }));
  check(same(s.uet.slice(0, 3), ['consent', 'default', { ad_storage: 'denied' }]) && same(s.cl[0], ['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }]), 'returning visitor: analytics only, Clarity analytics granted, ads denied', JSON.stringify(s));
  await v.close();
}

{
  const v = await visit({ cfg: { ms: false } });
  const s = await v.page.evaluate(() => ({ uet: typeof window.uetq, cl: typeof window.clarity }));
  check(s.uet === 'undefined' && s.cl === 'undefined', 'switched off: no uetq or clarity globals', JSON.stringify(s));
  await v.close();
}

console.log('\nImage pixels and srcdoc iframes');
const PX = 'https://www.facebook.com/tr/?id=1&ev=PageView', PIN = 'https://ct.pinterest.com/v3/?tid=1', OKIMG = 'https://t.test/logo.png', OTHERHOST = 'https://evil.example/www.facebook.com/tr/';
const pixels = `<script>new Image().src='${PX}';var i=document.createElement('img');i.setAttribute('src','${PIN}');var l=new Image();l.src='${OKIMG}';var o=new Image();o.src='${OTHERHOST}';
window.__loaded=0;var w=new Image();w.onload=function(){window.__loaded++};w.src='${PX}&w=1';</script>`;
const SRCDOC = `<script>var f=document.createElement('iframe');f.srcdoc='<script>var s=document.createElement("script");s.src="//bat.bing.com/bat.js";document.head.appendChild(s)<\\/script>';document.body.appendChild(f);</script>`;
const hit = (reqs, s) => reqs.filter((u) => u.startsWith(s)).length;
{
  const v = await visit({ head: pixels });
  check(hit(v.reqs, 'https://www.facebook.com/tr') === 0 && hit(v.reqs, PIN.split('?')[0]) === 0, 'no answer yet: Meta and Pinterest image pixels are not requested', v.reqs.join(' '));
  check(hit(v.reqs, OKIMG) === 1 && hit(v.reqs, OTHERHOST) === 1, 'no answer yet: other images (own logo, look-alike address) load normally');
  check(await v.page.evaluate(() => window.__loaded) === 1, 'no answer yet: code waiting for the pixel to load still carries on');
  await v.click('accept');
  check(hit(v.reqs, 'https://www.facebook.com/tr') === 2 && hit(v.reqs, PIN.split('?')[0]) === 1, 'accept: the held pixels are sent once each', v.reqs.join(' '));
  check(!v.errors.length, 'image pixels: no page errors', v.errors.join(' | '));
  await v.close();
}
{
  const v = await visit({ head: pixels });
  await v.click('reject');
  check(hit(v.reqs, 'https://www.facebook.com/tr') === 0 && hit(v.reqs, PIN.split('?')[0]) === 0, 'reject: image pixels are never sent', v.reqs.join(' '));
  await v.close();
}
{
  const v = await visit({ head: pixels, cookie: { i: 'abc', r: 1, c: { p: 0, a: 0, m: 1 }, t: Date.now() } });
  check(hit(v.reqs, 'https://www.facebook.com/tr') === 2, 'returning visitor who allowed marketing: pixels fire at once', v.reqs.join(' '));
  await v.close();
}
{
  const v = await visit({ cfg: { block: false, bl: undefined, bi: undefined }, head: pixels });
  check(hit(v.reqs, 'https://www.facebook.com/tr') === 2, 'switched off: pixels fire as they always did');
  await v.close();
}
{
  const v = await visit({ body: SRCDOC });
  const n0 = hit(v.reqs, 'https://bat.bing.com/bat.js');
  check(n0 === 0, 'no answer yet: iframe built from a srcdoc that loads a tracker is held', v.reqs.join(' '));
  await v.click('accept');
  check(hit(v.reqs, 'https://bat.bing.com/bat.js') >= 1, 'accept: the srcdoc iframe starts', v.reqs.join(' '));
  await v.close();
}
{
  const v = await visit({ body: `<script>var f=document.createElement('iframe');f.srcdoc='<p id=x>hello</p>';document.body.appendChild(f);</script>` });
  const txt = await v.page.frameLocator('iframe').locator('#x').textContent();
  check(txt === 'hello', 'srcdoc iframe without trackers is not touched');
  await v.close();
}

await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (failures) { console.log(`\n${failures} check(s) failed.`); process.exit(1); }
console.log(`\nAll ${step} checks passed.`);
