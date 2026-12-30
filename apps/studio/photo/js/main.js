'use strict';
// 라우팅(홈 / 편집기), 업로드, 단축키, 내보내기, 설정.

/* ================= 홈 ================= */
function renderHome() {
  const sets = new Map(); for (const p of store.list) { const id = setIdOf(p); if (id) sets.set(id, [...(sets.get(id) || []), p]); } // 묶음(js/set.js)은 첫 사진 카드 하나로
  const list = store.list.filter((p) => { const q = sets.get(setIdOf(p)); return !q || q.every((x) => x.set.i >= p.set.i); }).map((p) => { const q = sets.get(setIdOf(p)); return q && q.length > 1 ? { ...p, n: q.length, updated: Math.max(...q.map((x) => x.updated || 0)) } : p; }).sort((a, b) => b.updated - a.updated);
  // EP Studio 공용 홈 모양(studio.css 의 sh-*): Design 과 같은 카드
  $('#recRow').innerHTML = list.length ? list.map((p) => `<div class="sh-old"><button class="sh-th" data-open="${esc(p.id)}" aria-label="Open ${esc(p.name)}">${p.thumb ? `<img class="cover" src="${esc(p.thumb)}" alt="">` : `<span class="sh-ph" style="--c:#1f9e8a"><b>${p.w && p.h ? `${p.w}×${p.h}` : 'Photo'}</b></span>`}${p.n ? `<span class="sh-len">${p.n}장</span>` : ''}</button><div class="sh-nm" title="${esc(p.name)}">${esc(p.name)}</div><div class="sh-dt">${ymd(p.updated)}</div><button class="sh-del" data-del="${esc(p.id)}" title="삭제" aria-label="삭제"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button></div>`).join('') : '<div class="sh-empty">아직 작업이 없어요.</div>';
}
async function makeProject(file, set) {
  const d = await decode(file);
  const p = { id: uid(), name: (file.name || 'Image').replace(/\.[^.]+$/, '').slice(0, 80) || 'Image', w: d.w, h: d.h, updated: Date.now(), thumb: '', s: fresh(), hist: null, hi: 0, snaps: [], file: { name: file.name, size: file.size, type: file.type }, ...(set && { set }) };
  try { await idb.put(p.id, file); } catch (e) { console.error(e); toast('이 브라우저에 사진을 저장하지 못했어요'); }
  if (set) setSmall.set(p.id, scaled(d.src, d.w, d.h, 320));
  p.thumb = scaled(d.src, d.w, d.h, 240).toDataURL('image/jpeg', 0.72); d.src.close?.();
  if (set) store.save(p); else await store.save(p);
  return p;
}
async function newFromFile(file) {
  if (!file || !/^image\//.test(file.type || '') && !/\.(png|jpe?g|webp|avif|bmp|gif)$/i.test(file.name)) { toast('PNG · JPG · WebP 이미지를 올려 주세요'); return; }
  let p; try { p = await makeProject(file); } catch { toast('이미지를 열 수 없어요'); return; }
  location.hash = '#/p/' + p.id;
}

/* ================= 편집기 ================= */
async function openProject(id) {
  const p = store.list.find((x) => x.id === id);
  if (!p) { location.hash = ''; return; }
  if (saveT && P && P !== p) saveNow(); // 묶음의 다른 사진으로 넘어갈 때
  const same = SET && SET.id === setIdOf(p); setOpen(p);
  P = p; p.mk = p.mk && typeof p.mk === 'object' ? p.mk : {}; maskData(p.mk); maskReset(); S = normalize(p.s); off.clear(); presetState = null; V.peek = null; IMG = null; histInit();
  $('#home').hidden = true; $('#editor').hidden = false; document.title = `${p.name} · Photo · EP Studio`;
  pCat = !S.look ? (same ? pCat : 'auto') : autoById(S.look.id) ? 'auto' : S.look.id.startsWith('u:') ? 'mine' : (PRESET_GROUPS.find((g) => g.items.some((x) => x.id === S.look.id)) || PRESET_GROUPS[0]).id;
  stBar.name(p.name); stBar.state(''); updateButtons(); renderPanel(); histClear();
  const msg = $('#pvMsg'); msg.hidden = false; msg.textContent = '불러오는 중…';
  let blob = null; try { blob = await idb.get(id); } catch {}
  if (P !== p) return;
  if (!blob) {
    msg.innerHTML = `이 브라우저에 원본 사진이 없어요.<br><button class="w-btn w-primary" id="bRelink" style="margin-top:12px">사진 다시 연결 (${esc(p.file?.name || '')})</button>`;
    return;
  }
  await loadBlob(blob);
}
async function loadBlob(blob) {
  const p = P;
  try { const d = await decode(blob); if (P !== p) { d.src.close?.(); return; } IMG = { blob, ...d }; }
  catch { $('#pvMsg').textContent = '사진을 열 수 없어요.'; return; }
  pickSrc = null; $('#pvMsg').hidden = !!ENG;
  await viewSetImage(); renderPanel();
}
function closeEditor() {
  if (saveT) saveNow(); setClose();
  P = null; IMG = null; $('#editor').hidden = true; $('#home').hidden = false; document.title = 'Photo · EP Studio'; renderHome();
}
function afterEdit(rebuild) {
  V.peek = null; draw(); updateButtons(); scheduleSave(); setTouch(P);
  if (rebuild && pTab === 'presets') { lookUI(); presetThumbs(); return; }
  if (rebuild || pTab === 'history') renderPanel(); else markDots?.();
}
function updateButtons() {
  if (!P) return;
  $('#bUndo').disabled = P.hi <= 0; $('#bRedo').disabled = P.hi >= P.hist.length - 1;
  $('#bCompare').classList.toggle('on', V.compare); $('#bClip').classList.toggle('on', V.clip);
}
function route() {
  const m = location.hash.match(/^#\/p\/([\w-]+)/);
  if (m) openProject(m[1]); else if (!$('#editor').hidden || $('#home').hidden) closeEditor();
}

/* ================= 내보내기 ================= */
function exportDims() {
  const max = +$('#xSize').value; let w = IMG.w, h = IMG.h;
  const lim = Math.min(ENG.maxTex, 8192);
  const k = Math.min(1, (max || Infinity) / Math.max(w, h), lim / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}
function openExport() {
  if (!IMG || !ENG) return;
  $('#xName').value = P.name; updExportMeta(); $('#dlgExport').showModal();
}
function updExportMeta() {
  const [w, h] = exportDims(); const f = $('#xFmt').value;
  $('#xQRow').hidden = f === 'image/png'; $('#xQv').textContent = $('#xQ').value;
  $('#xMeta').textContent = `${w} × ${h}px` + (w < IMG.w && !+$('#xSize').value ? ' (브라우저 한계로 줄임)' : '');
}
async function renderBlob(w, h, type, q) {
  await loadFilm(S.film); await loadMasks(S.masks);
  const c = document.createElement('canvas'); const eng = createEngine(c);
  eng.setImage(scaled(IMG.src, IMG.w, IMG.h, Math.max(w, h)), w, h);
  eng.render(S, {});
  const blob = await new Promise((r) => c.toBlob(r, type, q)); eng.dispose();
  if (!blob) throw new Error('blob');
  return blob;
}
async function doExport() {
  const [w, h] = exportDims(); const type = $('#xFmt').value; const q = +$('#xQ').value / 100;
  const btn = $('#xGo'); btn.disabled = true; btn.textContent = '만드는 중…';
  try {
    const blob = await renderBlob(w, h, type, q);
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type];
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${($('#xName').value.trim() || P.name).replace(/[\\/:*?"<>|]/g, '_')}.${ext}`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    $('#dlgExport').close(); toast(`${w} × ${h} ${ext.toUpperCase()} 저장`);
  } catch (e) { console.error(e); toast('내보내기에 실패했어요'); }
  btn.disabled = false; btn.textContent = 'Export';
}

/* ================= 설정 ================= */
function openSettings() {
  $('#sName').value = P.name; $('#sQ').value = String(previewMax);
  $('#sMeta').textContent = IMG ? `원본 ${IMG.w} × ${IMG.h}px · ${P.file?.name || ''}` : '';
  $('#sCalc').textContent = Object.values(FILMS).filter((f) => f.calc).map((f) => f.label).join(', ');
  $('#dlgSettings').showModal();
}
async function saveSettings() {
  const n = $('#sName').value.trim(); if (n) { P.name = n.slice(0, 80); document.title = `${P.name} · Photo · EP Studio`; stBar.name(P.name); }
  const q = +$('#sQ').value; $('#dlgSettings').close();
  if (q !== previewMax) { previewMax = q; localStorage.setItem('epimage-pq', String(q)); if (IMG) await viewSetImage(); }
  saveNow();
}
async function deleteProject(id) {
  const p = store.list.find((x) => x.id === id); if (!p) return; const all = setIdOf(p) ? setList(setIdOf(p)) : [p];
  if (!confirm(all.length > 1 ? `같이 연 사진 ${all.length}장을 모두 지울까요?` : `"${p.name}" 을(를) 지울까요?`)) return;
  const open = all.includes(P); if (open) { clearTimeout(saveT); saveT = null; } for (const x of all) setDirty.delete(x);
  await Promise.all(all.map((x) => { idb.del(x.id).catch(() => {}); return store.remove(x.id); }));
  if (open) { P = null; location.hash = ''; } else renderHome();
}

/* ================= 시작 ================= */
/* Panel size from the gutter (saved in this browser). */
const PS = (() => { try { return { w: 0, h: 0, ...JSON.parse(localStorage.getItem('epimage-panel') || '{}') }; } catch { return { w: 0, h: 0 }; } })();
function panelSize(save) {
  if (stBar.phone) { // photo | adjustments: share of the photo
    const r = clamp(+UI.phr || 0.5, 0.15, 0.85); $('#pv').style.flex = `${r} 1 0`; $('#panel').style.flex = `${1 - r} 1 0`; return;
  }
  $('#pv').style.flex = $('#panel').style.flex = '';
  const b = $('#editor .ed-body'), off = $('#editor').classList.contains('nopanel'), narrow = innerWidth <= 860;
  b.style.gridTemplateColumns = !off && !narrow && PS.w ? `minmax(0,1fr) ${PS.w}px` : '';
  b.style.gridTemplateRows = !off && narrow && PS.h ? `minmax(0,1fr) ${PS.h}%` : '';
  if (save) try { localStorage.setItem('epimage-panel', JSON.stringify(PS)); } catch {}
}

/* Switches at the top right (saved in this browser). */
const UI = (() => { try { return { panel: true, hist: true, info: true, ...JSON.parse(localStorage.getItem('epimage-ui') || '{}') }; } catch { return { panel: true, hist: true, info: true }; } })();
function applyLayout(save) {
  $$('#edBar [data-ui]').forEach((b) => { b.classList.toggle('on', !!UI[b.dataset.ui]); b.setAttribute('aria-pressed', String(!!UI[b.dataset.ui])); });
  const ph = stBar.phone, panel = UI.panel || ph;
  $('#editor').classList.toggle('nopanel', !panel);
  const box = $('#histBox'); box.hidden = ph ? !UI.phist : !UI.hist; // 패널을 끄면(휴대폰은 늘) 히스토그램은 사진 위로
  if (UI.panel && !ph) $('#panel').prepend(box); else $('#pv').append(box);
  $('#pvZoom').hidden = ph || !UI.info; // on a phone the tool row shows it
  panelSize(); histDraw();
  if (save) try { localStorage.setItem('epimage-ui', JSON.stringify(UI)); } catch {}
}

(async () => {
  $('#bCompare').innerHTML = IC.compare; $('#bClip').innerHTML = IC.clip; for (const b of $$('#edBar [data-ui]')) b.innerHTML = IC[b.dataset.ui];
  stBar.init((name) => { P.name = name; document.title = `${name} · Photo · EP Studio`; scheduleSave(); });
  $('#bUndo').innerHTML = IC.undo; $('#bRedo').innerHTML = IC.redo; $('#bExport').innerHTML = IC.download; $('#bSettings').innerHTML = IC.gear;
  maskInit(); viewInit(); propsInit(); setInit();

  // 홈
  $('#bUpload').addEventListener('click', () => $('#fileIn').click());
  $('#fileIn').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) newFromFile(f); });
  $('#recRow').addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (d) { deleteProject(d.dataset.del); return; } const o = e.target.closest('[data-open]'); if (o) location.hash = '#/p/' + o.dataset.open; });
  const hc = $('#homeCard');
  const up = $('#bUpload');
  hc.addEventListener('dragover', (e) => { e.preventDefault(); up.classList.add('drop'); });
  hc.addEventListener('dragleave', (e) => { if (!hc.contains(e.relatedTarget)) up.classList.remove('drop'); });
  hc.addEventListener('drop', (e) => { e.preventDefault(); up.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) newFromFile(f); });
  document.addEventListener('paste', (e) => { if (!$('#home').hidden) { const f = [...(e.clipboardData?.files || [])][0]; if (f) newFromFile(f); } });

  // 편집기
  $('#bHome').addEventListener('click', () => { location.hash = ''; });
  $('#bUndo').addEventListener('click', undo); $('#bRedo').addEventListener('click', redo);
  $('#bCompare').addEventListener('click', () => { V.compare = !V.compare; updateButtons(); draw(); });
  $('#bClip').addEventListener('click', toggleClip);
  $('#bZoom').addEventListener('click', () => toggleZoom());
  $$('#edBar [data-ui]').forEach((b) => b.addEventListener('click', () => { UI[b.dataset.ui] = !UI[b.dataset.ui]; applyLayout(true); }));
  // 사진 | 패널 사이 틈을 끌어 패널 폭(좁은 화면은 높이) 조절, 더블클릭하면 원래대로
  gutter($('#editor .ed-body'), (g, pos) => {
    if (g.axis === 'x') { const half = (g.b.left - g.a.right) / 2; PS.w = Math.round(clamp(g.b.right - pos - half, 280, 640)); }
    else { const half = (g.b.top - g.a.bottom) / 2, tot = g.b.bottom - g.a.top; PS.h = Math.round(clamp(((g.b.bottom - pos - half) / tot) * 100, 20, 80)); }
    panelSize(true);
  }, (g) => { if (g.axis === 'x') PS.w = 0; else PS.h = 0; panelSize(true); });
  addEventListener('resize', () => panelSize());
  applyLayout(); initPhone();
  $('#bExport').addEventListener('click', openExport); $('#bSettings').addEventListener('click', openSettings);
  $('#pv').addEventListener('click', (e) => { if (e.target.id === 'bRelink') $('#relinkIn').click(); });
  $('#relinkIn').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f || !P) return; await idb.put(P.id, f).catch(() => {}); setSmall.delete(P.id); P.file = { name: f.name, size: f.size, type: f.type }; await loadBlob(f); scheduleSave(); });

  // 창
  for (const d of $$('dialog')) d.addEventListener('click', (e) => { if (e.target.matches('[data-close]') || e.target === d) d.close(); });
  ['#xFmt', '#xSize', '#xQ'].forEach((s) => $(s).addEventListener('input', updExportMeta));
  $('#xGo').addEventListener('click', doExport);
  $('#sOk').addEventListener('click', saveSettings);
  $('#sHome').addEventListener('click', () => { $('#dlgSettings').close(); location.hash = ''; });
  $('#sDel').addEventListener('click', () => { $('#dlgSettings').close(); deleteProject(P.id); });
  $('#nOk').addEventListener('click', savePresetFromDialog);

  // 단축키
  document.addEventListener('keydown', (e) => {
    if ($('#editor').hidden || !P || isTyping(e.target) || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (mod && k === 'e') { e.preventDefault(); openExport(); return; }
    if (mod && e.shiftKey && k === 'c') { e.preventDefault(); copySettings(); return; }
    if (mod && e.shiftKey && k === 'v') { e.preventDefault(); pasteSettings(); return; }
    if (mod) return;
    if (maskKey(e, k)) { e.preventDefault(); return; }
    if (e.key === '\\') { e.preventDefault(); if (!V.hold) { V.hold = true; draw(); } return; }
    if (k === 'y') { V.compare = !V.compare; updateButtons(); draw(); return; }
    if (k === 'j') { toggleClip(); return; }
    if (SET && e.shiftKey && (k === 'arrowleft' || k === 'arrowright') && e.target.type !== 'range') { e.preventDefault(); setStep(k === 'arrowright' ? 1 : -1); return; }
    if (pTab === 'presets' && (k === 'arrowleft' || k === 'arrowright') && e.target.type !== 'range') { e.preventDefault(); stepPreset(k === 'arrowright' ? 1 : -1); return; }
    if (k === 'z') { toggleZoom(); return; }
    if (k === 'w') { const b = $('#pBody [data-act="pickwb"]'); if (b) b.click(); else if (V.pick) stopPick(); else startPick('wb', (wb) => { S.temp = wb.temp; S.tint = wb.tint; S.wb = 'custom'; presetState = null; commit('화이트 밸런스: 스포이드'); renderPanel(); }); return; }
    if (k === 'escape' && V.pick) { stopPick(); renderPanel(); }
  });
  document.addEventListener('keyup', (e) => { if (e.key === '\\' && V.hold) { V.hold = false; draw(); } });
  window.addEventListener('beforeunload', () => { if (saveT) saveNow(); });
  window.addEventListener('hashchange', route);

  const auth = await window.__imgAuth;
  await Promise.all([store.init(auth), presetStore.init(auth)]);
  $('#home').hidden = false; renderHome(); route();
  stLink.init({ open: newFromFile, openAll: setImport, renderAll: setRender, async render() {
    if (!P || !IMG || !ENG) throw new Error('Open a photo first.');
    const k = Math.min(1, 3200 / Math.max(IMG.w, IMG.h), ENG.maxTex / Math.max(IMG.w, IMG.h));
    const blob = await renderBlob(Math.max(1, Math.round(IMG.w * k)), Math.max(1, Math.round(IMG.h * k)), 'image/jpeg', 0.93);
    return new File([blob], `${P.name}.jpg`, { type: 'image/jpeg' });
  } });
})();
