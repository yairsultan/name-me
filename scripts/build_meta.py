#!/usr/bin/env python3
"""Extend public/name-meta.json (syllables + style tags) to the full pool.

Sources, in priority order:
  syl: manual SYL dict -> nikud vowel count from he.wiktionary form or BTN listtrans.
  styles: biblical detection from he.wiktionary/BTN text, curated nature /
          international / nostalgic sets, default modern.
Existing entries (the original 350) are left untouched.
"""
import json, re, sys, unicodedata

pool = json.load(open('public/names.json'))['names']
meta = json.load(open('public/name-meta.json'))
hwg = json.load(open('scripts/data/he_wikt_glosses.json'))
raw = json.load(open('scripts/data/he_wikt_raw.json'))
btn = {**json.load(open('scripts/data/btn_defs.json')), **json.load(open('scripts/data/btn_defs_extra.json'))}
btn_nikud = json.load(open('scripts/data/btn_nikud.json'))

# plain -> nikud'd form (BTN listtrans)
nikud_of = {}
for form in btn_nikud:
    plain = ''.join(c for c in form if not unicodedata.combining(c))
    nikud_of.setdefault(plain, form)

FULL = set('ֱֲֳִֵֶַָֹֻ')
def count_syl(form):
    n = sum(1 for c in form if c in FULL)
    n += form.count('וּ')          # shuruk
    n += len(re.findall(r'וֹ(?!.*ֹ)', form))  # holam haser already counted via holam mark; no-op guard
    return n

SYL = {}
for n in """אן מור לין נור ליר רוז ג'וי מיי""".split(): SYL[n]=1
for n in """מאיה נועה אדל ליה נויה גאיה שי-לי נאיה תהל ליאן מיקה שייה יסכה פיגא שיינא הילי ליבא שיה שילת אלין גיטל דריה רונה אודל איימי אורין אייר ברי הינדא תאיר גוני בלומה אלכס מילאן אמי דורי אורן לייה לירי לורן תבור יוטא דינה צביה לילי ריין שיינדל ארין נרי זואי גילה נינה בילא נילי היילי מישל גולדה נלי מילי ליאה רינה אווה נורי נסיה חושן לאל קרני רייזל תגל מייה איטה רובי איידל פריידא אמלי טויבא הניה ליבר דוריה פראדל גיטי הענא שירי חגית מירל סימא פסיה שחרי מלי שלי אליס טלי שי-אל שטערנא לישי אופל שילי סאני אסנת מושקא תמה זיסל עטל ריאן ניקול הני פייגי פרידא פרומה ליבה מינדל אלבי אורית לואן לורי אלטע מירן שביט שובל שריי לאיה עלקא שובי אורלי לידר מילכה תיאה איטא נוהר צירל ליטל סופי אילעי טובי מירי נסלי קורל תחיה אנדי אריק אלטר מירב ניבר שיינה גומא לוקה עטיל אופרי הלן קיילא שניר ערן צילה רותי שרי דנה יגאל מינה פרומט מיטל מיליה פורת קירה דיויד שינדל דותן עטי רווה מאטיל ניקה מיילי""".split(): SYL[n]=2
for n in """בת אל""".split('\n'): SYL['בת אל']=2
for n in """אביגיל איילה טליה נעמי הודיה תהילה הדסה אבישג אמילי נעמה הללי אביטל צפורה אריאה שולמית אנאל אודיה יוכבד אוראל ענהאל ארייה שיראל עדינה איילת אליאן אלונה צופיה יעלה רננה עדיה אהובה סופיה פריאל לינוי אלינור ליהי אריאן אשירה זהבה טלאור הילני אלירז מלאני גאולה ליאורה עטרת לביאה אלירן אביבה נעומי יערי אביהו אלני נטלי גדעון מאירה ברוריה יעלי נהורה סמואל אוולין הילאי מתאו בתאל רחלי מוריאל עיינה אליסה מלודי""".split(): SYL[n]=3
for n in """אלישבע מיכאלה אמיליה דניאלה אודליה אוליביה אליאנה אריאלה גבריאלה אלינוי אחינועם עוזיאל אליענה אלכסנדרה""".split(): SYL[n]=4
SYL['איילת השחר']=6
for n,s in {'פערל':2,'לונה':2,'רוחמה':3,'ליהיא':3,'ענאל':3,'ליאנה':3,'מישאל':3,'בתשבע':3}.items(): SYL[n]=s

