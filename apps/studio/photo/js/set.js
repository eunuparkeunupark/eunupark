'use strict';
// 묶음: 한 글의 사진 여러 장(Connect 의 Edit all)을 한 줄로 놓고 같이 보정한다.
// 사진마다 프로젝트 하나이고 p.set = { id 묶음, i 자리, key Connect 의 자리 } 로 이어진다. 홈에서는 묶음이 카드 하나.
// '전체' 면 이 사진에서 바꾼 값만(마스크 빼고) 나머지에도 넣는다. 다른 사진에 따로 맞춘 값은 남고, 되돌리기도 같이 간다(기록 줄의 b 가 같은 것끼리).
let SET = null;               // { id, list, all }
let setMerge = null;          // 다음 commit 이 갈아 끼울 기록 줄(화살표로 훑은 프리셋, AI 메시지 하나)
let setEng = null, setBusy = null, setT = null;
const setSmall = new Map();   // 프로젝트 id → 원본을 줄인 그림(썸네일·자동 보정용)
const setQ = new Set(), setDirty = new Set();
const setIdOf = (p) => (p && p.set && typeof p.set.id === 'string' ? p.set.id : '');
const setList = (id) => store.list.filter((p) => setIdOf(p) === id).sort((a, b) => a.set.i - b.set.i);
const setSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ================= 열고 닫기 ================= */
function setOpen(p) {
  const id = setIdOf(p), list = id ? setList(id) : [];
  if (list.length < 2) { setClose(); return; }
  if (!SET || SET.id !== id) {
    setClose();
    let one = ''; try { one = sessionStorage.getItem('epimage-one'); } catch {}
    SET = { id, list, all: one !== id };
    for (const k of setSmall.keys()) if (!list.some((x) => x.id === k)) setSmall.delete(k);
    const mk = Object.assign({}, ...list.map((x) => x.mk || {})); for (const x of list) x.mk = mk; // 이름표가 겹치지 않아 붓 자국·찾은 그림을 한데 두고 쓴다(저장할 때는 쓰는 것만)
    $('#setFilm').innerHTML = list.map((x, i) => `<button type="button" data-sid="${esc(x.id)}" aria-label="사진 ${i + 1}" title="사진 ${i + 1} (Shift+← →)"><img alt="" draggable="false" src="${esc(x.thumb || '')}"></button>`).join('');
    setWarm(SET);
  }
  $('#setBar').hidden = false; setUI();
  for (const b of $$('#setFilm button')) { const on = b.dataset.sid === p.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
}
function setClose() { setFlush(); SET = null; setMerge = null; $('#setBar').hidden = true; }
function setUI() {
  for (const b of $$('#setBar [data-scope]')) { const on = (b.dataset.scope === 'all') === SET.all; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  $('#setCopy').hidden = SET.all;
}
function setScope(all) { if (!SET) return; SET.all = all; try { sessionStorage.setItem('epimage-one', all ? '' : SET.id); } catch {} setUI(); }
function setGo(p) { if (!p || p === P) return; history.replaceState(null, '', location.pathname + location.search + '#/p/' + p.id); route(); }
function setStep(d) { const n = SET.list.length; setGo(SET.list[(SET.list.indexOf(P) + d + n) % n]); }
function setInit() {
  $('#setBar').addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || !SET) return;
    if (t.dataset.sid) setGo(SET.list.find((p) => p.id === t.dataset.sid)); else if (t.dataset.scope) setScope(t.dataset.scope === 'all'); else if (t.id === 'setCopy') setCopyAll();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setFlush(true); });
}
async function smallOf(p) {
  let c = setSmall.get(p.id); if (c) return c;
  const blob = await idb.get(p.id); if (!blob) throw new Error('no original: ' + p.name);
  const d = await decode(blob); c = scaled(d.src, d.w, d.h, 320); d.src.close?.(); setSmall.set(p.id, c); return c;
}
async function setWarm(set) { for (const p of set.list) { if (SET !== set) return; try { await smallOf(p); } catch {} } }

/** Connect 에서 온 사진들 [{ id, file }] → 묶음을 만들어 연다 */
async function setImport(files) {
  const id = uid(), msg = $('#pvMsg'), list = []; let bad = 0;
  $('#home').hidden = true; $('#editor').hidden = false; $('#editor').inert = true; msg.hidden = false;
  try {
    for (let i = 0; i < files.length; i++) {
      msg.textContent = `사진을 여는 중… ${i + 1} / ${files.length}`;
      try { list.push(await makeProject(files[i].file, { id, i, key: String(files[i].id) })); } catch (e) { console.error(e); bad++; }
    }
  } finally { $('#editor').inert = false; msg.textContent = ''; }
  if (!list.length) { closeEditor(); throw new Error('no photo could be opened'); }
  if (bad) toast(`사진 ${bad}장을 열 수 없어요`);
  history.replaceState(null, '', location.pathname + location.search + '#/p/' + list[0].id); route();
}

