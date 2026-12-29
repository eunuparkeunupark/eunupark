// 표정 따라하기(js/games/face.js) 화면 + 채점: 미션 그림·제목, 3·2·1, 따라 하는 동안 내 표정 점수 막대,
// 공개 때 사람마다 가장 잘한 순간 사진 + 점수(1등 빨간 테두리), 끝나면 최종 점수.
// 점수는 각자 브라우저가 자기 원래 캠(call.rawCam, 보정·필터 전)을 Face Landmarker(blendshape 52개)로 재서 호스트에게 'sc' 로 보낸다.
// 사진(긴 변 240px JPEG)은 공개 때 DataChannel 'fxs' 로 모두에게(서버 저장 없음).
import { L as tr } from './i18n.js';
import { esc, initial } from './util.js';
import { faceScorer } from './beauty.js';

let A = null; // { call, games, me, nameOf, photoOf, toast }
export function initFace(o) { A = o; }

// ── 채점: blendshape 이름 → 0..1(왼쪽·오른쪽은 찍히는 사람 기준) ──
const cl = (v) => Math.max(0, Math.min(1, v));
const SCORE = {
  smile: (a) => cl(av(a, 'mouthSmileLeft', 'mouthSmileRight') / 0.75),
  surprise: (a) => cl(a.jawOpen / 0.45) * 0.4 + cl(up(a) / 0.55) * 0.35 + cl(av(a, 'eyeWideLeft', 'eyeWideRight') / 0.35) * 0.25,
  wink: (a) => cl((Math.abs(a.eyeBlinkLeft - a.eyeBlinkRight) - 0.12) / 0.5),
  kiss: (a) => cl(a.mouthPucker / 0.75) * 0.85 + cl(a.mouthFunnel / 0.4) * 0.15,
  angry: (a) => cl(av(a, 'browDownLeft', 'browDownRight') / 0.5) * 0.6 + cl(av(a, 'noseSneerLeft', 'noseSneerRight') / 0.35) * 0.2 + cl(av(a, 'mouthPressLeft', 'mouthPressRight') / 0.35) * 0.2,
  sad: (a) => cl(av(a, 'mouthFrownLeft', 'mouthFrownRight') / 0.35) * 0.45 + cl(a.browInnerUp / 0.45) * 0.35 + cl(a.mouthShrugLower / 0.4) * 0.2,
  ah: (a) => cl(a.jawOpen / 0.6),
  shut: (a) => cl(Math.min(a.eyeBlinkLeft, a.eyeBlinkRight) / 0.6),
  brow: (a) => cl(up(a) / 0.55) * (1 - 0.6 * cl(a.jawOpen / 0.5)),
  smirk: (a) => cl((Math.abs(a.mouthSmileLeft - a.mouthSmileRight) - 0.06) / 0.35),
  side: (a) => cl((Math.max(a.mouthLeft, a.mouthRight) - 0.04) / 0.4),
  sneer: (a) => cl(av(a, 'noseSneerLeft', 'noseSneerRight') / 0.4),
  poker: (a) => 1 - cl(Math.max(a.jawOpen, av(a, 'mouthSmileLeft', 'mouthSmileRight'), a.mouthPucker, a.browInnerUp, av(a, 'browDownLeft', 'browDownRight'), av(a, 'mouthFrownLeft', 'mouthFrownRight'), a.mouthLeft, a.mouthRight) / 0.45),
};
function av(a, x, y) { return (a[x] + a[y]) / 2; }
function up(a) { return (a.browInnerUp + av(a, 'browOuterUpLeft', 'browOuterUpRight')) / 2; }

