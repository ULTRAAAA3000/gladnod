// Platform detection: the real module, bundled, against small pages, headers, cookies and DNS answers modelled on real sites.
import { execFileSync } from 'child_process';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const dir = mkdtempSync(join(tmpdir(), 'gn-pf-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from '${process.cwd()}/src/lib/platform';`);
const out = join(dir, 'out.mjs');
execFileSync('npx', ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', '--loader:.sql=text', '--loader:.js=text', `--outfile=${out}`, '--log-level=error'], { stdio: 'inherit' });
const { detectPlatform, detectFromHeaders, detectRendered, platformFromDns, platformOf, siteRoot, isPlatform, PLATFORM_NAMES } = await import(out);

let n = 0;
const eq = (got, want, m) => { if (got !== want) throw new Error(`${m}: got ${got}, want ${want}`); console.log(`  ✓ ${++n}. ${m}`); };
const page = (headBits, body = '<p>Hello</p>') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Shop</title>${headBits}</head><body>${body}</body></html>`;

// HTML: generator tags and each system's own assets
eq(detectPlatform(page('<meta name="generator" content="WordPress 6.7.1">')), 'wordpress', 'WordPress generator tag');
eq(detectPlatform(page('<link rel="stylesheet" href="https://x.eu/wp-content/themes/astra/style.css">')), 'wordpress', 'WordPress theme stylesheet (no generator, removed by a security plugin)');
eq(detectPlatform(page('<link rel="https://api.w.org/" href="https://x.eu/wp-json/">')), 'wordpress', 'WordPress REST link');
eq(detectPlatform(page('<meta name="generator" content="Joomla! - Open Source Content Management">')), 'joomla', 'Joomla generator');
eq(detectPlatform(page('<script type="application/json" class="joomla-script-options new">{}</script>')), 'joomla', 'Joomla script options');
eq(detectPlatform(page('<script type="application/json" data-drupal-selector="drupal-settings-json">{}</script>')), 'drupal', 'Drupal settings');
eq(detectPlatform(page('<link href="//shop.eu/cdn/shop/t/3/assets/base.css" rel="stylesheet">')), 'shopify', 'Shopify theme asset on the shop domain');
eq(detectPlatform(page('<script>window.Shopify = window.Shopify || {}; Shopify.shop = "x.myshopify.com";</script>')), 'shopify', 'Shopify globals');
eq(detectPlatform('<!DOCTYPE html><html data-wf-page="65a" data-wf-site="65b"><head></head></html>'), 'webflow', 'Webflow html attributes');
eq(detectPlatform(page('<script src="https://framerusercontent.com/sites/abc/script_main.js"></script>')), 'framer', 'Framer');
eq(detectPlatform(page('<link rel="preload" href="https://static.parastorage.com/services/x.js">')), 'wix', 'Wix');
eq(detectPlatform(page('<script src="https://static1.squarespace.com/static/vta/x.js"></script>')), 'squarespace', 'Squarespace');
eq(detectPlatform(page('<link rel="stylesheet" href="https://static.tildacdn.com/css/tilda-grid-3.0.min.css">')), 'tilda', 'Tilda');
eq(detectPlatform(page('<meta name="generator" content="Ghost 5.96">')), 'ghost', 'Ghost generator');
eq(detectPlatform(page('<script>var prestashop = {"cart":{}};</script>')), 'prestashop', 'PrestaShop');
eq(detectPlatform(page('<script type="text/x-magento-init">{}</script>')), 'magento', 'Magento');
eq(detectPlatform(page('<link href="catalog/view/theme/default/stylesheet/stylesheet.css" rel="stylesheet">')), 'opencart', 'OpenCart');
eq(detectPlatform(page('<script src="https://cdn11.bigcommerce.com/s-abc/stencil/x/theme-bundle.main.js"></script>')), 'bigcommerce', 'BigCommerce');
eq(detectPlatform(page('<link rel="stylesheet" href="/typo3temp/assets/css/x.css">')), 'typo3', 'TYPO3');
eq(detectPlatform(page('<script src="/bitrix/js/main/core/core.js"></script>')), 'bitrix', 'Bitrix');
eq(detectPlatform(page('<script id="__NEXT_DATA__" type="application/json">{}</script><script src="/_next/static/chunks/main.js"></script>')), 'nextjs', 'Next.js');
eq(detectPlatform(page('<script src="/_nuxt/entry.js"></script>', '<div id="__nuxt"></div>')), 'nuxt', 'Nuxt');
eq(detectPlatform(page('<meta name="generator" content="Hugo 0.139.0">')), 'hugo', 'Hugo generator');

// Mixed signals: the system that renders the page wins
eq(detectPlatform(page('<script src="/_next/static/chunks/app.js"></script>', '<img src="https://cms.x.eu/wp-content/uploads/2024/hero.jpg">')), 'nextjs', 'headless WordPress behind Next.js is Next.js (our plugin can’t reach it)');
eq(detectPlatform(page('<meta name="generator" content="WordPress 6.7"><script src="/_nuxt/x.js"></script>')), 'wordpress', 'WordPress theme using Vue/Nuxt assets is still WordPress');

// Nothing to go on: stay honest
eq(detectPlatform(page('', '<article>To speed up WordPress, clean /wp-content/uploads/ and read about Shopify.</article>')), null, 'a blog post that mentions WordPress is not WordPress');
eq(detectPlatform(page('', '<a href="https://x.eu/wp-content/uploads/a.pdf">PDF</a>')), null, 'one weak marker alone is not enough');
eq(detectPlatform('<!DOCTYPE html><html><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/challenge-platform/h/b/orchestrate/jsch/v1"></script></body></html>'), null, 'Cloudflare challenge page');
eq(detectPlatform(page('<link rel="stylesheet" href="/css/site.css">')), null, 'hand-written static site');
eq(detectPlatform(''), null, 'empty page');

// Headers and cookies
const H = (o) => new Headers(o);
eq(detectFromHeaders(H({ Link: '<https://x.eu/wp-json/>; rel="https://api.w.org/"' })), 'wordpress', 'WordPress Link header');
eq(detectFromHeaders(H({ 'X-Pingback': 'https://x.eu/xmlrpc.php' })), 'wordpress', 'WordPress X-Pingback');
eq(detectFromHeaders(H({ 'X-Generator': 'Drupal 10 (https://www.drupal.org)' })), 'drupal', 'Drupal X-Generator');
eq(detectFromHeaders(H({ 'X-Sorting-Hat-ShopId': '123' })), 'shopify', 'Shopify header');
eq(detectFromHeaders(H({ Server: 'Pepyaka' })), 'wix', 'Wix server');
eq(detectFromHeaders(H({ Server: 'Squarespace' })), 'squarespace', 'Squarespace server');
eq(detectFromHeaders(H({ 'X-Magento-Tags': 'cms_b' })), 'magento', 'Magento header');
eq(detectFromHeaders(H({ 'X-Powered-By': 'Next.js' })), 'nextjs', 'Next.js powered-by');
eq(detectFromHeaders(H({}), ['PrestaShop-1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d=xyz; path=/']), 'prestashop', 'PrestaShop cookie');
eq(detectFromHeaders(H({}), ['OCSESSID=abc; path=/']), 'opencart', 'OpenCart cookie');
eq(detectFromHeaders(H({}), ['_shopify_y=abc; path=/']), 'shopify', 'Shopify cookie');
eq(detectFromHeaders(H({}), ['wp_woocommerce_session_abc=1']), 'wordpress', 'WooCommerce cookie');
eq(detectFromHeaders(H({ Server: 'cloudflare', 'X-Powered-By': 'PHP/8.3' }), ['PHPSESSID=1', '__cf_bm=x']), null, 'PHP on Cloudflare says nothing');

// Rendered in a real browser (past bot protection)
eq(detectRendered(page(''), H({}), [], ['wordpress']), 'wordpress', 'browser: wp globals');
eq(detectRendered(page('<script src="/wp-includes/js/jquery/jquery.min.js"></script>'), H({}), [], []), 'wordpress', 'browser: rendered HTML');
eq(detectRendered('<html><head><title>Just a moment...</title></head><body>cf-chl wp-content</body></html>', H({}), [], []), null, 'browser still stuck on the challenge');

// DNS
eq(platformFromDns([{ type: 1, data: '23.227.38.65' }]), 'shopify', 'DNS: Shopify A record');
eq(platformFromDns([{ type: 5, data: 'shops.myshopify.com.' }]), 'shopify', 'DNS: Shopify CNAME');
eq(platformFromDns([{ type: 1, data: '198.185.159.144' }]), 'squarespace', 'DNS: Squarespace A record');
eq(platformFromDns([{ type: 5, data: 'cdn1.wixdns.net.' }]), 'wix', 'DNS: Wix CNAME');
eq(platformFromDns([{ type: 5, data: 'proxy-ssl.webflow.com.' }]), 'webflow', 'DNS: Webflow CNAME');
eq(platformFromDns([{ type: 1, data: '31.43.160.6' }]), 'framer', 'DNS: Framer A record');
eq(platformFromDns([{ type: 5, data: 'x.ghost.io.' }]), 'ghost', 'DNS: Ghost(Pro)');
eq(platformFromDns([{ type: 1, data: '104.21.32.1' }, { type: 1, data: '172.67.1.1' }]), null, 'DNS: Cloudflare proxy says nothing');
eq(platformFromDns([{ type: 5, data: 'evilmyshopify.com.' }]), null, 'DNS: look-alike name does not count');

// Helpers
eq(siteRoot('www.wysb.eu'), 'wysb.eu', 'www and the bare domain are the same site');
eq(platformOf({ platform: 'other', detected_pf: 'joomla' }), 'joomla', 'banner said "other": use our detection');
eq(platformOf({ platform: 'shopify', detected_pf: 'wordpress' }), 'shopify', 'banner report wins');
eq(isPlatform('magento') && !isPlatform('__proto__') && !isPlatform('toString'), true, 'only known platforms can be picked');
eq(Object.keys(PLATFORM_NAMES).length >= 30, true, 'names for every platform');
console.log(`\nAll ${n} platform checks passed.`);
