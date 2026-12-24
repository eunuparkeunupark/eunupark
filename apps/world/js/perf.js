// 성능: 화면 오른쪽 아래 작은 표(설정 '성능 표시' 또는 ?perf), 끊긴 프레임 기록, 기기에 맞춰 오르내리는 자동 화질·프레임,
// 하드웨어 가속이 꺼진 브라우저(소프트웨어 렌더러) 경고.
// main.js 의 frame 이 begin() → mark('구간') … → end() 를 부른다.
export function createPerf({ renderer, net, Q, apply, say, target = () => ({ cap: 16.7, forced: false }) }) {
  const el = document.createElement('pre'); el.id = 'perfHud'; el.hidden = true;
  el.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:60;margin:0;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.62);color:#e8ffe8;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;pointer-events:none;white-space:pre';
  document.body.appendChild(el);
  const gl = renderer.getContext();
  let gpu = '';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || ''); } catch {}
  const soft = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(gpu);
  if (soft && !/[?&](lite|nowarn)\b/.test(location.search) && !navigator.webdriver) {
    const b = document.createElement('div'); b.id = 'hwWarn';
    b.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:70;max-width:min(92vw,560px);padding:10px 14px;border-radius:10px;background:#fff;color:#111;font:600 13px/1.45 Inter,"Asta Sans",system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);pointer-events:auto;cursor:pointer';
    b.textContent = '브라우저의 하드웨어 가속이 꺼져 있어 매우 느립니다. 브라우저 설정 → 시스템 → "가능한 경우 그래픽 가속 사용"을 켜고 브라우저를 다시 시작해 주세요. (눌러서 닫기)';
    b.onclick = () => b.remove(); document.body.appendChild(b);
  }

  const seg = new Map(); // 구간 → 최근 평균 ms
  let t0 = 0, tm = 0, lastRaf = 0, on = false;
  const cur = new Map();
  const ft = []; // 최근 프레임 간격(ms)
  const spikes = []; // 끊긴 프레임: {at, ms, worst, compiled}
  let progs = 0, shown = 0;
  // 자동 화질(두 방향): 6초마다 프레임 간격(느린 10% 를 뺀 평균)을 재서 목표를 못 지키면 한 단계 내리고, 넉넉하면 올린다(아래 LEVELS).
  // GPU 가 밀리면 해상도부터(사람은 해상도보다 끊김에 민감: Claypool 2007, MobiCom 2015 동적 해상도), JS 가 밀리면 보는 거리·프레임.
  // 그래도 안 되면 30fps 로 고정(들쭉날쭉한 40fps 보다 매끈하고 덜 뜨겁다: 구글 ADPF 지침). 찾은 단계는 다음 방문에도 쓴다(localStorage epw.auto)
  const AKEY = 'epw.auto.' + Q.tier;
  const saved = (() => { try { const v = JSON.parse(localStorage.getItem(AKEY) || 'null'); return v && Date.now() - v.at < 14 * 864e5 && v.gpu === gpu ? v : null; } catch { return null; } })();
  const st = { px: saved?.px || 0, cut: saved?.cut || 0, half: !!saved?.half }; // px 0~3 해상도 단계, cut 시야 줄임, half 30fps
  let autoAt = performance.now() + 4000, asked = false, good = 0, hold = 120000, holdUp = 0, upAt = 0;
  const PX = [1, 0.85, 0.7, 0.6];
  const push = () => { apply({ px: PX[st.px], cut: st.cut, half: st.half }); try { localStorage.setItem(AKEY, JSON.stringify({ ...st, gpu, at: Date.now() })); } catch {} };
  // js = 프레임당 JS ms, med = 보통 프레임 간격 ms, cap = 지금 목표 간격(ms), forced = 사용자가 프레임을 정함
  function govern(med, js, cap, forced) {
    const now = performance.now(), slow = med > cap * 1.3;
    if (slow) {
      good = 0;
      if (upAt && now - upAt < 20000) { holdUp = now + hold; hold = Math.min(hold * 2, 960000); } // 올리자마자 다시 느려짐: 2분(다음엔 4분·8분 …) 동안 안 올린다(오르내림 반복 방지)
      upAt = 0;
      const cpu = js > med * 0.6;
      if (!cpu && st.px < 3) st.px++;
      else if (cpu && Q.touch && !st.cut) st.cut = 1;
      else if (Q.touch && med > 22 && !st.half && !forced) st.half = true;
      else if (st.px < 3) st.px++;
      else { if (!asked && Q.tier !== 'low') { asked = true; say && say('그래픽이 느려요. 설정(I)에서 그래픽을 "하"로 낮춰 보세요'); } return; }
      push(); return;
    }
    // 여유: 목표를 지키면서 JS 도 가벼운 상태가 24초 이어지면 한 단계 위로
    if (med < cap * 1.12 && js < cap * 0.55 && (st.px || st.cut || st.half)) {
      if (++good >= 4 && now > holdUp) {
        good = 0; upAt = now;
        if (st.half) st.half = false; else if (st.cut) st.cut = 0; else st.px--;
        push();
      }
    } else good = 0;
  }
  // 느린 10% 를 뺀 평균: 90Hz 화면에 60 상한이면 11·22ms 가 번갈아 나와 중앙값은 엉뚱하다
  const typical = (a) => { const b = [...a].sort((x, y) => x - y).slice(0, Math.max(1, Math.floor(a.length * 0.9))); return b.reduce((s, x) => s + x, 0) / b.length; };
  const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] || 0; };

  const api = {
    spikes, gpu, soft, seg, auto: st, govern, applyAuto: () => apply({ px: PX[st.px], cut: st.cut, half: st.half }),
    set on(v) { on = !!v; el.hidden = !on; },
    get on() { return on; },
    begin(now) {
      if (lastRaf) { ft.push(now - lastRaf); if (ft.length > 240) ft.shift(); }
      lastRaf = now; t0 = tm = performance.now(); cur.clear();
    },
    mark(name) { const n = performance.now(); cur.set(name, (cur.get(name) || 0) + n - tm); tm = n; },
    end() {
      const n = performance.now(), total = n - t0;
      for (const [k, v] of cur) seg.set(k, (seg.get(k) ?? v) * 0.9 + v * 0.1);
      seg.set('total', (seg.get('total') ?? total) * 0.9 + total * 0.1);
      const p = renderer.info.programs ? renderer.info.programs.length : 0;
      const gap = ft[ft.length - 1] || 0;
      if (total > 50 || gap > 80) {
        let worst = '', wv = 0; for (const [k, v] of cur) if (v > wv) { wv = v; worst = k; }
        spikes.push({ at: Math.round(n / 100) / 10, gap: Math.round(gap), js: Math.round(total), worst: worst + ' ' + Math.round(wv), compiled: p - progs });
        if (spikes.length > 30) spikes.shift();
      }
      progs = p;
      if (n > autoAt && !document.hidden && !(navigator.webdriver && !/[?&]auto\b/.test(location.search))) { // 자동 테스트 브라우저에서는 끔(?auto 로 켬)
        autoAt = n + 6000;
        if (ft.length > 60) { const { cap, forced, hold } = target(); if (!hold) govern(typical(ft.slice(-180)), seg.get('total') || 0, cap, forced); }
      }
      if (on && n - shown > 250) { shown = n; paint(); }
    },
  };
  function paint() {
    const med = median(ft.slice(-120)), mx = Math.max(0, ...ft.slice(-120)), info = renderer.info;
    const open = [...net.peers.keys()].filter((u) => net.via(u) === 'p2p').length, rl = [...net.remote.keys()].filter((u) => net.via(u) === 'relay').length;
    const segs = [...seg].filter(([k]) => k !== 'total').sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(1)}`).join('  ');
    // 로딩 단계별 시간(main.js loadMark): 큰 것만, 그리고 로비가 뜬 시각·입장 시각
    const L = window.__loadTimes || [], lt = L.filter((x) => x.ms >= 300 || x.step === 'lobby' || x.step === 'enter').map((x) => x.step === 'lobby' || x.step === 'enter' ? `${x.step}@${(x.at / 1000).toFixed(1)}s` : `${x.step} ${(x.ms / 1000).toFixed(1)}`).map((t, i) => (i && i % 3 === 0 ? '\n     ' : '') + t).join('  '); // 좁은 화면에서 넘치지 않게 세 개씩
    const sp = spikes.slice(-3).map((s) => `${s.at}s ${s.gap}ms ${s.worst}${s.compiled ? ' +' + s.compiled + 'sh' : ''}`).join('\n');
    el.textContent =
      `${med ? Math.round(1000 / med) : 0} fps  ${med.toFixed(1)}ms  max ${Math.round(mx)}ms\n` +
      `JS ${(seg.get('total') || 0).toFixed(1)}ms  ${segs}\n` +
      `draw ${info.render.calls}  tri ${Math.round(info.render.triangles / 1000)}k  shaders ${info.programs ? info.programs.length : '?'}  px ${renderer.getPixelRatio().toFixed(2)} ${Q.tier} auto ${st.px}${st.cut ? ' cut' : ''}${st.half ? ' 30fps' : ''}\n` +
      `${gpu.slice(0, 60)}${soft ? '  (SOFTWARE)' : ''}\n` +
      `people ${net.remote.size}  p2p ${open}  relay ${rl}${net.relayOn ? ' on' : ''}` + (lt ? `\nload ${lt}` : '') + (sp ? `\nspikes\n${sp}` : '');
  }
  return api;
}
