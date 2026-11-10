#!/usr/bin/env python3
"""Parse College Board Question Bank *Math* PDF exports into WhyStudy JSON.

Math is mostly vector-drawn equations (not in the PDF text layer), so every block
(question, each choice, rationale) is rendered from the PDF as a trimmed image.

Usage: python3 -I tools/parse_math.py OUT.json IN1.pdf [IN2.pdf ...]
Merges into OUT.json if it exists (by question id).
"""
import sys, os, re, io, json, base64, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parse_qb as P
import pypdfium2 as pdfium
from PIL import Image, ImageChops

SCALE = 2.0          # render scale (px per pt)
DISPLAY = 1.3        # CSS px per pt when shown in the app
Q_W = 560            # not used for layout; kept for reference

def trim(img, pad=4):
    g = img.convert('L')
    bbox = ImageChops.invert(g).point(lambda v: 255 if v > 40 else 0).getbbox()
    if not bbox: return None
    x0, y0, x1, y1 = bbox
    return img.crop((max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad)))

def enc(img, q=82):
    g = img.convert('L')
    buf = io.BytesIO(); g.save(buf, 'WEBP', quality=q, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()

def img_part(img, shrink=1.0, q=82):
    """shrink<1 downsamples the stored pixels (smaller file); display size stays the same."""
    w, h = round(img.width / SCALE * DISPLAY), round(img.height / SCALE * DISPLAY)
    if shrink != 1.0: img = img.resize((max(1, round(img.width * shrink)), max(1, round(img.height * shrink))), Image.LANCZOS)
    return {'type': 'img', 'src': enc(img, q), 'w': w, 'h': h}

def stack(imgs):
    imgs = [i for i in imgs if i is not None]
    if not imgs: return None
    if len(imgs) == 1: return imgs[0]
    W = max(i.width for i in imgs); H = sum(i.height for i in imgs) + 6 * (len(imgs) - 1)
    out = Image.new('RGB', (W, H), 'white'); y = 0
    for i in imgs: out.paste(i, (0, y)); y += i.height + 6
    return out

SPR_ACCEPT = re.compile(r'^[\-−–]?\s*[\d.,/]+$')

def natural(path):
    """Order chunks by the trailing number in the file name (e.g. ...-math_compressed-10.pdf)."""
    m = re.search(r'(\d+)\.pdf$', os.path.basename(path), re.I)
    return (int(m.group(1)) if m else 0, os.path.basename(path))

def parse_files(paths):
    """Parse several consecutive PDF chunks as ONE document, so a question split across two files is whole again."""
    pages = []; where = []; docs = {}
    for path in paths:
        pg = P.load_pages(path); docs[path] = pdfium.PdfDocument(path)
        for k, p in enumerate(pg): pages.append(p); where.append((path, k))
    rendered = {}
    def page_img(pi):
        if pi not in rendered:
            path, k = where[pi]
            rendered[pi] = docs[path][k].render(scale=SCALE).to_pil().convert('RGB')
        return rendered[pi]
    darks = {}
    def darkrows(pi):
        if pi not in darks:
            import numpy as np
            darks[pi] = (np.array(page_img(pi).convert('L')) < 160).any(axis=1)
        return darks[pi]
    def crop(pi, top, bot, x0=0, x1=None):
        im = page_img(pi); W = pages[pi]['W']
        x1 = W if x1 is None else x1
        top = max(0, top); bot = min(pages[pi]['H'], bot)
        if bot - top < 2: return None
        return trim(im.crop((int(x0 * SCALE), int(top * SCALE), int(x1 * SCALE), int(bot * SCALE))))

    # flatten lines with page index
    seq = []
    for pi, p in enumerate(pages):
        for ln in P.make_lines(p['chars']):
            ln['pg'] = pi; seq.append(ln)
    # find question starts
    starts = [k for k, ln in enumerate(seq) if re.match(r'Question ID:\s*[0-9a-f]+', ln['text'].strip())]
    out = []
    path_of = lambda ln: where[ln['pg']][0]
    for si, k0 in enumerate(starts):
        k1 = starts[si + 1] if si + 1 < len(starts) else len(seq)
        lines = seq[k0:k1]
        qid = re.match(r'Question ID:\s*([0-9a-f]+)', lines[0]['text'].strip()).group(1)
        # header table
        j = 1; hdr = []
        while j < len(lines) and lines[j]['text'].strip() != 'Question': hdr.append(lines[j]); j += 1
        head = next((h for h in hdr if 'Assessment' in h['text']), None)
        meta = {c: '' for c in P.COLS}
        if head:
            colx = [head['c'][head['text'].find(n)].x0 - 3 for n in ['Assessment', 'Test', 'Domain', 'Skill', 'Difficulty']]
            vals = ['' for _ in P.COLS]
            for h in hdr:
                if h is head: continue
                for c in h['c']:
                    kk = max(i for i, x in enumerate(colx) if c.x0 >= x) if c.x0 >= colx[0] else 0
                    vals[kk] += c.get_text()
                vals = [v + ' ' for v in vals]
            meta = {c: re.sub(r'\s+', ' ', v).strip() for c, v in zip(P.COLS, vals)}
        # label lines
        idx = {}
        for n, ln in enumerate(lines):
            t = ln['text'].strip()
            if t == 'Question' and 'q' not in idx: idx['q'] = n
            elif t == 'Answer' and 'a' not in idx and 'q' in idx: idx['a'] = n
            elif t.startswith('Correct Answer:') and 'ca' not in idx: idx['ca'] = n
            elif t == 'Rationale' and 'r' not in idx and 'q' in idx: idx['r'] = n
        recovered = False
        if 'q' in idx and 'ca' not in idx and 'r' in idx and 'a' not in idx:
            # source PDF lacks the "Correct Answer:" line; the rationale states it in plain text
            rt = ' '.join(l['text'].strip() for l in lines[idx['r'] + 1:])
            acc = []
            m = re.search(r'Note that (.+?) (?:are|is) (?:examples? of ways? to enter|an example of a way to enter) a correct answer', rt)
            if m: acc = [a.strip() for a in re.split(r',\s*|\s+and\s+|\s+or\s+', m.group(1)) if re.fullmatch(r'[\-−]?[\d.,/]+', a.strip())]
            if not acc:
                m = re.search(r'The correct answer is ([\-−]?[\d.,/]+?)\.?(?:\s|$)', rt)
                if m: acc = [m.group(1).rstrip('.,')]
            if acc:
                answer_txt = ', '.join(a.replace('−', '-') for a in acc); recovered = True
                idx['ca'] = idx['r']
        if 'q' in idx and 'ca' not in idx and 'r' in idx and 'a' in idx:
            rt = ' '.join(l['text'].strip() for l in lines[idx['r'] + 1:])
            m = re.search(r'Choice ([A-D]) is (?:the )?correct', rt)
            if m: answer_txt = m.group(1); recovered = True; idx['ca'] = idx['r']
        if not recovered and not all(x in idx for x in ('q', 'ca')):
            print('  SKIPPED', qid, 'missing sections', idx, file=sys.stderr); continue
        if not recovered:
            ca_line = lines[idx['ca']]
            answer_txt = ca_line['text'].strip()[len('Correct Answer:'):].strip()
        def gap_above(pi, label_b):
            """y (pt) of a clean cut just above a label line: center of the blank band closest above its glyphs."""
            dark = darkrows(pi)
            lo, hi = int((label_b - 24) * 2), int((label_b - 6) * 2)
            best = None; run = None
            for r in range(max(0, lo), min(len(dark), hi) + 1):
                if r < len(dark) and not dark[r]:
                    run = [r, r] if run is None else [run[0], r]
                else:
                    if run and run[1] - run[0] >= 3: best = run
                    run = None
            if run and run[1] - run[0] >= 3: best = run
            return ((best[0] + best[1]) / 2 / 2) if best else label_b - 10

        def darkx(pi):
            if ('x', pi) not in darks:
                import numpy as np
                darks[('x', pi)] = (np.array(page_img(pi).convert('L'))[:, int(32 * SCALE):] < 160).any(axis=1)
            return darks[('x', pi)]

        def choice_blocks(la, lb):
            """Graph choices: the A./B./… labels sit above OR below their graph, so pair the 4 content blocks with A–D in order."""
            out = []
            for pi in range(la['pg'], lb['pg'] + 1):
                dark = darkrows(pi)
                top = (la['b'] + 2.5) if pi == la['pg'] else 24
                bot = (lb['b'] - 8) if pi == lb['pg'] else pages[pi]['H'] - 20
                runs = []; cur = None; gap = 0
                for r in range(int(top * 2), min(len(dark), int(bot * 2))):
                    # ignore the label column (x < 32pt)
                    if darkx(pi)[r]:
                        if cur is None: cur = [r, r]
                        else: cur[1] = r
                        gap = 0
                    elif cur is not None:
                        gap += 1
                        if gap > 9 * 2: runs.append(cur); cur = None
                if cur is not None: runs.append(cur)
                for a, b in runs:
                    if b - a < 12: continue          # stray specks
                    out.append(crop(pi, a / 2 - 2, b / 2 + 3, 32))
            return out

        def cut(la, lb, x0=0):
            """crop between label line la (below its text) and label line lb (above its text), across pages"""
            parts = []
            for pi in range(la['pg'], (lb['pg'] if lb else la['pg']) + 1):
                top = la['b'] + 2.5 if pi == la['pg'] else 24
                bot = gap_above(pi, lb['b']) if (lb and pi == lb['pg']) else pages[pi]['H'] - 20
                parts.append(crop(pi, top, bot, x0))
            return stack(parts)

        has_choices = 'a' in idx
        qimg = cut(lines[idx['q']], lines[idx['a'] if has_choices else idx['ca']])
        choices = []
        if has_choices:
            labels = [(n, lines[n]) for n in range(idx['a'] + 1, idx['ca']) if re.match(r'^[A-D]\.', lines[n]['text'].strip()) and lines[n]['x0'] < 30]
            for li, (n, ln) in enumerate(labels):
                nl = labels[li + 1][1] if li + 1 < len(labels) else lines[idx['ca']]
                dot = next((c for c in ln['c'] if c.get_text() == '.'), None)   # label is just "A."
                x0 = dot.x1 + 3.2 if dot is not None else ln['x0'] + 15
                top_la = lines[idx['a']] if li == 0 else labels[li][1]
                if li == 0:
                    choices.append(cut(top_la, nl, x0))
                else:
                    # start where the previous cut ended: just above this label
                    parts = []
                    for pi in range(ln['pg'], nl['pg'] + 1):
                        top = gap_above(pi, ln['b']) if pi == ln['pg'] else 24
                        bot = gap_above(pi, nl['b']) if pi == nl['pg'] else pages[pi]['H'] - 20
                        parts.append(crop(pi, top, bot, x0))
                    choices.append(stack(parts))
        if has_choices and (len(choices) != 4 or any(c is None for c in choices)):
            blocks = choice_blocks(lines[idx['a']], lines[idx['ca']])
            if len(blocks) == 4: choices = blocks
        rimg = None
        if 'r' in idx:
            ra = lines[idx['r']]; parts = []
            for pi in range(ra['pg'], lines[-1]['pg'] + 1):
                parts.append(crop(pi, ra['b'] + 2.5 if pi == ra['pg'] else 24, pages[pi]['H'] - 20))
            rimg = stack(parts)
        # SPR accepted answers
        accepted = [a.strip() for a in re.split(r',\s*', answer_txt) if a.strip()]
        item = {
            'id': qid, 'section': 'MATH', 'test': meta['test'], 'domain': meta['domain'], 'skill': meta['skill'],
            'difficulty': meta['difficulty'], 'type': 'mcq' if has_choices else 'spr',
            'answer': answer_txt if not has_choices else answer_txt[:1],
            'accept': accepted if not has_choices else [],
            'passage': [img_part(qimg)] if qimg else [], 'prompt': '',
            'choices': [], 'choiceImgs': [img_part(c) if c is not None else None for c in choices],
            'rationale': [], 'rationaleImg': img_part(rimg, 0.8, 72) if rimg else None,
            'source': os.path.basename(path_of(lines[0])), 'ver': 2, **({'answerFromRationale': True} if recovered else {}),
        }
        out.append(item)
    return out

def main():
    outp = sys.argv[1]; bank = {}
    if os.path.exists(outp):
        for it in json.load(open(outp))['questions']: bank[it['id']] = it
    files = sorted(sys.argv[2:], key=natural)
    for qs, label in [(parse_files(files), f'{len(files)} files')]:
        ok = []
        for it in qs:
            if it['type'] == 'mcq' and (len(it['choiceImgs']) != 4 or it['answer'] not in list('ABCD') or any(c is None for c in it['choiceImgs'])):
                print(f"  SKIPPED {it['id']} mcq: {len(it['choiceImgs'])} choice images, answer={it['answer']!r}", file=sys.stderr); continue
            if it['type'] == 'spr' and not it['accept']:
                print(f"  SKIPPED {it['id']} spr without accepted answers", file=sys.stderr); continue
            if not it['passage']: print(f"  SKIPPED {it['id']} no question image", file=sys.stderr); continue
            ok.append(it)
        for it in ok: bank[it['id']] = it
        print(f'{label}: {len(ok)} questions', file=sys.stderr)
    json.dump({'version': 2, 'questions': list(bank.values())}, open(outp, 'w'), ensure_ascii=False)
    c = collections.Counter((q['domain'], q['skill'], q['difficulty'], q['type']) for q in bank.values())
    for k, v in sorted(c.items()): print(v, *k, file=sys.stderr)

if __name__ == '__main__': main()
