import { Hono } from 'hono';
import type { AppEnv, Env } from './env';
import { isSuperadmin, loadSession, requireUser, sameOrigin, securityHeaders } from './lib/security';
import { dailyMaintenance } from './lib/maintenance';
import { billingOn } from './lib/plans';
import { ensureSchema } from './lib/schema';
import authApi from './routes/auth';
import sitesApi from './routes/sites';
import billingApi from './routes/billing';
import adminApi from './routes/admin';
import embed from './routes/embed';
import shopifyApp from './routes/shopify';
import webflowApp from './routes/webflow';
import { docsPage, landing, notFound, proseShell } from './views/marketing';
import { guidePage } from './views/guides';
import { forgotPage, loginPage, resetPage, signupPage, verifyEmailPage, verifyPage } from './views/auth';
import { mailReady } from './lib/mail';
import {
  accountPage, adminPage, billingPage, siteBannerPage, siteCookiesPage, siteLogPage, siteOverviewPage, siteSettingsPage, sitesPage,
} from './views/app';
import { privacyPolicy } from './legal/privacy';
import { termsOfService } from './legal/terms';
import { dpa } from './legal/dpa';

const app = new Hono<AppEnv>();

const OPTIONAL_VARS = ['BILLING', 'BETA_MAX_SITES', 'APP_URL', 'CDN_URL', 'MAIL_FROM', 'TURNSTILE_SITE_KEY', 'SUPERADMIN_EMAILS', 'PADDLE_ENV', 'PADDLE_CLIENT_TOKEN', 'PADDLE_PRICE_SITE', 'PADDLE_PRICE_AGENCY',
  'SHOPIFY_API_KEY', 'SHOPIFY_APP_HANDLE', 'SHOPIFY_PRICE', 'SHOPIFY_TRIAL_DAYS', 'SHOPIFY_BILLING_TEST', 'WEBFLOW_CLIENT_ID'] as const;
function withDefaults(env: Env) {
  for (const k of OPTIONAL_VARS) if (typeof env[k] !== 'string') (env as any)[k] = '';
  if (!env.PADDLE_ENV) env.PADDLE_ENV = 'sandbox';
  if (!env.TURNSTILE_SECRET && env.TURNSTILE_SECRET_KEY) env.TURNSTILE_SECRET = env.TURNSTILE_SECRET_KEY;
  if (!env.SHOPIFY_APP_HANDLE) env.SHOPIFY_APP_HANDLE = 'gladnod';
  if (!env.SHOPIFY_PRICE) env.SHOPIFY_PRICE = '4.99';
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
app.use('*', securityHeaders);
app.use('*', sameOrigin);
app.get('/healthz', (c) => c.json({ ok: true }));
app.use('*', async (c, next) => {
  if (!c.env.PEPPER || c.env.PEPPER.length < 16) {
    console.error('PEPPER secret is missing: run `wrangler secret put PEPPER`');
    const msg = 'Setup needed: add the PEPPER secret (Workers → Settings → Variables and Secrets).';
    return c.req.path.startsWith('/api/') ? c.json({ error: msg }, 503) : c.text(msg, 503);
  }
  await ensureSchema(c.env);
  return next();
});

// Called by customers' websites: banner script and consent beacon. No session.
app.route('/', embed);
// Shopify app: embedded admin page, its API (App Bridge session tokens, no cookies) and webhooks.
app.route('/', shopifyApp);

app.use('*', loadSession);
// Webflow app: OAuth install and the setup page (Webflow token in an encrypted cookie, no database).
app.route('/', webflowApp);
app.route('/api/auth', authApi);
app.route('/api/sites', sitesApi);
app.route('/api/billing', billingApi);
app.route('/api/admin', adminApi);
app.get('/api/me', requireUser, (c) => c.json({ user: c.get('user'), superadmin: isSuperadmin(c.env, c.get('user')) }));

app.get('/', (c) => c.html(landing(c.env, c.get('user'))));
app.get('/docs', (c) => c.html(docsPage(c.env, c.get('user'))));
app.get('/docs/:platform', (c) => {
  const p = guidePage(c.env, c.get('user'), c.req.param('platform'));
  return p ? c.html(p) : c.html(notFound(c.env), 404);
});
app.get('/legal/privacy', (c) => c.html(proseShell(c.env, c.get('user'), 'Privacy policy', privacyPolicy(c.env))));
app.get('/legal/terms', (c) => c.html(proseShell(c.env, c.get('user'), 'Terms of service', termsOfService(c.env))));
app.get('/legal/dpa', (c) => c.html(proseShell(c.env, c.get('user'), 'Data processing agreement', dpa(c.env))));
app.get('/signup', (c) => (c.get('user') ? c.redirect('/app') : c.html(signupPage(c.env))));
app.get('/login', (c) => (c.get('user') ? c.redirect('/app') : c.html(loginPage(c.env))));
app.get('/forgot', (c) => c.html(forgotPage(c.env)));
app.get('/reset', (c) => c.html(resetPage(c.env)));
app.get('/verify', (c) => c.html(verifyPage(c.env)));

app.use('/app', requireUser);
app.use('/app/*', requireUser);
app.use('/admin', requireUser);
// Once mail works, the dashboard opens only after the email is confirmed with the code.
const needsCode = (c: any) => mailReady(c.env) && !c.get('user')!.email_verified;
app.use('/app', async (c, next) => (needsCode(c) ? c.redirect('/verify-email') : next()));
app.use('/app/*', async (c, next) => (needsCode(c) ? c.redirect('/verify-email') : next()));
app.use('/admin', async (c, next) => (needsCode(c) ? c.redirect('/verify-email') : next()));
app.get('/verify-email', requireUser, (c) => (c.get('user')!.email_verified || !mailReady(c.env) ? c.redirect('/app') : c.html(verifyEmailPage(c.env, c.get('user')!))));
const sid = (c: any) => String(c.req.param('id')).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
app.get('/app', (c) => c.html(sitesPage(c.env, c.get('user')!)));
app.get('/app/sites/:id', (c) => c.html(siteOverviewPage(c.env, c.get('user')!, sid(c))));
app.get('/app/sites/:id/banner', (c) => c.html(siteBannerPage(c.env, c.get('user')!, sid(c))));
app.get('/app/sites/:id/cookies', (c) => c.html(siteCookiesPage(c.env, c.get('user')!, sid(c))));
app.get('/app/sites/:id/log', (c) => c.html(siteLogPage(c.env, c.get('user')!, sid(c))));
app.get('/app/sites/:id/settings', (c) => c.html(siteSettingsPage(c.env, c.get('user')!, sid(c))));
app.get('/app/billing', (c) => (billingOn(c.env) ? c.html(billingPage(c.env, c.get('user')!)) : c.redirect('/app')));
app.get('/app/account', (c) => c.html(accountPage(c.env, c.get('user')!)));
app.get('/admin', (c) => (isSuperadmin(c.env, c.get('user')) ? c.html(adminPage(c.env, c.get('user')!)) : c.html(notFound(c.env), 404)));

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.html(notFound(c.env), 404)));
app.onError((err, c) => {
  console.error('unhandled', err?.message);
  return c.req.path.startsWith('/api/') ? c.json({ error: 'Something went wrong on our side. Try again.' }, 500) : c.text('Something went wrong.', 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_evt: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(ensureSchema(withDefaults(env)).then(() => dailyMaintenance(env)));
  },
} satisfies ExportedHandler<Env>;
