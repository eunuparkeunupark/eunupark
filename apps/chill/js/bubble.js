// 채팅 말풍선: 말한 사람의 캠 위쪽에 잠깐 뜬다(사용자가 정함). 캠보다 넓어도 잘리지 않게 화면 전체 층(#bubs)에 두고 자리는 매 장 캠을 따라간다.
const live = new Map(); // uid → { el, tile, at }
let raf = 0, layer = null;
const seen = (t) => { const r = t.getBoundingClientRect(); return r.width > 20 && r.height > 20 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(t).visibility !== 'hidden' ? r : null; };
export function bubble(tile, uid, text) {
  if (!tile || !tile.isConnected || !seen(tile)) return false;
  if (!layer) { layer = document.createElement('div'); layer.id = 'bubs'; document.body.appendChild(layer); }
  live.get(uid)?.el.remove(); const el = document.createElement('div'), p = document.createElement('p'); p.textContent = text; el.className = 'bub'; el.appendChild(p); layer.appendChild(el);
  live.set(uid, { el, tile, at: performance.now() + Math.min(9000, 4500 + text.length * 60) }); placeBubbles(); if (!raf) raf = requestAnimationFrame(tick); return true;
}
export function placeBubbles() {
  for (const [u, b] of live) {
    const r = b.tile.isConnected && seen(b.tile); if (!r || performance.now() > b.at) { b.el.remove(); live.delete(u); continue; }
    const max = Math.min(innerWidth - 16, Math.max(r.width * 0.94, 150)); b.el.style.maxWidth = `${max}px`;
    const w = b.el.offsetWidth, x = Math.max(8, Math.min(innerWidth - w - 8, r.left + (r.width - w) / 2));
    b.el.style.transform = `translate(${x}px,${Math.max(6, r.top - 8)}px)`; b.el.style.setProperty('--tx', `${r.left + r.width / 2 - x}px`);
  }
}
function tick() { placeBubbles(); raf = live.size ? requestAnimationFrame(tick) : 0; }
