'use strict';
// 프리셋 탭: 종류별 카드(지금 사진에 입힌 썸네일), 대면 미리보기, 누르면 적용, 강도, 내 프리셋 저장, 보정 복사/붙여넣기.
// 프리셋은 직접 만진 보정(base) 위에 더해진다. 그래서 다른 프리셋으로 바꿔도 내가 맞춘 밝기·색온도는 남는다.
let thumbEng = null, thumbSrc = null, thumbRun = 0; const thumbCache = new Map();
let pCat = 'auto';
const CATS = () => [['auto', '자동'], ...PRESET_GROUPS.map((g) => [g.id, g.label]), ['mine', '내 프리셋']];
const catItems = () => pCat === 'auto' ? autoItems() : pCat === 'mine' ? presetStore.list.slice().sort((a, b) => b.updated - a.updated).map((p) => ({ id: 'u:' + p.id, label: p.name })) : PRESET_GROUPS.find((g) => g.id === pCat).items;

function presetById(id) {
  if (id.startsWith('u:')) { const u = presetStore.list.find((x) => 'u:' + x.id === id); return u && { id, label: u.name, s: u.s, own: true }; }
  return autoById(id) || PRESETS.find((x) => x.id === id);
}
// 내 프리셋은 저장한 값 그대로 바꾸고, 기본 프리셋은 더한다
function overlay(base, p, k = 1) {
  if (!p.own) return applyPreset(base, p.s, k);
  const o = clone(base);
  for (const [key, v] of Object.entries(p.s || {})) { const b = base[key]; if (b === undefined || key === 'look') continue; o[key] = typeof b === 'number' ? b + (v - b) * k : Array.isArray(b) && Array.isArray(v) ? b.map((x, i) => x + ((v[i] ?? x) - x) * k) : k >= 0.5 ? clone(v) : clone(b); }
  return o;
}
// 지금 입힌 프리셋과 그 밑의 내 보정. 값을 직접 만졌거나 되돌렸으면 S.look 에서 다시 구한다
const curLook = () => presetState || lookOf(S);
function lookOf(s) {
  const p = s.look && presetById(s.look.id); if (!p) return null;
  const v = s.look.v, ps = v ? autoPs(p.s, v) : p.s, base = p.own ? clone(s) : removePreset(s, ps, s.look.amt); base.look = null;
  return { id: p.id, label: p.label, ps, own: !!p.own, base, amount: s.look.amt, ...(v && { v }) };
}
const lookBase = () => { const c = curLook(); if (c) return c.base; const b = clone(S); b.look = null; return b; };
function withLook(c) {
  const s = normalize(overlay(c.base, { own: c.own, s: c.ps }, c.amount)); s.look = { id: c.id, amt: c.amount, ...(c.v && { v: c.v }) }; return s;
}
function setLook(c) { S = withLook(c); presetState = c; }

