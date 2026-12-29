"""Makes films/<id>.bin: the colour tables behind the film presets (js: grade.js FILMS).

  python3 tools/make-films.py <hald-clut checkout> <spektrafilm checkout> [--fit]

Two sources, both CC BY-SA 4.0 (films/LICENSE.txt):
  H  measured Hald CLUTs of the RawTherapee Film Simulation Collection (https://github.com/cedeber/hald-clut has a copy)
  D  no measured table exists: computed from the datasheet curves in spektrafilm's profiles by spectral.py
A measured table always wins. --fit works out COUPLE again from the films that are in both sets and shows how far
the computed films are from the measured ones when the film itself is left out of the fit.

File: gzip of 33×33×33×3 bytes (sRGB in → sRGB out, red runs fastest, then green, then blue), each byte minus the same channel of the entry before.
"""
import gzip, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import spectral as sp

N = 33
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'films')
# how much a layer (row) is held back by the others (column): result of --fit
COUPLE = np.array([[0, 0.611, 0.053], [-0.1, 0, 0.513], [-0.1, 0.246, 0]])
ENDURA, CRYSTAL, P2383 = 'kodak_portra_endura', 'fujifilm_crystal_archive_typeii', 'kodak_2383'
C, B = 'Color/', 'Black and White/'
FILMS = {
    'portra160': C + 'Kodak/Kodak Portra 160 2', 'portra400': C + 'Kodak/Kodak Portra 400 2', 'portra800': C + 'Kodak/Kodak Portra 800 2',
    'ektar100': C + 'Kodak/Kodak Ektar 100', 'kodachrome64': C + 'Kodak/Kodak Kodachrome 64', 'ektachrome': C + 'Kodak/Kodak E-100 GX Ektachrome 100',
    'gold200': ('kodak_gold_200', ENDURA, dict(warm=0.03)), 'ultramax400': ('kodak_ultramax_400', ENDURA, dict(warm=0.012)),
    'fuji400h': C + 'Fuji/Fuji 400H 2', 'fuji160c': C + 'Fuji/Fuji 160C 2', 'superia400': C + 'Fuji/Fuji Superia 400 2', 'superia1600': C + 'Fuji/Fuji Superia 1600 2',
    'c200': ('fujifilm_c200', CRYSTAL, {}), 'velvia50': C + 'Fuji/Fuji Velvia 50', 'provia100f': C + 'Fuji/Fuji Provia 100F', 'astia100f': C + 'Fuji/Fuji Astia 100F',
    'vista200': C + 'Agfa/Agfa Vista 200', 'xpro200': C + 'Lomography/Lomography X-Pro Slide 200',
    '800t': ('kodak_vision3_500t', ENDURA, dict(warm=-0.045)), 'v250d': ('kodak_vision3_250d', P2383, {}), 'v500t': ('kodak_vision3_500t', P2383, dict(warm=-0.02)),
    'tealorange': C + 'CreativePack-1/TealOrange1', 'tealbrown': C + 'CreativePack-1/TealOrange3', 'bleach': C + 'CreativePack-1/BleachBypass3', 'crispwarm': C + 'CreativePack-1/CrispWarm',
    'fall': C + 'CreativePack-1/FallColors', 'pinkgold': C + 'CreativePack-1/TealMagentaGold',
    'px70': C + 'Polaroid/Polaroid PX-70 3', 'px680': C + 'Polaroid/Polaroid PX-680 3', 'pola669': C + 'Polaroid/Polaroid 669 3', 'pola690': C + 'Polaroid/Polaroid 690 3', 'fp100c': C + 'Fuji/Fuji FP-100c 3',
    'trix400': B + 'Kodak/Kodak TRI-X 400 2', 'trix1600': B + 'Kodak/Kodak TRI-X 400 4 +', 'hp5': B + 'Ilford/Ilford HP5 2', 'delta3200': B + 'Ilford/Ilford Delta 3200 2',
    'acros100': B + 'Fuji/Fuji Neopan Acros 100', 'tmax100': B + 'Kodak/Kodak T-Max 100', 'pola665': B + 'Polaroid/Polaroid 665 3',
}
PAIRS = [('kodak_portra_160', ENDURA, 'portra160'), ('kodak_portra_400', ENDURA, 'portra400'), ('kodak_portra_800', ENDURA, 'portra800'),
         ('kodak_ektar_100', ENDURA, 'ektar100'), ('fujifilm_pro_400h', CRYSTAL, 'fuji400h'), ('fujifilm_xtra_400', CRYSTAL, 'superia400')]


