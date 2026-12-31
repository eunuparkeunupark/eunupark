#!/usr/bin/env python3
"""EP Music: recorded instruments -> data/inst/<name>.bin (js/sampler.js plays them).

  make-inst.py --vsco <VSCO-2-CE clone> --npm <folder with unpacked npm packages> [--only name,name]

Only recordings whose license lets anyone pass them on go in here (CC0, CC BY). The list is data/inst/CREDITS.md.
File: uint32 header length, JSON { zones: [{ k, c, l, ls, le, o, n }] }, then the mp3 files one after another.
  k = midi key, c = cents to add so it is in tune, l = layer (0 soft, 1 loud), ls/le = loop start/end in seconds (0 = none).
Needs numpy and ffmpeg."""
import argparse, glob, json, os, re, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'inst')
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def midi(name):
    m = re.search(r'(?:^|_)([A-G])(#|s)?(-?\d)(?:v\d+)?(?:_|\.|$)', name)
    return NOTE[m[1]] + (1 if m[2] else 0) + 12 * (int(m[3]) + 1) if m else None


def cents(x, key):
    """How far the recording is from the key, in cents, by the peak of its autocorrelation within a tone."""
    m = x.mean(1); a = int(min(len(m) * .2, SR * .35)); m = m[a:a + SR]
    n = 1 << int(np.ceil(np.log2(len(m) * 2)))
    f = np.fft.rfft(m * np.hanning(len(m)), n); r = np.fft.irfft(np.abs(f) ** 2, n)
    f0 = 440 * 2 ** ((key - 69) / 12); mult = max(1, int(round(f0 / 110)))  # several periods for a finer reading
    lo, hi = SR / f0 / 2 ** (1.5 / 12) , SR / f0 * 2 ** (1.5 / 12)
    i = np.arange(int(lo), int(hi) + 2)
    if len(i) < 3: return 0.0, 0.0
    p = i[np.argmax(r[i])]
    for k in range(2, mult + 1):
        c = p * k; w = max(2, int(p / 2)); j = np.arange(int(c - w), int(c + w) + 1)
        if j[-1] + 1 >= len(r) // 2: break
        q = j[np.argmax(r[j])]; p = q / k; last = q, k
    q = int(round(p * (last[1] if mult > 1 and 'last' in locals() else 1))); k = last[1] if mult > 1 and 'last' in locals() else 1
    y0, y1, y2 = r[q - 1], r[q], r[q + 1]; d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) or 1)
    return 1200 * np.log2(SR * k / (q + d) / f0), r[q] / r[0]


def trim(x, th=.015):
    e = np.abs(x).max(1); i = int(np.argmax(e > e.max() * th)); i = max(0, i - int(.003 * SR))
    y = x[i:].copy(); n = int(.002 * SR); y[:n] *= np.linspace(0, 1, n)[:, None]; return y


def shift(x, st):
    """Resample so the pitch goes up st semitones (windowed sinc)."""
    if abs(st) < 1e-6: return x
    r = 2 ** (st / 12); n = int(len(x) / r) - 32; p = np.arange(n) * r; i = np.floor(p).astype(int); f = p - i
    c = min(1, 1 / r); out = np.zeros((n, 2)); T = 16
    for k in range(-T + 1, T + 1):
        d = k - f; w = np.sinc(d * c) * c * (.5 + .5 * np.cos(np.pi * d / T))
        out += x[np.clip(i + k, 0, len(x) - 1)] * w[:, None]
    return out


def level(x, sec=.6):
    w = x[: int(sec * SR)]; return np.sqrt((w ** 2).mean()) or 1e-9


def steady(x):
    """Hold the level of a long note after its start, so that a loop doesn't swell or drop every time it comes around."""
    W = int(.4 * SR); p = np.concatenate([[0], np.cumsum((x ** 2).mean(1))]); i = np.arange(len(x)); a, b = np.maximum(0, i - W // 2), np.minimum(len(x), i + W // 2)
    e = np.sqrt((p[b] - p[a]) / (b - a)) + 1e-9; at = int(min(1.0 * SR, len(x) * .2)); on = np.nonzero(e > e.max() * .3)[0][-1]
    g = np.clip(np.median(e[at:on]) / e, .35, 2.8); r = np.clip((i - .1 * SR) / max(at - .1 * SR, 1), 0, 1); return x * (g ** r)[:, None]


def loop(x, end=4.6):
    """Bake a seamless loop: the audio before le fades into the audio before ls."""
    x = steady(x)
    e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(4410) / 4410, 'same')); good = np.nonzero(e > e.max() * .3)[0]
    le = int(min(end * SR, good[-1] - .15 * SR)); X = int(min(.3 * SR, le * .2)); W = 4096; m = x.mean(1)
    a, b = int(max(X + 1, le * .28)), int(le * .5); ref = m[le - W:le]
    c = np.arange(a, b, 7); s = np.array([np.dot(m[i - W:i], ref) / (np.linalg.norm(m[i - W:i]) + 1e-9) for i in c]); ls = int(c[np.argmax(s)])
    t = np.linspace(0, 1, X)[:, None]; corr = max(0, s.max() / (np.linalg.norm(ref) + 1e-9))
    fi, fo = t ** (.5 + .5 * corr), (1 - t) ** (.5 + .5 * corr)
    y = x[: le + int(.15 * SR)].copy(); y[le - X:le] = x[le - X:le] * fo + x[ls - X:ls] * fi; k = len(y) - le; y[le:] = x[ls:ls + k]
    return y, ls / SR, le / SR


