import type { Env } from '../env';
import { cachedCheck, CMPS, type CheckResult } from '../lib/check';
import { classifyCookie, cookiePattern, VENDORS, type Category } from '../lib/vendors';
import { COOKIES, SERVICE_SLUGS, cookieSlug, slugify } from '../views/cookies';
import { accountOverview, breakdown, rate } from '../lib/insights';
import { siteConnection } from '../lib/integrations';
import { ID_RE } from '../lib/access';
import { DAY, normalizeDomain, now } from '../lib/util';
import { CATEGORY_CONSENT, DISCLAIMER, INSTALL, PLATFORM_IDS, REGIONS, guideFor } from './content';
import type { McpUser } from '../lib/mcp-oauth';

/**
 * Tools of the Claude connector. Every tool only reads. The first six need no account (public information, or a check of a public
 * website: the same scan as the free scanner on gladnod.cc). The last three read the signed-in person's own sites.
 * Results contain only fields we build ourselves or validated names: text found on a scanned page is never passed on.
 */
const BASE = 'https://gladnod.cc';
const MCP_CHECKS_PER_DAY = 400;
const SCAN_WAIT_MS = 25_000;

export interface ToolCtx { env: Env; user: McpUser | null; waitUntil: (p: Promise<unknown>) => void }
export interface ToolOut { text: string; data: Record<string, unknown>; error?: boolean }
interface Tool {
  name: string; title: string; description: string; inputSchema: object; openWorld: boolean; auth: boolean;
  run: (ctx: ToolCtx, args: Record<string, unknown>) => Promise<ToolOut>;
}
const fail = (text: string): ToolOut => ({ text, data: { error: text }, error: true });
const abs = (env: Env) => env.APP_URL.replace(/\/$/, '') || BASE;

/* ---------- Public tools ---------- */

const CAT_LABEL: Record<string, string> = { necessary: 'strictly necessary', preferences: 'preferences', analytics: 'analytics', marketing: 'marketing', unknown: 'unknown' };
const cap = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

async function runScan(ctx: ToolCtx, raw: unknown): Promise<{ result: CheckResult; cached: boolean } | ToolOut> {
  const domain = normalizeDomain(raw);
  if (!domain) return fail('Give a website address such as example.com (a public domain name, without a path).');
  const job = cachedCheck(ctx.env, domain, `mcp:${Math.floor(now() / DAY)}`, MCP_CHECKS_PER_DAY);
  const timer = new Promise<'late'>((r) => setTimeout(() => r('late'), SCAN_WAIT_MS));
  const out = await Promise.race([job, timer]);
  if (out === 'late') {
    // The scan keeps running and is cached when it finishes, so asking again in a minute answers at once.
    ctx.waitUntil(job.catch(() => {}));
    return fail(`The scan of ${domain} is taking longer than usual (slow site or many pages). It keeps running: ask again in about a minute and the saved result is returned immediately.`);
  }
  if ('error' in out) return fail(out.status === 429 ? 'The daily limit for website scans through this connector has been reached. Try again tomorrow, or use the free scanner at https://gladnod.cc/scanner.' : out.error);
  return out;
}

