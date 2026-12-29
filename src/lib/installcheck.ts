import type { Env } from '../env';
import { audit } from './security';
import { PERK_CAP, PERK_SOURCES, giftOpen, giftOpenFor } from './plans';
import { BROWSER_UA, blockerName, fetchPage, isBlockPage } from './scanner';
import { scriptBase, scriptsBucket } from './banner';
import { hostMatches, now } from './util';
import { build, greetName, mailReady, sendMail } from './mail';
import { addNotice, unsubscribeHeaders, unsubscribeUrl } from './notify';
import { dayKey } from './util';
import { PLUGIN_PLATFORMS, detectFromPage, dnsPlatform, platformOf, probePlatform, type Platform } from './platform';
import { browserPlatform } from './shot';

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

export type Fix = 'republish' | 'snippet' | 'csp' | 'domain' | 'cache' | null;
export interface Step { id: string; ok: boolean | null; title: string; detail: string }
/** unsure: we could not see the page (bot protection, error page), so the result is neither pass nor fail. */
/** platform: what we saw on the page (null when unknown); plugin: the site runs a CMS we have a plugin for, and the failure is one the plugin avoids. */
export interface CheckResult { at: number; ok: boolean; unsure?: boolean; steps: Step[]; fix: Fix; srcs: string[]; summary: string; platform?: Platform | null; plugin?: string | null }

