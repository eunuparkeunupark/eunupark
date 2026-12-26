// EP Studio 홈: SSO + 도구들(design·video·music·imageedit·house _users/{uid}/projects)의 최근 프로젝트 모음, House 도구의 SSO 저장
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const origin = 'http://studio.eunupark.com:8773', base = origin;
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
    const DOCS={
      'design_users/u1/projects':[{id:'d1',data:{name:'Poster',w:1920,h:1080,updated:300,data:'[]'}}],
      'video_users/u1/projects':[{id:'v1',data:{name:'Vlog',w:1920,h:1080,duration:83,updated:400,data:'{}'}}],
      'music_users/u1/projects':[{id:'m1',data:{name:'Beat',bpm:120,duration:62,updated:100,data:'{}'}}],
      'imageedit_users/u1/projects':[{id:'p1',data:{name:'Sunset',w:30,h:20,thumb:'data:image/jpeg;base64,AAAA',updated:200,data:'{}'}}],
      'house_users/u1/projects':[{id:'h1',data:{name:'Flat',thumb:'data:image/jpeg;base64,AAAA',updated:250,data:'{"walls":[],"rooms":[],"opens":[],"items":[]}'}}],
    };
    export const getFirestore=()=>({});
    export const collection=(d,...p)=>({path:p.join('/')});
    export const orderBy=(f,dir)=>({orderBy:f+' '+dir});
    export const limit=(n)=>({limit:n});
    export const query=(c,...m)=>({path:c.path,mods:m});
    export const getDocs=async(q)=>{st().reads.push('query:'+q.path+'|'+(q.mods||[]).map(m=>m.orderBy||('limit '+m.limit)).join(','));const ds=(DOCS[q.path]||[]).map(x=>({id:x.id,data:()=>x.data}));return{docs:ds,forEach:f=>ds.forEach(f)}};
    export const doc=(c,id)=>({path:c.path+'/'+id});
    export const setDoc=async(r,d)=>{st().writes.push('set:'+r.path)};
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
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'studio');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const cards = await page.$$eval('#recent a.sh-old', as => as.map(a => [a.dataset.tool, a.getAttribute('href'), a.querySelector('.sh-badge')?.getAttribute('src')]));
    const want = ['video_users', 'design_users', 'imageedit_users', 'music_users', 'house_users'].every(c => fb.reads.includes('query:' + c + '/u1/projects|updated desc,limit 100'));
    rec('S1 세션 있음 → 커스텀 토큰 로그인, 도구들의 프로젝트를 최근 순으로 모아 보여 줌(왼쪽 위 도구 로고, 링크는 그 도구의 프로젝트)',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && want && !fb.writes.length
      && JSON.stringify(cards) === JSON.stringify([['video', 'video/#/p/v1', 'video/favicon.svg'], ['design', 'design/#d-d1', 'design/favicon.svg'], ['house', 'house/#/p/h1', 'house/favicon.svg'], ['photo', 'photo/#/p/p1', 'photo/favicon.svg'], ['music', 'music/#/p/m1', 'music/favicon.svg']]) && !errors.length,
      { calls: fb.calls, reads: fb.reads, writes: fb.writes, cards, ini, errors });
    await signOut(page); await page.waitForTimeout(1500);
    rec('S2 로그아웃 → 로그인 화면', await gateShown(page), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    rec('S3 세션 없음 → 로그인 화면(게이트)', await gateShown(page) && !errors.length, { errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await ctx.addInitScript(() => { localStorage.setItem('epmusic-projects', JSON.stringify([{ id: 'lm', name: 'Local beat', bpm: 90, duration: 5, updated: 5 }])); });
    await page.goto('http://127.0.0.1:8773/'); await page.waitForTimeout(2000);
    const cards = await page.$$eval('#recent a.sh-old', as => as.map(a => a.getAttribute('href')));
    rec('S4 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐, 이 브라우저에 저장된 프로젝트를 보여 줌', reqs.length === 0 && !(await gateShown(page)) && JSON.stringify(cards) === '["music/#/p/lm"]' && !errors.length, { reqs, cards, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/house/'); await page.waitForTimeout(3000);
    const old = await page.$$eval('#recRow [data-open]', bs => bs.map(b => b.dataset.open));
    const ok1 = !(await gateShown(page)) && (await avatarInitial(page)) === '박' && JSON.stringify(old) === '["h1"]';
    await page.click('[data-new="room"]'); await page.waitForTimeout(3500);
    const fb = await page.evaluate(() => window.__fb); const editor = await page.isVisible('#editor');
    const sets = fb.writes.filter(w => /^set:house_users\/u1\/projects\/[\w-]+$/.test(w));
    rec('S5 House: 세션 있음 → house_users/u1/projects 를 읽어 Old 에 보여 주고, 새 도면을 만들면 내 컬렉션에 저장(썸네일 포함 한 번 더)',
      ok1 && fb.reads.includes('query:house_users/u1/projects|') && editor && sets.length >= 2 && !errors.length, { old, reads: fb.reads, writes: fb.writes, editor, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 900, height: 520 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/house/'); await page.waitForTimeout(2500); await page.click('[data-new="apt"]'); await page.waitForTimeout(800);
    const hid2d = !(await page.isVisible('#bEyes')) && !(await page.isVisible('#bWall')); await page.click('#bMode');
    const st = () => page.evaluate(() => { const c = window.__house.v3.cam; return { x: c.position.x, y: c.position.y, z: c.position.z, fov: c.fov, t: document.querySelector('#bEyes').textContent, tall: !document.querySelector('#tall').hidden, v: document.querySelector('#tallV').textContent }; });
    await page.waitForFunction(() => window.__house.v3); await page.waitForTimeout(800); const sky = await st();
    await page.click('#bEyes'); await page.waitForFunction(() => window.__house.v3.cam.fov === 70); await page.waitForTimeout(300); const eyes = await st();
    // 오른쪽 버튼을 누른 채 끌면 고개가 돌고(100px = 0.4rad), 그냥 움직이면 안 돈다
    const yaw = () => page.evaluate(() => window.__house.v3.cam.rotation.y); const y0 = await yaw(); await page.mouse.move(400, 250); await page.mouse.move(500, 250); await page.waitForTimeout(200); const y1 = await yaw();
    await page.mouse.down({ button: 'right' }); await page.mouse.move(600, 250, { steps: 4 }); await page.mouse.up({ button: 'right' }); await page.waitForTimeout(300); const y2 = await yaw(), look = Math.abs(y1 - y0) < 0.01 && Math.abs(y1 - y2 - 0.4) < 0.02 && !(await page.evaluate(() => document.pointerLockElement));
    await page.evaluate(() => { const e = document.querySelector('#tallIn'); e.value = 100; e.dispatchEvent(new Event('input')); }); await page.waitForFunction(() => Math.abs(window.__house.v3.cam.position.y - 0.89) < 0.01); const low = await st();
    // 거실에서 동쪽으로: 벽(x 6m)에는 막히고, 문(z 3.3m)은 지나간다
    const go = async (z) => { await page.evaluate((q) => window.__house.v3.put(5.4, q, -Math.PI / 2), z); await page.keyboard.down('w'); await page.waitForFunction(() => window.__house.v3.cam.position.x > 6.5, null, { timeout: 7000 }).catch(() => {}); await page.keyboard.up('w'); return (await st()).x; };
    const wall = await go(2), door = await go(3.3);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__house.v3.cam.fov === 45); await page.waitForTimeout(200); const back = await st();
    rec('S6 House 3D: Sky → Eyes 는 방 안 1인칭(키 170 = 눈높이 1.59m, 막대로 바뀜), 벽에 막히고 문은 지나가며, Esc 로 원래 Sky 자리',
      hid2d && look && sky.t === 'Sky' && !sky.tall && eyes.t === 'Eyes' && eyes.tall && eyes.v === '170' && Math.abs(eyes.y - 1.59) < 0.01 && low.v === '100' && wall > 5.6 && wall < 5.76 && door > 6.5 && back.t === 'Sky' && !back.tall && Math.abs(back.y - sky.y) < 0.05 && !errors.length, { hid2d, look, sky, eyes, low, wall, door, back, errors }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
