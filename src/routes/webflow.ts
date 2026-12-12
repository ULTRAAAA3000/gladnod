import { Hono } from 'hono';
import type { Context } from 'hono';
import { html } from 'hono/html';
import type { AppEnv, Env } from '../env';
import { limited } from '../lib/security';
import { seal, unseal } from '../lib/shopify';
import { scriptUrl, scriptsBucket } from '../lib/banner';
import { proseShell } from '../views/marketing';
import { face } from '../views/layout';

/**
 * Webflow Marketplace app (Data Client). The site owner signs in with Webflow, picks a site and
 * pastes their Gladnod site key; we register a tiny inline loader through the Custom Code API and
 * apply it to the site's <head>. The Webflow token lives only in an encrypted, HttpOnly cookie
 * for one hour: nothing is stored in our database.
 */
const webflow = new Hono<AppEnv>();
const API = 'https://api.webflow.com/v2';
const SCOPES = 'sites:read custom_code:read custom_code:write';
const TOKEN_COOKIE = '__Host-gn_wf';
const STATE_COOKIE = '__Host-gn_wf_state';
const SCRIPT_NAME = 'Gladnod';

const on = (env: Env) => Boolean(env.WEBFLOW_CLIENT_ID && env.WEBFLOW_CLIENT_SECRET);
const redirectUri = (env: Env) => `${env.APP_URL.replace(/\/$/, '')}/webflow/callback`;

