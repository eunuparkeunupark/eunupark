// auth.eunupark.com/login: 처음 가입하는 사람은 약관·개인정보·나이에 동의해야 로그인된다
const { chromium } = require('playwright');
const path = require('path');
const base = 'http://127.0.0.1:8787/';
async function setup(browser, { consent, age = 0, prof = null, session = null, locale = 'ko-KR' }) {
  const ctx = await browser.newContext({ locale, viewport: { width: 390, height: 760 } }); const page = await ctx.newPage(), errors = [], posts = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => (process.env.SHOT ? r.continue() : r.abort()));
  await page.route('https://www.gstatic.com/firebasejs/**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' },
    body: `window.__c=[];const user={metadata:{creationTime:new Date(Date.now()-${age}).toUTCString()},getIdToken:async()=>'T',delete:async()=>{window.__c.push('delete')}};
      export const initializeApp=()=>({}),getAuth=()=>({}),signInWithPopup=async()=>({user}),signInWithRedirect=async()=>{},getRedirectResult=async()=>null,signOut=async()=>{window.__c.push('signOut')};export class GoogleAuthProvider{}` }));
  await page.route(base + 'api/**', (r) => {
    const p = new URL(r.request().url()).pathname, J = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) });
    if (p === '/api/session') return J(session || { user: null });
    if (p === '/api/prefs') { const q = new URL(r.request().url()).searchParams;
      if (q.has('profile')) return J({ profile: prof });
      if (q.has('id')) { const id = q.get('id'), error = id === 'taken' ? 'id_taken' : id === 'admin' ? 'id_reserved' : null; return J({ id, ok: !error, ...(error && { error }) }); }
      const b = JSON.parse(r.request().postData()); posts.push(b); if (b.profile.id === 'late') return J({ error: 'id_taken' }, 409);
      return J({ ok: true, profile: { id: b.profile.id, name: b.profile.name, picture: null } }); }
    if (p === '/api/logout') { posts.push('logout'); session = null; return J({ ok: true }); }
    if (p === '/api/config') return J({ projectId: 'x' });
    const b = JSON.parse(r.request().postData()); posts.push(b);
    return consent || b.agree === 'V9' ? J({ redirect: base + 'favicon.svg', ...(prof && { setup: true }) }) : J({ error: 'consent_required', version: 'V9' }, 409);
  });
  await page.goto(base + 'login.html?return=x'); if (!session) await page.locator('#signin:not([disabled])').click();
  return { ctx, page, errors, posts };
}
(async () => {
  const browser = await chromium.launch(); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const { ctx, page, errors, posts } = await setup(browser, { consent: false });
    await page.locator('#agree').waitFor(); if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'auth-agree.png') });
    const links = await page.$$eval('#agree a', (a) => a.map((x) => x.href)); await page.click('#agree [type=submit]'); await page.waitForTimeout(200); const held = posts.length === 1;
    await page.check('#agAll'); await page.click('#agree [type=submit]'); await page.waitForURL(/favicon/);
    rec('A1 처음 가입 → 동의 창(약관·개인정보 링크, 14세), 다 체크해야 넘어가고 동의한 판을 담아 다시 보냄', held && links.join() === 'https://eunupark.com/terms,https://eunupark.com/privacy' && posts.length === 2 && posts[1].agree === 'V9' && !errors.length, { held, links, posts, errors }); await ctx.close(); }
  for (const [age, want] of [[0, 'delete,signOut'], [864e5, 'signOut']]) { const { ctx, page, posts } = await setup(browser, { consent: false, age });
    await page.click('#agNo'); await page.waitForTimeout(300); const c = await page.evaluate(() => window.__c.join());
    rec(`A2 동의하지 않으면 로그인 안 됨${age ? ', 예전부터 있던 계정은 그대로' : ', 방금 생긴 계정은 지움'}`, c === want && posts.length === 1 && await page.isVisible('#signin') && await page.isEnabled('#signin'), { c, posts }); await ctx.close(); }
  { const { ctx, page, posts } = await setup(browser, { consent: true }); await page.waitForURL(/favicon/); rec('A3 이미 동의한 사람은 묻지 않고 바로', posts.length === 1); await ctx.close(); }
  const NEW = { set: false, id: '', name: '김은우', picture: null, nextIdAt: null };
  { const { ctx, page, errors, posts } = await setup(browser, { consent: true, prof: NEW });
    const note = () => page.textContent('#setup label .epf-note'), shot = async (n) => { if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, `auth-${n}.png`) }); };
    await page.locator('#setup form').waitFor(); await shot('profile'); const start = [await page.inputValue('[name=name]'), await page.inputValue('[name=id]')].join();
    await page.click('#setup [type=submit]'); const none = [await note(), page.url().includes('login')];
    await page.fill('[name=id]', 'Taken'); await page.locator('.epf-note', { hasText: '이미 다른 사람이' }).waitFor(); const low = await page.inputValue('[name=id]'); await shot('profile-taken');
    await page.fill('[name=id]', '한글아이디'); const bad = await page.locator('.epf-note', { hasText: '영문 소문자, 숫자, _ . 로' }).waitFor().then(() => true);
    await page.setInputFiles('#setup input[type=file]', path.join(__dirname, '../../apps/auth/public/apple-touch-icon.png')); await page.locator('.epf-face img').waitFor();
    await page.fill('[name=id]', 'late'); await page.click('#setup [type=submit]'); await page.locator('.epf-note', { hasText: '이미 다른 사람이' }).waitFor(); const held = page.url().includes('login');
    await page.fill('[name=id]', 'eunu.k'); await page.locator('.epf-note.good').waitFor(); await shot('profile-ok');
    await page.click('#setup [type=submit]'); await page.waitForURL(/favicon/); const p = posts.at(-1).profile;
    rec('A4 가입하면 프로필 화면: 구글 이름만 채워져 있고 아이디를 정해야만 넘어감, 겹치는 아이디·한글은 안 됨, 사진은 256px JPEG 로', start === '김은우,' && none[0] === '아이디를 정해 주세요.' && none[1] && low === 'taken' && bad && held && p.id === 'eunu.k' && p.name === '김은우' && /^data:image\/jpeg;base64,/.test(p.picture) && !errors.length, { start, none, low, bad, held, id: p.id, errors }); await ctx.close(); }
  { const { ctx, page, errors, posts } = await setup(browser, { locale: 'en-US', prof: { ...NEW, id: 'old_auto', name: 'Kim' }, session: { user: { uid: 'u1', setup: true }, redirect: base + 'favicon.svg' } });
    await page.locator('.epf-note.good').waitFor(); const h = await page.textContent('#setup h2'), btn = await page.isVisible('#signin'); if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'auth-profile-en.png') });
    await page.click('#setup [type=submit]'); await page.waitForURL(/favicon/); const p = posts.at(-1).profile;
    rec('A5 전에 가입한 사람(로그인된 채로 옴): 쓰던 아이디가 채워진 프로필 화면(영어), 저장하면 온 곳으로', h === 'Set up your profile' && !btn && p.id === 'old_auto' && !('picture' in p) && !errors.length, { h, btn, p, errors }); await ctx.close(); }
  { const { ctx, page, posts } = await setup(browser, { prof: NEW, session: { user: { uid: 'u1', setup: true }, redirect: base + 'favicon.svg' } });
    await page.click('text=다른 계정으로 로그인'); await page.locator('#signin:not([disabled])').waitFor(); rec('A6 프로필 화면에서 다른 계정으로 → 로그아웃하고 로그인 화면', posts.join() === 'logout' && !(await page.isVisible('#setup'))); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
