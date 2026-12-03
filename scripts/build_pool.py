#!/usr/bin/env python3
"""Build public/names.json from the babynamesIL dataset (Israeli CBS,
Jewish sector, CC0 via aviezerl/babynamesil-python).

Pool rule (approved pool shape A): every name with 50+ births in
2020-2024, boys and girls. A name used for both sexes is one entry with
gender U and combined counts. Popularity rank/tier come from the
combined 2020-2024 total across the whole pool.

Usage: pip install babynamesil && python3 scripts/build_pool.py
"""
import json
import babynamesil

df = babynamesil.load_data()
j = df[df.sector == 'Jewish']
recent = j[(j.year >= 2020) & (j.year <= 2024)]
y2024 = j[j.year == 2024]

agg = recent.groupby(['name', 'sex'])['n'].sum().unstack(fill_value=0)
agg24 = y2024.groupby(['name', 'sex'])['n'].sum().unstack(fill_value=0)

MIN_BIRTHS = 50
rows = []
for name, r in agg.iterrows():
    m = int(r.get('M', 0))
    f = int(r.get('F', 0))
    if m + f < MIN_BIRTHS or (m < MIN_BIRTHS and f < MIN_BIRTHS):
        # matches the approved rule: 50+ births as a boy OR as a girl
        continue
    gender = 'U' if (m >= MIN_BIRTHS and f >= MIN_BIRTHS) else ('M' if m >= MIN_BIRTHS else 'F')
    rows.append({
        'name': name,
        'gender': gender,
        'total': m + f,
        'born2024': int(agg24.loc[name].sum()) if name in agg24.index else 0,
    })

rows.sort(key=lambda x: -x['total'])
for i, r in enumerate(rows):
    r['rank'] = i + 1

def tier(rank):
    if rank <= 50: return 1
    if rank <= 150: return 2
    if rank <= 300: return 3
    return 4

names = [{
    'id': r['name'],
    'name': r['name'],
    'gender': r['gender'],
    'popularityRank': r['rank'],
    'popularityTier': tier(r['rank']),
    'born2024': r['born2024'],
    'letter': r['name'][0],
} for r in rows]

out = {
    'generatedFrom': 'Israeli CBS (למ"ס) baby names 1949-2024, Jewish sector, via babynamesIL (CC0). Pool: 50+ births in 2020-2024 per sex.',
    'tierLabels': {'1': 'נפוץ מאוד', '2': 'נפוץ', '3': 'בינוני', '4': 'נדיר'},
    'names': names,
}
with open('public/names.json', 'w', encoding='utf-8') as fh:
    json.dump(out, fh, ensure_ascii=False, indent=None, separators=(',', ':'))

from collections import Counter
c = Counter(n['gender'] for n in names)
old = set(json.load(open('/tmp/old_names.json'))['names'].__iter__().__class__(x['id'] for x in json.load(open('/tmp/old_names.json'))['names'])) if False else None
print('total', len(names), dict(c))
print('tier counts', dict(Counter(n['popularityTier'] for n in names)))
