#!/usr/bin/env python3
"""안경 모델(사용자가 준 Sun_glasses/glasses.mb, Glasses1.obj) → data/glasses/{way,tor}.bin

    python3 -I tools/make-glasses.py <glasses.mb> <Glasses1.obj>

원본은 저장소에 없다. 표준 얼굴(cm, facetrack.js 와 같은 축: x 화면 오른쪽, y 위, z 카메라 쪽)에 맞춰 크기·자리를 옮기고,
관자놀이 폭에 맞게 다리를 벌리고, 꺾인 모서리만 나눈 노멀과 그늘(AO, 광선 48개)을 미리 구워 둔다. 상표 글자는 넣지 않는다.
파일: Uint32×5 [점, 테 인덱스, 코 받침 인덱스, 렌즈 인덱스, 0] · Int16×3 자리(1/2000cm) · Int8×3 노멀 · Uint8 재질(0 앞테 1 금속 2 렌즈 3 다리 4 코 받침) · Uint8 보조(렌즈 = 가운데 0 → 가장자리 255, 나머지 = 그늘) · Uint16 인덱스
"""
import re, struct, sys
import numpy as np


def read_mb(p):  # 마야 바이너리(64비트 IFF)의 MESH 조각: 자리·모서리(꼭짓점 둘)·면(모서리 번호, 윗비트 = 거꾸로/면 끝)
    d = open(p, 'rb').read(); names = [(m.start(), m.group(1).decode()) for m in re.finditer(rb'\x04([\w:]+Shape\d*)\x00', d)]; out = {}
    for m in re.finditer(rb'MESH(?=....\x00\x00\x00\x00)', d, re.S):
        n = struct.unpack('>Q', d[m.end() + 4:m.end() + 12])[0]; b = d[m.end() + 12:m.end() + 12 + n]; kind = b[:b.index(b'\0')]; o = len(kind) + 2
        def arr(t):
            nonlocal o
            c = struct.unpack('>I', b[o:o + 4])[0]; a = np.frombuffer(b[o + 4:o + 4 + 4 * c], t); o += 4 + 4 * c; return a
        v = arr('>f4').reshape(-1, 3).astype(float); e = (arr('>u4').reshape(-1, 2) & 0x7fffffff).astype(int); fs, cur = [], []
        for x in arr('>u4'):
            x = int(x); cur.append(int(e[x & 0x1fffffff][x >> 31]))
            if x & 0x60000000: fs.append(cur); cur = []
        k = [k for a, k in names if a < m.start()][-1]
        if kind == b'ci': v = v * [-1, 1, 1]; fs = [f[::-1] for f in fs]  # 거울 사본
        out.setdefault(k, (v, fs))
    return out


def read_obj(p):
    v, g, r = [], 'x', {}
    for l in open(p, encoding='latin1'):
        w = l.split()
        if not w: continue
        if w[0] == 'v': v.append([float(x) for x in w[1:4]])
        elif w[0] in ('g', 'o') and len(w) > 1: g = w[1]
        elif w[0] == 'f': r.setdefault(g, []).append([int(x.split('/')[0]) - 1 for x in w[1:]])
    o = {}
    for k, fs in r.items():
        ids = sorted({i for f in fs for i in f}); q = {i: j for j, i in enumerate(ids)}; o[k] = (np.array([v[i] for i in ids]), [[q[i] for i in f] for f in fs])
    return o


