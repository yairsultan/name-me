#!/usr/bin/env python3
"""Build public/name-about.json: per-name meaning + source citation.

Sources, in priority order:
1. Behind the Name (scripts/data/btn_defs*.json, crawled from
   behindthename.com; glosses translated in gloss_translations.json).
   "form of X" defs resolve through btn_parents.json.
2. Hebrew Wiktionary (scripts/data/he_wikt_glosses.json, first
   definition of the matching spelling section, CC BY-SA).

A name with no sourced meaning gets no entry: the app shows no
about-button for it. Nothing is hand-written.
"""
import json, re

pool = json.load(open('public/names.json'))['names']
btn = {**json.load(open('scripts/data/btn_defs.json')), **json.load(open('scripts/data/btn_defs_extra.json'))}
parents = json.load(open('/tmp/btn_parents.json'))
tr = json.load(open('scripts/data/gloss_translations.json'))
hew = json.load(open('scripts/data/he_wikt_glosses.json'))
btnmap = json.load(open('scripts/data/btn_map.json'))

def gloss_of(text):
    m = re.findall(r'(?:Means|meaning) "([^"]+)"', text)
    return m[0] if m else None

def truncate(s, n=120):
    if len(s) <= n: return s
    cut = s[:n]
    dot = cut.rfind('. ')
    if dot > 40: return cut[:dot]
    return cut[:cut.rfind(' ')]

out = {}
stats = {'btn': 0, 'hew': 0}
for n in pool:
    name = n['name']
    entry = None
    if name in btn:
        v = btn[name]
        g = gloss_of(v['def'])
        if not g:
            m = re.search(r"(?:form of|variant of|Form of|Variant of|see) ([A-Z][a-zA-Z'\-]+)(?: (\d))?", v['def'])
            if m:
                pslug = m.group(1).lower().replace(' ', '-').replace("'", '')
                if m.group(2): pslug += '-' + m.group(2)
                ptxt = parents.get(pslug) or parents.get(pslug + '-1') or parents.get(pslug.rsplit('-', 1)[0])
                if ptxt:
                    pg = gloss_of(ptxt)
                    if pg and pg in tr:
                        g = pg
        if g and g in tr:
            entry = {'m': tr[g], 'src': 'Behind the Name',
                     'url': f"https://www.behindthename.com/name/{v['slug']}"}
    if not entry and name in hew:
        g = truncate(hew[name]['gloss'])
        entry = {'m': g, 'src': 'ויקימילון',
                 'url': f"https://he.wiktionary.org/wiki/{name}"}
    if entry:
        out[name] = entry
        stats['btn' if entry['src'] == 'Behind the Name' else 'hew'] += 1

json.dump(out, open('public/name-about.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('entries:', len(out), stats)
for k in ['אריאל', 'דוד', 'אביגיל', 'נועה', 'איילה', 'טליה', 'שחר', 'עומר', 'ליה']:
    if k in out: print(k, '|', out[k]['m'][:60], '|', out[k]['src'])
