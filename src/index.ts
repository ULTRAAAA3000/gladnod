import { LOCAL_PAGES } from './views/i18n';
import { BLOG_PATHS, blogFeed, blogIndex, blogLastmod, blogPost } from './views/blog';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AppEnv, Env } from './env';
import { isPublicEmbed, isSuperadmin, loadSession, rateLimit, requireUser, sameOrigin, securityHeaders } from './lib/security';
import { ARCHIVE_CRON, archiveMaintenance, dailyMaintenance } from './lib/maintenance';
import { billingOn } from './lib/plans';
import { ensureSchema } from './lib/schema';
import { loadBeta } from './lib/plans';
import authApi from './routes/auth';
import sitesApi from './routes/sites';
import noticesApi from './routes/notices';
import teamApi from './routes/team';
import { siteAccess } from './lib/access';
import billingApi from './routes/billing';
import adminApi from './routes/admin';
import embed from './routes/embed';
import shopifyApp from './routes/shopify';
import webflowApp from './routes/webflow';
import mailHooks from './routes/mailhooks';
import { connectApi, partnerApi } from './routes/partner';
import { claudeConnectPage, connectPage, wordpressConnectPage } from './views/connect';
import { mcpApi, oauthBrowser, oauthDenied, parseAuthRequest } from './routes/mcp';
import { isPartner, validReturn, wpReturn, STATE_RE } from './lib/partner';
import toolsApi from './routes/tools';
import { docsPage, errorPage, landing, notFound, proseShell } from './views/marketing';
import { licensePage } from './views/license';
import { GUIDES, guidePage } from './views/guides';
import { TOPICS, topicPage } from './views/topics';
import { TOOLS, toolPage, toolsIndex } from './views/tools';
import { savedCheck } from './lib/check';
import { normalizeDomain } from './lib/util';
import { MIGRATE_PATHS, migratePage } from './views/migrate';
import { DIRECTORY_PATHS, cookieDirectory, cookiePage, servicePage } from './views/cookies';
import { SITE_PAGES, securityTxt, sitePage } from './views/pages';
import { abs } from './views/layout';
import { CONTENT_UPDATED } from './lib/seo';
import { forgotPage, invitePage, loginPage, resetPage, signupPage, verifyEmailPage, verifyPage } from './views/auth';
import { mailReady } from './lib/mail';
import {
  accountPage, adminPage, billingPage, notificationsPage, siteBannerPage, siteClientPage, siteCookiesPage, siteLogPage, siteOverviewPage, siteSettingsPage, sitesPage, teamPage,
} from './views/app';
import { privacyPolicy } from './legal/privacy';
import { LEGAL_DOCS } from './legal/common';
import { acceptableUse, cookiePolicy, legalIndex, refundPolicy, subprocessorsPage } from './legal/more';
import { reportPage } from './views/report';
import { policyLogo, policyPage, policyThemeCss } from './lib/policy';
import { weeklyMail, clientWeeklyData, clientWeeklyMail } from './lib/weekly';
import { MAIL_KINDS, MAIL_LABEL, checkUnsubscribe, isMailKind, type MailKind } from './lib/notify';
import { html } from 'hono/html';
import { termsOfService } from './legal/terms';
import { dpa } from './legal/dpa';

const app = new Hono<AppEnv>();

const OPTIONAL_VARS = ['BILLING', 'PADDLE_PRICE_AGENCY_50', 'BETA_MAX_SITES', 'APP_URL', 'CDN_URL', 'MAIL_FROM', 'TURNSTILE_SITE_KEY', 'SUPERADMIN_EMAILS', 'PADDLE_ENV', 'PADDLE_CLIENT_TOKEN', 'PADDLE_PRICE_SITE', 'PADDLE_PRICE_AGENCY',
  'SHOPIFY_API_KEY', 'SHOPIFY_APP_HANDLE', 'SHOPIFY_PRICE', 'SHOPIFY_TRIAL_DAYS', 'SHOPIFY_BILLING_TEST', 'WEBFLOW_CLIENT_ID'] as const;