def comps(n, fs):  # 이어진 덩어리 번호
    p = list(range(n))
    def f(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    for q in fs:
        for x in q[1:]: p[f(x)] = f(q[0])
    return np.array([f(i) for i in range(n)])


sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def fit(v, c, s, zf, tilt, spread):  # 가운데 c, 배율 s, 앞면 z = zf, 살짝 기울이기, 다리 벌리기
    q = (v - c) * s; q[:, 1] += 2.15; q[:, 2] += zf
    y0, dy, dz = 3.55, q[:, 1] - 3.55, q[:, 2] - zf; q[:, 1] = y0 + dy * np.cos(tilt) + dz * np.sin(tilt); q[:, 2] = zf - dy * np.sin(tilt) + dz * np.cos(tilt)
    t = sm(4.4, -1.5, q[:, 2]); q[:, 0] += np.sign(q[:, 0]) * spread * t * (np.abs(q[:, 0]) > 4)
    return q


def bake(parts, out, crease=38):
    V, T, M, A, base = [], [], [], [], 0
    for v, fs, m in parts:
        t = np.array([(f[0], f[k], f[k + 1]) for f in fs for k in range(1, len(f) - 1)]); V.append(v); T.append(t + base); M += [m] * len(t); base += len(v)
    V = np.concatenate(V); T = np.concatenate(T); M = np.array(M)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; N = np.cross(b - a, c - a); ar = np.linalg.norm(N, axis=1); ok = ar > 1e-9; T, M, N, ar = T[ok], M[ok], N[ok], ar[ok]; U = N / ar[:, None]
    # 면끼리 38도 넘게 꺾이면 점을 나눔
    inc = [[] for _ in V]
    for i, t in enumerate(T):
        for k in range(3): inc[t[k]].append((i, k))
    P, NN, MT, src, I = [], [], [], [], np.zeros_like(T); cs = np.cos(np.radians(crease))
    for vi, l in enumerate(inc):
        gs = []
        for i, k in l:
            g = next((g for g in gs if U[i] @ g[0] > cs * np.linalg.norm(g[0]) and M[i] == g[2]), None)
            if g is None: g = [np.zeros(3), [], M[i]]; gs.append(g)
            p, q, r = V[T[i][k]], V[T[i][(k + 1) % 3]], V[T[i][(k + 2) % 3]]; e, f = q - p, r - p; w = np.arccos(np.clip(e @ f / (np.linalg.norm(e) * np.linalg.norm(f) + 1e-12), -1, 1)); g[0] = g[0] + U[i] * w * ar[i] ** .5; g[1].append((i, k))
        for n, l2, m in gs:
            for i, k in l2: I[i][k] = len(P)
            P.append(V[vi]); NN.append(n / (np.linalg.norm(n) + 1e-12)); MT.append(m); src.append(vi)
    P, NN, MT = np.array(P), np.array(NN), np.array(MT); aux = np.zeros(len(P))
    # 그늘: 렌즈를 뺀 면에 막히는 광선 비율
    S = T[M != 2]; a, e1, e2 = V[S[:, 0]].astype('f4'), (V[S[:, 1]] - V[S[:, 0]]).astype('f4'), (V[S[:, 2]] - V[S[:, 0]]).astype('f4'); R = 48; k = np.arange(R) + .5; ph = np.pi * (1 + 5 ** .5) * k; z = np.sqrt(1 - k / R); r = np.sqrt(k / R)
    for i in range(len(P)):
        if MT[i] == 2: continue
        n = NN[i]; t = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); t /= np.linalg.norm(t); D = (np.outer(r * np.cos(ph), t) + np.outer(r * np.sin(ph), np.cross(n, t)) + np.outer(z, n)).astype('f4'); o = (P[i] + n * .012).astype('f4')
        near = np.linalg.norm(a - o, axis=1) < 3.2; A0, E1, E2 = a[near], e1[near], e2[near]; h = np.cross(D[:, None], E2[None]); det = np.einsum('tk,rtk->rt', E1, h); det[np.abs(det) < 1e-9] = 1e-9; s = o - A0; u = np.einsum('tk,rtk->rt', s, h) / det; q = np.cross(s, E1); w = D @ q.T / det; d = np.einsum('tk,tk->t', E2, q) / det
        aux[i] = ((u >= 0) & (w >= 0) & (u + w <= 1) & (d > 1e-3) & (d < 1.6)).any(1).mean()
    # 렌즈 가장자리: 렌즈마다 가운데에서 본 바깥 끝까지의 비율
    for sd in (-1, 1):
        L = np.where((MT == 2) & (P[:, 0] * sd > 0))[0]; q = P[L, :2]; c = (q.max(0) + q.min(0)) / 2; d = q - c; an = np.arctan2(d[:, 1], d[:, 0]); r = np.hypot(*d.T); B = 72; bi = ((an + np.pi) / (2 * np.pi) * B).astype(int) % B; mx = np.array([r[np.isin(bi, [(j - 1) % B, j, (j + 1) % B])].max(initial=1e-3) for j in range(B)]); aux[L] = np.clip(r / mx[bi], 0, 1)
    I = np.concatenate([I[(M != 2) & (M != 4)], I[M == 4], I[M == 2]]); n1, n2, n3 = 3 * ((M != 2) & (M != 4)).sum(), 3 * (M == 4).sum(), 3 * (M == 2).sum()
    assert len(P) < 65536 and np.abs(P).max() < 16
    with open(out, 'wb') as f:
        f.write(struct.pack('<5I', len(P), n1, n2, n3, 0)); f.write(np.round(P * 2000).astype('<i2').tobytes()); f.write(np.round(NN * 127).astype('i1').tobytes()); f.write(MT.astype('u1').tobytes()); f.write(np.round(aux * 255).astype('u1').tobytes()); f.write(b'\0' * (f.tell() % 2)); f.write(I.astype('<u2').tobytes())
    print(out, len(P), 'verts', len(I), 'tris', P.min(0).round(2), P.max(0).round(2))


def temple(v, fs, z):  # 앞테와 한 덩어리인 다리를 면 단위로 나눔(가운데가 z 보다 뒤이면 다리)
    c = comps(len(v), fs); a, b = [], []
    for f in fs:
        w = v[c == c[f[0]]]; (b if np.ptp(w[:, 2]) > 6 or v[f][:, 2].mean() < z else a).append(f)
    return a, b


D = __file__.rsplit('/', 2)[0] + '/data/glasses/'
W = read_mb(sys.argv[1]); F = lambda v: fit(v, [0, -.02, 5.05], 1.47, 6.42, -.03, .55)
v, fs = W['estructura1Shape']; a, b = temple(v, fs, 3.0); f = F(v)
bake([(f, a, 0), (f, b, 3), *[(F(W[k][0]), W[k][1], m) for k, m in (('piezaShape', 1), ('pieza1Shape', 1), ('objShape', 4), ('obj1Shape', 4), ('glassShape', 2), ('glass1Shape', 2))]], D + 'way.bin')
G = read_obj(sys.argv[2]); F = lambda v: fit(v, [-21.65, 6.53, -.41], .352, 6.42, -.03, .75)
v, fs = G['Tortoise_branch_Right']; leg = F(v)  # 다리 둘의 폭이 달라서 한쪽을 거울로
bake([(F(G['Tortoise_Glasses'][0]), G['Tortoise_Glasses'][1], 0), (leg, fs, 3), (leg * [-1, 1, 1], [f[::-1] for f in fs], 3), *[(F(G[k][0]), G[k][1], 2) for k in ('tortoise_left_glass', 'tortoise_right_glass')]], D + 'tor.bin')
