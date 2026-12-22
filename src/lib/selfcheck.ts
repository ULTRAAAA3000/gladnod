import type { Env } from '../env';
import { scriptsBucket } from './banner';
import { build, greetName, mailReady, sendMail } from './mail';
import { addNotice, unsubscribeHeaders, unsubscribeUrl } from './notify';
import { INTEGRATIONS, SILENT_AFTER } from './integrations';
import { DAY, dayKey, now } from './util';

/**
 * Integration self-checks, once a day from the cron (or from the admin "Check now" button).
 * They fetch what each integration publishes (banner core, update feeds, downloads, WordPress.org,
 * npm, the GTM template repository) with a handful of subrequests, so they fit the $5 plan.
 * Nothing about visitors is read. A check that fails twice in a row emails the operator once.
 */

/** Versions of the files in this repository. test/integration-status.mjs fails if they drift from the sources. */
export const EXPECTED = { wordpress: '0.3.1', npm: '0.1.0', joomla: '0.1.0' } as const;
const WP_SLUG = 'gladnod-cookie-consent';
const GTM_REPO = 'ULTRAAAA3000/gladnod-gtm-template';

export type CheckStatus = 'ok' | 'warn' | 'bad' | 'na';
export interface CheckOut { id: string; status: CheckStatus; detail: string; live?: string | null; expected?: string | null }

const timeout = () => AbortSignal.timeout(8000);
const UA = { 'User-Agent': 'GladnodSelfCheck/1.0 (+https://gladnod.cc/docs)' };
const asset = (env: Env, path: string) => env.ASSETS.fetch(new Request(`${env.APP_URL.replace(/\/$/, '')}${path}`));
async function getJson(url: string): Promise<{ status: number; json: any }> {
  const r = await fetch(url, { headers: { ...UA, Accept: 'application/json' }, signal: timeout(), redirect: 'follow' });
  let json: any = null;
  try { json = await r.json(); } catch { /* not json */ }
  return { status: r.status, json };
}
const newer = (a: string, b: string) => { // a newer than b (dotted numbers)
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
};
/** Registry version vs the file in this repository: behind means the release is still pending, ahead means this deploy is old. */
function compare(id: string, live: string | null, expected: string, name: string): CheckOut {
  if (!live) return { id, status: 'bad', detail: `${name}: no version found.`, live, expected };
  if (live === expected) return { id, status: 'ok', detail: `${name} ${live} is live.`, live, expected };
  return newer(live, expected)
    ? { id, status: 'ok', detail: `${name} ${live} is live (newer than the ${expected} in this deploy).`, live, expected }
    : { id, status: 'warn', detail: `${name} shows ${live}, this repository has ${expected}: the release is not published yet.`, live, expected };
}
const failed = (id: string, e: any, what: string): CheckOut => ({ id, status: 'bad', detail: `${what}: ${String(e?.message || e).slice(0, 120)}` });

