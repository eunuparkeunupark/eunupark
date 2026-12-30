'use strict';
// Video Edit — home cards: the first frame as thumbnail and a small 5x preview (no sound) that plays on hover (../studio-peek.js).
// 홈이 보이는 동안 최근 프로젝트부터 하나씩, 전역 P 에 복사본을 넣고 내보내기와 같은 그리기로 만든다. 편집기를 열 때는 먼저 stop().
const PEEK = (() => {
  const LONG = 384, SPEED = 5, MAX = 300; // 긴 변(px), 배속, 원본 앞부분 몇 초까지
  let turn = 0, busy = false, cur = null, want = null, box = null;
  const done = new Set();
  const key = (p) => p.id + '|' + p.updated;
  const byNew = () => [...store.list].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const lost = (c) => { const m = mediaOf(c); return !!c.media && c.kind !== 'audio' && (!m || !!m.missing); };

  // 진행 중인 것을 바로 그만둔다. 남은 비동기 작업은 turn 이 달라진 것을 보고 P 를 건드리지 않고 끝난다
  function stop() {
    if (!busy) return;
    turn++; busy = false; if (cur) { done.delete(key(cur.p)); cur.cv.remove(); cur = null; }
    reset();
  }
  function reset() { clearPool(); if (GR.resetHistory) GR.resetHistory(); P = null; }
  const pick = () => {
    const todo = byNew().filter((p) => p.clips && p.clips.length && !done.has(key(p)));
    return todo.find((p) => p.id === want) || todo[0];
  };
  function start() { if (!busy && !P) pump(++turn); }
  async function pump(my) {
    busy = true;
    for (let p; my === turn && (p = pick());) {
      done.add(key(p)); cur = { p, cv: document.createElement('canvas') };
      try { await make(p, cur.cv, () => my === turn); } catch (e) { if (my === turn) console.warn('preview', p.id, e); }
      if (my === turn) { const c = cur; cur = null; c.cv.remove(); reset(); if (box && want === p.id) homePeek.again(); }
    }
    if (my === turn) busy = false;
  }

  async function make(p, cv, alive) {
    const rec = await stPeek.get(p.id); if (!alive()) return;
    if (rec && rec.updated === p.updated) { if (p.thumbAt !== p.updated) await saveThumb(p, rec.thumb, alive); return; }
    P = normalize(p);
    await loadProjectMedia(); if (!alive()) return;
    await Promise.race([loadFonts(), sleep(4000)]); if (!alive()) return;
    await needFilms(P.clips); if (!alive()) return;
    if (P.clips.some((c) => needsMask(c.fx))) { await AIX.load().catch(() => {}); if (!alive()) return; }
    const len = Math.min(duration(), MAX);
    const W = Math.max(16, Math.round(P.w * LONG / Math.max(P.w, P.h) / 2) * 2), s = W / P.w, H = Math.max(16, Math.floor(P.h * s / 2) * 2);
    cv.width = W; cv.height = H; cv.className = 'sh-play'; const ctx = cv.getContext('2d');
    const at = async (t) => { await seekAll(t); if (!alive()) return false; drawScene(ctx, t, s); return true; };

    if (P.clips.some((c) => lost(c) && liveAt(c, 0))) return; // 원본이 이 브라우저에 없다: 저장된 썸네일을 그대로 둔다
    if (!await at(0)) return;
    const thumb = cv.toDataURL('image/jpeg', 0.8);
    if (p.thumbAt !== p.updated) { await saveThumb(p, thumb, alive); if (!alive()) return; }
    if (P.clips.some((c) => lost(c) && c.start < len)) return;

    const fps = len <= 30 ? 20 : 10, n = Math.max(1, Math.ceil(len / SPEED * fps));
    const vc = await pickVideoCodec(W, H, fps); if (!alive()) return;
    if (!vc) { await stPeek.put(p.id, { updated: p.updated, thumb }); return; }
    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: vc.mux, width: W, height: H, frameRate: fps }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    let err = null; const venc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: (e) => { err = e; } });
    try {
      venc.configure({ ...vc.cfg, bitrate: 500000 });
      show();
      for (let i = 0; i < n; i++) {
        const t = i / fps * SPEED, t0 = performance.now();
        while (document.hidden && alive()) await sleep(300);
        for (const c of P ? P.clips : []) if (pool.has(c.id) && c.start + c.dur + 2 < t) { const el = pool.get(c.id); el.removeAttribute('src'); el.load(); el.remove(); pool.delete(c.id); } // 지나간 클립의 영상은 놓아 준다
        if (!alive() || !await at(t)) return;
        const f = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        venc.encode(f, { keyFrame: i % (fps * 4) === 0 }); f.close();
        while (venc.encodeQueueSize > 6 && !err) await sleep(2);
        // 보고 있는 카드는 만드는 화면이 곧 미리보기라 5배속보다 빨리 지나가지 않게 한다
        await sleep(cv.isConnected ? Math.max(0, 1000 / fps - (performance.now() - t0)) : 0);
        if (!alive()) return; if (err) throw err;
      }
      await venc.flush(); if (!alive()) return; if (err) throw err;
      muxer.finalize();
      await stPeek.put(p.id, { updated: p.updated, thumb, blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }) });
    } finally { try { venc.close(); } catch {} }
  }

  async function saveThumb(p, thumb, alive) {
    const ok = await store.addThumb(p.id, p.updated, thumb);
    p.thumb = thumb; if (ok) p.thumbAt = p.updated;
    if (alive()) paintCard(p);
  }
  // 아직 미리보기가 없는 카드에 마우스를 댔을 때: 그것부터 만들고, 만드는 화면을 카드에 보여 준다
  function show() { if (cur && box && want === cur.p.id && cur.cv.width) box.appendChild(cur.cv); }
  function hover(id, th) {
    want = id; box = th;
    if (cur && cur.p.id === id) { show(); return; }
    if (busy) { const p = store.list.find((x) => x.id === id); if (!p || done.has(key(p))) return; stop(); }
    start();
  }
  function leave() { want = null; box = null; if (cur) cur.cv.remove(); }
  return { start, stop, hover, leave, get busy() { return busy; } };
})();
