import { BROWSER_UA, fetchPage, isBlockPage } from './scanner';

/**
 * Which site builder or CMS runs a site, read from its home page HTML.
 *
 * Used to point WordPress, Joomla and Drupal owners to our plugin before they paste the snippet by hand.
 * Only clear markers count (the generator tag, the CMS's own asset folders), and when we can't see the
 * page (bot protection, error page, timeout) we say nothing rather than guess.
 */
export type Platform = 'wordpress' | 'joomla' | 'drupal' | 'shopify' | 'webflow' | 'framer' | 'wix' | 'squarespace';

/** Platforms we have a plugin or module for: the dashboard recommends it over the hand-pasted snippet. */
export const PLUGIN_PLATFORMS: Platform[] = ['wordpress', 'joomla', 'drupal'];

const GENERATOR: [RegExp, Platform][] = [
  [/wordpress|woocommerce/, 'wordpress'], [/joomla/, 'joomla'], [/drupal/, 'drupal'], [/webflow/, 'webflow'],
  [/framer/, 'framer'], [/wix\.com/, 'wix'], [/squarespace/, 'squarespace'], [/shopify/, 'shopify'],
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

/** Open the home page and detect the platform. Gives up quietly (null) after `ms` or when the page is hidden. */
export async function sniffPlatform(domain: string, ms = 5000): Promise<Platform | null> {
  const work = (async () => {
    try {
      const page = await fetchPage(new URL(`https://${domain}/`), domain, BROWSER_UA, true);
      if (!page || !page.html || isBlockPage(page)) return null;
      return detectPlatform(page.html);
    } catch { return null; }
  })();
  return Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/** What the dashboard should treat as the site's platform: the banner's own report wins, then our detection. */
export function platformOf(s: { platform?: string | null; detected_pf?: string | null }): string | null {
  return s.platform && s.platform !== 'other' ? s.platform : s.detected_pf || null;
}
