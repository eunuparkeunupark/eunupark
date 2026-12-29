// 캘린더 탭: 주별(월요일 시작)로 한 운동과 몸 사진(앞·뒤)을 기록하고, AI 피드백으로 플랜을 고친다.
// 화면(index.html)의 S·STORE·$·esc·COACH·EX·MUSCLE·LETTERS·save·render·callApi·plannerCtx 를 쓴다(함수가 불릴 때 읽으므로 먼저 불러와도 된다).
// 저장: S.cal.checks[그 주 월요일] = {front: 찍은 시각, back, fb: {at, ok, summary, muscles, done}} 은 플랜 JSON 에.
//       사진은 이 기기 IndexedDB 에 먼저, 로그인했으면 계정(fitness_photos/{uid}/shots/{월요일}-{front|back})에도. 못 올린 사진은 다음에 다시 올린다.
/* eslint-disable no-undef */
const CAL_SIDES = { front: 'Front', back: 'Back' };
const CAL_IC = {
  dumbbell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 6v12M4 9v6M17 6v12M20 9v6M7 12h10"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.8V6.5M16 2.8V6.5"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7.5h3.2L9 5h6l1.8 2.5H20a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 19.500H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.500Z"/><circle cx="12" cy="13" r="3.6"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  same: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 12h12"/></svg>',
  first: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor"/></svg>',
  flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a8 8 0 0 1 14-4.500L20 9M20 4v5h-5M20 13a8 8 0 0 1-14 4.500L4 15M4 20v-5h5"/></svg>',
  pics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4 3.5 2.700L16 12l4.5 4"/></svg>',
};
let view = location.hash === '#calendar' ? 'cal' : 'work';
let calWeek = null, calAt = null, calBusy = false, calErr = '', calNote = '', SHOT = null;
const PH = {}; // 화면에 올린 사진: 'YYYY-MM-DD-front' → 데이터 주소 | null(이 기기·계정 어디에도 없음)

/* ---------- 주 계산 ---------- */
const calS = () => { if (!S.cal || typeof S.cal !== 'object') S.cal = {}; if (!S.cal.checks || typeof S.cal.checks !== 'object') S.cal.checks = {}; return S.cal; };
const calDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const calAdd = (k, n) => { const d = calDate(k); d.setDate(d.getDate() + n); return dkey(d); };
const calMon = (k) => calAdd(k, -((calDate(k).getDay() + 6) % 7));
function calLog() { const r = runS(); if (!r.log || typeof r.log !== 'object') { r.log = {}; if (r.last) r.log[r.last] = r.lastIdx | 0; } return r.log; }
// 1주차 = 처음 운동하거나 사진 찍은 주. 이번 주까지 오래된 것부터.
function calWeeks() {
  const now = calMon(dkey()), keys = Object.keys(calLog()).map(calMon).concat(Object.keys(calS().checks)).filter((k) => k <= now).sort();
  const out = []; for (let k = keys[0] || now; k <= now && out.length < 520; k = calAdd(k, 7)) out.push(k);
  return out;
}
const calRange = (k) => { const f = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); return `${f(calDate(k))} – ${f(calDate(calAdd(k, 6)))}`; };
const calHas = (k) => { const c = calS().checks[k]; return !!(c && (c.front || c.back)); };

