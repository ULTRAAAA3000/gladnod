import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { html } from 'hono/html';
import type { AppEnv, Env } from '../env';
import { DEFAULT_CONFIG, publishSite, sanitizeConfig, scriptUrl, scriptsBucket } from '../lib/banner';
import { audit, rateLimit } from '../lib/security';
import { limitsFor, planOf } from '../lib/plans';
import { DAY, dayKey, normalizeDomain, now, publicKey, randomId } from '../lib/util';
import {
  accessToken, adminGraphql, shopHandle, shopifyConfigured, validShop, verifySessionToken, verifyWebhook,
} from '../lib/shopify';
import { deleteSiteFiles } from './auth';
import { bannerDesigner } from '../views/app';
import { face } from '../views/layout';

/**
 * Gladnod as a Shopify app.
 *  - GET  /shopify             embedded admin page (inside Shopify admin, App Bridge)
 *  - POST /api/shopify/*       its API, authenticated with App Bridge session tokens (no cookies)
 *  - POST /shopify/webhooks    app/uninstalled, app_subscriptions/update and the three GDPR topics
 * The storefront banner is added by the theme app extension in shopify-app/extensions/gladnod-banner,
 * which loads the same per-site script as every other Gladnod site.
 */
type ShopEnv = AppEnv & { Variables: { shop: string; idToken: string } };
const app = new Hono<ShopEnv>();

const PLAN_NAME = 'Gladnod Pro';
/** Theme app extension block handle (file name in extensions/gladnod-banner/blocks). */
const EMBED_HANDLE = 'gladnod-banner';

/* ------------------------------------------------------------------ page */

app.get('/shopify', (c) => {
  if (!shopifyConfigured(c.env)) return c.text('The Shopify app is not set up yet (SHOPIFY_API_KEY / SHOPIFY_API_SECRET).', 503);
  const shop = validShop(c.req.query('shop'));
  return c.html(embeddedPage(c.env, shop));
});

