import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { authShell, botTraps, turnstileWidget } from './layout';

const err = (name: string) => html`<span class="error" id="${name}-error" hidden></span>`;

export const signupPage = (env: Env) => authShell(env, 'Create your account', html`
<h1>Start free</h1>
<p class="sub">One site free for as long as you like. No card needed.</p>
<form id="signup" novalidate>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="name">Your name</label><input id="name" name="name" autocomplete="name" required maxlength="120">${err('name')}</div>
  <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required maxlength="254">${err('email')}</div>
  <div class="field"><label for="password">Password <span class="hint">At least 10 characters. A short sentence works well.</span></label>
    <input id="password" name="password" type="password" autocomplete="new-password" required minlength="10" maxlength="200">${err('password')}</div>
  <div class="field"><label class="check"><input type="checkbox" id="terms" name="terms"> <span>I accept the <a href="/legal/terms" target="_blank">terms</a> and the <a href="/legal/dpa" target="_blank">data processing agreement</a>.</span></label>${err('terms')}</div>
  <div class="field"><label class="check"><input type="checkbox" id="notify" name="notify"> <span>Email me a weekly summary, alerts about new trackers and short setup tips. <span class="hint">Optional. You can turn it off any time in Account.</span></span></label></div>
  ${botTraps()}
  ${turnstileWidget(env)}
  <button class="btn btn-primary" type="submit">Create account</button>
</form>
<p class="auth-alt">Already have an account? <a href="/login">Sign in</a></p>`,
{ scripts: ['/js/pages/signup.js'], turnstile: true, quote: 'Reject all should be as easy as Accept all. Ours is.' });

export const loginPage = (env: Env) => authShell(env, 'Sign in', html`
<h1>Welcome back</h1>
<p class="sub">Sign in to manage your banners.</p>
<form id="login" novalidate>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required></div>
  <div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>
  ${turnstileWidget(env)}
  <button class="btn btn-primary" type="submit">Sign in</button>
</form>
<p class="auth-alt"><a href="/forgot">Forgot your password?</a><br>New here? <a href="/signup">Create an account</a></p>`,
{ scripts: ['/js/pages/login.js'], turnstile: true });

export const forgotPage = (env: Env) => authShell(env, 'Reset password', html`
<h1>Reset password</h1>
<p class="sub">We’ll email you a link to choose a new password.</p>
<form id="forgot" novalidate>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required></div>
  ${turnstileWidget(env)}
  <button class="btn btn-primary" type="submit">Send reset link</button>
</form>
<div id="sent" hidden><p><b>Check your inbox.</b> If an account exists for that email, a link is on its way. It works for one hour.</p></div>
<p class="auth-alt"><a href="/login">Back to sign in</a></p>`,
{ scripts: ['/js/pages/forgot.js'], turnstile: true });

export const resetPage = (env: Env) => authShell(env, 'Choose a new password', html`
<h1>New password</h1>
<p class="sub">Choose a new password for your account.</p>
<form id="reset" novalidate>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="password">New password <span class="hint">At least 10 characters.</span></label>
    <input id="password" name="password" type="password" autocomplete="new-password" required minlength="10">${err('password')}</div>
  <button class="btn btn-primary" type="submit">Save password</button>
</form>`, { scripts: ['/js/pages/reset.js'] });

export const verifyPage = (env: Env) => authShell(env, 'Confirm email', html`
<h1 id="verify-title">Confirming…</h1>
<p class="sub" id="verify-msg">One moment.</p>
<a class="btn btn-primary" href="/app">Open dashboard</a>`, { scripts: ['/js/pages/verify.js'] });

export const verifyEmailPage = (env: Env, user: SessionUser) => authShell(env, 'Confirm your email', html`
<h1>Check your inbox</h1>
<p class="sub">We sent a 6-digit code to <b>${user.email}</b>. Type it here to confirm your email.</p>
<form id="verify-code" novalidate>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="code">Code</label>
    <input id="code" name="code" class="code-input" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="7" placeholder="123456" required autofocus>${err('code')}</div>
  <button class="btn btn-primary" type="submit">Confirm email</button>
</form>
<p class="auth-alt">No email? Check spam, or <button class="linkish" type="button" id="resend-code">send a new code</button>.<br>
Wrong address? <button class="linkish" type="button" id="logout">Sign out</button> and create the account again.</p>`,
{ scripts: ['/js/pages/verify-code.js'], quote: 'One small code, then your banner is a minute away.' });

/** Team invite. The token stays in the browser (URL fragment, then this tab's storage) until the invited person is signed in. */
export const invitePage = (env: Env, user: SessionUser | null) => authShell(env, 'Invitation', html`
<h1 id="inv-title">You’re invited</h1>
<p class="sub" id="inv-msg">${user ? 'One moment…' : 'Someone invited you to work on their sites. Sign in, or create a free account with the address the invitation was sent to.'}</p>
<div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
${user ? html`<p class="small muted" id="inv-who">Signed in as <b>${user.email}</b>.</p>
<button class="btn btn-primary" type="button" id="inv-accept" hidden>Accept invitation</button>
<p class="auth-alt" id="inv-switch" hidden>Wrong account? <button class="linkish" type="button" id="logout">Sign out</button> and sign in with the invited address.</p>`
  : html`<div class="row-actions"><a class="btn btn-primary" href="/signup">Create an account</a><a class="btn" href="/login">Sign in</a></div>
<p class="small muted">After you sign in we bring you back here.</p>`}`,
{ scripts: ['/js/pages/invite.js'], quote: 'Teams that ask nicely get more yeses.' });
