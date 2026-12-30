// 공통 디자인(packages/wae-ui) 화면 요소를 읽는 도우미. 이름은 화면에 나오지 않으므로
// 세션 프로필이 합쳐졌는지는 오른쪽 위 아바타의 이니셜(사진이 없을 때 이름 첫 글자)로 확인한다.
const avatarInitial = (page) => page.evaluate(() => {
  const a = document.querySelector('.w-avatar');
  return a ? a.textContent.trim() : null;
});
// 로그인 게이트가 버튼과 함께 보이는지
const gateShown = (page) => page.evaluate(() => {
  const g = document.querySelector('.w-gate');
  if (!g || g.hidden || getComputedStyle(g).display === 'none') return false;
  const b = g.querySelector('button.w-btn');
  return !!b && !b.hidden && getComputedStyle(b).display !== 'none';
});
const clickGateLogin = (page) => page.locator('.w-gate button.w-btn').first().click();
async function signOut(page) {
  await page.locator('.w-avatar').first().click();
  await page.locator('[data-signout]').first().click();
}
module.exports = { avatarInitial, gateShown, clickGateLogin, signOut };
// SHOT=<폴더> 로 실행하면 주요 화면을 데스크톱(1440)·모바일(390) 너비로 찍는다(디자인 확인용).
async function shot(page, name) {
  const dir = process.env.SHOT; if (!dir) return;
  const fs = require('fs'), path = require('path'); fs.mkdirSync(dir, { recursive: true });
  const vp = page.viewportSize();
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(dir, `${name}.png`) });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(dir, `${name}-m.png`) });
  if (vp) await page.setViewportSize(vp);
}
module.exports.shot = shot;
// EP Studio 편집기(Video·Music·Photo) 공용 막대: 이름 고치기 → 계정 저장, 오른쪽 위 패널 스위치
async function studioBar(page, uis, col) {
  const n0 = await page.evaluate(() => window.__fb.writes.length);
  await page.fill('#pName', '막대 테스트'); await page.press('#pName', 'Enter'); await page.waitForTimeout(1500);
  const r = await page.evaluate((n0) => ({ state: document.querySelector('#saveState').textContent, name: document.querySelector('#pName').value, writes: window.__fb.writes.slice(n0) }), n0);
  const on = (k) => page.getAttribute(`.st-panels [data-ui="${k}"]`, 'aria-pressed');
  const sw = {};
  for (const k of uis) {
    const a = await on(k); await page.click(`.st-panels [data-ui="${k}"]`); const b = await on(k);
    await page.click(`.st-panels [data-ui="${k}"]`); sw[k] = a !== b && (await on(k)) === a;
  }
  return { ...r, sw, ok: r.state === 'Saved' && r.name === '막대 테스트' && r.writes.some((w) => w.startsWith(`set:${col}/u1/projects/`)) && uis.every((k) => sw[k]) };
}
module.exports.studioBar = studioBar;
/* Studio tools on a phone (body.phone): top half and bottom half fill the width between the tool row and the AI pill, the divider between
   them moves, the more menu opens, and a wide window gets the desktop bar back. Leaves the page at 1280x720. */
async function studioPhone(page, top, bottom) {
  const box = (s) => page.locator(s).boundingBox();
  await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(600);
  const bar = await box('#edBar'), a = await box(top), b = await box(bottom), g = await box('.ph-split'), ai = await box('.st-ai-pill');
  const r = { bar: bar.y + bar.height, top: [a.y, a.width, a.height], bottom: [b.y, b.width, b.height], side: await page.evaluate(() => document.documentElement.scrollWidth) };
  await page.mouse.move(195, g.y + 7); await page.mouse.down(); await page.mouse.move(195, g.y - 53, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(200);
  r.moved = Math.round(a.height - (await box(top)).height);
  await page.click('#bMore'); await page.waitForTimeout(150); r.menu = await page.locator('.st-menu button').count(); await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(500);
  r.back = await page.evaluate(() => !document.body.classList.contains('phone') && document.querySelector('.st-panels').offsetWidth > 0);
  r.ok = a.y >= r.bar - 2 && b.y >= a.y + a.height && a.width > 360 && b.width > 360 && b.y + b.height <= ai.y && ai.y - (b.y + b.height) < 15 && ai.y + ai.height > 765 && ai.y + ai.height <= 780 && r.side === 390 && Math.abs(r.moved - 60) < 12 && r.menu > 2 && r.back;
  return r;
}
module.exports.studioPhone = studioPhone;
