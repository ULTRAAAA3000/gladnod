import { BROWSER_UA, fetchPage, isBlockPage, type Page } from './scanner';

/**
 * Which site builder or CMS runs a site, read from its home page HTML and headers, then from a few CMS-only URLs when the page is hidden.
 *
 * Used to point WordPress, Joomla and Drupal owners to our plugin before they paste the snippet by hand.
 * Only clear markers count (the generator tag, the CMS's own asset folders), and when we can't see the
 * page (bot protection, error page, timeout) we say nothing rather than guess.
 */
export type Platform = 'wordpress' | 'joomla' | 'drupal' | 'shopify' | 'webflow' | 'framer' | 'wix' | 'squarespace' | 'tilda' | 'ghost';

/** Platforms we have a plugin or module for: the dashboard recommends it over the hand-pasted snippet. */
export const PLUGIN_PLATFORMS: Platform[] = ['wordpress', 'joomla', 'drupal'];

const GENERATOR: [RegExp, Platform][] = [
  [/wordpress|woocommerce/, 'wordpress'], [/joomla/, 'joomla'], [/drupal/, 'drupal'], [/webflow/, 'webflow'],
  [/framer/, 'framer'], [/wix\.com/, 'wix'], [/squarespace/, 'squarespace'], [/shopify/, 'shopify'],
  [/^ghost\b/, 'ghost'], [/tilda/, 'tilda'],
];

/** Asset paths and inline markers, checked only in src/href attributes or known globals so a stray link doesn't count. */
const MARKERS: [RegExp, Platform][] = [
  [/(?:src|href)=["'][^"']*\/wp-(?:content|includes)\//i, 'wordpress'],
  [/<link[^>]+rel=["']https:\/\/api\.w\.org\/["']/i, 'wordpress'],
  [/(?:src|href)=["'][^"']*\/media\/(?:system\/js|jui\/|vendor\/joomla|templates\/site\/)/i, 'joomla'],
  [/class=["'][^"']*joomla-script-options|<script[^>]+type=["']application\/json["'][^>]+joomla-script-options/i, 'joomla'],
  [/data-drupal-selector=|drupalSettings|(?:src|href)=["'][^"']*\/(?:sites\/default\/files|core\/misc)\/drupal/i, 'drupal'],
  [/cdn\.shopify\.com\/s\/files|Shopify\.shop\s*=/, 'shopify'],
  [/<html[^>]+data-wf-site=/i, 'webflow'],
  [/framerusercontent\.com|__framer-badge-container/, 'framer'],
  [/static\.wixstatic\.com|wixBiSession/, 'wix'],
  [/static1\.squarespace\.com|SQUARESPACE_CONTEXT/, 'squarespace'],
  [/(?:src|href)=["'][^"']*tildacdn\.com|class=["'][^"']*\bt-records\b/i, 'tilda'],
];

export function detectPlatform(html: string): Platform | null {
  if (!html) return null;
  const head = html.slice(0, 400_000);
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/name=["']?generator/i.test(tag)) continue;
    const content = (/content=["']([^"']*)/i.exec(tag)?.[1] || '').toLowerCase();
    for (const [re, p] of GENERATOR) if (re.test(content)) return p;
  }
  for (const [re, p] of MARKERS) if (re.test(head)) return p;
  return null;
}

export function detectFromHeaders(h: Headers): Platform | null {
  if (/rel="?https:\/\/api\.w\.org\/?"?/i.test(h.get('Link') || '')) return 'wordpress';
  const generator = `${h.get('X-Generator') || ''} ${h.get('X-Content-Encoded-By') || ''}`.toLowerCase();
  if (generator.includes('drupal') || h.has('X-Drupal-Cache') || h.has('X-Drupal-Dynamic-Cache')) return 'drupal';
  if (generator.includes('joomla')) return 'joomla';
  if (h.has('X-ShopId') || h.has('X-Shopify-Stage')) return 'shopify';
  if (h.has('X-Wix-Request-Id')) return 'wix';
  return null;
}

export const detectFromPage = (p: Page) => detectPlatform(p.html) || detectFromHeaders(p.headers);

const PROBES: [string, Platform, (p: Page) => boolean][] = [
  ['/wp-json/', 'wordpress', (p) => p.status === 200 && p.type.includes('json')],
  ['/wp-includes/js/wp-embed.min.js', 'wordpress', (p) => p.status === 200 && p.type.includes('javascript')],
  // Security plugins often close /wp-json/; the login page still loads WordPress's own assets.
  ['/wp-login.php', 'wordpress', (p) => p.status === 200 && detectPlatform(p.html) === 'wordpress'],
  ['/administrator/', 'joomla', (p) => p.status === 200 && detectPlatform(p.html) === 'joomla'],
  ['/core/misc/drupal.js', 'drupal', (p) => p.status === 200 && p.type.includes('javascript')],
];

export async function probePlatform(domain: string, ms = 6000): Promise<Platform | null> {
  const work = (async () => {
    const pages = await Promise.all(PROBES.map(([path]) => fetchPage(new URL(`https://${domain}${path}`), domain, BROWSER_UA).catch(() => null)));
    return PROBES.find(([, , ok], i) => pages[i] && ok(pages[i]!))?.[1] ?? null;
  })();
  return Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/** Open the home page and detect the platform. Gives up quietly (null) after `ms`. */
export async function sniffPlatform(domain: string, ms = 8000): Promise<Platform | null> {
  const work = (async () => {
    try {
      const page = await fetchPage(new URL(`https://${domain}/`), domain, BROWSER_UA, true);
      if (!page) return null;
      const visible = page.html && !isBlockPage(page);
      return (visible ? detectFromPage(page) : null) || await probePlatform(domain);
    } catch { return null; }
  })();
  return Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/** What the dashboard should treat as the site's platform: the banner's own report wins, then our detection. */
export function platformOf(s: { platform?: string | null; detected_pf?: string | null }): string | null {
  return s.platform && s.platform !== 'other' ? s.platform : s.detected_pf || null;
}
