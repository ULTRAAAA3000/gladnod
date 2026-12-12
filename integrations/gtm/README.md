# Gladnod Cookie Consent (CMP) for Google Tag Manager

Shows your [Gladnod](https://gladnod.cc) cookie banner and sets **Google Consent Mode v2** from Google Tag Manager.

- Sets consent defaults before any other tag (per region if you like), with `wait_for_update`.
- Applies a returning visitor's stored choice immediately.
- Loads the banner and calls `updateConsentState` when the visitor answers or changes their mind.
- Optional `ads_data_redaction` and `url_passthrough`.

## Setup

1. Create a free account at [gladnod.cc](https://gladnod.cc), add your site and design the banner.
2. In GTM: **Tags → New → Tag Configuration → Community Template Gallery**, search **Gladnod**, add it.
3. Paste your **site key** (in `https://gladnod.cc/s/abcd2345.js` the key is `abcd2345`).
4. Trigger: **Consent Initialization - All Pages**. Save and publish the container.

Guide: https://gladnod.cc/docs/gtm

## Consent types

| Gladnod category | Google consent types |
|---|---|
| Marketing | ad_storage, ad_user_data, ad_personalization |
| Analytics | analytics_storage |
| Preferences | functionality_storage, personalization_storage |
| Necessary | security_storage (always granted) |

## License

Apache 2.0
