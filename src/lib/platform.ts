import { BROWSER_UA, fetchPage, isBlockPage, type Page } from './scanner';

/**
 * Which CMS, site builder, shop system or framework runs a site, so the dashboard can show the one install
 * route that fits instead of a generic choice.
 *
 * Evidence comes from, in order of trust:
 *  1. the home page HTML (generator tag, the system's own asset folders and globals) and response headers/cookies,
 *  2. a few addresses only one system answers (/wp-json/, /administrator/…), for pages hidden behind bot protection,
 *  3. DNS: hosted builders ask customers to point the domain at their own servers (Shopify, Squarespace, Wix…),
 *     which also works when the page itself is behind a firewall.
 * Every signal is something only that system produces. When nothing clear shows up we return null and the
 * dashboard says honestly that it could not tell, rather than guessing.
 */
export type Platform =
  | 'wordpress' | 'joomla' | 'drupal' | 'shopify' | 'webflow' | 'framer' | 'wix' | 'squarespace' | 'tilda' | 'ghost'
  | 'hubspot' | 'prestashop' | 'magento' | 'opencart' | 'bigcommerce' | 'shopware'
  | 'typo3' | 'craft' | 'bitrix' | 'weebly' | 'jimdo' | 'duda' | 'webnode' | 'godaddy' | 'strikingly' | 'carrd' | 'blogger'
  | 'nextjs' | 'nuxt' | 'gatsby' | 'astro' | 'sveltekit' | 'hugo' | 'jekyll' | 'eleventy' | 'docusaurus';

export const PLATFORM_NAMES: Record<string, string> = {
  wordpress: 'WordPress', joomla: 'Joomla', drupal: 'Drupal', shopify: 'Shopify', webflow: 'Webflow', framer: 'Framer',
  wix: 'Wix', squarespace: 'Squarespace', tilda: 'Tilda', ghost: 'Ghost', hubspot: 'HubSpot CMS', prestashop: 'PrestaShop',
  magento: 'Magento (Adobe Commerce)', opencart: 'OpenCart', bigcommerce: 'BigCommerce', shopware: 'Shopware', typo3: 'TYPO3',
  craft: 'Craft CMS', bitrix: '1C-Bitrix', weebly: 'Weebly (Square Online)', jimdo: 'Jimdo', duda: 'Duda', webnode: 'Webnode',
  godaddy: 'GoDaddy Website Builder', strikingly: 'Strikingly', carrd: 'Carrd', blogger: 'Blogger', nextjs: 'Next.js', nuxt: 'Nuxt',
  gatsby: 'Gatsby', astro: 'Astro', sveltekit: 'SvelteKit', hugo: 'Hugo', jekyll: 'Jekyll', eleventy: 'Eleventy', docusaurus: 'Docusaurus',
};

/** Platforms we have a plugin or module for: the dashboard recommends it over the hand-pasted snippet. */
export const PLUGIN_PLATFORMS: Platform[] = ['wordpress', 'joomla', 'drupal'];

export const isPlatform = (s: unknown): s is Platform => typeof s === 'string' && Object.hasOwn(PLATFORM_NAMES, s);

/** <meta name="generator"> content → platform. The generator tag is written by the system itself. */
const GENERATOR: [RegExp, Platform][] = [
  [/wordpress|woocommerce/, 'wordpress'], [/joomla/, 'joomla'], [/drupal/, 'drupal'], [/webflow/, 'webflow'],
  [/framer/, 'framer'], [/wix\.com/, 'wix'], [/squarespace/, 'squarespace'], [/shopify/, 'shopify'],
  [/^ghost\b/, 'ghost'], [/tilda/, 'tilda'], [/prestashop/, 'prestashop'], [/magento/, 'magento'], [/opencart/, 'opencart'],
  [/shopware/, 'shopware'], [/typo3/, 'typo3'], [/craft cms/, 'craft'], [/bitrix/, 'bitrix'], [/weebly/, 'weebly'],
  [/jimdo/, 'jimdo'], [/webnode/, 'webnode'], [/strikingly/, 'strikingly'], [/^blogger\b/, 'blogger'], [/hubspot/, 'hubspot'],
  [/^hugo\b/, 'hugo'], [/^jekyll\b/, 'jekyll'], [/^eleventy\b/, 'eleventy'], [/^astro\b/, 'astro'], [/docusaurus/, 'docusaurus'],
  [/^gatsby\b/, 'gatsby'], [/^nuxt\b/, 'nuxt'], [/next\.js/, 'nextjs'], [/go ?daddy|starfield/, 'godaddy'], [/duda/, 'duda'],
];

