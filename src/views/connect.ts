import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { PARTNERS, type PartnerId } from '../lib/partner';
import { authShell } from './layout';

export interface ConnectInfo { partner: PartnerId; domain: string; back: string; state: string; next: string }

/** "Allow Eolian to manage the banner of this site" screen. Values travel in data attributes; the script is /js/pages/connect.js (no inline script, CSP). */
export function connectPage(env: Env, user: SessionUser | null, i: ConnectInfo) {
  const name = PARTNERS[i.partner].label;
  const enc = encodeURIComponent(i.next);
  const cancel = (() => { const u = new URL(i.back); u.searchParams.set('error', 'access_denied'); u.searchParams.set('state', i.state); return u.toString(); })();
  return authShell(env, `Connect ${name}`, html`
<h1>Connect ${name}</h1>
<p class="sub"><b>${name}</b> wants to set up and manage the cookie banner for <b>${i.domain}</b>.</p>
<ul class="connect-list">
  <li>Gladnod creates the banner for <b>${i.domain}</b> in your account (or uses it if it is already there) and gives ${name} the script, so you never copy anything.</li>
  <li>${name} can change the banner, scan the site for cookies and edit the cookie list for this one site.</li>
  <li>${name} cannot see your visitors’ consent records, your other sites, billing or your password.</li>
  <li>You can switch it off any time: remove the connection in ${name}, or delete the site here.</li>
</ul>
<div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
${user
  ? html`<div class="row-actions" id="connect" data-partner="${i.partner}" data-domain="${i.domain}" data-return="${i.back}" data-state="${i.state}">
  <button class="btn btn-primary" type="button" id="allow">Allow and connect</button>
  <a class="btn" href="${cancel}">Cancel</a>
</div>
<p class="auth-alt">Signed in as ${user.email}.</p>`
  : html`<div class="row-actions" data-next="${i.next}" id="connect-guest">
  <a class="btn btn-primary" href="/signup?next=${enc}&amp;ref=${i.partner}">Create a Gladnod account</a>
  <a class="btn" href="/login?next=${enc}">I have an account</a>
</div>
<p class="auth-alt">One site is free in Gladnod. After signing in you come back here to press Allow.</p>`}`,
  { scripts: ['/js/pages/connect.js'], quote: 'Set up once. Ask once.' });
}
