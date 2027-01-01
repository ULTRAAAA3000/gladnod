import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import type { H } from './layout';
import { abs } from './layout';
import { proseShell } from './marketing';
import { breadcrumbs, faqPage } from '../lib/seo';
import { cta, priceLine } from './topics';

/**
 * The blog: research and news. Each post is one indexable page.
 * "external" posts already live at their own /research URL: the blog lists them (card, sitemap entry
 * comes from the topic itself) and never serves a second copy, so no URL is duplicated.
 */
interface Post {
  slug: string;
  title: string;
  description: string;
  /** ISO date of first publication. */
  date: string;
  /** Last change, for dateModified and the sitemap. */
  modified?: string;
  tag: 'Research' | 'News';
  /** Cover image path, 1200x675 (16:9). */
  image: string;
  imageAlt: string;
  /** Path of a page that already exists elsewhere; the card links there. */
  external?: string;
  body?: (env: Env) => H;
  faq?: [string, H][];
}

const RIVAL_TABLE: [string, string, string][] = [
  ['Lite', 'up to 50', '$8 → $10'],
  ['Small', 'up to 350', '$16 → $20'],
  ['Medium', 'up to 3,500', '$34 → $43'],
  ['Large', 'up to 7,000', '$56 → $70'],
  ['Extra Large', 'over 7,000', '$96 → $120'],
];

