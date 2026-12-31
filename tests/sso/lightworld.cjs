// EP World 2D(world.eunupark.com/light/) SSO(회원만) + 신고·차단 + Firestore(lightworld_players·signals·chat·chat_log·visits) 브라우저 테스트
// Firestore 는 world.cjs 와 같은 페이지 안 메모리 가짜. 2D 캔버스라 가볍다.
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, signOut } = require('./ui.cjs');
const origin = 'http://world.eunupark.com:8783', base = origin + '/light';
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[],writes:[],reads:[]}).cfg=c;return{c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const saved=(()=>{try{return JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch{return null}})();
    const auth={currentUser:saved, authStateReady: async()=>{}};
    const persist=()=>{try{auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch{}};
    export const getAuth=()=>auth;
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser={uid:t==='GT'?'guest_ab12cd':'u1',displayName:null,email:null,photoURL:null};persist();return{}};
    export const signInAnonymously=async()=>{st().calls.push('anon');auth.currentUser={uid:'anon1',isAnonymous:true};persist();return{}};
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
    export const setDoc=async(r,d,o)=>{if(window.__deny&&window.__deny.test(r.path))throw Object.assign(new Error('denied'),{code:'permission-denied'});w(o&&o.merge&&r.path in D.docs?'upd':'set',r.path,d);notify()};
    export const updateDoc=async(r,d)=>{w('upd',r.path,d);notify()};
    export const deleteDoc=async r=>{w('del',r.path);notify()};
    export const writeBatch=()=>{const ops=[];const b={set:(r,d,o)=>(ops.push(()=>w(o&&o.merge&&r.path in D.docs?'upd':'set',r.path,d)),b),update:(r,d)=>(ops.push(()=>w('upd',r.path,d)),b),delete:r=>(ops.push(()=>w('del',r.path)),b),commit:async()=>{ops.forEach(f=>f());notify()}};return b};
    export const onSnapshot=(r,cb,err)=>{if(window.__deny&&window.__deny.test(r.path)){setTimeout(()=>err&&err(Object.assign(new Error('denied'),{code:'permission-denied'})),0);return()=>{}}const s={r,cb,k:null};D.subs.add(s);setTimeout(()=>fire(s),0);return()=>D.subs.delete(s)};
    export const serverTimestamp=()=>Date.now();`,
};
async function setup(ctx, { session, authDown, seed, noGuest }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  if (seed) await page.addInitScript(seed);
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['world.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
      const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = (b, status = 200) => r.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null, handle: 'eunu.k' }, customToken: 'CT' };
const SEED = () => { const now = Date.now(); window.__seed = {
  'lightworld_players/u0': { sess: 'zz', name: 'James', handle: 'james', photo: '', x: 1400, z: 900, ry: 0, ts: now + 120000 },
  'lightworld_players/old': { sess: 'yy', name: 'Gone', handle: 'gone', photo: '', x: 1500, z: 950, ry: 0, ts: now - 50000 },
  'lightworld_chat/m1': { uid: 'u0', name: 'James', text: '안녕', ts: now + 120000 },
}; };
const writes = (page) => page.evaluate(() => window.__fb.writes);
const docs = (page, re) => page.evaluate((re) => Object.entries(window.__fdb.docs).filter(([k]) => new RegExp(re).test(k)).map(([, v]) => v), re);
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP world.eunupark.com 127.0.0.1'] });
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/');
    await page.waitForFunction(() => window.__lwReady, null, { timeout: 20000 }).catch(() => {});
    const lb = await page.evaluate(() => ({ shown: !document.getElementById('lobby').hidden, name: document.getElementById('lbName').value, pre: !!window.__fdb.docs['lightworld_players/u1'] }));
    await page.click('#lbMic'); // 마이크 끄고 입장(테스트 브라우저에 마이크 없음)
    await page.click('#lbGo');
    await page.waitForFunction(() => window.__fdb.docs['lightworld_players/u1'], null, { timeout: 10000 }).catch(() => {});
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    rec('L1 세션 있음 → 커스텀 토큰 로그인, 입장 카드(이름 = 세션 이름, 들어가기 전엔 접속 표시 없음), 입장, 탭 제목 World 2D',
      fb.calls.includes('customToken:CT') && lb.shown && lb.name === '박은우' && !lb.pre && ini === '박' && !(await gateShown(page)) && (await page.title()) === 'World 2D' && !errors.length && !reqs.includes('POST /api/guest'), { lb, calls: fb.calls, ini, errors, reqs });
    const me = await page.evaluate(() => window.__fdb.docs['lightworld_players/u1']);
    const vis = await docs(page, '^lightworld_visits/');
    rec('L2 접속 표시 lightworld_players/u1(이름·EP 아이디·세션·위치, 3D 필드 없음) + 방문 기록 lightworld_visits',
      me && me.name === '박은우' && me.handle === 'eunu.k' && typeof me.sess === 'string' && me.x > 0 && me.x < 3000 && me.z > 0 && me.z < 2000 && !('sit' in me) && !('look' in me)
      && vis.length === 1 && vis[0].uid === 'u1' && vis[0].email === 'me@x.com' && vis[0].name === '박은우', { me, vis });
    await page.waitForFunction(() => window.__lw && window.__lw.others.size > 0, null, { timeout: 10000 }).catch(() => {});
    const idShown = await page.locator('#people small', { hasText: '@james' }).waitFor({ timeout: 5000 }).then(() => true, () => false);
    const oth = await page.evaluate(() => [...window.__lw.others.values()].map((o) => o.name));
    rec('L3 최근에 갱신한 접속자만 보임(35초 넘은 사람 안 보임, 목록에 @아이디), P2P 신호를 lightworld_signals 로',
      idShown && JSON.stringify(oth) === '["James"]' && (await writes(page)).some((w) => /^set:lightworld_signals\/[^|]+\|data,from,to,ts$/.test(w)), { idShown, oth, w: await writes(page) });
    await page.keyboard.press('Enter'); await page.keyboard.type('하이용'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    const chat = await docs(page, '^lightworld_chat/'), clog = await docs(page, '^lightworld_chat_log/');
    const log = await page.evaluate(() => document.querySelector('.chat-log').textContent);
    const bub = await page.evaluate(() => window.__lw.bubbles.get('u1')?.text);
    rec('L4 채팅: Enter → 입력 → Enter 면 lightworld_chat + 관리자용 lightworld_chat_log, 창에 표시, 머리 위 말풍선',
      /James: 안녕/.test(log) && /박은우: 하이용/.test(log) && chat.some((m) => m.uid === 'u1' && m.text === '하이용') && clog.some((m) => m.uid === 'u1' && m.email === 'me@x.com' && m.text === '하이용') && bub === '하이용', { log, chat, clog, bub });
    const p0 = await page.evaluate(() => { // 둘레 6m 가 비어 있는 잔디로 옮겨 놓고 시작
      const k = window.__lw.park; let at = null;
      for (let x = -100; x < 60 && !at; x += 3) for (let z = -70; z < 70 && !at; z += 3) { let ok = true; for (let a = -6; a <= 6 && ok; a += 0.5) for (let b = -6; b <= 6 && ok; b += 0.5) if (k.blocked(x + a, z + b)) ok = false; if (ok) at = k.toPx(x, z); }
      Object.assign(window.__lw.P, at); return { x: at.x, z: at.z };
    });
    await page.keyboard.down('d'); await page.waitForTimeout(500); await page.keyboard.up('d');
    await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w');
    const p1 = await page.evaluate(() => ({ x: window.__lw.P.x, z: window.__lw.P.z }));
    // 울타리: 북문 옆(문 틈이 아닌 곳)에서 위로 가면 울타리 앞에서 멈춤
    await page.evaluate(() => { Object.assign(window.__lw.P, window.__lw.park.toPx(6, -87)); });
    await page.keyboard.down('w'); await page.waitForTimeout(700); await page.keyboard.up('w');
    const p2 = await page.evaluate(() => window.__lw.park.toM(window.__lw.P.x, window.__lw.P.z));
    rec('L5 D 로 오른쪽·W 로 위, 공원 울타리(z -90m)에서 멈춤', p1.x - p0.x > 50 && p0.z - p1.z > 40 && p2.z > -90 && p2.z < -89, { p0, p1, p2 });
    // 앉기: 벤치 앞에서 Shift → 그 자리에 앉음, 움직이면 일어남
    const seat = await page.evaluate(() => { const k = window.__lw.park, s = k.seats.find((s) => !s.chair); Object.assign(window.__lw.P, k.toPx(s.x + s.fx * 0.8, s.z + s.fz * 0.8)); return s.id; });
    await page.keyboard.press('Shift'); await page.waitForTimeout(200);
    const sat = await page.evaluate(() => window.__lw.P.sit);
    await page.keyboard.down('s'); await page.waitForTimeout(300); await page.keyboard.up('s');
    const stood = await page.evaluate(() => window.__lw.P.sit);
    rec('L10 벤치 앞에서 Shift 면 앉고, 움직이면 일어남', sat === seat && stood === null, { seat, sat, stood });
    // 땅에 앉기 → 눕기 → Space 일어나기 → 점프
    await page.evaluate(() => { Object.assign(window.__lw.P, window.__lw.park.toPx(-30, -50)); });
    await page.keyboard.press('Shift'); await page.waitForTimeout(150); const g1 = await page.evaluate(() => window.__lw.P.gp);
    await page.keyboard.press('Shift'); await page.waitForTimeout(150); const g2 = await page.evaluate(() => window.__lw.P.gp);
    await page.keyboard.press('Space'); await page.waitForTimeout(150); const g0 = await page.evaluate(() => window.__lw.P.gp);
    await page.keyboard.press('Space'); await page.waitForTimeout(120); const ah = await page.evaluate(() => window.__lw.P.ah);
    rec('L11 Shift 땅에 앉기 → 눕기, Space 로 일어나고 다시 Space 면 점프', g1 === 1 && g2 === 2 && g0 === 0 && ah > 0.2, { g1, g2, g0, ah });
    await page.waitForTimeout(800);
    // 그네: 앉아서 W 를 누르면 흔들림
    const sw = await page.evaluate(() => { const s = window.__lw.D.swings.find((q) => q.kind === 'swing'); Object.assign(window.__lw.P, window.__lw.park.toPx(s.x + Math.sin(s.ry) * 1.2 - Math.cos(s.ry) * 0.72, s.z + Math.cos(s.ry) * 1.2 + Math.sin(s.ry) * 0.72)); return 1; });
    await page.keyboard.press('Shift'); await page.waitForTimeout(150); const ss = await page.evaluate(() => window.__lw.P.sit);
    await page.keyboard.down('w'); await page.waitForTimeout(2000); await page.keyboard.up('w'); const sa = await page.evaluate(() => window.__lw.P.sa);
    await page.keyboard.press('Shift'); await page.waitForTimeout(150);
    rec('L12 그네 앞 Shift 면 그네에 앉고 W 로 흔들림', sw && /^sw:/.test(ss || '') && Math.abs(sa) > 0.2, { ss, sa });
    await page.evaluate(() => { const P = window.__lw.P; P.fly = null; P.gp = 0; P.downT = 0; P.sit = null; P.seat = null; P.ah = 0; P.vy = 0; });
    // 자전거: 옆에서 Shift 로 타고 W 로 달리고 Shift 로 내림
    await page.evaluate(() => { const b = window.__lw.play.bikes[3]; b.x = -26; b.z = -50; b.h = 0; Object.assign(window.__lw.P, window.__lw.park.toPx(-25.2, -50)); });
    await page.keyboard.press('Shift'); await page.waitForTimeout(150); const bk = await page.evaluate(() => window.__lw.P.bike);
    await page.keyboard.down('w'); await page.waitForTimeout(800); await page.keyboard.up('w'); const v = await page.evaluate(() => window.__lw.P.v);
    await page.keyboard.press('Shift'); await page.waitForTimeout(150); const off = await page.evaluate(() => window.__lw.P.bike);
    rec('L13 자전거 옆 Shift 면 타고, W 로 달리고, Shift 로 내림', bk === 3 && v > 1 && off == null, { bk, v, off });
    // 왼쪽 위 접속자 목록·왼쪽 아래 채팅
    const ui = await page.evaluate(() => { const p = document.getElementById('people'), c = document.getElementById('chat').getBoundingClientRect(); return { txt: p.hidden ? '' : p.textContent, top: p.getBoundingClientRect().top, chatBottom: innerHeight - c.bottom }; });
    rec('L14 왼쪽 위에 Online 목록(내 이름), 채팅은 왼쪽 아래', /Online \d/.test(ui.txt) && ui.top < 40 && ui.chatBottom < 40, ui);
    // 이모트: E → 1 = 손 인사, 움직이면 끝
    await page.keyboard.press('e'); await page.keyboard.press('1'); await page.waitForTimeout(100); const em = await page.evaluate(() => window.__lw.P.em);
    await page.keyboard.press('r'); await page.keyboard.press('3'); await page.waitForTimeout(100); const dn = await page.evaluate(() => window.__lw.P.em);
    await page.keyboard.down('a'); await page.waitForTimeout(200); await page.keyboard.up('a'); const em2 = await page.evaluate(() => window.__lw.P.em);
    rec('L15 E·숫자로 이모트, R·숫자로 댄스, 움직이면 끝', em === 'wave' && dn === 'robot' && em2 === null, { em, dn, em2 });
    // 연못: 물가에서 물 쪽으로 점프하면 수영, Space 로 나오면 털기
    await page.evaluate(() => { const q = window.__lw.D.pond, P = window.__lw.P; Object.assign(P, window.__lw.park.toPx(q.x, q.z + q.rz + q.rim + 0.9)); P.ry = -Math.PI / 2; });
    await page.keyboard.down('w'); await page.keyboard.press(' '); await page.waitForTimeout(900); await page.keyboard.up('w'); const sw1 = await page.evaluate(() => window.__lw.P.water);
    await page.keyboard.down('s'); await page.waitForTimeout(1500); await page.keyboard.up('s');
    await page.keyboard.press(' '); await page.waitForTimeout(1000); const sw2 = await page.evaluate(() => [window.__lw.P.water, window.__lw.P.shakeT > 0]);
    rec('L16 연못에 점프해 들어가 수영, 물가에서 Space 로 나와 털기', sw1 === 'pond' && sw2[0] === null && sw2[1], { sw1, sw2 });
    // 신고·차단: 접속자 목록을 펼치고 ⋯ → 차단만 → 사람·채팅이 사라지고, 차단 목록에서 풀면 돌아온다
    const until = (f) => page.waitForFunction(f, null, { timeout: 10000 }).catch(() => {});
    await page.locator('#people').click({ position: { x: 30, y: 12 } }); await page.waitForTimeout(700);
    await page.locator('#people [data-rp="u0"]').click(); await page.locator('.w-report input[value=abuse]').check(); await page.fill('.w-report textarea', 'wasd');
    await page.locator('.w-report button[type=submit]').click(); await until(() => window.__lw.others.size === 0);
    const rb = await page.evaluate(() => ({ n: window.__lw.others.size, chat: document.querySelector('.chat-log').textContent, block: window.__fdb.docs['connect_blocks/u1/u/u0'], rep: Object.entries(window.__fdb.docs).filter(([k]) => /^wae_reports\//.test(k)).map(([, v]) => v) }));
    await page.locator('.w-report .w-btn').click(); await page.waitForTimeout(700);
    await page.locator('#people .pp-more[data-rp]').click(); await page.locator('.w-report .who .w-btn').click(); await until(() => window.__lw.others.size === 1);
    const back = await page.evaluate(() => window.__lw.others.size); await page.locator('.w-report .w-primary').click();
    rec('L17 ⋯ → 신고 + 차단: wae_reports·connect_blocks 에 저장, 그 사람 몸·채팅이 사라지고, 차단을 풀면 다시 보임',
      rb.n === 0 && !/James/.test(rb.chat) && rb.block?.name === 'James' && rb.rep.length === 1 && rb.rep[0].app === 'light' && rb.rep[0].target === 'u0' && rb.rep[0].note === 'wasd' && back === 1 && !errors.length, { rb, back, errors });
    await signOut(page);
    for (const end = Date.now() + 20000; Date.now() < end;) { if (await gateShown(page).catch(() => false)) break; await page.waitForTimeout(400); }
    rec('L6 로그아웃 → POST /api/logout, 로그인 화면', reqs.includes('POST /api/logout') && await gateShown(page), { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/');
    for (const end = Date.now() + 20000; Date.now() < end;) { if (await gateShown(page).catch(() => false)) break; await page.waitForTimeout(300); }
    const g = await gateShown(page);
    rec('L7 세션 없음 → 로그인 화면(손님 입장 없음: /api/guest 를 안 부름)', g && !reqs.includes('POST /api/guest') && !(await page.evaluate(() => !!window.__lwReady)) && !errors.length, { g, reqs, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(2500); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    const calls = await s.page.evaluate(() => window.__fb?.calls || []);
    rec('L8 인증 서버 장애 → 로그아웃으로 보지 않음(Firebase 로그아웃 없음, 게이트 없음)', !calls.includes('signOut') && !(await gateShown(s.page)), { calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8783/light/?name=Tester');
    await page.waitForFunction(() => window.__lwReady, null, { timeout: 20000 }).catch(() => {});
    await page.click('#lbMic'); await page.click('#lbGo'); await page.waitForTimeout(500);
    rec('L9 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 로컬 데모로 입장',
      reqs.length === 0 && !errors.length && await page.evaluate(() => !!window.__lw && window.__lw.P && document.getElementById('lobby').hidden), { reqs, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    // 3D 쪽은 무거워 HTML 만 보고 스크립트는 막는다
    await page.route('**/js/main.js', (r) => (r.request().url().includes('/light/') ? r.fallback() : r.abort()));
    await page.goto(base + '/'); await page.waitForFunction(() => window.__lwReady, null, { timeout: 20000 }).catch(() => {});
    await page.fill('#lbName', 'Savanah'); await page.click('#lb3D'); await page.waitForURL(origin + '/', { waitUntil: 'commit' }).catch(() => {});
    await page.waitForSelector('#lb2D', { state: 'attached' }); const up = await page.evaluate(() => [localStorage.getItem('epw.name'), document.querySelector('#lb2D').href]);
    await page.goto(up[1]); await page.waitForFunction(() => window.__lwReady, null, { timeout: 20000 }).catch(() => {});
    const back = await page.evaluate(() => [location.pathname, document.getElementById('lbName').value]);
    rec('L10 2D/3D 스위치: 2D 로비 → / (3D) → /light/, 치던 이름이 그대로', up[0] === 'Savanah' && back[0] === '/light/' && back[1] === 'Savanah', { up, back, errors }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
