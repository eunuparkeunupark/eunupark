#!/usr/bin/env python3
"""Sanity-check a parsed bank against its source PDFs.
Usage: python3 -I tools/validate_bank.py bank.json PDF_DIR_OR_FILES...
"""
import sys, os, re, json, glob, collections, subprocess, tempfile

def norm(t):
    return re.sub(r'[^a-z0-9]', '', re.sub(r'<[^>]+>', '', t).lower().replace('&amp;', '&'))

def main():
    bank = json.load(open(sys.argv[1]))['questions']
    pdfs = []
    for a in sys.argv[2:]: pdfs += sorted(glob.glob(os.path.join(a, '*.pdf'))) if os.path.isdir(a) else [a]
    tmp = tempfile.mkdtemp(); raw = {}
    for f in pdfs:
        out = os.path.join(tmp, os.path.basename(f) + '.txt')
        subprocess.run(['pdftotext', f, out], check=True)
        raw[os.path.basename(f)] = (norm(open(out).read()), open(out).read().count('Question ID:'))
    problems = []; ids = collections.Counter(q['id'] for q in bank)
    for i, c in ids.items():
        if c > 1: problems.append(('DUP', i))
    per_src = collections.Counter(q['source'] for q in bank)
    for s, (_, n) in raw.items():
        if per_src.get(s, 0) != n: problems.append(('COUNT', s, f'parsed {per_src.get(s, 0)} vs pdf {n}'))
    for q in bank:
        if q.get('type') != 'mcq' or len(q['choices']) != 4 or q['answer'] not in 'ABCD' or not q['prompt'].strip() or not q['rationale']:
            problems.append(('STRUCT', q['id'])); continue
        if any('<u>' in c for c in q['choices']) and False: pass
        if '(cid:' in json.dumps(q, ensure_ascii=False): problems.append(('BROKEN_GLYPH', q['id']))
        if '<u>' in q['prompt']: problems.append(('PROMPT_UNDERLINE', q['id']))
        if q['source'] not in raw: continue
        src = raw[q['source']][0]
        i = src.find('questionid' + q['id']); j = src.find('questionid', i + 10)
        if i < 0: problems.append(('NOTFOUND', q['id'])); continue
        b = src[i:(len(src) if j < 0 else j)]
        hdr = norm('Question ID ' + q['id'] + ' Assessment Test Domain Skill Difficulty SAT ' + q['test'] + q['domain'] + q['skill'] + q['difficulty'] + ' Question Answer Correct Answer ' + q['answer'] + ' Rationale')
        parts = [p.get('html', '') for p in q['passage']] + [q['prompt']] + ['ABCD'[k] + c for k, c in enumerate(q['choices'])] + q['rationale']
        mine = collections.Counter(norm(''.join(parts)) + hdr); pdf = collections.Counter(b)
        extra = sum((mine - pdf).values()); lost = sum((pdf - mine).values())
        hasimg = any(p['type'] == 'img' for p in q['passage'])
        if extra > 3 or (lost > 3 and not hasimg): problems.append(('TEXTDIFF', q['id'], f'extra={extra} lost={lost}'))
    print(f'{len(bank)} questions, {len(problems)} problems')
    for p in problems[:40]: print(' ', *p)
    c = collections.Counter((q['domain'], q['skill'], q['difficulty']) for q in bank)
    print('\nDomain / Skill / Difficulty counts')
    for k, v in sorted(c.items()): print(f'  {v:4d}  {k[0]} | {k[1]} | {k[2]}')
    return 1 if problems else 0

if __name__ == '__main__': sys.exit(main())
