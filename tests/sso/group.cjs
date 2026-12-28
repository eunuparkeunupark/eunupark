// Group SSO + Firestore(group_groups/…, group_invites) + 공통 셸 브라우저 테스트
// Firestore 는 페이지 안의 작은 메모리 가짜(문서 경로 → 데이터, onSnapshot 은 쓰기마다 다시 알림)로 바꾼다.
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const base = 'http://group.eunupark.com:8779';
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
async function setup(ctx, { session, authDown, seed }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  if (seed) await page.addInitScript(s => { window.__seed = s; }, seed);
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['group.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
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
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' };
const SEED = {
  'group_groups/g9': { name: 'Jensen Party', color: '#cc0000', ownerUid: 'o1', inviteCode: 'JOIN42', created: 1, memberIds: ['o1'], members: { o1: { name: 'Graham', photo: '', role: 'owner' } } },
  'group_invites/JOIN42': { gid: 'g9' },
  'group_groups/g9/channels/c1': { name: 'Hello?', ts: 1 },
  'group_groups/g9/channels/c1/messages/m1': { uid: 'o1', text: 'OMG', ts: 2 },
};
const writes = (page) => page.evaluate(() => window.__fb.writes);
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP group.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext();
    const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const title = await page.title(); const logo = await page.evaluate(() => document.querySelector('.w-logo')?.textContent);
    const empty = await page.evaluate(() => !!document.getElementById('eNew'));
    rec('G1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, 탭 제목 Group, 그룹 없으면 만들기/가입 안내',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && title === 'Group' && /Group/.test(logo || '') && empty && !errors.length, { calls: fb.calls, ini, title, logo, empty, errors });
    await page.click('#eNew'); await page.waitForTimeout(300);
    await page.fill('#gName', 'Test Club'); await page.click('#fCreate button[type=submit], #fCreate .w-primary'); await page.waitForTimeout(1200);
    const w = await writes(page);
    const g = await page.evaluate(() => { const d = window.__fdb.docs; const k = Object.keys(d).find(p => /^group_groups\/[^/]+$/.test(p)); return k && { k, ...d[k], inv: d['group_invites/' + d[k].inviteCode] }; });
    const side = await page.evaluate(() => document.getElementById('side').textContent);
    rec('G2 그룹 만들기 → group_groups(Owner=u1, memberIds=[u1]) + group_invites/{code} + General 채널, 사이드바에 이름',
      g && g.name === 'Test Club' && g.ownerUid === 'u1' && JSON.stringify(g.memberIds) === '["u1"]' && g.members.u1.role === 'owner' && g.members.u1.name === '박은우' && g.inv?.gid === g.k.split('/')[1]
      && w.some(x => /^set:group_groups\/[^/]+\/channels\/[^/|]+\|name,ts$/.test(x)) && /Test Club/.test(side) && /General/.test(side), { g, w, side });
    await page.fill('#msgIn', 'hello world'); await page.press('#msgIn', 'Enter'); await page.waitForTimeout(600);
    const msg = await page.evaluate(() => document.getElementById('msgs').textContent);
    const w2 = await writes(page);
    rec('G3 메시지 보내기 → channels/{cid}/messages 에 uid·text·ts 저장, 화면에 Owner 표시와 함께 나옴',
      /hello world/.test(msg) && /Owner/.test(msg) && w2.some(x => /^set:group_groups\/[^/]+\/channels\/[^/]+\/messages\/[^/|]+\|text,ts,uid$/.test(x)), { msg, w2 });
    await signOut(page); await page.waitForTimeout(1500);
    rec('G4 로그아웃 → POST /api/logout 후 로그인 화면', reqs.includes('POST /api/logout') && await gateShown(page), { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext();
    const { page, errors } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/?join=JOIN42'); await page.waitForTimeout(3000);
    const g = await page.evaluate(() => window.__fdb.docs['group_groups/g9']);
    const j = await page.evaluate(() => window.__fdb.docs['group_groups/g9/joins/u1']);
    const side = await page.evaluate(() => document.getElementById('side').textContent);
    const url = page.url();
    rec('G5 초대 링크(?join=코드) → joins/u1{code} + memberIds 에 u1(Member) 추가, 그룹 열림, 주소에서 join 지움',
      g.memberIds.includes('u1') && g.members.u1.role === 'member' && j?.code === 'JOIN42' && /Jensen Party/.test(side) && !/join=/.test(url) && !errors.length, { g, j, side, url, errors });
    const mng = await page.evaluate(() => document.getElementById('manageBtn')?.textContent);
    const addCh = await page.evaluate(() => !!document.getElementById('addCh'));
    rec('G6 Member 는 Manage 대신 Members, 채널 추가 버튼 없음', mng === 'Members' && !addCh, { mng, addCh }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const gated = await gateShown(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await clickGateLogin(page); await nav;
    rec('G7 세션 없음 → 로그인 화면(게이트), 버튼이 auth 로그인으로 이동(return 포함)', gated && page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { url: page.url(), gated, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    const fb = await s.page.evaluate(() => window.__fb);
    rec('G8 다른 곳에서 로그아웃 → 새로고침하면 Firebase 로그아웃 + 로그인 화면', fb.calls.includes('signOut') && await gateShown(s.page), { calls: fb.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500);
    rec('G9 인증 서버 장애 → 로그아웃으로 보지 않음(로그인 게이트 없음)', !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/?join=JOIN42'); await page.waitForSelector('[data-rep="m1"]', { timeout: 15000 });
    await page.click('[data-rep="m1"]'); await page.locator('.w-report input[value=spam]').check(); await page.locator('.w-report button[type=submit]').click(); await page.waitForTimeout(600);
    const r = await page.evaluate(() => ({ msgs: document.getElementById('msgs').textContent, block: window.__fdb.docs['connect_blocks/u1/u/o1'], rep: Object.entries(window.__fdb.docs).filter(([k]) => /^wae_reports\//.test(k)).map(([, v]) => v) }));
    await page.locator('.w-report .w-btn').click(); await page.click('#manageBtn'); await page.click('[data-block="o1"]'); await page.waitForTimeout(500);
    const back = await page.evaluate(() => document.getElementById('msgs').textContent);
    rec('G11 메시지 옆 ⋯ → 신고 + 차단: wae_reports(글 포함)·connect_blocks 저장, 그 사람 말이 숨고 Members 에서 풀면 다시 보임',
      !/OMG/.test(r.msgs) && r.block?.name === 'Graham' && r.rep.length === 1 && r.rep[0].app === 'group' && r.rep[0].kind === 'content' && r.rep[0].sample === 'OMG' && /OMG/.test(back) && !errors.length, { r, back, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8779/'); await page.waitForTimeout(2500);
    const side = await page.evaluate(() => document.getElementById('side').textContent);
    rec('G10 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 이 브라우저에 저장하는 데모 그룹',
      reqs.length === 0 && !(await gateShown(page)) && !errors.length && /Jensen Party/.test(side), { reqs, errors, side }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
