// German and French pages against a running `wrangler dev` (default http://localhost:8787): status, one h1,
// html lang, reciprocal hreflang with x-default, FAQ JSON-LD equal to the visible questions, no broken internal
// links, listed in the sitemap, the site's own banner and the home demo in the page's language, no horizontal
// scroll on a phone. Run: npm run dev, then npm run test:i18n. SHOTS=dir also saves screenshots.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8787';
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };

const GROUPS = [
  { en: '/', de: '/de', fr: '/fr' },
  { en: '/gdpr-cookie-banner', de: '/de/dsgvo-cookie-banner', fr: '/fr/bandeau-cookies-rgpd' },
  { en: '/alternatives/cookiebot', de: '/de/cookiebot-alternative', fr: '/fr/alternative-cookiebot' },
  { en: '/docs/wordpress', de: '/de/cookie-banner-wordpress', fr: '/fr/bandeau-cookies-wordpress' },
];
const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
const checked = new Set();
for (const g of GROUPS) {
  for (const [lang, path] of Object.entries(g)) {
    const res = await fetch(BASE + path);
    const t = await res.text();
    assert(res.status === 200, `${path} 200`);
    assert(new RegExp(`<html lang="${lang}">`).test(t), `${path} html lang=${lang}`);
    for (const [l2, p2] of Object.entries(g)) assert(t.includes(`<link rel="alternate" hreflang="${l2}" href="https://gladnod.cc${p2}">`), `${path} hreflang ${l2}`);
    assert(t.includes(`hreflang="x-default" href="https://gladnod.cc${g.en}"`), `${path} x-default`);
    assert(sitemap.includes(`<loc>https://gladnod.cc${path}</loc>`), `${path} in sitemap`);
    if (lang === 'en') continue;
    assert((t.match(/<h1[\s>]/g) || []).length === 1, `${path} one h1`);
    const ld = [...t.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const nodes = ld.flatMap((x) => x['@graph'] || [x]);
    const faq = nodes.find((x) => x['@type'] === 'FAQPage');
    const visible = (t.match(/<summary>/g) || []).length;
    assert(faq && faq.mainEntity.length === visible, `${path} FAQ JSON-LD matches ${visible} visible questions`);
    assert(t.includes(`og:locale" content="${lang}_${lang.toUpperCase()}"`), `${path} og:locale`);
    for (const h of [...t.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1])) checked.add(h);
  }
}
ok('8 pages: 200, lang, reciprocal hreflang + x-default, sitemap, one h1, FAQ JSON-LD, og:locale');

const bad = [];
for (const h of checked) {
  if (/^\/(css|js|fonts|img|b)\//.test(h)) continue;
  const r = await fetch(BASE + h, { redirect: 'manual' });
  if (r.status >= 400) bad.push(`${h} ${r.status}`);
}
assert(!bad.length, `broken links: ${bad.join(', ')}`);
ok(`${checked.size} internal links from the localized pages answer`);

const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ locale: 'en-US', timezoneId: 'Europe/Berlin', viewport: { width: 1360, height: 900 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
for (const [path, title, demo] of [['/de', 'Hier nur notwendige Cookies', 'Alle ablehnen'], ['/fr', 'Ici, seulement des cookies nécessaires', 'Tout refuser']]) {
  await p.goto(BASE + path, { waitUntil: 'networkidle' });
  const own = await p.evaluate(() => [...document.querySelectorAll('*')].find((e) => e.shadowRoot && !e.closest('#demo-shop'))?.shadowRoot?.textContent || '');
  assert(own.includes(title), `${path}: the site's own banner speaks the page's language, not the browser's English (${own.slice(0, 80)})`);
  const demoText = await p.evaluate(() => document.querySelector('#demo-shop .gn-preview-host')?.shadowRoot?.textContent || '');
  assert(demoText.includes(demo), `${path}: demo banner in the page's language`);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/home-${path.slice(1)}-desktop.png` });
}
await p.goto(BASE + '/', { waitUntil: 'networkidle' });
const ownEn = await p.evaluate(() => [...document.querySelectorAll('*')].find((e) => e.shadowRoot && !e.closest('#demo-shop'))?.shadowRoot?.textContent || '');
assert(ownEn.includes('Only necessary cookies here'), 'English page keeps the English banner');
// Outside Europe the same banner shows the US notice: it must not claim tracking either.
const us = await (await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York' })).newPage();
for (const [path, title] of [['/de', 'Ihre Datenschutz-Optionen'], ['/fr', 'Vos choix de confidentialité']]) {
  await us.goto(BASE + path, { waitUntil: 'networkidle' });
  const t = await us.evaluate(() => [...document.querySelectorAll('*')].find((e) => e.shadowRoot && !e.closest('#demo-shop'))?.shadowRoot?.textContent || '');
  assert(t.includes(title) && /keine Tracking-Cookies|aucun cookie de suivi/.test(t), `${path}: US notice in the page language says no tracking (${t.slice(0, 120)})`);
}
ok('site banner and demo banner follow the page language (EU and US notice); English stays English');

const phone = await browser.newContext({ ...devices['iPhone 13'] });
const m = await phone.newPage();
m.on('pageerror', (e) => errors.push(e.message));
for (const g of GROUPS) for (const l of ['de', 'fr']) {
  await m.goto(BASE + g[l], { waitUntil: 'networkidle' });
  const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(over <= 1, `${g[l]} no horizontal scroll on a phone (${over}px)`);
  if (process.env.SHOTS && g[l].split('/').length === 2) await m.screenshot({ path: `${process.env.SHOTS}/home-${l}-mobile.png` });
}
ok('no horizontal scroll on a phone');
assert(!errors.length, `page errors: ${errors.join(' | ')}`);
ok('no script errors');
if (process.env.SHOTS) {
  const d = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  for (const path of ['/de/dsgvo-cookie-banner', '/fr/alternative-cookiebot']) {
    await d.goto(BASE + path, { waitUntil: 'networkidle' });
    await d.screenshot({ path: `${process.env.SHOTS}/${path.split('/').pop()}.png`, fullPage: true });
  }
}
await browser.close();
console.log('All i18n checks passed.');
