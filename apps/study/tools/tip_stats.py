"""Pattern statistics for the Tip tab, from a question bank export (bank-rw-*.json).

Usage: python3 tools/tip_stats.py <bank.json>  → prints per-skill numbers (JSON) used to write src/data/tips.json.
Only aggregated numbers come out; no question text (the bank is College Board content and is never committed).
"""
import collections, json, re, sys

L = 'ABCD'
plain = lambda h: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', h or '')).strip()

NEG = r"\b(disagree|challeng|question|skeptic|reject|disput|contradict|doubt|critici|object|caution|overlook|fail|incomplete|overstat|underestimat|limitation|ignor|dismiss|wrong|mistaken|premature|insufficient|neglect)"
PARTIAL = r"\b(although|while|but|however|agree(s|d)? .* but|acknowledg|concede|partly|partially|some|may)\b"
AGREE = r"\b(agree|support|confirm|endorse|share|consistent|corroborat|build on|extend)"
EXTREME = r"\b(all|always|never|only|entirely|completely|prove[sd]?|definitive|every|none|must|solely|impossible|any)\b"
TRANS = {
    'contrast': r"^(however|nevertheless|nonetheless|still|by contrast|in contrast|on the other hand|instead|conversely|yet|even so|that said|regardless|rather)\b",
    'cause': r"^(therefore|thus|consequently|as a result|hence|accordingly|for this reason|so)\b",
    'example': r"^(for example|for instance|specifically|to illustrate|in particular)\b",
    'addition': r"^(moreover|furthermore|in addition|additionally|besides|likewise|similarly|also|indeed|in fact)\b",
    'sequence': r"^(then|next|finally|subsequently|afterward|later|meanwhile|first|second|third|eventually|previously|to begin|in the end|today|by then|ultimately)\b",
    'summary': r"^(in sum|in short|in conclusion|overall|to summarize|in other words|that is)\b",
}

def main(path):
    qs = json.load(open(path))['questions']
    by = collections.defaultdict(list)
    for q in qs:
        if q.get('type') == 'mcq' and len(q.get('choices') or []) == 4 and q.get('answer') in L:
            by[q['skill']].append(q)
    out = {}
    for sk, items in by.items():
        n = len(items)
        rank, letter, diff = collections.Counter(), collections.Counter(), collections.Counter()
        tone = {k: collections.Counter() for k in ('neg', 'partial', 'agree', 'extreme')}
        for q in items:
            cs = [plain(c) for c in q['choices']]
            i = L.index(q['answer'])
            order = sorted(range(4), key=lambda k: len(cs[k]))
            rank[order.index(i)] += 1; letter[q['answer']] += 1; diff[q.get('difficulty')] += 1
            for k, c in enumerate(cs):
                t = c.lower(); side = 'right' if k == i else 'wrong'
                for name, rx in (('neg', NEG), ('partial', PARTIAL), ('agree', AGREE), ('extreme', EXTREME)):
                    tone[name][side, bool(re.search(rx, t))] += 1
        pct = lambda c, tot: round(100 * c / tot) if tot else 0
        rec = {
            'n': n,
            'len_rank_pct': [pct(rank[k], n) for k in range(4)],           # answer is shortest … longest
            'letter_pct': {x: pct(letter[x], n) for x in L},
            'difficulty': dict(diff),
            'tone_pct': {name: {'right': pct(c['right', True], n), 'wrong': pct(c['wrong', True], 3 * n)} for name, c in tone.items()},
        }
        if sk == 'Transitions':
            rel = collections.Counter()
            for q in items:
                t = plain(q['choices'][L.index(q['answer'])]).lower().strip(' ,.;')
                rel[next((r for r, rx in TRANS.items() if re.search(rx, t)), 'other')] += 1
            rec['relation_pct'] = {r: pct(c, n) for r, c in rel.most_common()}
        if sk == 'Boundaries':
            pun = collections.Counter()
            for q in items:
                t = plain(q['choices'][L.index(q['answer'])])
                pun[''.join(ch for ch in t if ch in ';:,.—') or 'none'] += 1
            rec['punct_pct'] = {p: pct(c, n) for p, c in pun.most_common(8)}
        if sk == 'Rhetorical Synthesis':
            goal = collections.Counter(); longest = collections.Counter()
            for q in items:
                p = plain(q.get('prompt')).lower()
                g = next((w for w in ('compare', 'contrast', 'emphasize', 'introduce', 'explain', 'present', 'describe', 'make a generalization', 'specific example', 'similarity', 'difference') if w in p), 'other')
                goal[g] += 1
                cs = [plain(c) for c in q['choices']]
                longest[g, max(range(4), key=lambda k: len(cs[k])) == L.index(q['answer'])] += 1
            rec['goal_pct'] = {g: pct(c, n) for g, c in goal.most_common()}
            rec['goal_longest_right_pct'] = {g: pct(longest[g, True], c) for g, c in goal.items()}
        out[sk] = rec
    print(json.dumps(out, ensure_ascii=False, indent=1))

if __name__ == '__main__':
    main(sys.argv[1])
