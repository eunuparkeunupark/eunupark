const { chromium } = require('playwright');
const { gateShown } = require('./ui.cjs');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://whygames.eunupark.com:8772';
const FAKE = {
  'firebase-app-compat.js': `window.__fb={calls:[],paths:[]};window.firebase={initializeApp:function(c){window.__fb.cfg=c},auth:null,firestore:null};`,
  'firebase-auth-compat.js': `(function(){
    var subs=[];var saved=null;try{saved=JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch(e){}
    var auth={currentUser:saved,authStateReady:function(){return Promise.resolve()}};
    function persist(){try{auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch(e){}}
    function fire(){subs.forEach(function(f){f(auth.currentUser)})}
    auth.onAuthStateChanged=function(cb){subs.push(cb);Promise.resolve().then(function(){cb(auth.currentUser)});return function(){}};
    auth.signInWithCustomToken=function(t){window.__fb.calls.push('customToken:'+t);auth.currentUser={uid:'u1',displayName:null,email:null,photoURL:null};persist();fire();return Promise.resolve({})};
    auth.signOut=function(){window.__fb.calls.push('signOut');auth.currentUser=null;persist();fire();return Promise.resolve()};
    auth.signInWithPopup=function(){window.__fb.calls.push('popup');return Promise.reject(new Error('popup'))};
    firebase.auth=function(){return auth};firebase.auth.GoogleAuthProvider=function(){};})();`,
  'firebase-firestore-compat.js': `(function(){
    function ref(col,id){var p=col+'/'+id;return{path:p,get:function(){window.__fb.paths.push('get:'+p);return Promise.resolve({exists:false,data:function(){return null}})},
      set:function(){window.__fb.paths.push('set:'+p);return Promise.resolve()},update:function(){window.__fb.paths.push('update:'+p);return Promise.resolve()},
      delete:function(){window.__fb.paths.push('delete:'+p);return Promise.resolve()},
      onSnapshot:function(cb){window.__fb.paths.push('snap:'+p);Promise.resolve().then(function(){cb({exists:false,data:function(){return null}})});return function(){}}}}
    var db={collection:function(n){return{doc:function(id){return ref(n,id)}}}};
    firebase.firestore=function(){return db};
    firebase.firestore.FieldValue={serverTimestamp:function(){return 0},arrayUnion:function(x){return x},arrayRemove:function(x){return x},delete:function(){return 0}};})();`,
};
async function setup(ctx, { session, authDown }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['whygames.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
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
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: 'https://x/p.png' }, customToken: 'CT' };
const user = p => p.evaluate(() => window.WhyAuth && window.WhyAuth.user);
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whygames.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000); await require('./ui.cjs').shot(page, 'games'); const u = await user(page); const fb = await page.evaluate(() => window.__fb);
    rec('G1 세션 있음 → 토큰 로그인, WhyAuth.user 에 세션 프로필(이름/이메일/사진) 반영',
      fb.calls.includes('customToken:CT') && u && u.uid === 'u1' && u.name === '박은우' && u.email === 'me@x.com' && u.picture === 'https://x/p.png' && fb.cfg.projectId === 'whyhot-60910' && !errors.length, { u, calls: fb.calls, cfg: fb.cfg && fb.cfg.projectId, errors });
    const paths = fb.paths.join(' ');
    rec('G1b 프로필은 games_users/{uid} 를 구독(users/ 아님)', /snap:games_users\/u1/.test(paths) && !/(^| )(snap|get|set|update):users\//.test(paths), { paths: fb.paths });
    await page.evaluate(() => { window.WhyProfile.saveCharacter({ skin: 1 }); }); await page.waitForTimeout(300);
    const fb2 = await page.evaluate(() => window.__fb.paths);
    rec('G1c 캐릭터 저장은 games_users/{uid} 에 기록', fb2.includes('set:games_users/u1'), { paths: fb2 });
    await page.evaluate(() => window.WhyParty.create().catch(() => {})); await page.waitForTimeout(300);
    const fb3 = await page.evaluate(() => window.__fb.paths.join(' '));
    rec('G1d 파티는 games_parties/{코드} 를 사용(parties/ 아님)', /(get|set):games_parties\//.test(fb3) && !/(get|set|snap):parties\//.test(fb3), { fb3 }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    const gated = await gateShown(page), cards = await page.locator('.card, [data-id]').count(), btn = await page.locator('#me [data-signin]').isVisible();
    await page.locator('#me [data-signin]').click(); await nav;
    rec('G2 세션 없음 → 게이트 없이 허브가 열리고(Games 는 로그인 불필요), 오른쪽 위 Sign in 이 auth 로그인으로 이동(return 포함, 팝업 아님)', !gated && btn && page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { gated, btn, cards, url: page.url(), errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    rec('G3 다른 곳에서 로그아웃 → 새로고침하면 로그아웃', (await user(s.page)) === null, { u: await user(s.page) }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500); const u = await user(s.page);
    rec('G4 인증 서버 장애 → 저장된 로그인과 이름 유지', u && u.uid === 'u1' && u.name === '박은우', { u }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8772/'); await page.waitForTimeout(2500); const fb = await page.evaluate(() => window.__fb);
    await page.evaluate(() => { window.WhyAuth.signIn().catch(() => {}); }); await page.waitForTimeout(500); const fb2 = await page.evaluate(() => window.__fb.calls);
    rec('G5 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 팝업 로그인', reqs.length === 0 && fb2.includes('popup'), { reqs, calls: fb2 }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await page.evaluate(() => window.WhyAuth.signOut()); await page.waitForTimeout(800); const u = await user(page); const calls = await page.evaluate(() => window.__fb.calls);
    rec('G6 로그아웃 → POST /api/logout + Firebase signOut, user=null', reqs.includes('POST /api/logout') && calls.includes('signOut') && u === null, { reqs, calls, u }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
