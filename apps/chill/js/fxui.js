// 보정·필터 창(위 줄 반짝이 버튼): 피부 0~3 단계 + 얼굴 보정 막대 8개(프리미엄, retouch.js 의 RT: 크기 다섯은 가운데 0 에서 − 작게 + 크게, 나머지는 0~100) + 필터 카드 6개(선글라스·안경·수염·얼굴 바꾸기·마스크·없음). 고르면 바로 내 캠에 적용.
// 선글라스·안경·수염·마스크는 종류를 아래에서 고름(이름이 노란 글씨면 프리미엄, 카드를 다시 누르면 다음 것). 얼굴 바꾸기: 캠을 켠 친구 중 한 명을 무작위로 고름(카드를 다시 누르면 다른 친구, 그 친구가 캠을 끄거나 나가면 새로).
import { L } from './i18n.js';
import { FX, FILTERS, STYLES, styleOf, stylesFor, setFx, active, wrap, preload, forced, FORCE, forceStyle, onFx, setSwapSource } from './beauty.js';
import { plus, onPlus } from './plus.js';
import { esc } from './util.js';
import { shadesArt } from './shades.js';
import { beardArt } from './beard.js';
import { RT, cleanRt } from './retouch.js';

// 카드 그림: 회색 머리(원 + 사다리꼴 + 턱 삼각형) 위에 필터 모양
const HEAD = '<g filter="url(#fxs)" fill="#ccc"><ellipse cx="50" cy="38" rx="25" ry="25"/><path d="M28 44H72L68 78H32Z"/><path d="M32 77H68L50 86Z"/></g>';
const ART = {
  shades: '<path d="M24 36H48L45 47H28Z M52 36H76L72 47H55Z M24 36H76V39H24Z" fill="#000"/>',
  swap: '<path transform="translate(35 32) scale(1.25)" d="M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" fill="#000"/>',
  none: '<circle cx="50" cy="50" r="30" fill="none" stroke="#999" stroke-width="5"/><path d="M29 71L71 29" stroke="#999" stroke-width="5" stroke-linecap="round"/>',
  beard: '<path d="M28 52Q31 56 34 62Q41 56 46 57.5Q50 59 54 57.5Q59 56 66 62Q69 56 72 52L69 76Q62 87 50 89Q38 87 31 76Z" fill="#2a2420"/><path d="M40 64Q50 59.5 60 64Q50 72 40 64Z" fill="#ccc"/><path d="M42 65Q50 63 58 65" stroke="#555" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  mask: '<path d="M30 58H70L67 76L50 82L33 76Z" fill="#fff" filter="url(#fxs)"/><path d="M33 64H67M34 70H66" stroke="#ddd" stroke-width="1.2"/>',
glasses: '<g fill="none" stroke="#000" stroke-width="2.6"><rect x="27" y="35" width="20" height="15" rx="6.5"/><rect x="53" y="35" width="20" height="15" rx="6.5"/><path d="M47 40Q50 37.5 53 40M27 39H24.5M73 39H75.5"/></g>',
};
const LABEL = { shades: L('선글라스', 'Sunglasses'), swap: L('얼굴 바꾸기', 'Face swap'), none: L('없음', 'None'), beard: L('수염', 'Beard'), mask: L('마스크', 'Mask'), glasses: L('안경', 'Glasses') };
const card = (k) => `<button class="fx-c${FX.f === k ? ' on' : ''}" data-f="${k}" aria-label="${LABEL[k]}" title="${LABEL[k]}"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><filter id="fxs" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx=".8" dy="1.6" stdDeviation="1.4" flood-opacity=".3"/></filter></defs>${k === 'none' ? '' : HEAD}${ART[k]}</svg></button>`;

