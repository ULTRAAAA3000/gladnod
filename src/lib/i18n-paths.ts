/**
 * Pages that exist in more than one language, for hreflang links. Each row is one page:
 * its English path and its German and French versions. A language left out has no version.
 * Kept apart from the views so layout.ts can read it without an import cycle.
 */
export type SiteLang = 'en' | 'de' | 'fr';

export const LANG_PAGES: Partial<Record<SiteLang, string>>[] = [
  { en: '/', de: '/de', fr: '/fr' },
  { en: '/gdpr-cookie-banner', de: '/de/dsgvo-cookie-banner', fr: '/fr/bandeau-cookies-rgpd' },
  { en: '/alternatives/cookiebot', de: '/de/cookiebot-alternative', fr: '/fr/alternative-cookiebot' },
  { en: '/docs/wordpress', de: '/de/cookie-banner-wordpress', fr: '/fr/bandeau-cookies-wordpress' },
];

/** Language versions of a page, or null when it has only one. */
export function alternatesOf(path: string): Partial<Record<SiteLang, string>> | null {
  return LANG_PAGES.find((row) => Object.values(row).includes(path)) || null;
}
