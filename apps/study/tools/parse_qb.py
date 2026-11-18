#!/usr/bin/env python3
"""Parse a College Board SAT Suite Question Bank PDF export into WhyStudy JSON.

Usage: python3 -I parse_qb.py OUT.json IN1.pdf [IN2.pdf ...]
Merges into OUT.json if it already exists (by question id).
"""
import sys, os, re, json, html, base64, io, collections
from pdfminer.high_level import extract_pages
from pdfminer.converter import PDFLayoutAnalyzer
from pdfminer.layout import LTChar, LTRect, LTLine, LTCurve, LTImage, LTFigure
import pypdfium2 as pdfium

_orig = PDFLayoutAnalyzer.render_char
def _rc(self, matrix, font, fontsize, scaling, rise, cid, ncs, graphicstate):
    adv = _orig(self, matrix, font, fontsize, scaling, rise, cid, ncs, graphicstate)
    ch = self.cur_item._objs[-1]
    ch.fid = id(font); ch.org = matrix; ch.advw = adv / fontsize if fontsize else 0
    return adv
PDFLayoutAnalyzer.render_char = _rc

LABELS = {"Question", "Answer", "Rationale"}
PUNCT = set(" .,;:!?'\"()[]{}-–—’‘“”…/_0123456789%$&*•")
ULMAP = {}
COLS = ["assessment", "test", "domain", "skill", "difficulty"]

def walk(o, out):
    if isinstance(o, LTChar): out['chars'].append(o)
    elif isinstance(o, (LTRect, LTLine, LTCurve, LTImage)): out['gfx'].append(o)
    if hasattr(o, '__iter__') and not isinstance(o, LTChar):
        for x in o: walk(x, out)

def load_pages(path):
    pages = []
    for lt in extract_pages(path):
        d = {'chars': [], 'gfx': [], 'H': lt.height, 'W': lt.width}
        walk(lt, d)
        H = lt.height
        for c in d['chars']:
            c.btop = H - c.org[5]           # baseline from top
            c.top_ = H - c.y1; c.bot_ = H - c.y0
        for g in d['gfx']:
            g.top_ = H - g.y1; g.bot_ = H - g.y0
        pages.append(d)
    return pages

class Fake:
    """Synthetic character (space) cloned from a neighbour."""
    def __init__(self, t, like, x0=None, x1=None):
        self.t = t; self.fid = like.fid; self.btop = like.btop; self.top_ = like.top_; self.bot_ = like.bot_
        self.x0 = like.x0 if x0 is None else x0; self.x1 = like.x1 if x1 is None else x1
        self.org = getattr(like, 'org', None); self.advw = 0.25
    def get_text(self): return self.t

def make_lines(chars):
    chars = sorted(chars, key=lambda c: (round(c.btop, 0), c.x0))
    lines = []
    for c in sorted(chars, key=lambda c: c.btop):
        for ln in lines:
            if abs(ln['b'] - c.btop) < 2.0:
                ln['c'].append(c); break
        else:
            lines.append({'b': c.btop, 'c': [c]})
    for ln in lines:
        ln['c'].sort(key=lambda c: c.x0)
        fixed = []
        for c in ln['c']:
            if c.get_text() == '\xa0':
                c = Fake(' ', c)
            if fixed:
                pv = fixed[-1]
                if pv.get_text() != ' ' and c.get_text() != ' ' and c.x0 - pv.x1 > 0.95 and c.x0 - pv.x1 < 40:
                    fixed.append(Fake(' ', pv, x0=pv.x1, x1=c.x0))
            fixed.append(c)
        ln['c'] = fixed
        ln['text'] = ''.join(c.get_text() for c in ln['c'])
        ln['x0'] = ln['c'][0].x0; ln['x1'] = ln['c'][-1].x1
        ln['top'] = min(c.top_ for c in ln['c']); ln['bot'] = max(c.bot_ for c in ln['c'])
    lines.sort(key=lambda l: l['b'])
    return lines

