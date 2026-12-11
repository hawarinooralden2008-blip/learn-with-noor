#!/usr/bin/env python3
"""Build the phone-served dictionary shards from the licensed sources.

Sources
  FreeDict English-Arabic 0.6.3 (GPL-2.0-or-later, ArabEyes) -> Arabic meanings
  Wiktionary via kaikki.org English extract (CC BY-SA 4.0)   -> Arabic meanings + definitions
  Princeton WordNet 3.0 (WordNet licence)                    -> English definitions + part of speech

Output: public/dict/<prefix>.json where prefix is the first two letters
(a_.json for one-letter words, x_.json for anything that is not a letter).
Each row is [arabic_glosses, pos, english_definition]; trailing empty fields
are dropped.
"""
import json, os, re, sys, collections, unicodedata
import xml.etree.ElementTree as ET

SRC = '/downloads/dictsrc'
OUT = '/downloads/learnnoor/public/dict'
NS = '{http://www.tei-c.org/ns/1.0}'
AR_DIAC = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]')
LATIN_JUNK = re.compile(r'(?<![A-Za-z])(?:m|f|pl|sg|or|and|etc|n|v|adj|adv|sth|sb)(?![A-Za-z])', re.I)
WORD_OK = re.compile(r"^[a-z][a-z'\-]*( [a-z][a-z'\-]*){0,2}$")
BAD_POS = {'name', 'punct', 'symbol', 'character', 'prep', 'postp', 'particle', 'article',
           'contraction', 'prefix', 'suffix', 'infix', 'interfix', 'circumfix', 'phrase',
           'proverb', 'prep_phrase', 'adv_phrase'}
POS_SHORT = {'noun': 'n', 'verb': 'v', 'adj': 'adj', 'adv': 'adv'}


