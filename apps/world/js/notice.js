// 공지 표지판 + 건의함: 분수 광장 북쪽 길 왼쪽(들어오면 정면에 보임).
//  · 공지판: 나무 기둥 두 개 + 밝은 판, 위에 "공지", 최근 공지 종이 3장(제목). 누르면 공지 목록, 관리자는 올리기·지우기(world_notices)
//  · 건의함: 기둥 위 빨간 우체통. 누르면 "개선했으면 좋겠는 점" 종이에 써서 보냄(world_suggestions).
//    관리자가 누르면 쌓인 건의 목록, 안 읽은 건의가 있으면 관리자 화면에서만 건의함에 흰 테두리.
import * as THREE from 'three';
import { mk, lit, at } from './gfx.js';
import { h, fmtDate } from './panel.js';

export const BOARD = { x: -2.15, z: -9.7 }, BOX = { x: -0.75, z: -9.75 }, SPAWN = { x: 0, z: -6.6 }; // 스폰 3m 앞(광장 북쪽 끝, 길 입구 왼쪽)
const RY = Math.atan2(SPAWN.x - BOARD.x, SPAWN.z - BOARD.z); // 스폰 쪽을 본다
const FONT = 'Inter, "Asta Sans", system-ui, sans-serif';

function faceCanvas() { const c = document.createElement('canvas'); c.width = 1024; c.height = 704; return c; }
function drawFace(c, notes) {
  const x = c.getContext('2d'), W = c.width, H = c.height;
  x.fillStyle = '#b89874'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(90,60,30,${0.04 + Math.random() * 0.05})`; x.fillRect(0, Math.random() * H, W, 1 + Math.random() * 3); } // 나뭇결
  x.fillStyle = '#6b5236'; x.font = `900 118px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('공지', W / 2, 105);
  const list = notes.slice(-3).reverse();
  list.forEach((n, i) => {
    const px = 56 + i * 320, py = 200, pw = 270, ph = 300, a = [-0.03, 0.02, -0.015][i];
    x.save(); x.translate(px + pw / 2, py + ph / 2); x.rotate(a);
    x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(-pw / 2 + 6, -ph / 2 + 8, pw, ph);
    x.fillStyle = '#fff'; x.fillRect(-pw / 2, -ph / 2, pw, ph);
    x.fillStyle = '#c0392b'; x.beginPath(); x.arc(0, -ph / 2 + 16, 9, 0, 7); x.fill(); // 압정
    x.fillStyle = '#111'; x.font = `800 34px ${FONT}`; x.textAlign = 'center';
    wrap(x, n.title || '', 0, -ph / 2 + 60, pw - 36, 40, 2);
    x.fillStyle = '#666'; x.font = `500 22px ${FONT}`; wrap(x, n.text || '', 0, -ph / 2 + 150, pw - 40, 28, 4);
    x.restore();
  });
}
function wrap(x, s, cx, y, w, lh, max) {
  const out = []; let line = '';
  for (const ch of String(s).replace(/\s+/g, ' ')) { if (x.measureText(line + ch).width > w && line) { out.push(line); line = ch; if (out.length >= max) break; } else line += ch; }
  if (out.length < max && line) out.push(line);
  if (out.length === max && String(s).length > out.join('').length) out[max - 1] = out[max - 1].slice(0, -1) + '…';
  out.forEach((l, i) => x.fillText(l, cx, y + i * lh));
}

