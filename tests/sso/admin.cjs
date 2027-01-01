// admin.eunupark.com/record: 모두의 이용 기록(최신순)·사람별 기록, 그리고 각 서비스가 기록을 보내는 공통 client.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CLIENT = fs.readFileSync(path.join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://127.0.0.1:8786/';
const ADMIN = { uid: 'boss', name: 'Boss', email: 'boss@x.com', picture: null, admin: true };
const noon = new Date(); noon.setHours(0, 0, 0, 0);
const at = (h) => noon.getTime() - 86400000 + h * 3600000; // 어제 h시
const P = { d: { uid: 'david', name: 'David', email: 'd@x.com', picture: null }, k: { uid: 'kevin', name: '<img src=x onerror=window.__x=1>', email: 'k@x.com', picture: null } };
const ROWS = [
  { ...P.d, svc: 'memo', at: at(14), last: at(14) + 25 * 60000 },
  { ...P.d, svc: 'world', at: at(13), last: at(13) + 5000 },
  { ...P.k, svc: 'studio/design', at: at(0), last: at(0) + 80 * 60000 },
].map((r) => ({ id: r.uid + r.at, ...r }));

async function setup(browser, { docs = {}, user = ADMIN, rows = ROWS, size = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, ...size });
  const page = await ctx.newPage(), errors = [], gets = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => (process.env.SHOT ? r.continue() : r.abort()));
  await page.route('https://www.gstatic.com/firebasejs/**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' },
    body: `const D=${JSON.stringify(docs)};window.__del=[];const f=()=>({});export const initializeApp=f,getAuth=()=>({currentUser:{uid:'boss'}}),signInWithCustomToken=f,getFirestore=f,getDoc=f,setDoc=f,orderBy=f,limit=f,where=f,query=(c)=>c,collection=(d,c)=>c,doc=(d,c,i)=>c+'/'+i,deleteDoc=async(p)=>{window.__del.push(p)},getDocs=async(c)=>({docs:(D[c]||[]).map((x)=>({id:x.id,data:()=>x}))});` }));
  await page.route('https://auth.eunupark.com/**', (r) => {
    const u = new URL(r.request().url());
    const h = { 'access-control-allow-origin': base.slice(0, -1), 'access-control-allow-credentials': 'true', 'content-type': 'application/json' };
    const J = (b) => r.fulfill({ status: 200, headers: h, body: JSON.stringify(b) });
    if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
    if (u.pathname === '/api/session') return J({ user, customToken: 'CT' });
    if (u.pathname === '/api/config') return J({});
    if (u.pathname === '/api/members') return J({ members: [{ ...P.d, handle: 'dave', services: ['memo.eunupark.com'] }, { uid: 'guest_9', name: null, email: null, providers: [] }, { uid: 'anon', name: null, email: null, providers: [] }, { uid: 'guest_2', name: null, email: null, providers: [], status: 'banned', reason: 'x' }], total: 4 });
    if (u.pathname === '/api/record') {
      gets.push(r.request().method() + u.search);
      const uid = u.searchParams.get('uid'), svc = u.searchParams.get('svc'), before = Number(u.searchParams.get('before') || Infinity);
      const l = rows.filter((x) => (!uid || x.uid === uid) && (!svc || x.svc === svc || x.svc.startsWith(svc + '/')) && x.at <= before);
      return J({ records: l.slice(0, 100), next: l[100] ? l[100].at : null });
    }
    return r.abort();
  });
  return { ctx, page, errors, gets };
}
const lines = (page) => page.$$eval('#recList li', (els) => els.map((e) => [...e.children].map((c) => (c.querySelector('span:last-child') || c).textContent.trim()).join('|')));
const shot = async (page, n) => { if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, n + '.png') }); };

