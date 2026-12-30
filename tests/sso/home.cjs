// eunupark.com/settings: 언어 설정(계정 + wae_lang 쿠키), 다크 모드는 Coming soon!
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const PROFILE = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/profile.js'), 'utf8');
const PROF = { set: true, id: 'kim', name: 'Kim', picture: null, nextIdAt: Date.now() + 864e5 };
const base = 'http://127.0.0.1:8780/';
const USER = { uid: 'u1', name: 'Kim', email: 'k@x.com', picture: null, admin: false };

async function setup(browser, { session, cookie }) {
  const ctx = await browser.newContext();
  if (cookie) await ctx.addCookies([{ name: 'wae_lang', value: cookie, url: base }]);
  const page = await ctx.newPage();
  const errors = [], posts = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://auth.eunupark.com/**', async (r) => {
    const u = new URL(r.request().url());
    const cors = { 'access-control-allow-origin': base.slice(0, -1), 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
    const J = (b) => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
    if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
    if (u.pathname === '/profile.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: PROFILE });
    if (u.pathname === '/login') return r.fulfill({ status: 200, contentType: 'text/html', body: 'login' });
    if (u.pathname === '/api/prefs' && r.request().method() === 'GET') return J(u.searchParams.has('id') ? { ok: true } : { profile: PROF });
    if (u.pathname === '/api/session') return J(session);
    if (u.pathname === '/api/logout') { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Content-Type' } }); posts.push(JSON.parse(r.request().postData() || '{}')); return J({ ok: true, deleted: true }); }
    if (u.pathname === '/api/prefs') { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Content-Type' } }); const b = JSON.parse(r.request().postData() || '{}'); posts.push(b); return J({ ok: true, ...(b.profile && { profile: { id: PROF.id, name: b.profile.name, picture: null } }) }); }
    return r.abort();
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  return { ctx, page, errors, posts };
}
const read = (page) => page.evaluate(() => ({
  h1: document.querySelector('main h1')?.textContent,
  pressed: [...document.querySelectorAll('[data-lang][aria-pressed="true"]')].map((b) => b.dataset.lang),
  soon: document.querySelector('.soon')?.textContent,
  cookie: document.cookie,
  lang: document.documentElement.lang,
}));
async function menu(page) {
  await page.locator('.w-avatar').first().click();
  const items = await page.$$eval('.w-menu [role=menuitem]', (els) => els.map((e) => e.textContent.trim()));
  await page.keyboard.press('Escape');
  return items;
}

(async () => {
  const browser = await chromium.launch(); const out = [];
  const rec = (n, ok, d) => out.push([n, ok, d]);

  { const { ctx, page, errors, posts } = await setup(browser, { session: { user: { ...USER, prefs: { lang: 'en' } }, customToken: 'CT' } });
    await page.goto(base + 'settings.html'); await page.waitForTimeout(1200);
    const r = await read(page); const items = await menu(page);
    rec('P1 계정 값 en → 쿠키 en, 영어 화면, 메뉴 Settings·Sign out, 다크 모드는 Coming soon!',
      r.h1 === 'Settings' && r.pressed.join() === 'en' && /wae_lang=en/.test(r.cookie) && r.soon === 'Coming soon!' && items.join() === 'Settings,Sign out' && !posts.length && !errors.length, { r, items, posts, errors });
    await page.locator('[data-lang="ko"]').click(); await page.waitForTimeout(600);
    const k = await read(page); const items2 = await menu(page);
    rec('P2 한국어 누르면 → 바로 한국어 화면·메뉴, 쿠키 ko, /api/prefs 에 {lang:ko} 저장',
      k.h1 === '설정' && k.pressed.join() === 'ko' && /wae_lang=ko/.test(k.cookie) && k.lang === 'ko' && items2.join() === '설정,로그아웃' && posts.length === 1 && posts[0].lang === 'ko' && !errors.length, { k, items2, posts, errors });
    await ctx.close(); }

  { const { ctx, page, errors, posts } = await setup(browser, { session: { user: { ...USER, prefs: { lang: 'ko' } }, customToken: 'CT' }, cookie: 'en' });
    await page.goto(base + 'settings.html'); await page.waitForTimeout(1200);
    const r = await read(page);
    rec('P3 쿠키(en)와 계정(ko)이 다르면 계정 값이 이긴다', r.h1 === '설정' && /wae_lang=ko/.test(r.cookie) && !posts.length && !errors.length, { r, posts, errors });
    await ctx.close(); }

  { const { ctx, page, errors, posts } = await setup(browser, { session: { user: { ...USER, prefs: {} }, customToken: 'CT' }, cookie: 'en' });
    await page.goto(base + 'settings.html'); await page.waitForTimeout(1200);
    const r = await read(page);
    rec('P4 계정에 아직 없고 쿠키에만 있으면 그 값을 계정에 한 번 올린다', r.h1 === 'Settings' && posts.length === 1 && posts[0].lang === 'en' && !errors.length, { r, posts, errors });
    await ctx.close(); }

  { const { ctx, page, errors, posts } = await setup(browser, { session: { user: { ...USER, prefs: { lang: 'ko' } }, customToken: 'CT' }, cookie: 'ko' });
    await page.goto(base + 'settings.html#delete'); await page.locator('#delWord').waitFor();
    const off = await page.locator('#delOk').isDisabled(); await page.fill('#delWord', '삭'); const still = await page.locator('#delOk').isDisabled();
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/home-delete.png' });
    await page.fill('#delWord', '삭제'); await page.click('#delOk'); await page.locator('#delForm', { hasText: '계정을 지웠어요' }).waitFor({ timeout: 5000 }).catch(() => {});
    rec('P6 계정 삭제: 확인 글자를 다 쳐야 눌리고, 누르면 {delete, confirm} 을 보내고 지웠다고 알림', off && still && posts.length === 1 && posts[0].delete === true && posts[0].confirm === 'DELETE' && /계정을 지웠어요/.test(await page.textContent('#delForm')) && !errors.length, { off, still, posts, errors });
    await ctx.close(); }
  { const { ctx, page, errors, posts } = await setup(browser, { session: { user: { ...USER, handle: 'kim', prefs: { lang: 'ko' } }, customToken: 'CT' }, cookie: 'ko' });
    await page.setViewportSize({ width: 390, height: 800 }); await page.goto(base + 'settings.html'); await page.locator('#profile form').waitFor(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/home-profile.png' });
    const lock = [await page.isDisabled('[name=id]'), await page.textContent('#profile label .epf-note')]; await page.fill('[name=name]', '박은우'); await page.click('#profile [type=submit]'); await page.locator('.epf-note', { hasText: '저장했어요' }).waitFor();
    const av = await page.textContent('.w-avatar'); await page.click('[data-lang=en]'); await page.locator('#profile h2', { hasText: 'Profile' }).waitFor();
    rec('P8 설정의 프로필: 이름을 바꾸면 아바타까지 바로, 아이디는 바꾼 지 14일 안이면 잠김, 언어를 바꾸면 같이 바뀜', lock[0] && /부터 다시 바꿀 수 있어요/.test(lock[1]) && av === '박' && posts[0].profile.name === '박은우' && !('id' in posts[0].profile) && !errors.length, { lock, av, posts, errors }); await ctx.close(); }
  { const { ctx, page } = await setup(browser, { session: { user: { ...USER, setup: true, prefs: {} }, customToken: 'CT' }, cookie: 'ko' });
    await page.goto(base); await page.waitForURL(/auth\.eunupark\.com\/login/); rec('P9 아이디를 아직 안 정한 사람이 서비스를 열면 프로필 화면으로, 돌아올 주소를 담아서', new URL(page.url()).searchParams.get('return') === base, page.url()); await ctx.close(); }
  { const { ctx, page, errors } = await setup(browser, { session: { user: null }, cookie: 'ko' }); const r = [];
    for (const f of ['privacy', 'terms', 'delete-account', 'child-safety']) for (const w of [1200, 375]) {
      await page.setViewportSize({ width: w, height: 800 }); await page.goto(base + f + '.html'); const ko = await page.locator('article:visible h1').textContent();
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/home-${f}-${w}.png`, fullPage: true });
      await page.click('[data-lang=en]'); const en = await page.locator('article:visible h1').textContent();
      r.push([/[가-힣]/.test(ko), /^[A-Z][A-Za-z ]+$/.test(en), await page.locator('article:visible').count() === 1, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)].every(Boolean));
    }
    rec('P7 개인정보 처리방침·약관·계정 삭제·아동 안전 안내: 로그인 없이 열리고 한국어/영어 전환, 휴대폰에서 옆으로 안 넘침', r.every(Boolean) && !errors.length, { r, errors }); await ctx.close(); }

  // 전체화면 버튼(공통 wae-fullscreen.js): 로그인 전에는 로그인 버튼, 로그인 후에는 아바타 바로 왼쪽
  for (const [who, session, anchor] of [['로그인 전', { user: null }, '#authBtn'], ['로그인 후', { user: USER, customToken: 'CT' }, '.w-avatar']]) {
    const { ctx, page, errors } = await setup(browser, { session, cookie: 'ko' });
    await page.goto(base); await page.locator(anchor).waitFor();
    const state = () => page.evaluate((a) => { const f = document.querySelectorAll('.w-fs'), r = f[0]?.getBoundingClientRect(), b = document.querySelector(a).getBoundingClientRect(); return { n: f.length, gap: Math.round(b.left - r?.right), on: !!document.fullscreenElement, label: f[0]?.title }; }, anchor);
    const a = await state(); await page.locator('.w-fs').click(); await page.waitForTimeout(400);
    const b = await state(); await page.locator('.w-fs').click(); await page.waitForTimeout(400);
    const c = await state();
    rec(`P5 전체화면 버튼 ${who}: 왼쪽에 하나, 누르면 켜지고 다시 누르면 꺼짐`, a.n === 1 && a.gap === 8 && !a.on && a.label === '전체화면' && b.on && b.label === '전체화면 끝내기' && !c.on && c.label === '전체화면' && !errors.length, { a, b, c, errors });
    await ctx.close(); }

  for (const [n, ok, d] of out) console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ' ' + JSON.stringify(d)}`);
  await browser.close();
})();