export async function runSelfChecks(env: Env): Promise<CheckOut[]> {
  const out: CheckOut[] = [];
  const run = async (id: string, what: string, fn: () => Promise<CheckOut>) => { try { out.push(await fn()); } catch (e) { out.push(failed(id, e, what)); } };

  await run('core', 'Banner core', async () => {
    const r = await asset(env, '/b/core.js');
    const text = r.ok ? await r.text() : '';
    return r.ok && text.length > 5000 ? { id: 'core', status: 'ok', detail: `Banner core answers (${Math.round(text.length / 1024)} KB).` }
      : { id: 'core', status: 'bad', detail: `Banner core answered ${r.status}.` };
  });

  // A real site script from the bucket: proves publishing works for every install route that loads /s/<key>.js.
  await run('script', 'Published script', async () => {
    const s = await env.DB.prepare('SELECT key FROM sites WHERE published_at IS NOT NULL ORDER BY last_seen_at DESC LIMIT 1').first<{ key: string }>();
    if (!s) return { id: 'script', status: 'na', detail: 'No published site to test with yet.' };
    const o = await scriptsBucket(env).head(`s/${s.key}.js`);
    return o && o.size > 1000 ? { id: 'script', status: 'ok', detail: 'A published site script is in storage.' } : { id: 'script', status: 'bad', detail: 'The newest published site has no script in storage. Use Republish in /admin.' };
  });

  await run('wordpress', 'WordPress.org', async () => {
    const { status, json } = await getJson(`https://api.wordpress.org/plugins/info/1.0/${WP_SLUG}.json`);
    if (status !== 200 || !json) return { id: 'wordpress', status: 'bad', detail: `WordPress.org answered ${status}.` };
    return compare('wordpress', typeof json.version === 'string' ? json.version : null, EXPECTED.wordpress, 'Plugin');
  });
  await run('npm', 'npm', async () => {
    const { status, json } = await getJson('https://registry.npmjs.org/gladnod/latest');
    if (status !== 200 || !json) return { id: 'npm', status: 'bad', detail: `npm registry answered ${status}.` };
    return compare('npm', typeof json.version === 'string' ? json.version : null, EXPECTED.npm, 'Package');
  });
  await run('gtm', 'GTM template repository', async () => {
    const r = await fetch(`https://raw.githubusercontent.com/${GTM_REPO}/main/template.tpl`, { headers: UA, signal: timeout() });
    const t = r.ok ? await r.text() : '';
    return r.ok && t.includes('___TEMPLATE_PARAMETERS___') ? { id: 'gtm', status: 'ok', detail: 'The public template file is readable (Gallery listing is checked by hand).' }
      : { id: 'gtm', status: 'bad', detail: `Template repository answered ${r.status}.` };
  });
  await run('joomla', 'Joomla update feed', async () => {
    const [feed, zip] = await Promise.all([asset(env, '/downloads/joomla-update.xml'), asset(env, '/downloads/plg_system_gladnod.zip')]);
    const xml = feed.ok ? await feed.text() : '';
    const v = /<version>([\d.]+)<\/version>/.exec(xml)?.[1] || null;
    if (!feed.ok || !zip.ok) return { id: 'joomla', status: 'bad', detail: `Update feed ${feed.status}, zip ${zip.status}.` };
    return compare('joomla', v, EXPECTED.joomla, 'Update feed');
  });
  await run('drupal', 'Drupal download', async () => {
    const zip = await asset(env, '/downloads/gladnod-drupal.zip');
    return zip.ok ? { id: 'drupal', status: 'ok', detail: 'The module zip downloads. The drupal.org project page is checked by hand.' } : { id: 'drupal', status: 'bad', detail: `Module zip answered ${zip.status}.` };
  });
  out.push({ id: 'framer', status: 'na', detail: 'Plugin is submitted by hand; nothing public to poll. Customer sites are watched through their answers.' });
  out.push(env.WEBFLOW_CLIENT_ID && env.WEBFLOW_CLIENT_SECRET ? { id: 'webflow', status: 'ok', detail: 'Webflow app keys are set.' } : { id: 'webflow', status: 'warn', detail: 'Webflow client id or secret is not set, so the app cannot sign people in.' });
  out.push(env.SHOPIFY_API_KEY && env.SHOPIFY_API_SECRET ? { id: 'shopify', status: 'ok', detail: 'Shopify app keys are set.' } : { id: 'shopify', status: 'warn', detail: 'Shopify API key or secret is not set, so the app cannot sign shops in.' });
  return out;
}

/** Save a run. Returns the checks that just turned bad for the second time in a row and were not yet reported. */
export async function saveSelfChecks(env: Env, results: CheckOut[], t = now()): Promise<CheckOut[]> {
  const prev = new Map((await env.DB.prepare('SELECT id, status, bad_since, alerted_at FROM integration_checks').all<any>()).results.map((r: any) => [r.id, r]));
  const alert: CheckOut[] = [];
  const stmts = results.map((r) => {
    const p = prev.get(r.id);
    const badSince = r.status === 'bad' ? (p?.status === 'bad' ? p.bad_since ?? t : t) : null;
    // A streak of two runs (about a day apart) is a real outage, not one slow network call.
    const report = r.status === 'bad' && p?.status === 'bad' && !p.alerted_at;
    if (report) alert.push(r);
    const alerted = r.status === 'bad' ? (report ? t : p?.alerted_at ?? null) : null;
    return env.DB.prepare(`INSERT INTO integration_checks (id, status, detail, live_version, expected_version, checked_at, bad_since, alerted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET status = excluded.status, detail = excluded.detail, live_version = excluded.live_version, expected_version = excluded.expected_version, checked_at = excluded.checked_at, bad_since = excluded.bad_since, alerted_at = excluded.alerted_at`)
      .bind(r.id, r.status, r.detail.slice(0, 300), r.live ?? null, r.expected ?? null, t, badSince, alerted);
  });
  await env.DB.batch(stmts);
  return alert;
}

