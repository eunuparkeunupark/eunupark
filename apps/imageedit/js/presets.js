'use strict';
// 프리셋 탭: 기본 프리셋(카테고리별, 현재 사진 썸네일), 양(Amount), 내 프리셋 저장, 보정 복사/붙여넣기.
let thumbEng = null, thumbSrc = null; const thumbCache = new Map();

function presetsHTML() {
  const ps = presetState;
  let h = `<div class="amt"><div class="row"><label>양${ps ? ` · ${esc(ps.label)}` : ''}</label><input type="range" id="pAmt" min="0" max="200" step="1" value="${ps ? Math.round(ps.amount * 100) : 100}"${ps ? '' : ' disabled'}><input class="v" value="${ps ? Math.round(ps.amount * 100) : 100}%" disabled></div>`
    + `<div class="pbtns"><button data-act="savepreset">+ 프리셋 저장</button><button data-act="copy" title="Ctrl+Shift+C">보정 복사</button><button data-act="paste" title="Ctrl+Shift+V">붙여넣기</button></div></div>`;
  const mine = presetStore.list.slice().sort((a, b) => b.updated - a.updated);
  h += `<div class="pg"><div class="pg-h">내 프리셋</div>` + (mine.length
    ? `<div class="pgrid">${mine.map((p) => `<button class="pcard${ps && ps.id === 'u:' + p.id ? ' on' : ''}" data-upreset="${p.id}"><span class="pi"><img data-pt="u:${p.id}" alt=""><span class="px" data-updel="${p.id}" title="삭제">✕</span></span><span class="pl">${esc(p.name)}</span></button>`).join('')}</div>`
    : '<p class="note" style="margin:0">지금 보정을 프리셋으로 저장하면 다른 사진에도 한 번에 쓸 수 있어요.</p>') + '</div>';
  for (const g of PRESET_GROUPS) {
    h += `<div class="pg"><div class="pg-h">${g.label}</div><div class="pgrid">${g.items.map((p) => `<button class="pcard${ps && ps.id === p.id ? ' on' : ''}" data-preset="${p.id}"><span class="pi"><img data-pt="${p.id}" alt=""></span><span class="pl">${esc(p.label)}</span></button>`).join('')}</div></div>`;
  }
  return h;
}
const presetById = (id) => id.startsWith('u:') ? (() => { const u = presetStore.list.find((x) => 'u:' + x.id === id); return u && { id, label: u.name, s: u.s }; })() : (() => { const p = PRESETS.find((x) => x.id === id); return p && { id, label: p.label, s: p.auto ? autoSettings() : p.s }; })();
function autoSettings() { const a = autoTone(IMG.src); const wb = a._wb; delete a._wb; return { ...a, temp: wb.temp, tint: wb.tint }; }

// 썸네일: 작은 엔진 하나로 현재 보정 위에 각 프리셋을 그려 본다
async function presetThumbs() {
  if (!IMG) return;
  if (!thumbEng) { const c = document.createElement('canvas'); try { thumbEng = createEngine(c); thumbEng.canvas = c; } catch { return; } }
  if (thumbSrc !== IMG) { const sc = scaled(IMG.src, IMG.w, IMG.h, 220); const sq = Math.min(sc.width, sc.height); const q = document.createElement('canvas'); q.width = q.height = Math.min(160, sq); q.getContext('2d').drawImage(sc, (sc.width - sq) / 2, (sc.height - sq) / 2, sq, sq, 0, 0, q.width, q.height); thumbEng.setImage(q, q.width, q.height); thumbSrc = IMG; thumbCache.clear(); }
  const base = presetState ? presetState.base : S;
  const bkey = JSON.stringify(base);
  for (const img of $$('#pBody img[data-pt]')) {
    const id = img.dataset.pt; const k = id + '|' + bkey;
    if (!thumbCache.has(k)) {
      const p = presetById(id); if (!p) continue;
      thumbEng.render(applyPreset(base, p.s, 1)); thumbCache.set(k, thumbEng.canvas.toDataURL('image/jpeg', 0.8));
      await new Promise((r) => setTimeout(r, 0)); if (pTab !== 'presets') return;
    }
    img.src = thumbCache.get(k);
  }
}
function presetClick(btn) {
  const id = btn.dataset.preset != null ? btn.dataset.preset : 'u:' + btn.dataset.upreset;
  const p = presetById(id); if (!p) return;
  const base = presetState ? presetState.base : clone(S);
  presetState = { id, label: p.label, ps: p.s, base, amount: 1 };
  S = normalize(applyPreset(base, p.s, 1));
  commit(`프리셋: ${p.label}`); presetState = { id, label: p.label, ps: p.s, base, amount: 1 }; renderPanel();
}
function presetAmount(v) {
  if (!presetState) return; presetState.amount = v / 100;
  S = normalize(applyPreset(presetState.base, presetState.ps, presetState.amount));
  const vEl = $('#pAmt')?.parentElement.querySelector('.v'); if (vEl) vEl.value = v + '%';
  draw();
}
async function presetDelete(id) {
  const p = presetStore.list.find((x) => x.id === id); if (!p || !confirm(`"${p.name}" 프리셋을 지울까요?`)) return;
  await presetStore.remove(id); renderPanel();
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
  $('#dlgPreset').close(); await presetStore.save(p); toast('프리셋을 저장했어요'); renderPanel();
}
// 보정 복사/붙여넣기 (탭·사진 사이, localStorage)
function copySettings() { localStorage.setItem('epimage-clip', JSON.stringify(S)); toast('보정값을 복사했어요'); }
function pasteSettings() {
  let s; try { s = JSON.parse(localStorage.getItem('epimage-clip') || 'null'); } catch {}
  if (!s) { toast('복사한 보정값이 없어요'); return; }
  S = normalize(s); presetState = null; commit('보정 붙여넣기'); renderPanel();
}