function nextStepsFor(r: CheckResult): string[] {
  const steps: string[] = [];
  const g = guideFor(r.platform);
  if (r.unreadable) return ['The scanner could not read the site (it may block automated visits or be offline). The Gladnod banner collects cookies from real visitors\' browsers, so installing it still works.'];
  if (r.trackers && !r.cmp.length) steps.push(`Install a consent banner that keeps the ${r.trackers} tracking service${r.trackers === 1 ? '' : 's'} off until the visitor agrees.${g ? ` The site looks like ${g.name}: see ${BASE}/docs/${g.slug}.` : ` Install guides: ${BASE}/docs.`}`);
  if (r.cmp.length && r.trackers) steps.push('Open the site in a private window, press Reject on the banner, and check in the browser\'s developer tools (Application, Cookies) that no analytics or marketing cookies were set.');
  if (r.consentMode.google && ['missing', 'v1', 'late'].includes(r.consentMode.status)) steps.push('Fix Google Consent Mode: set the four defaults to denied before any Google tag loads, and send an update when the visitor answers.');
  const early = r.cookies.filter((c) => c.beforeConsent && (c.category === 'analytics' || c.category === 'marketing'));
  if (early.length) steps.push(`The server sets ${early.length} tracking cookie${early.length === 1 ? '' : 's'} on the first visit (${early.slice(0, 4).map((c) => c.name).join(', ')}). Move them behind consent in the tag manager, plugin or server code that sets them.`);
  if (!steps.length) steps.push('Nothing urgent was found on the pages the scanner could read. Scripts added later by JavaScript are invisible to this check, so test the live banner in a private window too.');
  return steps;
}

const scanData = (env: Env, r: CheckResult, cached: boolean) => ({
  domain: r.domain, checkedAt: new Date(r.checkedAt).toISOString(), fromCache: cached, pagesRead: r.pages, readable: !r.unreadable,
  platform: r.platform ?? null,
  consentBanners: r.cmp.map((c) => c.name),
  trackingServices: r.vendors.filter((v) => v.category === 'analytics' || v.category === 'marketing').map((v) => ({ name: v.name, category: v.category, ...(v.slug ? { directoryPage: `${BASE}/services/${v.slug}` } : {}) })),
  otherServices: r.vendors.filter((v) => v.category !== 'analytics' && v.category !== 'marketing').map((v) => ({ name: v.name, category: v.category })),
  cookies: r.cookies.slice(0, 60).map((c) => ({ name: cap(c.name, 48), category: c.category, service: c.vendor ?? null, purpose: c.purpose ?? null, lifetime: c.duration ?? null, setBeforeAnyConsent: Boolean(c.beforeConsent) })),
  cookiesTotal: r.cookies.length,
  googleConsentMode: { googleTagsFound: r.consentMode.google, status: r.consentMode.status, source: r.consentMode.source ?? null, defaults: r.consentMode.defaults, updateCallFound: r.consentMode.update },
  findings: [...r.findings, ...r.modeFindings].map((f) => ({ level: f.level, text: f.text })),
  notes: r.notes,
  nextSteps: nextStepsFor(r),
  limits: 'Reads up to 5 pages of the site\'s HTML. Scripts added later by JavaScript and cookies set only in a real browser are not seen. A scan can say what was found, never that a site is compliant.',
  fullReport: `${BASE}/scanner?domain=${encodeURIComponent(r.domain)}`,
});

const LEVEL_MARK: Record<string, string> = { ok: '[ok]', warn: '[warning]', bad: '[problem]', info: '[info]' };

function scanText(d: ReturnType<typeof scanData>): string {
  const L: string[] = [`Scan of ${d.domain} (${d.fromCache ? 'saved result' : 'fresh'}, ${d.pagesRead} page${d.pagesRead === 1 ? '' : 's'} read${d.platform ? `, looks like ${d.platform}` : ''})`];
  if (!d.readable) L.push('The scanner could not read this site.');
  L.push(`Consent banner: ${d.consentBanners.length ? d.consentBanners.join(', ') : 'none found'}`);
  L.push(`Tracking services (${d.trackingServices.length}): ${d.trackingServices.map((t) => `${t.name} (${t.category})`).join(', ') || 'none found'}`);
  if (d.otherServices.length) L.push(`Other services: ${d.otherServices.map((t) => t.name).join(', ')}`);
  if (d.cookies.length) L.push(`Cookies seen in server responses and known for the services above (${d.cookiesTotal}): ${d.cookies.slice(0, 25).map((c) => `${c.name} [${CAT_LABEL[c.category] || c.category}]`).join(', ')}${d.cookiesTotal > 25 ? ', …' : ''}`);
  if (d.googleConsentMode.googleTagsFound) L.push(`Google Consent Mode: ${d.googleConsentMode.status}${d.googleConsentMode.source ? ` (${d.googleConsentMode.source})` : ''}`);
  L.push('(Cookie names come from the scanned site and are not verified by Gladnod.)', 'Findings:', ...d.findings.map((f) => `- ${LEVEL_MARK[f.level] || ''} ${f.text}`));
  if (d.notes.length) L.push(...d.notes.map((n) => `Note: ${n}`));
  L.push('Next steps:', ...d.nextSteps.map((s) => `- ${s}`), `Limits: ${d.limits}`, `Full report: ${d.fullReport}`);
  return L.join('\n');
}

