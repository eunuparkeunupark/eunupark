// 작은 창(PiP)과 휴대폰·브라우저의 통화 표시. 다른 앱을 보는 동안에도 친구 얼굴이 떠 있게 한다.
//  · 버튼(#bPip)을 누르면 지금 말하는 친구가 작은 창에 뜨고, 말하는 사람이 바뀌면 따라 바뀐다. 캠을 끈 친구는 이름 첫 글자.
//  · PC 크롬은 다른 탭으로 가면 저절로 뜬다(enterpictureinpicture). 휴대폰 크롬은 저절로 띄우는 것이 막혀 있어 버튼으로만.
//  · 소리는 작은 창과 상관없이 이어진다(안드로이드 크롬은 마이크를 쓰는 동안 앱을 살려 둔다). 캠은 앱을 나가면 크롬이 멈춘다.
import { offscreen, pinned } from './call.js';
import { icon, initial } from './util.js';
import { L } from './i18n.js';

export function initFloat({ call, me, btn, others, streamOf, nameOf, speaking, toast, joined, onHang, onCam }) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true; v.className = 'pip-v';
  const can = !!(document.pictureInPictureEnabled && v.requestPictureInPicture);
  const cv = document.createElement('canvas'); cv.width = cv.height = 360; let card = null, cardOf = '', cur = '', since = 0, timer = 0;
  btn.innerHTML = icon('pip'); btn.hidden = !can;

  function cardStream(u) { // 캠을 끈 사람
    card ||= cv.captureStream(2);
    const g = cv.getContext('2d'), nm = nameOf(u); cardOf = u;
    g.fillStyle = '#16181d'; g.fillRect(0, 0, 360, 360); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 130px Inter, sans-serif'; g.fillText(initial(nm), 180, 165); g.font = '600 30px Inter, sans-serif'; g.fillText(nm.slice(0, 16), 180, 290);
    return card;
  }
  function pick() {
    const list = others(); if (!list.length) return me.uid;
    const talk = list.find((u) => speaking().has(u));
    if (talk && talk !== cur && Date.now() - since > 1500) return talk;
    return list.includes(cur) ? cur : talk || list.find((u) => streamOf(u)) || list[0];
  }
  function show() {
    const u = pick(); if (u !== cur) { cur = u; since = Date.now(); }
    const s = streamOf(u);
    if (s) { cardOf = ''; if (v.srcObject !== s) { v.srcObject = s; v.play().catch(() => {}); } }
    else { cardStream(u); if (v.srcObject !== card) { v.srcObject = card; v.play().catch(() => {}); } }
  }
  const isOpen = () => document.pictureInPictureElement === v;
  function done() { clearInterval(timer); timer = 0; pinned.delete(v); offscreen.delete(v); v.srcObject = null; v.remove(); cur = ''; btn.classList.remove('on'); }
  async function open() {
    if (!can || !joined() || isOpen()) return;
    document.body.append(v); pinned.add(v); offscreen.add(v); show();
    try {
      if (!v.videoWidth) await new Promise((ok, no) => { v.onloadedmetadata = ok; setTimeout(() => no(new Error('no video')), 3000); });
      await v.requestPictureInPicture(); btn.classList.add('on'); clearInterval(timer); timer = setInterval(show, 1000);
    } catch (e) { done(); throw e; }
  }
  const close = () => (isOpen() ? document.exitPictureInPicture().catch(() => {}) : null);
  v.addEventListener('leavepictureinpicture', done);
  btn.onclick = () => (isOpen() ? close() : open().catch((e) => { console.warn('chill: pip', e); toast(L('작은 창을 띄우지 못했어요', "Couldn't open the small window")); }));

  // 브라우저의 통화 버튼(작은 창·잠금 화면)과 잇기. 없는 기능은 조용히 넘어간다
  const ms = navigator.mediaSession, act = (k, f) => { try { ms.setActionHandler(k, f); } catch {} };
  let on = false;
  function paint(room) {
    if (!ms || joined() !== on) {
      on = joined();
      if (!on) close();
      if (ms) { act('togglemicrophone', on ? () => call.toggleMic() : null); act('togglecamera', on ? onCam : null); act('hangup', on ? onHang : null); act('enterpictureinpicture', on && can ? () => open().catch(() => {}) : null); }
    }
    if (!ms || !on) return;
    try { const t = room || L('통화 중', 'In a call'); if (ms.metadata?.title !== t) ms.metadata = new MediaMetadata({ title: t, artist: 'EP Chill', artwork: [{ src: new URL('icons/icon-192.png', document.baseURI).href, sizes: '192x192', type: 'image/png' }] }); } catch {}
    try { ms.setMicrophoneActive?.(call.S.mic && !call.S.noMic)?.catch?.(() => {}); ms.setCameraActive?.(call.S.cam)?.catch?.(() => {}); } catch {}
  }
  return { open, close, paint, get cur() { return isOpen() ? cur : ''; }, v };
}
