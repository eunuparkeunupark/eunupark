'use strict';
/* AI chat (studio-ai.js): what the AI can do in a video. Tool names and inputs match api/_lib/assist-tools.js.
   Times are timeline seconds. Locked tracks are never touched. */
(() => {
  const { bad, num, str, hex, arr, r2 } = stAI;
  const st = stAI.stepper({ snap, push: pushUndo, undo: () => undoS, redo: () => redoS, changed, run: undo });
  const step = (fn) => { endEdit(); return st.step(fn); };
  const endOf = (c) => c.start + c.dur;
  const mates = (c) => (c.link ? P.clips.filter((x) => x.link === c.link) : [c]); // a video and its sound
  const clipOf = (v) => { const c = clipById(str(v)); if (!c || c.live) bad(`No clip "${str(v, 40)}".`); if (!unlocked(c)) bad('That track is locked. The person has to unlock it first.'); return c; };
  const pickClips = (v) => arr(v, 400).map(clipOf);
  const idIn = (list, v, what) => (list.includes(v) ? v : bad(`No such ${what}: ${str(v, 40)}. Use one of: ${list.join(', ')}.`));
  const ids = (l) => l.map((x) => x[0]);
  const nameOf = (c) => (c.kind === 'text' ? undefined : c.kind === 'adjust' ? 'adjustment' : c.media?.name);

  function brief(c, lite) {
    const o = { id: c.id, track: c.track, kind: c.kind, name: nameOf(c), start: r2(c.start), end: r2(endOf(c)), len: r2(c.dur) };
    if (c.kind === 'text') o.text = str(c.text, lite ? 40 : 400);
    if (lite) return o;
    if (timed(c)) { o.in = r2(c.in); o.source_len = r2(c.media.duration); if (c.speed !== 1) o.speed = r2(c.speed); if (c.reverse) o.reverse = true; }
    if (c.link) o.link = c.link; if (c.fadeIn) o.fade_in = r2(c.fadeIn); if (c.fadeOut) o.fade_out = r2(c.fadeOut);
    const p = c.props, d = defaultProps(c.kind), OUT = { rot: 'rotate', stroke: 'outline', strokeColor: 'outline_color', boxColor: 'box_color' };
    for (const k of ['x', 'y', 'scale', 'rot', 'opacity', 'volume', 'font', 'size', 'color', 'bold', 'align', 'stroke', 'strokeColor', 'box', 'boxColor', 'shadow']) if (p[k] !== undefined && (p[k] !== d[k] || (c.kind === 'text' && 'xysize'.includes(k)))) o[OUT[k] || k] = r2(p[k]);
    if (c.anim && c.anim.in !== 'none') o.anim_in = c.anim.in; if (c.anim && c.anim.out !== 'none') o.anim_out = c.anim.out;
    if (VISUAL(c)) { if (c.grade._p) o.look = c.grade._p; const g = Object.fromEntries(Object.keys(GR).filter((k) => typeof c.grade[k] === 'number' && c.grade[k] !== DEFAULT_GRADE[k]).map((k) => [k, c.grade[k]])); if (!c.grade._p && Object.keys(g).length) o.grade = g; if (c.fx.length) o.effects = c.fx.map((f) => f.type); }
    if (hasKf(c)) o.keyframes = Object.keys(c.kf);
    return o;
  }
  const GR = Object.fromEntries(GRADE_SECTIONS.flatMap((s) => s.rows.filter((r) => Array.isArray(r)).map((r) => [r[0], [r[2], r[3]]])));
  const files = () => [...projectEntries(), ...FP.entries.filter((e) => e.kind !== 'dir').slice(0, 80)];
  const inOrder = () => P.clips.filter((c) => !c.live).sort((a, b) => a.start - b.start);
  const state = (lite) => ({
    name: P.name, width: P.w, height: P.h, fps: P.fps, background: P.bg, length: r2(duration()), playhead: r2(T), selected: [...SELS],
    tracks: P.tracks.filter((t) => !t._temp).map((t) => ({ id: t.id, name: t.name, kind: t.kind, ...(t.lock && { locked: true }), ...(t.mute && { mute: true }), ...(t.hide && { hidden: true }) })),
    clips: inOrder().slice(0, 700).map((c) => brief(c, lite)),
    transitions: P.transitions.map((t) => { const v = transValid(t); return v && { at: r2(v.cut), type: t.type, len: r2(t.dur) }; }).filter(Boolean),
    markers: P.markers.map((m) => ({ at: r2(m.t), name: m.name })), ...(P.range && { in_out: [r2(P.range.in), r2(P.range.out)] }),
    media: files().map((e) => ({ id: e.id, kind: e.kind, name: e.name, ...(e.m && { len: r2(e.m.duration), width: e.m.w, height: e.m.h }) })),
  });
  const list = () => { const l = inOrder(); return { length: r2(duration()), clips: l.slice(0, 250).map((c) => ({ id: c.id, kind: c.kind, track: c.track, start: r2(c.start), end: r2(endOf(c)), ...(timed(c) && { in: r2(c.in) }) })) }; };

  /* Take [a, b] out of every unlocked track; keep = leave the hole. Pictures, texts and adjustments that go on across it only get shorter. */
  function cut(a, b, keep) {
    const free = P.clips.filter((c) => unlocked(c) && !c.live), at = (t) => (t <= a ? t : t >= b ? t - (b - a) : a);
    const still = (c) => !timed(c) && !keep, moving = free.filter((c) => !still(c)), gone = new Set();
    splitAt(moving, a); splitAt(P.clips.filter((c) => unlocked(c) && !c.live && !still(c)), b);
    for (const c of P.clips) {
      if (!unlocked(c) || c.live) continue;
      if (still(c)) { const s = at(c.start), e = at(endOf(c)); if (e - s < 0.05) gone.add(c.id); else { c.start = s; c.dur = e - s; c.fadeIn = Math.min(c.fadeIn, c.dur); c.fadeOut = Math.min(c.fadeOut, c.dur - c.fadeIn); } }
      else if (c.start >= a - 0.051 && endOf(c) <= b + 0.051) gone.add(c.id);
      else if (!keep && c.start >= b - 0.051) c.start = Math.max(a, c.start - (b - a));
    }
    P.clips = P.clips.filter((c) => !gone.has(c.id));
    if (!keep) for (const m of P.markers) m.t = at(m.t);
  }

  /* Loudness of the timeline, 100 values a second */
  async function levels(clips, a, b) {
    const R = 100, n = Math.max(1, Math.ceil((b - a) * R)), out = new Float32Array(n);
    for (const c of clips) {
      const m = mediaOf(c); if (!m || m.missing) continue;
      needPeaks(m); await peakJobs.get(m.key); const pk = m.peaks; if (!pk || !pk.length) continue;
      const i0 = Math.max(0, Math.floor((c.start - a) * R)), i1 = Math.min(n, Math.ceil((endOf(c) - a) * R));
      for (let i = i0; i < i1; i++) { const t = a + i / R; if (!activeAt(c, t)) continue; const v = (pk[Math.floor(mediaTime(c, t) * m.peakRate)] || 0) * clamp(valueAt(c, 'p.volume', t) / 100, 0, 1) * fadeK(c, t); if (v > out[i]) out[i] = v; }
    }
    return out;
  }
  const sounding = () => P.clips.filter((c) => timed(c) && !c.live && audible(c) && (c.props.volume ?? 100) > 0);

  const TXT = [['font', 'font'], ['size', 'size'], ['color', 'color'], ['bold', 'bold'], ['align', 'align'], ['outline', 'stroke'], ['outline_color', 'strokeColor'], ['box', 'box'], ['box_color', 'boxColor'], ['shadow', 'shadow']];
  function look(c, i) { // position, text and animation of one clip
    const W = P.w, H = P.h;
    for (const [k, key, a, b] of [['x', 'p.x', -4 * W, 5 * W], ['y', 'p.y', -4 * H, 5 * H], ['scale', 'p.scale', 1, 2000], ['rotate', 'p.rot', -3600, 3600], ['opacity', 'p.opacity', 0, 100]]) if (i[k] != null && c.kind !== 'audio' && (c.kind !== 'adjust' || k === 'opacity')) kset(c, key, r2(num(i[k], a, b, baseVal(c, key))));
    if (c.kind === 'text') {
      if (i.style != null) applyTextPreset(c, idIn(TEXT_PRESETS.map((p) => p.id), i.style, 'text style'));
      if (typeof i.text === 'string') c.text = str(i.text, 2000).replace(/\\n/g, '\n');
      for (const [k, p] of TXT) {
        const v = i[k]; if (v == null) continue;
        if (k === 'font') c.props.font = idIn(FONTS, v, 'font'); else if (/color$/.test(k)) c.props[p] = hex(v, c.props[p]); else if (typeof c.props[p] === 'boolean') c.props[p] = v === true;
        else if (k === 'align') { if (['left', 'center', 'right'].includes(v)) c.props.align = v; } else c.props[p] = Math.round(num(v, k === 'size' ? 4 : 0, k === 'size' ? 2000 : 100, c.props[p]));
      }
    }
    if (c.anim) {
      const okAnim = (l) => ids(l).filter((a) => c.kind === 'text' || !TEXT_ONLY_ANIM.has(a));
      if (i.anim_in != null) c.anim.in = idIn(okAnim(ANIM_IN), i.anim_in, 'animation'); if (i.anim_out != null) c.anim.out = idIn(okAnim(ANIM_OUT), i.anim_out, 'animation');
      c.anim.inD = num(i.anim_in_len, 0.05, 10, c.anim.inD); c.anim.outD = num(i.anim_out_len, 0.05, 10, c.anim.outD);
    }
  }
  const visuals = (v) => { const l = v == null ? P.clips.filter((c) => VISUAL(c) && unlocked(c) && !c.live) : pickClips(v).filter(VISUAL); return l.length ? l : bad('There is no picture to change.'); };

  const run = {
    get_project: () => state(false),
    async look(i) {
      const ts = arr(i.times, 6).map((t) => num(t, 0, Math.max(0, duration() - 0.02), 0)); if (!ts.length || !P.clips.length) bad('Give 1 to 6 times on the timeline.');
      stop(); const back = T, k = Math.min(1, 512 / Math.max(P.w, P.h)), cv = document.createElement('canvas'), images = [];
      cv.width = Math.round(P.w * k); cv.height = Math.round(P.h * k); const x = cv.getContext('2d');
      for (const t of ts) { T = t; await seekAll(t); drawScene(x, t, k); images.push({ url: cv.toDataURL('image/jpeg', 0.72), label: `Frame at ${r2(t)} s` }); }
      setT(back); return { images };
    },
    async find_silence(i) {
      const only = i.clip ? clipOf(i.clip) : null, cs = only ? [only] : sounding(); if (!cs.some(timed)) bad('There is no sound on the timeline.');
      const a = only ? only.start : 0, b = only ? endOf(only) : duration(), v = await levels(cs.filter(timed), a, b), th = num(i.threshold, 0.1, 60, 4) / 100, min = num(i.min, 0.1, 60, 0.5);
      const out = []; let from = -1;
      for (let k = 0; k <= v.length; k++) { const q = k < v.length && v[k] < th; if (q && from < 0) from = k; if (!q && from >= 0) { if ((k - from) / 100 >= min) out.push({ from: r2(a + from / 100), to: r2(Math.min(b, a + k / 100)) }); from = -1; } }
      const s = [...v].sort((x, y) => x - y), p = (q) => Math.round(s[Math.floor((s.length - 1) * q)] * 1000) / 10;
      return { silences: out.slice(0, 400), total: r2(out.reduce((n, x) => n + x.to - x.from, 0)), loudness_percent: { quiet_10: p(0.1), middle: p(0.5), loud_90: p(0.9) } };
    },
    cut_ranges(i) {
      const rs = arr(i.ranges, 400).map((r) => [num(r && r.from, 0, 1e6, NaN), num(r && r.to, 0, 1e6, NaN)]).filter(([a, b]) => b - a > 0.02).sort((x, y) => x[0] - y[0]); if (!rs.length) bad('Give ranges with from smaller than to.');
      const m = []; for (const r of rs) { const l = m[m.length - 1]; if (l && r[0] <= l[1] + 0.02) l[1] = Math.max(l[1], r[1]); else m.push([...r]); }
      const was = duration(); stop();
      step(() => { for (const [a, b] of m.reverse()) if (a < was) cut(a, Math.min(b, was), i.keep_gap === true); }); setT(Math.min(T, duration()));
      return { removed: r2(was - duration()), ...list() };
    },
    split_clips(i) {
      const only = i.clips == null ? null : new Set(pickClips(i.clips).flatMap(mates)); let n = 0;
      step(() => { for (const t of arr(i.times, 400).map((x) => num(x, 0, 1e6, -1)).sort((a, b) => a - b)) for (const x of splitAt(P.clips.filter((c) => !c.live && (!only || only.has(c))), t)) { n++; if (only) only.add(x); } });
      return n ? list() : bad('No clip was split: the times are outside the clips or too close to an edge.');
    },
    delete_clips(i) {
      const del = new Set(pickClips(i.clips).flatMap(mates).filter(unlocked)); if (!del.size) bad('Give the ids of the clips to delete.');
      step(() => {
        P.clips = P.clips.filter((c) => !del.has(c));
        if (i.ripple !== false) for (const d of [...del].sort((a, b) => b.start - a.start)) for (const c of P.clips) if (c.track === d.track && c.start >= endOf(d) - 1e-6) c.start = Math.max(0, c.start - d.dur);
      });
      return list();
    },
    set_clips(i) {
      const jobs = arr(i.clips, 300).map((x) => [clipOf(x && x.id), x]); if (!jobs.length) bad('Give the clips to change.');
      for (const [c, x] of jobs) if (x.track != null) { const t = P.tracks.find((q) => q.id === x.track) || bad('No such track.'); if (!fitsTrack(c.kind, t) || t.lock) bad('That clip can’t go on that track.'); }
      const moved = new Set();
      step(() => {
        for (const [c, x] of jobs) {
          const twins = mates(c).filter((m) => unlocked(m) && (m === c || (Math.abs(m.start - c.start) < 0.01 && Math.abs(m.dur - c.dur) < 0.01))), dt = x.start == null ? 0 : num(x.start, 0, 1e6, c.start) - c.start;
          for (const m of dt ? new Set([...mates(c).filter(unlocked), c]) : []) { m.start = Math.max(0, m.start + dt); moved.add(m); }
          for (const m of twins) {
            if (x.speed != null) setV(m, 'speed', num(x.speed, 0.1, 10, m.speed));
            if (typeof x.reverse === 'boolean' && timed(m)) m.reverse = x.reverse;
            if (x.in != null && timed(m)) { m.in = num(x.in, 0, Math.max(0, m.media.duration - 0.1), m.in); m.dur = Math.min(m.dur, maxDurOf(m)); }
            if (x.len != null) setV(m, 'dur', num(x.len, 0.1, 36000, m.dur));
            if (x.speed != null || x.len != null || x.in != null) moved.add(m);
          }
          if (x.track != null) { c.track = x.track; moved.add(c); }
          if (x.fade_in != null) setV(c, 'fadeIn', num(x.fade_in, 0, 60, c.fadeIn)); if (x.fade_out != null) setV(c, 'fadeOut', num(x.fade_out, 0, 60, c.fadeOut));
          if (x.volume != null) { const v = Math.round(num(x.volume, 0, 100, 100)), snd = mates(c).filter((m) => m.kind === 'audio' && unlocked(m)); for (const m of c.kind === 'video' && snd.length && !(c.props.volume > 0) ? snd : [c]) if (m.props.volume !== undefined) kset(m, 'p.volume', v); }
          look(c, x);
        }
        for (const c of moved) fixOverlap(c);
      });
      return { clips: jobs.map(([c]) => brief(c)) };
    },
    add_texts(i) {
      const xs = arr(i.texts, 300).filter((x) => x && str(x.text).trim()); if (!xs.length) bad('Give the texts to add.');
      const out = [];
      step(() => {
        for (const x of xs) {
          const start = num(x.start, 0, 1e6, T), len = num(x.len, 0.1, 3600, 3), t0 = P.tracks.findIndex((t) => t.kind !== 'audio' && !t.lock && /^text/i.test(t.name));
          const c = addClip('text', Math.max(0, t0), start); c.dur = len; c.track = P.tracks[0].id; c.track = P.tracks[freeTrack(Math.max(0, t0), start, len, c.id, 'text')].id;
          look(c, { ...x, style: x.style || 'basic' }); out.push(c);
        }
      });
      return { clips: out.map((c) => brief(c)) };
    },
    async place_media(i) {
      const got = [];
      for (const x of arr(i.items, 60)) { const en = files().find((e) => e.id === (x && x.media)) || bad('No such media. Use an id from "media" in the project.'), m = await entryMedia(en); if (!m || m.error || m.missing) bad(`${en.name} can’t be played in this browser.`); got.push([x, m]); }
      if (!got.length) bad('Give the media to place.'); const out = [];
      step(() => {
        for (const [x, m] of got) {
          ensureSaved(m); const c = addClip(m.kind, Math.max(0, prefTrack(m.kind)), num(x.start, 0, 1e6, duration()), m);
          if (timed(c)) { c.in = num(x.in, 0, Math.max(0, c.media.duration - 0.1), 0); c.dur = Math.min(c.dur, maxDurOf(c)); } if (x.len != null) setV(c, 'dur', num(x.len, 0.1, 36000, c.dur)); out.push(c);
        }
      });
      renderAssets(); return { clips: out.map((c) => brief(c)) };
    },
    set_color(i) {
      const cs = visuals(i.clips), l = i.look == null ? null : LOOKS.find((x) => x.id === i.look) || bad(`No such look. Looks: ${LOOKS.map((x) => x.id).join(', ')}.`);
      const add = arr(i.add_effects, 20).map((x) => [EFFECTS[EFFECT_INDEX[x && x.id]] ? x.id : bad(`No such effect: ${str(x && x.id, 40)}.`), num(x.amount, 0, 100, null)]), rm = arr(i.remove_effects, 40).map((x) => str(x, 40));
      step(() => {
        for (const c of cs) {
          if (l) { c.grade = { ...clone(l.g), mix: gv(c, 'mix') }; if (l.id !== 'original') c.grade._p = l.id; c.fx = c.fx.filter((f) => !f._look).concat(lookFx(l)); }
          if (i.look_amount != null) c.grade.mix = num(i.look_amount, 0, 100, 100);
          for (const [k, v] of Object.entries(i.grade && typeof i.grade === 'object' ? i.grade : {})) if (Object.hasOwn(GR, k)) kset(c, 'g.' + k, num(v, GR[k][0], GR[k][1], gv(c, k)));
          if (rm.length) c.fx = c.fx.filter((f) => !rm.includes('all') && !rm.includes(f.type));
          for (const [id, amt] of add) { c.fx = c.fx.filter((f) => f.type !== id); const f = newEffect(id); if (amt != null) f.amount = amt; c.fx.push(f); }
        }
      });
      return { changed: cs.length };
    },
    set_transitions(i) {
      const types = [...ids(TRANSITIONS), 'none'], cuts = cutsOn(), jobs = [];
      if (i.everywhere != null) { idIn(types, i.everywhere, 'transition'); for (const cu of cuts) jobs.push([cu, i.everywhere, 0.6]); }
      for (const x of arr(i.items, 200)) { const at = num(x && x.at, 0, 1e6, -9), cu = [...cuts].sort((a, b) => Math.abs(a.t - at) - Math.abs(b.t - at))[0]; if (!cu || Math.abs(cu.t - at) > 0.5) bad(`There is no cut between two touching clips at ${r2(at)} s. Cuts: ${cuts.map((c) => r2(c.t)).join(', ') || 'none'}.`); jobs.push([cu, idIn(types, x.type, 'transition'), num(x.len, 0.1, 5, 0.6)]); }
      if (!jobs.length) bad(cuts.length ? 'Say where.' : 'There are no cuts between two touching clips.');
      step(() => { for (const [cu, type, len] of jobs) { P.transitions = P.transitions.filter((t) => !(t.a === cu.a.id && t.b === cu.b.id)); if (type !== 'none') P.transitions.push({ id: uid(), a: cu.a.id, b: cu.b.id, type, dur: Math.min(len, cu.a.dur, cu.b.dur) }); } });
      return { changed: jobs.length };
    },
    set_project(i) {
      const w = i.width == null ? P.w : even(num(i.width, 16, 4096, P.w)), h = i.height == null ? P.h : even(num(i.height, 16, 4096, P.h)), bg = hex(i.background, P.bg), size = w !== P.w || h !== P.h;
      if (size) step(() => { const kx = w / P.w, ky = h / P.h; for (const c of P.clips) for (const [k, f] of [['x', kx], ['y', ky]]) { if (typeof c.props[k] === 'number') c.props[k] = Math.round(c.props[k] * f); for (const q of kfOf(c, 'p.' + k) || []) q.v = Math.round(q.v * f); } });
      if (size || bg !== P.bg) { P.w = w; P.h = h; P.bg = bg; fitPreview(); changed(); }
      const ms = arr(i.markers, 200).filter((m) => m && num(m.at, 0, 1e6, null) != null); if (ms.length) step(() => { for (const m of ms) P.markers.push({ id: uid(), t: num(m.at, 0, 1e6, 0), name: str(m.name, 40), color: MK_COLORS[0] }); P.markers.sort((a, b) => a.t - b.t); });
      if (i.playhead != null) setT(num(i.playhead, 0, 1e6, T));
      return { width: P.w, height: P.h, background: P.bg, ...(size && { note: 'Undo does not bring the old size back.' }) };
    },
    open_subtitles() { SUBS.open(); return { opened: true, note: 'The person picks the options and starts it there.' }; },
    play(i) { stop(); if (i.what !== 'stop') { if (i.from != null) setT(num(i.from, 0, 1e6, T)); play(); } return { ok: true }; },
  };

  stAI.init({
    app: 'video', hint: 'Cut out the silent parts', auth: window.__videoAuth.then((a) => a && window.EPV_TOKEN && { token: window.EPV_TOKEN }), project: () => (P ? P.id : null), state,
    catalog: () => ({
      looks: LOOKS.map((l) => l.id), effects: EFFECTS.map((e) => ({ id: e.id, name: e.label })), transitions: ids(TRANSITIONS), text_styles: TEXT_PRESETS.map((p) => p.id), fonts: FONTS,
      animations_in: ids(ANIM_IN), animations_out: ids(ANIM_OUT), animations_for_text_only: [...TEXT_ONLY_ANIM],
    }),
    run, begin: st.begin, undo: st.undo,
    doing: { look: 'Watching the video…', find_silence: 'Listening for silence…', cut_ranges: 'Cutting…', split_clips: 'Splitting…', delete_clips: 'Deleting…', set_clips: 'Editing clips…', add_texts: 'Adding text…', place_media: 'Placing files…', set_color: 'Setting the color…', set_transitions: 'Setting transitions…' },
  });
})();