function lookInfo() {
  const c = curLook(), p = c && presetById(c.id);
  return { c, p, k: c ? Math.round(c.amount * 100) : 100 };
}
function presetsHTML() {
  const { c, p, k } = lookInfo(), items = catItems();
  const card = (id, l, d, x = '') => `<button class="pcard${(c ? c.id : '') === id ? ' on' : ''}" data-look="${esc(id)}"${d ? ` title="${esc(d)}"` : ''}><span class="pi"><img data-pt="${esc(id)}" alt="">${x}</span><span class="pl">${esc(l)}</span></button>`;
  return `<div class="amt"><div class="p-cats">${CATS().map(([id, l]) => `<button data-cat="${id}" class="${id === pCat ? 'on' : ''}">${l}</button>`).join('')}</div>`
    + `<div class="lk" id="lkName"><b>${esc(p ? p.label : '원본')}</b><span>${esc(p?.d || '')}</span></div>`
    + `<div class="row"><label>강도</label><input type="range" id="pAmt" min="0" max="200" step="1" value="${k}" aria-label="강도"${c ? '' : ' disabled'}><input class="v" id="pAmtV" value="${k}%" disabled></div>`
    + `<div class="pbtns"><button data-act="auto">자동 보정</button><button data-act="savepreset">저장</button><button data-act="copy" title="Ctrl+Shift+C">복사</button><button data-act="paste" title="Ctrl+Shift+V">붙여넣기</button></div></div>`
    + `<div class="pgrid">${card('', '원본', '')}${items.map((q) => card(q.id, q.label, q.d, pCat === 'mine' ? `<span class="px" data-updel="${esc(q.id.slice(2))}" title="삭제">✕</span>` : '')).join('')}</div>`
    + (pCat === 'mine' && !items.length ? '<p class="note">지금 보정을 저장하면 다른 사진에도 한 번에 쓸 수 있어요.</p>' : '');
}
// 카드를 다시 만들지 않고 고른 표시·이름·강도만 바꾼다
function lookUI() {
  const { c, p, k } = lookInfo(); if (pTab !== 'presets' || !$('#lkName')) return;
  for (const b of $$('#pBody .pcard')) b.classList.toggle('on', b.dataset.look === (c ? c.id : ''));
  $('#lkName').innerHTML = `<b>${esc(p ? p.label : '원본')}</b><span>${esc(p?.d || '')}</span>`;
  $('#pAmt').disabled = !c; $('#pAmt').value = k; $('#pAmtV').value = k + '%';
}
function catScroll(x) {
  const r = $('#pBody .p-cats'), on = $('.on', r); if (!r || !on) return;
  r.scrollLeft = x == null ? on.offsetLeft - (r.clientWidth - on.offsetWidth) / 2 : x;
}
function pickCat(id) {
  pCat = id; renderPanel(); $('#pBody').scrollTop = 0;
  const r = $('#pBody .p-cats'), on = $('.on', r); r.scrollTo({ left: on.offsetLeft - (r.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
}

// 썸네일: 작은 엔진 하나로 내 보정 위에 각 프리셋을 그려 본다. 필름 색 표는 한꺼번에 받고 오는 대로 그린다
async function presetThumbs() {
  if (!IMG) return; const run = ++thumbRun;
  if (!thumbEng) { const c = document.createElement('canvas'); try { thumbEng = createEngine(c); thumbEng.canvas = c; } catch { return; } }
  if (thumbSrc !== IMG) {
    const sq = Math.min(IMG.w, IMG.h), n = Math.min(320, sq), sc = scaled(IMG.src, IMG.w, IMG.h, Math.round(n * Math.max(IMG.w, IMG.h) / sq)), q = document.createElement('canvas');
    q.width = q.height = n; q.getContext('2d').drawImage(sc, (n - sc.width) / 2, (n - sc.height) / 2);
    thumbEng.setImage(q, n, n); thumbSrc = IMG; thumbCache.clear();
  }
  const base = { ...lookBase(), masks: [] }, cur = curLook(); let wait = Promise.resolve(), m = null;
  if (pCat === 'auto') { // 자동은 사진을 잰 뒤에. 어울리는 차례로 카드를 다시 놓는다
    const was = catItems().map((p) => p.id).join(); m = await autoMeasure(IMG); if (run !== thumbRun || !IMG) return;
    if (catItems().map((p) => p.id).join() !== was) { renderPanel(); return; }
  }
  if (thumbCache.size > 240) thumbCache.clear();
  await Promise.all($$('#pBody img[data-pt]').map(async (img) => {
    const id = img.dataset.pt, p = id && presetById(id), auto = !!p && !!autoById(id); if (id && !p) return;
    let s = p && !auto ? normalize(overlay(base, p)) : base; try { await loadFilm(auto ? p.s.film : s.film); } catch { return; }
    if (auto) { await (wait = wait.then(() => new Promise((r) => setTimeout(r, 0)))); if (run !== thumbRun) return; s = withLook(autoLook(m, id, cur, base)); }
    const k = id + '|' + JSON.stringify({ ...s, look: 0 }); if (thumbCache.has(k)) { img.src = thumbCache.get(k); return; }
    await (wait = wait.then(() => new Promise((r) => setTimeout(r, 0)))); if (run !== thumbRun) return; // 한 장씩, 사이에 화면이 움직일 틈을 준다
    thumbEng.render(s); const u = thumbEng.canvas.toDataURL('image/jpeg', 0.86); thumbCache.set(k, u); img.src = u;
  }));
}
// 마우스를 댄 카드를 큰 사진에 잠깐 보여 준다(값은 안 바뀜)
let peekId = null;
function peekLook(card) {
  const id = card && IMG ? card.dataset.look : null; if (id === peekId) return; peekId = id;
  if (id == null || id === (curLook()?.id || '')) { if (V.peek) { V.peek = null; draw(); } return; }
  const p = id && presetById(id); if (p && autoById(id)) { autoTake(id).then((c) => { if (c && peekId === id) { V.peek = withLook(c); draw(); } }); return; }
  const s = p ? normalize(overlay(lookBase(), p)) : lookBase();
  loadFilm(s.film).then(() => { if (peekId === id) { V.peek = s; draw(); } }, () => {});
}
function pickLook(id, step) {
  if ((curLook()?.id || '') === id) return;
  const p = id && presetById(id); if (id && !p) return;
  if (p && autoById(id)) { pickId = id; autoTake(id).then((c) => { if (c && pickId === id) putPick(c, p, step); }); return; }
  pickId = null; putPick(p && { id: p.id, label: p.label, ps: p.s, own: !!p.own, base: lookBase(), amount: 1 }, p, step);
}
let pickId = null;
function putPick(c, p, step) {
  pickId = null; V.peek = null; peekId = c ? c.id : '';
  const last = P.hist[P.hi]; if (step && last && last.step && P.hi > 0) { setTake(last); P.hist.splice(P.hi); P.hi--; } // 화살표로 훑은 것은 기록 한 줄로
  if (c) setLook(c); else { S = normalize(lookBase()); presetState = null; }
  commit(p ? `${c.v ? '자동' : '프리셋'}: ${p.label}` : '프리셋 빼기'); if (step && P.hi > 0) P.hist[P.hi].step = 1;
  afterEdit(); lookUI();
}
// ← → : 앞뒤 프리셋
function stepPreset(d) {
  const ids = ['', ...catItems().map((p) => p.id)], i = ids.indexOf(pickId || curLook()?.id || '');
  pickLook(ids[(Math.max(i, 0) + d + ids.length) % ids.length], true);
  $('#pBody .pcard.on')?.scrollIntoView({ block: 'nearest' });
}
function presetAmount(v) {
  const c = curLook(); if (!c) return; c.amount = v / 100; setLook(c);
  $('#pAmtV').value = v + '%'; draw();
}
async function presetDelete(id) {
  const p = presetStore.list.find((x) => x.id === id); if (!p || !confirm(`"${p.name}" 프리셋을 지울까요?`)) return;
  await presetStore.remove(id); if (presetState?.id === 'u:' + id) presetState = null; renderPanel();
}
// 저장 창: 바뀐 섹션만 고를 수 있게
function openPresetDialog() {
  const secs = SECTIONS.filter((s) => sectionChanged(S, s.id));
  if (!secs.length) { toast('바뀐 값이 없어요'); return; }
  $('#nName').value = `프리셋 ${presetStore.list.length + 1}`;
  $('#nSecs').innerHTML = secs.map((s) => `<label class="dl-row" style="gap:8px"><input type="checkbox" value="${s.id}" checked style="flex:none;width:auto;height:auto"> ${s.label}</label>`).join('');
  $('#dlgPreset').showModal();
}
async function savePresetFromDialog() {
  const name = $('#nName').value.trim() || 'Preset';
  const ids = $$('#nSecs input:checked').map((i) => i.value);
  const s = {}; for (const id of ids) for (const k of SECTIONS.find((x) => x.id === id).keys) if (k !== 'wb') s[k] = clone(S[k]);
  if (!Object.keys(s).length) { toast('고른 섹션이 없어요'); return; }
  const p = { id: uid(), name: name.slice(0, 60), updated: Date.now(), s };
  $('#dlgPreset').close(); await presetStore.save(p); toast('프리셋을 저장했어요'); if (pTab === 'presets') pCat = 'mine'; renderPanel();
}
// 보정 복사/붙여넣기 (탭·사진 사이, localStorage). 마스크는 그 사진에만 맞으므로 빼고, 붙여넣는 사진의 마스크는 남긴다
function copySettings() { localStorage.setItem('epimage-clip', JSON.stringify({ ...S, masks: [] })); toast('보정값을 복사했어요'); }
function pasteSettings() {
  let s; try { s = JSON.parse(localStorage.getItem('epimage-clip') || 'null'); } catch {}
  if (!s) { toast('복사한 보정값이 없어요'); return; }
  S = normalize({ ...s, masks: S.masks }); presetState = null; commit('보정 붙여넣기', 'copy'); renderPanel();
}
