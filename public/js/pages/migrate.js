// Switching guides: turns Cookiebot, CookieYes, Complianz and iubenda markup for held tags into Gladnod's.
// Works on the text only, in the browser: nothing is parsed into the page and nothing is sent.

const STRICT = ['necessary', 'preferences', 'analytics', 'marketing'];
const strictest = (cats) => cats.filter(Boolean).sort((a, b) => STRICT.indexOf(b) - STRICT.indexOf(a))[0] || null;

const COOKIEBOT = { preferences: 'preferences', statistics: 'analytics', marketing: 'marketing' };
const COOKIEYES = { functional: 'preferences', analytics: 'analytics', performance: 'analytics', advertisement: 'marketing', necessary: 'necessary' };
const COMPLIANZ = { functional: 'necessary', preferences: 'preferences', statistics: 'analytics', marketing: 'marketing' };
const IUBENDA = { 1: 'necessary', 2: 'preferences', 3: 'preferences', 4: 'analytics', 5: 'marketing' };

const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const TAG = /<(script|iframe|img)\b([^>]*)>/gi;

function parseAttrs(src) {
  const out = [];
  for (const m of src.matchAll(ATTR)) out.push([m[1], m[2] ?? m[3] ?? m[4] ?? null]);
  return out;
}
const quote = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const build = (tag, attrs, selfClose) => `<${tag}${attrs.map(([k, v]) => (v === null ? ` ${k}` : ` ${k}="${quote(v)}"`)).join('')}${selfClose ? ' /' : ''}>`;

/** One opening tag → [new tag, warning or null], or null when it carries no consent markup. */
function convertTag(tag, raw) {
  const selfClose = /\/\s*$/.test(raw);
  let attrs = parseAttrs(raw.replace(/\/\s*$/, ''));
  const get = (n) => attrs.find(([k]) => k.toLowerCase() === n)?.[1];
  const drop = (...names) => { attrs = attrs.filter(([k]) => !names.includes(k.toLowerCase())); };
  const lower = tag.toLowerCase();
  let cats = [], from = '', src = null, warn = null;

  if (get('data-cookieconsent') != null) {
    from = 'Cookiebot';
    cats = get('data-cookieconsent').split(',').map((c) => COOKIEBOT[c.trim().toLowerCase()]);
    src = get('data-cookieblock-src') ?? null;
    drop('data-cookieconsent', 'data-cookieblock-src');
    if (cats.length > 1) warn = 'waited for several Cookiebot categories';
  } else if (get('data-cookieyes') != null) {
    from = 'CookieYes';
    cats = [COOKIEYES[get('data-cookieyes').replace(/^cookieyes-/, '').trim().toLowerCase()]];
    drop('data-cookieyes');
  } else if (get('data-iub-purposes') != null || /(^|\s)_iub_cs_activate(-inline)?(\s|$)/.test(get('class') || '')) {
    from = 'iubenda';
    cats = String(get('data-iub-purposes') || '').split(',').map((n) => IUBENDA[n.trim()]);
    src = get('suppressedsrc') ?? get('data-suppressedsrc') ?? null;
    if (cats.filter(Boolean).length > 1) warn = 'waited for several iubenda purposes';
    const cls = (get('class') || '').split(/\s+/).filter((c) => c && !/^_iub_cs_activate/.test(c)).join(' ');
    drop('data-iub-purposes', 'suppressedsrc', 'data-suppressedsrc', 'class');
    if (cls) attrs.push(['class', cls]);
    if (src && get('src') === 'about:blank') drop('src');
  } else if (lower === 'script' && get('data-category') != null && (get('type') || '').toLowerCase() === 'text/plain') {
    from = 'Complianz';
    cats = [COMPLIANZ[get('data-category').trim().toLowerCase()]];
    drop('data-category');
  } else return null;

  const cat = strictest(cats);
  if (!cat) return [build(tag, attrs, selfClose), `A ${from} tag with a category we don’t know was left without one: add data-gn="analytics" (or preferences, marketing) by hand.`, from];
  if (cat === 'necessary') {
    // Necessary tags run at once in Gladnod: no marking at all.
    if (lower === 'script' && (get('type') || '').toLowerCase() === 'text/plain') drop('type');
    if (src) { drop('src'); attrs.push(['src', src]); }
    return [build(tag, attrs, selfClose), null, from];
  }
  if (lower === 'script') {
    const type = get('type');
    drop('type');
    const out = [['type', 'text/plain'], ['data-gn', cat]];
    // A script that had its own type (module, for example) keeps it for when it runs.
    if (type && !/^(text\/plain|text\/javascript|application\/javascript)$/i.test(type)) out.push(['data-gn-type', type]);
    attrs = [...out, ...attrs];
  } else {
    const real = src ?? get('src');
    drop('src', 'data-gn-src');
    if (!real) return [build(tag, attrs, selfClose), `An ${lower} from ${from} has no address to hold back.`, from];
    attrs = [['data-gn', cat], ['data-gn-src', real], ...attrs];
  }
  return [build(tag, attrs, selfClose), warn ? `One tag ${warn}: Gladnod waits for one category, so it now waits for the strictest (${cat}).` : null, from];
}

export function convert(text) {
  let n = 0;
  const warns = [], from = new Set();
  const out = text.replace(TAG, (whole, tag, raw) => {
    const r = convertTag(tag, raw);
    if (!r) return whole;
    n++; from.add(r[2]);
    if (r[1] && !warns.includes(r[1])) warns.push(r[1]);
    return r[0];
  });
  return { out, n, warns, from: [...from] };
}

const input = typeof document === 'undefined' ? null : document.getElementById('conv-in');
if (input) {
  const go = document.getElementById('conv-go'), copy = document.getElementById('conv-copy');
  const note = document.getElementById('conv-note'), box = document.getElementById('conv-out-box');
  const output = document.getElementById('conv-out'), warnList = document.getElementById('conv-warn');
  go.addEventListener('click', () => {
    const r = convert(input.value.slice(0, 200_000));
    warnList.textContent = '';
    if (!r.n) {
      box.hidden = true; copy.hidden = true;
      note.textContent = input.value.trim() ? 'No tags with Cookiebot, CookieYes, Complianz or iubenda markup found. Tags they didn’t hold back need no change.' : 'Paste some HTML first.';
      return;
    }
    output.value = r.out;
    box.hidden = false; copy.hidden = false;
    note.textContent = `${r.n} tag${r.n === 1 ? '' : 's'} converted from ${r.from.join(' and ')} markup.`;
    for (const w of r.warns) { const li = document.createElement('li'); li.textContent = w; warnList.append(li); }
  });
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(output.value); } catch { output.select(); document.execCommand('copy'); }
    copy.textContent = 'Copied';
    setTimeout(() => { copy.textContent = 'Copy result'; }, 1500);
  });
}
