"""Makes looks/<id>.bin: the colour tables behind the movie looks of Video (js: looks.js).

  python3 tools/make-looks.py <spektrafilm checkout> [--sheet <folder of photos> <out.jpg> [id ...]]

Every look goes the way a graded film does:
  1. light: exposure and white balance, on linear light
  2. film: Kodak Vision3 negative printed on Kodak 2383 / 2393 cinema print film, computed per wavelength from the datasheet curves
     (../../photo/tools/spectral.py, the same model as Photo's film tables)
  3. grade: contrast, hue by hue changes, a palette pulled towards one axis, split toning, black and white level (OKLab)
The recipes are our own, written to give the mood of the title; no frame, LUT or file of a film is used.
File format: same as ../../photo/films (gzip of 33×33×33×3 bytes, red fastest, each byte minus the same channel of the entry before).
"""
import glob, gzip, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', '..', 'photo', 'tools')]
import spectral as sp
from look_recipes import RECIPES

N, OUT = 33, os.path.join(HERE, '..', 'looks')
COUPLE = np.array([[0, 0.611, 0.053], [-0.1, 0, 0.513], [-0.1, 0.246, 0]])  # from photo/tools/make-films.py --fit
P83, P93 = 'kodak_2383', 'kodak_2393'
STOCK = {'50d': ('kodak_vision3_50d', P83), '250d': ('kodak_vision3_250d', P83), '200t': ('kodak_vision3_200t', P83), '500t': ('kodak_vision3_500t', P83), '250dv': ('kodak_vision3_250d', P93), '500tv': ('kodak_vision3_500t', P93)}

M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])
I1, I2 = np.linalg.inv(M1), np.linalg.inv(M2)
to_lab = lambda lin: np.cbrt(np.maximum(lin, 0) @ M1.T) @ M2.T
from_lab = lambda lab: ((lab @ I2.T) ** 3) @ I1.T
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rad = np.deg2rad


def curve(x, pts):  # monotone cubic through the points
    xs, ys = np.array(pts, float).T; h = np.diff(xs); d = np.diff(ys) / h; m = np.r_[d[0], (d[:-1] + d[1:]) / 2, d[-1]]
    for i in range(len(d)):
        if d[i] == 0: m[i] = m[i + 1] = 0; continue
        a, b = m[i] / d[i], m[i + 1] / d[i]; s = a * a + b * b
        if s > 9: m[i], m[i + 1] = 3 / s ** .5 * a * d[i], 3 / s ** .5 * b * d[i]
    i = np.clip(np.searchsorted(xs, x, 'right') - 1, 0, len(d) - 1); t = np.clip((x - xs[i]) / h[i], 0, 1); t2, t3 = t * t, t ** 3
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]


