// 사람 조립: 얼굴·머리·옷·손발을 메시로 묶어 관절(몸·머리·두 팔·두 발)에 단다. EP World 와 EP Village 가 같이 쓴다.
// 단위는 World 의 Folk(키 0.9, 눈 높이 0.62): Village 단위(눈 높이 1.172)로 그린 것을 K 배 한다. 기하는 모양·색마다 한 번 만들어 모두가 같이 쓰고, 재질만 사람마다 따로(젖음·붉어짐·반투명).
import * as THREE from 'three';
import { Lump } from './kit.js';
import { BROW, HEAD, LID_Y, drawBrow, drawEars, drawEye, drawHead, drawLid, model } from './face.js';
import { coversEars, drawBeard, drawHair } from './hair.js';
import { HAND, drawArm, drawBody, drawChain, drawFoot, drawGlasses, drawHand, drawSheep } from './wear.js';

export const K = 0.528, HEAD_Y = 0.62, SHOULDER = [0.095, 0.38];
/** 늘어뜨린 손 자리(어깨 기준, s = 1 은 +x 쪽) */
export const handAt = (s) => [s * HAND[0] * K, HAND[1] * K, HAND[2] * K];
const DOWN = new THREE.Vector3(0, -1, 0), REST = new THREE.Vector3(...handAt(1)), LEN = REST.length(), Q = new THREE.Quaternion(), D = new THREE.Vector3();
/** 눈 가운데(머리 기준) */
export const EYES = [-1, 1].map((s) => [s * 0.158 * K, 0.014 * K, 0.33 * K]);

const GEO = new Map();
/** 한 번 만든 기하는 같이 쓴다(지우지 않음). 비었으면 null */
function keep(key, draw, seed = 3) { if (!GEO.has(key)) { const L = new Lump(seed); draw(L); const g = L.pos.length ? L.geometry(K) : null; if (g) g.userData.shared = true; GEO.set(key, g); } return GEO.get(key); }
/** 커스텀한 얼굴의 조각: 막대를 끌면 끝없이 생기니 요즘 쓴 것만 남긴다(지운 것을 아직 쓰고 있으면 three 가 다시 올린다) */
const FACES = new Map(), MANY = 420;
function keepFace(M, key, draw, seed = 3) {
  const full = key + '|' + M.key; if (!M.key) return keep(key, draw, seed); let g = FACES.get(full);
  if (g !== undefined) { FACES.delete(full); FACES.set(full, g); return g; }
  const L = new Lump(seed); L.face = M; draw(L); g = L.pos.length ? L.geometry(K) : null; if (g) g.userData.shared = true; FACES.set(full, g);
  if (FACES.size > MANY) { const [k, old] = FACES.entries().next().value; FACES.delete(k); old?.dispose(); } return g;
}
/** 그릴 때 쓰는 두께(목걸이가 놓일 자리) */
const OFF = { none: 0.006, tank: 0.018, tee: 0.022, hoodie: 0.05, shirt: 0.03, sweat: 0.042, turtle: 0.062, polo: 0.03 }, OFF_OUT = { trench: 0.07, puffer: 0.11, cardigan: 0.07, jumper: 0.085, blazer: 0.07, denim: 0.07, varsity: 0.085 };

/**
 * o = {hair, hc, fr, ln, bd(번호), skin, iris, top, tc, bot, bc, ow, oc, ew, ec, ch, wt, wm, wb} → 부위마다 기하.
 * face 는 얼굴 커스텀(facelook.js, 없으면 기본 얼굴). 이름은 look.js 의 k, 색은 '#rrggbb'
 */