function withDefaults(env: Env) {
  for (const k of OPTIONAL_VARS) if (typeof env[k] !== 'string') (env as any)[k] = '';
  if (!env.PADDLE_ENV) env.PADDLE_ENV = 'sandbox';
  if (!env.TURNSTILE_SECRET && env.TURNSTILE_SECRET_KEY) env.TURNSTILE_SECRET = env.TURNSTILE_SECRET_KEY;
  if (!env.SHOPIFY_APP_HANDLE) env.SHOPIFY_APP_HANDLE = 'gladnod';
  if (!env.SHOPIFY_PRICE) env.SHOPIFY_PRICE = '6.99';
  if (!env.SHOPIFY_TRIAL_DAYS) env.SHOPIFY_TRIAL_DAYS = '7';
  if (!env.SHOPIFY_BILLING_TEST) env.SHOPIFY_BILLING_TEST = '1';
  return env;
}

// Optional settings default to empty; APP_URL defaults to the address the Worker is opened at.
app.use('*', async (c, next) => {
  withDefaults(c.env);
  if (!c.env.APP_URL) c.env.APP_URL = new URL(c.req.url).origin;
  return next();
});
// The CDN host (CDN_URL, e.g. cdn.gladnod.cc with /api/* routed here) serves only what customer
// sites load: banner scripts and the consent beacon. The dashboard API and pages answer only on APP_URL.
app.use('*', async (c, next) => {
  if (!c.env.CDN_URL) return next();
  const host = new URL(c.req.url).hostname;
  let cdn = '';
  try { cdn = new URL(c.env.CDN_URL).hostname; } catch { /* bad setting: ignore */ }
  if (cdn && host === cdn && host !== new URL(c.env.APP_URL).hostname && !isPublicEmbed(c.req.path)) return c.text('Not found.', 404);
  return next();
});
// Pages on the old workers.dev address move to the main domain. Banner scripts (/s/),
// consent beacons and webhooks (/api/) keep working there for sites installed earlier.
// Preview versions (<id>-gladnod.<account>.workers.dev) are left alone.
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  const main = c.env.APP_URL ? new URL(c.env.APP_URL) : null;
  if (main && url.hostname !== main.hostname && url.hostname.endsWith('.workers.dev') && url.hostname.split('.')[0] === 'gladnod'
    && (c.req.method === 'GET' || c.req.method === 'HEAD') && !/^\/(s|api|shopify|healthz)(\/|$)/.test(url.pathname)) {
    return c.redirect(`${main.origin}${url.pathname}${url.search}`, 301);
  }
  return next();
});
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  const main = c.env.APP_URL ? new URL(c.env.APP_URL) : null;
  if (main && url.hostname === `www.${main.hostname}` && (c.req.method === 'GET' || c.req.method === 'HEAD')) {
    return c.redirect(`${main.origin}${url.pathname}${url.search}`, 301);
  }
  return next();
});
// One URL per page for search engines: drop a trailing slash, and keep copies on other hosts
// (preview workers.dev versions, the CDN host) out of search results.
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  if ((c.req.method === 'GET' || c.req.method === 'HEAD') && url.pathname.length > 1 && url.pathname.endsWith('/') && !/^\/(api|s)\//.test(url.pathname)) {
    // Leading slashes collapse to one: "//evil.com/" must not become a protocol-relative redirect.
    return c.redirect(`/${url.pathname.replace(/^\/+/, '').replace(/\/+$/, '')}${url.search}`, 301);
  }
  await next();
  if (url.hostname !== new URL(c.env.APP_URL).hostname && !url.hostname.startsWith('localhost') && url.hostname !== '127.0.0.1') {
    c.res.headers.set('X-Robots-Tag', 'noindex');
  }
});
app.use('*', securityHeaders);
// Request bodies are capped before anything reads them (also when sent in chunks without a length), so a
// 100 MB POST can't be pulled into the Worker's memory. Logo uploads carry a base64 image (200 KB + 40%);
// webhooks and the consent beacon have their own small caps; everything else is small JSON.
const BODY_MAX: [RegExp, number][] = [
  [/^\/api\/v1\//, 8 * 1024],
  [/^\/mcp$/, 32 * 1024],
  [/^\/oauth\/(register|token|revoke)$/, 16 * 1024],
  [/^\/api\/sites\/[^/]+\/logo$|^\/api\/team\/brand\/logo$/, 400 * 1024],
  [/^\/api\/billing\/paddle-webhook$/, 520 * 1024],
  [/^\/shopify\/webhooks$/, 210 * 1024],
  [/^\/api\/email\/resend-webhook$/, 70 * 1024],
];
app.use('*', async (c, next) => {
  const m = c.req.method;
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return next();
  const path = new URL(c.req.url).pathname;
  const max = BODY_MAX.find(([re]) => re.test(path))?.[1] ?? 128 * 1024;
  return bodyLimit({ maxSize: max, onError: (c) => c.json({ error: 'Request too large.' }, 413) })(c, next);
});
app.use('*', sameOrigin);
app.get('/healthz', (c) => c.json({ ok: true }));
app.get('/.well-known/security.txt', (c) => c.text(securityTxt(c.env), 200, { 'Cache-Control': 'public, max-age=86400' }));
// Every public page, for search engines. Listed in robots.txt.
app.get('/sitemap.xml', (c) => {
  const pages: [string, string][] = [
    ['/', '1.0'], ...LOCAL_PAGES.map((lp) => [lp.path, lp.priority] as [string, string]), ...Object.entries(SITE_PAGES).filter(([, o]) => !o.unlisted).map(([p, o]) => [p, o.priority] as [string, string]), ['/docs', '0.8'],
    ...Object.keys(TOPICS).map((p) => [p, p.startsWith('/alternatives/') ? '0.7' : '0.8'] as [string, string]),
    ...Object.keys(GUIDES).map((k) => [`/docs/${k}`, '0.7'] as [string, string]),
    ['/tools', '0.7'], ...Object.keys(TOOLS).map((p) => [p, '0.9'] as [string, string]),
    ...MIGRATE_PATHS.map((p) => [p, '0.7'] as [string, string]),
    ...DIRECTORY_PATHS.map((p) => [p, p === '/cookies' ? '0.8' : '0.5'] as [string, string]),
    ...BLOG_PATHS.map((p) => [p, p === '/blog' ? '0.8' : '0.7'] as [string, string]),
    ['/legal', '0.3'], ...LEGAL_DOCS.map((d) => [d.path, '0.3'] as [string, string]),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, pr]) => `  <url><loc>${abs(c.env, p)}</loc><lastmod>${p.startsWith('/blog') ? blogLastmod(p) : CONTENT_UPDATED}</lastmod><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`;
  return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
});
app.use('*', async (c, next) => {
  if (!c.env.PEPPER || c.env.PEPPER.length < 16) {
    console.error('PEPPER secret is missing: run `wrangler secret put PEPPER`');
    const msg = 'Setup needed: add the PEPPER secret (Workers → Settings → Variables and Secrets).';
    return c.req.path.startsWith('/api/') ? c.json({ error: msg }, 503) : c.text(msg, 503);
  }
  await ensureSchema(c.env);
  await loadBeta(c.env);
  return next();
});

