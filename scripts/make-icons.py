#!/usr/bin/env python3
"""모든 앱의 탭 아이콘(favicon.svg)과 홈 화면 아이콘(apple-touch-icon.png)을 만든다.

규칙: 검정 "?" + 앱 이름 첫 글자(앱 색), Outfit Bold. eunupark.com 메인과 로그인(auth)은 검정 "?" 하나.
파비콘 SVG는 웹폰트를 못 쓰므로 apps/home/fonts/Outfit-Bold.woff2 의 글자를 벡터 경로로 바꿔 넣는다.
favicon.svg 는 투명 배경, apple-touch-icon.png 는 iOS 가 투명 부분을 검게 칠하므로 흰 배경.

필요: pip install fonttools brotli, tests/sso 의 playwright (PNG 렌더용)
  python3 scripts/make-icons.py
"""
import json
import os
import subprocess
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, 'apps/home/fonts/Outfit-Bold.woff2')
INK = '#16181d'

# 앱: (아이콘을 둘 폴더, 첫 글자, 앱 색)
APPS = {
    'home': ('apps/home', None, None),
    'auth': ('apps/auth/public', None, None),
    'daily': ('apps/daily/public', 'D', '#3f7f95'),
    'memo': ('apps/memo', 'M', '#679acc'),
    'hot': ('apps/hot/public', 'H', '#d9523b'),
    'study': ('apps/study/public', 'S', '#ffca18'),
    'invest': ('apps/invest/public', 'I', '#6cc373'),
    'connect': ('apps/connect/public', 'C', '#79a6b0'),
    'games': ('apps/games', 'G', '#b451de'),
    'design': ('apps/design', 'D', '#e05a9c'),
    'pin': ('apps/pin/public', 'P', '#ef7b45'),
}

font = TTFont(FONT)
gs = font.getGlyphSet()
cmap = font.getBestCmap()
hmtx = font['hmtx']


def layout(text):
    """글자들을 이어 놓은 (글리프 이름, x 오프셋) 목록과 전체 경계 상자."""
    x, items = 0, []
    box = [float('inf'), float('inf'), float('-inf'), float('-inf')]
    for ch in text:
        name = cmap[ord(ch)]
        bp = BoundsPen(gs)
        gs[name].draw(bp)
        if bp.bounds:
            x0, y0, x1, y1 = bp.bounds
            box = [min(box[0], x + x0), min(box[1], y0), max(box[2], x + x1), max(box[3], y1)]
        items.append((name, x))
        x += hmtx[name][0]
    return items, box


# 두 글자 아이콘은 모두 같은 배율(가장 넓은 조합 기준)로 그려서 좁은 글자(I 등)만 커 보이지 않게 한다
def _extent(text):
    _, (x0, y0, x1, y1) = layout(text)
    return max(x1 - x0, y1 - y0)


PAIR_EXTENT = max(_extent('?' + l) for _, l, _ in APPS.values() if l)


def svg(letter, color, size=64, pad=3, bg=None):
    parts = [('?', INK)] + ([(letter, color)] if letter else [])
    items, (x0, y0, x1, y1) = layout(''.join(p[0] for p in parts))
    w, h = x1 - x0, y1 - y0
    s = (size - 2 * pad) / (PAIR_EXTENT if letter else max(w, h))
    ox = (size - w * s) / 2 - x0 * s
    oy = (size - h * s) / 2 + y1 * s  # 글꼴 좌표는 위가 + 라서 뒤집는다
    paths = []
    for (name, gx), (_, fill) in zip(items, parts):
        pen = SVGPathPen(gs, ntos=lambda v: ('%.2f' % v).rstrip('0').rstrip('.'))
        gs[name].draw(TransformPen(pen, (s, 0, 0, -s, ox + gx * s, oy)))
        paths.append(f'<path fill="{fill}" d="{pen.getCommands()}"/>')
    back = f'<rect width="{size}" height="{size}" fill="{bg}"/>' if bg else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">'
            f'{back}{"".join(paths)}</svg>\n')


jobs = []
for app, (folder, letter, color) in APPS.items():
    d = os.path.join(ROOT, folder)
    with open(os.path.join(d, 'favicon.svg'), 'w') as f:
        f.write(svg(letter, color))
    jobs.append({'svg': svg(letter, color, pad=10, bg='#ffffff'), 'out': os.path.join(d, 'apple-touch-icon.png')})
    print('favicon.svg', folder)

# PNG(180x180)는 Playwright 로 SVG 를 렌더해서 만든다
render = r"""
const { chromium } = require(process.env.PW);
(async () => {
  const jobs = JSON.parse(require('fs').readFileSync(0, 'utf8'));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 180, height: 180 } });
  for (const j of jobs) {
    await p.setContent(`<style>html,body{margin:0}svg{display:block;width:180px;height:180px}</style>${j.svg}`);
    await p.screenshot({ path: j.out });
  }
  await b.close();
})();
"""
pw = os.path.join(ROOT, 'tests/sso/node_modules/playwright')
r = subprocess.run(['node', '-e', render], input=json.dumps(jobs), text=True, env={**os.environ, 'PW': pw})
if r.returncode:
    sys.exit('PNG 렌더 실패 (tests/sso 에서 npm ci 필요)')
print('apple-touch-icon.png', len(jobs), '개')
