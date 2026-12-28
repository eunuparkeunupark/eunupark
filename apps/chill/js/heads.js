// 사람 얼굴을 게임 캔버스에 그리는 작은 정사각 캔버스: 캠을 1초 15번만 옮겨 그려 둔다. 캠이 꺼져 있으면 프사, 없으면 이름 첫 글자, 로봇은 로봇 얼굴.
import { initial } from './util.js';
import { offscreen } from './call.js';
const HS = 128, isBot = (u) => String(u).startsWith('bot:');
export function makeHeads(api, namesOf, cors) { // cors: 캔버스를 영상으로 저장할 때(더빙)
  // api() = { me, nameOf, photoOf, streamOf }
  const heads = new Map(); // uid → { v, src, c, x, at, img, ph }
  function head(u, now) {
    const A = api(), nm = () => namesOf()[u] || A.nameOf(u);
    let h = heads.get(u);
    if (!h) { h = { v: null, src: null, c: document.createElement('canvas'), at: -99, img: null, ph: '', kind: '' }; h.c.width = h.c.height = HS; h.x = h.c.getContext('2d'); heads.set(u, h); }
    if (now - h.at < 66) return h.c;
    h.at = now;
    const s = isBot(u) ? null : A.streamOf(u);
    if (h.src !== s) {
      h.src = s;
      if (s && !h.v) { h.v = document.createElement('video'); h.v.muted = true; h.v.playsInline = true; h.v.autoplay = true; offscreen.add(h.v); } // 화면 밖이라 보내는 쪽이 멈추지 않게
      if (h.v) { h.v.srcObject = s; if (s) h.v.play().catch(() => {}); }
    }
    const x = h.x, ph = isBot(u) ? '' : A.photoOf(u);
    if (s && h.v.readyState >= 2 && h.v.videoWidth) {
      const w = h.v.videoWidth, k = h.v.videoHeight, d = Math.min(w, k) * 0.86; h.kind = 'v';
      x.save(); if (u === A.me.uid) { x.translate(HS, 0); x.scale(-1, 1); }
      x.drawImage(h.v, (w - d) / 2, Math.max(0, (k - d) * 0.42), d, d, 0, 0, HS, HS); x.restore(); return h.c;
    }
    if (ph !== h.ph) { h.ph = ph; h.img = null; h.kind = ''; if (ph) { const im = new Image(); if (cors) im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = () => { h.img = im; h.kind = ''; }; im.src = ph; } }
    const kind = h.img ? 'p' : isBot(u) ? 'b' : 'n' + initial(nm()); if (h.kind === kind) return h.c; h.kind = kind;
    x.fillStyle = isBot(u) ? '#cfd8dc' : '#fff'; x.fillRect(0, 0, HS, HS);
    if (h.img) { const im = h.img, d = Math.min(im.width, im.height); x.drawImage(im, (im.width - d) / 2, (im.height - d) / 2, d, d, 0, 0, HS, HS); } else if (isBot(u)) {
      x.fillStyle = '#37474f'; x.beginPath(); x.roundRect(18, 40, 92, 42, 18); x.fill(); x.fillStyle = '#7ff0ff'; for (const a of [46, 82]) { x.beginPath(); x.arc(a, 61, 9, 0, 7); x.fill(); }
      x.strokeStyle = '#37474f'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(50, 98); x.lineTo(78, 98); x.stroke();
    } else { x.fillStyle = '#555'; x.font = '800 66px Inter,"Asta Sans",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initial(nm()), HS / 2, HS / 2 + 5); }
    return h.c;
  }
  function dropHeads() { for (const h of heads.values()) if (h.v) { h.v.srcObject = null; offscreen.delete(h.v); } heads.clear(); }
  return { head, dropHeads };
}
