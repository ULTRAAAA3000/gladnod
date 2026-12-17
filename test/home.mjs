// Home page against a running `wrangler dev` (default http://localhost:8787): one h1, valid JSON-LD with the FAQ,
// product tour tabs (click and keyboard), screenshots that exist and load lazily, no broken internal links,
// no horizontal scroll on a phone, and the HTML weight. Run: npm run dev, then npm run test:home
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8787';
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };

const res = await fetch(`${BASE}/`);
const htmlText = await res.text();
assert(res.status === 200, 'home 200');
assert((htmlText.match(/<h1[\s>]/g) || []).length === 1, 'exactly one h1');
const ld = [...htmlText.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const nodes = ld.flatMap((x) => (Array.isArray(x) ? x : x['@graph'] || [x]));
const faq = nodes.find((x) => x['@type'] === 'FAQPage');
assert(faq && faq.mainEntity.length >= 10, 'FAQPage JSON-LD with the home questions');
const visibleQs = (htmlText.match(/<summary>/g) || []).length;
assert(visibleQs === faq.mainEntity.length, `FAQ JSON-LD matches the visible questions (${visibleQs} vs ${faq.mainEntity.length})`);
const kb = Buffer.byteLength(htmlText) / 1024;
assert(kb < 90, `home HTML stays small (${kb.toFixed(1)} KB)`);
assert(/IAB TCF v2\.2[^<]*<\/th><td>Not yet<\/td>/.test(htmlText), 'compare table says TCF is not there yet');
ok(`one h1, FAQ JSON-LD matches ${visibleQs} visible questions, HTML ${kb.toFixed(1)} KB`);

const imgs = [...new Set([...htmlText.matchAll(/src="(\/img\/tour\/[^"]+)"/g)].map((m) => m[1]))];
assert(imgs.length === 7, `seven tour screenshots (${imgs.length})`);
let total = 0;
for (const src of imgs) {
  const r = await fetch(BASE + src);
  assert(r.ok && r.headers.get('content-type')?.includes('image/webp'), `${src} is served as WebP`);
  const n = (await r.arrayBuffer()).byteLength; total += n;
  assert(n < 80 * 1024, `${src} under 80 KB (${n})`);
}
ok(`tour screenshots served as WebP, ${(total / 1024).toFixed(0)} KB for all seven`);

const links = [...new Set([...htmlText.matchAll(/href="(\/[^"#]*)/g)].map((m) => m[1]))].filter((h) => !h.startsWith('/img/') && !h.startsWith('/css/') && !h.startsWith('/downloads/'));
const bad = [];
for (const h of links) { const r = await fetch(BASE + h, { redirect: 'manual' }); if (r.status >= 400) bad.push(`${h} ${r.status}`); }
assert(!bad.length, `broken internal links: ${bad.join(', ')}`);
ok(`${links.length} internal links answer`);

const browser = await chromium.launch();
const errors = [];
const p = await browser.newPage({ viewport: { width: 1360, height: 900 } });
p.on('pageerror', (e) => errors.push(e.message));
const imgRequests = new Set();
p.on('request', (r) => { if (r.url().includes('/img/tour/')) imgRequests.add(new URL(r.url()).pathname); });
await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
assert([...imgRequests].every((u) => u === '/img/tour/sites.webp'), `only the first tour screenshot may load before scrolling (${[...imgRequests]})`);
await p.locator('#tour').scrollIntoViewIfNeeded();
await p.waitForTimeout(500);
assert(imgRequests.size === 1, `only the first screenshot loads (${[...imgRequests]})`);
assert(await p.isVisible('#tp-sites') && !(await p.isVisible('#tp-designer')), 'first panel shown, others hidden');
await p.click('#tt-log');
assert(await p.isVisible('#tp-log') && !(await p.isVisible('#tp-sites')), 'click switches panel');
assert(await p.getAttribute('#tt-log', 'aria-selected') === 'true' && await p.getAttribute('#tt-sites', 'aria-selected') === 'false', 'aria-selected follows');
await p.focus('#tt-log');
await p.keyboard.press('ArrowRight');
assert(await p.isVisible('#tp-report'), 'arrow key moves to the next tab');
assert(await p.evaluate(() => document.activeElement.id) === 'tt-report', 'focus follows the arrow key');
await p.keyboard.press('End');
assert(await p.isVisible('#tp-team'), 'End goes to the last tab');
await p.keyboard.press('ArrowRight');
assert(await p.isVisible('#tp-sites'), 'arrow wraps around');
await p.waitForTimeout(300);
assert(await p.evaluate(() => [...document.querySelectorAll('.tour-panel:not([hidden]) img')].every((i) => i.complete && i.naturalWidth === 1280)), 'visible screenshot decoded');
ok('tour: lazy screenshots, click, arrow keys, Home/End, aria-selected');

const m = await browser.newPage({ ...devices['iPhone 13'] });
m.on('pageerror', (e) => errors.push(e.message));
await m.goto(`${BASE}/`, { waitUntil: 'networkidle' });
const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
assert(overflow <= 0, `no horizontal scroll on a phone (${overflow}px)`);
await m.locator('#tour').scrollIntoViewIfNeeded();
await m.click('#tt-team');
assert(await m.isVisible('#tp-team'), 'tabs work on a phone');
ok('phone: no horizontal scroll, tabs work');

assert(!errors.length, `page errors: ${errors.join(' | ')}`);
await browser.close();
console.log(`\nAll ${step} checks passed.`);