export function initFx({ call, btn, box, friends = () => [], hide = null }) { // hide = 촬영용 가리기 { mine(): 내가 켤 수 있나, by(): 켠 사람 이름, set(on) }
  call.setVideoFx({ active, wrap, forced });
  // 얼굴 바꾸기 상대: friends() = [{ uid, name, stream }] (캠을 켠 사람만)
  let mate = null;
  const pickMate = (avoid) => { const l = friends(), c = l.filter((f) => f.uid !== avoid); const p = (c.length ? c : l)[Math.floor(Math.random() * (c.length ? c : l).length)]; mate = p ? p.uid : null; return p; };
  setSwapSource(() => {
    if (FX.f !== 'swap') return null;
    let p = friends().find((f) => f.uid === mate);
    if (!p) { p = pickMate(); if (!box.hidden) paintNote(); }
    return p ? p.stream : null;
  });
  const noteText = () => { if (FX.f !== 'swap') return ''; const p = friends().find((f) => f.uid === mate); return p ? L(`${p.name} 님 얼굴 · 다시 누르면 다른 친구`, `${p.name}'s face · tap again for another friend`) : L('캠을 켠 친구가 없어요', 'No friend has a camera on'); };
  const paintNote = () => { const el = box.querySelector('.fx-note'); if (el) el.textContent = noteText(); };
  const ARTS = { shades: shadesArt, glasses: shadesArt, beard: beardArt };
  const swatches = (f = FX.f) => { const l = stylesFor(f), art = ARTS[f]; return l.length < 2 ? '' : `<div class="fx-sws${art ? ' wide' : ''}${f === 'beard' ? ' face' : ''}">${l.map((s) => `<button class="fx-sw${s.i === styleOf(f) ? ' on' : ''}" data-st="${s.i}" data-sf="${f}"><i${s.sw ? ` style="background:${s.sw}"` : ''}>${art ? art(s) : ''}</i><span>${s.n}</span></button>`).join('')}</div>`; };
  const pick = (i) => { setFx({ [STYLES[FX.f][1]]: i }); preload(FX.f); paint(); };
  // 막대 하나: 이름, −, 막대, +, 값. 가운데가 0 인 것은 0 에서부터 칠함
  const at = (lo, v) => { const p = (x) => `calc(12px + (100% - 24px) * ${((x - lo) / (100 - lo)).toFixed(3)})`; return `--a:${p(Math.min(0, v))};--b:${p(Math.max(0, v))}`; };
  const num = (lo, v) => (lo < 0 && v > 0 ? `+${v}` : v < 0 ? `−${-v}` : `${v}`);
  const bar = ([k, n, lo]) => `<div class="fx-rt"><span>${n}</span><button data-step="-10" aria-label="${L(`${n} 줄이기`, `Less ${n}`)}">−</button><input type="range" min="${lo}" max="100" step="1" value="${FX.rt[k]}" data-rt="${k}" aria-label="${n}" class="${lo < 0 ? 'two' : ''}" style="${at(lo, FX.rt[k])}"><button data-step="10" aria-label="${L(`${n} 늘리기`, `More ${n}`)}">+</button><b>${num(lo, FX.rt[k])}</b></div>`;
  const setRt = (el, v) => { const k = el.dataset.rt, lo = +el.min; v = Math.max(lo, Math.min(100, v)); el.value = v; el.style.cssText = at(lo, v); el.parentElement.querySelector('b').textContent = num(lo, v); setFx({ rt: cleanRt({ ...FX.rt, [k]: v }) }); if (v) preload('face'); };
  const paintBtn = () => btn.classList.toggle('lit', active());
  const filt = () => `<h3>${L('필터', 'Filter')}</h3>
      ${forced() ? `${hide && !hide.mine() ? `<p class="fx-hn">${L(`${esc(hide.by())} 님이 촬영 중이라 얼굴을 가리고 있어요. 종류만 고를 수 있어요.`, `${esc(hide.by())} is recording, so faces are hidden. You can only pick the style.`)}</p>` : ''}${FORCE.map((f) => `<div class="fx-lbl">${LABEL[f]}</div>${swatches(f)}`).join('')}` : `<div class="fx-grid">${FILTERS.map(card).join('')}</div>
      ${swatches()}`}`;
  const paint = () => {
    box.innerHTML = `<div class="fx-card" role="dialog" aria-label="${L('보정', 'Retouch')}">
      ${hide && hide.mine() ? `<button class="fx-hide${forced() ? ' on' : ''}" data-hide role="switch" aria-checked="${forced()}"><span><b>${L('모두 얼굴 가리기', "Hide everyone's face")}</b><i>${L('방 사람 모두 선글라스와 수염을 써요', 'Everyone in the room wears sunglasses and a beard')}</i></span><u></u></button>` : ''}
      ${forced() ? filt() + '<hr>' : ''}
      <h3>${L('보정', 'Retouch')}</h3>
      <div class="fx-lbl">${L('피부', 'Skin')}</div>
      <div class="fx-sk" role="slider" tabindex="0" aria-label="${L('피부', 'Skin')}" aria-valuemin="0" aria-valuemax="3" aria-valuenow="${FX.skin}" style="--k:${FX.skin}"><i>${FX.skin}</i></div>
      ${plus.on ? `<div class="fx-lbl">${L('얼굴', 'Face')}</div><div class="fx-rts">${RT.map(bar).join('')}<button class="fx-rt0" data-rt0>${L('초기화', 'Reset')}</button></div>` : ''}
      ${forced() ? '' : '<hr>' + filt()}
      <div class="fx-note"></div>
    </div>`;
    paintNote();
  };
  const open = (on) => { box.hidden = !on; if (on) paint(); };
  btn.onclick = () => open(box.hidden);
  box.addEventListener('click', (e) => {
    if (e.target === box) { open(false); return; }
    const sw = e.target.closest('[data-st]'); if (sw) { if (forced()) { const y = box.firstElementChild.scrollTop; forceStyle(sw.dataset.sf, +sw.dataset.st); paint(); box.firstElementChild.scrollTop = y; } else pick(+sw.dataset.st); return; }
    if (e.target.closest('[data-hide]')) { if (hide.mine()) hide.set(!forced()); return; }
    const st = e.target.closest('[data-step]'); if (st) { const i = st.parentElement.querySelector('input'); setRt(i, +i.value + +st.dataset.step); return; }
    if (e.target.closest('[data-rt0]')) { setFx({ rt: cleanRt() }); const y = box.firstElementChild.scrollTop; paint(); box.firstElementChild.scrollTop = y; return; }
    const c = e.target.closest('.fx-c');
    if (c) { const f = c.dataset.f; if (f === 'swap') pickMate(FX.f === 'swap' ? mate : null); if (FX.f === f && stylesFor(f).length > 1) { const l = stylesFor(f), k = l.findIndex((s) => s.i === styleOf(f)); pick(l[(k + 1) % l.length].i); return; } setFx({ f }); if (f !== 'none') preload(f); paint(); return; }
    const s = e.target.closest('.fx-sk');
    if (s) { const r = s.getBoundingClientRect(); setFx({ skin: Math.max(0, Math.min(3, Math.round(((e.clientX - r.left) / r.width) * 3))) }); paint(); box.querySelector('.fx-sk').focus(); }
  });
  // 막대를 끄는 동안 창을 다시 그리지 않고 값만
  box.addEventListener('input', (e) => { if (e.target.dataset.rt) setRt(e.target, +e.target.value); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { open(false); return; }
    if (!e.target.closest('.fx-sk')) return;
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); setFx({ skin: Math.max(0, Math.min(3, FX.skin + d)) }); paint(); box.querySelector('.fx-sk').focus(); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) open(false); });
  let was = forced(); onFx(() => { call.applyFx(); paintBtn(); if (was !== forced()) { was = forced(); if (!box.hidden) paint(); } });
  onPlus(() => { if (!box.hidden) paint(); });
  paintBtn();
  if (FX.f !== 'none') preload(FX.f);
}