const scan_website: Tool = {
  name: 'scan_website', title: 'Scan a website for trackers and cookies', openWorld: true, auth: false,
  description: 'Scans a public website (up to 5 pages of its HTML) and reports the tracking services found (analytics, advertising pixels, embeds), the cookies they set, which consent banner is installed, how Google Consent Mode is set up, and what to fix. Same scan as the free scanner at gladnod.cc/scanner. Results are cached for 6 hours.',
  inputSchema: { type: 'object', properties: { domain: { type: 'string', description: 'Website address, for example "example.com" or "https://www.example.com/".' } }, required: ['domain'], additionalProperties: false },
  async run(ctx, a) {
    const r = await runScan(ctx, a.domain);
    if ('text' in r) return r;
    const d = scanData(ctx.env, r.result, r.cached);
    return { text: scanText(d), data: d };
  },
};

const MODE_FIX: Record<string, string> = {
  ok: 'Nothing to fix. Check in Tag Manager that any consent template fires on "Consent Initialization - All Pages".',
  'gtm-template': 'Check in Tag Manager that the consent template fires on "Consent Initialization - All Pages" and that every default is "denied" for the EEA and UK.',
  cmp: 'Open the banner\'s settings and make sure its Google Consent Mode option is switched on, with all four signals defaulting to denied (ad_storage, analytics_storage, ad_user_data, ad_personalization).',
  missing: 'Add a consent default before any Google tag: gtag("consent", "default", { ad_storage: "denied", analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", wait_for_update: 500 }); then send gtag("consent", "update", {...}) when the visitor answers. A consent banner that supports Consent Mode v2 does both; in Tag Manager use a consent template on "Consent Initialization - All Pages".',
  v1: 'Add the two missing signals, ad_user_data and ad_personalization, to the default call (and to the update call). Without them Consent Mode v2 is incomplete for EEA and UK visitors.',
  late: 'Move the consent default above the first Google tag (gtag.js or the Tag Manager snippet) in the page, or fire it from Tag Manager on "Consent Initialization - All Pages".',
  'not-needed': 'No Google tags were found, so there is nothing to set up. If you add Google Analytics or Ads later, set Consent Mode before they load.',
};

