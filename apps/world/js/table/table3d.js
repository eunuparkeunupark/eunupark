// 책상 게임 3D 층: Color Cards·Fruit Bell·오목을 패널이 아니라 책상 위 물건으로 그린다.
// 판정·네트워크는 table.js 그대로. 여기는 공개 상태(pub)와 내 숨긴 정보(priv)만 보고 그리므로 구경꾼도 같은 책상을 본다.
// 조작: 조준(포인터 락이면 화면 가운데, 아니면 누른 자리)한 물건을 클릭 → pick() 이 {a, v, c} 를 돌려준다.
//  · Color Cards: 내 손패(내 자리 앞에 들린 부채) → play, 뽑는 더미 → draw, Wild 색 칩, LAST·PASS 판
//  · Fruit Bell: 내 뒤집힌 더미 → flip, 가운데 종 → ring
//  · 오목: 판의 교차점 → put
//  · 체스: 내 기물 클릭 → 고르기(ui.sel, 로컬), 점 찍힌 칸 클릭 → move
// 카드·판 그림은 캔버스로 그리고 코드마다 텍스처를 캐시한다(디자인: 파랑 #0B5394·빨강 #CC0000·노랑 #FFC929·초록 #6AA84F, 흰 굵은 숫자).
import * as THREE from 'three';
import * as sound from '../sound.js';
import { CATS } from './bell.js';
import { fits } from './cards.js';
import { N as ON } from './omok.js';
import chess, { legal as legalChess } from './chess.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

const TOP = 0.80; // 책상 상판 높이
const COL = { r: '#CC0000', y: '#FFC929', g: '#6AA84F', b: '#0B5394' };
const CW = 0.11, CH = 0.165; // 카드 크기(m)
const FONT = '900 1px Montserrat, Inter, Arial, sans-serif';

