// EP Music SSO + Firestore(music_users/{uid}/projects) + 공통 셸 브라우저 테스트
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const origin = 'http://studio.eunupark.com:8776', base = origin + '/music';
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[],writes:[],reads:[]}).cfg=c;return{c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const saved=(()=>{try{return JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch{return null}})();
    const auth={currentUser:saved, authStateReady: async()=>{}};
    const persist=()=>{try{auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch{}};
    export const getAuth=()=>auth;
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser={uid:'u1',displayName:null,email:null,photoURL:null};persist();return{}};
    export const signOut=async()=>{st().calls.push('signOut');auth.currentUser=null;persist()};`,
  'firebase-firestore.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    export const getFirestore=()=>({});
    export const collection=(d,...p)=>({path:p.join('/')});
    export const doc=(c,id)=>({path:c.path+'/'+id,id});
    export const getDocs=async(c)=>{st().reads.push('list:'+c.path);return{docs:[]}};
    export const getDoc=async(r)=>{st().reads.push(r.path);return{exists:()=>false,data:()=>undefined}};
    export const setDoc=async(r,d)=>{st().writes.push('set:'+r.path+'|'+Object.keys(d).sort().join(','))};
    export const deleteDoc=async(r)=>{st().writes.push('delete:'+r.path)};`,
};
async function setup(ctx, { session, authDown }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['studio.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
      const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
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
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP studio.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext();
    // 로그인 전에 이 브라우저에 만든 프로젝트 하나
    await ctx.addInitScript(() => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('epmusic-projects', JSON.stringify([{ id: 'loc1', name: 'Local', bpm: 128, duration: 0, updated: 1, channels: [], patterns: [{ id: 'p1', name: 'Pattern 1', color: '#6fa8dc', notes: {} }], tracks: [{ id: 't1', name: 'Track 1' }], clips: [] }])); } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'music');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const title = await page.title(); const logo = await page.evaluate(() => document.querySelector('.w-logo')?.textContent);
    const rec1 = await page.evaluate(() => [...document.querySelectorAll('#recRow [data-open]')].map((e) => e.dataset.open));
    rec('E1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, 탭 제목은 Music · EP Studio, 로고는 Studio',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && title === 'Music · EP Studio' && logo === 'Studio' && !errors.length, { calls: fb.calls, ini, title, logo, errors });
    rec('E1b 프로젝트 목록은 music_users/u1/projects 에서 읽고, 로그인 전 프로젝트는 계정으로 올림(채널·패턴은 JSON data), Record 에 보임',
      fb.reads.includes('list:music_users/u1/projects') && fb.writes.includes('set:music_users/u1/projects/loc1|bpm,data,duration,name,updated') && rec1.includes('loc1'), { reads: fb.reads, writes: fb.writes, rec1 });
    await page.click('#newRow [data-new="preset1"]'); await page.waitForTimeout(800);
    const fb2 = await page.evaluate(() => window.__fb);
    const ed = await page.evaluate(() => !document.querySelector('#editor').hidden && location.hash.startsWith('#/p/'));
    rec('E1c New Preset 1 → 계정에 새 프로젝트 저장 후 편집기 열림', ed && fb2.writes.some((w) => /^set:music_users\/u1\/projects\/(?!loc1)/.test(w)), { ed, writes: fb2.writes });
    const bar = await require('./ui.cjs').studioBar(page, ['files', 'pl', 'pr'], 'music_users');
    rec('E1d 편집기 위 막대 → 이름을 고치면 계정에 저장되고 저장 상태가 Saved, 오른쪽 위 스위치가 패널을 하나씩 켜고 끔', bar.ok && !errors.length, { bar, errors });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    await signOut(page); await page.waitForTimeout(1500);
    rec('E2 로그아웃 → POST /api/logout 후 로그인 화면', reqs.includes('POST /api/logout') && await gateShown(page), { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const gated = await gateShown(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await clickGateLogin(page); await nav;
    rec('E3 세션 없음 → 로그인 화면(게이트), 버튼이 auth 로그인으로 이동(return 포함)', gated && page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { url: page.url(), gated, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    const fb = await s.page.evaluate(() => window.__fb);
    rec('E4 다른 곳에서 로그아웃 → 새로고침하면 Firebase 로그아웃 + 로그인 화면', fb.calls.includes('signOut') && await gateShown(s.page), { calls: fb.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500);
    rec('E5 인증 서버 장애 → 로그아웃으로 보지 않음(게이트 없음)', !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8776/music/'); await page.waitForTimeout(2500);
    const local = await page.evaluate(async () => { document.querySelector('#newRow [data-new="preset2"]').click(); await new Promise((r) => setTimeout(r, 500)); return JSON.parse(localStorage.getItem('epmusic-projects') || '[]').map((p) => p.name + '@' + p.bpm); });
    rec('E6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 이 브라우저 저장', reqs.length === 0 && !(await gateShown(page)) && !errors.length && local.includes('Preset 2@124'), { reqs, errors, local }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
