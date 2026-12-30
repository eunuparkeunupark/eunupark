// Connect(옛 Diary + 옛 Connect 통합) SSO + 공통 셸(오른쪽 위 프로필·알림, + 버튼) + 작성기 브라우저 테스트
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, signOut } = require('./ui.cjs');
const base = 'http://whyconnect.eunupark.com:8771';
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
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser=tok({uid:'u1',displayName:null,email:null,photoURL:null});persist();fire();return{}};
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
    export const getDoc=async(r)=>{st().reads.push(r.path);const v=mem[r.path];return{exists:()=>!!v,data:()=>v||{},id:r.id}};
    // where(==, array-contains)·orderBy·limit·startAfter 만 흉내 낸다. 값이 없는 옛 시험은 그대로 빈 목록.
    const run=(q)=>{const base=q.path||'';const n=base.split('/').length;const at=(o,k)=>k.split('.').reduce((v,x)=>v==null?v:v[x],o);
      let ks=Object.keys(mem).filter(k=>k.startsWith(base+'/')&&k.split('/').length===n+1).sort();
      let lim=Infinity;
      for(const c of q.cs||[]){if(c.t==='w')ks=ks.filter(k=>{const v=at(mem[k],c.f);return c.op==='=='?v===c.v:c.op==='array-contains'?Array.isArray(v)&&v.includes(c.v):true});
        if(c.t==='o')ks.sort((a,b)=>(at(mem[a],c.f)-at(mem[b],c.f))*(c.d==='desc'?-1:1));
        if(c.t==='s')ks=ks.slice(ks.indexOf(c.p)+1);
        if(c.t==='l')lim=c.n}
      const docs=ks.slice(0,lim).map(k=>({id:k.split('/').pop(),ref:{path:k},data:()=>mem[k],exists:()=>true}));return{docs,forEach:(f)=>docs.forEach(f),empty:!docs.length,size:docs.length}};
    export const getDocs=async(q)=>{st().reads.push('list:'+(q.path||''));return run(q)};
    export const query=(c,...cs)=>({path:c.path,cs}); export const where=(f,op,v)=>({t:'w',f,op,v}); export const orderBy=(f,d)=>({t:'o',f,d}); export const limit=(n)=>({t:'l',n}); export const startAfter=(d)=>({t:'s',p:d.ref.path});
    export const onSnapshot=(q,cb)=>{const f=()=>cb(run(q));subs2.add(f);Promise.resolve().then(()=>subs2.has(f)&&f());return()=>subs2.delete(f)};
    const TS={__ts:1}; const real=(v)=>v===TS?Date.now():v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,real(x)])):v;
    const put=(o,d)=>{for(const[k,v]of Object.entries(d)){const ks=k.split('.');let t=o;while(ks.length>1){const x=ks.shift();t=t[x]={...(t[x]||{})}}t[ks[0]]=real(v)}return o};
    const mix=(o,d)=>{const r={...(o||{})};for(const[k,v]of Object.entries(d))r[k]=v&&typeof v==='object'&&!Array.isArray(v)?mix(r[k],v):v;return r};
    // 시험에서 남이 쓴 것처럼 넣기
    window.__put=(path,d)=>{mem[path]=mix(mem[path],d);save();subs2.forEach(f=>f())};
    export const writeBatch=()=>{const ops=[];return{set:(r,d,o)=>ops.push(['set',r,d,o]),update:(r,d)=>ops.push(['update',r,d]),delete:(r)=>ops.push(['delete',r]),commit:async()=>{ops.forEach(([k,r,d,o])=>{st().writes.push(k+':'+r.path);if(k==='set')mem[r.path]=o&&o.merge?mix(mem[r.path],real(d)):real({...d});if(k==='update')mem[r.path]=put({...(mem[r.path]||{})},d);if(k==='delete')delete mem[r.path]});save();subs2.forEach(f=>f())}}};
    export const increment=(n)=>n; export const serverTimestamp=()=>TS; export const deleteField=()=>null;`,
};
async function setup(ctx, { session, authDown, seed }) {
  const page = await ctx.newPage(); const errors = [], reqs = [], api = [];
  if (seed) await page.addInitScript((d) => { if (!localStorage.getItem('__fakedb')) localStorage.setItem('__fakedb', JSON.stringify(d)); }, seed);
  // 테스트 서버는 http 라 crypto.randomUUID 가 없다(실제는 https)
  await page.addInitScript(() => { if (!crypto.randomUUID) crypto.randomUUID = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (Math.random() * 16 >> c / 4)).toString(16)); });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['whyconnect.eunupark.com', '127.0.0.1'].includes(u.hostname)) {
      if (u.pathname.startsWith('/api/')) {
        api.push(r.request().method() + ' ' + u.pathname);
        if (u.pathname === '/api/share' && !/agree/.test(r.request().postData() || '')) return r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'location_consent', version: 'V1' }) });
        const body = u.pathname === '/api/recs' ? RECS : { ok: true };
        return r.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      }
      return r.continue();
    }
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/prefs') { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Content-Type' } }); const b = JSON.parse(r.request().postData()); reqs.push(b); return J({ ok: true, profile: { id: 'eunu.k', name: b.profile?.name, picture: null } }); }
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs, api };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' };
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whyconnect.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/#/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'connect');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const bellBeforeAvatar = await page.evaluate(() => { const r = document.querySelector('.w-header-right'); const b = r && r.querySelector('#bell'), a = r && r.querySelector('.w-avatar'); return !!(b && a && (b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING)); });
    const fab = await page.evaluate(() => { const f = document.querySelector('.w-fab'); if (!f) return null; const s = getComputedStyle(f); const b = document.querySelector('#bar').getBoundingClientRect(), r = f.getBoundingClientRect(); return s.position === 'fixed' && s.right === '24px' && r.bottom <= b.top; });
    rec('C1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, diary_* 컬렉션',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && fb.writes.some(w => /diary_users\/u1/.test(w)) && !fb.writes.some(w => /:(users|posts)\//.test(w)) && !errors.length, { calls: fb.calls, writes: fb.writes, ini, errors });
    rec('C1b 알림 벨은 오른쪽 위 프로필 왼쪽, + 버튼은 오른쪽 아래(툴바 위)', bellBeforeAvatar && fab === true, { bellBeforeAvatar, fab });
    await signOut(page); await page.waitForTimeout(1000);
    const fb2 = await page.evaluate(() => window.__fb);
    rec('C2 로그아웃 → POST /api/logout + Firebase signOut, 로그인 게이트', reqs.includes('POST /api/logout') && fb2.calls.includes('signOut') && await loggedOutView(page), { reqs, calls: fb2.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } }, seed: SEED });
    await page.goto(base + '/#/u/jdavid'); await page.waitForTimeout(2500);
    const prof = await profileLoggedOut(page) && (await page.locator('.profile h1', { hasText: 'Johnson David' }).count()) === 1 && (await page.locator('.follow-btn').count()) === 0;
    const noBar = !(await page.locator('#bar').isVisible()) && !(await page.locator('.w-fab').isVisible());
    await page.locator('.p-chat').click(); await page.waitForTimeout(300);
    const prompt = await page.locator('.login-prompt').count() === 1;
    await page.keyboard.press('Escape');
    await page.goto(base + '/#/'); await page.waitForTimeout(800);
    const gated = await loggedOutView(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await page.locator('.w-gate-btn').click(); await nav; const url = new URL(page.url());
    rec('C3 세션 없음 → 프로필은 보이고(Follow·툴바 없음) Chat 을 누르면 로그인 창, 홈은 게이트, 게이트 버튼이 auth 로그인으로(return 포함)', prof && noBar && prompt && gated && url.origin + url.pathname === 'https://auth.eunupark.com/login' && url.searchParams.get('return') === base + '/#/' && !errors.length, { url: page.url(), prof, noBar, gated, prompt, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000);
    rec('C4 다른 곳에서 로그아웃 → 새로고침하면 로그인 게이트', await loggedOutView(s.page), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3500);
    rec('C5 인증 서버 장애 → 저장된 로그인 유지', (await s.page.locator('.w-avatar').count()) === 1 && !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8771/#/'); await page.waitForTimeout(2500);
    rec('C6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건)', reqs.length === 0, { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    const shot = require('./ui.cjs').shot;
    const entries = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fakedb') || '{}')).filter(([k]) => /^diary_entries\/[^/]+$/.test(k)).map(([k, v]) => ({ id: k.split('/')[1], ...v })));
    const post = async () => { await page.locator('.composer button[type=submit]').click(); await page.waitForURL(/#\/e\/[^/]+$/, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(700); };
    await page.goto(base + '/#/'); await page.waitForTimeout(2500);
    await page.goto(base + '/#/new'); await page.waitForTimeout(1200);
    const form = await page.evaluate(() => ({ kids: [...document.querySelector('.c-fields').children].map((x) => x.className), add: document.querySelector('.c-addfile span:not(.ico)')?.textContent, any: !document.querySelector('.c-fields input[type=file]').accept && document.querySelector('.c-fields input[type=file]').multiple, picks: document.querySelectorAll('.composer .seg, .composer [role=radio], .c-title').length }));
    await shot(page, 'connect-new');
    rec('C7 + 작성기 = Add file(아무 파일, 여러 개) + 글 칸, 종류 고르기·제목 없음', form.kids.join() === 'c-tiles-wrap,c-body' && form.add === 'Add file' && form.any && !form.picks, form);
    await page.locator('.composer button[type=submit]').click(); await page.waitForTimeout(200);
    const empty = await page.locator('.composer .form-error').textContent();
    await page.locator('textarea.c-body').fill('제목 없는 글'); await post();
    const [t] = await entries();
    rec('C8 글만 쓰면 짧은 글(post, 제목 빈 값, 기분 0), 빈 글은 안 올라감', /Write something/.test(empty) && t.type === 'post' && t.title === '' && t.mood === 0 && t.body === '제목 없는 글' && !t.items && (await page.locator('.entry .badge').count()) === 0 && !errors.length, { empty, t, errors });

    // 사진 둘 + 음악 + PDF 를 한 글에
    const png = async (c) => Buffer.from((await page.evaluate((c) => { const k = document.createElement('canvas'); k.width = 640; k.height = 480; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 640, 480); x.fillStyle = '#fff'; x.beginPath(); x.arc(320, 240, 120, 0, 7); x.fill(); return k.toDataURL('image/png'); }, c)).split(',')[1], 'base64');
    const wav = Buffer.alloc(44 + 8000 * 2); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 16000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(16000, 40);
    const F = { red: { name: 'red.png', mimeType: 'image/png', buffer: await png('#c96a5b') }, blue: { name: 'blue.png', mimeType: 'image/png', buffer: await png('#5b86c9') },
      song: { name: 'My song.wav', mimeType: 'audio/wav', buffer: wav }, pdf: { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') } };
    await page.goto(base + '/#/new'); await page.waitForTimeout(800);
    await page.locator('.c-fields input[type=file]').setInputFiles([F.red, F.song, F.pdf]);
    await page.locator('.c-tile .c-remove').nth(2).waitFor(); await page.locator('.c-fields input[type=file]').setInputFiles([F.blue]);
    await page.locator('.c-tile .c-remove').nth(3).waitFor(); await page.waitForTimeout(300);
    await page.locator('textarea.c-body').fill('오늘 찍은 사진이랑 노래'); await shot(page, 'connect-new-files'); await post();
    const m = (await entries()).find((e) => e.type === 'mixed');
    const shown = { photos: await page.locator('.entry .e-photo').count(), music: await page.locator('.entry .e-music').count(), file: await page.locator('.entry .e-file', { hasText: 'notes.pdf' }).count(), body: await page.locator('.entry .e-body').innerText().catch(() => '') };
    await shot(page, 'connect-entry');
    rec('C9 사진·음악·PDF 를 한 글에 섞어 올림(mixed, 순서대로)', !!m && m.items.map((x) => x.k).join('') === 'pafp' && m.thumbs.length === 4 && m.items[2].p0 === 1 && m.title === '' && shown.photos === 2 && shown.music === 1 && shown.file === 1 && /노래/.test(shown.body) && !errors.length, { items: m?.items, shown, errors });

    // 프로필: 종류만 뽑아 보기
    const uname = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb'))['diary_users/u1'].username);
    await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(1200); await shot(page, 'connect-all');
    const chips = await page.locator('.chips .chip').evaluateAll((els) => els.map((e) => (e.innerText.trim() || !e.querySelector('svg') ? '글자' : e.getAttribute('aria-label')))); const all = await page.locator('.grid .card').count();
    const tap = async (k) => { await page.locator(`.chip[data-k="${k}"]`).click(); await page.waitForTimeout(250); };
    await tap('p'); const photos = await page.locator('.grid button.card img').count(); await shot(page, 'connect-photos');
    await page.locator('.grid button.card').first().click(); await page.waitForTimeout(500);
    const count1 = await page.locator('.viewer-count').textContent(); await shot(page, 'connect-photo-view');
    await page.keyboard.press('ArrowRight'); const count2 = await page.locator('.viewer-count').textContent();
    await page.locator('.viewer .post-link').click(); await page.waitForTimeout(700); const toPost = page.url().endsWith('#/e/' + m.id) && !(await page.locator('.viewer').count());
    await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(1000);
    await tap('a'); const songs = await page.locator('.media-row .e-music', { hasText: 'My song' }).count(); await shot(page, 'connect-music');
    await page.locator('.media-row .e-play').click(); await page.waitForTimeout(600); const plays = await page.evaluate(() => /^blob:/.test(document.querySelector('.media-row audio')?.src || ''));
    await tap('f'); const files = await page.locator('.media-row .e-file').count();
    await tap('v'); const none = await page.locator('.empty').innerText(); await tap('t'); const texts = await page.locator('.grid .card').evaluateAll((els) => els.map((e) => e.getAttribute('href')).join()); await shot(page, 'connect-text'); await tap('');
    rec('C9b 프로필 아이콘 All·Photo·Video·Music·File·Text: 글에서 그 파일만 뽑아 봄, Text 는 글만 있는 글, 사진은 이어 넘기고 View post 로 그 글', chips.join() === 'All,Photo,Video,Music,File,Text' && texts === '#/e/' + t.id && all === 2 && photos === 2 && count1 === '1 / 2' && count2 === '2 / 2' && toPost && songs === 1 && plays && files === 1 && none === 'No videos yet' && !errors.length, { chips, all, photos, count1, count2, toPost, songs, plays, files, none, texts, errors });

    // 고치기: 글에 파일을 더하면 mixed, 섞은 글에서 음악을 빼면 그 조각만 지움
    await page.goto(base + '/#/e/' + t.id + '/edit'); await page.waitForTimeout(900);
    await page.locator('.c-fields input[type=file]').setInputFiles([F.pdf]); await page.locator('.c-tile .c-remove').waitFor(); await post();
    await page.goto(base + '/#/e/' + m.id + '/edit'); await page.waitForTimeout(900);
    await page.locator('.c-tile .c-remove').nth(1).click(); await post();
    const after = await page.evaluate(([a, b]) => { const d = JSON.parse(localStorage.getItem('__fakedb')); return { t: d['diary_entries/' + a], m: d['diary_entries/' + b], song: `diary_entries/${b}/media/0` in d, pdf: `diary_entries/${b}/media/1` in d, ph: [0, 1, 2, 3].filter((i) => `diary_entries/${b}/photos/${i}` in d).join('') }; }, [t.id, m.id]);
    rec('C9c 고치기: 글에 파일 더하기 → mixed, 음악 빼기 → 그 조각만 지우고 사진 자리 맞춤', after.t.type === 'mixed' && after.t.items[0].k === 'f' && after.t.body === '제목 없는 글' && after.m.items.map((x) => x.k).join('') === 'pfp' && !after.song && after.pdf && after.ph === '02' && !errors.length, { after: { ...after, t: { ...after.t, thumbs: 0 }, m: { ...after.m, thumbs: 0 } }, errors });

    // 옛 종류 글도 같은 화면: 사진마다 캡션 있는 Photo, 제목 있는 Music, Video, Article
    await page.evaluate((ids) => { const d = JSON.parse(localStorage.getItem('__fakedb')); const th = d['diary_entries/' + ids].thumbs[0]; const u = 'u1'; const base = { uid: u, date: '2026-01-02', mood: 0, visibility: 'anyone', likes: 0, views: 0, comments: 0, body: '' };
      Object.assign(d, { 'diary_entries/9100000000001a': { ...base, seq: 11, type: 'photo', title: 'Old photos', thumbs: [th, th], caps: ['first', ''], body: 'first', createdAt: 5 },
        'diary_entries/9100000000002a': { ...base, seq: 12, type: 'music', title: 'Old track', thumbs: [], media: { mime: 'audio/mpeg', size: 10, parts: 1, dur: 61 }, createdAt: 4 },
        'diary_entries/9100000000003a': { ...base, seq: 13, type: 'video', title: 'Old video', thumbs: [th], w: 640, h: 480, media: { mime: 'video/mp4', size: 10, parts: 1, dur: 30 }, createdAt: 3 },
        'diary_entries/9100000000004a': { ...base, seq: 14, type: 'article', title: 'Old article', thumbs: [th], blocks: [{ side: 'left', html: '<b>hi</b>', photo: 0 }], body: 'hi', createdAt: 2 } });
      localStorage.setItem('__fakedb', JSON.stringify(d)); }, m.id);
    await page.goto('about:blank'); await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(2500); await shot(page, 'connect-old');
    const n = {}; for (const k of ['p', 'v', 'a', 'f']) { await tap(k); n[k] = await page.locator('.grid button.card, .media-row').count(); }
    await tap('v'); await page.locator('.grid button.card').click(); await page.waitForTimeout(400); const vbox = await page.locator('.viewer .e-video').boundingBox(); await page.keyboard.press('Escape'); await tap('');
    await page.goto(base + '/#/e/9100000000001a'); await page.waitForTimeout(700); const cap = await page.locator('.entry figcaption').allInnerTexts();
    await page.goto(base + '/#/e/9100000000001a/edit'); await page.waitForTimeout(700); const oldForm = [await page.locator('.c-title').inputValue(), await page.locator('.c-itemcap').count(), await page.locator('textarea.c-body').count()].join();
    await page.locator('.c-title').fill('Old photos 2'); await post();
    await page.goto(base + '/#/e/9100000000004a/edit'); await page.waitForTimeout(700); const art = await page.locator('.is-article .rt').count(); await page.locator('.title-big').fill('Old article 2'); await post();
    const old = Object.fromEntries((await entries()).map((e) => [e.id, e]));
    rec('C9d 옛 Photo·Music·Video·Article 글도 뽑아 보기·고치기(제목·캡션 그대로)', JSON.stringify(n) === JSON.stringify({ p: 5, v: 1, a: 1, f: 2 }) && vbox.width > 500 && cap.join() === 'first' && oldForm === 'Old photos,2,0' && old['9100000000001a'].title === 'Old photos 2' && old['9100000000001a'].type === 'photo' && old['9100000000001a'].caps[0] === 'first' && art === 1 && old['9100000000004a'].title === 'Old article 2' && old['9100000000004a'].blocks[0].photo === 0 && !errors.length, { n, vbox, cap, oldForm, art, errors });
    await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, api } = await setup(ctx, { session: { value: U }, seed: SEED });
    const shot = require('./ui.cjs').shot;
    const cur = () => page.locator('#bar a[aria-current="page"]').evaluateAll((els) => els.map((a) => a.dataset.k).join(','));
    await page.goto(base + '/#/'); await page.waitForTimeout(3000);
    const bar = await page.locator('#bar a').evaluateAll((els) => els.map((a) => `${a.getAttribute('aria-label')}:${a.textContent.trim()}:${!!a.querySelector('svg')}`));
    const atBottom = await page.evaluate(() => { const r = document.querySelector('#bar').getBoundingClientRect(); return Math.round(r.bottom) === innerHeight && r.width === document.documentElement.clientWidth; });
    const oldTabs = await page.evaluate(() => /Ancestry|Recommendation/.test(document.body.innerText) || !!document.querySelector('.tabs-top'));
    rec('C10 아래 툴바 Home·Today·Chat·Profile(아이콘만), 위 탭·Ancestry·Recommendation 없음', bar.join('|') === 'Home::true|Today::true|Chat::true|Profile::true' && atBottom && !oldTabs && await cur() === 'home', { bar, atBottom, oldTabs, cur: await cur() });
    const posts = await page.locator('.home-feed .entry .e-title').allInnerTexts();
    await shot(page, 'connect-home');
    rec('C10b 홈 = 사람들 글 최신순(공개 + 친구공개, 남의 나만 보기는 없음)', posts.join(',') === 'Morning walk,Friends only note', { posts });

    await page.locator('#bar [data-k="today"]').click(); await page.waitForTimeout(1200);
    const today = (await page.locator('.today .today-map').count()) === 1 && (await page.locator('.today-side .opt-chip', { hasText: '25M from me' }).count()) === 1 && (await page.locator('.consent').count()) === 1 && !/\bnull\b/.test(await page.locator('.today-side').innerText());
    const fits = await page.evaluate(() => document.querySelector('.today').getBoundingClientRect().bottom <= document.querySelector('#bar').getBoundingClientRect().top);
    await shot(page, 'connect-today');
    rec('C11 나뭇가지 = Today(지도·Range·공유 시작 카드, 툴바에 안 가림, + 없음)', today && fits && await cur() === 'today' && !(await page.locator('.w-fab').isVisible()), { today, fits, cur: await cur() });
    const nShare = () => api.filter((x) => x === 'POST /api/share').length;
    await page.locator('.consent .btn').click(); await page.locator('.loc-ask').waitFor(); await shot(page, 'connect-location-consent');
    await page.locator('.loc-ask .btn.secondary').click(); await page.waitForTimeout(300); const no = nShare();
    await page.locator('.consent .btn').click(); await page.locator('.loc-ask .btn:not(.secondary)').click(); await page.waitForTimeout(800);
    rec('C11b Start sharing → 위치 수집 동의 창, 취소하면 안 켜지고 동의하면 동의한 판을 담아 POST /api/share', no === 1 && nShare() === 3 && !(await page.locator('.loc-ask').count()), { no, api });

    await page.locator('#bar [data-k="home"]').click(); await page.waitForTimeout(1000);
    await page.locator('.home-feed .e-author').first().click(); await page.waitForTimeout(1500);
    const prof = page.url().endsWith('#/u/jdavid') && (await page.locator('.profile h1', { hasText: 'Johnson David' }).count()) === 1 && (await page.locator('.p-together', { hasText: 'Spent 52d 21h together' }).count()) === 1 && (await page.locator('.follow-btn').count()) === 0 && await cur() === '';
    const views = await page.locator('.view-tabs .view-btn').evaluateAll((els) => els.map((b) => b.dataset.k));
    await shot(page, 'connect-profile');
    rec('C12 글 위 프로필 → 그 사람 프로필(함께한 시간, 그리드·달력·공개한 Lists)', prof && views.join(',') === 'grid,calendar,lists', { prof, views, url: page.url() });

    await page.locator('.p-chat').click(); await page.waitForTimeout(1200);
    const room = page.url().endsWith('#/chat/jdavid') && (await page.locator('.chat-who', { hasText: 'Johnson David' }).count()) === 1 && await cur() === 'chat';
    await page.locator('.chat-form textarea').fill('안녕 <b>hi</b>'); await page.keyboard.press('Shift+Enter'); await page.keyboard.type('둘째 줄');
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const mine = await page.locator('.msg.mine .bubble').allInnerTexts();
    const bold = await page.locator('.bubble b').count();
    const chatDoc = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb'))['connect_chats/u1_u2']);
    const reply = (id, text) => page.evaluate(([id, text]) => { const at = Date.now(); window.__put('connect_chats/u1_u2/messages/' + id, { from: 'u2', text, at }); window.__put('connect_chats/u1_u2', { last: { text, from: 'u2' }, at }); }, [id, text]);
    await reply('r1', 'Hey! Lunch tomorrow?'); await page.waitForTimeout(500);
    const got = await page.locator('.msg:not(.mine) .bubble').allInnerTexts();
    const quiet = (await page.locator('#bar a.unread').count()) === 0;
    await shot(page, 'connect-chat');
    rec('C13 프로필의 Chat → 대화창, 보내기(HTML 은 글자로)·받기 실시간, 보고 있으면 읽음', room && mine.join() === '안녕 <b>hi</b>\n둘째 줄' && !bold && chatDoc.uids.join() === 'u1,u2' && got.join() === 'Hey! Lunch tomorrow?' && quiet, { room, mine, bold, chatDoc, got, quiet });
    // 첨부: + → 사진·음악·파일을 글과 함께, 새 말이 와도 재생은 이어짐, 원본은 조각, 지우면 조각도
    const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0x7d, 0, 0]), Buffer.from('WAVEfmt '), Buffer.from([16, 0, 0, 0, 1, 0, 1, 0, 0x40, 0x1f, 0, 0, 0x80, 0x3e, 0, 0, 2, 0, 16, 0]), Buffer.from('data'), Buffer.from([0, 0x7d, 0, 0]), Buffer.alloc(32000)]);
    const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 420; const g = c.getContext('2d'); g.fillStyle = '#7aa6c2'; g.fillRect(0, 0, 640, 420); g.fillStyle = '#f2c14e'; g.fillRect(80, 90, 260, 200); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
    const left = await page.evaluate(() => document.querySelector('.chat-add').getBoundingClientRect().right <= document.querySelector('.chat-form textarea').getBoundingClientRect().left);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.chat-add').click()]);
    await fc.setFiles([{ name: 'pic.png', mimeType: 'image/png', buffer: png }, { name: 'My song.wav', mimeType: 'audio/wav', buffer: wav }, { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]);
    await page.locator('.tray-x').nth(2).waitFor(); await page.locator('.chat-form textarea').fill('이거 들어봐'); await shot(page, 'connect-chat-tray');
    await page.locator('.chat-form [aria-label="Send"]:not([disabled])').click(); await page.locator('.msg.mine .bubble', { hasText: '이거 들어봐' }).waitFor({ timeout: 8000 }); await page.waitForTimeout(300);
    const sent = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fakedb')); const ks = Object.keys(d).filter((k) => /^connect_chats\/u1_u2\/messages\//.test(k)); return { kinds: ks.filter((k) => !k.includes('/media/') && d[k].file).map((k) => d[k].file.k).sort().join(''), parts: ks.filter((k) => /\/media\/0$/.test(k) && d[k].from === 'u1').length }; });
    const tray = await page.locator('.tray-item').count();
    await page.locator('.bubble-file.k-a .e-play').click(); await page.locator('.bubble-file audio').waitFor(); await page.evaluate(() => { const a = document.querySelector('.bubble-file audio'); a.loop = true; window.__a = a; return a.play(); });
    await page.evaluate(() => { const at = Date.now(); window.__put('connect_chats/u1_u2/messages/r1f', { from: 'u2', text: '', at, file: { k: 'p', mime: 'image/jpeg', size: 5, parts: 1, thumb: 'https://evil.example/x.png' } }); }); await reply('r1b', 'Nice!'); await page.waitForTimeout(500);
    const still = await page.evaluate(() => window.__a.isConnected && !window.__a.paused);
    const evil = await page.locator('.chat-body img[src^="http"]').count();
    await shot(page, 'connect-chat-files');
    await page.locator('.msg.mine .bubble-file.k-p').click(); await page.waitForTimeout(400); const big = /^data:image\/jpeg/.test(await page.locator('.viewer img').getAttribute('src')); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const before = await page.locator('.msg.mine .bubble-file').count();
    for (let i = before; i > 0; i--) { await page.locator('.msg.mine .msg-more').first().click(); page.once('dialog', (d) => d.accept()); await page.locator('.msg.picked .msg-del').click(); await page.waitForTimeout(250); }
    const rest = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('__fakedb'))).filter((k) => /^connect_chats\/.*\/media\//.test(k)).length);
    page.once('dialog', (d) => d.accept()); await page.locator('.msg.mine .bubble', { hasText: '이거 들어봐' }).click(); await page.locator('.msg.picked .msg-del').click(); await page.waitForTimeout(300);
    rec('C13a 채팅 첨부: 입력칸 왼쪽 + → 사진·음악·파일, 새 말이 와도 재생 이어짐, 크게 보기, 지우면 조각도, 바깥 그림 주소는 안 불러옴', left && sent.kinds === 'afp' && sent.parts === 3 && tray === 0 && still && !evil && big && before === 3 && rest === 0 && !errors.length, { left, sent, tray, still, evil, big, before, rest, errors });
    await page.locator('.msg.mine .bubble').click(); page.once('dialog', (d) => d.accept()); await page.locator('.msg.picked .msg-del').click(); await page.waitForTimeout(400);
    const gone = (await page.locator('.msg.mine').count()) === 0;
    page.once('dialog', (d) => d.accept()); await page.locator('.chat-more .icon-btn').click(); await page.locator('.chat-more .menu button', { hasText: 'Block' }).click(); await page.waitForTimeout(400);
    const blocked = (await page.locator('.chat-form').count()) === 0 && await page.evaluate(() => window.__fb.writes.includes('set:connect_blocks/u1/u/u2'));
    rec('C13b 내 말 지우기 · Block 하면 입력칸 없음', gone && blocked, { gone, blocked });

    await page.locator('#bar [data-k="home"]').click(); await page.waitForTimeout(600);
    await reply('r2', 'See you at noon'); await page.waitForTimeout(400);
    const dot = (await page.locator('#bar [data-k="chat"].unread').count()) === 1;
    await page.locator('#bar [data-k="chat"]').click(); await page.waitForTimeout(700);
    const row = await page.locator('.chat-row.unread').innerText().catch(() => '');
    await shot(page, 'connect-chats');
    await page.setViewportSize({ width: 390, height: 844 }); await page.locator('.chat-row').click(); await page.waitForTimeout(900);
    const phone = !(await page.locator('#bar').isVisible()) && !(await page.locator('.chat-list').isVisible()) && await page.evaluate(() => document.querySelector('.chat-foot').getBoundingClientRect().bottom <= innerHeight + 1);
    const read = (await page.locator('#bar a.unread').count()) === 0;
    await page.locator('.chat-back').click(); await page.waitForTimeout(500);
    const back = await page.locator('#bar').isVisible() && await page.locator('.chat-list').isVisible();
    await page.setViewportSize({ width: 1280, height: 720 });
    rec('C14 안 읽은 채팅 = 툴바 점 + 목록 강조, 휴대폰은 대화창만(툴바 숨김)·뒤로', dot && /Johnson David/.test(row) && /See you at noon/.test(row) && phone && read && back && !errors.length, { dot, row, phone, read, back, errors });

    // C13b 에서 David 를 차단해 둔 상태: 내 Lists·피드에서 빠지고, 풀면 돌아온다
    await page.goto(base + '/#/lists'); await page.waitForTimeout(1500);
    const hidden = (await page.locator('.list-row').count()) === 0 && await cur() === 'me';
    await page.goto(base + '/#/'); await page.waitForTimeout(1200);
    const feedHidden = !/Johnson David/.test(await page.locator('#app').innerText());
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fakedb')); delete d['connect_blocks/u1/u/u2']; localStorage.setItem('__fakedb', JSON.stringify(d)); });
    await page.reload(); await page.waitForTimeout(1000);
    await page.goto(base + '/#/lists'); await page.waitForTimeout(1500);
    await page.locator('.friend-btn').click(); await page.waitForTimeout(300);
    const friended = await page.evaluate(() => 'connect_friends/u1/u/u2' in JSON.parse(localStorage.getItem('__fakedb'))) && await cur() === 'me' && (await page.locator('.friend-btn').innerText()) === 'Friend';
    rec('C14c 차단한 사람은 Lists·피드에서 안 보이고, 풀면 돌아옴. Add friend → connect_friends 에 저장', hidden && feedHidden && friended, { hidden, feedHidden, friended });
    const lrow = page.locator('.list-row').first();
    const listOk = await cur() === 'me' && (await page.locator('.list-row').count()) === 1 && /Johnson David/.test(await lrow.innerText()) && /Spent 52d 21h together/.test(await lrow.innerText());
    await page.locator('.lists-top .switch').click(); await page.waitForTimeout(500);
    const pub = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb'))['diary_users/u1'].listPublic === true) && (await page.locator('.lists-top', { hasText: 'Shown on your profile' }).count()) === 1;
    await shot(page, 'connect-me');
    await page.locator('.list-row').first().click({ position: { x: 100, y: 30 } }); await page.waitForTimeout(1200);
    await page.locator('.p-actions .e-more .icon-btn').click(); await page.locator('.p-actions .menu button', { hasText: 'Report' }).click();
    await page.locator('.w-report input[value=spam]').check(); await page.locator('.w-report textarea').fill('ads'); await shot(page, 'connect-report');
    await page.locator('.w-report button[type=submit]').click(); await page.waitForTimeout(800);
    const rep = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fakedb')); return { r: Object.entries(d).filter(([k]) => k.startsWith('wae_reports/')).map(([, v]) => v), b: 'connect_blocks/u1/u/u2' in d, f: 'connect_friends/u1/u/u2' in d }; });
    rec('C14d 프로필 ⋯ → Report: wae_reports 에 남고 같이 차단(친구에서도 빠짐)', rep.r.length === 1 && rep.r[0].from === 'u1' && rep.r[0].target === 'u2' && rep.r[0].reason === 'spam' && rep.r[0].note === 'ads' && rep.b && !rep.f, rep);
    await page.locator('.w-report .w-btn', { hasText: 'OK' }).click();
    await page.goto(base + '/#/recs'); await page.waitForTimeout(800);
    rec('C14b Lists 는 내 프로필 안(Public 토글), 옛 #/lists·#/recs 주소도 이어짐', listOk && pub && await cur() === 'home' && /#\/$/.test(page.url()), { listOk, pub, url: page.url() });

    await page.locator('#search-q').click(); await page.locator('#search-q').fill('park'); await page.locator('#search-q').press('Enter'); await page.waitForTimeout(800);
    const stabs = await page.locator('.chips .chip').evaluateAll((els) => els.map((e) => e.firstChild.textContent));
    rec('C15 오른쪽 위 검색창 → #/search, 탭 All/Users/Title/Content', /#\/search\?q=park$/.test(page.url()) && stabs.join(',') === 'All,Users,Title,Content' && !(await gateShown(page)) && !/\bnull\b/.test(await page.locator('.search-body').innerText()), { url: page.url(), stabs });

    await page.locator('.w-avatar').click(); await page.getByRole('menuitem', { name: 'Edit profile' }).first().click(); await page.waitForTimeout(400);
    const settings = (await page.locator('.settings h2', { hasText: 'Edit profile' }).count()) === 1 && (await page.getByRole('button', { name: 'Change photo' }).count()) === 1 && (await page.getByRole('button', { name: 'Delete my location history' }).count()) === 1;
    rec('C16 프로필 수정(사진·이름·소개·공개범위·댓글 + 위치 기록 지우기)', settings, {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/#/'); await page.waitForTimeout(2500);
    const uname = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb') || '{}')['diary_users/u1']?.username);
    await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(1200);
    const view = await page.evaluate(() => [...document.querySelectorAll('.view-tabs .view-btn')].map((b) => ({ k: b.dataset.k, text: b.textContent.trim(), svg: !!b.querySelector('svg'), bg: getComputedStyle(b).backgroundColor })));
    rec('C17 내 프로필 보기 전환 = 배경 없는 아이콘(글자 없음): 그리드·달력·Lists', view.map((v) => v.k).join(',') === 'grid,calendar,lists' && view.every((v) => !v.text && v.svg && v.bg === 'rgba(0, 0, 0, 0)') && !errors.length, { view, errors });
    // 오늘 칸이 Today 탭의 .today 스타일을 물려받아 화면만큼 커진 적이 있다
    await page.goto(base + '/#/u/jdavid'); await page.waitForTimeout(1200); // 글이 있어야 달력이 뜬다
    await page.locator('.view-btn[data-k=calendar]').click({ timeout: 5000 }); await page.waitForTimeout(400);
    const cal = await page.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }; const t = document.querySelector('.cal-cell.is-today'); const o = document.querySelector('.cal-cell:not(.blank):not(.is-today)'); return t && o && { today: r(t), other: r(o) }; });
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/connect-calendar.png' });
    rec('C17b 달력의 오늘 칸은 다른 날과 같은 크기', !!cal && Math.abs(cal.today[0] - cal.other[0]) <= 1 && Math.abs(cal.today[1] - cal.other[1]) <= 1, cal); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: { ...U, user: { ...U.user, handle: 'eunu.k' } } } });
    await page.goto(base + '/#/'); await page.waitForTimeout(2500); await page.locator('.w-avatar').click(); await page.getByRole('menuitem', { name: 'Edit profile' }).first().click();
    const row = await page.locator('.set-id').textContent(), link = await page.getAttribute('.set-id a', 'href'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/connect-edit.png' });
    await page.locator('.settings .field input').first().fill('은우'); await page.locator('.settings .field textarea').fill('안녕'); await page.locator('.settings [type=submit]').click(); await page.waitForTimeout(800);
    const db = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb') || '{}')['diary_users/u1']), sent = reqs.filter((x) => x.profile);
    rec('C18 프로필 수정: 이름은 EP 프로필(auth)로 보내고 소개는 Connect 에, 아이디는 보여 주고 바꾸기는 공통 설정으로', /^@.+Change$/.test(row) && link === 'https://eunupark.com/settings' && sent.length === 1 && sent[0].profile.name === '은우' && !('picture' in sent[0].profile) && db.bio === '안녕' && !errors.length, { row, link, sent, db, errors }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
