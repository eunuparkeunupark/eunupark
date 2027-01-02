// World(EP World) SSO + Firestore(world_players·world_signals·world_chat) + 공통 셸 브라우저 테스트
// Firestore 는 페이지 안의 작은 메모리 가짜(group.cjs 와 같은 것)로 바꾼다. 3D 는 SwiftShader(WebGL)로 그린다.
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const base = 'http://world.eunupark.com:8782';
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
    const notify=D.notify=()=>{for(const s of [...D.subs])setTimeout(()=>fire(s),0)};
    const w=(op,path,data)=>{st().writes.push(op+':'+path+(data?'|'+Object.keys(data).sort().join(','):''));
      if(op==='del')delete D.docs[path];else if(op==='set')D.docs[path]=apply({},data);else{if(!(path in D.docs))throw new Error('not-found');D.docs[path]=apply(D.docs[path],data);}};
    export const getDoc=async r=>{st().reads.push(r.path);if(window.__denyGet&&window.__denyGet.test(r.path))throw Object.assign(new Error('denied'),{code:'permission-denied'});return snapDoc(r.path)};
    export const getDocs=async r=>run(r);
    export const setDoc=async(r,d,o)=>{if(window.__deny&&window.__deny.test(r.path))throw Object.assign(new Error('denied'),{code:'permission-denied'});w(o&&o.merge&&r.path in D.docs?'upd':'set',r.path,d);notify()};
    export const updateDoc=async(r,d)=>{w('upd',r.path,d);notify()};
    export const deleteDoc=async r=>{w('del',r.path);notify()};
    export const writeBatch=()=>{const ops=[];const b={set:(r,d,o)=>(ops.push(()=>w(o&&o.merge&&r.path in D.docs?'upd':'set',r.path,d)),b),update:(r,d)=>(ops.push(()=>w('upd',r.path,d)),b),delete:r=>(ops.push(()=>w('del',r.path)),b),commit:async()=>{ops.forEach(f=>f());notify()}};return b};
    export const onSnapshot=(r,cb,err)=>{if(window.__deny&&window.__deny.test(r.path)){setTimeout(()=>err&&err(Object.assign(new Error('denied'),{code:'permission-denied'})),0);return()=>{}}const s={r,cb,k:null};D.subs.add(s);setTimeout(()=>fire(s),0);return()=>D.subs.delete(s)};
    export const serverTimestamp=()=>Date.now();`,
};
async function setup(ctx, { session, authDown, seed }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.__worldLite = true; }); // (예전 잔디 끄기용, 지금은 효과 없음)
  // CI 는 3D 를 CPU 로 그려서 '중'이면 시작에 2분을 넘기기도 한다: 그래픽 '하'로 본다
  await page.addInitScript(() => { try { if (!localStorage.getItem('epw.gfx')) localStorage.setItem('epw.gfx', 'low'); } catch {} });
  if (seed) await page.addInitScript(seed);
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['world.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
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
// 다른 접속자 한 명(방금 갱신)과 지난 채팅 하나
const SEED = () => { const now = Date.now(); window.__seed = {
  'world_players/u0': { sess: 'zz', name: 'James', handle: 'james', photo: '', x: -6, z: 2, ry: 0, sit: null, ts: now + 120000 },
  'world_players/old': { sess: 'yy', name: 'Gone', handle: 'gone', photo: '', x: 0, z: 5, ry: 0, sit: null, ts: now - 50000 },
  'world_chat/m1': { uid: 'u0', name: 'James', text: '안녕', ts: now + 1200000 }, // 느린 CI 에서도 1분 안 지나게
  'world_chat/m0': { uid: 'u0', name: 'James', text: '옛날 글', ts: now - 600000 }, // 1분 지난 줄은 안 보임
};
  // James 는 진짜 접속자처럼 5초마다 ts 를 지금 시각으로 갱신한다(35초 동안 그대로면 나간 사람으로 본다. 5초씩 더하기만 하면 느린 CI 에서 타이머가 밀린 만큼 뒤처져 나간 사람이 된다)
  setInterval(() => { const D = window.__fdb, d = D?.docs['world_players/u0']; if (!d) return; d.ts = Date.now() + 120000; D.notify?.(); }, 5000);
};
// 게이트가 뜰 때까지(최대 40초). 새로고침 중에는 evaluate 가 실패하니 그냥 다시 본다
const untilGate = async (page) => { for (const end = Date.now() + 40000; Date.now() < end;) { if (await gateShown(page).catch(() => false)) return; await page.waitForTimeout(300); } };
// 집 안에서 오른쪽 위 메뉴를 눌러 보고 결과를 모은다(로비에서 간 집·공원에서 간 집 둘 다)
const homeMenu = (page) => page.evaluate(async () => {
  const $ = (i) => document.getElementById(i), vis = (i) => !!$(i) && !$(i).hidden && !!$(i).getClientRects().length /* 닫히는 0.14초 동안은 흐려지며 남아 있다 */, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = (code, k) => document.body.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true, cancelable: true })), out = {};
  if (__home.editing) __home.setEdit(false);
  out.shown = ['snapBtn', 'emoBtn', 'danceBtn', 'mic', 'setBtn'].map(vis); out.hidden = ['chatBtn', 'mapBtn', 'partyBtn', 'people'].map(vis);
  $('snapBtn').click(); out.snap = [vis('snap')]; key('Escape', 'Escape'); out.snap.push(vis('snap'));
  key('KeyC', 'c'); out.snapKey = [vis('snap')]; key('KeyC', 'c'); out.snapKey.push(vis('snap'));
  $('danceBtn').click(); out.dance = [vis('wpanel')]; key('Digit2', '2'); out.dance.push(vis('wpanel')); out.pose = __home.menu.emote.pose;
  key('KeyI', 'i'); out.set = [vis('settings')]; key('KeyI', 'i'); out.set.push(vis('settings')); $('setBtn').click(); out.set.push(vis('settings')); key('Escape', 'Escape'); out.set.push(vis('settings'));
  // 마이크: 가짜 마이크로 켜고 끈다(테스트 페이지에는 진짜 마이크가 없다). 켜면 열리고 끄면 닫혀야 한다
  const on = () => $('mic').classList.contains('on'), live = []; Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { enumerateDevices: async () => [], addEventListener() {}, getUserMedia: async () => { const c = new AudioContext(), d = c.createMediaStreamDestination(); live.push(d.stream.getTracks()[0]); return d.stream; } } });
  if (on()) $('mic').click(); key('KeyM', 'm'); await wait(500); out.mic = [on(), live.at(-1)?.readyState]; $('mic').click(); await wait(100); out.mic.push(on(), live.at(-1)?.readyState);
  const end = Date.now() + 25000; let d = 0; do { await wait(200); d = __home.camera.position.distanceTo({ x: __home.P.x, y: 1.3, z: __home.P.z }); } while (d < 4 && Date.now() < end); out.dist = Math.round(d * 10) / 10;
  return out;
});
const menuOk = (m) => m.shown.every(Boolean) && !m.hidden.some(Boolean) && [m.snap, m.snapKey, m.dance].every((v) => v.join() === 'true,false') && m.pose === 'emo:dance' && m.set.join() === 'true,false,true,false' && m.mic.join() === 'true,live,false,ended' && m.dist > 4;
const writes = (page) => page.evaluate(() => window.__fb.writes);
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP world.eunupark.com 127.0.0.1', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  // 집(W18~W22)은 worldhome.cjs 가, 두 탭이 만나는 W23 은 worldmeet.cjs 가 따로 돌린다(한 번에 다 하면 CI 러너에서 너무 오래 걸린다)
  if (process.env.WORLD_PART === 'home') {
  { const ctx = await browser.newContext({ viewport: { width: 1000, height: 600 } });
    const { page, errors } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.addInitScript(() => { Object.assign(window.__seed, { 'diary_usernames/mina': { uid: 'u9' }, 'diary_users/u9': { username: 'mina' }, 'world_homes/u9': { uid: 'u9', vis: 'all', name: '미나', look: '', bio: '<b>놀다 가세요</b>', ts: 1, data: JSON.stringify({ v: 2, walls: [], doors: [], fin: [], items: [{ t: 'sofa', x: 200, y: 200 }] }) } }); });
    await page.goto(base + '/?hometest'); await page.waitForSelector('#lbHome', { state: 'visible', timeout: 90000 });
    const ready = () => page.waitForFunction(() => window.__home && document.querySelector('#home.ready'), null, { timeout: 120000, polling: 200 });
    // 3D 를 CPU 로 그리는 동안 진짜 클릭은 몇 초씩 걸리므로 누르기는 스크립트로
    // 기다리기도 화면 프레임이 아니라 시계로(GitHub 기계에서는 건물을 다 지은 로비의 한 프레임이 몇 초라 waitForSelector 가 30초를 넘겼다). 못 찾으면 그때 화면을 남긴다
    const see = (q) => page.waitForFunction((v) => document.querySelector(v)?.getClientRects().length, q, { timeout: 90000, polling: 200 }).catch(async () => { throw new Error(`안 보임 ${q}: ` + JSON.stringify(await page.evaluate((v) => ({ cls: document.documentElement.className, there: !!document.querySelector(v), card: document.querySelector('.hd-over')?.innerText, btn: document.getElementById('lbHome')?.outerHTML, msg: document.getElementById('lbMsg')?.textContent }), q)) + errors.join()); });
    const tap = (q) => see(q).then(() => page.evaluate((v) => document.querySelector(v).click(), q));
    const gone = () => page.waitForFunction(() => !document.getElementById('home'), null, { timeout: 90000, polling: 200 });
    await tap('#lbHome'); await tap('[data-go=mine]'); await ready();
    const h0 = await page.evaluate(() => ({ n: __home.st.items.length, walls: __home.st.walls.length, edit: __home.editing, cat: __home.edit.cat, x: __home.P.x, read: window.__fb.reads.includes('world_homes/u1'), pre: !!window.__world }));
    await tap('.hm-card'); // '다른 추천': 벽과 가구가 다 된 집으로 바뀐다
    await page.waitForFunction(() => __home.st.items.length > 20 && __home.st.walls.length > 0, null, { timeout: 30000, polling: 200 });
    const hp = await page.evaluate(() => ({ n: __home.st.items.length, x: __home.P.x }));
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a' })));
    await page.waitForFunction((x) => Math.abs(__home.P.x - x) > 0.3, hp.x, { timeout: 20000, polling: 100 }).catch(() => {});
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA', key: 'a' })));
    await tap('[data-cat=Sofa]'); await tap('.hm-card[data-type]'); // 목록에서 눌러 하나 더 놓고 바로 나가도 저장되어야 한다
    const h1 = await page.evaluate(() => { return { n: __home.st.items.length, x: __home.P.x, sky: __home.camera.position.y }; });
    await tap('[data-h=back]'); await gone();
    const h2 = await page.evaluate(() => ({ lobby: document.documentElement.classList.contains('lobby'), doc: window.__fdb.docs['world_homes/u1'] }));
    await tap('#lbHome'); await tap('[data-go=mine]'); await ready(); const again = await page.evaluate(() => ({ n: __home.st.items.length, edit: __home.editing })), m1 = await homeMenu(page);
    rec('W18 로비 → 내 집으로 가기: 처음엔 빈 큰 방 + 추천이 열림, 추천을 누르면 벽·가구가 다 된 집, 꾸미는 동안에도 WASD, world_homes/u1 에 저장되어 다시 가도 그대로',
      h0.n === 0 && h0.walls === 0 && h0.edit && h0.cat === 'preset' && h0.read && !h0.pre && h1.n === hp.n + 1 && h1.sky > 6 && Math.abs(h1.x - hp.x) > 0.3 && h2.lobby && h2.doc?.uid === 'u1' && Object.keys(h2.doc).sort().join() === 'data,ts,uid' && again.n === h1.n && !again.edit && !errors.length, { h0, hp, h1, h2: { ...h2, doc: h2.doc && Object.keys(h2.doc) }, again, errors });

    rec('W21 집에서도 오른쪽 위 메뉴: 캡처·감정·댄스·마이크·설정이 보이고 버튼과 키로 열고 닫힘, 채팅·지도·파티는 숨김, 뒤에서 보는 카메라는 벽 앞에서도 4m 넘게 떨어짐', menuOk(m1) && !errors.length, { m1, errors });

    // 집 설정: 아이디 칸은 없고(EP 아이디를 그대로 보여 줌) 공개 범위만 저장, 가구는 그대로
    await tap('[data-h=set]'); await see('.hd-seg'); const card = await page.evaluate(() => ({ text: document.querySelector('.hd-card').innerText, id: !!document.querySelector('.hd-card input') }));
    const said = () => page.waitForFunction(() => document.querySelector('.hd-msg')?.textContent, null, { timeout: 60000, polling: 100 }).then((r) => r.jsonValue());
    await tap('.hd-go'); const pickVis = await said(); await tap('[data-v=friends]'); await tap('.hd-go'); await page.waitForFunction(() => !document.querySelector('.hd-over'), null, { timeout: 60000, polling: 100 });
    const me = await page.evaluate(() => ({ home: { ...window.__fdb.docs['world_homes/u1'], data: window.__fdb.docs['world_homes/u1'].data.length }, ids: Object.keys(window.__fdb.docs).filter((k) => k.startsWith('world_ids/')) }));
    await tap('[data-h=back]'); await gone();
    // 남의 집: 없는 아이디 · 못 들어가는 집 · 열린 집(보기만, 왼쪽 위에 이름·소개) · 문을 닫으면 나감
    await tap('#lbHome'); await tap('[data-go=visit]'); await see('[name=visit]');
    const find = (id) => page.evaluate((v) => { const f = document.querySelector('[name=visit]'); f.value = v; f.form.querySelector('.hd-msg').textContent = ''; f.form.requestSubmit(); }, id);
    await find('nobody'); const none = await said(); await page.evaluate(() => { window.__denyGet = /world_homes\/u9/; }); await find('mina'); const closed = await said();
    await page.evaluate(() => { window.__denyGet = null; }); await find('@Mina'); await ready();
    const v = await page.evaluate(() => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', key: 'b' })); return { who: document.querySelector('.hm-who').innerText, html: document.querySelector('.hm-who p').children.length, edit: __home.editing || !!document.querySelector('[data-h=edit]'), n: __home.st.items.length, wrote: window.__fb.writes.filter((w) => w.includes('u9') && !w.includes('world_homes/u9/here/u1')), here: Object.keys(localStorage).filter((k) => k.includes('u9')) }; });
    // 같은 집에 있는 사람: 집주인과 다른 손님이 보이고, 다른 집에 있는 사람·공원에 있는 사람은 안 보인다
    const until = (f, a) => page.waitForFunction(f, a, { timeout: 60000, polling: 200 }).then(() => true, () => false);
    await page.evaluate(() => { const D = window.__fdb, row = (name, x, z, o) => ({ sess: 'h' + name, name, handle: '', photo: '', x, z, ry: 0, sit: null, ts: Date.now() + 120000, ...o }); Object.assign(D.docs, { 'world_homes/u9/here/u9': row('미나', 6, 4), 'world_homes/u9/here/u7': row('<b>준</b>', 7, 5, { look: { a: 1 } }), 'world_homes/u8/here/u6': row('다른 집', 6, 4) }); D.notify();
      window.__hereT = setInterval(() => { for (const u of ['u9', 'u7']) { const d = D.docs['world_homes/u9/here/' + u]; if (d) d.ts = Date.now() + 120000; } D.notify(); }, 5000); });
    const met = await until(() => __home.meet.others.size === 2 && document.querySelectorAll('.hm-list2 button').length === 2);
    const m = await page.evaluate(async () => { const D = window.__fdb, H = __home, names = [...document.querySelectorAll('.hm-list2 span')].map((e) => e.textContent).sort(), before = window.__fb.writes.length;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' })); const i = document.querySelector('.hm-chat input'), open = H.meet.chat.open; i.value = '안녕하세요'; i.form.requestSubmit(); await new Promise((r) => setTimeout(r, 300));
      return { names, html: document.querySelectorAll('.hm-list2 span b').length, mine: D.docs['world_homes/u9/here/u1']?.sess, open, log: document.querySelector('.hm-chat .chat-log').textContent, bub: document.querySelectorAll('.hm-bubs .bub').length, chatWrites: window.__fb.writes.slice(before).filter((w) => /world_chat/.test(w)), inScene: [...H.meet.others.values()].every((o) => { let q = o.av.g; while (q.parent) q = q.parent; return q === H.scene; }) }; });
    // 집주인이 가구를 바꾸면 따라 바뀌고, 나간 사람은 사라진다
    await page.evaluate(() => { const D = window.__fdb; D.docs['world_homes/u9'].data = JSON.stringify({ v: 2, walls: [], doors: [], fin: [], items: [{ t: 'sofa', x: 200, y: 200 }, { t: 'armchair', x: 400, y: 300 }] }); delete D.docs['world_homes/u9/here/u7']; D.notify(); });
    m.follow = await until(() => __home.st.items.length === 2 && __home.items.size === 2 && __home.meet.others.size === 1 && document.querySelectorAll('.hm-list2 button').length === 1);
    await page.evaluate(() => { clearInterval(window.__hereT); delete window.__fdb.docs['world_homes/u9']; window.__fdb.notify(); }); await gone(); m.left = await until(() => !window.__fdb.docs['world_homes/u9/here/u1']);
    rec('W22 같은 집에서 만나기: 집주인·다른 손님이 보이고(다른 집 사람은 안 보임) 왼쪽 목록에 이름, 내 접속 표시는 그 집에만, 채팅은 말풍선으로 뜨고 서버에 안 남음, 집주인이 바꾼 가구가 따라 바뀜, 나가면 접속 표시 지움',
      met && m.names.join() === '미나,＜b＞준＜/b＞' && !m.html && !!m.mine && m.open && /안녕하세요/.test(m.log) && m.bub === 1 && !m.chatWrites.length && m.inScene && m.follow && m.left && !errors.length, { met, m, errors });
    const out2 = await page.evaluate(() => document.documentElement.className);
    rec('W19 집 설정·놀러 가기: 집 아이디를 따로 안 만들고 EP 아이디(@eunu.k)를 씀, 공개 범위 저장(가구 그대로), 없는·닫힌 집 안내, 열린 집은 보기만 하고 왼쪽 위에 이름·아이디·소개, 문을 닫으면 로비로',
      /@eunu\.k/.test(card.text) && !card.id && /골라 주세요/.test(pickVis) && !('id' in me.home) && me.home.vis === 'friends' && me.home.data > 100 && !me.ids.length && /없어요/.test(none) && /들어갈 수 없는/.test(closed) && /미나/.test(v.who) && /@mina/.test(v.who) && /<b>놀다 가세요<\/b>/.test(v.who) && !v.html && !v.edit && v.n === 1 && !v.wrote.length && !v.here.length && /lobby/.test(out2) && !errors.length, { card, pickVis, me, none, closed, v, out2, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 900, height: 560 } });
    const { page, errors } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/?enter&hometest'); await page.waitForFunction(() => window.__world?.P && window.__fdb.docs['world_players/u1'], null, { timeout: 180000, polling: 300 });
    const at = (k) => page.evaluate((k) => ({ k, me: !!window.__fdb.docs['world_players/u1'], cls: document.documentElement.className, open: __world.panel.isOpen, off: __world.controls.off, seen: __world.net.remote.size, P: [__world.P.x, __world.P.z].map((v) => Math.round(v * 10) / 10) }), k);
    await page.evaluate(() => { __world.P.x = 1.9; __world.P.z = -8.3; }); await page.waitForSelector('#wpanel [data-go=mine]', { state: 'attached', timeout: 120000 }); const p0 = await at('원 위');
    await page.evaluate(() => document.querySelector('[data-go=mine]').click()); await page.waitForFunction(() => window.__home && document.querySelector('#home.ready'), null, { timeout: 120000, polling: 200 }); const p1 = await at('집'), m2 = await homeMenu(page);
    await page.evaluate(() => document.querySelector('[data-h=back]').click()); await page.waitForFunction(() => !document.getElementById('home') && window.__fdb.docs['world_players/u1'], null, { timeout: 60000, polling: 200 }); await page.waitForTimeout(1500); const p2 = { ...await at('돌아옴'), set: await page.evaluate(async () => { document.getElementById('setBtn').click(); const s = document.getElementById('settings'), on = !s.hidden; s.querySelector('[data-b=back]').click(); return [on, s.hidden]; }) };
    rec('W20 공원의 초록 원(집 가기): 올라서면 고르는 창, 집에 있는 동안은 공원 접속에서 빠지고 돌아오면 원 옆에서 다시 이어짐', p0.open && p0.me && p1.off && !p1.me && !p1.seen && /home/.test(p1.cls) && p2.me && p2.seen === 1 && !p2.off && !p2.open && !/lobby|home|away/.test(p2.cls) && p2.P[1] > -7 && menuOk(m2) && p2.set.join() === 'true,true' && !errors.length, { p0, p1, m2, p2, errors }); await ctx.close(); }
  } else if (process.env.WORLD_PART === 'meet') {
  // 두 사람이 실제로 P2P 로 만난다(데모 저장소 = 같은 브라우저의 탭끼리). 3D 는 그리지도, 무늬를 올리지도 않는다: GPU 없는 CI 기계는 창밖 공원을 찍을 때 무늬를 올리느라 한 번에 15~90초씩 멈춰(재 봄) 그동안 연결 신호를 못 받았다
  { const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } }), errors = [];
    await ctx.addInitScript(() => { localStorage.setItem('epw.gfx', 'low'); localStorage.setItem('epw.mic', '0'); for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'texImage2D', 'texSubImage2D', 'generateMipmap']) WebGL2RenderingContext.prototype[k] = () => {}; });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const until = (p, f, a, ms = 60000) => p.waitForFunction(f, a, { timeout: ms, polling: 200 }).then(() => true, () => false);
    // 여기까지 못 오면 나머지는 뜻이 없으니 그때 화면 상태를 남기고 멈춘다(느린 CI 기계에서는 로비·집을 짓는 데 1분 넘게 걸리기도 한다)
    const need = async (p, what, f, a) => { await p.bringToFront(); if (!await until(p, f, a, 120000)) throw new Error(`W23 ${what}: ` + JSON.stringify(await p.evaluate(() => ({ cls: document.documentElement.className, home: document.querySelector('#home')?.className, card: document.querySelector('.hd-over')?.innerText, msg: document.getElementById('lbMsg')?.textContent, btn: !!document.querySelector('#lbHome')?.getClientRects().length })).catch((e) => e.message)) + errors.join()); };
    const tap = async (p, q) => { await need(p, q, (v) => document.querySelector(v)?.getClientRects().length, q); await p.evaluate((v) => document.querySelector(v).click(), q); };
    const open = async (name) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(`http://127.0.0.1:${new URL(base).port}/?hometest&name=${name}`); await need(p, '로비', () => document.querySelector('#lbHome')?.getClientRects().length); return p; }, inHome = (p) => need(p, '집', () => window.__home && document.querySelector('#home.ready'));
    const A = await open('mina');
    await tap(A, '#lbHome'); await tap(A, '[data-go=mine]'); await inHome(A); await A.evaluate(() => __home.setEdit(false)); await tap(A, '[data-h=set]'); await tap(A, '[data-v=all]'); await tap(A, '.hd-go'); await until(A, () => !document.querySelector('.hd-over'));
    const B = await open('jun'); await tap(B, '#lbHome'); await tap(B, '[data-go=visit]'); await until(B, () => document.querySelector('[name=visit]')); await B.evaluate(() => { const f = document.querySelector('[name=visit]'); f.value = 'mina'; f.form.requestSubmit(); }); await inHome(B);
    const p2p = () => [...__home.meet.net.remote.keys()].filter((u) => __home.meet.net.via(u) === 'p2p').length === 1, r = { p2p: await Promise.all([A, B].map((p) => until(p, p2p, null, 120000))) };
    await B.evaluate(() => { __home.P.x = 3; __home.P.z = 3; const f = document.querySelector('.hm-chat form'); f.firstElementChild.value = '왔어!'; f.requestSubmit(); });
    await A.bringToFront(); r.moved = await until(A, () => [...__home.meet.others.values()].some((o) => Math.hypot(o.x - 3, o.z - 3) < 0.5)); r.said = await until(A, () => /jun: 왔어!/.test(document.querySelector('.hm-chat .chat-log').textContent));
    // 손님 화면이 언제 무엇이었고 언제 멈췄는지(느린 CI 에서 실패하면 까닭을 보려고)
    await B.evaluate(() => { const L = window.__log = [], t0 = performance.now(), sec = (t) => ((t - t0) / 1000).toFixed(1); let last = t0, was = ''; setInterval(() => { const n = performance.now(), q = [document.documentElement.className, document.querySelector('#home')?.className ?? '집 없음', document.hidden ? '가려짐' : ''].join('|'); if (n - last > 1500) L.push(`멈춤 ${sec(last)}~${sec(n)}`); if (q !== was) { was = q; L.push(sec(n) + ' ' + q); } last = n; }, 100); });
    await tap(A, '[data-h=set]'); await tap(A, '[data-v=only]'); await tap(A, '.hd-go'); await until(A, () => !document.querySelector('.hd-over')); await B.bringToFront();
    [r.out, r.alone] = await Promise.all([until(B, () => !document.getElementById('home'), null, 120000), until(A, () => __home.meet.others.size === 0, null, 120000)]);
    if (!r.out || !r.alone) r.at = await Promise.all([A, B].map((p) => p.evaluate(() => ({ log: window.__log, toast: document.querySelector('.hm-toast')?.textContent, vis: Object.values(JSON.parse(localStorage['epworld:kv:world_homes'] || '{}')).map((h) => h.vis), here: window.__home?.meet.others.size })).catch((e) => e.message)));
    rec('W23 두 탭이 한 집에서 P2P 로 만남: 움직인 자리·채팅이 바로 보이고, 집주인이 "나만" 으로 바꾸면 손님은 나가고 혼자 남음', r.p2p.every(Boolean) && r.moved && r.said && r.out && r.alone && !errors.length, { r, errors }); await ctx.close(); }
  } else {
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/'); await page.waitForTimeout(3500);
    // 입장 로비: 공원 대신 로비(이름 칸은 빈칸 + 회색 안내, 캐릭터 수정 → 꾸미기 탭), 들어가기 전에는 접속 표시 없음
    await page.waitForSelector('#lbGo', { state: 'visible', timeout: 60000 }).catch(() => {});
    const lb = await page.evaluate(() => ({ shown: document.documentElement.classList.contains('lobby') && !document.getElementById('lobby').hidden, name: document.getElementById('lbName')?.value, ph: document.getElementById('lbName')?.placeholder, pre: !!window.__fdb.docs['world_players/u1'], fs: !document.getElementById('fs').hidden && document.getElementById('fs').nextElementSibling.id === 'account' }));
    await page.click('#lbEdit').catch(() => {}); await page.waitForFunction(() => !document.getElementById('lbEditor').hidden && document.querySelectorAll('.lk-card').length > 0, null, { timeout: 60000, polling: 200 }).catch(() => {});
    const ed = await page.evaluate(() => ({ editor: !document.getElementById('lbEditor').hidden, tabs: document.querySelectorAll('.lk-tabs button').length, cards: document.querySelectorAll('.lk-card').length }));
    await page.click('#lbBack').catch(() => {}); await page.waitForTimeout(300);
    await page.click('#lbGo').catch(() => {});
    await page.waitForFunction(() => !!window.__world && !document.documentElement.classList.contains('lobby'), null, { timeout: 240000, polling: 200 }).catch(() => {}); await page.waitForTimeout(1500);
    rec('W15 처음엔 입장 로비(이름 칸은 비어 있고 회색 "이름 입력", 비우고 들어가면 세션 이름, 접속 표시 없음, 전체화면 버튼 있음), 캐릭터 수정 → 탭 6개(머리·얼굴·상의·외투·하의·장신구)·카드, 입장하면 공원',
      lb.shown && lb.name === '' && lb.ph === '이름 입력' && !lb.pre && lb.fs && ed.editor && ed.tabs === 6 && ed.cards > 0 && await page.evaluate(() => !!window.__world && !document.documentElement.classList.contains('lobby')), { lb, ed });
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const title = await page.title(); const logo = await page.evaluate(() => document.querySelector('.w-logo')?.textContent);
    rec('W1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, 탭 제목 World, 3D 공원 시작',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && title === 'World' && /World/.test(logo || '') && await page.evaluate(() => !!window.__world) && !errors.length, { calls: fb.calls, ini, title, logo, errors });
    const me = await page.evaluate(() => window.__fdb.docs['world_players/u1']);
    rec('W2 접속 표시 → world_players/u1 에 이름(세션)·EP 아이디(목록에도 @아이디)·세션 id·위치·ts',
      me && me.name === '박은우' && me.handle === 'eunu.k' && /@james/.test(await page.textContent('#people')) && typeof me.sess === 'string' && typeof me.x === 'number' && typeof me.ts === 'number' && me.sit === null, { me });
    await page.waitForFunction(() => [...document.querySelectorAll('#tags .tag')].some((t) => /James/.test(t.textContent)), null, { timeout: 30000, polling: 300 }).catch(() => {}); // 느린 CI 는 이름표가 늦게 붙는다
    const others = await page.evaluate(() => ({ remote: [...window.__world.net.remote.keys()], tags: [...document.querySelectorAll('#tags .tag')].map((t) => t.textContent) }));
    rec('W3 최근에 갱신한 접속자만 공원에 보임(이름표는 이름만 James, @아이디 없음), 35초 넘은 사람은 안 보임, uid 가 작은 상대에게 P2P 제안(신호 보냄)',
      JSON.stringify(others.remote) === '["u0"]' && others.tags.some((t) => t === 'James') && !others.tags.some((t) => /@/.test(t)) && !others.tags.some((t) => /Gone/.test(t))
      && (await writes(page)).some((w) => /^set:world_signals\/[^|]+\|data,from,to,ts$/.test(w)), { others, w: await writes(page) });
    const log0 = await page.evaluate(() => document.querySelector('.chat-log').textContent);
    await page.keyboard.press('Enter'); await page.keyboard.type('하이용'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    const chat = await page.evaluate(() => Object.entries(window.__fdb.docs).filter(([k]) => /^world_chat\//.test(k)).map(([, v]) => v));
    const log = await page.evaluate(() => document.querySelector('.chat-log').textContent);
    rec('W4 채팅: 1분 안 지난 메시지만 보임, Enter → 입력 → Enter 면 world_chat 에 uid·이름·글 저장, 창에 표시',
      /James: 안녕/.test(log0) && !/옛날 글/.test(log0 + log) && chat.some((m) => m.uid === 'u1' && m.name === '박은우' && m.text === '하이용') && /박은우: 하이용/.test(log), { log0, log, chat });
    // 신고·차단: 채팅을 열면 이름 옆 ⋯ → 차단만 → 그 사람이 사라지고, 풀면 돌아온다(guard.js)
    await page.keyboard.press('Enter'); await page.waitForSelector('#people .pp-rp[data-uid=u0]', { timeout: 20000 }).catch(() => {});
    await page.evaluate(() => document.querySelector('#people .pp-rp[data-uid=u0]')?.click()); await page.locator('.w-report button', { hasText: '차단만' }).click();
    await page.waitForFunction(() => window.__world.net.remote.size === 0, null, { timeout: 60000, polling: 200 }).catch(() => {});
    // 차단 목록 구독이 '차단됨'을 받은 뒤에 푼다: 가짜 Firestore 는 앞 알림과 내용이 같으면 안 알려서, 느린 CI 에서 받기 전에 지우면 앱이 풀린 줄 모른다(진짜 Firestore 는 둘 다 알린다)
    await page.waitForFunction(() => [...window.__fdb.subs].some((x) => x.r.path === 'connect_blocks/u1/u' && /u0/.test(x.k || '')), null, { timeout: 60000, polling: 200 }).catch(() => {});
    const bl = await page.evaluate(() => ({ n: window.__world.net.remote.size, doc: window.__fdb.docs['connect_blocks/u1/u/u0'], log: document.querySelector('.chat-log').textContent, dlg: !!document.querySelector('.w-report') }));
    await page.evaluate(() => { delete window.__fdb.docs['connect_blocks/u1/u/u0']; window.__fdb.notify(); });
    await page.waitForFunction(() => window.__world.net.remote.size === 1, null, { timeout: 90000, polling: 200 }).catch(() => {});
    rec('W17 채팅을 열고 이름 옆 ⋯ → 차단만: connect_blocks 에 저장, 몸·채팅이 사라지고, 풀면 돌아옴', bl.n === 0 && bl.doc?.name === 'James' && !/James/.test(bl.log) && !bl.dlg && await page.evaluate(() => window.__world.net.remote.size === 1), bl);
    await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(300);
    const p0 = await page.evaluate(() => ({ x: window.__world.P.x, z: window.__world.P.z }));
    await page.keyboard.down('w'); // 소프트웨어 렌더링은 느려서(프레임당 이동이 작다) 움직일 때까지 기다린다
    await page.waitForFunction((p0) => Math.hypot(window.__world.P.x - p0.x, window.__world.P.z - p0.z) > 1.6, p0, { timeout: 40000, polling: 200 }).catch(() => {});
    await page.keyboard.up('w');
    await page.keyboard.press('Tab'); await page.waitForTimeout(200);
    const vFront = await page.evaluate(() => window.__world.view);
    await page.keyboard.press('Tab'); await page.waitForTimeout(200);
    const p1 = await page.evaluate(() => ({ x: window.__world.P.x, z: window.__world.P.z, view: window.__world.view }));
    rec('W5 W 로 걷고 Tab 한 번에 앞, 두 번에 1인칭', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1.5 && vFront === 'front' && p1.view === 'first', { p0, p1, vFront });
    // I 설정 창: 열리고, 시야각을 110(Quake Pro) 으로 바꾸면 카메라에 반영, 다시 I 로 닫힘
    await page.keyboard.press('i'); await page.waitForTimeout(300);
    const set1 = await page.evaluate(() => { const r = document.getElementById('settings'), f = r.querySelector('[data-k=fov]'); const open = !r.hidden; f.value = 110; f.dispatchEvent(new Event('input', { bubbles: true })); return { open, txt: r.querySelector('[data-v=fov]').textContent, fov: window.__world.camera.fov, n: r.querySelectorAll('[data-k]').length }; });
    await page.keyboard.press('i'); await page.waitForTimeout(300);
    const set2 = await page.evaluate(() => { const r = document.getElementById('settings'), f = r.querySelector('[data-k=fov]'); f.value = 70; f.dispatchEvent(new Event('input', { bubbles: true })); return { closed: r.hidden, saved: JSON.parse(localStorage.getItem('epw.set') || '{}').fov }; });
    rec('W16 I → 설정 창(소리·마이크·감도·FOV…), FOV 110 = Quake Pro 가 카메라에 반영, I 로 닫힘', set1.open && set1.txt === 'Quake Pro' && set1.fov === 110 && set1.n >= 10 && set2.closed && set2.saved === 70, { set1, set2 });
    // 책상 광장 의자: Shift 로 앉고(presence 에 의자 자리), 다시 Shift 로 책상 반대쪽으로 일어남
    const sit = await page.evaluate(async () => {
      const W = window.__world, ch = W.map.benches.find((b) => b.chair), s = ch.seats[0];
      W.P.x = s.x - Math.sin(s.ry) * 0.6; W.P.z = s.z - Math.cos(s.ry) * 0.6; W.toggleSit();
      const a = W.P.sit;
      const tbl = document.getElementById('tbl'), until = async (f, ms) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 100)); };
      await until(() => !tbl.hidden && tbl.querySelectorAll('[data-a=pick]').length, 30000); // 앉으면 책상 게임 패널(게임 일곱 개)
      const games = [...tbl.querySelectorAll('[data-a=pick]')].map((b) => b.dataset.v), shown = !tbl.hidden;
      W.toggleSit();
      await until(() => tbl.hidden, 30000); // CI 는 프레임이 느려 패널이 닫히기까지 오래 걸릴 수 있다
      return { want: s.id, a, games, shown, hidden: tbl.hidden, after: W.P.sit, back: Math.hypot(W.P.x - s.x, W.P.z - s.z), sx: s.x, sz: s.z, ry: s.ry, x: W.P.x, z: W.P.z };
    });
    rec('W13 책상 의자에 Shift 로 앉고 일어나면 책상 반대쪽으로 나옴', sit.a === sit.want && sit.after === null && sit.back > 0.6 && (sit.x - sit.sx) * Math.sin(sit.ry) + (sit.z - sit.sz) * Math.cos(sit.ry) < 0, sit);
    rec('W13b 책상 의자에 앉으면 게임 고르기 패널(7개), 일어나면 닫힘', sit.shown && sit.games.join() === 'wordchain,cards,bell,omok,mafia,liar,chess' && sit.hidden, sit);
    // 잔디 한가운데: Shift 한 번 땅에 앉기, 한 번 더 눕기, Space 로 일어나기(점프하지 않음)
    await page.evaluate(() => {
      const W = window.__world, seats = W.map.benches.flatMap((b) => b.seats), cats = W.cat.cats;
      for (let x = -70; x < 30; x += 2.5) for (let z = -50; z < 50; z += 2.5) {
        if (W.map.busy(x, z, 1) || seats.some((s) => Math.hypot(s.x - x, s.z - z) < 4) || cats.some((c) => c.dist(x, z) < 6)) continue;
        W.P.x = x; W.P.z = z; return;
      }
    });
    await page.waitForTimeout(300);
    const gs = [];
    for (const k of ['Shift', 'Shift', 'Space']) { await page.keyboard.press(k); await page.waitForTimeout(250); gs.push(await page.evaluate(() => ({ g: window.__world.P.ground, y: window.__world.P.y }))); }
    rec('W14 잔디에서 Shift 앉기 → Shift 눕기 → Space 일어나기', gs[0].g === 1 && gs[1].g === 2 && gs[2].g === 0 && gs[2].y < 0.05, gs);
    // W24 직원(NPC)이 없어도 주문·신고가 된다: 카페 카운터 → 쟁반 → 자리에서 먹기, 레스토랑 종 → 주문 → 요리, 경찰청 데스크 → 신고 창. 건물은 입장한 뒤 짓는 중이라 다 지을 때까지 기다린다
    await page.waitForFunction(() => window.__world.prep.all && window.__world.cafe && window.__world.police, null, { timeout: 120000, polling: 300 }).catch(() => {});
    const ord = await page.evaluate(async () => {
      const W = window.__world, P = W.P, c = W.cafe, o = {}, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      c.add({ k: 'croissant' }); c.add({ k: 'latte' });
      for (let x = -52; x < -31 && !c.canOrder(); x += 0.5) for (let z = -94; z > -130; z -= 0.5) { P.x = x; P.z = z; if (c.canOrder()) break; }
      c.order(); o.tray = c.hasTray();
      for (let x = -50; x < -33 && !P.sit; x++) for (let z = -100; z > -122 && !P.sit; z--) { P.x = x; P.z = z; W.toggleSit(); if (P.sit && !P.sit.startsWith('cf')) P.sit = null; }
      const until = async (f) => { const e = Date.now() + 20000; while (!f() && Date.now() < e) await wait(150); return !!f(); };
      o.food = await until(() => c.canEat()); P.sit = null; await wait(300);
      P.x = 41; P.z = -118.3; W.toggleSit(); o.rs = P.sit; window.__rest.ring(); window.__rest.order(['steak']); o.dish = await until(() => W.rest.canEat()); P.sit = null;
      W.police.open(); o.police = /신고 1\/3/.test(document.getElementById('wpanel').textContent); W.panel.close(); return o;
    });
    rec('W24 직원 없이도 카페 주문(쟁반 → 자리에서 먹기)·레스토랑 주문(종 → 요리)·경찰청 신고 창', ord.tray && ord.food && ord.rs === 'rs:0:0' && ord.dish && ord.police, ord);
    await signOut(page);
    // 로그아웃 뒤 새로고침된다: 새로고침 중에는 evaluate 가 실패하니 게이트가 보일 때까지 다시 본다(느린 CI 는 오래 걸림)
    await untilGate(page);
    rec('W6 로그아웃 → POST /api/logout 후 로그인 화면', reqs.includes('POST /api/logout') && await gateShown(page), { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await untilGate(page);
    const gated = await gateShown(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await clickGateLogin(page); await nav;
    rec('W7 세션 없음 → 로그인 화면(게이트), 버튼이 auth 로그인으로 이동(return 포함)', gated && page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { url: page.url(), gated, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForFunction(() => localStorage.getItem('__fakeuser'), null, { timeout: 60000, polling: 200 }).catch(() => {}); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await untilGate(s.page);
    await s.page.waitForFunction(() => window.__fb?.calls.includes('signOut'), null, { timeout: 30000, polling: 200 }).catch(() => {});
    const fb = await s.page.evaluate(() => window.__fb);
    rec('W8 다른 곳에서 로그아웃 → 새로고침하면 Firebase 로그아웃 + 로그인 화면', fb.calls.includes('signOut') && await gateShown(s.page), { calls: fb.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500);
    rec('W9 인증 서버 장애 → 로그아웃으로 보지 않음(로그인 게이트 없음)', !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8782/?enter&name=Tester'); await page.waitForTimeout(3000);
    await page.waitForFunction(() => document.querySelector('#tags .tag.me'), null, { timeout: 20000 }).catch(() => {}); // 로딩 화면 단계 양보로 시작이 조금 늦다
    const tag = await page.evaluate(() => document.querySelector('#tags .tag.me')?.textContent);
    rec('W10 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 같은 브라우저 탭끼리 공유하는 데모',
      reqs.length === 0 && !(await gateShown(page)) && !errors.length && tag === 'Tester', { reqs, errors, tag }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const { page, errors } = await setup(ctx, { session: { value: U }, seed: () => { window.__deny = /^world_/; } });
    await page.goto(base + '/?debug&enter'); await page.waitForTimeout(3500);
    await page.waitForFunction(() => document.getElementById('dbg')?.textContent, null, { timeout: 20000 }).catch(() => {}); // 로딩 화면 단계 양보로 시작이 조금 늦다
    const st = await page.evaluate(() => ({ off: !document.getElementById('offline').hidden, dbg: document.getElementById('dbg').textContent }));
    rec('W11 Firestore 가 막히면(규칙 미게시 등) 화면에 Offline, ?debug 에 막힌 곳·오류 코드',
      st.off && /permission-denied/.test(st.dbg) && !errors.length && await page.evaluate(() => !!window.__world), { st, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const { page } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/?enter'); await page.waitForTimeout(3500);
    rec('W12 Firestore 정상이면 Offline 없음', await page.evaluate(() => document.getElementById('offline').hidden), {}); await ctx.close(); }
  }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