const embeddedPage = (env: Env, shop: string | null) => html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="shopify-api-key" content="${env.SHOPIFY_API_KEY}">
<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>
<title>${env.APP_NAME}</title>
<link rel="stylesheet" href="/css/app.css">
<link rel="stylesheet" href="/css/shopify.css">
</head>
<body class="sh-body">
<main class="sh" id="sh" data-shop="${shop || ''}">
  <header class="sh-head">${face('sh-face')}<div><h1>Gladnod</h1><p class="sub">The cookie banner that takes no for an answer.</p></div>
    <span class="sh-pill" id="plan-pill" hidden></span></header>
  <div class="notice" id="sh-error" role="alert" hidden><p></p></div>
  <p class="sh-loading" id="sh-loading">${shop ? 'Connecting to your store…' : 'Open Gladnod from the Apps section of your Shopify admin.'}</p>

  <div id="sh-app" hidden>
  <section class="panel" aria-labelledby="setup-h">
    <h2 id="setup-h">Set up in two steps</h2>
    <ol class="sh-steps">
      <li><div><b>Turn on the banner in your theme.</b><p>The theme editor opens with Gladnod switched on. Click <b>Save</b> there.</p></div>
        <a class="btn btn-primary" id="embed-link" target="_top" href="#">Open theme editor</a></li>
      <li><div><b>Turn off Shopify’s own cookie banner</b>, so visitors see only one.<p>Settings → Customer privacy → Cookie banner. Gladnod passes every answer to Shopify, so Shopify analytics and pixels follow it.</p></div>
        <a class="btn" id="privacy-link" target="_top" href="#">Open privacy settings</a></li>
    </ol>
    <p class="status-line" id="live-status"><span class="dot wait"></span><span>Waiting for the first visitor to answer the banner.</span></p>
  </section>

  <div class="stats">
    <div class="stat hi"><span class="n" id="s-total">0</span><span class="l">Answers, last 30 days</span></div>
    <div class="stat"><span class="n" id="s-all">0%</span><span class="l">Accepted all</span></div>
    <div class="stat"><span class="n" id="s-none">0%</span><span class="l">Rejected all</span></div>
    <div class="stat"><span class="n" id="s-custom">0%</span><span class="l">Chose some</span></div>
  </div>

  <section aria-labelledby="banner-h">
    <h2 id="banner-h" class="sh-h2">Banner</h2>
    ${bannerDesigner()}
  </section>

  <section class="panel" aria-labelledby="plan-h">
    <h2 id="plan-h">Plan</h2>
    <div class="sh-plans">
      <div class="plan" data-plan="free"><h3>Free</h3><div class="price">$0</div>
        <ul><li>All banner features, no pageview limit</li><li>Consent log: 30 days, 20,000 answers a month</li><li>Small “Consent by Gladnod” link in the banner</li></ul>
        <button class="btn" type="button" id="to-free" hidden>Switch to Free</button><span class="sh-current" data-current="free" hidden>Your plan</span></div>
      <div class="plan featured" data-plan="site"><h3>Pro</h3><div class="price">$<span id="price"></span></div><p class="per">a month, billed by Shopify. <span id="trial"></span></p>
        <ul><li>Gladnod link in the banner can be turned off</li><li>Consent log kept 12 months, no answer limit</li><li>Proof of consent for every visitor</li></ul>
        <button class="btn btn-primary" type="button" id="to-pro">Upgrade to Pro</button><span class="sh-current" data-current="site" hidden>Your plan</span></div>
    </div>
  </section>

  <section class="panel" aria-labelledby="log-h">
    <h2 id="log-h">Consent log</h2>
    <p class="sub">The latest 50 answers. A visitor can find their consent ID in the banner settings; search for it to prove what they chose.</p>
    <form id="log-search" class="row-actions" role="search"><input id="log-q" name="q" placeholder="Consent ID" maxlength="40" aria-label="Consent ID"><button class="btn" type="submit">Search</button></form>
    <div class="table-wrap"><table class="data"><thead><tr><th>Time</th><th>Consent ID</th><th>Choice</th><th>Country</th><th>Page</th></tr></thead><tbody id="log-rows"></tbody></table></div>
  </section>

  <section class="panel" aria-labelledby="re-h">
    <h2 id="re-h">Ask everyone again</h2>
    <p class="sub">Use this after you add a new app or tracking tool. Every visitor sees the banner again on their next visit. Earlier answers stay in the log.</p>
    <button class="btn" type="button" id="reconsent">Ask everyone again</button>
  </section>
  <p class="small muted sh-foot">Gladnod is made by AKERR-SHY s.r.o. · <a href="/legal/privacy" target="_blank" rel="noopener">Privacy</a> · <a href="/legal/terms" target="_blank" rel="noopener">Terms</a> · <a href="/legal/dpa" target="_blank" rel="noopener">DPA</a></p>
  </div>
