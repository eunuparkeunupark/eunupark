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

if __name__ == '__main__' and len(sys.argv) == 2:
    main(sys.argv[1])


# ---------- examples for the Tip tab: question ids + what to highlight (no question text) ----------
MODAL_REL = r"\b(would|could|should|will|might|may|must|has been|have been|had been|being|which|that|who|whom|whose|where|having)\b"
CRITIQUE = NEG
HEDGE = r"\b(may|might|some|likely|suggests?|possibly|perhaps|partly|partially|can)\b"

def _words(rx, text):
    return sorted({m.group(0) for m in re.finditer(rx, text, re.I)})

def _rel(t):
    t = t.lower().strip(' ,.;')
    return next((r for r, rx in TRANS.items() if re.search(rx, t)), None)

def rule_hits(rule, q):
    """[(choice index, words, tag)] when question q shows the pattern, else None."""
    cs = [plain(c) for c in q['choices']]; i = L.index(q['answer'])
    lens = [len(c) for c in cs]; wrong = [k for k in range(4) if k != i]
    if rule == 'shortest_answer_modal':
        if lens[i] != min(lens): return None
        marks = [(k, _words(MODAL_REL, cs[k]), '조동사·관계사') for k in wrong if _words(MODAL_REL, cs[k])]
        return [(i, [], '가장 짧은 정답')] + marks if marks else None
    if rule == 'shortest_answer':
        return [(i, [], '가장 짧은 정답')] if lens[i] == min(lens) else None
    if rule == 'longest_answer':
        return [(i, [], '가장 긴 정답')] if lens[i] == max(lens) else None
    if rule == 'shortest_is_wrong':
        k = min(range(4), key=lambda x: lens[x])
        return [(k, [], '가장 짧은 보기 = 오답'), (i, [], '정답')] if k != i else None
    if rule == 'answer_critique':
        w = _words(CRITIQUE + r"\w*", cs[i])
        return [(i, w, '반박·한계 지적')] if w else None
    if rule == 'answer_hedge':
        w = _words(HEDGE, cs[i])
        return [(i, w, '조심스러운 표현')] if w else None
    if rule == 'wrong_extreme':
        marks = [(k, _words(EXTREME, cs[k]), '극단 표현') for k in wrong if _words(EXTREME, cs[k])]
        return marks + [(i, [], '정답')] if marks and not _words(EXTREME, cs[i]) else None
    if rule == 'comma_splice':
        if not re.search(r'[;.]', cs[i]): return None
        marks = [(k, [','], '쉼표 하나로 연결') for k in wrong if ',' in cs[k] and not re.search(r'[;.:—]', cs[k]) and not re.search(r'\b(and|but|or|so|yet|for|nor)\b', cs[k])]
        return [(i, [p for p in ';.' if p in cs[i]], '정답')] + marks if marks else None
    if rule == 'colon':
        return [(i, [':'], '콜론 = 앞 문장 설명')] if ':' in cs[i] else None
    if rule == 'no_punct':
        if re.search(r'[;:,.—]', cs[i]): return None
        return [(i, [], '부호 없음이 정답')] + [(k, [p for p in ';:,.—' if p in cs[k]], '불필요한 부호') for k in wrong if re.search(r'[;:,.—]', cs[k])]
    if rule == 'contrast':
        return [(i, [cs[i].strip(' ,.;')], '대조')] if _rel(cs[i]) == 'contrast' else None
    if rule == 'same_relation_pair':
        rel = collections.defaultdict(list)
        for k in wrong:
            r = _rel(cs[k])
            if r: rel[r].append(k)
        pair = next((v for v in rel.values() if len(v) >= 2), None)
        return [(k, [cs[k].strip(' ,.;')], '같은 관계 두 개 = 둘 다 오답') for k in pair] + [(i, [], '정답')] if pair else None
    if rule == 'goal_compare':
        p = plain(q.get('prompt')).lower()
        return [(i, [], '두 대상을 모두 언급')] if ('compar' in p or 'contrast' in p or 'similar' in p or 'differ' in p) else None
    return None

RULES = {  # (skill, tip index in src/data/tips.json) → rule
    ('Cross-Text Connections', 0): 'answer_critique', ('Cross-Text Connections', 2): 'wrong_extreme',
    ('Central Ideas and Details', 1): 'answer_hedge',
    ('Command of Evidence', 2): 'shortest_is_wrong',
    ('Inferences', 1): 'wrong_extreme', ('Inferences', 2): 'answer_hedge',
    ('Boundaries', 0): 'comma_splice', ('Boundaries', 1): 'colon', ('Boundaries', 2): 'no_punct',
    ('Form, Structure, and Sense', 1): 'shortest_answer_modal',
    ('Transitions', 0): 'contrast', ('Transitions', 1): 'same_relation_pair', ('Transitions', 2): 'shortest_answer',
    ('Rhetorical Synthesis', 1): 'goal_compare', ('Rhetorical Synthesis', 2): 'longest_answer',
}

def add_examples(bank_path, tips_path, per=6):
    qs = [q for q in json.load(open(bank_path))['questions'] if q.get('type') == 'mcq' and len(q.get('choices') or []) == 4 and q.get('answer') in L]
    tips = json.load(open(tips_path))
    for (skill, idx), rule in RULES.items():
        tip = tips['RW'][skill][idx]
        hits = {d: [] for d in ('Easy', 'Medium', 'Hard')}
        for q in sorted((q for q in qs if q['skill'] == skill), key=lambda q: q['id']):
            h = rule_hits(rule, q)
            if h: hits.setdefault(q.get('difficulty'), []).append((q['id'], h))
        ex = []
        while len(ex) < per and any(hits.values()):           # round-robin over difficulty
            for d in ('Easy', 'Medium', 'Hard'):
                if hits.get(d) and len(ex) < per: ex.append(hits[d].pop(0))
        tip['rule'] = rule
        tip['examples'] = [{'id': i, 'marks': [{'c': c, 'words': w, 'tag': t} for c, w, t in h]} for i, h in ex]
        print(f'{skill} #{idx} {rule}: {len(ex)}', file=sys.stderr)
    json.dump(tips, open(tips_path, 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__' and len(sys.argv) > 3 and sys.argv[2] == '--examples':
    add_examples(sys.argv[1], sys.argv[3])
