// 네컷 사진(위 줄 카메라 버튼): 누르면 방 사람 모두에게 3·2·1 → 찰칵. 캠을 켠 사람마다 자기 원래 화질 캠을 찍어 P2P 로 나누고
// (서버에 안 남음) 각자 브라우저가 흰 테두리 필름 사진으로 합친다. 1명이면 4번·2명이면 2번씩 찍어 네 칸, 그보다 많으면 한 번씩.
// 무료: 2분마다 한 번·보통 화질. Plus: 쉬는 시간 없음·두 배 화질. (찍는 사람 기준)
// 메시지: pb {id, us, shots, px, r} 시작 · pbi {id, s, i, n, d} 사진 조각. 못 받은 칸은 그 순간 내 화면에 보이던 캠으로 채운다.
import { L } from './i18n.js';
import { icon } from './util.js';
import { sound } from './sound.js';
import { plus } from './plus.js';

const COOL = 120000, KEY = 'chill.booth.at', GAP = 2600, WAIT = 6000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const layout = (cells) => (cells === 3 ? { cols: 1, r: 4 / 3 } : { cols: cells <= 1 ? 1 : cells <= 6 ? 2 : 3, r: 3 / 4 });
export const shotsFor = (n) => (n === 1 ? 4 : n === 2 ? 2 : 1);

// 영상 한 장을 칸 비율로 잘라서. px = 긴 변
function grab(v, r, px) {
  const w = v.videoWidth, h = v.videoHeight; if (!w || !h) return null;
  const cw = Math.min(w, h * r), ch = cw / r, k = Math.min(1, px / Math.max(cw, ch)), c = document.createElement('canvas');
  c.width = Math.round(cw * k); c.height = Math.round(ch * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(v, (w - cw) / 2, (h - ch) * 0.4, cw, ch, 0, 0, c.width, c.height);
  return c;
}
const load = (url) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });

