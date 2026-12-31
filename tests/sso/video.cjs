// EPVIDEO SSO + Firestore(video_users/{uid}/projects) + 공통 셸 브라우저 테스트
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const origin = 'http://studio.eunupark.com:8775', base = origin + '/video';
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
    const T1={name:'Title',w:1080,h:1920,duration:2,updated:7,data:JSON.stringify({fps:30,bg:'#ff0000',tracks:[{id:'t1',name:'V',color:'#ea9999',kind:'video'}],clips:[{id:'c1',track:'t1',kind:'text',start:0,dur:2,in:0,name:'Hi',props:{text:'Hi',x:540,y:960,scale:100,opacity:100,size:200,color:'#ffffff'}}],markers:[],transitions:[],range:null})};
    const DB={'video_users/u1/projects/txt1':T1};
    export const getDocs=async(c)=>{st().reads.push('list:'+c.path);return{docs:[{id:'txt1',data:()=>T1}]}};
    export const runTransaction=async(d,f)=>f({get:async r=>({exists:()=>!!DB[r.path],data:()=>DB[r.path]}),update:(r,d)=>{const x=JSON.parse(d.data);st().writes.push('thumb:'+r.path+'|'+Object.keys(d)+'|'+x.clips.length+'|'+x.thumbAt+'|'+x.thumb.slice(0,23))}});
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
    await ctx.addInitScript(() => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('epvideo-projects', JSON.stringify([{ id: 'loc1', name: 'Local', w: 1920, h: 1080, fps: 30, bg: '#000000', duration: 0, updated: 1, tracks: [{ id: 't1', name: 'Text', color: '#ea9999' }], clips: [] }])); } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'video');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const title = await page.title(); const logo = await page.evaluate(() => document.querySelector('.w-logo')?.textContent);
    const rec1 = await page.evaluate(() => [...document.querySelectorAll('#recRow [data-open]')].map((e) => e.dataset.open));
    rec('E1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, 탭 제목은 Video · EP Studio, 로고는 Studio',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && title === 'Video · EP Studio' && logo === 'Studio' && !errors.length, { calls: fb.calls, ini, title, logo, errors });
    rec('E1b 프로젝트 목록은 video_users/u1/projects 에서 읽고, 로그인 전 프로젝트는 계정으로 올림(타임라인은 JSON data), Record 에 보임',
      fb.reads.includes('list:video_users/u1/projects') && fb.writes.includes('set:video_users/u1/projects/loc1|data,duration,h,name,updated,w') && rec1.includes('loc1'), { reads: fb.reads, writes: fb.writes, rec1 });
    await page.waitForSelector('.sh-old[data-id="txt1"] img', { timeout: 15000 }).catch(() => {});
    const th = await page.evaluate(() => ({ w: window.__fb.writes.filter((x) => x.startsWith('thumb:')), len: document.querySelector('.sh-old[data-id="txt1"] .sh-len')?.textContent }));
    rec('E1f 홈 카드: 첫 화면 썸네일을 계정 프로젝트의 data 에만 덧붙이고(클립은 그대로) 길이를 보여 줌', th.w.join() === 'thumb:video_users/u1/projects/txt1|data|1|7|data:image/jpeg;base64,' && th.len === '0:02', th);
    await page.click('#newRow [data-new="1"]'); await page.waitForTimeout(800);
    const fb2 = await page.evaluate(() => window.__fb);
    const ed = await page.evaluate(() => !document.querySelector('#editor').hidden && location.hash.startsWith('#/p/'));
    rec('E1c New 1920×1080 → 계정에 새 프로젝트 저장 후 편집기 열림', ed && fb2.writes.some((w) => /^set:video_users\/u1\/projects\/(?!loc1)/.test(w)), { ed, writes: fb2.writes });
    const bar = await require('./ui.cjs').studioBar(page, ['files', 'preview', 'props', 'timeline'], 'video_users');
    rec('E1d 편집기 위 막대 → 이름을 고치면 계정에 저장되고 저장 상태가 Saved, 오른쪽 위 스위치가 패널을 하나씩 켜고 끔', bar.ok && !errors.length, { bar, errors });
    const ph = await require('./ui.cjs').studioPhone(page, '#edRow', '#tl');
    rec('E1e 휴대폰 → 도구 줄 아래 위·아래 두 칸이 화면을 채우고, 가운데 손잡이로 나누고, 더보기 메뉴가 열리고, 넓히면 PC 화면으로', ph.ok && !errors.length, { ph, errors });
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
    await page.goto('http://127.0.0.1:8775/video/'); await page.waitForTimeout(2500);
    const local = await page.evaluate(async () => { document.querySelector('#newRow [data-new="0"]').click(); await new Promise((r) => setTimeout(r, 500)); return JSON.parse(localStorage.getItem('epvideo-projects') || '[]').map((p) => p.w + 'x' + p.h); });
    rec('E6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 이 브라우저 저장', reqs.length === 0 && !(await gateShown(page)) && !errors.length && local.includes('2560x1440'), { reqs, errors, local }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1400, height: 860 } }); const { page, errors } = await setup(ctx, { session: { value: U } }); const films = []; page.on('request', (r) => { if (/\.bin$/.test(r.url())) films.push(r.url().split('/').pop()); });
    await page.goto('http://127.0.0.1:8775/video/'); await page.waitForTimeout(1500); await page.click('#newRow [data-new="1"]'); await page.waitForTimeout(500);
    const r = await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), E = __epv, o = {};
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 320, 0); g.addColorStop(0, '#111'); g.addColorStop(1, '#eee'); x.fillStyle = g; x.fillRect(0, 0, 320, 180); x.fillStyle = '#4a78b0'; x.fillRect(0, 0, 320, 60);
      const m = await E.probe(new File([await new Promise((r) => cv.toBlob(r))], 'a.png', { type: 'image/png' })), c = E.placeMedia(m, 2, 0); E.setSel([c.id]); E.setT(0.5);
      const clip = () => E.P.clips.find((k) => k.id === c.id), px = () => { const v = document.createElement('canvas'); v.width = 192; v.height = 108; const y = v.getContext('2d'); E.drawScene(y, 0.5, 0.1); return [...y.getImageData(96, 80, 1, 1).data.slice(0, 3)]; };
      o.gl = E.GR.ok; o.before = px();
      document.querySelector('[data-rail="filter"]').click(); document.querySelector('#props [data-tab="preset"]').click(); await wait(300);
      o.tabs = [...document.querySelectorAll('#props [data-lookg]')].map((b) => b.textContent); document.querySelector('#props [data-lookg="movie"]').click(); o.rail = document.querySelector('#fpBody [data-lookg].on').dataset.lookg;
      document.querySelector('#props [data-look="bladerunner"]').click(); for (let i = 0; i < 100; i++) { await wait(150); o.after = px(); if (Math.max(...o.after.map((v, k) => Math.abs(v - o.before[k]))) > 25) break; } /* 색 표를 다 받을 때까지(느린 CI 는 1초를 넘김) */ o.now = document.querySelector('.lk-now b').textContent; o.fx = clip().fx.map((f) => f.type);
      E.edit(() => { clip().grade.exposure = 20; }); document.querySelector('#props [data-look="dune"]').click(); await wait(300); const d = clip().grade; o.keep = [d.film, d.exposure, d._p];
      const b = document.querySelector('#props [data-look="matrix"]'); b.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); await wait(300); o.tried = [clip().grade.film, clip().fx.some((f) => f._look === 'matrix')]; document.body.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      E.applyLook('original'); await wait(100); o.off = [clip().grade.film, clip().fx.length]; o.back = px();
      // 옛 프로젝트: 이름은 같지만 색 표가 없던 룩, 그리고 없는 색 표 이름
      E.edit(() => { clip().grade = { shA: 58, contrast: 30, mix: 100, _p: 'bladerunner' }; }); E.applyLook('joker'); o.old = [clip().grade.film, clip().grade.shA];
      return o; });
    const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    rec('E7 프리셋: 종류 칩이 양쪽 패널에 같이 바뀌고, 누르면 색 표를 받아 색이 바뀌고(파랑이 빠진 주황), 내가 만진 노출은 남고, 마우스만 대면 저장되지 않고, 원본은 되돌림', r.gl && r.tabs.length === 6 && r.rail === 'movie' && far(r.before, r.after) > 25 && r.after[0] - r.after[2] > 30 && r.now === 'Blade Runner 2049' && r.fx.includes('filmgrain') && r.keep.join() === 'dune,20,dune' && r.tried.join() === 'dune,false' && r.off[0] === undefined && r.off[1] === 0 && far(r.before, r.back) < 3 && r.old.join() === 'joker,' && films.includes('bladerunner.bin') && !errors.length, { r, errors });
    await page.route('**/*.bin', (q) => q.abort()); const x = await page.evaluate(async () => { const l = __epv.LOOKS.find((k) => k.g.film && !performance.getEntriesByType('resource').some((e) => e.name.endsWith('/' + k.g.film.replace('p-', '') + '.bin'))); if (!l) return 'no unloaded film'; __epv.applyLook(l.id); try { await __epv.exportMP4({ status() {}, progress() {} }, {}); return 'ok'; } catch (e) { return e.message; } });
    rec('E8 색 표를 못 받으면 프리셋 빠진 영상을 내보내지 않고 알려 줌', /프리셋 색/.test(x), { x }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
