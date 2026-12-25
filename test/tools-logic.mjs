// Free public checks (/scanner, /consent-mode-checker): banner and Consent Mode detection on sample pages,
// and the cookie directory pages, without a server. The real modules, bundled.
// Run: npm run test:tools
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const dir = mkdtempSync(join(tmpdir(), 'gn-tools-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export { findCmps, readConsentMode, scriptsOf, shareLine } from '${process.cwd()}/src/lib/check';
export { COOKIES, SERVICE_SLUGS, DIRECTORY_PATHS, cookiePage, servicePage, cookieSlug } from '${process.cwd()}/src/views/cookies';
export { cookiePattern } from '${process.cwd()}/src/lib/vendors';
export { detectPlatform } from '${process.cwd()}/src/lib/platform';
export { iconLinks } from '${process.cwd()}/src/lib/logo';`);
const out = join(dir, 'out.mjs');
// The banner script (public/b/core.js) is imported as text, as wrangler does.
const asText = { name: 'text', setup(b) { b.onLoad({ filter: /(public\/b\/core\.js|\.sql)$/ }, async (a) => ({ contents: (await import('fs')).readFileSync(a.path, 'utf8'), loader: 'text' })); } };
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [asText] });
const m = await import(out);

let step = 0;
const ok = (s) => console.log(`  ✓ ${++step}. ${s}`);
const assert = (c, s) => { if (!c) throw new Error(`Assertion failed: ${s}`); };

// Banner detection reads script tags only, not page text.
assert(m.findCmps('<p>We compared Cookiebot and CookieYes.</p>').length === 0, 'words in text are not a banner');
assert(m.findCmps('<script id="Cookiebot" src="https://consent.cookiebot.com/uc.js"></script>').map((c) => c.id).join() === 'cookiebot', 'Cookiebot found');
assert(m.findCmps('<script src="https:\\/\\/gladnod.cc\\/s\\/abc.js"></script>').some((c) => c.id === 'gladnod'), 'escaped Gladnod snippet found');
ok('consent banner detection: script tags only, escaped URLs');

const gtag = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>';
const v2 = `<script>gtag('consent', 'default', { 'ad_storage': 'denied', 'analytics_storage': 'denied', 'ad_user_data': 'denied', 'ad_personalization': 'denied', 'wait_for_update': 500 });</script>`;
const v1 = `<script>gtag("consent","default",{ad_storage:"denied",analytics_storage:"denied"});</script>`;
const upd = `<script>gtag('consent', 'update', {ad_storage: 'granted'})</script>`;
let r = await m.readConsentMode('<p>no google</p>', []);
assert(r.status === 'not-needed', `no Google tags -> not needed (${r.status})`);
r = await m.readConsentMode(v2 + gtag + upd, []);
assert(r.status === 'ok' && r.defaults.ad_user_data === 'denied' && r.waitForUpdate && r.update, `v2 before gtag -> ok (${JSON.stringify(r)})`);
r = await m.readConsentMode(v1 + gtag, []);
assert(r.status === 'v1' && !r.defaults.ad_user_data, `v1 only (${r.status})`);
r = await m.readConsentMode(gtag + v2, []);
assert(r.status === 'late', `defaults after gtag -> late (${r.status})`);
r = await m.readConsentMode(gtag, [{ id: 'cookiebot', name: 'Cookiebot' }]);
assert(r.status === 'cmp' && r.source === 'Cookiebot', `banner can set it -> cmp (${r.status})`);
r = await m.readConsentMode('<p>gtag("consent","default",{})</p>' + gtag, []);
assert(r.status === 'missing', `text in the page is not a default (${r.status})`);
ok('Consent Mode: not needed, v2 ok, v1, late, set by banner, missing');

// Directory: every scanner cookie has a page, patterns map to their page.
assert(Object.keys(m.COOKIES).length > 80, `cookie pages (${Object.keys(m.COOKIES).length})`);
assert(m.COOKIES._ga && m.COOKIES._fbp && m.COOKIES.PHPSESSID && m.COOKIES['_ga_ID'], 'known cookies have pages');
assert(m.cookieSlug(m.cookiePattern('_ga_ABC123')) === '_ga_ID', 'a real _ga_ cookie maps to the _ga_<id> page');
assert(!m.COOKIES.gn_consent, 'our own cookie is not listed');
assert(m.SERVICE_SLUGS['google-analytics'] && m.SERVICE_SLUGS['meta-pixel'] && m.SERVICE_SLUGS['x-pixel'], 'service slugs');
assert(new Set(m.DIRECTORY_PATHS).size === m.DIRECTORY_PATHS.length, 'no duplicate paths');
const env = { APP_NAME: 'Gladnod', APP_URL: 'https://gladnod.cc' };
const page = String(await m.cookiePage(env, null, '_fbp'));
assert(page.includes('Meta Pixel') && page.includes('Consent needed') && page.includes('/services/meta-pixel') && page.includes('FAQPage'), 'cookie page content');
const sp = String(await m.servicePage(env, null, 'hotjar'));
assert(sp.includes('_hjSessionUser_&lt;id&gt;') && sp.includes('Hold back known trackers'), 'service page content');
assert(m.cookiePage(env, null, 'nope') === null && m.servicePage(env, null, 'nope') === null, 'unknown -> null');
ok(`cookie directory: ${Object.keys(m.COOKIES).length} cookies, ${Object.keys(m.SERVICE_SLUGS).length} services`);

// Pages come from strangers: reading one must take time in step with its size, whatever it is made of.
assert(m.scriptsOf('<script type="application/ld+json">{"description":"vs Cookiebot"}</script><script>3</script>') === '<script>3</script>', 'JSON-LD blocks are not code');
assert(m.findCmps('<script type="application/ld+json">{"description":"better than Cookiebot and CookieYes"}</script>').length === 0, 'competitor names in JSON-LD are not a banner');
assert(m.scriptsOf('<p>a</p><SCRIPT src="x">1</SCRIPT><b><script>2</script>') === '<SCRIPT src="x">1</SCRIPT>\n<script>2</script>', 'script tags are read');
const hostile = ['<link ', '<meta ', '<script ', '<script>', '<script type="application/json" ', '<html ', 'src="a', "class='", 'type="application/json" ', '/static/frontend/a', 'https:\\/\\/', '//a.'];
for (const start of ['', '<script ', 'src="', '<meta ']) for (const part of hostile) {
  const html = start + part.repeat(Math.ceil(600_000 / part.length));
  for (const [name, fn] of [['platform', () => m.detectPlatform(html)], ['scripts', () => m.scriptsOf(html)], ['icons', () => m.iconLinks(html, 'https://a.com')]]) {
    const t0 = performance.now(); fn(); const ms = Math.round(performance.now() - t0);
    assert(ms < 1500, `${name} on 600 KB of ${JSON.stringify(start + part)} took ${ms} ms`);
  }
}
ok('hostile pages are read in linear time');
console.log('All tool checks passed.');

{
  const base = { domain: 'example.com', checkedAt: 1, pages: 1, unreadable: false, vendors: [], cookies: [], cmp: [], trackers: 1 };
  assert(m.shareLine(base) === 'example.com: 1 tracking service found, no consent banner found.', 'share line, none');
  assert(m.shareLine({ ...base, trackers: 3, cmp: [{ id: 'x', name: 'Cookiebot' }] }).includes('3 tracking services found, consent banner: Cookiebot'), 'share line, banner');
  assert(!/complian/i.test(m.shareLine(base)), 'share line never claims compliance');
  ok('share line for previews and posts');
}