</main>
<div id="toast" class="toast" role="status" aria-live="polite" hidden>${face()}<span></span></div>
<script src="/b/core.js"></script>
<script type="module" src="/js/pages/shopify.js"></script>
</body>
</html>`;

/* ------------------------------------------------------------------ webhooks */

app.post('/shopify/webhooks', async (c) => {
  if (!shopifyConfigured(c.env)) return c.body(null, 503);
  const raw = await c.req.text();
  if (raw.length > 200_000) return c.body(null, 413);
  if (!(await verifyWebhook(c.env, raw, c.req.header('X-Shopify-Hmac-Sha256')))) return c.body(null, 401);
  const topic = c.req.header('X-Shopify-Topic') || '';
  const shop = validShop(c.req.header('X-Shopify-Shop-Domain'));
  if (!shop) return c.body(null, 200);
  let body: any = {};
  try { body = JSON.parse(raw); } catch { /* empty body */ }

  switch (topic) {
    case 'app/uninstalled': {
      await c.env.DB.prepare(`UPDATE shopify_shops SET uninstalled_at = ?, access_token = NULL, refresh_token = NULL, subscription_id = NULL, updated_at = ? WHERE shop = ?`)
        .bind(now(), now(), shop).run();
      const row = await shopRow(c.env, shop);
      if (row) {
        await c.env.DB.prepare(`UPDATE users SET plan = 'free', plan_status = 'canceled' WHERE id = ? AND plan_status != 'lifetime'`).bind(row.user_id).run();
        // Stop serving the banner; the theme embed is removed by Shopify. Data stays until shop/redact (48 h later).
        if (row.site_key) await scriptsBucket(c.env).delete(`s/${row.site_key}.js`);
        await audit(c.env, row.user_id, 'shopify.uninstalled', shop);
      }
      break;
    }
    case 'app_subscriptions/update': {
      const sub = body.app_subscription || {};
      const row = await shopRow(c.env, shop);
      if (!row || row.uninstalled_at) break;
      const id = sub.admin_graphql_api_id || null;
      if (String(sub.status || '').toUpperCase() === 'ACTIVE') await setPlan(c.env, row, 'site', id);
      // Shopify may send the end of an earlier subscription (or a declined new one) after the current one started.
      else if (!row.subscription_id || row.subscription_id === id) await setPlan(c.env, row, 'free', null);
      break;
    }
    case 'customers/data_request':
    case 'customers/redact':
      // Gladnod stores no data that identifies a store's customers: consent records hold a random
      // consent ID from the visitor's cookie, never a Shopify customer ID, email, phone or IP address.
      console.log(`shopify ${topic} for ${shop}: no customer data held`);
      break;
    case 'shop/redact': {
      const row = await shopRow(c.env, shop);
      if (row) {
        if (row.site_id && row.site_key) await deleteSiteFiles(c.env, row.site_id, row.site_key);
        await c.env.DB.batch([
          c.env.DB.prepare('DELETE FROM shopify_shops WHERE shop = ?').bind(shop),
          c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(row.user_id), // cascades to sites, consents, cookies, scans
        ]);
        await audit(c.env, null, 'shopify.shop_redacted', shop);
      }
      break;
    }
    default:
      break;
  }
  return c.body(null, 200);
});

/* ------------------------------------------------------------------ API */

/** Every /api/shopify call carries an App Bridge session token in Authorization: Bearer. */
const requireShop: MiddlewareHandler<ShopEnv> = async (c, next) => {
  if (!shopifyConfigured(c.env)) return c.json({ error: 'The Shopify app is not set up yet.' }, 503);
  const auth = c.req.header('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const s = await verifySessionToken(c.env, token);
  if (!s) return c.json({ error: 'Session expired. Reload the page.' }, 401, { 'X-Shopify-Retry-Invalid-Session-Request': '1' });
  c.set('shop', s.shop);
  c.set('idToken', token);
  return next();
};
app.use('/api/shopify/*', rateLimit('RL_API', 'shopify'), requireShop);

interface ShopRow {
  shop: string; user_id: string; site_id: string | null; site_key: string | null; subscription_id: string | null;
  uninstalled_at: number | null; plan: string;
}
const shopRow = (env: Env, shop: string) => env.DB.prepare(
  `SELECT h.shop, h.user_id, h.site_id, h.subscription_id, h.uninstalled_at, s.key AS site_key, u.plan
   FROM shopify_shops h JOIN users u ON u.id = h.user_id LEFT JOIN sites s ON s.id = h.site_id WHERE h.shop = ?`,
).bind(shop).first<ShopRow>();

async function setPlan(env: Env, row: ShopRow, plan: 'site' | 'free', subscriptionId: string | null) {
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET plan = ?, plan_status = 'active', site_quota = 1 WHERE id = ? AND plan_status != 'lifetime'`).bind(plan, row.user_id),
    env.DB.prepare('UPDATE shopify_shops SET subscription_id = ?, plan_checked_at = ?, updated_at = ? WHERE shop = ?')
      .bind(plan === 'site' ? subscriptionId : null, now(), now(), row.shop),
  ]);
  if (row.plan !== plan) {
    await audit(env, row.user_id, `shopify.plan.${plan}`, row.shop);
    await republish(env, row.site_id); // the "Consent by Gladnod" link follows the plan
  }
  row.plan = plan;
}