def classify_fonts(pages):
    """Return fid -> 'r' | 'b' | 'i' using glyph advance widths."""
    widths = collections.defaultdict(dict); count = collections.Counter()
    label_fids = collections.Counter()
    for p in pages:
        for c in p['chars']:
            t = c.get_text()
            if t.isalpha():
                widths[c.fid][t] = round(c.advw, 3); count[c.fid] += 1
        for ln in make_lines(p['chars']):
            s = ln['text'].strip()
            if s in LABELS or s.startswith('Correct Answer:'):
                label_fids[ln['c'][0].fid] += 1
    def agree(a, b):
        ks = [k for k in a if k in b]
        if len(ks) < 3: return None
        return sum(abs(a[k] - b[k]) < 0.004 for k in ks) / len(ks)
    # merge fonts into faces
    faces = []
    for fid in sorted(count, key=lambda f: -count[f]):
        for face in faces:
            ag = agree(widths[fid], face['w'])
            if ag is not None and ag > 0.85:
                face['fids'].add(fid); face['w'].update(widths[fid]); face['n'] += count[fid]; break
        else:
            faces.append({'fids': {fid}, 'w': dict(widths[fid]), 'n': count[fid]})
    style = {}
    if not faces: return style
    regular = max(faces, key=lambda f: f['n'])
    bold_fid = label_fids.most_common(1)[0][0] if label_fids else None
    for face in faces:
        if face is regular: s = 'r'
        elif bold_fid in face['fids']: s = 'b'
        else:
            # a face with too few letters to compare: decide by single-letter mismatch vs regular
            s = 'i'
            ag = agree(face['w'], regular['w'])
            if ag is None:
                ks = [k for k in face['w'] if k in regular['w']]
                if ks and all(abs(face['w'][k] - regular['w'][k]) < 0.004 for k in ks): s = 'r'
        for fid in face['fids']: style[fid] = s
    return style

CANON = {}
for _d, _ss in [('Craft and Structure', ['Words in Context', 'Text Structure and Purpose', 'Cross-Text Connections']),
                ('Information and Ideas', ['Central Ideas and Details', 'Command of Evidence', 'Inferences']),
                ('Standard English Conventions', ['Boundaries', 'Form, Structure, and Sense']),
                ('Expression of Ideas', ['Transitions', 'Rhetorical Synthesis'])]:
    CANON[_d.lower()] = _d
    for _s in _ss: CANON[_s.lower()] = _s

def canon(v): return CANON.get(v.strip().lower(), v.strip())

def esc(s):
    # the Question Bank PDFs omit the Hawaiian okina glyph (renders as a box); restore it
    return html.escape(s.replace('(cid:0)', '\u02bb'), quote=False)

def line_html(ln, style, ulmap):
    underl = ulmap.get(ln.get('pg'), [])
    out = []; cur = None; buf = ''
    cs = ln['c']
    sty = [style.get(c.fid, 'r') for c in cs]
    for k, c in enumerate(cs):   # accented/special letters: follow the neighbouring ASCII letter
        t = c.get_text()
        if ord(t[0]) > 127 and t.isalpha():
            for kk in (k - 1, k + 1, k - 2, k + 2):
                if 0 <= kk < len(cs) and cs[kk].get_text().isascii() and cs[kk].get_text().isalpha():
                    sty[k] = sty[kk]; break
    for k, c in enumerate(cs):
        t = c.get_text()
        st = sty[k]
        if t in PUNCT and cur is not None and t != '_': st = cur[0] if cur[0] != 'b' or t == ' ' else st
        if t in PUNCT and cur is None: st = 'r'
        u = any(x0 - 0.5 <= (c.x0 + c.x1) / 2 <= x1 + 0.5 and 0 <= y - c.btop <= 4 for (x0, x1, y) in underl)
        key = (st, u)
        if key != cur:
            if buf: out.append((cur, buf))
            cur, buf = key, ''
        buf += t
    if buf: out.append((cur, buf))
    res = ''
    for (st, u), s in out:
        h = esc(s)
        if st == 'i': h = f'<em>{h}</em>'
        elif st == 'b': h = f'<strong>{h}</strong>'
        if u: h = f'<u>{h}</u>'
        res += h
    res = re.sub(r'</em>(\s*)<em>', r'\1', res)
    res = re.sub(r'</u>(\s*)<u>', r'\1', res)
    return res

def join_lines(lines, style, underl, W):
    """lines: list of line dicts belonging to one block -> list of paragraph HTML strings."""
    return [h for h, _ in join_lines2(lines, style, underl, W)]

