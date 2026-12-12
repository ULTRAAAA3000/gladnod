# Gladnod design system

## Method

Same method as Tellseal: the `frontend-design` skill from
[anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/frontend-design)
(Apache 2.0). It is a process, not a look: brief, a small token plan, a review
of the plan against generic defaults, build, then critique from screenshots.
Everything below is Gladnod's own system made with that process.

## Brief

- **Subject:** a cookie consent banner. A site owner pastes one script tag; the
  banner asks visitors, remembers the answer, blocks trackers until consent and
  keeps a proof log.
- **Audience:** owners of small shops and blogs, freelancers and small agencies
  in the EU, UK and US. Not legal teams. They are tired of paying per pageview
  and of banners that look like legal threats.
- **Primary job:** show in five seconds that a banner can be honest, friendly
  and cheap, and let the visitor try it.
- **Owner's direction:** truly unique and creative, yellow and white, less
  strict than Tellseal.

## Concept: the Nod

The name is the idea. A glad nod is how you answer a question you are happy
with. Our mascot is a round yellow face with closed, smiling eyes. It nods to
every answer, yes or no. That is the product promise in one gesture: "Reject
all" is as easy and as welcome as "Accept all".

The Nod is the one bold element:

1. In the landing hero, a live banner runs on a small fake shop. Whatever the
   visitor clicks, the big face nods and the "what was allowed" readout changes.
2. In the banner itself (optional), the face sits next to the title and nods
   when a choice is saved. After the choice it becomes the small round button
   that reopens the settings.
3. In the dashboard, the logo face nods when something is saved.

Everything else stays quiet: white paper, ink-blue text, big flat yolk blocks.

## Tokens

| Token | Hex | Use |
|---|---|---|
| Yolk | `#FFD23F` | Big surfaces (hero band, pricing block, sidebar), the face |
| Paper | `#FFFFFF` | Page background. Pure white, never cream |
| Ink | `#1D1A5C` | Text, outlines, hard shadows. A ballpoint indigo instead of black |
| Butter | `#FFF4C2` | Highlights, table row hover, code background |
| Line | `#E4E1EE` | Hairlines and input borders inside the app |
| Tomato | `#D93A3F` | Errors and destructive actions only |

**Type.** Bagel Fat One (display, headings only, sentence case, tight
leading) and Figtree (everything else, 400 to 800). Both self-hosted, latin and
latin-ext. No monospace for labels; monospace only for code and cookie names.

**Shape.** Two radii: 14px for inputs and small parts, 26px for big blocks.
Buttons are pills. "Sticker" treatment (2px ink outline + 4px hard ink shadow,
no blur) is reserved for things you press or hold: primary buttons, the demo
browser, the price card. No soft grey shadows anywhere.

**Layout.** Left aligned. Max text width 64ch. Sections alternate paper and
yolk; there are no rows of identical cards. Numbered markers appear only in the
install steps, which are a real sequence.

**Motion.** One orchestrated moment: the nod. Reduced motion turns it off.

## Review against generic defaults

- Not a cream page with a serif and terracotta: pure white and yolk, a chunky
  display face.
- Not dark with an acid accent: the page is light; the dark banner theme is an
  option for customers only.
- Not the SaaS card kit: features are a checklist on one yolk sheet, not cards.
- No ALL-CAPS eyebrows, no middle-dot meta strings, no arrows in buttons.

## Banner (what customers ship)

The banner has its own small token set so it fits any site: three themes
(light, dark, yolk), the customer's accent colour (text colour on buttons is
chosen for contrast automatically), radius 0 to 28px. Accept and Reject always
share the same style. It renders in a shadow root with a constructed stylesheet,
so the host page's CSS cannot break it and a strict CSP on the host page does
not block it.
