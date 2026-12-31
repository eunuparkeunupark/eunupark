'use strict';
// 자동 보정(auto.js)을 화면에 잇는다. 자동 느낌은 '이 사진에서 푼 값(v)이 붙은 프리셋'이라 강도·미리보기·되돌리기·원본 카드가 프리셋과 똑같이 돈다.
// 내가 먼저 맞춘 밝기·색은 자동이 대신하고(그만큼 v 에서 뺀다), 자동 뒤에 더 만진 값은 다른 자동 느낌으로 바꿔도 남는다.
const autoGot = new WeakMap(); // 사진 → { wait, m }
let facesOff = false, facesMs = 4000;
/** img = { src, w, h } → 잰 값. 얼굴은 찾아보고, 늦거나 안 되면 없이 */
function autoMeasure(img) {
  let g = autoGot.get(img.src); if (g) return g.wait;
  g = { m: null }; autoGot.set(img.src, g);
  g.wait = (async () => { const f = await autoFaces(img); return (g.m = measure(sample(img.src, img.w, img.h), f)); })(); return g.wait;
}
async function autoFaces(img) {
  if (facesOff || navigator.connection?.saveData) return [];
  try {
    const c = scaled(img.src, img.w, img.h, 512);
    return await Promise.race([import(new URL('maskfind.js', document.baseURI).href).then((M) => M.findFaces(c)), new Promise((_, no) => setTimeout(no, facesMs, 'slow'))]);
  } catch (e) { console.warn('faces', e); if (e === 'slow') facesMs = 1200; else facesOff = true; return []; } // 늦으면 다음 사진부터는 조금만, 못 받으면 아예 안 기다린다
}
const autoM = () => (IMG && autoGot.get(IMG.src)?.m) || null;
const autoItems = () => { const m = autoM(); return m ? (m.order = m.order || rank(m)).map(autoById) : AUTO; };

// 프리셋 값 s 에 이 사진에서 푼 값 v 를 더한 것
function autoPs(s, v) { const o = { ...s }; for (const k of AUTO_KEYS) if (v[k]) o[k] = (o[k] ?? DEFAULT[k]) + v[k]; if (v.wb) o.wb = v.wb; return o; }
function autoSolve(m, look, base, amt) {
  const b = { ...base, masks: [], look: null }; for (const k of AUTO_KEYS) b[k] = 0; b.wb = 'shot';
  const k = JSON.stringify([look.id || look.s, amt, m.wb, b]), c = m.got = m.got || new Map(); if (c.size > 80) c.clear();
  if (!c.has(k)) c.set(k, solve(m, look, b, amt)); return c.get(k);
}
// 내가 고른 화이트 밸런스는 그대로 쓴다
const keepWB = (m, base) => (base.wb !== 'shot' && base.wb !== 'auto' ? { ...m, wb: { temp: base.temp, tint: base.tint } } : m);
/** cur = 지금 프리셋(lookOf), base = 그 밑의 내 보정 → 자동 느낌 id 를 입힌 상태(setLook 에 넣을 것) */
function autoLook(m, id, cur, base, amount = 1) {
  const p = autoById(id), on = cur && cur.v, u = on ? m : keepWB(m, base), n = autoSolve(u, p, base), old = on && autoById(cur.id) ? autoSolve(m, autoById(cur.id), base) : null, v = {};
  for (const k of AUTO_KEYS) { const x = n[k] + (old ? cur.v[k] - old[k] : -(base[k] - DEFAULT[k])); if (x) v[k] = Math.round(x * 100) / 100; }
  if (u === m && n.wb === 'auto') v.wb = 'auto';
  return { id, label: p.label, ps: autoPs(p.s, v), own: false, base, amount, v };
}
/** 밝기·색만: 지금 입힌 프리셋은 그대로 두고, 그걸 입힌 결과가 보기 좋게 그 밑의 값을 맞춘다 → 새 보정값 */
function autoTone(m, s) {
  const c = lookOf(s), p = c && !c.own ? presetById(c.id) : null, base = p ? c.base : { ...clone(s), look: null }, k = p ? c.amount : 1, had = (key) => s[key] - (p?.s[key] || 0) * k;
  const u = keepWB(m, { wb: s.wb, temp: had('temp'), tint: had('tint') }), v = { ...autoSolve(u, p || { s: {} }, base, k) }; if (u !== m) v.wb = s.wb;
  const n = normalize(p ? overlay({ ...base, ...v }, p, k) : { ...base, ...v }); n.look = clone(s.look); return n;
}
/** 자동 화이트 밸런스: 프리셋이 더한 색온도는 남긴다 */
function autoWB(m, s) { const c = lookOf(s), p = c && !c.own ? presetById(c.id).s : {}, k = c ? c.amount : 1; return { temp: Math.round(m.wb.temp + (p.temp || 0) * k), tint: Math.round(m.wb.tint + (p.tint || 0) * k), wb: 'auto' }; }

const filmOr = (id) => loadFilm(id || '').catch(() => {}); // 색 표를 못 받으면 없이 푼다
// 열린 사진에서 f(m) 을 한다. 기다리는 동안 다른 사진으로 갔으면 그만
async function autoRun(f, film) {
  const p = P, img = IMG; if (!p || !img) return null;
  const [m] = await Promise.all([autoMeasure(img), filmOr(film)]); return P === p && IMG === img ? f(m) : null;
}
const autoTake = (id) => autoRun((m) => autoLook(m, id, curLook(), lookBase()), autoById(id).s.film);
let autoLine = Promise.resolve(); // 빨리 여러 번 눌러도 차례대로
/** 자동 버튼: 어울리는 느낌부터, 누를 때마다 다음 느낌. 직접 고른 프리셋이 있으면 그 프리셋에 맞게 밝기·색만 */
function applyAuto() {
  autoLine = autoLine.then(() => autoRun(async (m) => {
    const c = curLook(); if (c && !c.v) { await toneNow(m); return; }
    const ids = autoItems().map((a) => a.id), id = ids[c ? (ids.indexOf(c.id) + 1) % ids.length : 0], n = await autoTake(id); if (!n) return;
    if (pCat !== 'auto') { pCat = 'auto'; if (pTab === 'presets') renderPanel(); }
    putPick(n, autoById(id)); if (pTab === 'presets') { $('#pBody .pcard.on')?.scrollIntoView({ block: 'nearest' }); presetThumbs(); } else renderPanel();
    toast(`${n.label} · 한 번 더 누르면 다른 느낌`);
  })).catch((e) => console.error(e)); return autoLine;
}
function applyTone() { autoLine = autoLine.then(() => autoRun(toneNow)).catch((e) => console.error(e)); return autoLine; }
async function toneNow(m) {
  const p = P; await filmOr(S.film); if (P !== p) return;
  S = autoTone(m, S); presetState = null; commit('자동 톤', 'auto'); renderPanel();
}
