const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://whyconnect.eunupark.com:8771';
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
    const db={}; export const getFirestore=()=>db; export const connectFirestoreEmulator=()=>{};
    export const doc=(d,...p)=>({path:p.join('/'),id:p[p.length-1]});
    export const collection=(d,...p)=>({path:p.join('/')});
    export const getDoc=async(r)=>{st().reads.push(r.path);if(localStorage.getItem('__failrules'))throw Object.assign(new Error('Missing or insufficient permissions.'),{code:'permission-denied'});return{exists:()=>false,data:()=>({}),id:r.id}};
    export const getDocs=async(q)=>{st().reads.push('list:'+(q.path||''));return{docs:[],forEach(){}}};
    export const query=(c)=>c; export const where=()=>({}); export const orderBy=()=>({}); export const limit=()=>({});
    export const addDoc=async(c,d)=>{st().writes.push('add:'+c.path);return{id:'x'}};
    export const updateDoc=async(r,d)=>{st().writes.push('update:'+r.path)};
    export const writeBatch=()=>{const ops=[];return{set:(r,d)=>ops.push(['set',r.path,d]),update:(r)=>ops.push(['update',r.path]),delete:(r)=>ops.push(['delete',r.path]),commit:async()=>{ops.forEach(o=>st().writes.push(o[0]+':'+o[1]+(o[2]&&o[2].username?'|username='+o[2].username+'|name='+o[2].name:'')))}}};
    export const increment=(n)=>n; export const serverTimestamp=()=>0;`,
  'firebase-storage.js': `
    export const getStorage=()=>({}); export const connectStorageEmulator=()=>{}; export const ref=()=>({});
    export const uploadBytes=async()=>{}; export const uploadBytesResumable=()=>({on(){}}); export const getDownloadURL=async()=>''; export const deleteObject=async()=>{};`,
};
async function setup(ctx, { session, authDown }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['whyconnect.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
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
const fbState = p => p.evaluate(() => window.__fb);
const { avatarInitial, gateShown, clickGateLogin } = require('./ui.cjs');
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whyconnect.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/#/'); await page.waitForTimeout(3000); const fb = await fbState(page);
    const w = (fb.writes || []).join(' ');
    rec('C1 세션 있음 → 커스텀 토큰 로그인, 첫 로그인 프로필이 세션 정보(이메일 앞부분 me → me_, 이름 박은우)로 connect_* 에 생성',
      fb.calls.includes('customToken:CT') && /set:connect_usernames\/me_/.test(w) && /set:connect_users\/u1\|username=me_\|name=박은우/.test(w) && !/(set|update|add):(users|usernames|posts)\//.test(w) && !errors.length,
      { calls: fb.calls, writes: fb.writes, errors });
    rec('C1b 읽기도 connect_users 경로(users 아님)', fb.reads.some(r => r.startsWith('connect_users/')) && !fb.reads.some(r => /^(users|usernames|posts)\//.test(r)), { reads: fb.reads });
    await page.waitForSelector('.w-avatar', { timeout: 3000 }).catch(() => {}); await require('./ui.cjs').shot(page, 'connect');
    rec('C1d 홈 화면에 "null" 글자가 없다', !/\bnull\b/.test(await page.evaluate(() => document.querySelector('#app').innerText)), {});
    rec('C1c 로그인 상태 표시(오른쪽 위 아바타, 게이트 닫힘, + 버튼 오른쪽 아래)', (await page.locator('.w-avatar').count()) === 1 && !(await gateShown(page)) && await page.locator('.w-fab').isVisible(), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/#/new'); await page.waitForTimeout(3000);
    const txt = await page.evaluate(() => document.body.innerText);
    const modes = await page.locator('.mode-opt').allInnerTexts();
    rec('C2 Storage 꺼짐 → 작성기에 Post 만 표시(Photo/Video 없음), 미디어 추가칸 숨김', modes.length === 1 && /Post/.test(modes[0]) && !(await page.locator('.mediabox').first().isVisible().catch(() => false)), { modes, mediabox: await page.locator('.mediabox').count() });
    await require('./ui.cjs').shot(page, 'connect-new');
    const cols = await page.evaluate(() => getComputedStyle(document.querySelector('.row-edit')).gridTemplateColumns.split(' ').length);
    rec('C2b Storage 꺼짐 → 작성기 왼쪽 빈 미디어 칸 없이 글 칸 하나', cols === 1, { cols }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/#/'); await page.waitForTimeout(3000);
    await page.locator('.w-avatar').click(); await page.getByRole('menuitem', { name: 'Edit profile' }).first().click(); await page.waitForTimeout(400);
    rec('C3 프로필 편집 → "Change photo" 버튼 숨김', (await page.getByRole('button', { name: 'Change photo' }).count()) === 0 && (await page.getByText('Edit profile').count()) >= 1, {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/#/'); await page.waitForTimeout(2500);
    const gated = await gateShown(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await clickGateLogin(page); await nav; const url = new URL(page.url());
    rec('C4 세션 없음 → 로그인 화면(게이트), 버튼이 auth 로그인으로 이동(return 포함, 팝업 아님)', gated && url.origin + url.pathname === 'https://auth.eunupark.com/login' && url.searchParams.get('return') === base + '/#/' && !errors.length, { url: page.url(), errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000);
    rec('C5 다른 곳에서 로그아웃 → 새로고침하면 로그인 화면', await gateShown(s.page), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3500);
    rec('C6 인증 서버 장애 → 저장된 로그인 유지', (await s.page.locator('.w-avatar').count()) === 1 && !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8771/#/'); await page.waitForTimeout(2500);
    rec('C7 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건)', reqs.length === 0, { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext(); await ctx.addInitScript(() => localStorage.setItem('__failrules', '1'));
    const { page } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/#/'); await page.waitForTimeout(3500); const t = await page.evaluate(() => document.body.innerText);
    rec('C8 로그인은 됐지만 규칙 때문에 프로필을 못 읽으면 "조용한 로그아웃"이 아니라 원인을 화면에 알려줌', /Firestore rules are not published yet/.test(t), { sample: t.slice(0, 200) }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
