import { html } from 'hono/html';
import type { Env } from '../env';
import { sanitizeConfig } from './banner';
import { page } from '../views/layout';
import { limitsFor } from './plans';

/**
 * The cookie policy page of a site. Built on every visit from the site's cookie table and last scan, from fixed
 * text: no one writes it and no AI, so it always matches what the banner lists. Served at /policy/<key>.
 */
const NAMES: Record<string, string> = { necessary: 'Necessary', preferences: 'Preferences', analytics: 'Analytics', marketing: 'Marketing', unknown: 'Not yet classified' };
const WHY: Record<string, string> = {
  necessary: 'These make the site work: keeping you signed in, remembering your choices here, security. They are always on and cannot be switched off.',
  preferences: 'These remember settings such as language and enable features such as chat or maps.',
  analytics: 'These help us understand how visitors use the site, so we can improve it.',
  marketing: 'These show relevant ads and measure campaigns, here and on other sites.',
  unknown: 'We have seen these cookies on the site and are still working out what they are for.',
};
const NOT_LISTED = new Set(['server', 'gladnod', 'wordpress', 'woocommerce', 'shopify']);
const PRIVACY: Record<string, string> = {
  ga4: 'https://policies.google.com/privacy', gtm: 'https://policies.google.com/privacy', gads: 'https://policies.google.com/privacy', maps: 'https://policies.google.com/privacy',
  youtube: 'https://policies.google.com/privacy', recaptcha: 'https://policies.google.com/privacy', gfonts: 'https://policies.google.com/privacy',
  meta: 'https://www.facebook.com/privacy/policy/', hotjar: 'https://www.hotjar.com/legal/policies/privacy/', clarity: 'https://privacy.microsoft.com/privacystatement',
  bing: 'https://privacy.microsoft.com/privacystatement', linkedin: 'https://www.linkedin.com/legal/privacy-policy', tiktok: 'https://www.tiktok.com/legal/page/global/privacy-policy/en',
  pinterest: 'https://policy.pinterest.com/en/privacy-policy', x: 'https://x.com/en/privacy', stripe: 'https://stripe.com/privacy', paypal: 'https://www.paypal.com/privacy',
  vimeo: 'https://vimeo.com/privacy', cloudflare: 'https://www.cloudflare.com/privacypolicy/', turnstile: 'https://www.cloudflare.com/privacypolicy/', cfwa: 'https://www.cloudflare.com/privacypolicy/',
  hubspot: 'https://legal.hubspot.com/privacy-policy', intercom: 'https://www.intercom.com/legal/privacy',
};
const ORDER = ['necessary', 'preferences', 'analytics', 'marketing', 'unknown'];

const dateOf = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,200}\.[A-Za-z]{2,}$/;
export const validPolicyEmail = (v: unknown) => typeof v === 'string' && v.length <= 120 && EMAIL.test(v);

export const policyUrl = (env: Env, key: string) => `${env.APP_URL.replace(/\/$/, '')}/policy/${key}`;

