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
    const db={}; export const getFirestore=()=>db; export const connectFirestoreEmulator=()=>{};
    export const doc=(d,...p)=>({path:p.join('/'),id:p[p.length-1]});
    export const collection=(d,...p)=>({path:p.join('/')});
    export const getDoc=async(r)=>{st().reads.push(r.path);const v=mem[r.path];return{exists:()=>!!v,data:()=>v||{},id:r.id}};
    export const getDocs=async(q)=>{st().reads.push('list:'+(q.path||''));return{docs:[],forEach(){},empty:true,size:0}};
    export const query=(c)=>c; export const where=()=>({}); export const orderBy=()=>({}); export const limit=()=>({});
    export const writeBatch=()=>{const ops=[];return{set:(r,d)=>ops.push(['set',r,d]),update:(r,d)=>ops.push(['update',r,d]),delete:(r)=>ops.push(['delete',r]),commit:async()=>{ops.forEach(([k,r,d])=>{st().writes.push(k+':'+r.path);if(k==='set')mem[r.path]={...d};if(k==='update')mem[r.path]={...(mem[r.path]||{}),...d};if(k==='delete')delete mem[r.path]});save()}}};
    export const increment=(n)=>n; export const serverTimestamp=()=>0; export const deleteField=()=>null;`,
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
    const fab = await page.evaluate(() => { const f = document.querySelector('.w-fab'); if (!f) return null; const s = getComputedStyle(f); return s.position === 'fixed' && s.right === '24px' && s.bottom === '24px'; });
    rec('C1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, diary_* 컬렉션',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && fb.writes.some(w => /diary_users\/u1/.test(w)) && !fb.writes.some(w => /:(users|posts)\//.test(w)) && !errors.length, { calls: fb.calls, writes: fb.writes, ini, errors });
    rec('C1b 알림 벨은 오른쪽 위 프로필 왼쪽, + 버튼은 오른쪽 아래', bellBeforeAvatar && fab === true, { bellBeforeAvatar, fab });
    await signOut(page); await page.waitForTimeout(1000);
    const fb2 = await page.evaluate(() => window.__fb);
    rec('C2 로그아웃 → POST /api/logout + Firebase signOut, 로그인 게이트', reqs.includes('POST /api/logout') && fb2.calls.includes('signOut') && await loggedOutView(page), { reqs, calls: fb2.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } }, seed: SEED });
    await page.goto(base + '/#/u/jdavid'); await page.waitForTimeout(2500);
    const prof = await profileLoggedOut(page) && (await page.locator('.profile h1', { hasText: 'Johnson David' }).count()) === 1 && (await page.locator('.follow-btn').count()) === 0;
    await page.locator('.w-fab').click(); await page.waitForTimeout(300);
    const prompt = await page.locator('.login-prompt').count() === 1;
    await page.keyboard.press('Escape');
    await page.goto(base + '/#/'); await page.waitForTimeout(800);
    const gated = await loggedOutView(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await page.locator('.w-gate-btn').click(); await nav; const url = new URL(page.url());
    rec('C3 세션 없음 → 프로필은 보이고(Follow 없음) + 누르면 로그인 창, 탭은 게이트, 게이트 버튼이 auth 로그인으로(return 포함)', prof && prompt && gated && url.origin + url.pathname === 'https://auth.eunupark.com/login' && url.searchParams.get('return') === base + '/#/' && !errors.length, { url: page.url(), prof, gated, prompt, errors }); await ctx.close(); }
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
    await page.goto(base + '/#/'); await page.waitForTimeout(2500);
    await page.goto(base + '/#/new'); await page.waitForTimeout(2000);
    const types = await page.locator('.c-types button').allInnerTexts();
    const mixedForm = (await page.locator('.c-media.big').count()) === 1 && (await page.locator('.c-capseg').count()) === 1 && (await page.locator('.c-moods, .c-mood').count()) === 0;
    await require('./ui.cjs').shot(page, 'connect-new');
    rec('C7 + 작성기 = 종류 Mixed/Photo/Video/Music/Post(Article 없음), 첫 칸 Mixed(큰 칸 + 캡션 All/Each), 기분 없음', types.join(',') === 'Mixed,Photo,Video,Music,Post' && mixedForm, { types, mixedForm });
    await page.locator('.c-types button', { hasText: 'Post' }).click(); await page.waitForTimeout(200);
    const post = (await page.locator('.c-fileadd').count()) === 1 && (await page.locator('.c-slot').count()) === 0 && (await page.locator('.c-fileadd', { hasText: 'Add file' }).count()) === 1;
    const border = await page.evaluate(() => getComputedStyle(document.querySelector('.c-fileadd')).boxShadow);
    await require('./ui.cjs').shot(page, 'connect-post');
    rec('C8 Post = Add file 칸 하나(테두리 선 없음)', post && border === 'none', { post, border });
    await page.locator('.c-types button', { hasText: 'Video' }).click(); await page.waitForTimeout(200);
    const video = (await page.locator('.c-media.video').count()) === 1 && (await page.locator('.c-caption').count()) === 1;
    await page.locator('.c-types button', { hasText: 'Music' }).click(); await page.waitForTimeout(200);
    const music = (await page.locator('.c-media.audio').count()) === 1 && (await page.locator('.c-coverslot').count()) === 1;
    await page.locator('.c-types button', { hasText: 'Photo' }).click(); await page.waitForTimeout(200);
    const photo = (await page.locator('.c-media.big').count()) === 1;
    await page.locator('.c-capseg button', { hasText: 'Each' }).click(); await page.waitForTimeout(100);
    const each = (await page.locator('.c-caption').count()) === 0 && (await page.locator('.c-caphint').count()) === 1;
    rec('C9 Video·Music·Photo 칸, 작은 캡션, 캡션 Each', video && music && photo && each && !errors.length, { video, music, photo, each, errors });
    // 제목 없는 Post 가 그대로 올라간다
    await page.locator('.c-types button', { hasText: 'Post' }).click(); await page.waitForTimeout(200);
    await page.locator('textarea.c-body').fill('제목 없는 글');
    await page.locator('.composer button[type=submit]').click(); await page.waitForTimeout(1500);
    const saved = await page.evaluate(() => { const db = JSON.parse(localStorage.getItem('__fakedb') || '{}'); const k = Object.keys(db).find((x) => /^diary_entries\/[^/]+$/.test(x)); return k && db[k]; });
    const formErr = await page.locator('.form-error').first().textContent().catch(() => null);
    rec('C9b 제목 없는 Post 저장(제목 빈 값, 기분 0)', !!saved && saved.title === '' && saved.type === 'post' && saved.mood === 0 && saved.body === '제목 없는 글' && !errors.length, { saved, errors, formErr, url: page.url() });
    await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, api } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/#/'); await page.waitForTimeout(3000);
    const tabs = await page.locator('.tabs-top a').allInnerTexts();
    const cur = await page.locator('.tabs-top a[aria-current="page"]').innerText().catch(() => '');
    const today = (await page.locator('.today .today-map').count()) === 1 && (await page.locator('.today-side .opt-chip', { hasText: '25M from me' }).count()) === 1 && (await page.locator('.consent').count()) === 1 && !/\bnull\b/.test(await page.locator('.today-side').innerText());
    await require('./ui.cjs').shot(page, 'connect-today');
    rec('C10 위 탭 4개, #/ = Today(지도·Range·공유 시작 카드)', tabs.join(',') === 'Ancestry,Today,Lists,Recommendation' && cur === 'Today' && today, { tabs, cur, today, errors });
    await page.locator('.consent .btn').click(); await page.waitForTimeout(800);
    rec('C10b Start sharing → POST /api/share', api.includes('POST /api/share'), { api });

    await page.locator('.tabs-top a', { hasText: 'Lists' }).click(); await page.waitForTimeout(1200);
    const row = page.locator('.list-row').first();
    const listOk = (await page.locator('.list-row').count()) === 1 && /Johnson David/.test(await row.innerText()) && /Spent 52d 21h together/.test(await row.innerText()) && (await page.locator('.lists-top .switch-row', { hasText: 'Public' }).count()) === 1;
    await require('./ui.cjs').shot(page, 'connect-lists');
    await page.locator('.lists-top .switch').click(); await page.waitForTimeout(500);
    const pubWrite = await page.evaluate(() => window.__fb.writes.some((w) => w === 'update:diary_users/u1'));
    rec('C11 Lists = 함께 보낸 시간순 + Public 토글(diary_users.listPublic)', listOk && pubWrite, { listOk, pubWrite });

    await row.click(); await page.waitForTimeout(1500);
    const prof = page.url().endsWith('#/u/jdavid') && (await page.locator('.profile h1', { hasText: 'Johnson David' }).count()) === 1 && (await page.locator('.p-together', { hasText: 'Spent 52d 21h together' }).count()) === 1 && (await page.locator('.follow-btn').count()) === 0;
    const ptabs = await page.locator('.view-tabs .view-btn').evaluateAll((els) => els.map((b) => b.dataset.k));
    rec('C12 사람을 누르면 기존 프로필(함께한 시간, Follow 없음, 공개한 Lists 보기)', prof && ptabs.join(',') === 'grid,calendar,lists', { prof, ptabs, url: page.url() });
    await page.locator('.view-btn[data-k="lists"]').click(); await page.waitForTimeout(800);
    rec('C12b 프로필의 Lists 보기(공개)', (await page.locator('.profile-body .list-row').count()) === 0 && (await page.locator('.profile-body .lists').count()) === 1, {});

    await page.goto(base + '/#/recs'); await page.waitForTimeout(1500);
    const recOk = (await page.locator('.rec').count()) === 1 && (await page.locator('.rec-why', { hasText: 'Crossed paths on 4 days' }).count()) === 1;
    await require('./ui.cjs').shot(page, 'connect-recs');
    rec('C13 Recommendation = /api/recs 카드 + 이유', recOk && api.includes('GET /api/recs'), { recOk, api });

    await page.goto(base + '/#/family'); await page.waitForTimeout(1500);
    const meNode = (await page.locator('.fnode[data-id="me"] .fname').innerText().catch(() => '')) === '박은우';
    await page.locator('.fnode[data-id="me"] .fadd').click(); await page.waitForTimeout(200);
    const menu = await page.locator('.fmenu button').allInnerTexts();
    await page.locator('.fmenu button', { hasText: 'Add parent' }).click(); await page.waitForTimeout(300);
    await page.locator('.fam-edit .field input').first().fill('Kim Jinwoo');
    await page.locator('.fam-edit select').selectOption('m');
    await page.locator('.fam-edit button[type="submit"]').click(); await page.waitForTimeout(1000);
    const nodes = await page.locator('.fnode').count();
    const rel = await page.locator('.fnode:not([data-id="me"]) .frel').innerText().catch(() => '');
    const famWrite = await page.evaluate(() => window.__fb.writes.includes('set:connect_family/u1'));
    const lines = await page.locator('.tree-lines line').count();
    await require('./ui.cjs').shot(page, 'connect-family');
    rec('C14 Ancestry: + → Add parent → 트리에 Father, 선, connect_family 저장', meNode && menu.join(',') === 'Add parent,Add spouse,Add sibling,Add child' && nodes === 2 && rel === 'Father' && famWrite && lines >= 2 && !errors.length, { meNode, menu, nodes, rel, famWrite, lines, errors });

    await page.locator('#search-q').click(); await page.locator('#search-q').fill('park'); await page.locator('#search-q').press('Enter'); await page.waitForTimeout(800);
    const stabs = await page.locator('.chips .chip').evaluateAll((els) => els.map((e) => e.firstChild.textContent));
    rec('C15 오른쪽 위 검색창 → #/search, 탭 All/Users/Title/Content', /#\/search\?q=park$/.test(page.url()) && stabs.join(',') === 'All,Users,Title,Content' && !(await gateShown(page)), { url: page.url(), stabs });

    await page.locator('.w-avatar').click(); await page.getByRole('menuitem', { name: 'Edit profile' }).first().click(); await page.waitForTimeout(400);
    const settings = (await page.locator('.settings h2', { hasText: 'Edit profile' }).count()) === 1 && (await page.getByRole('button', { name: 'Change photo' }).count()) === 1 && (await page.getByRole('button', { name: 'Delete my location history' }).count()) === 1;
    rec('C16 프로필 수정(사진·이름·소개·공개범위·댓글 + 위치 기록 지우기)', settings, {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/#/'); await page.waitForTimeout(2500);
    const uname = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb') || '{}')['diary_users/u1']?.username);
    await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(1200);
    const view = await page.evaluate(() => [...document.querySelectorAll('.view-tabs .view-btn')].map((b) => ({ k: b.dataset.k, text: b.textContent.trim(), svg: !!b.querySelector('svg'), bg: getComputedStyle(b).backgroundColor })));
    rec('C17 내 프로필 보기 전환 = 배경 없는 아이콘(글자 없음): 그리드·달력·Lists·Ancestry', view.map((v) => v.k).join(',') === 'grid,calendar,lists,family' && view.every((v) => !v.text && v.svg && v.bg === 'rgba(0, 0, 0, 0)') && !errors.length, { view, errors }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
