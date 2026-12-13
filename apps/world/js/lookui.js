// 캐릭터 수정 화면의 오른쪽: 탭(머리·상의·외투·하의·장신구)마다 형광펜 제목 + 3D 썸네일 카드 + 색 칩.
// 썸네일은 작은 렌더러(따로 만든 캔버스)로 부품마다 한 번 찍어 이미지로 캐시한다(본 렌더러의 크기·톤매핑을 건드리지 않게).
import * as THREE from 'three';
import { HAIRS, HAIR_COLORS, TOPS, BOTTOMS, CLOTH, BEARDS, FRINGES, LENGTHS, OUTERS, OUTER_COLORS, ORDER, outerDefColor, normLook, PLENS, EYEWEAR, EYE_COLORS, EYE_DEF, CHAINS, WATCHES, WMETALS, WBANDS } from './look.js';
import { makeAvatar } from './avatar.js';
import { loadLib, libReady } from './hair.js';

const TABS = [
  { k: 'hair', n: '머리', secs: [{ t: ['머리', '스타일'], kind: 'hs' }, { t: ['앞', '머리'], kind: 'fr', opt: true }, { t: ['머리', '길이'], kind: 'ln', opt: true }, { t: ['머리', '색'], kind: 'hc' }, { t: ['수', '염'], kind: 'bd' }] },
  { k: 'top', n: '상의', secs: [{ t: ['상', '의'], kind: 'top' }, { t: ['색', '상'], kind: 'tc' }] },
  { k: 'outer', n: '외투', secs: [{ t: ['외', '투'], kind: 'ow' }, { t: ['색', '상'], kind: 'oc' }] },
  { k: 'bot', n: '하의', secs: [{ t: ['하', '의'], kind: 'bot' }, { t: ['바지', '길이'], kind: 'pl', when: (L) => BOTTOMS[L.bot].k === 'pants' }, { t: ['색', '상'], kind: 'bc', when: (L) => BOTTOMS[L.bot].k !== 'none' }] },
  { k: 'acc', n: '장신구', secs: [{ t: ['안', '경'], kind: 'ew' }, { t: ['테', '색'], kind: 'ec', when: (L) => L.ew > 0 }, { t: ['목걸', '이'], kind: 'ch' }, { t: ['시', '계'], kind: 'wt' }, { t: ['시계', '소재'], kind: 'wm', when: (L) => L.wt > 0 }, { t: ['시계', '줄'], kind: 'wb', when: (L) => L.wt > 0 }] },
];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── 썸네일 ──
let thumbs = null, shot = null;
function makeThumbs() {
  if (thumbs) return thumbs;
  thumbs = {};
  let r;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 192;
    r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch { return thumbs; }
  r.setSize(192, 192, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight('#ffffff', '#c9c2b8', 1.6));
  const dl = new THREE.DirectionalLight('#ffffff', 2.2); dl.position.set(2, 4, 3); sc.add(dl);
  const fl = new THREE.DirectionalLight('#ffffff', 0.7); fl.position.set(-3, 1, -2); sc.add(fl);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
  const base = { hs: 0, hc: 2, top: 1, tc: 5, bot: 0, bc: 5 };
  // 렌더러는 남겨 둔다: 앞머리·길이 썸네일은 고른 머리에 따라 그때그때 찍는다
  shot = (key, look, tgt, dist, yaw, el = 0.12) => {
    const av = makeAvatar({ seed: 'thumb', look: { ...base, ...look } });
    av.update(0.016, { moving: false, sit: false, y: 0, hit: 0, level: 0, pose: null, pitch: 0 });
    av.update(0.5, { moving: false, sit: false, y: 0, hit: 0, level: 0, pose: null, pitch: 0 });
    sc.add(av.g); av.g.updateMatrixWorld(true);
    const t = new THREE.Vector3(...tgt);
    cam.position.set(t.x + Math.sin(yaw) * Math.cos(el) * dist, t.y + Math.sin(el) * dist, t.z + Math.cos(yaw) * Math.cos(el) * dist); cam.lookAt(t);
    r.render(sc, cam); thumbs[key] = r.domElement.toDataURL('image/png');
    sc.remove(av.g); av.g.traverse((o) => { if (o.isMesh) o.material.dispose(); }); av.label.remove();
  };
  return thumbs;
}
// 탭마다 처음 열 때만 찍는다(로비를 띄울 때 한꺼번에 찍으면 오래 걸림). 받은 머리는 파일이 온 것만
const once = (key, ...a) => { if (shot && !thumbs[key]) shot(key, ...a); };
const TAB_SHOTS = {
  hair: () => {
    HAIRS.forEach((h, i) => { if (!h.k.startsWith('lib:') || libReady(h.k.slice(4))) once('hs' + i, { hs: i, hc: 2, fr: 0, ln: 0 }, [0, 1.2, 0], 2.5, 0.65, 0.18); });
    BEARDS.forEach((h, i) => once('bd' + i, { bd: i, hc: 2 }, [0, 1.12, 0], 1.8, 0.55, 0.02));
  },
  top: () => TOPS.forEach((h, i) => once('top' + i, { top: i, tc: 0 }, [0, 0.72, 0], 2.3, 0.4, 0.12)),
  outer: () => OUTERS.forEach((h, i) => once('ow' + i, { ow: i, oc: outerDefColor(i), top: 0, tc: 5 }, [0, 0.62, 0], 2.7, 0.45, 0.12)),
  bot: () => BOTTOMS.forEach((h, i) => once('bot' + i, { bot: i, bc: 1, top: 1, tc: 5 }, [0, 0.34, 0], 2.0, 0.35, 0.2)),
  acc: () => {
    EYEWEAR.forEach((h, i) => once('ew' + i, { ew: i, ec: EYE_DEF[i] }, [0, 1.27, 0], 1.25, 0.35, 0.05));
    CHAINS.forEach((h, i) => once('ch' + i, { ch: i, top: 4 }, [0, 0.84, 0.1], 1.0, 0.25, 0.25));
    WATCHES.forEach((h, i) => once('wt' + i, { wt: i }, WRIST, 0.75, -1.2, 0.25));
  },
};
// 앞머리(얼굴 정면 가까이)·길이(뒤 비스듬히 몸까지) 썸네일: 지금 머리 모양·다른 칸 값에 맞춰
const WRIST = [-0.3, 0.5, 0.14];
// 바지 길이·시계 소재·줄 썸네일은 지금 고른 값에 맞춰
const subKey = (kind, L, i) => kind === 'pl' ? `pl${i}` : kind === 'wm' ? `wm${L.wt}.${i}.${L.wb}` : `wb${L.wt}.${L.wm}.${i}`;
function subThumbs(L) {
  if (!shot) return;
  if (BOTTOMS[L.bot].k === 'pants') PLENS.forEach((x, i) => { const k = subKey('pl', L, i); if (!thumbs[k]) shot(k, { bot: 0, bc: 1, pl: i, top: 1, tc: 5 }, [0, 0.22, 0], 1.6, 0.5, 0.15); });
  if (L.wt) {
    WMETALS.forEach((x, i) => { const k = subKey('wm', L, i); if (!thumbs[k]) shot(k, { wt: L.wt, wm: i, wb: L.wb }, WRIST, 0.75, -1.2, 0.25); });
    WBANDS.forEach((x, i) => { const k = subKey('wb', L, i); if (!thumbs[k]) shot(k, { wt: L.wt, wm: L.wm, wb: i }, WRIST, 0.75, -1.2, 0.25); });
  }
}
const optKey = (kind, L, i) => kind === 'fr' ? `fr${L.hs}.${i}.${L.ln}` : `ln${L.hs}.${L.fr}.${i}`;
function optThumbs(L) {
  if (!shot) return;
  FRINGES.forEach((x, i) => { const k = optKey('fr', L, i); if (!thumbs[k]) shot(k, { hs: L.hs, hc: 2, fr: i, ln: L.ln }, [0, 1.3, 0], 1.45, 0.3, 0.08); });
  LENGTHS.forEach((x, i) => { const k = optKey('ln', L, i); if (!thumbs[k]) shot(k, { hs: L.hs, hc: 2, fr: L.fr, ln: i }, [0, 1.05, 0], 2.9, 2.5, 0.1); });
}

