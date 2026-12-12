/**
 * Test entry for the Shopify app: the real Worker, with fetch() to *.myshopify.com answered by a fake
 * Shopify (token exchange, refresh, Admin GraphQL). Used by test/shopify/flow.mjs via wrangler.test.jsonc.
 */
import worker from '../../src/index';

const realFetch = globalThis.fetch;
const state = { subStatus: '' as string, calls: [] as string[], wfRegistered: [] as any[], wfApplied: null as any[] | null };
const WF_SITE = '64a1b2c3d4e5f60718293a4b';

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input as any, init);
  const u = new URL(req.url);
  if (u.hostname === 'api.webflow.com') return fakeWebflow(req, u);
  if (!u.hostname.endsWith('.myshopify.com')) return realFetch(input as any, init);
  const body = await req.text();
  state.calls.push(`${u.pathname} ${body.slice(0, 3000)}`);
  if (u.pathname === '/admin/oauth/access_token') {
    const p = new URLSearchParams(body);
    if (p.get('grant_type') === 'refresh_token') return Response.json({ access_token: 'shpat_refreshed', expires_in: 3600, refresh_token: 'r2', refresh_token_expires_in: 7776000 });
    if (p.get('expiring') !== '1' || p.get('subject_token_type') !== 'urn:ietf:params:oauth:token-type:id_token') return new Response('bad', { status: 400 });
    return Response.json({ access_token: 'shpat_first', expires_in: 3600, refresh_token: 'r1', refresh_token_expires_in: 7776000, scope: '' });
  }
  if (u.pathname.endsWith('/graphql.json')) {
    if (!req.headers.get('X-Shopify-Access-Token')?.startsWith('shpat_')) return new Response('unauthorized', { status: 401 });
    const q = JSON.parse(body).query as string;
    if (q.includes('shop {')) return Response.json({ data: {
      shop: { name: 'Demo Store', myshopifyDomain: u.hostname, primaryDomain: { host: 'www.demo-shop.com' } },
      currentAppInstallation: { id: 'gid://shopify/AppInstallation/1', activeSubscriptions: state.subStatus ? [{ id: 'gid://shopify/AppSubscription/9', name: 'Gladnod Pro', status: state.subStatus, test: true }] : [] },
    } });
    if (q.includes('metafieldsSet')) return Response.json({ data: { metafieldsSet: { userErrors: [] } } });
    if (q.includes('appSubscriptionCreate')) return Response.json({ data: { appSubscriptionCreate: { confirmationUrl: `https://${u.hostname}/admin/charges/confirm`, userErrors: [] } } });
    if (q.includes('appSubscriptionCancel')) return Response.json({ data: { appSubscriptionCancel: { userErrors: [] } } });
  }
  return new Response('not found', { status: 404 });
}) as typeof fetch;

/** Fake Webflow: OAuth token exchange, sites, registered scripts and site custom code. */
async function fakeWebflow(req: Request, u: URL) {
  const body = await req.text();
  state.calls.push(`webflow ${req.method} ${u.pathname} ${body.slice(0, 1500)}`);
  if (u.pathname === '/oauth/access_token') {
    const p = new URLSearchParams(body);
    if (p.get('code') !== 'goodcode' || p.get('client_secret') !== 'wfsecret') return Response.json({ error: 'invalid_grant' }, { status: 400 });
    return Response.json({ access_token: 'wf_token_1', token_type: 'bearer' });
  }
  if (req.headers.get('Authorization') !== 'Bearer wf_token_1') return Response.json({ message: 'Unauthorized' }, { status: 401 });
  const base = `/v2/sites/${WF_SITE}`;
  if (u.pathname === '/v2/sites') return Response.json({ sites: [{ id: WF_SITE, displayName: 'Bakery', shortName: 'bakery', customDomains: [{ id: '1', url: 'bakery.example' }] }] });
  if (u.pathname === `${base}/registered_scripts` && req.method === 'GET') return Response.json({ registeredScripts: state.wfRegistered });
  if (u.pathname === `${base}/registered_scripts/inline` && req.method === 'POST') {
    const b = JSON.parse(body);
    if (b.sourceCode.length > 2000 || !/^[A-Za-z0-9 ]{1,50}$/.test(b.displayName) || !/^\d+\.\d+\.\d+$/.test(b.version)) return Response.json({ message: 'Validation Error' }, { status: 400 });
    const reg = { id: b.displayName.toLowerCase(), displayName: b.displayName, version: b.version, hostedLocation: 'https://cdn.webflow.example/x.js' };
    state.wfRegistered.push(reg);
    return Response.json(reg, { status: 201 });
  }
  if (u.pathname === `${base}/custom_code`) {
    if (req.method === 'GET') return state.wfApplied ? Response.json({ scripts: state.wfApplied }) : Response.json({ message: 'Not found' }, { status: 404 });
    if (req.method === 'PUT') { state.wfApplied = JSON.parse(body).scripts; return Response.json({ scripts: state.wfApplied }); }
    if (req.method === 'DELETE') { state.wfApplied = null; return new Response(null, { status: 204 }); }
  }
  return Response.json({ message: 'Not found' }, { status: 404 });
}

export default {
  ...worker,
  async fetch(req: Request, env: any, ctx: ExecutionContext) {
    const u = new URL(req.url);
    if (u.pathname === '/__mock/state') {
      if (req.method === 'POST') Object.assign(state, await req.json());
      return Response.json(state);
    }
    if (u.pathname === '/__mock/sql') return Response.json((await env.DB.prepare(await req.text()).all()).results);
    if (u.pathname === '/__mock/r2put') { await env.FILES.put(u.searchParams.get('key')!, await req.text()); return new Response('ok'); }
    if (u.pathname === '/__mock/r2') { const o = await env.FILES.get(u.searchParams.get('key')!); return new Response(o ? o.body : null, { status: o ? 200 : 404 }); }
    return worker.fetch(req, env, ctx);
  },
};
