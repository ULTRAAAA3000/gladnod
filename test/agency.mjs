// Agency mode against a running `wrangler dev` (default http://localhost:8787, no mail provider, BILLING off).
// Roles (owner, manager, client), invites, horizontal privilege checks on every site endpoint, bulk actions,
// templates, client report scope, white-label and what happens when people leave or accounts go.
// Run: npm run dev, then npm run test:agency
const BASE = process.env.BASE_URL || 'http://localhost:8787';
const stamp = Date.now().toString(36);
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };

/** A signed-in person: cookie jar + JSON helper. */
async function person(tag) {
  const jar = new Map();
  const call = async (path, method = 'GET', body, raw = false) => {
    const headers = { Origin: BASE, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    if (raw) return r;
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  const email = `${tag}-${stamp}@example.com`;
  const r = await call('/api/auth/signup', 'POST', { name: `${tag[0].toUpperCase()}${tag.slice(1)} Tester`, email, password: 'purple walrus harmonica', terms: true, t: Date.now() - 5000, hp: '' });
  assert(r.status === 200, `signup ${tag} (${r.status} ${JSON.stringify(r.json)})`);
  const me = await call('/api/me');
  return { call, email, id: me.json.user.id };
}

const A = await person('agency');
const M = await person('manager');
const C = await person('client');
const X = await person('stranger');
ok('four accounts: agency owner, manager, client, stranger');

const add = async (p, domain, extra = {}) => {
  const r = await p.call('/api/sites', 'POST', { domain, ...extra });
  assert(r.status === 200, `site ${domain} (${r.status} ${JSON.stringify(r.json)})`);
  return r.json.id;
};
const s1 = await add(A, `one-${stamp}.com`, { client: 'Acme' });
const s2 = await add(A, `two-${stamp}.com`, { client: 'Acme' });
const s3 = await add(A, `three-${stamp}.com`, { client: 'Beta Shop' });
const sx = await add(X, `x-${stamp}.com`);
ok('agency has 3 sites with client names, stranger has 1');

// Policy link on s1 stays when a banner is copied onto it.
const cfg1 = (await A.call(`/api/sites/${s1}`)).json.config;
assert((await A.call(`/api/sites/${s1}/banner`, 'PUT', { config: { ...cfg1, policyUrl: 'https://one.example/privacy' } })).status === 200, 'policy url on s1');
const cfg2 = (await A.call(`/api/sites/${s2}`)).json.config;
assert((await A.call(`/api/sites/${s2}/banner`, 'PUT', { config: { ...cfg2, accent: '#2F6B4F', theme: 'dark', policyUrl: 'https://two.example/privacy' } })).status === 200, 'style s2');

/* ---------- Invites ---------- */
let r = await A.call('/api/team/invites', 'POST', { email: M.email, role: 'manager' });
assert(r.status === 200 && r.json.link, `invite manager (${r.status} ${JSON.stringify(r.json)})`);
const mTok = r.json.link.split('#')[1];
r = await A.call('/api/team/invites', 'POST', { email: C.email, role: 'client', sites: [s1] });
assert(r.status === 200, 'invite client');
const cTok = r.json.link.split('#')[1];
assert((await A.call('/api/team/invites', 'POST', { email: 'z@example.com', role: 'client', sites: [] })).status === 400, 'client invite needs sites');
assert((await A.call('/api/team/invites', 'POST', { email: 'z@example.com', role: 'client', sites: [sx] })).status === 400, 'cannot invite to someone else’s site');
assert((await A.call('/api/team/invites', 'POST', { email: 'z@example.com', role: 'owner' })).status === 400, 'no owner role via invite');
assert((await A.call('/api/team/invites', 'POST', { email: A.email, role: 'manager' })).status === 400, 'cannot invite yourself');
ok('invites: manager and client sent; bad role, foreign sites, empty client sites, self rejected');

r = await X.call('/api/team/invites/accept', 'POST', { token: mTok });
assert(r.status === 403, `stranger cannot use the manager's link (${r.status})`);
r = await X.call('/api/team/invites/peek', 'POST', { token: mTok });
assert(r.status === 200 && r.json.matches === false && !r.json.email.includes(M.email.split('@')[0]), 'peek shows a masked address and no match');
assert((await M.call('/api/team/invites/accept', 'POST', { token: 'x'.repeat(43) })).status === 404, 'made-up token');
assert((await M.call('/api/team/invites/accept', 'POST', { token: mTok })).status === 200, 'manager accepts');
assert((await M.call('/api/team/invites/accept', 'POST', { token: mTok })).status === 404, 'link is single-use');
assert((await C.call('/api/team/invites/accept', 'POST', { token: cTok })).status === 200, 'client accepts');
ok('only the invited address can accept; links are single use');

/* ---------- Client: read only, picked sites only ---------- */
r = await C.call('/api/sites');
assert(r.json.sites.length === 1 && r.json.sites[0].id === s1 && r.json.sites[0].role === 'client', 'client sees only s1');
assert(!('config' in r.json.sites[0]) && !('check_result' in r.json.sites[0]), 'client list has no banner settings');
r = await C.call(`/api/sites/${s1}`);
assert(r.status === 200 && !r.json.config && !r.json.snippet && !r.json.site.key, 'client site view has no key, config or snippet');
r = await C.call(`/api/sites/${s1}/stats`);
assert(r.status === 200 && !r.json.usage && r.json.tips.length === 0, 'client stats without usage and tips');
for (const [m, p, b] of [
  ['GET', `/api/sites/${s2}`], ['GET', `/api/sites/${s2}/stats`], ['GET', `/api/sites/${s1}/consents`], ['GET', `/api/sites/${s1}/consents.csv`],
  ['GET', `/api/sites/${s1}/cookies`], ['GET', `/api/sites/${s1}/policy`], ['GET', `/api/sites/${s1}/archives/2026-01-01`],
  ['PUT', `/api/sites/${s1}/banner`, { config: cfg1 }], ['PUT', `/api/sites/${s1}/settings`, { domain: 'evil.com' }], ['PUT', `/api/sites/${s1}/client`, { client: 'x' }],
  ['PUT', `/api/sites/${s1}/cookies`, { name: '_x', category: 'analytics' }], ['POST', `/api/sites/${s1}/reconsent`, {}], ['POST', `/api/sites/${s1}/scan`, {}],
  ['DELETE', `/api/sites/${s1}`], ['DELETE', `/api/sites/${s1}/logo`], ['PUT', `/api/sites/${s1}/policy`, { on: true }],
]) {
  const x = await C.call(p, m, b);
  assert(x.status === 404, `client ${m} ${p} -> ${x.status}`);
}
r = await C.call('/api/sites/bulk', 'POST', { action: 'reconsent', ids: [s1, s2] });
assert(r.status === 200 && r.json.done === 0 && r.json.skipped.length === 2, 'client bulk does nothing');
assert((await C.call('/api/team/templates', 'POST', { name: 't', site: s1 })).status === 404, 'client cannot save templates');
r = await C.call(`/app/sites/${s1}/banner`, 'GET', undefined, true);
assert(r.status === 302 && r.headers.get('location') === `/app/sites/${s1}`, 'client editing pages redirect to the read-only page');
r = await C.call(`/app/sites/${s1}`, 'GET', undefined, true);
const clientPage = await r.text();
assert(r.status === 200 && clientPage.includes('Read-only view') && !clientPage.includes('Test install'), 'client page is read only');
assert((await C.call(`/app/report?site=${s2}`, 'GET', undefined, true)).status === 404, 'no report for a site not shared');
assert((await C.call(`/app/report?site=${s1}`, 'GET', undefined, true)).status === 200, 'report for the shared site');
ok('client: one site, read only, 404 on every other endpoint (16 checked), no bulk, no templates');

/* ---------- Manager: edits all owner sites, cannot delete or reach others ---------- */
r = await M.call('/api/sites');
assert(r.json.sites.filter((s) => s.role === 'manager').length === 3, 'manager sees the 3 agency sites');
r = await M.call(`/api/sites/${s3}/banner`, 'PUT', { config: { ...cfg1, theme: 'yolk' } });
assert(r.status === 200, 'manager edits a banner');
assert((await M.call(`/api/sites/${s3}/consents`)).status === 200, 'manager reads the consent log');
assert((await M.call(`/api/sites/${s3}`, 'DELETE')).status === 404, 'manager cannot delete a site');
assert((await M.call(`/api/sites/${sx}`)).status === 404, 'manager cannot see the stranger’s site');
assert((await X.call(`/api/sites/${s1}`)).status === 404, 'stranger cannot see agency sites');
r = await M.call('/api/sites', 'POST', { domain: `four-${stamp}.com`, owner: A.id });
assert(r.status === 402, `manager adding a 4th site hits the agency's quota (${r.status})`);
assert((await M.call('/api/sites', 'POST', { domain: `four-${stamp}.com`, owner: X.id })).status === 403, 'manager cannot add sites to an account they don’t manage');
assert((await C.call('/api/sites', 'POST', { domain: `four-${stamp}.com`, owner: A.id })).status === 403, 'client cannot add sites to the agency');
assert((await M.call(`/api/team/members/${C.id}`, 'PUT', { role: 'manager' })).status === 404, 'manager cannot change the agency team');
assert((await M.call(`/api/team/members/${C.id}`, 'DELETE')).status === 200 && (await C.call(`/api/sites/${s1}`)).status === 200, 'manager’s DELETE only touches their own (empty) team');
ok('manager: edits, reads log, no delete, no other accounts, owner quota applies, cannot manage the team');

/* ---------- Templates and bulk ---------- */
r = await M.call('/api/team/templates', 'POST', { name: 'Dark green', site: s2 });
assert(r.status === 200, 'manager saves a template');
const tpl = r.json.id;
r = await A.call('/api/team');
assert(r.json.templates.some((t) => t.id === tpl && t.mine), 'template belongs to the agency account');
assert((await X.call(`/api/team/templates/${tpl}`, 'DELETE')).status === 404, 'stranger cannot delete it');
r = await X.call('/api/sites/bulk', 'POST', { action: 'banner', ids: [sx], from: { template: tpl } });
assert(r.status === 400, 'stranger cannot use the template');
r = await X.call('/api/sites/bulk', 'POST', { action: 'banner', ids: [sx], from: { site: s2 } });
assert(r.status === 400, 'stranger cannot copy an agency banner');
r = await M.call('/api/sites/bulk', 'POST', { action: 'banner', ids: [s1, s3, sx], from: { template: tpl } });
assert(r.status === 200 && r.json.done === 2 && r.json.skipped.length === 1 && r.json.skipped[0] === sx, 'bulk applies to 2, skips the foreign site');
const after = (await A.call(`/api/sites/${s1}`)).json.config;
assert(after.accent === '#2F6B4F' && after.theme === 'dark' && after.policyUrl === 'https://one.example/privacy', 'copy keeps the site’s own policy link');
r = await A.call('/api/sites/bulk', 'POST', { action: 'client', ids: [s3], client: 'Acme' });
assert(r.json.done === 1, 'bulk client name');
r = await A.call('/api/sites/bulk', 'POST', { action: 'reconsent', ids: Array.from({ length: 51 }, (_, i) => `${s1.slice(0, 10)}${i}xxxxxxxx`) });
assert(r.status === 400, 'bulk caps at 50 ids');
ok('templates shared in the account only; bulk copy skips foreign sites and keeps policy links; caps');

/* ---------- Reports and white-label ---------- */
r = await A.call('/app/report?client=Acme', 'GET', undefined, true);
let page = await r.text();
assert(r.status === 200 && page.includes('Acme (3 sites)'), 'client report covers Acme’s 3 sites');
assert((await X.call('/app/report?client=Acme', 'GET', undefined, true)).status === 404, 'stranger has no Acme report');
assert((await A.call('/api/team/brand', 'PUT', { name: 'Pixel <b>Crew</b>', on: true })).status === 200, 'brand on');
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
r = await A.call('/api/team/brand/logo', 'PUT', { image: png });
assert(r.status === 200, `brand logo (${r.status} ${JSON.stringify(r.json)})`);
const logo = r.json.logo.split('?')[0];
assert((await C.call(logo, 'GET', undefined, true)).status === 200, 'client can load the agency logo');
assert((await X.call(logo, 'GET', undefined, true)).status === 404, 'stranger cannot');
r = await C.call(`/app/report?site=${s1}`, 'GET', undefined, true);
page = await r.text();
assert(page.includes('Pixel &lt;b&gt;Crew&lt;/b&gt;') && !page.includes('<b>Crew</b>'), 'brand name escaped on the report');
assert(!/class="r-brand"><span class="nod-face"/.test(page) && !page.includes('by Gladnod ('), 'no Gladnod brand on the white-label report');
r = await A.call('/api/team/invites', 'POST', { email: `late-${stamp}@example.com`, role: 'client', sites: [s2] });
assert(r.status === 200, 'invite with brand on');
ok('client report, white-label name and logo (team only), escaped');

/* ---------- Limits ---------- */
// Invites share a 10-a-minute rate limit: wait for a fresh minute first.
await new Promise((res) => setTimeout(res, 61_000));
for (let i = 0; i < 2; i++) await A.call('/api/team/invites', 'POST', { email: `extra${i}-${stamp}@example.com`, role: 'manager' });
r = await A.call('/api/team/invites', 'POST', { email: `toomany-${stamp}@example.com`, role: 'manager' });
assert(r.status === 402, `team limit (5 in beta) counts open invites (${r.status})`);
ok('team size limit includes open invitations');

/* ---------- Leaving, removing, deleting ---------- */
assert((await C.call(`/api/team/memberships/${A.id}`, 'DELETE')).status === 200, 'client leaves');
assert((await C.call(`/api/sites/${s1}`)).status === 404, 'access gone after leaving');
assert((await A.call(`/api/team/members/${M.id}`, 'DELETE')).status === 200, 'owner removes manager');
assert((await M.call(`/api/sites/${s1}`)).status === 404, 'access gone after removal');
assert((await M.call(`/api/team/templates/${tpl}`, 'DELETE')).status === 404, 'removed manager cannot delete templates');
// Back in, then the owner deletes the account: the membership goes with it.
const inv = (await A.call('/api/team')).json.invites;
for (const i of inv) await A.call(`/api/team/invites/${i.id}`, 'DELETE');
r = await A.call('/api/team/invites', 'POST', { email: M.email, role: 'manager' });
assert(r.status === 200, `re-invite (${r.status} ${JSON.stringify(r.json)})`);
assert((await M.call('/api/team/invites/accept', 'POST', { token: r.json.link.split('#')[1] })).status === 200, 'manager back');
assert((await A.call('/api/auth/delete-account', 'POST', { password: 'wrong wrong wrong', confirm: 'DELETE' })).status === 401, 'delete needs the right password');
assert((await A.call('/api/auth/delete-account', 'POST', { password: 'purple walrus harmonica' })).status === 400, 'delete needs the typed confirmation');
assert((await A.call('/api/auth/delete-account', 'POST', { password: 'purple walrus harmonica', confirm: 'DELETE' })).status === 200, 'owner deletes account');
r = await M.call('/api/team');
assert(r.json.workspaces.length === 0, 'membership deleted with the owner');
assert((await M.call(`/api/sites/${s1}`)).status === 404, 'site gone');
ok('leave, remove and account deletion close access at once');

console.log(`\nAll ${step} agency checks passed.`);
