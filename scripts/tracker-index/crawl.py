#!/usr/bin/env python3
"""Tracker Index crawler: one GET of each home page, HTML only, no scripts run.

Usage: python3 -I scripts/tracker-index/crawl.py OUT.json [per_country=170] [seed=1]
Needs: pip install aiohttp. Reads the vendor and consent-tool lists straight from src/lib/vendors.ts and
src/lib/check.ts so the numbers stay in step with the public scanner. Then run summarize.py on OUT.json.
Method (see /tracker-index): Tranco top-1m, 18 European country endings, rank 20,000-600,000, random sample per
country, honest User-Agent. Never publish the domain list.
This script is a close port of the scanner reading, not byte-identical to the Python used for the first (Dec 2026) edition:
on a 48-site check 36 matched exactly. So compare later editions with each other, and say so on the page.
"""
import asyncio, csv, io, json, os, random, re, ssl, sys, urllib.request, zipfile
import aiohttp

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
TLDS = 'de fr nl es it pl cz se at be dk fi pt ie hu ro gr sk'.split()
UA = 'Mozilla/5.0 (compatible; GladnodTrackerIndex/1.0; +https://gladnod.cc/tracker-index)'

def strs(block):
    return [m.group(1).replace("\\'", "'") for m in re.finditer(r"'((?:[^'\\]|\\.)*)'", block)]

def load_vendors():
    src = open(os.path.join(ROOT, 'src/lib/vendors.ts'), encoding='utf-8').read()
    out = []
    for line in src.splitlines():
        m = re.match(r"\s*\{ id: '(\w+)', name: '[^']+', category: '(\w+)'", line)
        if not m: continue
        u = re.search(r"urls: \[([^\]]*)\]", line); i = re.search(r"inline: \[([^\]]*)\]", line)
        out.append((m.group(1), m.group(2), strs(u.group(1)) if u else [], strs(i.group(1)) if i else []))
    return out

def load_cmps():
    src = open(os.path.join(ROOT, 'src/lib/check.ts'), encoding='utf-8').read()
    block = src.split('export const CMPS', 1)[1].split('= [', 1)[1].split('\n];', 1)[0]
    return [(m.group(1), strs(m.group(2))) for m in re.finditer(r"id: '(\w+)'.*?marks: \[([^\]]*)\]", block)]

VENDORS, CMPS = load_vendors(), load_cmps()

def scripts_of(html):
    out = []
    for m in re.finditer(r'<script\b[^>]*>.*?</script>', html, re.I | re.S):
        if not re.match(r'<script\b[^>]*\btype\s*=\s*["\']?(application/(ld\+)?json|importmap|speculationrules)', m.group(0), re.I):
            out.append(m.group(0))
    return '\n'.join(out).replace('\\/', '/')

def detect(html):
    # Same reading as the scanner: URL patterns match src/href values of script, iframe, img and stylesheet or preconnect links;
    # inline patterns match the code of scripts without src (first 20,000 characters each).
    srcs = [m.group(2) for m in re.finditer(r'<(script|iframe|img|link)\b[^>]*?\b(?:src|href)\s*=\s*["\']?([^"\'\s>]+)', html, re.I)]
    inline = [m.group(1)[:20000] for m in re.finditer(r'<script\b(?![^>]*\bsrc\s*=)[^>]*>(.*?)</script>', html, re.I | re.S)]
    v = []
    for i, _, urls, inl in VENDORS:
        if any(u in s_ for u in urls for s_ in srcs) or any(m and m in code for m in (inl or urls) for code in inline): v.append(i)
    src = scripts_of(html); low = src.lower()
    c = [i for i, marks in CMPS if any((m in low) if m == m.lower() else (m in src) for m in marks)]
    return v, c

def sample(per, seed):
    raw = urllib.request.urlopen('https://tranco-list.eu/top-1m.csv.zip', timeout=60).read()
    rows = csv.reader(io.TextIOWrapper(zipfile.ZipFile(io.BytesIO(raw)).open('top-1m.csv')))
    by = {t: [] for t in TLDS}
    for rank, dom in rows:
        rank = int(rank)
        if rank < 20000: continue
        if rank > 600000: break
        t = dom.rsplit('.', 1)[-1]
        if t in by and dom.count('.') == 1: by[t].append((t, rank, dom))
    rnd = random.Random(seed)
    return [x for t in TLDS for x in rnd.sample(by[t], min(per, len(by[t])))]

async def one(sess, sem, t, rank, dom):
    r = {'tld': t, 'rank': rank, 'domain': dom}
    async with sem:
        try:
            async with sess.get('https://' + dom, headers={'User-Agent': UA, 'Accept': 'text/html'}, timeout=aiohttp.ClientTimeout(total=15)) as res:
                body = await res.content.read(1_500_000)
                html = body.decode(res.get_encoding() or 'utf-8', 'replace')
                if res.status in (403, 429, 503) or (res.status >= 400 and 'cloudflare' in html.lower()): r['status'] = 'blocked'
                elif res.status >= 400 or 'html' not in res.headers.get('Content-Type', ''): r['status'] = 'error'
                else:
                    r['status'] = 'ok'; r['vendors'], r['cmps'] = detect(html)
        except Exception:
            r['status'] = 'unreachable'
    return r

async def main(out, per, seed):
    items = sample(per, seed)
    sem = asyncio.Semaphore(40)
    ctx = ssl.create_default_context(cafile=os.path.expanduser('~/.ccr/ca-bundle.crt')) if os.path.exists(os.path.expanduser('~/.ccr/ca-bundle.crt')) else None
    async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(ssl=ctx, limit=0), trust_env=True) as s:
        res = await asyncio.gather(*(one(s, sem, *x) for x in items))
    json.dump(res, open(out, 'w'))
    print(len(res), 'domains,', sum(r['status'] == 'ok' for r in res), 'readable ->', out)

if __name__ == '__main__':
    asyncio.run(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 170, int(sys.argv[3]) if len(sys.argv) > 3 else 1))
