const setDefaultConsentState = require('setDefaultConsentState');
const updateConsentState = require('updateConsentState');
const gtagSet = require('gtagSet');
const getCookieValues = require('getCookieValues');
const injectScript = require('injectScript');
const setInWindow = require('setInWindow');
const encodeUriComponent = require('encodeUriComponent');
const makeString = require('makeString');
const makeInteger = require('makeInteger');
const logToConsole = require('logToConsole');
const JSON = require('JSON');

const TYPES = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage',
  'functionality_storage', 'personalization_storage'];
const wait = makeInteger(data.waitForUpdate) || 500;

const state = (analytics, marketing, preferences) => ({
  ad_storage: marketing,
  ad_user_data: marketing,
  ad_personalization: marketing,
  analytics_storage: analytics,
  functionality_storage: preferences,
  personalization_storage: preferences,
  security_storage: 'granted'
});
const g = (v) => v ? 'granted' : 'denied';

// 1. Defaults, before the visitor answers. Region rows first, then everywhere else.
(data.regions || []).forEach((row) => {
  const regions = makeString(row.region || '').split(',').map((r) => r.trim()).filter((r) => r.length > 0);
  if (regions.length === 0) return;
  const s = state(row.analytics, row.marketing, row.preferences);
  s.region = regions;
  s.wait_for_update = wait;
  setDefaultConsentState(s);
});
const def = state(data.defAnalytics, data.defMarketing, data.defPreferences);
def.wait_for_update = wait;
setDefaultConsentState(def);

if (data.adsRedaction) gtagSet('ads_data_redaction', true);
if (data.urlPassthrough) gtagSet('url_passthrough', true);

// 2. A returning visitor: apply the stored choice right away.
const raw = getCookieValues('gn_consent')[0];
if (raw) {
  const v = JSON.parse(raw);
  if (v && v.c) updateConsentState(state(g(v.c.a), g(v.c.m), g(v.c.p)));
}

// 3. The banner calls this when the visitor answers or changes their mind.
setInWindow('__gladnodGtm', (s) => {
  if (!s) return;
  const u = {};
  TYPES.forEach((t) => { u[t] = s[t] === 'granted' ? 'granted' : 'denied'; });
  updateConsentState(u);
}, true);

// 4. Load the banner.
const key = makeString(data.siteKey || '').trim().toLowerCase();
injectScript('https://gladnod.cc/s/' + encodeUriComponent(key) + '.js', () => {}, () => {
  logToConsole('Gladnod: the banner script did not load. Check the site key.');
}, 'gladnod');

data.gtmOnSuccess();
