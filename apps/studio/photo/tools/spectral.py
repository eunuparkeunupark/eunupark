"""Film → print → eye, computed per wavelength from published datasheet curves (numpy only).

One colour goes through the same steps as in a lab:
  photo (sRGB) → light of the scene → exposure of the three layers (spectral sensitivities)
  → dye densities (characteristic curves, with inter-layer inhibition) → for a negative: enlarger light through it onto paper
  or print film (its own sensitivities, curves and dyes), filtered so that middle grey prints as middle grey → light seen by the eye → sRGB.

The curves come from the profiles of spektrafilm (Andrea Volpato, CC BY-SA 4.0, https://github.com/andreavolpato/spektrafilm).
Only those data files are read here; the model below is our own.
"""
import json
import numpy as np

GREY = 0.184
COUPLE = 0.35
_stocks = {}


def stock(folder, name):
    if (folder, name) not in _stocks: _stocks[folder, name] = Stock(folder, name)
    return _stocks[folder, name]

M_XYZ = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]])
D65 = M_XYZ @ np.ones(3)


def g(w, a, m, s1, s2):
    return a * np.exp(-0.5 * ((w - m) / np.where(w < m, s1, s2)) ** 2)


def cmf(w):  # CIE 1931 2°, analytic fit by Wyman, Sloan & Shirley (JCGT 2013)
    x = g(w, 1.056, 599.8, 37.9, 31.0) + g(w, 0.362, 442.0, 16.0, 26.7) + g(w, -0.065, 501.1, 20.4, 26.2)
    y = g(w, 0.821, 568.8, 46.9, 40.5) + g(w, 0.286, 530.9, 16.3, 31.1)
    z = g(w, 1.217, 437.0, 11.8, 36.0) + g(w, 0.681, 459.0, 26.0, 13.8)
    return np.stack([x, y, z], 1)


def planck(w, t):
    v = 1 / (w ** 5 * (np.exp(1.4388e7 / (w * t)) - 1))
    return v / v.max()


def srgb_dec(v):
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def srgb_enc(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)


def reflectances(w):
    """Smoothest spectrum for each sRGB primary (least slope, exact colour); the three add up to flat white."""
    n = len(w); ill = planck(w, 6504)[:, None] * cmf(w); ill = ill / ill[:, 1].sum()
    T = np.linalg.inv(np.diag(ill.sum(0) / D65) @ M_XYZ) @ ill.T  # spectrum → linear sRGB, white → 1,1,1
    D = np.diff(np.eye(n), axis=0); Q = D.T @ D + 1e-9 * np.eye(n)
    K = np.block([[Q, T.T], [T, np.zeros((3, 3))]])
    return np.linalg.solve(K, np.vstack([np.zeros((n, 3)), np.eye(3)]))[:n]


class Stock:
    def __init__(self, folder, name):
        j = json.load(open(f'{folder}/{name}.json')); d = j['data']; self.info = j['info']
        arr = lambda k: np.array([[np.nan if v is None else v for v in r] if isinstance(r, list) else (np.nan if r is None else r) for r in d[k]], float)
        self.w = arr('wavelengths'); self.sens = 10 ** arr('log_sensitivity')
        self.le = arr('log_exposure'); self.curves = np.maximum.accumulate(arr('density_curves'), 0) if self.info['type'] == 'negative' else np.minimum.accumulate(arr('density_curves'), 0)
        self.dye = self.fill(arr('channel_density')); self.base = self.fill(arr('base_density')[:, None])[:, 0]

    def fill(self, a):  # datasheets stop before the ends of the range: hold the last value
        a = a.copy()
        for c in range(a.shape[1]):
            ok = np.isfinite(a[:, c])
            a[:, c] = np.interp(self.w, self.w[ok], a[ok, c]) if ok.any() else 0
        return a

    def density(self, logE):
        return np.stack([np.interp(logE[..., c], self.le, self.curves[:, c]) for c in range(3)], -1)

    def through(self, cmy):  # fraction of light let through (film) or reflected (paper), per wavelength
        return 10 ** -(cmy @ self.dye.T + self.base)


