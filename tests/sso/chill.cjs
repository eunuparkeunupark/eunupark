// EP Chill SSO + 손님 입장 + Firestore(chill_rooms/{rid}·call·call_signals) 브라우저 테스트
// Firestore 는 lightworld.cjs 와 같은 페이지 안 메모리 가짜. 캠·마이크는 가짜 장치.
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, signOut } = require('./ui.cjs');
const base = 'http://chill.eunupark.com:8784';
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
async function setup(ctx, { session, authDown, seed }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  if (seed) await page.addInitScript(seed);
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['chill.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = (b, status = 200) => r.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/guest') return J({ uid: 'guest_ab12cd', customToken: 'GT' });
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' };
const RID = 'abcd2345efgh';
const SEED = () => { const now = Date.now(); window.__seed = {
  'chill_rooms/abcd2345efgh': { owner: 'z9', created: now - 60000 },
  'chill_rooms/abcd2345efgh/call/z9': { sess: 'zz', mic: false, cam: false, at: now - 50000, name: 'Jason', photo: '', ts: now + 120000 },
  'chill_rooms/abcd2345efgh/call/old': { sess: 'yy', mic: true, cam: false, at: now - 90000, name: 'Gone', photo: '', ts: now - 60000 },
}; };
const LOBBY = () => { const now = Date.now(); window.__seed = {
  'chill_rooms/live2345aaaa': { owner: 'z1', created: now - 900000, name: 'Friday', locked: false, n: 3, since: now - 12 * 60000 - 5000, ts: now, hostName: 'Jason' },
  'chill_rooms/lock2345bbbb': { owner: 'z2', created: now - 90000, name: '', locked: true, n: 2, since: now - 30000, ts: now, hostName: 'Mina' },
  'chill_rooms/lock2345bbbb/secret/pin': { pin: '1234' },
  'chill_rooms/dead2345cccc': { owner: 'z3', created: now - 900000, name: 'Old', locked: false, n: 2, since: now - 900000, ts: now - 300000, hostName: 'X' },
  'chill_rooms/zero2345dddd': { owner: 'z4', created: now - 900000, name: 'Empty', locked: false, n: 0, since: 0, ts: now, hostName: 'Y' },
}; };
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('#lobby .room')].map((b) => ({ r: b.dataset.r, t: b.innerText.replace(/\s+/g, ' ').trim(), lock: !!b.querySelector('.rm-t svg') })));
const writes = (page) => page.evaluate(() => window.__fb.writes);
const tiles = (page) => page.evaluate(() => [...document.querySelectorAll('#grid .tile')].map((t) => ({ u: t.dataset.u, name: t.querySelector('.t-head b')?.textContent, crown: !!t.querySelector('.crown'), muted: !!t.querySelector('.t-mute svg') })));
const ready = (page) => page.waitForFunction(() => window.__chill, null, { timeout: 20000 }).catch(() => {});
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP chill.eunupark.com 127.0.0.1', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext({ viewport: { width: 432, height: 768 } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U }, seed: LOBBY });
    await page.goto(base + '/');
    await ready(page);
    await page.waitForSelector('#lobby .room', { timeout: 5000 }).catch(() => {});
    const cs0 = await cards(page);
    const ui0 = await page.evaluate(() => ({ enter: getComputedStyle(document.getElementById('enter')).display, mic: getComputedStyle(document.getElementById('bMic')).display, fab: !!document.getElementById('newRoom') }));
    rec('C0 주소만 열면 로비: 통화 중인 방만(인원 0·2분 넘게 안 갱신된 방 빼고) 방 이름(없으면 "<방장>\'s room")·방장·인원·통화 시간·잠긴 방 자물쇠, 입장 카드·마이크 버튼 없음, + 새 방',
      cs0.length === 2 && cs0[0].r === 'live2345aaaa' && /Friday/.test(cs0[0].t) && /Jason/.test(cs0[0].t) && /\b3\b/.test(cs0[0].t) && /12 min/.test(cs0[0].t) && !cs0[0].lock
      && /Mina's room/.test(cs0[1].t) && cs0[1].lock && ui0.enter === 'none' && ui0.mic === 'none' && ui0.fab && !errors.length, { cs0, ui0, errors });
    const calls0 = await page.evaluate(() => window.__fb.calls.slice());
    await page.click('#newRoom');
    await page.waitForURL(/\?r=/, { timeout: 5000 }).catch(() => {});
    await ready(page); await page.waitForTimeout(400);
    const st = await page.evaluate(() => ({ calls: window.__fb.calls, rid: new URLSearchParams(location.search).get('r'), name: document.querySelector('#enter [name=name]').value, dis: document.querySelector('#enter [name=name]').disabled, shown: !document.getElementById('enter').hidden }));
    const room = await page.evaluate((r) => window.__fdb.docs['chill_rooms/' + r], st.rid);
    rec('C1 세션 있음 → 커스텀 토큰 로그인, 새 방(?r= 랜덤) chill_rooms/{rid} owner = 나, 입장 카드 이름 = 세션 이름(고칠 수 없음), 들어가기 전엔 참가 표시 없음',
      calls0.includes('customToken:CT') && /^[a-z0-9]{8,24}$/.test(st.rid || '') && room && room.owner === 'u1' && st.shown && st.name === '박은우' && st.dis
      && !(await page.evaluate((r) => !!window.__fdb.docs['chill_rooms/' + r + '/call/u1'], st.rid)) && !(await gateShown(page)) && (await page.title()) === 'EP Chill' && !errors.length && !reqs.includes('POST /api/guest'), { st, room, errors, reqs });
    await page.click('#enter .en-go');
    await page.waitForFunction((r) => window.__fdb.docs['chill_rooms/' + r + '/call/u1'], st.rid, { timeout: 10000 }).catch(() => {});
    const row = await page.evaluate((r) => window.__fdb.docs['chill_rooms/' + r + '/call/u1'], st.rid);
    const tl = await tiles(page);
    await page.waitForTimeout(300);
    const sum = await page.evaluate((r) => window.__fdb.docs['chill_rooms/' + r], st.rid);
    rec('C2b 들어가면 방장이 로비 요약(n·since·ts·hostName)을 씀', sum && sum.n === 1 && sum.hostName === '박은우' && sum.since > 0 && sum.ts > 0, { sum });
    // 방 이름·잠금(방장)
    await page.fill('#rname', 'Chill night'); await page.press('#rname', 'Enter'); await page.waitForTimeout(300);
    await page.click('#bLock'); await page.waitForSelector('#pin .pin-in', { timeout: 3000 }).catch(() => {});
    await page.fill('#pin .pin-in', '12'); await page.click('#pin .en-go'); await page.waitForTimeout(200);
    const short = await page.evaluate(() => !document.getElementById('pin').hidden);
    await page.fill('#pin .pin-in', '4321'); await page.click('#pin .en-go'); await page.waitForTimeout(400);
    const lk = await page.evaluate((r) => ({ room: window.__fdb.docs['chill_rooms/' + r], pin: window.__fdb.docs['chill_rooms/' + r + '/secret/pin'], closed: document.getElementById('pin').hidden, icon: document.getElementById('bLock').classList.contains('lk') }), st.rid);
    rec('C8 방장이 위 가운데 방 이름을 고치고 잠금 버튼으로 4자리 비밀번호(4자리 아니면 안 닫힘) → secret/pin, locked',
      lk.room && lk.room.name === 'Chill night' && lk.room.locked === true && lk.pin && lk.pin.pin === '4321' && short && lk.closed && lk.icon, { lk, short });
    rec('C2 Join → call/u1(sess·mic·cam·at·name·photo·ts만), 내 칸에 왕관, 아바타 이니셜',
      row && row.name === '박은우' && typeof row.sess === 'string' && Object.keys(row).sort().join(',') === 'at,cam,mic,name,photo,sess,ts'
      && tl.length === 1 && tl[0].u === 'u1' && tl[0].crown && (await avatarInitial(page)) === '박' && !errors.length, { row, tl, errors });
    await signOut(page);
    for (const end = Date.now() + 20000; Date.now() < end;) { if (reqs.includes('POST /api/logout') && await page.evaluate(() => !!window.__chill).catch(() => false)) break; await page.waitForTimeout(400); }
    await page.waitForTimeout(1000);
    const after = await page.evaluate(() => window.__fb.calls);
    rec('C3 로그아웃 → POST /api/logout, 새로고침 뒤 손님 토큰으로 다시 입장 카드', reqs.includes('POST /api/logout') && after.includes('customToken:GT'), { reqs, after }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 432, height: 768 } });
    const { page, errors } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/?r=' + RID);
    await ready(page);
    await page.click('#enter .en-go');
    await page.waitForFunction(() => document.querySelectorAll('#grid .tile').length >= 2, null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(800);
    const tl = await tiles(page);
    const w = await writes(page);
    rec('C4 링크(?r=)로 남의 방 → 방을 덮어쓰지 않음, 최근 참가자만 칸(35초 넘은 사람 없음), 방장 왕관은 owner, 음소거 표시, 신호는 call_signals 로',
      !w.some((x) => x.startsWith('set:chill_rooms/' + RID + '|')) && tl.length === 2 && tl.some((t) => t.u === 'z9' && t.name === 'Jason' && t.crown && t.muted) && tl.some((t) => t.u === 'u1' && !t.crown)
      && w.some((x) => new RegExp('^set:chill_rooms/' + RID + '/call_signals/[^|]+\\|data,from,to,ts$').test(x)) && !errors.length, { tl, w, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/?r=' + RID);
    await ready(page);
    const st = await page.evaluate(() => ({ calls: window.__fb.calls, name: document.querySelector('#enter [name=name]').value, guest: document.getElementById('account').classList.contains('guest') }));
    await page.click('#enter .en-go'); await page.waitForTimeout(300);
    const stay = await page.evaluate(() => !document.getElementById('enter').hidden);
    await page.fill('#enter [name=name]', 'Savanah'); await page.click('#enter .en-go');
    await page.waitForFunction((r) => window.__fdb.docs['chill_rooms/' + r + '/call/guest_ab12cd'], RID, { timeout: 10000 }).catch(() => {});
    const row = await page.evaluate((r) => window.__fdb.docs['chill_rooms/' + r + '/call/guest_ab12cd'], RID);
    rec('C5 세션 없음 → /api/guest 손님 토큰(게이트 없음), 이름 비면 못 들어가고 이름을 쓰면 그 이름으로 참가(chill.name 기억)',
      reqs.includes('POST /api/guest') && st.calls.includes('customToken:GT') && st.name === '' && st.guest && stay && !(await gateShown(page)) && row && row.name === 'Savanah'
      && (await page.evaluate(() => localStorage.getItem('chill.name'))) === 'Savanah' && !errors.length, { st, stay, row, reqs, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(2500); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    const calls = await s.page.evaluate(() => window.__fb?.calls || []);
    rec('C6 인증 서버 장애 → 로그아웃으로 보지 않음(Firebase 로그아웃 없음, 게이트 없음)', !calls.includes('signOut') && !(await gateShown(s.page)), { calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8784/?r=demo2345abcd&name=Tester');
    await ready(page);
    await page.click('#enter .en-go'); await page.waitForTimeout(500);
    rec('C7 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 로컬 데모로 입장',
      reqs.length === 0 && !errors.length && await page.evaluate(() => document.getElementById('enter').hidden && document.querySelectorAll('#grid .tile').length === 1), { reqs, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 432, height: 768 } });
    const { page, errors } = await setup(ctx, { session: { value: U }, seed: LOBBY });
    await page.addInitScript(() => { if (!sessionStorage.getItem('t.once')) { sessionStorage.setItem('t.once', '1'); window.__deny = /keys\/u1$/; } });
    await page.goto(base + '/');
    await ready(page);
    await page.waitForSelector('#lobby .room', { timeout: 5000 }).catch(() => {});
    await page.click('#lobby .room[data-r=lock2345bbbb]');
    await page.fill('#pin .pin-in', '0000'); await page.click('#pin .en-go'); await page.waitForTimeout(400);
    const wrong = await page.evaluate(() => !document.getElementById('pin').hidden && /\?r=/.test(location.search) === false);
    await page.evaluate(() => { window.__deny = null; });
    await page.fill('#pin .pin-in', '1234');
    const kw = page.waitForEvent('framenavigated').then(() => true);
    await page.click('#pin .en-go');
    await kw;
    await page.waitForURL(/r=lock2345bbbb/, { timeout: 5000 }).catch(() => {});
    await ready(page); await page.waitForTimeout(400);
    const pinField = await page.evaluate(() => !document.querySelector('#enter [name=pin]').hidden);
    await page.click('#enter .en-go');
    await page.waitForFunction(() => window.__fdb.docs['chill_rooms/lock2345bbbb/call/u1'], null, { timeout: 8000 }).catch(() => {});
    const key = await page.evaluate(() => ({ ok: sessionStorage.getItem('chill.ok.lock2345bbbb'), row: !!window.__fdb.docs['chill_rooms/lock2345bbbb/call/u1'] }));
    rec('C9 로비에서 잠긴 방 → 비밀번호 창(틀리면 그대로) → 맞으면 keys/{uid} 쓰고 방으로, 입장 카드에 다시 묻지 않고 참가',
      wrong && !pinField && key.ok === '1' && key.row && !errors.length, { wrong, pinField, key, errors }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
