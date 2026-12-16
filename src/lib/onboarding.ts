import type { Env } from '../env';
import { build, greetName, mailReady, sendMail } from './mail';
import { addNotice, unsubscribeHeaders, unsubscribeUrl, type NoticeKind } from './notify';
import { PLUGIN_PLATFORMS, platformOf } from './platform';
import { DAY, now } from './util';

/**
 * Getting-started reminders for new accounts, at most three: add a site, get the banner live,
 * give visitors a cookie policy page. One step at a time, at least two days apart, never for a step
 * already done. Each one shows in the dashboard; the email copy goes only to people who ticked the box.
 */
const WINDOW = 30 * DAY;
const GAP = 2 * DAY;
const MAX_USERS = 100;
const MAX_MAILS = 40;
const PF_NAMES: Record<string, string> = { wordpress: 'WordPress', joomla: 'Joomla', drupal: 'Drupal' };

interface U { id: string; email: string; name: string; notify_tips: number; created_at: number }
interface S { id: string; name: string; domain: string; created_at: number; last_seen_at: number | null; check_ok: number | null; platform: string | null; detected_pf: string | null; config: string; policy_on: number }

const hasPolicy = (s: S) => {
  if (s.policy_on) return true;
  try { return Boolean(JSON.parse(s.config).policyUrl); } catch { return false; }
};

/** The next reminder this account is due, or null. */
export function nextStep(u: U, sites: S[], sent: Map<string, number>, t = now()): { kind: NoticeKind; site?: S } | null {
  if (t - Math.max(0, ...sent.values()) < GAP) return null;
  const isLive = (s: S) => Boolean(s.last_seen_at) || s.check_ok === 1;
  const live = sites.find(isLive);
  if (!sites.length) return !sent.has('onb_site') && t - u.created_at >= DAY ? { kind: 'onb_site' } : null;
  const waiting = sites.find((s) => !isLive(s) && t - s.created_at >= GAP);
  if (!live) return waiting && !sent.has('onb_install') ? { kind: 'onb_install', site: waiting } : null;
  const open = sites.find((s) => isLive(s) && !hasPolicy(s));
  return open && !sent.has('onb_policy') && !sites.some(hasPolicy) ? { kind: 'onb_policy', site: open } : null;
}

export async function mailFor(env: Env, u: U, step: { kind: NoticeKind; site?: S }, sites: S[]) {
  const base = env.APP_URL.replace(/\/$/, '');
  const first = greetName(u.name, 'there');
  const live = sites.some((s) => s.last_seen_at || s.check_ok === 1);
  const progress = (policy: boolean): [string, boolean][] => [['Create your account', true], ['Add your site', sites.length > 0], ['Get the banner live', live], ['Add a cookie policy page', policy]];
  const s = step.site;
  const small = 'You get these because you ticked the box at sign-up. There are at most three, and they stop once your site is set up.';
  const common = async () => ({ kicker: 'Getting started', small, smallLink: { url: await unsubscribeUrl(env, 'tips', u.id), label: 'Stop setup tips' } });
  if (step.kind === 'onb_site') return build(env, 'Add your first site to Gladnod', 'Your banner is ready in about two minutes.', {
    ...(await common()),
    heading: `Hi ${first}, your banner is one step away`,
    intro: 'Your account is ready, but there is no site in it yet. Type your domain and the banner can be live in about two minutes.',
    checklist: progress(false),
    after: ['Pick a style, press Publish and paste one line into your site. No coding, no card.'],
    button: { url: `${base}/app`, label: 'Add your site' },
  });
  if (step.kind === 'onb_install' && s) {
    const pf = platformOf(s);
    const plugin = pf && (PLUGIN_PLATFORMS as string[]).includes(pf) ? pf : null;
    return build(env, `Your cookie banner on ${s.domain} isn’t live yet`, 'One short step left: put the line on your site.', {
      ...(await common()),
      heading: `Hi ${first}, ${s.domain} is nearly there`,
      intro: 'The site is in your account, but no visitor has answered the banner yet, so it is most likely not on the site.',
      checklist: progress(false),
      after: plugin ? [`Your site runs on ${PF_NAMES[plugin]}. Our free plugin adds the banner for you: ${base}/docs/${plugin}`, 'Then press “Test install” and we tell you in seconds if it works.']
        : ['Paste the one-line snippet as the first tag inside <head> of your site, then press “Test install”. We tell you in seconds if it works.'],
      button: { url: `${base}/app/sites/${s.id}#check`, label: 'Open the install page' },
    });
  }
  if (step.kind === 'onb_policy' && s) return build(env, `A cookie policy page for ${s.domain}, in one click`, 'Your banner is live. One thing is left.', {
    ...(await common()),
    heading: `Hi ${first}, ${s.domain} is live`,
    intro: 'Your banner is working and visitors are answering. One thing is left: a page that tells them which cookies you use and why.',
    checklist: progress(false),
    after: ['We build it from your scan and keep it up to date as your cookies change. Check it, add your company name and link it from your banner.'],
    button: { url: `${base}/app/sites/${s.id}/cookies#policy`, label: 'Create the page' },
  });
  return null;
}