export async function mailOperator(env: Env, bad: CheckOut[]) {
  if (!bad.length || !mailReady(env)) return;
  const to = env.SUPERADMIN_EMAILS.split(',').map((s) => s.trim()).filter(Boolean)[0];
  if (!to) return;
  const base = env.APP_URL.replace(/\/$/, '');
  const mail = build(env, `Integration check failing: ${bad.map((b) => b.id).join(', ')}`, bad[0].detail, {
    kicker: 'Operator', heading: 'An integration check keeps failing',
    intro: 'These checks failed on two daily runs in a row.', after: bad.map((b) => `• ${b.id}: ${b.detail}`),
    button: { url: `${base}/admin`, label: 'Open admin' }, small: 'Sent once per outage.',
  });
  await sendMail(env, to, mail, { kind: 'banner' });
}

export async function loadSelfChecks(env: Env) {
  return (await env.DB.prepare('SELECT id, status, detail, live_version, expected_version, checked_at, bad_since FROM integration_checks').all<any>()).results;
}

/**
 * Sites that were busy and then went quiet: the owner hears about it, with the fix for their integration.
 * "Busy" = 20 answers or more in the 14 days before the last one, so a small site with a quiet week is left alone.
 * Once per silence (the notice reference holds the day of the last answer).
 */
export async function alertGoneSilent(env: Env, max = 60) {
  const t = now();
  const rows = await env.DB.prepare(`SELECT s.id, s.name, s.domain, s.via, s.last_seen_at, u.id AS uid, u.name AS owner, u.email, u.email_verified, u.notify_alerts
    FROM sites s JOIN users u ON u.id = s.user_id
    WHERE u.disabled = 0 AND s.published_at IS NOT NULL AND s.last_seen_at < ? AND s.last_seen_at > ?
      AND (SELECT COALESCE(SUM(accept_all + reject_all + custom), 0) FROM consent_daily d WHERE d.site_id = s.id AND d.day >= ? AND d.day <= date(s.last_seen_at / 1000, 'unixepoch')) >= 20
      AND NOT EXISTS (SELECT 1 FROM notices n WHERE n.site_id = s.id AND n.kind = 'silent' AND n.ref = s.id || ':' || strftime('%Y-%m-%d', s.last_seen_at / 1000, 'unixepoch'))
    ORDER BY s.last_seen_at DESC LIMIT ?`).bind(t - SILENT_AFTER, t - 30 * DAY, dayKey(t - 44 * DAY), max).all<any>();
  let sent = 0;
  for (const s of rows.results) {
    try {
      const info = INTEGRATIONS[s.via as string];
      const days = Math.floor((t - s.last_seen_at) / DAY);
      const fix = info?.fix ?? 'Check that the snippet is still on the site.';
      const fresh = await addNotice(env, { userId: s.uid, siteId: s.id, kind: 'silent', ref: `${s.id}:${dayKey(s.last_seen_at)}`, title: `${s.domain} stopped sending answers`,
        body: `No answers for ${days} days, and it was busy before. ${fix}`, href: `/app/sites/${s.id}#check` });
      if (!fresh) continue;
      sent++;
      if (s.email_verified && s.notify_alerts && mailReady(env)) {
        const base = env.APP_URL.replace(/\/$/, '');
        const mail = build(env, `${s.domain} stopped sending cookie answers`, `No answers for ${days} days.`, {
          kicker: 'Banner went quiet', heading: `Hi ${greetName(s.owner || '', 'there')}, ${s.domain} went quiet`,
          intro: `Visitors on ${s.domain} were answering the banner every day, and then it stopped ${days} days ago. The banner may have been removed or broken by a site update.`,
          after: [fix], button: { url: `${base}/app/sites/${s.id}#check`, label: 'Test the install' },
          small: 'You get this once when a busy site goes quiet.', smallLink: { url: await unsubscribeUrl(env, 'alerts', s.uid), label: 'Turn off alert emails' },
        });
        await sendMail(env, s.email, { ...mail, headers: await unsubscribeHeaders(env, 'alerts', s.uid) }, { kind: 'banner', userId: s.uid });
      }
    } catch (e: any) { console.error('silent alert', s.domain, e?.message); }
  }
  return sent;
}

export async function dailySelfChecks(env: Env) {
  const res = await runSelfChecks(env);
  const bad = await saveSelfChecks(env, res);
  await mailOperator(env, bad);
  await alertGoneSilent(env);
}