// ── 미션 그림(흰 얼굴 + 검은 선) ──
export function faceSVG(f) {
  const K = '#222', st = `stroke="${K}" stroke-width="5" stroke-linecap="round" fill="none"`;
  let h = '<circle cx="60" cy="62" r="50" fill="#fff" stroke="#434343" stroke-width="4"/>';
  const E = { dot: (x) => `<circle cx="${x}" cy="56" r="5.5" fill="${K}"/>`, wide: (x) => `<circle cx="${x}" cy="55" r="9" fill="#fff" stroke="${K}" stroke-width="3.5"/><circle cx="${x}" cy="55" r="4" fill="${K}"/>`,
    happy: (x) => `<path d="M${x - 8} 59Q${x} 47 ${x + 8} 59" ${st}/>`, shut: (x) => `<path d="M${x - 9} 54Q${x} 63 ${x + 9} 54" ${st}/><path d="M${x - 8} 60l-3 4M${x} 62v5M${x + 8} 60l3 4" ${st} stroke-width="3"/>`,
    closed: (x) => `<path d="M${x - 8} 56Q${x} 62 ${x + 8} 56" ${st}/>` };
  if (f.e === 'wink') h += E.dot(43) + E.closed(77); else h += E[f.e](43) + E[f.e](77);
  if (f.b === 'up') h += `<path d="M33 37Q43 28 53 36M67 36Q77 28 87 37" ${st}/>`;
  if (f.b === 'angry') h += `<path d="M33 39 53 46M87 39 67 46" ${st}/>`;
  if (f.b === 'sad') h += `<path d="M33 46 53 39M87 46 67 39" ${st}/>`;
  if (f.n) h += `<path d="M53 66q3-3 6 0M61 66q3-3 6 0M55 71q5-3 10 0" ${st} stroke-width="3"/>`;
  if (f.e === 'happy' && f.m !== 'flat') h += '<circle cx="34" cy="74" r="7" fill="#ffc9c9"/><circle cx="86" cy="74" r="7" fill="#ffc9c9"/>';
  const M = { grin: `<path d="M38 76Q60 104 82 76Z" fill="${K}"/><path d="M45 79Q60 84 75 79" stroke="#fff" stroke-width="4" fill="none"/>`,
    smile: `<path d="M42 80Q60 96 78 80" ${st}/>`, o: `<ellipse cx="60" cy="88" rx="8" ry="11" fill="${K}"/>`, big: `<ellipse cx="60" cy="87" rx="15" ry="18" fill="${K}"/><ellipse cx="60" cy="96" rx="9" ry="5" fill="#e66"/>`,
    kiss: '<path d="M60 82c-4-5-11-2-9 3 1 3 6 5 9 6 3-1 8-3 9-6 2-5-5-8-9-3z" fill="#e0405a"/><path d="M60 92c-4 5-11 2-9-3" fill="none"/>',
    flat: `<path d="M46 86H74" ${st}/>`, frown: `<path d="M43 92Q60 78 77 92" ${st}/>`, smirk: `<path d="M44 87Q62 90 78 76" ${st}/>`, side: `<path d="M60 86Q70 82 80 84" ${st}/><circle cx="80" cy="84" r="2" fill="${K}"/>` };
  return `<svg class="fc-svg" viewBox="0 0 120 120" aria-hidden="true">${h}${M[f.m]}</svg>`;
}

// ── 화면 노드 ──
const node = document.createElement('div');
node.className = 'fc-box';
node.innerHTML = `<div class="dr-top"><div class="dr-w"></div><b class="dr-sec"></b></div>
  <div class="fc-main"><div class="fc-card"><div class="fc-pic"></div><b class="fc-t"></b><div class="fc-cd"></div></div>
  <div class="fc-me"><span class="fc-lab"></span><div class="fc-bar"><i></i><u></u></div><b class="fc-num">0</b></div></div>
  <div class="fc-rev"></div>`;
const top = node.querySelector('.dr-w'), sec = node.querySelector('.dr-sec'), main = node.querySelector('.fc-main');
const pic = node.querySelector('.fc-pic'), title = node.querySelector('.fc-t'), cd = node.querySelector('.fc-cd');
const meBox = node.querySelector('.fc-me'), lab = node.querySelector('.fc-lab'), bar = node.querySelector('.fc-bar i'), barBest = node.querySelector('.fc-bar u'), num = node.querySelector('.fc-num');
const revEl = node.querySelector('.fc-rev');

