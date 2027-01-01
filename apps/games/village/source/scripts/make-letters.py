#!/usr/bin/env python3
"""Outfit Black (scripts/fonts/Outfit-Black.woff2, SIL OFL 1.1) A-Z -> low-poly outlines for the 3D signs.
Every curve becomes two straight lines. Writes src/low/letters.ts. Needs: pip install fonttools brotli uharfbuzz"""
import io, json, os, string
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen

here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, '../../../../../scripts/fonts/Outfit-Black.woff2')
font = TTFont(src); font.flavor = None
buf = io.BytesIO(); font.save(buf)
gs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm
CUTS = (0.5, 1.0)

def outline(ch):
    pen = DecomposingRecordingPen(gs); gs[cmap[ord(ch)]].draw(pen)
    loops, cur = [], []
    for op, a in pen.value:
        if op == 'moveTo': cur = [a[0]]
        elif op == 'lineTo': cur.append(a[0])
        elif op == 'curveTo':
            p0 = cur[-1]; p1, p2, p3 = a
            for t in CUTS:
                u = 1 - t
                cur.append(tuple(u**3*p0[i] + 3*u*u*t*p1[i] + 3*u*t*t*p2[i] + t**3*p3[i] for i in (0, 1)))
        elif op == 'qCurveTo':
            pts = list(a)
            while len(pts) > 1:
                c = pts.pop(0)
                e = pts[0] if len(pts) == 1 else tuple((c[i] + pts[0][i]) / 2 for i in (0, 1))
                p0 = cur[-1]
                for t in CUTS: cur.append(tuple((1-t)**2*p0[i] + 2*(1-t)*t*c[i] + t*t*e[i] for i in (0, 1)))
        elif op in ('closePath', 'endPath'):
            pts = [(round(x*1000/upm), round(y*1000/upm)) for x, y in cur]
            clean = [p for i, p in enumerate(pts) if p != pts[i-1]]
            loops.append([v for p in clean for v in p])
    return loops

hbf = hb.Font(hb.Face(buf.getvalue()))
def adv(s):
    b = hb.Buffer(); b.add_str(s); b.guess_segment_properties(); hb.shape(hbf, b, {'kern': True, 'liga': False})
    return [round(p.x_advance * 1000 / upm) for p in b.glyph_positions]

G = {c: {'w': adv(c)[0], 'o': outline(c)} for c in string.ascii_uppercase}
K = {a + b: adv(a + b)[0] - G[a]['w'] for a in G for b in G}
K = {k: v for k, v in K.items() if v}
out = os.path.join(here, '../src/low/letters.ts')
with open(out, 'w') as f:
    f.write('// Made by scripts/make-letters.py from Outfit Black (SIL Open Font License 1.1). 1000 units = 1em; do not edit by hand.\n')
    f.write('export const GLYPHS: Record<string, { w: number; o: number[][] }> = ' + json.dumps(G, separators=(',', ':')) + ';\n')
    f.write('export const KERN: Record<string, number> = ' + json.dumps(K, separators=(',', ':')) + ';\n')
print('letters', len(G), 'kern', len(K), os.path.getsize(out), 'bytes')
