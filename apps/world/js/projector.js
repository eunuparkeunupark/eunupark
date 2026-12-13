// 빔프로젝터 3대(잔디 빈 곳, 모두에게 같은 자리): 기둥 위 회색 상자 + 파란 렌즈 + 빨간 불.
// 2.4m 안에서 바라보고 클릭 → 사진 고르기 → 긴 변 640px JPEG 로 줄여 world_screens/{0..2} 에 저장 →
// 앞 5m 바닥 상자에서 흰 스크린이 1.2초 동안 올라오고 사진이 비친다(렌즈에서 스크린까지 옅은 빛).
// 가까이(30m) 있을 때만 그 문서를 구독하고 그린다(멀어지면 구독을 끊고 텍스처를 버린다).
// 올린 사람·관리자는 다시 누르면 바꾸기·끄기 창.
import * as THREE from 'three';
import { mk } from './gfx.js';
import { h } from './panel.js';

const put = (geo, m, p, [x, y, z]) => { const o = mk(geo, m); o.position.set(x, y, z); p.add(o); return o; };
const toC = (x, z) => { const d = Math.hypot(x, z) || 1; return { ux: -x / d, uz: -z / d }; };
// 자리 가운데(빈 잔디를 스크립트로 고른 값). 프로젝터는 공원 가운데 쪽, 스크린은 그 반대쪽에서 가운데를 본다
export const PROJ = [[34, -38], [-64, -16], [20, 34]].map(([x, z]) => {
  const { ux, uz } = toC(x, z);
  return { px: x + ux * 2.6, pz: z + uz * 2.6, sx: x - ux * 2.4, sz: z - uz * 2.4, ry: Math.atan2(-ux, -uz) };
});
const SW = 4.2, SH = 2.6, CASE_Y = 0.2, LENS_Y = 1.18, NEAR = 30, FAR = 36;

export function buildProjectors(statics, scene, colliders) {
  const grey = new THREE.MeshStandardMaterial({ color: '#9a9ea3', metalness: 0.4, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: '#55595e', metalness: 0.5, roughness: 0.5 });
  const blue = new THREE.MeshStandardMaterial({ color: '#2f6fd6', metalness: 0.3, roughness: 0.25 });
  const glass = new THREE.MeshStandardMaterial({ color: '#1b2a44', metalness: 0.9, roughness: 0.08 });
  const red = new THREE.MeshStandardMaterial({ color: '#e0302a', emissive: '#c01010', emissiveIntensity: 0.9 });
  const fabric = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide });
  const out = [];
  for (const P of PROJ) {
    // 프로젝터: 받침 + 기둥 + 상자 + 렌즈(스크린 쪽 = local +z)
    const g = new THREE.Group(); g.position.set(P.px, 0, P.pz); g.rotation.y = P.ry;
    put(new THREE.CylinderGeometry(0.22, 0.26, 0.05, 20), dark, g, [0, 0.025, 0]);
    put(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 12), grey, g, [0, 0.52, 0]);
    put(new THREE.BoxGeometry(0.2, 0.06, 0.2), dark, g, [0, 1.04, 0]);
    put(new THREE.BoxGeometry(0.46, 0.2, 0.36), grey, g, [0, LENS_Y, 0]);
    for (let i = 0; i < 5; i++) put(new THREE.BoxGeometry(0.012, 0.11, 0.004), dark, g, [-0.19 + i * 0.022, LENS_Y, -0.182]); // 뒤 통풍구
    const ring = put(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 24), blue, g, [0.07, LENS_Y, 0.2]); ring.rotation.x = Math.PI / 2;
    const lens = put(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 24), glass, g, [0.07, LENS_Y, 0.232]); lens.rotation.x = Math.PI / 2;
    put(new THREE.SphereGeometry(0.018, 10, 8), red, g, [-0.15, LENS_Y + 0.06, 0.182]);
    statics.add(g);
    colliders.push({ x: P.px, z: P.pz, r: 0.35 });
    // 스크린: 바닥 상자(고정) + 올라오는 막(움직임)
    const sg = new THREE.Group(); sg.position.set(P.sx, 0, P.sz); sg.rotation.y = P.ry + Math.PI; // 프로젝터 쪽을 본다(local +z)
    put(new THREE.BoxGeometry(SW + 0.3, CASE_Y, 0.26), dark, sg, [0, CASE_Y / 2, 0]);
    for (const sd of [-1, 1]) put(new THREE.BoxGeometry(0.12, 0.04, 0.5), dark, sg, [sd * (SW / 2 + 0.05), 0.02, 0]);
    statics.add(sg);
    for (const k of [-1.5, -0.5, 0.5, 1.5]) colliders.push({ x: P.sx + Math.cos(P.ry) * k, z: P.sz - Math.sin(P.ry) * k, r: 0.32 });
    const up = new THREE.Group(); up.position.set(P.sx, CASE_Y, P.sz); up.rotation.y = P.ry + Math.PI; up.scale.y = 0.001; up.visible = false;
    const sheet = put(new THREE.PlaneGeometry(SW, SH), fabric, up, [0, SH / 2, 0]);
    put(new THREE.BoxGeometry(SW + 0.08, 0.05, 0.05), dark, up, [0, SH + 0.02, 0]); // 위 막대
    put(new THREE.CylinderGeometry(0.018, 0.018, SH, 8), dark, up, [0, SH / 2, -0.06]); // 뒤 받침
    const pic = put(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), up, [0, SH / 2, 0.006]); pic.visible = false;
    sheet.receiveShadow = true;
    scene.add(up);
    // 빛: 렌즈에서 스크린(사진 크기)까지 사각뿔(가산 혼합)
    const beamMat = new THREE.MeshBasicMaterial({ color: '#cfe3ff', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.BufferGeometry(), beamMat); beam.visible = false; beam.frustumCulled = false; scene.add(beam);
    out.push({ P, up, pic, beam, beamMat });
  }
  return out;
}