export async function policyPage(env: Env, key: string) {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(key)) return null;
  const s = await env.DB.prepare('SELECT s.id, s.name, s.domain, s.config, s.policy_company, s.policy_email, s.user_id FROM sites s WHERE s.key = ? AND s.policy_on = 1').bind(key).first<any>();
  if (!s) return null;
  const [cookies, scan, owner] = await env.DB.batch([
    env.DB.prepare('SELECT name, category, vendor, purpose, duration, first_seen, last_seen FROM cookies WHERE site_id = ? ORDER BY name LIMIT 300').bind(s.id),
    env.DB.prepare(`SELECT finished_at, result FROM scans WHERE site_id = ? AND status = 'done' ORDER BY started_at DESC LIMIT 1`).bind(s.id),
    env.DB.prepare('SELECT plan FROM users WHERE id = ?').bind(s.user_id),
  ]);
  const cfg = sanitizeConfig(JSON.parse(s.config));
  const list = cookies.results as { name: string; category: string; vendor: string | null; purpose: string | null; duration: string | null; first_seen: number; last_seen: number }[];
  const last = scan.results[0] as { finished_at: number; result: string } | undefined;
  let vendors: { id: string; name: string; category: string }[] = [];
  try { vendors = last ? JSON.parse(last.result).vendors ?? [] : []; } catch { /* old row */ }
  vendors = vendors.filter((v) => !NOT_LISTED.has(v.id));
  const updated = Math.max(last?.finished_at ?? 0, ...list.map((c) => c.last_seen));
  const badge = limitsFor(env, (owner.results[0] as { plan: string } | undefined)?.plan || 'free').badge;
  const who = s.policy_company || s.name || s.domain;
  const url = `https://${s.domain}/`;
  const groups = ORDER.map((k) => [k, list.filter((c) => (ORDER.includes(c.category) ? c.category : 'unknown') === k)] as const).filter(([, l]) => l.length);
  const consent = cfg.mode === 'optout'
    ? 'Cookies other than the necessary ones may be set when you arrive. You can say no, or change your mind, at any time, and we then stop using them.'
    : cfg.mode === 'auto'
      ? 'Where the law asks for your consent, we set cookies other than the necessary ones only after you agree. Elsewhere you can say no at any time.'
      : 'We set cookies other than the necessary ones only after you agree.';

  return page({
    env, title: `Cookie policy | ${s.name || s.domain}`, noindex: true, description: `Which cookies ${s.domain} uses and why.`, bodyClass: 'policy-page',
    body: html`<main id="main" class="prose-page"><div class="wrap prose policy">
<p class="policy-kicker">${s.domain}</p>
<h1>Cookie policy</h1>
<p class="lede">Which cookies <a href="${url}">${s.domain}</a> uses, what they are for, and how to change your choices.</p>
<p class="small muted">Last updated ${dateOf(updated || Date.now())}</p>

<h2>What cookies are</h2>
<p>Cookies are small text files that a website stores in your browser. Some make the site work. Others remember your settings, show us how the site is used, or help show ads. Similar technologies, such as local storage, are covered by this page too.</p>

<h2>Who we are</h2>
<p>${who} runs <a href="${url}">${s.domain}</a>.${s.policy_email ? html` Questions about this page or about your data: <a href="mailto:${s.policy_email}">${s.policy_email}</a>.` : ''}</p>

<h2>Your choices</h2>
<p>${consent}</p>
<ul>
  <li>${cfg.reopen ? 'To change your choice later, use the cookie settings button on this site, usually in a corner of the page.' : 'To change your choice later, clear this site’s cookies and data in your browser, and the banner will ask again.'}</li>
  ${cfg.gpc ? html`<li>If your browser sends the Global Privacy Control signal, we treat it as a request not to use marketing cookies.</li>` : ''}
  <li>You can also block or delete cookies in your browser settings. Parts of the site may then stop working.</li>
</ul>

<h2>The cookies we use</h2>
${groups.length ? groups.map(([k, l]) => html`<h3>${NAMES[k]}</h3><p>${WHY[k]}</p>
<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Provider</th><th>Purpose</th><th>Duration</th></tr></thead><tbody>
${l.map((c) => html`<tr><td><code>${c.name}</code></td><td>${c.vendor || s.domain}</td><td>${c.purpose || '—'}</td><td>${c.duration || '—'}</td></tr>`)}
</tbody></table></div>`) : html`<p>We have not listed any cookies on this site yet.</p>`}

${vendors.length ? html`<h2>Services on this site</h2>
<p>These outside services load on our pages. Each has its own privacy policy.</p>
<ul>${vendors.map((v) => html`<li><b>${v.name}</b> (${NAMES[v.category]?.toLowerCase() || v.category})${PRIVACY[v.id] ? html`: <a href="${PRIVACY[v.id]}" rel="noopener noreferrer">privacy policy</a>` : ''}</li>`)}</ul>` : ''}

<h2>Changes</h2>
<p>This page is updated when the cookies on the site change. The date at the top shows when it was last checked.</p>
${badge ? html`<p class="small muted">Cookie banner and this page by <a href="https://gladnod.cc/" rel="noopener">Gladnod</a>.</p>` : ''}
</div></main>`,
  });
}