export const POSTS: Post[] = [
  {
    slug: 'cookiebot-price-increase-2026',
    title: 'Cookiebot raised its USD prices by about 25%: what it means and how to switch',
    description: 'Cookiebot CMP Premium costs about 25% more per domain for customers billed in US dollars from 30 November 2026. The numbers, who is affected, an honest comparison and how to switch.',
    date: '2027-01-01',
    tag: 'News',
    image: '/img/blog/cookiebot-price.png',
    imageAlt: 'Cookiebot Medium plan: $34 per month becomes $43 per month for customers billed in US dollars.',
    faq: [
      ['Did Cookiebot raise prices for everyone?', html`<p>No. Cookiebot says the increase applies to customers billed in US dollars, whatever their country. Its support article says pricing is set “per billing currency, not per country”, so customers billed in euros are not part of this increase.</p>`],
      ['When does the new price start?', html`<p>Monthly plans pay the new price on every invoice issued from 30 November 2026. Annual plans move to it at the next yearly invoice; a yearly invoice already issued is not changed.</p>`],
      ['Can I cancel without a penalty?', html`<p>Cookiebot’s article says to contact its Support to discuss your options, including discounts and cancelling. Ask before you switch.</p>`],
      ['Will my consent records move with me?', html`<p>No. Consent records stay in Cookiebot. Download the log before you cancel and keep it for as long as your retention policy says. Our <a href="/migrate/cookiebot">switching guide</a> shows where the download is.</p>`],
    ],
    body: (env) => html`
<p class="lede">If you pay for Cookiebot in US dollars, your bill went up by about a quarter with invoices issued from 30 November 2026. Here are the exact numbers, who is affected, where Cookiebot is still the better pick, and how to move to Gladnod in an afternoon if you decide to.</p>
<h2>What Cookiebot announced</h2>
<p>Cookiebot’s <a href="https://support.cookiebot.com/hc/en-us/articles/31389099992732-Cookiebot-CMP-price-increase-for-USD-customers" rel="nofollow noopener" target="_blank">support article</a> says list prices for Cookiebot CMP Premium rise 25% per domain per month, excluding VAT, for customers billed in US dollars. It applies to invoices issued from 30 November 2026 (UTC). Customers were emailed on 29 October 2026.</p>
<ul>
  <li><b>Monthly plans:</b> the new price is on every invoice from 30 November 2026.</li>
  <li><b>Annual plans:</b> you move to the new price at your next yearly invoice.</li>
  <li><b>Who is affected:</b> USD billing, “regardless of country”. The rule is per billing currency, so a European company invoiced in dollars pays the new price, and a customer billed in euros is not in this announcement.</li>
</ul>
<h2>The new prices per domain, per month</h2>
<table class="compare"><thead><tr><th>Cookiebot plan</th><th>Subpages</th><th>Before → after (USD, excl. VAT)</th></tr></thead><tbody>
${RIVAL_TABLE.map(([a, b, c]) => html`<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`)}
</tbody></table>
<p class="muted">From Cookiebot’s announcement and <a href="https://www.cookiebot.com/en/pricing/" rel="nofollow noopener" target="_blank">pricing page</a>, checked 1 January 2027. The Medium plan works out to about 26%, not exactly 25%, because of rounding. Cookiebot also has a free plan for one domain up to 50 subpages, and lists lower prices when billed yearly.</p>
<p>Two things make the bill hard to predict. The plan follows your <b>subpage count</b>, so a site that grows moves up a tier by itself. And the price is <b>per domain</b>, so ten client sites are ten subscriptions.</p>
<h2>Where Cookiebot is still the better choice</h2>
<ul>
  <li><b>You show personalised ads through AdSense or Ad Manager in Europe.</b> That needs a Google-certified banner with IAB TCF. Cookiebot has it. Gladnod does not have it yet.</li>
  <li><b>You need a long track record or a large enterprise set of integrations.</b> Cookiebot has been around for years and many auditors know it.</li>
  <li><b>You fit the free plan.</b> One domain with up to 50 subpages costs nothing with Cookiebot, and the price increase does not touch it.</li>
  <li><b>You are billed in euros.</b> This increase is not about you.</li>
</ul>
<h2>Where Gladnod differs</h2>
<table class="compare"><thead><tr><th></th><th>Cookiebot (Premium)</th><th>Gladnod</th></tr></thead><tbody>
<tr><td>Price model</td><td>Per domain, in tiers by subpages</td><td>One flat price per site</td></tr>
<tr><td>Price</td><td>$10 to $120 a month per domain, by subpages</td><td>${priceLine(env)}</td></tr>
<tr><td>Limits</td><td>Subpage count decides the tier</td><td>No pageview or subpage limits</td></tr>
<tr><td>Google Consent Mode v2</td><td>Yes</td><td>Yes, all four signals denied by default</td></tr>
<tr><td>Consent log</td><td>Yes</td><td>Yes, CSV export, no IP addresses</td></tr>
<tr><td>Global Privacy Control</td><td>Check their docs</td><td>Yes</td></tr>
<tr><td>IAB TCF for ad networks</td><td>Yes</td><td>Not yet</td></tr>
<tr><td>Many client sites</td><td>One subscription per domain</td><td>Agency plans: up to 25 sites for €39 a month, up to 50 for €69</td></tr>
</tbody></table>
<p class="muted">Gladnod prices are ours, Cookiebot’s come from its own pages. Conversions between dollars and euros are approximate. See the full <a href="/alternatives/cookiebot">Cookiebot alternative comparison</a> and our <a href="/best-cookie-consent-tools">best consent tools by use case</a>, which lists other options too.</p>
<h2>How to switch without losing your records</h2>
<ol>
  <li><b>Ask Cookiebot first.</b> Their article invites you to contact Support about discounts and cancelling. It costs nothing to ask.</li>
  <li><b>Download your consent log.</b> In the Cookiebot Manager: User Consents, pick the domain and the time range, Download Log. Keep the file as long as your retention policy says.</li>
  <li><b>Scan the site.</b> The free <a href="/scanner">cookie scanner</a> lists every cookie and tracker, and shows the Cookiebot script.</li>
  <li><b>Create a Gladnod site</b> and set the categories. They are the same four: necessary, preferences, analytics, marketing.</li>
  <li><b>Swap the script.</b> Remove the Cookiebot tag, paste the Gladnod snippet as the first tag in the head, and convert blocked tags with the converter in the <a href="/migrate/cookiebot">Cookiebot switching guide</a>.</li>
  <li><b>Test, then cancel.</b> Reload the site, reject everything, and confirm the scanner shows no trackers before consent. Cancel Cookiebot once the new banner is live.</li>
</ol>
<p>This guide is general information, not legal advice. Moving a banner does not change your obligations, so check the result in the scanner before you cancel the old one.</p>
${cta(env, 'Try Gladnod free')}`,
  },
  {
    slug: 'google-fonts-embeds',
    title: 'Google Fonts and embeds on European websites',
    description: 'Fonts and embeds loaded from third parties on 2,153 European websites: Google Fonts on 24%, and 84% of those sites show no consent tool.',
    date: '2026-12-26',
    tag: 'Research',
    image: '/img/research/fonts-countries.png',
    imageAlt: 'Bar chart of the share of sites loading Google Fonts per country, from Germany 5% to Greece 37%.',
    external: '/research/google-fonts-embeds-european-websites',
  },
  {
    slug: 'cookie-banners-consent-mode',
    title: 'Which cookie banners do European sites use, and do they set Consent Mode?',
    description: 'We read the code of 2,153 European home pages: 16% show a known consent tool, 42% have a Google tag, and many set Consent Mode late or not at all.',
    date: '2026-12-26',
    tag: 'Research',
    image: '/img/research/cmp-brands.png',
    imageAlt: 'Bar chart of consent tools found in the page code: Cookiebot 4.6%, OneTrust 2.8%, Didomi 2.0%, Usercentrics 1.6%, CookieYes 1.5%.',
    external: '/research/cookie-banners-consent-mode-europe',
  },
  {
    slug: 'tracker-index',
    title: 'Tracker Index: trackers on European websites, country by country',
    description: 'One table with the share of sites with a tracker, a tracker and no consent tool, Google Fonts and a consent tool, for 18 European countries.',
    date: '2026-12-26',
    tag: 'Research',
    image: '/img/research/countries.png',
    imageAlt: 'Bar chart of the share of sites with a tracker in the page code per country, from Germany 17% to Greece 48%.',
    external: '/tracker-index',
  },
  {
    slug: 'european-website-trackers',
    title: 'We read the code of 1,393 European websites: 31% have a tracker in it',
    description: 'The first study: 31% of 1,393 ordinary European websites have an analytics or ad tracker in the page code, and 24% show no consent tool next to it.',
    date: '2026-12-25',
    tag: 'Research',
    image: '/img/research/headline.png',
    imageAlt: 'Bar chart. 31% of 1,393 European websites have an analytics or ad tracker in the page code.',
    external: '/research/european-website-trackers',
  },
];

