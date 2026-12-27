#!/usr/bin/env python3
"""Prints the INDEX_ROWS array for src/views/topics.ts and the totals line. Usage: python3 -I summarize.py OUT.json"""
import json, os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
V = {m.group(1): m.group(3) for m in re.finditer(r"id: '(\w+)', name: '([^']+)', category: '(\w+)'", open(os.path.join(ROOT, 'src/lib/vendors.ts'), encoding='utf-8').read())}
N = {'pl':'Poland','pt':'Portugal','gr':'Greece','hu':'Hungary','cz':'Czechia','ie':'Ireland','ro':'Romania','sk':'Slovakia','fr':'France','it':'Italy','es':'Spain','be':'Belgium','fi':'Finland','de':'Germany','nl':'Netherlands','at':'Austria','se':'Sweden','dk':'Denmark'}
trk = lambda x: any(V.get(v) in ('analytics', 'marketing') for v in x['vendors'])
ok = [x for x in json.load(open(sys.argv[1])) if x['status'] == 'ok']
def row(name, l):
    n = len(l); p = lambda f: round(100 * sum(map(f, l)) / n)
    return [name, n, p(trk), p(lambda x: trk(x) and not x['cmps']), p(lambda x: 'gfonts' in x['vendors']), p(lambda x: bool(x['cmps']))]
by = {}
for x in ok: by.setdefault(x['tld'], []).append(x)
rows = sorted((row(N[k], l) for k, l in by.items()), key=lambda r: -r[2])
print(json.dumps(rows, ensure_ascii=False)); print('TOTAL', row('All', ok))