/* ---------- 사진 저장 ---------- */
let calDbP = null;
const calDb = () => (calDbP ||= new Promise((ok, no) => { const o = indexedDB.open('wae-fitness', 1); o.onupgradeneeded = () => o.result.createObjectStore('photos'); o.onsuccess = () => ok(o.result); o.onerror = () => no(o.error); }).catch((e) => { calDbP = null; throw e; }));
const calTx = async (mode, fn) => { const db = await calDb(); return new Promise((ok, no) => { const t = db.transaction('photos', mode), q = fn(t.objectStore('photos')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
const calKey = (id) => `${(STORE && STORE.uid) || 'local'}/${id}`;
// 로그인 확인이 끝나야 누구 사진인지 안다(그 전엔 찾지 않음)
let calReady = false;
function photoReady() { calReady = true; viewUI(); }
async function photoGet(id) {
  if (id in PH) return PH[id];
  if (!calReady) return undefined;
  let v = null;
  try { v = await calTx('readonly', (s) => s.get(calKey(id))); } catch (e) { console.error('photo read failed', e); }
  if (!v && STORE) { try { const data = await STORE.photo(id); if (data) { v = { data, up: true }; calTx('readwrite', (s) => s.put(v, calKey(id))).catch(() => {}); } } catch (e) { console.error('photo load failed', e); return undefined; } }
  return (PH[id] = v ? v.data : null);
}
async function photoPut(id, data) {
  PH[id] = data;
  let kept = true, up = false;
  try { await calTx('readwrite', (s) => s.put({ data, up: false }, calKey(id))); } catch (e) { kept = false; console.error('photo save failed', e); }
  if (STORE) { try { await STORE.savePhoto(id, data); up = true; if (kept) await calTx('readwrite', (s) => s.put({ data, up: true }, calKey(id))); } catch (e) { console.error('photo upload failed', e); } }
  if (!kept && !up) { delete PH[id]; throw new Error("Couldn't save the photo on this device."); }
  calNote = STORE && !up ? 'Saved on this device. It will sync to your account later.' : '';
}
async function photoDel(id) {
  if (STORE) await STORE.delPhoto(id);
  await calTx('readwrite', (s) => s.delete(calKey(id)));
  PH[id] = null;
}
// 계정에 못 올린 사진을 다시 올림(캘린더를 열 때 한 번)
let calSynced = false;
async function photoSync() {
  if (calSynced || !STORE) return; calSynced = true;
  for (const k of Object.keys(calS().checks)) for (const side in CAL_SIDES) {
    if (!calS().checks[k][side]) continue;
    const id = `${k}-${side}`;
    try { const v = await calTx('readonly', (s) => s.get(calKey(id))); if (v && !v.up) { await STORE.savePhoto(id, v.data); await calTx('readwrite', (s) => s.put({ data: v.data, up: true }, calKey(id))); } }
    catch (e) { console.error('photo sync failed', e); return; }
  }
}

/* ---------- 그리기 ---------- */
function setView(v) {
  if (view === v) return;
  view = v; history.replaceState(null, '', v === 'cal' ? '#calendar' : location.pathname + location.search);
  viewUI(); scrollTo(0, 0);
}
function viewUI() {
  const cal = view === 'cal';
  document.body.classList.toggle('v-cal', cal);
  $('app').hidden = cal; $('cal').hidden = !cal; $('editBtn').hidden = cal;
  document.querySelectorAll('#tabs button').forEach((b) => { const on = b.dataset.v === view; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  if (cal) { calUI(); photoSync(); }
}
function calUI() {
  if (view !== 'cal') return;
  const weeks = calWeeks(), now = weeks[weeks.length - 1], log = calLog(), today = dkey();
  if (!weeks.includes(calWeek)) calWeek = now;
  const n = weeks.indexOf(calWeek) + 1, c = calS().checks[calWeek] || {};
  $('calWeeks').innerHTML = weeks.map((k, i) => `<button role="tab" data-w="${k}" aria-selected="${k === calWeek}"><b>Week ${i + 1}</b><small>${k === now ? 'This week' : esc(calRange(k).split(' – ')[0])}</small>${calHas(k) ? '<i></i>' : ''}</button>`).join('');
  if (calAt !== calWeek) { calAt = calWeek; const w = $('calWeeks'), on = w.querySelector('[aria-selected="true"]'); w.scrollLeft = on.offsetLeft - (w.clientWidth - on.offsetWidth) / 2; } // 고른 주를 가운데로
  $('calDays').innerHTML = 'MTWTFSS'.split('').map((l, i) => { const k = calAdd(calWeek, i), hit = k in log; return `<div class="cd${hit ? ' hit' : ''}${k === today ? ' now' : ''}" aria-label="${esc(calDate(k).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }))}${hit ? `, day ${LETTERS[log[k]] || 'A'} done` : ''}"><small>${l}</small><b>${hit ? LETTERS[log[k]] || 'A' : calDate(k).getDate()}</b></div>`; }).join('');
  $('calTitle').textContent = `Week ${n}`; $('calRange').textContent = calRange(calWeek);
  const can = calWeek === now; // 지난 주 사진은 보기만
  $('calShots').innerHTML = Object.entries(CAL_SIDES).map(([side, label]) => {
    const id = `${calWeek}-${side}`, has = !!c[side], src = PH[id];
    if (!has) return can ? `<button class="shot add" data-shot="${side}">${CAL_IC.cam}<span>${label}</span></button>` : `<div class="shot none"><span>${label}</span><small>No photo</small></div>`;
    if (src === undefined) photoGet(id).then((v) => { if (v !== undefined) calUI(); });
    return `<figure class="shot">${src ? `<img src="${src}" alt="${label} photo, week ${n}">` : `<div class="wait">${src === null ? 'Not on this device' : ''}</div>`}<figcaption>${label}</figcaption><button class="sx" data-del="${side}" aria-label="Delete ${label.toLowerCase()} photo">×</button>${can ? `<button class="sr" data-shot="${side}" aria-label="Retake ${label.toLowerCase()} photo">${CAL_IC.cam}</button>` : ''}</figure>`;
  }).join('');
  $('calShoot').hidden = !can; $('calNote').textContent = calNote;
  feedbackUI(c, can, weeks); progressUI(weeks);
}
const calStale = (c) => !c.fb || Math.max(c.front || 0, c.back || 0) > c.fb.at;
function calBias(fb) { const b = {}; (fb && fb.muscles || []).forEach((m) => { if (m.volume === 'more') b[m.id] = 1; else if (m.volume === 'less') b[m.id] = -1; }); return b; }
const calPlan = () => S.days.map((d) => ({ slots: d.slots.map((x) => (x && EX[x.id] ? x : null)) }));
function calAdjust(fb) { return filled() ? COACH.adjust(calPlan(), { ...plannerCtx(), bias: calBias(fb) }) : { days: [], changes: [] }; }
function changeText(ch) {
  const at = `${LETTERS[ch.day]}${ch.slot + 1}`, to = EX[ch.to.id].name;
  if (ch.from && ch.from.id === ch.to.id) return `${at} ${to}: ${ch.from.sets} → ${ch.to.sets} sets`;
  return ch.from ? `${at} ${EX[ch.from.id].name} → ${to}` : `${at} + ${to}`;
}
const MNAMES = { back: 'Back', core: 'Abs' };
const goalName = (id) => MNAMES[id] || MUSCLE[id] || COACH.GOALS[id].label;
function feedbackUI(c, can, weeks) {
  const box = $('calFb'), fb = c.fb, any = calHas(calWeek);
  if (!any && !fb) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  let h = '<h3 class="card-h"><span>Coach</span></h3>';
  if (fb) {
    h += `<p class="fb-sum" lang="ko">${esc(fb.summary)}</p>`;
    if (fb.muscles.length) h += `<ul class="fb-ms">${fb.muscles.filter((m) => COACH.GOALS[m.id]).map((m) => `<li><span class="tr ${esc(m.trend)}" title="${{ up: 'Improved', down: 'Smaller', first: 'Starting point' }[m.trend] || 'About the same'}">${CAL_IC[m.trend] || CAL_IC.same}</span><div><b>${esc(goalName(m.id))}</b>${m.volume === 'more' ? '<em class="more">More sets</em>' : m.volume === 'less' ? '<em>Fewer sets</em>' : ''}<p lang="ko">${esc(m.note)}</p></div></li>`).join('')}</ul>`;
    if (fb.done) h += `<div class="fb-plan"><b>Plan updated</b><ul>${fb.done.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
    else if (can && !calStale(c) && Object.keys(calBias(fb)).length) {
      const a = calAdjust(fb);
      if (a.changes.length) h += `<div class="fb-plan"><b>Plan changes</b><ul>${a.changes.map((x) => `<li>${esc(changeText(x))}</li>`).join('')}</ul></div><button class="primary" id="fbApply">Update my plan</button>`;
    }
  }
  if (can && any && calStale(c)) h += `<button class="primary" id="fbGo"${calBusy ? ' disabled' : ''}>${calBusy ? 'Looking at your photos…' : 'Get feedback'}</button>`;
  if (calErr) h += `<div class="status err">${esc(calErr)}</div>`;
  box.innerHTML = h;
}
// 사진이 두 주 이상 쌓이면 나란히
let calSide = 'front';
function progressUI(weeks) {
  const box = $('calProg'), list = (s) => weeks.filter((k) => (calS().checks[k] || {})[s]);
  if (list('front').length < 2 && list('back').length < 2) { box.hidden = true; return; }
  if (list(calSide).length < 2) calSide = calSide === 'front' ? 'back' : 'front';
  box.hidden = false;
  box.innerHTML = `<h3 class="card-h"><span>Progress</span><span class="bflip">${Object.entries(CAL_SIDES).map(([s, l]) => `<button data-ps="${s}" aria-pressed="${s === calSide}">${l}</button>`).join('')}</span></h3><div class="prog">${list(calSide).map((k) => { const id = `${k}-${calSide}`, src = PH[id]; if (src === undefined) photoGet(id).then((v) => { if (v !== undefined) calUI(); }); return `<button data-w="${k}"${k === calWeek ? ' class="on"' : ''}>${src ? `<img src="${src}" alt="">` : '<span class="wait"></span>'}<small>Week ${weeks.indexOf(k) + 1}</small></button>`; }).join('')}</div>`;
}

/* ---------- AI 피드백 ---------- */
async function feedback() {
  if (calBusy) return;
  const week = calWeek, weeks = calWeeks(), c = calS().checks[week];
  calBusy = true; calErr = ''; calUI();
  try {
    if (!STORE) throw new Error('Sign in to use the AI coach.');
    const photos = [];
    for (const side in CAL_SIDES) {
      if (!c[side]) continue;
      const before = weeks.filter((k) => k < week && (calS().checks[k] || {})[side]), pick = [...new Set([before[0], before[before.length - 1]].filter(Boolean))]; // 처음 + 바로 전
      for (const k of [...pick, week]) { const data = await photoGet(`${k}-${side}`); if (data) photos.push({ side, week: weeks.indexOf(k) + 1, now: k === week, data }); }
    }
    if (!photos.some((p) => p.now)) throw new Error("This week's photo isn't on this device.");
    const log = Object.keys(calLog());
    const r = await callApi({ task: 'body', photos, goals: S.goals, profile: S.profile, level: S.level, plan: calPlan(), trained: weeks.map((k, i) => ({ week: i + 1, days: log.filter((d) => calMon(d) === k).length })).slice(-12) });
    c.fb = { at: Date.now(), ok: !!r.ok, summary: String(r.summary || ''), muscles: Array.isArray(r.muscles) ? r.muscles : [] };
    save();
  } catch (e) { calErr = e.message; }
  calBusy = false; calUI();
}
function applyFeedback() {
  const fb = (calS().checks[calWeek] || {}).fb; if (!fb || fb.done) return;
  const a = calAdjust(fb); if (!a.changes.length) return;
  a.changes.forEach((ch) => { S.days[ch.day].slots[ch.slot] = { why: '', kg: 0, ...ch.to }; });
  S.bias = calBias(fb); fb.done = a.changes.map(changeText); // 다음에 Build 할 때도 반영
  render();
}

/* ---------- 카메라 ---------- */
async function shotOpen(side) {
  SHOT = { side, week: calMon(dkey()), facing: 'user', delay: 5, stream: null, timer: 0, data: null, back: document.activeElement };
  $('shot').hidden = false; document.documentElement.style.overflow = 'hidden';
  shotUI(); $('shotX').focus(); await shotCam();
}
async function shotCam() {
  const X = SHOT, v = $('shotVid'); shotStop(X);
  X.msg = 'Starting camera…'; shotUI();
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('none');
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: X.facing, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
    if (SHOT !== X) { st.getTracks().forEach((t) => t.stop()); return; }
    X.stream = st; v.srcObject = st; await v.play().catch(() => {}); X.msg = '';
  } catch (e) { if (SHOT !== X) return; X.msg = e && e.name === 'NotAllowedError' ? 'Camera is blocked. Allow it, or choose a photo.' : "Couldn't start the camera. Choose a photo instead."; }
  shotUI();
}
function shotStop(X) { clearInterval(X.timer); X.timer = 0; X.left = 0; if (X.stream) { X.stream.getTracks().forEach((t) => t.stop()); X.stream = null; } $('shotVid').srcObject = null; }
function shotClose() { const X = SHOT; if (!X) return; shotStop(X); SHOT = null; $('shot').hidden = true; $('shotImg').removeAttribute('src'); document.documentElement.style.overflow = ''; calUI(); if (X.back && X.back.isConnected) X.back.focus(); }
function shotUI() {
  const X = SHOT; if (!X) return;
  $('shotSide').innerHTML = Object.entries(CAL_SIDES).map(([s, l]) => `<button data-s="${s}" aria-pressed="${s === X.side}">${l}</button>`).join('');
  $('shotVid').hidden = !!X.data; $('shotVid').classList.toggle('mir', X.facing === 'user');
  $('shotImg').hidden = !X.data; if (X.data) $('shotImg').src = X.data;
  $('shotMsg').textContent = X.data ? '' : X.msg || ''; $('shotCount').textContent = X.left || '';
  $('shotLive').hidden = !!X.data; $('shotDone').hidden = !X.data;
  $('shotDelay').textContent = `${X.delay}s`; $('shotGo').disabled = !X.stream;
}
// 화면에 보이는 3:4 만큼 잘라 세로 1080 까지 JPEG 로(문서 하나 90만 자 안)
function toJpeg(src, w, h) {
  const r = 3 / 4, cw = Math.min(w, h * r), ch = cw / r, H = Math.min(1080, Math.round(ch)), cv = document.createElement('canvas');
  cv.width = Math.round(H * r); cv.height = H;
  cv.getContext('2d').drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, cv.width, cv.height);
  let q = 0.85, d = cv.toDataURL('image/jpeg', q); while (d.length > 800000 && q > 0.3) d = cv.toDataURL('image/jpeg', (q -= 0.15));
  return d;
}
function shotGo() {
  const X = SHOT; if (!X || !X.stream) return;
  if (X.timer) { clearInterval(X.timer); X.timer = 0; X.left = 0; return shotUI(); } // 세는 중에 다시 누르면 취소
  const snap = () => { const v = $('shotVid'); if (!v.videoWidth) return; X.data = toJpeg(v, v.videoWidth, v.videoHeight); shotUI(); $('shotUse').focus(); };
  if (!X.delay) return snap();
  X.left = X.delay; shotUI();
  X.timer = setInterval(() => { if (--X.left <= 0) { clearInterval(X.timer); X.timer = 0; X.left = 0; snap(); } else shotUI(); }, 1000);
}
async function shotUse() {
  const X = SHOT; if (!X || !X.data || X.saving) return;
  X.saving = true; $('shotUse').disabled = true;
  try {
    await photoPut(`${X.week}-${X.side}`, X.data);
    const c = (calS().checks[X.week] ||= {}); c[X.side] = Date.now(); calWeek = X.week; calErr = ''; save();
    const other = X.side === 'front' ? 'back' : 'front';
    X.data = null;
    if (!c[other] && X.stream && SHOT === X) { X.side = other; shotUI(); } else shotClose(); // 앞을 찍으면 이어서 뒤
  } catch (e) { if (SHOT === X) { X.data = null; X.msg = e.message; shotUI(); } }
  X.saving = false; $('shotUse').disabled = false;
}
async function shotFile(file) {
  const X = SHOT; if (!X || !file) return;
  try { const b = await createImageBitmap(file, { imageOrientation: 'from-image' }); if (SHOT !== X) return; clearInterval(X.timer); X.timer = 0; X.left = 0; X.data = toJpeg(b, b.width, b.height); shotUI(); }
  catch (e) { X.msg = "Couldn't open that photo. Try a JPG or PNG."; shotUI(); }
}

/* ---------- 누르기 ---------- */
function calInit() {
  $('tabs').innerHTML = `<button data-v="work" title="Workout" aria-label="Workout">${CAL_IC.dumbbell}</button><button data-v="cal" title="Calendar" aria-label="Calendar">${CAL_IC.cal}</button>`;
  $('shotFlip').innerHTML = CAL_IC.flip; $('shotPick').innerHTML = CAL_IC.pics; $('calShoot').innerHTML = CAL_IC.cam + '<span>Take photo</span>';
  $('tabs').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) setView(b.dataset.v); };
  $('cal').onclick = async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.w) { calWeek = t.dataset.w; calErr = ''; return calUI(); }
    if (t.dataset.ps) { calSide = t.dataset.ps; return calUI(); }
    if (t.dataset.shot) return shotOpen(t.dataset.shot);
    if (t.id === 'calShoot') { const c = calS().checks[calWeek] || {}; return shotOpen(c.front && !c.back ? 'back' : 'front'); }
    if (t.id === 'fbGo') return feedback();
    if (t.id === 'fbApply') return applyFeedback();
    if (t.dataset.del) {
      const side = t.dataset.del, week = calWeek; if (!confirm(`Delete this ${side} photo?`)) return;
      try { await photoDel(`${week}-${side}`); const c = calS().checks[week]; if (c) { delete c[side]; if (!c.front && !c.back) delete calS().checks[week]; } calErr = ''; calNote = ''; save(); }
      catch (err) { console.error('photo delete failed', err); calNote = "Couldn't delete the photo. Try again."; }
      calUI();
    }
  };
  $('shotX').onclick = shotClose; $('shotGo').onclick = shotGo; $('shotUse').onclick = shotUse;
  $('shotRe').onclick = () => { SHOT.data = null; if (SHOT.stream) shotUI(); else shotCam(); };
  $('shotDelay').onclick = () => { const a = [0, 5, 10]; SHOT.delay = a[(a.indexOf(SHOT.delay) + 1) % a.length]; shotUI(); };
  $('shotFlip').onclick = () => { SHOT.facing = SHOT.facing === 'user' ? 'environment' : 'user'; shotCam(); };
  $('shotPick').onclick = () => $('shotIn').click();
  $('shotIn').onchange = (e) => { shotFile(e.target.files[0]); e.target.value = ''; };
  $('shotSide').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { SHOT.side = b.dataset.s; shotUI(); } };
  addEventListener('hashchange', () => { view = location.hash === '#calendar' ? 'cal' : 'work'; viewUI(); });
  viewUI();
}