// 필름 사진: 흰 테두리 + 칸마다 따뜻한 색·입자·가장자리 어둡게 + 마지막 칸에 주황 날짜 + 아래 EP CHILL
export async function compose(cells, px) {
  const { cols, r } = layout(cells.length), rows = Math.ceil(cells.length / cols);
  const cw = Math.round(r < 1 ? px * r : px), ch = Math.round(cw / r), pad = Math.round(cw * 0.075), gap = Math.round(cw * 0.045), foot = Math.round(cw * (cols === 1 ? 0.2 : 0.3));
  const c = document.createElement('canvas'); c.width = pad * 2 + cw * cols + gap * (cols - 1); c.height = pad + ch * rows + gap * (rows - 1) + foot;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  const g = document.createElement('canvas'); g.width = g.height = 256;
  { const y = g.getContext('2d'), d = y.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + (Math.random() - 0.5) * 190; d.data[i + 3] = 255; } y.putImageData(d, 0, 0); }
  try { await Promise.race([document.fonts.load('900 40px Outfit'), wait(1200)]); } catch {}
  const now = new Date(), stamp = `'${String(now.getFullYear()).slice(2)} ${String(now.getMonth() + 1).padStart(2, ' ')} ${String(now.getDate()).padStart(2, ' ')}`;
  cells.forEach((im, i) => {
    const row = Math.floor(i / cols), inRow = Math.min(cols, cells.length - row * cols), X = pad + (i % cols) * (cw + gap) + ((cols - inRow) * (cw + gap)) / 2, Y = pad + row * (ch + gap);
    x.save(); x.beginPath(); x.rect(X, Y, cw, ch); x.clip(); x.fillStyle = '#ddd'; x.fillRect(X, Y, cw, ch);
    if (im) {
      const k = Math.max(cw / im.width, ch / im.height); x.drawImage(im, X + (cw - im.width * k) / 2, Y + (ch - im.height * k) / 2, im.width * k, im.height * k);
      x.globalCompositeOperation = 'soft-light'; x.fillStyle = 'rgba(255,196,130,.34)'; x.fillRect(X, Y, cw, ch);
      x.globalCompositeOperation = 'screen'; x.fillStyle = 'rgb(16,11,14)'; x.fillRect(X, Y, cw, ch); // 필름처럼 검정이 살짝 뜸
      x.globalCompositeOperation = 'multiply'; const v = x.createRadialGradient(X + cw / 2, Y + ch / 2, ch * 0.32, X + cw / 2, Y + ch / 2, ch * 0.78); v.addColorStop(0, '#fff'); v.addColorStop(1, '#a99c93'); x.fillStyle = v; x.fillRect(X, Y, cw, ch);
      x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.13; const s = Math.max(1, Math.round(cw / 480)); for (let a = 0; a < cw; a += 256 * s) for (let b = 0; b < ch; b += 256 * s) x.drawImage(g, X + a, Y + b, 256 * s, 256 * s);
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    }
    if (i === cells.length - 1) { x.font = `600 ${Math.round(cw * 0.062)}px "Courier New",monospace`; x.textAlign = 'right'; x.shadowColor = 'rgba(255,90,0,.9)'; x.shadowBlur = cw * 0.018; x.fillStyle = '#ffa04a'; x.fillText(stamp, X + cw * 0.94, Y + ch - cw * 0.06); }
    x.restore();
  });
  x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${Math.round(foot * 0.34)}px Outfit,Inter,sans-serif`; x.fillText('EP CHILL', c.width / 2, c.height - foot / 2);
  return c;
}

export function initBooth({ call, me, btn, box, camsOf, videoOf, toast }) {
  let run = null; // 지금 찍는 판 { id, us, shots, px, r, got: Map('uid:s' → img), parts }
  const over = document.createElement('div'); over.className = 'pb-count'; over.hidden = true; document.body.appendChild(over);
  btn.innerHTML = icon('booth');
  btn.onclick = () => {
    if (run) return;
    const us = camsOf().slice(0, 12);
    if (!us.length) { toast(L('캠을 켜면 찍을 수 있어요', 'Turn on a camera to take photos')); return; }
    const left = plus.on ? 0 : COOL - (Date.now() - (+localStorage.getItem(KEY) || 0));
    if (left > 0 && left <= COOL) { const s = Math.ceil(left / 1000); toast(L(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} 뒤에 다시 찍을 수 있어요`, `You can take another in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)); return; }
    try { localStorage.setItem(KEY, String(Date.now())); } catch {}
    const shots = shotsFor(us.length), m = { t: 'pb', id: Math.random().toString(36).slice(2), us, shots, px: plus.on ? 1280 : 640, r: layout(us.length * shots).r };
    call.broadcast(m); go(m);
  };
  async function go(m) {
    const R = run = { ...m, got: new Map(), parts: new Map(), mine: new Map() };
    box.hidden = true; box.innerHTML = '';
    over.hidden = false;
    for (let s = 0; s < R.shots; s++) {
      const n0 = s ? 2 : 3;
      for (let n = n0; n > 0; n--) { over.innerHTML = `<b>${n}</b>`; sound.tick(n % 2, true); await wait(s ? (GAP - 600) / 2 : 900); }
      over.innerHTML = '<i></i>'; sound.shutter();
      for (const u of R.us) { // 내 칸은 원래 화질로 찍어 보내고, 남의 칸은 내 화면에 보이는 것도 예비로
        const v = videoOf(u), c = v && grab(v, R.r, R.px); if (!c) continue;
        if (u === me.uid) { R.got.set(`${u}:${s}`, c); sendShot(R, s, c.toDataURL('image/jpeg', R.px > 700 ? 0.93 : 0.85)); } else R.mine.set(`${u}:${s}`, c);
      }
      await wait(600);
    }
    over.innerHTML = '<span></span>';
    const keys = []; for (let s = 0; s < R.shots; s++) for (const u of R.us) keys.push(`${u}:${s}`);
    const here = () => camsOf(), end = Date.now() + WAIT;
    while (Date.now() < end && keys.some((k) => !R.got.has(k) && here().includes(k.slice(0, k.lastIndexOf(':'))))) await wait(120);
    const cells = keys.map((k) => R.got.get(k) || R.mine.get(k) || null).filter((x, i, l) => x || l.some(Boolean));
    over.hidden = true; run = null;
    if (!cells.some(Boolean)) { toast(L('사진을 찍지 못했어요', "Couldn't take the photo")); return; }
    show(await compose(cells, R.px));
  }
  async function sendShot(R, s, url) {
    const CH = 16000, n = Math.ceil(url.length / CH);
    for (let i = 0; i < n; i++) { call.broadcast({ t: 'pbi', id: R.id, s, i, n, d: url.slice(i * CH, (i + 1) * CH) }); if (i % 8 === 7) await call.drain(); }
  }
  async function onData(uid, m) {
    if (m.t === 'pb') {
      if (run || typeof m.id !== 'string' || !Array.isArray(m.us) || !m.us.length) return;
      const us = m.us.slice(0, 12).map(String), shots = shotsFor(us.length); // 값은 내가 다시 계산
      go({ id: m.id, us, shots, px: m.px > 640 ? 1280 : 640, r: layout(us.length * shots).r });
    } else if (m.t === 'pbi') {
      const R = run; if (!R || m.id !== R.id || !R.us.includes(uid) || !(m.s >= 0 && m.s < R.shots) || !(m.n > 0 && m.n < 200) || !(m.i >= 0 && m.i < m.n)) return;
      const k = `${uid}:${m.s}`, P = R.parts.get(k) || { d: new Array(m.n), c: 0 }; R.parts.set(k, P);
      if (P.d[m.i] == null) { P.d[m.i] = String(m.d); P.c++; }
      if (P.c === m.n) { const url = P.d.join(''); if (/^data:image\/jpeg;base64,/.test(url)) { const im = await load(url); if (im) R.got.set(k, im); } }
    }
  }
  function show(c) {
    c.toBlob((blob) => {
      const url = URL.createObjectURL(blob), name = `ep-chill-${new Date().toLocaleDateString('sv')}.jpg`;
      box.innerHTML = `<div class="pb-res"><img src="${url}" alt=""><div class="pb-acts"><a class="pb-b" download="${name}" href="${url}">${icon('down')}<span>${L('다운로드', 'Download')}</span></a><button class="pb-b" data-b="share">${icon('share')}<span>${L('공유', 'Share')}</span></button><button class="pb-b x" data-b="x" aria-label="${L('닫기', 'Close')}">${icon('close')}</button></div></div>`;
      box.hidden = false;
      const close = () => { box.hidden = true; box.innerHTML = ''; URL.revokeObjectURL(url); };
      box.onclick = async (e) => {
        if (e.target === box || e.target.closest('[data-b=x]')) { close(); return; }
        if (!e.target.closest('[data-b=share]')) return;
        const file = new File([blob], name, { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
        // 공유 창이 없는 PC: 사진을 클립보드에 복사(카톡·디스코드에 붙여넣기)
        try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise((ok) => c.toBlob(ok, 'image/png')) })]); toast(L('사진을 복사했어요. 붙여넣어 보내세요', 'Photo copied. Paste it to send')); } catch { toast(L('공유할 수 없어요. 다운로드해 주세요', "Can't share here. Please download it")); }
      };
    }, 'image/jpeg', c.width > 1400 ? 0.94 : 0.88);
  }
  return { onData };
}
