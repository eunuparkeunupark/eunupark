// EP Chill 을 앱(Google Play, TWA)으로 낼 때 꼭 있어야 하는 것: 휴대폰 뒤로 가기 확인, 인터넷 없이 열기, 손님 데이터 삭제,
// AI 가 만든 내용 신고, 한국어·영어를 섞지 않는 화면. (통화·게임은 chill.cjs)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const CLIENT = fs.readFileSync(path.join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const PORT = 8788, HOST = `http://chill.eunupark.com:${PORT}`, DEMO = `http://127.0.0.1:${PORT}`;
const FB = {
  'firebase-app.js': 'export const initializeApp=()=>({})',
  'firebase-auth.js': `const auth={currentUser:null,authStateReady:async()=>{}};export const getAuth=()=>auth;
    export const signInWithCustomToken=async()=>{auth.currentUser={uid:'guest_ab12cd',displayName:null,email:null,photoURL:null,getIdToken:async()=>'IDT'};return{}};
    export const signOut=async()=>{sessionStorage.setItem('t.out','1');auth.currentUser=null};`,
  // 빈 저장소(읽으면 없음, 쓰면 받기만)
  'firebase-firestore.js': `const no={exists:()=>false,data:()=>undefined,docs:[],docChanges:()=>[],empty:true,size:0},f=()=>({}),w=async()=>{};
    export const getFirestore=f,collection=f,doc=()=>({id:'x'}),where=f,orderBy=f,limit=f,limitToLast=f,query=f,arrayUnion=f,arrayRemove=f,deleteField=f;
    export const getDoc=async()=>no,getDocs=async()=>no,setDoc=w,updateDoc=w,deleteDoc=w,serverTimestamp=()=>Date.now();
    export const writeBatch=()=>({set(){},update(){},delete(){},commit:w});export const onSnapshot=(r,cb)=>{setTimeout(()=>cb(no),0);return()=>{}};`,
};
const HAN = /[가-힣ㄱ-ㅎ]/;
// 한국어 화면에 있어도 되는 영어: 상표·이름·게임 안의 구호
const OKEN = /^(EP|CHILL|EP CHILL|EP Chill|Chill|Account|Kim|VS|OK|\?|LAST|ONE!|FIVE!?|YouTube|QR|AI)$/;
const words = (page) => page.evaluate(() => {
  const o = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const e = w.currentNode.parentElement; if (e && !/SCRIPT|STYLE/.test(e.tagName) && e.checkVisibility()) { const s = w.currentNode.textContent.trim(); if (s) o.push(s); } }
  for (const e of document.querySelectorAll('[aria-label],[placeholder],[title]')) if (e.checkVisibility()) for (const a of ['aria-label', 'placeholder', 'title']) if (e.getAttribute(a)) o.push(e.getAttribute(a));
  return o;
});
(async () => {
  // 서비스 워커는 https 에서만: 새 헤드리스(channel chromium)만 시험 주소를 https 처럼 봐 준다
  const browser = await chromium.launch({ channel: 'chromium', args: ['--host-resolver-rules=MAP chill.eunupark.com 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=${HOST}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const out = [], rec = (n, ok, d) => out.push([n, ok, d]);
  const open = async (o = {}) => {
    const ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 780 }, ...o }), net = { down: false, posts: [] }, errors = [];
    // 우리 화면 파일은 가로채지 않는다(가로채면 서비스 워커가 새로고침을 못 받는다)
    await ctx.route((u) => !['chill.eunupark.com', '127.0.0.1'].includes(u.hostname), async (r) => {
      const q = r.request(), u = new URL(q.url());
      if (net.down) return r.abort();
      if (u.hostname === 'www.gstatic.com') return r.fulfill({ headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FB[u.pathname.split('/').pop()] || '' });
      if (u.hostname === 'auth.eunupark.com') {
        const J = (b) => r.fulfill({ headers: { 'access-control-allow-origin': HOST, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type', 'content-type': 'application/json' }, body: JSON.stringify(b) });
        if (u.pathname === '/client.js') return r.fulfill({ headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: CLIENT });
        if (q.method() === 'POST') { let b = {}; try { b = JSON.parse(q.postData() || '{}'); } catch { /* 빈 요청 */ } net.posts.push({ p: u.pathname, ...b }); }
        if (u.pathname === '/api/config') return J({ apiKey: 'fake', projectId: 'wae-test', appId: '1:1:web:1' });
        if (u.pathname === '/api/session') return J({ user: null });
        if (u.pathname === '/api/guest') return J({ uid: 'guest_ab12cd', customToken: 'GT', ok: true });
        return J({ ok: true });
      }
      return r.abort();
    });
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    return { ctx, page, net, errors };
  };
  const enter = async (p, rid, name = 'Kim') => { await p.goto(`${DEMO}/?r=${rid}&name=${name}`); await p.waitForFunction(() => window.__chill, null, { timeout: 20000 }); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden, null, { timeout: 9000 }); };
  const run = (name, f) => f().catch((e) => rec(name, false, { crash: e.message.split('\n')[0] }));

  await Promise.all([
    run('A1', async () => {
      const { ctx, page, errors } = await open();
      await page.goto(`${DEMO}/?name=Kim`); await page.waitForSelector('#newRoom'); await enter(page, 'back2345abcd'); await page.click('#grid .tile');
      await page.keyboard.press('Escape'); await page.goBack(); const box = await page.waitForSelector('#ask', { timeout: 4000 }).then((e) => e.innerText()).catch(() => '');
      const inCall = () => page.evaluate(() => /back2345abcd/.test(location.search) && document.getElementById('enter').hidden && document.querySelectorAll('#grid .tile').length === 1);
      const held = await inCall(); await page.click('#ask [data-v="0"]'); await page.waitForTimeout(500); const stay = (await inCall()) && !(await page.$('#ask'));
      await page.goBack(); await page.waitForSelector('#ask', { timeout: 4000 }).catch(() => {}); await page.click('#ask [data-v="1"]'); await page.waitForSelector('#newRoom', { timeout: 9000 }).catch(() => {}); await page.waitForTimeout(400);
      const left = await page.evaluate(() => !new URLSearchParams(location.search).get('r') && !!document.getElementById('newRoom'));
      await page.goBack().catch(() => {}); await page.waitForTimeout(900); const again = await page.evaluate(() => /back2345abcd/.test(location.search));
      rec('A1 방에서 휴대폰 뒤로 가기 → "로비로 가시겠습니까?", 아니요면 통화 그대로(또 뒤로 가도 다시 물음), 예면 끊고 로비로·로비에서 뒤로 가도 끊은 방이 안 나옴', /로비로 가시겠습니까\?/.test(box) && /예, 끊겠습니다/.test(box) && held && stay && left && !again && !errors.length, { box, held, stay, left, again, errors }); await ctx.close();
    }),
    run('A2', async () => {
      const { ctx, page, net, errors } = await open();
      await page.goto(`${HOST}/`); await page.waitForSelector('#newRoom', { timeout: 20000 });
      const saved = await page.evaluate(async () => { // 불러온 화면 파일이 다 담길 때까지
        for (let i = 0; i < 80; i++) {
          const k = (await (await caches.open('chill-1')).keys()).map((r) => r.url), mine = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /^http:\/\/chill[^/]+\/(js|wae)\//.test(n));
          if (navigator.serviceWorker.controller && k.some((u) => /store-local\.js/.test(u)) && mine.length > 20 && mine.every((n) => k.includes(n))) return true;
          await new Promise((r) => setTimeout(r, 200));
        }
        return false;
      });
      const seen = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /store-local/.test(r.name)).length);
      const data = await page.evaluate(async () => (await (await caches.open('chill-1')).keys()).map((r) => new URL(r.url)).filter((u) => /^\/(api|data)\//.test(u.pathname)).length);
      net.down = true; await ctx.setOffline(true); await page.reload(); const card = await page.waitForSelector('.lb-off', { timeout: 20000 }).then((e) => e.innerText()).catch(() => '');
      await page.click('.lb-off [data-o=play]'); await page.waitForSelector('.gc'); const list = await page.evaluate(() => ({ n: document.querySelectorAll('.gc').length, code: !!document.querySelector('.mp-join') }));
      const one = await page.evaluate(async () => (await import('/js/onephone.js')).ONE.length);
      await page.goto(`${HOST}/#offline/liar`); await page.waitForTimeout(500); const liar = await page.evaluate(() => /라이어게임/.test(document.body.innerText) && /시작/.test(document.body.innerText));
      rec('A2 인터넷이 없어도 앱이 열림(서비스 워커): 안내 + 폰 하나로 하는 게임만, 게임이 실제로 열림, 큰 데이터·API 는 담지 않음', /인터넷에 연결할 수 없어요/.test(card) && list.n > 0 && list.n <= one && !list.code && liar && saved && data === 0 && seen === 0 && !errors.length, { card, list, one, liar, data, saved, seen, errors }); await ctx.close();
    }),
    run('A3', async () => {
      const { ctx, page, net, errors } = await open();
      await page.goto(`${HOST}/`); await page.waitForSelector('#newRoom', { timeout: 20000 }); await page.evaluate(() => { localStorage.setItem('chill.name', 'Sav'); localStorage.setItem('other', '1'); });
      await page.click('#account .w-avatar'); const menu = await page.locator('#account .w-menu').innerText(); await page.locator('#account .w-menu button', { hasText: '내 데이터 삭제' }).click();
      const box = await page.waitForSelector('#ask').then((e) => e.innerText()); await page.click('#ask [data-v="0"]'); await page.waitForTimeout(200); const no = net.posts.filter((x) => x.delete).length;
      await page.click('#account .w-avatar'); await page.locator('#account .w-menu button', { hasText: '내 데이터 삭제' }).click(); await page.click('#ask [data-v="1"]'); await page.waitForFunction(() => sessionStorage.getItem('t.out'), null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(1200);
      const del = net.posts.filter((x) => x.delete), left = await page.evaluate(() => [localStorage.getItem('chill.name'), localStorage.getItem('other'), sessionStorage.getItem('t.out')]);
      rec('A3 손님 메뉴의 내 데이터 삭제: 확인을 눌러야만 auth /api/guest 로 삭제 요청(본인 토큰), 이 기기의 이름도 지움(다른 앱 값은 그대로)', /로그인/.test(menu) && /되돌릴 수 없어요/.test(box) && no === 0 && del.length === 1 && del[0].confirm === 'DELETE' && del[0].idToken === 'IDT' && left.join() === ',1,1' && !errors.length, { menu, box, no, del, left, errors }); await ctx.close();
    }),
    run('A4', async () => {
      const { ctx, page, errors } = await open();
      // 데모 저장소의 AI·신고 자리만 가짜로 바꿔 끼운다
      await page.route('**/js/store-local.js', (r) => { const s = fs.readFileSync(path.join(__dirname, '../../apps/chill/js/store-local.js'), 'utf8'), t = s.replace(/async aiPack\(\) \{.*\},/, "async aiPack() { return ['떡볶이', '김밥', '라면']; },").replace("createSafety({ me, app: 'chill' })", 'Object.assign($&, { report: async (x) => { __rep.push(x); } })'); return r.fulfill({ headers: { 'content-type': 'text/javascript' }, body: t }); });
      await page.addInitScript(() => { window.__rep = []; }); await enter(page, 'aipk2345abcd');
      await page.click('[data-tab=games]'); await page.click('[data-pk="?new"]'); const before = await page.isVisible('[data-do=rep]'); await page.fill('.pk-card [name=topic]', '분식'); await page.click('[data-do=ai]'); await page.waitForSelector('[data-do=rep]', { state: 'visible', timeout: 5000 });
      await page.click('[data-do=rep]'); await page.click('.w-report input[value=sexual]'); await page.click('.w-report button[type=submit]'); await page.waitForTimeout(400);
      const r = await page.evaluate(() => JSON.stringify(__rep)), n = await page.evaluate(() => __rep.length);
      rec('A4 AI 가 만든 게임 팩은 만든 뒤에 신고 버튼이 보이고, 누르면 만든 내용이 그대로 신고됨', !before && n === 1 && /떡볶이/.test(r) && /분식/.test(r) && /sexual/.test(r) && !errors.length, { before, n, r, errors }); await ctx.close();
    }),
    ...['ko', 'en'].map((lang) => run('A5 ' + lang, async () => {
      const { ctx, page, errors } = await open({ locale: lang === 'ko' ? 'ko-KR' : 'en-US' }), bad = new Map();
      const look = async (n) => { for (const s of await words(page)) if (lang === 'en' ? HAN.test(s) : /[A-Za-z]{2}/.test(s) && !HAN.test(s) && !OKEN.test(s.replace(/^Kim · /, ''))) bad.set(s, n); };
      await page.goto(`${DEMO}/?name=Kim`); await page.waitForSelector('#newRoom'); await look('lobby'); await page.goto(`${DEMO}/#offline`); await page.waitForSelector('.gc'); await look('offline'); const games = await page.evaluate(() => document.querySelectorAll('.gc').length);
      await enter(page, `lang2345${lang}aa`); await look('room'); await page.click('#bMem'); await look('mem'); await page.keyboard.press('Escape'); await page.click('#tabs [data-tab=plan]'); await page.waitForTimeout(400); await look('plan'); await page.click('#tabs [data-tab=games]'); await page.waitForTimeout(400); await look('games');
      for (const k of ['omok', 'cards', 'bell', 'liar', 'balance', 'yacht', 'mafia', 'ox']) { await page.evaluate((v) => __chill.games.send({ a: 'pick', v }), k); await page.waitForTimeout(700); await look(k); await page.evaluate(() => __chill.games.send({ a: 'end' })); await page.waitForTimeout(200); await look(k + ' end'); await page.evaluate(() => __chill.games.send({ a: 'back' })); await page.waitForTimeout(150); }
      rec(`A5 ${lang === 'ko' ? '한국어 화면에 영어가 안 섞임' : '영어 화면에 한글이 안 섞임(한국어로만 되는 끝말잇기·초성·훈민정음은 목록에 없음)'}`, bad.size === 0 && games > 20 && !errors.length, { bad: [...bad], games, errors }); await ctx.close();
    })),
    run('A6', async () => {
      const { ctx, page: a, errors } = await open(), c = (value) => ctx.addCookies([{ name: 'wae_lang', value, url: DEMO }]);
      await c('ko'); await enter(a, 'mixl2345abcd', 'Kim'); await c('en'); const b = await ctx.newPage(); b.on('pageerror', (e) => errors.push(e.message)); await enter(b, 'mixl2345abcd', 'Lee');
      await b.waitForFunction(() => document.querySelectorAll('#grid .tile').length === 2, null, { timeout: 15000 }); await b.waitForTimeout(1500);
      await a.evaluate(() => __chill.games.send({ a: 'pick', v: 'omok' })); await b.waitForFunction(() => __chill.games.st.pub?.phase === 'play', null, { timeout: 9000 }); await a.evaluate(() => __chill.games.send({ a: 'end' })); await b.waitForTimeout(700);
      const ta = (await words(a)).join('|'), tb = (await words(b)).join('|');
      rec('A6 한 방에서 한 명은 한국어·한 명은 영어(설정에서 고른 언어): 같은 결과가 각자 언어로 보임', /끝냈어요/.test(ta) && /ended the game/.test(tb) && !HAN.test(tb) && !/ended the game/.test(ta) && !errors.length, { ta: ta.slice(0, 400), tb: tb.slice(0, 400), errors }); await ctx.close();
    }),
    run('A7', async () => {
      const root = path.join(__dirname, '../../apps/chill'), m = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8')), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
      const png = (f) => { const b = fs.readFileSync(path.join(root, f)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; }, ic = m.icons.filter((i) => /png$/.test(i.src));
      rec('A7 설치 정보(manifest): standalone, 192·512 아이콘과 maskable, 크기가 적힌 그대로', /rel="manifest"/.test(html) && m.display === 'standalone' && ['192x192', '512x512'].every((s) => ic.some((i) => i.sizes === s)) && ic.some((i) => /maskable/.test(i.purpose || '')) && ic.every((i) => png(i.src.replace(/^\.?\//, '')) === i.sizes), { m });
    }),
  ]);
  await browser.close();
  for (const [n, ok, d] of out.sort((a, b) => a[0].localeCompare(b[0]))) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