export function shapes(o) {
  const M = model(o.face), J = (...a) => a.join('|'), bare = o.top === 'none' && o.bot === 'none', ears = !coversEars(o.hair, o) && o.ew !== 'sheep', sleeve = [o.top, o.tc, o.ow ?? '', o.oc ?? '', o.skin];
  const mix = (key, draw) => { // 천과 살을 두 기하로
    if (!GEO.has(key)) { const L = new Lump(4), S = new Lump(5); draw(L, S); GEO.set(key, [L, S].map((l) => { const g = l.pos.length ? l.geometry(K) : null; if (g) g.userData.shared = true; return g; })); } return GEO.get(key);
  };
  const body = mix(J('body', ...sleeve, o.bot, o.bc), (L, S) => drawBody(L, o, S));
  const arm = (s) => mix(J('arm', s, ...sleeve, ...(s < 0 ? [o.wt, o.wm, o.wb] : [])), (L, S) => { drawArm(L, s, s < 0 ? o : { ...o, wt: null }, S); for (const l of [L, S]) straighten(l, s); });
  return {
    lidY: M.lidY, mouth: M.mouth, mouthW: M.mouthW,
    head: keepFace(M, J('head', o.skin, ears), (L) => { drawHead(L, o.skin, M); if (ears) drawEars(L, o.skin); }),
    eyes: keepFace(M, J('eyes', o.iris), (L) => { for (const s of [1, -1]) drawEye(L, s, o.iris, M); }),
    lid: [-1, 1].map((s) => keepFace(M, J('lid', s, o.skin), (L) => drawLid(L, s, o.skin, M))),
    brow: [-1, 1].map((s) => keepFace(M, J('brow', s, o.hc), (L) => drawBrow(L, s, o.hc, M))),
    hair: keepFace({ ...M, key: M.hair }, J('hair', o.ew === 'sheep' ? 'sheep' : o.hair, o.hc, o.skin, o.fr, o.ln, o.bd), (L) => { if (o.ew === 'sheep') drawSheep(L); else drawHair(L, o.hair, o.hc, o.skin, o); drawBeard(L, +o.bd || 0, o.hc, o.skin); }, 9),
    frame: !o.ew || o.ew === 'sheep' ? null : keep(J('ew', o.ew, o.ec), (L) => drawGlasses(L, new Lump(), o.ew, o.ec)),
    lens: !o.ew || o.ew === 'sheep' ? null : keep(J('lens', o.ew), (G) => drawGlasses(new Lump(), G, o.ew, '#000000')),
    chain: !o.ch ? null : keep(J('ch', o.ch, o.ow ?? '', o.top), (L) => drawChain(L, o.ch, OFF_OUT[o.ow] ?? OFF[o.top] ?? 0.03)),
    body, arm: [arm(-1), arm(1)],
    hand: [-1, 1].map((s) => keep(J('hand', s, o.skin), (L) => drawHand(L, s, o.skin))),
    foot: keep(J('foot', bare ? o.skin : ''), (L) => { drawFoot(L, bare ? o.skin : null); for (let i = 1; i < L.pos.length; i += 3) L.pos[i] += 0.03; }, 7),
  };
}
/** 팔은 어깨에서 손까지가 -y 가 되게 돌려 둔다: 손이 움직이면 그쪽으로 돌리고 늘인다(reach) */
function straighten(L, s) { const q = new THREE.Quaternion().setFromUnitVectors(D.set(s * REST.x, REST.y, REST.z).normalize(), DOWN), v = new THREE.Vector3(); for (const a of [L.pos, L.nor]) for (let i = 0; i < a.length; i += 3) { v.set(a[i], a[i + 1], a[i + 2]).applyQuaternion(q); a[i] = v.x; a[i + 1] = v.y; a[i + 2] = v.z; } }
/** 팔을 지금 손 자리까지 */
export function reach(arm) { const p = arm.userData.hand.position, l = p.length() || 1e-3; arm.userData.limb.quaternion.setFromUnitVectors(DOWN, D.copy(p).divideScalar(l)); arm.userData.limb.scale.y = l / LEN; }

const NONE = new THREE.BufferGeometry(); NONE.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); NONE.userData.shared = true;
/** 살갗 그늘에 더하는 따뜻한 빛: 하늘·잔디 빛만 받는 면이 잿빛으로 죽지 않게 */
export const GLOW = new THREE.Color().setRGB(0.075, 0.034, 0.018);
/**
 * 관절과 메시. wear(o) 로 갈아입힌다. {root, body, head, armL, armR, footL, footR} 는 예전 Folk 와 같은 이름,
 * armX.children[0] 이 손, lids 는 눈꺼풀(scale.y 0 뜸..1 감음), brows 는 눈썹, mats = {skin, cloth, lens}
 */
