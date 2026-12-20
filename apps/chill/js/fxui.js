// 보정·필터 창(위 줄 반짝이 버튼): 피부 0~3 단계 + 필터 카드 5개(선글라스·없음·수염·마스크·머리). 고르면 바로 내 캠에 적용.
import { FX, FILTERS, setFx, active, wrap, preload, onFx } from './beauty.js';

// 카드 그림: 회색 머리(원 + 사다리꼴 + 턱 삼각형) 위에 필터 모양
const HEAD = '<g filter="url(#fxs)" fill="#ccc"><ellipse cx="50" cy="38" rx="25" ry="25"/><path d="M28 44H72L68 78H32Z"/><path d="M32 77H68L50 86Z"/></g>';
const ART = {
  shades: '<path d="M24 36H48L45 47H28Z M52 36H76L72 47H55Z M24 36H76V39H24Z" fill="#000"/>',
  none: '<path transform="translate(35 32) scale(1.25)" d="M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" fill="#000"/>',
  beard: '<path d="M42 60Q50 57 58 60" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M31 66Q33 80 50 82Q67 80 69 66" stroke="#111" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-dasharray="1.5 .6"/>',
  mask: '<path d="M30 58H70L67 76L50 82L33 76Z" fill="#fff" filter="url(#fxs)"/><path d="M33 64H67M34 70H66" stroke="#ddd" stroke-width="1.2"/>',
  hair: '<path d="M24 42Q22 14 50 13Q78 14 76 42Q76 46 73 46Q72 30 62 28Q50 24 38 28Q28 31 27 46Q24 46 24 42Z" fill="#8f8f8f"/>',
};
const LABEL = { shades: '선글라스', none: '없음', beard: '수염', mask: '마스크', hair: '머리' };
const card = (k) => `<button class="fx-c${FX.f === k ? ' on' : ''}" data-f="${k}" aria-label="${LABEL[k]}" title="${LABEL[k]}"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><filter id="fxs" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx=".8" dy="1.6" stdDeviation="1.4" flood-opacity=".3"/></filter></defs>${HEAD}${ART[k]}</svg></button>`;

export function initFx({ call, btn, box }) {
  call.setVideoFx({ active, wrap });
  const paintBtn = () => btn.classList.toggle('lit', active());
  const paint = () => {
    box.innerHTML = `<div class="fx-card" role="dialog" aria-label="보정">
      <h3>보정</h3>
      <div class="fx-lbl">피부</div>
      <div class="fx-sk" role="slider" tabindex="0" aria-label="피부" aria-valuemin="0" aria-valuemax="3" aria-valuenow="${FX.skin}" style="--k:${FX.skin}"><i>${FX.skin}</i></div>
      <hr>
      <h3>필터</h3>
      <div class="fx-grid">${FILTERS.map(card).join('')}</div>
    </div>`;
  };
  const open = (on) => { box.hidden = !on; if (on) paint(); };
  btn.onclick = () => open(box.hidden);
  box.addEventListener('click', (e) => {
    if (e.target === box) { open(false); return; }
    const c = e.target.closest('.fx-c'); if (c) { setFx({ f: c.dataset.f }); if (c.dataset.f !== 'none') preload(); paint(); return; }
    const s = e.target.closest('.fx-sk');
    if (s) { const r = s.getBoundingClientRect(); setFx({ skin: Math.max(0, Math.min(3, Math.round(((e.clientX - r.left) / r.width) * 3))) }); paint(); box.querySelector('.fx-sk').focus(); }
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { open(false); return; }
    if (!e.target.closest('.fx-sk')) return;
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); setFx({ skin: Math.max(0, Math.min(3, FX.skin + d)) }); paint(); box.querySelector('.fx-sk').focus(); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) open(false); });
  onFx(() => { call.applyFx(); paintBtn(); });
  paintBtn();
  if (FX.f !== 'none') preload();
}