def ring(x, sec):
    y = x[: int(sec * SR)].copy(); n = int(len(y) * .35); y[-n:] *= (np.cos(np.linspace(0, np.pi, n)) * .5 + .5)[:, None]; return y


def mp3(x, kbps, mono):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', *(['-ac', '1'] if mono else []), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-f', 'mp3', '-'],
                       input=x.astype(np.float32).tobytes(), capture_output=True, check=True); return p.stdout


def pack(name, zones, kbps=96, mono=False, even=.8):
    """zones: [(key, layer, audio, ls, le, cents)]. Levels are pulled together (even = 1: all the same)."""
    for lay in {z[1] for z in zones}:
        zs = [z for z in zones if z[1] == lay]; ref = np.median([level(z[2]) for z in zs])
        for z in zs: z[2][:] *= (ref / level(z[2])) ** even
        pk = np.percentile([np.abs(z[2]).max() for z in zs], 80)
        for z in zs: z[2][:] *= .7 / pk; np.clip(z[2], -.98, .98, out=z[2])
    zones.sort(key=lambda z: (z[0], z[1]))
    with ThreadPoolExecutor(8) as ex: enc = list(ex.map(lambda z: mp3(z[2], kbps, mono), zones))
    o, meta = 0, []
    for z, e in zip(zones, enc): meta.append({'k': z[0], 'c': round(-z[5], 1), 'l': z[1], 'ls': round(z[3], 5), 'le': round(z[4], 5), 'o': o, 'n': len(e)}); o += len(e)
    h = json.dumps({'zones': meta}, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    with open(os.path.join(OUT, name + '.bin'), 'wb') as f: f.write(struct.pack('<I', len(h)) + h + b''.join(enc))
    print(f'{name:12} {len(zones):3} zones {(o + len(h)) / 1e6:.2f} MB  cents', ' '.join(f'{z[0]}:{z[5]:+.0f}' for z in zones), flush=True)


def files(d, pat, off=0):
    r = {}
    for f in sorted(glob.glob(os.path.join(glob.escape(d), '*'))):
        b = os.path.basename(f)
        if re.search(pat, b) and midi(b) is not None: r.setdefault(midi(b) + off, f)
    return r


def every(keys, step):
    out = []
    for k in sorted(keys):
        if not out or k - out[-1] >= step: out.append(k)
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--vsco'); ap.add_argument('--npm'); ap.add_argument('--only', default=''); a = ap.parse_args()
    V = lambda *p: os.path.join(a.vsco, *p); N = lambda *p: os.path.join(a.npm, *p); os.makedirs(OUT, exist_ok=True)
    fix = lambda x, k: (lambda c, q: c if q > .3 and abs(c) < 60 else 0.0)(*cents(x, k))

    def held(fs, keys=None, layer=1, end=4.6):
        z = []
        for k in keys or fs: x = trim(load(fs[k]), .03); c = fix(x, k); y, ls, le = loop(x, end); z.append([k, layer, y, ls, le, c])
        return z

    def hit(fs, keys=None, layer=1, sec=lambda k: 1.5):
        z = []
        for k in keys or fs: x = trim(load(fs[k])); z.append([k, layer, ring(x, sec(k)), 0, 0, fix(x, k)])
        return z

    def section(parts, keys, sus):
        """One sample per key from several sections: every section that reaches the key plays, retuned to it."""
        z = []
        for k in keys:
            mix = None
            for fs, lo, hi, g in parts:
                if not lo <= k <= hi: continue
                s = min(fs, key=lambda q: abs(q - k)); x = trim(load(fs[s]), .03); x = shift(x, k - s - fix(x, s) / 100); x *= g / level(x, .8 if sus else .3)
                if mix is None: mix = x
                else: n = min(len(mix), len(x)); mix = mix[:n] + x[:n]
            if sus: y, ls, le = loop(mix); z.append([k, 1, y, ls, le, 0.0])
            else: z.append([k, 1, ring(mix, 1.4), 0, 0, 0.0])
        return z

    piano = lambda k: float(np.clip(8 * 2 ** (-(k - 36) / 26), 1.6, 7.5))

    def grand():
        ks = [24, 30, 36, 42, *range(48, 85, 3), 90, 96, 102]; z = []
        for lay, d in ((0, 'piano-mp3-velocity6'), (1, 'piano-mp3-velocity12')):
            fs = {midi(re.sub(r'v\d+', '', os.path.basename(f))): f for f in glob.glob(N(d, 'package', 'audio', '*.mp3'))}; z += hit(fs, [k for k in ks if k in fs], lay, piano)
        return z

    def upright():
        d = V('Keys', 'Upright Piano'); num = dict(re.findall(r'(\d{3})=(\d+)', open(os.path.join(d, 'MappingChart.txt')).read())); fs = {}
        for f in glob.glob(os.path.join(glob.escape(d), 'Player_dyn2_rr1_*.wav')): fs[int(num[f[-7:-4]])] = f
        return hit(fs, every(fs, 4), 1, lambda k: piano(k) * .85)

    S = ('Strings',)
    vln = lambda art, pat: files(V(*S, 'Violin Section', art), pat, 12)
    vla = lambda art, pat: files(V(*S, 'Viola Section', art), pat, 12)
    cel = lambda art, pat: files(V(*S, 'Cello Section', art), pat, 12)
    low = [36, 40, 44, 48, 52, 55, 59, 62, 65, 69, 72, 76, 79, 83, 86, 90]
    strs = lambda vn, va, ce, sus: section([(ce, 24, 62, 1), (va, 52, 72, .7), (vn, 60, 99, 1)], low, sus)
    B = lambda inst, art, pat: files(V('Brass', inst, art), pat, 12)
    bk = [34, 38, 41, 45, 48, 52, 55, 58, 62, 65, 69, 72, 76, 79, 82]
    brs = lambda art, sus, p: section([(B('Tuba', art, p), 24, 45, .8), (B('Tenor Trombone', art, p), 34, 67, 1), (B('F Horn', art, p), 45, 72, .8), (B('Trumpet', art, p.replace('_v2', '_v3')), 57, 90, 1)], bk, sus)

    def pipes():
        fs = {}
        for f in glob.glob(V('Keys', 'Organ', 'Loud', 'Rode_Man3Open_*.wav')): fs[35 + int(f[-6:-4])] = f
        return held(fs, every(fs, 6), 1, 3.2)

    npm = lambda n: files(N(f'tonejs-instrument-{n}-mp3', 'package'), r'\.mp3$')
    jobs = {
        'grand': lambda: pack('grand', grand()), 'upright': lambda: pack('upright', upright()),
        'strings': lambda: pack('strings', strs(vln('susVib', '_v2'), vla('susvib', '_v2'), cel('susvib', '_v3'), True)),
        'spiccato': lambda: pack('spiccato', strs(vln('Spic', '_v2_rr1'), vla('spic', '_v2'), cel('spic', '_v2_RR1'), False)),
        'pizz': lambda: pack('pizz', strs(vln('Pizz', '_v2_rr1'), vla('pizz', '_v2'), cel('pizzT', '_v2_RR1'), False)),
        'tremolo': lambda: pack('tremolo', strs(vln('Trem', '_v2'), vla('trem', '_v2'), cel('trem', '_v2'), True)),
        'violin': lambda: pack('violin', held(files(V(*S, 'Solo Violin', 'Arco Vib'), '_f')), 80, True),
        'brass': lambda: pack('brass', brs('sus', True, '_v2')), 'stabs': lambda: pack('stabs', brs('stac', False, '_v2_rr1')),
        'trumpet': lambda: pack('trumpet', held(B('Trumpet', 'susvib', '_v[23]')), 80, True),
        'horn': lambda: pack('horn', held(B('F Horn', 'sus', '_v[12]')), 80, True),
        'flute': lambda: pack('flute', held(files(V('Woodwinds', 'Flute', 'susvib'), '.', 12)), 80, True),
        'harp': lambda: pack('harp', hit(files(V(*S, 'Harp'), '.'), None, 1, lambda k: 3.5), 80),
        'marimba': lambda: pack('marimba', hit(files(V('Percussion', 'Marimba'), '.', 12), None, 1, lambda k: 1.8), 80, True),
        'glock': lambda: pack('glock', hit(files(V('Percussion', 'Glock'), '.', 12), None, 1, lambda k: 3), 80, True),
        'pipes': lambda: pack('pipes', pipes()),
        'acoustic': lambda: (lambda f: pack('acoustic', hit(f, every(f, 3), 1, lambda k: 3.2), 80))(npm('guitar-acoustic')),
        'electric': lambda: (lambda f: pack('electric', hit(f, every(f, 3), 1, lambda k: 4), 80, True))(npm('guitar-electric')),
        'finger': lambda: pack('finger', hit(npm('bass-electric'), None, 1, lambda k: 3.5), 80, True),
        'double': lambda: pack('double', hit(files(V(*S, 'Solo Contrabass', 'Pizz'), '_rr1', 12), None, 1, lambda k: 2.4), 80, True),
    }
    for n in [x for x in a.only.split(',') if x] or jobs: jobs[n]()


if __name__ == '__main__': main()
