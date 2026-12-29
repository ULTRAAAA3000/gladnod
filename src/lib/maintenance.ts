import type { Env } from '../env';
import { PERK_SOURCES, PLANS, giftOpen, limitsFor, loadBeta } from './plans';
import { DAY, dayKey, now } from './util';
import { sendWeeklySummaries } from './weekly';
import { checkQuietSites, giftSweep } from './installcheck';
import { sendOnboarding } from './onboarding';
import { rescanSites } from './scans';
import { purgeMailLog } from './maillog';
import { dailySelfChecks } from './selfcheck';

const HOT_DAYS = 25; // consent records stay in D1 this long, then move to R2 as gzipped NDJSON per site and day

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The hourly cron (wrangler.jsonc): moves old records to the archive and applies retention, away from the daily jobs that open customer sites. */
export const ARCHIVE_CRON = '47 * * * *';

export async function archiveConsents(env: Env, maxBatches = 50) {
  const cutoff = new Date(dayKey(now() - HOT_DAYS * DAY)).getTime();
  const groups = await env.DB.prepare(`SELECT DISTINCT site_id, strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day FROM consents WHERE created_at < ? LIMIT ?`)
    .bind(cutoff, maxBatches).all<{ site_id: string; day: string }>();
  for (const g of groups.results) {
    // One unreadable file must not hold up everybody else's archive.
    try { await archiveDay(env, g); } catch (e: any) { console.error('archive', g.site_id, g.day, e?.message); }
  }
  return groups.results.length;
}

async function archiveDay(env: Env, g: { site_id: string; day: string }) {
  const start = new Date(g.day).getTime();
  const rows = await env.DB.prepare('SELECT * FROM consents WHERE site_id = ? AND created_at >= ? AND created_at < ? ORDER BY id')
    .bind(g.site_id, start, start + DAY).all<any>();
  const key = `logs/${g.site_id}/${g.day}.ndjson.gz`;
  const prev = await env.FILES.get(key);
  const lines = new Set<string>();
  if (prev) for (const l of (await new Response(prev.body.pipeThrough(new DecompressionStream('gzip'))).text()).split('\n')) if (l) lines.add(l);
  // A set: if an earlier run wrote the file but could not delete the rows, the same records come round again.
  for (const { site_id, ...r } of rows.results) lines.add(JSON.stringify({ ...r, created_at: new Date(r.created_at).toISOString() }));
  const text = [...lines].join('\n');
  const body = await gzip(text);
  await env.FILES.put(key, body, { httpMetadata: { contentType: 'application/gzip' } });
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO archives (site_id, day, rows, bytes) VALUES (?, ?, ?, ?) ON CONFLICT(site_id, day) DO UPDATE SET rows = excluded.rows, bytes = excluded.bytes`)
      .bind(g.site_id, g.day, lines.size, body.length),
    env.DB.prepare('DELETE FROM consents WHERE site_id = ? AND created_at >= ? AND created_at < ?').bind(g.site_id, start, start + DAY),
  ]);
}

export async function applyRetention(env: Env) {
  for (const plan of Object.keys(PLANS) as (keyof typeof PLANS)[]) {
    const cutoff = dayKey(now() - limitsFor(env, plan).retentionDays * DAY);
    const old = await env.DB.prepare(`SELECT a.site_id, a.day FROM archives a JOIN sites s ON s.id = a.site_id JOIN users u ON u.id = s.user_id
      WHERE (CASE WHEN s.gift_free = 1 AND u.plan = 'free' THEN 'site' ELSE u.plan END) = ? AND a.day < ? LIMIT 500`).bind(plan, cutoff).all<{ site_id: string; day: string }>();
    if (!old.results.length) continue;
    await env.FILES.delete(old.results.map((r) => `logs/${r.site_id}/${r.day}.ndjson.gz`));
    await env.DB.batch(old.results.map((r) => env.DB.prepare('DELETE FROM archives WHERE site_id = ? AND day = ?').bind(r.site_id, r.day)));
  }
}

export async function archiveMaintenance(env: Env) {
  await archiveConsents(env);
  // The operator can change how long records are kept. Deleting is final, so without those settings nothing is deleted.
  if (await loadBeta(env, true)) await applyRetention(env);
  else console.error('retention skipped: settings could not be read');
}

export async function dailyMaintenance(env: Env) {
  const t = now();
  await loadBeta(env, true);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
    env.DB.prepare('DELETE FROM tokens WHERE expires_at < ?').bind(t),
    env.DB.prepare('DELETE FROM login_fails WHERE updated_at < ?').bind(t - DAY),
    env.DB.prepare('DELETE FROM audit_log WHERE created_at < ?').bind(t - 2 * 365 * DAY),
    env.DB.prepare('DELETE FROM consent_daily WHERE day < ?').bind(dayKey(t - 2 * 365 * DAY)),
    env.DB.prepare('DELETE FROM consent_dims WHERE day < ?').bind(dayKey(t - 400 * DAY)),
    env.DB.prepare('DELETE FROM scans WHERE started_at < ?').bind(t - 90 * DAY),
    env.DB.prepare('DELETE FROM funnel_daily WHERE day < ?').bind(dayKey(t - 120 * DAY)),
    env.DB.prepare('DELETE FROM tool_checks WHERE checked_at < ?').bind(t - 7 * DAY),
    env.DB.prepare('DELETE FROM invites WHERE expires_at < ?').bind(t - 7 * DAY),
    env.DB.prepare('DELETE FROM tool_quota WHERE day < ?').bind(Math.floor(t / DAY) - 1),
    env.DB.prepare('DELETE FROM notices WHERE created_at < ?').bind(t - 120 * DAY),
    // Claude connector sign-in: expired codes and tokens, clients nobody used for 30 days, grants nobody used for 90 days.
    env.DB.prepare('DELETE FROM oauth_codes WHERE expires_at < ?').bind(t),
    env.DB.prepare('DELETE FROM oauth_tokens WHERE expires_at < ?').bind(t),
    env.DB.prepare('DELETE FROM oauth_grants WHERE COALESCE(last_used_at, created_at) < ?').bind(t - 90 * DAY),
    env.DB.prepare('DELETE FROM oauth_clients WHERE COALESCE(last_used_at, created_at) < ? AND client_id NOT IN (SELECT client_id FROM oauth_grants)').bind(t - 30 * DAY),
    purgeMailLog(env),
  ]);
  await archiveMaintenance(env);
  await rescanSites(env).catch((e) => console.error('rescans', e?.message));
  // Before the weekly email, so a broken banner shows up in it.
  await checkQuietSites(env).catch((e) => console.error('install checks', e?.message));
  if (!giftOpen(now() - 14 * DAY)) {
    const perks = PERK_SOURCES.map((x) => `'${x}'`).join(',');
    await env.DB.prepare(`UPDATE users SET signup_net = NULL, signup_flag = NULL WHERE (signup_net IS NOT NULL OR signup_flag IS NOT NULL) AND COALESCE(signup_src, '') NOT IN (${perks})`).run();
  }
  await giftSweep(env).catch((e) => console.error('gift sweep', e?.message));
  await dailySelfChecks(env).catch((e) => console.error('integration checks', e?.message));
  await sendWeeklySummaries(env).catch((e) => console.error('weekly summaries', e?.message));
  await sendOnboarding(env).catch((e) => console.error('onboarding', e?.message));
}