// 정적 부분(기둥·판 틀·우체통)은 statics 로(bake), 글자 판·흰 테두리는 scene 에 바로
export function buildNotice(statics, scene, colliders) {
  const post = lit('#6b5236', { flat: false, rough: 0.8 }), red = lit('#c80000', { flat: false, rough: 0.45 }), black = lit('#111111', { rough: 0.6 });
  const g = new THREE.Group(); g.position.set(BOARD.x, 0, BOARD.z); g.rotation.y = RY;
  for (const s of [-1, 1]) g.add(at(mk(new THREE.BoxGeometry(0.14, 2.05, 0.14), post), s * 0.9, 1.025, 0));
  g.add(at(mk(new THREE.BoxGeometry(1.66, 1.14, 0.06), lit('#a5845f', { rough: 0.85 })), 0, 1.45, 0));
  statics.add(g); colliders.push({ x: BOARD.x, z: BOARD.z, r: 0.75 });
  const fc = faceCanvas(), tex = new THREE.CanvasTexture(fc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  drawFace(fc, []);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.11), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  face.position.set(BOARD.x + Math.sin(RY) * 0.035, 1.45, BOARD.z + Math.cos(RY) * 0.035); face.rotation.y = RY; face.receiveShadow = true; scene.add(face);
  // 건의함
  const ry2 = Math.atan2(SPAWN.x - BOX.x, SPAWN.z - BOX.z), b = new THREE.Group(); b.position.set(BOX.x, 0, BOX.z); b.rotation.y = ry2;
  b.add(at(mk(new THREE.BoxGeometry(0.07, 1.12, 0.07), post), 0, 0.56, 0));
  b.add(at(mk(new THREE.BoxGeometry(0.4, 0.3, 0.3), red), 0, 1.27, 0));
  const roof2 = mk(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 24, 1, false, -Math.PI / 2, Math.PI), red); roof2.rotation.x = -Math.PI / 2; b.add(at(roof2, 0, 1.42, 0));
  b.add(at(mk(new THREE.BoxGeometry(0.36, 0.035, 0.02), black), 0, 1.47, 0.155));
  statics.add(b); colliders.push({ x: BOX.x, z: BOX.z, r: 0.32 });
  const lab = document.createElement('canvas'); lab.width = 256; lab.height = 128; const lx = lab.getContext('2d');
  lx.fillStyle = '#fff'; lx.font = `900 84px ${FONT}`; lx.textAlign = 'center'; lx.textBaseline = 'middle'; lx.fillText('건의', 128, 66);
  const lt = new THREE.CanvasTexture(lab); lt.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false }));
  label.position.set(BOX.x + Math.sin(ry2) * 0.152, 1.25, BOX.z + Math.cos(ry2) * 0.152); label.rotation.y = ry2; scene.add(label);
  // 관리자: 안 읽은 건의가 있으면 흰 테두리(뒷면만 그린 조금 큰 껍데기)
  const out = new THREE.Group(); out.position.copy(b.position); out.rotation.y = ry2; out.visible = false;
  const om = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.BackSide });
  out.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.37, 0.37), om), 0, 1.27, 0));
  const oc = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.37, 24, 1, false, -Math.PI / 2, Math.PI), om); oc.rotation.x = -Math.PI / 2; out.add(at(oc, 0, 1.42, 0));
  scene.add(out);
  return { fc, tex, outline: out };
}

