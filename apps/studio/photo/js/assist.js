'use strict';
/* AI 채팅(studio-ai.js)이 사진에서 할 수 있는 일. 도구 이름과 입력은 api/_lib/assist-tools.js 와 짝이다. */
(() => {
  const { bad, num, str, arr } = stAI;
  let mine = null; // 이번 메시지가 만든 기록 한 줄. 메시지 하나가 되돌리기 한 번이 되게 같은 줄을 갈아 끼운다
  const top = () => P && P.hist[P.hi];
  function step(fn) {
    if (mine && top() === mine && P.hi > 0) { P.hist.splice(P.hi); P.hi--; }
    const base = top(); fn(); commit('AI'); mine = top() !== base ? top() : null;
    afterEdit(true); renderPanel();
  }
  const ready = () => { if (!P || !IMG) bad('The photo is not loaded.'); };

  // 값 이름 → [최소, 최대, 기본]. 색 믹서와 흑백 혼합은 mixH.0 처럼 색 번호(HSL_COLORS 차례)로
  const R = {};
  for (const [k, r] of Object.entries(ROWS)) if (typeof DEFAULT[k] === 'number') R[k] = [r[2], r[3], DEFAULT[k]];
  for (const w of ['sh', 'mid', 'hi', 'gl']) { R[w + 'H'] = [0, 360, DEFAULT[w + 'H']]; R[w + 'S'] = [0, 100, 0]; R[w + 'L'] = [-100, 100, 0]; }
  HSL_COLORS.forEach((c, i) => { for (const k of ['mixH', 'mixS', 'mixL', 'bw']) R[`${k}.${i}`] = [-100, 100, 0]; });
  R.mono = [0, 1, 0];
  const val = (k) => (k === 'mono' ? +(S.profile === 'mono') : getK(k));
  const state = () => ({ name: P.name, width: IMG ? IMG.w : 0, height: IMG ? IMG.h : 0, preset: curLook() ? { id: curLook().id, amount: Math.round(curLook().amount * 100) } : null, values: Object.fromEntries(Object.keys(R).filter((k) => val(k) !== R[k][2]).map((k) => [k, Math.round(val(k) * 100) / 100])) });

  async function picture(px) {
    ready(); if (!ENG) bad('This browser can’t draw the photo.'); try { await loadFilm(S.film); } catch (e) { console.warn(e); }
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
      step(() => { for (const [k, x] of v) if (Object.hasOwn(R, k)) { const n = num(x, R[k][0], R[k][1], val(k)); if (k === 'mono') { S.profile = n >= 0.5 ? 'mono' : 'color'; presetState = null; } else setK(k, n); } });
      return { ...state(), ...(un.length && { unknown: un }) };
    },
    async apply_preset(i) {
      ready(); const none = i.id === 'none' || i.id === '', p = none ? null : presetById(str(i.id, 60)) || bad('No such preset. Use an id from the catalog.');
      if (p) { try { await loadFilm(p.s.film || ''); } catch { bad('That film could not be loaded.'); } }
      step(() => {
        const base = lookBase(); // 직접 맞춘 값은 남기고 프리셋만 갈아 끼운다
        if (p) setLook({ id: p.id, label: p.label, ps: p.s, own: !!p.own, base, amount: num(i.amount, 0, 200, 100) / 100 }); else { S = normalize(base); presetState = null; }
      });
      return state();
    },
    auto() { ready(); step(() => { const a = autoTone(IMG.src), c = curLook(); delete a._wb; if (c && !c.own) { Object.assign(c.base, a); setLook(c); } else { Object.assign(S, a); presetState = null; } }); return state(); },
    reset(i) {
      ready(); const ks = arr(i.keys, 100).map((k) => str(k, 30)).filter((k) => Object.hasOwn(R, k));
      step(() => { if (i.keys == null) S = normalize(clone(DEFAULT)); else for (const k of ks) { if (k === 'mono') S.profile = 'color'; else setK(k, R[k][2]); } presetState = null; });
      return state();
    },
  };

  stAI.init({
    app: 'photo', ko: true, hint: '노을 느낌으로 따뜻하게 바꿔줘', auth: window.__imgAuth, project: () => (P ? P.id : null), state,
    catalog: () => ({
      ranges: R, colors_of_mix: HSL_COLORS.map((c) => c[0]), about: 'mixH/mixS/mixL.N: hue, saturation, brightness of one color. bw.N: brightness of a color in black and white, only with mono 1. sh/mid/hi/gl + H/S/L: color grading of shadows, midtones, highlights, everything (hue 0-360, strength, brightness).',
      presets: [...PRESETS.map((p) => ({ id: p.id, name: p.label, about: p.d })), ...presetStore.list.map((p) => ({ id: 'u:' + p.id, name: p.name, about: 'saved by the person' }))],
    }),
    pictures: async () => (IMG && ENG ? [await picture(768)] : []),
    run, begin() { mine = null; }, undo: { can: () => !!mine && top() === mine && P.hi > 0, run() { goHist(P.hi - 1); mine = null; } },
    doing: { look: '사진을 보는 중…', set_values: '보정하는 중…', apply_preset: '프리셋을 입히는 중…', auto: '자동 보정 중…', reset: '되돌리는 중…' },
  });
})();