def join_lines2(lines, style, underl, W, quotes=False):
    """-> list of (paragraph HTML, indented?) — indented = block-quote paragraph (set in from the left margin)."""
    paras = []; cur = []
    prev = None
    base = 18.0  # left margin of the body text in the QB PDF export
    def verse_like(c):  # most lines short -> poem; keep it in one paragraph
        return len(c) > 2 and sum(1 for l in c[:-1] if l['x1'] < W * 0.62) >= (len(c) - 1) * 0.6
    for ln in lines:
        txt = ln['text'].strip()
        if not txt: continue
        newpara = prev is None or (ln['b'] - prev['b'] > 21 and ln.get('pg') == prev.get('pg')) or txt.startswith('•') or ln.get('bullet')
        if prev is not None and ln.get('pg') != prev.get('pg'):
            newpara = prev['x1'] < W - 80  # previous line ended short -> paragraph ended
        # a block quote starts/ends where the left margin changes after a short last line
        if quotes and prev is not None and not newpara and prev['x1'] < W * 0.62 and not verse_like(cur):
            ind = lambda l: 5 < l['x0'] - base <= 20   # ~9pt indent of a block quote
            flat = lambda l: l['x0'] - base <= 5
            if (ind(ln) and flat(prev)) or (flat(ln) and ind(prev)): newpara = True
        if newpara and cur: paras.append(cur); cur = []
        cur.append(ln); prev = ln
    if cur: paras.append(cur)
    out = []
    for p in paras:
        short = sum(1 for l in p[:-1] if l['x1'] < W * 0.62)
        verse = len(p) > 2 and short >= (len(p) - 1) * 0.6
        hs = [line_html(l, style, underl).strip() for l in p]
        if verse: s = '<br>'.join(hs)
        else:
            s = ''
            for h in hs:
                if not s: s = h
                elif re.search(r'[—\-/]$', re.sub(r'<[^>]+>', '', s)): s += h
                else: s += ' ' + h
        s = re.sub(r'  +', ' ', s)
        if p[0].get('bullet'): s = '• ' + s
        out.append((s, quotes and 5 < p[0]['x0'] - base <= 20 and not s.startswith('•')))
    return out

def find_figures(page, qsec_top, qsec_bot, style):
    """Return list of (top,bottom,x0,x1) figure bands within question section."""
    gs = [g for g in page['gfx'] if g.top_ >= qsec_top - 2 and g.bot_ <= qsec_bot + 2 and not is_bullet(g)]
    # drop thin underline-like rects (handled as underline) : horizontal width small height
    gs2 = [g for g in gs if not (g.bot_ - g.top_ < 1.6 and isinstance(g, (LTRect, LTLine)) and not isinstance(g, LTImage) and is_under_text(g, page))]
    if not gs2: return []
    gs2.sort(key=lambda g: g.top_)
    bands = []
    for g in gs2:
        if bands and g.top_ <= bands[-1][1] + 25:
            b = bands[-1]; bands[-1] = [b[0], max(b[1], g.bot_), min(b[2], g.x0), max(b[3], g.x1)]
        else: bands.append([g.top_, g.bot_, g.x0, g.x1])
    # extend bands with non-body-font chars (chart labels) and chars inside
    for b in bands:
        changed = True
        while changed:
            changed = False
            for c in page['chars']:
                inside = b[0] - 30 <= c.top_ and c.bot_ <= b[1] + 40
                nonbody = getattr(c, 'fontname', 'unknown') != 'unknown'
                if inside and nonbody and (c.top_ < b[0] or c.bot_ > b[1] or c.x0 < b[2] or c.x1 > b[3]):
                    b[0] = min(b[0], c.top_); b[1] = max(b[1], c.bot_); b[2] = min(b[2], c.x0); b[3] = max(b[3], c.x1); changed = True
    bands.sort(key=lambda b: b[0])
    merged = []
    for b in bands:
        if merged and b[0] <= merged[-1][1] + 60:
            m = merged[-1]; merged[-1] = [m[0], max(m[1], b[1]), min(m[2], b[2]), max(m[3], b[3])]
        else: merged.append(b)
    return merged

def is_bullet(g):
    return isinstance(g, LTCurve) and (g.x1 - g.x0) < 7 and (g.bot_ - g.top_) < 7

def mark_bullets(page, lines):
    for g in page['gfx']:
        if not is_bullet(g): continue
        cy = (g.top_ + g.bot_) / 2
        best = None
        for ln in lines:
            if ln['x0'] >= g.x1 - 1 and abs((ln['top'] + ln['bot']) / 2 - cy) < 8 and ln['x0'] - g.x1 < 30:
                if best is None or abs((ln['top'] + ln['bot']) / 2 - cy) < abs((best['top'] + best['bot']) / 2 - cy): best = ln
        if best is not None: best['bullet'] = True