/* ================= 같이 바꾸기 ================= */
const baseOf = (s) => { const c = lookOf(s); if (c) return c.base; const b = clone(s); b.look = null; return b; };
// o(다른 사진의 값)에 prev → S 의 바뀐 것을 넣는다
function setNext(o, prev, how) {
  if (how === 'copy') return normalize({ ...clone(S), masks: o.masks });
  let n = clone(o); const p = S.look && presetById(S.look.id);
  if (!setSame(prev.look, S.look) && (p || !S.look) && !(p && p.own && prev.look?.id === S.look.id)) { // 프리셋은 그 사진에 맞춰 둔 값 위에
    n = baseOf(o); if (p) { n = normalize(overlay(n, p, S.look.amt)); n.look = clone(S.look); } return n;
  }
  for (const k of Object.keys(S)) {
    if (k === 'masks' || setSame(prev[k], S[k])) continue;
    if (o.look?.v && S.look?.v && AUTO_KEYS.includes(k)) { n[k] = Math.round((o[k] + S[k] - prev[k]) * 100) / 100; continue; } // 자동은 사진마다 값이 달라서 내가 움직인 만큼만
    if (Array.isArray(S[k]) && typeof S[k][0] === 'number') S[k].forEach((v, i) => { if (v !== prev[k][i]) n[k][i] = v; }); else n[k] = clone(S[k]);
  }
  return n;
}
function setPut(p, s, label, b) {
  if (!p.hist || !p.hist.length) { p.hist = [{ l: '가져오기', s: normalize(p.s) }]; p.hi = 0; }
  const top = p.hist[p.hi];
  if (top.b === b) { top.s = clone(s); top.l = label; p.hist.length = p.hi + 1; } else { if (setSame(top.s, s)) return; pushHist(p, label, s, b); }
  setMark(p, s);
}
function setMark(p, s) { p.s = clone(s); setDirty.add(p); setTouch(p); clearTimeout(setT); setT = setTimeout(setFlush, 5000); }
const setTake = (row) => { setMerge = SET && SET.all && row && row.b ? row : null; };
/** commit 뒤에: 이 사진에서 바뀐 것을 나머지에. how: 'copy' 전부 그대로 · 'auto' 사진마다 자동 톤 · 'wb' 사진마다 자동 화이트 밸런스. 자동 느낌은 저절로 사진마다 따로 푼다 */
function setSync(prev, label, how) {
  const m = setMerge; setMerge = null; if (!SET || !SET.all) return; if (m) prev = m.s;
  if (!m && !Object.keys(S).some((k) => k !== 'masks' && !setSame(prev[k], S[k]))) return; // 마스크는 그 사진에만
  const b = m ? m.b : uid(), rest = SET.list.filter((p) => p !== P); P.hist[P.hi].b = b;
  if (!how && S.look?.v && !setSame(prev.look, S.look)) how = 'look';
  if (how === 'auto' || how === 'wb' || how === 'look') { setAuto(rest, label, b, how); return; }
  for (const p of rest) setPut(p, setNext(normalize(p.s), prev, how), label, b);
}
async function setAuto(rest, label, b, how) {
  const from = P, look = S.look;
  for (const p of rest) {
    let m; try { const c = await smallOf(p); m = await autoMeasure({ src: c, w: c.width, h: c.height }); await filmOr(how === 'look' ? autoById(look.id).s.film : (p === P ? S : p.s).film); } catch (e) { console.warn(e); continue; }
    if (from.hist[from.hi]?.b !== b) return; // 그사이 되돌렸거나 다른 것을 바꿨다
    const o = p === P ? S : normalize(p.s), n = how === 'wb' ? Object.assign(clone(o), autoWB(m, o)) : how === 'look' ? withLook(autoLook(m, look.id, lookOf(o), baseOf(o), look.amt)) : autoTone(m, o);
    setPut(p, n, label, b); if (p === P) { S = normalize(p.s); presetState = null; afterEdit(true); renderPanel(); }
  }
}
// 갈아 끼우려던 줄이 없어졌다(원래 값으로 돌아옴): 나머지도 그 줄을 뺀다
function setDrop() {
  const m = setMerge; setMerge = null; if (!m || !SET) return;
  for (const p of SET.list) if (p !== P && p.hist && p.hi > 0 && p.hist[p.hi].b === m.b) { p.hist.length = p.hi; p.hi--; setMark(p, normalize(p.hist[p.hi].s)); }
}
/** 되돌리기·다시 실행·기록 누르기: 같이 바꾼 줄은 나머지도 같이 */
function setHist(from, to) {
  if (!SET || !SET.all) return; const d = to < from ? -1 : 1;
  for (let i = from; i !== to; i += d) {
    const b = P.hist[d < 0 ? i : i + 1]?.b; if (!b) continue;
    for (const p of SET.list) { if (p === P || !p.hist) continue; const j = d < 0 ? p.hi : p.hi + 1; if (p.hist[j]?.b !== b || p.hi + d < 0) continue; p.hi += d; setMark(p, normalize(p.hist[p.hi].s)); }
  }
}
function setCopyAll() {
  if (!P || !IMG) return; const b = uid(); setScope(true); pushHist(P, '모두에 적용', S, b);
  for (const p of SET.list) if (p !== P) setPut(p, setNext(normalize(p.s), S, 'copy'), '모두에 적용', b);
  afterEdit(); toast(`${SET.list.length}장에 모두 적용했어요`);
}

