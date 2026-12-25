/**
 * Plain-text facts for the Claude connector's guide tools: how to install the banner per platform and what each region's
 * cookie rules ask for. Written by hand and kept short. Not legal advice, and the answers say so.
 */

export interface InstallGuide { name: string; slug: string; needs?: string; steps: string[] }

const KEY_STEP = 'Copy your snippet from the Gladnod dashboard: open the site, then "Install & stats", then Copy. It is one line: <script src="https://gladnod.cc/s/YOUR-KEY.js"></script>.';
const AFTER = 'Open the site in a private window: the banner should show. Google tags follow Consent Mode on their own. To hold back other trackers until the visitor says yes, turn on "Hold back known trackers" in the banner designer, or mark scripts with type="text/plain" data-gn="analytics" (or "marketing").';

export const INSTALL: Record<string, InstallGuide> = {
  wordpress: { name: 'WordPress', slug: 'wordpress', steps: [
    'In WordPress open Plugins, Add New, search for "Gladnod Cookie Consent", then Install Now and Activate.',
    'Open Settings, Gladnod, and press "Connect to Gladnod". Sign in or create a free account and allow the connection: the site is added and the banner is on, with nothing to copy.',
    'If the admin is not on https, paste the snippet from your Gladnod dashboard into the key field instead.',
    'The plugin puts the banner first in <head>, holds back trackers that other plugins add until consent, and passes the choice to the WP Consent API (WooCommerce and Site Kit follow it).'] },
  shopify: { name: 'Shopify', slug: 'shopify', steps: [KEY_STEP,
    'In Shopify admin open Online Store, Themes. Next to the live theme choose the three dots, Edit code.',
    'Open layout/theme.liquid, paste the snippet on the line right after <head>, and Save.',
    'Turn off Shopify\'s own cookie banner under Settings, Customer privacy, so visitors do not see two.', AFTER] },
  wix: { name: 'Wix', slug: 'wix', needs: 'A premium plan with a connected domain (Wix allows custom code only there).', steps: [KEY_STEP,
    'In the site dashboard open Settings, Development & integrations, Custom code (in some accounts Settings, Advanced, Custom Code) and choose Add Custom Code.',
    'Paste the snippet. Name: Gladnod. Add to: All pages, load once. Place in: Head. Apply.',
    'Turn off Wix\'s own cookie banner under Settings, Privacy & cookies.', AFTER] },
  squarespace: { name: 'Squarespace', slug: 'squarespace', needs: 'A plan with Code Injection (Core, Plus or Advanced; on older plans Business and Commerce).', steps: [KEY_STEP,
    'Open Settings, Developer tools, Code injection (older menus: Settings, Advanced, Code Injection).',
    'Paste the snippet at the very top of Header and Save.',
    'Turn off Squarespace\'s own cookie banner under Settings, Cookies & visitor data.', AFTER] },
  webflow: { name: 'Webflow', slug: 'webflow', steps: [
    'With the app: open gladnod.cc/webflow (or install Gladnod from the Webflow Apps Marketplace), pick the site, paste the snippet, then publish the site.',
    'By hand (needs a paid site plan for custom code): ' + KEY_STEP,
    'In Webflow open Site settings, Custom code, Head code, paste the snippet at the very top, Save, then Publish.', AFTER] },
  framer: { name: 'Framer', slug: 'framer', steps: [
    'With the plugin: in Framer open Plugins, search "Gladnod Cookie Consent", paste your snippet, press Add banner and publish.',
    'By hand: ' + KEY_STEP,
    'In Framer open Site settings, Custom code, place it at the start of <head> on all pages, then publish.', AFTER] },
  joomla: { name: 'Joomla', slug: 'joomla', steps: [
    'Download the plugin from https://gladnod.cc/downloads/plg_system_gladnod.zip. In Joomla open System, Install, Extensions and upload the file.',
    'Open System, Manage, Plugins, search "Gladnod", open "System - Gladnod Cookie Consent", paste your snippet (or site key), set Status to Enabled and save.', AFTER] },
  drupal: { name: 'Drupal', slug: 'drupal', steps: [
    'Install the module: composer require drupal/gladnod, then enable it under Extend. Until it is on drupal.org, download https://gladnod.cc/downloads/gladnod-drupal.zip and unpack it into modules/custom/.',
    'Open Configuration, System, Gladnod Cookie Consent, paste your snippet and save.', AFTER] },
  ghost: { name: 'Ghost', slug: 'ghost', steps: [KEY_STEP,
    'In Ghost Admin open Settings, Code injection, Open.', 'Paste the snippet at the very top of Site header and Save.', AFTER] },
  tilda: { name: 'Tilda', slug: 'tilda', needs: 'A paid Tilda plan (custom code in the HEAD section).', steps: [KEY_STEP,
    'Open the project: Site settings, More (Insert code), HTML code for the HEAD section, Edit code.',
    'Paste the snippet at the very top, save, then Publish all pages.', AFTER] },
  gtm: { name: 'Google Tag Manager', slug: 'gtm', steps: [
    'In Tag Manager open the container: Tags, New, Tag Configuration, "Discover more tag types in the Community Template Gallery", search "Gladnod" and add it. (Alternative: import template.tpl from https://github.com/ULTRAAAA3000/gladnod-gtm-template under Templates, Tag Templates, New, Import.)',
    'Paste your site key: the part of the snippet between /s/ and .js.',
    'Keep every default on Denied for the EU and UK. For a US opt-out setup add a region row US with everything Granted.',
    'Trigger: "Consent Initialization - All Pages". Save and Submit the container.',
    'Do not also paste the snippet into the page when you use the template.'] },
  react: { name: 'React and Next.js', slug: 'react', steps: [
    'Install: npm install gladnod',
    'Next.js (App Router): in app/layout.tsx add <Script src="https://gladnod.cc/s/YOUR-KEY.js" strategy="beforeInteractive" /> from next/script inside <body>.',
    'React (Vite, Remix and others): import { GladnodBanner, ConsentGate, CookieSettingsButton, useConsent } from "gladnod/react" and render <GladnodBanner siteKey="YOUR-KEY" />.',
    'Wrap embeds in <ConsentGate category="marketing">; useConsent() returns the visitor\'s choice or null before they answer.'] },
  html: { name: 'Any website (plain HTML)', slug: 'html', steps: [KEY_STEP,
    'Paste it as the first thing inside <head> on every page, before Google Tag Manager, gtag.js or any other tag.', AFTER] },
};
export const PLATFORM_IDS = Object.keys(INSTALL);

