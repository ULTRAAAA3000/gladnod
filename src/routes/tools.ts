import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { clientKey, rateLimit, verifyTurnstile } from '../lib/security';
import { normalizeDomain } from '../lib/util';
import { cachedCheck, savedCheck } from '../lib/check';

/** Free public tools: cookie scanner and Consent Mode checker. No account; Turnstile, rate limits and a daily cap. */
const tools = new Hono<AppEnv>();

tools.post('/check', rateLimit('RL_STRICT', 'tool'), async (c) => {
  const b = await c.req.json<{ domain?: unknown; turnstile?: unknown; hp?: unknown }>().catch(() => ({} as { domain?: unknown; turnstile?: unknown; hp?: unknown }));
  if (b.hp) return c.json({ error: 'Something went wrong. Reload the page and try again.' }, 400);
  const domain = normalizeDomain(b.domain);
  if (!domain) return c.json({ error: 'Enter a website address, like example.com.', fields: { domain: 'Enter a website address, like example.com.' } }, 400);
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: 'The security check failed. Reload the page and try again.' }, 400);
  const out = await cachedCheck(c.env, domain, await clientKey(c, 'toolday'));
  if ('error' in out) return c.json({ error: out.error }, out.status);
  return c.json(out);
});

/** A saved result for a shared link: read only, no fresh check, so it needs no Turnstile and uses no quota. */
tools.get('/result', rateLimit('RL_API', 'toolres'), async (c) => {
  const domain = normalizeDomain(c.req.query('domain'));
  const result = domain ? await savedCheck(c.env, domain) : null;
  if (!result) return c.json({ error: 'No saved result for this site.' }, 404);
  return c.json({ result, cached: true });
});

export default tools;