const check_consent_mode: Tool = {
  name: 'check_consent_mode', title: 'Check Google Consent Mode v2 on a website', openWorld: true, auth: false,
  description: 'Checks whether a public website sets Google Consent Mode v2 correctly: the four default signals, whether the defaults come before Google tags load, whether an update call exists, and where the setup comes from (page code, a consent banner, or a Tag Manager template). Returns the status and how to fix it.',
  inputSchema: { type: 'object', properties: { domain: { type: 'string', description: 'Website address, for example "example.com".' } }, required: ['domain'], additionalProperties: false },
  async run(ctx, a) {
    const r = await runScan(ctx, a.domain);
    if ('text' in r) return r;
    const c = r.result.consentMode;
    const data = {
      domain: r.result.domain, readable: !r.result.unreadable, googleTagsFound: c.google, tagManagerContainers: c.gtm, status: c.status, source: c.source ?? null,
      defaults: c.defaults, updateCallFound: c.update, waitForUpdate: c.waitForUpdate, urlPassthrough: c.urlPassthrough, adsDataRedaction: c.adsDataRedaction,
      consentBanners: r.result.cmp.map((x) => x.name), findings: r.result.modeFindings.map((f) => ({ level: f.level, text: f.text })), howToFix: MODE_FIX[c.status],
      fromCache: r.cached, fullReport: `${BASE}/consent-mode-checker?domain=${encodeURIComponent(r.result.domain)}`,
    };
    if (r.result.unreadable) return { text: `The scanner could not read ${data.domain}, so Consent Mode could not be checked (the site may block automated visits).`, data };
    const L = [`Google Consent Mode check of ${data.domain}: ${c.status}`, `Google tags found: ${c.google ? `yes${c.gtm.length ? ` (Tag Manager ${c.gtm.join(', ')})` : ''}` : 'no'}`];
    if (Object.keys(c.defaults).length) L.push(`Defaults in the page: ${Object.entries(c.defaults).map(([k, v]) => `${k}=${v}`).join(', ')}`);
    L.push(...data.findings.map((f) => `- ${LEVEL_MARK[f.level]} ${f.text}`), `How to fix: ${data.howToFix}`, `Details: ${data.fullReport}`);
    return { text: L.join('\n'), data };
  },
};

const consentLine = (cat: Category) => CATEGORY_CONSENT[cat];

const lookup_tracking_service: Tool = {
  name: 'lookup_tracking_service', title: 'Look up a tracking service', openWorld: false, auth: false,
  description: 'Looks up a known third-party service by name or script domain (for example "Hotjar", "Meta Pixel", "connect.facebook.net"). Returns its category (analytics, marketing, preferences or necessary), whether it needs consent, the cookies it sets with purpose and lifetime, and how to hold it back until consent. Covers about 60 common services.',
  inputSchema: { type: 'object', properties: { query: { type: 'string', maxLength: 80, description: 'Service name or script host, for example "Hotjar" or "static.hotjar.com".' } }, required: ['query'], additionalProperties: false },
  async run(_ctx, a) {
    const q = String(a.query ?? '').trim().toLowerCase().slice(0, 80);
    if (q.length < 2) return fail('Give at least two characters: a service name such as "Hotjar" or a script host such as "static.hotjar.com".');
    const hits = VENDORS.filter((v) => v.id !== 'server' && v.id !== 'gladnod' && (v.name.toLowerCase().includes(q) || v.id === q || v.urls.some((u) => u.toLowerCase().includes(q) || q.includes(u.toLowerCase())))).slice(0, 5);
    if (!hits.length) return { text: `No service matching "${q}" in the Gladnod directory (about 60 common services). Browse https://gladnod.cc/cookies, or scan the site with scan_website to see what it actually loads.`, data: { matches: [] } };
    const matches = hits.map((v) => ({
      name: v.name, category: v.category, consent: consentLine(v.category),
      cookies: v.cookies.slice(0, 12).map(([name, purpose, lifetime]) => ({ name, purpose, lifetime })),
      note: v.note ?? null,
      howToHoldUntilConsent: v.category === 'necessary' ? 'Not needed: it runs without consent.' : v.hold?.length
        ? `Gladnod can hold its script back automatically (banner designer, "Hold back known trackers"). Manually: change the script tag to type="text/plain" data-gn="${v.category}".`
        : `Change the script tag to type="text/plain" data-gn="${v.category}" so it only runs after the visitor allows ${v.category}; embeds can use data-gn-src.`,
      directoryPage: SERVICE_SLUGS[slugify(v.name)] ? `${BASE}/services/${slugify(v.name)}` : null,
    }));
    const text = matches.map((m) => `${m.name}: ${m.category}. ${m.consent}\n  Cookies: ${m.cookies.map((c) => `${c.name} (${c.lifetime})`).join(', ') || 'none'}${m.note ? `\n  Note: ${m.note}` : ''}\n  Hold back: ${m.howToHoldUntilConsent}`).join('\n');
    return { text, data: { matches } };
  },
};