export function createLookUI({ root, get, set }) {
  let tab = 'hair';
  let T = null, libAsked = false;
  // 받은 머리(라이브러리)는 머리 탭을 처음 열 때 파일을 받고, 다 오면 썸네일을 찍어 다시 그린다
  const askLibs = () => {
    if (libAsked) return; libAsked = true;
    const libs = HAIRS.filter((h) => h.k.startsWith('lib:') && !libReady(h.k.slice(4)));
    if (libs.length) Promise.all(libs.map((h) => loadLib(h.k.slice(4)).catch(() => {}))).then(() => { if (tab === 'hair' && !root.closest('[hidden]')) render(); });
  };
  function card(kind, i, item, on, key = kind + i) {
    const img = T[key] ? `<img src="${T[key]}" alt="">` : '<i></i>';
    return `<button class="lk-card${on ? ' on' : ''}" data-k="${kind}" data-v="${i}">${img}<span>${esc(item.n)}</span></button>`;
  }
  // shots = false: 썸네일 없이 틀만(로비가 처음 만들 때, 편집 창은 아직 숨김)
  function render(shots = true) {
    if (shots) { T = makeThumbs(); TAB_SHOTS[tab](); if (tab === 'hair') askLibs(); }
    T = T || {};
    const L = normLook(get()), tb = TABS.find((x) => x.k === tab);
    let html = `<div class="lk-tabs">${TABS.map((x) => `<button class="lk-tab${x.k === tab ? ' on' : ''}" data-tab="${x.k}">${x.n}</button>`).join('')}</div><div class="lk-body">`;
    const opt = !!HAIRS[L.hs].opt;
    if (opt && tab === 'hair' && shots) optThumbs(L);
    if ((tab === 'bot' || tab === 'acc') && shots) subThumbs(L);
    for (const s of tb.secs) {
      if ((s.opt && !opt) || (s.when && !s.when(L))) continue;
      html += `<div class="lk-sec"><h3><span class="hl k">${s.t[0]}</span><span class="hl g">${s.t[1]}</span></h3>`;
      if (s.kind === 'hs') html += `<div class="lk-grid g4">${HAIRS.map((h, i) => card('hs', i, h, L.hs === i)).join('')}</div>`;
      else if (s.kind === 'fr') html += `<div class="lk-grid g3">${FRINGES.map((h, i) => card('fr', i, h, L.fr === i, optKey('fr', L, i))).join('')}</div>`;
      else if (s.kind === 'ln') html += `<div class="lk-grid g2">${LENGTHS.map((h, i) => card('ln', i, h, L.ln === i, optKey('ln', L, i))).join('')}</div>`;
      else if (s.kind === 'bd') html += `<div class="lk-grid g3">${BEARDS.map((h, i) => card('bd', i, h, L.bd === i)).join('')}</div>`;
      else if (s.kind === 'top') html += `<div class="lk-grid g3">${ORDER.top.map((i) => card('top', i, TOPS[i], L.top === i)).join('')}</div>`;
      else if (s.kind === 'bot') html += `<div class="lk-grid g3">${ORDER.bot.map((i) => card('bot', i, BOTTOMS[i], L.bot === i)).join('')}</div>`;
      else if (s.kind === 'ow') html += `<div class="lk-grid g3">${ORDER.ow.map((i) => card('ow', i, OUTERS[i], L.ow === i)).join('')}</div>`;
      else if (s.kind === 'pl') html += `<div class="lk-grid g2">${PLENS.map((h, i) => card('pl', i, h, L.pl === i, subKey('pl', L, i))).join('')}</div>`;
      else if (s.kind === 'ew') html += `<div class="lk-grid g3">${EYEWEAR.map((h, i) => card('ew', i, h, L.ew === i)).join('')}</div>`;
      else if (s.kind === 'ch') html += `<div class="lk-grid g3">${CHAINS.map((h, i) => card('ch', i, h, L.ch === i)).join('')}</div>`;
      else if (s.kind === 'wt') html += `<div class="lk-grid g3">${WATCHES.map((h, i) => card('wt', i, h, L.wt === i)).join('')}</div>`;
      else if (s.kind === 'wm' || s.kind === 'wb') html += `<div class="lk-grid g2">${(s.kind === 'wm' ? WMETALS : WBANDS).map((h, i) => card(s.kind, i, h, L[s.kind] === i, subKey(s.kind, L, i))).join('')}</div>`;
      else {
        if (s.kind === 'oc' && !L.ow) { html += '</div>'; continue; }
        const cols = s.kind === 'hc' ? HAIR_COLORS : s.kind === 'oc' ? OUTER_COLORS : s.kind === 'ec' ? EYE_COLORS : CLOTH;
        html += `<div class="lk-chips">${cols.map((c, i) => `<button class="lk-chip${L[s.kind] === i ? ' on' : ''}" data-k="${s.kind}" data-v="${i}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>`;
      }
      html += '</div>';
    }
    root.innerHTML = html + '</div>';
  }
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; render(); return; }
    const b = e.target.closest('[data-k]'); if (!b) return;
    const L = normLook(get()), k = b.dataset.k, v = +b.dataset.v;
    if (k === 'ow' && v !== L.ow) { L.ow = v; L.oc = outerDefColor(v); } else if (k === 'ew' && v !== L.ew) { L.ew = v; L.ec = EYE_DEF[v]; } else L[k] = v;
    set(L); render();
  });
  render(false);
  return { render: () => render() };
}