const sorted = () => [...POSTS].sort((a, b) => b.date.localeCompare(a.date));
export const postPath = (p: Post) => p.external ?? `/blog/${p.slug}`;
/** Paths of posts that are served by the blog itself (the rest already have a page and a sitemap entry). */
export const BLOG_PATHS = ['/blog', ...POSTS.filter((p) => !p.external).map((p) => `/blog/${p.slug}`)];
export const blogLastmod = (path: string) => POSTS.find((p) => `/blog/${p.slug}` === path)?.modified ?? POSTS.find((p) => `/blog/${p.slug}` === path)?.date ?? sorted()[0].date;

const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const BLOG_DESC = 'Research on cookies, trackers and consent on European websites, plus news and guides from Gladnod.';

export function blogIndex(env: Env, user: SessionUser | null) {
  const posts = sorted();
  return proseShell(env, user, 'Blog', html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / Blog</nav>
<h1>Blog</h1>
<p class="lede">Research on cookies, trackers and consent on European websites, plus news and guides. Every number comes with its method.</p>
<div class="post-grid">
${posts.map((p, i) => html`<a class="post-card${i === 0 ? ' post-lead' : ''}" href="${postPath(p)}">
  <img src="${p.image}" alt="${p.imageAlt}" width="1200" height="675"${i === 0 ? '' : ' loading="lazy"'}>
  <span class="post-meta"><span class="chip${p.tag === 'News' ? ' ok' : ''}">${p.tag}</span> <time datetime="${p.date}">${fmt(p.date)}</time></span>
  <h2>${p.title}</h2>
  <p>${p.description}</p>
</a>`)}
</div>
<p class="muted"><a href="/blog/feed.xml">RSS feed</a></p>`, BLOG_DESC, undefined, {
    path: '/blog',
    fullTitle: `Blog: cookie and tracker research | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Blog', '/blog']]), {
      '@type': 'Blog', name: `${env.APP_NAME} blog`, url: abs(env, '/blog'), description: BLOG_DESC, inLanguage: 'en',
      publisher: { '@id': abs(env, '/#org') },
      blogPost: posts.map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: abs(env, postPath(p)), datePublished: p.date, image: abs(env, p.image) })),
    }],
  });
}

export function blogPost(env: Env, user: SessionUser | null, slug: string) {
  const p = POSTS.find((o) => o.slug === slug && !o.external);
  if (!p?.body) return null;
  const path = `/blog/${p.slug}`;
  return proseShell(env, user, p.title, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/blog">Blog</a> / ${p.tag}</nav>
<h1>${p.title}</h1>
<p class="muted updated"><time datetime="${p.date}">${fmt(p.date)}</time>${p.modified ? html`, updated <time datetime="${p.modified}">${fmt(p.modified)}</time>` : ''}</p>
<p><img src="${p.image}" alt="${p.imageAlt}" width="1200" height="675" style="max-width:100%;height:auto;border-radius:14px"></p>
${p.body(env)}
${p.faq ? html`<h2>Questions</h2><div class="faq">${p.faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>` : ''}
<p><a href="/blog">← All posts</a></p>`, p.description, undefined, {
    path,
    fullTitle: `${p.title.length > 58 ? p.title.slice(0, 55).replace(/\s+\S*$/, '') + '…' : p.title} | ${env.APP_NAME}`,
    ogTitle: p.title,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Blog', '/blog'], [p.title, path]]), {
      '@type': 'BlogPosting', headline: p.title, description: p.description, url: abs(env, path), inLanguage: 'en',
      datePublished: p.date, dateModified: p.modified ?? p.date, image: abs(env, p.image),
      mainEntityOfPage: abs(env, path), author: { '@id': abs(env, '/#org') }, publisher: { '@id': abs(env, '/#org') },
    }, ...(p.faq ? [faqPage(p.faq)] : [])],
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function blogFeed(env: Env) {
  const items = sorted().map((p) => `  <item><title>${esc(p.title)}</title><link>${abs(env, postPath(p))}</link><guid>${abs(env, postPath(p))}</guid><pubDate>${new Date(`${p.date}T09:00:00Z`).toUTCString()}</pubDate><description>${esc(p.description)}</description></item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${esc(env.APP_NAME)} blog</title><link>${abs(env, '/blog')}</link><description>${esc(BLOG_DESC)}</description><language>en</language>
${items}
</channel></rss>
`;
}
