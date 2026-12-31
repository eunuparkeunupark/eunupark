// Connect 테스트 둘(connect.cjs·connectcall.cjs)이 같이 쓰는 가짜 Firebase·인증 응답
const fs = require('fs');
const path = require('path');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { gateShown } = require('./ui.cjs');
// Connect 는 (옛 Diary 처럼) 로그인 전에도 피드를 보여 준다(게이트 대신 오른쪽 위 Sign in 버튼). 더 읽기·좋아요·댓글·쓰기에서 로그인 창.
// Connect: 위 탭(Ancestry·Today·Lists·Recommendation)은 로그인 게이트, 프로필(#/u/…)·글(#/e/…)·검색은 로그인 없이 보이고 오른쪽 위 Sign in 버튼.
const loggedOutView = async (page) => (await gateShown(page)) && (await page.locator('.w-avatar').count()) === 0;
const profileLoggedOut = async (page) => !(await gateShown(page)) && (await page.locator('#account button', { hasText: 'Sign in' }).count()) === 1 && (await page.locator('.w-avatar').count()) === 0;
// 가짜 데이터: 아는 사람 한 명(Johnson David, 52일 21시간 함께)
const SEED = {
  'diary_usernames/jdavid': { uid: 'u2' },
  'diary_users/u2': { username: 'jdavid', name: 'Johnson David', bio: '', avatar: null, accountType: 'anyone', commentPolicy: 'allowed', entryCount: 0, postCount: 0, listPublic: true },
  // 홈 피드: 공개 글 하나 + 친구공개 글 하나(아는 사람이라 보임) + 나만 보기(안 보임)
  'diary_entries/8000000000001a': { uid: 'u2', type: 'post', seq: 2, date: '2026-12-27', title: 'Morning walk', body: 'Coffee by the river', thumbs: [], mood: 0, visibility: 'anyone', likes: 3, views: 5, comments: 0, createdAt: Date.now() - 3600e3 },
  'diary_entries/8000000000002a': { uid: 'u2', type: 'post', seq: 1, date: '2026-12-26', title: 'Friends only note', body: 'Dinner', thumbs: [], mood: 0, visibility: 'friends', likes: 0, views: 0, comments: 0, createdAt: Date.now() - 86400e3 },
  'diary_entries/8000000000003a': { uid: 'u2', type: 'post', seq: 3, date: '2026-12-28', title: 'Secret', body: '', thumbs: [], mood: 0, visibility: 'only', likes: 0, views: 0, comments: 0, createdAt: Date.now() },
  'connect_friends/u2/u/u1': { at: 1 }, // David 가 나를 친구로 넣어 둠 → 친구공개 글이 보임
  'connect_lists/u1': { people: { u2: { secs: 52 * 86400 + 21 * 3600, days: 40, last: Date.now() - 3 * 86400e3 } } },
};
const RECS = { recs: [{ user: { id: 'u2', username: 'jdavid', name: 'Johnson David', avatar: null }, reason: { kind: 'seen', days: 4 } }] };
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[],writes:[],reads:[]}).cfg=c;return{c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const subs=[]; const saved=(()=>{try{return JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch{return null}})();
    const tok=u=>u&&Object.assign(u,{getIdToken:async()=>'IDT'});
    const auth={currentUser:tok(saved), authStateReady: async()=>{}};
    const persist=()=>{try{auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch{}};
    const fire=()=>subs.forEach(f=>f(auth.currentUser));
    export const getAuth=()=>auth; export const connectAuthEmulator=()=>{};
    export const onAuthStateChanged=(a,cb)=>{subs.push(cb);Promise.resolve().then(()=>cb(auth.currentUser));return()=>{}};
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser=tok({uid:t==='CT2'?'u2':'u1',displayName:null,email:null,photoURL:null});persist();fire();return{}};
    export const signOut=async()=>{st().calls.push('signOut');auth.currentUser=null;persist();fire()};
    export class GoogleAuthProvider{ static credential(){return{}} }
    export const signInWithPopup=async()=>{st().calls.push('popup');throw Object.assign(new Error('popup'),{code:'auth/popup-closed-by-user'})};
    export const signInWithCredential=async()=>({});`,
  'firebase-firestore.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const mem=(()=>{try{return JSON.parse(localStorage.getItem('__fakedb')||'{}')}catch{return{}}})();
    const save=()=>{try{localStorage.setItem('__fakedb',JSON.stringify(mem))}catch{}};
    const subs2=new Set(); // onSnapshot 구독
    const db={}; export const getFirestore=()=>db; export const connectFirestoreEmulator=()=>{};
    export const doc=(d,...p)=>({path:(d.path?d.path+'/':'')+p.join('/'),id:p[p.length-1]});
    export const collection=(d,...p)=>({path:(d.path?d.path+'/':'')+p.join('/')});
    const lag=()=>window.__lag?new Promise(r=>setTimeout(r,window.__lag)):null; // 느린 서버 흉내
    const deny=(v)=>{if(window.__deny?.includes(v))throw Object.assign(new Error('Missing or insufficient permissions.'),{code:'permission-denied'})}; // 게시된 규칙이 거절하는 공개범위
    export const getDoc=async(r)=>{await lag();st().reads.push(r.path);const v=mem[r.path];deny(r.path.startsWith('diary_entries/')&&v?.visibility);return{exists:()=>!!v,data:()=>v||{},id:r.id}};
    // where(==, array-contains)·orderBy·limit·startAfter 만 흉내 낸다. 값이 없는 옛 시험은 그대로 빈 목록.
    const run=(q)=>{const base=q.path||'';const n=base.split('/').length;const at=(o,k)=>k.split('.').reduce((v,x)=>v==null?v:v[x],o);
      let ks=Object.keys(mem).filter(k=>k.startsWith(base+'/')&&k.split('/').length===n+1).sort();
      let lim=Infinity;
      for(const c of q.cs||[]){if(c.t==='w')ks=ks.filter(k=>{const v=at(mem[k],c.f);return c.op==='=='?v===c.v:c.op==='array-contains'?Array.isArray(v)&&v.includes(c.v):true});
        if(c.t==='o')ks.sort((a,b)=>(at(mem[a],c.f)-at(mem[b],c.f))*(c.d==='desc'?-1:1));
        if(c.t==='s')ks=ks.slice(ks.indexOf(c.p)+1);
        if(c.t==='l')lim=c.n}
      const docs=ks.slice(0,lim).map(k=>({id:k.split('/').pop(),ref:{path:k},data:()=>mem[k],exists:()=>true}));return{docs,forEach:(f)=>docs.forEach(f),empty:!docs.length,size:docs.length}};
    export const setDoc=async(r,d)=>{st().writes.push('set:'+r.path);mem[r.path]=real({...d});save();subs2.forEach(f=>f())}; export const deleteDoc=async(r)=>{delete mem[r.path];save();subs2.forEach(f=>f())};
    export const getDocs=async(q)=>{await lag();st().reads.push('list:'+(q.path||''));if(q.path==='diary_entries')deny((q.cs||[]).find(c=>c.f==='visibility')?.v);return run(q)};
    export const query=(c,...cs)=>({path:c.path,cs}); export const where=(f,op,v)=>({t:'w',f,op,v}); export const orderBy=(f,d)=>({t:'o',f,d}); export const limit=(n)=>({t:'l',n}); export const startAfter=(d)=>({t:'s',p:d.ref.path});
    export const onSnapshot=(q,cb)=>{const f=()=>cb(run(q));subs2.add(f);Promise.resolve().then(()=>subs2.has(f)&&f());return()=>subs2.delete(f)};
    const TS={__ts:1}; const real=(v)=>v===TS?Date.now():v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,real(x)])):v;
    const put=(o,d)=>{for(const[k,v]of Object.entries(d)){const ks=k.split('.');let t=o;while(ks.length>1){const x=ks.shift();t=t[x]={...(t[x]||{})}}t[ks[0]]=real(v)}return o};
    const mix=(o,d)=>{const r={...(o||{})};for(const[k,v]of Object.entries(d))r[k]=v&&typeof v==='object'&&!Array.isArray(v)?mix(r[k],v):v;return r};
    // 시험에서 남이 쓴 것처럼 넣기
    window.__all=()=>mem;
    window.__put=(path,d)=>{mem[path]=mix(mem[path],d);save();subs2.forEach(f=>f())};
    export const writeBatch=()=>{const ops=[];return{set:(r,d,o)=>ops.push(['set',r,d,o]),update:(r,d)=>ops.push(['update',r,d]),delete:(r)=>ops.push(['delete',r]),commit:async()=>{await lag();if(window.__fail)throw Object.assign(new Error('offline'),{code:'unavailable'});ops.forEach(([k,r,d,o])=>{st().writes.push(k+':'+r.path);if(k==='set')mem[r.path]=o&&o.merge?mix(mem[r.path],real(d)):real({...d});if(k==='update')mem[r.path]=put({...(mem[r.path]||{})},d);if(k==='delete')delete mem[r.path]});save();subs2.forEach(f=>f());window.__out?.(ops.map(([,r])=>[r.path,mem[r.path]??null]))}}};
    // 두 사람 시험: 다른 창이 쓴 것을 그대로 받는다
    window.__in=(l)=>{for(const[p,v]of l)if(v===null)delete mem[p];else mem[p]=v;save();subs2.forEach(f=>f())};
    export const increment=(n)=>n; export const serverTimestamp=()=>TS; export const deleteField=()=>null;`,
};
// port 를 안 주면 https 주소로(마이크·캠은 https 에서만 열린다): 서버 대신 파일을 바로 준다
const HOSTS = { 'whyconnect.eunupark.com': '../../apps/connect/public', 'studio.eunupark.com': '../../apps/studio' };
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
module.exports = (port) => {
const base = port ? `http://whyconnect.eunupark.com:${port}` : 'https://whyconnect.eunupark.com';
async function setup(ctx, { session, authDown, seed, nav, push }) {
  // https 로 여는 시험은 새 탭(EP Studio)도 같은 가짜 응답을 받게 창 전체에 건다
  const page = await ctx.newPage(); const errors = [], reqs = [], api = [];
  if (seed) await page.addInitScript((d) => { if (!localStorage.getItem('__fakedb')) localStorage.setItem('__fakedb', JSON.stringify(d)); }, seed);
  // 테스트 서버는 http 라 crypto.randomUUID 가 없다(실제는 https)
  await page.addInitScript(() => { if (!crypto.randomUUID) crypto.randomUUID = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (Math.random() * 16 >> c / 4)).toString(16)); });
  page.on('pageerror', e => errors.push(e.message));
  await (port ? page : ctx).route('**/*', async r => {
    const u = new URL(r.request().url());
    if (!port && HOSTS[u.hostname] && !u.pathname.startsWith('/api/')) {
      let f = path.join(__dirname, HOSTS[u.hostname], decodeURIComponent(u.pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: TYPE[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
    }
    if (['whyconnect.eunupark.com', '127.0.0.1'].includes(u.hostname)) {
      if (u.pathname.startsWith('/api/')) {
        api.push(r.request().method() + ' ' + u.pathname);
        if (u.pathname === '/api/share' && !/agree/.test(r.request().postData() || '')) return r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'location_consent', version: 'V1' }) });
        if (u.pathname === '/api/link') { // 프로필 공유 링크: 열쇠 주기 / u2 의 링크 열기(K2… 만 맞음)
          const q = JSON.parse(r.request().postData()); api.push(q); const J = (status, b) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
          if (!q.owner) return J(200, { k: `${q.level === 'close' ? 'C' : 'F'}${q.reset ? 'new' : 'old'}`.padEnd(22, '0') });
          if (q.owner !== 'u2' || !q.k.startsWith('K2')) return J(404, { error: 'link_off' });
          await page.evaluate(() => { window.__put('connect_friends/u2/u/u1', { at: 1, close: true }); window.__put('diary_notifs/0shared', { to: 'u1', from: 'u2', kind: 'shared', entryId: null, createdAt: 1 }); }); return J(200, { level: 'close' });
        }
        if (u.pathname === '/api/see') { // 바로 읽기를 거절당했을 때 서버가 보여 주는 글(여기서는 u1 이 u2 의 친한 친구)
          const q = JSON.parse(r.request().postData()); const all = await page.evaluate(() => window.__all()).catch(() => null); if (!all) return r.abort(); /* 그사이 화면을 떠남 */ const J = (b) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
          if (q.owner) return J({ ids: Object.entries(all).filter(([k, d]) => /^diary_entries\/[^/]+$/.test(k) && d.uid === q.owner && ['members', 'friends', 'close'].includes(d.visibility)).map(([k]) => k.split('/')[1]) });
          return J({ entry: all['diary_entries/' + q.entry] });
        }
        const body = u.pathname === '/api/recs' ? RECS : { ok: true };
        return r.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      }
      return r.continue();
    }
    if (nav && u.hostname === 'chill.eunupark.com') { if (r.request().isNavigationRequest()) nav.push(u.search); return r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>chill</h1>' }); }
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
      const cors = { 'access-control-allow-origin': r.request().headers().origin || base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/prefs') { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Content-Type' } }); const b = JSON.parse(r.request().postData()); reqs.push(b); return J({ ok: true, profile: { id: 'eunu.k', name: b.profile?.name, picture: null } }); }
      if (u.pathname === '/api/guest' && push) { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Content-Type' } }); const b = JSON.parse(r.request().postData()); push.push({ ...b.push, idToken: b.idToken }); return J(b.push.a === 'key' ? { key: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url') } : { ok: true, sent: 1 }); }
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs, api };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' };
return { base, setup, U, SEED, loggedOutView, profileLoggedOut };
};