// ── 내 표정 재기 ──
const D = { v: null, src: null, L: null, loading: false, fail: false, at: 0, ts: 0, cur: 0, best: 0, round: '', sentV: -1, sentAt: 0, seen: 0, snap: null, shot: '' };
const snaps = new Map(); // `${round}|${uid}` → data URL
export function onFaceData(uid, m) {
  if (typeof m.img !== 'string' || m.img.length > 200000 || !/^data:image\/jpeg;base64,/.test(m.img)) return;
  snaps.set(`${m.r}|${uid}`, m.img);
  if (snaps.size > 40) snaps.delete(snaps.keys().next().value);
}
function load() {
  if (D.L || D.loading || D.fail) return;
  D.loading = true;
  faceScorer().then((L) => { D.L = L; }).catch(() => { D.fail = true; }).finally(() => { D.loading = false; });
}
function grab() {
  const v = D.v, w = v.videoWidth, h = v.videoHeight; if (!w || !h) return;
  const k = 240 / Math.max(w, h), c = D.snap || (D.snap = document.createElement('canvas'));
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d'); x.setTransform(-1, 0, 0, 1, c.width, 0); x.drawImage(v, 0, 0, c.width, c.height);
  D.has = true;
}
function measure(s) {
  const raw = A.call.rawCam;
  if (!raw) { D.cur = 0; return; }
  if (!D.v) { D.v = document.createElement('video'); D.v.muted = true; D.v.playsInline = true; D.v.autoplay = true; }
  if (D.src !== raw) { D.src = raw; D.v.srcObject = raw; D.v.play().catch(() => {}); }
  if (!D.L || D.v.readyState < 2) return;
  const now = performance.now(); if (now < D.at) return;
  const t0 = now;
  let res = null;
  try { D.ts = Math.max(D.ts + 1, now); res = D.L.detectForVideo(D.v, D.ts); } catch { return; }
  const dt = performance.now() - t0;
  D.at = performance.now() + Math.max(40, dt * 1.2); // 느린 기기에서 화면이 멈추지 않게 걸린 만큼 쉼
  const cats = res && res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories;
  if (!cats) { D.cur *= 0.6; return; }
  D.seen = Date.now();
  const a = {}; for (const c of cats) a[c.categoryName] = c.score;
  const raw01 = (SCORE[s.k] || SCORE.smile)(a);
  D.cur = D.cur * 0.45 + raw01 * 100 * 0.55; // 한 프레임만 튄 값은 덜 반영
  if (s.ph === 'go' && D.cur >= D.best) { D.best = D.cur; grab(); }
}
function sendScore(s, force) {
  const v = Math.round(D.best), t = Date.now();
  if (v <= D.sentV && !force) return;
  if (!force && t - D.sentAt < 300) return;
  D.sentV = v; D.sentAt = t;
  A.games.send({ a: 'sc', r: s.round, v });
}
let loopS = null;
setInterval(() => {
  const s = loopS; if (!s || !A) return;
  if (s.ph === 'show' || s.ph === 'go') measure(s);
  if (s.ph === 'go') sendScore(s, false);
}, 66);