// Called by customers' websites: banner script and consent beacon. No session.
app.route('/', embed);
// Shopify app: embedded admin page, its API (App Bridge session tokens, no cookies) and webhooks.
app.route('/', shopifyApp);
// Resend delivery events for the email log (signed, no session).
app.route('/', mailHooks);
// Claude connector (MCP server) and its OAuth endpoints: Bearer tokens, no cookies.
app.route('/', mcpApi);

app.use('*', loadSession);
app.route('/', oauthBrowser);
// Webflow app: OAuth install and the setup page (Webflow token in an encrypted cookie, no database).
app.route('/', webflowApp);
app.route('/api/auth', authApi);
app.route('/api/connect', connectApi);
app.route('/api/partner/v1', partnerApi);
app.route('/api/sites', sitesApi);
app.route('/api/notices', noticesApi);
app.route('/api/team', teamApi);
app.route('/api/billing', billingApi);
app.route('/api/admin', adminApi);
app.route('/api/tools', toolsApi);
app.get('/api/me', requireUser, (c) => c.json({ user: c.get('user'), superadmin: isSuperadmin(c.env, c.get('user')) }));

app.get('/', (c) => c.html(landing(c.env, c.get('user'))));
for (const lp of LOCAL_PAGES) app.get(lp.path, (c) => c.html(lp.render(c.env, c.get('user'), lp.lang)));
app.get('/docs', (c) => c.html(docsPage(c.env, c.get('user'))));
for (const path of Object.keys(SITE_PAGES)) app.get(path, (c) => c.html(sitePage(c.env, c.get('user'), path)!));
app.get('/wordpress', (c) => c.redirect('/docs/wordpress', 301));
app.get('/docs/:platform', (c) => {
  const p = guidePage(c.env, c.get('user'), c.req.param('platform'));
  return p ? c.html(p) : c.html(notFound(c.env), 404);
});
// Legal documents (src/legal). Titles and descriptions come from LEGAL_DOCS.
const LEGAL_BODIES: Record<string, (env: Env) => ReturnType<typeof legalIndex>> = {
  '/legal/terms': termsOfService, '/legal/privacy': privacyPolicy, '/legal/dpa': dpa, '/legal/subprocessors': subprocessorsPage,
  '/legal/cookies': cookiePolicy, '/legal/acceptable-use': acceptableUse, '/legal/refunds': refundPolicy,
};
app.get('/legal', (c) => c.html(proseShell(c.env, c.get('user'), 'Legal', legalIndex(c.env), 'Terms, privacy policy, DPA, sub-processors, cookie, acceptable use and refund policies of Gladnod.', undefined, { path: '/legal' })));
for (const d of LEGAL_DOCS) app.get(d.path, (c) => c.html(proseShell(c.env, c.get('user'), d.title, LEGAL_BODIES[d.path](c.env), d.summary, undefined, { path: d.path })));
app.get('/license', (c) => c.html(proseShell(c.env, c.get('user'), 'Licences', licensePage(), 'Licences of the Gladnod plugins and integrations for Joomla, WordPress, Drupal, Google Tag Manager and npm.', undefined, { path: '/license' })));
app.get('/blog', (c) => c.html(blogIndex(c.env, c.get('user'))));
app.get('/blog/feed.xml', (c) => c.body(blogFeed(c.env), 200, { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }));
app.get('/blog/:slug', (c) => {
  const p = blogPost(c.env, c.get('user'), c.req.param('slug'));
  return p ? c.html(p) : c.html(notFound(c.env), 404);
});
app.get('/alternatives', (c) => c.html(topicPage(c.env, c.get('user'), '/alternatives')!));
app.get('/alternatives/:name', (c) => {
  const p = topicPage(c.env, c.get('user'), `/alternatives/${c.req.param('name')}`);
  return p ? c.html(p) : c.html(notFound(c.env), 404);
});
for (const path of MIGRATE_PATHS) app.get(path, (c) => c.html(migratePage(c.env, c.get('user'), path)!));
for (const path of Object.keys(TOPICS).filter((p) => !p.startsWith('/alternatives'))) {
  app.get(path, (c) => c.html(topicPage(c.env, c.get('user'), path)!));
}
app.get('/tools', (c) => c.html(toolsIndex(c.env, c.get('user'))));
for (const path of Object.keys(TOOLS)) app.get(path, async (c) => {
  // A shared link (?domain=…) with a saved result gets a preview that says what was found; otherwise the normal page.
  const d = normalizeDomain(c.req.query('domain'));
  return c.html(toolPage(c.env, c.get('user'), path, d ? await savedCheck(c.env, d) : null)!);
});
app.get('/cookies', (c) => c.html(cookieDirectory(c.env, c.get('user'))));
app.get('/cookies/:name', (c) => {
  const p = cookiePage(c.env, c.get('user'), c.req.param('name'));
  return p ? c.html(p) : c.html(notFound(c.env), 404);
});
app.get('/services/:slug', (c) => {
  const p = servicePage(c.env, c.get('user'), c.req.param('slug'));
  return p ? c.html(p) : c.html(notFound(c.env), 404);
});
// Someone already signed in goes on to the partner Allow screen they were heading for (?next=, same rule as public/js/next.js).
const signedInTo = (next: string | undefined) => (next && /^\/connect\/[a-z]+\?[A-Za-z0-9%=&._~+-]{1,1500}$/.test(next) ? next : '/app');
// Someone who is already signed in and comes from a scanner result (?domain=) lands on the add-site step with the site filled in.
const addSiteFrom = (c: Context<AppEnv>) => {
  const d = normalizeDomain(c.req.query('domain'));
  const src = c.req.query('src');
  return d ? `/app?add=${encodeURIComponent(d)}${src === 'scanner' || src === 'cmchecker' ? `&src=${src}` : ''}` : null;
};
app.get('/signup', (c) => (c.get('user') ? c.redirect(addSiteFrom(c) || signedInTo(c.req.query('next'))) : c.html(signupPage(c.env))));
app.get('/login', (c) => (c.get('user') ? c.redirect(signedInTo(c.req.query('next'))) : c.html(loginPage(c.env))));
app.get('/forgot', (c) => c.html(forgotPage(c.env)));
app.get('/reset', (c) => c.html(resetPage(c.env)));
app.get('/verify', (c) => c.html(verifyPage(c.env)));
// Team invite: the token is in the URL fragment (never sent to the server or in logs); the page's script posts it once signed in.
app.get('/invite', (c) => c.html(invitePage(c.env, c.get('user'))));

