import type { Env } from '../env';
import { abs } from '../views/layout';
import { billingOn } from './plans';

/** schema.org building blocks for JSON-LD. Keep claims here identical to what the page shows. */

export const organization = (env: Env) => ({
  '@type': 'Organization',
  '@id': abs(env, '/#org'),
  name: env.APP_NAME,
  url: abs(env, '/'),
  logo: abs(env, '/logo-512.png'),
  description: 'Gladnod makes a cookie consent banner (CMP) with a flat price per site, run by AKERR-SHY s.r.o. in the Czech Republic.',
  foundingDate: '2026-12',
  areaServed: 'Worldwide',
  // Official profiles only: AI assistants and search engines use these to tie mentions to one entity.
  sameAs: ['https://mastodon.social/@gladnod', 'https://bsky.app/profile/gladnod.bsky.social'],
});

export const website = (env: Env) => ({
  '@type': 'WebSite',
  '@id': abs(env, '/#website'),
  name: env.APP_NAME,
  url: abs(env, '/'),
  publisher: { '@id': abs(env, '/#org') },
  inLanguage: 'en',
});

export const softwareApp = (env: Env, description: string) => ({
  '@type': 'SoftwareApplication',
  '@id': abs(env, '/#app'),
  name: env.APP_NAME,
  url: abs(env, '/'),
  description,
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'Cookie consent management',
  operatingSystem: 'Web',
  image: abs(env, '/og.png'),
  publisher: { '@id': abs(env, '/#org') },
  featureList: [
    'GDPR cookie consent banner', 'Google Consent Mode v2', 'Microsoft UET consent mode and Clarity Consent API v2', 'Global Privacy Control', 'Consent log with CSV export',
    'Cookie scanner with weekly rescans', 'Cookie policy page generated from the scan', 'Automatic blocking of known trackers', 'Video and map placeholders until consent', 'Rules by region (opt-in, opt-out, no banner)', 'Custom CSS', '13 languages', 'WordPress, Joomla and Drupal plugins', 'Google Tag Manager template', 'Free public cookie scanner and Consent Mode v2 checker',
  ],
  offers: billingOn(env)
    ? [
      { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'EUR' },
      { '@type': 'Offer', name: 'Per site', price: '4', priceCurrency: 'EUR', description: 'A month for each site' },
      { '@type': 'Offer', name: 'Agency', price: '39', priceCurrency: 'EUR', description: 'A month for up to 25 sites' },
      { '@type': 'Offer', name: 'Agency 50', price: '69', priceCurrency: 'EUR', description: 'A month for up to 50 sites' },
    ]
    : { '@type': 'Offer', name: 'Public beta', price: '0', priceCurrency: 'EUR' },
});

/** Strips tags from a short HTML answer, for FAQ structured data. */
export const plain = (h: unknown) => String(h).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

export const faqPage = (items: [string, unknown][]) => ({
  '@type': 'FAQPage',
  mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })),
});

export const breadcrumbs = (env: Env, trail: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(env, path) })),
});

export const article = (env: Env, path: string, headline: string, description: string, modified: string) => ({
  '@type': 'TechArticle',
  headline,
  description,
  url: abs(env, path),
  inLanguage: 'en',
  dateModified: modified,
  author: { '@id': abs(env, '/#org') },
  publisher: { '@id': abs(env, '/#org') },
  image: abs(env, '/og.png'),
});

/** Date shown as lastmod / dateModified for content pages. Bump when their text changes. */
export const CONTENT_UPDATED = '2026-12-26';

/** Step-by-step guide, for HowTo structured data. Step bodies are short HTML. */
export const howTo = (env: Env, path: string, name: string, steps: [string, unknown][]) => ({
  '@type': 'HowTo',
  name,
  url: abs(env, path),
  step: steps.map(([title, body], i) => ({ '@type': 'HowToStep', position: i + 1, name: title, text: plain(body) })),
});