export function makeFolk(o, { lambert = false } = {}) {
  const mat = (roughness, x = {}) => (lambert ? new THREE.MeshLambertMaterial({ vertexColors: true, ...x }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...x }));
  const mats = { skin: mat(0.72, { emissive: GLOW.clone() }), cloth: mat(0.78), lens: mat(0.08, { transparent: true, opacity: 0.24, depthWrite: false }) };
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); root.add(body); body.add(head); head.position.y = HEAD_Y;
  const M = (p, mat) => { const m = new THREE.Mesh(NONE, mat); m.castShadow = m.receiveShadow = mat !== mats.lens; m.visible = false; p.add(m); return m; };
  const P = { head: M(head, mats.skin), eyes: M(head, mats.cloth), hair: M(head, mats.cloth), frame: M(head, mats.cloth), lens: M(head, mats.lens), chain: M(body, mats.cloth), cloth: M(body, mats.cloth), flesh: M(body, mats.skin) };
  P.eyes.castShadow = false;
  const lids = [-1, 1].map((s) => { const m = M(head, mats.skin); m.position.y = LID_Y * K; m.scale.y = 0.001; m.castShadow = false; return m; });
  const brows = [-1, 1].map((s) => { const m = M(head, mats.cloth); m.position.set(s * BROW[0] * K, BROW[1] * K, BROW[2] * K); m.userData.y0 = m.position.y; m.castShadow = false; return m; });
  const arm = (s) => { const a = new THREE.Group(), hand = M(a, mats.skin), limb = new THREE.Group(); a.position.set(s * SHOULDER[0], SHOULDER[1], 0); hand.position.set(...handAt(s)); a.add(limb); a.userData = { hand, limb, cloth: M(limb, mats.cloth), flesh: M(limb, mats.skin) }; body.add(a); reach(a); return a; };
  const armL = arm(-1), armR = arm(1), foot = (s) => { const m = M(root, mats.cloth); m.position.set(s * 0.09, 0.035, 0.03); return m; }, footL = foot(-1), footR = foot(1);
  const put = (m, g) => { m.geometry = g ?? NONE; m.visible = !!g; };
  const wear = (l) => {
    const g = shapes(l); for (const k of ['head', 'eyes', 'hair', 'frame', 'lens', 'chain']) put(P[k], g[k]); [P.cloth, P.flesh].forEach((m, i) => put(m, g.body[i])); lids.forEach((m, i) => { m.geometry = g.lid[i]; m.position.y = g.lidY * K; }); brows.forEach((m, i) => put(m, g.brow[i]));
    [armL, armR].forEach((a, i) => { put(a.userData.hand, g.hand[i]); put(a.userData.cloth, g.arm[i][0]); put(a.userData.flesh, g.arm[i][1]); });
    for (const f of [footL, footR]) { put(f, g.foot); f.material = l.top === 'none' && l.bot === 'none' ? mats.skin : mats.cloth; }
  };
  wear(o);
  /** 제복 조각(low/uniform.js)을 몸·머리에 더 단다 */
  const extra = (part, key, draw) => { const m = M(part === 'head' ? head : body, mats.cloth); put(m, keep('x|' + key, draw)); return m; };
  return { extra, root, body, head, armL, armR, footL, footR, lids, brows, parts: P, mats, wear, dispose() { for (const m of Object.values(mats)) m.dispose(); } };
}
/** 걷기·숨쉬기(행인·로비) */
export function stride(f, phase, moving, t) {
  const s = moving ? Math.sin(phase) : 0;
  f.footL.position.set(-0.09, 0.035 + Math.max(0, -s) * 0.04, 0.03 + s * 0.09); f.footR.position.set(0.09, 0.035 + Math.max(0, s) * 0.04, 0.03 - s * 0.09);
  f.armL.rotation.x = s * 0.6; f.armR.rotation.x = -s * 0.6; f.body.rotation.z = s * 0.05;
  f.body.position.y = moving ? Math.abs(Math.cos(phase)) * 0.045 : Math.sin(t * 2.2) * 0.008; if (!moving) f.head.rotation.z = Math.sin(t * 1.3) * 0.04;
}
/** 행인: 같은 모양을 메시 다섯 개(몸·두 팔·두 발)로 합친 것 */
export function makeCrowd(o, mat) {
  const key = 'crowd|' + JSON.stringify(o); let g = GEO.get(key);
  if (!g) {
    const s = shapes(o), T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), up = T(0, HEAD_Y, 0), y = T(0, 0, 0);
    const join = (list) => { const n = list.reduce((a, [q]) => a + (q ? q.attributes.position.count : 0), 0), out = new THREE.BufferGeometry(), A = ['position', 'normal', 'color'].map(() => new Float32Array(n * 3)), v = new THREE.Vector3(); let at = 0;
      for (const [q, m] of list) { if (!q) continue; const c = q.attributes.position.count; for (let i = 0; i < c; i++) { v.fromBufferAttribute(q.attributes.position, i).applyMatrix4(m).toArray(A[0], (at + i) * 3); v.fromBufferAttribute(q.attributes.normal, i).transformDirection(m).toArray(A[1], (at + i) * 3); v.fromBufferAttribute(q.attributes.color, i).toArray(A[2], (at + i) * 3); } at += c; }
      ['position', 'normal', 'color'].forEach((k, i) => out.setAttribute(k, new THREE.BufferAttribute(A[i], 3))); out.userData.shared = true; return out; };
    const limb = (i, sd) => { const q = new THREE.Matrix4().makeRotationFromQuaternion(Q.setFromUnitVectors(DOWN, D.set(...handAt(sd)).normalize())); return join([[s.arm[i][0], q], [s.arm[i][1], q], [s.hand[i], T(...handAt(sd))]]); };
    g = { body: join([[s.head, up], [s.eyes, up], [s.hair, up], [s.frame, up], [s.chain, y], [s.body[0], y], [s.body[1], y], ...[-1, 1].map((sd, i) => [s.brow[i], T(sd * BROW[0] * K, HEAD_Y + BROW[1] * K, BROW[2] * K)])]), armL: limb(0, -1), armR: limb(1, 1), foot: s.foot }; GEO.set(key, g);
  }
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), mesh = (q, p) => { const m = new THREE.Mesh(q, mat); m.castShadow = true; p.add(m); return m; }; root.add(body); body.add(head); mesh(g.body, body);
  const [armL, armR] = [[g.armL, -1], [g.armR, 1]].map(([q, sd]) => { const a = new THREE.Group(); a.position.set(sd * SHOULDER[0], SHOULDER[1], 0); mesh(q, a); body.add(a); return a; }), [footL, footR] = [-1, 1].map(() => { const m = mesh(g.foot, root); m.castShadow = false; return m; });
  return { root, body, head, armL, armR, footL, footR };
}
export { HEAD };