app.use('/app', requireUser);
app.use('/app/*', requireUser);
app.use('/admin', requireUser);
// Once mail works, the dashboard opens only after the email is confirmed with the code.
const needsCode = (c: any) => mailReady(c.env) && !c.get('user')!.email_verified;
app.use('/app', async (c, next) => (needsCode(c) ? c.redirect('/verify-email') : next()));
app.use('/app/*', async (c, next) => (needsCode(c) ? c.redirect('/verify-email') : next()));
app.use('/admin', async (c, next) => (needsCode(c) ? c.redirect('/verify-email') : next()));
// Partner Allow screen (Eolian). Signed-out visitors see sign-in/sign-up first; both carry them back here.
// Claude connector Allow screen: /oauth/authorize checks the request and sends the browser here.
app.get('/connect/claude', async (c) => {
  const q = c.req.query();
  const p = await parseAuthRequest(c.env, q);
  if (!p.ok) return p.redirect ? c.redirect(oauthDenied(p.redirect, p.state, p.code!), 302) : c.html(notFound(c.env), 404);
  const user = c.get('user');
  const url = new URL(c.req.url);
  if (!user && c.req.header('Sec-Fetch-Site') === 'cross-site') {
    return c.html(html`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${c.req.path + url.search}"><title>Gladnod</title>`, 200, { 'Cache-Control': 'no-store' });
  }
  if (user && needsCode(c)) return c.redirect(`/verify-email?next=${encodeURIComponent(c.req.path + url.search)}`);
  const params = { client_id: p.req.client.client_id, redirect_uri: p.req.redirect.toString(), state: p.req.state, code_challenge: p.req.challenge, scope: p.req.scope, resource: q.resource || '' };
  return c.html(claudeConnectPage(c.env, user, { appName: p.req.client.client_name, host: p.req.redirect.hostname, params, cancel: oauthDenied(p.req.redirect, p.req.state, 'access_denied'), next: c.req.path + url.search }));
});
app.get('/connect/wordpress', (c) => {
  const q = c.req.query();
  const back = wpReturn(c.env, q.return);
  if (!back || !STATE_RE.test(q.state || '')) return c.html(notFound(c.env), 404);
  const user = c.get('user');
  const next = c.req.path + new URL(c.req.url).search;
  if (!user && c.req.header('Sec-Fetch-Site') === 'cross-site') {
    return c.html(html`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${next}"><title>Gladnod</title>`, 200, { 'Cache-Control': 'no-store' });
  }
  if (user && needsCode(c)) return c.redirect(`/verify-email?next=${encodeURIComponent(next)}`);
  return c.html(wordpressConnectPage(c.env, user, { domain: back.domain, back: back.url.toString(), state: q.state, next }));
});
app.get('/connect/:partner', (c) => {
  const partner = c.req.param('partner');
  const q = c.req.query();
  const back = isPartner(partner) ? validReturn(c.env, partner, q.return) : null;
  if (!isPartner(partner) || !back || !STATE_RE.test(q.state || '')) return c.html(notFound(c.env), 404);
  const user = c.get('user');
  // The session cookie is SameSite=Strict, so it is not sent when the person arrives from the partner's site. One reload
  // from our own page sends it (that request is same-origin), instead of showing a signed-in person the sign-up screen.
  if (!user && c.req.header('Sec-Fetch-Site') === 'cross-site') {
    const url = new URL(c.req.url);
    return c.html(html`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${c.req.path + url.search}"><title>Gladnod</title>`, 200, { 'Cache-Control': 'no-store' });
  }
  if (user && needsCode(c)) return c.redirect(`/verify-email?next=${encodeURIComponent(c.req.path + new URL(c.req.url).search)}`);
  return c.html(connectPage(c.env, user, { partner, back: back.toString(), state: q.state, next: c.req.path + new URL(c.req.url).search }));
});
app.get('/verify-email', requireUser, (c) => (c.get('user')!.email_verified || !mailReady(c.env) ? c.redirect('/app') : c.html(verifyEmailPage(c.env, c.get('user')!))));
const sid = (c: any) => String(c.req.param('id')).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
app.get('/app', (c) => c.html(sitesPage(c.env, c.get('user')!)));
// Site pages: the role decides what is shown. Clients (read only) get the stats page only; other tabs send them there.
// The API checks the role again on every request (lib/access.ts), so this is about the view, not the protection.
const sitePageFor = (tab: 'overview' | 'banner' | 'cookies' | 'log' | 'settings', render: (env: Env, user: any, id: string) => any) => async (c: any) => {
  const id = sid(c);
  const s = await siteAccess(c.env, c.get('user')!, id, 'view');
  if (!s) return c.html(notFound(c.env), 404);
  if (s._role === 'client') return tab === 'overview' ? c.html(siteClientPage(c.env, c.get('user')!, id)) : c.redirect(`/app/sites/${id}`);
  return c.html(render(c.env, c.get('user')!, id));
};
app.get('/app/sites/:id', sitePageFor('overview', siteOverviewPage));
app.get('/app/sites/:id/banner', sitePageFor('banner', siteBannerPage));
app.get('/app/sites/:id/cookies', sitePageFor('cookies', siteCookiesPage));
app.get('/app/sites/:id/log', sitePageFor('log', siteLogPage));
app.get('/app/sites/:id/settings', sitePageFor('settings', siteSettingsPage));
app.get('/app/team', (c) => c.html(teamPage(c.env, c.get('user')!)));
app.get('/app/billing', (c) => (billingOn(c.env) ? c.html(billingPage(c.env, c.get('user')!)) : c.redirect('/app')));
app.get('/app/notifications', (c) => c.html(notificationsPage(c.env, c.get('user')!)));
app.get('/app/account', (c) => c.html(accountPage(c.env, c.get('user')!)));
app.get('/app/report', async (c) => {
  const days = [7, 30, 90].includes(Number(c.req.query('days'))) ? Number(c.req.query('days')) : 30;
  const id = (k: string) => (c.req.query(k) ? String(c.req.query(k)).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) : null);
  const client = c.req.query('client') ? String(c.req.query('client')).slice(0, 60) : null;
  const out = await reportPage(c.env, c.get('user')!, { site: id('site'), ws: id('ws'), client }, days);
  return out ? c.html(out) : c.html(notFound(c.env), 404);
});
// What this week's summary email would look like for the signed-in account.
app.get('/app/account/weekly-preview', async (c) => {
  const user = c.get('user')!;
  // ?ws=<agency id>: the weekly report this client gets from that agency. Otherwise the own summary, or for a
  // client with no sites of their own, their first agency report.
  const ws = c.req.query('ws');
  let mail = ws ? null : await weeklyMail(c.env, user);
  if (!mail) {
    const cw = (await clientWeeklyData(c.env, user.id)).find((x) => !ws || x.ownerId === ws);
    if (cw) mail = await clientWeeklyMail(c.env, user, cw);
  }
  return c.html(mail?.html ?? '<!doctype html><meta charset="utf-8"><title>Weekly summary</title><p style="font:16px system-ui;padding:40px">No answers on your sites in the last two weeks, so there is no summary to send yet.</p>');
});
// Email opt-out: signed link from an email. GET asks, POST (also one-click from mail apps) turns that kind of email off. k is weekly (no k), alerts or tips.
const unsubKind = (v: unknown): MailKind | null => (v === undefined || v === '' ? 'weekly' : isMailKind(v) ? v : null);
app.get('/email/unsubscribe', async (c) => {
  const u = c.req.query('u') || '', t = c.req.query('t') || '', k = unsubKind(c.req.query('k'));
  if (!k || !(await checkUnsubscribe(c.env, k, u, t))) return c.html(notFound(c.env), 404);
  const what = MAIL_LABEL[k];
  return c.html(proseShell(c.env, null, 'Emails', html`<h1>Turn off ${what}?</h1>
    <p>You’ll stop getting this email. Your banners and dashboard stay as they are, and the same news still shows in your dashboard.</p>
    <form method="post" action="/email/unsubscribe?u=${u}&t=${t}${k === 'weekly' ? '' : `&k=${k}`}"><button class="btn btn-primary" type="submit">Turn off ${what}</button></form>`, undefined, [], { noindex: true }));
});
app.post('/email/unsubscribe', async (c) => {
  const u = c.req.query('u') || '', t = c.req.query('t') || '', k = unsubKind(c.req.query('k'));
  if (!k || !(await checkUnsubscribe(c.env, k, u, t))) return c.json({ error: 'Invalid link.' }, 404);
  await c.env.DB.prepare(`UPDATE users SET ${MAIL_KINDS[k]} = 0 WHERE id = ?`).bind(u).run();
  return c.html(proseShell(c.env, null, 'Emails', html`<h1>Done.</h1>
    <p>You won’t get ${MAIL_LABEL[k]} any more. To turn them back on, open <a href="/app/account">Account</a> in your dashboard.</p>`, undefined, [], { noindex: true }));
});
app.get('/policy/:key', rateLimit('RL_API', 'policy'), async (c) => {
  const out = await policyPage(c.env, c.req.param('key'), { lang: c.req.query('lang'), acceptLanguage: c.req.header('Accept-Language') });
  if (!out) return c.html(notFound(c.env), 404);
  c.header('Cache-Control', 'public, max-age=300');
  c.header('Vary', 'Accept-Language');
  return c.html(out);
});
// The site's accent colour for its policy page, as a stylesheet (the page CSP allows no inline style).
app.get('/policy/theme/:file', (c) => {
  const css = policyThemeCss(c.req.param('file').replace(/\.css$/, ''));
  if (!css) return c.text('Not found', 404);
  return c.body(css, 200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' });
});
// The site's own logo on its policy page: the owner's upload or the favicon already stored, never fetched here.
app.get('/policy/:key/logo', rateLimit('RL_API', 'policy'), async (c) => {
  const o = await policyLogo(c.env, c.req.param('key'));
  const type = o?.httpMetadata?.contentType || '';
  if (!o || !/^image\/(png|jpeg|webp|gif|x-icon)$/.test(type)) return c.body(null, 404);
  return new Response(o.body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' } });
});
app.get('/admin', (c) => (isSuperadmin(c.env, c.get('user')) ? c.html(adminPage(c.env, c.get('user')!)) : c.html(notFound(c.env), 404)));

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.html(notFound(c.env), 404)));
function renderServerError(c: Context<AppEnv>) {
  try {
    return c.html(errorPage(c.env, 500), 500);
  } catch {
    return c.text('Something went wrong.', 500);
  }
}
app.onError((err, c) => {
  console.error('unhandled', err?.message);
  return c.req.path.startsWith('/api/') ? c.json({ error: 'Something went wrong on our side. Try again.' }, 500) : renderServerError(c);
});

export default {
  fetch: app.fetch,
  async scheduled(evt: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(ensureSchema(withDefaults(env)).then(() => (evt.cron === ARCHIVE_CRON ? archiveMaintenance(env) : dailyMaintenance(env))));
  },
} satisfies ExportedHandler<Env>;