def is_under_text(g, page):
    y = g.top_
    for c in page['chars']:
        if c.x0 >= g.x0 - 1 and c.x1 <= g.x1 + 1 and 0 <= y - c.btop <= 4: return True
    return False

def underlines(page):
    res = []
    for g in page['gfx']:
        if isinstance(g, (LTRect, LTLine)) and g.bot_ - g.top_ < 1.6 and g.x1 - g.x0 > 3 and is_under_text(g, page):
            res.append((g.x0, g.x1, g.top_))
    return res

def render_band(pdfdoc, pi, band, H, W):
    page = pdfdoc[pi]
    scale = 3
    img = page.render(scale=scale).to_pil()
    pad = 6
    x0 = max(0, band[2] - pad); x1 = min(W, band[3] + pad)
    t = max(0, band[0] - 1.5); b = min(H, band[1] + pad)
    crop = img.crop((int(x0 * scale), int(t * scale), int(x1 * scale), int(b * scale)))
    buf = io.BytesIO(); crop.save(buf, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode(), round((x1 - x0)), round(b - t)

def parse(path):
    ULMAP.clear()
    pages = load_pages(path)
    style = classify_fonts(pages)
    pdfdoc = pdfium.PdfDocument(path)
    questions = []; q = None; sec = None
    for pi, p in enumerate(pages):
        W, H = p['W'], p['H']
        lines = make_lines(p['chars'])
        for ln in lines: ln['pg'] = pi
        mark_bullets(p, lines)
        ul = underlines(p)
        ULMAP[pi] = ul
        # question section bounds on this page for figures
        i = 0
        while i < len(lines):
            ln = lines[i]; s = ln['text'].strip()
            m = re.match(r'Question ID:\s*([0-9a-f]+)', s)
            if m:
                q = {'id': m.group(1), 'src': os.path.basename(path), 'qLines': [], 'aLines': [], 'rLines': [], 'figs': [], 'ul': {}}
                questions.append(q); sec = 'hdr'
                # header table: collect lines until 'Question' label
                j = i + 1; hdr = []
                while j < len(lines) and lines[j]['text'].strip() != 'Question': hdr.append(lines[j]); j += 1
                head = next((h for h in hdr if 'Assessment' in h['text']), None)
                colx = []
                if head:
                    for name in ['Assessment', 'Test', 'Domain', 'Skill', 'Difficulty']:
                        k = head['text'].find(name); colx.append(head['c'][k].x0 - 3)
                vals = ['' for _ in COLS]
                for h in hdr:
                    if h is head: continue
                    for c in h['c']:
                        k = max(idx for idx, x in enumerate(colx) if c.x0 >= x) if colx and c.x0 >= colx[0] else 0
                        vals[k] += c.get_text()
                    vals = [v + ' ' for v in vals]
                for k, v in zip(COLS, vals): q[k] = re.sub(r'\s+', ' ', v).strip()
                i = j; continue
            if q is None: i += 1; continue
            if s == 'Question' and sec == 'hdr': sec = 'q'; q['qTop'] = (pi, ln['bot']); i += 1; continue
            if s == 'Answer' and sec == 'q': sec = 'a'; q['qBot'] = (pi, ln['top']); i += 1; continue
            m = re.match(r'Correct Answer:\s*(.+)', s)
            if m and sec in ('a', 'q'): sec = 'ca'; q['answer'] = m.group(1).strip(); i += 1; continue
            if s == 'Rationale' and sec == 'ca': sec = 'r'; i += 1; continue
            key = {'q': 'qLines', 'a': 'aLines', 'r': 'rLines'}.get(sec)
            if key: q[key].append(ln)
            i += 1
        # figures for questions whose question section is on this page
        for qq in questions:
            if 'qTop' not in qq: continue
            tp, tt = qq['qTop']; bp, bt = qq.get('qBot', (pi, H))
            if tp <= pi <= bp:
                top = tt if tp == pi else 0
                bot = bt if bp == pi else H
                if qq.get('_figdone', set()) and pi in qq['_figdone']: continue
                qq.setdefault('_figdone', set()).add(pi)
                for band in find_figures(p, top, bot, style):
                    data, w, h = render_band(pdfdoc, pi, band, H, W)
                    qq['figs'].append({'pg': pi, 'top': band[0], 'bot': band[1], 'x0': band[2], 'x1': band[3], 'src': data, 'w': w, 'h': h})
    out = []
    for q in questions:
        def inband(ln):
            return any(f['pg'] == ln['pg'] and f['top'] - 1 <= ln['top'] and ln['bot'] <= f['bot'] + 1 and f['x0'] - 2 <= ln['x0'] for f in q['figs'])
        # split line chars that are inside figure bands
        qlines = []
        for ln in q['qLines']:
            cs = [c for c in ln['c'] if not any(f['pg'] == ln['pg'] and f['top'] - 1 <= c.top_ and c.bot_ <= f['bot'] + 1 and f['x0'] - 1 <= c.x0 and c.x1 <= f['x1'] + 1 for f in q['figs'])]
            if not cs or not ''.join(c.get_text() for c in cs).strip(): continue
            if len(cs) != len(ln['c']):
                ln = dict(ln, c=cs, text=''.join(c.get_text() for c in cs), x0=cs[0].x0, x1=cs[-1].x1)
            qlines.append(ln)
        ulall = ULMAP
        def ul_for(lines):
            return ulall
        # passage blocks interleaved with figures by vertical order
        items = []
        for ln in qlines: items.append(('l', (ln['pg'], ln['b']), ln))
        for f in q['figs']: items.append(('f', (f['pg'], f['top']), f))
        items.sort(key=lambda x: x[1])
        blocks = []; buf = []
        for kind, _, obj in items:
            if kind == 'f':
                if buf: blocks.append(('p', buf)); buf = []
                blocks.append(('f', obj))
            else: buf.append(obj)
        if buf: blocks.append(('p', buf))
        W = 612
        parts = []
        for kind, obj in blocks:
            if kind == 'f': parts.append({'type': 'img', 'src': obj['src'], 'w': obj['w'], 'h': obj['h']})
            else:
                for para, ind in join_lines2(obj, style, ulall, W, quotes=True):
                    parts.append({'type': 'p', 'html': para, 'quote': True} if ind else {'type': 'p', 'html': para})
        # prompt = last paragraph
        prompt = ''
        for k in range(len(parts) - 1, -1, -1):
            if parts[k]['type'] == 'p': prompt = parts.pop(k)['html']; break
        # choices
        choices = []
        for ln in q['aLines']:
            t = ln['text'].strip()
            m = re.match(r'^([A-D])\.\s', t)
            if m and ln['x0'] < 30: choices.append([ln])
            elif choices: choices[-1].append(ln)
        ch_html = []
        for grp in choices:
            h = ' '.join(join_lines(grp, style, ulall, W))
            h = re.sub(r'^\s*[A-D]\.\s*', '', h)
            ch_html.append(h)
        rat = join_lines(q['rLines'], style, ulall, W)
        item = {k: q.get(k, '') for k in ['id', 'test', 'domain', 'skill', 'difficulty', 'answer']}
        item['domain'] = canon(item['domain']); item['skill'] = canon(item['skill'])
        item['section'] = 'RW' if 'Reading' in item['test'] else 'MATH'
        item['passage'] = parts
        item['prompt'] = prompt
        item['choices'] = ch_html
        item['type'] = 'mcq' if len(ch_html) >= 2 else 'spr'
        item['rationale'] = rat
        item['source'] = q['src']
        out.append(item)
    return out

def main():
    outp = sys.argv[1]
    bank = {}
    if os.path.exists(outp):
        for it in json.load(open(outp))['questions']: bank[it['id']] = it
    for f in sys.argv[2:]:
        qs = parse(f)
        ok = [it for it in qs if it['type'] == 'spr' or (len(it['choices']) == 4 and it['answer'] in list('ABCD'))]
        for it in qs:
            if it not in ok: print(f"  SKIPPED {it['id']} ({it['skill']}): {len(it['choices'])} choices, answer={it['answer']!r} (source PDF malformed)", file=sys.stderr)
        for it in ok: bank[it['id']] = it
        print(f'{os.path.basename(f)}: {len(ok)} questions', file=sys.stderr)
    data = {'version': 1, 'questions': list(bank.values())}
    json.dump(data, open(outp, 'w'), ensure_ascii=False)
    c = collections.Counter((q['domain'], q['skill'], q['difficulty']) for q in data['questions'])
    for k, v in sorted(c.items()): print(v, *k, file=sys.stderr)
    bad = [q['id'] for q in data['questions'] if q['type'] == 'mcq' and (len(q['choices']) != 4 or q['answer'] not in 'ABCD')]
    if bad: print('CHECK:', bad, file=sys.stderr)

if __name__ == '__main__': main()