const TEXT: Record<string, (s?: S) => { title: string; body: string; href: (s?: S) => string }> = {
  onb_site: () => ({ title: 'Add your first site', body: 'Type your domain and your banner can be live in about two minutes.', href: () => '/app' }),
  onb_install: (s) => ({ title: `Get the banner live on ${s?.domain}`, body: 'No visitor has answered it yet, so it is most likely not on the site. Press “Test install” to see.', href: (x) => `/app/sites/${x?.id}#check` }),
  onb_policy: (s) => ({ title: `Create a cookie policy page for ${s?.domain}`, body: 'Your banner is live. Visitors should be able to read which cookies you use and why. We build the page from your scan.', href: (x) => `/app/sites/${x?.id}/cookies#policy` }),
};

export async function sendOnboarding(env: Env, maxMails = MAX_MAILS) {
  const t = now();
  const users = await env.DB.prepare(`SELECT u.id, u.email, u.name, u.notify_tips, u.created_at, u.email_verified FROM users u
    WHERE u.disabled = 0 AND u.created_at > ? AND u.created_at < ? AND u.signup_src IS NOT 'shopify'
      AND NOT EXISTS (SELECT 1 FROM notices n WHERE n.user_id = u.id AND n.kind = 'onb_policy')
    ORDER BY u.created_at DESC LIMIT ?`).bind(t - WINDOW, t - DAY, MAX_USERS).all<U & { email_verified: number }>();
  let mails = 0;
  for (const u of users.results) {
    // Once mail works the dashboard needs a confirmed address, so an unconfirmed account has not really started.
    if (mailReady(env) && !u.email_verified) continue;
    try {
      const [sites, sent] = await env.DB.batch([
        env.DB.prepare('SELECT id, name, domain, created_at, last_seen_at, check_ok, platform, detected_pf, config, policy_on FROM sites WHERE user_id = ? ORDER BY created_at').bind(u.id),
        env.DB.prepare(`SELECT kind, created_at FROM notices WHERE user_id = ? AND kind LIKE 'onb\\_%' ESCAPE '\\'`).bind(u.id),
      ]);
      const done = new Map((sent.results as { kind: string; created_at: number }[]).map((r) => [r.kind, r.created_at]));
      const step = nextStep(u, sites.results as unknown as S[], done, t);
      if (!step) continue;
      const text = TEXT[step.kind](step.site);
      const created = await addNotice(env, { userId: u.id, siteId: step.site?.id, kind: step.kind, title: text.title, body: text.body, href: text.href(step.site) });
      if (!created || !u.notify_tips || !mailReady(env) || mails >= maxMails) continue;
      const mail = await mailFor(env, u, step, sites.results as unknown as S[]);
      if (mail && (await sendMail(env, u.email, { ...mail, headers: await unsubscribeHeaders(env, 'tips', u.id) }))) mails++;
    } catch (e: any) { console.error('onboarding failed', e?.message); }
  }
  if (mails) console.log(`onboarding: ${mails} sent`);
  return mails;
}
