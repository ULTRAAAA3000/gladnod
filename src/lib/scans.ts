import type { Env } from '../env';
import { publishSite, type SiteRow } from './banner';
import { insertCookie } from './cookies';
import { build, greetName, mailReady, sendMail } from './mail';
import { addNotice, unsubscribeHeaders, unsubscribeUrl } from './notify';
import { scanSite, type ScanResult } from './scanner';
import { DAY, now, randomId } from './util';

const WATCHED = ['analytics', 'marketing'];
const CAT_NAME: Record<string, string> = { analytics: 'analytics', marketing: 'marketing' };
const MAX_KNOWN = 40;
/** Cookies one scan may add: a server can send any number of Set-Cookie headers. */
const MAX_SCAN_COOKIES = 200;
/** Time the nightly rescans may take together (the cron has 15 minutes for everything). */
const RESCAN_BUDGET_MS = 3 * 60_000;

/** Stores a scan and, for a scan the owner started, the cookies it found. Returns the scan id. */
export async function saveScan(env: Env, s: SiteRow, result: ScanResult | undefined, error: string | null, opts: { cookies: boolean }) {
  const id = randomId();
  const t = now();
  const stmts = [env.DB.prepare('INSERT INTO scans (id, site_id, started_at, finished_at, status, pages, result, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, s.id, t, now(), result ? 'done' : 'failed', result?.pages.length ?? 0, result ? JSON.stringify(result) : null, error)];
  if (opts.cookies) {
    for (const ck of (result?.cookies ?? []).slice(0, MAX_SCAN_COOKIES)) stmts.push(insertCookie(env, s.id, ck, 'scan', t));
  }
  await env.DB.batch(stmts);
  if (opts.cookies && result?.cookies.length) await publishSite(env, s);
  return id;
}

/**
 * Compares a finished scan with what earlier scans of the site found. A tracking service that was
 * never seen before becomes a notice, and an email for people who asked for alerts. The first scan only
 * sets the baseline. Services seen in any earlier scan count as known, so a scan that bot protection
 * partly blocked cannot make an old service look new later.
 */
export async function alertNewTrackers(env: Env, s: SiteRow & { name?: string }, result: ScanResult, scanId: string) {
  if (result.unreadable || !result.pages.length) return 0;
  const past = await env.DB.prepare(`SELECT result FROM scans WHERE site_id = ? AND status = 'done' AND id != ? AND result IS NOT NULL ORDER BY started_at DESC LIMIT ?`)
    .bind(s.id, scanId, MAX_KNOWN).all<{ result: string }>();
  if (!past.results.length) return 0;
  const known = new Set<string>();
  for (const r of past.results) {
    try { for (const v of JSON.parse(r.result).vendors ?? []) known.add(v.id); } catch { /* old row */ }
  }
  const fresh = result.vendors.filter((v) => WATCHED.includes(v.category) && !known.has(v.id));
  if (!fresh.length) return 0;
  const names = fresh.map((v) => v.name);
  const list = names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(' and ');
  const created = await addNotice(env, {
    userId: s.user_id, siteId: s.id, kind: 'tracker', ref: `${s.id}:${fresh.map((v) => v.id).sort().join('+')}`,
    title: `${fresh.length === 1 ? 'A new tracker' : `${fresh.length} new trackers`} on ${s.domain}: ${list}`,
    body: `Our scan found ${fresh.length === 1 ? 'a service' : 'services'} that was not on your site before. Check that your banner covers ${fresh.length === 1 ? 'it' : 'them'}.`,
    href: `/app/sites/${s.id}/cookies`,
    data: { vendors: fresh.map((v) => ({ id: v.id, name: v.name, category: v.category })) },
  });
  if (!created || !mailReady(env)) return fresh.length;
  const owner = await env.DB.prepare('SELECT id, email, name, email_verified, notify_alerts FROM users WHERE id = ? AND disabled = 0').bind(s.user_id).first<any>();
  if (!owner?.email_verified || !owner.notify_alerts) return fresh.length;
  const base = env.APP_URL.replace(/\/$/, '');
  const mail = build(env, `New tracker on ${s.domain}: ${list}`, `Our scan found ${list}, which was not on ${s.domain} before.`, {
    kicker: 'New tracker',
    heading: `Hi ${greetName(owner.name, 'there')}, something new showed up on ${s.domain}`,
    intro: `We scan your live sites once a week. This time we found ${fresh.length === 1 ? 'a service that was' : 'services that were'} not there before.`,
    rowsTitle: 'New on your site',
    rows: fresh.map((v) => [v.name, CAT_NAME[v.category] || v.category] as [string, string]),
    after: [`If you added ${fresh.length === 1 ? 'it' : 'them'}, make sure your banner covers ${fresh.length === 1 ? 'it' : 'them'}: mark ${fresh.length === 1 ? 'its script' : 'their scripts'} with type="text/plain" and data-gn, or turn on “Hold back known trackers” in the banner designer.`,
      `If you did not add ${fresh.length === 1 ? 'it' : 'them'}, check your tag manager, plugins and theme: someone or something else may have.`],
    button: { url: `${base}/app/sites/${s.id}/cookies`, label: 'Review your cookies' },
    small: 'You get this because you asked for alerts. It is sent when a scan finds a tracking service the site did not have before.',
    smallLink: { url: await unsubscribeUrl(env, 'alerts', owner.id), label: 'Turn off alert emails' },
  });
  await sendMail(env, owner.email, { ...mail, headers: await unsubscribeHeaders(env, 'alerts', owner.id) }, { kind: 'tracker', userId: owner.id });
  return fresh.length;
}

/**
 * Weekly rescan of live sites that were scanned before, so a new tracker is noticed without the owner
 * pressing anything. It only records the scan and alerts: the cookie list and the published banner stay as the owner left them.
 */
export async function rescanSites(env: Env, max = 10) {
  const t = now();
  const rows = await env.DB.prepare(`SELECT s.*, (SELECT MAX(started_at) FROM scans WHERE site_id = s.id) AS last_scan FROM sites s JOIN users u ON u.id = s.user_id
    WHERE u.disabled = 0 AND s.last_seen_at > ? AND EXISTS (SELECT 1 FROM scans c WHERE c.site_id = s.id AND c.status = 'done')
      AND NOT EXISTS (SELECT 1 FROM scans c WHERE c.site_id = s.id AND c.started_at > ?)
    ORDER BY last_scan LIMIT ?`).bind(t - 14 * DAY, t - 7 * DAY, max).all<any>();
  let alerts = 0;
  for (const s of rows.results) {
    if (now() - t > RESCAN_BUDGET_MS) break; // the rest is first in line tomorrow
    try {
      // Recorded as failed until it is done, so a site that breaks the scan waits a week like any other instead of being first every night.
      const mark = await saveScan(env, s, undefined, 'The weekly scan could not finish.', { cookies: false });
      const result = await scanSite(s.domain, s.key, true);
      const id = await saveScan(env, s, result, null, { cookies: false });
      await env.DB.prepare('DELETE FROM scans WHERE id = ?').bind(mark).run();
      alerts += await alertNewTrackers(env, s, result, id);
    } catch (e: any) { console.error('rescan', s.domain, e?.message); }
  }
  if (rows.results.length) console.log(`rescans: ${rows.results.length} sites, ${alerts} new trackers`);
  return alerts;
}