// 사진 파일 → JPEG dataURL(긴 변 640px, 160KB 넘으면 더 줄인다)
async function toJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    let side = 640, q = 0.75;
    for (;;) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', q);
      if (d.length <= 160000 || side < 160) return d;
      side = Math.round(side * 0.8); q = Math.max(0.5, q - 0.07);
    }
  } finally { URL.revokeObjectURL(url); }
}

export function createProjectors({ built, store, me, isAdmin, panel, controls, say }) {
  const S = built.map((b) => ({ ...b, doc: null, unsub: null, k: 0, want: 0, tex: null, ts: 0 }));
  const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.hidden = true; document.body.appendChild(input);
  let pickFor = -1;
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0], i = pickFor; input.value = ''; pickFor = -1;
    if (!f || i < 0) return;
    try {
      const img = await toJpeg(f);
      await store.put('world_screens', i, { uid: me.uid, name: me.name || '', img });
    } catch (e) { console.warn('world projector', e); say && say('Could not upload the photo'); }
  });
  function pick(i) { pickFor = i; controls.unlock(); input.click(); }
  function setDoc(s, doc) {
    s.doc = doc && doc.img ? doc : null; s.want = s.doc ? 1 : 0;
    if (!s.doc || s.doc.ts === s.ts) return;
    s.ts = s.doc.ts;
    const im = new Image();
    im.onload = () => {
      if (s.doc?.ts !== s.ts) return;
      if (s.tex) s.tex.dispose();
      s.tex = new THREE.Texture(im); s.tex.colorSpace = THREE.SRGBColorSpace; s.tex.needsUpdate = true;
      const a = im.naturalWidth / im.naturalHeight, mw = SW - 0.2, mh = SH - 0.2;
      const w = a > mw / mh ? mw : mh * a, hh = a > mw / mh ? mw / a : mh;
      s.pic.material.map = s.tex; s.pic.material.needsUpdate = true; s.pic.scale.set(w, hh, 1); s.pic.visible = true;
      s.size = [w, hh]; beamGeo(s);
    };
    im.src = s.doc.img;
  }
  // 렌즈(월드) → 사진 네 모서리
  function beamGeo(s) {
    const P = s.P, lx = P.px + Math.sin(P.ry) * 0.23 + Math.cos(P.ry) * 0.07, lz = P.pz + Math.cos(P.ry) * 0.23 - Math.sin(P.ry) * 0.07;
    const [w, hh] = s.size || [SW - 0.2, SH - 0.2], cy = CASE_Y + SH / 2, rx = Math.cos(P.ry), rz = -Math.sin(P.ry);
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [P.sx + rx * a * w / 2, cy + b * hh / 2, P.sz + rz * a * w / 2]);
    const pos = [];
    for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; pos.push(lx, LENS_Y, lz, ...p, ...q); }
    s.beam.geometry.dispose(); s.beam.geometry = new THREE.BufferGeometry(); s.beam.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }
  const facing = (x, z, ry, s) => { const dx = s.P.px - x, dz = s.P.pz - z, d = Math.hypot(dx, dz); if (d > 2.4) return 99; const a = Math.atan2(dx, dz) - ry; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.0 ? d : 99; };
  return {
    target(x, z, ry) { let best = -1, bd = 99; S.forEach((s, i) => { const d = facing(x, z, ry, s); if (d < bd) { bd = d; best = i; } }); return best; },
    open(i) {
      const s = S[i]; if (!s) return;
      const mine = s.doc && (s.doc.uid === me.uid || isAdmin());
      if (!mine) { pick(i); return; }
      panel.open(h('div', { class: 'wp-card wp-small' }, h('h2', {}, 'Projector'),
        h('p', { class: 'wp-sub' }, `${s.doc.name || 'Guest'}`),
        h('div', { class: 'wp-row' },
          h('button', { type: 'button', class: 'wp-btn', onclick: () => { panel.close(); pick(i); } }, 'Change photo'),
          h('button', { type: 'button', class: 'wp-btn alt', onclick: () => { store.drop('world_screens', i).catch((e) => say && say('Failed: ' + (e.code || e))); panel.close(); } }, 'Turn off')),
        h('button', { type: 'button', class: 'wp-x', 'aria-label': 'Close', onclick: () => panel.close() }, '×')));
    },
    hint: () => 'Click  Project photo',
    update(dt, x, z, night) {
      for (let i = 0; i < S.length; i++) {
        const s = S[i], d = Math.hypot(s.P.px - x, s.P.pz - z);
        if (d < NEAR && !s.unsub) s.unsub = store.watch('world_screens', i, (doc) => setDoc(s, doc));
        else if (d > FAR && s.unsub) { s.unsub(); s.unsub = null; s.doc = null; s.want = 0; s.ts = 0; s.k = 0; s.up.visible = s.beam.visible = s.pic.visible = false; s.up.scale.y = 0.001; if (s.tex) { s.tex.dispose(); s.tex = null; s.pic.material.map = null; } continue; }
        const tgt = s.want && s.pic.visible ? 1 : 0;
        if (s.k !== tgt) s.k = tgt > s.k ? Math.min(1, s.k + dt / 1.2) : Math.max(0, s.k - dt / 0.8);
        const e = s.k * s.k * (3 - 2 * s.k);
        s.up.visible = s.k > 0.001; s.up.scale.y = Math.max(0.001, e);
        s.beam.visible = s.k > 0.98; s.beamMat.opacity = 0.05 + 0.12 * (night || 0);
      }
    },
    dispose() { for (const s of S) if (s.unsub) s.unsub(); input.remove(); },
  };
}
