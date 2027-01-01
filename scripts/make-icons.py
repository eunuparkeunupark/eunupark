#!/usr/bin/env python3
"""모든 앱의 탭 아이콘(favicon.svg)과 홈 화면 아이콘(apple-touch-icon.png)을 만든다.

규칙(Eunu Park 브랜드): 앱 색 리본(왼쪽 ◀ 끝, 오른쪽 제비꼬리) + 큰 흰 글자 한 개(표시 이름의 첫 글자), Outfit Black.
메인(eunupark.com)과 로그인(auth)은 검정 리본에 E. scripts/avatars/<app>.png 는 Vercel 프로젝트 아이콘(.github/workflows/avatars.yml 이 올린다).
파비콘 SVG는 웹폰트를 못 쓰므로 scripts/fonts/Outfit-Black.woff2 의 글자를 벡터 경로로 바꿔 넣는다.
favicon.svg 는 투명 배경·그림자 없음, apple-touch-icon.png 와 avatar 는 흰 배경 + 옅은 그림자(iOS 는 투명을 검게 칠한다).

필요: pip install fonttools brotli, tests/sso 의 playwright (PNG 렌더용)
  python3 scripts/make-icons.py            모든 앱
  python3 scripts/make-icons.py chill      고른 앱만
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
FONT = os.path.join(ROOT, 'scripts/fonts/Outfit-Black.woff2')

# 앱: (아이콘을 둘 폴더, 첫 글자, 앱 색)
APPS = {
    'home': ('apps/home', 'E', '#000000'),
    'auth': ('apps/auth/public', 'E', '#000000'),
    'admin': ('apps/admin', 'A', '#000000'),
    'memo': ('apps/memo', 'M', '#679acc'),
    'hot': ('apps/hot/public', 'W', '#d9523b'),
    'study': ('apps/study/public', 'S', '#ffca18'),
    'invest': ('apps/invest/public', 'I', '#6cc373'),
    'connect': ('apps/connect/public', 'C', '#79a6b0'),
    'games': ('apps/games', 'G', '#b451de'),
    'studio': ('apps/studio', 'S', '#f2622e'),
    # EP Studio 안의 도구들: 탭 아이콘만(Vercel 프로젝트가 따로 없어 avatar 없음)
    'studio/design': ('apps/studio/design', 'D', '#e05a9c'),
    'studio/video': ('apps/studio/video', 'V', '#7b52c4'),
    'studio/music': ('apps/studio/music', 'M', '#5b3fd6'),
    'studio/photo': ('apps/studio/photo', 'P', '#1f9e8a'),
    'studio/house': ('apps/studio/house', 'H', '#007AE6'),
    'fitness': ('apps/fitness', 'F', '#f5921e'),
    'group': ('apps/group', 'G', '#cc0000'),
    'chill': ('apps/chill', 'C', '#c5dc26'),
    'tbh': ('apps/tbh', 'T', '#7a4a1e'),
    'world': ('apps/world', 'W', '#6AA84F'),
    'pin': ('apps/pin/public', 'P', '#ef7b45'),
}

# 설치하는 앱(웹 매니페스트, Google Play): icons/icon-192·512.png 와 maskable-512.png(기기가 동그라미 등으로 자르므로 가운데 80% 안에)
INSTALL = {'chill', 'connect'}

# 리본 앞에 검정 꺾인 띠를 두르는 앱(EP 배너의 검정 EP 조각, 사용자가 정함): 64 기준 (띠 폭, 글자를 오른쪽으로 미는 거리, 글자 크기 배율)
BAND = {'chill': (6.8, 1, .95)}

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


# 글자 크기: 대문자 높이(E 기준)를 맞추고, 넓은 글자(W, M)는 리본 몸통을 넘지 않게 함께 줄인다
_, (_, CAP0, _, CAP1) = layout('E')
CAP = CAP1 - CAP0
WIDEST = max(layout(l)[1][2] - layout(l)[1][0] for _, l, _ in APPS.values() if l)

# 리본(64 기준): 왼쪽은 ◀ 끝, 오른쪽은 안으로 파인 제비꼬리. EP 배너의 앱 리본 조각과 같은 모양.
RIBBON = [(2, 32), (15, 8), (63, 8), (50, 32), (63, 56), (15, 56)]
CX, CY, CAP_H, MAX_W = 32, 32, 32, 37


def mix(color, to, k=.118):
    """wae.css 의 --w-grad 와 같은 비율: 위는 흰색 11.8%, 아래는 검정 11.8%."""
    return '#' + ''.join('%02x' % round(int(color[i:i + 2], 16) * (1 - k) + to * k) for i in (1, 3, 5))


def svg(letter, color, size=64, bg=None, shadow=False, pad=0, band=None):
    """size 크기 정사각형 SVG. pad 는 64 기준 여백(홈 화면 아이콘은 가장자리에 붙지 않게)."""
    k = (64 - 2 * pad) / 64
    pt = lambda x, y: (pad + x * k, pad + y * k)
    items, (x0, y0, x1, y1) = layout(letter)
    bw, dx, fs = band or (0, 0, 1)
    s = min(CAP_H / CAP, MAX_W / WIDEST) * k * fs
    cx, cy = pt(CX + dx, CY)
    ox = cx - (x0 + x1) / 2 * s
    oy = cy + (CAP0 + CAP1) / 2 * s  # 글꼴 좌표는 위가 + 라서 뒤집는다
    pen = SVGPathPen(gs, ntos=lambda v: ('%.2f' % v).rstrip('0').rstrip('.'))
    name, gx = items[0]
    gs[name].draw(TransformPen(pen, (s, 0, 0, -s, ox + gx * s, oy)))
    poly = ' '.join('%g,%g' % tuple(round(v, 2) for v in pt(x, y)) for x, y in RIBBON)
    grad = (f'<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="{mix(color, 255)}"/>'
            f'<stop offset="1" stop-color="{mix(color, 0)}"/></linearGradient>')
    strip = ''
    if band:
        # 띠 안쪽 선은 리본 앞 끝과 나란하다. 연두가 가장자리로 새지 않게 연두 리본은 띠 밑에 깔지 않고 띠 중간부터 시작한다
        edge = [(2, 32), (15, 8), (15 + bw, 8), (2 + bw, 32), (15 + bw, 56), (15, 56)]
        strip = '<polygon points="%s" fill="url(#k)"/>' % ' '.join('%g,%g' % tuple(round(v, 2) for v in pt(x, y)) for x, y in edge)
        poly = ' '.join('%g,%g' % tuple(round(v, 2) for v in pt(x + (bw / 2 if i in (0, 1, 5) else 0), y)) for i, (x, y) in enumerate(RIBBON))
        grad += '<linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#1e1e1e"/><stop offset="1" stop-color="#000000"/></linearGradient>'
    flt = ('<filter id="s" x="-10%" y="-10%" width="120%" height="130%" color-interpolation-filters="sRGB">'
            '<feDropShadow dx="0" dy="1.2" stdDeviation="1.2" flood-color="#101218" flood-opacity=".22"/></filter>') if shadow else ''
    back = f'<rect width="64" height="64" fill="{bg}"/>' if bg else ''
    g = ' filter="url(#s)"' if shadow else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="{size}" height="{size}"><defs>{grad}{flt}</defs>{back}'
            f'<g{g}><polygon points="{poly}" fill="url(#g)"/>{strip}<path fill="#ffffff" d="{pen.getCommands()}"/></g></svg>\n')


AVATARS = os.path.join(ROOT, 'scripts/avatars')
os.makedirs(AVATARS, exist_ok=True)
jobs = []
ONLY = set(sys.argv[1:])
for app, (folder, letter, color) in APPS.items():
    if ONLY and app not in ONLY:
        continue
    d = os.path.join(ROOT, folder)
    if not os.path.isdir(d):
        continue
    band = BAND.get(app)
    with open(os.path.join(d, 'favicon.svg'), 'w') as f:
        f.write(svg(letter, color, band=band))
    jobs.append({'svg': svg(letter, color, 180, bg='#ffffff', shadow=True, pad=6, band=band), 'out': os.path.join(d, 'apple-touch-icon.png'), 'px': 180})
    if '/' not in app:
        jobs.append({'svg': svg(letter, color, 512, bg='#ffffff', shadow=True, pad=6, band=band), 'out': os.path.join(AVATARS, app + '.png'), 'px': 512})
    if app in INSTALL:
        os.makedirs(os.path.join(d, 'icons'), exist_ok=True)
        for name, px, pad in (('icon-192', 192, 6), ('icon-512', 512, 6), ('maskable-512', 512, 11)):
            jobs.append({'svg': svg(letter, color, px, bg='#ffffff', shadow=True, pad=pad, band=band), 'out': os.path.join(d, 'icons', name + '.png'), 'px': px})
        # 푸시 알림 작은 아이콘: 안드로이드가 투명도만 보고 한 색으로 칠하므로 흰 리본에서 글자를 뚫는다
        cut = svg(letter, color, 96, pad=2)
        path = cut[cut.index('<path'):cut.index('</g></svg>')].replace('#ffffff', '#000000'); poly = cut[cut.index('<polygon'):cut.index('<path')].replace('url(#g)', '#ffffff')
        jobs.append({'svg': f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="96" height="96"><mask id="m"><rect width="64" height="64" fill="#fff"/>{path}</mask><g mask="url(#m)">{poly}</g></svg>', 'out': os.path.join(d, 'icons', 'badge-96.png'), 'px': 96, 'clear': True})
    print('favicon.svg', folder)

# PNG(apple-touch-icon 180px, Vercel 프로젝트 아이콘 512px)는 Playwright 로 SVG 를 렌더해서 만든다
render = r"""
const { chromium } = require(process.env.PW);
(async () => {
  const jobs = JSON.parse(require('fs').readFileSync(0, 'utf8'));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 512, height: 512 } });
  for (const j of jobs) {
    await p.setViewportSize({ width: j.px, height: j.px });
    await p.setContent(`<style>html,body{margin:0}svg{display:block}</style>${j.svg}`);
    await p.screenshot({ path: j.out, omitBackground: !!j.clear });
  }
  await b.close();
})();
"""
pw = os.path.join(ROOT, 'tests/sso/node_modules/playwright')
r = subprocess.run(['node', '-e', render], input=json.dumps(jobs), text=True, env={**os.environ, 'PW': pw})
if r.returncode:
    sys.exit('PNG 렌더 실패 (tests/sso 에서 npm ci 필요)')
print('apple-touch-icon.png + scripts/avatars/*.png', len(jobs), '개')
