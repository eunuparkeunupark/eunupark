'use strict';
/* Phone layout (body.phone, ../studio-bar.js): tool row, the photo, then the adjustments. One section at a time (chips),
   so the photo stays in sight while a slider moves. */
let phSec = 'basic';
const phTabs = [];
const PH_IC = {
  basic: SVG('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  presets: SVG('<circle cx="9" cy="9.5" r="5.5"/><circle cx="15" cy="9.5" r="5.5"/><circle cx="12" cy="15" r="5.5"/>'),
  masks: SVG('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="12" cy="12" r="4" stroke-dasharray="2.4 2"/>'),
  history: SVG('<path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5M12 8v4.5l3 2"/>'),
  auto: SVG('<path d="M12 3l2 6.5L20.5 12 14 14.5 12 21l-2-6.5L3.5 12 10 9.5z"/>'),
};
function phoneTabs() { for (const b of phTabs) b.classList.toggle('on', b.dataset.tab === pTab); }
function phoneChips() {
  const sec = SECTIONS.find((s) => s.id === phSec) || SECTIONS[0], isOff = off.has(sec.id);
  return `<div class="ph-chips">${SECTIONS.map((s) => `<button data-chip="${s.id}" data-toggle="${s.id}" class="${s === sec ? 'on' : ''}">${s.label}${sectionChanged(S, s.id) ? '<span class="dot"></span>' : ''}</button>`).join('')}</div>`
    + `<div class="sec open${isOff ? ' off' : ''}" data-sec="${sec.id}"><div class="ph-sec"><button data-eye="${sec.id}">${isOff ? IC.eyeOff : IC.eye}<span>${isOff ? '켜기' : '잠시 끄기'}</span></button><button data-reset="${sec.id}">${IC.reset}<span>초기화</span></button></div><div class="sec-b">${secBody(sec)}</div></div>`;
}
function pickChip(id) {
  const x = $('.ph-chips').scrollLeft; phSec = id; renderPanel(); $('#pBody').scrollTop = 0;
  const box = $('.ph-chips'); box.scrollLeft = x; const b = $('.on', box);
  box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
}
function initPhone() {
  const mk = (id, l, ic, run) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tb'; b.dataset.l = l; b.title = l; b.setAttribute('aria-label', l); b.innerHTML = ic; if (id) b.dataset.tab = id; b.addEventListener('click', run); return b; };
  for (const [id, l] of [['presets', '프리셋'], ['basic', '보정'], ['masks', '마스크'], ['history', '기록']]) phTabs.push(mk(id, l, PH_IC[id], () => { setTab(id); $('#pBody').scrollTop = 0; }));
  stBar.split($('#pv'), (r) => { if (r == null) delete UI.phr; else UI.phr = +r.toFixed(3); applyLayout(true); });
  let s0 = 1, last = null;
  stBar.pinch($('#pv'), {
    start(cx, cy) { s0 = curScale(); last = [cx, cy]; },
    move(k, cx, cy) {
      if (!IMG || !ENG) return;
      const r = $('#pv').getBoundingClientRect();
      if (V.zoom === 'fit') { V.scale = curScale(); V.zoom = 'free'; V.x = V.y = 0; }
      V.x += cx - last[0]; V.y += cy - last[1]; last = [cx, cy];
      zoomAt(s0 * k, cx - r.left, cy - r.top);
    },
    end() { if (V.zoom !== 'fit' && curScale() < fitScale() * 1.03) { V.zoom = 'fit'; V.x = V.y = 0; layout(); } },
  });
  stBar.mobile({
    title: ['bUndo', 'bRedo', 'bExport'], keep: [],
    row: [...phTabs, mk('', '자동', PH_IC.auto, applyAuto), 'bCompare', 'bZoom'],
    more: () => [
      { t: '히스토그램', ic: IC.hist, on: UI.phist, run: () => { UI.phist = !UI.phist; applyLayout(true); } },
      { t: '클리핑 표시', ic: IC.clip, on: V.clip, run: toggleClip },
      ...(stAI.allowed ? [{ t: 'AI 채팅', ic: stAI.icon, on: stAI.on, run: () => stAI.toggle() }] : []),
      null,
      { t: '설정', ic: IC.gear, run: openSettings },
    ],
    change() {
      applyLayout(); if (P) renderPanel();
    },
  });
}
