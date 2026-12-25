// 보정·필터 창(위 줄 반짝이 버튼): 피부 0~3 단계(무료) + 얼굴 보정 막대 8개(Plus, retouch.js 의 RT) + 필터 카드 6개(선글라스·얼굴 바꾸기·수염·마스크·머리·없음). 고르면 바로 내 캠에 적용.
// 선글라스·마스크·머리는 종류를 아래 동그라미에서 고름(카드를 다시 누르면 다음 것, 무료는 기본만·나머지는 Plus). 머리는 내 머리카락만 염색. 얼굴 바꾸기: 캠을 켠 친구 중 한 명을 무작위로 고름(카드를 다시 누르면 다른 친구, 그 친구가 캠을 끄거나 나가면 새로).
import { FX, FILTERS, STYLES, styleOf, stylesFor, setFx, active, wrap, preload, onFx, setSwapSource } from './beauty.js';
import { plus, onPlus } from './plus.js';
import { RT, cleanRt } from './retouch.js';

// 카드 그림: 회색 머리(원 + 사다리꼴 + 턱 삼각형) 위에 필터 모양
const HEAD = '<g filter="url(#fxs)" fill="#ccc"><ellipse cx="50" cy="38" rx="25" ry="25"/><path d="M28 44H72L68 78H32Z"/><path d="M32 77H68L50 86Z"/></g>';
const ART = {
  shades: '<path d="M24 36H48L45 47H28Z M52 36H76L72 47H55Z M24 36H76V39H24Z" fill="#000"/>',
  swap: '<path transform="translate(35 32) scale(1.25)" d="M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" fill="#000"/>',
  none: '<circle cx="50" cy="50" r="30" fill="none" stroke="#999" stroke-width="5"/><path d="M29 71L71 29" stroke="#999" stroke-width="5" stroke-linecap="round"/>',
  beard: '<path d="M42 60Q50 57 58 60" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M31 66Q33 80 50 82Q67 80 69 66" stroke="#111" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-dasharray="1.5 .6"/>',
  mask: '<path d="M30 58H70L67 76L50 82L33 76Z" fill="#fff" filter="url(#fxs)"/><path d="M33 64H67M34 70H66" stroke="#ddd" stroke-width="1.2"/>',
  hair: '<path d="M24 42Q22 14 50 13Q78 14 76 42Q76 46 73 46Q72 30 62 28Q50 24 38 28Q28 31 27 46Q24 46 24 42Z" fill="#8f8f8f"/>',
};
const LABEL = { shades: '선글라스', swap: '얼굴 바꾸기', none: '없음', beard: '수염', mask: '마스크', hair: '머리' };
const card = (k) => `<button class="fx-c${FX.f === k ? ' on' : ''}" data-f="${k}" aria-label="${LABEL[k]}" title="${LABEL[k]}"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><filter id="fxs" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx=".8" dy="1.6" stdDeviation="1.4" flood-opacity=".3"/></filter></defs>${k === 'none' ? '' : HEAD}${ART[k]}</svg></button>`;