export function createNotice({ built, store, me, isAdmin, panel, onPanelChange }) {
  let notes = [], sugs = [], sugUnsub = null;
  const seenKey = 'epw.sugSeen', seen = () => +(localStorage.getItem(seenKey) || 0);
  store.watch('world_notices', null, (l) => { notes = l || []; drawFace(built.fc, notes); built.tex.needsUpdate = true; if (openKind === 'board') boardPanel(); });
  if (isAdmin()) sugUnsub = store.watch('world_suggestions', null, (l) => { sugs = l || []; refreshOutline(); if (openKind === 'box') boxPanel(); });
  function refreshOutline() { built.outline.visible = isAdmin() && sugs.some((s) => s.ts > seen()); }
  let openKind = null;
  const show = (kind, node) => { panel.open(node, () => { openKind = null; onPanelChange && onPanelChange(); }); openKind = kind; };

  function boardPanel() {
    const admin = isAdmin();
    const list = h('div', { class: 'wp-list' }, notes.length ? notes.slice().reverse().map((n) => h('article', { class: 'wp-note' },
      h('h3', {}, n.title), n.text ? h('p', {}, n.text) : null, h('time', {}, fmtDate(n.ts)),
      admin ? h('button', { type: 'button', class: 'wp-del', onclick: () => store.drop('world_notices', n.id).catch((e) => alert('Failed: ' + (e.code || e))) }, 'Delete') : null)) : h('p', { class: 'wp-empty' }, '공지가 없습니다'));
    let form = null;
    if (admin) {
      const t = h('input', { type: 'text', maxlength: 60, placeholder: '제목' }), x = h('textarea', { maxlength: 2000, rows: 3, placeholder: '내용' });
      form = h('form', { class: 'wp-form', onsubmit: (e) => { e.preventDefault(); const title = t.value.trim(); if (!title) return; store.put('world_notices', null, { title, text: x.value.trim() }).then(() => { t.value = ''; x.value = ''; }, (er) => alert('Failed: ' + (er.code || er))); } }, t, x, h('button', { type: 'submit', class: 'wp-btn' }, '올리기'));
    }
    show('board', h('div', { class: 'wp-card wp-board' }, h('h2', {}, '공지'), list, form, h('button', { type: 'button', class: 'wp-x', 'aria-label': 'Close', onclick: () => panel.close() }, '×')));
  }
  function boxPanel() {
    if (isAdmin()) {
      localStorage.setItem(seenKey, String(Math.max(seen(), ...sugs.map((s) => s.ts || 0)))); refreshOutline();
      const list = h('div', { class: 'wp-list' }, sugs.length ? sugs.slice().reverse().map((s) => h('article', { class: 'wp-note' },
        h('p', {}, s.text), h('time', {}, `${s.name || 'Guest'} · ${fmtDate(s.ts)}`),
        h('button', { type: 'button', class: 'wp-del', onclick: () => store.drop('world_suggestions', s.id).catch((e) => alert('Failed: ' + (e.code || e))) }, 'Delete'))) : h('p', { class: 'wp-empty' }, '건의가 없습니다'));
      show('box', h('div', { class: 'wp-card' }, h('h2', {}, `건의함 (${sugs.length})`), list, h('button', { type: 'button', class: 'wp-x', 'aria-label': 'Close', onclick: () => panel.close() }, '×')));
      return;
    }
    const ta = h('textarea', { maxlength: 1000, placeholder: '솔직하게 적어주세요.\n서비스에 많은 도움이 됩니다!', autofocus: true });
    const msg = h('p', { class: 'wp-msg' });
    const send = h('button', { type: 'button', class: 'wp-btn', onclick: () => {
      const text = ta.value.trim(); if (!text) { ta.focus(); return; }
      send.disabled = true;
      store.put('world_suggestions', null, { uid: me.uid, name: me.name || '', text }).then(() => { msg.textContent = '보냈어요. 고맙습니다!'; ta.value = ''; setTimeout(() => panel.close(), 1200); }, (e) => { send.disabled = false; msg.textContent = '보내지 못했어요 (' + (e.code || e) + ')'; });
    } }, '보내기');
    const pencil = h('div', { class: 'wp-pencil', 'aria-hidden': 'true' });
    show('box', h('div', { class: 'wp-card wp-paper' }, h('h2', {}, '개선했으면 좋겠는 점'), ta, msg, send, pencil, h('button', { type: 'button', class: 'wp-x', 'aria-label': 'Close', onclick: () => panel.close() }, '×')));
  }
  // 가까이(2.4m) 다가가 그쪽을 보고 있으면 누를 수 있다
  const facing = (x, z, ry, p) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d > 2.4) return 99; return Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - ry), Math.cos(Math.atan2(dx, dz) - ry))) < 1.0 ? d : 99; };
  return {
    target(x, z, ry) { const a = facing(x, z, ry, BOARD) - 0.2, b = facing(x, z, ry, BOX); return Math.min(a, b) > 50 ? null : a <= b ? 'board' : 'box'; },
    open(kind) { if (kind === 'board') boardPanel(); else boxPanel(); },
    hint(kind) { return kind === 'board' ? 'Click  Notices' : isAdmin() ? 'Click  Read suggestions' : 'Click  Suggest'; },
    dispose() { if (sugUnsub) sugUnsub(); },
  };
}
