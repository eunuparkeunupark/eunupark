// 칠판 3개(잔디 빈 곳, 모두에게 같은 자리): 베이지 나무 틀 + 초록 판 + 아래 받침에 분필 3개(흰·분홍·노랑)와 지우개, 다리 두 개.
// 3.2m 안에서 분필을 조준해(지우개는 누르면 판을 싹 지움)(포인터 락이면 가운데 십자, 아니면 마우스 자리, 모바일은 화면 가운데) 클릭하면 손에 든다.
// 들고 판을 조준한 채 누르고 움직이면 그 자리에 선(분필 질감). Shift 로 내려놓고, 멀어지면 저절로 내려놓는다.
// 동기화: 획 조각을 P2P 이벤트 chalk {b, c, pts}(60ms 묶음)로 보내고, 그리다 멈춘 2초 뒤 판 그림을 JPEG 로
// world_boards/{b} 에 저장 → 늦게 온 사람은 저장된 그림부터. 관리자 /board clear 로 모두 지움(clear:1).
import * as THREE from 'three';
import { mk } from './gfx.js';

const put = (geo, m, p, [x, y, z]) => { const o = mk(geo, m); o.position.set(x, y, z); p.add(o); return o; };
const face = (x, z) => Math.atan2(-x, -z); // 공원 가운데를 본다
export const BOARDS = [[-10, 26], [10, -70], [-58, 26]].map(([x, z]) => ({ x, z, ry: face(x, z) }));
export const CHALK = ['#f4f4ee', '#f59ab6', '#f3d36b'], ERASER = 3;
const BW = 1.8, BH = 1.3, CY = 1.72, CW = 1024, CH = 740, BG = '#2f5a3e';
const NEAR = 30, FAR = 36, REACH = 3.2;