export function initFx({ call, btn, box, friends = () => [] }) {
  call.setVideoFx({ active, wrap });
  // 얼굴 바꾸기 상대: friends() = [{ uid, name, stream }] (캠을 켠 사람만)
  let mate = null;
  const pickMate = (avoid) => { const l = friends(), c = l.filter((f) => f.uid !== avoid); const p = (c.length ? c : l)[Math.floor(Math.random() * (c.length ? c : l).length)]; mate = p ? p.uid : null; return p; };
  setSwapSource(() => {
    if (FX.f !== 'swap') return null;
    let p = friends().find((f) => f.uid === mate);
    if (!p) { p = pickMate(); if (!box.hidden) paintNote(); }
    return p ? p.stream : null;
  });
  const noteText = () => { if (STYLES[FX.f] && stylesFor(FX.f).length > 1) return STYLES[FX.f][0][styleOf(FX.f)].n; if (FX.f !== 'swap') return ''; const p = friends().find((f) => f.uid === mate); return p ? `${p.name} 님 얼굴 · 다시 누르면 다른 친구` : '캠을 켠 친구가 없어요'; };
  const paintNote = () => { const el = box.querySelector('.fx-note'); if (el) el.textContent = noteText(); };
  const swatches = () => { const l = stylesFor(FX.f); return l.length < 2 ? '' : `<div class="fx-sws">${l.map((s) => `<button class="fx-sw${s.i === styleOf(FX.f) ? ' on' : ''}" data-st="${s.i}" style="background:${s.sw}" title="${s.n}" aria-label="${s.n}"></button>`).join('')}</div>`; };
  const pick = (i) => { setFx({ [STYLES[FX.f][1]]: i }); preload(FX.f); paint(); };
  const paintBtn = () => btn.classList.toggle('lit', active());
  const paint = () => {
    box.innerHTML = `<div class="fx-card" role="dialog" aria-label="보정">
      <h3>보정</h3>
      <div class="fx-lbl">피부</div>
      <div class="fx-sk" role="slider" tabindex="0" aria-label="피부" aria-valuemin="0" aria-valuemax="3" aria-valuenow="${FX.skin}" style="--k:${FX.skin}"><i>${FX.skin}</i></div>
      ${plus.on ? `<div class="fx-rts">${RT.map(([k, n]) => `<label class="fx-rt"><span>${n}</span><input type="range" min="0" max="100" step="1" value="${FX.rt[k]}" data-rt="${k}" style="--v:${FX.rt[k]}%"><b>${FX.rt[k]}</b></label>`).join('')}<button class="fx-rt0" data-rt0>초기화</button></div>` : ''}
      <hr>
      <h3>필터</h3>
      <div class="fx-grid">${FILTERS.map(card).join('')}</div>
      ${swatches()}
      <div class="fx-note"></div>
    </div>`;
    paintNote();
  };
  const open = (on) => { box.hidden = !on; if (on) paint(); };
  btn.onclick = () => open(box.hidden);
  box.addEventListener('click', (e) => {
    if (e.target === box) { open(false); return; }
    const sw = e.target.closest('[data-st]'); if (sw) { pick(+sw.dataset.st); return; }
    if (e.target.closest('[data-rt0]')) { setFx({ rt: cleanRt() }); const y = box.firstElementChild.scrollTop; paint(); box.firstElementChild.scrollTop = y; return; }
    const c = e.target.closest('.fx-c');
    if (c) { const f = c.dataset.f; if (f === 'swap') pickMate(FX.f === 'swap' ? mate : null); if (FX.f === f && stylesFor(f).length > 1) { const l = stylesFor(f), k = l.findIndex((s) => s.i === styleOf(f)); pick(l[(k + 1) % l.length].i); return; } setFx({ f }); if (f !== 'none') preload(f); paint(); return; }
    const s = e.target.closest('.fx-sk');
    if (s) { const r = s.getBoundingClientRect(); setFx({ skin: Math.max(0, Math.min(3, Math.round(((e.clientX - r.left) / r.width) * 3))) }); paint(); box.querySelector('.fx-sk').focus(); }
  });
  // 막대를 끄는 동안 창을 다시 그리지 않고 값만
  box.addEventListener('input', (e) => { const k = e.target.dataset.rt; if (!k) return; const v = +e.target.value; e.target.style.setProperty('--v', `${v}%`); e.target.nextElementSibling.textContent = v; setFx({ rt: cleanRt({ ...FX.rt, [k]: v }) }); if (v) preload('face'); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { open(false); return; }
    if (!e.target.closest('.fx-sk')) return;
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); setFx({ skin: Math.max(0, Math.min(3, FX.skin + d)) }); paint(); box.querySelector('.fx-sk').focus(); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) open(false); });
  onFx(() => { call.applyFx(); paintBtn(); });
  onPlus(() => { if (!box.hidden) paint(); });
  paintBtn();
  if (FX.f !== 'none') preload(FX.f);
}
