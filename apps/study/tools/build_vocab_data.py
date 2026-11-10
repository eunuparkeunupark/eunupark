#!/usr/bin/env python3
"""Extract the word lists from the SAT Vocab Drill HTML into app/public/vocab/data.json.

Usage: python3 -I tools/build_vocab_data.py [tools/vocab/sat_vocab_drill_src.html]
Decks: rw (SAT vocab: word, meaning, synonyms, tier, version), math (math terms + formulas, category),
       conv (transition words from the reference table: word, meaning, note, category)
"""
import sys, os, re, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools/vocab/sat_vocab_drill_src.html')
s = open(src, encoding='utf-8').read()

def arr(name):
    m = re.search(r'const ' + name + r' =\s*(\[.*?\])\s*;', s, re.S)
    return json.loads(m.group(1))

def pos_of(meaning):
    """Rough part of speech from the Korean meaning (first sense)."""
    first = re.split(r'[,;/(]', meaning)[0].strip()
    first = re.sub(r'[~\s]+$', '', first)
    if re.search(r'(하다|되다|시키다|다)$', first): return '동'
    if re.search(r'(한|된|인|적인|운|는|은|른|할|될|있는|없는|던|든)$', first): return '형'
    if re.search(r'(게|히|이|로|으로|하게)$', first) and len(first) > 1: return '부'
    return '명'

rw = [{'w': v[0], 'm': v[1], 's': v[2], 't': v[3], 'v': v[4] if len(v) > 4 else 1, 'p': pos_of(v[1])} for v in arr('VOCAB')]
math = [{'w': v[0], 'm': v[1], 'cat': v[2]} for v in arr('MATHTERMS')] + [{'w': v[0], 'm': v[1], 'cat': '공식 · ' + v[2]} for v in arr('FORMULAS')]

conv = []
q = r"'((?:[^'\\]|\\.)*)'"
for cm in re.finditer(r"\{id:'(\w+)',label:'([^']*)'.*?rows:\[(.*?)\]\}", s[s.index('const RF_CATS'):], re.S):
    for rm in re.finditer(r"\[" + q + "," + q + "," + q + r"\]", cm.group(3)):
        w, m, n = (x.replace("\\'", "'") for x in rm.groups())
        conv.append({'w': w, 'm': m, 's': n, 'cat': cm.group(2)})

# drop duplicate words inside a deck (keep the first)
def dedupe(items):
    seen = set(); out = []
    for it in items:
        k = it['w'].lower()
        if k in seen: continue
        seen.add(k); out.append(it)
    return out

data = {'rw': dedupe(rw), 'math': dedupe(math), 'conv': dedupe(conv)}
out = os.path.join(ROOT, 'app/public/vocab/data.json')
os.makedirs(os.path.dirname(out), exist_ok=True)
json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
print({k: len(v) for k, v in data.items()}, out)
from collections import Counter
print('pos', Counter(x['p'] for x in data['rw']))
print('conv cats', Counter(x['cat'] for x in data['conv']))
