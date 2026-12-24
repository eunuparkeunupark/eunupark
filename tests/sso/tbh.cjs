// TBH(tbh.eunupark.com/user/<handle>): 로그인 없이 익명 의견, 주인(관리자 세션)만 수정·답글·지우기
// Firestore 는 group.cjs 와 같은 페이지 안 메모리 가짜(문서 경로 → 데이터)로 바꾼다.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CLIENT = fs.readFileSync(path.join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { shot, avatarInitial } = require('./ui.cjs');
const base = 'http://tbh.eunupark.com:8785';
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
    const D=window.__fdb=window.__fdb||{docs:JSON.parse(JSON.stringify(window.__seed||{})),subs:new Set(),n:0};
    const id=()=>'id'+(++D.n)+Math.random().toString(36).slice(2,6);
    const SENT=k=>v=>({__op:k,v});
    export const arrayUnion=(...v)=>({__op:'union',v}), arrayRemove=(...v)=>({__op:'remove',v}), deleteField=()=>({__op:'del'});
    export const getFirestore=()=>({});
    export const collection=(d,...p)=>({kind:'col',path:(d&&d.path?[d.path,...p]:p).join('/')});
    export const doc=(d,...p)=>{const parts=d&&d.kind==='col'?[d.path,...p]:p; if(d&&d.kind==='col'&&!p.length)parts.push(id()); const path=parts.join('/'); return{kind:'doc',path,id:path.split('/').pop()}};
    export const where=(f,op,v)=>({t:'where',f,op,v}), orderBy=(f,dir)=>({t:'order',f,dir}), limit=n=>({t:'limit',n}), limitToLast=n=>({t:'last',n});
    export const query=(c,...q)=>({kind:'q',path:c.path,q});
    const get=(o,f)=>f.split('.').reduce((a,k)=>a==null?a:a[k],o);
    const apply=(cur,data)=>{const o=JSON.parse(JSON.stringify(cur||{}));for(const[k,v]of Object.entries(data)){const ks=k.split('.');let t=o;for(const x of ks.slice(0,-1))t=t[x]=t[x]||{};const last=ks[ks.length-1];
      if(v&&v.__op==='del')delete t[last];else if(v&&v.__op==='union')t[last]=[...new Set([...(t[last]||[]),...v.v])];else if(v&&v.__op==='remove')t[last]=(t[last]||[]).filter(x=>!v.v.includes(x));else t[last]=v;}return o;};
    const snapDoc=(path)=>({id:path.split('/').pop(),exists:()=>path in D.docs,data:()=>D.docs[path]&&JSON.parse(JSON.stringify(D.docs[path]))});
    const run=(r)=>{if(r.kind==='doc')return snapDoc(r.path);
      const pre=r.path+'/';let rows=Object.keys(D.docs).filter(p=>p.startsWith(pre)&&!p.slice(pre.length).includes('/'));
      for(const c of r.q||[]){if(c.t==='where')rows=rows.filter(p=>{const v=get(D.docs[p],c.f);return c.op==='array-contains'?(v||[]).includes(c.v):c.op==='=='?v===c.v:c.op==='>'?v>c.v:c.op==='>='?v>=c.v:true});}
      const o=(r.q||[]).find(c=>c.t==='order');if(o)rows.sort((a,b)=>((get(D.docs[a],o.f)>get(D.docs[b],o.f))-(get(D.docs[a],o.f)<get(D.docs[b],o.f)))*(o.dir==='desc'?-1:1));
      const l=(r.q||[]).find(c=>c.t==='limit');if(l)rows=rows.slice(0,l.n);const ll=(r.q||[]).find(c=>c.t==='last');if(ll)rows=rows.slice(-ll.n);
      const docs=rows.map(snapDoc);return{docs,docChanges:()=>docs.map(d=>({type:'added',doc:d})),empty:!docs.length,size:docs.length};};
    const key=x=>JSON.stringify(x.docs?x.docs.map(d=>[d.id,d.data()]):[x.exists(),x.data()]);
    const fire=s=>{if(!D.subs.has(s))return;const x=run(s.r),k=key(x);if(k===s.k)return;s.k=k;s.cb(x)};
    const notify=()=>{for(const s of [...D.subs])setTimeout(()=>fire(s),0)};
    const w=(op,path,data)=>{st().writes.push(op+':'+path+(data?'|'+Object.keys(data).sort().join(','):''));
      if(op==='del')delete D.docs[path];else if(op==='set')D.docs[path]=apply({},data);else{if(!(path in D.docs))throw new Error('not-found');D.docs[path]=apply(D.docs[path],data);}};
    export const getDoc=async r=>{st().reads.push(r.path);return snapDoc(r.path)};
    export const getDocs=async r=>run(r);
    export const setDoc=async(r,d,o)=>{w(o&&o.merge&&r.path in D.docs?'upd':'set',r.path,d);notify()};
    export const updateDoc=async(r,d)=>{w('upd',r.path,d);notify()};
    export const deleteDoc=async r=>{w('del',r.path);notify()};
    export const writeBatch=()=>{const ops=[];const b={set:(r,d,o)=>(ops.push(()=>w(o&&o.merge&&r.path in D.docs?'upd':'set',r.path,d)),b),update:(r,d)=>(ops.push(()=>w('upd',r.path,d)),b),delete:r=>(ops.push(()=>w('del',r.path)),b),commit:async()=>{ops.forEach(f=>f());notify()}};return b};
    export const onSnapshot=(r,cb,err)=>{const s={r,cb,k:null};D.subs.add(s);setTimeout(()=>fire(s),0);return()=>D.subs.delete(s)};
    export const serverTimestamp=()=>Date.now();`,
};
async function setup(ctx, { session, seed, authDown }) {
  const page = await ctx.newPage(); const errors = [], libs = [];
  page.on('pageerror', e => errors.push(e.message));
  if (seed) await page.addInitScript(s => { window.__seed = s; }, seed);
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'tbh.eunupark.com') return r.continue();
    if (u.hostname === 'www.gstatic.com') { const f = u.pathname.split('/').pop(); libs.push(f); return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[f] || '' }); }
    if (u.hostname === 'auth.eunupark.com') {
      if (authDown.value && u.pathname === '/api/session') return r.abort();
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/config') return J({ apiKey: 'fake', projectId: 'wae-test', appId: '1:1:web:1' });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, libs };
}
const OWNER = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null, admin: true }, customToken: 'CT' };
const OTHER = { user: { uid: 'u2', email: 'x@x.com', name: '손님', picture: null }, customToken: 'CT2' };
const N = 'tbh_users/eunupark/notes/';
const png = (page, w, h) => page.evaluate(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#e8a33d'; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2.2, h / 2.2, 0, 0, 7); g.fill(); return c.toDataURL('image/png').split(',')[1]; }, [w, h]).then(b => ({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(b, 'base64') }));
const vis = (page, s) => page.locator(s).isVisible();
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP tbh.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  const TX = ['왜 사니', '옷 진짜 잘 입음. 어디서 사는지 알려 줘', 'ㅇ?', '말할 때 상대방 말 좀 끝까지 들어 줘. 가끔 내 얘기 다 끝나기도 전에 결론부터 내더라', '너 존나 못생겼어', '고마워', '은근 다정한 거 다 티 나', '답장 좀 빨리 해라', '웃을 때 제일 보기 좋아'];
  const seed = Object.fromEntries(TX.map((text, i) => [N + 's' + i, { text, img: '', c: (i * 5 + 1) % 6, createdAt: 1797920000000 - i * 4e7, ...(i === 4 ? { reply: '너무하다 ㅠ' } : {}) }]));
  { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const { page, errors, libs } = await setup(ctx, { session: { value: { user: null } }, authDown: {} });
    await page.goto(base + '/user/eunupark'); await page.waitForTimeout(1500);
    rec('T1 비로그인: 공유 + 로그인 버튼, 수정 없음, 의견 없으면 카드도 없음, Firebase 로그인 모듈을 안 받음', await vis(page, '#share') && await vis(page, '#login') && !(await vis(page, '#account')) && !(await vis(page, '#edit')) && await page.locator('.hang').count() === 0 && await page.locator('.rope').count() > 0 && await page.textContent('#name') === 'Eunu Park' && !libs.includes('firebase-auth.js') && !errors.length, { libs, errors });
    await shot(page, 'tbh-empty');
    await page.click('#fab'); await page.waitForTimeout(700); await shot(page, 'tbh-write');
    const dis = await page.isDisabled('#wGo');
    await page.fill('#wText', '<img src=x onerror=alert(1)> 솔직히\n좋아'); await page.click('#wGo'); await page.waitForTimeout(500);
    const d = await page.evaluate(() => Object.entries(window.__fdb.docs));
    rec('T2 + → 글 → 남기기: notes 에 text·img·c·createdAt 만(쓴 사람 없음), 카드가 글자 그대로 매달림, 창 닫힘', dis && d.length === 1 && d[0][0].startsWith(N) && Object.keys(d[0][1]).sort().join() === 'c,createdAt,img,text' && (await page.textContent('.hang .txt')).startsWith('<img') && !(await vis(page, '#write')) && !errors.length, { d, errors });
    await page.click('#fab'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#wPick')]); await fc.setFiles(await png(page, 1600, 2000)); await page.waitForSelector('#wPic:not([hidden])');
    await page.click('#wGo'); await page.waitForTimeout(500);
    const im = await page.evaluate(() => Object.values(window.__fdb.docs).find(x => x.img)?.img || '');
    await shot(page, 'tbh-photo');
    rec('T3 사진만으로도 남김(줄인 data URL, 투명 유지 WebP)', im.startsWith('data:image/webp;base64,') && im.length <= 230000 && await page.locator('.hang .photo img').count() === 1, { im: im.slice(0, 40), n: im.length });
    await page.click('#fab'); await page.fill('#wText', '쓰다 만 글'); await page.keyboard.press('Escape'); await page.click('#fab');
    rec('T4 창을 닫아도 쓰던 글이 남음', await page.inputValue('#wText') === '쓰다 만 글'); await page.keyboard.press('Escape');
    await page.locator('.hang').first().click(); rec('T5 카드를 누르면 크게, 방문자에겐 답글·지우기 없음', await vis(page, '#view') && !(await vis(page, '#vOwn')));
    await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const session = { value: OWNER }, authDown = {};
    const { page, errors } = await setup(ctx, { session, authDown, seed });
    await page.goto(base + '/user/eunupark'); await page.waitForTimeout(1500);
    rec('T6 주인: 커스텀 토큰 로그인, 공유 + 수정, 로그인 버튼 없음', !(await vis(page, '#login')) && await vis(page, '#edit') && await vis(page, '#share') && await avatarInitial(page) === '박' && (await page.evaluate(() => window.__fb.calls)).includes('customToken:CT'), errors);
    await shot(page, 'tbh-owner');
    await page.click('#edit'); await page.fill('#nameIn', '은우');
    for (const b of ['#face', '#bgBtn']) { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(b)]); await fc.setFiles(await png(page, 900, 600)); await page.waitForTimeout(700); }
    await shot(page, 'tbh-edit');
    await page.click('#save'); await page.waitForTimeout(500);
    const p = await page.evaluate(() => window.__fdb.docs['tbh_users/eunupark']);
    rec('T7 수정: 이름·프사·배경 저장, 화면에 반영', p?.name === '은우' && /^data:image/.test(p.photo) && /^data:image/.test(p.bg) && await page.textContent('#name') === '은우' && !(await vis(page, '#nameIn')) && (await page.getAttribute('#photo', 'src')) === p.photo, p && Object.keys(p));
    await page.click('[data-id=s4]'); await page.waitForTimeout(500); await shot(page, 'tbh-view'); await page.keyboard.press('Escape');
    await page.click('[data-id=s0]'); await page.fill('#vIn', '그러게'); await page.click('#vOwn .w-primary'); await page.waitForTimeout(300);
    const r = await page.evaluate(k => window.__fdb.docs[k].reply, N + 's0');
    await page.click('[data-id=s1]'); await page.click('#vDel'); const still = await page.evaluate(k => k in window.__fdb.docs, N + 's1'); await page.click('#vDel'); await page.waitForTimeout(300);
    rec('T8 주인 답글, 지우기는 두 번 눌러야', r === '그러게' && still && await page.locator('[data-id=s1]').count() === 0 && !(await vis(page, '#view')) && !errors.length, { r, still, errors });
    authDown.value = true; await page.reload(); await page.waitForTimeout(1500); const keep = await vis(page, '#edit');
    authDown.value = false; session.value = { user: null }; await page.reload(); await page.waitForTimeout(1500);
    rec('T9 인증 서버 장애면 주인 그대로, 로그아웃하면 수정 사라지고 signOut', keep && !(await vis(page, '#edit')) && (await page.evaluate(() => window.__fb.calls)).includes('signOut'), { keep });
    session.value = OTHER; await page.reload(); await page.waitForTimeout(1200); await page.locator('.hang').first().click(); rec('T10 다른 사람으로 로그인하면 아바타만, 수정·지우기 없음', !(await vis(page, '#edit')) && !(await vis(page, '#login')) && await avatarInitial(page) === '손' && await vis(page, '#view') && !(await vis(page, '#vDel')) && await vis(page, '#share'));
    session.value = { user: null }; await page.reload(); await page.waitForTimeout(1200); await page.setViewportSize({ width: 375, height: 667 }); await shot(page, 'tbh-login-m'); await page.setViewportSize({ width: 1440, height: 900 }); await shot(page, 'tbh-login');
    await page.click('#login'); await page.waitForURL(/auth\.eunupark\.com\/login/); rec('T13 로그인 버튼 → 로그인 뒤 이 페이지로', decodeURIComponent(page.url()).endsWith('return=' + base + '/user/eunupark'), page.url());
    await page.goto(base + '/login'); await page.waitForURL(/auth\.eunupark\.com\/login/); rec('T11 /login → 로그인 뒤 내 페이지로', decodeURIComponent(page.url()).endsWith('return=' + base + '/user/eunupark'), page.url());
    await page.goto(base + '/user/nobody'); await page.waitForTimeout(500); rec('T12 없는 페이지 안내', /없는 페이지/.test(await page.textContent('body')) && !(await page.locator('#fab').count()));
    await ctx.close(); }
  { const res = []; // 휴대폰: 스크롤 없이 한 화면, + 버튼과 겹치지 않음
    const J = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, '../../apps/tbh/img/me.jpg')).toString('base64');
    await Promise.all([[390, 700, 9], [390, 700, 24], [360, 640, 24], [430, 800, 34], [390, 700, 70], [780, 360, 12]].map(async ([w, h, n]) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      const many = Object.fromEntries(Array.from({ length: n }, (_, i) => [N + 'm' + i, { text: i % 9 === 5 ? '' : TX[i % TX.length], img: i % 9 === 5 || i % 9 === 7 ? J : '', c: i % 6, createdAt: 1797920000000 - i * 4e7, ...(i % 7 === 4 ? { reply: '너무하다 ㅠ' } : {}) }]));
      const { page, errors } = await setup(ctx, { session: { value: { user: null } }, authDown: {}, seed: many });
      await page.goto(base + '/user/eunupark'); await page.waitForTimeout(1800);
      const m = await page.evaluate(() => { const f = document.getElementById('fab').getBoundingClientRect(), c = [...document.querySelectorAll('.hang')].map(e => e.getBoundingClientRect());
        return { n: c.length, over: document.documentElement.scrollHeight - innerHeight, seen: c.filter(r => r.bottom <= innerHeight + 2).length, hit: c.filter(r => r.right > f.left + 3 && r.bottom > f.top + 3 && r.left < f.right && r.top < f.bottom).length, spill: [...document.querySelectorAll('.hang .paper')].filter(e => e.scrollHeight > e.clientHeight + 3).length }; });
      if (process.env.SHOT) { await page.screenshot({ path: path.join(process.env.SHOT, `tbh-ph${w}-${n}.png`) }); if (n === 9) { await page.click('#fab'); await page.waitForTimeout(500); await page.screenshot({ path: path.join(process.env.SHOT, 'tbh-ph-write.png') }); } }
      const scroll = n === 70; res.push({ w, h, want: n, ...m, errors, ok: !errors.length && !m.spill && (scroll ? m.over > 0 && m.seen >= 24 : m.n === n && m.over <= 0 && m.seen === n && !m.hit) });
      await ctx.close(); }));
    rec('T14 휴대폰: 의견이 스크롤 없이 한 화면에 다 보이고 + 와 안 겹침(아주 많을 때만 스크롤)', res.every(r => r.ok), res); if (process.env.SHOT) console.error(JSON.stringify(res)); }
  await browser.close();
  for (const [n, ok, d] of out) console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(d)));
})();
