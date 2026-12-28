// auth.eunupark.com/login: 처음 가입하는 사람은 약관·개인정보·나이에 동의해야 로그인된다
const { chromium } = require('playwright');
const path = require('path');
const base = 'http://127.0.0.1:8787/';
async function setup(browser, { consent, age = 0 }) {
  const ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 760 } }); const page = await ctx.newPage(), errors = [], posts = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => (process.env.SHOT ? r.continue() : r.abort()));
  await page.route('https://www.gstatic.com/firebasejs/**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' },
    body: `window.__c=[];const user={metadata:{creationTime:new Date(Date.now()-${age}).toUTCString()},getIdToken:async()=>'T',delete:async()=>{window.__c.push('delete')}};
      export const initializeApp=()=>({}),getAuth=()=>({}),signInWithPopup=async()=>({user}),signInWithRedirect=async()=>{},getRedirectResult=async()=>null,signOut=async()=>{window.__c.push('signOut')};export class GoogleAuthProvider{}` }));
  await page.route(base + 'api/**', (r) => {
    const p = new URL(r.request().url()).pathname, J = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) });
    if (p === '/api/session') return J({ user: null });
    if (p === '/api/config') return J({ projectId: 'x' });
    const b = JSON.parse(r.request().postData()); posts.push(b);
    return consent || b.agree === 'V9' ? J({ redirect: base + 'favicon.svg' }) : J({ error: 'consent_required', version: 'V9' }, 409);
  });
  await page.goto(base + 'login.html?return=x'); await page.locator('#signin:not([disabled])').click();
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
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