/** Maps what the scanner reports as the platform name to a guide. */
export function guideFor(platform: string | null | undefined): InstallGuide | null {
  const p = (platform || '').toLowerCase();
  for (const g of Object.values(INSTALL)) if (p.includes(g.name.toLowerCase().split(' ')[0])) return g;
  return null;
}

export interface Region { id: string; name: string; law: string; model: string; points: string[]; gladnod: string }

export const REGIONS: Region[] = [
  { id: 'eu', name: 'European Union and EEA', law: 'ePrivacy Directive Art. 5(3) (national cookie laws) with the GDPR',
    model: 'Opt-in: consent before any cookie or similar technology that is not strictly necessary.',
    points: ['"Reject all" must be as easy as "Accept all" (same layer, similar prominence).', 'No pre-ticked boxes; scrolling or continuing to browse is not consent.', 'Consent must be specific per purpose, provable (keep a record) and as easy to withdraw as to give.',
      'Strictly necessary cookies (cart, login, security) need no consent but should be listed in the cookie policy.', 'Google Ads and Analytics for EEA visitors expect Consent Mode v2 (four signals, including ad_user_data and ad_personalization).',
      'Fines come from national data protection authorities (up to EUR 20 million or 4% of turnover under the GDPR); regulators such as the CNIL and the Italian Garante have issued cookie-banner decisions.'],
    gladnod: 'Opt-in mode. Equal Accept and Reject buttons are the default.' },
  { id: 'uk', name: 'United Kingdom', law: 'PECR with the UK GDPR (and the Data (Use and Access) Act 2025 amendments)',
    model: 'Opt-in for non-essential cookies, with a growing list of exemptions.',
    points: ['Same shape as the EU: clear information and prior consent for non-essential cookies; rejecting must be as easy as accepting (the ICO has said so in its guidance and enforcement).',
      'The Data (Use and Access) Act 2025 widens the exemptions for some low-risk uses such as statistical analytics; check the ICO\'s current guidance for which parts are in force.', 'Google Consent Mode v2 expectations apply to UK visitors as well.'],
    gladnod: 'Opt-in mode (visitors in European time zones, including the UK, get the opt-in banner in automatic mode).' },
  { id: 'switzerland', name: 'Switzerland', law: 'Revised Federal Act on Data Protection (FADP, 2023) and the Telecommunications Act',
    model: 'Transparency and a right to object; opt-in is the safe choice, and it is required for visitors who are in the EU.',
    points: ['Visitors must be told about cookies and be able to refuse them.', 'A site that serves EU visitors is also in the scope of the EU rules.'],
    gladnod: 'Treated like the EU (opt-in) in automatic mode.' },
  { id: 'us', name: 'United States', law: 'No federal cookie law. State privacy laws (California CCPA/CPRA, Colorado, Connecticut, Virginia, Texas and others) plus some state wiretap claims.',
    model: 'Opt-out: notice, and a way to opt out of sale/sharing and targeted advertising. Sensitive data needs opt-in.',
    points: ['Several states require honouring the Global Privacy Control (GPC) browser signal as an opt-out.', 'A visible "Your Privacy Choices" or "Do Not Sell or Share" link is expected where the law applies.',
      'California wiretap (CIPA) lawsuits over trackers that fire before any notice are a real risk for sites with California visitors.', 'Which laws apply depends on the business\'s size and the data it handles; thresholds differ by state.'],
    gladnod: 'Opt-out notice mode outside Europe in automatic mode; GPC is honoured and logged.' },
  { id: 'canada', name: 'Canada', law: 'PIPEDA (federal), Quebec Law 25, CASL for electronic messages',
    model: 'Mostly implied consent with an opt-out for non-sensitive tracking; Quebec requires opt-in for tracking technologies.',
    points: ['Quebec Law 25: technology that can identify, locate or profile a person must be off by default and switched on by the visitor.', 'Outside Quebec, tell visitors and let them opt out of tracking used for advertising.'],
    gladnod: 'Automatic mode cannot tell Quebec from the rest of Canada by time zone; to be safe for Quebec visitors, set the site to opt-in.' },
  { id: 'brazil', name: 'Brazil', law: 'LGPD with the ANPD cookie guidance (2022)',
    model: 'Consent (or another legal basis) for non-necessary cookies; a banner with granular choices is the expected practice.',
    points: ['Pre-ticked options and "accept only" banners are discouraged by the ANPD guidance.', 'Provide a clear cookie policy and a way to change the choice later.'],
    gladnod: 'Opt-in mode in automatic mode.' },
  { id: 'australia', name: 'Australia', law: 'Privacy Act 1988 (Australian Privacy Principles); no cookie-specific consent law',
    model: 'No prior-consent rule for cookies; notice and fair handling apply when cookies collect personal information.',
    points: ['A privacy policy that explains tracking is expected.', 'Reform of the Privacy Act is in progress, so check for changes.'],
    gladnod: 'Opt-out notice mode (or no banner) is common here; opt-in is a cautious choice if the site also serves the EU or UK.' },
];

export const DISCLAIMER = 'General information from Gladnod, last reviewed December 2026. It is not legal advice: laws and regulator guidance change, so confirm with a lawyer or the regulator for a specific site.';

export const CATEGORY_CONSENT: Record<string, string> = {
  necessary: 'Strictly necessary: no consent needed, but list it in the cookie policy.',
  preferences: 'Preferences: consent needed in the EU, UK and Switzerland (not strictly necessary for what the visitor asked).',
  analytics: 'Analytics: consent needed in the EU, UK and Switzerland. A few regulators (for example the CNIL) exempt tightly configured first-party audience measurement; most tools as normally installed do not qualify.',
  marketing: 'Marketing: always needs consent first in the EU, UK and Switzerland; in several US states visitors can opt out of it.',
  unknown: 'Not in the directory yet: find out what sets it and what it does before deciding on a category.',
};
