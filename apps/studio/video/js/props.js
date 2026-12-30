'use strict';
// Video Edit — properties panel (기본 / 색보정 / 프리셋 / VST / 전환). Classic scripts share one global scope (loaded in order from index.html).
/* ================= properties panel ================= */
let ppTab = 'basic', curveCh = 'm';
const CHEV = SVG('<path d="M6 9l6 6 6-6"/>', ' style="stroke-width:2.2"');
const gv = (c, k) => (c.grade && c.grade[k] !== undefined && c.grade[k] !== null ? c.grade[k] : DEFAULT_GRADE[k]);
// 키프레임: 속성 패널 키(fx.<번호>.<값>) → 키프레임 키(fx.<효과 id>.<값>)
function kfKeyOf(c, k) {
  if (!c || !k) return null; const [a, b, d] = k.split('.');
  if (a === 'p' && KF_P.has(b)) return k;
  if (a === 'g' && typeof DEFAULT_GRADE[b] === 'number') return k;
  if (a === 'm' && KF_M.has(b)) return c.mask ? k : null;
  if (a === 'fx') { const f = c.fx && c.fx[+b]; if (!f) return null; if (d === 'amount') return `fx.${f.id}.amount`; const def = EFFECTS[EFFECT_INDEX[f.type]]; return def && def.p.some((q) => q[0] === d) ? `fx.${f.id}.${d}` : null; }
  return null;
}
const kfKeysFor = (c, k) => k === 'pos' ? ['p.x', 'p.y'] : [kfKeyOf(c, k)].filter(Boolean);
let curC = null;
const KF_SVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 .9 9.1 5 5 9.1 .9 5z"/></svg>';
function kfState(c, keys) { let st = ''; for (const kk of keys) { const ks = kfOf(c, kk); if (!ks) continue; if (keyIdx(ks, localT(c, T)) >= 0) return 'on'; st = 'anim'; } return st; }
function kfBtn(k) { const c = curC; const keys = c ? kfKeysFor(c, k) : []; if (!keys.length) return ''; return `<button class="kf ${kfState(c, keys)}" data-kf="${k}" title="키프레임 (우클릭: 모두 지우기)" aria-label="키프레임">${KF_SVG}</button>`; }
function kfHere(c) { const lt = localT(c, T); return hasKf(c) ? Object.keys(c.kf).map((k) => [k, keyIdx(c.kf[k], lt)]).filter(([, i]) => i >= 0) : []; }
function kfBarHTML(c) {
  if (!hasKf(c)) return '';
  const here = kfHere(c), e = here.length ? c.kf[here[0][0]][here[0][1]].e : 'linear';
  return `<div class="pp-kfbar"><button data-kfnav="-1" title="이전 키프레임" aria-label="이전 키프레임">‹</button><button class="kf ${here.length ? 'on' : 'anim'}" data-kfall="1" title="재생 위치 키프레임" aria-label="재생 위치 키프레임">${KF_SVG}</button><button data-kfnav="1" title="다음 키프레임" aria-label="다음 키프레임">›</button><select class="pp-sel" data-kfease aria-label="이징"${here.length ? '' : ' disabled'}>${EASES.map(([v, l]) => `<option value="${v}"${v === e ? ' selected' : ''}>${l}</option>`).join('')}</select><span>${kfTimes(c).length}</span></div>`;
}
function refreshKfUI() {
  const c = selClip(); if (!c || !LAY.props) return; curC = c;
  for (const b of $$('#props .kf[data-kf]')) b.className = 'kf ' + kfState(c, kfKeysFor(c, b.dataset.kf));
  const bar = $('#props .pp-kfbar'); if (bar) bar.outerHTML = kfBarHTML(c);
  if (hasKf(c)) updatePropInputs();
}
function getV(c, k) {
  if (k === 'text') return c.text; if (k === 'start') return c.start; if (k === 'dur') return c.dur;
  if (k === 'speed' || k === 'fadeIn' || k === 'fadeOut' || k === 'reverse') return c[k];
  const kk = kfKeyOf(c, k); if (kk && kfOf(c, kk)) return Math.round(valueAt(c, kk, T) * 100) / 100;
  const [a, b, d] = k.split('.');
  if (a === 'p') return c.props[b];
  if (a === 'm') return c.mask ? c.mask[b] : undefined;
  if (a === 'g') return gv(c, b);
  if (a === 'a') return c.anim ? c.anim[b] : undefined;
  if (a === 'fx') { const f = c.fx && c.fx[+b]; return f ? f[d] : undefined; }
}
function setV(c, k, v) {
  if (k === 'text') { c.text = v; return; }
  if (k === 'start') { c.start = Math.max(0, v); return; }
  if (k === 'dur') { c.dur = clamp(v, 0.1, maxDurOf(c)); c.fadeIn = Math.min(c.fadeIn, c.dur); c.fadeOut = Math.min(c.fadeOut, c.dur - c.fadeIn); return; }
  if (k === 'speed') { const old = c.speed || 1; c.speed = clamp(v, 0.1, 10); c.dur = clamp(c.dur * old / c.speed, 0.1, maxDurOf(c)); return; }
  if (k === 'fadeIn') { c.fadeIn = clamp(v, 0, c.dur - c.fadeOut); return; }
  if (k === 'fadeOut') { c.fadeOut = clamp(v, 0, c.dur - c.fadeIn); return; }
  const kk = kfKeyOf(c, k); if (kk && kfOf(c, kk)) { setKey(c, kk, T, v); return; }
  const [a, b, d] = k.split('.');
  if (a === 'p') c.props[b] = v;
  else if (a === 'm') { if (c.mask) c.mask[b] = v; }
  else if (a === 'a') { c.anim = c.anim || { in: 'none', out: 'none', inD: 0.5, outD: 0.5 }; c.anim[b] = v; }
  else if (a === 'g') { c.grade = c.grade || {}; c.grade[b] = v; if (b !== 'mix') delete c.grade._p; }
  else if (a === 'fx') { const f = c.fx && c.fx[+b]; if (f) f[d] = v; }
}
const fmtV = (v) => typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(+v.toFixed(2))) : '';
const slider = (k, label, v, min, max, def, step = 1) => `<div class="pp-row"><label title="${label}">${label}</label><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}" data-def="${def}" aria-label="${label}"><output data-o="${k}">${fmtV(v)}</output>${kfBtn(k)}</div>`;
const colorAmt = (label, ck, cv, ak, av, min, max, def) => `<div class="pp-row"><label>${label}</label><div class="pp-wc"><input type="color" data-k="${ck}" value="${esc(cv)}" aria-label="${label} 색"><input type="range" data-k="${ak}" min="${min}" max="${max}" step="1" value="${av}" data-def="${def}" aria-label="${label}"></div><output data-o="${ak}">${fmtV(av)}</output></div>`;
const selectRow = (k, label, v, opts) => `<div class="pp-row"><label>${label}</label><select class="pp-sel" data-k="${k}" aria-label="${label}">${opts.map(([val, l]) => `<option value="${esc(val)}"${val === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><span></span></div>`;
const isOpen = (id) => UI.open.includes(id);
const sec = (id, label, body, mod) => `<div class="pp-sec${isOpen(id) ? ' open' : ''}"><button class="pp-sh" data-sec="${id}" aria-expanded="${isOpen(id)}">${CHEV}<span>${label}</span>${mod ? '<i></i>' : ''}</button>${mod ? `<button class="pp-rs" data-reset="${id}" title="초기화" aria-label="${label} 초기화">${IC.refresh}</button>` : ''}</div><div class="pp-sb">${body}</div>`;

function transformBody(c) {
  const p = evalClip(c, T).props; let h = '';
  if (c.kind !== 'adjust') {
    h += `<div class="pp-row"><label>위치</label><div class="pp-xy"><span class="pp-pill">X<input type="number" data-k="p.x" value="${Math.round(p.x)}" aria-label="X"></span><span class="pp-pill">Y<input type="number" data-k="p.y" value="${Math.round(p.y)}" aria-label="Y"></span></div><span></span>${kfBtn('pos')}</div>`;
    h += slider('p.scale', '크기', p.scale, 5, 400, 100);
    h += slider('p.rot', '회전', p.rot || 0, -180, 180, 0);
    h += `<div class="pp-row"><label>반전</label><div class="pp-flip"><button data-act="flipX" class="${p.flipX ? 'on' : ''}" aria-pressed="${!!p.flipX}">좌우</button><button data-act="flipY" class="${p.flipY ? 'on' : ''}" aria-pressed="${!!p.flipY}">상하</button></div><span></span></div>`;
  }
  h += slider('p.opacity', '투명', p.opacity ?? 100, 0, 100, 100);
  h += selectRow('p.blend', '블렌드', p.blend || 'source-over', BLENDS);
  return h;
}
function transformMod(c) {
  const p = c.props, d = defaultProps(c.kind);
  return ['x', 'y', 'scale', 'rot', 'flipX', 'flipY', 'opacity'].some((k) => k in d && (p[k] ?? d[k]) !== d[k]) || !!blendOf(c) || ['p.x', 'p.y', 'p.scale', 'p.rot', 'p.opacity'].some((k) => kfOf(c, k));
}
function styleBody(c) {
  const p = c.props; const fonts = FONTS.includes(p.font) ? FONTS : [p.font, ...FONTS];
  let h = selectRow('p.font', '글꼴', p.font, fonts.map((f) => [f, f]));
  h += slider('p.size', '글자', p.size, 8, Math.max(400, Math.round(P.h / 2)), Math.round(P.h * 0.06));
  h += `<div class="pp-row"><label>색</label><div class="pp-flip"><input type="color" data-k="p.color" value="${esc(p.color)}" aria-label="색"><button data-act="bold" class="${p.bold ? 'on' : ''}" aria-pressed="${!!p.bold}"><b>B</b></button><button data-act="italic" class="${p.italic ? 'on' : ''}" aria-pressed="${!!p.italic}"><i>I</i></button></div><span></span></div>`;
  h += `<div class="pp-row"><label>정렬</label><div class="pp-flip">${[['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']].map(([v, l]) => `<button data-align="${v}" class="${(p.align || 'center') === v ? 'on' : ''}" aria-pressed="${(p.align || 'center') === v}">${l}</button>`).join('')}</div><span></span></div>`;
  h += colorAmt('외곽선', 'p.strokeColor', p.strokeColor || '#000000', 'p.stroke', p.stroke || 0, 0, 30, 0);
  h += colorAmt('그림자', 'p.shadowColor', p.shadowColor || '#000000', 'p.shadow', p.shadow || 0, 0, 100, 35);
  h += `<label class="pp-check"><input type="checkbox" data-k="p.box"${p.box ? ' checked' : ''}> 배경 상자</label>`;
  if (p.box) h += colorAmt('상자', 'p.boxColor', p.boxColor || '#000000', 'p.boxOpacity', p.boxOpacity ?? 60, 0, 100, 60);
  h += slider('p.lineH', '줄 간격', p.lineH || 125, 80, 250, 125) + slider('p.spacing', '자간', p.spacing || 0, -10, 50, 0);
  return h;
}
function timingBody(c) {
  let h = '';
  if (timed(c)) {
    h += `<div class="pp-row"><label>속도</label><div class="pp-flip pp-speeds">${[0.25, 0.5, 1, 1.5, 2, 4].map((v) => `<button data-speed="${v}" class="${Math.abs(c.speed - v) < 1e-3 ? 'on' : ''}">${v}×</button>`).join('')}</div><span></span></div>`;
    h += slider('speed', '배속', c.speed, 0.1, 10, 1, 0.05);
    h += `<div class="pp-row"><label>역재생</label><div class="pp-flip"><button data-act="reverse" class="${c.reverse ? 'on' : ''}" aria-pressed="${!!c.reverse}">${c.reverse ? '켜짐' : '꺼짐'}</button></div><span></span></div>`;
  }
  const fmax = Math.max(0.1, Math.min(10, +c.dur.toFixed(1)));
  h += slider('fadeIn', '페이드 인', c.fadeIn, 0, fmax, 0, 0.1) + slider('fadeOut', '페이드 아웃', c.fadeOut, 0, fmax, 0, 0.1);
  return h;
}
const timingMod = (c) => c.speed !== 1 || c.reverse || c.fadeIn > 0 || c.fadeOut > 0;
function animBody(c) {
  const a = c.anim || {}, txt = c.kind === 'text';
  const ins = txt ? ANIM_IN : ANIM_IN.filter((x) => !TEXT_ONLY_ANIM.has(x[0])), outs = txt ? ANIM_OUT : ANIM_OUT.filter((x) => !TEXT_ONLY_ANIM.has(x[0]));
  return selectRow('a.in', '등장', a.in || 'none', ins) + slider('a.inD', '길이', a.inD ?? 0.5, 0.1, 3, 0.5, 0.1) + selectRow('a.out', '퇴장', a.out || 'none', outs) + slider('a.outD', '길이', a.outD ?? 0.5, 0.1, 3, 0.5, 0.1);
}
const animMod = (c) => !!c.anim && (c.anim.in !== 'none' || c.anim.out !== 'none');
function gradeBody(c, s) {
  return s.rows.map((r) => {
    if (r === 'curves') return `<div class="pp-curve"><div class="pp-ctabs">${[['m', 'RGB'], ['r', 'R'], ['g', 'G'], ['b', 'B']].map(([k, l]) => `<button data-curve="${k}" class="c-${k}${curveCh === k ? ' on' : ''}">${l}</button>`).join('')}</div><canvas id="ppCurve" width="240" height="240" aria-label="커브"></canvas></div>`;
    if (Array.isArray(r)) { const [k, l, mn, mx] = r; return slider('g.' + k, l, getV(c, 'g.' + k), mn, mx, DEFAULT_GRADE[k]); }
    return colorAmt(r.label, 'g.' + r.color, gv(c, r.color), 'g.' + r.amt, gv(c, r.amt), 0, 100, 0);
  }).join('');
}
const secMod = (c, id) => SECTION_KEYS[id].some((k) => k === 'curves' ? !curvesIdentity(c.grade && c.grade.curves) : /C$/.test(k) ? false : gv(c, k) !== DEFAULT_GRADE[k]);

function audioBody(c) {
  const v = getV(c, 'p.volume') ?? 100, muted = v <= 0;
  return slider('p.volume', '볼륨', v, 0, 100, 100) + `<div class="pp-row"><label>음소거</label><div class="pp-flip"><button data-act="mute" class="${muted ? 'on' : ''}" aria-pressed="${muted}" title="${muted ? '소리 켜기' : '음소거'}">${muted ? IC.muted : IC.speaker}<span>${muted ? '꺼짐' : '켜짐'}</span></button></div><span></span></div>`;
}
const MASK_TYPES = [['none', '없음'], ['rect', '사각형'], ['ellipse', '원'], ['pen', '펜']];
function maskBody(c) {
  const m = c.mask ? evalClip(c, T).mask : null;
  let h = `<div class="pp-row"><label>종류</label><div class="pp-flip pp-mtypes">${MASK_TYPES.map(([v, l]) => `<button data-mask="${v}" class="${(m ? m.type : 'none') === v ? 'on' : ''}" aria-pressed="${(m ? m.type : 'none') === v}">${l}</button>`).join('')}</div><span></span></div>`;
  if (!m) return h;
  if (m.type === 'pen') h += `<div class="pp-row"><label>점</label><div class="pp-flip"><button data-act="pendraw" class="${penDraw ? 'on' : ''}" aria-pressed="${penDraw}">${penDraw ? '그리기 끝' : '펜으로 그리기'}</button><button data-act="penclear">지우기</button></div><output>${(m.pts || []).length}</output></div>`;
  else h += slider('m.x', '가로 위치', m.x ?? 50, -50, 150, 50, 0.1) + slider('m.y', '세로 위치', m.y ?? 50, -50, 150, 50, 0.1) + slider('m.w', '너비', m.w ?? 60, 0, 200, 60, 0.1) + slider('m.h', '높이', m.h ?? 60, 0, 200, 60, 0.1);
  h += slider('m.feather', '페더', m.feather || 0, 0, 200, 0) + slider('m.expand', '확장', m.expand || 0, -100, 100, 0);
  h += `<div class="pp-row"><label>옵션</label><div class="pp-flip"><button data-act="minvert" class="${m.invert ? 'on' : ''}" aria-pressed="${!!m.invert}">반전</button><button data-act="moff" class="${m.on === false ? 'on' : ''}" aria-pressed="${m.on === false}">끄기</button></div><span></span></div>`;
  return h;
}
function setMask(c, type) {
  if (c.kf) { for (const k of Object.keys(c.kf)) if (k.startsWith('m.')) delete c.kf[k]; if (!Object.keys(c.kf).length) delete c.kf; }
  const old = c.mask;
  if (type === 'none') { delete c.mask; penDraw = false; return; }
  c.mask = { type, x: 50, y: 50, w: 60, h: 60, feather: old ? old.feather || 0 : 0, expand: 0, invert: old ? !!old.invert : false, on: true, pts: type === 'pen' ? (old && old.pts) || [] : undefined };
  if (type !== 'pen') delete c.mask.pts;
  penDraw = type === 'pen' && !c.mask.pts.length;
}
function basicHTML(c) {
  const p = c.props; let h = '';
  const m = mediaOf(c); const missing = c.media && (!m || m.missing);
  if (missing) h += `<p class="pp-warn">${esc(c.media.name)} isn’t in this browser.</p><div class="pp-actions" style="margin:0 0 16px"><button data-act="relink">파일 다시 연결</button></div>`;
  if (trackOf(c).lock && !c.live) h += `<p class="pp-note">잠긴 트랙</p>`;
  if (c.kind === 'text') h += `<div style="margin:0 0 12px"><textarea class="pp-in" data-k="text" rows="2" aria-label="텍스트">${esc(c.text)}</textarea></div>`;
  if (c.kind === 'video' || c.kind === 'audio') h += sec('audio', '오디오', audioBody(c), (c.props.volume ?? 100) !== 100 || !!kfOf(c, 'p.volume'));
  if (c.kind !== 'audio') h += sec('transform', '변형', transformBody(c), transformMod(c));
  if (c.kind === 'text') h += sec('style', '텍스트 스타일', styleBody(c), false);
  h += sec('timing', timed(c) ? '속도 · 페이드' : '페이드', timingBody(c), timingMod(c));
  if (c.kind !== 'audio') h += sec('mask', '마스크', maskBody(c), !!c.mask);
  if (c.kind !== 'audio' && c.kind !== 'adjust') h += sec('anim', '애니메이션', animBody(c), animMod(c));
  h += `<div class="pp-sep"></div><div class="pp-row"><label>시작</label><input class="pp-num" type="number" step="0.1" min="0" data-k="start" value="${c.start.toFixed(2)}" aria-label="시작"><span></span></div><div class="pp-row"><label>길이</label><input class="pp-num" type="number" step="0.1" min="0.1" data-k="dur" value="${c.dur.toFixed(2)}" aria-label="길이"><span></span></div>`;
  h += `<div class="pp-actions"><button data-act="split">분할</button><button data-act="dup">복제</button>${c.kind === 'video' && c.media ? '<button data-act="detach">오디오 분리</button>' : ''}<button data-act="del" class="del">삭제</button></div>`;
  return h;
}
function colorHTML(c) {
  let h = `<canvas id="ppHisto" width="240" height="84" aria-label="히스토그램"></canvas>`;
  for (const s of GRADE_SECTIONS) h += sec(s.id, s.label, gradeBody(c, s), secMod(c, s.id));
  return h;
}
const TW = 160, TH = 90;
// 즐겨찾기(별): 룩·VST·전환·텍스트 스타일. 레일과 속성 패널이 같은 목록을 쓴다.
const favList = (kind) => { if (!UI.fav || typeof UI.fav !== 'object') UI.fav = {}; return UI.fav[kind] || (UI.fav[kind] = []); };
const isFav = (kind, id) => favList(kind).includes(id);
function toggleFav(kind, id) {
  const l = favList(kind), i = l.indexOf(id);
  if (i >= 0) l.splice(i, 1); else l.push(id);
  saveUI(); renderAssets(); if (P && LAY.props) renderProps();
}
const favStar = (th) => { const [k, id] = th.split(':'); const on = isFav(k, id); return `<span class="fav${on ? ' on' : ''}" role="button" tabindex="0" data-fav="${esc(th)}" title="${on ? '즐겨찾기에서 빼기' : '즐겨찾기'}" aria-label="${on ? '즐겨찾기에서 빼기' : '즐겨찾기에 추가'}" aria-pressed="${on}"><svg viewBox="0 0 24 24" width="12" height="12"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z"/></svg></span>`; };
// items: [[id, html]] (전체 순서). 즐겨찾기가 있으면 맨 위에 따로 상자, 그 아래 "전체".
function favWrap(kind, items, gridCls) {
  const map = new Map(items), fav = favList(kind).filter((id) => map.has(id));
  const all = items.map(([, h]) => h).join('');
  if (!fav.length) return `<div class="${gridCls}">${all}</div>`;
  return `<div class="fav-box"><p class="fav-h">즐겨찾기</p><div class="${gridCls}">${fav.map((id) => map.get(id)).join('')}</div></div><p class="fav-h fav-all">전체</p><div class="${gridCls}">${all}</div>`;
}
const thumbBtn = (attr, th, label, on, d) => `<button class="pp-look${on ? ' on' : ''}" ${attr} aria-pressed="${on}" title="${esc(d ? `${label} · ${d}` : label)}"><canvas width="${TW}" height="${TH}" data-th="${th}"></canvas>${favStar(th)}<span>${esc(label)}</span></button>`;
// 프리셋 종류 칩. 고른 종류는 속성 패널과 왼쪽 필터 목록이 같이 쓴다
const lookGroup = () => LOOK_GROUPS.find((g) => g.id === UI.lookG) || LOOK_GROUPS[0];
const lookTabs = () => `<div class="lk-tabs" role="tablist" aria-label="프리셋 종류">${LOOK_GROUPS.map((g) => `<button role="tab" data-lookg="${g.id}" class="${g === lookGroup() ? 'on' : ''}" aria-selected="${g === lookGroup()}">${g.label}</button>`).join('')}</div>`;
const lookList = () => { const g = lookGroup(); return [LOOKS[0], ...g.items.map((id) => LOOKS.find((l) => l.id === id))]; };
// 즐겨찾기는 고른 종류와 상관없이 모두 보인다
function lookGrid(card, cls) {
  const fav = favList('look').map((id) => LOOKS.find((l) => l.id === id)).filter(Boolean), grid = (l) => `<div class="${cls}">${l.map(card).join('')}</div>`;
  return (fav.length ? `<div class="fav-box"><p class="fav-h">즐겨찾기</p>${grid(fav)}</div>` : '') + lookTabs() + grid(lookList());
}
function setLookGroup(id) {
  UI.lookG = id; saveUI(); if (UI.rail === 'filter') renderAssets(); if (P && LAY.props && ppTab === 'preset') renderProps();
  for (const b of $$('.lk-tabs .on')) b.scrollIntoView({ block: 'nearest', inline: 'center' });
}
// 프리셋에 마우스를 대고 있는 동안 큰 화면에 입혀 본다 (저장 안 함)
let TRY = null;
const tryLook = (id) => { const l = id && LOOKS.find((x) => x.id === id) || null; if (l !== TRY) { TRY = l; requestRender(); } };
function withTry(draw) {
  const cs = TRY && !playing ? selClips().filter((c) => VISUAL(c) && c.kind !== 'text') : []; if (!cs.length) return draw();
  const was = cs.map((c) => [c.grade, c.fx]);
  try { for (const c of cs) putLook(c, TRY); draw(); } finally { cs.forEach((c, i) => { [c.grade, c.fx] = was[i]; }); }
}
document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const b = e.target.closest && e.target.closest('[data-look], .ac[data-asset="look"]'); tryLook(b && !e.buttons ? b.dataset.look || b.dataset.id : null); });
function presetHTML(c) {
  const cur = c.grade && c.grade._p, l = LOOKS.find((x) => x.id === cur) || (gradeIsDefault(c.grade) ? LOOKS[0] : null);
  return (l ? `<p class="lk-now"><b>${esc(l.label)}</b><span>${esc(l.d)}</span></p>` : '') + slider('g.mix', '강도', gv(c, 'mix'), 0, 100, 100) + lookGrid((x) => thumbBtn(`data-look="${x.id}"`, 'look:' + x.id, x.label, x === l, x.d), 'pp-looks');
}
function vstHTML(c) {
  let h = '';
  (c.fx || []).forEach((f, i) => {
    const d = EFFECTS[EFFECT_INDEX[f.type]]; if (!d) return;
    const off = f.on === false;
    h += `<div class="pp-fx${off ? ' off' : ''}" data-fxi="${i}"><div class="pp-fxh"><button class="grip" data-fxgrip="${i}" title="끌어서 순서 바꾸기" aria-label="${esc(d.label)} 순서">${IC.grip}</button><span>${esc(d.label)}</span><button data-fxon="${i}" title="${off ? '켜기' : '끄기'}" aria-label="${esc(d.label)} ${off ? '켜기' : '끄기'}" aria-pressed="${!off}">${off ? IC.eyeOff : IC.eye}</button><button data-fxdel="${i}" title="삭제" aria-label="${esc(d.label)} 삭제">${IC.x}</button></div>`;
    h += slider(`fx.${i}.amount`, '강도', getV(c, `fx.${i}.amount`), 0, 100, d.amount);
    if (d.ai) {
      const pick = f.target === 'pick', picking = AIX.picking && AIX.picking.cid === c.id && AIX.picking.fid === f.id;
      h += `<div class="pp-row"><label>대상</label><div class="pp-flip pp-aitgt"><button data-aitgt="${i}:all" class="${pick ? '' : 'on'}">모든 사람</button><button data-aitgt="${i}:pick" class="${pick ? 'on' : ''}${picking ? ' wait' : ''}">${picking ? '미리보기를 누르세요' : pick ? '다시 고르기' : '한 사람 고르기'}</button></div><span></span><span></span></div>`;
      const st = AIX.state; if (st === 'loading' || st === 'idle') h += '<p class="pp-note">사람 인식 모델을 받는 중</p>'; else if (st === 'error') h += `<p class="pp-note err">사람 인식 모델을 불러오지 못했어 <button class="w-btn w-in sm" data-aiload>다시 시도</button></p>`;
    }
    for (const [k, l, mn, mx, def] of d.p) {
      const modes = modeOf(d.id, k);
      if (modes) { const v = Math.round(getV(c, `fx.${i}.${k}`) ?? def); h += `<div class="pp-row"><label>${l}</label><select data-k="fx.${i}.${k}" data-num>${modes.map((m, j) => `<option value="${j}"${j === v ? ' selected' : ''}>${m}</option>`).join('')}</select><span></span><span></span></div>`; continue; }
      h += slider(`fx.${i}.${k}`, l, getV(c, `fx.${i}.${k}`) ?? def, mn, mx, def);
    }
    for (const [k, l, def] of d.colors || []) h += `<div class="pp-row"><label>${l}</label><input type="color" data-k="fx.${i}.${k}" value="${esc(f[k] || def)}" aria-label="${l}"><span></span></div>`;
    h += '</div>';
  });
  return h + favWrap('fx', EFFECTS_UI.map((d) => [d.id, thumbBtn(`data-fxadd="${d.id}"`, 'fx:' + d.id, d.label, (c.fx || []).some((f) => f.type === d.id))]), 'pp-looks');
}
function transHTMLProps(tr) {
  const v = transValid(tr); const d = v ? v.d : tr.dur; const mx = v ? Math.max(0.2, +Math.min(3, v.a.dur, v.b.dur).toFixed(1)) : 3;
  return `<p class="pp-title">전환</p><p class="pp-note">${esc((TRANSITIONS.find((x) => x[0] === tr.type) || [, ''])[1])} · ${d.toFixed(1)}s</p>` + slider('tr.dur', '길이', +d.toFixed(2), 0.1, mx, 0.6, 0.1) +
    `${favWrap('tr', TRANSITIONS.map(([id, l]) => [id, thumbBtn(`data-trtype="${id}"`, 'tr:' + id, l, tr.type === id)]), 'pp-looks')}<div class="pp-actions"><button data-act="trdel" class="del">전환 삭제</button></div>`;
}
const PP_TABS = [['basic', '기본'], ['color', '색보정'], ['preset', '프리셋'], ['vst', 'VST']];
function renderProps() {
  const box = $('#props'); if (!P || !LAY.props) return;
  if (box.contains(document.activeElement) && document.activeElement.matches('input[type=range],textarea,input[type=number],input[type=text],input[type=color]') && pending) return;
  const tr = TRSEL && P.transitions.find((x) => x.id === TRSEL);
  if (tr) {
    const st = box.dataset.for === 'tr' + tr.id ? box.scrollTop : 0;
    box.innerHTML = transHTMLProps(tr); box.scrollTop = st; box.dataset.for = 'tr' + tr.id;
    $$('#props canvas[data-th]').forEach(paintAssetThumb); return;
  }
  TRSEL = null;
  const c = selClip();
  if (!c) {
    box.innerHTML = `<p class="pp-title">${esc(P.name)}</p><div class="pp-meta">${P.w}×${P.h} · ${P.fps}fps<br>${fmt(duration())} · ${P.clips.length} clips${P.markers.length ? ` · ${P.markers.length} markers` : ''}</div>`;
    box.dataset.for = ''; return;
  }
  const vis = VISUAL(c); const tab = vis ? ppTab : 'basic'; curC = c;
  let h = `<div class="pp-tabs" role="tablist">${PP_TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" class="${tab === k ? 'on' : ''}" aria-selected="${tab === k}"${k !== 'basic' && !vis ? ' disabled' : ''}>${l}</button>`).join('')}</div>`;
  h += kfBarHTML(c);
  if (SELS.size > 1) h += `<p class="pp-note">${SELS.size}개 선택${tab === 'preset' || tab === 'vst' ? ' · 모두에 적용' : ''}</p>`;
  h += tab === 'basic' ? basicHTML(c) : tab === 'color' ? colorHTML(c) : tab === 'preset' ? presetHTML(c) : vstHTML(c);
  const st = box.dataset.for === c.id + tab ? box.scrollTop : 0;
  box.innerHTML = h; box.scrollTop = st; box.dataset.for = c.id + tab;
  if (tab === 'color') { drawCurve(); histoAt = 0; drawHisto(); }
  else if (tab !== 'basic') { thumbsStale = true; requestRender(); if (!LAY.preview) requestAnimationFrame(refreshThumbs); }
}
// 히스토그램 (색보정 탭): 미리보기 화면에서 RGB 분포
let histoAt = 0; const histoCv = document.createElement('canvas');
function drawHisto() {
  const cv = $('#ppHisto'); if (!cv || !cv.offsetParent || !LAY.preview) return;
  const now = performance.now(); if (playing && now - histoAt < 150) return; histoAt = now;
  const w = 128, h = Math.max(1, Math.round(w * pv.height / pv.width)); histoCv.width = w; histoCv.height = h;
  const hx = histoCv.getContext('2d', { willReadFrequently: true }); hx.drawImage(pv, 0, 0, w, h);
  let d; try { d = hx.getImageData(0, 0, w, h).data; } catch { return; }
  const N = 64, bins = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  for (let i = 0; i < d.length; i += 4) for (let ch = 0; ch < 3; ch++) bins[ch][d[i + ch] >> 2]++;
  let mx = 1; for (const b of bins) for (let i = 1; i < N - 1; i++) mx = Math.max(mx, b[i]);
  const x = cv.getContext('2d'), W = cv.width, H = cv.height;
  x.globalCompositeOperation = 'source-over'; x.fillStyle = '#1d1d1f'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
  ['rgba(255,70,70,.85)', 'rgba(60,220,90,.85)', 'rgba(70,120,255,.9)'].forEach((col, ch) => {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, H);
    for (let i = 0; i < N; i++) x.lineTo(i / (N - 1) * W, H - Math.min(1, bins[ch][i] / mx) * (H - 4));
    x.lineTo(W, H); x.closePath(); x.fill();
  });
  x.globalCompositeOperation = 'source-over';
}

// 커브 편집기: 클릭 = 점 추가·끌기, 더블클릭/우클릭 = 점 지우기
const CURVE_COL = { m: '#ffffff', r: '#ff5b5b', g: '#4cd964', b: '#4a90ff' };
const CPAD = 10;
const curvePts = (c, ch) => (c.grade && c.grade.curves && c.grade.curves[ch]) || IDENTITY_CURVE;
function drawCurve() {
  const cv = $('#ppCurve'); const c = selClip(); if (!cv || !c || !cv.offsetParent) return;
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, iw = W - CPAD * 2, ih = H - CPAD * 2;
  const X = (v) => CPAD + v * iw, Y = (v) => CPAD + (1 - v) * ih;
  x.clearRect(0, 0, W, H); x.fillStyle = '#1d1d1f'; x.fillRect(0, 0, W, H);
  x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.09)';
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(X(i / 4), Y(0)); x.lineTo(X(i / 4), Y(1)); x.moveTo(X(0), Y(i / 4)); x.lineTo(X(1), Y(i / 4)); x.stroke(); }
  x.strokeStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(1), Y(1)); x.stroke();
  const plot = (ch, a, w) => { const f = curveFn(curvePts(c, ch)); x.strokeStyle = CURVE_COL[ch]; x.globalAlpha = a; x.lineWidth = w; x.beginPath(); for (let i = 0; i <= 64; i++) { const v = i / 64; i ? x.lineTo(X(v), Y(f(v))) : x.moveTo(X(v), Y(f(v))); } x.stroke(); x.globalAlpha = 1; };
  for (const ch of ['m', 'r', 'g', 'b']) if (ch !== curveCh && curvePts(c, ch) !== IDENTITY_CURVE) plot(ch, 0.35, 1.2);
  plot(curveCh, 1, 2);
  x.fillStyle = '#1d1d1f'; x.strokeStyle = CURVE_COL[curveCh]; x.lineWidth = 2;
  for (const [a, b] of curvePts(c, curveCh)) { x.beginPath(); x.arc(X(a), Y(b), 4.5, 0, Math.PI * 2); x.fill(); x.stroke(); }
}
function curveHit(cv, e) {
  const r = cv.getBoundingClientRect(), kx = cv.width / r.width, ky = cv.height / r.height;
  const px = (e.clientX - r.left) * kx, py = (e.clientY - r.top) * ky;
  return { v: [clamp((px - CPAD) / (cv.width - CPAD * 2), 0, 1), clamp(1 - (py - CPAD) / (cv.height - CPAD * 2), 0, 1)], px, py, X: (v) => CPAD + v * (cv.width - CPAD * 2), Y: (v) => CPAD + (1 - v) * (cv.height - CPAD * 2), k: kx };
}
function curveRemove(c, idx) {
  const pts = curvePts(c, curveCh); if (idx <= 0 || idx >= pts.length - 1) return;
  edit(() => { c.grade.curves[curveCh].splice(idx, 1); delete c.grade._p; });
}
function nearestPt(c, h) { const pts = curvePts(c, curveCh); let best = -1, bd = 12 * h.k; pts.forEach(([a, b], i) => { const d = Math.hypot(h.X(a) - h.px, h.Y(b) - h.py); if (d < bd) { bd = d; best = i; } }); return best; }
$('#props').addEventListener('pointerdown', (e) => {
  const cv = e.target.closest('#ppCurve'); const c = selClip(); if (!cv || !VISUAL(c)) return;
  e.preventDefault(); const h = curveHit(cv, e); let idx = nearestPt(c, h);
  if (e.button === 2) { curveRemove(c, idx); return; }
  if (e.button !== 0) return;
  beginEdit();
  c.grade = c.grade || {}; const old = c.grade.curves || {};
  c.grade.curves = Object.fromEntries(['m', 'r', 'g', 'b'].map((k) => [k, clone(old[k] || IDENTITY_CURVE)])); delete c.grade._p;
  const pts = c.grade.curves[curveCh];
  if (idx < 0) { idx = pts.findIndex((p) => p[0] > h.v[0]); if (idx <= 0) idx = idx === 0 ? 1 : pts.length - 1; pts.splice(idx, 0, [h.v[0], h.v[1]]); }
  const mv = (ev) => {
    const q = curveHit(cv, ev).v; const lo = idx > 0 ? pts[idx - 1][0] + 0.01 : 0, hi = idx < pts.length - 1 ? pts[idx + 1][0] - 0.01 : 1;
    pts[idx] = [clamp(q[0], lo, hi), q[1]]; drawCurve(); requestRender();
  };
  mv(e); cv.setPointerCapture(e.pointerId);
  cv.onpointermove = mv;
  cv.onpointerup = cv.onpointercancel = () => { cv.onpointermove = cv.onpointerup = cv.onpointercancel = null; endEdit(); changed(); };
});
$('#props').addEventListener('contextmenu', (e) => {
  if (e.target.closest('#ppCurve')) { e.preventDefault(); return; }
  const b = e.target.closest('.kf[data-kf]'); const c = selClip(); if (!b || !c) return;
  e.preventDefault(); const keys = kfKeysFor(c, b.dataset.kf).filter((kk) => kfOf(c, kk)); if (keys.length) edit(() => { for (const kk of keys) clearKeys(c, kk); });
});
// VST 카드 순서: 손잡이를 위아래로 끌기
$('#props').addEventListener('pointerdown', (e) => {
  const g = e.target.closest('[data-fxgrip]'); const c = selClip(); if (!g || !c || e.button !== 0) return;
  e.preventDefault(); const i0 = +g.dataset.fxgrip, cards = $$('#props .pp-fx'), card = cards[i0]; if (!card) return;
  const y0 = e.clientY; let j = i0; g.setPointerCapture(e.pointerId); card.classList.add('drag');
  g.onpointermove = (ev) => {
    card.style.transform = `translateY(${ev.clientY - y0}px)`;
    const y = card.getBoundingClientRect().top + card.offsetHeight / 2;
    j = cards.filter((el, k) => k !== i0 && el.getBoundingClientRect().top + el.offsetHeight / 2 < y).length;
  };
  g.onpointerup = g.onpointercancel = () => {
    g.onpointermove = g.onpointerup = g.onpointercancel = null; card.style.transform = ''; card.classList.remove('drag');
    if (j !== i0) edit(() => { const [f] = c.fx.splice(i0, 1); c.fx.splice(j, 0, f); });
  };
});

// 프리셋·VST 썸네일: 선택한 클립의 지금 프레임에 각 룩/효과를 입혀서
let thumbBase = null, thumbScene = null, sampleCv = null;
function sampleImage() { // 영상이 아직 없을 때 보여 줄 장면: 해 질 녘 언덕과 사람
  if (sampleCv) return sampleCv;
  sampleCv = document.createElement('canvas'); sampleCv.width = TW; sampleCv.height = TH; const x = sampleCv.getContext('2d'), W = TW, H = TH;
  const lin = (y0, y1, ...s) => { const g = x.createLinearGradient(0, H * y0, 0, H * y1); s.forEach((c, i) => g.addColorStop(i / (s.length - 1), c)); return g; };
  const rad = (cx, cy, r, ...s) => { const g = x.createRadialGradient(W * cx, H * cy, 0, W * cx, H * cy, H * r); s.forEach((c, i) => g.addColorStop(i / (s.length - 1), c)); return g; };
  const hill = (y, a, f, o, fill) => { x.fillStyle = fill; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 2) x.lineTo(i, H * (y + a * Math.sin(i / W * f + o) + a * 0.4 * Math.sin(i / W * f * 2.7 + o))); x.lineTo(W, H); x.fill(); };
  x.fillStyle = lin(0, 0.66, '#5f93c4', '#a9c3d6', '#f2cf9f', '#f3b06f'); x.fillRect(0, 0, W, H);
  x.fillStyle = rad(0.24, 0.5, 0.75, 'rgba(255,240,205,.95)', 'rgba(255,214,150,.4)', 'rgba(255,200,130,0)'); x.fillRect(0, 0, W, H);
  hill(0.56, 0.05, 6, 0.4, lin(0.5, 0.75, '#8e9bb0', '#a08d86')); hill(0.66, 0.035, 8, 2.1, lin(0.6, 0.85, '#8a7f5a', '#6d6a44')); hill(0.78, 0.03, 5, 4.4, lin(0.74, 1, '#6f7d43', '#33401f'));
  const cx = W * 0.66; // 사람: 청재킷, 갈색 머리
  x.fillStyle = lin(0.62, 1, '#41597a', '#1d2a3f'); x.beginPath(); x.moveTo(cx - 32, H); x.quadraticCurveTo(cx - 28, H * 0.74, cx - 8, H * 0.69); x.lineTo(cx + 8, H * 0.69); x.quadraticCurveTo(cx + 28, H * 0.74, cx + 32, H); x.fill();
  x.fillStyle = '#b3785a'; x.fillRect(cx - 6, H * 0.56, 12, H * 0.16);
  x.fillStyle = '#3a2419'; x.beginPath(); x.ellipse(cx + 1.5, H * 0.38, 17, 21, 0, 0, 7); x.fill();
  const fg = x.createLinearGradient(cx - 13, 0, cx + 14, 0); fg.addColorStop(0, '#f3c6a2'); fg.addColorStop(0.55, '#d89c78'); fg.addColorStop(1, '#94603f');
  x.fillStyle = fg; x.beginPath(); x.ellipse(cx, H * 0.43, 12.5, 16.5, 0, 0, 7); x.fill();
  x.fillStyle = '#3a2419'; x.beginPath(); x.ellipse(cx + 2, H * 0.27, 14, 8, 0.12, 0, 7); x.fill();
  return sampleCv;
}
function cover(x, src, sw, sh) { const k = Math.max(TW / sw, TH / sh); x.drawImage(src, (TW - sw * k) / 2, (TH - sh * k) / 2, sw * k, sh * k); }
function makeThumbBase(c) {
  thumbBase = thumbBase || document.createElement('canvas'); thumbBase.width = TW; thumbBase.height = TH;
  const x = thumbBase.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, TW, TH);
  if (c.kind === 'adjust') {
    const others = P.clips.some((o) => o.id !== c.id && o.kind !== 'audio' && o.kind !== 'adjust' && activeAt(o, T));
    if (!others) { x.drawImage(sampleImage(), 0, 0); return; }
    const s = Math.min(1, 320 / P.w); thumbScene = thumbScene || document.createElement('canvas');
    thumbScene.width = Math.max(1, Math.round(P.w * s)); thumbScene.height = Math.max(1, Math.round(P.h * s));
    drawScene(thumbScene.getContext('2d'), T, s, c.id); cover(x, thumbScene, thumbScene.width, thumbScene.height); return;
  }
  const src = srcOf(c);
  if (src) cover(x, src, src.videoWidth || src.naturalWidth || src.width, src.videoHeight || src.naturalHeight || src.height);
  else x.drawImage(sampleImage(), 0, 0);
}
function refreshThumbs() {
  thumbsStale = false;
  const c = selClip(); const cvs = $$('#props canvas[data-th]'); if (!c || !cvs.length || !VISUAL(c)) return;
  makeThumbBase(c);
  const opt = { time: Math.max(0, T - c.start), ppu: TW / 480 };
  for (const el of cvs) {
    const [kind, id] = el.dataset.th.split(':'); let out = null;
    if (GR.ok) {
      if (kind === 'look') { const l = LOOKS.find((q) => q.id === id); if (l) out = GR.render(thumbBase, TW, TH, l.g, lookFx(l), { ...opt, key: 'th:' + id }); }
      else out = GR.render(thumbBase, TW, TH, c.grade, [newEffect(id)], thumbOpt(opt, id));
    }
    const x = el.getContext('2d'); x.clearRect(0, 0, TW, TH); x.drawImage(out || thumbBase, 0, 0, TW, TH);
  }
}

function resetSec(c, id) {
  edit(() => {
    if (id === 'transform') { const d = defaultProps(c.kind); for (const k of ['x', 'y', 'scale', 'rot', 'flipX', 'flipY', 'opacity']) { if (k in d) c.props[k] = d[k]; if (c.kf) delete c.kf['p.' + k]; } delete c.props.blend; if (c.kf && !Object.keys(c.kf).length) delete c.kf; return; }
    if (id === 'timing') { setV(c, 'speed', 1); c.reverse = false; c.fadeIn = 0; c.fadeOut = 0; return; }
    if (id === 'anim') { c.anim = { in: 'none', out: 'none', inD: 0.5, outD: 0.5 }; return; }
    c.grade = c.grade || {};
    for (const k of SECTION_KEYS[id]) { if (k === 'curves') c.grade.curves = null; else delete c.grade[k]; if (c.kf) delete c.kf['g.' + k]; }
    if (c.kf && !Object.keys(c.kf).length) delete c.kf;
    if (!c.grade.film) delete c.grade._p;
  });
}
// 프리셋에 딸린 효과(그레인·블룸 …). 프리셋을 바꾸면 이전 프리셋의 효과는 빠진다.
const lookFx = (l) => (l.fx || []).map(([type, o]) => ({ ...newEffect(type), ...o, _look: l.id }));
// 썸네일: AI 효과는 가짜 사람 마스크로 보여 준다
let demoMaskCv = null;
const thumbOpt = (opt, id) => { const d = EFFECTS[EFFECT_INDEX[id]]; const o = { ...opt, key: 'th:' + id }; if (d && d.ai) o.mask = demoMaskCv || (demoMaskCv = AIX.demoMask(TW, TH)); return o; };
// 룩을 입힌다. 앞 룩의 값·효과는 빠지고, 내가 따로 만진 값(노출 등)은 남는다. 원본은 모두 지운다
function putLook(c, l, mix = gv(c, 'mix')) {
  const g = c.grade || {}, was = g._p && LOOKS.find((x) => x.id === g._p), own = {};
  const known = g._p ? was && (was.g.film || '') === (g.film || '') && !!g.film : !g.film; // 옛 프로젝트의 같은 이름 룩은 값이 달라서 통째로 바꾼다
  if (l.id !== 'original' && known) for (const k in DEFAULT_GRADE) if (k !== 'film' && k !== 'mix' && g[k] !== undefined && JSON.stringify(g[k]) !== JSON.stringify(was && was.g[k] !== undefined ? was.g[k] : DEFAULT_GRADE[k])) own[k] = clone(g[k]);
  c.grade = { ...clone(l.g), ...own, mix }; if (l.id !== 'original') c.grade._p = l.id;
  c.fx = (c.fx || []).filter((f) => !f._look).concat(lookFx(l));
}
function applyLook(id) {
  const l = LOOKS.find((x) => x.id === id); const cs = selClips().filter(VISUAL); if (!l || !cs.length) return;
  TRY = null; edit(() => { for (const c of cs) putLook(c, l); });
}
function toggleFx(id) {
  const c = selClip(); const cs = selClips().filter(VISUAL); if (!cs.length || !EFFECTS[EFFECT_INDEX[id]]) return;
  const on = VISUAL(c) && (c.fx || []).some((f) => f.type === id);
  edit(() => { for (const x of cs) { x.fx = (x.fx || []).filter((f) => f.type !== id); if (!on) x.fx.push(newEffect(id)); } });
}
function updatePropInputs() {
  const c = selClip(); if (!c) return;
  for (const el of $$('#props [data-k]')) {
    if (el === document.activeElement) continue; const k = el.dataset.k; const v = getV(c, k);
    if (el.type === 'checkbox') el.checked = !!v;
    else if (v !== undefined && v !== null) el.value = (k === 'start' || k === 'dur') ? v.toFixed(2) : typeof v === 'number' ? Math.round(v * 100) / 100 : v;
    const o = $(`#props [data-o="${k}"]`); if (o) o.textContent = fmtV(v);
  }
}
$('#props').addEventListener('input', (e) => {
  const el = e.target; const k = el.dataset.k;
  if (k === 'tr.dur') { const tr = P.transitions.find((x) => x.id === TRSEL); const v = parseFloat(el.value); if (!tr || !isFinite(v)) return; beginEdit(); tr.dur = v; const o = $('#props [data-o="tr.dur"]'); if (o) o.textContent = fmtV(v); requestRender(); scheduleSave(); return; }
  const c = selClip(); if (!k || !c || el.type === 'checkbox') return;
  const num = el.type === 'range' || el.type === 'number';
  const v = num ? parseFloat(el.value) : el.value; if (num && !isFinite(v)) return;
  beginEdit(); setV(c, k, v);
  const o = $(`#props [data-o="${k}"]`); if (o) o.textContent = fmtV(v);
  if (k === 'text' || k === 'start' || k === 'dur' || k === 'speed' || k === 'fadeIn' || k === 'fadeOut' || k === 'p.volume') { const ce = $(`.clip[data-id="${c.id}"]`, tlRows); if (ce) { ce.style.left = c.start * pps + 'px'; ce.style.width = c.dur * pps + 'px'; refreshClipEl(ce, c); } }
  if (!playing) syncPaused(); requestRender(); scheduleSave();
});
$('#props').addEventListener('change', (e) => {
  const el = e.target; const k = el.dataset.k;
  if (k === 'tr.dur') { endEdit(); changed(); return; }
  if (el.dataset.kfease !== undefined) { const cc = selClip(); if (cc) edit(() => { for (const [kk, i] of kfHere(cc)) cc.kf[kk][i].e = el.value; }); return; }
  const c = selClip(); if (!k || !c) return;
  if (el.type === 'checkbox') { edit(() => setV(c, k, el.checked)); return; }
  if (el.tagName === 'SELECT') { beginEdit(); setV(c, k, el.dataset.num !== undefined ? +el.value : el.value); endEdit(); changed(); return; }
  if (k === 'start' || k === 'dur' || k === 'speed') fixOverlap(c);
  const focused = document.activeElement === el;
  endEdit(); renderTimeline(); placePlayhead();
  if (k === 'text') { updatePropInputs(); return; }
  renderProps(); if (focused) { const again = $(`#props [data-k="${k}"]`); if (again) again.focus(); }
});
$('#props').addEventListener('dblclick', (e) => {
  const cv = e.target.closest('#ppCurve'); if (cv) { const cc = selClip(); if (VISUAL(cc)) curveRemove(cc, nearestPt(cc, curveHit(cv, e))); return; }
  const el = e.target.closest('input[type=range]'); if (!el || el.dataset.def === undefined) return;
  if (el.dataset.k === 'tr.dur') { const tr = P.transitions.find((x) => x.id === TRSEL); if (tr) edit(() => { tr.dur = parseFloat(el.dataset.def); }); return; }
  const c = selClip(); if (!c) return;
  edit(() => { setV(c, el.dataset.k, parseFloat(el.dataset.def)); if (el.dataset.k === 'speed') fixOverlap(c); });
});
$('#props').addEventListener('click', (e) => {
  const fv = e.target.closest('[data-fav]'); if (fv) { e.preventDefault(); const [k, id] = fv.dataset.fav.split(':'); toggleFav(k, id); return; }
  const t = e.target.closest('button'); if (!t || t.disabled) return;
  if (t.dataset.tab) { ppTab = t.dataset.tab; renderProps(); return; }
  if (t.dataset.trtype) { const tr = P.transitions.find((x) => x.id === TRSEL); if (tr) edit(() => { tr.type = t.dataset.trtype; }); return; }
  if (t.dataset.act === 'trdel') return delTrans();
  if (t.dataset.sec) {
    const id = t.dataset.sec, i = UI.open.indexOf(id); if (i >= 0) UI.open.splice(i, 1); else UI.open.push(id); saveUI();
    t.parentElement.classList.toggle('open', i < 0); t.setAttribute('aria-expanded', String(i < 0)); if (id === 'rgb') drawCurve(); return;
  }
  const c = selClip(); if (!c) return;
  if (t.dataset.reset) return resetSec(c, t.dataset.reset);
  if (t.dataset.curve) { curveCh = t.dataset.curve; $$('#props [data-curve]').forEach((b) => b.classList.toggle('on', b === t)); drawCurve(); return; }
  if (t.dataset.lookg) return setLookGroup(t.dataset.lookg);
  if (t.dataset.look) return applyLook(t.dataset.look);
  if (t.dataset.fxadd) return toggleFx(t.dataset.fxadd);
  if (t.dataset.fxdel) { const i = +t.dataset.fxdel; edit(() => { const f = c.fx[i]; c.fx.splice(i, 1); if (f && c.kf) { for (const k of Object.keys(c.kf)) if (k.startsWith(`fx.${f.id}.`)) delete c.kf[k]; if (!Object.keys(c.kf).length) delete c.kf; } }); return; }
  if (t.dataset.aiload !== undefined) { AIX.load().catch(() => {}); renderProps(); return; }
  if (t.dataset.aitgt) {
    const [i, m] = t.dataset.aitgt.split(':'); const f = c.fx[+i]; if (!f) return;
    if (m === 'all') { AIX.picking = null; edit(() => { f.target = 'all'; }); return; }
    AIX.picking = { cid: c.id, fid: f.id }; renderProps(); toast('미리보기에서 사람을 누르세요'); return;
  }
  if (t.dataset.fxon) { const f = c.fx[+t.dataset.fxon]; if (f) edit(() => { f.on = f.on === false; }); return; }
  if (t.dataset.kf) { const keys = kfKeysFor(c, t.dataset.kf); if (!keys.length) return; const st = kfState(c, keys); edit(() => { for (const kk of keys) { if (st === 'on') { if (keyIdx(kfOf(c, kk), localT(c, T)) >= 0) toggleKey(c, kk); } else if (keyIdx(kfOf(c, kk), localT(c, T)) < 0) toggleKey(c, kk); } }); return; }
  if (t.dataset.kfall) { const here = kfHere(c); edit(() => { if (here.length) for (const [kk] of here) toggleKey(c, kk); else for (const kk of Object.keys(c.kf || {})) setKey(c, kk, T, valueAt(c, kk, T)); }); return; }
  if (t.dataset.kfnav) { const lt = localT(c, T), ts = kfTimes(c), tol = kfTol(); const nt = +t.dataset.kfnav > 0 ? ts.find((x) => x > lt + tol) : ts.filter((x) => x < lt - tol).pop(); if (nt !== undefined) setT(c.start + nt); return; }
  if (t.dataset.mask) { const ty = t.dataset.mask; edit(() => setMask(c, ty)); if (ty !== 'none' && !UI.open.includes('mask')) { UI.open.push('mask'); saveUI(); renderProps(); } requestRender(); return; }
  const a = t.dataset.act;
  if (t.dataset.speed) { edit(() => { setV(c, 'speed', +t.dataset.speed); fixOverlap(c); }); return; }
  if (t.dataset.align) { edit(() => { c.props.align = t.dataset.align; }); return; }
  if (a === 'flipX' || a === 'flipY' || a === 'bold' || a === 'italic') edit(() => { c.props[a] = !c.props[a]; });
  else if (a === 'reverse') edit(() => { c.reverse = !c.reverse; });
  else if (a === 'mute') { const v = getV(c, 'p.volume') ?? 100; edit(() => { if (v > 0) { c.props.volBefore = v; kset(c, 'p.volume', 0); } else kset(c, 'p.volume', c.props.volBefore || 100); }); }
  else if (a === 'pendraw') { penDraw = !penDraw; renderProps(); requestRender(); }
  else if (a === 'penclear') { edit(() => { if (c.mask) c.mask.pts = []; }); penDraw = true; renderProps(); requestRender(); }
  else if (a === 'minvert' || a === 'moff') { if (c.mask) edit(() => { if (a === 'minvert') c.mask.invert = !c.mask.invert; else c.mask.on = c.mask.on === false; }); }
  else if (a === 'split') splitSel(); else if (a === 'dup') dupSel(); else if (a === 'del') delSel(); else if (a === 'detach') detachAudio(c);
  else if (a === 'relink') $('#relinkIn').click();
});
$('#relinkIn').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; const c = selClip(); if (!f || !c || !c.media) return;
  const m = await probe(f); if (m.error) { toast('This file can’t be played in this browser.'); return; }
  if (m.kind !== c.kind) { toast(`Pick a ${c.kind} file.`); return; }
  ensureSaved(m); const old = c.media.key;
  edit(() => { for (const x of P.clips) if (x.media && x.media.key === old) { x.media = metaOf(m); if (x.in + x.dur > m.duration && m.duration) x.dur = Math.max(0.1, m.duration - x.in); } });
  SESSION.add(m.key); if (LAY.files) renderAssets();
});
function fixOverlap(c) { const ti = trackIndex(c.track); if (overlaps(ti, c.start, c.dur, c.id)) c.track = P.tracks[freeTrack(ti, c.start, c.dur, c.id, c.kind)].id; }
