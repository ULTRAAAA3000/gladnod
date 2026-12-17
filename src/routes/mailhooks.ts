import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { applyResendEvent, verifySvix } from '../lib/maillog';

/**
 * Resend delivery webhooks: POST /api/email/resend-webhook.
 * Set up in Resend → Webhooks with this URL; the signing secret goes into the RESEND_WEBHOOK_SECRET secret.
 * No session and no CSRF check: the Svix signature is the only proof, checked before anything is read.
 */
const hooks = new Hono<AppEnv>();

hooks.post('/api/email/resend-webhook', async (c) => {
  const secret = c.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return c.json({ error: 'Not configured.' }, 503);
  if (Number(c.req.header('Content-Length') || 0) > 64_000) return c.json({ error: 'Too large.' }, 413);
  const raw = await c.req.text();
  if (raw.length > 64_000) return c.json({ error: 'Too large.' }, 413);
  const ok = await verifySvix(secret, {
    id: c.req.header('svix-id') || c.req.header('webhook-id'),
    timestamp: c.req.header('svix-timestamp') || c.req.header('webhook-timestamp'),
    signature: c.req.header('svix-signature') || c.req.header('webhook-signature'),
  }, raw);
  if (!ok) return c.json({ error: 'Bad signature.' }, 401);
  let evt: unknown;
  try { evt = JSON.parse(raw); } catch { return c.json({ error: 'Bad JSON.' }, 400); }
  // Answer 200 even for events we don't track, or Resend retries them for days.
  const result = await applyResendEvent(c.env, evt);
  return c.json({ ok: true, result });
});

export default hooks;
