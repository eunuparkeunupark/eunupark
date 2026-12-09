const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://whyinvest.eunupark.com:8769';
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[],paths:[]}).cfg=c;return{c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],paths:[]});
    const subs=[]; const saved=(()=>{try{return JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch{return null}})(); const auth={currentUser:saved, authStateReady: async()=>{}};
    const persist=()=>{try{auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch{}};
    const fire=()=>subs.forEach(f=>f(auth.currentUser));
    export const getAuth=()=>auth;
    export const onAuthStateChanged=(a,cb)=>{subs.push(cb);Promise.resolve().then(()=>cb(auth.currentUser));return()=>{}};
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser={uid:'u1',displayName:null,email:null,photoURL:null};persist();fire();return{}};
    export const signOut=async()=>{st().calls.push('signOut');auth.currentUser=null;persist();fire()};
    export class GoogleAuthProvider{}
    export const signInWithPopup=async()=>{st().calls.push('popup');return null};
    export const signInWithRedirect=async()=>{st().calls.push('redirect')};
    export const getRedirectResult=async()=>null;`,
  'firebase-firestore.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],paths:[]});
    export const getFirestore=()=>({});
    export const doc=(db,...p)=>({path:p.join('/')});
    export const getDoc=async(r)=>{st().paths.push('get:'+r.path);return{exists:()=>true,data:()=>({favs:['AAPL','TSLA']})}};
    export const setDoc=async(r,d)=>{st().paths.push('set:'+r.path)};
    export const serverTimestamp=()=>0;`,
};
async function setup(ctx, { session, authDown }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'whyinvest.eunupark.com' || u.hostname === '127.0.0.1') return u.pathname.startsWith('/api/') ? r.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: '{}' }) : r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort(); // 정적 파일은 뜨고 API 만 실패하는 장애
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' };
const text = p => p.evaluate(() => document.body.innerText);
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const named = p => avatarInitial(p).then(t => t === '박');
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whyinvest.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    const fb = await page.evaluate(() => window.__fb); const t = await text(page);
    await require('./ui.cjs').shot(page, 'invest');
    const nm = await named(page);
    rec('I1 세션 있음 → 커스텀 토큰 로그인, 아바타에 세션 이름(이니셜), 즐겨찾기를 invest_users/{uid} 에서 읽음',
      fb.calls.includes('customToken:CT') && nm && !(await gateShown(page)) && fb.paths.includes('get:invest_users/u1') && !fb.paths.some(p => /(^|:)users\//.test(p)) && fb.cfg.projectId === 'whyhot-60910' && !errors.length,
      { calls: fb.calls, paths: fb.paths, cfg: fb.cfg && fb.cfg.projectId, nm, errors });
    await signOut(page); await page.waitForTimeout(1200);
    const fb2 = await page.evaluate(() => window.__fb);
    rec('I2 로그아웃 → POST /api/logout + Firebase signOut, 로그인 화면', fb2.calls.includes('signOut') && await gateShown(page), { calls: fb2.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    const gated = await gateShown(page);
    await clickGateLogin(page); await nav;
    rec('I3 세션 없음 → 로그인 화면(게이트), 버튼이 auth 로그인으로 이동(팝업 아님)', gated && page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { url: page.url(), errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    rec('I4 다른 곳에서 로그아웃 → 새로고침하면 로그인 화면', await gateShown(s.page) && !(await named(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(4500);
    rec('I5 인증 서버 장애 → 저장된 로그인 유지(저장한 프로필로 아바타 이니셜)', await named(s.page) && !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8769/'); await page.waitForTimeout(2500);
    const fb = await page.evaluate(() => window.__fb);
    rec('I6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 기존 팝업 로그인', reqs.length === 0 && !fb.calls.includes('customToken:CT'), { reqs, calls: fb.calls });
    await clickGateLogin(page); await page.waitForTimeout(500);
    const fb2 = await page.evaluate(() => window.__fb);
    rec('I6b 팝업 로그인 호출', fb2.calls.includes('popup'), { calls: fb2.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { ...U, user: { ...U.user, prefs: { lang: 'en' } } } } });
    await page.addInitScript(() => { try { localStorage.setItem('wi.lang', 'ko'); } catch {} });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    const r = await page.evaluate(() => ({ lang: document.documentElement.lang, cookie: document.cookie }));
    await page.locator('.w-avatar').first().click();
    const items = await page.$$eval('.w-menu [role=menuitem]', (els) => els.map((e) => e.textContent.trim()));
    rec('I7 공통 언어 설정(계정 en)이 앱에 저장된 언어(ko)보다 먼저 → 앱이 영어, 공통 메뉴도 영어', r.lang === 'en' && /wae_lang=en/.test(r.cookie) && items.join() === 'Settings,Sign out' && !errors.length, { r, items, errors }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