def scene(v, contrast=1.5):
    """A finished photo already went through a camera's tone curve: undo a typical one (log-logistic, grey fixed) to get scene light."""
    y = np.clip(srgb_dec(v), 1e-5, 0.985); k = GREY ** contrast * (1 - GREY) / GREY
    return (k * y / (1 - y)) ** (1 / contrast)


def render(folder, film, paper, rgb, couple=COUPLE, ev=0.0, warm=0.0, contrast=1.5, print_ev=0.0):
    """rgb: (..., 3) sRGB 0..1 → same shape, as the film (and its print) shows it. warm: colour of the light against the film's balance (log exposure, red + blue -)."""
    F = stock(folder, film); w = F.w
    flat = rgb.reshape(-1, 3)
    B = reflectances(w); sun = planck(w, 3200 if F.info['reference_illuminant'] == 'T' else 5500)
    M = (F.sens * sun[:, None]).T @ B; M /= M.sum(1, keepdims=True)  # layer exposure per linear RGB, white balanced
    K = np.asarray(couple, float) if np.ndim(couple) else couple / 2 * (1 - np.eye(3))
    wb = 10 ** (np.array([1, 0, -1]) * warm)

    def expose(lin, wb=wb):
        # light of one colour reaching the other layers. A saturated colour in a photo is a bright object, not a lamp: that part levels off
        # above diffuse white, or bright yellows would expose the blue layer and wash out. Greys are not touched.
        soft = lin / (1 + lin / 2); e = lin + soft @ M.T - soft
        logE = np.log10(np.maximum(e, 1e-6) * wb / GREY) + ev * 0.30103
        d = F.density(logE)
        # developing one layer holds back the others (DIR couplers): more colour, no change to greys.
        # K[layer, by which layer]; fitted in make-films.py against measured LUTs of films that exist in both sets
        for _ in range(4):
            d = F.density(logE + K.sum(1) * d - d @ K.T)
        return d
    lin = scene(flat, contrast); grey = np.full((1, 3), GREY)
    view = planck(w, 5000)[:, None] * cmf(w)
    if F.info['type'] == 'positive':
        P = F; cmy, mid = expose(lin), expose(grey, 1.0)
        spec, gspec = F.through(cmy), F.through(mid); white = F.through(np.zeros((1, 3)))
    else:
        P = stock(folder, paper); lamp = planck(w, 3000)[:, None] * P.sens
        t, tg = F.through(expose(lin)), F.through(expose(grey, 1.0))
        e, eg = t @ lamp, tg @ lamp
        # colour filters of the enlarger: make middle grey print neutral and at the right brightness
        want = None; off = np.zeros(3)
        for _ in range(40):
            def out(o):
                s = P.through(P.density(np.log10(eg / eg) + o)); wh = P.through(np.zeros((1, 3)))
                return np.log10(np.maximum((s @ view) / (wh @ view), 1e-6))[0]
            r = out(off) - np.log10(GREY)
            if np.abs(r).max() < 1e-5: break
            J = np.stack([(out(off + 1e-3 * np.eye(3)[c]) - out(off)) / 1e-3 for c in range(3)], 1)
            off -= np.clip(np.linalg.solve(J, r), -0.4, 0.4)
        spec = P.through(P.density(np.log10(e / eg) + off + print_ev * 0.30103)); white = P.through(np.zeros((1, 3)))
    XYZ = spec @ view; W = (white @ view)
    out = XYZ / W  # adapted to the paper / film base white
    if F.info['type'] == 'positive':  # projected slide: grey goes back to grey
        out = out ** (np.log(GREY) / np.log((gspec @ view / W)[0]))
    rgbl = (out * D65) @ np.linalg.inv(M_XYZ).T
    # colours outside sRGB: pull towards their own luminance until they fit
    Y = np.clip((rgbl @ M_XYZ[1])[:, None], 0, 1); d = rgbl - Y
    with np.errstate(divide='ignore', invalid='ignore'):
        k = np.minimum(np.where(d < 0, -Y / d, 1e9), np.where(d > 0, (1 - Y) / d, 1e9)).min(1, keepdims=True)
    s = 0.4 * np.clip(k, 0, 1) + 0.6  # partly towards grey, the rest is clipped: bright yellows and reds keep their colour
    return srgb_enc(Y + d * s).reshape(rgb.shape)
