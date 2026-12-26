import type { Env } from '../env';
import init from '../../migrations/0001_init.sql';
import shopify from '../../migrations/0002_shopify.sql';
import integrations from '../../migrations/0003_integrations.sql';
import signupSrc from '../../migrations/0004_signup_source.sql';
import insights from '../../migrations/0005_insights.sql';
import security from '../../migrations/0006_security.sql';
import logos from '../../migrations/0007_logos.sql';
import installCheck from '../../migrations/0008_install_check.sql';
import detectedPf from '../../migrations/0009_detected_platform.sql';
import notifications from '../../migrations/0010_notifications.sql';
import policy from '../../migrations/0011_policy.sql';
import mailLog from '../../migrations/0012_mail_log.sql';
import tools from '../../migrations/0013_tools.sql';
import agency from '../../migrations/0016_agency.sql';
import domainProof from '../../migrations/0017_domain_proof.sql';
import clientWeekly from '../../migrations/0018_client_weekly.sql';
import integrationChecks from '../../migrations/0019_integration_checks.sql';
import settings from '../../migrations/0020_settings.sql';
import partner from '../../migrations/0021_partner.sql';
import funnel from '../../migrations/0022_funnel.sql';
import mcp from '../../migrations/0023_mcp.sql';
import giftSite from '../../migrations/0024_gift_site.sql';
import signupNet from '../../migrations/0025_signup_net.sql';

/** Migrations after 0001, applied on the first request if missing. Each must be safe to run twice. */
const LATER: [string, string][] = [['0002_shopify.sql', shopify], ['0003_integrations.sql', integrations], ['0004_signup_source.sql', signupSrc], ['0005_insights.sql', insights], ['0006_security.sql', security], ['0007_logos.sql', logos], ['0008_install_check.sql', installCheck], ['0009_detected_platform.sql', detectedPf], ['0010_notifications.sql', notifications], ['0011_policy.sql', policy], ['0012_mail_log.sql', mailLog], ['0013_tools.sql', tools], ['0016_agency.sql', agency], ['0017_domain_proof.sql', domainProof], ['0018_client_weekly.sql', clientWeekly], ['0019_integration_checks.sql', integrationChecks], ['0020_settings.sql', settings], ['0021_partner.sql', partner], ['0022_funnel.sql', funnel], ['0023_mcp.sql', mcp], ['0024_gift_site.sql', giftSite], ['0025_signup_net.sql', signupNet]];

const split = (sql: string) => sql.replace(/--[^\n]*/g, '').split(';').map((s) => s.trim()).filter(Boolean);

let ready: Promise<void> | null = null;

/**
 * Create the tables on the first request after a fresh deploy, so the app works
 * without a manual `wrangler d1 migrations apply`. Records migrations the
 * same way wrangler does, so either way of applying them works.
 */
export function ensureSchema(env: Env): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const t = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'`).first();
      if (!t) {
        await env.DB.batch([
          ...split(init).map((s) => env.DB.prepare(s)),
          env.DB.prepare(`CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)`),
          env.DB.prepare(`INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0001_init.sql')`),
        ]);
        console.log('database schema created');
      }
      await env.DB.prepare(`CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)`).run();
      const done = new Set((await env.DB.prepare('SELECT name FROM d1_migrations').all<{ name: string }>()).results.map((r) => r.name));
      for (const [name, sql] of LATER) {
        if (done.has(name)) continue;
        await env.DB.batch([...split(sql).map((s) => env.DB.prepare(s)), env.DB.prepare('INSERT OR IGNORE INTO d1_migrations (name) VALUES (?)').bind(name)]);
        console.log(`migration ${name} applied`);
      }
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}