def hald(root, name):
    a = np.asarray(Image.open(f'{root}/HaldCLUT/Film Simulation/{name}.png').convert('RGB'), float) / 255
    n = round(a.shape[0] ** (2 / 3)); return a.reshape(n, n, n, 3)  # [blue][green][red]


def lookup(L, x):  # trilinear
    n = L.shape[0]; p = np.clip(x, 0, 1) * (n - 1); i = np.minimum(p.astype(int), n - 2); f = p - i; o = 0
    for c in range(8):
        d = np.array([c & 1, c >> 1 & 1, c >> 2]); w = np.where(d, f, 1 - f).prod(-1)
        o = o + w[..., None] * L[i[..., 2] + d[2], i[..., 1] + d[1], i[..., 0] + d[0]]
    return o


def grid(n):
    a = np.linspace(0, 1, n); b, g, r = np.meshgrid(a, a, a, indexing='ij'); return np.stack([r, g, b], -1)


def lab(v):
    x = sp.srgb_dec(np.clip(v, 0, 1)) @ sp.M_XYZ.T / sp.D65; f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


de = lambda a, b: np.sqrt(((lab(a) - lab(b)) ** 2).sum(-1))


def fit(hroot, prof):
    chart = np.array([[115, 82, 68], [194, 150, 130], [98, 122, 157], [87, 108, 67], [133, 128, 177], [103, 189, 170], [214, 126, 44], [80, 91, 166], [193, 90, 99],
                      [94, 60, 108], [157, 188, 64], [224, 163, 46], [56, 61, 150], [70, 148, 73], [175, 54, 60], [231, 199, 31], [187, 86, 149], [8, 133, 161]]) / 255
    X = np.concatenate([chart, chart * 0.6 + 0.2, chart * 0.6]); T = [lab(lookup(hald(hroot, FILMS[i]), X)) for *_, i in PAIRS]
    off = [(i, j) for i in range(3) for j in range(3) if i != j]

    def mat(p):
        K = np.zeros((3, 3))
        for v, (i, j) in zip(p, off): K[i, j] = v
        return K
    res = lambda p, use: np.concatenate([(lab(sp.render(prof, *PAIRS[i][:2], X, couple=mat(p))) - T[i])[:, 1:].ravel() for i in use] + [p * 6])

    def solve(use):
        p = np.full(6, 0.17); lam = 1e-2; r = res(p, use)
        for _ in range(25):
            J = np.stack([(res(p + 1e-3 * e, use) - r) / 1e-3 for e in np.eye(6)], 1); A = J.T @ J
            q = np.clip(p - np.linalg.solve(A + lam * np.diag(np.diag(A)), J.T @ r), -0.1, 1.2); rq = res(q, use)
            if rq @ rq < r @ r:
                end = r @ r - rq @ rq < 1e-4 * (r @ r); p, r = q, rq; lam *= 0.3
                if end: break
            else: lam *= 6
        return p
    al = list(range(len(PAIRS))); K = mat(solve(al)); print('COUPLE', K.round(3).tolist())
    for i in al:
        K1 = mat(solve([j for j in al if j != i])); m = lab(sp.render(prof, *PAIRS[i][:2], X, couple=K1)) - T[i]
        print(f'  {PAIRS[i][2]:12s} left out of the fit: colour is {np.sqrt((m[:, 1:] ** 2).sum(-1)).mean():.1f} (a*b*) from the measured table')


def main():
    hroot, sroot = sys.argv[1:3]; prof = sroot + '/src/spektrafilm/data/profiles'
    if '--fit' in sys.argv: fit(hroot, prof); return
    os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(1); X = rng.random((40000, 3)); total = 0
    for name, src in FILMS.items():
        if isinstance(src, str): full = hald(hroot, src); f = lambda x: lookup(full, x)
        else: f = lambda x: sp.render(prof, src[0], src[1], x, couple=COUPLE, **src[2])
        q = np.round(np.clip(f(grid(N)), 0, 1) * 255).astype(np.uint8); flat = q.reshape(-1, 3)
        d = flat.copy(); d[1:] -= flat[:-1]
        z = gzip.compress(d.tobytes(), 9, mtime=0); open(f'{OUT}/{name}.bin', 'wb').write(z); total += len(z)
        e = de(lookup(q / 255, X), f(X))
        print(f'{name:13s} {"H" if isinstance(src, str) else "D"} {len(z) / 1024:5.1f} KB   against the full table: dE mean {e.mean():.2f}, 99% {np.percentile(e, 99):.2f}')
    print(f'{len(FILMS)} films, {total / 1024:.0f} KB')


main()
