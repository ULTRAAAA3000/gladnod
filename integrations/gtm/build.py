"""Builds template.tpl from code.js. Run: python3 integrations/gtm/build.py"""
import base64, json, os
here = os.path.dirname(os.path.abspath(__file__))
code = open(os.path.join(here, 'code.js')).read().strip()
thumb = base64.b64encode(open(os.path.join(here, 'thumbnail.png'), 'rb').read()).decode()

S = lambda v: {"type": 1, "string": v}
B = lambda v: {"type": 8, "boolean": v}
L = lambda items: {"type": 2, "listItem": items}
M = lambda keys, vals: {"type": 3, "mapKey": [S(k) for k in keys], "mapValue": vals}

def perm(pid, params):
    return {"instance": {"key": {"publicId": pid, "versionId": "1"},
                         "param": [{"key": k, "value": v} for k, v in params]},
            "clientAnnotations": {"isEditedByUser": True}, "isRequired": True}

consent_types = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage',
                 'functionality_storage', 'personalization_storage', 'security_storage']
permissions = [
    perm('access_consent', [("consentTypes", L([M(["consentType", "read", "write"], [S(t), B(False), B(True)]) for t in consent_types]))]),
    perm('write_data_layer', [("keyPatterns", L([S("ads_data_redaction"), S("url_passthrough")]))]),
    perm('get_cookies', [("cookieAccess", S("specific")), ("cookieNames", L([S("gn_consent")]))]),
    perm('inject_script', [("urls", L([S("https://gladnod.cc/s/*")]))]),
    perm('access_globals', [("keys", L([M(["key", "read", "write", "execute"], [S("__gladnodGtm"), B(True), B(True), B(False)])]))]),
    perm('logging', [("environments", S("debug"))]),
]

choice = lambda name, label, default='denied': {
    "type": "SELECT", "name": name, "displayName": label, "macrosInSelect": False,
    "selectItems": [{"value": "denied", "displayValue": "Denied"}, {"value": "granted", "displayValue": "Granted"}],
    "simpleValueType": True, "defaultValue": default}

params = [
    {"type": "LABEL", "name": "intro", "displayName": "Shows your Gladnod cookie banner and sets Google Consent Mode v2. Fire this tag on the <strong>Consent Initialization - All Pages</strong> trigger. Get your site key at <a href=\"https://gladnod.cc\">gladnod.cc</a> (it is the part of your snippet between /s/ and .js)."},
    {"type": "TEXT", "name": "siteKey", "displayName": "Site key", "simpleValueType": True, "alwaysInSummary": True,
     "help": "From your Gladnod dashboard, Install section. In the snippet https://gladnod.cc/s/<b>abcd2345</b>.js the site key is abcd2345.",
     "valueValidators": [{"type": "NON_EMPTY"}, {"type": "REGEX", "args": ["^[a-z2-9]{6,16}$"], "errorMessage": "A site key is 6 to 16 letters and digits, like abcd2345."}]},
    {"type": "GROUP", "name": "defaults", "displayName": "Defaults before the visitor answers", "groupStyle": "ZIPPY_OPEN", "subParams": [
        choice("defAnalytics", "Analytics (analytics_storage)"),
        choice("defMarketing", "Marketing (ad_storage, ad_user_data, ad_personalization)"),
        choice("defPreferences", "Preferences (functionality_storage, personalization_storage)"),
        {"type": "PARAM_TABLE", "name": "regions", "displayName": "Other defaults for some regions (optional)",
         "help": "For example US with everything granted, if your banner runs as an opt-out notice in the US. Use ISO 3166-2 codes separated by commas: US, US-CA, GB.",
         "paramTableColumns": [
             {"param": {"type": "TEXT", "name": "region", "displayName": "Regions", "simpleValueType": True, "valueValidators": [{"type": "NON_EMPTY"}]}, "isUnique": True},
             {"param": choice("analytics", "Analytics"), "isUnique": False},
             {"param": choice("marketing", "Marketing"), "isUnique": False},
             {"param": choice("preferences", "Preferences"), "isUnique": False}]}]},
    {"type": "GROUP", "name": "advanced", "displayName": "Advanced", "groupStyle": "ZIPPY_CLOSED", "subParams": [
        {"type": "CHECKBOX", "name": "adsRedaction", "checkboxText": "Redact ads data while marketing is denied (ads_data_redaction)", "simpleValueType": True, "defaultValue": True},
        {"type": "CHECKBOX", "name": "urlPassthrough", "checkboxText": "Pass ad click IDs through URLs while storage is denied (url_passthrough)", "simpleValueType": True, "defaultValue": False},
        {"type": "TEXT", "name": "waitForUpdate", "displayName": "wait_for_update (milliseconds)", "simpleValueType": True, "defaultValue": 500,
         "valueValidators": [{"type": "POSITIVE_NUMBER"}]}]},
]