(async () => {
  const browser = await chromium.launch(); const out = [];
  const rec = (n, ok, d) => out.push([n, ok, d]);

  { const docs = { wae_reports: [{ id: 'r1', app: 'connect', from: 'kevin', target: 'david', tname: 'Dave', kind: 'content', ref: 'p/1', sample: '<img src=x onerror=window.__x=1>', reason: 'abuse', note: '욕했어요', ts: at(3) }, { id: 'r2', app: 'chill', from: '', target: 'guest_1', tname: 'Kid', kind: 'user', ref: 'room a', sample: '', reason: 'spam', note: '', ts: at(2) }],
      wae_errors: [{ id: 'e1', svc: 'chill', m: 'x is not defined', s: 'at a.js:1', n: 7, first: at(1), last: at(4) }] };
    const { ctx, page, errors } = await setup(browser, { docs });
    await page.goto(base + 'reports'); await page.waitForSelector('#prows td.acts');
    const t = (await page.locator('#prows tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')); await shot(page, 'admin-reports');
    await page.locator('#prows [data-a=suspend]').click(); const dlgOn = await page.locator('#dlg').isVisible(); await page.click('#dCancel');
    page.once('dialog', (d) => d.accept()); await page.locator('#prows [data-done=r2]').click(); await page.waitForTimeout(200);
    const left = await page.locator('#prows tr').count(); await page.click('#psub [data-p=errors]'); await page.waitForSelector('#prows [data-done=e1]');
    const er = await page.locator('#prows').innerText(); await shot(page, 'admin-errors');
    rec('R8 Reports: 신고(서비스·사람·이유·글, 글자로만)·정지 창·완료하면 지움, 오류 탭은 종류별 횟수', /Connect/.test(t[0]) && /David/.test(t[0]) && /욕설/.test(t[0]) && /욕했어요/.test(t[0]) && /계정 삭제됨/.test(t[1]) && dlgOn && left === 1
      && (await page.evaluate(() => window.__del.join())) === 'wae_reports/r2' && /x is not defined/.test(er) && /7/.test(er) && !(await page.evaluate(() => window.__x)) && !errors.length, { t, dlgOn, left, er, errors }); await ctx.close(); }

  { const { ctx, page, errors } = await setup(browser);
    await page.goto(base + 'record'); await page.waitForSelector('#recList li');
    const all = await lines(page), day = await page.textContent('#recList h2');
    await shot(page, 'admin-record');
    rec('R1 전체 기록: 최신순으로 시각·사람·서비스·쓴 시간, 이름은 글자로만',
      day === '어제' && all.length === 3 && all[0] === '14:00|David|Memo|25분' && all[1] === '13:00|David|World|<1분' && all[2] === `00:00|${P.k.name}|Studio · Design|1시간 20분` && !(await page.evaluate(() => window.__x)) && !errors.length, { day, all, errors });
    await page.click('#recList button[data-u="david"]'); await page.waitForSelector('#recBox.one #recList li');
    const one = await lines(page), who = await page.textContent('#recWho');
    await shot(page, 'admin-record-one');
    rec('R2 사람을 누르면 그 사람 기록만(주소에 남음)', page.url() === base + 'record?u=david' && one.join() === '14:00|Memo|25분,13:00|World|<1분' && who.includes('David') && who.includes('d@x.com'), { one, who, url: page.url() });
    await page.goBack(); await page.waitForFunction(() => document.querySelectorAll('#recList li').length === 3);
    await page.click('#recList button[data-u="kevin"]'); await page.waitForFunction(() => document.querySelectorAll('#recList li').length === 1);
    await page.click('#recAll'); await page.waitForFunction(() => document.querySelectorAll('#recList li').length === 3);
    rec('R3 뒤로 가기·전체 버튼 → 다시 모두의 기록', page.url() === base + 'record' && await page.isHidden('#recWho') && !errors.length, { url: page.url(), errors });
    await page.click('nav.tabs a[data-v="manage"]'); await page.click('#rows button[data-rec="david"]'); await page.waitForSelector('#recBox.one #recList li');
    rec('R4 Manage 에서 이름을 눌러도 그 사람 기록', page.url() === base + 'record?u=david' && (await lines(page)).length === 2, { url: page.url() });
    await ctx.close(); }

  { const rows = Array.from({ length: 130 }, (_, i) => ({ ...P.d, id: 'r' + i, svc: 'memo', at: at(20) - i * 1200000, last: at(20) - i * 1200000 }));
    const { ctx, page, gets } = await setup(browser, { rows, size: { viewport: { width: 375, height: 700 } } });
    await page.goto(base + 'record'); await page.waitForSelector('#recMore:visible'); const a = (await lines(page)).length;
    await shot(page, 'admin-record-phone');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    await page.click('#recMore'); await page.waitForFunction(() => document.querySelectorAll('#recList li').length === 130);
    rec('R5 더 보기로 옛 기록이 이어지고, 휴대폰에서 옆으로 넘치지 않는다', a === 100 && await page.isHidden('#recMore') && wide === 375 && gets.length === 2, { a, wide, gets });
    await ctx.close(); }

  { const now = Date.now(), docs = { world_visits: [{ id: 'v1', uid: 'guest_1', name: 'Kid', at: now - 600000, last: now - 300000 }], lightworld_visits: [{ id: 'v2', uid: 'david', email: 'd@x.com', name: 'Dave2D', at: now - 600000, last: now }], village_visits: [{ id: 'v3', uid: 'david', email: 'd@x.com', name: 'DaveVillage', at: now - 600000, last: now }],
      world_players: [{ id: 'guest_1', name: 'Kid', x: 1, z: 2, ts: now }], world_chat_log: [{ id: 'c1', uid: 'guest_1', name: 'Kid', text: 'hello', ts: now }] };
    const rows = [...ROWS, { ...P.d, id: 'n1', svc: 'newapp', at: at(1), last: at(1) }];
    const { ctx, page, errors, gets } = await setup(browser, { docs, rows });
    await page.goto(base + 'record'); await page.waitForSelector('#recSvc [data-s=newapp]');
    await page.click('#recSvc [data-s=studio]'); await page.waitForFunction(() => document.querySelectorAll('#recList li').length === 1);
    const st = await lines(page); await page.click('#recSvc [data-s=memo]'); await page.waitForFunction(() => /Memo/.test(document.querySelector('#recList')?.textContent)); const memo = await lines(page);
    await page.click('#recList button[data-u=david]'); await page.waitForSelector('#recBox.one #recList li'); const url = page.url();
    await page.click('#recSvc [data-s=world]'); await page.waitForFunction(() => /World/.test(document.querySelector('#recList').textContent)); const dw = await lines(page), hid = await page.isHidden('#v-world');
    rec('R9 서비스를 고르면 그 서비스만(하위 도구 포함, 새 서비스 버튼은 저절로), 사람과 같이 고를 수 있다', /Studio · Design/.test(st[0]) && memo.length === 1 && url === base + 'record?s=memo&u=david' && dw.join() === '13:00|World|<1분' && hid && !errors.length, { st, memo, url, dw, hid, errors });
    await page.click('#recAll'); await page.waitForSelector('#vrows tr'); const v = await page.innerText('#vrows'); await shot(page, 'admin-record-world');
    await page.click('#wsub [data-w=online]'); await page.waitForSelector('#orows .dot'); await page.click('#wsub [data-w=chat]'); await page.waitForSelector('#crows .txt'); const c = await page.innerText('#crows');
    await page.click('#wsub [data-w=visits]'); await page.click('#wsite [data-s=lightworld]'); await page.waitForFunction(() => /Dave2D/.test(document.querySelector('#vrows').textContent)); await page.click('#wsite [data-s=village]'); await page.waitForFunction(() => /DaveVillage/.test(document.querySelector('#vrows').textContent));
    await page.setViewportSize({ width: 375, height: 700 }); const wide = await page.evaluate(() => document.documentElement.scrollWidth); await shot(page, 'admin-record-world-phone'); await page.setViewportSize({ width: 1200, height: 800 });
    await page.goto(base + 'world'); await page.waitForSelector('#vrows tr');
    rec('R10 World 는 Record 안에서 접속(손님까지)·온라인·채팅·2D, 옛 /world 주소도 여기로, 위 메뉴에는 없음', /Kid/.test(v) && /hello/.test(c) && wide === 375 && page.url() === base + 'record?s=world' && !(await page.locator('nav.tabs [data-v=world]').count()) && await page.isHidden('#recBox') && !errors.length, { v, c, wide, url: page.url(), errors, gets });
    await ctx.close(); }

  { const { ctx, page, errors } = await setup(browser);
    await page.goto(base + 'manage'); await page.waitForSelector('#rows tr'); const t = await page.locator('#rows tr').allInnerTexts();
    rec('R11 Manage: 손님 임시 계정은 목록·인원수에서 빠지고, 밴한 손님만 해제할 수 있게 남는다', t.length === 2 && /David/.test(t[0]) && /손님/.test(t[1]) && /해제/.test(t[1]) && (await page.textContent('#count')) === '2명' && !errors.length, { t, errors }); await ctx.close(); }

  { const { ctx, page } = await setup(browser, { rows: [] });
    await page.goto(base + 'record'); await page.waitForSelector('.rec-none');
    rec('R6 기록이 없으면 빈 안내', (await page.textContent('.rec-none')) === '아직 기록이 없어요'); await ctx.close();
    const b = await setup(browser, { user: { ...ADMIN, admin: false } });
    await b.page.goto(base + 'record'); await b.page.waitForSelector('#state b');
    rec('R7 관리자가 아니면 기록을 부르지도 않는다', (await b.page.textContent('#state')).includes('관리자만') && !b.gets.length && await b.page.isHidden('#main'), b.gets); await b.ctx.close(); }

  // 서비스 쪽: 진짜 도메인 이름으로 빈 페이지를 띄우고 client.js 만 쓴다
  const visit = async (url, session) => {
    const ctx = await browser.newContext(), page = await ctx.newPage(), sent = [], errors = [];
    let status = 200;
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install();
    await ctx.route('**/*', (r) => {
      const q = r.request(), u = new URL(q.url());
      const h = { 'access-control-allow-origin': new URL(url).origin, 'access-control-allow-credentials': 'true', 'content-type': 'application/json' };
      if (u.hostname !== 'auth.eunupark.com' || new URL(url).hostname === 'auth.eunupark.com' && u.pathname === '/login') return r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>x</h1>' });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/record') { sent.push(q.method() + ' ' + u.searchParams.get('p')); return r.fulfill({ status, headers: h, body: '{}' }); }
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify(session) });
    });
    await page.goto(url);
    const check = () => page.evaluate(async () => { const c = await import('https://auth.eunupark.com/client.js'); await c.fetchSession(); await c.fetchSession(); });
    await check(); await page.waitForTimeout(150);
    return { ctx, page, sent, errors, check, setStatus: (s) => { status = s; } };
  };
  const signedIn = { user: { uid: 'david', name: 'David', email: 'd@x.com', prefs: {} }, customToken: 'CT' };
  const hide = (page, v) => page.evaluate((s) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s }); document.dispatchEvent(new Event('visibilitychange')); }, v);

  { const v = await visit('https://studio.eunupark.com/design/', signedIn);
    const count = async () => { await v.page.waitForTimeout(150); return v.sent.length; }; // 요청이 닿을 때까지
    const first = v.sent.slice();
    await v.page.clock.runFor(5 * 60000 + 100); const five = await count();
    await v.page.clock.runFor(60000); await hide(v.page, 'hidden'); const left = await count();
    await v.page.clock.runFor(20 * 60000); const away = await count();
    await hide(v.page, 'visible'); const back = await count();
    rec('C1 로그인한 사람이 서비스를 열면 한 번, 보는 동안 5분마다, 떠날 때·돌아올 때 알리고 숨긴 동안은 조용하다',
      first.join() === 'POST /design/' && five === 2 && left === 3 && away === 3 && back === 4 && !v.errors.length, { first, five, left, away, back, errors: v.errors });
    v.setStatus(401); await v.page.clock.runFor(5 * 60000); await v.page.waitForTimeout(100); const n = v.sent.length;
    await v.page.clock.runFor(30 * 60000);
    rec('C2 세션이 끝났다는 답(401)을 받으면 멈춘다', n === 5 && v.sent.length === 5, { n, end: v.sent.length }); await v.ctx.close(); }

  { const n = [];
    for (const [u, s] of [['https://world.eunupark.com/', { user: null }], ['https://eunupark.com/', signedIn], ['https://admin.eunupark.com/record', signedIn], ['https://auth.eunupark.com/login', signedIn]]) { const v = await visit(u, s); n.push(v.sent.length); await v.ctx.close(); }
    rec('C3 로그인 안 한 사람, 메인·관리자·로그인 화면은 기록하지 않는다', n.join() === '0,0,0,0', n); }

  await browser.close();
  for (const [n, ok, d] of out) console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(d)));
  process.exit(out.every((o) => o[1]) ? 0 : 1);
})();
