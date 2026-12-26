const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://127.0.0.1:8765/';
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[]}).cfg=c;return {c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[]});
    const subs=[]; const auth={currentUser:null};
    const fire=()=>subs.forEach(f=>f(auth.currentUser));
    export const getAuth=()=>auth;
    export const onAuthStateChanged=(a,cb)=>{subs.push(cb);Promise.resolve().then(()=>cb(auth.currentUser));return()=>{}};
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser={uid:'u1'};fire();return{}};
    export const signOut=async()=>{st().calls.push('signOut');auth.currentUser=null;fire()};`,
  'firebase-firestore.js': `
    export const initializeFirestore=()=>({});export const persistentLocalCache=()=>({});export const persistentMultipleTabManager=()=>({});
    export const collection=()=>({});export const doc=()=>({});export const setDoc=async()=>{};export const deleteDoc=async()=>{};
    export const onSnapshot=(c,o,cb)=>{Promise.resolve().then(()=>cb({metadata:{fromCache:false},docs:[],docChanges:()=>[]}));return()=>{}};`,
};
async function setup(browser, { session, authDown }) {
  const page = await browser.newPage();
  const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://www.gstatic.com/firebasejs/**', r => {
    const f = r.request().url().split('/').pop();
    r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[f] });
  });
  await page.route('https://auth.eunupark.com/**', async r => {
    const u = new URL(r.request().url()); const key = r.request().method() + ' ' + u.pathname;
    reqs.push(key);
    if (authDown && u.pathname !== '/client.js') return r.abort(); // 정적 파일은 뜨고 API 만 실패하는 장애
    const cors = { 'access-control-allow-origin': base.slice(0, -1), 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
    const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
    if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
    if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
    if (u.pathname === '/api/session') return J(session);
    if (u.pathname === '/api/logout') { session = { user: null }; return J({ ok: true }); }
    if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs };
}
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
(async () => {
  const browser = await chromium.launch(); const out = [];
  const rec = (n, ok, d) => out.push([n, ok, d]);

  { const { page, errors } = await setup(browser, { authDown: true });
    await page.goto(base + 'index.html'); await page.waitForTimeout(1200);
    const gated = await gateShown(page); const grid = await page.isVisible('#grid');
    rec('A 인증 서버 불가 → 로그아웃으로 보지 않고 이 기기 메모로 계속(게이트 없음)', !gated && grid && !errors.length, { gated, grid, errors }); await page.close(); }

  { const { page, errors, reqs } = await setup(browser, { session: { user: null } });
    await page.goto(base + 'index.html'); await page.waitForTimeout(1200);
    const cfg = await page.evaluate(() => window.__fb?.cfg);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 5000 }).catch(() => null);
    const gated = await gateShown(page); await require('./ui.cjs').shot(page, 'memo-gate');
    await clickGateLogin(page); await nav; const url = page.url();
    rec('B 세션 없음 → 로그인 화면(게이트), 버튼이 로그인 페이지로 이동(return 포함)',
      gated && cfg?.projectId === 'wae-test' && url === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + 'index.html') && reqs.includes('GET /api/session') && !errors.length, { cfg, url, reqs, errors }); await page.close(); }

  { const { page, errors, reqs } = await setup(browser, { session: { user: { uid: 'u1', email: 'me@x.com', name: '박은우' }, customToken: 'TOKEN123' } });
    await page.goto(base + 'index.html'); await page.waitForTimeout(1500);
    await require('./ui.cjs').shot(page, 'memo');
    const ini = await avatarInitial(page); const gated = await gateShown(page);
    const calls = await page.evaluate(() => window.__fb.calls);
    rec('C 세션 있음 → custom token 로그인, 게이트 닫힘, 아바타에 세션 이름(이니셜)',
      calls.includes('customToken:TOKEN123') && ini === '박' && !gated && !errors.length, { ini, gated, calls, errors });
    // D 로그아웃
    await signOut(page); await page.waitForTimeout(800);
    const calls2 = await page.evaluate(() => window.__fb.calls); const gated2 = await gateShown(page);
    rec('D 로그아웃 → POST /api/logout + Firebase signOut, 로그인 화면', reqs.includes('POST /api/logout') && calls2.includes('signOut') && gated2, { gated2, calls2, reqs });
    // E 다른 탭에서 로그아웃된 상태로 복귀: 세션 null → 로컬 Firebase 사용자도 정리
    await page.close(); }

  { const { page, errors } = await setup(browser, { session: { user: { uid: 'u1', email: 'me@x.com', name: null }, customToken: 'T' } });
    await page.goto(base + 'index.html'); await page.waitForTimeout(1200);
    const ini = await avatarInitial(page);
    rec('F 이름이 없으면 이메일로 아바타 이니셜', ini === 'M' && !errors.length, { ini, errors }); await page.close(); }

  { const { page, errors } = await setup(browser, { session: { user: null } });
    await page.context().addCookies([{ name: 'wae_lang', value: 'en', url: base }]);
    await page.goto(base + 'index.html'); await page.waitForTimeout(1200);
    const label = await page.locator('.w-gate button.w-btn').first().textContent();
    rec('L 공통 언어 설정 en → 로그인 게이트 버튼이 영어', label.trim() === 'Sign in with Google' && !errors.length, { label, errors }); await page.close(); }
  { const { page, errors } = await setup(browser, { authDown: true });
    const old = new Date(2025, 2, 4, 12).getTime();
    await page.addInitScript(t => { if (sessionStorage.seeded) return; sessionStorage.seeded = 1;
      window.__seed = [{ id: 'a', title: '옛 메모', bg: '#ffffff', doc: '<p>내용</p><table class="tbl"><tbody><tr><td>1</td></tr></tbody></table><p>끝</p>', updated: t, created: t }];
      const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { const v = g.call(this, k); return v === null && this === localStorage && /memo/i.test(k) ? JSON.stringify(window.__seed) : v; }; }, old);
    await page.goto(base + 'index.html'); await page.waitForTimeout(1200);
    const date = () => page.locator('.card .dt').first().textContent();
    const d0 = await date(); await require('./ui.cjs').shot(page, 'memo-date');
    await page.click('.card'); await page.click('#back'); await page.waitForTimeout(500);
    const d1 = await date();
    await page.click('.card'); await page.click('#doc p'); await page.keyboard.type('x'); await page.click('#back'); await page.waitForTimeout(500);
    const d2 = await date(); const y = String(new Date().getFullYear());
    rec('G 카드 왼쪽 아래 수정한 날짜: 열어 보기만 하면 그대로, 고치면 오늘로', d0 === '2025.03.04 수정' && d1 === d0 && d2.startsWith(y) && !errors.length, { d0, d1, d2, errors }); await page.close(); }
  { const { page, errors } = await setup(browser, { authDown: true });
    const x = '<img src=x onerror="window.__xss=1"><b>굵게</b><a href="javascript:window.__xss=1">l</a>', b = { w: 200, h: 100, sw: 1, dash: 'solid', stroke: '', fill: '', color: '#000' };
    const blk = (o) => `<div class="blk" data-o="${JSON.stringify({ ...b, ...o }).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"></div>`;
    const evil = '<p>글</p>' + blk({ type: 'shape', shape: 'rect', html: x }) + blk({ type: 'diagram', nodes: [x, x] }) + blk({ type: 'chart', data: [{ l: x, v: x }] });
    await page.addInitScript(doc => { if (sessionStorage.seeded) return; sessionStorage.seeded = 1;
      window.__seed = [{ id: 'a', title: 'x', bg: '#ffffff', doc, updated: 1, created: 1 }];
      const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { const v = g.call(this, k); return v === null && this === localStorage && /memo/i.test(k) ? JSON.stringify(window.__seed) : v; }; }, evil);
    await page.goto(base + 'index.html'); await page.waitForTimeout(1200);
    await page.click('.card'); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const d = document.querySelector('#doc'); return { xss: window.__xss || 0, blk: d.querySelectorAll('.blk .box').length, on: d.querySelectorAll('[onerror]').length, js: d.querySelectorAll('a[href]').length, bold: d.querySelector('.content b')?.textContent }; });
    rec('H 붙여넣은 개체의 스크립트는 빠지고 서식은 남는다', r.xss === 0 && r.blk === 3 && r.on === 0 && r.js === 0 && r.bold === '굵게' && !errors.length, { r, errors }); await page.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