/* ================= 썸네일과 저장 ================= */
function setTouch(p) { if (setIdOf(p) && SET && p.set.id === SET.id) { setQ.add(p); setBusy = setBusy || setDraw().finally(() => { setBusy = null; }); } }
async function setDraw() {
  await new Promise((r) => setTimeout(r, 60));
  while (setQ.size) {
    const p = setQ.values().next().value; setQ.delete(p);
    try {
      const c = await smallOf(p); let s = p === P ? S : normalize(p.s); await loadFilm(s.film); await loadMasks(s.masks); if (p === P) s = S;
      if (!setEng) { const cv = document.createElement('canvas'); setEng = createEngine(cv); setEng.canvas = cv; }
      setEng.setImage(c, c.width, c.height); setEng.render(s, {}); p.thumb = scaled(setEng.canvas, c.width, c.height, 240).toDataURL('image/jpeg', 0.72);
      const im = $(`#setFilm [data-sid="${p.id}"] img`); if (im) im.src = p.thumb;
    } catch (e) { console.warn('set thumb', e); }
    await new Promise((r) => setTimeout(r, 0));
  }
}
async function setFlush(now) {
  clearTimeout(setT); setT = null; const ps = [...setDirty]; setDirty.clear(); if (!ps.length) return;
  if (now !== true) await setBusy;
  await Promise.all(ps.map((p) => { if (p === P) p.s = clone(S); p.updated = Date.now(); return store.save(p); }));
}
/** Send to Connect: 고친 사진만 [{ id: Connect 의 자리, file }] */
async function setRender(prog) {
  const id = setIdOf(P), list = id ? setList(id) : []; if (!list.length) throw new Error('Connect 에서 연 사진이 아니에요. 홈에서 그 묶음을 열어 주세요.');
  P.s = clone(S); await setFlush(true);
  const todo = list.filter((p) => { const s = normalize(p.s); return !isDefault(s) || s.masks.length; }), out = []; if (!todo.length) throw new Error('아직 바뀐 사진이 없어요.');
  const c = document.createElement('canvas'), eng = createEngine(c);
  try {
    for (const p of todo) {
      const blob = await idb.get(p.id); if (!blob) throw new Error(`이 브라우저에 원본이 없어요: ${p.name}`);
      const s = normalize(p.s), d = await decode(blob), k = Math.min(1, 2400 / Math.max(d.w, d.h), eng.maxTex / Math.max(d.w, d.h)), w = Math.max(1, Math.round(d.w * k)), h = Math.max(1, Math.round(d.h * k));
      await loadFilm(s.film); await loadMasks(s.masks); eng.setImage(scaled(d.src, d.w, d.h, Math.max(w, h)), w, h); eng.render(s, {}); d.src.close?.();
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93)); if (!b) throw new Error('사진을 만들지 못했어요.');
      out.push({ id: String(p.set.key), file: new File([b], `${p.name}.jpg`, { type: 'image/jpeg' }) }); prog(out.length / todo.length);
    }
  } finally { eng.dispose(); }
  return out;
}