def grade(prof, v, film='250d', mix=1.0, ev=0.0, wb=(0, 0), con=0.0, curve_=None, sat=1.0, dens=0.0, hues=(), axis=None, sh=None, mid=None, hi=None, black=0.0, white=1.0, satlo=1.0, sathi=1.0, skin=0.5, mono=None):
    """v: (n, 3) sRGB. wb: (warm, magenta) in stops. hues: (hue°, width°, turn°, saturation ×, lightness +). axis: (hue°, k) everything across this line of the colour circle × k.
    sh / mid / hi: (hue°, amount) added to shadows, mids, highlights. dens: saturated colours get darker, as dye does. skin: how much of hue moves skin is spared (0..1)."""
    lin = sp.srgb_dec(v); w = 2.0 ** np.array([wb[0] / 2 + wb[1] / 4, -wb[1] / 2, -wb[0] / 2 + wb[1] / 4]); lin = lin * w * 2.0 ** ev
    over = lin.max(-1, keepdims=True); lin = np.where(over > 0.8, lin * ((0.8 + 0.2 * (1 - np.exp(-(over - 0.8) / 0.2))) / np.maximum(over, 1e-9)), lin) if ev > 0 or max(w) > 1 else lin  # roll off instead of clipping
    x = sp.srgb_enc(lin)
    if film: x = x + (sp.render(prof, *STOCK[film], x, couple=COUPLE) - x) * mix
    lab = to_lab(sp.srgb_dec(x)); L, a, b = lab[:, 0], lab[:, 1], lab[:, 2]
    src = to_lab(sp.srgb_dec(v)); hs, cs = np.degrees(np.arctan2(src[:, 2], src[:, 1])) % 360, np.hypot(src[:, 1], src[:, 2])
    dist = lambda h, c: np.abs((h - c + 180) % 360 - 180)
    if film:  # the model turns blue skies violet; film does not. Hold blues near the hue they came in with
        h0, c0 = np.degrees(np.arctan2(b, a)) % 360, np.hypot(a, b); want = np.minimum(hs, 262) - 6; q = np.exp(-(np.maximum(dist(hs, 262) - 14, 0) / 16) ** 2) * sm(0.01, 0.04, cs); h0 = h0 + ((want - h0 + 180) % 360 - 180) * q
        a, b = c0 * np.cos(rad(h0)), c0 * np.sin(rad(h0))
    guard = 1 - skin * np.exp(-(dist(hs, 52) / 22) ** 2) * sm(0.015, 0.05, cs) * (1 - sm(0.13, 0.2, cs)) * sm(0.25, 0.45, src[:, 0])
    # contrast around middle grey, soft at both ends
    if con: k = 1 + con; p = 0.56; L = np.where(L < p, p * (np.maximum(L, 0) / p) ** k, 1 - (1 - p) * (np.maximum(1 - L, 0) / (1 - p)) ** k)
    if curve_: L = curve(np.clip(L, 0, 1), curve_)
    C, h = np.hypot(a, b), np.degrees(np.arctan2(b, a)) % 360
    dh, ds, dl = 0, 1, 0
    for hc, wd, turn, s, li in hues:
        q = np.exp(-(dist(h, hc) / wd) ** 2) * sm(0.0, 0.04, C); dh = dh + q * turn; ds = ds * (1 + (s - 1) * q); dl = dl + q * li * sm(0, 0.12, C)
    C = C * sat * (1 + (ds - 1) * guard) * (satlo + (1 - satlo) * sm(0.12, 0.5, L)) * (1 + (sathi - 1) * sm(0.7, 0.98, L)); h = h + dh * guard
    L = L + dl * guard - dens * np.clip(C - 0.06, 0, 0.25) * sm(0.2, 0.5, L)
    if mono is not None: g = v @ np.array(mono); L = to_lab(sp.srgb_dec(np.repeat(g[:, None], 3, 1)))[:, 0]; L = L if not con else np.where(L < .56, .56 * (L / .56) ** (1 + con), 1 - .44 * ((1 - L) / .44) ** (1 + con)); L = curve(L, curve_) if curve_ else L; C = C * 0
    a, b = C * np.cos(rad(h)), C * np.sin(rad(h))
    if axis:
        ux, uy = np.cos(rad(axis[0])), np.sin(rad(axis[0])); along, across = a * ux + b * uy, -a * uy + b * ux
        across = across * (1 + (axis[1] - 1) * guard); a, b = along * ux - across * uy, along * uy + across * ux
    ws, wh = 1 - sm(0.1, 0.62, L), sm(0.5, 0.97, L); fade = sm(0, 0.16, L) * (1 - 0.75 * sm(0.86, 1.0, L)) # keeps black black and white white
    for t, wt in ((sh, ws), (mid, (1 - ws) * (1 - wh)), (hi, wh)):
        if t: q = t[1] * wt * (fade if black == 0 or t is not sh else np.maximum(fade, 0.6)) * (0.6 + 0.4 * guard); a = a + q * np.cos(rad(t[0])); b = b + q * np.sin(rad(t[0]))
    L = black + np.clip(L, 0, 1) * (white - black)
    out = from_lab(np.stack([L, a, b], -1))
    Y = np.clip(out @ sp.M_XYZ[1], 0, 1)[:, None]; d = out - Y  # into sRGB: towards its own luminance until it fits
    with np.errstate(divide='ignore', invalid='ignore'): k = np.minimum(np.where(d < 0, -Y / d, 1e9), np.where(d > 0, (1 - Y) / d, 1e9)).min(1, keepdims=True)
    return sp.srgb_enc(Y + d * np.clip(0.75 * np.minimum(k, 1) + 0.25, 0, 1))


def grid():
    a = np.linspace(0, 1, N); b, g, r = np.meshgrid(a, a, a, indexing='ij'); return np.stack([r, g, b], -1).reshape(-1, 3)


def table(prof, id): return np.round(np.clip(grade(prof, grid(), **RECIPES[id]), 0, 1) * 255).astype(np.uint8)


def apply(t, img):  # trilinear, for the contact sheet
    L = t.reshape(N, N, N, 3) / 255; p = img * (N - 1); i = np.minimum(p.astype(int), N - 2); f = p - i; o = 0
    for c in range(8):
        d = np.array([c & 1, c >> 1 & 1, c >> 2]); o = o + np.where(d, f, 1 - f).prod(-1)[..., None] * L[i[..., 2] + d[2], i[..., 1] + d[1], i[..., 0] + d[0]]
    return o


def sheet(prof, folder, out, ids):
    from PIL import Image, ImageDraw
    pics = [Image.open(f).convert('RGB') for f in sorted(glob.glob(folder + '/*'))]; H = 150; pics = [np.asarray(p.resize((round(p.width * H / p.height), H), Image.LANCZOS), float) / 255 for p in pics]
    rows = [np.concatenate(pics, 1)] + [np.concatenate([apply(table(prof, i), p) for p in pics], 1) for i in ids]
    im = Image.fromarray((np.concatenate(rows, 0).clip(0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for n, i in enumerate(['original', *ids]): d.text((4, n * H + 4), i, fill='white', stroke_width=2, stroke_fill='black')
    im.save(out, quality=90)


def main():
    prof = sys.argv[1] + '/src/spektrafilm/data/profiles'
    if '--sheet' in sys.argv: i = sys.argv.index('--sheet'); sheet(prof, sys.argv[i + 1], sys.argv[i + 2], sys.argv[i + 3:] or list(RECIPES)); return
    os.makedirs(OUT, exist_ok=True); total = 0
    for id in RECIPES:
        t = table(prof, id); d = t.copy(); d[1:] -= t[:-1]; z = gzip.compress(d.tobytes(), 9, mtime=0); open(f'{OUT}/{id}.bin', 'wb').write(z); total += len(z)
    print(f'{len(RECIPES)} looks, {total / 1024:.0f} KB')


main()
