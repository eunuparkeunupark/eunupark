// 사진·영상 캡처 막기. 웹에는 캡처를 막는 기능이 없어서, 캡처하려는 낌새가 보이면 화면의 사진·영상을 까맣게 덮는다.
//   PC: 캡처 단축키(Win/⌘+Shift, PrintScreen, Ctrl+Shift+S), 다른 창·캡처 도구로 넘어가 창이 초점을 잃을 때, 인쇄
//   모두: 앱을 벗어날 때(앱 전환 화면), 우클릭·끌기·길게 눌러 저장
//   못 막는 것: 휴대폰의 캡처 버튼, 화면 녹화·공유, 다른 기기로 찍기(브라우저가 알려 주지 않는다)
// 까맣게 하는 자리는 styles.css 의 body.no-cap. 새로 사진을 보여 주는 곳을 만들면 SHOTS 와 그 목록에 같이 넣는다.
export const SHOTS = '.card, .e-stage, .e-video, .viewer, .block-media, .bubble-file';
const KEY_MS = 10_000; // 단축키 뒤: 캡처할 곳을 고르는 동안

export function startGuard() {
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches; // 휴대폰은 blur 가 제멋대로라 앱을 벗어난 것만 본다
  let away = false; let timer = 0;
  const paint = () => document.body.classList.toggle('no-cap', away || document.hidden || !!timer);
  const hold = () => { clearTimeout(timer); timer = setTimeout(() => { timer = 0; paint(); }, KEY_MS); paint(); };
  const back = () => { away = false; clearTimeout(timer); timer = 0; paint(); };
  const onKey = (e) => {
    if (e.key === 'PrintScreen') {
      hold();
      // 윈도우는 이미 찍힌 뒤에 알려 주기도 한다: 클립보드에 들어간 그림을 비운다
      if (e.type === 'keyup' && document.querySelector(SHOTS)) navigator.clipboard?.writeText('').catch(() => {});
    } else if (e.type === 'keydown' && e.shiftKey && (e.metaKey || (e.ctrlKey && e.code === 'KeyS'))) hold();
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  if (!touch) window.addEventListener('blur', () => { away = true; paint(); });
  window.addEventListener('focus', () => { away = false; paint(); });
  window.addEventListener('pointerdown', back, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (touch || document.hasFocus())) away = false; paint(); });
  const stop = (e) => { if (e.target.closest?.('img, video, .e-photo') && e.target.closest(SHOTS)) e.preventDefault(); };
  document.addEventListener('contextmenu', stop);
  document.addEventListener('dragstart', stop);
}