def clean_ar(s):
    s = unicodedata.normalize('NFC', s or '')
    s = AR_DIAC.sub('', s)
    s = LATIN_JUNK.sub(' ', s)
    s = re.sub(r'\([^)]*[A-Za-z][^)]*\)', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip(' ،؛;,.')
    return s


def ar_key(s):
    # "التفاحة" and "تفاحة" are the same answer: keep the first one seen.
    return re.sub(r'^ال', '', s)


def norm(w):
    w = unicodedata.normalize('NFC', w or '').lower().strip()
    return re.sub(r'\s+', ' ', w)


entries = {}


def add(word, ar=None, pos='', en=''):
    w = norm(word)
    if not w or len(w) > 40 or not WORD_OK.match(w):
        return
    e = entries.get(w)
    if e is None:
        e = entries[w] = {'ar': [], 'ark': set(), 'pos': '', 'en': ''}
    if ar:
        a = clean_ar(ar)
        k = ar_key(a)
        if a and len(a) <= 120 and k and k not in e['ark'] and len(e['ar']) < 6:
            e['ark'].add(k)
            e['ar'].append(a)
    if pos and not e['pos']:
        e['pos'] = pos
    if en and not e['en']:
        e['en'] = en


# ---------- FreeDict: Arabic meanings ----------
n_fd = 0
for _, e in ET.iterparse(f'{SRC}/eng-ara.tei', events=('end',)):
    if e.tag != NS + 'entry':
        continue
    orth = [o.text for o in e.iter(NS + 'orth') if o.text]
    quotes = [q.text for q in e.iter(NS + 'quote') if q.text]
    if orth and quotes:
        n_fd += 1
        for o in orth[:2]:
            for q in quotes[:8]:
                add(o, ar=q)
    e.clear()
print('freedict entries', n_fd, '| words', len(entries))

# ---------- WordNet: glosses + part of speech, most frequent sense first ----------
gloss_of = {}
for name, pos in (('noun', 'n'), ('verb', 'v'), ('adj', 'adj'), ('adv', 'adv')):
    with open(f'{SRC}/dict/data.{name}', encoding='latin-1') as f:
        for line in f:
            if not line or line.startswith(' '):
                continue
            head, sep, gloss = line.partition('|')
            if not sep:
                continue
            off = head.split()[0]
            g = re.sub(r';.*$', '', gloss).strip() or gloss.strip()
            g = re.sub(r'\s+', ' ', g)
            if len(g) > 200:
                g = g[:197].rstrip() + '…'
            gloss_of[off] = (g, pos)

n_wn = 0
for name in ('noun', 'verb', 'adj', 'adv'):
    with open(f'{SRC}/dict/index.{name}', encoding='latin-1') as f:
        for line in f:
            if line.startswith('  ') or not line.strip():
                continue
            parts = line.split()
            if len(parts) < 6:
                continue
            lemma = parts[0]
            try:
                syn_cnt = int(parts[2])
            except ValueError:
                continue
            # offsets are the last syn_cnt tokens of the line
            offs = parts[-syn_cnt:] if syn_cnt else []
            first = next((gloss_of[o] for o in offs if o in gloss_of), None)
            if not first:
                continue
            lem = lemma.replace('_', ' ')
            n_wn += 1
            add(lem, pos=first[1], en=first[0])
print('wordnet lemmas', n_wn, '| words', len(entries))

# ---------- Wiktionary (kaikki): Arabic meanings + definitions ----------
n_kk = 0
skipped = collections.Counter()
with open(f'{SRC}/kaikki-ar.jsonl', encoding='utf-8') as f:
    for line in f:
        try:
            d = json.loads(line)
        except Exception:
            continue
        if d.get('lang_code') != 'en':
            continue
        pos = d.get('pos') or ''
        if pos in BAD_POS:
            skipped[pos] += 1
            continue
        ars = [t.get('word') for t in (d.get('translations') or []) if t.get('code') == 'ar' and t.get('word')]
        if not ars:
            for s in (d.get('senses') or []):
                ars += [t.get('word') for t in (s.get('translations') or []) if t.get('code') == 'ar' and t.get('word')]
        gloss = ''
        for s in (d.get('senses') or []):
            gl = s.get('glosses') or []
            if gl:
                gloss = gl[0]
                break
        if not ars and not gloss:
            continue
        n_kk += 1
        short = POS_SHORT.get(pos, '')
        en = gloss[:200] if gloss else ''
        for a in ars[:8]:
            add(d.get('word') or '', ar=a, pos=short, en=en)
        if not ars:
            add(d.get('word') or '', pos=short, en=en)
print('wiktionary entries', n_kk, '| skipped pos', skipped.most_common(5), '| words', len(entries))

# ---------- shards ----------
os.makedirs(OUT, exist_ok=True)
for old in os.listdir(OUT):
    if old.endswith('.json'):
        os.remove(os.path.join(OUT, old))
shards = collections.defaultdict(dict)
for w, e in entries.items():
    c0 = w[0]
    c1 = w[1] if len(w) > 1 else '_'
    p = (c0 if 'a' <= c0 <= 'z' else 'x') + (c1 if 'a' <= c1 <= 'z' else '_')
    row = [e['ar'], e['pos'], e['en']]
    while row and row[-1] == '':
        row.pop()
    if not row:
        continue
    shards[p][w] = row

total = 0
sizes = []
for p, rows in sorted(shards.items()):
    body = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
    with open(f'{OUT}/{p}.json', 'w', encoding='utf-8') as f:
        f.write(body)
    total += len(body.encode())
    sizes.append((len(body.encode()), p, len(rows)))

with_ar = sum(1 for e in entries.values() if e['ar'])
en_only = sum(1 for e in entries.values() if not e['ar'] and e['en'])
meta = {
    'headwords': len(entries),
    'with_arabic': with_ar,
    'english_only': en_only,
    'shards': len(shards),
    'sources': [
        'FreeDict English-Arabic 0.6.3, ArabEyes (GPL-2.0-or-later)',
        'Wiktionary English extract via kaikki.org (CC BY-SA 4.0)',
        'Princeton WordNet 3.0 (WordNet licence)',
    ],
    'built': '2026-12-11',
}
with open(f'{OUT}/meta.json', 'w', encoding='utf-8') as f:
    json.dump(meta, f, ensure_ascii=False, indent=1)

sizes.sort(reverse=True)
print('META', json.dumps(meta, ensure_ascii=False))
print('total bytes', total, '| biggest', sizes[:4])
