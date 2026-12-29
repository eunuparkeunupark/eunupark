// Design SSO + Firestore(design_users/{uid}) + 공통 셸 브라우저 테스트
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const origin = 'http://studio.eunupark.com:8774', base = origin + '/design';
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
    export const getDocs=async(c)=>{st().reads.push('list:'+c.path);return{docs:[]}};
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
    // 로그인 전에 이 브라우저에 만든 디자인 하나
    await ctx.addInitScript(() => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('wae-projects', JSON.stringify([{ id: 'loc1', name: 'Local', w: 100, h: 100, updated: 1, pages: [{ id: 'p', bg: '#fff', els: [] }] }])); } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'design');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const title = await page.title(); const logo = await page.evaluate(() => document.querySelector('.w-logo')?.textContent);
    rec('E1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, 탭 제목은 Design · EP Studio, 로고는 Studio',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && title === 'Design · EP Studio' && logo === 'Studio' && !errors.length, { calls: fb.calls, ini, title, logo, errors });
    rec('E1b 디자인 목록은 design_users/u1/projects 에서 읽고, 로그인 전 디자인은 계정으로 올림(pages 는 JSON data, Studio 홈용 thumb)',
      fb.reads.includes('list:design_users/u1/projects') && fb.writes.includes('set:design_users/u1/projects/loc1|data,h,name,thumb,updated,w'), { reads: fb.reads, writes: fb.writes });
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
    await page.goto('http://127.0.0.1:8774/design/'); await page.waitForTimeout(2500);
    rec('E6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 이 브라우저 저장', reqs.length === 0 && !(await gateShown(page)) && !errors.length, { reqs, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const R = (id, x, y) => ({ id, type: 'rect', x, y, w: 100, h: 80, rot: 0, fill: '#CC0000', stroke: 'none', sw: 0, dash: 'solid', shadow: false });
    await ctx.addInitScript(els => { if (!localStorage.getItem('__seeded7')) { localStorage.setItem('__seeded7', '1'); localStorage.setItem('wae-projects', JSON.stringify([{ id: 'e7', name: 'Pro', w: 800, h: 600, updated: 1, pages: [{ id: 'p', bg: '#FFFFFF', els }] }])); } }, [R('a', 40, 40), R('b', 300, 200), R('c', 500, 400)]);
    const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8774/design/#d-e7'); await page.waitForTimeout(2000);
    const els = async () => { await page.waitForTimeout(900); return JSON.parse(await page.evaluate(() => localStorage.getItem('wae-projects')))[0].pages[0].els; };
    await page.keyboard.press('Control+a'); await page.keyboard.press('Alt+KeyA');
    const e1 = await els();
    await page.click('.el[data-id="b"]');
    await page.fill('#insp [data-f="w"]', '*2'); await page.press('#insp [data-f="w"]', 'Enter');
    await page.click('.el[data-id="c"]'); await page.keyboard.press('5'); await page.keyboard.press('Shift+KeyH');
    await page.keyboard.press('Control+Shift+KeyL');
    await page.mouse.click(5, 300); await page.click('.el[data-id="c"]', { force: true });
    const head = await page.textContent('#insp .ihead .it');
    const e2 = await els(); const b = e2.find(e => e.id === 'b'), c = e2.find(e => e.id === 'c');
    rec('E7 편집기: 왼쪽 정렬(Alt+A), 속성 패널 W 수식(*2), 투명도 키(5), 뒤집기(Shift+H), 잠금(잠긴 레이어는 클릭해도 선택 안 됨)',
      e1.every(e => e.x === 40) && b.w === 200 && c.op === 0.5 && c.flipX === true && c.lock === true && head === 'Page' && !errors.length, { xs: e1.map(e => e.x), b, c, head, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const R = (id, x, y) => ({ id, type: 'rect', x, y, w: 100, h: 80, rot: 0, fill: '#CC0000', stroke: 'none', sw: 0, dash: 'solid', shadow: false });
    await ctx.addInitScript(els => { if (!localStorage.getItem('__seeded8')) { localStorage.setItem('__seeded8', '1'); localStorage.setItem('wae-projects', JSON.stringify([{ id: 'e8', name: 'Multi', w: 800, h: 600, updated: 1, pages: [{ id: 'p', bg: '#FFFFFF', els }] }])); } }, [R('a', 100, 100), R('b', 300, 200)]);
    const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8774/design/#d-e8'); await page.waitForTimeout(2000);
    await page.click('.el[data-id="a"]');
    const quick = await page.$$eval('#toolbar button', bs => bs.map(b => b.title));
    const r = await (await page.$('#page')).boundingBox(), sc = r.width / 800;
    await page.keyboard.press('Escape');
    await page.mouse.move(r.x + 50 * sc, r.y + 50 * sc); await page.mouse.down(); await page.mouse.move(r.x + 500 * sc, r.y + 400 * sc, { steps: 5 }); await page.mouse.up();
    const se = await (await page.$('#overlay .h[data-h="se"]')).boundingBox();
    await page.mouse.move(se.x + se.width / 2, se.y + se.height / 2); await page.mouse.down(); await page.mouse.move(se.x + se.width / 2 + 300 * sc, se.y + se.height / 2 + 180 * sc, { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(900);
    const els = JSON.parse(await page.evaluate(() => localStorage.getItem('wae-projects'))).find(p => p.id === 'e8').pages[0].els;
    const a = els.find(e => e.id === 'a'), b = els.find(e => e.id === 'b');
    rec('E8 툴바에 채우기·테두리·그림자 버튼, 마키로 여러 개 고른 뒤 손잡이로 함께 크기 조절(그룹 없이)',
      ['Fill color', 'Border color', 'Shadow settings'].every(t => quick.includes(t)) && Math.round(a.w) === 200 && Math.round(b.x) === 500 && Math.round(a.x) === 100 && !errors.length, { quick, a, b, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, hasTouch: true });
    await ctx.addInitScript(() => { if (!localStorage.getItem('__seeded9')) { localStorage.setItem('__seeded9', '1');
      const R = id => ({ id, type: 'rect', x: 100, y: 100, w: 300, h: 200, rot: 0, fill: '#CC0000', stroke: 'none', sw: 0, dash: 'solid', shadow: false });
      localStorage.setItem('wae-rail-tab', 'slide');
      localStorage.setItem('wae-projects', JSON.stringify([{ id: 'e9', name: 'Deck', w: 800, h: 600, updated: 1, pages: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(n => ({ id: 'p' + n, bg: '#FFFFFF', els: [{ ...R('r' + n), name: n }] })) }])); } });
    const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8774/design/#d-e9'); await page.waitForTimeout(2000);
    const st = async () => { await page.waitForTimeout(1000); return page.evaluate(() => { const p = JSON.parse(localStorage.getItem('wae-projects')).find(x => x.id === 'e9').pages;
      return { o: p.map(x => x.els.map(e => e.name || '?').join('+') || '-').join(' '), ids: new Set(p.map(x => x.id)).size === p.length, on: [...document.querySelectorAll('#slides .sthumb')].findIndex(n => n.classList.contains('on')) }; }); };
    const box = async i => (await page.$$('#slides .sthumb'))[i].boundingBox();
    const got = {}; const step = (await box(1)).y - (await box(0)).y;
    // 꾹 눌러 A 를 두 칸 아래로
    let b = await box(0); const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(400);
    const lifted = await page.$$eval('#slides .sthumb.lift', n => n.length);
    await page.mouse.move(x, y + step * 2, { steps: 8 }); if (process.env.SHOT) { await page.waitForTimeout(250); await page.screenshot({ path: process.env.SHOT + '/design-slide-drag.png' }); } await page.mouse.up();
    got.drag = await st();
    await page.keyboard.press('Control+z'); got.undo = await st();
    // 맨 아래 가장자리에서 저절로 스크롤 → 끝으로
    b = await box(0); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, 895, { steps: 8 }); await page.waitForTimeout(2500); await page.mouse.up();
    got.edge = await st(); await page.keyboard.press('Control+z'); await st(); await page.$eval('#slides', n => { n.scrollTop = 0; });
    // Esc 는 취소
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + step, { steps: 4 }); await page.keyboard.press('Escape'); await page.mouse.up(); got.esc = await st();
    // 슬라이드 복사·붙여넣기·잘라내기·복제·삭제·이동
    await page.mouse.click(x, y); await page.keyboard.press('Control+c'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Control+v'); got.paste = await st();
    await page.keyboard.press('Delete'); got.del = await st();
    await page.keyboard.press('Control+x'); await page.keyboard.press('Control+v'); got.cut = await st();
    await page.keyboard.press('Control+ArrowUp'); got.up = await st();
    // 레이어를 고르면 레이어에
    await page.click('#page .el'); await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v'); got.el = await st();
    await page.keyboard.press('Delete'); await page.keyboard.press('Delete'); got.elDel = await st();
    // 한글 입력 상태: key 가 한글이어도 됨
    await page.click('#page .el'); await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ㅇ', code: 'KeyD', ctrlKey: true, bubbles: true, cancelable: true }))); got.ko = await st();
    // 터치: 꾹 누르면 옮기고, 바로 밀면 스크롤
    const cdp = await ctx.newCDPSession(page), T = (type, yy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: yy }] });
    await T('touchStart', y); await page.waitForTimeout(450); for (let i = 1; i <= 6; i++) await T('touchMove', y + step * i / 6); await T('touchEnd'); got.touch = await st();
    const s0 = await page.$eval('#slides', n => n.scrollTop);
    await T('touchStart', y + step * 2); for (let i = 1; i <= 8; i++) { await T('touchMove', y + step * 2 - i * 25); await page.waitForTimeout(16); } await T('touchEnd'); got.swipe = await st();
    const s1 = await page.$eval('#slides', n => n.scrollTop);
    const want = { drag: 'B C A D E F G H', undo: 'A B C D E F G H', edge: 'B C D E F G H A', esc: 'A B C D E F G H', paste: 'A B A C D E F G H', del: 'A B C D E F G H', cut: 'A B C D E F G H', up: 'B A C D E F G H', el: 'B+B A C D E F G H', elDel: 'B A C D E F G H', ko: 'B+B A C D E F G H', touch: 'A B+B C D E F G H', swipe: 'A B+B C D E F G H' };
    rec('E9 슬라이드: 꾹 눌러 순서 바꾸기(가장자리 스크롤·Esc 취소·되돌리기·터치), Ctrl+C/X/V/D·Delete·Ctrl+↑, 레이어를 고르면 레이어에, 한글 입력 상태',
      lifted === 1 && Object.entries(want).every(([k, v]) => got[k].o === v && got[k].ids) && got.drag.on === 2 && s1 > s0 && !errors.length, { lifted, got, s0, s1, errors }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
