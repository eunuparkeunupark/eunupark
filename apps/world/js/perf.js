// 성능: 화면 오른쪽 아래 작은 표(설정 '성능 표시' 또는 ?perf), 끊긴 프레임 기록, 느린 기기에서 픽셀 배율 자동 낮춤,
// 하드웨어 가속이 꺼진 브라우저(소프트웨어 렌더러) 경고.
// main.js 의 frame 이 begin() → mark('구간') … → end() 를 부른다.
export function createPerf({ renderer, net, Q, lower, say }) {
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
  // 자동 낮춤: 들어온 뒤 4초부터 6초씩 재서 프레임 간격 중앙값이 25ms(40fps) 넘으면 픽셀 배율을 한 단계씩(최대 두 번)
  let autoAt = performance.now() + 4000, steps = 0, asked = false;
  const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] || 0; };

  const api = {
    spikes, gpu, soft, seg,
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
      if (n > autoAt && !document.hidden) {
        autoAt = n + 6000;
        const med = median(ft.slice(-180));
        if (ft.length > 60 && med > 25) {
          if (steps < 2) { steps++; lower(steps); }
          else if (!asked && Q.tier !== 'low') { asked = true; say && say('그래픽이 느려요. 설정(I)에서 그래픽을 "하"로 낮춰 보세요'); }
        }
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
      `draw ${info.render.calls}  tri ${Math.round(info.render.triangles / 1000)}k  shaders ${info.programs ? info.programs.length : '?'}  px ${renderer.getPixelRatio().toFixed(2)} ${Q.tier}\n` +
      `${gpu.slice(0, 60)}${soft ? '  (SOFTWARE)' : ''}\n` +
      `people ${net.remote.size}  p2p ${open}  relay ${rl}${net.relayOn ? ' on' : ''}` + (lt ? `\nload ${lt}` : '') + (sp ? `\nspikes\n${sp}` : '');
  }
  return api;
}