// ── 캔버스 그림 ──
function rr(x, cx, cy, w, h, r) { x.beginPath(); x.moveTo(cx + r, cy); x.arcTo(cx + w, cy, cx + w, cy + h, r); x.arcTo(cx + w, cy + h, cx, cy + h, r); x.arcTo(cx, cy + h, cx, cy, r); x.arcTo(cx, cy, cx + w, cy, r); x.closePath(); }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function font(x, px) { x.font = FONT.replace('1px', px + 'px'); }
const TEX = new Map();
function cached(k, make) { let t = TEX.get(k); if (!t) { t = tex(make()); TEX.set(k, t); } return t; }
// 카드 바탕(둥근 사각형 + 회색 2px 테두리). 그림자는 아래 그림자 판이 맡는다
function cardBase(fill) {
  const c = canvas(256, 384), x = c.getContext('2d');
  rr(x, 6, 6, 244, 372, 40); x.fillStyle = fill; x.fill(); x.lineWidth = 8; x.strokeStyle = '#cccccc'; x.stroke();
  return [c, x];
}
const LAB = { S: '⦸', R: '⇄', D: '+2' };
function ccFace(code, red = false) {
  return cached('cc:' + code + (red ? ':r' : ''), () => {
    const wild = code[0] === 'W';
    const [c, x] = cardBase(wild ? '#1d1d1d' : COL[code[0]]);
    if (wild) { // 네 색 조각 원
      const k = ['r', 'y', 'g', 'b'];
      for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(128, 192); x.arc(128, 192, 84, (i * Math.PI) / 2 - Math.PI / 4, ((i + 1) * Math.PI) / 2 - Math.PI / 4); x.closePath(); x.fillStyle = COL[k[i]]; x.fill(); }
    }
    const lab = wild ? (code === 'W4' ? '+4' : 'W') : LAB[code.slice(1)] || code.slice(1);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    font(x, lab.length > 1 ? 120 : 170); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowOffsetY = 6; x.fillText(lab, 128, 200);
    x.shadowColor = 'transparent'; font(x, 44); x.fillText(lab, 48, 52); x.save(); x.translate(208, 332); x.rotate(Math.PI); x.fillText(lab, 0, 0); x.restore();
    if (red) { // 내 차례: 빨간 테두리(빨간 카드는 안쪽 흰 줄로 구분)
      rr(x, 10, 10, 236, 364, 36); x.lineWidth = 16; x.strokeStyle = '#CC0000'; x.stroke();
      if (code[0] === 'r') { rr(x, 21, 21, 214, 342, 28); x.lineWidth = 5; x.strokeStyle = '#ffffff'; x.stroke(); }
    }
    return c;
  });
}
function backFace() {
  return cached('back', () => {
    const [c, x] = cardBase('#2a2a2a');
    rr(x, 30, 30, 196, 324, 26); x.lineWidth = 6; x.strokeStyle = '#555'; x.stroke();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; font(x, 96); x.fillText('EP', 128, 196);
    return c;
  });
}
// Fruit Bell 카드: 흰 카드에 같은 색 고양이 얼굴 n개(cat.js 얼굴처럼 동그란 검은 눈 + 흰 OO 주둥이)
const SPOTS = { 1: [[0.5, 0.52]], 2: [[0.32, 0.3], [0.68, 0.72]], 3: [[0.28, 0.24], [0.5, 0.52], [0.72, 0.8]], 4: [[0.29, 0.28], [0.71, 0.28], [0.29, 0.74], [0.71, 0.74]], 5: [[0.27, 0.22], [0.73, 0.22], [0.5, 0.5], [0.27, 0.8], [0.73, 0.8]] };
function catFace(x, cx, cy, r, col) {
  x.fillStyle = col;
  for (const s of [-1, 1]) { x.beginPath(); x.moveTo(cx + s * r * 0.95, cy - r * 0.25); x.lineTo(cx + s * r * 0.75, cy - r * 1.2); x.lineTo(cx + s * r * 0.2, cy - r * 0.8); x.closePath(); x.fill(); }
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  const dark = col === '#3a3a3a';
  x.fillStyle = dark ? '#ffd23a' : '#111';
  for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * r * 0.4, cy - r * 0.08, r * 0.17, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = '#fff';
  for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * r * 0.2, cy + r * 0.38, r * 0.22, 0, Math.PI * 2); x.fill(); }
}
function bellFace(f, n) {
  return cached(`fb:${f}:${n}`, () => {
    const [c, x] = cardBase('#ffffff');
    for (const [u, v] of SPOTS[n]) catFace(x, 256 * u, 384 * v, n > 3 ? 40 : n > 1 ? 50 : 62, CATS[f].c);
    return c;
  });
}
function countTex(n) { // 장 수 카드(디자인의 흰 카드 겹침 + 굵은 숫자)
  return cached('cnt:' + n, () => {
    const c = canvas(160, 200), x = c.getContext('2d');
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowOffsetX = 3; x.shadowOffsetY = 5; x.shadowBlur = 6;
    for (let i = 2; i >= 0; i--) { rr(x, 14 + i * 9, 12, 120, 168, 20); x.fillStyle = '#fff'; x.fill(); }
    x.shadowColor = 'transparent'; x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle'; font(x, 70); x.fillText(String(n), 92, 98);
    return c;
  });
}
function labelTex(text, bg, fg = '#fff') {
  return cached(`lab:${text}:${bg}`, () => {
    const c = canvas(256, 112), x = c.getContext('2d');
    rr(x, 4, 4, 248, 104, 40); x.fillStyle = bg; x.fill();
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; font(x, 52); x.fillText(text, 128, 60);
    return c;
  });
}
function boardTex() {
  return cached('omok', () => {
    const S = 1024, c = canvas(S, S), x = c.getContext('2d'), m = 92, step = (S - 2 * m) / (ON - 1);
    x.fillStyle = '#D18A45'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(120,70,20,${0.04 + Math.random() * 0.05})`; x.lineWidth = 2 + Math.random() * 6; x.beginPath(); const y = Math.random() * S; x.moveTo(0, y); x.bezierCurveTo(S / 3, y + Math.random() * 30 - 15, (2 * S) / 3, y + Math.random() * 30 - 15, S, y + Math.random() * 20 - 10); x.stroke(); }
    x.strokeStyle = '#2a1a0a'; x.lineWidth = 2.5;
    for (let i = 0; i < ON; i++) { const p = m + i * step; x.beginPath(); x.moveTo(m, p); x.lineTo(S - m, p); x.stroke(); x.beginPath(); x.moveTo(p, m); x.lineTo(p, S - m); x.stroke(); }
    x.fillStyle = '#2a1a0a';
    for (const [a, b] of [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]]) { x.beginPath(); x.arc(m + a * step, m + b * step, 7, 0, Math.PI * 2); x.fill(); }
    font(x, 26); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 26px Inter, Arial, sans-serif';
    for (let i = 0; i < ON; i++) { x.fillText('ABCDEFGHIJKLMNO'[i], m + i * step, m * 0.5); x.fillText(String(i + 1), m * 0.5, m + i * step); }
    return c;
  });
}

// ── 공용 모양 ──
const planeG = new THREE.PlaneGeometry(CW, CH);
const shadowG = new THREE.PlaneGeometry(CW * 1.08, CH * 1.06);
const shadowM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }); shadowM.userData.keep = true;
const MATS = new Map();
function mat(t, dim) {
  const k = t.uuid + (dim ? ':d' : ''); let m = MATS.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.9, envMapIntensity: 0.35, color: dim ? 0x8a8a8a : 0xffffff }); m.userData.keep = true; MATS.set(k, m); }
  return m;
}
// 카드 한 장: 앞면(+z)·뒷면(-z) 두 장을 붙인 Group
function makeCard(front, back = backFace(), dim = false) {
  const g = new THREE.Group();
  const f = new THREE.Mesh(planeG, mat(front, dim)); g.add(f);
  const b = new THREE.Mesh(planeG, mat(back)); b.rotation.y = Math.PI; b.position.z = -0.0006; g.add(b);
  g.userData.front = f; f.castShadow = b.castShadow = false;
  return g;
}
// 바닥에 놓인 카드: 앞면이 위(up=true) 또는 아래
function flatCard(front, up = true) {
  const c = makeCard(front); c.rotation.set(up ? -Math.PI / 2 : Math.PI / 2, 0, 0, 'YXZ');
  const sh = new THREE.Mesh(shadowG, shadowM); sh.position.set(0.004, -0.006, up ? -0.0015 : 0.0015); sh.rotation.y = up ? 0 : Math.PI; c.add(sh);
  return c;
}
// 뒤집힌 더미: 두께가 장 수만큼인 상자 + 맨 위 뒷면
const pileSideM = new THREE.MeshStandardMaterial({ color: 0xe9e9e9, roughness: 0.8 }); pileSideM.userData.keep = true;
function pile(n) {
  const g = new THREE.Group(), h = Math.max(0.004, Math.min(0.05, n * 0.0011));
  const box = new THREE.Mesh(new THREE.BoxGeometry(CW * 0.98, h, CH * 0.98), pileSideM); box.position.y = h / 2; box.castShadow = true; g.add(box);
  const top = flatCard(backFace(), false); top.position.y = h + 0.0008; g.add(top);
  g.userData.h = h; return g;
}
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const spriteOf = (t, w, h) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(w, h, 1); return s; };

export function createTable3D({ scene, camera, me, desks, seatPos }) {
  const V = new Map(); // 책상 d → { game, g(Group), key, anims, ... }
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  const ui = { wild: null, sel: null }; // 내 Wild 색 고르기(로컬)
  let hoverObj = null;
  const mine = document.createElement('div'); mine.className = 'tb-mine'; mine.hidden = true; document.body.appendChild(mine);

  // 자리 틀: 의자 위치·방향(f = 책상 쪽, r = 그 사람의 오른쪽)
  function frame(d, seat) {
    const c = desks[d], s = seatPos(seat); if (!s) return null;
    const fx = Math.sin(s.ry), fz = Math.cos(s.ry);
    return { s, c, fx, fz, rx: -fz, rz: fx, ry: s.ry, at: (fwd, right, y) => new THREE.Vector3(s.x + fx * fwd - fz * right, y, s.z + fz * fwd + fx * right) };
  }
  const anim = (V1, obj, from, dur = 0.35, arc = 0.12, flip = 0, done = null) => { obj.userData.to = obj.position.clone(); obj.userData.rot = obj.rotation.clone(); V1.anims.push({ obj, from: from.clone(), t: 0, dur, arc, flip, done }); obj.position.copy(from); };

  // 다시 지을 때 버리는 것: 캐시하지 않은 모양·재질(텍스처는 캐시라 그대로)
  function clear(v) {
    if (hoverRing.parent) hoverRing.removeFromParent();
    for (const o of [...v.g.children]) {
      v.g.remove(o);
      o.traverse((m) => {
        if (m.geometry && m.geometry !== planeG && m.geometry !== shadowG && !m.userData.keepGeo) m.geometry.dispose();
        for (const x of [].concat(m.material || [])) if (!x.userData.keep) x.dispose();
      });
    }
    v.picks = []; v.anims = [];
  }
  const pickable = (v, obj, act) => { obj.traverse((m) => { if (m.isMesh || m.isSprite) { m.userData.act = act; m.userData.root = obj; } }); v.picks.push(obj); return obj; };

  // ── Color Cards ──
  function buildCards(d, v, p, priv, seatOf, fresh) {
    const s = p.s, C = desks[d], my = s.order.includes(me) && !(s.gone || []).includes(me);
    const act = s.act && s.act.k !== v.lastK ? s.act : null; v.lastK = s.act ? s.act.k : null;
    const handAt = (u) => { const F = frame(d, seatOf(u)); return F ? F.at(0.45, 0, 1.15) : new THREE.Vector3(C.x, 1.1, C.z); };
    // 가운데: 지금 색 고리 + 버린 카드 더미(마지막 8장, 제각각 돌아감)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.175, 40), new THREE.MeshBasicMaterial({ color: COL[s.color], transparent: true, opacity: 0.9 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(C.x, TOP + 0.0015, C.z); v.g.add(ring);
    const total = s.disc.length;
    s.disc.forEach((code, i) => {
      const k = (s.dn || total) - total + i, c = flatCard(ccFace(code));
      c.position.set(C.x + (hash(k) - 0.5) * 0.06, TOP + 0.003 + i * 0.0012, C.z + (hash(k + 9) - 0.5) * 0.06);
      c.rotation.set(-Math.PI / 2, 0, (hash(k + 3) - 0.5) * 1.6, 'YXZ'); v.g.add(c);
      if (i === total - 1 && act && act.a === 'play' && !fresh) { anim(v, c, handAt(act.u), 0.38, 0.18); sound.card(C.x, TOP, C.z); }
    });
    // 뽑는 더미(가운데에서 조금 옆)
    const dk = pile(Math.max(6, Math.round(s.pile / 2))); const F0 = frame(d, seatOf(me)) || frame(d, desks[d].seats[0]);
    const dpos = new THREE.Vector3(C.x + F0.rx * 0.32, TOP, C.z + F0.rz * 0.32); dk.position.copy(dpos); dk.rotation.y = F0.ry + 0.2; v.g.add(dk);
    if (my && s.cur === me && !s.drew) pickable(v, dk, { a: 'draw' });
    if (my && s.cur === me && s.drew) { const ps = spriteOf(labelTex('PASS', '#333'), 0.16, 0.07); ps.position.set(dpos.x, TOP + 0.12, dpos.z); v.g.add(pickable(v, ps, { a: 'pass' })); }
    // 사람마다 손패
    for (const u of s.order) {
      if ((s.gone || []).includes(u)) continue;
      const F = frame(d, seatOf(u)); if (!F) continue;
      const mineHand = u === me && priv && priv.hand;
      const n = mineHand ? priv.hand.length : s.n[u] || 0;
      const fan = new THREE.Group(); fan.rotation.set(mineHand ? -0.62 : -0.3, F.ry + Math.PI, 0, 'YXZ');
      fan.position.copy(mineHand ? F.at(0.64, -0.04, 1.32) : F.at(0.62, 0, 1.22));
      const sp = mineHand ? Math.min(0.06, 0.5 / Math.max(1, n)) : Math.min(0.045, 0.4 / Math.max(1, n));
      for (let i = 0; i < n; i++) {
        const o = i - (n - 1) / 2;
        let c;
        if (mineHand) {
          const code = priv.hand[i], ok = s.cur === me && !p.over && fits(code, s.disc[s.disc.length - 1], s.color) && (!s.drew || i === n - 1);
          c = makeCard(ccFace(code, s.cur === me && !p.over), backFace(), !ok);
          if (ok) pickable(v, c, code[0] === 'W' ? { ui: 'wild', v: i } : { a: 'play', v: i });
          c.userData.hand = true;
        } else c = makeCard(backFace(), backFace());
        c.position.set(o * sp, -Math.abs(o) * o * 0 - o * o * (mineHand ? 0.0016 : 0.0008), i * 0.0015);
        c.rotation.z = -o * (mineHand ? 0.055 : 0.11);
        c.userData.base = c.position.clone(); fan.add(c);
        if (act && act.a === 'draw' && act.u === u && i === n - 1 && !fresh) { const w = fan.worldToLocal(dpos.clone().setY(TOP + 0.05)); c.userData.to = c.position.clone(); v.anims.push({ obj: c, from: w, t: 0, dur: 0.35, arc: 0.1 }); c.position.copy(w); sound.card(dpos.x, TOP, dpos.z, 0.7); }
      }
      v.g.add(fan);
      if (u !== me) { const cs = spriteOf(countTex(n), 0.22, 0.275); cs.position.copy(F.at(0.05, -0.42, 1.95)); v.g.add(cs); }
      if (u === s.cur && !p.over) { const tr = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 32), new THREE.MeshBasicMaterial({ color: 0xcc0000, transparent: true, opacity: 0.85 })); tr.rotation.x = -Math.PI / 2; tr.position.copy(F.at(0.95, 0, TOP + 0.002)); v.g.add(tr); }
    }
    // LAST 판(한 장 남은 사람에게만)
    if (my && s.last === me) { const ls = spriteOf(labelTex('LAST!', '#CC0000'), 0.2, 0.088); const F = frame(d, seatOf(me)); ls.position.copy(F.at(0.68, 0.02, 1.5)); v.g.add(pickable(v, ls, { a: 'last' })); }
    // Wild 색 칩
    if (my && ui.wild != null && s.cur === me) {
      const F = frame(d, seatOf(me));
      ['r', 'y', 'g', 'b'].forEach((col, i) => {
        const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 28), new THREE.MeshStandardMaterial({ color: COL[col], roughness: 0.4 }));
        chip.rotation.x = -0.9; chip.rotation.order = 'YXZ'; chip.rotation.y = F.ry;
        chip.position.copy(F.at(1.2, (i - 1.5) * 0.11, TOP + 0.16)); v.g.add(pickable(v, chip, { a: 'play', v: ui.wild, c: col }));
      });
    } else if (s.cur !== me) ui.wild = null;
  }

  // ── Fruit Bell ──
  const BK = 1.7; // 종 게임 카드는 크게(책상 건너편에서도 고양이가 보이게)
  let bellMesh = null;
  function bellObj() {
    const g = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.35, metalness: 0.2 }), grey = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.25, metalness: 0.6 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.035, 36), black); base.position.y = 0.0175; g.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), grey); dome.scale.y = 0.6; dome.position.y = 0.035; g.add(dome);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.03, 24), black); btn.position.y = 0.105; g.add(btn);
    g.userData.btn = btn; g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    return g;
  }
  function buildBell(d, v, p, priv, seatOf, fresh) {
    const s = p.s, C = desks[d];
    const act = s.act && s.act.k !== v.lastK ? s.act : null; v.lastK = s.act ? s.act.k : null;
    const b = bellObj(); b.scale.setScalar(1.45); b.position.set(C.x, TOP, C.z); v.g.add(b); v.bell = b;
    if (s.order.includes(me) && !s.outs.includes(me)) pickable(v, b, { a: 'ring' });
    if (s.ring && s.ring !== v.ringSeen) { if (v.ringSeen != null && !fresh) { v.press = 0.25; sound.bell(C.x, TOP + 0.1, C.z); } v.ringSeen = s.ring; }
    for (const u of s.order) {
      const F = frame(d, seatOf(u)); if (!F) continue;
      const out = s.outs.includes(u);
      // 뒤집힌 더미(그 사람 앞, 오른쪽으로 조금) + 앞면 카드(책상 가운데 쪽)
      const dn = pile(s.n[u] || 0); dn.scale.set(BK, 1, BK); dn.position.copy(F.at(0.95, 0.32, TOP)); dn.rotation.y = F.ry; dn.visible = (s.n[u] || 0) > 0; v.g.add(dn);
      if (u === me && s.cur === me && !out) {
        pickable(v, dn, { a: 'flip' });
        // 내 차례: 내 더미 윗면 둘레 빨간 테두리
        const fm = new THREE.MeshBasicMaterial({ color: 0xcc0000 }), h = dn.userData.h + 0.002, w = CW * 0.98 + 0.012, l = CH * 0.98 + 0.012;
        for (const [a, b2, x, z] of [[w, 0.008, 0, l / 2], [w, 0.008, 0, -l / 2], [0.008, l, w / 2, 0], [0.008, l, -w / 2, 0]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(a, 0.003, b2), fm); e.position.set(x, h, z); dn.add(e); }
      }
      const top = s.top[u];
      if (top) {
        const c = flatCard(bellFace(top[0], top[1])); c.scale.setScalar(BK); c.position.copy(F.at(1.12, 0, TOP + 0.003)); c.rotation.set(-Math.PI / 2, F.ry + Math.PI, 0, 'YXZ'); v.g.add(c);
        if (act && act.a === 'flip' && act.u === u && !fresh) { anim(v, c, dn.position.clone().setY(TOP + 0.04), 0.3, 0.1, Math.PI); sound.card(c.position.x, TOP, c.position.z); }
        if ((s.upn[u] || 0) > 1) { const under = flatCard(backFace(), false); under.scale.setScalar(BK); under.position.copy(F.at(1.12, 0, TOP + 0.0015)); under.rotation.set(Math.PI / 2, F.ry + 0.15, 0, 'YXZ'); v.g.add(under); }
      }
      if (u !== me) { const cs = spriteOf(countTex(s.n[u] || 0), 0.22, 0.275); cs.position.copy(F.at(0.05, -0.42, 1.95)); v.g.add(cs); }
      if (u === s.cur && !p.over) { const tr = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 32), new THREE.MeshBasicMaterial({ color: 0xcc0000, transparent: true, opacity: 0.85 })); tr.rotation.x = -Math.PI / 2; tr.scale.setScalar(1.5); tr.position.copy(F.at(0.95, 0.32, TOP + 0.002)); v.g.add(tr); }
    }
    // 종을 맞게 친 사람: 모두의 앞면 카드가 그 사람 더미로 쓸려 간다
    if (act && act.a === 'take' && !fresh) {
      const F = frame(d, seatOf(act.u));
      if (F) for (let i = 0; i < 4; i++) { const c = flatCard(backFace(), false); c.scale.setScalar(BK); const to = F.at(0.95, 0.32, TOP + 0.03); c.position.copy(to); c.rotation.set(Math.PI / 2, F.ry, 0, 'YXZ'); v.g.add(c); anim(v, c, new THREE.Vector3(C.x + (hash(i) - 0.5) * 0.5, TOP + 0.02, C.z + (hash(i + 5) - 0.5) * 0.5), 0.45, 0.15, 0, () => (c.visible = false)); }
    }
  }

  // ── 오목 ──
  const stoneG = new THREE.SphereGeometry(0.026, 20, 10); stoneG.scale(1, 0.42, 1); stoneG.userData = {};
  const stoneM = [null, new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 }), new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.35 })]; stoneM[1].userData.keep = stoneM[2].userData.keep = true;
  const BS = 1.06, BM = BS * (92 / 1024), STEP = (BS - 2 * BM) / (ON - 1);
  function buildOmok(d, v, p, priv, seatOf, fresh) {
    const s = p.s, C = desks[d], b = s.b;
    const ms = seatOf(me), F0 = frame(d, desks[d].seats.includes(ms) ? ms : desks[d].seats[0]); // 판 글자가 내 자리에서 바로 보이게
    const board = new THREE.Group(); board.position.set(C.x, TOP, C.z); board.rotation.y = F0.ry + Math.PI; v.g.add(board); v.board = board;
    const wood = new THREE.Mesh(new THREE.BoxGeometry(BS, 0.035, BS), [0, 0, new THREE.MeshStandardMaterial({ map: boardTex(), roughness: 0.7 }), 0, 0, 0].map((m) => m || new THREE.MeshStandardMaterial({ color: 0xa8692e, roughness: 0.8 })));
    wood.position.y = 0.0175; wood.castShadow = wood.receiveShadow = true; board.add(wood);
    const top = 0.036, cell = (i) => [-BS / 2 + BM + (i % ON) * STEP, -BS / 2 + BM + Math.floor(i / ON) * STEP];
    const my = s.order.includes(me), myTurn = my && s.cur === me && !p.over;
    if (myTurn) { // 내 차례: 판 둘레 빨간 테두리
      const fm = new THREE.MeshBasicMaterial({ color: 0xcc0000 });
      for (const [w, dd, x, z] of [[BS + 0.03, 0.022, 0, BS / 2 + 0.004], [BS + 0.03, 0.022, 0, -BS / 2 - 0.004], [0.022, BS, BS / 2 + 0.004, 0], [0.022, BS, -BS / 2 - 0.004, 0]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, dd), fm); e.position.set(x, top + 0.002, z); board.add(e); }
      board.userData.hit = wood; pickable(v, wood, { omok: true });
    }
    const act = s.act && s.act.k !== v.lastK ? s.act : null; v.lastK = s.act ? s.act.k : null;
    for (let i = 0; i < b.length; i++) {
      const c = +b[i]; if (!c) continue;
      const st = new THREE.Mesh(stoneG, stoneM[c]); st.userData.keepGeo = true; st.castShadow = true; const [x, z] = cell(i); st.position.set(x, top + 0.011, z); board.add(st);
      if (i === s.last) {
        const dot = new THREE.Mesh(new THREE.CircleGeometry(0.007, 12), new THREE.MeshBasicMaterial({ color: 0xcc0000 })); dot.rotation.x = -Math.PI / 2; dot.position.set(x, top + 0.0226, z); board.add(dot);
        if (act && !fresh) { // 그 사람의 알 통에서 손으로 집어 올려 놓는다
          const F = frame(d, seatOf(act.u)); if (F) { const from = board.worldToLocal(F.at(0.75, 0.38, TOP + 0.12)); anim(v, st, from, 0.5, 0.18, 0, () => sound.stone(C.x, TOP, C.z)); dot.visible = false; v.anims[v.anims.length - 1].show = dot; }
        }
      }
    }
    // 알 통(각자 오른손 쪽)
    s.order.forEach((u, k) => {
      const F = frame(d, seatOf(u)); if (!F) return;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.06, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0x6b4220, roughness: 0.6, side: THREE.DoubleSide }));
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), bowl.material); bottom.rotation.x = -Math.PI / 2; bottom.position.y = -0.028; bowl.add(bottom);
      for (let j = 0; j < 9; j++) { const st = new THREE.Mesh(stoneG, stoneM[k + 1]); st.userData.keepGeo = true; st.position.set((hash(j + k * 20) - 0.5) * 0.08, 0.005 + (j % 3) * 0.008, (hash(j + 40 + k * 20) - 0.5) * 0.08); st.rotation.set(hash(j) - 0.5, 0, hash(j + 2) - 0.5); bowl.add(st); }
      bowl.position.copy(F.at(0.78, 0.4, TOP + 0.03)); v.g.add(bowl);
    });
    v.omokCell = cell; v.omokTop = top; v.b = b;
  }
  // ── 체스 ──
  const CBS = 0.92, CBM = CBS * (64 / 1024), CSQ = (CBS - 2 * CBM) / 8;
  const flatSq = new THREE.PlaneGeometry(CSQ, CSQ); flatSq.rotateX(-Math.PI / 2); flatSq.userData = {};
  const dotG = new THREE.CircleGeometry(CSQ * 0.16, 20); dotG.rotateX(-Math.PI / 2);
  const capG = new THREE.RingGeometry(CSQ * 0.38, CSQ * 0.47, 32); capG.rotateX(-Math.PI / 2);
  const hlM = (c, o) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }); m.userData.keep = true; return m; };
  const M_LAST = hlM(0xf6e27a, 0.45), M_SEL = hlM(0xf2c200, 0.6), M_CHK = hlM(0xe03030, 0.6), M_DOT = hlM(0x1a1a1a, 0.32), M_HOV = hlM(0xffffff, 0.28);
  const hoverSq = new THREE.Mesh(flatSq, M_HOV); hoverSq.visible = false; hoverSq.userData.keepGeo = true;
  function chessBoardTex(flip) {
    return cached('chess:' + (flip ? 'b' : 'w'), () => {
      const S = 1024, c = canvas(S, S), x = c.getContext('2d'), m = 64, q = (S - 2 * m) / 8;
      x.fillStyle = '#5a3618'; x.fillRect(0, 0, S, S);
      for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { x.fillStyle = (r + k) % 2 ? '#a8703f' : '#efdcb4'; x.fillRect(m + k * q, m + r * q, q, q); }
      for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(90,50,15,${0.03 + Math.random() * 0.04})`; x.lineWidth = 1 + Math.random() * 4; x.beginPath(); const y = Math.random() * S; x.moveTo(0, y); x.bezierCurveTo(S / 3, y + Math.random() * 30 - 15, (2 * S) / 3, y + Math.random() * 30 - 15, S, y + Math.random() * 20 - 10); x.stroke(); }
      x.strokeStyle = '#2b180a'; x.lineWidth = 4; x.strokeRect(m, m, S - 2 * m, S - 2 * m);
      x.fillStyle = '#f3e6c8'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 30px Inter, Arial, sans-serif';
      for (let i = 0; i < 8; i++) {
        x.fillText('abcdefgh'[flip ? 7 - i : i], m + (i + 0.5) * q, S - m * 0.5);
        x.fillText(String(flip ? i + 1 : 8 - i), m * 0.5, m + (i + 0.5) * q);
      }
      return c;
    });
  }
  // 기물 모양(Staunton 풍): 회전체 프로필(곡선 구간은 2차 베지어로 매끈하게) + 룩 성벽·퀸 왕관 구슬·킹 십자·나이트 말머리(둥근 모서리 압출).
  // 바닥엔 초록 펠트. 종류마다 한 번만 만든다
  const PIECE = {};
  const qb = (a, c, b, n = 8) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
  const arcP = (cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [Math.cos(a) * r, cy + Math.sin(a) * r]; });
  const FOOT = [[0, 0], [0.036, 0], ...qb([0.036, 0], [0.0395, 0.001], [0.0392, 0.0055], 5), ...qb([0.0392, 0.0055], [0.039, 0.009], [0.035, 0.0095], 4),
    ...qb([0.035, 0.0095], [0.03, 0.01], [0.03, 0.0145], 5), [0.0315, 0.0155], ...qb([0.0315, 0.0155], [0.0322, 0.018], [0.028, 0.019], 4)];
  function pieceGeo(k) {
    if (PIECE[k]) return PIECE[k];
    const L = (pts, seg = 44, p0 = 0, pl = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), seg, p0, pl);
    const ball = (y, r) => { const s = new THREE.SphereGeometry(r, 24, 16); s.translate(0, y, 0); return s; };
    const parts = [];
    if (k === 'p') parts.push(L([...FOOT, ...qb([0.028, 0.019], [0.0125, 0.023], [0.0115, 0.04], 10), [0.0195, 0.0415], ...qb([0.0195, 0.0415], [0.0215, 0.0435], [0.0195, 0.0455], 4), [0.011, 0.047], ...arcP(0.0605, 0.0148, -1.2, Math.PI / 2, 14)]));
    if (k === 'r') {
      parts.push(L([...FOOT, ...qb([0.028, 0.019], [0.021, 0.03], [0.0195, 0.052], 10), [0.026, 0.0545], ...qb([0.026, 0.0545], [0.028, 0.0565], [0.026, 0.0585], 4), [0.0225, 0.06],
        ...qb([0.0225, 0.06], [0.0255, 0.062], [0.0262, 0.068], 6), [0.0262, 0.079], [0.0175, 0.079], [0.0175, 0.074], [0, 0.074]]));
      for (let i = 0; i < 5; i++) parts.push(L([[0.0175, 0.0788], [0.0262, 0.0788], [0.0262, 0.0875], [0.0175, 0.0875], [0.0175, 0.0788]], 6, (i * Math.PI * 2) / 5, 0.78));
    }
    if (k === 'b') {
      parts.push(L([...FOOT, ...qb([0.028, 0.019], [0.0135, 0.025], [0.0105, 0.052], 12), [0.0205, 0.0535], ...qb([0.0205, 0.0535], [0.0225, 0.0555], [0.0205, 0.0575], 4), [0.012, 0.059],
        [0.014, 0.061], ...qb([0.014, 0.061], [0.026, 0.074], [0.0045, 0.0975], 14), [0.0035, 0.099], ...arcP(0.1035, 0.0055, -1.1, Math.PI / 2, 8)]));
    }
    if (k === 'q') {
      parts.push(L([...FOOT, ...qb([0.028, 0.019], [0.0165, 0.026], [0.0115, 0.066], 12), [0.0225, 0.0675], ...qb([0.0225, 0.0675], [0.0245, 0.0695], [0.0225, 0.0715], 4), [0.0135, 0.0735],
        ...qb([0.0135, 0.0735], [0.0135, 0.088], [0.0245, 0.0955], 10), [0.0228, 0.0975], ...qb([0.0228, 0.0975], [0.012, 0.096], [0.0, 0.101], 8)]));
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const s = new THREE.SphereGeometry(0.0042, 12, 8); s.translate(Math.cos(a) * 0.0232, 0.0985, Math.sin(a) * 0.0232); parts.push(s); }
      parts.push(ball(0.1075, 0.0068));
    }
    if (k === 'k') {
      parts.push(L([...FOOT, ...qb([0.028, 0.019], [0.0175, 0.026], [0.0125, 0.07], 12), [0.0235, 0.0715], ...qb([0.0235, 0.0715], [0.0255, 0.0735], [0.0235, 0.0755], 4), [0.0145, 0.0775],
        ...qb([0.0145, 0.0775], [0.0145, 0.091], [0.0232, 0.0975], 10), [0.021, 0.0995], ...qb([0.021, 0.0995], [0.014, 0.1055], [0.0, 0.1065], 8)]));
      parts.push(ball(0.1085, 0.0055));
      const v = new THREE.BoxGeometry(0.0075, 0.03, 0.0075); v.translate(0, 0.124, 0); parts.push(v);
      const h = new THREE.BoxGeometry(0.023, 0.0075, 0.0075); h.translate(0, 0.127, 0); parts.push(h);
    }
    if (k === 'n') { // 받침 + 말머리(+x 가 코)
      parts.push(L([...FOOT, ...qb([0.028, 0.019], [0.027, 0.023], [0.024, 0.0245], 4), [0, 0.0245]]));
      const s = new THREE.Shape(), Q = (c, b) => s.quadraticCurveTo(c[0], c[1], b[0], b[1]);
      s.moveTo(-0.021, 0); s.lineTo(0.019, 0); Q([0.022, 0.012], [0.0135, 0.021]); Q([0.012, 0.029], [0.029, 0.034]); Q([0.04, 0.038], [0.035, 0.047]);
      Q([0.031, 0.054], [0.02, 0.0545]); Q([0.014, 0.058], [0.0105, 0.068]); s.lineTo(0.0075, 0.081); Q([0.003, 0.076], [0.0005, 0.0705]);
      Q([-0.012, 0.068], [-0.0175, 0.054]); Q([-0.03, 0.027], [-0.021, 0]);
      const e = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.0055, bevelSize: 0.0045, bevelSegments: 5, curveSegments: 18 });
      e.translate(0, 0.023, -0.006); parts.push(e);
      // 갈기: 목 뒤를 따라 얇은 능선
      const m = new THREE.Shape(); m.moveTo(-0.019, 0.004); m.quadraticCurveTo(-0.027, 0.03, -0.015, 0.056); m.lineTo(-0.011, 0.054); m.quadraticCurveTo(-0.02, 0.03, -0.014, 0.004);
      const me = new THREE.ExtrudeGeometry(m, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 10 });
      me.translate(-0.002, 0.023, -0.003); parts.push(me);
      for (const z of [-0.0115, 0.0115]) { const eye = new THREE.SphereGeometry(0.0028, 10, 8); eye.scale(1, 1, 0.5); eye.translate(0.016, 0.0745, z); parts.push(eye); } // 눈 볼록
    }
    const g = mergeGeometries(parts.map((x) => { const n = x.index ? x.toNonIndexed() : x; n.deleteAttribute('uv'); return n; }), false);
    g.computeVertexNormals(); g.userData = {};
    return (PIECE[k] = g);
  }
  const feltG = new THREE.CylinderGeometry(0.0355, 0.0355, 0.0016, 36); feltG.translate(0, 0.0006, 0); feltG.userData = {};
  const pieceM = [new THREE.MeshStandardMaterial({ color: 0xf4ecdc, roughness: 0.24, envMapIntensity: 1.1 }), new THREE.MeshStandardMaterial({ color: 0x1d1a18, roughness: 0.2, envMapIntensity: 1.2 }), new THREE.MeshStandardMaterial({ color: 0x1f5a34, roughness: 1 })];
  for (const m of pieceM) m.userData.keep = true;
  function pieceMesh(p, faceZ) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(pieceGeo(p.toLowerCase()), pieceM[p === p.toUpperCase() ? 0 : 1]); m.userData.keepGeo = true; m.castShadow = true; g.add(m);
    const f = new THREE.Mesh(feltG, pieceM[2]); f.userData.keepGeo = true; g.add(f);
    if (p.toLowerCase() === 'n') m.rotation.y = faceZ < 0 ? Math.PI / 2 : -Math.PI / 2; // 코가 상대 쪽
    return g;
  }
  function buildChess(d, v, p, priv, seatOf, fresh) {
    const s = p.s, C = desks[d];
    const ms = seatOf(me), F0 = frame(d, desks[d].seats.includes(ms) ? ms : desks[d].seats[0]);
    const flip = s.order[1] === me; // 흑이면 판을 뒤집어 내 기물이 앞에 오게
    const board = new THREE.Group(); board.position.set(C.x, TOP, C.z); board.rotation.y = F0.ry + Math.PI; v.g.add(board); v.board = board;
    const wood = new THREE.Mesh(new THREE.BoxGeometry(CBS, 0.03, CBS), [0, 0, new THREE.MeshStandardMaterial({ map: chessBoardTex(flip), roughness: 0.55 }), 0, 0, 0].map((m) => m || new THREE.MeshStandardMaterial({ color: 0x4a2c12, roughness: 0.7 })));
    wood.position.y = 0.015; wood.castShadow = wood.receiveShadow = true; board.add(wood);
    const top = 0.0302;
    const xz = (i) => { let r = i >> 3, c = i & 7; if (flip) { r = 7 - r; c = 7 - c; } return [-CBS / 2 + CBM + (c + 0.5) * CSQ, -CBS / 2 + CBM + (r + 0.5) * CSQ]; };
    const mark = (i, m, g = flatSq, dy = 0.0008) => { const o = new THREE.Mesh(g, m); o.userData.keepGeo = true; const [x, z] = xz(i); o.position.set(x, top + dy, z); board.add(o); return o; };
    const my = s.order.includes(me), myTurn = my && s.cur === me && !p.over;
    if (myTurn) {
      const fm = new THREE.MeshBasicMaterial({ color: 0xcc0000 });
      for (const [w, dd, x, z] of [[CBS + 0.03, 0.022, 0, CBS / 2 + 0.004], [CBS + 0.03, 0.022, 0, -CBS / 2 - 0.004], [0.022, CBS, CBS / 2 + 0.004, 0], [0.022, CBS, -CBS / 2 - 0.004, 0]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, dd), fm); e.position.set(x, top + 0.002, z); board.add(e); }
    }
    if (my && !p.over) pickable(v, wood, { chess: true });
    if (s.last) for (const i of s.last) mark(i, M_LAST);
    if (s.check && !p.over) { const k = s.b.indexOf(s.turn === 0 ? 'K' : 'k'); if (k >= 0) mark(k, M_CHK, flatSq, 0.0012); }
    // 고른 기물과 갈 수 있는 칸
    if (!myTurn) ui.sel = null;
    if (myTurn && ui.sel != null) {
      const mv = legalChess(chess.pos(s)).filter(([f]) => f === ui.sel);
      if (!mv.length && !s.b[ui.sel]) ui.sel = null;
      else { mark(ui.sel, M_SEL, flatSq, 0.0012); for (const [, t] of mv) mark(t, M_DOT, s.b[t] !== '.' || (s.b[ui.sel].toLowerCase() === 'p' && t === s.ep) ? capG : dotG, 0.0016); }
    }
    const act = s.act && s.act.k !== v.lastK ? s.act : null; v.lastK = s.act ? s.act.k : null;
    const dirW = flip ? 1 : -1; // 백 기물이 보는 방향(판 로컬 z)
    for (let i = 0; i < 64; i++) {
      const c = s.b[i]; if (c === '.') continue;
      const m = pieceMesh(c, c === c.toUpperCase() ? dirW : -dirW); const [x, z] = xz(i); m.position.set(x, top, z); board.add(m);
      if (act && !fresh && i === act.t) { const [fx, fz] = xz(act.f); anim(v, m, new THREE.Vector3(fx, top, fz), 0.45, 0.07, 0, () => sound.stone(C.x, TOP, C.z)); }
    }
    // 잡힌 기물: 잡은 쪽 오른손 옆에 줄지어
    const caps = s.caps || '';
    const side = (w) => [...caps].filter((ch) => (ch === ch.toUpperCase()) !== w); // w=true: 백이 잡은 흑 기물
    for (const w of [true, false]) {
      const list = side(w), near = w !== flip; // 내 쪽(앞)이면 +z
      list.forEach((ch, j) => {
        const m = pieceMesh(ch, near ? -1 : 1); m.scale.setScalar(0.62);
        const x = (near ? 1 : -1) * (CBS / 2 + 0.045 + (j >> 3) * 0.045), z = (near ? 1 : -1) * (CBS / 2 - 0.04 - (j & 7) * 0.05);
        m.position.set(x, 0, z); board.add(m);
      });
    }
    v.chessIndex = (point) => { const l = board.worldToLocal(point.clone()); let c = Math.floor((l.x + CBS / 2 - CBM) / CSQ), r = Math.floor((l.z + CBS / 2 - CBM) / CSQ); if (c < 0 || c > 7 || r < 0 || r > 7) return -1; if (flip) { r = 7 - r; c = 7 - c; } return r * 8 + c; };
    v.chessXZ = xz; v.chessTop = top;
  }
  // 오목 교차점 고르기: 판 윗면에 맞은 점 → 가장 가까운 칸
  function omokIndex(v, point) {
    const l = v.board.worldToLocal(point.clone()), x = Math.round((l.x + BS / 2 - BM) / STEP), z = Math.round((l.z + BS / 2 - BM) / STEP);
    if (x < 0 || x >= ON || z < 0 || z >= ON) return -1;
    return z * ON + x;
  }
  const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0035, 8, 28), new THREE.MeshBasicMaterial({ color: 0xcc0000 })); hoverRing.rotation.x = -Math.PI / 2; hoverRing.visible = false;

  // ── 매 상태: 책상 하나를 다시 짓는다(바뀐 경우만) ──
  function sync(d, p, priv, seatOf) {
    let v = V.get(d);
    const show = p && (p.phase === 'play' || p.phase === 'over') && p.s && ['cards', 'bell', 'omok', 'chess'].includes(p.game);
    if (!show) { if (v) { clear(v); scene.remove(v.g); V.delete(d); if (v.board === hoverRing.parent) hoverRing.removeFromParent(); } if (d === ui.selD) ui.sel = null; return; }
    const key = JSON.stringify([p.game, p.phase, { ...p.s, left: 0, until: 0 }, priv, ui.wild, ui.sel, p.players]);
    const fresh = !v || v.game !== p.game || v.players !== JSON.stringify(p.players);
    if (!v) { v = { g: new THREE.Group(), picks: [], anims: [], lastK: null }; scene.add(v.g); V.set(d, v); }
    if (v.key === key) return;
    // 진행 중인 애니메이션은 끝 위치로 보낸다
    for (const a of v.anims) { if (a.obj.userData.to) a.obj.position.copy(a.obj.userData.to); if (a.done) a.done(); }
    if (fresh) { v.lastK = p.s.act ? p.s.act.k : null; v.ringSeen = p.s.ring ?? null; }
    v.key = key; v.over = p.phase === 'over'; v.game = p.game; v.players = JSON.stringify(p.players);
    clear(v); hoverObj = null;
    if (p.game === 'cards') buildCards(d, v, p, priv, seatOf, fresh);
    else if (p.game === 'bell') buildBell(d, v, p, priv, seatOf, fresh);
    else if (p.game === 'chess') buildChess(d, v, p, priv, seatOf, fresh);
    else buildOmok(d, v, p, priv, seatOf, fresh);
  }

  function update(dt, myDesk, p) {
    for (const v of V.values()) {
      for (let i = v.anims.length - 1; i >= 0; i--) {
        const a = v.anims[i]; a.t += dt; const u = Math.min(1, a.t / a.dur), e = u * u * (3 - 2 * u), to = a.obj.userData.to;
        if (to) { a.obj.position.lerpVectors(a.from, to, e); a.obj.position.y += Math.sin(u * Math.PI) * a.arc; }
        if (a.flip && a.obj.userData.rot) { a.obj.rotation.copy(a.obj.userData.rot); a.obj.rotation.x += (1 - e) * a.flip; }
        if (u >= 1) { if (a.flip && a.obj.userData.rot) a.obj.rotation.copy(a.obj.userData.rot); if (a.show) a.show.visible = true; if (a.done) a.done(); v.anims.splice(i, 1); }
      }
      if (v.bell && v.press > 0) { v.press = Math.max(0, v.press - dt); v.bell.userData.btn.position.y = 0.105 - Math.sin((v.press / 0.25) * Math.PI) * 0.02; }
    }
    // 내 남은 장 수(Fruit Bell): 왼쪽 아래 더미 그림
    const s = p && p.s, show = myDesk >= 0 && p && p.phase === 'play' && p.game === 'bell' && s.order.includes(me);
    mine.hidden = !show;
    if (show) { const n = String(s.n[me] || 0); if (mine.textContent !== n) mine.textContent = n; }
  }

  // ── 조준·클릭 ──
  function cast(d, ndc) {
    const v = V.get(d); if (!v || v.over || !v.picks.length) return null;
    v2.set(ndc.x, ndc.y); ray.setFromCamera(v2, camera);
    const hits = ray.intersectObjects(v.picks, true);
    for (const h of hits) if (h.object.userData.act) return { v, act: h.object.userData.act, obj: h.object.userData.root, point: h.point };
    return null;
  }
  // 조준한 물건 강조: 손패 카드는 솟고, 나머지는 살짝 커진다. 오목은 교차점에 빨간 고리
  function hover(d, ndc) {
    const h = d >= 0 && ndc ? cast(d, ndc) : null;
    let target = null;
    if (h && h.act.omok) {
      const i = omokIndex(h.v, h.point);
      if (i >= 0 && !+(h.v.b || '')[i]) { const [x, z] = h.v.omokCell(i); if (hoverRing.parent !== h.v.board) h.v.board.add(hoverRing); hoverRing.position.set(x, h.v.omokTop + 0.003, z); hoverRing.visible = true; } else hoverRing.visible = false;
    } else if (h && h.act.chess) {
      hoverRing.visible = false;
      const i = h.v.chessIndex(h.point);
      if (i >= 0) { const [x, z] = h.v.chessXZ(i); if (hoverSq.parent !== h.v.board) h.v.board.add(hoverSq); hoverSq.position.set(x, h.v.chessTop + 0.002, z); hoverSq.visible = true; } else hoverSq.visible = false;
    } else { hoverRing.visible = false; if (h) target = h.obj; }
    if (!(h && h.act.chess)) hoverSq.visible = false;
    if (hoverObj && hoverObj !== target) { if (hoverObj.userData.base) hoverObj.position.copy(hoverObj.userData.base); if (hoverObj.userData.sc) hoverObj.scale.copy(hoverObj.userData.sc); }
    if (target && target !== hoverObj) { target.userData.sc = target.scale.clone(); if (target.userData.base) target.position.set(target.userData.base.x, target.userData.base.y + 0.035, target.userData.base.z + 0.01); target.scale.copy(target.userData.sc).multiplyScalar(1.07); }
    hoverObj = target;
    return !!h;
  }
  // 클릭: 게임에 보낼 입력 또는 null. Wild 는 여기서 색 칩을 띄운다(입력 없음 → {local:true})
  function pick(d, ndc, p) {
    const h = cast(d, ndc); if (!h) return null;
    const a = h.act;
    if (a.ui === 'wild') { ui.wild = a.v; if (p) V.get(d).key = ''; return { local: true }; }
    if (a.chess) {
      const i = h.v.chessIndex(h.point), s = p.s; if (i < 0 || s.cur !== me) return { local: true };
      const mine = s.b[i] !== '.' && (s.b[i] === s.b[i].toUpperCase()) === (s.turn === 0);
      if (ui.sel != null && legalChess(chess.pos(s)).some(([f, t]) => f === ui.sel && t === i)) { const f = ui.sel; ui.sel = null; return { a: 'move', f, t: i }; }
      ui.sel = mine && ui.sel !== i ? i : null; ui.selD = d;
      return { local: true };
    }
    if (a.omok) { const i = omokIndex(h.v, h.point); if (i < 0 || +p.s.b[i]) return { local: true }; return { a: 'put', v: i }; }
    if (a.a === 'play') ui.wild = null;
    return { ...a };
  }
  // 테스트용: 책상 d 의 고를 수 있는 물건과 그 입력
  const targets = (d) => (V.get(d)?.picks || []).map((o) => ({ o, act: o.userData.act || (o.traverse((m) => { if (m.userData.act && !o.userData.act) o.userData.act = m.userData.act; }), o.userData.act) }));
  // 카드 게임(Color Cards·Fruit Bell)에서 지금 내 차례인가: main 이 1인칭 손에 빨간 테두리를 켠다
  const myTurn = (p) => !!(p && p.phase === 'play' && p.s && (p.game === 'cards' || p.game === 'bell') && p.s.cur === me && p.s.order.includes(me));
  // 테스트용: 책상 d 체스판 칸 i 의 월드 위치
  const chessAt = (d, i) => { const v = V.get(d); if (!v || !v.chessXZ) return null; const [x, z] = v.chessXZ(i); return v.board.localToWorld(new THREE.Vector3(x, v.chessTop, z)); };
  return { sync, update, hover, pick, targets, myTurn, chessAt, has: (d) => V.has(d), get wild() { return ui.wild; } };
}