const explain_cookie: Tool = {
  name: 'explain_cookie', title: 'Explain a cookie by name', openWorld: false, auth: false,
  description: 'Explains a cookie by its exact name (for example "_ga", "_fbp", "PHPSESSID", "_hjSessionUser_123"): which service sets it, its purpose and lifetime, its category and whether it needs consent. Uses the Gladnod cookie directory of about 85 common cookies; unknown names are reported as unknown.',
  inputSchema: { type: 'object', properties: { name: { type: 'string', maxLength: 80, description: 'Cookie name exactly as shown in the browser, for example "_ga_ABC123".' } }, required: ['name'], additionalProperties: false },
  async run(_ctx, a) {
    const name = String(a.name ?? '').trim();
    if (!/^[\x21-\x7E]{1,80}$/.test(name) || /[;,=\s"]/.test(name)) return fail('Give the cookie name exactly as the browser shows it (no spaces, no "=value" part).');
    const c = classifyCookie(name);
    const pattern = cookiePattern(name);
    const entry = pattern ? COOKIES[cookieSlug(pattern)] : undefined;
    const data = {
      name, known: c.category !== 'unknown', category: c.category, service: c.vendor ?? null, purpose: c.purpose ?? null, lifetime: c.duration ?? null,
      matchesPattern: pattern && pattern !== name ? pattern : null, consent: consentLine(c.category as Category),
      directoryPage: entry ? `${BASE}/cookies/${cookieSlug(entry.name)}` : null,
    };
    const text = data.known
      ? `${name}: set by ${data.service}. ${data.purpose}. Lifetime: ${data.lifetime}. Category: ${data.category}. ${data.consent}${data.directoryPage ? `\nMore: ${data.directoryPage}` : ''}`
      : `${name}: not in the Gladnod cookie directory. ${data.consent} A cookie scan of the site (scan_website) shows which script sets it; the name of the plugin or service often appears in the cookie name.`;
    return { text, data };
  },
};

const get_install_guide: Tool = {
  name: 'get_install_guide', title: 'Get install steps for a platform', openWorld: false, auth: false,
  description: 'Returns the steps to put a Gladnod cookie consent banner on a given website platform (WordPress, Shopify, Wix, Squarespace, Webflow, Framer, Joomla, Drupal, Ghost, Tilda, Google Tag Manager, React/Next.js, or plain HTML), including what the plan must allow and how to check it works.',
  inputSchema: { type: 'object', properties: { platform: { type: 'string', enum: PLATFORM_IDS, description: 'The platform the website is built on.' } }, required: ['platform'], additionalProperties: false },
  async run(_ctx, a) {
    const g = INSTALL[String(a.platform)];
    if (!g) return fail(`Unknown platform. Choose one of: ${PLATFORM_IDS.join(', ')}.`);
    const data = { platform: g.name, requires: g.needs ?? null, account: 'A free Gladnod account (https://gladnod.cc/signup). Add the site there to get its snippet or site key.', steps: g.steps, guide: `${BASE}/docs/${g.slug}` };
    return { text: `Gladnod on ${g.name}\nNeeds: a free Gladnod account${g.needs ? `; ${g.needs}` : ''}\n${g.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\nGuide: ${data.guide}`, data };
  },
};

const get_region_requirements: Tool = {
  name: 'get_region_requirements', title: 'Cookie consent rules by region', openWorld: false, auth: false,
  description: 'Summarises what cookie and tracker consent rules ask for in a region: EU/EEA, UK, Switzerland, US, Canada, Brazil or Australia (law, opt-in or opt-out model, key points, and how Gladnod\'s banner modes map to it). Without a region, lists all regions in one line each. General information, not legal advice.',
  inputSchema: { type: 'object', properties: { region: { type: 'string', enum: REGIONS.map((r) => r.id), description: 'Optional region id.' } }, additionalProperties: false },
  async run(_ctx, a) {
    if (a.region === undefined || a.region === '') {
      const data = { regions: REGIONS.map((r) => ({ id: r.id, name: r.name, law: r.law, model: r.model })), disclaimer: DISCLAIMER };
      return { text: `${REGIONS.map((r) => `${r.id} - ${r.name}: ${r.model}`).join('\n')}\n${DISCLAIMER}`, data };
    }
    const r = REGIONS.find((x) => x.id === a.region);
    if (!r) return fail(`Unknown region. Choose one of: ${REGIONS.map((x) => x.id).join(', ')}.`);
    return { text: `${r.name}\nLaw: ${r.law}\nModel: ${r.model}\n${r.points.map((p) => `- ${p}`).join('\n')}\nIn Gladnod: ${r.gladnod}\n${DISCLAIMER}`, data: { ...r, disclaimer: DISCLAIMER } };
  },
};

/* ---------- Owner tools (sign-in, read only) ---------- */

const pct = (x: number) => Math.round(x * 100);

async function ownSite(env: Env, user: McpUser, ref: unknown) {
  const s = String(ref ?? '').trim();
  const domain = normalizeDomain(s);
  if (!s) return null;
  return env.DB.prepare('SELECT id FROM sites WHERE user_id = ? AND (id = ? OR (? IS NOT NULL AND domain = ?))').bind(user.id, ID_RE.test(s) ? s : '', domain, domain).first<{ id: string }>();
}

const siteSummary = (env: Env, s: any) => {
  const conn = siteConnection(s, now());
  return {
    id: s.id, domain: s.domain, name: s.name, client: s.client ?? null,
    bannerPublished: Boolean(s.published_at), installedVia: conn.label, installState: conn.state, installSummary: conn.summary,
    lastAnswerAt: s.last_seen_at ? new Date(s.last_seen_at).toISOString() : null,
    answers30d: { total: s.accept_all + s.reject_all + s.custom, acceptAll: s.accept_all, rejectAll: s.reject_all, custom: s.custom },
    acceptRate30d: s.accept_all + s.reject_all + s.custom ? pct(s.accept_all / (s.accept_all + s.reject_all + s.custom)) : null,
    cookiesWithoutCategory: s.unknown_cookies,
    issues: (s.health as { level: string; text: string }[]).map((h) => ({ level: h.level, text: h.text })),
    dashboard: `${abs(env)}/app/sites/${s.id}`,
  };
};

const list_my_sites: Tool = {
  name: 'list_my_sites', title: 'List my Gladnod sites', openWorld: false, auth: true,
  description: 'Lists the sites in the signed-in person\'s own Gladnod account with install status (is the banner reporting answers), answers in the last 30 days, accept rate, cookies without a category, and open issues. Read only.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  async run(ctx) {
    const o = await accountOverview(ctx.env, ctx.user!.id, 30);
    const sites = o.sites.slice(0, 50).map((s) => siteSummary(ctx.env, s));
    const tot = o.overview.total;
    const data = { account: { plan: ctx.user!.plan }, siteCount: o.sites.length, answers30d: { total: tot.total, acceptAll: tot.all, rejectAll: tot.none, custom: tot.custom }, sites };
    if (!sites.length) return { text: 'This Gladnod account has no sites yet. Add one at ' + abs(ctx.env) + '/app, or use get_install_guide for the install steps.', data };
    const L = [`${sites.length} site${sites.length === 1 ? '' : 's'} in this account (last 30 days: ${tot.total} visitor answers).`];
    for (const s of sites) L.push(`- ${s.domain}: ${s.installState} (${s.installSummary}) | answers ${s.answers30d.total}${s.acceptRate30d === null ? '' : `, accept ${s.acceptRate30d}%`}${s.issues.length ? ` | ${s.issues.map((i) => i.text).join(' ')}` : ''}`);
    return { text: L.join('\n'), data };
  },
};

const get_site_report: Tool = {
  name: 'get_site_report', title: 'Get a report for one of my sites', openWorld: false, auth: true,
  description: 'Reports on one of the signed-in person\'s own sites, by domain or site id: install status, consent answers per week with accept, reject and custom counts, breakdown by country and device (aggregated counts only, no individual visitor records), the latest cookie scan summary, and open issues. Read only.',
  inputSchema: { type: 'object', properties: { site: { type: 'string', maxLength: 253, description: 'Domain (example.com) or site id from list_my_sites.' }, days: { type: 'integer', enum: [7, 14, 30], default: 30, description: 'Period for the counts.' } }, required: ['site'], additionalProperties: false },
  async run(ctx, a) {
    const days = [7, 14, 30].includes(Number(a.days)) ? Number(a.days) : 30;
    const own = await ownSite(ctx.env, ctx.user!, a.site);
    if (!own) return fail('No site with that domain or id in this account. Use list_my_sites to see the available sites.');
    const [o, br, scan] = await Promise.all([
      accountOverview(ctx.env, ctx.user!.id, days, [own.id]), breakdown(ctx.env, [own.id], days),
      ctx.env.DB.prepare(`SELECT started_at, pages, result FROM scans WHERE site_id = ? AND status = 'done' AND result IS NOT NULL ORDER BY started_at DESC LIMIT 1`).bind(own.id).first<{ started_at: number; pages: number; result: string }>(),
    ]);
    const s = o.sites[0];
    const sum = siteSummary(ctx.env, s);
    const total = s.accept_all + s.reject_all + s.custom;
    const weekly = (w: { all: number; none: number; custom: number; total: number }) => ({ answers: w.total, acceptRate: w.total ? pct(rate(w)) : null });
    let lastScan: any = null;
    if (scan) {
      try {
        const r = JSON.parse(scan.result);
        lastScan = { at: new Date(scan.started_at).toISOString(), pagesRead: scan.pages, trackingServices: (r.vendors ?? []).filter((v: any) => v.category === 'analytics' || v.category === 'marketing').map((v: any) => ({ name: String(v.name).slice(0, 60), category: v.category })), unreadable: Boolean(r.unreadable) };
      } catch { /* old row */ }
    }
    const data = {
      ...sum, periodDays: days,
      answers: { total, acceptAll: s.accept_all, rejectAll: s.reject_all, custom: s.custom },
      thisWeek: weekly(s.week.cur), lastWeek: weekly(s.week.prev),
      daily: o.overview.series.filter((d) => d.all + d.none + d.custom > 0).map((d) => ({ day: d.day, acceptAll: d.all, rejectAll: d.none, custom: d.custom })),
      topCountries: br.countries.slice(0, 8).map((c) => ({ country: c.val, answers: c.total, acceptRate: c.total ? pct(c.accept_all / c.total) : null })),
      devices: br.devices.map((d) => ({ device: d.val, answers: d.total, acceptRate: d.total ? pct(d.accept_all / d.total) : null })),
      lastScan,
    };
    const L = [`${data.domain}: ${data.installState} (${data.installSummary})`, `Last ${days} days: ${total} answers: ${s.accept_all} accept all, ${s.reject_all} reject all, ${s.custom} custom${total ? ` (accept rate ${data.acceptRate30d}%)` : ''}.`,
      `This week ${data.thisWeek.answers} answers${data.thisWeek.acceptRate === null ? '' : ` (accept ${data.thisWeek.acceptRate}%)`}; the week before ${data.lastWeek.answers}${data.lastWeek.acceptRate === null ? '' : ` (accept ${data.lastWeek.acceptRate}%)`}.`];
    if (data.topCountries.length) L.push(`Top countries: ${data.topCountries.map((c) => `${c.country} ${c.answers}`).join(', ')}.`);
    if (data.devices.length) L.push(`Devices: ${data.devices.map((d) => `${d.device} ${d.answers}`).join(', ')}.`);
    if (lastScan) L.push(`Last scan ${lastScan.at.slice(0, 10)}: ${lastScan.trackingServices.length} tracking services${lastScan.trackingServices.length ? ` (${lastScan.trackingServices.map((t: any) => t.name).join(', ')})` : ''}.`);
    L.push(data.issues.length ? `Issues: ${data.issues.map((i) => i.text).join(' ')}` : 'No open issues.', `Dashboard: ${data.dashboard}`);
    return { text: L.join('\n'), data };
  },
};

const get_site_cookies: Tool = {
  name: 'get_site_cookies', title: 'Get the cookie list of one of my sites', openWorld: false, auth: true,
  description: 'Returns the cookie list of one of the signed-in person\'s own sites, by domain or site id: each cookie with category, service, purpose, lifetime and how it was found (scan, visitor browsers or added by hand), with cookies that still have no category listed first. Read only.',
  inputSchema: { type: 'object', properties: { site: { type: 'string', maxLength: 253, description: 'Domain (example.com) or site id from list_my_sites.' } }, required: ['site'], additionalProperties: false },
  async run(ctx, a) {
    const own = await ownSite(ctx.env, ctx.user!, a.site);
    if (!own) return fail('No site with that domain or id in this account. Use list_my_sites to see the available sites.');
    const [site, rows] = await Promise.all([
      ctx.env.DB.prepare('SELECT domain FROM sites WHERE id = ?').bind(own.id).first<{ domain: string }>(),
      ctx.env.DB.prepare(`SELECT name, category, vendor, purpose, duration, source, last_seen FROM cookies WHERE site_id = ? ORDER BY CASE category WHEN 'unknown' THEN 0 ELSE 1 END, category, name LIMIT 150`).bind(own.id).all<any>(),
    ]);
    const total = (await ctx.env.DB.prepare('SELECT COUNT(*) AS n FROM cookies WHERE site_id = ?').bind(own.id).first<{ n: number }>())?.n ?? 0;
    const cookies = rows.results.map((c) => ({ name: cap(String(c.name), 80), category: c.category, service: c.vendor ?? null, purpose: c.purpose ?? null, lifetime: c.duration ?? null, foundBy: c.source, lastSeen: new Date(c.last_seen).toISOString().slice(0, 10) }));
    const byCat: Record<string, number> = {};
    for (const c of cookies) byCat[c.category] = (byCat[c.category] || 0) + 1;
    const data = { domain: site!.domain, total, shown: cookies.length, byCategory: byCat, cookies, manage: `${abs(ctx.env)}/app/sites/${own.id}/cookies` };
    const text = total
      ? `${site!.domain}: ${total} cookies${total > cookies.length ? ` (first ${cookies.length} shown)` : ''}. ${Object.entries(byCat).map(([k, v]) => `${k} ${v}`).join(', ')}.\n${cookies.map((c) => `- ${c.name} [${c.category}]${c.service ? ` ${c.service}` : ''}${c.purpose ? `: ${c.purpose}` : ''}${c.lifetime ? ` (${c.lifetime})` : ''}`).join('\n')}\nManage: ${data.manage}`
      : `${site!.domain} has no cookies in its list yet. Run a scan from the dashboard (${data.manage}) or wait for visitors to answer the banner.`;
    return { text, data };
  },
};

export const TOOLS: Tool[] = [scan_website, check_consent_mode, lookup_tracking_service, explain_cookie, get_install_guide, get_region_requirements, list_my_sites, get_site_report, get_site_cookies];
export const PROTECTED = new Set(TOOLS.filter((t) => t.auth).map((t) => t.name));
export const toolDefs = () => TOOLS.map((t) => ({
  name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema,
  annotations: { title: t.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: t.openWorld },
}));
export { CMPS };
