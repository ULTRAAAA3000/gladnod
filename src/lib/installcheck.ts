import type { Env } from '../env';
import { fetchPage } from './scanner';
import { scriptBase, scriptsBucket } from './banner';
import { hostMatches, now } from './util';
import { build, greetName, mailReady, sendMail } from './mail';

/**
 * "Test install": does the banner really load on the customer's site?
 *
 * A scan only proves the snippet is in the page. The banner can still be missing because
 * the script address answers with an error (browsers then say "blocked by
 * OpaqueResponseBlocking" or "<script> failed to load"), the script was never published,
 * the site's Content-Security-Policy blocks our host, or the snippet belongs to another site.
 * This check looks at each of those from the Worker, with a handful of subrequests, so it
 * fits the $5 plan and can also run from the daily cron.
 */

export type Fix = 'republish' | 'snippet' | 'csp' | 'domain' | null;
export interface Step { id: string; ok: boolean | null; title: string; detail: string }
export interface CheckResult { at: number; ok: boolean; steps: Step[]; fix: Fix; srcs: string[]; summary: string }

const TIMEOUT_MS = 8000;
const UA = 'Mozilla/5.0 (compatible; GladnodInstallCheck/1.0; +https://gladnod.cc/docs)';
const SRC_RE = /\/s\/([a-z2-9]{6,16})\.js(?:[?#]|$)/;

/** Hosts that serve our banner scripts (main domain, CDN host, the old workers.dev address). */
export function ourHosts(env: Env): Set<string> {
  const out = new Set<string>(['gladnod.cc', 'cdn.gladnod.cc', 'gladnod.mrcru96.workers.dev']);
  for (const u of [env.APP_URL, env.CDN_URL]) { try { if (u) out.add(new URL(u).hostname); } catch { /* bad setting */ } }
  return out;
}

const safeUrl = (u: URL) => (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password
  && (u.port === '' || u.port === '443' || u.port === '80') && !/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) && !u.hostname.includes(':');

/** Script tags, plus any Content-Security-Policy set by a <meta> tag. */
async function scriptsOf(html: string) {
  const tags: { src: string; type: string }[] = [];
  const metaCsp: string[] = [];
  await new HTMLRewriter()
    .on('script[src]', { element(el) { tags.push({ src: el.getAttribute('src') || '', type: (el.getAttribute('type') || '').toLowerCase() }); } })
    .on('meta[http-equiv]', { element(el) { if ((el.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy') metaCsp.push(el.getAttribute('content') || ''); } })
    .transform(new Response(html)).text();
  return { tags, metaCsp };
}

/** Does a Content-Security-Policy allow a classic <script src> from `origin`? Returns the blocking directive, or null. */
export function cspBlocks(policy: string, origin: string): string | null {
  const dirs = new Map<string, string[]>();
  for (const part of policy.split(';')) {
    const [name, ...vals] = part.trim().split(/\s+/);
    if (name && !dirs.has(name.toLowerCase())) dirs.set(name.toLowerCase(), vals.map((v) => v.toLowerCase()));
  }
  const which = ['script-src-elem', 'script-src', 'default-src'].find((d) => dirs.has(d));
  if (!which) return null;
  const vals = dirs.get(which)!;
  // With 'strict-dynamic', host lists are ignored: only scripts with the page's nonce or hash run.
  if (vals.includes("'strict-dynamic'")) return `${which} uses 'strict-dynamic'`;
  const u = new URL(origin);
  const ok = vals.some((v) => {
    if (v === '*' || v === `${u.protocol}`) return true;
    const m = /^(?:(https?):\/\/)?(\*\.)?([a-z0-9.-]+)(?::\d+)?(?:\/.*)?$/.exec(v);
    if (!m || v.startsWith("'")) return false;
    if (m[1] && `${m[1]}:` !== u.protocol) return false;
    return m[2] ? u.hostname.endsWith(`.${m[3]}`) : u.hostname === m[3];
  });
  return ok ? null : which;
}

function describeStatus(status: number, type: string) {
  if (status === 404) return 'answers “404 Not found”';
  if (status === 403 || status === 401) return `answers “${status} Forbidden”`;
  if (status >= 500) return `answers with a server error (${status})`;
  if (status !== 200) return `answers with status ${status}`;
  if (!/javascript|ecmascript/i.test(type)) return `sends ${type.split(';')[0] || 'no content type'} instead of a script, so browsers block it (“OpaqueResponseBlocking”)`;
  return '';
}

/** Fetch a script address and tell whether it is a working banner script for `key`. */
export async function probeScript(url: URL, key: string): Promise<string> {
  try {
    const u = new URL(url.toString());
    u.searchParams.set('gn_check', String(now()));
    const res = await fetch(u.toString(), { redirect: 'manual', headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const type = res.headers.get('Content-Type') || '';
    if (res.status >= 300 && res.status < 400) { await res.body?.cancel(); return `redirects to ${res.headers.get('Location') || 'another address'}`; }
    const bad = describeStatus(res.status, type);
    if (bad) { await res.body?.cancel(); return bad; }
    const head = (await res.text()).slice(0, 400);
    if (!head.startsWith('/*! Gladnod') || !head.includes(key)) return 'answers, but not with this site’s banner script';
    return '';
  } catch (e: any) {
    return e?.name === 'TimeoutError' ? 'did not answer within 8 seconds' : 'could not be reached';
  }
}

export async function checkInstall(env: Env, site: { key: string; domain: string; extra_domains?: string; last_seen_at?: number | null; via?: string | null }): Promise<CheckResult> {
  const steps: Step[] = [];
  let fix: Fix = null;
  const add = (id: string, ok: boolean | null, title: string, detail: string) => steps.push({ id, ok, title, detail });
  const hosts = ourHosts(env);
  const appOrigin = new URL(scriptBase(env)).origin;

  // 1. Is the script published?
  const obj = await scriptsBucket(env).head(`s/${site.key}.js`).catch(() => null);
  if (obj) add('published', true, 'Banner script is published', `Updated ${obj.uploaded.toISOString().slice(0, 16).replace('T', ' ')} UTC.`);
  else { add('published', false, 'Banner script is not published', 'Press “Republish script” to build it again.'); fix = 'republish'; }

  // 2. Open the home page and find the snippet.
  const home = new URL(`https://${site.domain}/`);
  let page: Awaited<ReturnType<typeof fetchPage>> = null;
  let pageErr = '';
  try { page = await fetchPage(home, site.domain); } catch (e: any) { pageErr = e?.name === 'TimeoutError' ? 'it did not answer within 8 seconds' : 'the connection failed'; }
  if (!page) {
    add('page', false, `Could not open ${home}`, pageErr ? `We tried, but ${pageErr}. If the site blocks bots or is behind a login, test it in your own browser instead.` : 'It redirects to another domain. Add that domain under Settings → Other domains, or use it as the main domain.');
    if (!pageErr && !fix) fix = 'domain';
  } else if (!page.html) {
    add('page', false, `Could not read ${page.url}`, 'The page did not return HTML (it may block bots). Test it in your own browser instead.');
  } else {
    add('page', true, `Opened ${page.url}`, '');
  }

  const srcs: string[] = [];
  let ours: URL[] = [];
  if (page?.html) {
    const { tags, metaCsp } = await scriptsOf(page.html);
    const found = tags.map((t) => { try { return { url: new URL(t.src, page!.url), type: t.type }; } catch { return null; } }).filter(Boolean) as { url: URL; type: string }[];
    const gn = found.filter((f) => SRC_RE.test(f.url.pathname + (f.url.search || '')) && (hosts.has(f.url.hostname) || hostMatches(f.url.hostname, site.domain)));
    const mine = gn.filter((f) => SRC_RE.exec(f.url.pathname)?.[1] === site.key);
    const other = gn.filter((f) => SRC_RE.exec(f.url.pathname)?.[1] !== site.key && hosts.has(f.url.hostname));
    srcs.push(...mine.map((f) => f.url.toString()).slice(0, 3));
    ours = mine.map((f) => f.url);
    if (mine.length) {
      const std = (t: string) => !t || /^(text\/javascript|application\/javascript|module)$/.test(t);
      const off = mine.find((f) => f.type === 'text/plain');
      const delayed = mine.find((f) => !std(f.type) && f.type !== 'text/plain');
      if (off) { add('snippet', false, 'Snippet is on the page, but switched off', 'It has type="text/plain", so the browser does not run it. Remove the type attribute.'); fix ||= 'snippet'; }
      else if (delayed) add('snippet', null, 'Snippet is on the page, but a speed plugin delays it', `It has type="${delayed.type}", so the banner appears only after the visitor scrolls or clicks. Exclude ${delayed.url.host} from “delay JavaScript” in that plugin.`);
      else add('snippet', true, 'Snippet is on the page', mine[0].url.toString());
    } else if (other.length) {
      add('snippet', false, 'The snippet on the page belongs to another site', `The page loads ${other[0].url}. Replace it with this site’s snippet.`);
      fix ||= 'snippet';
    } else if (site.via && ['gtm', 'npm', 'framer', 'webflow', 'shopify'].includes(site.via)) {
      add('snippet', null, 'Snippet not in the page HTML', `That is expected when it is added by ${site.via === 'gtm' ? 'Google Tag Manager' : site.via === 'npm' ? 'your JavaScript bundle' : site.via[0].toUpperCase() + site.via.slice(1)}. The checks below still test the script itself.`);
    } else {
      add('snippet', false, 'Snippet not found on the home page', 'Paste it as the first line inside <head>. If you add it with Google Tag Manager or a plugin, publish that change.');
      fix ||= 'snippet';
    }

    // 3. Content-Security-Policy: header and <meta>.
    const header = page.csp || '';
    const policies = [header, ...metaCsp].filter(Boolean);
    const origins = [...new Set((ours.length ? ours : [new URL(appOrigin)]).map((u) => u.origin))];
    let blocked = '';
    for (const p of policies) for (const o of origins) { const d = cspBlocks(p, o); if (d && !blocked) blocked = `${d} does not allow ${o}`; }
    if (blocked) { add('csp', false, 'Your site’s Content-Security-Policy blocks the banner', `${blocked}. Add ${origins[0]} to script-src.`); fix ||= 'csp'; }
    else if (policies.length) add('csp', true, 'Content-Security-Policy allows the banner', '');
  }

  // 4. Does each address the page uses really answer with the banner script?
  const targets = ours.length ? ours : [new URL(`${scriptBase(env)}/s/${site.key}.js`)];
  for (const u of targets.slice(0, 2)) {
    // Our main domain serves straight from the bucket checked above (a same-zone fetch would not test anything more).
    if (u.origin === appOrigin && obj) { add('script', true, `${u.host}/s/${site.key}.js loads`, 'Served by Gladnod.'); continue; }
    if (!safeUrl(u)) continue;
    const err = await probeScript(u, site.key);
    if (!err) add('script', true, `${u.host}${u.pathname} loads`, '');
    else {
      const ourHost = hosts.has(u.hostname);
      add('script', false, `The banner script does not load from ${u.host}`,
        `${u.host}${u.pathname} ${err}. Visitors get no banner.${ourHost && u.origin !== appOrigin ? ' This is an older address of ours: replace the snippet with the one above.' : ''}`);
      fix = ourHost && u.origin !== appOrigin ? 'snippet' : fix || (ourHost ? 'republish' : 'snippet');
    }
  }

  const failed = steps.filter((s) => s.ok === false);
  const ok = failed.length === 0;
  const summary = ok ? 'The banner loads on your site.' : failed[0].title;
  return { at: now(), ok, steps, fix, srcs, summary };
}

/** Save a check on the site row (for the sites list, health and weekly email). */
export async function saveCheck(env: Env, siteId: string, r: CheckResult) {
  const brief = JSON.stringify({ summary: r.summary, fix: r.fix, steps: r.steps.filter((s) => s.ok === false).slice(0, 3) });
  await env.DB.prepare('UPDATE sites SET check_at = ?, check_ok = ?, check_result = ? WHERE id = ?').bind(r.at, r.ok ? 1 : 0, brief, siteId).run();
}

/**
 * Daily cron: test sites that should be live but are silent (no answers for 2 days),
 * so owners hear about a broken banner without pressing anything. Live sites are skipped:
 * answers arriving prove the banner works.
 */
export async function checkQuietSites(env: Env, max = 40) {
  const t = now();
  const rows = await env.DB.prepare(`SELECT s.id, s.key, s.name, s.domain, s.last_seen_at, s.via, s.check_ok, u.email, u.name AS owner, u.email_verified, u.weekly_email
    FROM sites s JOIN users u ON u.id = s.user_id
    WHERE u.disabled = 0 AND s.created_at < ? AND (s.last_seen_at IS NULL OR s.last_seen_at < ?) AND (s.check_at IS NULL OR s.check_at < ?)
    ORDER BY COALESCE(s.check_at, 0) LIMIT ?`).bind(t - 3600_000, t - 2 * 86_400_000, t - 20 * 3600_000, max).all<any>();
  let bad = 0;
  for (const s of rows.results) {
    try {
      const r = await checkInstall(env, s);
      await saveCheck(env, s.id, r);
      if (r.ok) continue;
      bad++;
      // Tell the owner once when a site goes from working (or untested) to broken, not every day.
      if (s.check_ok !== 0 && s.email_verified && s.weekly_email && mailReady(env)) await sendMail(env, s.email, brokenMail(env, s, r));
    } catch (e: any) { console.error('install check', s.domain, e?.message); }
  }
  if (rows.results.length) console.log(`install checks: ${rows.results.length} sites, ${bad} failing`);
  return bad;
}

export function brokenMail(env: Env, s: { id: string; name?: string; domain: string; owner?: string }, r: CheckResult) {
  const failed = r.steps.filter((x) => x.ok === false);
  const base = env.APP_URL.replace(/\/$/, '');
  return build(env, `Your cookie banner isn’t showing on ${s.domain}`, `${r.summary}. Visitors on ${s.domain} see no banner.`, {
    heading: `Hi ${greetName(s.owner || '', 'there')}, your banner isn’t showing`,
    intro: `We tested ${s.domain} and the Gladnod banner does not load, so visitors are not asked for consent.`,
    after: failed.slice(0, 3).map((x) => `• ${x.title}. ${x.detail}`),
    button: { url: `${base}/app/sites/${s.id}#check`, label: 'See how to fix it' },
    small: 'We test sites that have stopped sending answers. You get this once when a test starts failing.',
  });
}