async function republish(env: Env, siteId: string | null) {
  if (!siteId) return;
  const s = await env.DB.prepare('SELECT id, key, user_id, config, revision, domain FROM sites WHERE id = ?').bind(siteId).first<any>();
  if (s) await publishSite(env, s);
}

const SHOP_QUERY = `query {
  shop { name myshopifyDomain primaryDomain { host } }
  currentAppInstallation { id activeSubscriptions { id name status test } }
}`;

/**
 * Called when the embedded page opens. Installs the store on first use (Shopify managed
 * installation + token exchange), keeps the domain and plan in sync, returns the page state.
 */
app.post('/api/shopify/session', async (c) => {
  const env = c.env, shop = c.get('shop');
  const t = now();
  let row = await shopRow(env, shop);
  if (!row) {
    const userId = randomId();
    await env.DB.batch([
      // A store's user has no password: it can only be reached through Shopify. The email column holds the store domain.
      env.DB.prepare(`INSERT INTO users (id, email, name, pw_hash, pw_salt, email_verified, plan, site_quota, signup_src, created_at) VALUES (?, ?, ?, '!shopify', '!', 0, 'free', 1, 'shopify', ?)`)
        .bind(userId, shop, shop, t),
      env.DB.prepare('INSERT INTO shopify_shops (shop, user_id, installed_at, updated_at) VALUES (?, ?, ?, ?)').bind(shop, userId, t, t),
    ]);
    await audit(env, userId, 'shopify.installed', shop);
    row = (await shopRow(env, shop))!;
  } else if (row.uninstalled_at) {
    await env.DB.prepare('UPDATE shopify_shops SET uninstalled_at = NULL, installed_at = ?, updated_at = ? WHERE shop = ?').bind(t, t, shop).run();
    await env.DB.prepare(`UPDATE users SET plan_status = 'active' WHERE id = ? AND plan_status != 'lifetime'`).bind(row.user_id).run();
    await audit(env, row.user_id, 'shopify.reinstalled', shop);
  }

  let token: string | null;
  try {
    token = await accessToken(env, shop, c.get('idToken'));
  } catch (e) {
    console.error('shopify token exchange failed', shop, (e as Error).message);
    return c.json({ error: 'Could not connect to your store. Reload the page.' }, 502);
  }
  if (!token) return c.json({ error: 'Could not connect to your store. Reload the page.' }, 502);

  const data = await adminGraphql<any>(shop, token, SHOP_QUERY);
  const domain = normalizeDomain(data.shop?.primaryDomain?.host) || shop;
  const extra = JSON.stringify([...new Set([shop, data.shop?.myshopifyDomain].filter((d) => d && d !== domain))]);

  // One site per store.
  if (!row.site_id || !row.site_key) {
    const cfg = { ...DEFAULT_CONFIG, mode: 'auto' as const, policyUrl: `https://${domain}/policies/privacy-policy` };
    const site = { id: randomId(), key: publicKey(), user_id: row.user_id, config: JSON.stringify(cfg), revision: 1, domain };
    await env.DB.batch([
      env.DB.prepare('INSERT INTO sites (id, user_id, key, domain, extra_domains, name, config, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(site.id, row.user_id, site.key, domain, extra, String(data.shop?.name || shop).slice(0, 80), site.config, t),
      env.DB.prepare('UPDATE shopify_shops SET site_id = ? WHERE shop = ?').bind(site.id, shop),
    ]);
    await publishSite(env, site);
    row.site_id = site.id; row.site_key = site.key;
  } else {
    const s = await env.DB.prepare('SELECT domain, extra_domains FROM sites WHERE id = ?').bind(row.site_id).first<any>();
    if (s && (s.domain !== domain || s.extra_domains !== extra)) {
      await env.DB.prepare('UPDATE sites SET domain = ?, extra_domains = ? WHERE id = ?').bind(domain, extra, row.site_id).run();
      await republish(env, row.site_id);
    } else if (row.uninstalled_at) {
      await republish(env, row.site_id);
    }
  }

  // Tell the theme app extension which script to load (app-owned metafield, readable in Liquid as app.metafields.gladnod.script_url).
  const installId = data.currentAppInstallation?.id;
  if (installId) {
    await adminGraphql(shop, token, `mutation($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { field message } } }`, {
      m: [{ ownerId: installId, namespace: 'gladnod', key: 'script_url', type: 'single_line_text_field', value: scriptUrl(env, row.site_key!) }],
    }).catch((e) => console.error('shopify metafield failed', shop, e.message));
  }

  // Plan: the paid plan is active while Shopify reports an ACTIVE subscription of ours.
  const active = (data.currentAppInstallation?.activeSubscriptions || []).find((s: any) => s.status === 'ACTIVE');
  await setPlan(env, row, active ? 'site' : 'free', active?.id || null);

  return c.json(await state(c, row));
});

async function state(c: Context<ShopEnv>, row: ShopRow) {
  const env = c.env;
  const s = await env.DB.prepare('SELECT id, key, domain, config, revision, last_seen_at FROM sites WHERE id = ?').bind(row.site_id).first<any>();
  const since = dayKey(now() - 29 * DAY);
  const totals = await env.DB.prepare(`SELECT COALESCE(SUM(accept_all), 0) AS accept_all, COALESCE(SUM(reject_all), 0) AS reject_all, COALESCE(SUM(custom), 0) AS custom
    FROM consent_daily WHERE site_id = ? AND day >= ?`).bind(row.site_id, since).first<any>();
  const plan = planOf(row.plan);
  return {
    shop: row.shop,
    site: s ? { key: s.key, domain: s.domain, revision: s.revision, lastSeenAt: s.last_seen_at, config: sanitizeConfig(JSON.parse(s.config)) } : null,
    plan, planLabel: plan === 'free' ? 'Free' : PLAN_NAME,
    badge: limitsFor(c.env, plan).badge, retentionDays: limitsFor(c.env, plan).retentionDays,
    price: env.SHOPIFY_PRICE, trialDays: Number(env.SHOPIFY_TRIAL_DAYS) || 0,
    stats: totals,
    embedUrl: `https://${row.shop}/admin/themes/current/editor?context=apps&activateAppId=${env.SHOPIFY_API_KEY}/${EMBED_HANDLE}`,
    privacySettingsUrl: `https://admin.shopify.com/store/${shopHandle(row.shop)}/settings/customer_privacy`,
  };
}

async function currentRow(c: Context<ShopEnv>) {
  const row = await shopRow(c.env, c.get('shop'));
  return row && !row.uninstalled_at && row.site_id ? row : null;
}
const notReady = (c: Context<ShopEnv>) => c.json({ error: 'Reload the page to finish setting up.' }, 409);

app.put('/api/shopify/banner', async (c) => {
  const row = await currentRow(c);
  if (!row) return notReady(c);
  const b = await c.req.json<any>().catch(() => ({}));
  const cfg = sanitizeConfig(b.config);
  await c.env.DB.prepare('UPDATE sites SET config = ? WHERE id = ?').bind(JSON.stringify(cfg), row.site_id).run();
  await republish(c.env, row.site_id);
  await audit(c.env, row.user_id, 'site.banner_published', row.shop);
  return c.json({ ok: true, config: cfg });
});

app.post('/api/shopify/reconsent', async (c) => {
  const row = await currentRow(c);
  if (!row) return notReady(c);
  await c.env.DB.prepare('UPDATE sites SET revision = revision + 1 WHERE id = ?').bind(row.site_id).run();
  await republish(c.env, row.site_id);
  await audit(c.env, row.user_id, 'site.reconsent', row.shop);
  return c.json({ ok: true });
});

app.get('/api/shopify/log', async (c) => {
  const row = await currentRow(c);
  if (!row) return notReady(c);
  const q = (c.req.query('q') || '').trim();
  const rows = /^[A-Za-z0-9_-]{8,40}$/.test(q)
    ? await c.env.DB.prepare(`SELECT created_at, consent_id, choice, analytics, marketing, preferences, gpc, mode, country, url FROM consents
        WHERE site_id = ? AND consent_id = ? ORDER BY created_at DESC LIMIT 50`).bind(row.site_id, q).all<any>()
    : await c.env.DB.prepare(`SELECT created_at, consent_id, choice, analytics, marketing, preferences, gpc, mode, country, url FROM consents
        WHERE site_id = ? ORDER BY created_at DESC LIMIT 50`).bind(row.site_id).all<any>();
  return c.json({ consents: rows.results });
});

/** Start the paid plan: Shopify shows its own approval page, then sends the merchant back to the app. */
app.post('/api/shopify/subscribe', async (c) => {
  const env = c.env, shop = c.get('shop');
  const row = await currentRow(c);
  if (!row) return notReady(c);
  if (row.plan === 'site') return c.json({ error: 'You are already on Gladnod Pro.' }, 409);
  const token = await accessToken(env, shop, c.get('idToken'));
  if (!token) return c.json({ error: 'Could not connect to your store. Reload the page.' }, 502);
  const amount = Number(env.SHOPIFY_PRICE);
  if (!(amount > 0)) return c.json({ error: 'Billing is not set up.' }, 503);
  const r = await adminGraphql<any>(shop, token, `mutation($name: String!, $returnUrl: URL!, $trialDays: Int, $test: Boolean, $lineItems: [AppSubscriptionLineItemInput!]!) {
    appSubscriptionCreate(name: $name, returnUrl: $returnUrl, trialDays: $trialDays, test: $test, lineItems: $lineItems) {
      confirmationUrl userErrors { field message }
    } }`, {
    name: PLAN_NAME,
    returnUrl: `https://admin.shopify.com/store/${shopHandle(shop)}/apps/${env.SHOPIFY_APP_HANDLE}`,
    trialDays: Number(env.SHOPIFY_TRIAL_DAYS) || 0,
    test: env.SHOPIFY_BILLING_TEST !== '0',
    lineItems: [{ plan: { appRecurringPricingDetails: { price: { amount: amount.toFixed(2), currencyCode: 'USD' }, interval: 'EVERY_30_DAYS' } } }],
  });
  const res = r.appSubscriptionCreate;
  if (res?.userErrors?.length || !res?.confirmationUrl) {
    console.error('shopify subscribe failed', shop, JSON.stringify(res?.userErrors));
    return c.json({ error: 'Shopify did not accept the plan change. Try again.' }, 502);
  }
  return c.json({ confirmationUrl: res.confirmationUrl });
});

/** Back to Free without contacting support (App Store requirement 1.2.3). */
app.post('/api/shopify/cancel', async (c) => {
  const env = c.env, shop = c.get('shop');
  const row = await currentRow(c);
  if (!row) return notReady(c);
  if (row.subscription_id) {
    const token = await accessToken(env, shop, c.get('idToken'));
    if (!token) return c.json({ error: 'Could not connect to your store. Reload the page.' }, 502);
    const r = await adminGraphql<any>(shop, token, `mutation($id: ID!) { appSubscriptionCancel(id: $id) { userErrors { field message } } }`, { id: row.subscription_id });
    if (r.appSubscriptionCancel?.userErrors?.length) return c.json({ error: 'Shopify did not cancel the plan. Try again.' }, 502);
  }
  await setPlan(env, row, 'free', null);
  return c.json({ ok: true });
});

export default app;