function blank(x) {
  x.fillStyle = BG; x.fillRect(0, 0, CW, CH);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${0.012 + Math.random() * 0.02})`; x.beginPath(); x.ellipse(Math.random() * CW, Math.random() * CH, 40 + Math.random() * 120, 10 + Math.random() * 30, Math.random() * 3, 0, 7); x.fill(); } // 지운 자국
}
// 분필 선: 가운데 굵은 선 + 조금 비껴 난 가는 선 두 개(거친 결)
function stroke(x, c, pts) {
  if (pts.length < 2) return;
  const P = pts.map(([u, v]) => [u * CW, (1 - v) * CH]);
  x.lineCap = x.lineJoin = 'round';
  if (c === ERASER) { x.strokeStyle = BG; x.globalAlpha = 0.9; x.lineWidth = 46; line(x, P, 0, 0); x.globalAlpha = 1; return; }
  x.strokeStyle = CHALK[c] || CHALK[0];
  x.globalAlpha = 0.85; x.lineWidth = 8; line(x, P, 0, 0);
  x.globalAlpha = 0.35; x.lineWidth = 2.2; line(x, P, 1.6, -1.2); line(x, P, -1.4, 1.5);
  x.globalAlpha = 1;
}
function line(x, P, ox, oy) { x.beginPath(); x.moveTo(P[0][0] + ox, P[0][1] + oy); for (let i = 1; i < P.length; i++) x.lineTo(P[i][0] + ox, P[i][1] + oy); x.stroke(); }

export function buildBoards(statics, scene, colliders) {
  const wood = new THREE.MeshStandardMaterial({ color: '#d8c39a', roughness: 0.8 }), legM = new THREE.MeshStandardMaterial({ color: '#b39a6e', roughness: 0.85 });
  const felt = new THREE.MeshStandardMaterial({ color: '#6d6d6d', roughness: 1 }), top = new THREE.MeshStandardMaterial({ color: '#8a6a44', roughness: 0.7 });
  const out = [];
  BOARDS.forEach((B, bi) => {
    const g = new THREE.Group(); g.position.set(B.x, 0, B.z); g.rotation.y = B.ry;
    for (const s of [-1, 1]) { put(new THREE.BoxGeometry(0.09, 2.5, 0.09), legM, g, [s * 1.03, 1.25, -0.02]); put(new THREE.BoxGeometry(0.1, 0.06, 0.7), legM, g, [s * 1.03, 0.03, -0.02]); }
    put(new THREE.BoxGeometry(BW + 0.16, 0.08, 0.07), wood, g, [0, CY + BH / 2 + 0.04, 0]);
    put(new THREE.BoxGeometry(BW + 0.16, 0.08, 0.07), wood, g, [0, CY - BH / 2 - 0.04, 0]);
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.08, BH, 0.07), wood, g, [s * (BW / 2 + 0.04), CY, 0]);
    put(new THREE.BoxGeometry(BW, BH, 0.03), legM, g, [0, CY, -0.015]); // 뒤판
    put(new THREE.BoxGeometry(BW + 0.1, 0.025, 0.13), wood, g, [0, CY - BH / 2 - 0.09, 0.06]); // 분필 받침
    put(new THREE.BoxGeometry(BW + 0.1, 0.04, 0.012), wood, g, [0, CY - BH / 2 - 0.065, 0.122]);
    statics.add(g);
    for (const s of [-1, 1]) colliders.push({ x: B.x + Math.cos(B.ry) * s * 1.03, z: B.z - Math.sin(B.ry) * s * 1.03, r: 0.2 });
    colliders.push({ x: B.x, z: B.z, r: 0.35 });
    // 판(캔버스) + 분필·지우개(조준 대상이라 bake 하지 않음)
    const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; const cx = cv.getContext('2d'); blank(cx);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const live = new THREE.Group(); live.position.copy(g.position); live.rotation.y = B.ry; scene.add(live);
    const plane = put(new THREE.PlaneGeometry(BW, BH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.32 }), live, [0, CY, 0.002]);
    plane.castShadow = false; plane.userData = { kind: 'board', b: bi };
    const ty = CY - BH / 2 - 0.065;
    const picks = [plane];
    CHALK.forEach((c, i) => {
      const st = put(new THREE.CylinderGeometry(0.011, 0.011, 0.085, 8), new THREE.MeshStandardMaterial({ color: c, roughness: 1 }), live, [-0.78 + i * 0.13, ty, 0.07]);
      st.rotation.z = Math.PI / 2; st.castShadow = false;
      const hit = put(new THREE.BoxGeometry(0.12, 0.09, 0.14), new THREE.MeshBasicMaterial({ visible: false }), live, [-0.78 + i * 0.13, ty + 0.02, 0.07]);
      hit.userData = { kind: 'chalk', c: i, b: bi }; picks.push(hit);
    });
    const er = new THREE.Group(); er.position.set(0.72, ty + 0.012, 0.07); live.add(er);
    put(new THREE.BoxGeometry(0.15, 0.022, 0.055), felt, er, [0, 0, 0]); put(new THREE.BoxGeometry(0.15, 0.025, 0.055), top, er, [0, 0.023, 0]);
    const eh = put(new THREE.BoxGeometry(0.2, 0.1, 0.14), new THREE.MeshBasicMaterial({ visible: false }), live, [0.72, ty + 0.03, 0.07]);
    eh.userData = { kind: 'chalk', c: ERASER, b: bi }; picks.push(eh);
    out.push({ B, cv, cx, tex, picks, live });
  });
  return out;
}

export function createBoards({ built, store, me, net, camera, isAdmin }) {
  const S = built.map((b) => ({ ...b, unsub: null, dirty: false, saveAt: 0, ts: 0, loaded: false }));
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), pk = S.flatMap((s) => s.picks);
  let held = -1, heldB = -1, down = false, last = null, pend = [], flushAt = 0, aim = null;
  function hitAt(n) {
    ndc.set(n.x, n.y); ray.setFromCamera(ndc, camera); ray.far = 9;
    const h = ray.intersectObjects(pk, false)[0];
    return h ? { ...h.object.userData, uv: h.uv } : null;
  }
  function flush() {
    if (pend.length > 1 && heldB >= 0) net.broadcast({ t: 'chalk', b: heldB, c: held, pts: pend.map(([u, v]) => [Math.round(u * 1000) / 1000, Math.round(v * 1000) / 1000]) });
    pend = last ? [last] : [];
  }
  function save(s, i) {
    s.dirty = false;
    const c = document.createElement('canvas'); c.width = 768; c.height = 555; c.getContext('2d').drawImage(s.cv, 0, 0, 768, 555);
    let q = 0.72, d = c.toDataURL('image/jpeg', q);
    while (d.length > 180000 && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
    s.ts = Date.now();
    store.put('world_boards', i, { uid: me.uid, img: d }).catch((e) => console.warn('world board', e?.code || e));
  }
  function wipe(i) {
    const s = S[i]; blank(s.cx); s.tex.needsUpdate = true; s.dirty = false; s.saveAt = 0; s.ts = Date.now();
    net.broadcast({ t: 'chalk', b: i, clear: 1 });
    store.put('world_boards', i, { uid: me.uid, img: '' }).catch((e) => console.warn('world board', e?.code || e));
  }
  function load(s, doc) {
    if (!doc) { s.loaded = true; return; }
    if ((s.dirty || down) && s.loaded) return; // 그리는 중이면 내 그림이 이긴다
    if (s.loaded && doc.uid === me.uid && doc.ts <= s.ts) return;
    s.loaded = true;
    if (!doc.img) { blank(s.cx); s.tex.needsUpdate = true; return; }
    const im = new Image(); im.onload = () => { if (s.dirty || down) return; s.cx.drawImage(im, 0, 0, CW, CH); s.tex.needsUpdate = true; }; im.src = doc.img;
  }
  return {
    get held() { return held; },
    get aim() { return aim; }, // 'board' | 'chalk' | 'eraser' | null (십자 색 바꾸기용)
    color: () => CHALK[held] || '#fff',
    // 누름: 분필·지우개를 들거나, 들고 판 위면 그리기 시작. 썼으면 true
    press(n, px, pz) {
      const h = hitAt(n); if (!h) return false;
      const s = S[h.b]; if (Math.hypot(s.B.x - px, s.B.z - pz) > REACH) return false;
      if (h.kind === 'chalk' && h.c === ERASER) { wipe(h.b); return true; } // 지우개: 누르면 그 칠판을 싹 지운다
      if (h.kind === 'chalk') { held = h.c; heldB = h.b; return true; }
      if (h.kind === 'board' && held >= 0) { heldB = h.b; down = true; last = [h.uv.x, h.uv.y]; pend = [last]; flushAt = 0; return true; }
      return false;
    },
    release() { if (!down) return false; down = false; flush(); last = null; pend = []; const s = S[heldB]; if (s) { s.saveAt = performance.now() + 2000; } return true; },
    drop() { if (held < 0) return false; if (down) this.release(); held = -1; heldB = -1; return true; },
    get drawing() { return down; },
    // 칠판 근처에서 조준한 것(안내 글·십자)
    near(px, pz) { return S.some((s) => Math.hypot(s.B.x - px, s.B.z - pz) < REACH); },
    update(dt, n, px, pz) {
      const now = performance.now();
      for (let i = 0; i < S.length; i++) {
        const s = S[i], d = Math.hypot(s.B.x - px, s.B.z - pz);
        if (d < NEAR && !s.unsub) s.unsub = store.watch('world_boards', i, (doc) => load(s, doc));
        else if (d > FAR && s.unsub) { s.unsub(); s.unsub = null; s.loaded = false; }
        if (s.dirty && !down && s.saveAt && now > s.saveAt) { s.saveAt = 0; save(s, i); }
      }
      if (held >= 0 && (heldB < 0 || Math.hypot(S[heldB].B.x - px, S[heldB].B.z - pz) > REACH + 1)) this.drop();
      aim = null;
      if (!n || !this.near(px, pz)) return;
      const h = hitAt(n); aim = h ? (h.kind === 'chalk' && h.c === ERASER ? 'eraser' : h.kind) : null;
      if (down) {
        if (h && h.kind === 'board' && h.b === heldB) {
          const p = [h.uv.x, h.uv.y];
          if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.002) {
            const s = S[heldB]; stroke(s.cx, held, [last || p, p]); s.tex.needsUpdate = true; s.dirty = true; s.saveAt = 0;
            last = p; pend.push(p);
          }
        } else last = null;
        if (now > flushAt) { flushAt = now + 60; flush(); }
      }
    },
    onMessage(uid, m) {
      const s = S[m.b]; if (!s) return;
      if (m.clear) { blank(s.cx); s.tex.needsUpdate = true; s.dirty = false; return; }
      if (!Array.isArray(m.pts)) return;
      stroke(s.cx, m.c | 0, m.pts.slice(0, 400).filter((p) => Array.isArray(p) && p.length === 2).map(([u, v]) => [+u || 0, +v || 0]));
      s.tex.needsUpdate = true;
    },
    // 관리자 /board clear
    clearAll() {
      if (!isAdmin()) return false;
      S.forEach((s, i) => { blank(s.cx); s.tex.needsUpdate = true; s.dirty = false; s.ts = Date.now(); net.broadcast({ t: 'chalk', b: i, clear: 1 }); store.put('world_boards', i, { uid: me.uid, img: '' }).catch(() => {}); });
      return true;
    },
  };
}
