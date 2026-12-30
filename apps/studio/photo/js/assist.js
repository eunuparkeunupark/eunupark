'use strict';
/* AI 채팅(studio-ai.js)이 사진에서 할 수 있는 일. 도구 이름과 입력은 api/_lib/assist-tools.js 와 짝이다. */
(() => {
  const { bad, num, str, arr } = stAI;
  let mine = null; // 이번 메시지가 만든 기록 한 줄. 메시지 하나가 되돌리기 한 번이 되게 같은 줄을 갈아 끼운다
  const top = () => P && P.hist[P.hi];
  function step(fn, how) {
    if (mine && top() === mine && P.hi > 0) { setTake(mine); P.hist.splice(P.hi); P.hi--; }
    const base = top(); fn(); commit('AI', how); mine = top() !== base ? top() : null;
    afterEdit(true); renderPanel();
  }
  const ready = () => { if (!P || !IMG) bad('The photo is not loaded.'); };

  // 값 이름 → [최소, 최대, 기본]. 색 믹서와 흑백 혼합은 mixH.0 처럼 색 번호(HSL_COLORS 차례)로
  const R = {};
  for (const [k, r] of Object.entries(ROWS)) if (typeof DEFAULT[k] === 'number') R[k] = [r[2], r[3], DEFAULT[k]];
  for (const w of ['sh', 'mid', 'hi', 'gl']) { R[w + 'H'] = [0, 360, DEFAULT[w + 'H']]; R[w + 'S'] = [0, 100, 0]; R[w + 'L'] = [-100, 100, 0]; }
  HSL_COLORS.forEach((c, i) => { for (const k of ['mixH', 'mixS', 'mixL', 'bw']) R[`${k}.${i}`] = [-100, 100, 0]; });
  R.mono = [0, 1, 0]; R.grainType = [0, GRAINS.length - 1, 0];
  const val = (k) => (k === 'mono' ? +(S.profile === 'mono') : k === 'grainType' ? GRAINS.findIndex(([g]) => g === S.grainType) : getK(k));
  const put = (k, n) => { if (k === 'mono') { S.profile = n >= 0.5 ? 'mono' : 'color'; presetState = null; } else if (k === 'grainType') { S.grainType = GRAINS[Math.round(n)][0]; presetState = null; } else setK(k, n); };
  const state = () => ({ name: P.name, ...(SET && { set: { photo: SET.list.indexOf(P) + 1, of: SET.list.length, changes: SET.all ? 'all photos' : 'this photo' } }), width: IMG ? IMG.w : 0, height: IMG ? IMG.h : 0, preset: curLook() ? { id: curLook().id, amount: Math.round(curLook().amount * 100) } : null, values: Object.fromEntries(Object.keys(R).filter((k) => val(k) !== R[k][2]).map((k) => [k, Math.round(val(k) * 100) / 100])), masks: S.masks.map((m) => ({ id: m.id, name: m.name, areas: m.parts.map((p) => p.t), on: m.on, inverted: m.inv, values: m.adj })) });

  async function picture(px) {
    ready(); if (!ENG) bad('This browser can’t draw the photo.'); try { await loadFilm(S.film); await loadMasks(S.masks); } catch (e) { console.warn(e); }
    const c = $('#pvCanvas'); ENG.render(S, {}); const k = Math.min(1, px / Math.max(c.width, c.height)), o = document.createElement('canvas');
    o.width = Math.max(1, Math.round(c.width * k)); o.height = Math.max(1, Math.round(c.height * k)); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); draw();
    return o.toDataURL('image/jpeg', 0.82);
  }

  const run = {
    get_project: () => state(),
    look: async () => ({ images: [{ url: await picture(1024) }] }),
    set_values(i) {
      ready(); const v = Object.entries(i.values && typeof i.values === 'object' ? i.values : {}), un = v.filter(([k]) => !Object.hasOwn(R, k)).map(([k]) => str(k, 30));
      if (un.length === v.length) bad(v.length ? `No such settings: ${un.join(', ')}.` : 'Give values to set.');
      step(() => { for (const [k, x] of v) if (Object.hasOwn(R, k)) { put(k, num(x, R[k][0], R[k][1], val(k))); } });
      return { ...state(), ...(un.length && { unknown: un }) };
    },
    async apply_preset(i) {
      ready(); const none = i.id === 'none' || i.id === '', p = none ? null : presetById(str(i.id, 60)) || bad('No such preset. Use an id from the catalog.'); if (p && autoById(p.id)) return run.auto({ look: p.id });
      if (p) { try { await loadFilm(p.s.film || ''); } catch { bad('That film could not be loaded.'); } }
      step(() => {
        const base = lookBase(); // 직접 맞춘 값은 남기고 프리셋만 갈아 끼운다
        if (p) setLook({ id: p.id, label: p.label, ps: p.s, own: !!p.own, base, amount: num(i.amount, 0, 200, 100) / 100 }); else { S = normalize(base); presetState = null; }
      });
      return state();
    },
    async auto(i) {
      ready(); const id = str(i.look, 60), c = curLook(); if (id && id !== 'best' && !autoById(id)) bad('No such automatic look. Use an id of auto_looks in the catalog.');
      if (!id && c) { const s = await autoRun((m) => autoTone(m, S), S.film); if (!s) bad('Another photo was opened.'); step(() => { S = s; presetState = null; }, 'auto'); return state(); } // 입힌 프리셋은 그대로 두고 밝기·색만
      await autoRun(() => {}); const n = await autoTake(autoById(id) ? id : autoItems()[0].id); if (!n) bad('Another photo was opened.');
      step(() => setLook(n)); return state();
    },
    reset(i) {
      ready(); const ks = arr(i.keys, 100).map((k) => str(k, 30)).filter((k) => Object.hasOwn(R, k));
      step(() => { if (i.keys == null) S = normalize(clone(DEFAULT)); else for (const k of ks) put(k, R[k][2]); presetState = null; }, i.keys == null ? 'copy' : '');
      return state();
    },
    set_scope(i) { ready(); if (!SET) bad('This photo is not part of a set.'); setScope(i.all !== false); return state(); },
    // 부분 보정: 새 마스크(area)를 만들거나 있는 것(id)을 고친다
    async set_mask(i) {
      ready(); const id = str(i.id, 30), have = id && S.masks.find((m) => m.id === id); if (id && !have) bad('No mask with that id.');
      if (i.remove === true) { if (!have) bad('Give the id of the mask to remove.'); step(() => { S.masks = S.masks.filter((m) => m !== have); presetState = null; }); return state(); }
      let part = null;
      if (!have) {
        const t = str(i.area, 20); if (!['subject', 'background', 'sky', 'linear', 'radial', 'luma'].includes(t)) bad('Give the area for a new mask, or the id of one that is there.');
        if (S.masks.length >= Math.min(MASK_MAX, ENG ? ENG.maskMax : MASK_MAX)) bad('There are too many masks. Change or remove one.');
        if (isAI(t)) {
          const p = P, img = IMG; let url; try { url = await (await import('../maskfind.js')).findArea(t, img.src, img.w, img.h); } catch (e) { console.warn(e); bad('The area could not be looked for. The internet connection may be down.'); }
          if (P !== p || IMG !== img) bad('Another photo was opened.'); if (!url) bad(`No ${t} was found in this photo. Use linear, radial or luma instead.`); const b = uid(); maskData(P.mk)[b] = url; part = { t, b };
        } else if (t === 'linear') part = { t, x0: num(i.x0, 0, 1, 0.5), y0: num(i.y0, 0, 1, 0.1), x1: num(i.x1, 0, 1, 0.5), y1: num(i.y1, 0, 1, 0.55) };
        else if (t === 'radial') part = { t, x: num(i.x0, 0, 1, 0.5), y: num(i.y0, 0, 1, 0.5), rx: num(i.width, 0.02, 2, 0.5) / 2, ry: num(i.height, 0.02, 2, 0.5) / 2, rot: 0, f: 70 };
        else { const lo = num(i.low, 0, 100, 65); part = { t, lo, hi: Math.max(lo, num(i.high, 0, 100, 100)), f: 25 }; }
      }
      const v = Object.entries(i.values && typeof i.values === 'object' ? i.values : {}), un = v.filter(([k]) => !Object.hasOwn(LROWS, k)).map(([k]) => str(k, 30));
      if (v.length && un.length === v.length) bad(`No such mask settings: ${un.join(', ')}.`);
      step(() => {
        let m = have ? S.masks.find((x) => x.id === id) : null; if (!m) { m = { id: uid(), name: mkName(part.t), on: true, inv: false, adj: {}, parts: [{ op: 'add', inv: false, ...part }] }; S.masks.push(m); }
        for (const [k, x] of v) if (Object.hasOwn(LROWS, k)) { const n = num(x, LROWS[k][2], LROWS[k][3], 0); if (n) m.adj[k] = n; else delete m.adj[k]; }
        if (typeof i.invert === 'boolean') m.inv = i.invert; if (typeof i.on === 'boolean') m.on = i.on; const nm = str(i.name, 40); if (nm) m.name = nm; MK.ov = false; presetState = null;
      });
      await loadMasks(S.masks); draw(); return { ...state(), ...(un.length && { unknown: un }) };
    },
  };

  stAI.init({
    app: 'photo', ko: true, hint: '노을 느낌으로 따뜻하게 바꿔줘', auth: window.__imgAuth, project: () => (P ? P.id : null), state,
    catalog: () => ({
      ranges: R, mask_ranges: Object.fromEntries(Object.entries(LROWS).map(([k, r]) => [k, [r[2], r[3], 0]])), colors_of_mix: HSL_COLORS.map((c) => c[0]), about: 'mixH/mixS/mixL.N: hue, saturation, brightness of one color. bw.N: brightness of a color in black and white, only with mono 1. grainType: 0 fine, 1 film clumps, 2 crunchy broken grain; grain is its amount. dust and scratch: damaged old film. sh/mid/hi/gl + H/S/L: color grading of shadows, midtones, highlights, everything (hue 0-360, strength, brightness).',
      auto_looks: autoItems().map((a) => ({ id: a.id, name: a.label, about: a.d })), presets: [...PRESETS.map((p) => ({ id: p.id, name: p.label, about: p.d })), ...presetStore.list.map((p) => ({ id: 'u:' + p.id, name: p.name, about: 'saved by the person' }))],
    }),
    pictures: async () => (IMG && ENG ? [await picture(768)] : []),
    run, begin() { mine = null; }, undo: { can: () => !!mine && top() === mine && P.hi > 0, run() { goHist(P.hi - 1); mine = null; } },
    doing: { look: '사진을 보는 중…', set_values: '보정하는 중…', apply_preset: '프리셋을 입히는 중…', auto: '자동 보정 중…', set_mask: '부분을 골라 보정하는 중…', reset: '되돌리는 중…' },
  });
})();