NATURE = set("""אלה אלון אלונה יערה יערי הדס הדסה אגם מור אופל קורל רוז פערל גאיה לונה צביה איילה איילת תמר שובל לילך כרמית נטע ברקת ענבל להבה מאי שחרי""".split())
NATURE.add('איילת השחר')
INTL = set("""מאיה נועה אדל תיה אן אמילי אמיליה אוליביה סופיה סופי אליס אליסה אלין אלינור אנדי אריק אלכס אלכסנדרה דיויד סמואל ניקול ניקה מישל מישאל דניאלה גבריאלה מיכאלה לוקה לואן לורן לורי רובי ריין ריאן היילי מיילי לילי מילי נינה מינה איימי אמלי מלודי מלאני הלן הילני אוולין לונה זואי אווה ליאן ליאנה אליאן אריאן מילאן קיילא ג'וי מתאו מיקה רונה דנה נטלי שרי לין קירה מיי מאטיל מוריאל לנה מילה אלמה אמה ענהאל אנאל ליה ליאה אליאנה אריאה טליה מיליה אלינוי לינוי אלינור""".split())
NOST = set("""גיטל גיטי הינדא בלומה פיגא פייגי שיינא שיינדל שינדל גולדה איטה איטא פריידא פרידא טויבא פראדל רייזל זיסל פסיה סימא פרומה פרומט מינדל אלטע שטערנא מילכה צירל רוחמה יוטא עלקא עטל גאולה אהובה זהבה תחיה ברוריה גילה דנה רותי נילי מירב חגית אורית אורלי נסיה עטי יגאל דותן ערן רחלי הענא צילה פערל""".split())

BIB = set('''אביהו אבישג אחינועם אלישבע בתשבע גדעון דותן דינה יוכבד יסכה עוזיאל גבריאלה מיכאלה סמואל דיויד מישאל אביטל נעמה אסנת נועה נעמי ליה ליאה שולמית הודיה'''.split())
BIB_RE = re.compile(r'מקרא|תנ"ך|תנ״ך|התורה|תורה|נביא|Bible|biblical|Testament', re.I)

added, missing_syl = {}, []
for entry in pool:
    name = entry['name']
    if name in meta:
        continue
    # syllables
    syl = SYL.get(name)
    if syl is None:
        form = (hwg.get(name) or {}).get('form') or nikud_of.get(name)
        if form:
            syl = count_syl(form)
    if syl is None:
        missing_syl.append(name); continue
    # styles
    bd = btn.get(name) or {}
    btxt = bd.get('def','') if isinstance(bd, dict) else str(bd)
    text = (hwg.get(name) or {}).get('gloss','') + ' ' + raw.get(name,'') + ' ' + btxt
    tags = []
    if name in BIB or BIB_RE.search(text): tags.append('מקראי')
    elif name in NOST: tags.append('נוסטלגי')
    else: tags.append('מודרני')
    if name in NATURE and 'טבע' not in tags: tags.append('טבע')
    if name in INTL and 'בינלאומי' not in tags: tags.append('בינלאומי')
    added[name] = {'syl': syl, 'styles': tags}

if missing_syl:
    print('MISSING SYL:', ' '.join(missing_syl)); sys.exit(1)

meta.update(added)
json.dump(meta, open('public/name-meta.json','w'), ensure_ascii=False, indent=1)
print('added', len(added), 'total', len(meta))
import collections
c = collections.Counter(t for v in added.values() for t in v['styles'])
print(c)
for k in sorted(added): print(k, added[k]['syl'], ' '.join(added[k]['styles']))
