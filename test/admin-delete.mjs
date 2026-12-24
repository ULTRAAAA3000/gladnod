// Admin deletes test accounts. Needs `wrangler dev` with SUPERADMIN_EMAILS=admin-del@example.com in .dev.vars,
// and the admin's email marked verified: npx wrangler d1 execute DB --local --command "UPDATE users SET email_verified=1 WHERE email='admin-del@example.com'"
// (the script prints that command if the admin is not verified yet). Run: npm run test:admin-delete
const BASE = process.env.BASE_URL || 'http://localhost:8787';
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); console.log(`  ✓ ${m}`); };
async function person(email) {
  const jar = new Map();
  const call = async (path, method = 'GET', body) => {
    const r = await fetch(BASE + path, { method, redirect: 'manual', headers: { Origin: BASE, 'Content-Type': 'application/json', Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  let r = await call('/api/auth/signup', 'POST', { name: 'Tester', email, password: 'purple walrus harmonica', terms: true, t: Date.now() - 5000, hp: '' });
  if (r.status === 409 || r.json?.verify === true && r.status === 200) { /* exists or new */ }
  r = await call('/api/auth/login', 'POST', { email, password: 'purple walrus harmonica' });
  return { call, id: (await call('/api/me')).json?.user?.id ?? (await call('/api/me')).json?.id };
}
const stamp = Date.now().toString(36);
const admin = await person('admin-del@example.com');
const a = await person(`victim-a-${stamp}@example.com`);
const b = await person(`victim-b-${stamp}@example.com`);
assert(a.id && b.id && admin.id, 'accounts exist');
assert((await a.call('/api/admin/users/delete', 'POST', { ids: [b.id], confirm: 'DELETE' })).status === 404, 'normal user cannot reach admin delete');
const probe = await admin.call('/api/admin/users/delete', 'POST', { ids: [], confirm: 'DELETE' });
if (probe.status === 404) { console.log(`Admin not verified yet. Run:\nnpx wrangler d1 execute DB --local --command "UPDATE users SET email_verified=1 WHERE email='admin-del@example.com'"`); process.exit(1); }
assert(probe.status === 400, 'needs at least one account');
assert((await admin.call('/api/admin/users/delete', 'POST', { ids: [a.id] })).status === 400, 'needs typed DELETE');
let r = await admin.call('/api/admin/users/delete', 'POST', { ids: [admin.id], confirm: 'DELETE' });
assert(r.json.deleted.length === 0 && r.json.skipped.length === 1, 'cannot delete yourself / operator');
r = await admin.call('/api/admin/users/delete', 'POST', { ids: [a.id, b.id], confirm: 'DELETE' });
assert(r.status === 200 && r.json.deleted.length === 2, 'two accounts deleted at once');
assert((await a.call('/api/me')).status === 401, 'deleted account has no session');
assert((await admin.call('/api/auth/login', 'POST', { email: `victim-a-${stamp}@example.com`, password: 'purple walrus harmonica' })).status === 401, 'deleted account cannot sign in');
console.log('\nAdmin delete checks passed.');