/**
 * Markers in the HTML, each with a weight. Asset folders are only matched inside src/href attributes, so a link or a
 * blog post that mentions them doesn't count. Strong markers (5) are the system's own code; weak ones (2) can also show
 * up on another system (a headless Next.js site that shows images from a WordPress back end, say), so a strong marker
 * of something else beats them.
 * The page is a stranger's: every pattern must stay linear. [^<>] stops at the next tag, and two open-ended parts in one pattern are bounded.
 */
const A = `(?:src|href|data-src|srcset)=["'][^"']*`;
const MARKERS: [RegExp, Platform, number][] = [
  [new RegExp(`${A}/wp-(?:includes|content/(?:themes|plugins))/`, 'i'), 'wordpress', 5],
  [/<link[^<>]+rel=["']https:\/\/api\.w\.org\/["']/i, 'wordpress', 5],
  [new RegExp(`${A}/wp-content/uploads/`, 'i'), 'wordpress', 2],
  [new RegExp(`${A}/media/(?:system/js|jui/|vendor/joomla|templates/site/)`, 'i'), 'joomla', 5],
  [/class=["'][^"']*joomla-script-options|<script[^<>]{1,500}type=["']application\/json["'][^<>]{1,500}joomla-script-options/i, 'joomla', 5],
  [/data-drupal-selector=|drupalSettings|data-drupal-link|(?:src|href)=["'][^"']*\/(?:core\/misc\/drupal|sites\/default\/files\/|core\/themes\/)/i, 'drupal', 5],
  [/cdn\.shopify\.com\/s\/files|Shopify\.shop\s*=|window\.Shopify\s*=|\/cdn\/shop\/(?:files|t)\//, 'shopify', 5],
  [/<html[^<>]+data-wf-(?:site|page)=/i, 'webflow', 5],
  [/(?:src|href)=["'][^"']*(?:assets|uploads)-global\.website-files\.com/i, 'webflow', 4],
  [/framerusercontent\.com|__framer-badge-container|data-framer-hydrate/, 'framer', 5],
  [/static\.wixstatic\.com|static\.parastorage\.com|wixBiSession|<meta[^<>]+wix-/, 'wix', 5],
  [/static1\.squarespace\.com|SQUARESPACE_CONTEXT|assets\.squarespace\.com/, 'squarespace', 5],
  [new RegExp(`${A}(?:tildacdn\\.(?:com|net|pro)|static\\.tildacdn)`, 'i'), 'tilda', 5],
  [/class=["'][^"']*\bt-records\b/i, 'tilda', 4],
  [/(?:src|href)=["'][^"']*\/(?:ghost\/api\/|public\/ghost(?:-[a-z]+)?\.(?:min\.)?(?:js|css))|data-ghost=|<meta[^<>]+ghost-/i, 'ghost', 4],
  [/js(?:-eu1)?\.hs-scripts\.com|\.hubspotusercontent(?:-[a-z0-9]+)?\.(?:net|com)\/hubfs|<meta[^<>]+hubspot|hs-sites\.com/i, 'hubspot', 3],
  [/var\s+prestashop\s*=|prestashop\s*=\s*\{|(?:src|href)=["'][^"']*\/themes\/[^"'\/]+\/assets\/(?:cache\/)?(?:js\/)?(?:core|theme)\.js/i, 'prestashop', 5],
  [/(?:src|href)=["'][^"']{0,500}\/static\/(?:version\d+\/)?frontend\/[^"']{1,500}\/(?:requirejs|mage)\b|data-mage-init=|x-magento-init|Magento_\w+\//, 'magento', 5],
  [/(?:src|href)=["'][^"']*catalog\/view\/(?:theme|javascript)\/|index\.php\?route=(?:common|product|checkout)\//i, 'opencart', 5],
  [/cdn11\.bigcommerce\.com|window\.BCData\s*=|stencil-utils/, 'bigcommerce', 5],
  [/(?:src|href)=["'][^"']*\/bundles\/storefront\//i, 'shopware', 4],
  [/(?:src|href)=["'][^"']*\/typo3(?:conf|temp)\//i, 'typo3', 5],
  [/(?:src|href)=["'][^"']*\/cpresources\//i, 'craft', 4],
  [/(?:src|href)=["'][^"']*\/bitrix\/(?:js|templates|cache)\/|BX\.setJSList|BX\.message\(/, 'bitrix', 5],
  [/editmysite\.com|weebly\.com\/weebly\//, 'weebly', 5],
  [/assets\.jimstatic\.com|jimdoData/i, 'jimdo', 4],
  [/irp\.cdn-website\.com|dmAlbum|dudamobile|window\._dm_/, 'duda', 4],
  [/(?:src|href)=["'][^"']*\.webnode\.(?:com|page)\//, 'webnode', 4],
  [/img\d?\.wsimg\.com\/(?:blobby|isteam)/, 'godaddy', 4],
  [/\sdata-ux=["']/, 'godaddy', 2],
  [/static-assets\.strikinglycdn\.com|s-?strikingly/, 'strikingly', 4],
  [/(?:src|href)=["'][^"']*(?:blogger\.com\/static|blogblog\.com)|<b:skin|www\.blogger\.com\/feeds/, 'blogger', 5],
  [/id=["']__NEXT_DATA__["']|self\.__next_f\.push|(?:src|href)=["'][^"']*\/_next\/static\//, 'nextjs', 4],
  [/window\.__NUXT__|id=["']__nuxt["']|(?:src|href)=["'][^"']*\/_nuxt\//, 'nuxt', 4],
  [/id=["']___gatsby["']|(?:src|href)=["'][^"']*\/page-data\/app-data\.json/, 'gatsby', 4],
  [/<astro-island\b|(?:src|href)=["'][^"']*\/_astro\//, 'astro', 4],
  [/data-sveltekit-|(?:src|href)=["'][^"']*\/_app\/immutable\//, 'sveltekit', 4],
];

/** Score each platform from the generator tag and HTML markers; the best score of 4 or more wins. */
function scoreHtml(html: string): Map<Platform, number> {
  const score = new Map<Platform, number>();
  const add = (p: Platform, n: number) => score.set(p, (score.get(p) || 0) + n);
  if (!html) return score;
  const head = html.slice(0, 600_000);
  for (const m of head.matchAll(/<meta\b[^<>]*>/gi)) {
    const tag = m[0];
    if (!/name=["']?generator/i.test(tag)) continue;
    const content = (/content=["']([^"']*)/i.exec(tag)?.[1] || '').toLowerCase().trim();
    const hit = GENERATOR.find(([re]) => re.test(content));
    if (hit) add(hit[1], 10);
  }
  for (const [re, p, n] of MARKERS) if (re.test(head)) add(p, n);
  return score;
}

/** Response headers and cookie names that only one system sends. */
function scoreHeaders(h: Headers, cookies: string[] = []): Map<Platform, number> {
  const score = new Map<Platform, number>();
  const add = (p: Platform, n = 6) => score.set(p, Math.max(score.get(p) || 0, n));
  const get = (k: string) => (h.get(k) || '').toLowerCase();
  if (/rel="?https:\/\/api\.w\.org\/?"?/i.test(h.get('Link') || '') || h.has('X-Pingback')) add('wordpress');
  const gen = `${get('X-Generator')} ${get('X-Content-Encoded-By')} ${get('X-Powered-CMS')} ${get('X-Powered-By')}`;
  if (gen.includes('drupal') || h.has('X-Drupal-Cache') || h.has('X-Drupal-Dynamic-Cache')) add('drupal');
  if (gen.includes('joomla')) add('joomla');
  if (gen.includes('wordpress') || gen.includes('wp engine') || gen.includes('wpe')) add('wordpress');
  if (gen.includes('bitrix')) add('bitrix');
  if (gen.includes('typo3')) add('typo3');
  if (gen.includes('craft cms')) add('craft');
  if (gen.includes('prestashop')) add('prestashop');
  if (gen.includes('shopware')) add('shopware');
  if (/\bnext\.js\b/.test(gen) || h.has('X-Nextjs-Cache') || h.has('X-Nextjs-Prerender') || h.has('X-Nextjs-Stale-Time')) add('nextjs', 4);
  if (/\bnuxt\b/.test(gen)) add('nuxt', 4);
  if (h.has('X-ShopId') || h.has('X-Shopify-Stage') || h.has('X-Sorting-Hat-Shopid')) add('shopify');
  if (h.has('X-Wix-Request-Id') || get('Server') === 'pepyaka' || get('Server').startsWith('pepyaka/')) add('wix');
  if (get('Server') === 'squarespace') add('squarespace');
  if (get('Server').startsWith('framer')) add('framer');
  if (h.has('X-Hs-Hub-Id') || h.has('X-Hs-Cache-Config') || h.has('X-Hs-Content-Id')) add('hubspot');
  if (h.has('X-Ghost-Cache-Status') || h.has('Ghost-Fastly')) add('ghost');
  if (h.has('X-Magento-Cache-Debug') || h.has('X-Magento-Tags') || h.has('X-Magento-Cache-Control')) add('magento');
  if (h.has('X-Bc-Storefront') || h.has('X-Bc-Apigw-Request-Id')) add('bigcommerce');
  if (get('Server').includes('tilda')) add('tilda');
  if (h.has('X-Jimdo-Instance') || h.has('X-Jimdo-Wid')) add('jimdo');
  const names = cookies.map((c) => c.split('=')[0].trim());
  for (const n of names) {
    if (/^(?:wordpress_|wp-settings-|wp_woocommerce_session_|woocommerce_)/.test(n)) add('wordpress', 5);
    else if (/^PrestaShop-[0-9a-f]{32}$/i.test(n)) add('prestashop', 5);
    else if (n === 'OCSESSID') add('opencart', 5);
    else if (/^_shopify_[a-z]+$/.test(n)) add('shopify', 5);
    else if (n === 'SHOP_SESSION_TOKEN' || n === 'fornax_anonymousId') add('bigcommerce', 5);
    else if (/^BITRIX_SM_/.test(n)) add('bitrix', 5);
    else if (n === 'sw-context-token') add('shopware', 5);
    else if (/^SESS[0-9a-f]{32}$|^SSESS[0-9a-f]{32}$/.test(n)) add('drupal', 4);
    else if (n === 'X-Magento-Vary' || n === 'mage-cache-sessid' || n === 'mage-cache-storage') add('magento', 5);
    else if (n === 'ghost-members-ssr') add('ghost', 5);
    else if (n === 'CraftSessionId') add('craft', 5);
    else if (n === 'fe_typo_user') add('typo3', 5);
  }
  return score;
}

const merge = (...maps: Map<Platform, number>[]) => {
  const out = new Map<Platform, number>();
  for (const m of maps) for (const [k, v] of m) out.set(k, (out.get(k) || 0) + v);
  return out;
};

/**
 * Frameworks (Next.js, Nuxt…) are what the browser sees, but a CMS that renders the page wins: a WordPress theme
 * built with Vue is still WordPress, where our plugin works. A CMS only seen through weak markers (images served from
 * a headless WordPress) loses to a framework, because our plugin can't reach that front end.
 */
const FRAMEWORKS = new Set<Platform>(['nextjs', 'nuxt', 'gatsby', 'astro', 'sveltekit', 'hugo', 'jekyll', 'eleventy', 'docusaurus']);

function best(score: Map<Platform, number>): Platform | null {
  let top: Platform | null = null, n = 0;
  for (const [p, v] of score) {
    const bonus = FRAMEWORKS.has(p) ? 0 : 0.5; // on a tie, the CMS or builder wins over the framework it uses
    if (v + bonus > n) { top = p; n = v + bonus; }
  }
  return top && n >= 4 ? top : null;
}

export function detectPlatform(html: string): Platform | null {
  return best(scoreHtml(html));
}

export function detectFromHeaders(h: Headers, cookies: string[] = []): Platform | null {
  return best(scoreHeaders(h, cookies));
}

export const detectFromPage = (p: Page) => best(merge(scoreHtml(p.html), scoreHeaders(p.headers, p.setCookies)));

/** A page rendered in a real browser: its HTML after scripts ran, headers, cookies and the window globals that were set. */
export function detectRendered(html: string, headers: Headers, cookies: string[], globals: string[]): Platform | null {
  const visible = html && !isBlockPage({ status: 200, html });
  const g = new Map<Platform, number>(globals.filter(isPlatform).map((p) => [p, 6]));
  return best(merge(visible ? scoreHtml(html) : new Map(), scoreHeaders(headers, cookies), g));
}

const PROBES: [string, Platform, (p: Page) => boolean][] = [
  ['/wp-json/', 'wordpress', (p) => p.status === 200 && p.type.includes('json')],
  ['/wp-includes/js/wp-embed.min.js', 'wordpress', (p) => p.status === 200 && p.type.includes('javascript')],
  // Security plugins often close /wp-json/; the login page still loads WordPress's own assets.
  ['/wp-login.php', 'wordpress', (p) => p.status === 200 && detectPlatform(p.html) === 'wordpress'],
  ['/administrator/', 'joomla', (p) => p.status === 200 && detectPlatform(p.html) === 'joomla'],
  ['/core/misc/drupal.js', 'drupal', (p) => p.status === 200 && p.type.includes('javascript')],
  ['/cart.js', 'shopify', (p) => p.status === 200 && p.type.includes('json') && scoreHeaders(p.headers, p.setCookies).has('shopify')],
  ['/ghost/api/admin/site/', 'ghost', (p) => p.status === 200 && p.type.includes('json')],
];

export async function probePlatform(domain: string, ms = 6000): Promise<Platform | null> {
  const work = (async () => {
    const pages = await Promise.all(PROBES.map(([path]) => fetchPage(new URL(`https://${domain}${path}`), siteRoot(domain), BROWSER_UA).catch(() => null)));
    return PROBES.find(([, , ok], i) => pages[i] && ok(pages[i]!))?.[1] ?? null;
  })();
  return Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/* ---------- DNS ---------- */

/** Addresses hosted builders tell customers to point their domain at (from each builder's own "connect a domain" docs). */
const DNS_A: [RegExp, Platform][] = [
  [/^23\.227\.38\.\d+$/, 'shopify'],
  [/^(?:198\.185\.159\.14[4-5]|198\.49\.23\.14[4-5])$/, 'squarespace'],
  [/^185\.230\.63\.\d+$/, 'wix'],
  [/^(?:198\.202\.211\.1|75\.2\.70\.75|99\.83\.190\.102)$/, 'webflow'],
  [/^31\.43\.16[01]\.6$/, 'framer'],
  [/^185\.165\.123\.36$/, 'tilda'],
  [/^192\.0\.78\.(?:24|25)$/, 'wordpress'],
];
const DNS_CNAME: [RegExp, Platform][] = [
  [/(?:^|\.)(?:shops\.)?myshopify\.com\.?$/, 'shopify'],
  [/(?:^|\.)squarespace\.com\.?$/, 'squarespace'],
  [/(?:^|\.)wixdns\.net\.?$/, 'wix'],
  [/(?:^|\.)(?:proxy-ssl\.webflow\.com|cdn\.webflow\.com)\.?$/, 'webflow'],
  [/(?:^|\.)(?:sites\.framer\.app|framer\.website|framer\.app)\.?$/, 'framer'],
  [/(?:^|\.)ghost\.io\.?$/, 'ghost'],
  [/(?:^|\.)(?:tilda\.ws|tildacdn\.com)\.?$/, 'tilda'],
  [/(?:^|\.)(?:hs-sites(?:-eu1)?\.com|sites\.hubspot\.net|hubspot\.net)\.?$/, 'hubspot'],
  [/(?:^|\.)mybigcommerce\.com\.?$/, 'bigcommerce'],
  [/(?:^|\.)(?:wordpress\.com|wpcomstaging\.com)\.?$/, 'wordpress'],
  [/(?:^|\.)ghs\.google\.com\.?$/, 'blogger'],
  [/(?:^|\.)(?:jimdo\.com|jimdosite\.com)\.?$/, 'jimdo'],
  [/(?:^|\.)(?:dudaone\.com|multiscreensite\.com)\.?$/, 'duda'],
  [/(?:^|\.)(?:strikingly(?:dns)?\.com|s\.strikinglydns\.com)\.?$/, 'strikingly'],
  [/(?:^|\.)carrd\.co\.?$/, 'carrd'],
  [/(?:^|\.)webnode\.(?:com|page)\.?$/, 'webnode'],
];

/** Read the platform from public DNS records (DNS over HTTPS); null when the domain points anywhere else. */
export function platformFromDns(answers: { type: number; data: string }[]): Platform | null {
  for (const a of answers) {
    const data = a.data.toLowerCase();
    if (a.type === 5) { const hit = DNS_CNAME.find(([re]) => re.test(data)); if (hit) return hit[1]; }
    if (a.type === 1) { const hit = DNS_A.find(([re]) => re.test(data)); if (hit) return hit[1]; }
  }
  return null;
}

async function dnsLookup(name: string, type: 'A' | 'CNAME'): Promise<{ type: number; data: string }[]> {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, {
    headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) { await res.body?.cancel(); return []; }
  const j = await res.json<{ Answer?: { type: number; data: string }[] }>().catch(() => null);
  return j?.Answer || [];
}

export async function dnsPlatform(domain: string): Promise<Platform | null> {
  const root = siteRoot(domain);
  const names = [...new Set([domain, root, `www.${root}`])];
  try {
    const all = await Promise.all(names.flatMap((n) => [dnsLookup(n, 'A'), dnsLookup(n, 'CNAME')]).map((p) => p.catch(() => [])));
    return platformFromDns(all.flat());
  } catch { return null; }
}

/* ---------- Putting it together ---------- */

/** example.com for www.example.com, so a redirect between the two stays "the same site". */
export const siteRoot = (domain: string) => domain.replace(/^www\./, '');

/**
 * Open the home page and detect the platform: page first, then CMS-only addresses, then DNS.
 * Tries the other of example.com / www.example.com when the first doesn't answer. Gives up quietly (null) after `ms`.
 */
export async function sniffPlatform(domain: string, ms = 9000): Promise<Platform | null> {
  const root = siteRoot(domain);
  const dns = dnsPlatform(domain).catch(() => null);
  const work = (async () => {
    let page: Page | null = null;
    for (const host of [domain, domain === root ? `www.${root}` : root]) {
      page = await fetchPage(new URL(`https://${host}/`), root, BROWSER_UA, true).catch(() => null);
      if (page && page.html && !isBlockPage(page)) break;
    }
    const fromPage = page ? (page.html && !isBlockPage(page) ? detectFromPage(page) : detectFromHeaders(page.headers, page.setCookies)) : null;
    return fromPage || await dns || await probePlatform(domain);
  })().catch(() => null);
  return Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/** What the dashboard should treat as the site's platform: the banner's own report wins, then our detection. */
export function platformOf(s: { platform?: string | null; detected_pf?: string | null }): string | null {
  return s.platform && s.platform !== 'other' ? s.platform : s.detected_pf || null;
}
