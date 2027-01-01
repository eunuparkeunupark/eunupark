'use strict';
/* Mixer: every channel plays into its own strip (FX slots → EQ → pan → fader → meter, plus a reverb send),
   strips and the reverb meet in the Master FX chain,
   built per output node so live playback, previews and the WAV export share the same routing. */

const MIX_DEF = { pan: 0, rev: 0, mute: false, solo: false, eq: { lo: 0, mid: 0, hi: 0 } };
const MK = { // knob ranges
  hi: { min: -12, max: 12, def: 0, label: 'Hi', fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
  mid: { min: -12, max: 12, def: 0, label: 'Mid', fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
  lo: { min: -12, max: 12, def: 0, label: 'Lo', fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
  rev: { min: 0, max: 100, def: 0, label: 'Rev', fmt: (v) => Math.round(v) },
  pan: { min: -100, max: 100, def: 0, label: 'Pan', fmt: (v) => (Math.abs(v) < 1 ? 'C' : `${Math.round(Math.abs(v))}${v < 0 ? 'L' : 'R'}`) },
  revSize: { min: 0, max: 100, def: 40, label: 'Size', fmt: (v) => `${revSec(v).toFixed(1)} s` },
};
const revSec = (v) => 0.4 + (v / 100) * 4.6;
function normMix(p) {
  p.master = { vol: 80, revSize: 40, ...(p.master || {}) };
  p.master.fx = normFx(p.master.fx);
  for (const c of p.channels) {
    c.vol = c.vol ?? 80; c.pan = c.pan ?? 0; c.rev = c.rev ?? 0; c.mute = !!c.mute; c.solo = !!c.solo;
    c.eq = { lo: 0, mid: 0, hi: 0, ...(c.eq || {}) };
    c.fx = normFx(c.fx);
  }
  return p;
}
const chGain = (c) => { const solo = P.channels.some((x) => x.solo); return c.mute || (solo && !c.solo) ? 0 : (c.vol ?? 80) / 100; };
/* With a line on the Master volume it is turned inside the graph (mg), so what comes after stays open. */
const masterGain = () => 0.85 * (autoHas('master', 'vol') ? 1 : (P.master?.vol ?? 80) / 100);
const masterAuto = (at) => (autoHas('master', 'vol') ? (autoOf('master', 'vol', at) ?? P.master.vol) / 100 : 1);

/* ---------- audio graph ---------- */
const MXG = new WeakMap(); // out node -> graph
const MX_LIVE = new Set();
const IR = new Map();      // `${sr}|${size}` -> AudioBuffer
function impulse(sr, size) {
  const id = `${sr}|${Math.round(size)}`; let b = IR.get(id); if (b) return b;
  const sec = revSec(size), len = Math.ceil(sr * sec);
  b = new AudioBuffer({ length: len, sampleRate: sr, numberOfChannels: 2 });
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * (1 - t) ** 2.2 * (i < sr * 0.01 ? i / (sr * 0.01) : 1); }
  }
  if (IR.size > 12) IR.delete(IR.keys().next().value);
  IR.set(id, b); return b;
}
/* The step of the song a graph is at, for the automation lines; null where they don't play (previews, one pattern). */
const stepOf = (out) => FIRE ?? (out === PB.bus ? autoX() : null);
function graphOf(ctx, out) {
  let g = MXG.get(out);
  if (!g) {
    const rin = ctx.createGain(), conv = ctx.createConvolver(), rout = ctx.createGain();
    conv.buffer = impulse(ctx.sampleRate, P.master?.revSize ?? 40); rout.gain.value = 0.7;
    const mIn = ctx.createGain(); // everything meets here, then the Master FX chain, then out
    rin.connect(conv); conv.connect(rout); rout.connect(mIn);
    const mg = ctx.createGain(); mg.gain.value = masterAuto(stepOf(out)); mg.connect(out);
    g = { ctx, out, mIn, mg, mfx: { fx: [], sig: null }, strips: new Map(), rev: { in: rin, conv, size: P.master?.revSize ?? 40 } };
    wireFx(ctx, mIn, mg, P.master?.fx || [], g.mfx, 'master', stepOf(out));
    MXG.set(out, g);
    if (ctx === AU.ctx) MX_LIVE.add(g);
  }
  return g;
}
/* The node a channel's notes should play into. */
function chanIn(ctx, out, ch) {
  const g = graphOf(ctx, out);
  let s = g.strips.get(ch.id);
  if (!s) {
    const inp = ctx.createGain();
    const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 200;
    const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1000; mid.Q.value = 0.8;
    const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 5000;
    const pan = ctx.createStereoPanner(), fader = ctx.createGain(), send = ctx.createGain();
    lo.connect(mid); mid.connect(hi); hi.connect(pan); pan.connect(fader); fader.connect(g.mIn);
    fader.connect(send); send.connect(g.rev.in);
    let an = null;
    if (ctx === AU.ctx) { an = ctx.createAnalyser(); an.fftSize = 512; fader.connect(an); }
    s = { inp, lo, mid, hi, pan, fader, send, an, fxh: { fx: [], sig: null } };
    g.strips.set(ch.id, s);
    setStrip(s, ch, true, ctx, stepOf(out));
  }
  return s.inp;
}
/* Chain the slots that are on between two nodes. Rebuilt only when the list of effects changes;
   otherwise the params are pushed into the existing nodes. */
function wireFx(ctx, from, to, list, h, id, at) {
  const sig = list.map((x) => (x.on ? x.type : '-')).join(',');
  const on = list.filter((x) => x.on); h.ids = on.map((x) => x.id);
  if (h.sig === sig) { on.forEach((x, i) => h.fx[i].set(autoParams(id, x, at), false)); return; }
  from.disconnect();
  for (const f of h.fx) { f.out.disconnect(); f.kill && f.kill(); }
  h.fx = []; let cur = from;
  for (const x of on) { const f = FX[x.type].build(ctx); f.set(autoParams(id, x, at), true); cur.connect(f.in); cur = f.out; h.fx.push(f); }
  cur.connect(to); h.sig = sig;
}
function setStrip(s, ch, now, ctx, at = null) {
  wireFx(ctx, s.inp, s.lo, [...plugFx(ch), ...(ch.fx || [])], s.fxh, ch.id, at); // the instrument's own effects come first
  const set = (p, v) => { if (now) p.value = v; else p.setTargetAtTime(v, ctx.currentTime, 0.02); };
  const v = (k, x) => (at == null ? x : autoOf(ch.id, k, at) ?? x);
  set(s.lo.gain, v('lo', ch.eq.lo)); set(s.mid.gain, v('mid', ch.eq.mid)); set(s.hi.gain, v('hi', ch.eq.hi));
  const vol = chGain({ ...ch, vol: v('vol', ch.vol) }); if (!vol && !now && at != null) s.fader.gain.cancelScheduledValues(ctx.currentTime);
  set(s.pan.pan, v('pan', ch.pan ?? 0) / 100); set(s.fader.gain, vol); set(s.send.gain, v('rev', ch.rev ?? 0) / 100);
}
/* Push the current mixer settings into the live graphs. */
function syncMixer() {
  if (!P || !AU.ctx) return;
  AU.master.gain.setTargetAtTime(masterGain(), AU.ctx.currentTime, 0.02);
  for (const g of MX_LIVE) {
    const at = stepOf(g.out); g.mg.gain.setTargetAtTime(masterAuto(at), g.ctx.currentTime, 0.02);
    for (const ch of P.channels) { const s = g.strips.get(ch.id); if (s) setStrip(s, ch, false, g.ctx, at); }
    const size = P.master.revSize;
    if (Math.round(size) !== Math.round(g.rev.size)) { g.rev.size = size; g.rev.conv.buffer = impulse(g.ctx.sampleRate, size); }
    wireFx(g.ctx, g.mIn, g.mg, P.master.fx, g.mfx, 'master', at);
  }
}
function dropLiveGraph(out) {
  const g = MXG.get(out); if (!g) return;
  MX_LIVE.delete(g);
  setTimeout(() => { for (const f of [...g.mfx.fx, ...[...g.strips.values()].flatMap((s) => s.fxh.fx)]) f.kill && f.kill(); }, 400);
}
const fxList = (id) => (id === 'master' ? P.master.fx : chById(id)?.fx);

/* ---------- UI ---------- */
const MXS = { raf: 0, peaks: new Map() };
function mixKnob(key, v, id) {
  const x = MK[key];
  return `<div class="pw-kn mx-kn${autoHas(id, key) ? ' au' : ''}" data-mk="${key}" data-id="${id}" tabindex="0" role="slider" aria-label="${x.label}" aria-valuenow="${v}"><span class="kv">${esc(String(x.fmt(v)))}</span>${knobSvg(x, v)}<span class="kl">${x.label}</span></div>`;
}
function faderHTML(id, vol) {
  return `<div class="mx-fd${autoHas(id, 'vol') ? ' au' : ''}" data-fd="${id}" title="Volume — drag, double-click for 80, right-click to automate"><div class="mx-meter"><i data-meter="${id}"></i></div><div class="mx-track"><b style="bottom:${vol}%"></b></div></div><div class="mx-db" data-db="${id}">${dbText(vol)}</div>`;
}
/* FX_MAX slot rows under the fader: filled slots, then a + in the next free row, then empty rows. */
function fxSlots(id, list) {
  let h = `<div class="mx-fx" data-fxo="${id}">`;
  for (let i = 0; i < FX_MAX; i++) {
    const s = list[i];
    if (s) {
      const n = FX[s.type].name;
      h += `<div class="fx-slot${s.on ? '' : ' off'}" data-fxi="${i}" tabindex="0" title="${n} — click to open, drag to reorder"><button class="fx-led${s.on ? ' on' : ''}" data-fxtg aria-label="Turn ${n} ${s.on ? 'off' : 'on'}" aria-pressed="${s.on}"></button><span>${n}</span><button class="fx-x" data-fxrm aria-label="Remove ${n}">&times;</button></div>`;
    } else if (i === list.length) h += `<button class="fx-slot fx-add" data-fxadd aria-label="Add effect" title="Add effect">+</button>`;
    else h += '<div class="fx-slot fx-empty"></div>';
  }
  return h + '</div>';
}
function toggleFxMenu(btn, id) {
  if ($('#plugMenu')) { closePlugMenu(); return; }
  popMenu(btn, 'Effects', FX_ORDER.map((t) => ({ id: t, letter: FX[t].letter, name: FX[t].name, desc: FX[t].desc })), (t) => addFx(id, t));
}
function addFx(id, type) {
  const list = fxList(id); if (!list || list.length >= FX_MAX) return;
  edit(() => list.push(newFx(type))); syncMixer();
  openFx(id, fxList(id).length - 1);
}
const dbText = (vol) => (vol <= 0 ? '−∞' : `${(20 * Math.log10(vol / 100)).toFixed(1)} dB`);
function renderMixer() {
  const box = $('#prScroll'), back = enterView('mixer');
  const m = P.master;
  let h = `<div class="mx"><div class="mx-strip master"><div class="mx-name">Master</div><div class="mx-knobs">${mixKnob('revSize', m.revSize, 'master')}<i class="mx-kn sp"></i><i class="mx-kn sp"></i><i class="mx-kn sp"></i><div class="mx-pk" id="mxPeak" title="Peak level of the master output — click to reset"><i></i><span>−∞</span></div></div><div class="mx-ms"><button class="ph" tabindex="-1" aria-hidden="true">M</button><button class="ph" tabindex="-1" aria-hidden="true">S</button></div>${faderHTML('master', m.vol)}${fxSlots('master', m.fx)}</div>`;
  for (const c of P.channels) {
    h += `<div class="mx-strip${c.id === S.ch ? ' sel' : ''}" data-strip="${c.id}" style="--cc:${c.color}"><div class="mx-name" title="${esc(c.name)}">${esc(c.name)}</div>`
      + `<div class="mx-knobs">${mixKnob('hi', c.eq.hi, c.id)}${mixKnob('mid', c.eq.mid, c.id)}${mixKnob('lo', c.eq.lo, c.id)}${mixKnob('rev', c.rev, c.id)}${mixKnob('pan', c.pan, c.id)}</div>`
      + `<div class="mx-ms"><button data-mute="${c.id}" class="${c.mute ? 'on' : ''}" aria-pressed="${c.mute}" title="Mute">M</button><button data-solo="${c.id}" class="${c.solo ? 'on' : ''}" aria-pressed="${c.solo}" title="Solo">S</button></div>`
      + faderHTML(c.id, c.vol) + fxSlots(c.id, c.fx) + '</div>';
  }
  if (!P.channels.length) h += '<div class="mx-empty">Add a channel to mix it.</div>';
  box.innerHTML = h + '</div>'; if (back) back();
  meterLoop();
}
const EQK = ['hi', 'mid', 'lo'];
function mixVal(key, id) { if (id === 'master') return P.master[key]; const c = chById(id); return EQK.includes(key) ? c.eq[key] : c[key]; }
function setMix(key, id, v) {
  if (id === 'master') P.master[key] = v;
  else { const c = chById(id); if (!c) return; if (EQK.includes(key)) c.eq[key] = v; else c[key] = v; }
  syncMixer(); showMix(key, id, v);
}
function showMix(key, id, v) {
  if (key === 'vol') {
    const fd = $(`#prScroll [data-fd="${id}"] .mx-track b`); if (fd) fd.style.bottom = v + '%';
    const db = $(`#prScroll [data-db="${id}"]`); if (db) db.textContent = dbText(v);
  } else {
    const el = $(`#prScroll [data-mk="${key}"][data-id="${id}"]`), x = MK[key];
    if (el) { el.querySelector('svg').outerHTML = knobSvg(x, v); el.querySelector('.kv').textContent = x.fmt(v); el.setAttribute('aria-valuenow', v); }
  }
}
function meterLoop() {
  cancelAnimationFrame(MXS.raf);
  const buf = new Float32Array(512);
  const step = () => {
    if (UI.tab !== 'mixer' || $('#prScroll').dataset.view !== 'mixer') return;
    const g = PB.on && PB.bus ? MXG.get(PB.bus) : null;
    let mpk = 0;
    for (const c of P.channels) {
      const s = g && g.strips.get(c.id); let pk = 0;
      if (s && s.an) { s.an.getFloatTimeDomainData(buf); for (let i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i])); }
      const prev = MXS.peaks.get(c.id) || 0, v = Math.max(pk, prev * 0.9); MXS.peaks.set(c.id, v); mpk = Math.max(mpk, v);
      const el = $(`#prScroll [data-meter="${c.id}"]`); if (el) { el.style.height = Math.min(100, v * 100) + '%'; el.classList.toggle('clip', v > 0.98); }
    }
    let mo = mpk * masterGain();
    if (AU.an && PB.on) { AU.an.getFloatTimeDomainData(buf); let pk = 0; for (let i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i])); mo = Math.max(pk, (MXS.mo || 0) * 0.9); }
    MXS.mo = mo;
    const me = $('#prScroll [data-meter="master"]'); if (me) { me.style.height = Math.min(100, mo * 100) + '%'; me.classList.toggle('clip', mo > 0.98); }
    peakText(mo);
    const at = AUT.size ? autoX() : null; if (at != null) for (const e of AUT.values()) if (!e.a.fx) showMix(e.a.k, e.a.ch, autoVal(e, at) ?? e.get()); // knobs with a line turn while it plays
    MXS.raf = requestAnimationFrame(step);
  };
  step();
}
/* Master peak hold: the loudest level of the last 1.5 s in dB, red once the output reached 0 dB (click resets). */
function peakText(v) {
  const el = $('#mxPeak'); if (!el) return;
  const now = performance.now();
  if (v >= (MXS.pk || 0) || now - (MXS.pkT || 0) > 1500) { MXS.pk = v; MXS.pkT = now; }
  if (v >= 0.999) MXS.clip = true;
  const t = MXS.pk > 0.00001 ? `${(20 * Math.log10(MXS.pk)).toFixed(1)} dB` : '−∞';
  const sp = el.querySelector('span'); if (sp.textContent !== t) sp.textContent = t;
  el.classList.toggle('clip', !!MXS.clip);
}
/* Click opens the slot; dragging it up or down moves it in the chain. */
function fxSlotDown(e, slot) {
  e.preventDefault();
  const id = slot.closest('[data-fxo]').dataset.fxo, i = +slot.dataset.fxi, n = fxList(id).length;
  const rh = slot.getBoundingClientRect().height + 2;
  let to = i;
  drag(e, (dx, dy) => {
    to = clamp(i + Math.round(dy / rh), 0, n - 1);
    slot.classList.add('drag'); slot.style.transform = `translateY(${clamp(dy, -i * rh, (n - 1 - i) * rh)}px)`;
  }, (moved) => {
    if (!moved) { openFx(id, i); return; }
    slot.classList.remove('drag'); slot.style.transform = '';
    if (to !== i) { edit(() => { const l = fxList(id), [x] = l.splice(i, 1); l.splice(to, 0, x); }); syncMixer(); }
  });
}
function initMixer() {
  const box = $('#prScroll');
  box.addEventListener('pointerdown', (e) => {
    if (UI.tab !== 'mixer' || e.button !== 0) return;
    const slot = e.target.closest('.fx-slot[data-fxi]');
    if (slot && !e.target.closest('button')) { fxSlotDown(e, slot); return; }
    const kn = e.target.closest('.mx-kn'), fd = e.target.closest('.mx-fd');
    if (!kn && !fd) return;
    e.preventDefault();
    if (kn) {
      const key = kn.dataset.mk, id = kn.dataset.id, x = MK[key], v0 = mixVal(key, id);
      if (dbl('mk' + key + id)) { edit(() => setMix(key, id, x.def)); return; }
      kn.classList.add('drag'); beginEdit();
      drag(e, (dx, dy, ev) => setMix(key, id, +clamp(v0 + ((dx - dy) / (ev.shiftKey ? 600 : 150)) * (x.max - x.min), x.min, x.max).toFixed(2)), () => { kn.classList.remove('drag'); endEdit(); });
      return;
    }
    const id = fd.dataset.fd, track = fd.querySelector('.mx-track').getBoundingClientRect(), v0 = mixVal('vol', id);
    if (dbl('fd' + id)) { edit(() => setMix('vol', id, 80)); return; }
    beginEdit();
    drag(e, (dx, dy, ev) => setMix('vol', id, Math.round(clamp(v0 - (dy / track.height) * 100 * (ev.shiftKey ? 0.25 : 1), 0, 100))), () => endEdit());
  });
  box.addEventListener('click', (e) => {
    if (UI.tab !== 'mixer') return;
    if (e.target.closest('#mxPeak')) { MXS.clip = false; MXS.pk = 0; peakText(0); return; }
    const fo = e.target.closest('[data-fxo]');
    if (fo) {
      const id = fo.dataset.fxo, add = e.target.closest('[data-fxadd]'), sl = e.target.closest('[data-fxi]');
      if (add) { toggleFxMenu(add, id); return; }
      if (sl && e.target.closest('[data-fxtg]')) { edit(() => { const x = fxList(id)[+sl.dataset.fxi]; x.on = !x.on; }); syncMixer(); return; }
      if (sl && e.target.closest('[data-fxrm]')) { edit(() => fxList(id).splice(+sl.dataset.fxi, 1)); syncMixer(); return; }
      return;
    }
    const m = e.target.closest('[data-mute]'), s = e.target.closest('[data-solo]');
    if (m) { edit(() => { const c = chById(m.dataset.mute); c.mute = !c.mute; }); syncMixer(); return; }
    if (s) { edit(() => { const c = chById(s.dataset.solo); c.solo = !c.solo; }); syncMixer(); return; }
    const st = e.target.closest('[data-strip]');
    if (st && !e.target.closest('.mx-kn, .mx-fd, .mx-fx') && dbl('st' + st.dataset.strip)) { const c = chById(st.dataset.strip); if (c && c.plugin) openPlug(c.id); else if (c) openItem('channel', c.id); }
  });
  box.addEventListener('keydown', (e) => {
    const sl = e.target.closest?.('.fx-slot[data-fxi]');
    if (UI.tab !== 'mixer' || !sl || e.target !== sl) return;
    const id = sl.closest('[data-fxo]').dataset.fxo, i = +sl.dataset.fxi;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFx(id, i); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); edit(() => fxList(id).splice(i, 1)); syncMixer(); }
  });
  box.addEventListener('wheel', (e) => {
    if (UI.tab !== 'mixer' || e.ctrlKey) return;
    const kn = e.target.closest('.mx-kn'); if (!kn) return; e.preventDefault();
    const key = kn.dataset.mk, id = kn.dataset.id, x = MK[key];
    setMix(key, id, +clamp(mixVal(key, id) + Math.sign(-e.deltaY) * (x.max - x.min) / 50, x.min, x.max).toFixed(2)); scheduleSave();
  }, { passive: false });
}
