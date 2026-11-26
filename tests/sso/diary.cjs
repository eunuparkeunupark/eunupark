// WhyDiary SSO + 공통 셸(로그인 게이트, 오른쪽 위 프로필, + 버튼) 브라우저 테스트
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, signOut } = require('./ui.cjs');
const base = 'http://whydiary.eunupark.com:8773';
// WhyDiary 는 로그인 전에도 피드를 보여 준다(게이트 대신 오른쪽 위 Sign in 버튼). 더 읽기·좋아요·댓글·쓰기에서 로그인 창.
const loggedOutView = async (page) => !(await gateShown(page)) && (await page.locator('#account button', { hasText: 'Sign in' }).count()) === 1 && (await page.locator('.w-avatar').count()) === 0;
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[],writes:[],reads:[]}).cfg=c;return{c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const subs=[]; const saved=(()=>{try{return JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch{return null}})();
    const auth={currentUser:saved, authStateReady: async()=>{}};
    const persist=()=>{try{auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch{}};
    const fire=()=>subs.forEach(f=>f(auth.currentUser));
    export const getAuth=()=>auth; export const connectAuthEmulator=()=>{};
    export const onAuthStateChanged=(a,cb)=>{subs.push(cb);Promise.resolve().then(()=>cb(auth.currentUser));return()=>{}};
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser={uid:'u1',displayName:null,email:null,photoURL:null};persist();fire();return{}};
    export const signOut=async()=>{st().calls.push('signOut');auth.currentUser=null;persist();fire()};
    export class GoogleAuthProvider{ static credential(){return{}} }
    export const signInWithPopup=async()=>{st().calls.push('popup');throw Object.assign(new Error('popup'),{code:'auth/popup-closed-by-user'})};
    export const signInWithCredential=async()=>({});`,
  'firebase-firestore.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const mem=(()=>{try{return JSON.parse(localStorage.getItem('__fakedb')||'{}')}catch{return{}}})();
    const save=()=>{try{localStorage.setItem('__fakedb',JSON.stringify(mem))}catch{}};
    const db={}; export const getFirestore=()=>db; export const connectFirestoreEmulator=()=>{};
    export const doc=(d,...p)=>({path:p.join('/'),id:p[p.length-1]});
    export const collection=(d,...p)=>({path:p.join('/')});
    export const getDoc=async(r)=>{st().reads.push(r.path);const v=mem[r.path];return{exists:()=>!!v,data:()=>v||{},id:r.id}};
    export const getDocs=async(q)=>{st().reads.push('list:'+(q.path||''));return{docs:[],forEach(){},empty:true,size:0}};
    export const query=(c)=>c; export const where=()=>({}); export const orderBy=()=>({}); export const limit=()=>({});
    export const writeBatch=()=>{const ops=[];return{set:(r,d)=>ops.push(['set',r,d]),update:(r,d)=>ops.push(['update',r,d]),delete:(r)=>ops.push(['delete',r]),commit:async()=>{ops.forEach(([k,r,d])=>{st().writes.push(k+':'+r.path);if(k==='set')mem[r.path]={...d};if(k==='update')mem[r.path]={...(mem[r.path]||{}),...d};if(k==='delete')delete mem[r.path]});save()}}};
    export const increment=(n)=>n; export const serverTimestamp=()=>0;`,
};
async function setup(ctx, { session, authDown }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['whydiary.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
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
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whydiary.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/#/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'diary');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const bellBeforeAvatar = await page.evaluate(() => { const r = document.querySelector('.w-header-right'); const b = r && r.querySelector('#bell'), a = r && r.querySelector('.w-avatar'); return !!(b && a && (b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING)); });
    const fab = await page.evaluate(() => { const f = document.querySelector('.w-fab'); if (!f) return null; const s = getComputedStyle(f); return s.position === 'fixed' && s.right === '24px' && s.bottom === '24px'; });
    rec('D1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, diary_* 컬렉션',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && fb.writes.some(w => /diary_users\/u1/.test(w)) && !fb.writes.some(w => /:(users|posts)\//.test(w)) && !errors.length, { calls: fb.calls, writes: fb.writes, ini, errors });
    rec('D1b 알림 벨은 오른쪽 위 프로필 왼쪽, + 버튼은 오른쪽 아래', bellBeforeAvatar && fab === true, { bellBeforeAvatar, fab });
    await signOut(page); await page.waitForTimeout(1000);
    const fb2 = await page.evaluate(() => window.__fb);
    rec('D2 로그아웃 → POST /api/logout + Firebase signOut, 로그아웃 화면(Sign in 버튼)', reqs.includes('POST /api/logout') && fb2.calls.includes('signOut') && await loggedOutView(page), { reqs, calls: fb2.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/#/'); await page.waitForTimeout(2500);
    const gated = await loggedOutView(page);
    await page.locator('.w-fab').click(); await page.waitForTimeout(300);
    const prompt = await page.locator('.login-prompt').count() === 1;
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await page.locator('.login-prompt button', { hasText: 'Sign in' }).click(); await nav; const url = new URL(page.url());
    rec('D3 세션 없음 → 피드 + Sign in 버튼, + 누르면 로그인 창, 버튼이 auth 로그인으로 이동(return 포함)', gated && prompt && url.origin + url.pathname === 'https://auth.eunupark.com/login' && url.searchParams.get('return') === base + '/#/' && !errors.length, { url: page.url(), gated, prompt, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000);
    rec('D4 다른 곳에서 로그아웃 → 새로고침하면 로그아웃 화면', await loggedOutView(s.page), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3500);
    rec('D5 인증 서버 장애 → 저장된 로그인 유지', (await s.page.locator('.w-avatar').count()) === 1 && !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8773/#/'); await page.waitForTimeout(2500);
    rec('D6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건)', reqs.length === 0, { reqs }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