info = {
    "type": "TAG", "id": "cvt_temp_public_id", "version": 1, "securityGroups": [],
    "displayName": "Gladnod Cookie Consent (CMP)",
    "categories": ["TAG_MANAGEMENT", "UTILITY"],
    "brand": {"id": "brand_dummy", "displayName": "Gladnod", "thumbnail": "data:image/png;base64," + thumb},
    "description": "Cookie consent banner by Gladnod with Google Consent Mode v2: sets consent defaults per region, applies the visitor's stored choice and updates consent when they answer.",
    "containerContexts": ["WEB"],
}

tests = """scenarios:
- name: Sets denied defaults, loads the banner and succeeds
  code: |-
    mock('injectScript', (url, onSuccess) => {
      assertThat(url).isEqualTo('https://gladnod.cc/s/abcd2345.js');
      onSuccess();
    });
    runCode(mockData);
    assertApi('setDefaultConsentState').wasCalledWith({
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      analytics_storage: 'denied', functionality_storage: 'denied', personalization_storage: 'denied',
      security_storage: 'granted', wait_for_update: 500
    });
    assertApi('gtagSet').wasCalledWith('ads_data_redaction', true);
    assertApi('updateConsentState').wasNotCalled();
    assertApi('gtmOnSuccess').wasCalled();
- name: Region row is set as its own default
  code: |-
    mockData.regions = [{ region: 'US, US-CA', analytics: 'granted', marketing: 'granted', preferences: 'granted' }];
    runCode(mockData);
    assertApi('setDefaultConsentState').wasCalledWith({
      ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted',
      analytics_storage: 'granted', functionality_storage: 'granted', personalization_storage: 'granted',
      security_storage: 'granted', region: ['US', 'US-CA'], wait_for_update: 500
    });
- name: Returning visitor gets the stored choice
  code: |-
    mock('getCookieValues', (name) => name === 'gn_consent' ? ['{"i":"x","r":1,"c":{"p":0,"a":1,"m":0}}'] : []);
    runCode(mockData);
    assertApi('updateConsentState').wasCalledWith({
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      analytics_storage: 'granted', functionality_storage: 'denied', personalization_storage: 'denied',
      security_storage: 'granted'
    });
setup: |-
  const mockData = {
    siteKey: 'abcd2345', defAnalytics: 'denied', defMarketing: 'denied', defPreferences: 'denied',
    adsRedaction: true, urlPassthrough: false, waitForUpdate: '500'
  };"""

tos = """By creating or modifying this file you agree to Google Tag Manager's Community
Template Gallery Developer Terms of Service available at
https://developers.google.com/tag-manager/gallery-tos (or such other URL as
Google may provide), as modified from time to time."""

out = "\n\n\n".join([
    "___TERMS_OF_SERVICE___\n\n" + tos,
    "___INFO___\n\n" + json.dumps(info, indent=2),
    "___TEMPLATE_PARAMETERS___\n\n" + json.dumps(params, indent=2),
    "___SANDBOXED_JS_FOR_WEB_TEMPLATE___\n\n" + code,
    "___WEB_PERMISSIONS___\n\n" + json.dumps(permissions, indent=2),
    "___TESTS___\n\n" + tests,
    "___NOTES___\n\nCreated by Gladnod (https://gladnod.cc).",
]) + "\n\n\n"
open(os.path.join(here, 'template.tpl'), 'w').write(out)
print('template.tpl written', len(out))
