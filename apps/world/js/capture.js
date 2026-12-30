// 캡처(C·오른쪽 위 카메라 버튼): UI 없이 3D 화면만 한 장 찍어 흰 테두리 폴라로이드로 보여 주고,
// 아래에서 비율(1:1·3:4·16:9, 가운데를 잘라냄)을 고른 뒤 다운로드(PNG, 흰 테두리 포함).
// 찰칵 소리는 위치 소리라 주변 사람도 들린다(main.js 가 P2P 'snap' 을 보냄).
import { shared } from './shared.js';
export const createCapture = shared((A) => {
  const RATIOS = [['1:1', 1], ['3:4', 3 / 4], ['16:9', 16 / 9]];
  const root = document.createElement('div'); root.id = 'snap'; root.hidden = true;
  root.innerHTML = '<div class="sn-flash"></div><div class="sn-photo"><canvas></canvas></div><div class="sn-bar"><div class="sn-rat"></div><button type="button" class="sn-dl">다운로드</button></div>';
  document.body.appendChild(root);
  const cv = root.querySelector('canvas'), photo = root.querySelector('.sn-photo'), rat = root.querySelector('.sn-rat'), flash = root.querySelector('.sn-flash');
  let shot = null, ratio = 16 / 9, open = false;
  const chips = RATIOS.map(([n, r]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = (e) => { e.stopPropagation(); ratio = r; draw(); }; rat.appendChild(b); return [b, r]; });
  // 원본에서 비율에 맞게 가운데를 잘라 그린다(미리보기는 화면에 맞게, 다운로드는 원본 해상도)
  function crop() { const W = shot.width, H = shot.height; let w = W, h = W / ratio; if (h > H) { h = H; w = H * ratio; } return [(W - w) / 2, (H - h) / 2, w, h]; }
  function draw() {
    if (!shot) return;
    const [sx, sy, w, h] = crop(); cv.width = Math.round(w); cv.height = Math.round(h);
    cv.getContext('2d').drawImage(shot, sx, sy, w, h, 0, 0, cv.width, cv.height);
    const maxW = innerWidth * 0.72, maxH = innerHeight * 0.66, s = Math.min(maxW / w, maxH / h);
    cv.style.width = Math.round(w * s) + 'px'; cv.style.height = Math.round(h * s) + 'px';
    photo.style.padding = Math.round(Math.max(10, Math.min(w * s, h * s) * 0.045)) + 'px';
    for (const [b, r] of chips) b.classList.toggle('on', r === ratio);
  }
  function download() {
    const [sx, sy, w, h] = crop(), pad = Math.round(Math.min(w, h) * 0.045);
    const o = document.createElement('canvas'); o.width = Math.round(w) + pad * 2; o.height = Math.round(h) + pad * 2;
    const c = o.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, o.width, o.height); c.drawImage(shot, sx, sy, w, h, pad, pad, Math.round(w), Math.round(h));
    const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
    const a = document.createElement('a'); a.download = `eunupark-world-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.png`;
    o.toBlob((b) => { if (!b) return; a.href = URL.createObjectURL(b); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
  }
  function close() { if (!open) return; open = false; root.hidden = true; document.documentElement.classList.remove('snapping'); A.controls?.relock(); }
  root.querySelector('.sn-dl').onclick = (e) => { e.stopPropagation(); download(); };
  root.addEventListener('pointerdown', (e) => { if (e.target === root) { e.preventDefault(); close(); } });
  addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape' || e.key.toLowerCase() === 'c') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); download(); }
    else if (e.key >= '1' && e.key <= '3') { e.preventDefault(); e.stopImmediatePropagation(); ratio = RATIOS[+e.key - 1][1]; draw(); }
    else e.stopImmediatePropagation();
  }, true);
  addEventListener('resize', () => { if (open) draw(); });
  function shoot() {
    if (open) { close(); return; } if (!A.render) return;
    // 같은 작업 안에서 그리고 바로 읽는다(그리기 버퍼를 보존하지 않아도 됨). UI 는 모두 DOM 이라 캔버스에 없다
    A.render();
    const src = A.renderer.domElement, c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0); shot = c;
    A.onShot?.();
    open = true; A.controls.unlock(); document.documentElement.classList.add('snapping'); root.hidden = false;
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    photo.classList.remove('in'); void photo.offsetWidth; photo.classList.add('in');
    draw();
  }
  const btn = document.getElementById('snapBtn'); btn && btn.addEventListener('click', (e) => { e.preventDefault(); shoot(); });
  return { shoot, close, get isOpen() { return open; } };
});
