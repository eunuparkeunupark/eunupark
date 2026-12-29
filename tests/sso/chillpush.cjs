// EP Chill 푸시 알림(종 버튼·부르기·서비스 워커 알림), 앱을 나갔을 때(다른 앱 보는 중·작은 창), 방금 있던 방으로 돌아가기, 끊기 버튼 자리
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const FB = require('./chill-fake.cjs');
const CLIENT = fs.readFileSync(path.join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const PORT = 8789, HOST = `http://chill.eunupark.com:${PORT}`, DEMO = `http://127.0.0.1:${PORT}`;
const KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
const SHOT = process.env.SHOT, shot = (p, n) => (SHOT ? p.screenshot({ path: path.join(SHOT, n + '.png') }) : null);
const SEED = () => { const now = Date.now(), pal = (u, n, ok = true) => ({ u: ['u1', u], by: 'u1', ok, n: { u1: '박은우', [u]: n }, at: 1 }); window.__seed = {
  'chill_pals/u1_z1': pal('z1', '민수'), 'chill_pals/u1_z2': pal('z2', '지영'), 'chill_users/z1': { name: '민수', photo: '', on: true, ts: now + 60000 }, 'chill_users/z2': { name: '지영', photo: '', on: false, ts: now - 3 * 3600000 } }; };
// 브라우저의 구독만 가짜(진짜는 구글 서버가 있어야 됨)
const PUSH = () => { let cur = null; const P = window.PushManager?.prototype; if (!P) return;
  P.getSubscription = async () => cur; P.subscribe = async (o) => { cur = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', options: { applicationServerKey: o.applicationServerKey.buffer }, unsubscribe: async () => { cur = null; return true; }, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'PP', auth: 'AA' } }) }; return cur; }; };

(async () => {
  const browser = await chromium.launch({ channel: 'chromium', args: ['--host-resolver-rules=MAP chill.eunupark.com 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=${HOST}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const out = [], rec = (n, ok, d) => out.push([n, ok, d]);
  const open = async (o = {}) => {
    const ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, ...o }), net = { posts: [], ring: { ok: true, sent: 1 }, code: 200 }, errors = [];
    await ctx.route((u) => !['chill.eunupark.com', '127.0.0.1'].includes(u.hostname), async (r) => {
      const q = r.request(), u = new URL(q.url());
      if (u.hostname === 'www.gstatic.com') return r.fulfill({ headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: (FB[u.pathname.split('/').pop()] || '').replaceAll('photoURL:null}', "photoURL:null,getIdToken:async()=>'IDT'}") });
      if (u.hostname === 'auth.eunupark.com') {
        const J = (b, status = 200) => r.fulfill({ status, headers: { 'access-control-allow-origin': HOST, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type', 'content-type': 'application/json' }, body: JSON.stringify(b) });
        if (u.pathname === '/client.js') return r.fulfill({ headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: CLIENT });
        if (q.method() === 'OPTIONS') return J({});
        if (u.pathname === '/api/config') return J({ apiKey: 'fake', projectId: 'wae-test', appId: '1:1:web:1' });
        if (u.pathname === '/api/session') return J({ user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' });
        if (u.pathname === '/api/guest') { const b = JSON.parse(q.postData() || '{}'); if (b.push) { net.posts.push({ ...b.push, idToken: b.idToken }); return b.push.a === 'key' ? J({ key: KEY }) : b.push.a === 'call' ? J(net.ring, net.code) : J({ ok: true }); } }
        return J({ ok: true });
      }
      return r.abort();
    });
    const page = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return p; };
    return { ctx, page, net, errors };
  };
  const enter = async (p, rid, name) => { await p.goto(`${DEMO}/?r=${rid}&name=${name}`); await p.waitForFunction(() => window.__chill, null, { timeout: 20000 }); await p.waitForTimeout(300); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden, null, { timeout: 15000 }); };
  const run = (name, f) => f().catch((e) => rec(name, false, { crash: e.message.split('\n').slice(0, 3).join(' ') }));
  await Promise.all([
    run('P1', async () => {
      const { ctx, page, net, errors } = await open(); await ctx.grantPermissions(['notifications'], { origin: HOST }); await ctx.addInitScript(SEED); await ctx.addInitScript(PUSH);
      const p = await page(); await p.goto(HOST + '/'); await p.waitForSelector('.fr.bar', { timeout: 20000 }); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }); await shot(p, 'push-ask');
      const quiet = net.posts.length; await p.click('.fr.bar [data-f=bell]'); await p.waitForSelector('.lb-bell.on', { timeout: 8000 }); const on = net.posts.find((x) => x.a === 'on'), gone = !(await p.$('.fr.bar')); await shot(p, 'push-on');
      // 다시 열어도 바뀐 것이 없으면 서버에 또 묻지 않음
      const n1 = net.posts.length;
      // 앱을 보고 있을 때 온 알림: 화면 위에 / 다른 곳을 보고 있을 때: 진짜 알림
      const cdp = await ctx.newCDPSession(p); let reg = ''; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { reg = e.registrations[0]?.registrationId || reg; }); await cdp.send('ServiceWorker.enable'); await p.waitForTimeout(500);
      const push = (o) => cdp.send('ServiceWorker.deliverPushMessage', { origin: HOST, registrationId: reg, data: JSON.stringify(o) }), shown = () => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((x) => [x.title, x.body, x.tag, x.data.rid].join('|')));
      await push({ t: 'call', rid: 'ring2345abcd', name: '민수', title: '민수님이 불러요', body: '눌러서 들어가기' }); const note = await p.waitForSelector('#notes .note', { timeout: 6000 }).then((e) => e.innerText()).catch(() => ''), s0 = await shown(); await shot(p, 'push-note');
      const blank = await page(); await blank.goto('about:blank'); await blank.bringToFront(); await p.close(); await blank.waitForTimeout(300);
      const p2 = await page(); const cdp2 = await ctx.newCDPSession(p2); await cdp2.send('ServiceWorker.enable'); await cdp2.send('ServiceWorker.deliverPushMessage', { origin: HOST, registrationId: reg, data: JSON.stringify({ t: 'open', rid: 'ring2345abcd', name: '민수', title: '민수님이 방을 열었어요', body: 'Friday · 눌러서 들어가기' }) }); await cdp2.send('ServiceWorker.deliverPushMessage', { origin: HOST, registrationId: reg, data: JSON.stringify({ rid: '../evil', title: 'x' }) }); await p2.waitForTimeout(1000);
      await p2.goto(HOST + '/'); await p2.waitForSelector('.lb-bell', { timeout: 20000 }); const s1 = await p2.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((x) => [x.title, x.body, x.tag, x.data.rid].join('|')));
      await p2.waitForTimeout(600); const re = net.posts.slice(n1).map((x) => x.a).join(); // 새 탭은 가짜 구독이 비어 있어 다시 등록함
      await p2.waitForSelector('.lb-bell.on'); await p2.click('.lb-bell'); await p2.waitForSelector('.lb-bell:not(.on)'); await p2.waitForTimeout(300); const off = net.posts.some((x) => x.a === 'off' && /fcm/.test(x.e));
      rec('P1 종 버튼: 누르기 전에는 묻지 않음, 켜면 서버에 등록, 앱을 보고 있으면 화면 위 알림·아니면 진짜 알림, 이상한 방 주소는 버림, 끄면 해제', quiet === 0 && on && on.idToken === 'IDT' && on.lang === 'ko' && on.sub.endpoint.includes('fcm') && gone && /민수 ?님이 불러요/.test(note) && /들어가기/.test(note) && !s0.length && s1.join() === '민수님이 방을 열었어요|Friday · 눌러서 들어가기|room-ring2345abcd|ring2345abcd' && re === 'key,on' && off && !errors.length, { quiet, on, gone, note, s0, s1, re, off, errors });
      await ctx.close();
    }),
    run('P2', async () => {
      const { ctx, page, net, errors } = await open(); await ctx.addInitScript(SEED); const p = await page(); await p.goto(HOST + '/'); await p.waitForSelector('.fr[data-u=z1]', { timeout: 20000 });
      await p.click('.fr[data-u=z1]'); await shot(p, 'who'); await p.click('#who [data-w=ring]'); await p.waitForURL(/r=/); await p.waitForFunction(() => window.__chill, null, { timeout: 20000 }); await p.waitForTimeout(400); await p.click('#enter .en-go'); await p.waitForFunction(() => document.getElementById('enter').hidden, null, { timeout: 15000 }); await p.waitForTimeout(800);
      const rid = new URL(p.url()).searchParams.get('r'), a = net.posts.map((x) => `${x.a}:${x.rid === rid}:${x.to || ''}`).join();
      await p.click('#alone'); await p.waitForSelector('.cb-card'); await shot(p, 'callbox'); net.ring = { ok: true, sent: 0 }; await p.click('.cb-l [data-c=z2]'); const t1 = await p.waitForFunction(() => /알림을 안 켜/.test(document.getElementById('toast').innerText), null, { timeout: 4000 }).then(() => true).catch(() => false);
      net.code = 429; await p.click('.cb-l [data-c=z1]'); const t2 = await p.waitForFunction(() => /방금 불렀어요/.test(document.getElementById('toast').innerText), null, { timeout: 4000 }).then(() => true).catch(() => false); net.code = 200; net.ring = { ok: true, sent: 1 }; await p.click('.cb-l [data-c=z1]'); await p.waitForFunction(() => document.querySelector('.cb-l [data-c=z1]').disabled && /불렀어요/.test(document.querySelector('.cb-l [data-c=z1]').innerText), null, { timeout: 4000 });
      rec('P2 친구 카드의 통화하기 → 새 방에 들어가면 그 친구를 부르고, 방을 열었다고 한 번 알림. 부르기 창은 결과(안 켬·너무 자주·보냄)를 알려 줌', a.split(',').sort().join() === 'call:true:z1,open:true:' && t1 && t2 && !errors.length, { a, t1, t2, errors }); await ctx.close();
    }),
    run('P3', async () => {
      const { ctx, page, errors } = await open(); const a = await page(), b = await page(); await enter(a, 'away2345abcd', 'Kim'); await enter(b, 'away2345abcd', 'Lee');
      await b.click('#bCam'); await a.bringToFront(); await a.waitForFunction(() => document.querySelectorAll('#grid .tile.vid').length === 1, null, { timeout: 20000 }); await a.waitForFunction(() => [...__chill.call.peers.values()].some((p) => p.audio), null, { timeout: 9000 });
      const hide = (p, v) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, v);
      const tile = () => a.evaluate(() => { const t = [...document.querySelectorAll('#grid .tile')].find((x) => /Lee/.test(x.innerText)); return [t.classList.contains('vid'), !t.querySelector('.t-away').hidden, [...__chill.call.peers.values()][0].audio?.getAudioTracks()[0].readyState].join(); });
      await hide(b, true); await a.waitForTimeout(700); const s1 = await tile(); await shot(a, 'away'); await hide(b, false); await a.waitForTimeout(700); const s2 = await tile();
      // 작은 창: 친구 캠 → 내가 앱을 나가도 그 영상은 계속 받음, 캠을 끄면 이름 카드
      const has = await a.evaluate(() => document.pictureInPictureEnabled); let pip = 'none';
      if (has) {
        await a.click('#bPip'); const up = await a.waitForFunction(() => !!document.pictureInPictureElement, null, { timeout: 6000 }).then(() => true).catch(() => false); const cam = await a.evaluate(() => document.pictureInPictureElement?.srcObject === [...__chill.call.peers.values()][0].video);
        await hide(a, true); await a.waitForTimeout(1500); const w1 = await b.evaluate(() => [...__chill.call.peers.values()][0].want); await hide(a, false); await b.evaluate(() => document.getElementById('bCam').click()); const card = await a.waitForFunction(() => { const v = document.pictureInPictureElement; return v && v.srcObject !== [...__chill.call.peers.values()][0].video && v.videoWidth === 360; }, null, { timeout: 6000 }).then(() => true).catch(() => false);
        await a.click('#bPip'); const shut = await a.waitForFunction(() => !document.pictureInPictureElement && !document.querySelector('.pip-v'), null, { timeout: 4000 }).then(() => true).catch(() => false); await hide(a, true); await a.waitForTimeout(1500); await hide(a, false); pip = [up, cam, w1 >= 480, card, shut].join();
      }
      const lay = await a.evaluate(() => { const r = (i) => document.getElementById(i).getBoundingClientRect(), h = r('bHang'), n = ['bSet', 'bShare', 'bMic', 'bMem'].map((i) => r(i)); return { below: n.every((x) => h.top >= x.bottom), left: h.left < 20, chat: Math.abs(r('bChat').top - h.top) < 8, wide: document.documentElement.scrollWidth <= innerWidth }; });
      const small = []; for (const w of [360, 320]) { await a.setViewportSize({ width: w, height: 640 }); await a.waitForTimeout(300); small.push(await a.evaluate(() => { const v = [...document.querySelectorAll('.top .ib')].filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect()); return document.documentElement.scrollWidth <= innerWidth && v.every((r) => r.right <= innerWidth && r.left >= 0) && new Set(v.map((r) => Math.round(r.top / 24))).size <= 3; })); await shot(a, 'top' + w); } await a.setViewportSize({ width: 390, height: 780 }); await shot(a, 'call');
      await a.click('#bHang'); await a.waitForSelector('.fr.bar [data-f=again]', { timeout: 9000 }); await shot(a, 'again'); await a.click('[data-f=again]'); await a.waitForURL(/r=away2345abcd/, { timeout: 6000 }); const back = true;
      await a.evaluate(() => { const r = JSON.parse(localStorage.getItem('chill.last')); r.at -= 700000; localStorage.setItem('chill.last', JSON.stringify(r)); }); await a.goto(DEMO + '/?name=Kim'); await a.waitForSelector('#newRoom'); const old = !!(await a.$('[data-f=again]'));
      rec('P3 앱을 나간 친구는 멈춘 얼굴 대신 "다른 앱 보는 중"(소리는 이어짐), 작은 창은 앱을 나가도 계속 받음, 끊기는 다른 버튼과 떨어져 있고 실수로 끊어도 한 번에 돌아감(10분)', s1 === 'false,true,live' && s2 === 'true,false,live' && (pip === 'none' || pip === 'true,true,true,true,true') && lay.below && lay.left && lay.chat && lay.wide && small.every(Boolean) && back && !old && !errors.length, { s1, s2, pip, lay, small, old, errors }); await ctx.close();
    }),
  ]);
  await browser.close();
  for (const [n, ok, d] of out.sort((a, b) => a[0].localeCompare(b[0]))) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
