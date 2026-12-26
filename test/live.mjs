// Live banner test (Browser Run): the real analysis code on three fixture sites in a local Chromium, no network.
// Needs puppeteer-core (not a project dependency): npm i --no-save puppeteer-core@22
// Run: npm run test:live
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const dir = mkdtempSync(join(tmpdir(), 'gn-live-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export { liveOnPage, classifyRequest, parseGcs, snapRequests } from '${process.cwd()}/src/lib/livecheck';
export { storageInScripts, serverSideTagging } from '${process.cwd()}/src/lib/check';`);
const out = join(dir, 'out.mjs');
const asText = { name: 'text', setup(b) { b.onLoad({ filter: /(public\/b\/core\.js|\.sql)$/ }, async (a) => ({ contents: (await import('fs')).readFileSync(a.path, 'utf8'), loader: 'text' })); } };
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [asText], external: ['@cloudflare/puppeteer'] });
const m = await import(out);

let step = 0;
const ok = (s) => console.log(`  ✓ ${++step}. ${s}`);
const assert = (c, s) => { if (!c) throw new Error(`Assertion failed: ${s}`); };

// --- Pure parts ---
assert(m.parseGcs('G111').ads && m.parseGcs('G111').analytics, 'G111 both granted');
assert(!m.parseGcs('G100').ads && !m.parseGcs('G100').analytics, 'G100 both denied');
assert(m.parseGcs('G110').ads && !m.parseGcs('G110').analytics, 'G110 ads only');
assert(m.parseGcs(null) === null, 'no gcs');
let k = m.classifyRequest('https://region1.google-analytics.com/g/collect?v=2&tid=G-X&gcs=G100');
assert(k.kind === 'google' && k.gcs === 'G100' && !k.firstParty, 'google hit, third party');
k = m.classifyRequest('https://metrics.shop.com/g/collect?v=2&tid=G-X&gcs=G111');
assert(k.kind === 'google' && k.firstParty, 'hit on own domain = server-side');
assert(m.classifyRequest('https://www.googletagmanager.com/gtag/js?id=G-X') === null, 'the library alone is not a hit');
k = m.classifyRequest('https://www.facebook.com/tr?id=1&ev=PageView');
assert(k.kind === 'service' && k.name === 'Meta Pixel', 'Meta pixel request');
assert(m.classifyRequest('https://fonts.googleapis.com/css') === null, 'fonts are not tracking');
ok('request and gcs parsing');

const st = m.storageInScripts(`<script>localStorage.setItem('_hjSessionUser_1','x'); sessionStorage['ajs_anonymous_id']='y'; localStorage.getItem('theme')</script>`);
assert(st.length === 3 && st.find((x) => x.key === '_hjSessionUser_1').category === 'analytics' && st.find((x) => x.key === 'ajs_anonymous_id').kind === 'session' && st.find((x) => x.key === 'theme').category === 'unknown', `storage keys (${JSON.stringify(st)})`);
assert(!m.storageInScripts('<p>localStorage.setItem("a","b")</p>').length, 'text outside scripts is ignored');
ok('storage keys in page code');

let ss = m.serverSideTagging(`<script>gtag('config','G-1',{server_container_url:'https://sst.shop.com'});</script>`, 'shop.com');
assert(ss.found && ss.hosts[0] === 'sst.shop.com', `server_container_url (${JSON.stringify(ss)})`);
ss = m.serverSideTagging(`<script async src="https://sst.shop.com/gtm.js?id=GTM-ABC123"></script>`, 'shop.com');
assert(ss.found && ss.hosts[0] === 'sst.shop.com', `first-party loader (${JSON.stringify(ss)})`);
ss = m.serverSideTagging(`<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC123"></script>`, 'shop.com');
assert(!ss.found, 'Google-hosted loader is not server-side');
ok('server-side tagging detection');

// --- Browser parts ---
let puppeteer;
try { puppeteer = (await import('puppeteer-core')).default; } catch { console.log('  (puppeteer-core not installed: skipped the browser part)'); process.exit(0); }
const exe = ['/opt/pw-browsers/chromium', process.env.CHROME_PATH].filter(Boolean).find((p) => existsSync(p));
const { readdirSync } = await import('fs');
const chrome = exe && existsSync(join(exe, 'chrome')) ? join(exe, 'chrome') : readdirSync('/opt/pw-browsers').filter((d) => d.startsWith('chromium-')).map((d) => join('/opt/pw-browsers', d, 'chrome-linux', 'chrome')).find(existsSync);
const browser = await puppeteer.launch({ executablePath: chrome || exe, headless: true, args: ['--no-sandbox', '--disable-gpu'] });

/** kind: 'bad' = tracks even after Reject; 'good' = Consent Mode, denied; 'noreject' = no Reject on the first layer. */
const site = (kind) => `<!doctype html><html><body><h1>Shop</h1><p>Hello</p>
<div id="cookie-banner" style="position:fixed;bottom:0;left:0;right:0;background:#fff;padding:16px;border-top:1px solid #000">
 We use cookies. <button id="a" type="button">Accept all</button>
 ${kind === 'noreject' ? '' : '<button id="r" type="button">Reject all</button>'} <button id="s" type="button">Cookie settings</button></div>
<script>
 const ls = localStorage;
 const send = (u) => { const i = new Image(); i.src = u; };
 const choice = ls.getItem('cc');
 const granted = choice === 'all';
 if (${JSON.stringify(kind)} === 'bad' || choice === null && ${JSON.stringify(kind)} === 'noreject') {
   send('https://www.google-analytics.com/g/collect?v=2&tid=G-1&gcs=G111');
   send('https://www.facebook.com/tr?id=1&ev=PageView');
   ls.setItem('_hjSessionUser_1', 'x'); document.cookie = '_fbp=fb.1; path=/'; document.cookie = 'AWSALB=lb; path=/';
 } else if (${JSON.stringify(kind)} === 'good') {
   send('https://www.google-analytics.com/g/collect?v=2&tid=G-1&gcs=' + (granted ? 'G111' : 'G100')); document.cookie = 'AWSALB=lb; path=/';
 }
 const r = document.getElementById('r'); if (r) r.onclick = () => { ls.setItem('cc', 'none'); document.getElementById('cookie-banner').remove(); };
 document.getElementById('a').onclick = () => { ls.setItem('cc', 'all'); document.getElementById('cookie-banner').remove(); };
</script></body></html>`;

async function run(kind) {
  const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext());
  const page = await ctx.newPage();
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const u = new URL(req.url());
    if (u.hostname === 'fixture-shop.com') return void req.respond({ status: 200, contentType: 'text/html', body: site(kind) });
    return void req.respond({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') });
  });
  const r = await m.liveOnPage(page, 'fixture-shop.com');
  await ctx.close();
  return r;
}

let r = await run('bad');
assert(r.ok && r.banner.found && r.banner.reject === 'Reject all' && r.banner.accept === 'Accept all' && r.banner.settings === 'Cookie settings', `buttons found (${JSON.stringify(r.banner)})`);
assert(r.before.google.analyticsGranted === 1 && r.before.services.some((s) => s.name === 'Meta Pixel'), `before: Google G111 and Meta (${JSON.stringify(r.before.google)})`);
assert(r.before.cookies.some((c) => c.name === '_fbp' && c.category === 'marketing') && r.before.cookies.some((c) => c.name === 'AWSALB' && c.category === 'necessary'), 'cookies sorted: _fbp marketing, AWSALB necessary');
assert(r.before.storage.some((s) => s.key === '_hjSessionUser_1' && s.category === 'analytics'), 'localStorage tracking key seen');
assert(r.afterReject && r.afterReject.google.hits === 1 && r.afterReject.google.analyticsGranted === 1, `after Reject the site still sends G111 (${JSON.stringify(r.afterReject?.google)})`);
assert(r.findings.some((f) => f.level === 'bad' && /After Reject, Google tags still sent/.test(f.text)), 'finding: Google after reject');
assert(r.findings.some((f) => f.level === 'bad' && /After Reject, the page still contacted/.test(f.text)), 'finding: services after reject');
assert(r.findings.some((f) => f.level === 'bad' && /After Reject, tracking keys are still/.test(f.text)), 'finding: storage after reject');
assert(r.findings.some((f) => /strictly necessary/.test(f.text) && /AWSALB/.test(f.text) && f.level === 'info'), 'AWSALB is called necessary, not tracking');
ok('a site that ignores Reject: found and explained');

r = await run('good');
assert(r.ok && r.before.google.gcs.join() === 'G100' && !r.before.services.length, `good site starts denied (${JSON.stringify(r.before.google)})`);
assert(r.afterReject.google.gcs.join() === 'G100', 'good site stays denied after Reject');
assert(!r.findings.some((f) => f.level === 'bad'), `no bad finding (${r.findings.map((f) => f.level + ': ' + f.text).join(' | ')})`);
assert(r.findings.some((f) => f.level === 'ok' && /Reject button/.test(f.text)), 'Reject button on first layer is ok');
ok('a Consent Mode site that respects Reject: clean');

r = await run('noreject');
assert(r.banner.found && !r.banner.reject && r.banner.accept && !r.afterReject, 'no Reject on first layer, no second visit');
assert(r.findings.some((f) => f.level === 'bad' && /no Reject button/.test(f.text)), 'finding: no Reject on first layer');
ok('banner without Reject on the first layer: flagged');

await browser.close();
console.log(`\nAll ${step} checks passed.`);
