import { Hono } from 'hono';
import type { AppEnv, Env } from '../env';
import { audit, requireUser } from '../lib/security';
import { publishSite } from '../lib/banner';
import { hmacHex, safeEqual } from '../lib/util';
import { billingOn } from '../lib/plans';

/**
 * Paddle Billing (merchant of record: charges EU VAT and US sales tax, pays out
 * to the Czech company). Checkout runs in the browser with Paddle.js and
 * passes custom_data.user_id. Two prices:
 *   PADDLE_PRICE_SITE   €4 / month, quantity = number of sites
 *   PADDLE_PRICE_AGENCY €39 / month, up to 25 sites
 *   PADDLE_PRICE_AGENCY_50 €69 / month, up to 50 sites (optional; hidden until set)
 * Webhook signature: Paddle-Signature: ts=...;h1=HMAC_SHA256(secret, `${ts}:${rawBody}`)
 */
const billing = new Hono<AppEnv>();

export const billingConfigured = (env: Env) => billingOn(env) && Boolean(env.PADDLE_CLIENT_TOKEN && env.PADDLE_PRICE_SITE && env.PADDLE_PRICE_AGENCY);

billing.get('/', requireUser, async (c) => {
  const u = c.get('user')!;
  const row = await c.env.DB.prepare('SELECT plan, plan_status, site_quota, paddle_subscription_id FROM users WHERE id = ?').bind(u.id).first<any>();
  const used = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM sites WHERE user_id = ? AND gift_free = 0').bind(u.id).first<{ n: number }>();
  return c.json({
    plan: row.plan, status: row.plan_status, quota: row.site_quota, used: used?.n ?? 0, subscribed: Boolean(row.paddle_subscription_id),
    paddle: billingConfigured(c.env) ? { env: c.env.PADDLE_ENV, token: c.env.PADDLE_CLIENT_TOKEN, site: c.env.PADDLE_PRICE_SITE, agency: c.env.PADDLE_PRICE_AGENCY, agency50: c.env.PADDLE_PRICE_AGENCY_50 || null } : null,
    gift: (await c.env.DB.prepare('SELECT domain FROM sites WHERE user_id = ? AND gift_free = 1').bind(u.id).first<{ domain: string }>())?.domain ?? null,
    userId: u.id, email: u.email,
  });
});

billing.post('/paddle-webhook', async (c) => {
  const secret = c.env.PADDLE_WEBHOOK_SECRET;
  if (!secret || !billingOn(c.env)) return c.json({ error: 'Billing not configured.' }, 503);
  const raw = await c.req.text();
  if (raw.length > 512_000) return c.json({ error: 'Too large.' }, 413);
  const sig = c.req.header('Paddle-Signature') || '';
  const parts = Object.fromEntries(sig.split(';').map((p) => p.split('=') as [string, string]));
  const ts = Number(parts.ts);
  if (!parts.ts || !parts.h1 || !Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return c.json({ error: 'Bad signature.' }, 401);
  if (!safeEqual(await hmacHex(secret, `${parts.ts}:${raw}`), parts.h1)) return c.json({ error: 'Bad signature.' }, 401);

  const evt = JSON.parse(raw) as { event_type: string; occurred_at?: string; data: any };
  if (!evt.event_type?.startsWith('subscription.')) return c.json({ ok: true });
  const d = evt.data;
  const userId = d?.custom_data?.user_id;
  if (typeof userId !== 'string') return c.json({ ok: true });
  const env = c.env;
  // custom_data.user_id comes from the browser at checkout, so anyone can put
  // another user's id there. Only the subscription already linked to the account
  // may change it; a new subscription may link only while none is linked.
  const owner = await env.DB.prepare('SELECT paddle_subscription_id, paddle_event_at, plan_status FROM users WHERE id = ?').bind(userId)
    .first<{ paddle_subscription_id: string | null; paddle_event_at: number | null; plan_status: string }>();
  if (!owner || owner.plan_status === 'lifetime') return c.json({ ok: true }); // free-forever accounts are not touched by billing events
  // Paddle may deliver events out of order and retries them: an older event must not undo a newer one.
  const at = Date.parse(String(evt.occurred_at || '')) || Date.now();
  if (owner.paddle_event_at && at < owner.paddle_event_at) {
    await audit(env, userId, 'billing.ignored_stale_event', String(evt.event_type).slice(0, 64));
    return c.json({ ok: true });
  }
  if (owner.paddle_subscription_id && owner.paddle_subscription_id !== d.id) {
    await audit(env, userId, 'billing.ignored_foreign_subscription', String(d.id ?? '').slice(0, 64));
    return c.json({ ok: true });
  }
  const items: { price?: { id?: string }; quantity?: number }[] = d.items || [];
  const agency50 = env.PADDLE_PRICE_AGENCY_50 ? items.find((i) => i.price?.id === env.PADDLE_PRICE_AGENCY_50) : undefined;
  const agency = items.find((i) => i.price?.id === env.PADDLE_PRICE_AGENCY);
  const site = items.find((i) => i.price?.id === env.PADDLE_PRICE_SITE);
  const status = d.status === 'active' || d.status === 'trialing' ? 'active' : d.status === 'past_due' ? 'past_due' : 'canceled';
  if (status === 'canceled' && !owner.paddle_subscription_id) return c.json({ ok: true }); // nothing linked to cancel
  let plan = 'free', quota = 1;
  if (status !== 'canceled') {
    if (agency50) { plan = 'agency'; quota = 50; }
    else if (agency) { plan = 'agency'; quota = 25; }
    else if (site) { plan = 'site'; quota = Math.max(1, Math.min(49, Number(site.quantity) || 1)); }
    else return c.json({ ok: true });
  }
  await env.DB.prepare('UPDATE users SET plan = ?, plan_status = ?, site_quota = ?, paddle_customer_id = ?, paddle_subscription_id = ?, paddle_event_at = ? WHERE id = ?')
    .bind(plan, status, quota, d.customer_id ?? null, status === 'canceled' ? null : d.id ?? null, at, userId).run();
  await audit(env, userId, `billing.${evt.event_type}`, `${plan}:${quota}`);
  // Re-publish banners so the "Gladnod" badge follows the plan.
  const sites = await env.DB.prepare('SELECT id, key, user_id, config, revision, domain FROM sites WHERE user_id = ?').bind(userId).all<any>();
  c.executionCtx.waitUntil(Promise.all(sites.results.map((s) => publishSite(env, s))));
  return c.json({ ok: true });
});

export default billing;
