// EP Chill SSO + 손님 입장 + Firestore(chill_rooms/{rid}·call·call_signals) 브라우저 테스트
// Firestore 는 lightworld.cjs 와 같은 페이지 안 메모리 가짜. 캠·마이크는 가짜 장치.
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, signOut } = require('./ui.cjs');
const base = 'http://chill.eunupark.com:8784';
const FAKE = require('./chill-fake.cjs');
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
// 로비: 친구 z1(열린 방)·z2(잠긴 방)·z5(3시간 전), 요청 보낸 z6, 모르는 사람의 방은 안 보임
const LOBBY = () => { const now = Date.now(), pal = (u, n, o) => ({ u: ['u1', u], by: 'u1', ok: true, n: { u1: '박은우', [u]: n }, at: 1, ...o }), rm = (id, name, o) => ({ id, name, n: 1, since: now - 12 * 60000 - 5000, g: '', lock: false, ...o }); window.__seed = {
  'chill_rooms/live2345aaaa': { owner: 'z1', created: now - 900000, name: 'Friday', locked: false, n: 3, since: now - 12 * 60000 - 5000, ts: now, hostName: 'Jason' },
  'chill_rooms/lock2345bbbb': { owner: 'z2', created: now - 90000, name: '', locked: true, n: 2, since: now - 30000, ts: now, hostName: 'Mina' },
  'chill_rooms/lock2345bbbb/secret/pin': { pin: '1234' },
  'chill_rooms/other234cccc': { owner: 'z3', created: now - 900000, name: 'Stranger', locked: false, n: 2, since: now - 900000, ts: now, hostName: 'X' },
  'chill_pals/u1_z1': pal('z1', 'Jason'), 'chill_pals/u1_z2': pal('z2', 'Mina'), 'chill_pals/u1_z5': pal('z5', 'Old'), 'chill_pals/u1_z6': pal('z6', 'New', { by: 'z6', ok: false }),
  'chill_users/z1': { name: 'Jason', photo: '', on: true, ts: now + 60000, room: rm('live2345aaaa', 'Friday', { n: 3, g: 'race' }) },
  'chill_users/z2': { name: 'Mina', photo: '', on: true, ts: now + 60000, room: rm('lock2345bbbb', '', { n: 2, lock: true, since: now - 720000 - 90000 }) },
  'chill_users/z5': { name: 'Old', photo: '', on: false, ts: now - 3 * 3600000 - 5000 },
}; };
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('#lobby .room')].map((b) => ({ r: b.dataset.r, t: b.innerText.replace(/\s+/g, ' ').trim(), lock: !!b.querySelector('.rm-t svg') })));
const writes = (page) => page.evaluate(() => window.__fb.writes);
const tiles = (page) => page.evaluate(() => [...document.querySelectorAll('#grid .tile')].map((t) => ({ u: t.dataset.u, name: t.querySelector('.t-head b')?.textContent, crown: !!t.querySelector('.crown'), muted: !!t.querySelector('.t-mute svg') })));
const ready = (page) => page.waitForFunction(() => window.__chill, null, { timeout: 20000 }).catch(() => {});
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP chill.eunupark.com 127.0.0.1', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  // 한국어 화면으로 본다(고른 언어가 없으면 기기 언어를 따른다). 영어 화면은 아래 C42 에서
  const newContext = browser.newContext.bind(browser); browser.newContext = (o) => newContext({ locale: 'ko-KR', ...o });
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext({ viewport: { width: 432, height: 768 } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U }, seed: LOBBY });
    await page.goto(base + '/#online');
    await ready(page);
    await page.waitForSelector('#lobby .room', { timeout: 5000 }).catch(() => {});
    const cs0 = await cards(page);
    const ui0 = await page.evaluate(() => ({ enter: getComputedStyle(document.getElementById('enter')).display, mic: getComputedStyle(document.getElementById('bMic')).display, fab: !!document.getElementById('newRoom') }));
    const pal0 = await page.evaluate(() => [...document.querySelectorAll('#lobby .fr')].map((f) => f.querySelector('b').textContent + ':' + f.querySelector('i').textContent + (f.classList.contains('on') ? '*' : '')).join()), two0 = await page.evaluate(async () => { const w = innerWidth, X = (q) => Math.round(document.querySelector(q).getBoundingClientRect().left), on = () => [...document.querySelectorAll('#ltabs button')].map((b) => +b.classList.contains('on')).join(''), a = [X('.lb-l') < 60, X('.lb-r') >= w - 60, on()], T = document.querySelectorAll('#ltabs button'); T[1].click(); await new Promise((r) => setTimeout(r, 120)); const mid = X('.lb-r'); await new Promise((r) => setTimeout(r, 1000)); return [...a, mid > 20 && mid < w, X('.lb-r') < 60, on(), document.documentElement.scrollWidth <= w].join(); });
    rec('C0 주소만 열면 로비: 친구 쪽(요청·접속 중 초록·마지막 접속)과 친구가 연 방 쪽을 아래 버튼 두 개로 쓱 넘김, 친구가 있는 방만(모르는 사람 방 없음) 이름·인원·게임·시간·자물쇠, 입장 카드·마이크 버튼 없음, + 새 방',
      pal0 === 'New:친구 요청,Jason:접속 중*,Mina:접속 중*,Old:3시간 전' && two0 === 'true,true,10,true,true,01,true' &&
      cs0.length === 2 && cs0[0].r === 'live2345aaaa' && /Friday/.test(cs0[0].t) && /Jason/.test(cs0[0].t) && /\b3\b/.test(cs0[0].t) && /12분째/.test(cs0[0].t) && /얼굴 레이스/.test(cs0[0].t) && !cs0[0].lock
      && /Mina의 방/.test(cs0[1].t) && cs0[1].lock && ui0.enter === 'none' && ui0.mic === 'none' && ui0.fab && !errors.length, { pal0, two0, cs0, ui0, errors });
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
      && w.some((x) => new RegExp('^set:chill_rooms/' + RID + '/call_signals/[^|]+\\|data,from,to,ts$').test(x)) && !errors.length, { tl, w, errors });
    await page.click('#bMem'); await page.click('#mem [data-m="report"][data-u="z9"]'); await page.locator('.w-report button', { hasText: /Block only|차단만/ }).click(); await page.waitForTimeout(600);
    const gone = await tiles(page), bdoc = await page.evaluate(() => window.__fdb.docs['connect_blocks/u1/u/z9']);
    rec('C4b 멤버 목록 ⋯ → 차단만: connect_blocks 에 저장되고 그 사람 칸이 나에게서 사라짐', gone.length === 1 && gone[0].u === 'u1' && bdoc?.name === 'Jason' && !errors.length, { gone, bdoc, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/?r=' + RID);
    await ready(page);
    const st = await page.evaluate(() => ({ calls: window.__fb.calls, name: document.querySelector('#enter [name=name]').value, guest: document.getElementById('account').classList.contains('guest') }));
    await page.click('#enter .en-go'); await page.waitForTimeout(300);
    const stay = await page.evaluate(() => !document.getElementById('enter').hidden);
    await page.fill('#enter [name=name]', 'Savanah'); await page.click('#enter .en-go');
    await page.waitForFunction((r) => window.__fdb.docs['chill_rooms/' + r + '/call/guest_ab12cd'], RID, { timeout: 10000 }).catch(() => {});
    const row = await page.evaluate((r) => window.__fdb.docs['chill_rooms/' + r + '/call/guest_ab12cd'], RID);
    rec('C5a 손님 입장 카드에 약관·개인정보 처리방침 링크', await page.evaluate(() => document.querySelectorAll('#enLaw a[href*="eunupark.com/"]').length === 2));
    rec('C5 세션 없음 → /api/guest 손님 토큰(게이트 없음), 이름 비면 못 들어가고 이름을 쓰면 그 이름으로 참가(chill.name 기억)',
      reqs.includes('POST /api/guest') && st.calls.includes('customToken:GT') && st.name === '' && st.guest && stay && !(await gateShown(page)) && row && row.name === 'Savanah'
      && (await page.evaluate(() => localStorage.getItem('chill.name'))) === 'Savanah' && !errors.length, { st, stay, row, reqs, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(2500); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    const calls = await s.page.evaluate(() => window.__fb?.calls || []);
    rec('C6 인증 서버 장애 → 로그아웃으로 보지 않음(Firebase 로그아웃 없음, 게이트 없음), 폰 하나로 하는 게임만 되는 안내', !calls.includes('signOut') && !(await gateShown(s.page)) && (await s.page.locator('.lb-off').count()) === 1, { calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8784/?r=demo2345abcd&name=Tester');
    await ready(page);
    await page.click('#enter .en-go'); await page.waitForTimeout(500);
    rec('C7 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 로컬 데모로 입장',
      reqs.length === 0 && !errors.length && await page.evaluate(() => document.getElementById('enter').hidden && document.querySelectorAll('#grid .tile').length === 1), { reqs, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 432, height: 768 } });
    const { page, errors } = await setup(ctx, { session: { value: U }, seed: LOBBY });
    await page.addInitScript(() => { if (!sessionStorage.getItem('t.once')) { sessionStorage.setItem('t.once', '1'); window.__deny = /keys\/u1$/; } });
    await page.goto(base + '/#online');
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
  { const ctx = await browser.newContext({ viewport: { width: 432, height: 768 }, hasTouch: true });
    const { page, errors } = await setup(ctx, { session: { value: U }, seed: LOBBY });
    const labels = () => page.evaluate(() => [...document.querySelectorAll('#home .gc b')].map((b) => b.innerText.replace(/\s+/g, '')));
    await page.goto(base + '/'); await ready(page); await page.waitForSelector('#lobby .room', { timeout: 5000 }).catch(() => {});
    const look = () => page.evaluate(() => { const L = document.querySelector('.logo').getBoundingClientRect(), s = document.getElementById('sw').getBoundingClientRect(); return { on: document.querySelector('#sw [aria-pressed=true]').textContent, lobby: !document.getElementById('lobby').hidden, fab: document.getElementById('newRoom').getClientRects().length > 0, back: !document.getElementById('bBack').hidden, right: s.left >= L.right && s.left - L.right < 30 }; });
    const h0 = await look(), on = (await cards(page)).length;
    await page.click('#sw [data-h=offline]'); await page.waitForSelector('#home .gc'); const h2 = await labels(), h1 = new Set(h2), off = await look();
    const gray = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.gc')); return [c.borderTopWidth, c.boxShadow !== 'none', [...document.querySelectorAll('#home .gc')].every((b) => b.querySelector('svg.gc-t').children.length > 2 && /^\d+(-\d+)?$/.test(b.querySelector('small').innerText.trim()))]; });
    await page.click('#sw [data-h=""]'); const again = await look(); await page.click('#sw [data-h=offline]'); await page.waitForSelector('#home .gc');
    await page.click('[data-gn=tool]'); const tools = (await labels()).join(); await page.click('[data-gn=all]');
    rec('C10 첫 화면 = Online 로비, 로고 오른쪽 스위치로 Offline 을 오감, Offline = 폰 수를 고르지 않는 게임 목록 하나(겹치는 게임 없음), 돌림판은 게임이 아니라 도구 칸에',
      h0.on === '온라인' && h0.lobby && h0.fab && h0.right && !h0.back && off.on === '오프라인' && !off.lobby && !off.fab && !off.back && again.on === '온라인' && again.lobby && String(gray) === '1px,true,true' && on === 2 && h1.size === h2.length && h2.slice(0, 4).join() === '얼굴레이스,한줄탈출,지렁이게임,줄넘기' && ['오렌지게임', '윷놀이', '빙고'].every((x) => h2.includes(x)) && !h2.includes('돌림판') && tools === '돌림판' && !h2.includes('웃음참기') && h2.includes('사목') && h2.includes('동물파이브') && !h2.some((x) => /[a-z]{3}/i.test(x)) && h2.includes('댄스타임') && h2.length === 40 && !h2.some((x) => /Phone/.test(x)) && !errors.length, { h0, off, again, gray, on, h2, tools, errors });
    // One-Phone 라이어게임: 4명이 돌려 보면 라이어 한 명, 나머지는 같은 단어
    await page.click('[data-h="offline/liar"]'); await page.click('.op [data-a=go]');
    const ws = [];
    for (let i = 0; i < 4; i++) { await page.click('.op [data-a=ok]'); ws.push(await page.innerText('.op .lr-w')); await page.click('.op [data-a=ok]'); }
    const li = ws.indexOf('라이어'), cit = ws.filter((w) => w !== '라이어');
    await page.click('.op [data-a=vote]'); await page.click(`.op [data-a=pick][data-v="${(li + 1) % 4}"]`); await page.click('.op [data-a=ok]');
    const fin = await page.innerText('.op');
    await page.click('#bBack'); await page.waitForTimeout(100);
    rec('C11 Offline 라이어게임(폰 하나): 한 명만 라이어, 나머지는 같은 단어, 다른 사람을 뽑으면 라이어 승리, 뒤로 = 목록',
      cit.length === 3 && new Set(cit).size === 1 && /라이어 승리/.test(fin) && fin.includes(cit[0]) && (await labels()).length === h2.length && !errors.length, { ws, fin, errors });
    // Multi-Phone: 게임을 누르면 통화 없는 방(mp0+코드), 마이크를 안 엶, QR·코드, 로비에는 안 나옴
    await page.addInitScript(() => { window.__gum = 0; const m = navigator.mediaDevices, g = m && m.getUserMedia && m.getUserMedia.bind(m); if (g) m.getUserMedia = (x) => { window.__gum++; return g(x); }; });
    await page.goto(base + '/#multi'); await page.waitForSelector('.gc[data-g=bell]', { timeout: 8000 }).catch(() => {});
    const h3 = await labels(); // 옛 주소 #multi 도 같은 목록
    await page.click('.gc[data-g=bell]'); await page.waitForSelector('.mp-wait .qr svg', { timeout: 10000 }).catch(() => {});
    await page.waitForFunction(() => document.querySelectorAll('.mp-who > span').length === 1, null, { timeout: 8000 }).catch(() => {});
    const mp = await page.evaluate(() => { const r = new URLSearchParams(location.search).get('r'), d = window.__fdb.docs; return { r, code: document.querySelector('.mp-code b')?.textContent, row: d[`chill_rooms/${r}/call/u1`], room: Object.keys(d[`chill_rooms/${r}`] || {}), gum: window.__gum, mic: getComputedStyle(document.getElementById('bMic')).display, tabs: getComputedStyle(document.getElementById('tabs')).display, enter: document.getElementById('enter').hidden }; });
    await page.click('.mp-wait [data-a=pick]'); await page.waitForSelector('body.ingame .fb-five', { timeout: 8000 }).catch(() => {});
    const play = await page.evaluate(() => ({ g: window.__chill.games.st.pub.game, n: window.__chill.games.st.pub.players.length }));
    rec('C12 Offline 동물 파이브(각자 폰): 누르면 mp0+코드 방에 바로 들어가 QR·코드, 마이크 안 엶·통화 버튼 없음, Start 로 시작(혼자면 로봇)',
      h3.length === h2.length && /^mp0[a-z2-9]{5}$/.test(mp.r || '') && mp.code === mp.r.slice(3).toUpperCase() && mp.row && mp.row.mic === false && mp.gum === 0 && mp.mic === 'none' && mp.tabs === 'none' && mp.enter && play.g === 'bell' && play.n >= 2 && !errors.length, { h3, mp, play, errors }); await ctx.close(); }
  // 통화 연결 튼튼함: 한 페이지에 두 사람(createCall 두 개) + 말썽 부리는 가짜 신호 저장소. 실제 WebRTC 로 이어지는지
  { const all = []; // 말썽마다 따로 연 페이지에서 동시에
    const run = async (mode) => { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8784/?r=demo2345abcd&name=Tester'); await ready(page);
    const res = await page.evaluate(async (mode) => {
      const { createCall } = await import('/js/call.js');
      const rows = new Map(), subs = {}, mem = new Set(); let writes = 0, k = 0;
      const box = { a: [], b: [] };
      const emit = () => { for (const f of mem) f([...rows.values()]); };
      const store = (uid) => ({ me: { uid }, async setCall(r, st) { if (st) rows.set(uid, { id: uid, ...st, ts: Date.now() }); else rows.delete(uid); emit(); },
        signals(r, cb) { subs[uid] = cb; return () => { delete subs[uid]; }; }, async dropSignal() {},
        async sendSignal(r, to, data) { k++; writes++; const d = JSON.stringify(data);
          if (mode === 'reject' && k <= 2) throw new Error('unavailable'); // 처음 두 번은 쓰기 실패
          if (mode === 'lost' && k === 1) return; // 첫 제안이 사라짐
          box[to].push({ id: Math.random() + '', from: uid, to, data: d }); } });
      // 뒤섞기: 모아서 SDP 를 맨 나중에
      const iv = setInterval(() => { for (const u of ['a', 'b']) if (subs[u] && box[u].length) { const l = box[u].splice(0); if (mode === 'shuffle') l.sort((x, y) => /"type":"sdp"/.test(x.data.slice(0, 20)) - /"type":"sdp"/.test(y.data.slice(0, 20))); for (const x of l) subs[u](x); } }, mode === 'shuffle' ? 700 : 30);
      const mk = (uid) => { const c = createCall({ store: store(uid), rid: 'x', nr: 0 }); mem.add((r) => c.setMembers(r.map((x) => ({ ...x })))); return c; };
      const A = mk('a'), B = mk('b'), t0 = Date.now(); await A.join({ voice: false }); await B.join({ voice: false });
      const until = async (f, ms) => { const e = Date.now() + ms; while (Date.now() < e) { if (f()) return true; await new Promise((r) => setTimeout(r, 50)); } return false; };
      const ok = await until(() => A.ready('b') && B.ready('a'), 30000), ms = Date.now() - t0, w = writes;
      let cam = null, again = null, lossy = null;
      if (mode === 'lossy' && ok) { // 가짜 통계: 중계(relay) + 영상 손실 → 중계 단계(400k)에서 더 내려가고, 좋아지면 돌아옴
        const g = RTCPeerConnection.prototype.getStats; let loss = 0;
        RTCPeerConnection.prototype.getStats = async function () { const m = new Map(); (await g.call(this)).forEach((v, id) => m.set(id, { ...v, ...(v.type === 'local-candidate' ? { candidateType: 'relay' } : {}), ...(v.type === 'outbound-rtp' ? { qualityLimitationReason: 'none' } : {}) })); m.set('zz', { type: 'remote-inbound-rtp', kind: 'video', fractionLost: loss }); return m; };
        await A.toggleCam(); const enc = () => A.peers.get('b').videoSender.getParameters().encodings[0];
        const relay = await until(() => enc().maxBitrate === 400000, 6000), fps = enc().maxFramerate; loss = 0.3;
        const down = await until(() => enc().maxBitrate < 400000, 7000), fpsDown = enc().maxFramerate; loss = 0;
        lossy = { relay, fps, down, fpsDown, up: await until(() => enc().maxBitrate === 400000, 30000) };
        RTCPeerConnection.prototype.getStats = g;
      }
      if (mode === 'plain' && ok) {
        cam = await A.toggleCam(); const got = await until(() => B.peers.get('a')?.video, 3000); await new Promise((r) => setTimeout(r, 3000));
        const p = A.peers.get('b').videoSender.getParameters(); cam = { cam, got: !!got, pref: p.degradationPreference, fps: p.encodings[0].maxFramerate };
        // 네트워크가 바뀜(online) → 새 길 찾기가 돌고 계속 이어져 있음
        const uf = () => (A.peers.get('b').pc.currentLocalDescription.sdp.match(/ice-ufrag:(\S+)/) || [])[1], u0 = uf(); dispatchEvent(new Event('online'));
        again = { ice: await until(() => uf() !== u0, 5000), ok: await until(() => A.ready('b') && B.ready('a') && A.peers.get('b').pc.connectionState === 'connected', 5000) };
      }
      A.destroy(); B.destroy(); clearInterval(iv); return { ok, ms, writes: w, cam, again, lossy };
    }, mode); all.push(...errors); await ctx.close(); return res; };
    const [plain, shuffle, reject, lost, L] = await Promise.all(['plain', 'shuffle', 'reject', 'lost', 'lossy'].map(run)), errors = all, lossy = L.lossy || {};
    if (process.env.VERBOSE) require('fs').writeFileSync(process.env.VERBOSE, JSON.stringify({ plain, shuffle, reject, lost, lossy }));
    rec('C13 통화 연결: 신호가 뒤섞이거나(후보가 SDP 보다 먼저) 쓰기가 실패하거나 첫 제안이 사라져도 이어짐, 캠은 프레임 우선, online 이면 길을 새로 찾고 계속 연결',
      plain.ok && plain.writes <= 6 && plain.cam.got && plain.cam.pref === 'maintain-framerate' && plain.cam.fps >= 15 && plain.again.ice && plain.again.ok && shuffle.ok && shuffle.ms < 10000 && reject.ok && reject.ms < 10000 && lost.ok && !errors.length, { plain, shuffle, reject, lost, errors });
    rec('C14 캠 화질: 중계 연결도 400kbps·20fps 이상, 손실이 이어지면 프레임은 15fps 이상 지키며 내려가고 좋아지면 다시 올라옴',
      lossy.relay && lossy.fps >= 20 && lossy.down && lossy.fpsDown >= 15 && lossy.up, lossy); }
  // 목소리: 보통은 마이크 트랙 그대로(다시 다듬으면 음질이 떨어졌음), 강하게만 RNNoise. 소리는 RED, 작은 칸 캠은 적게 보냄, 탭 소리 섞기가 끝나면 다시 마이크 그대로
  { const ctx = await browser.newContext({ permissions: ['microphone', 'camera'] }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8784/?r=demo2345abcd&name=Tester'); await ready(page);
    const v = await page.evaluate(async () => {
      const { createCall } = await import('/js/call.js'), rows = new Map(), subs = {}, mem = new Set(), wait = (ms) => new Promise((q) => setTimeout(q, ms));
      const until = async (f, ms) => { const e = Date.now() + ms; while (Date.now() < e) { if (f()) return true; await wait(50); } return false; };
      const mk = (uid) => { const c = createCall({ rid: 'x', nr: 1, store: { me: { uid }, async setCall(r, st) { if (st) rows.set(uid, { id: uid, ...st, ts: Date.now() }); else rows.delete(uid); for (const f of mem) f([...rows.values()]); },
        signals(r, cb) { subs[uid] = cb; return () => {}; }, async dropSignal() {}, async sendSignal(r, to, d) { const j = JSON.stringify(d); setTimeout(() => subs[to] && subs[to]({ id: Math.random() + '', from: uid, to, data: j }), 5); } } }); mem.add((r) => c.setMembers(r.map((x) => ({ ...x })))); return c; };
      const A = mk('a'), B = mk('b'); await A.join(); await B.join(); const ok = await until(() => A.ready('b') && B.ready('a'), 15000);
      const p = A.peers.get('b'), tr = () => p.audioSender.track, red = (c, u) => /red$/i.test(c.peers.get(u).audioSender.getParameters().codecs[0]?.mimeType || '');
      await wait(600); const mic = tr(), normal = { ...A.voice }, s1 = [red(A, 'b'), red(B, 'a')];
      A.toggleMic(); const muted = tr().enabled; A.toggleMic();
      // 탭 소리(Plus): 가짜 화면 + 소리
      A.setHq(true); const ac = new AudioContext(), o = ac.createOscillator(), dst = ac.createMediaStreamDestination(); o.connect(dst); o.start(); const cv = document.createElement('canvas'); cv.getContext('2d');
      navigator.mediaDevices.getDisplayMedia = async () => new MediaStream([...cv.captureStream(5).getTracks(), ...dst.stream.getTracks()]);
      await A.startScreen(); await wait(100); const mixed = tr() !== mic && tr().readyState === 'live'; A.stopScreen(); await wait(100); const back = tr() === mic && mic.readyState === 'live' && mic.enabled;
      const rate = p.audioSender.getParameters().encodings[0].maxBitrate;
      // 캠: 상대가 360px 로 보면 600kbps 까지만
      await A.toggleCam(); await until(() => B.peers.get('a')?.video, 3000); const el = document.createElement('video'); el.muted = true; el.style.cssText = 'position:fixed;left:0;top:0;width:350px;height:350px'; document.body.append(el); el.srcObject = B.peers.get('a').video;
      const small = await until(() => p.videoSender.getParameters().encodings[0].maxBitrate === 600000, 5000);
      await A.setNr(2); const strong = { ...A.voice }; await wait(200); const swapped = tr() !== mic && tr().readyState === 'live'; await A.setNr(0); const off = { ...A.voice };
      A.destroy(); B.destroy(); return { ok, normal, s1, muted, mixed, back, rate, small, strong, swapped, off };
    });
    rec('C39 목소리: 보통·끄기는 마이크 트랙 그대로, 강하게만 RNNoise + 게이트, 소리 RED(손실에 강함), 음소거, 탭 소리 섞고 끝나면 마이크로 돌아옴, 작은 칸 캠은 600kbps 까지만',
      v.ok && v.normal.direct && !v.normal.rn && v.s1.every(Boolean) && v.muted === false && v.mixed && v.back && v.rate === 96000 && v.small && !v.strong.direct && v.strong.rn && v.strong.gate && v.swapped && v.off.direct && !errors.length, { v, errors });
    await ctx.close(); }
  // 승리 소리: 미리 구운 버퍼 하나로(바쁜 순간에 수십 개를 실시간 합성하다 끊기지 않게), 최대치를 안 넘음
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8784/?r=demo2345abcd&name=Tester'); await ready(page); await page.mouse.click(5, 300);
    const w = await page.evaluate(async () => {
      const { sound, audioCtx } = await import('/js/sound.js'), c = audioCtx(); await c.resume(); let osc = 0; const src = [];
      const o0 = c.createOscillator.bind(c), b0 = c.createBufferSource.bind(c); c.createOscillator = () => { osc++; return o0(); }; c.createBufferSource = () => { const n = b0(); src.push(n); return n; };
      sound.readyWin(); await sound.win(); const d = src[0].buffer.getChannelData(0); let pk = 0; for (const x of d) pk = Math.max(pk, Math.abs(x));
      return { state: c.state, osc, n: src.length, len: src[0].buffer.duration, pk }; });
    rec('C40 승리 소리(폭죽 + 팡파레)는 미리 구운 버퍼 하나로 틀고 최대치를 넘지 않음', w.state === 'running' && w.osc === 0 && w.n === 1 && w.len >= 2.9 && w.pk > 0.2 && w.pk < 1 && !errors.length, { w, errors }); await ctx.close(); }
  // 캠 필터: MediaPipe CDN 을 막아(모델 없음) 영상이 멈추지 않는지 + 머리 자세 계산·떨림 거르기·선글라스 모델·셰이더
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await ctx.route(/cdn\.jsdelivr\.net|storage\.googleapis\.com/, (r) => r.abort());
    await page.goto('http://127.0.0.1:8784/?r=demo2345abcd&name=Tester'); await ready(page);
    const r = await page.evaluate(async () => {
      const T = await import('/js/facetrack.js'), S = await import('/js/shades.js'), B = await import('/js/beauty.js'), wait = (ms) => new Promise((q) => setTimeout(q, ms));
      // 자세: 표준 점을 아는 각도(yaw 0.4)·크기 12·자리로 돌려 놓고 되찾기
      const src = await (await fetch('/js/facetrack.js')).text(), b = JSON.parse('[' + src.match(/BASIS = \[([^\]]+)\]/)[1] + ']'), a = 0.4, pts = {};
      for (let k = 0; k < b.length; k += 5) { const [i, x, y, z] = b.slice(k, k + 4); pts[i] = { x: 12 * (Math.cos(a) * x + Math.sin(a) * z) + 300, y: 12 * y + 200, z: 12 * (-Math.sin(a) * x + Math.cos(a) * z) }; }
      const p = T.poseOf((i) => pts[i]), pose = Math.abs(p.s - 12) < 0.01 && Math.abs(p.R[0] - Math.cos(a)) < 1e-3 && Math.abs(p.R[2] - Math.sin(a)) < 1e-3 && Math.abs(p.t[0] - 300) < 0.1 && Math.abs(p.t[1] - 200) < 0.1;
      // 거르기: 작은 떨림은 줄이고, 크게 움직이면 그대로 따라감
      const f0 = new Float32Array(468 * 3).fill(0.5); f0[3 * 234] = 0.4; f0[3 * 454] = 0.6; const mv = (d) => { const f = f0.slice(); for (let i = 0; i < 468; i++) f[3 * i] += d; return f; };
      const calm = (T.filterLm(f0, mv(0.0004), 640, 480)[0] - 0.5) / 0.0004, fast = (T.filterLm(f0, mv(0.02), 640, 480)[0] - 0.5) / 0.02;
      // 안경 모델(파일에서 온 것 포함): 숫자·인덱스가 맞고, 앞에서 본 폭이 얼굴만 하고, 뿔테 그늘·렌즈가 있음
      const shapes = [...new Set([...S.SHADES, ...S.GLASSES].map((s) => s.shape))]; await Promise.all(shapes.map(S.loadShape));
      const model = shapes.filter((k) => ![6, 9].every((q) => { const g = S.buildShades(q, k); if (!g) return false; let x = 0; for (let i = 0; i < g.v.length; i += 8) if (g.v[i + 6] === 2) x = Math.max(x, g.v[i]); return g.v.every(Number.isFinite) && g.v.length / 8 < 65536 && g.i.reduce((a, b) => Math.max(a, b), 0) < g.v.length / 8 && g.nLens > 100 && g.i.length === g.nFrame + g.nPad + g.nLens + g.nHead && x > 5 && x < 7.2; }));
      // 수염: 종류마다 가닥이 있고, 콧수염만·턱수염만은 그 자리에만, 입술 위에는 뿌리가 없음
      const D = await import('/js/beard.js'), { XYZ } = await import('/js/facemesh.js'), hair = D.BEARDS.map((_, k) => { const g = D.growBeard(k, 40); let lo = 99, hi = -99; for (let i = 0; i < g.n; i++) { let y = 0; for (let q = 0; q < 3; q++) y += XYZ[3 * g.ids[3 * i + q] + 1] * g.w[3 * i + q]; lo = Math.min(lo, y); hi = Math.max(hi, y); } return { n: g.n, ok: g.fix.every(Number.isFinite), lo, hi }; });
      const beard = hair.every((h) => h.ok && h.n > 150) && hair[1].lo > -5.1 && hair[2].hi < -5.2 && D.BEARDS.length === 8;
      const gl = document.createElement('canvas').getContext('webgl'), ok = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return gl.getShaderParameter(h, gl.COMPILE_STATUS); };
      const shader = !gl || (ok(gl.VERTEX_SHADER, S.VS_G) && ok(gl.FRAGMENT_SHADER, S.FS_G) && ok(gl.VERTEX_SHADER, D.VS_H) && ok(gl.FRAGMENT_SHADER, D.FS_H));
      // 영상: 모델을 못 받아도 캠은 계속 나감
      const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); let n = 0; const iv = setInterval(() => { x.fillStyle = `rgb(${(n * 9) % 255},80,80)`; x.fillRect(0, 0, 320, 240); n++; }, 33);
      const flow = {}; for (const f of ['shades', 'glasses', 'beard', 'swap']) { B.setFx({ skin: 0, f }); const w = B.wrap(c.captureStream()), v = document.createElement('video'); v.muted = true; v.srcObject = w.stream; await v.play().catch(() => {}); await wait(400); let k = 0, last = v.currentTime; for (let i = 0; i < 40; i++) { await wait(25); if (v.currentTime !== last) { k++; last = v.currentTime; } } flow[f] = k; w.stop(); }
      clearInterval(iv); B.setFx({ skin: 0, f: 'none' });
      return { pose, calm, fast, model, hair: hair.map((h) => h.n), beard, shader, flow, cards: B.FILTERS.join() };
    });
    rec('C15 캠 필터: 머리 자세 계산, 떨림은 줄이고 크게 움직이면 바로 따라감, 선글라스·안경 모델과 수염 가닥·셰이더, 염색 없음, 얼굴 모델을 못 받아도 캠이 멈추지 않음',
      r.pose && r.calm < 0.6 && r.fast > 0.99 && !r.model.length && r.beard && r.shader && r.cards === 'shades,glasses,beard,swap,mask,none' && Object.values(r.flow).every((k) => k >= 5) && !errors.length, { r, errors }); await ctx.close(); }
  // 프리미엄: 지금은 모두에게 열려 있고 표시도 없음. 결제를 연 뒤(?paid)에는 ?plus 만. 네컷 사진은 모두에게, 무료는 2분 쉬고 Plus 는 두 배 크기
  { const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const A = await setup(ctx, { session: { value: U } }), B2 = await setup(ctx, { session: { value: U } }), a = A.page, b = B2.page;
    const enter = async (p, u) => { await p.goto('http://127.0.0.1:8784/' + u); await ready(p); await p.waitForTimeout(400); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden, null, { timeout: 9000 }); };
    await enter(a, '?r=plus2345abcd&name=Kim'); await enter(b, '?r=plus2345abcd&name=Lee&paid');
    await b.waitForFunction(() => document.querySelectorAll('.tile').length === 2 && [...__chill.looks].length === 1, null, { timeout: 12000 }).catch(() => {});
    await b.evaluate(() => document.getElementById('bCam').click()); await b.waitForTimeout(600);
    const open = await a.evaluate(async () => { const { stylesFor } = await import('/js/beauty.js'); document.getElementById('bFx').click(); document.querySelector('[data-f=shades]').click(); const y = [...document.querySelectorAll('.fx-sw span')].map((e) => getComputedStyle(e).color === 'rgb(224, 161, 0)'), n = document.querySelectorAll('.fx-rt .prem').length; document.querySelector('[data-f=none]').click(); return { st: stylesFor('shades').length, y, n }; }); await a.mouse.click(8, 400);
    await a.evaluate(() => document.getElementById('bSet').click()); await a.click('[data-s=plus]'); await a.click('[data-p=bd][data-v=gold]'); await a.click('[data-p=c][data-v="#1c7ed6"]'); await a.click('[data-p=bg][data-v=sky]');
    await a.mouse.click(8, 400); // 바깥을 누르면 닫힘
    await b.waitForFunction(() => document.querySelector('.tile.bd-gold') && document.body.classList.contains('themed'), null, { timeout: 5000 }).catch(() => {});
    const seen = await b.evaluate(() => { document.getElementById('bSet').click(); const r = { bd: !!document.querySelector('.tile.bd-gold:not(.me)'), th: document.body.classList.contains('themed'), line: document.body.style.getPropertyValue('--line'), btn: !!document.querySelector('[data-s=plus]') }; document.getElementById('bSet').click(); return r; });
    const deny = await b.evaluate(async () => { const { stylesFor } = await import('/js/beauty.js'); return [stylesFor('shades').length, stylesFor('beard').length, stylesFor('glasses').length]; });
    rec('C16 프리미엄: 지금은 모두 씀(결제 전에는 프리미엄 표시 없음), 캠 테두리·방 색·배경이 다른 사람에게도 보임, 결제를 열면 무료는 꾸미기 버튼 없고 필터는 기본만',
      open.st === 10 && open.n === 0 && !open.y.some(Boolean) &&
      seen.bd && seen.th && seen.line === '#1c7ed6' && !seen.btn && deny.join() === '1,1,1', { open, seen, deny });
    const size = (p) => p.waitForSelector('#booth img', { timeout: 20000 }).then(() => p.waitForTimeout(200)).then(() => p.evaluate(() => { const i = document.querySelector('#booth img'); return [i.naturalWidth, i.naturalHeight]; })).catch(() => null);
    const shoot = async (p) => { await p.click('#tabs [data-tab=plan]'); await p.click('[data-x=booth]'); }, noTop = await a.evaluate(() => !document.getElementById('bBooth')); await shoot(b); const s1 = await Promise.all([size(b), size(a)]); const dl = await b.getAttribute('#booth a[download]', 'href').catch(() => ''), share = await b.$('#booth [data-b=share]');
    await a.click('#booth [data-b=x]'); await b.click('#booth [data-b=x]'); await shoot(b); await b.waitForTimeout(400);
    const cool = await b.evaluate(() => [document.body.innerText.includes('뒤에 다시 찍을 수 있어요'), document.querySelector('.pb-count').hidden]);
    await shoot(a); const s2 = await size(a);
    rec('C17 네컷 사진(플랜 탭 도구 카드): 한 명이 누르면 모두에게 네 칸 사진, 다운로드·공유, 결제를 열면 무료는 쉬는 시간, Plus 는 바로·두 배 크기',
      noTop && s1[0] && s1[1] && s1[0][0] === s1[1][0] && s1[0][1] > s1[0][0] && /^blob:/.test(dl) && !!share && cool[0] && cool[1] && s2 && s2[0] > s1[0][0] * 1.9 && !A.errors.length && !B2.errors.length, { s1, s2, dl, cool, e: [A.errors, B2.errors] });
    await ctx.close(); }
  // 게임 팩·내 방·무료 제한
  { const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    const enter = async (p, u) => { await p.goto('http://127.0.0.1:8784/' + u); await ready(p); await p.waitForTimeout(400); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden, null, { timeout: 9000 }); };
    await page.goto('http://127.0.0.1:8784/?name=Kim'); await page.waitForSelector('#newRoom', { timeout: 8000 }).catch(() => {}); const empty = await page.evaluate(() => document.getElementById('lobby').innerText.trim()); await page.click('#newRoom'); await page.waitForURL(/r=/, { timeout: 6000 }).catch(() => {}); const mine = /방을 만들어 친구를 부르고/.test(empty) && /방 만들기/.test(empty) && /친구가 방을 열면/.test(empty) && /\?r=(?!my0)[a-z2-9]{8,24}/.test(page.url());
    await enter(page, '?r=pack2345abcd&name=Kim'); await page.click('[data-tab=games]'); await page.click('[data-pk="?new"]'); await page.fill('.pk-card [name=name]', '급식');
    await page.fill('.pk-card [name=text]', '돈가스\n떡볶이'); await page.click('.pk-card .sh-acts .on'); const small = await page.$('.pk-card');
    const W = ['돈가스', '떡볶이', '마라탕', '짜장밥', '카레', '비빔밥', '김치찌개', '제육', '핫도그', '우동']; await page.fill('.pk-card [name=text]', W.join('\n')); await page.click('.pk-card .sh-acts .on'); await page.waitForSelector('.pk-card', { state: 'detached', timeout: 3000 }).catch(() => {});
    await page.click('[data-v=chosung]'); await page.waitForFunction(() => __chill.games.st.G?.s, null, { timeout: 8000 }).catch(() => {});
    const g = await page.evaluate(() => { const S = __chill.games.st.G?.s; return S && JSON.stringify(S); });
    rec('C18 친구가 없으면 로비는 안내와 방 만들기 버튼·게임 팩: 10개부터 저장, 고른 팩의 단어로 초성퀴즈', mine && !!small && !!g && g.includes('급식') && W.some((w) => g.includes(w)) && !errors.length, { mine, small: !!small, g: g && g.slice(0, 300), errors });
    // 결제를 연 뒤(?paid)의 무료: 라이어게임 주제는 무작위·하루 다섯 판. 지금(기본)은 제한 없음
    const p2 = (await setup(ctx, { session: { value: U } })).page; await enter(p2, '?r=paid2345abcd&name=Lee&paid'); await p2.click('[data-tab=games]'); await p2.click('[data-v=liar]'); await p2.waitForSelector('.lr-topic', { timeout: 8000 }).catch(() => {});
    const chips = await p2.evaluate(() => document.querySelectorAll('.lr-topic .lr-chip').length); const n = await p2.evaluate(async () => { const { countPlay } = await import('/js/plus.js'); let k = 0; while (k < 20 && countPlay('ox')) k++; return k; });
    const p3 = (await setup(ctx, { session: { value: U } })).page; await enter(p3, '?r=free2345abcd&name=Lee'); await p3.click('[data-tab=games]'); const bar = !!(await p3.waitForSelector('.pk-bar', { timeout: 3000 }).catch(() => null)); await p3.click('[data-v=liar]'); await p3.waitForSelector('.lr-topic', { timeout: 8000 }).catch(() => {});
    const now = await p3.evaluate(async () => { const { countPlay, PAID } = await import('/js/plus.js'); let k = 0; while (k < 20 && countPlay('ox')) k++; return [PAID, k, document.querySelectorAll('.lr-topic .lr-chip').length]; });
    rec('C19 무료 제한은 꺼져 있음(?paid 로만): 켜면 라이어 주제 무작위·게임마다 하루 다섯 판', chips === 1 && n === 5 && now[0] === false && now[1] === 20 && now[2] > 5 && bar, { chips, n, now, bar });
    await ctx.close(); }
  // 얼굴 보정: 막대 8개(크기 다섯은 -100~100, −/+ 버튼), 결제를 연 뒤 무료에는 없고 저장된 값도 안 먹음. 모양 계산은 뒤집히지 않고(단조) 필터 자리 옮기기가 정확한 역함수, 셰이더도 만들어짐
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } }); await ctx.route(/cdn\.jsdelivr\.net|storage\.googleapis\.com/, (r) => r.abort());
    await page.goto('http://127.0.0.1:8784/?r=rtch2345abcd&name=Kim&paid&plus'); await ready(page); await page.waitForTimeout(400); await page.click('#enter .en-go'); await page.waitForFunction(() => document.getElementById('enter').hidden, null, { timeout: 9000 }).catch(() => {});
    await page.click('#bFx'); const n1 = await page.evaluate(() => document.querySelectorAll('[data-rt]').length);
    await page.evaluate(() => { const i = document.querySelector('[data-rt=eye]'); i.value = 70; i.dispatchEvent(new Event('input', { bubbles: true })); });
    for (let i = 0; i < 3; i++) await page.click('.fx-rt:has([data-rt=nose]) [data-step="-10"]'); await page.click('.fx-rt:has([data-rt=blush]) [data-step="-10"]'); await page.click('.fx-rt:has([data-rt=lips]) [data-step="10"]');
    const r = await page.evaluate(async () => {
      const T = await import('/js/retouch.js'), B = await import('/js/beauty.js'), { TRI, UV } = await import('/js/facemesh.js'), on = B.active(), { eye, nose, blush, lips } = B.FX.rt, old = T.oldRt({ eye: 40, face: 30, nose: 20 });
      const P = (i) => ({ x: 200 + UV[2 * i] * 240, y: 100 + UV[2 * i + 1] * 320 }), K = ['eye', 'face', 'jaw', 'nose', 'lips'];
      // 다섯 크기를 양쪽 끝으로 섞은 32 가지 모두: 코 + 는 넓어지고 − 는 좁아짐
      const wide = (v) => { const W = T.warpOf(P, T.cleanRt({ nose: v }), 1), a = P(129), b = P(358); return (T.moveTo(W, b.x, b.y)[0] - T.moveTo(W, a.x, a.y)[0]) / (b.x - a.x); }, noses = [wide(100), wide(-100)];
      let inv = 0, fold = 0; for (let m = 0; m < 32; m++) { const W = T.warpOf(P, T.cleanRt(Object.fromEntries(K.map((k, i) => [k, m >> i & 1 ? 100 : -100]))), 1); for (let i = 0; i < 468; i++) { const p = P(i), [x, y] = T.moveTo(W, p.x, p.y), [u, v] = T.offsetAt(W, x, y); inv = Math.max(inv, Math.hypot(x + u - p.x, y + v - p.y)); }
      const src = (x, y) => { const [u, v] = T.offsetAt(W, x, y); return [x + u, y + v]; }; for (let y = 0; y < 560; y += 8) for (let x = 0; x < 640; x += 8) { const a = src(x, y), b = src(x + 1, y), c = src(x, y + 1); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 0) fold++; } }
      const gl = document.createElement('canvas').getContext('webgl'), h = gl && gl.createShader(gl.FRAGMENT_SHADER); if (h) { gl.shaderSource(h, `precision mediump float;varying vec2 uv;${T.WARP}void main(){gl_FragColor=vec4(wsrc(uv),0.,1.);}`); gl.compileShader(h); }
      const { asFree } = await import('/js/plus.js'); asFree(true); const off = B.active(), n = document.querySelectorAll('[data-rt]').length; asFree(false); return { on, v: [eye, nose, blush, lips], old: [old.eye, old.face, old.nose], noses, inv, fold, sh: !gl || gl.getShaderParameter(h, gl.COMPILE_STATUS), off, n };
    });
    rec('C20 얼굴 보정: 막대 8개·−/+ 양쪽·저장(옛 값도 옮김), 결제를 연 뒤 무료로 바꾸면 막대와 효과가 사라짐, 모양이 접히지 않고 필터 자리가 맞음',
      n1 === 8 && r.on && r.v.join() === '70,-30,0,10' && r.old.join() === '40,-30,-20' && r.noses[0] > 1.08 && r.noses[1] < 0.92 && r.inv < 0.6 && r.fold === 0 && r.sh && !r.off && r.n === 0 && !errors.length, { n1, r, errors }); await ctx.close(); }
  // 캠 게임 여섯 개 규칙(가짜 시계·로봇): 걸리는 조건·점수·끝. 얼굴 재기는 진짜 얼굴이 없어 값(점 자리)만 넣어 본다
  { const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const { page, errors } = await setup(ctx, { session: { value: U } }); await ctx.route(/cdn\.jsdelivr\.net|storage\.googleapis\.com/, (r) => r.abort());
    await page.goto('http://127.0.0.1:8784/?r=camg2345abcd&name=Kim'); await ready(page); await page.waitForTimeout(400); await page.click('#enter .en-go'); await page.waitForFunction(() => document.getElementById('enter').hidden, null, { timeout: 9000 }).catch(() => {});
    const r = await page.evaluate(async () => {
      const { GAMES } = await import('/js/games.js'), o = {};
      // play: 준비 → fn(S, 단계가 바뀔 때마다)로 사람 입력, 끝날 때까지
      const run = (k, us, fn, seed = 7) => { let t = 1e6, x = seed; const g = GAMES[k], ctx = { now: () => t, rnd: () => ((x = (x * 16807) % 2147483647) / 2147483647) }, S = {}, mem = {}; g.init(S, us, ctx); const act = (u, m) => g.input(S, u, m, ctx); for (const u of us) if (!u.startsWith('bot:') && u !== 'nocam') act(u, { a: 'cam' });
        let last = '', n = 0; while (!S.over && n++ < 60000) { t += 50; g.tick(S, ctx); const key = S.ph + S.n + (S.try || ''); if (!S.over) { fn(S, act, key !== last, ctx, t); for (const u of us) if (u.startsWith('bot:')) { const m = g.bot(S, u, ctx, mem[u] ||= {}); if (m) g.input(S, u, m, ctx); } } last = key; JSON.stringify(g.pub(S, ctx)); } return S; };
      const R = (S) => `${S.id}:${S.n}`;
      const OG = await import('/js/games/orange.js'), cmp = []; const O = run('orange', ['a', 'b', 'nocam'], (S, act, f) => { if (S.ph !== 'turn' || !f) return; const l = OG.lo(S.prev), h = OG.hi(S.prev), send = (v) => { const k = S.k; act(S.cur, { a: 'lock', r: R(S), k: S.k, v }); return S.k > k; }; if (S.k === 4) return; if (S.k === 1) cmp.push(send(S.prev), send(h + 9)); cmp.push(send((l + h) / 2)); }); // 같은 크기·너무 큰 것은 안 받고, 다섯 번째 사람이 시간을 넘기면 탈락
      o.orange = [cmp.join(), O.outs.length, O.over.win.length, O.over.win[0] !== O.outs[0]];
      const T = run('stare', ['a', 'b', 'nocam'], (S, act, f, c, t) => { if (S.ph === 'go' && t - S.t0 > 3000) act('b', { a: 'out', r: R(S), ms: 2900 }); }); o.stare = [T.scores.a, T.scores.b, T.scores.nocam || 0, T.over.win.join()];
      const C = run('cham', ['a', 'b', 'c', 'd'], (S, act, f) => { if (S.ph === 'snap' && f) for (const [u, v] of [['a', 1], ['b', 1], ['c', -1]]) act(u, { a: 'dir', r: R(S), k: S.try, v }); if (S.ph === 'hit' && f && S.n === 1 && S.try === 1) o.now = S.now.join(); }); o.cham = [o.now, C.scores.a, C.scores.b, C.scores.c, C.scores.d || 0]; // a 공격 → 같은 쪽(반대 부호) c·안 돌린 d 가 걸림
      const cheat = []; const M = run('mugung', ['a', 'b'], (S, act, f) => { if (S.ph === 'green') { act('a', { a: 'mv', r: S.n, v: 99 }); act('b', { a: 'mv', r: S.n, v: 0.3 }); if (S.n === 1) cheat.push(S.pos.a); } if (S.ph === 'red' && f && S.n === 2) { act('a', { a: 'out', r: S.n }); o.back = S.pos.a; } }); o.mugung = [Math.max(...cheat) < 60, o.back, M.over.win.join(), M.pos.a];
      const Y = await import('/js/games/yum.js'), i1 = Y.items('q:1'), i2 = Y.items('q:1'); const Yy = run('yum', ['a', 'bot:1'], (S, act) => { if (S.ph === 'go') act('a', { a: 'pt', r: R(S), v: 40 }); }); o.yum = [JSON.stringify(i1) === JSON.stringify(i2), i1.length > 30, i1.every((q) => q.x > 0.1 && q.x < 0.9 && q.k in Y.FOOD), Yy.scores.a, Yy.over.win.join()];
      const P = run('parts', ['a', 'b', 'c'], (S, act, f) => { if (S.ph === 'shot' && f) for (const u of ['a', 'b', 'c']) act(u, { a: 'have', r: R(S) }); if (S.ph === 'guess' && f) for (let k = 0; k < 3; k++) { act('a', { a: 'g', r: R(S), k, v: S.src[k] }); act('b', { a: 'g', r: R(S), k, v: S.src[0] }); } }); o.parts = [P.scores.a, P.scores.b, P.scores.c || 0, P.over.win.join()];
      const N = run('cham', ['nocam', 'a'], () => {}); o.none = N.over.text;
      const bots = ['orange', 'stare', 'cham', 'mugung', 'yum', 'parts', 'yang', 'speed', 'bomb', 'yut', 'bingo', 'shout'].filter((k) => !run(k, ['a', 'bot:1', 'bot:2'], () => {}).over); o.bots = bots.join();
      // 온라인 양세찬: 다음 사람 단어를 써 주고, 내 단어는 나한테 안 옴, 맞힌 순서대로
      const ctx0 = () => { let t = 1e6; return { now: () => t, rnd: Math.random, add: (n) => { t += n; } }; };
      { const g = GAMES.yang, c = ctx0(), S = {}, us = ['a', 'b', 'c']; g.init(S, us, c); for (const u of us) g.input(S, u, { a: 'write', v: '말 ' + S.to[u] }, c); const me = S.cur, pr = g.priv(S, me, c), leak = JSON.stringify([pr, g.pub(S, c)]).includes('말 ' + me); const sees = Object.keys(pr.word).length; g.input(S, me, { a: 'guess', v: '땡' }, c); const moved = S.cur !== me; while (S.cur !== me) g.input(S, S.cur, { a: 'next' }, c); g.input(S, me, { a: 'guess', v: '말' + me }, c); g.input(S, S.cur, { a: 'guess', v: S.word[S.cur] }, c); o.yang = [leak, sees, moved, S.over.win.join() === me]; }
      { const g = GAMES.speed, c = ctx0(), S = {}; g.init(S, ['a', 'b'], c); c.add(4100); g.tick(S, c); const cur = S.cur, ot = cur === 'a' ? 'b' : 'a', w = S.word, hid = !JSON.stringify([g.pub(S, c), g.priv(S, ot, c)]).includes(w); g.input(S, cur, { a: 'guess', v: w }, c); const self = S.scores[cur] || 0; g.input(S, ot, { a: 'guess', v: w }, c); o.speed = [hid, self, S.scores[cur], S.scores[ot], S.word !== w]; }
      { const g = GAMES.bomb, c = ctx0(), S = {}; g.init(S, ['a', 'b'], c); c.add(3600); g.tick(S, c); const cur = S.cur; g.input(S, cur, { a: 'pass' }, c); const held = S.cur === cur; c.add(1000); g.input(S, cur, { a: 'pass' }, c); const go = S.cur !== cur, hold = S.cur; c.add(50000); g.tick(S, c); o.bomb = [held, go, S.lost === hold, S.life[hold], g.pub(S, c).left >= 0]; }
      { const Yt = await import('/js/games/yut.js'), w = (r, i, v) => { const q = Yt.walk(r ? { r, i } : null, v); return q && (q.p === 'out' ? 'out' : Yt.nodeOf(q.p) + q.p.r); }; o.yutw = [w('', 0, 5), w('b', 0, 3), w('d', 3, 3), w('d', 3, 4), w('o', 0, -1), w('', 0, -1), w('o', 19, 1), w('o', 18, 2)].join();
        const g = GAMES.yut, c = ctx0(), S = {}; g.init(S, ['a', 'b'], c); S.pos.b = [{ r: 'o', i: 2 }, { r: 'o', i: 2 }, null]; S.mv = [3]; S.free = 0; S.ph = 'move'; g.input(S, 'a', { a: 'mv', v: 0, c: 0 }, c); const cap = S.act.cap; c.add(5000); g.tick(S, c); o.yut = [cap, S.pos.b.filter(Boolean).length, S.cur, S.ph]; } // 업힌 말 둘을 잡고 한 번 더
      { const g = GAMES.bingo, c = ctx0(), S = {}; g.init(S, ['a', 'b'], c); g.input(S, 'b', { a: 'call', v: 3 }, c); const no = S.on.length; const ln = S.b.a.slice(0, 15); for (const x of ln) if (!S.over) g.input(S, S.cur, { a: 'call', v: x }, c); o.bingo = [no, S.over.win.includes('a')]; }
      // 고개·입 재기: 코끝이 오른쪽 볼 쪽이면 +, 입을 벌리면 open
      const { C: M2, read } = await import('/js/camsense.js'); M2.w = 640; M2.h = 480; const lm = (nx, gap) => { const l = Array.from({ length: 468 }, () => ({ x: 0.5, y: 0.5 })); l[234] = { x: 0.35, y: 0.5 }; l[454] = { x: 0.65, y: 0.5 }; l[1] = { x: nx, y: 0.52 }; l[10] = { x: 0.5, y: 0.2 }; l[152] = { x: 0.5, y: 0.8 }; l[13] = { x: 0.5, y: 0.65 }; l[14] = { x: 0.5, y: 0.65 + gap }; return l; }, bs = { mouthSmileLeft: 0.8, mouthSmileRight: 0.6, eyeBlinkLeft: 0.9, eyeBlinkRight: 0.1 };
      read(lm(0.6, 0), bs); const y1 = M2.yaw, op0 = M2.open; read(lm(0.4, 0.08), bs); o.sense = [y1 > 0.4, M2.yaw < -0.4, op0 < 0.01, M2.open > 0.1, +M2.smile.toFixed(2), M2.blink]; return o;
    });
    rec('C21 캠 게임·새 게임 규칙: 오렌지(앞보다 조금 크게만)·양세찬(내 단어는 안 옴)·스피드 퀴즈·폭탄·윷놀이(지름길·빽도·잡기)·빙고, 눈싸움·참참참(마주 본 같은 쪽·안 돌리면 걸림)·무궁화(걸리면 처음부터, 점수 부풀리기 막음)·냠냠(모두 같은 음식)·누구 눈코입?, 캠 없는 사람, 로봇만 있어도 끝남',
      r.orange.join() === 'true,false,false,true,true,true,1,1,true' && r.yang.join() === 'false,2,true,true' && r.speed.join() === 'true,0,1,1,true' && r.bomb.join() === 'true,true,true,1,true' && r.yutw === '5b,22d,0d,out,0o,,out,out' && r.yut.join() === '2,0,a,throw' && r.bingo.join() === '0,true' && r.stare.join() === '9,6,0,a' && r.cham.join() === 'c,d,6,6,5,0' && r.mugung.slice(0, 3).join() === 'true,0,a' && r.mugung[3] === 100 && r.yum.join() === 'true,true,true,80,a' && r.parts.join() === '25,5,0,a' && /두 명/.test(r.none) && r.bots === '' && r.sense.join() === 'true,true,true,true,0.7,0.1' && !errors.length, { r, errors });
    // 게임 카드: 모든 게임에 썸네일, 동물 파이브 카드는 동물 넷
    const th = await page.evaluate(async () => { const { ORDER, MP_ORDER, LABEL } = await import('/js/games.js'), { hasThumb, thumb } = await import('/js/thumbs.js'), { ONE } = await import('/js/onephone.js'), { faceCard } = await import('/js/games/bell.js'); const ks = [...new Set([...ORDER, ...MP_ORDER, ...ONE.map((g) => g.key)])]; return { no: ks.filter((k) => !hasThumb(k) || /undefined|NaN/.test(thumb(k))).join(), en: Object.values(LABEL).filter((x) => /[a-z]{3}/i.test(x)).join(), cards: [0, 1, 2, 3].map((k) => [1, 2, 3, 4, 5].every((n) => (faceCard([k, n]).match(/<g transform/g) || []).length === n)).join(), bad: [null, [9, 1], [0, 7], ['<b>', 2]].every((c) => faceCard(c).includes('empty')) }; });
    rec('C32 모든 게임에 썸네일과 한글 이름, 동물 파이브 카드 = 동물 네 종류 1~5마리(이상한 값은 빈 카드)', th.no === '' && th.en === '' && th.cards === 'true,true,true,true' && th.bad && !errors.length, { th, errors });
    // 밸런스 게임: 시간 제한·점수 없음. 아무리 기다려도 안 넘어가고, 모두 고르면 공개, 같이 눌러도 한 질문만 넘어감
    const bal = await page.evaluate(async () => {
      const B = (await import('/js/games/balance.js')), g = B.default, S = {}, o = {}; let t = 1e6; const c = { now: () => t, rnd: Math.random };
      g.init(S, ['a', 'b'], c); t += 9e6; o.wait = [g.tick(S, c), S.ph, 'until' in g.pub(S, c)].join(); g.input(S, 'a', { a: 'pick', v: 0 }, c); o.hid = JSON.stringify(g.pub(S, c).votes); o.change = [g.priv(S, 'a').pick, (g.input(S, 'a', { a: 'pick', v: 1 }, c), g.priv(S, 'a').pick)].join();
      g.input(S, 'b', { a: 'pick', v: 0 }, c); o.open = [S.ph, JSON.stringify(g.pub(S, c).votes)].join(); t += 9e6; g.tick(S, c); o.stay = S.ph; g.input(S, 'a', { a: 'next', v: 1 }, c); g.input(S, 'b', { a: 'next', v: 1 }, c); o.once = [S.n, S.ph].join();
      g.input(S, 'a', { a: 'show', v: 2 }, c); const early = S.ph; g.input(S, 'a', { a: 'pick', v: 1 }, c); g.input(S, 'b', { a: 'show', v: 2 }, c); o.show = [early, S.ph].join(); let n = 0; while (!S.over && n++ < 999) { g.input(S, 'a', { a: S.ph === 'vote' ? 'skip' : 'next', v: S.n }, c); } o.end = [new Set(S.used).size === B.QUESTIONS.length, S.over.text, !S.over.win].join(); o.dup = new Set(B.QUESTIONS.map((q) => q.join('|'))).size === B.QUESTIONS.length; return o;
    });
    await page.click('#tabs [data-tab=games]'); await page.click('.gc[data-v=balance]'); await page.waitForSelector('button.bl-opt'); const clock = await page.evaluate(() => !!document.querySelector('#gview [data-until]')); await page.click('button.bl-opt >> nth=0');
    await page.waitForSelector('.bl-opt.rev', { timeout: 9000 }); await page.click('[data-a=next]'); await page.waitForSelector('button.bl-opt'); await page.click('[data-a=skip]'); const third = await page.waitForFunction(() => document.querySelector('.bl-panel .dr-n').textContent === '3', null, { timeout: 4000 }).then(() => true).catch(() => false); await page.click('.g-stop'); const bend = await page.waitForSelector('.bl-end').then((e) => e.innerText()); await page.click('.g-stop'); await page.waitForTimeout(300);
    rec('C37 밸런스 게임: 시간 제한·점수 없이 모두 고르거나 결과 보기를 누르면 공개, 다음 질문을 누를 때까지 그대로, 둘이 같이 눌러도 하나만 넘어감, 다른 질문·Stop', bal.wait === 'false,vote,false' && bal.hid === 'null' && bal.change === '0,1' && bal.open === 'reveal,{"a":1,"b":0}' && bal.stay === 'reveal' && bal.once === '2,vote' && bal.show === 'vote,reveal' && /^true,\u0001질문을 다 봤어요\u0002[^가-힣]+\u0003,true$/.test(bal.end) && bal.dup && !clock && third && bend === '질문 3개를 얘기했어요' && !errors.length, { bal, clock, third, bend, errors });
    // 장르 줄·맨 아래 작은 Stop·승리캠(누르면 닫힘, 그만하기로 끝나면 안 뜸)
    await page.click('#tabs [data-tab=games]'); await page.waitForSelector('.gn-bar'); const names = () => page.evaluate(() => [...document.querySelectorAll('.gc')].map((b) => b.dataset.v).join());
    const all = await names(); await page.click('[data-gn=cam]'); const cam = await names(); await page.click('[data-gn=board]'); const board = await names(); await page.click('[data-gn=all]'); const all2 = await names();
    await page.click('.gc[data-v=omok]'); await page.waitForSelector('.g-stop', { timeout: 8000 });
    const st = await page.evaluate(() => { const b = document.querySelector('.g-stop').getBoundingClientRect(), s = document.querySelector('.stage').getBoundingClientRect(), p = document.querySelector('.g-panel').getBoundingClientRect(); return { h: b.height, w: b.width, under: b.top > p.bottom, gap: Math.round(s.bottom - b.bottom) }; });
    await page.click('.g-stop'); await page.waitForSelector('[data-a=back]'); await page.waitForTimeout(1000); const noWin = await page.evaluate(() => !document.getElementById('win'));
    await page.click('[data-a=start]'); await page.waitForFunction(() => __chill.games.st.pub.phase === 'play'); await page.evaluate(() => { const G = __chill.games.st.G; G.s.over = { win: [__chill.me.uid] }; __chill.games.send({ a: 'put', v: 0 }); });
    const w = await page.waitForSelector('#win h2', { timeout: 4000 }).then((h) => h.innerText()).catch(() => ''); const inked = await page.waitForFunction(() => { const c = document.querySelector('#win canvas'); if (!c || !c.width) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }, null, { timeout: 4000 }).then(() => true).catch(() => false);
    await page.mouse.click(5, 300); const closed = await page.evaluate(() => !document.getElementById('win'));
    rec('C22 장르별로 거르기, Stop 은 맨 아래에 작게, 이기면 승리캠 + 색종이(누르면 닫힘, 그만하기로 끝나면 안 뜸)', all.split(',').length === 41 && !all.includes('wheel') && ['yang', 'speed', 'bomb', 'dance'].every((k) => all.split(',').includes(k)) && !all.includes('laugh') && all === all2 && /^race,jumprope,iron,face,orange,stare,cham,mugung,yum,parts,dodge/.test(cam) && all.startsWith('race,rope,snake,jumprope,dub,iron,') && !cam.includes('omok') && board === 'yut,bingo,yacht,davinci,ship,bell,cards,four,omok,chess' && st.h <= 32 && st.w < 90 && st.under && st.gap < 30 && noWin && w === 'Kim 승리!' && inked && closed && !errors.length, { all, cam, board, st, noWin, w, inked, closed, errors });
    await ctx.close(); }
  // 철인 3종·더빙 게임: 규칙(가짜 시계)과 두 탭에서 실제로 뛰고 녹음해서 합치기
  { const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, permissions: ['microphone', 'camera'] }); const errors = [];
    const open = async (n) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto('http://127.0.0.1:8784/?r=dubiron23ab&name=' + n); await p.waitForFunction(() => window.__chill); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); return p; };
    const a = await open('Kim');
    const r = await a.evaluate(async () => {
      const o = {}, { GAMES } = await import('/js/games.js'), I = await import('/js/games/iron.js'), Dk = await import('/js/games/dub.js'), { SCENES } = await import('/js/dubscenes.js'); let t = 1e6; const ctx = { now: () => t, rnd: Math.random, by: 'b' };
      // 코스는 늘 통과할 수 있고, 같은 판이면 모두에게 같다. 아무것도 안 누르면 훨씬 느리다
      const ms = []; for (let k = 0; k < 12; k++) { const C = I.course('q' + k), B = I.botOf('q' + k, 'bot:1'); while (!B.R.done && B.R.i < 9000) { I.botStep(B, C); B.R.ev.length = 0; } ms.push(B.R.done); }
      const C = I.course('q1'), R = I.runner(); while (!R.done && R.i < 9000) { I.step(R, C, false, false); R.ev.length = 0; } o.iron = [ms.every((v) => v > 40000 && v < 90000), JSON.stringify(C) === JSON.stringify(I.course('q1')), R.done > Math.max(...ms), R.hits > 10];
      { const g = GAMES.iron, S = {}; g.init(S, ['a', 'b', 'c'], ctx); t += 5600; g.tick(S, ctx); g.input(S, 'a', { a: 'fin', r: S.id, v: 100 }, ctx); const early = !S.fin.a; t += 61000; g.input(S, 'a', { a: 'fin', r: S.id, v: 60500 }, ctx); g.input(S, 'a', { a: 'fin', r: S.id, v: 50000 }, ctx); t += 3000; g.input(S, 'b', { a: 'fin', r: S.id, v: 62000 }, ctx); g.leave(S, 'c', ctx); t += 3000; g.tick(S, ctx); o.race = [early, S.fin.a, S.over && S.over.win.join()]; }
      // 더빙: 사람만 돌아가며, 나간 사람 부분은 남은 사람에게, 남의 부분은 못 끝냄, 모자란 부분이 있어도 끝까지 감
      { const g = GAMES.dub, S = {}; g.init(S, ['a', 'bot:1', 'b'], ctx); g.input(S, 'a', { a: 'scene', v: 'nope' }, ctx); const no = S.ph; g.input(S, 'a', { a: 'scene', v: 'drama', ad: 1 }, ctx); const by = S.by.join(''); g.input(S, 'b', { a: 'skip' }, ctx); t += 6000; g.tick(S, ctx); const rec = S.ph; g.input(S, 'b', { a: 'sent', i: 0 }, ctx); const cheat = S.got[0]; g.input(S, 'a', { a: 'sent', i: 0 }, ctx); g.leave(S, 'b', ctx); const left = S.by.join(''); let n = 0; while (!S.over && n++ < 200) { t += 5000; g.tick(S, ctx); JSON.stringify(g.pub(S, ctx)); } o.dub = [no, by, rec, cheat, S.got[0], left, S.dj, S.ph]; }
      { const g = GAMES.dub, S = {}; g.init(S, ['a', 'b'], ctx); g.input(S, 'b', { a: 'mine', d: 999, st: -5, ar: 99, v: 'x'.repeat(99) }, ctx); const v = [S.len, S.st, S.ar, S.name.length, S.np]; g.input(S, 'a', { a: 'ready' }, ctx); g.input(S, 'b', { a: 'ready' }, ctx); o.mine = [...v, S.ph, Dk.partsOf(S).length]; }
      o.scenes = SCENES.every((s) => s.lines.length >= 8 && s.dur < 36 && s.lines.every((l) => l.d >= 2.4 && s.cast[l.w])); return o;
    });
    rec('C23 철인 3종·더빙 규칙: 코스는 늘 통과 가능하고 모두 같음, 말이 안 되는 기록은 안 받음, 먼저 들어온 사람이 이김 / 더빙은 사람만 돌아가며·나간 사람 몫은 넘김·남의 부분은 못 보냄, 내 영상 값 정리, 장면 6개',
      r.iron.join() === 'true,true,true,true' && r.race.join() === 'true,60500,a' && r.dub.join() === 'pick,ababababa,rec,0,1,aaaaaaaaa,a,end' && r.mine.join() === '40,0,2.4,40,9,show,9' && r.scenes && !errors.length, { r, errors });
    const b = await open('Lee'); await a.waitForFunction(() => [...__chill.call.peers.keys()].some((u) => __chill.call.ready(u)), null, { timeout: 15000 }); await a.bringToFront();
    await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=iron]'); await a.waitForSelector('.ir canvas');
    for (const p of [a, b]) await p.evaluate(async () => { window.__ir = (await import('/js/ironui.js')).ironState; });
    const lay = await a.evaluate(() => { const c = document.querySelector('.ir-cv').getBoundingClientRect(), p = document.querySelector('.ir-pad').getBoundingClientRect(); return { under: p.top >= c.bottom, wide: Math.abs(p.width - c.width) < 3, h: p.height, cams: document.querySelector('#grid .tile').offsetWidth > 60 && document.getElementById('grid').getBoundingClientRect().bottom <= c.top }; });
    await a.waitForFunction(() => __ir().R.t > 0.4, null, { timeout: 12000 }); await a.locator('.ir-pad').dispatchEvent('pointerdown', { pointerId: 3 }); const air = await a.waitForFunction(() => !__ir().R.on && __ir().R.y > 0.4, null, { timeout: 2000 }).then(() => true).catch(() => false); await a.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 3 })));
    await a.waitForFunction(() => __ir().R.x > 18, null, { timeout: 9000 }); await b.bringToFront(); const seen = await b.waitForFunction(() => { const P = __ir(), l = P && [...P.net.values()][0]; return l && l.length > 3 && l[l.length - 1].x > 18; }, null, { timeout: 5000 }).then(() => true).catch(() => false);
    const camOn = await a.evaluate(() => __chill.call.S.cam); const clean = await b.evaluate(async () => { const { onIronData } = await import('/js/ironui.js'), P = __ir(); onIronData('evil', { r: P.id, q: 1e99, x: 'NaN', y: {}, v: -9, s: 255 }); const q = P.net.get('evil')[0]; P.net.delete('evil'); return [q.x, q.v, q.s, Number.isFinite(q.y), q.t <= 150000].join(); });
    await a.bringToFront(); await a.click('.g-stop'); await a.click('[data-a=back]'); await a.waitForFunction(() => __chill.games.st.pub.phase === 'pick');
    rec('C24 철인 3종 두 사람: 화면 밑 넓은 칸을 누르면 뛰어오름, 캠이 켜져 얼굴이 되고, 내 자리가 상대 화면에 보임, 이상한 값은 정리', lay.under && lay.wide && lay.h >= 84 && lay.cams && air && seen && camOn && clean === '0,0,7,true,true' && !errors.length, { lay, air, seen, camOn, clean, errors });
    await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=dub]'); await a.click('.db-card[data-s=pets]'); for (const p of [a, b]) await p.evaluate(async () => { window.__db = (await import('/js/dubui.js')).dubState; }); await a.click('[data-c=skip]');
    const st = (p, ph, i) => p.waitForFunction(([ph, i]) => { const S = __db().S; return S && S.ph === ph && (i == null || S.i === i); }, [ph, i], { timeout: 25000 });
    await st(a, 'rec', 0); await a.waitForTimeout(500); const hush = []; for (const p of [a, b]) hush.push(await p.evaluate(() => [...__chill.call.peers.values()].every((q) => q.el && q.el.muted) || __db().S.cur !== __chill.me.uid && 'other'));
    for (const p of [a, b]) await p.evaluate(() => { const g = __chill.games.st.G; if (g && g.s) { for (let i = 1; i < 6; i++) g.s.got[i] = 2; g.s.i = 6; } }); await st(a, 'rec', 7); await st(a, 'reveal'); await a.waitForTimeout(400);
    const got = []; for (const p of [a, b]) got.push(await p.evaluate(async () => { const { clips } = await import('/js/clips.js'), { S, voices, snd } = __db(), k = [...clips.keys()].filter((x) => x.startsWith(S.id)); return { n: k.length, from: k.every((x) => clips.get(x).from === S.by[+x.split(':d')[1]]), loud: k.every((x) => voices.get(x) && Math.max(...voices.get(x)) > 0.2), len: k.map((x) => clips.get(x).blob.size), snd: !!snd, un: [...__chill.call.peers.values()].every((q) => !q.el || !q.el.muted) }; }));
    await a.evaluate(() => 0); for (const p of [a, b]) await p.evaluate(() => { const g = __chill.games.st.G; if (g && g.s) g.s.until = Date.now(); }); await a.waitForSelector('[data-c=save]'); const text = await a.evaluate(() => __chill.games.st.pub.over.text), win = await a.evaluate(() => !!document.getElementById('win'));
    rec('C25 더빙 두 사람: 번갈아 녹음하는 동안 서로 안 들리고, 목소리가 두 탭에 똑같이 모여 완성본으로 나오고, 다시 보기·저장이 뜸', hush.every(Boolean) && got.every((g) => g.n === 2 && g.from && g.loud && g.snd && g.un) && got[0].len.join() === got[1].len.join() && text === '더빙 완성!' && !win && !errors.length, { hush, got, text, win, errors });
    await ctx.close(); }
  // 사목 + 플랜 탭(같이 정하는 도구)·아래 줄 자리·끊기 버튼
  { const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, permissions: ['microphone', 'camera'] }); const errors = [];
    const open = async (n, q = '') => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto('http://127.0.0.1:8784/?r=p1an2345ab&name=' + n + q); await p.waitForFunction(() => window.__chill); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); return p; };
    const a = await open('Kim');
    const r = await a.evaluate(async () => {
      const g = (await import('/js/games.js')).GAMES.four, P = await import('/js/plan.js'), { clean } = await import('/js/plansync.js'), o = {}; let t = 1e6; const ctx = { now: () => t, rnd: () => 0, by: 'a' };
      const S = {}; g.init(S, ['a', 'b'], ctx); const put = (v) => { const u = S.order[S.turn]; g.input(S, u, { a: 'drop', v }, ctx); return u; };
      const first = put(0); const bad = JSON.stringify(S); g.input(S, first, { a: 'drop', v: 1 }, ctx); const turn = JSON.stringify(S) === bad; put(1); put(0); put(1); put(0); put(1); put(0); o.four = [turn, S.line && S.line.length, S.over && S.over.win.join() === first];
      let lad = 0; for (let n = 2; n <= 10; n++) for (let k = 0; k < 60; k++) { const R = P.rungsOf('i' + k, n); if (new Set(Array.from({ length: n }, (_, i) => P.walkLadder(R, i).pop())).size !== n) lad++; } o.lad = lad;
      o.settle = JSON.stringify(P.settle([{ w: 30000, p: 'A', m: ['A', 'B', 'C'] }, { w: 12000, p: 'B', m: ['A', 'B', 'C'] }])); o.even = P.settle([{ w: 100, p: 'A', m: ['A', 'B'] }, { w: 100, p: 'B', m: ['A', 'B'] }]).length;
      o.ics = /DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101/.test(P.icsOf([{ id: 'x', d: '2027-12-31', h: '', x: 'a, b' }])); o.clean = [clean('nope', 'a', {}), clean('wheel', '__proto__', {}), clean('cal', 'e:a', { d: 'x' }), clean('team', 'k', 99)].join(); return o;
    });
    rec('C26 사목 규칙(차례·네 개 이으면 승리)과 플랜 계산: 사다리는 늘 한 명에 하나, 정산은 몇 번만 보내면 끝, 캘린더 파일, 이상한 값 버림', r.four.join() === 'true,4,true' && r.lad === 0 && r.settle === '[{"from":"C","to":"A","w":14000},{"from":"B","to":"A","w":2000}]' && r.even === 0 && r.ics && r.clean === ',,,8' && !errors.length, { r, errors });
    const lay = await a.evaluate(() => { const tabs = [...document.querySelectorAll('#tabs button')], w = (b) => b.getBoundingClientRect().width, l = [...document.querySelectorAll('.top .l > *')].filter((x) => x.getBoundingClientRect().width); return { order: tabs.map((b) => b.dataset.tab).join(), big: w(tabs[1]) > w(tabs[0]) && w(tabs[1]) > w(tabs[2]), mid: Math.abs(tabs[1].getBoundingClientRect().left + w(tabs[1]) / 2 - innerWidth / 2) < 2, hang: l[l.length - 1].id, old: !document.getElementById('bPhoto') && !document.getElementById('bScreen') }; });
    const b = await open('Lee'); await a.waitForFunction(() => [...__chill.call.peers.keys()].some((u) => __chill.call.ready(u)), null, { timeout: 15000 });
    await a.bringToFront(); await a.click('[data-tab=plan]'); await a.waitForTimeout(400); const hub = await a.evaluate(() => [...document.querySelectorAll('.pn-t')].map((x) => x.innerText.trim()).join()); const [fc] = await Promise.all([a.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null), a.click('[data-x=photo]')]);
    await a.click('.pn-t[data-v=wheel]'); await a.click('[data-x=room]'); await a.fill('[data-f=add] input', '피자, 치킨'); await a.press('[data-f=add] input', 'Enter'); await a.fill('.pn-list .pn-in >> nth=2', '파스타'); await a.press('.pn-list .pn-in >> nth=2', 'Enter'); await a.click('[data-x=del] >> nth=1'); await a.click('[data-x=spin]');
    await b.bringToFront(); const dot = await b.waitForFunction(() => document.querySelector('[data-tab=plan]').classList.contains('dot'), null, { timeout: 4000 }).then(() => true).catch(() => false); await b.click('[data-tab=plan]'); await b.click('.pn-t[data-v=wheel]'); const names = await b.evaluate(() => [...document.querySelectorAll('.pn-list .pn-in[data-k]')].map((x) => x.value).join());
    const won = []; for (const p of [b, a]) { await p.bringToFront(); won.push(await p.waitForFunction(() => { const x = document.querySelector('.pn-res'); return x && /당첨/.test(x.textContent) && x.textContent; }, null, { timeout: 9000 }).then((h) => h.jsonValue()).catch(() => null)); }
    await a.click('[data-x=back]'); await a.click('.pn-t[data-v=poll]'); await a.fill('[name=pq]', '언제 만나?'); await a.fill('[name=po0]', '토'); await a.fill('[name=po1]', '일'); await a.click('.pn-make [type=submit]'); await a.click('.pn-opt >> nth=0'); await b.bringToFront(); await b.click('[data-x=back]'); await b.click('.pn-t[data-v=poll]'); await b.click('.pn-opt >> nth=0'); await b.click('.pn-opt >> nth=1'); await b.waitForTimeout(150);
    const poll = await b.evaluate(() => [...document.querySelectorAll('.pn-opt b')].map((x) => x.textContent).join()); const forged = await a.evaluate(() => { const P = __chill.plan.S, id = P.list('poll', 'p:')[0].id, k = `v:${id}:${__chill.me.uid}`; P.onData('evil', { t: 'plo', d: 'poll', f: [[k, 9e12, { n: 'x', o: [1] }]] }); return P.get('poll', k).o.join(); });
    await a.bringToFront(); await a.click('[data-x=back]'); await a.click('.pn-t[data-v=cal]'); await a.fill('[name=ev-x]', '영화'); await a.fill('[name=ev-h]', '19:30'); await a.click('[data-f=ev] [type=submit]');
    const c = await open('Han'); await c.waitForFunction(() => __chill.plan.S.list('cal', 'e:').length === 1, null, { timeout: 9000 }).catch(() => {}); const late = await c.evaluate(() => { const P = __chill.plan.S; return [P.list('wheel', 'n:').length, P.list('poll', 'v:').length, P.list('cal', 'e:').map((e) => e.x + e.h)].join(); }); await c.close();
    // 게임 중에 플랜을 열어도 판은 그대로, 다시 게임 탭으로 돌아오면 무대가 나온다
    await a.bringToFront(); await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=four]'); await a.waitForSelector('.four'); await a.click('[data-tab=plan]'); await a.waitForTimeout(400); const mid = await a.evaluate(() => !document.getElementById('pview').hidden && document.getElementById('gview').hidden && !document.body.classList.contains('ingame')); await a.click('#tabs [data-tab=games]'); await a.waitForTimeout(400); const back = await a.evaluate(() => document.getElementById('pview').hidden && !!document.querySelector('.four') && document.body.classList.contains('ingame'));
    await a.click('#bHang'); const out1 = await a.waitForURL((u) => !String(u).includes('r='), { timeout: 4000 }).then(() => true).catch(() => false);
    rec('C27 아래 줄 게임·통화(가운데 크게)·플랜, 끊기는 왼쪽 위 마지막, 사진·화면 공유는 플랜 안. 돌림판·투표·캘린더가 두 사람에게 같고 늦게 온 사람도 보고, 남의 표는 못 바꿈, 게임 중에도 열림',
      lay.order === 'games,call,plan' && lay.big && lay.mid && lay.hang === 'bHang' && lay.old && hub === '메모장,그림판,돌림판,투표,약속 잡기,캘린더,사다리 타기,팀 나누기,정산,체크리스트,타이머,유튜브 같이 보기,네컷 사진,사진 공유,화면 공유' && !!fc && dot && names === 'Kim,파스타,치킨' && won[0] && won[0] === won[1] && poll === '1,1' && forged === '0' && late === '3,2,영화19:30' && mid && back && out1 && !errors.length, { lay, hub, fc: !!fc, dot, names, won, poll, forged, late, mid, back, out1, errors });
    await ctx.close(); }
  // 유튜브 같이 보기: 진짜 YouTube 대신 같은 postMessage 규격의 가짜 플레이어(Lee 는 광고 3초, 광고 중에는 자리 옮기기를 안 받음, 영상 40초)
  { const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, permissions: ['microphone', 'camera'] }); const errors = [], embeds = [];
    const FAKEYT = `<body style="margin:0;background:#345;color:#fff;font:20px sans-serif"><b id=o></b><script>
      const q=new URLSearchParams(location.search); let v=location.pathname.split('/').pop(),t=+q.get('start')||0,s=-1,D=40,ad=0,ls=0; const ORG=q.get('origin');
      const out=o=>ls&&parent.postMessage(JSON.stringify(o),ORG), st=x=>{if(x!==s){s=x;out({event:'onStateChange',info:s});out({event:'infoDelivery',info:{playerState:s}})}};
      const load=(id,at)=>{v=id;t=at||0;s=-1;ad=window.name==='ad'?3:0;out({event:'infoDelivery',info:{playerState:-1,videoData:{video_id:v,title:'T '+v}}});if(v==='badbadbad00'){out({event:'onError',info:150});ad=1e9}};
      const F={playVideo(){if(!ad)st(1)},pauseVideo(){if(!ad&&s>0)st(2)},seekTo(x){if(!ad){t=x;if(s===0)st(1)}},loadVideoById:load,addEventListener(){},mute(){},unMute(){},setVolume(x){window.vol=x}};
      addEventListener('message',e=>{if(e.origin!==ORG)return;const m=JSON.parse(e.data);if(m.event==='listening'&&!ls){ls=1;out({event:'initialDelivery',info:{playerState:s,duration:D}});load(v,t)}if(m.event==='command'&&F[m.func])F[m.func](...(m.args||[]))});
      setInterval(()=>{if(!ls)return;if(ad){ad=Math.max(0,ad-.1);if(ad)return}if(s===-1)st(1);if(s===1){t+=.1;if(t>=D){t=D;st(0)}}out({event:'infoDelivery',info:{currentTime:t,duration:D}});o.textContent=v+' '+t.toFixed(1)+' '+s},100);
      document.body.onclick=()=>{if(!ad)st(s===1?2:1)};window.__set=x=>{t=x};window.__get=()=>({v,t,s,ad});<\/script><style>body{height:100vh}</style>`;
    await ctx.route(/youtube-nocookie\.com/, (r) => { embeds.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'text/html', body: FAKEYT }); }); await ctx.route(/(www\.youtube|ytimg)\.com/, (r) => r.abort());
    const open = async (n, ad) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); if (ad) await p.addInitScript(() => { if (window !== top) window.name = 'ad'; }); await p.goto('http://127.0.0.1:8784/?r=ytyt2345ab&name=' + n); await p.waitForFunction(() => window.__chill); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); return p; };
    const yf = (p) => p.frames().find((f) => /youtube-nocookie/.test(f.url())), G = async (p) => { const f = yf(p); return f ? f.evaluate(() => window.__get()).catch(() => null) : null; };
    const gap = async (...ps) => { const g = await Promise.all(ps.map(G)); return { g, d: Math.max(...g.map((x) => x?.t ?? 1e9)) - Math.min(...g.map((x) => x?.t ?? -1e9)) }; };
    const till = async (f, ms = 9000) => { for (const e = Date.now() + ms; Date.now() < e;) { if (await f()) return true; await new Promise((r) => setTimeout(r, 120)); } return false; };
    const a = await open('Kim');
    const pure = await a.evaluate(async () => { const { parseYt, cleanState, cleanItem } = await import('/js/yt.js'), V = 'dQw4w9WgXcQ', f = (x) => { const r = parseYt(x); return r ? r.v === V ? r.at : 'x' : '-'; };
      const ok = { s: 'a', i: 'b', v: V, at: 5, pos: 1 }; return [f(`https://www.youtube.com/watch?v=${V}&list=1&t=1m30s`), f(`youtu.be/${V}?t=42`), f(`https://m.youtube.com/shorts/${V}`), f(`보자 https://music.youtube.com/watch?v=${V} ㅋㅋ`), f(`https://evil.com/youtube.com/watch?v=${V}`), f(`https://youtube.com.evil.com/watch?v=${V}`), f('https://www.youtube.com/watch?v="><img'), !!cleanState(ok), !cleanState({ ...ok, v: '"><script>1' }), !cleanState({ ...ok, at: 9e15 }), !cleanState({ ...ok, pos: -1 }), !cleanItem({ i: '<b>', v: V })].join(); });
    const b = await open('Lee', true); await a.waitForFunction(() => [...__chill.call.peers.keys()].some((u) => __chill.call.ready(u)), null, { timeout: 15000 });
    await a.bringToFront(); await a.click('[data-tab=plan]'); await a.click('.pn-t[data-v=yt]'); await a.fill('[name=yt]', 'https://example.com'); await a.press('[name=yt]', 'Enter'); const bad = await a.evaluate(() => !__chill.yt.cur);
    await a.fill('[name=yt]', 'https://youtu.be/aaaaaaaaaaa'); await a.press('[name=yt]', 'Enter');
    const big = await a.waitForFunction(() => { const x = document.getElementById('ytbox'), v = document.querySelector('.yv-v').getBoundingClientRect(); return !x.hidden && !x.classList.contains('mini') && document.querySelector('[data-tab=plan]').classList.contains('on') && Math.abs(v.width / v.height - 16 / 9) < 0.02 && v.width > 500 && document.querySelector('#grid .tile').offsetWidth > 60; }, null, { timeout: 4000 }).then(() => true).catch(() => false);
    const caught = await till(async () => { const x = await gap(a, b); return x.g.every((y) => y && y.s === 1 && !y.ad) && x.d < 1.2 && x.g[0].t > 3; }, 14000), g0 = await gap(a, b);
    const title = await b.evaluate(() => document.querySelector('.yv-ti').textContent);
    await b.click('.yv-bar .yv-pp'); const paused = await till(async () => (await gap(a, b)).g.every((y) => y.s === 2)); await b.click('.yv-bar .yv-pp'); const again = await till(async () => (await gap(a, b)).g.every((y) => y.s === 1));
    await a.bringToFront(); await a.evaluate(() => __chill.yt.seek(20)); const jumped = await till(async () => { const x = await gap(a, b); return x.g.every((y) => y.t >= 20) && x.d < 1.2; });
    // 영상을 직접 눌러 멈춤 → 모두 멈춤, 누르지 않았는데 멈춘 것(광고 등)은 혼자만이고 다시 이어짐
    await a.click('.yv-v iframe'); const tapped = await till(async () => (await gap(a, b)).g.every((y) => y.s === 2)); await a.click('.yv-bar .yv-pp'); await till(async () => (await gap(a, b)).g.every((y) => y.s === 1)); await a.waitForTimeout(1700);
    await yf(b).evaluate(() => document.body.onclick()); await a.waitForTimeout(700); const alone = await a.evaluate(() => __chill.yt.cur.play === 1), healed = await till(async () => (await G(b)).s === 1);
    // 목록 → 끝나면 모두 다음 영상, 늦게 온 사람도 같은 자리, 다른 탭에서는 작은 창(iframe 은 그대로)
    await a.click('[data-y=list]'); await a.waitForSelector('[name=yt]'); for (const v of ['bbbbbbbbbbb', 'ccccccccccc']) { await a.fill('[name=yt]', 'https://www.youtube.com/watch?v=' + v); await a.press('[name=yt]', 'Enter'); }
    const mini = await a.evaluate(() => { const r = document.getElementById('ytbox').getBoundingClientRect(); return document.getElementById('ytbox').classList.contains('mini') && r.right <= innerWidth && r.bottom < innerHeight - 60; }), nEmb = embeds.length;
    const q = await b.waitForFunction(() => __chill.yt.list().length === 2, null, { timeout: 4000 }).then(() => true).catch(() => false); await a.evaluate(() => __chill.yt.seek(37)); const nextOk = await till(async () => { const x = await gap(a, b); return x.g.every((y) => y.v === 'bbbbbbbbbbb' && y.s === 1) && x.d < 1.2 && x.g[0].t < 12; }, 14000);
    const left = await b.evaluate(() => __chill.yt.list().map((x) => x.v).join()); const c = await open('Han'); const late = await till(async () => { const x = await gap(a, b, c); return x.g.every((y) => y && y.v === 'bbbbbbbbbbb' && y.s === 1) && x.d < 1.3; }, 14000), lateQ = await c.evaluate(() => __chill.yt.list().length); const embs = embeds.length - nEmb;
    // 튼 사람이 나가도 계속, X 는 모두 꺼짐
    await a.click('#bHang'); await b.bringToFront(); await b.waitForTimeout(1200); const stay = await b.evaluate(() => !!__chill.yt.cur) && await c.evaluate(() => !!__chill.yt.cur); await b.click('.yv-bar [data-y=stop]'); const off = await c.waitForFunction(() => !__chill.yt.cur && document.getElementById('ytbox').hidden && !document.querySelector('#ytbox iframe'), null, { timeout: 4000 }).then(() => true).catch(() => false);
    const emb = new URL(embeds[0]), src = emb.searchParams.get('enablejsapi') === '1' && emb.searchParams.get('origin') === 'http://127.0.0.1:8784' && emb.pathname === '/embed/aaaaaaaaaaa';
    rec('C38 유튜브 같이 보기: 주소만 알아듣고 이상한 값은 버림, 광고가 있어도 같은 자리, 누구나 멈춤·이동·영상 직접 눌러 멈춤, 저절로 멈춘 것은 혼자 다시, 끝나면 다음 영상, 늦게 온 사람도 같은 자리, 다른 탭은 작은 창(다시 불러오지 않음), 튼 사람이 나가도 계속, X 는 모두 꺼짐',
      pure === '90,42,0,0,-,-,-,true,true,true,true,true' && bad && big && caught && title === 'T aaaaaaaaaaa' && paused && again && jumped && tapped && alone && healed && mini && q && nextOk && left === 'ccccccccccc' && late && lateQ === 1 && embs === 1 && stay && off && src && !errors.length, { pure, bad, big, caught, g0, title, paused, again, jumped, tapped, alone, healed, mini, q, nextOk, left, late, lateQ, embs, stay, off, src, errors });
    await ctx.close(); }
  // 1대1 게임 상대 고르기 + 같이 보기는 플랜 탭에서 + 캠은 늘 위에 똑같은 세로 칸
  { const errors = [], mk = async (vp, phone, rid) => { const ctx = await browser.newContext({ viewport: vp, isMobile: phone, hasTouch: phone, permissions: ['microphone', 'camera'] }), ps = [];
      for (const n of ['Kim', 'Lee', 'Han']) { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); if (phone) await p.addInitScript(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (c) => g(c.video ? { ...c, video: { width: { exact: 480 }, height: { exact: 640 } } } : c); }); await p.goto(`http://127.0.0.1:8784/?r=${rid}&name=${n}`); await p.waitForFunction(() => window.__chill); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); await p.evaluate(() => __chill.call.S.cam || __chill.call.toggleCam()); ps.push(p); }
      await ps[0].bringToFront(); await ps[0].waitForFunction(() => [...__chill.call.peers.keys()].filter((u) => __chill.call.ready(u)).length === 2, null, { timeout: 20000 }); return { ctx, ps, id: await Promise.all(ps.map((p) => p.evaluate(() => __chill.me.uid))) }; };
    const size = (p) => p.evaluate(() => { const t = document.querySelector('#grid .tile').getBoundingClientRect(), s = document.querySelector('.stage'); return { w: Math.round(t.width), h: Math.round(t.height), over: s.scrollHeight - s.clientHeight, top: (() => { const g = document.getElementById('grid').getBoundingClientRect(), v = [...document.querySelectorAll('#gview,#sharebox')].map((x) => x.getBoundingClientRect()).find((x) => x.width); return !!v && g.bottom <= v.top + 2; })(), n: [...document.querySelectorAll('#grid .tile')].filter((x) => x.offsetWidth).length, whole: whole() }; function whole() { const g = document.getElementById('grid'), G = g.getBoundingClientRect(), S = s.getBoundingClientRect(); return g.scrollHeight <= g.clientHeight + 1 && g.scrollWidth <= g.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(g).overflow) && [...g.querySelectorAll('.tile')].filter((x) => x.offsetWidth).every((x) => { const r = x.getBoundingClientRect(), v = x.querySelector('video'); return r.left >= G.left - 1 && r.right <= G.right + 1 && r.top >= Math.min(G.top, S.top) - 1 && r.bottom <= G.bottom + 1 && Math.abs(r.width / r.height - 9 / 16) < 0.02 && getComputedStyle(v).objectFit === 'cover'; }) && new Set([...g.querySelectorAll('.tile')].filter((x) => x.offsetWidth).map((x) => Math.round(x.getBoundingClientRect().width))).size === 1; } });
    const play = (p) => p.waitForFunction(() => { const g = __chill.games.st.pub; return g?.phase === 'play' && document.body.classList.contains('ingame') && g.players.join(); }, null, { timeout: 6000 }).then((h) => h.jsonValue()).catch(() => null);
    const [P, M] = await Promise.all([mk({ width: 1200, height: 800 }, false, 'versus2345a'), mk({ width: 390, height: 760 }, true, 'versus2345b')]);
    const [a, b, c] = P.ps, [A, B, C] = P.id; await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=omok]'); await a.waitForSelector('#vsbox .vs-b'); const ask = await a.evaluate(() => [document.querySelectorAll('#vsbox .vs-b').length, __chill.games.st.pub?.phase].join());
    await a.click(`#vsbox .vs-b[data-u="${C}"]`); const first = await play(b), closed = await a.evaluate(() => document.getElementById('vsbox').hidden), bar = await b.evaluate(() => document.querySelector('.g-bar b').textContent), pc = await size(b);
    // 구경하는 사람의 수는 안 먹고, 끝난 뒤 Again 은 같은 상대·순서만 바뀜, 구경하던 사람도 상대를 골라 바로 도전
    await b.evaluate(() => __chill.games.send({ a: 'end' })); await a.waitForSelector('[data-a=vs]'); await a.click('[data-a=start]'); const again = await play(b);
    await b.bringToFront(); await b.evaluate(() => __chill.games.send({ a: 'end' })); await b.click('[data-a=vs]'); await b.click(`#vsbox .vs-b[data-u="${A}"]`); const third = await play(b);
    // 없는 사람·자기 자신을 상대로 보내면 무시하고 앞의 두 사람
    await b.evaluate(() => __chill.games.send({ a: 'end' })); await b.waitForFunction(() => __chill.games.st.pub.phase === 'over'); await b.evaluate(() => __chill.games.send({ a: 'pick', v: 'four', vs: 'nobody' })); const fake = await play(b); await b.evaluate(() => __chill.games.send({ a: 'stop' })); await b.waitForFunction(() => __chill.games.st.pub.phase === 'pick');
    // 사진: 플랜 탭에서 캠과 나란히, 통화 탭은 얼굴만, 도구로 갔다가 다시, X 는 모두
    await a.bringToFront(); await a.click('#tabs [data-tab=plan]'); await a.waitForTimeout(400); await a.setInputFiles('#file', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
    const seen = (p) => p.evaluate(() => [document.querySelector('#tabs .on').dataset.tab, !document.getElementById('sharebox').hidden, document.getElementById('grid').offsetWidth > 0].join()); await b.waitForSelector('#sharebox:not([hidden])', { timeout: 6000 }).catch(() => {}); await a.waitForTimeout(500); const pic = [await seen(a), await seen(b)].join('|'), picCam = await size(a);
    await a.click('#tabs [data-tab=call]'); await a.waitForTimeout(500); const call = await seen(a); await a.click('#tabs [data-tab=plan]'); await a.waitForTimeout(500); await a.click('.sb-bk'); const hub = await a.evaluate(() => !document.getElementById('pview').hidden && !!document.querySelector('.pn-now')); await a.click('.pn-now'); await a.waitForTimeout(400); const bigAgain = await seen(a); await a.click('.sb-x'); const off = await c.waitForFunction(() => document.getElementById('sharebox').hidden, null, { timeout: 4000 }).then(() => true).catch(() => false);
    await a.click('#tabs [data-tab=games]'); await a.evaluate(() => __chill.games.send({ a: 'pick', v: 'stare' })); await play(a); const own = (await size(a)).n; // 캠이 게임 화면 안에 있는 게임은 캠 줄이 또 나오지 않음
    const m = M.ps[0]; await m.click('#tabs [data-tab=games]'); const ph = {}; for (const k of ['omok', 'balance', 'chess']) { await m.evaluate(([v, vs]) => __chill.games.send({ a: 'pick', v, vs }), [k, M.id[1]]); await play(m); await m.waitForTimeout(400); ph[k] = await size(m); await m.evaluate(() => { __chill.games.send({ a: 'end' }); __chill.games.send({ a: 'back' }); }); await m.waitForFunction(() => __chill.games.st.pub.phase === 'pick'); }
    rec('C41 1대1 게임은 상대를 골라서(셋 이상일 때, Again 은 순서만 바꿈, 구경하던 사람도 도전, 이상한 상대는 무시), 같이 보기는 플랜 탭·통화 탭은 얼굴만, 캠은 PC·휴대폰 모두 늘 위·내용은 아래, 모두 똑같은 세로 9:16(가로 캠도 잘라 채움), 화면을 안 넘침',
      ask === '2,pick' && first === [C, A].join() && closed && /Han vs Kim/.test(bar) && again === [A, C].join() && third === [A, B].join() && !!fake && !fake.includes('nobody') && pc.top && pc.w >= 80 && pc.whole && picCam.whole && pc.over <= 2 && pic === 'plan,true,true|plan,true,true' && picCam.top && picCam.w >= 80 && call === 'call,false,true' && hub && bigAgain === 'plan,true,true' && off && own === 0 && Object.values(ph).every((x) => x.w >= 60 && x.h >= 110 && x.over <= 3 && x.whole && x.top) && !errors.length, { ask, first, closed, bar, again, third, fake, pc, pic, picCam, call, hub, bigAgain, off, own, ph, ids: P.id, errors });
    await P.ctx.close(); await M.ctx.close(); }
  // 새 게임 일곱: 규칙(가짜 시계) + 땅따먹기 조이스틱·텔레스트레이션 그림을 두 탭에서
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, permissions: ['microphone', 'camera'] }); const errors = [];
    const open = async (n) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto('http://127.0.0.1:8784/?r=seven2345ab&name=' + n); await p.waitForFunction(() => window.__chill); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); return p; };
    const a = await open('Kim');
    const r = await a.evaluate(async () => {
      const { GAMES: G } = await import('/js/games.js'), L = await import('/js/games/land.js'), Y = await import('/js/games/yacht.js'), Dv = await import('/js/games/davinci.js'), Dg = await import('/js/games/dodge.js'), Sp = await import('/js/games/ship.js'), T = await import('/js/games/tele.js'), Hm = await import('/js/games/hunmin.js'), { clean } = await import('/js/teleui.js'), o = {}; let t = 1e6; const ctx = { now: () => t, rnd: Math.random, by: 'a' };
      const start = (k, us) => { const S = {}; G[k].init(S, us, ctx); return S; }, wait = (g, S, ms) => { for (let i = 0; i < ms; i += 200) { t += 200; g.tick(S, ctx); } };
      { const g = G.ship, S = start('ship', ['a', 'b']); const f = Sp.LEN.map((n, k) => ({ n, v: 0, i: k * 20 })); S.f.b = f; S.f.a = f.map((s) => ({ ...s })); g.input(S, 'a', { a: 'cell', v: 80 }, ctx); g.input(S, 'a', { a: 'cell', v: 99 }, ctx); const mv = S.f.a[4].i; g.input(S, 'a', { a: 'cell', v: 98 }, ctx); const rot = S.f.a[4].v; g.input(S, 'a', { a: 'ok' }, ctx); g.input(S, 'b', { a: 'ok' }, ctx); S.cur = 'a';
        const pub = JSON.stringify(g.pub(S, ctx)); g.input(S, 'b', { a: 'fire', v: 0 }, ctx); const no = S.k; g.input(S, 'a', { a: 'fire', v: 0 }, ctx); const again = S.cur; g.input(S, 'a', { a: 'fire', v: 99 }, ctx); const pass = S.cur; S.cur = 'a'; for (const s of f) for (const c of Sp.cells(s)) g.input(S, 'a', { a: 'fire', v: c }, ctx); o.ship = [mv, rot, /"n":/.test(pub), no, again, pass, S.over && S.over.win.join()]; }
      { const g = G.davinci, S = start('davinci', ['a', 'b']); const sorted = S.h.a.every((x, i, l) => !i || l[i - 1].n * 2 + l[i - 1].c < x.n * 2 + x.c), leak = g.pub(S, ctx).h.b.some((x) => 'n' in x), mine = Object.keys(g.priv(S, 'a').n).length; g.input(S, 'a', { a: 'draw', v: S.pile[0].c }, ctx); const x = S.h.b[0], opt = Dv.options(S, 'a', 'b')[0].l.includes(x.n); g.input(S, 'a', { a: 'g', v: `${x.id}:${x.n}` }, ctx); const ok = [S.ph, x.o]; const y = S.h.b[1]; g.input(S, 'a', { a: 'g', v: `${y.id}:${(y.n + 1) % 12}` }, ctx); const bad = [S.cur, S.h.a.filter((q) => q.o).length, S.h.a.length]; g.leave(S, 'b', ctx); o.davinci = [sorted, leak, mine, opt, ...ok, ...bad, S.over.win.join()]; }
      o.score = [[1, 1, 1, 4, 5], [2, 2, 3, 3, 3], [1, 2, 3, 4, 6], [2, 3, 4, 5, 6], [5, 5, 5, 5, 5], [6, 6, 6, 6, 1]].map((d) => [0, 6, 7, 8, 9, 10, 11].map((c) => Y.score(d, c)).join('/')).join(); o.bonus = Y.total([3, 6, 9, 12, 15, 18, null, null, null, null, null, null]);
      { const g = G.yacht, S = start('yacht', ['a', 'b']); g.input(S, 'a', { a: 'put', v: 0 }, ctx); const no = S.card.a[0]; g.input(S, 'a', { a: 'roll' }, ctx); g.input(S, 'a', { a: 'keep', v: 2 }, ctx); const k = S.d[2]; g.input(S, 'a', { a: 'roll' }, ctx); g.input(S, 'a', { a: 'roll' }, ctx); g.input(S, 'a', { a: 'roll' }, ctx); const same = S.d[2] === k && S.k === 3; g.input(S, 'a', { a: 'put', v: 6 }, ctx); const v = S.card.a[6] === S.d.reduce((p, q) => p + q, 0); wait(g, S, 1600); o.yacht = [no, same, v, S.cur]; }
      { const g = G.hunmin; await g.prepare(); const S = start('hunmin', ['a', 'b', 'c']); wait(g, S, 2000); S.c = 'ㅅㄱ'; g.input(S, 'a', { a: 'word', v: '없음' }, ctx); const no = S.got.length; const W = Hm.pairs().get('ㅅㄱ'); g.input(S, 'a', { a: 'word', v: W[0] }, ctx); g.input(S, 'b', { a: 'word', v: W[0] }, ctx); const dup = S.got.length; g.input(S, 'b', { a: 'word', v: W[1] }, ctx); o.hunmin = [no, dup, S.scores.a, S.scores.b, S.ph, S.last]; }
      { const g = G.land, S = start('land', ['a', 'b']); wait(g, S, 4000); const p = S.p.a, x0 = p.x, y0 = p.y; t += 100; L.move(S, 'a', 39, 39, t); const far = Math.hypot(p.x - x0, p.y - y0) < 7; const m = new Uint8Array(L.N * L.N); for (let i = 5; i < 15; i++) { m[5 * L.N + i] = m[14 * L.N + i] = m[i * L.N + 5] = m[i * L.N + 14] = 1; } const n = L.enclose(m, 1); L.move(S, 'a', NaN, 3, t); wait(g, S, 76000); o.land = [far, n, L.unpack(L.pack(m)).join() === m.join(), Number.isFinite(p.x), S.over.win.join()]; }
      { const g = G.tele, S = start('tele', ['a', 'bot:1', 'b', 'c']); g.input(S, 'a', { a: 'go' }, ctx); const h = S.h.join(), w = g.priv(S, 'a').w, leak = JSON.stringify(g.pub(S, ctx)).includes(S.w[1]); for (const u of S.h) g.input(S, u, { a: 'drawn', r: `${S.round}:0` }, ctx); wait(g, S, 800); const pic = g.priv(S, 'a'); for (const u of S.h) g.input(S, u, { a: 'say', v: S.w[g.priv(S, u).b] }, ctx); wait(g, S, 800); g.leave(S, 'c', ctx); wait(g, S, 400000); o.tele = [h, w === S.all[0].w, leak, pic.b, pic.pic, S.all.length, S.all[0].p.length, S.over && !!S.over.text]; o.clean = JSON.stringify([clean('x'), clean([['red', 3, [1, 2]], ['#ff0000', 999, [-5, 1e9, 'a', 3]]])]); }
      { const g = G.dodge, S = start('dodge', ['a', 'b']); S.cam = { a: true, b: true }; wait(g, S, 5000); const r = `${S.id}:1`; g.input(S, 'a', { a: 'st', r, h: 0, s: 999 }, ctx); const st = S.star.a < 5; g.input(S, 'b', { a: 'st', r, h: 3, s: 0 }, ctx); const out = S.ms.b; wait(g, S, 47000); o.dodge = [st, out > 0 && out < 3000, S.scores.a >= 55, S.scores.b <= 3, JSON.stringify(Dg.items('q')) === JSON.stringify(Dg.items('q'))]; }
      const bad = []; for (const [k, n] of [['ship', 2], ['davinci', 4], ['yacht', 2], ['hunmin', 4], ['land', 6]]) { const g = G[k], us = Array.from({ length: n }, (_, i) => 'bot:' + i), S = start(k, us), mem = {}; for (let i = 0; i < 9000 && !S.over; i++) { t += 300; g.tick(S, ctx); for (const u of us) if (!S.over) { const m = g.bot(S, u, ctx, mem[u] = mem[u] || {}); if (m) g.input(S, u, m, ctx); } } if (!S.over) bad.push(k); } o.bots = bad.join(); return o;
    });
    rec('C28 새 게임 규칙: 배틀십(옮기기·돌리기, 상대 배는 안 보임, 맞히면 한 번 더)·다빈치 코드(숫자 안 샘, 틀리면 뽑은 타일 공개)·요트(점수표·고정)·훈민정음(사전·중복)·땅따먹기(순간이동 막음, 둘러싸면 채움)·텔레스트레이션(사람만 돌아감)·폭탄 피하기, 로봇만 있어도 끝남',
      r.ship.join() === '98,1,false,0,a,b,a' && r.davinci.join() === 'true,false,4,true,more,1,b,1,5,a' && r.score === '3/12/0/0/0/0/0,0/13/0/13/0/0/0,1/16/0/0/15/0/0,0/20/0/0/15/30/0,0/25/25/25/0/0/50,1/25/25/0/0/0/0' && r.bonus === 98 && r.yacht.join() === ',true,true,b' && r.hunmin.join() === '0,1,3,2,end1,c' && r.land.join() === 'true,64,true,true,a' && r.tele.join() === 'a,b,c,true,false,2,0,3,4,true' && r.clean === '[null,[["#ff0000",60,[0,750,0,3]]]]' && r.dodge.join() === 'true,true,true,true,true' && r.bots === '' && !errors.length, { r, errors });
    const b = await open('Lee'); await a.waitForFunction(() => [...__chill.call.peers.keys()].some((u) => __chill.call.ready(u)), null, { timeout: 15000 }); await a.bringToFront();
    await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=land]'); await a.waitForSelector('.ld canvas'); for (const p of [a, b]) await p.evaluate(async () => { window.__ld = (await import('/js/landui.js')).landState; });
    const lay = await a.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), c = q('.ld-cv'), p = q('.ld-pad'), j = q('.ld-j'), s = document.querySelector('.stage'); return [p.top >= c.bottom, j.width >= 80, j.top >= c.bottom, s.scrollHeight - s.clientHeight <= 1].join(); });
    await a.waitForFunction(() => __ld().ph === 'go', null, { timeout: 9000 }); const from = await a.evaluate(() => [__ld().me.x, __ld().me.y]), bx = await a.locator('.ld-pad').boundingBox(), cx = bx.x + bx.width / 2, cy = bx.y + bx.height / 2;
    await a.mouse.move(cx, cy); await a.mouse.down(); await a.mouse.move(cx + 50, cy); await a.waitForTimeout(700); await a.mouse.up(); const to = await a.evaluate(() => [__ld().me.x, __ld().me.y]); await a.waitForTimeout(400); const stop = await a.evaluate(() => __ld().me.x), kim = await a.evaluate(() => __chill.me.uid);
    await a.keyboard.down('ArrowLeft'); await a.waitForTimeout(400); await a.keyboard.up('ArrowLeft'); const key = await a.evaluate(() => __ld().me.x); await b.bringToFront(); const seen = await b.waitForFunction(([u, x]) => { const l = __ld() && __ld().net.get(u); return l && Math.abs(l[l.length - 1].x - x) < 0.6 && __ld().n[__ld().order.indexOf(u) + 1] > 20; }, [kim, key], { timeout: 5000 }).then(() => true).catch(() => false);
    await a.bringToFront(); await a.click('.g-stop'); await a.click('[data-a=back]'); await a.waitForFunction(() => __chill.games.st.pub.phase === 'pick');
    rec('C29 땅따먹기 두 사람(휴대폰): 캔버스 아래 여백에 조이스틱, 끌면 그쪽으로 가고 놓으면 멈춤, 방향키도, 내 자리와 땅이 상대 화면에 보임', lay === 'true,true,true,true' && to[0] - from[0] > 2.5 && Math.abs(to[1] - from[1]) < 0.5 && Math.abs(stop - to[0]) < 1 && key < stop - 1 && seen && !errors.length, { lay, from, to, stop, key, seen, errors });
    await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=tele]'); await a.waitForSelector('.tl-mode'); const modes = await a.evaluate(() => document.querySelectorAll('.tl-mode').length); await b.waitForSelector('.tl-mode'); await b.bringToFront(); await b.click('.tl-step [data-v="-1"]'); await b.waitForFunction(() => __chill.games.st.pub.s.turns === 2); await b.click('[data-a=go]');
    for (const p of [a, b]) { await p.bringToFront(); await p.waitForSelector('.tl-pad .pen'); const q = await p.locator('.tl-pad .pen').boundingBox(); await p.mouse.move(q.x + 40, q.y + 40); await p.mouse.down(); await p.mouse.move(q.x + 160, q.y + 90, { steps: 6 }); await p.mouse.up(); await p.click('.tl-ok'); }
    const got = []; for (const p of [a, b]) { await p.bringToFront(); await p.waitForSelector('[name=tl-say]'); got.push(await p.waitForFunction(() => { const c = document.querySelector('canvas[data-tl]'); if (!c || !c.width) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] < 90) return true; return false; }, null, { timeout: 5000 }).then(() => true).catch(() => false)); await p.fill('[name=tl-say]', '번개'); await p.press('[name=tl-say]', 'Enter'); }
    const book = await b.waitForFunction(() => { const x = document.querySelectorAll('.tl-book .tl-p'); return x.length === 3 && x[2].textContent.includes('번개') && !!x[1].querySelector('.tl-pic:not(.none)'); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
    await a.bringToFront(); await a.click('.g-stop'); await a.click('[data-a=back]'); await a.waitForFunction(() => __chill.games.st.pub.phase === 'pick');
    rec('C30 텔레스트레이션 두 사람: 아무나 모드·턴 수를 고르고, 동시에 그린 그림이 서로에게 가고, 적은 낱말까지 책으로 한 장씩 공개', modes === 13 && got.join() === 'true,true' && book && !errors.length, { got, book, errors });
    // 그림 모드 13개: 고른 턴 수만큼 돌고, 끝까지 가고, 남의 낱말은 새지 않고, 이상한 설정은 버림
    const tm = await a.evaluate(async () => { const T = await import('/js/games/tele.js'), { gif } = await import('/js/gif.js'), g = T.default, bad = []; let t = 5e6; const ctx = { now: () => t, rnd: Math.random, by: 'a', name: (u) => u };
      for (const m of Object.keys(T.MODES)) for (const n of [2, 3, 5]) { const S = {}; g.init(S, ['a', 'b', 'c', 'd', 'e'].slice(0, n), ctx); const act = (u, x) => g.input(S, u, x, ctx); act('b', { a: 'set', k: 'm', v: m }); act('b', { a: 'set', k: 'm', v: 'constructor' }); act('a', { a: 'set', k: 'sp', v: 'x' }); act('a', { a: 'set', k: 'own', v: 'true' }); for (let i = 0; i < 30; i++) act('a', { a: 'set', k: 't', v: 1 }); const max = g.pub(S, ctx).turns; act('a', { a: 'set', k: 't', v: -1 }); const want = g.pub(S, ctx).turns; act('a', { a: 'go' }); let drew = 0, k = 0;
        while (!S.over && k++ < 3000) { t += 300; g.tick(S, ctx); if (['draw', 'guess', 'first'].includes(S.ph)) { for (const u of S.h) { const p = g.priv(S, u); if (S.ph === 'draw') { drew++; act(u, { a: 'drawn', r: `${S.round}:${S.s}` }); } else act(u, { a: 'say', v: S.ph === 'first' ? 'w' + u : 'x' }); if (p && S.ph === 'draw' && p.see === 'word' && !p.w) bad.push(m + ' no word'); } } else if (S.ph === 'vote') { S.h.forEach((u, i) => act(u, { a: 'vote', v: i })); S.h.forEach((u, i) => act(u, { a: 'vote', v: (i + 1) % n })); } g.view(g.pub(S, ctx), g.priv(S, 'a'), 'a', (u) => u, {}, false); }
        const M = T.MODES[m], len = M.rounds ? 1 : want; if (!S.over || S.sp !== 'normal' || !drew || S.all.some((b) => (m === 'coop' ? b.p.length !== n : b.p.length !== len)) || S.all.length !== (m === 'coop' ? want : M.rounds ? want * n : n) || (M.own && S.all[0].w !== 'wa' && !M.rounds) || (!M.fix && want >= max) || (m === 'best' && S.over.win.length !== n)) bad.push([m, n, !!S.over, S.all.length, S.all[0] && S.all[0].p.length, want].join()); }
      const px = new Uint8ClampedArray(40 * 30 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 7) % 256)), im = new Image(); im.src = URL.createObjectURL(new Blob([gif(40, 30, [px, px])], { type: 'image/gif' })); const ok = await im.decode().then(() => im.naturalWidth === 40, () => false); return { bad, ok }; });
    rec('C47 그림 모드 13개(따라 그리기·애니메이션·깜깜이·이어 그리기·명작 대결 …) 모두 고른 턴 수대로 끝까지, 첫 낱말 직접 쓰기, 내 그림에는 투표 못 함, GIF 저장', !tm.bad.length && tm.ok && !errors.length, { tm, errors });
    // 채팅 말풍선·검색·즐겨찾기·모두 얼굴 가리기
    await a.click('#tabs [data-tab=games]'); await a.fill('.gs input', '할리갈리'); await a.waitForTimeout(150); const find1 = await a.evaluate(() => [...document.querySelectorAll('.gc[data-v]')].filter((x) => x.offsetWidth)[0]?.dataset.v); await a.fill('.gs input', '갈틱'); await a.waitForTimeout(150); const find2 = await a.evaluate(() => [...document.querySelectorAll('.gc[data-v]')].filter((x) => x.offsetWidth)[0]?.dataset.v); await a.fill('.gs input', '');
    await a.click('[data-gn=draw]'); const dg = await a.evaluate(() => [...document.querySelectorAll('.gc[data-v]')].filter((x) => x.offsetWidth).map((x) => x.dataset.v).join()); await a.click('[data-gn=all]'); await a.click('.gc-h[data-fav=chess]'); await a.waitForTimeout(150); const fav = await a.evaluate(() => [document.querySelector('.gc[data-v]').dataset.v, localStorage.getItem('chill.fav'), __chill.games.st.pub?.phase !== 'play'].join('|'));
    await a.click('#tabs [data-tab=call]'); await b.evaluate(() => { document.getElementById('bChat').click(); }); await b.fill('#chat input', '<b>안녕</b> 다들'); await b.press('#chat input', 'Enter'); const bub = await a.waitForFunction(() => { const x = document.querySelector('.bub'); if (!x) return null; const r = x.getBoundingClientRect(), t = document.querySelector('.tile:not(.me)').getBoundingClientRect(); return [x.textContent, r.top < t.top + 40, r.left + r.width / 2 > t.left && r.left + r.width / 2 < t.right].join('|'); }, null, { timeout: 4000 }).then((h) => h.jsonValue()).catch(() => null); await b.evaluate(() => document.getElementById('bChat').click());
    for (const p of [a, b]) if (!(await p.evaluate(() => __chill.call.S.cam))) await p.evaluate(() => document.getElementById('bCam').click()); await a.waitForFunction(() => document.querySelectorAll('.tile.vid').length === 2, null, { timeout: 8000 }).catch(() => {});
    await a.evaluate(() => document.getElementById('bFx').click()); const plain = await a.evaluate(() => !document.querySelector('[data-hide]')); await a.evaluate(async () => { const { plus } = await import('/js/plus.js'); plus.admin = true; document.getElementById('fxbox').click(); document.getElementById('bFx').click(); document.querySelector('[data-hide]').click(); });
    const cut = await a.evaluate(() => !document.querySelector('.tile:not(.me)').classList.contains('vid')), hid = await b.waitForFunction(async () => (await import('/js/beauty.js')).forced(), null, { timeout: 4000 }).then(() => true).catch(() => false), back = await a.waitForFunction(() => document.querySelector('.tile:not(.me)').classList.contains('vid'), null, { timeout: 6000 }).then(() => true).catch(() => false);
    const lock = await b.evaluate(async () => { const m = await import('/js/beauty.js'); document.getElementById('bFx').click(); const r = [!!document.querySelector('[data-hide]'), !!document.querySelector('.fx-c'), document.querySelectorAll('.fx-sws').length]; m.setFx({ f: 'none', skin: 0 }); document.querySelector('[data-sf=shades]:last-of-type').click(); r.push(m.active(), m.forced(), __chill.call.masked); document.getElementById('fxbox').click(); __chill.call.broadcast({ t: 'mk', on: false }); return r.join(); }); await a.waitForTimeout(300); const still = await a.evaluate(async () => (await import('/js/beauty.js')).forced());
    await a.evaluate(() => document.querySelector('[data-hide]').click()); const free = await b.waitForFunction(async () => !(await import('/js/beauty.js')).forced(), null, { timeout: 4000 }).then(() => true).catch(() => false); await a.evaluate(() => document.getElementById('fxbox').click());
    rec('C46 검색(할리갈리 → 동물 파이브, 갈틱 → 텔레스트레이션)·그림 장르·하트는 맨 위로, 채팅은 그 사람 캠 위 말풍선, 관리자만 켜는 모두 얼굴 가리기(가렸다는 답이 오기 전에는 캠을 안 보여 줌, 다른 사람은 종류만 고르고 못 끔)', find1 === 'bell' && find2 === 'tele' && dg === 'tele,draw' && fav === 'chess|["chess"]|true' && bub === '＜b＞안녕＜/b＞ 다들|true|true' && plain && cut && hid && back && lock === 'false,false,2,true,true,true' && still && free && !errors.length, { find1, find2, dg, fav, bub, plain, cut, hid, back, lock, still, free, errors });
    // 체스: 호스트가 아닌 사람의 수(칸 번호 t)도 호스트에게 간다
    await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=chess]'); for (const p of [a, b]) await p.waitForFunction(() => __chill.games.st.pub.game === 'chess' && __chill.games.st.pub.phase === 'play'); const mv = []; for (const p of [a, b]) mv.push(await p.evaluate(() => { const g = __chill.games, s = g.st.pub.s; window.__m = []; return JSON.stringify(s).length; }));
    const moved = (o) => a.waitForFunction((x) => JSON.stringify(__chill.games.st.pub.s.b) !== x, o, { timeout: 6000 }).catch(() => {}); // 판이 바뀔 때까지(느린 러너에서는 0.5초로 모자람)
    const W = await a.evaluate(() => __chill.games.st.pub.s.order[0] === __chill.me.uid) ? [a, b] : [b, a]; const b0 = await a.evaluate(() => JSON.stringify(__chill.games.st.pub.s.b)); await W[0].evaluate(() => __chill.games.send({ a: 'move', f: 52, t: 36 })); await moved(b0); const b1 = await a.evaluate(() => JSON.stringify(__chill.games.st.pub.s.b)); await W[1].evaluate(() => __chill.games.send({ a: 'move', f: 12, t: 28 })); await moved(b1); const b2 = await a.evaluate(() => JSON.stringify(__chill.games.st.pub.s.b));
    rec('C31 체스: 방장 쪽이 아닌 사람도 말을 옮길 수 있음', b0 !== b1 && b1 !== b2 && !errors.length, { b0, b1, b2, errors });
    await ctx.close(); }
  // 친구: 통화에서 사람을 눌러 요청 → 수락 → 로비에 보임 → 새 방을 열면 알림(데모 저장소, 탭 셋)
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, permissions: ['microphone', 'camera'] }); const errors = [];
    const open = async (n, r, p = null) => { if (!p) { p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); } await p.goto(`http://127.0.0.1:8784/?name=${n}${r ? '&r=' + r : ''}`); await ready(p); if (r) { await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); } return p; };
    const a = await open('Kim', 'friend2345ab'), b = await open('Lee', 'friend2345ab'); await a.bringToFront(); await a.waitForFunction(() => document.querySelectorAll('#grid .tile').length === 2);
    const ub = await b.evaluate(() => __chill.me.uid), ua = await a.evaluate(() => __chill.me.uid); await a.click(`#grid .tile[data-u="${ua}"]`); const self = await a.evaluate(() => document.getElementById('who').hidden);
    await a.click(`#grid .tile[data-u="${ub}"]`); await a.click('#who [data-w=add]'); await a.waitForSelector('#who .who-g'); const sent = await a.evaluate(() => __fr.state(document.querySelector('#grid .tile:not([data-u="' + __chill.me.uid + '"])').dataset.u)); await a.click('#who [data-w=x]');
    await b.bringToFront(); await b.waitForSelector('.note.act button', { timeout: 6000 }).catch(() => {}); const before = await b.evaluate((u) => __fr.state(u), ua); await b.click('.note.act button'); await b.waitForFunction((u) => __fr.state(u) === 'ok', ua, { timeout: 5000 }).catch(() => {});
    await open('Kim', '', a); await a.bringToFront(); await a.waitForSelector('#lobby .room', { timeout: 6000 }).catch(() => {}); const l1 = await a.evaluate(() => [document.querySelector('#lobby .fr.on b')?.textContent, document.querySelector('#lobby .room')?.dataset.r, document.querySelectorAll('.note.act').length].join());
    await b.bringToFront(); await open('Lee', 'second2345ab', b); await a.bringToFront(); const nt = await a.waitForSelector('.note.act', { timeout: 9000 }).then((e) => e.innerText()).catch(() => ''); await b.close(); await a.waitForFunction(() => !document.querySelector('#lobby .fr.on'), null, { timeout: 6000 }).catch(() => {});
    const off = await a.evaluate(() => [document.querySelector('#lobby .fr:not(.bar) i')?.textContent, document.querySelectorAll('#lobby .room').length].join()); await a.click('#lobby .fr:not(.bar)'); await a.click('#who [data-w=del]'); const sure = await a.evaluate(() => __fr.list().length); await a.click('#who [data-w=del]'); await a.waitForTimeout(400); const cut = await a.evaluate(() => __fr.list().length);
    rec('C33 친구: 통화 칸을 누르면 카드(내 칸은 아님) → 요청 → 상대 알림에서 수락 → 로비에 접속·방, 새 방을 열면 알림, 나가면 마지막 접속, 끊기는 두 번 눌러야', self && sent === 'sent' && before === 'ask' && l1 === 'Lee,friend2345ab,0' && /Lee 님이 방을 열었어요/.test(nt) && off === '방금 전,0' && sure === 1 && cut === 0 && !errors.length, { self, sent, before, l1, nt, off, sure, cut, errors });
    await ctx.close(); }
  // 얼굴 레이스·한 줄 탈출: 규칙과 움직임(가짜 시계) + 두 탭
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, permissions: ['microphone', 'camera'] }); const errors = [];
    const open = async (n) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto('http://127.0.0.1:8784/?r=racer2345ab&name=' + n); await ready(p); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); return p; };
    const a = await open('Kim'); const r = await a.evaluate(async () => {
      const { GAMES: G } = await import('/js/games.js'), R = await import('/js/games/race.js'), Q = await import('/js/games/rope.js'), S = await import('/js/camsense.js'); let t = 1e6; const ctx = { now: () => t }, o = {};
      const drive = (id, f) => { const C = R.track(id), K = R.kart(0); for (let i = 0; i < 60 * 260 && !K.done; i++) { const p = R.at(C, K.s + K.v * 0.35); R.step(K, C, f ? Math.max(-1, Math.min(1, p.k * 22 - K.d * 0.18)) : 0, true); K.ev.length = 0; } return K.done; }; o.laps = ['a', 'b', 'c'].every((id) => { const g = drive(id, 1), n = drive(id, 0); return g > 70000 && g < 125000 && n > g * 1.5; });
      const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })); o.roll = await (async () => { const f = (l, rr) => { lm[33] = { x: 0.4, y: l, z: 0 }; lm[263] = { x: 0.6, y: rr, z: 0 }; return Math.atan2((lm[33].y - lm[263].y), 0.2); }; return 'roll' in S.C && f(0.55, 0.45) > 0; })();
      { const S1 = {}; const g = G.race; g.init(S1, ['a', 'bot:1'], ctx); t += 6000; g.tick(S1, ctx); g.input(S1, 'a', { a: 'fin', r: S1.id, v: 9000 }, ctx); const cheat = S1.fin.a; t += 90000; g.input(S1, 'a', { a: 'fin', r: S1.id, v: 88000 }, ctx); t += 80000; for (let i = 0; i < 20; i++) { t += 300; g.tick(S1, ctx); } o.race = [cheat, S1.fin.a, !!S1.fin['bot:1'], S1.over?.win?.join()].join(); }
      o.split = [2, 3, 4, 5, 6, 7, 9, 10].map((n) => Q.split(Array.from({ length: n }, (_, i) => (i ? 'u' : 'bot:') + i)).map((x) => x.length).join('')).join();
      const flat = { B: [{ x: -20, y: -12, w: 20, h: 12 }], O: [], M: [], V: [], X: [], Z: [], Q: [], J: [], D: [], F: [], end: { x: 999 } }, p = Q.body(0), q = Q.body(0); p.x = -1; q.x = 0.9; q.g = false; let low = 0; for (let i = 0; i < 400; i++) { const P = { ...p }, Z = { ...q }; Q.step(p, flat, { x: i > 120 ? -1 : 0 }, [Z], [Z], i / 60); Q.step(q, flat, { x: 0 }, [P], [P], i / 60); low = Math.min(low, q.y); } o.rope = [low < -3 && low > -5, q.y === 0 && q.g, Math.hypot(p.x - q.x, p.y - q.y) < Q.ROPE + 0.4].join();
      const wall = { ...flat, B: [...flat.B, { x: 0, y: -12, w: 20, h: 15.2 }] }; o.wall = [0, 1].map((h) => { const c = Q.body(0); c.x = -1.2; c.y = h * 0.95; for (let i = 0; i < 60; i++) Q.step(c, wall, { x: i > 4 ? 1 : 0, jump: i === 4 }, [], h ? [{ x: -1.2, y: 0, g: true }] : [], i / 60); return c.x > 1; }).join();
      { const S2 = {}, g = G.rope; g.init(S2, ['a', 'b', 'bot:1', 'bot:2'], ctx); g.input(S2, 'b', { a: 'th', v: 4 }, ctx); t += 5500; g.tick(S2, ctx); t += 60000; g.input(S2, 'a', { a: 'in', r: S2.id, v: 58000 }, ctx); g.tick(S2, ctx); const half = S2.fin[0]; g.input(S2, 'b', { a: 'in', r: S2.id, v: 59000 }, ctx); g.tick(S2, ctx); const one = S2.fin[0]; for (let i = 0; i < 2400 && !S2.over; i++) { t += 300; g.tick(S2, ctx); if (S2.ph === 'go' && S2.st && !S2.in.a && t > S2.t0 + 30000) for (const u of ['a', 'b']) g.input(S2, u, { a: 'in', r: S2.id, v: 30000 }, ctx); } o.team = [half, S2.teams.map((x) => x.length).join('+'), one, S2.st, S2.done[0], S2.over?.win?.join('')].join(); }
      return o; });
    rec('C34 레이스·한 줄 탈출 규칙: 세 바퀴 70~125초·안 꺾으면 훨씬 느림, 너무 빠른 기록은 무시, 둘셋씩 팀, 떨어지면 줄에 매달리고 버틴 사람이 걸으면 올라옴, 높은 벽은 친구 머리를 밟아야, 팀 모두 나가야 도착',
      r.laps && r.roll && r.race === ',88000,true,a' && r.split === '2,3,22,23,33,223,333,22222' && r.rope === 'true,true,true' && r.wall === 'false,true' && r.team === ',2+2,59000,2,3,ab', r);
    const b = await open('Lee'); await a.waitForFunction(() => [...__chill.call.peers.keys()].some((u) => __chill.call.ready(u)), null, { timeout: 15000 }); await a.bringToFront(); await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=race]'); await a.waitForSelector('.rc canvas');
    for (const p of [a, b]) await p.evaluate(async () => { window.__rc = (await import('/js/raceui.js')).raceState; window.__CS = (await import('/js/camsense.js')).C; }); await a.waitForFunction(() => __rc()?.K?.s > 5, null, { timeout: 15000 });
    const tilt = (v) => a.evaluate((v) => { clearInterval(window.__ti); window.__ti = setInterval(() => { __CS.lm = [1]; __CS.seen = Date.now(); __CS.open = 0; __CS.roll = __rc().zero + v; }, 30); }, v); // 정한 시간만 기다리지 않고 꺾일 때까지: 얼굴 모델이 처음 돌며 화면이 0.5초 넘게 멈추면 그동안은 얼굴이 안 보인 것으로 쳐서 꺾기가 0 이 된다
    const turned = async (d) => { await a.waitForFunction((d) => __rc().K.st * d > 0.5, d, { timeout: 5000 }).catch(() => {}); return a.evaluate(() => __rc().K.st); };
    await tilt(0.35); const right = await turned(1); await tilt(-0.35); const leftT = await turned(-1);
    await a.evaluate(() => { clearInterval(window.__ti); __CS.lm = null; __rc().K.bolts = 1; }); await a.keyboard.press('Space'); await a.waitForTimeout(250); const fire = await a.evaluate(() => [__rc().K.bolts, __rc().K.boost > 0].join()), ua = await a.evaluate(() => __chill.me.uid);
    await b.bringToFront(); const seen = await b.waitForFunction((u) => (__rc()?.net.get(u)?.at(-1)?.s || 0) > 5, ua, { timeout: 6000 }).then(() => true).catch(() => false); const cams = await a.evaluate(() => { const r = document.getElementById('grid').getBoundingClientRect(), c = document.querySelector('.rc-cv').getBoundingClientRect(); return r.height > 60 && r.bottom <= c.top + 1; });
    rec('C35 얼굴 레이스 두 사람: 고개를 오른쪽·왼쪽으로 기울이면 그쪽으로 꺾임, 부스터, 내 자리가 상대에게, 위에 캠 줄', right > 0.5 && leftT < -0.5 && fire === '0,true' && seen && cams && !errors.length, { right, leftT, fire, seen, cams, errors });
    await a.bringToFront(); await a.click('.g-stop'); await a.click('[data-a=back]'); await a.waitForFunction(() => __chill.games.st.pub.phase === 'pick'); await a.click('.gc[data-v=rope]'); await a.waitForSelector('.rp-pick button'); const places = await a.locator('.rp-pick button').count(); await b.bringToFront(); await b.click('.rp-pick [data-i="2"]'); await a.bringToFront(); await a.waitForSelector('.rc-cv:not([hidden]) canvas'); for (const p of [a, b]) await p.evaluate(async () => { window.__rp = (await import('/js/ropeui.js')).ropeState; });
    await a.waitForFunction(() => __rp()?.go, null, { timeout: 12000 }); const x0 = await a.evaluate(() => __rp().me.x), jb = await a.locator('.rp-pad [data-k=r]').boundingBox(); await a.mouse.move(jb.x + 20, jb.y + 20); await a.mouse.down(); await a.waitForTimeout(450); await a.mouse.up(); const x1 = await a.evaluate(() => __rp().me.x); await a.click('.rp-pad [data-k=j]'); const up = await a.waitForFunction(() => __rp().me.y > 0.5, null, { timeout: 2000, polling: 20 }).then(() => true).catch(() => false);
    await b.bringToFront(); const see2 = await b.waitForFunction(([u, x]) => (__rp()?.net.get(u)?.at(-1)?.x ?? -9) > x, [ua, x0 + 0.5], { timeout: 6000 }).then(() => true).catch(() => false); const tm = await a.evaluate(() => __rp().teams.length);
    rec('C36 한 줄 탈출 두 사람(휴대폰): 한 팀, 누르고 있으면 걷고 점프 버튼으로 뛰고, 내 자리가 상대에게', x1 > x0 + 0.8 && up && see2 && tm === 1 && !errors.length, { x0, x1, up, see2, tm, errors });
    { const walk = async () => { for (const p of [a, b]) await p.evaluate(() => { const P = __rp(); P.me.x = P.L.end.x + 1.2; P.me.y = P.L.end.y + 0.05; }); const host = (await a.evaluate(() => !!__chill.games.st.G?.s?.gid)) ? a : b; await host.evaluate(() => { __chill.games.st.G.s.t0 -= 60000; for (const u of __chill.games.st.G.s.order) __chill.games.st.G.s.in[u] = 41000; }); }; // 걸어가는 시간은 건너뛰고 문 앞으로
      const s = (p) => p.evaluate(() => { const x = __chill.games.st.pub.s; return [x.th, x.st, x.ph, __rp()?.L.th, __rp()?.L.st].join(); }), from = await s(b); await walk(); const clear = await a.waitForFunction(() => __chill.games.st.pub.s.ph === 'clear', null, { timeout: 8000 }).then(() => true).catch(() => false), kept = await a.evaluate(() => localStorage.getItem('chill.rope'));
      for (const p of [a, b]) { await p.bringToFront(); await p.waitForFunction(() => __chill.games.st.pub.s.st === 1 && __rp()?.L.st === 1, null, { timeout: 12000 }).catch(() => {}); } const next = [await s(a), await s(b)].map((v) => v.replace(/count|go/, 'on'));
      rec('C52 한 줄 탈출 단계: 장소 다섯을 누구나 고름, 1단계를 통과하면 모두 2단계로, 통과한 단계가 이 기기에 남음', places === 5 && from === '2,0,go,library,0' && clear && kept === '{"library":1}' && next.join(' ') === '2,1,on,library,1 2,1,on,library,1' && !errors.length, { places, from, clear, kept, next, errors }); }
    await ctx.close(); }
  // Connect 채팅 통화에서 넘어오기: 통화 문서가 맞으면 입장 카드 없이, 아니면(남이 보낸 링크·오래된 통화) 카드 그대로
  { const go = async (d) => { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U }, seed: `const now = Date.now(); window.__seed = { 'chill_rooms/abcd2345efgh': { owner: 'u2', created: now, name: '', locked: false }, 'connect_calls/u1_u2': { uids: ['u1', 'u2'], by: 'u2', to: 'u1', kind: 'v', sid: 'x', st: 'chill', room: 'abcd2345efgh', at: now, ...(${JSON.stringify(d)}) } }; if (${!!d.old}) window.__seed['connect_calls/u1_u2'].at -= 600000;` });
      await page.goto(`${base}/?r=${RID}&call=u1_u2&m=10`); await ready(page); const inn = await page.waitForFunction(() => window.__fdb.docs['chill_rooms/abcd2345efgh/call/u1'], null, { timeout: 2500 }).then(() => true, () => false);
      const r = [inn, new URL(page.url()).search, await page.evaluate(() => !document.getElementById('enter').hidden), errors.length]; await ctx.close(); return r.join(); };
    const [ok, st, old, who] = await Promise.all([go({}), go({ st: 'ring' }), go({ old: 1 }), go({ room: 'zzzz2345efgh' })]), no = `false,?r=${RID},true,0`;
    rec('C45 Connect 통화에서 넘어옴(&call=): 이 방으로 옮긴 통화가 맞으면 바로 들어가고, 받지 않은·오래된·다른 방 통화면 입장 카드', ok === `true,?r=${RID},false,0` && st === no && old === no && who === no, { ok, st, old, who }); }
  // 휴대폰 통화: 화면 켜 두기, 앞뒤 카메라, 끊긴 캠 다시 열기, 권한 안내, 친구 부르기, 채팅
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, locale: 'ko-KR', permissions: ['microphone', 'camera'] }), errors = [];
    await ctx.addInitScript(() => { const T = window.__t = { wake: 0, gum: [], no: '' }, M = navigator.mediaDevices, g = M.getUserMedia.bind(M), e = M.enumerateDevices.bind(M);
      Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { T.wake++; return { released: false }; } } });
      M.getUserMedia = (c) => { T.gum.push(c.video ? c.video.facingMode : 'mic'); return T.no ? Promise.reject(new DOMException('no', T.no)) : g(c); }; M.enumerateDevices = async () => { const l = await e(), v = l.find((d) => d.kind === 'videoinput'); return v ? [...l, v] : l; }; });
    const open = async (n, no = '') => { const p = await ctx.newPage(); p.on('pageerror', (x) => errors.push(x.message)); await p.goto('http://127.0.0.1:8784/?r=phone2345ab&name=' + n); await ready(p); await p.waitForTimeout(300); await p.evaluate((x) => { __t.no = x; }, no); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); return p; };
    const a = await open('Kim'); if (!(await a.evaluate(() => __chill.call.S.cam))) await a.click('#bCam'); await a.waitForSelector('.tile.me .t-flip');
    const st = () => a.evaluate(() => [__chill.call.S.face, document.querySelector('.tile.me video').classList.contains('mirror'), __chill.call.rawCam?.getVideoTracks()[0].readyState].join());
    const alone = await a.evaluate(() => !document.getElementById('alone').hidden), wake = await a.evaluate(() => __t.wake), s0 = await st(); await a.click('.t-flip'); await a.waitForFunction(() => __chill.call.S.face === 'environment' && !document.querySelector('.t-flip').disabled); const s1 = await st();
    // 전화가 와서 캠이 끊김 → 다시 열림, 못 열면 꺼진 것으로 + 누르면 까닭 안내
    const cut = (no) => a.evaluate((x) => { __t.no = x; const t = __chill.call.rawCam.getVideoTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); }, no); await cut(''); await a.waitForTimeout(500); const s2 = await st(); await cut('NotReadableError'); await a.waitForTimeout(300); const s3 = await a.evaluate(() => __chill.call.S.cam);
    await a.click('#bCam'); const h1 = await a.locator('#ask').innerText(); await a.click('#ask button'); await a.evaluate(() => { __t.no = ''; });
    rec('C43 휴대폰 통화: 화면이 안 꺼지게, 앞뒤 카메라(뒤는 좌우 안 뒤집음), 끊긴 캠은 다시 열고 안 되면 꺼짐 + 까닭 안내, 혼자면 친구 부르기', alone && wake === 1 && s0 === 'user,true,live' && s1 === 'environment,false,live' && s2 === 'environment,false,live' && s3 === false && /다른 앱/.test(h1) && !errors.length, { alone, wake, s0, s1, s2, s3, h1, errors });
    // 마이크를 거절하고 들어옴 → 안내, 허용하고 누르면 새로고침 없이 켜짐. 채팅은 그대로
    const b = await open('Lee', 'NotAllowedError'), h2 = await b.locator('#ask').innerText(); await b.click('#ask button'); await b.evaluate(() => { __t.no = ''; }); await b.click('#bMic'); const mic = await b.waitForFunction(() => __chill.call.S.mic && !__chill.call.S.noMic, null, { timeout: 4000 }).then(() => true).catch(() => false);
    await b.waitForFunction(() => [...__chill.call.peers.keys()].some((u) => __chill.call.ready(u)), null, { timeout: 15000 }); const gone = await a.evaluate(() => document.getElementById('alone').hidden);
    await b.click('#bChat'); await b.fill('#chat input', '여기 봐 https://eunupark.com/x <img src=x onerror=1>'); await b.press('#chat input', 'Enter'); await b.evaluate(() => __chill.call.broadcast({ t: 'ct', v: { a: 1 } }));
    await a.waitForSelector('.bub'); const bub = await a.evaluate(() => [document.querySelectorAll('.bub img').length, document.querySelectorAll('.bub').length, document.querySelectorAll('.note.ct').length].join()); const dot = await a.evaluate(() => document.getElementById('bChat').classList.contains('dot')); await a.click('#bChat'); await a.waitForSelector('#chat:not([hidden])');
    const got = await a.evaluate(() => [document.querySelectorAll('.ch-m').length, document.querySelector('.ch-n').textContent, document.querySelector('.ch-m a').href, document.querySelectorAll('.ch-m img').length, document.getElementById('bChat').classList.contains('dot'), document.querySelectorAll('.note.ct').length].join());
    await b.evaluate(() => { for (let i = 0; i < 40; i++) __chill.call.broadcast({ t: 'ct', v: 'x' + i }); }); await a.waitForTimeout(500); const flood = await a.evaluate(() => __chill.chat.lines.length);
    // 신고에는 그 사람이 쓴 글이 실리고, 차단하면 글도 사라짐
    await a.click('.ch-n'); await a.click('#who [data-w=rep]'); await a.waitForSelector('.w-report'); const smp = await a.evaluate(() => __chill.chat.linesOf([...__chill.call.peers.keys()][0])); await a.locator('.w-report button', { hasText: '차단만' }).click(); const hid = await a.waitForFunction(() => !document.querySelector('.ch-m'), null, { timeout: 3000 }).then(() => true).catch(() => false);
    rec('C44 채팅: P2P 로만, 그 사람 캠 위 말풍선(보이면 위쪽 알림은 안 뜸), 주소만 링크·태그는 글자로, 이상한 값·도배는 버림, 신고에 글이 실리고 차단하면 사라짐. 마이크를 거절하고 들어와도 허용하면 바로 켜짐', /마이크 권한/.test(h2) && mic && gone && dot && bub === '0,1,0' && got === '1,Lee,https://eunupark.com/x,0,false,0' && flood <= 8 && /여기 봐/.test(smp) && hid && !errors.length, { h2, mic, gone, dot, bub, got, flood, smp, hid, errors });
    await ctx.close(); }
  // 플랜 탭의 메모장·그림판(같이 쓰기) + 유튜브 검색
  { const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, permissions: ['microphone', 'camera'] }), errors = [], asked = []; let fail = '';
    await ctx.route(/\/api\/yt\?/, (r) => { asked.push(new URL(r.request().url()).searchParams.get('q')); return fail ? r.fulfill({ status: 503, json: { error: fail } }) : r.fulfill({ json: { items: [{ v: 'aaaaaaaaaaa', x: '<img src=x onerror=1> 노래', c: '채널', d: 3723, n: 12345 }, { v: '"><b>', x: 'bad' }, { v: 'bbbbbbbbbbb', x: '둘', c: '', d: 61, n: null }] } }); });
    await ctx.route(/(youtube-nocookie|www\.youtube|ytimg)\.com/, (r) => r.abort());
    const open = async (n) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto('http://127.0.0.1:8784/?r=memo2345ab&name=' + n); await p.waitForFunction(() => window.__chill); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); return p; };
    const tool = async (p, k) => { await p.bringToFront(); if (!await p.evaluate(() => document.querySelector('[data-tab=plan]').classList.contains('on'))) await p.click('[data-tab=plan]'); if (await p.locator('.pn-head [data-x=back]').count()) await p.click('.pn-head [data-x=back]'); await p.click(`.pn-t[data-v=${k}]`); };
    const val = (p) => p.evaluate(() => document.querySelector('.mm-in').value), same = async (f, ...ps) => { for (let i = 0; i < 30; i++) { const v = await Promise.all(ps.map(f)); if (v.every((x) => x === v[0])) return v[0]; await ps[0].waitForTimeout(100); } return Promise.all(ps.map(f)); };
    const a = await open('Kim'), b = await open('Lee'); await a.waitForFunction(() => [...__chill.call.peers.keys()].some((u) => __chill.call.ready(u)), null, { timeout: 15000 });
    await tool(a, 'memo'); await a.click('.mm-in'); await a.keyboard.type('회의\n- 날짜\n장소\n\n끝'); const list = await val(a);
    const dot = await b.waitForFunction(() => document.querySelector('[data-tab=plan]').classList.contains('dot'), null, { timeout: 4000 }).then(() => true).catch(() => false); await tool(b, 'memo'); const seen = await same(val, a, b), fit = await b.evaluate(() => { const s = document.querySelector('.stage'), t = document.querySelector('.mm-box').getBoundingClientRect(); return s.scrollHeight <= s.clientHeight + 1 && t.height > 250 && document.querySelector('#grid').getBoundingClientRect().bottom < t.top; });
    // B 가 첫 줄에 한글을 조합하는 동안 A 가 끝에 쓴다: 조합하던 칸은 안 바뀌고, 끝나면 둘 다 남는다
    await b.evaluate(() => { const t = document.querySelector('.mm-in'); t.focus(); t.setSelectionRange(2, 2); }); const ime = await ctx.newCDPSession(b); await ime.send('Input.imeSetComposition', { text: '하', selectionStart: 1, selectionEnd: 1 }); await b.waitForTimeout(200);
    await a.evaluate(() => { const t = document.querySelector('.mm-in'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }); await a.keyboard.type(' AAA'); await a.waitForTimeout(400); const mid = await val(b); await ime.send('Input.imeSetComposition', { text: '한', selectionStart: 1, selectionEnd: 1 }); await ime.send('Input.insertText', { text: '한' }); await b.keyboard.type('글'); const both = await same(val, a, b), pos = await b.evaluate(() => document.querySelector('.mm-in').selectionStart);
    // 남의 글을 지울 수 있고, 남의 이름으로 온 것·이상한 것은 버린다. 늦게 온 사람도 같은 글, 지우면 모두에게서
    await b.evaluate(() => { const t = document.querySelector('.mm-in'); t.value = t.value.replace(' AAA', ''); t.dispatchEvent(new Event('input')); }); await b.waitForTimeout(400); const cut = await same(val, a, b);
    const forged = await a.evaluate(() => { const P = __chill.plan, me = __chill.me.uid, k = [...P.S.data.memo.keys()].find((x) => x.startsWith('t:') && x.endsWith(me)), was = document.querySelector('.mm-in').value; P.onData('evil', { t: 'mdo', k, was: P.S.data.memo.get(k).t, at: Date.now() + 9, a: [], e: 'hack', x: [] }); P.onData('evil', { t: 'plo', d: 'memo', f: [[k, Date.now() + 9, { a: [], x: [] }]] }); return document.querySelector('.mm-in').value === was; });
    await a.click('.mm-add'); await a.keyboard.type('둘째'); await a.waitForTimeout(400); const c = await open('Han'); await tool(c, 'memo'); await c.waitForFunction(() => document.querySelectorAll('.mm-tabs .pn-chip').length === 2, null, { timeout: 5000 }).catch(() => {}); const late = await c.evaluate(() => [...document.querySelectorAll('.mm-tabs .pn-chip')].map((x) => x.textContent).join()); await c.click('.mm-tabs .pn-chip >> nth=0'); const lateX = await val(c);
    await a.bringToFront(); await a.click('.mm-acts [data-m=del]'); await a.click('#ask .red'); const left = await b.waitForFunction(() => document.querySelectorAll('.mm-tabs .pn-chip').length === 1, null, { timeout: 4000 }).then(() => true).catch(() => false);
    rec('C47 메모장: 같은 글을 같이 쓰기(동시에 다른 곳에 써도 둘 다 남음, 한글 조합 중에는 칸이 안 바뀜, 커서 그대로), 목록 이어 쓰기, 남의 이름으로 온 것은 버림, 늦게 온 사람도 같은 글, 지우면 모두에게서', list === '회의\n- 날짜\n- 장소\n끝' && dot && seen === list && fit && mid === '회의하\n- 날짜\n- 장소\n끝' && both === '회의한글\n- 날짜\n- 장소\n끝 AAA' && pos === 4 && cut === '회의한글\n- 날짜\n- 장소\n끝' && forged && late === '회의한글,둘째' && lateX === cut && left && !errors.length, { list, dot, seen, fit, mid, both, pos, cut, forged, late, lateX, left, errors });
    // 그림판
    for (const p of [a, b, c]) await tool(p, 'board'); await a.bringToFront(); const R = await a.evaluate(() => { const r = document.querySelector('.bd-cv').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), at = (x, y) => [R[0] + R[2] * x, R[1] + R[3] * y];
    const line = async (p, ...q) => { await p.bringToFront(); await p.mouse.move(...at(...q[0])); await p.mouse.down(); for (const z of q.slice(1)) await p.mouse.move(...at(...z), { steps: 8 }); await p.mouse.up(); }, sig = (p) => p.evaluate(() => JSON.stringify(__chill.plan.board.list)), kinds = (p) => p.evaluate(() => __chill.plan.board.list.map((o) => o[1]).join());
    await a.mouse.move(...at(0.1, 0.2)); await a.mouse.down(); await a.mouse.move(...at(0.5, 0.2), { steps: 10 }); const live = await b.waitForFunction(() => [...__chill.plan.board.lives.values()].some((l) => l.p.length > 8), null, { timeout: 3000 }).then(() => true).catch(() => false), before = await kinds(b); await a.mouse.up();
    await a.click('[data-b=shape]'); await a.click('.bd-pop [data-sh=rect]'); await line(a, [0.6, 0.2], [0.8, 0.5]); await line(b, [0.1, 0.6], [0.5, 0.6]); await a.bringToFront(); await a.click('[data-b=text]'); await a.mouse.click(...at(0.3, 0.8)); await a.keyboard.type('서버\n확인'); await a.mouse.click(...at(0.05, 0.95)); await a.waitForTimeout(300); const all = [await same(sig, a, b, c).then((x) => typeof x === 'string'), await kinds(c)].join();
    // 남이 그린 선도 지나간 곳만 지우고, 되돌리면 그대로 살아난다. 네모는 옮겨진다
    const was = await sig(c); await a.click('[data-b=erase]'); await line(a, [0.3, 0.5], [0.3, 0.7]); await a.waitForTimeout(300); const er = [await kinds(c), await same(sig, a, b, c).then((x) => typeof x === 'string')].join(); await a.keyboard.press('Control+z'); await a.waitForTimeout(300); const un = (await sig(c)) === was && (await sig(a)) === was;
    await a.click('[data-b=hand]'); await line(a, [0.6, 0.35], [0.7, 0.35]); await a.waitForTimeout(300); const mv = await c.evaluate(() => __chill.plan.board.list.map((o) => o[1]).join()) === '0,4,0,6' && (await sig(c)) !== was;
    const bad = await b.evaluate(() => { const B = __chill.plan.board, n = B.list.length, k = [...__chill.plan.S.data.board.keys()].find((x) => x.startsWith('s:')), t = Date.now() + 99; for (const m of [{ t: 'bdo', k, was: 0, at: t, add: [], del: [B.list[0][0]] }, { t: 'bdl', pg: 'a', i: 'x', k: 0, d: '<b>' }, { t: 'bdo', k: 's:a:0:evil', was: 0, at: t, add: [['nope', 0, 0, 1, 'AA'], null, 5], xa: ['x'] }]) __chill.plan.onData('evil', m); return B.list.length === n; });
    // 새 쪽, 모두 지우기와 되돌리기, 확대해도 그대로
    await b.bringToFront(); await b.click('.bd-top [data-b=clear]'); await b.click('#ask .red'); await c.waitForFunction(() => !__chill.plan.board.list.length, null, { timeout: 4000 }).catch(() => {}); const clr = await kinds(c); await b.click('[data-b=undo]'); await c.waitForFunction(() => __chill.plan.board.list.length === 4, null, { timeout: 4000 }).catch(() => {}); const back = await kinds(c); await b.click('.bd-top [data-b=add]'); await line(b, [0.2, 0.2], [0.4, 0.4]); const pg = await c.waitForFunction(() => document.querySelector('.bd-pgs .dot[data-pg=b]') && __chill.plan.board.list.length === 4, null, { timeout: 4000 }).then(() => true).catch(() => false);
    const z0 = await a.evaluate(() => __chill.plan.board.cam.z); await a.bringToFront(); await a.mouse.move(...at(0.5, 0.5)); await a.keyboard.down('Control'); await a.mouse.wheel(0, -200); await a.keyboard.up('Control'); await a.waitForTimeout(150); const zoom = await a.evaluate((z) => __chill.plan.board.cam.z > z && __chill.plan.board.list.length === 4, z0); const [png] = await Promise.all([a.waitForEvent('download', { timeout: 4000 }).catch(() => null), a.click('.bd-top [data-b=save]')]);
    rec('C48 그림판: 그리는 중에도 보이고 모두 같은 그림, 도형·글자, 남의 선도 지나간 곳만 지우고 되돌리기, 옮기기, 남의 이름으로 온 것은 버림, 모두 지우기와 되돌리기, 새 쪽은 점으로 알림, 확대, 사진 저장', live && before === '' && all === 'true,0,4,0,6' && er === '0,4,0,0,6,true' && un && mv && bad && clr === '' && back === '0,4,0,6' && pg && zoom && !!png && /\.png$/.test(png.suggestedFilename()) && !errors.length, { live, before, all, er, un, mv, bad, clr, back, pg, zoom, png: png && png.suggestedFilename(), errors });
    // 유튜브 검색: 말로 찾아 카드로, 이상한 값은 버림, 같은 말은 다시 안 물음, 누르면 모두에게, + 는 다음 영상, 안 되면 까닭 + YouTube 로
    await tool(a, 'yt'); await a.fill('[name=yt]', '아이유  좋은날'); await a.press('[name=yt]', 'Enter'); await a.waitForSelector('.yf-p'); const res = await a.evaluate(() => [...document.querySelectorAll('.yf-c')].map((x) => [x.querySelector('b').textContent, x.querySelector('em').textContent, x.querySelector('small').textContent].join('/')).join('|') + document.querySelectorAll('.yf-c b img').length); await a.press('[name=yt]', 'Enter'); await a.waitForTimeout(200); const once = asked.join();
    await a.click('.yf-p >> nth=0'); const play = await b.waitForFunction(() => __chill.yt.cur?.v === 'aaaaaaaaaaa', null, { timeout: 4000 }).then(() => true).catch(() => false); await a.click('[data-y=list]'); await a.waitForSelector('.yf-a'); await a.click('.yf-a >> nth=1'); const q = await b.waitForFunction(() => __chill.yt.list().map((x) => x.v).join() === 'bbbbbbbbbbb', null, { timeout: 4000 }).then(() => true).catch(() => false);
    fail = 'off'; await a.fill('[name=yt]', '다른 말'); await a.press('[name=yt]', 'Enter'); await a.waitForSelector('.pn-empty'); const off = await a.evaluate(() => [document.querySelector('.pn-empty').textContent, document.querySelector('.pn-empty~a').href].join());
    rec('C49 유튜브 검색: 말로 찾아 길이·조회수 카드로, 이상한 값·태그는 막음, 같은 말은 한 번만 물음, 누르면 모두에게 틀고 + 는 다음 영상, 안 되면 까닭과 YouTube 링크', res === '<img src=x onerror=1> 노래/1:02:03/채널 · 조회수 1.2만회|둘/1:01/0' && once === '아이유 좋은날' && play && q && /연결되지 않았어요/.test(off) && /youtube\.com\/results\?search_query=/.test(off) && !errors.length, { res, once, play, q, off, errors });
    await ctx.close(); }
  // 지렁이 게임·줄넘기: 규칙(가짜 시계) + 캠으로 뛴 것 재기 + 두 탭에서, 크게 보기
  // 뛴 것은 아래에서 직접 넣으므로 몸 찾기 모델은 받지 않는다(GPU 없는 CI 에서 화면이 몇 초씩 멈춰 시간을 넘김)
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, permissions: ['microphone', 'camera'] }); const errors = [];
    await ctx.route(/cdn\.jsdelivr\.net|storage\.googleapis\.com/, (r) => r.abort());
    const open = async (n) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto('http://127.0.0.1:8784/?r=snake2345ab&name=' + n); await p.waitForFunction(() => window.__chill); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden); return p; };
    const a = await open('Kim');
    const r = await a.evaluate(async () => {
      const { GAMES: G } = await import('/js/games.js'), N = await import('/js/games/snake.js'), R = await import('/js/games/jumprope.js'), K = await import('/js/camsense.js'), o = {}; let t = 1e6; const ctx = { now: () => t, rnd: Math.random };
      const start = (k, us) => { const S = {}; G[k].init(S, us, ctx); return S; }, wait = (g, S, ms) => { for (let i = 0; i < ms; i += 200) { t += 200; g.tick(S, ctx); } };
      { const g = G.snake, S = start('snake', ['a', 'b']); wait(g, S, 4000); const p = S.p.a; S.food = [{ x: p.x + 1, y: p.y, v: 5, c: 1 }]; const x0 = p.x, n0 = p.n; t += 100; N.move(S, 'a', { k: p.k, x: p.x + 1, y: p.y }, t); const ate = p.n - n0; t += 100; N.move(S, 'a', { k: p.k, x: x0 + 900, y: p.y }, t); const far = Math.abs(p.x - x0) < 6; N.move(S, 'a', { k: p.k, x: NaN, y: 1 }, t); p.n = 60; const old = p.k; g.input(S, 'a', { a: 'die', k: old - 1 }, ctx); const no = p.on; g.input(S, 'a', { a: 'die', k: old, by: 'b' }, ctx); const dead = [p.on, p.n, S.p.b.kills, S.food.length > 3]; wait(g, S, 2600); const back = p.on && p.k === old + 1; const q = g.pub(S, ctx), fs = N.foods(q.f); S.p.b.n = 99; wait(g, S, 95000); o.snake = [ate, far, Number.isFinite(p.x), no, ...dead, back, fs.length === S.food.length || fs.length > 10, N.touch([0, 0, 4, 0], 2, 0.5, 0.6), !N.touch([0, 0, 4, 0], 2, 0.9, 0.6), S.over.win.join()]; }
      { const g = G.jumprope, S = start('jumprope', ['a', 'b', 'c']); g.input(S, 'a', { a: 'cam' }, ctx); g.input(S, 'b', { a: 'cam' }, ctx); wait(g, S, 35400); const b = R.beats(S.id + ':1'), same = JSON.stringify(b) === JSON.stringify(S.b), gap = b.slice(1).map((v, i) => v - b[i]), ok = Math.min(...gap) >= 600 && gap[0] > gap[gap.length - 1]; const rr = `${S.id}:1`; g.input(S, 'a', { a: 'st', r: rr, k: 99, h: 0 }, ctx); const early = S.k.a || 0; wait(g, S, 20000); g.input(S, 'a', { a: 'st', r: rr, k: 12, h: 1, c: 999 }, ctx); g.input(S, 'b', { a: 'st', r: rr, k: 9, h: 3 }, ctx); g.input(S, 'b', { a: 'st', r: rr, k: 15, h: 3 }, ctx); g.input(S, 'c', { a: 'st', r: rr, k: 9, h: 0 }, ctx); const outs = g.pub(S, ctx).outs.join(), cm = S.cm.a; wait(g, S, 30000); const sc = [S.scores.a, S.scores.b, S.scores.c || 0].join('/'); wait(g, S, 70000); o.rope = [same, ok, early <= 2, outs, cm <= 90, sc, S.over && S.over.win.join()]; }
      // 사람이 제자리에서 여덟 번 뛰는 것(20cm)을 흉내 낸 점 → 여덟 번, 가만히·천천히 앉았다 일어나면 0번
      { const C = K.C; C.w = 640; C.h = 480; const pose = (cm) => { const y = 0.45 - (cm / 38) * (110 / 480), l = []; l[0] = { x: 0.5, y: y - 0.2 }; l[7] = { x: 0.54, y: y - 0.2 }; l[8] = { x: 0.46, y: y - 0.2 }; l[11] = { x: 0.5 + 55 / 640, y, visibility: 1 }; l[12] = { x: 0.5 - 55 / 640, y, visibility: 1 }; return l; };
        const go = (f, ms) => { const n = C.hopN; for (let i = 0; i < ms; i += 50) { t += 50; K.readJump(pose(f(i) + Math.sin(i * 9.7) * 0.5), t); } return C.hopN - n; }, hop = (i) => { const q = (i - 1000) % 900; return i >= 1000 && q < 400 ? 20 * 4 * (q / 400) * (1 - q / 400) : 0; };
        o.hop = [go(() => 0, 3000), go(hop, 1000 + 900 * 8), go(() => 0, 2500), go((i) => -15 * Math.min(1, i / 1500), 3000)]; }
      const bad = []; for (const [k, n] of [['snake', 4], ['jumprope', 4]]) { const g = G[k], us = Array.from({ length: n }, (_, i) => 'bot:' + i), S = start(k, k === 'jumprope' ? ['a', ...us] : us), mem = {}; if (k === 'jumprope') S.cam.a = 1; for (let i = 0; i < 2000 && !S.over; i++) { t += 200; g.tick(S, ctx); for (const u of us) if (!S.over) { const m = g.bot(S, u, ctx, mem[u] = mem[u] || {}); if (m) g.input(S, u, m, ctx); } } if (!S.over || !S.over.win) bad.push(k); } o.bots = bad.join(); return o;
    });
    rec('C50 지렁이 게임·줄넘기 규칙: 먹으면 길어짐, 순간이동·이상한 값 막음, 터지면 먹이로 바뀌고 다시 태어남, 줄 박자는 모두 같고 점점 빨라짐, 먼저 센 척·캠 없는 사람은 안 됨, 세 번 걸리면 끝, 제자리 뛰기를 정확히 셈, 로봇만 있어도 끝남',
      r.snake.join() === '5,true,true,true,false,10,1,true,true,true,true,true,b' && r.rope.join() === 'true,true,true,b,c,true,11/6/0,a' && r.hop.join() === '0,8,0,0' && r.bots === '' && !errors.length, { r, errors });
    const b = await open('Lee'); await a.waitForFunction(() => [...__chill.call.peers.keys()].some((u) => __chill.call.ready(u)), null, { timeout: 15000 }); await a.bringToFront();
    await a.click('#tabs [data-tab=games]'); await a.click('.gc[data-v=snake]'); await a.waitForSelector('.sk canvas'); for (const p of [a, b]) await p.evaluate(async () => { window.__sk = (await import('/js/snakeui.js')).snakeState; });
    await a.waitForFunction(() => __sk().ph === 'go', null, { timeout: 9000 }); const box = await a.locator('.sk .ld-pad').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2, ang = await a.evaluate(() => { const m = __sk().me; return Math.abs(Math.cos(m.a)) > 0.7 ? [0, m.y > __sk().w / 2 ? -50 : 50] : [m.x > __sk().w / 2 ? -50 : 50, 0]; });
    await a.mouse.move(cx, cy); await a.mouse.down(); await a.mouse.move(cx + ang[0], cy + ang[1]); await a.waitForTimeout(900); const turned = await a.evaluate(([x, y]) => Math.cos(__sk().me.a - Math.atan2(y, x)) > 0.95, ang); await a.mouse.up();
    const kim = await a.evaluate(() => __chill.me.uid); await b.bringToFront(); const seen = await b.waitForFunction((u) => { const o = __sk().net.get(u); return o && o.path.length > 4; }, kim, { timeout: 5000 }).then(() => true).catch(() => false); await a.bringToFront();
    // 크게 보기: 메뉴가 사라지고 캠은 위에 작게, 판은 커짐, 휴대폰 뒤로 = 방에서 나가지 않고 원래대로
    const size = () => a.evaluate(() => { const c = document.querySelector('.sk canvas').getBoundingClientRect(), g = document.getElementById('grid').getBoundingClientRect(), s = document.querySelector('.stage'); return { c: c.width * c.height, g: g.height, up: g.bottom <= c.top, tabs: !!document.getElementById('tabs').offsetParent, over: s.scrollHeight - s.clientHeight }; });
    const z0 = await size(); await a.click('.g-foot .zm-b'); await a.waitForTimeout(700); const z1 = await size(); await a.goBack().catch(() => {}); await a.waitForTimeout(600); const z2 = await size(), still = await a.evaluate(() => !document.body.classList.contains('zoom') && __chill.games.st.pub.phase === 'play');
    await a.evaluate(() => { __chill.games.send({ a: 'end' }); __chill.games.send({ a: 'back' }); }); await a.waitForFunction(() => __chill.games.st.pub.phase === 'pick');
    // 줄넘기: 한 번 뛰면 준비 끝 → 줄에 맞춰 뛰면 세고, 안 뛰면 세 번에 끝
    await a.evaluate(() => __chill.games.send({ a: 'pick', v: 'jumprope' })); for (const p of [a, b]) { await p.waitForSelector('.cb-mg', { timeout: 6000 }); await p.evaluate(async () => { const K = await import('/js/camsense.js'); window.J = (await import('/js/jumpui.js')).J; window.hop = K.hop; setInterval(() => { K.C.seen = Date.now(); }, 50); }); }
    const jump = (p) => p.evaluate(() => { hop(true); setTimeout(() => hop(false), 350); }); await b.bringToFront(); await jump(b); await b.waitForFunction(() => J.s.cam[__chill.me.uid], null, { timeout: 5000 }).catch(() => {}); await a.bringToFront(); await jump(a);
    await a.waitForFunction(() => J.s.ph === 'go' && J.t0, null, { timeout: 12000 }); await a.evaluate(() => { let k = 0; setInterval(() => { if (J.s && J.s.ph === 'go' && J.b[k] != null && Date.now() - J.t0 > J.b[k] - 60) { k++; hop(true); setTimeout(() => hop(false), 350); } }, 15); });
    await a.waitForTimeout(8500); const mine = await a.evaluate(() => [J.hits, J.i >= 4]); await b.bringToFront(); await b.waitForTimeout(1200); const out = await b.evaluate(() => J.hits);
    rec('C51 지렁이 조이스틱·친구 지렁이가 보임, 크게 보기(메뉴 숨김·캠은 위에 작게·판은 크게, 뒤로 가기로 원래대로), 줄넘기는 뛰면 세고 안 뛰면 세 번에 끝',
      turned && seen && z1.c > z0.c * 1.2 && z1.g < 110 && z1.g < z0.g && z1.up && !z1.tabs && z1.over <= 2 && z2.tabs && still && mine.join() === '0,true' && out === 3 && !errors.length, { turned, seen, z0, z1, z2, still, mine, out, errors });
    await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