let mode = '', camGame = '', judged = '';
export function mount(root, p) {
  const s = p && p.game === 'face' && p.s ? p.s : null;
  const slot = root && root.querySelector('.fc-slot');
  if (slot && node.parentNode !== slot) slot.appendChild(node);
  if (!s || !A) { loopS = null; return; }
  const me = A.me.uid, isOver = p.phase === 'over' || s.ph === 'end', playing = p.phase === 'play' && s.order.includes(me) && !isOver;
  loopS = playing ? s : null;
  if (playing) load();
  // 게임마다 한 번 캠 켜기
  if (playing && camGame !== s.id) {
    camGame = s.id;
    if (!A.call.S.cam) A.call.toggleCam().then((ok) => { if (!ok) A.toast(tr('카메라를 켤 수 없어요', "Can't turn on the camera")); });
  }
  if (D.round !== s.round) { Object.assign(D, { round: s.round, best: 0, sentV: -1, sentAt: 0, has: false }); }
  // 따라 하기가 끝나면 마지막 점수 + 사진
  if (playing && (s.ph === 'judge' || s.ph === 'reveal') && judged !== s.round) {
    judged = s.round;
    sendScore(s, true);
    if (D.has) { const img = D.snap.toDataURL('image/jpeg', 0.72); snaps.set(`${s.round}|${me}`, img); A.call.broadcast({ t: 'fxs', r: s.round, img }); }
  }
  // 내 점수 막대(재는 동안 매번)
  const live = (s.ph === 'show' || s.ph === 'go') && playing;
  meBox.hidden = !(playing && (s.ph === 'show' || s.ph === 'go' || s.ph === 'judge'));
  if (!meBox.hidden) {
    const noFace = live && D.L && D.seen && Date.now() - D.seen > 2000;
    lab.textContent = D.fail ? tr('AI 를 불러오지 못했어요', "Couldn't load the AI") : !A.call.S.cam ? tr('캠을 켜 주세요', 'Turn on your camera') : !D.L ? tr('AI 준비 중…', 'Getting the AI ready…') : !D.seen ? tr('얼굴 찾는 중…', 'Looking for your face…') : noFace ? tr('얼굴이 안 보여요', "Can't see your face") : s.ph === 'show' ? tr('연습', 'Practice') : s.ph === 'go' ? tr('지금!', 'Now!') : tr('채점 중', 'Scoring');
    const c = Math.round(s.ph === 'judge' ? D.best : D.cur);
    bar.style.width = `${c}%`; barBest.style.left = `${Math.round(D.best)}%`; barBest.hidden = s.ph === 'show' || !D.best;
    num.textContent = s.ph === 'show' ? Math.round(D.cur) : Math.round(s.ph === 'go' ? D.cur : D.best);
    meBox.classList.toggle('go', s.ph === 'go');
  }
  const k = [s.round, s.ph, isOver, Object.keys(s.got || {}).length, [...snaps.keys()].filter((x) => x.startsWith(s.round + '|')).length].join('|');
  if (k === mode) { if (s.ph === 'show') cd.textContent = Math.max(1, Math.ceil((s.until - Date.now()) / 1000)); return; }
  mode = k;
  const nm = (u) => esc(p.names?.[u] || A.nameOf(u));
  top.innerHTML = isOver ? tr('<b>최종 점수</b>', '<b>Final score</b>') : `<span class="dr-n">${s.n}/${s.total}</span>`;
  sec.innerHTML = !isOver && (s.ph === 'show' || s.ph === 'go') ? `<span data-until="${s.until}"></span>` : '';
  main.hidden = isOver || s.ph === 'reveal';
  pic.innerHTML = faceSVG(s.f); title.textContent = s.t;
  node.classList.toggle('go', s.ph === 'go');
  cd.hidden = s.ph !== 'show';
  cd.textContent = Math.max(1, Math.ceil((s.until - Date.now()) / 1000));
  if (isOver) {
    const rank = s.order.slice().sort((a, b) => (s.scores[b] || 0) - (s.scores[a] || 0)), best = s.scores[rank[0]] || 0;
    revEl.innerHTML = `<div class="dr-card dr-rank">${rank.map((u, i) => `<div${best > 0 && (s.scores[u] || 0) === best ? ' class="win"' : ''}><span>${i + 1}</span><b>${nm(u)}</b><i>${s.scores[u] || 0}</i></div>`).join('')}</div>`;
  } else if (s.ph === 'reveal' && s.got) {
    const rank = s.order.slice().sort((a, b) => (s.got[b] || 0) - (s.got[a] || 0));
    revEl.innerHTML = `<div class="fc-head">${faceSVG(s.f)}<b>${esc(s.t)}</b></div><div class="fc-shots">${rank.map((u) => {
      const img = snaps.get(`${s.round}|${u}`), ph = String(u).startsWith('bot:') ? '' : A.photoOf(u);
      const face = img ? `<img src="${img}" alt="">` : `<span class="fc-av">${ph ? `<img src="${esc(ph)}" alt="" referrerpolicy="no-referrer">` : esc(String(u).startsWith('bot:') ? 'B' : initial(p.names?.[u] || A.nameOf(u)))}</span>`;
      return `<div class="fc-shot${s.best.includes(u) ? ' best' : ''}"><div class="fc-ph">${face}</div><b>${nm(u)}</b><span><i>${s.got[u] || 0}</i><small>+${s.pts[u] || 0}</small></span></div>`;
    }).join('')}</div>`;
  } else revEl.innerHTML = '';
  revEl.hidden = !revEl.innerHTML;
}