const TIMEOUT_MS = 8000;
/** Time the nightly checks of quiet sites may take together (the cron has 15 minutes for everything). */
const QUIET_BUDGET_MS = 4 * 60_000;
const UA = 'Mozilla/5.0 (compatible; GladnodInstallCheck/1.0; +https://gladnod.cc/docs)';
const SRC_RE = /\/s\/([a-z2-9]{6,16})\.js(?:[?#]|$)/;
const agoText = (ms: number) => {
  const m = Math.round(ms / 60_000);
  if (m < 2) return 'a minute ago';
  if (m < 90) return `${m} minutes ago`;
  const hrs = Math.round(m / 60);
  return hrs < 36 ? `${hrs} hours ago` : `${Math.round(hrs / 24)} days ago`;
};

/** Hosts that serve our banner scripts (main domain, CDN host, the old workers.dev address). */
export function ourHosts(env: Env): Set<string> {
  const out = new Set<string>(['gladnod.cc', 'cdn.gladnod.cc', 'gladnod.mrcru96.workers.dev']);
  for (const u of [env.APP_URL, env.CDN_URL]) { try { if (u) out.add(new URL(u).hostname); } catch { /* bad setting */ } }
  return out;
}

const safeUrl = (u: URL) => (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password
  && (u.port === '' || u.port === '443' || u.port === '80') && !/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) && !u.hostname.includes(':');

/**
 * Script tags that point at a banner script (in src, or in any attribute speed plugins move it to: data-src,
 * data-rocket-src, data-litespeed-src…), any Content-Security-Policy <meta>, and `raw`: our script address for this key
 * found anywhere else in the page code (an inline loader, a JSON config).
 */
export async function scriptsOf(html: string, base: URL, key: string, hosts: Set<string>) {
  const tags: { url: URL; type: string; attr: string; key: string }[] = [];
  const metaCsp: string[] = [];
  await new HTMLRewriter()
    .on('script', {
      element(el) {
        let hit: [string, string] | null = null;
        for (const [name, value] of el.attributes) {
          if (name === 'type' || !value || !value.includes('/s/')) continue;
          if (SRC_RE.test(value.trim())) { hit = [name.toLowerCase(), value]; if (name.toLowerCase() === 'src') break; }
        }
        if (!hit) return;
        try {
          const url = new URL(hit[1].trim(), base);
          tags.push({ url, type: (el.getAttribute('type') || '').toLowerCase(), attr: hit[0], key: SRC_RE.exec(url.pathname)?.[1] || '' });
        } catch { /* not a URL */ }
      },
    })
    .on('meta[http-equiv]', { element(el) { if ((el.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy') metaCsp.push(el.getAttribute('content') || ''); } })
    .transform(new Response(html)).text();
  // Inline code often escapes slashes ("https:\/\/gladnod.cc\/s\/key.js").
  const m = new RegExp(`((?:https?:)?//[a-z0-9.-]+)?/s/${key}\\.js`, 'i').exec(html.replace(/\\\//g, '/'));
  let raw = '';
  if (m && !tags.some((t) => t.key === key)) {
    try { const u = new URL(m[0], base); if (hosts.has(u.hostname) || u.hostname === base.hostname) raw = u.toString(); } catch { /* ignore */ }
  }
  return { tags, metaCsp, raw };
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

/** The first `bytes` of a body. The rest is not downloaded: the address is the customer's, and so is the size of the answer. */
async function readStart(res: Response, bytes: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let out = '';
  while (out.length < bytes) {
    const { done, value } = await reader.read();
    if (done) break;
    out += dec.decode(value.subarray(0, bytes), { stream: true });
  }
  await reader.cancel().catch(() => {});
  return out.slice(0, bytes);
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
    const head = await readStart(res, 400);
    if (!head.startsWith('/*! Gladnod') || !head.includes(key)) return 'answers, but not with this site’s banner script';
    return '';
  } catch (e: any) {
    return e?.name === 'TimeoutError' ? 'did not answer within 8 seconds' : 'could not be reached';
  }
}

export async function checkInstall(env: Env, site: { key: string; domain: string; extra_domains?: string; last_seen_at?: number | null; via?: string | null; platform?: string | null; detected_pf?: string | null }): Promise<CheckResult> {
  const steps: Step[] = [];
  let fix: Fix = null;
  let unsure = false;
  const add = (id: string, ok: boolean | null, title: string, detail: string) => steps.push({ id, ok, title, detail });
  const hosts = ourHosts(env);
  const appOrigin = new URL(scriptBase(env)).origin;
  // Answers from real visitors in the last week prove the banner runs, whatever the HTML looks like to us.
  const answered = !!site.last_seen_at && site.last_seen_at > now() - 7 * 86_400_000;
  const ago = answered ? agoText(now() - site.last_seen_at!) : '';

  // 1. Is the script published?
  const obj = await scriptsBucket(env).head(`s/${site.key}.js`).catch(() => null);
  if (obj) add('published', true, 'Banner script is published', `Updated ${obj.uploaded.toISOString().slice(0, 16).replace('T', ' ')} UTC.`);
  else { add('published', false, 'Banner script is not published', 'Press “Republish script” to build it again.'); fix = 'republish'; }

  // Gladnod's own site: a Worker cannot fetch its own domain (the request loops back and times out with a 522),
  // and the banner on these pages is built in, so there is nothing to find in the HTML.
  if (hosts.has(site.domain.toLowerCase())) {
    add('page', true, `${site.domain} is Gladnod itself`, 'The banner is built into these pages. We don’t fetch our own home page.');
    add('snippet', true, 'Banner is built in', answered ? `Last answer ${ago}.` : 'No answers yet.');
    return { at: now(), ok: true, unsure: false, steps, fix, srcs: [], summary: 'The banner loads on your site.', platform: null, plugin: null };
  }
  // 2. Open the home page the way a browser does and find the snippet.
  const home = new URL(`https://${site.domain}/`);
  const open = async (u: URL) => {
    try { return { page: await fetchPage(u, site.domain, BROWSER_UA, true), err: '' }; } catch (e: any) {
      return { page: null, err: e?.name === 'TimeoutError' ? 'it did not answer within 8 seconds' : 'the connection failed' };
    }
  };
  let { page, err: pageErr } = await open(home);
  let readable = false;
  if (!page) {
    add('page', answered ? null : false, `Could not open ${home}`, pageErr ? `We tried, but ${pageErr}. If the site blocks bots or is behind a login, open it in a private browser window to check.` : 'It redirects to another domain. Add that domain under Settings → Other domains, or use it as the main domain.');
    if (pageErr) unsure = true; else if (!fix && !answered) fix = 'domain';
  } else if (isBlockPage(page)) {
    add('page', null, `Your site’s bot protection answered instead of the page`, `${page.url} sent ${page.status === 200 ? 'a check page' : `status ${page.status}`} (${blockerName(page.html)}) to our test, so we could not see your HTML. This does not mean the banner is missing: open your site in a private browser window to check.`);
    unsure = true;
  } else if (!page.html) {
    add('page', null, `Could not read ${page.url}`, `It answered with ${page.status === 200 ? `${page.type.split(';')[0] || 'no content type'} instead of HTML` : `status ${page.status}`}. This does not mean the banner is missing: open your site in a private browser window to check.`);
    unsure = true;
  } else {
    readable = true;
    add('page', true, `Opened ${page.url}`, '');
  }

  const srcs: string[] = [];
  let ours: URL[] = [];
  let seen: Platform | null = null;
  let delayedBy = false;
  if (readable && page) {
    seen = detectFromPage(page);
    let { tags, metaCsp, raw } = await scriptsOf(page.html, page.url, site.key, hosts);
    let mine = tags.filter((t) => t.key === site.key && (hosts.has(t.url.hostname) || hostMatches(t.url.hostname, site.domain)));
    let stale = false;
    // Not there? Ask again past any page cache: plugins and hosts often keep serving a copy made before the snippet was added.
    if (!mine.length && !raw) {
      const fresh = new URL(page.url.toString());
      fresh.searchParams.set('gn_check', String(now()));
      const again = await open(fresh);
      if (again.page?.html && !isBlockPage(again.page)) {
        const r2 = await scriptsOf(again.page.html, again.page.url, site.key, hosts);
        const m2 = r2.tags.filter((t) => t.key === site.key && (hosts.has(t.url.hostname) || hostMatches(t.url.hostname, site.domain)));
        if (m2.length || r2.raw) { stale = true; mine = m2; raw = r2.raw; tags = r2.tags; metaCsp = r2.metaCsp; }
      }
    }
    const other = tags.filter((t) => t.key && t.key !== site.key && hosts.has(t.url.hostname));
    srcs.push(...mine.map((f) => f.url.toString()).slice(0, 3));
    ours = mine.map((f) => f.url);
    if (stale) {
      add('snippet', answered ? null : false, 'Snippet is on your site, but visitors get an old cached page without it',
        `A fresh copy of the page has the snippet, the normal one does not. Clear the cache in your cache plugin (WP Rocket, LiteSpeed, W3 Total Cache…), your host and Cloudflare. Logged-in admins usually skip the cache, which is why you may see the banner yourself.`);
      if (!answered) fix ||= 'cache';
    } else if (mine.length) {
      const std = (t: string) => !t || /^(text\/javascript|application\/javascript|module)$/.test(t);
      const off = mine.find((f) => f.type === 'text/plain');
      const delayed = mine.find((f) => (!std(f.type) && f.type !== 'text/plain') || f.attr !== 'src');
      if (off) { add('snippet', false, 'Snippet is on the page, but switched off', 'It has type="text/plain", so the browser does not run it. Remove the type attribute.'); fix ||= 'snippet'; }
      else if (delayed) {
        delayedBy = true;
        add('snippet', null, 'Snippet is on the page, but a speed plugin delays it', `${delayed.attr !== 'src' ? `Its address was moved to ${delayed.attr}` : `It has type="${delayed.type}"`}, so the banner appears only after the visitor scrolls or clicks. Exclude ${delayed.url.host} from “delay JavaScript” in that plugin.`);
      } else add('snippet', true, 'Snippet is on the page', mine[0].url.toString());
    } else if (raw) {
      add('snippet', true, 'Snippet is loaded by code on the page', `The page’s code loads ${raw}.`);
      try { ours = [new URL(raw)]; } catch { /* keep default */ }
    } else if (other.length) {
      add('snippet', false, 'The snippet on the page belongs to another site', `The page loads ${other[0].url}. Replace it with this site’s snippet.`);
      fix ||= 'snippet';
    } else if (site.via && ['gtm', 'npm', 'framer', 'webflow', 'shopify'].includes(site.via)) {
      add('snippet', null, 'Snippet not in the page HTML', `That is expected when it is added by ${site.via === 'gtm' ? 'Google Tag Manager' : site.via === 'npm' ? 'your JavaScript bundle' : site.via[0].toUpperCase() + site.via.slice(1)}. The checks below still test the script itself.`);
    } else if (answered) {
      add('snippet', null, 'Snippet not found in the page we received', `But your site sent an answer ${ago}, so the banner runs for visitors. It may be added by a tag manager, or shown only on some pages.`);
    } else {
      add('snippet', false, 'Snippet not found on the home page',
        'Paste it as the first line inside <head>. If you see the banner yourself while logged in, a cache plugin or your host is still serving an old page to visitors: clear the cache, and make sure your snippet plugin runs it on the front end for everyone.');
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

  // The home page gave nothing away (hidden behind bot protection, or a theme with no markers): ask DNS (hosted
  // builders), then CMS-only addresses, and when bot protection hid the page, a real browser as the last resort.
  if (!seen && !answered && !platformOf(site)) {
    seen = await dnsPlatform(site.domain) || await probePlatform(site.domain);
    if (!seen && !readable) seen = await browserPlatform(env, site).catch(() => null);
  }

  if (answered) add('answers', true, 'Your site sends answers', `The last visitor answer came ${ago}, so the banner works for visitors.`);
  const failed = steps.filter((s) => s.ok === false);
  const ok = failed.length === 0 && !(unsure && !answered);
  // Could not see the page, and nothing else is wrong: say so instead of claiming the banner is missing.
  unsure = unsure && !ok && !failed.length;
  const summary = ok ? 'The banner loads on your site.' : unsure ? (steps.find((x) => x.id === 'page')?.title || 'We could not read your page') : failed[0].title;
  // Snippet missing, cached away or delayed on a WordPress/Joomla/Drupal site that doesn't use our plugin yet:
  // that is exactly what the plugin avoids, so the result recommends it.
  const pf = platformOf({ platform: site.platform, detected_pf: seen || site.detected_pf });
  const pluginFixes = !answered && ((!ok && !unsure && (fix === 'snippet' || fix === 'cache')) || delayedBy);
  const plugin = pf && (PLUGIN_PLATFORMS as string[]).includes(pf) && site.via !== pf && pluginFixes ? pf : null;
  return { at: now(), ok, unsure, steps, fix, srcs, summary, platform: seen, plugin };
}

/** Save a check on the site row (for the sites list, health and weekly email). */
export async function saveCheck(env: Env, siteId: string, r: CheckResult) {
  const brief = JSON.stringify({ summary: r.summary, fix: r.fix, unsure: !!r.unsure, plugin: r.plugin || null, steps: r.steps.filter((s) => s.ok !== true).slice(0, 3) });
  // check_ok stays NULL when we could not see the page, so health does not call the banner broken.
  await env.DB.prepare('UPDATE sites SET check_at = ?, check_ok = ?, check_result = ?, detected_pf = COALESCE(?, detected_pf) WHERE id = ?')
    .bind(r.at, r.ok ? 1 : r.unsure ? null : 0, brief, r.platform || null, siteId).run();
  if (r.ok) await grantGift(env, siteId).catch((e) => console.error('gift', e?.message));
}

/** Domains that are not a real customer site (tests, placeholders, raw addresses). */
const NOT_REAL = /(^|\.)(localhost|local|test|example|invalid|internal|lan)$|^(example|test)\.(com|org|net)$|^\d{1,3}(\.\d{1,3}){3}$|^[^.]+$/i;
export const realDomain = (d: string) => !NOT_REAL.test(d);

/**
 * New Year gift: the first install check that passes before the deadline makes the site free (paid per-site plan) forever.
 * One per account and per domain (unique indexes), only for a confirmed, active account and a real domain.
 * Returns true when this call set the flag.
 */
export async function grantGift(env: Env, siteId: string, force = false): Promise<boolean> {
  const row = await env.DB.prepare(`SELECT s.domain, s.via, s.gift_free, s.user_id, u.email_verified, u.signup_net, u.signup_flag, u.signup_src FROM sites s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND u.disabled = 0`)
    .bind(siteId).first<{ domain: string; via: string | null; gift_free: number; user_id: string; email_verified: number; signup_net: string | null; signup_flag: string | null; signup_src: string | null }>();
  if (!row || !giftOpenFor(row.signup_src) || row.gift_free || row.via === 'demo' || !realDomain(row.domain)) return false;
  if (mailReady(env) && !row.email_verified) return false;
  if (!giftOpen() && !force) {
    // After the deadline only partner links grant, up to the cap per partner.
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM sites s JOIN users u ON u.id = s.user_id WHERE s.gift_free = 1 AND u.signup_src = ?').bind(row.signup_src).first<{ n: number }>();
    if ((n?.n ?? 0) >= PERK_CAP) return false;
  }
  if (!force) {
  // Scripted or anonymised sign-ups (hosting, VPN, Tor networks) don't get the gift; one gift per sign-up network.
  if (row.signup_flag) return false;
  if (row.signup_net && await env.DB.prepare('SELECT 1 FROM users u JOIN sites g ON g.user_id = u.id AND g.gift_free = 1 WHERE u.signup_net = ? AND u.id != ?').bind(row.signup_net, row.user_id).first()) return false;
  }
  try {
    const res = await env.DB.prepare(`UPDATE sites SET gift_free = 1, gift_at = ?2 WHERE id = ?1 AND gift_free = 0
      AND NOT EXISTS (SELECT 1 FROM sites o WHERE o.user_id = sites.user_id AND o.gift_free = 1)`).bind(siteId, now()).run();
    if (!res.meta.changes) return false;
  } catch { return false; } // the domain already has a gift on another account
  const s = await env.DB.prepare('SELECT user_id, domain FROM sites WHERE id = ?').bind(siteId).first<{ user_id: string; domain: string }>();
  if (s) {
    await audit(env, s.user_id, 'site.gift', s.domain);
    await addNotice(env, { userId: s.user_id, siteId, kind: 'gift', ref: `gift:${siteId}`, title: `${s.domain} is free forever`, body: 'The New Year gift is yours: this site keeps the paid per-site plan at no cost, even after billing starts.', href: `/app/sites/${siteId}` }).catch(() => {});
  }
  return true;
}

/**
 * Daily cron: test sites that should be live but are silent (no answers for 2 days),
 * so owners hear about a broken banner without pressing anything. Live sites are skipped:
 * answers arriving prove the banner works.
 */
export async function checkQuietSites(env: Env, max = 40) {
  const t = now();
  const rows = await env.DB.prepare(`SELECT s.id, s.key, s.name, s.domain, s.last_seen_at, s.via, s.platform, s.detected_pf, s.check_ok, u.id AS uid, u.email, u.name AS owner, u.email_verified, u.notify_alerts
    FROM sites s JOIN users u ON u.id = s.user_id
    WHERE u.disabled = 0 AND s.created_at < ? AND (s.last_seen_at IS NULL OR s.last_seen_at < ?) AND (s.check_at IS NULL OR s.check_at < ?)
    ORDER BY COALESCE(s.check_at, 0) LIMIT ?`).bind(t - 3600_000, t - 2 * 86_400_000, t - 20 * 3600_000, max).all<any>();
  let bad = 0;
  for (const s of rows.results) {
    if (now() - t > QUIET_BUDGET_MS) break; // the rest is first in line tomorrow
    try {
      // Before the test, so a site that breaks it goes to the back of the line instead of being first every night.
      await env.DB.prepare('UPDATE sites SET check_at = ? WHERE id = ?').bind(now(), s.id).run();
      const r = await checkInstall(env, s);
      await saveCheck(env, s.id, r);
      if (r.ok || r.unsure) continue;
      bad++;
      // Tell the owner once when a site goes from working (or untested) to broken, not every day.
      if (s.check_ok === 0) continue;
      const fresh = await addNotice(env, { userId: s.uid, siteId: s.id, kind: 'banner', ref: `${s.id}:${dayKey(t)}`, title: `The banner isn’t showing on ${s.domain}`, body: `${r.summary}. Visitors are not being asked for consent.`, href: `/app/sites/${s.id}#check` });
      if (fresh && s.email_verified && s.notify_alerts && mailReady(env)) await sendMail(env, s.email, await brokenMail(env, s, r), { kind: 'banner', userId: s.uid });
    } catch (e: any) { console.error('install check', s.domain, e?.message); }
  }
  if (rows.results.length) console.log(`install checks: ${rows.results.length} sites, ${bad} failing`);
  return bad;
}

const PLUGIN_NAMES: Record<string, string> = { wordpress: 'WordPress', joomla: 'Joomla', drupal: 'Drupal' };

export async function brokenMail(env: Env, s: { id: string; uid: string; name?: string; domain: string; owner?: string }, r: CheckResult) {
  const failed = r.steps.filter((x) => x.ok === false);
  const base = env.APP_URL.replace(/\/$/, '');
  const mail = build(env, `Your cookie banner isn’t showing on ${s.domain}`, `${r.summary}. Visitors on ${s.domain} see no banner.`, {
    kicker: 'Banner problem',
    heading: `Hi ${greetName(s.owner || '', 'there')}, your banner isn’t showing`,
    intro: `We tested ${s.domain} and the Gladnod banner does not load, so visitors are not asked for consent.`,
    after: [...failed.slice(0, 3).map((x) => `• ${x.title}. ${x.detail}`),
      ...(r.plugin ? [`Your site runs on ${PLUGIN_NAMES[r.plugin] || r.plugin}. Our free plugin adds the banner for every visitor and keeps working with cache and speed plugins: ${base}/docs/${r.plugin}`] : [])],
    button: { url: `${base}/app/sites/${s.id}#check`, label: 'See how to fix it' },
    small: 'We test sites that have stopped sending answers. You get this once when a test starts failing.',
    smallLink: { url: await unsubscribeUrl(env, 'alerts', s.uid), label: 'Turn off alert emails' },
  });
  return { ...mail, headers: await unsubscribeHeaders(env, 'alerts', s.uid) };
}

/**
 * Daily, until the New Year gift ends: sites whose check passed before the gift existed get it now,
 * and silent-but-answering sites without a recent check are tested, so nobody who qualifies is missed.
 */
export async function giftSweep(env: Env, max = 15) {
  const open = giftOpen() ? 1 : 0; // after the deadline only partner-link accounts are swept
  const perks = PERK_SOURCES.map((s) => `'${s}'`).join(',');
  const t = now();
  const passed = await env.DB.prepare(`SELECT s.id FROM sites s JOIN users u ON u.id = s.user_id WHERE (${open} = 1 OR u.signup_src IN (${perks})) AND s.gift_free = 0 AND s.check_ok = 1
    AND NOT EXISTS (SELECT 1 FROM sites g WHERE g.user_id = s.user_id AND g.gift_free = 1) ORDER BY s.created_at LIMIT 200`).all<{ id: string }>();
  let n = 0;
  for (const r of passed.results) if (await grantGift(env, r.id)) n++;
  const todo = await env.DB.prepare(`SELECT s.id, s.key, s.name, s.domain, s.last_seen_at, s.via, s.platform, s.detected_pf, s.check_ok FROM sites s JOIN users u ON u.id = s.user_id
    WHERE (${open} = 1 OR u.signup_src IN (${perks})) AND s.gift_free = 0 AND s.last_seen_at IS NOT NULL AND (s.check_ok IS NULL OR s.check_ok = 0) AND (s.check_at IS NULL OR s.check_at < ?)
    AND NOT EXISTS (SELECT 1 FROM sites g WHERE g.user_id = s.user_id AND g.gift_free = 1) ORDER BY COALESCE(s.check_at, 0) LIMIT ?`).bind(t - 20 * 3600_000, max).all<any>();
  for (const s of todo.results) {
    if (now() - t > QUIET_BUDGET_MS) break;
    try { const r = await checkInstall(env, s); await saveCheck(env, s.id, r); if (r.ok) n++; } catch (e: any) { console.error('gift check', s.domain, e?.message); }
  }
  return n;
}
