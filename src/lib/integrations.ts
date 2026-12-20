import { DAY } from './util';

/**
 * Integrations: how each site's banner was installed (sites.via, reported by the banner itself) and whether
 * that connection works. Pure functions here, so the dashboard, the daily alert and the tests agree.
 */

export interface IntegrationInfo { label: string; doc: string; fix: string }

/** Order = order in the admin table. `fix` is the first thing to try when a site on this integration goes quiet. */
export const INTEGRATIONS: Record<string, IntegrationInfo> = {
  wordpress: { label: 'WordPress plugin', doc: '/docs/wordpress', fix: 'In WordPress open Plugins and check that Gladnod is active and the site key is saved. Then clear your cache plugin.' },
  gtm: { label: 'Google Tag Manager', doc: '/docs/gtm', fix: 'In Tag Manager check that the Gladnod tag fires on All Pages (use Preview) and that the container is published.' },
  npm: { label: 'npm (React / Next.js)', doc: '/docs/react', fix: 'Check that the component or loader is still rendered on every page and that your latest build was deployed.' },
  joomla: { label: 'Joomla plugin', doc: '/docs/joomla', fix: 'In Joomla open System → Plugins and check that the Gladnod plugin is enabled. Then clear the Joomla and server cache.' },
  drupal: { label: 'Drupal module', doc: '/docs/drupal', fix: 'In Drupal open Extend and check that the Gladnod module is enabled, then clear caches.' },
  framer: { label: 'Framer plugin', doc: '/docs/framer', fix: 'Open the Gladnod plugin in Framer to check the banner is still added, then publish the site again.' },
  webflow: { label: 'Webflow app', doc: '/docs/webflow', fix: 'In the Gladnod Webflow app check the banner is still applied to the site, then publish the site again.' },
  shopify: { label: 'Shopify app', doc: '/docs/shopify', fix: 'In Shopify open Online Store → Themes → Customize → App embeds and check that Gladnod is switched on.' },
  eolian: { label: 'Eolian', doc: '/docs', fix: 'Open the site in Eolian → Extensions → Gladnod and check the banner is still connected, then publish the site again.' },
  snippet: { label: 'Manual snippet', doc: '/docs', fix: 'Check that the snippet is still the first line inside <head> on every page, and clear any cache.' },
};
export const integrationLabel = (via: string | null | undefined) => INTEGRATIONS[via || '']?.label ?? 'Not reported yet';

export type IntegrationState = 'draft' | 'waiting' | 'working' | 'silent' | 'blocked' | 'broken';
export interface SiteConn {
  via: string | null; label: string; state: IntegrationState; summary: string; fix: string | null; doc: string | null; lastSeenAt: number | null;
}
export interface ConnRow {
  via: string | null; platform?: string | null; published_at: number | null; created_at?: number; last_seen_at: number | null;
  rejected_at: number | null; rejected_host?: string | null; check_at?: number | null; check_ok?: number | null;
}

/** Quiet this long counts as "silent" (same cut-off as the site card). */
export const SILENT_AFTER = 3 * DAY;

export function siteConnection(s: ConnRow, t: number): SiteConn {
  const info = s.via ? INTEGRATIONS[s.via] : undefined;
  const base = { via: s.via, label: info?.label ?? 'Not reported yet', doc: info?.doc ?? null, lastSeenAt: s.last_seen_at };
  const out = (state: IntegrationState, summary: string, fix: string | null = null): SiteConn => ({ ...base, state, summary, fix });
  if (!s.published_at) return out('draft', 'The banner script is not published yet.', 'Save the banner once to publish it.');
  const blocked = s.rejected_at && s.rejected_at > t - 7 * DAY && (!s.last_seen_at || s.rejected_at > s.last_seen_at - DAY);
  if (blocked) {
    return out('blocked', s.rejected_host ? `Answers from ${s.rejected_host} are refused: that domain is not on this site.` : 'Answers are refused: the page did not say which site it was on.',
      'Add the domain under Settings if it is yours, or replace the snippet on the other site with its own.');
  }
  if (s.check_at && s.check_ok === 0 && (!s.last_seen_at || s.last_seen_at < s.check_at)) {
    return out('broken', 'The last install test failed: the banner does not load.', 'Open “Is the banner showing?” below and follow the fix.');
  }
  if (!s.last_seen_at) {
    if (s.created_at && s.created_at > t - DAY) return out('waiting', 'Waiting for the first visitor to answer.', info ? null : 'Add the snippet to your site, then press “Test install”.');
    return out('silent', 'No answers yet.', info?.fix ?? 'Add the snippet to your site, then press “Test install”.');
  }
  if (s.last_seen_at < t - SILENT_AFTER) {
    const n = Math.floor((t - s.last_seen_at) / DAY);
    return out('silent', `No answers for ${n} days.`, info?.fix ?? 'Check that the snippet is still on the site.');
  }
  return out('working', 'Answers are arriving, the integration works.');
}

/** Roll the sites of one account up per integration, for the dashboard card. */
export function connectionSummary(rows: (ConnRow & { id: string; name?: string; domain?: string })[], t: number) {
  const by = new Map<string, { via: string; label: string; sites: number; working: number; problems: { id: string; domain: string; state: IntegrationState; summary: string }[] }>();
  for (const s of rows) {
    const c = siteConnection(s, t);
    if (c.state === 'draft') continue;
    const key = s.via || 'unknown';
    let g = by.get(key);
    if (!g) by.set(key, (g = { via: key, label: c.label, sites: 0, working: 0, problems: [] }));
    g.sites++;
    if (c.state === 'working' || c.state === 'waiting') g.working++;
    else g.problems.push({ id: s.id, domain: s.domain || '', state: c.state, summary: c.summary });
  }
  return [...by.values()].sort((a, b) => b.sites - a.sites);
}