function cookie(c: Context<AppEnv>, name: string) {
  const m = (c.req.header('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${name.replace(/[-]/g, '\\-')}=([^;]+)`));
  return m ? m[1] : null;
}
const setCookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;

/** Site key from a key or a whole snippet; only our own hosts are accepted. */
export function keyFromSnippet(input: string, env: Env): string | null {
  const v = String(input || '').trim();
  if (/^[a-z2-9]{6,16}$/i.test(v)) return v.toLowerCase();
  const m = /https?:\/\/([a-z0-9.:-]+)\/s\/([a-z2-9]{6,16})\.js/i.exec(v);
  if (!m) return null;
  const hosts = new Set(['gladnod.cc', 'cdn.gladnod.cc', 'gladnod.mrcru96.workers.dev',
    new URL(env.APP_URL).host, env.CDN_URL ? new URL(env.CDN_URL).host : ''].filter(Boolean));
  return hosts.has(m[1].toLowerCase()) ? m[2].toLowerCase() : null;
}

/** The inline script Webflow serves in <head>: loads the banner first, before other scripts. */
export function loaderSource(env: Env, key: string) {
  const src = scriptUrl(env, key);
  return `(function(d){if(window.Gladnod)return;var h=d.head||d.documentElement,s=d.createElement('script');s.src=${JSON.stringify(src)};s.async=false;s.setAttribute('data-cfasync','false');s.setAttribute('data-gn-via','webflow');h.insertBefore(s,h.firstChild)})(document);`;
}

async function wf(env: Env, token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${env.WEBFLOW_API_URL || API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers || {}) },
  });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const err: any = new Error(body?.message || `Webflow answered ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

const shell = (c: Context<AppEnv>, title: string, body: ReturnType<typeof html>, scripts?: string[]) =>
  proseShell(c.env, c.get('user'), title, body, 'Add the Gladnod cookie consent banner to your Webflow site.', scripts);

webflow.get('/webflow', (c) => c.html(shell(c, 'Gladnod for Webflow', html`
<h1>Gladnod for Webflow</h1>
<p class="lede">Add your Gladnod cookie banner to a Webflow site without touching custom code. Google Consent Mode v2 included.</p>
<ol>
  <li>Create a free Gladnod account, add your site and design the banner. Copy the snippet from the Install section.</li>
  <li>Connect Webflow below and pick your site. Paste the snippet.</li>
  <li>Publish your Webflow site. The banner shows on the published site.</li>
</ol>
${on(c.env) ? html`<p><a class="btn btn-primary" href="/webflow/install">Connect Webflow</a></p>` : html`<p><b>The Webflow app is not switched on yet.</b> Until then, paste your snippet in Webflow: Site settings → Custom code → Head code. See <a href="/docs/webflow">the Webflow guide</a>.</p>`}
<p>Gladnod asks Webflow only for: reading your list of sites, and adding or removing its own script in your site’s head. It doesn’t read your pages, CMS or forms, and it keeps no Webflow token after you close the page.</p>`)));

webflow.get('/webflow/install', async (c) => {
  if (!on(c.env)) return c.redirect('/webflow');
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const url = new URL('https://webflow.com/oauth/authorize');
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', c.env.WEBFLOW_CLIENT_ID);
  url.searchParams.set('scope', SCOPES);
  url.searchParams.set('redirect_uri', redirectUri(c.env));
  url.searchParams.set('state', state);
  c.header('Set-Cookie', setCookie(STATE_COOKIE, state, 900));
  return c.redirect(url.toString());
});

const problem = (c: Context<AppEnv>, msg: string, status: 400 | 403 | 502 = 400) => c.html(shell(c, 'Webflow', html`
<div class="empty">${face()}<h2>${msg}</h2><p><a class="btn btn-primary" href="/webflow/install">Try again</a> <a class="btn" href="/docs/webflow">Install by hand</a></p></div>`), status);

webflow.get('/webflow/callback', async (c) => {
  if (!on(c.env)) return c.redirect('/webflow');
  if (c.req.query('error')) return problem(c, 'You didn’t allow access, so nothing was changed.');
  const state = c.req.query('state');
  const code = c.req.query('code');
  const expected = cookie(c, STATE_COOKIE);
  // Installs started on gladnod.cc carry our state. Installs started in the Webflow Marketplace come
  // without state (and without redirect_uri in the authorize link), so the token request leaves it out too.
  const ours = Boolean(state);
  if (!code || (ours && (!expected || state !== expected))) return problem(c, 'This link expired. Start again from Webflow.', 403);
  if (await limited(c, 'RL_API', 'webflow')) return problem(c, 'Too many attempts. Wait a minute and try again.');
  const res = await fetch(c.env.WEBFLOW_TOKEN_URL || 'https://api.webflow.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ client_id: c.env.WEBFLOW_CLIENT_ID, client_secret: c.env.WEBFLOW_CLIENT_SECRET!, code, grant_type: 'authorization_code', ...(ours ? { redirect_uri: redirectUri(c.env) } : {}) }),
  });
  const body = await res.json().catch(() => null) as { access_token?: string } | null;
  if (!res.ok || !body?.access_token) return problem(c, 'Webflow didn’t accept the sign-in. Try again.', 502);
  c.header('Set-Cookie', setCookie(TOKEN_COOKIE, await seal(c.env, `wf:${body.access_token}`), 3600));
  c.header('Set-Cookie', setCookie(STATE_COOKIE, '', 0), { append: true });
  return c.redirect('/webflow/setup');
});

webflow.get('/webflow/setup', (c) => c.html(shell(c, 'Gladnod for Webflow', html`
<h1>Add the banner to Webflow</h1>
<p class="lede">Paste your Gladnod snippet (or only the site key) next to the Webflow site, then publish that site in Webflow.</p>
<p>No Gladnod account yet? <a href="/signup?src=webflow" target="_blank" rel="noopener">Create one for free</a>, add your site and copy the snippet from its Install section.</p>
<div id="wf-sites" aria-live="polite"><p>Loading your Webflow sites…</p></div>
<p class="muted">The connection to Webflow ends when you close this page or after an hour.</p>`, ['/js/pages/webflow.js'])));

/* ---------- JSON API for the setup page ---------- */

async function token(c: Context<AppEnv>) {
  const v = await unseal(c.env, cookie(c, TOKEN_COOKIE));
  return v && v.startsWith('wf:') ? v.slice(3) : null;
}

interface Applied { id: string; version: string; location: 'header' | 'footer'; attributes?: Record<string, string> }

async function gladnodScriptIds(env: Env, t: string, siteId: string) {
  const reg = await wf(env, t, `/sites/${encodeURIComponent(siteId)}/registered_scripts`);
  return new Set<string>((reg?.registeredScripts || []).filter((s: any) => s.displayName === SCRIPT_NAME).map((s: any) => s.id));
}
async function applied(env: Env, t: string, siteId: string): Promise<Applied[]> {
  const cur = await wf(env, t, `/sites/${encodeURIComponent(siteId)}/custom_code`).catch((e) => { if (e.status === 404) return null; throw e; });
  return (cur?.scripts || []) as Applied[];
}

webflow.use('/api/webflow/*', async (c, next) => {
  if (!on(c.env)) return c.json({ error: 'The Webflow app is not switched on.' }, 404);
  if (await limited(c, 'RL_API', 'webflow')) return c.json({ error: 'Too many requests. Wait a minute.' }, 429);
  return next();
});

webflow.get('/api/webflow/sites', async (c) => {
  const t = await token(c);
  if (!t) return c.json({ error: 'Your Webflow connection expired.', reconnect: true }, 401);
  try {
    const list = await wf(c.env, t, '/sites');
    const sites = await Promise.all((list?.sites || []).slice(0, 50).map(async (s: any) => {
      const ids = await gladnodScriptIds(c.env, t, s.id).catch(() => new Set<string>());
      const scripts = ids.size ? await applied(c.env, t, s.id).catch(() => []) : [];
      return {
        id: String(s.id),
        name: String(s.displayName || s.shortName || s.id),
        domain: (s.customDomains?.[0]?.url as string) || (s.shortName ? `${s.shortName}.webflow.io` : ''),
        installed: scripts.some((x) => ids.has(x.id)),
      };
    }));
    return c.json({ sites });
  } catch (e: any) {
    if (e.status === 401) return c.json({ error: 'Your Webflow connection expired.', reconnect: true }, 401);
    return c.json({ error: 'Webflow didn’t answer. Try again in a minute.' }, 502);
  }
});

webflow.post('/api/webflow/sites/:id', async (c) => {
  const t = await token(c);
  if (!t) return c.json({ error: 'Your Webflow connection expired.', reconnect: true }, 401);
  const siteId = c.req.param('id');
  if (!/^[a-f0-9]{24}$/i.test(siteId)) return c.json({ error: 'Unknown site.' }, 400);
  const body = await c.req.json().catch(() => ({})) as { snippet?: string };
  const key = keyFromSnippet(body.snippet || '', c.env);
  if (!key) return c.json({ error: 'That is not a Gladnod snippet. Copy it from the Install section of your dashboard.' }, 400);
  if (!await scriptsBucket(c.env).head(`s/${key}.js`)) return c.json({ error: 'No Gladnod site has this key. Check the snippet in your dashboard and publish the banner once.' }, 400);
  try {
    const version = `1.0.${Math.floor(Date.now() / 1000)}`;
    const reg = await wf(c.env, t, `/sites/${siteId}/registered_scripts/inline`, {
      method: 'POST', body: JSON.stringify({ sourceCode: loaderSource(c.env, key), version, displayName: SCRIPT_NAME, canCopy: false }),
    });
    const ids = await gladnodScriptIds(c.env, t, siteId);
    ids.add(reg.id);
    const keep = (await applied(c.env, t, siteId)).filter((s) => !ids.has(s.id));
    await wf(c.env, t, `/sites/${siteId}/custom_code`, {
      method: 'PUT', body: JSON.stringify({ scripts: [{ id: reg.id, version: reg.version || version, location: 'header' }, ...keep] }),
    });
    return c.json({ ok: true });
  } catch (e: any) {
    if (e.status === 401) return c.json({ error: 'Your Webflow connection expired.', reconnect: true }, 401);
    return c.json({ error: `Webflow didn’t accept the script: ${String(e.message || '').slice(0, 200)}` }, 502);
  }
});

webflow.delete('/api/webflow/sites/:id', async (c) => {
  const t = await token(c);
  if (!t) return c.json({ error: 'Your Webflow connection expired.', reconnect: true }, 401);
  const siteId = c.req.param('id');
  if (!/^[a-f0-9]{24}$/i.test(siteId)) return c.json({ error: 'Unknown site.' }, 400);
  try {
    const ids = await gladnodScriptIds(c.env, t, siteId);
    const keep = (await applied(c.env, t, siteId)).filter((s) => !ids.has(s.id));
    if (keep.length) await wf(c.env, t, `/sites/${siteId}/custom_code`, { method: 'PUT', body: JSON.stringify({ scripts: keep }) });
    else await wf(c.env, t, `/sites/${siteId}/custom_code`, { method: 'DELETE' }).catch((e) => { if (e.status !== 404) throw e; });
    return c.json({ ok: true });
  } catch (e: any) {
    if (e.status === 401) return c.json({ error: 'Your Webflow connection expired.', reconnect: true }, 401);
    return c.json({ error: 'Webflow didn’t answer. Try again in a minute.' }, 502);
  }
});

export default webflow;
