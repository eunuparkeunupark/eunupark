// 시간·밤낮(EP World daytime.js 와 같은 시계: Date.now() 기준 실제 1분 = 공원 1시간, 모두에게 같음. ?t=21 로 고정).
// 밤이면 화면을 푸르게 어둡게 덮고 가스등 불빛(웅덩이 + 빛무리)·반딧불, 해 질 녘·새벽엔 주황빛.
import { S, K, HK } from './park.js';

const q = new URLSearchParams(location.search), FIXED = q.has('t') ? +q.get('t') : null;
export const hourAt = (ms = Date.now()) => (FIXED ?? (ms / 60000) % 24);
// 밤 정도 0..1 (19~21시 어두워지고 5~7시 밝아짐)
export function nightOf(h) { if (h >= 21 || h < 5) return 1; if (h >= 19) return (h - 19) / 2; if (h < 7) return 1 - (h - 5) / 2; return 0; }
const dusk = (h) => Math.max(0, 1 - Math.abs(h - 19) / 1.6) + Math.max(0, 1 - Math.abs(h - 6) / 1.3);

export function createSky(D, park) {
  const flies = Array.from({ length: 40 }, (_, i) => ({ a: Math.random() * 6.28, b: Math.random() * 6.28, sp: 0.3 + Math.random() * 0.6, ox: Math.random(), oz: Math.random() }));
  let glow = null;
  const glowImg = () => { if (glow) return glow; glow = document.createElement('canvas'); glow.width = glow.height = 128; const x = glow.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,214,140,0.95)'); gr.addColorStop(0.25, 'rgba(255,190,110,0.45)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return glow; };
  // g: 화면 변환(맵 px × ZOOM) 상태. (ox, oy) 화면 왼쪽 위, vw·vh 크기
  function draw(g, ox, oy, vw, vh) {
    const h = hourAt(), n = nightOf(h), d = dusk(h);
    if (d > 0.01 && n < 1) { g.fillStyle = `rgba(255,140,60,${0.12 * d * (1 - n)})`; g.fillRect(0, 0, vw, vh); }
    if (n <= 0.01) return;
    g.save();
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(${Math.round(255 - 170 * n)},${Math.round(255 - 150 * n)},${Math.round(255 - 90 * n)},1)`; g.fillRect(0, 0, vw, vh);
    g.globalCompositeOperation = 'lighter'; const img = glowImg();
    for (const l of D.lamps) {
      const p = park.toPx(l.x, l.z), X = p.x - ox, Y = p.z * K - oy; if (X < -200 || X > vw + 200 || Y < -200 || Y > vh + 250) continue;
      g.globalAlpha = 0.55 * n; g.drawImage(img, X - 4.2 * S, Y - 4.2 * S * K, 8.4 * S, 8.4 * S * K); // 바닥 불빛 웅덩이
      g.globalAlpha = 0.8 * n; const hy = Y - 3.55 * HK * S; g.drawImage(img, X - 1.4 * S, hy - 1.4 * S, 2.8 * S, 2.8 * S); // 등 빛무리
    }
    // 반딧불
    const t = performance.now() / 1000;
    for (const f of flies) {
      const X = ((f.ox * vw + Math.sin(t * f.sp + f.a) * 60) % vw + vw) % vw, Y = ((f.oz * vh + Math.cos(t * f.sp * 0.8 + f.b) * 40) % vh + vh) % vh;
      g.globalAlpha = n * (0.4 + 0.6 * Math.max(0, Math.sin(t * 2 + f.a * 3))); g.drawImage(img, X - 5, Y - 5, 10, 10);
    }
    g.restore();
  }
  return { draw, hour: hourAt, night: () => nightOf(hourAt()) };
}
