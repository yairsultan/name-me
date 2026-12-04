#!/usr/bin/env python3
"""Expand public/names.json (approved by Yair, Dec 2026).

Source: babynamesIL (Israeli CBS, Jewish sector, CC0). New names = union of
  A) 20+ births in 2020-2024 as a boy or as a girl
  B) 50+ births in 2005-2024 (all sexes)
minus names already in the pool, spelling variants of pool names, a filtered
foreign/geresh list, and variants among themselves. One entry per name; unisex
when the minority sex is >= 20% of 2005-2024 births and >= 10 births.

Spelling-variant pairs already in the pool are merged: the less common spelling
stays in names.json as `hidden` with `alias` -> kept id, so old swipes, matches,
picks and liked lists that point at it still resolve. The kept name gets
`aka: [hidden ids]` so the deck treats a swipe on either spelling as a swipe.

Usage: python3 scripts/expand_pool.py /path/to/babynamesIL.rda
"""
import json, re, sys
import pyreadr
from collections import defaultdict

MERGE_PAIRS = [  # (kept, dropped): kept is the more common spelling (lower rank)
    ('ליה', 'לייה'), ('אריה', 'ארייה'), ('שייה', 'שיה'), ('שיינא', 'שיינה'),
    ('ליבא', 'ליבה'), ('שיינדל', 'שינדל'), ('איטה', 'איטא'), ('פריידא', 'פרידא'),
    ('סימה', 'סימא'),
]
EXCLUDE = set('ויקטוריה מריה דיאנה קארין מקסים מקס ניקיטה איליה ארטיום סשה ריילי'.split())

def norm(s): return re.sub(r"[\u0591-\u05C7\s\"\u05F4-]", "", str(s)).strip()
def skel(s):
    k = s.replace("'", "").replace('\u05F3', '').replace('יו', 'ו')
    k = re.sub('ו+', 'ו', k); k = re.sub('י+', 'י', k); return re.sub('א$', 'ה', k)
def est_syl(w):
    L = len(w.replace("'", ""))
    return 1 if L <= 2 else (2 if L <= 4 else 3)

df = pyreadr.read_r(sys.argv[1])['babynamesIL']
df = df[df.sector == 'Jewish'].copy(); df['nm'] = df.name.map(norm)
pool_doc = json.load(open('public/names.json'))
pool = pool_doc['names']
meta = json.load(open('public/name-meta.json'))
cur = {norm(n['name']) for n in pool}
cur_sk = {skel(n) for n in cur}
r20 = df[df.year >= 2020].groupby(['nm', 'sex']).n.sum().unstack(fill_value=0)
r05 = df[df.year >= 2005].groupby(['nm', 'sex']).n.sum().unstack(fill_value=0)
r24 = df[df.year == 2024].groupby('nm').n.sum()

cand = set()
for n in r20.index:
    if n not in cur and (int(r20.loc[n].get('M', 0)) >= 20 or int(r20.loc[n].get('F', 0)) >= 20): cand.add(n)
for n in r05.index:
    if n not in cur and int(r05.loc[n].sum()) >= 50: cand.add(n)
cand = {n for n in cand if skel(n) not in cur_sk and n not in EXCLUDE and "'" not in n and '\u05F3' not in n}
t05 = lambda n: int(r05.loc[n].sum()) if n in r05.index else 0
t20 = lambda n: int(r20.loc[n].sum()) if n in r20.index else 0
groups = defaultdict(list)
for n in cand: groups[skel(n)].append(n)
keep = [sorted(g, key=lambda x: (-t05(x), x))[0] for g in groups.values()]
keep.sort(key=lambda n: (-t20(n), -t05(n), n))

# merge existing variant pairs
byid = {n['id']: n for n in pool}
for kept, dropped in MERGE_PAIRS:
    k, d = byid[kept], byid[dropped]
    assert k['popularityRank'] < d['popularityRank'], (kept, dropped)
    d['hidden'] = True; d['alias'] = kept
    k['aka'] = sorted(set(k.get('aka', []) + [dropped]))
    if k['gender'] != d['gender']: k['gender'] = 'U' if k['id'] == 'אריה' else k['gender']

rank = max(n['popularityRank'] for n in pool)
new = []
for n in keep:
    m = int(r05.loc[n].get('M', 0)) if n in r05.index else 0
    f = int(r05.loc[n].get('F', 0)) if n in r05.index else 0
    t = m + f; mn = min(m, f)
    g = 'U' if (mn >= 10 and mn / t >= 0.2) else ('M' if m >= f else 'F')
    rank += 1
    new.append({'id': n, 'name': n, 'gender': g, 'popularityRank': rank, 'popularityTier': 4,
                'born2024': int(r24.get(n, 0)), 'letter': n[0], 'extended': True})
    meta[n] = {'syl': est_syl(n), 'styles': ['מודרני'], 'estimated': True}
pool_doc['names'] = pool + new
pool_doc['generatedFrom'] += ' Extended Dec 2026: +%d names (20+ births 2020-2024 or 50+ births 2005-2024), %d spelling pairs merged.' % (len(new), len(MERGE_PAIRS))
json.dump(pool_doc, open('public/names.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(meta, open('public/name-meta.json', 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print('new', len(new), dict(Counter(x['gender'] for x in new)), 'visible total', sum(1 for n in pool_doc['names'] if not n.get('hidden')))
