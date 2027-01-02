// Games Village(/village/) 브라우저 테스트: 로비·산책·시점·이모트 + EP World 식 접속·채팅·목소리 + 상점·광산. 3D 라 games.cjs 와 따로 돈다.
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://whygames.eunupark.com:8795';
const FAKE = require('./fire-fake.cjs');
async function setup(ctx, { session, authDown }) {
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['whygames.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort(); // 정적 파일은 뜨고 API 만 실패하는 장애
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: 'https://x/p.png' }, customToken: 'CT' };
(async () => {
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  // Village: 로우폴리 로비 → 섬 산책(상점·광산·생산은 잠시 뺌). 3D 라서 소프트웨어 WebGL 로 따로 연다
  { const b3 = await chromium.launch({ args: ['--host-resolver-rules=MAP whygames.eunupark.com 127.0.0.1', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
    const ready = p => p.waitForFunction(() => window.village && !document.body.classList.contains('boot'), null, { timeout: 60000 });
    const ctx = await b3.newContext({ viewport: { width: 900, height: 600 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.addInitScript(() => { if (!localStorage.getItem('red-border-village-v1')) localStorage.setItem('red-border-village-v1', 'OLD'); });
    await page.goto(base + '/village/'); await ready(page);
    const btns = await page.locator('#lobby .lb-btn').allInnerTexts();
    await page.click('#lbLook'); const parts = []; for (const t of await page.$$eval('#lkTabs button', (b) => b.map((x) => x.dataset.t))) { await page.click(`[data-t=${t}]`); parts.push(await page.$$eval('#lkPane h2', (h) => h.map((x) => x.textContent).join()) + ':' + await page.locator('#lkPane input[type=range]').count()); }
    const slide = (k, v) => page.$eval(`[data-k=${k}]`, (i, v) => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, v), face = () => page.evaluate(() => village.look.face);
    await page.click('[data-t=jaw]'); await page.click('[data-k=skin4]'); await page.click('[data-t=eye]'); await page.click('[data-k=eye1]'); await page.click('[data-k=ec1]'); await slide('es', 9); await slide('ey', 2); await page.click('#lkUndo'); const f1 = await face();
    await page.click('[data-t=lip]'); await slide('mw', 10); await page.click('#lkReset'); const f2 = await face(); await page.click('#lkAny'); const f3 = await face(); await page.click('#lkUndo'); await page.click('[data-t=hair]'); await page.click('[data-k=hc4]'); await page.click('[data-k=hair19]'); const f4 = await face(), kept = await page.evaluate(() => JSON.parse(localStorage.getItem('village.look'))); await page.keyboard.press('Escape');
    await page.fill('#lbName', '은우'); await page.keyboard.press('Enter'); await page.waitForFunction(() => window.village.mode === 'play');
    const at = () => page.evaluate(() => ({ x: village.P.x, z: village.P.z, hair: village.look.hair, skin: village.look.skin, eye: village.look.eye, old: localStorage.getItem('red-border-village-v1'), tag: document.getElementById('tag').textContent }));
    const a = await at(); await page.keyboard.down('KeyS'); await page.waitForFunction(z => village.P.z > z + 1, a.z, { timeout: 20000 }).catch(() => {}); await page.keyboard.up('KeyS'); const c = await at();
    rec('V1 Village 로비: 캐릭터 수정·입장만 있고, 머리·머리색·피부색·눈동자색과 얼굴(종류 5·막대 22, 되돌리기·처음으로·아무 얼굴)을 바꾸고 옷은 없음, 정해서 들어가면 걸어 다님(옛 저장은 그대로)', btns.join() === '캐릭터 수정,입장' && c.z > a.z + 1 && parts.join('|') === '머리색,머리 모양:0|턱 모양,세부 조절,피부색:4|눈 모양,세부 조절,눈동자색:6|눈썹 모양,세부 조절:4|코 모양,세부 조절:4|입술 모양,세부 조절:4' && f1.ec === 1 && f1.es === 9 && f1.ey === 5 && f2.mw === 5 && f2.es === 9 && JSON.stringify(f3) !== JSON.stringify(f2) && JSON.stringify(f4) === JSON.stringify(f2) && kept.hc === 4 && kept.face.es === 9 && c.hair === 19 && c.skin === 4 && c.eye === 1 && c.tag === '은우' && c.old === 'OLD' && !errors.length, { btns, parts, f1, f2, f4, kept, a, c, errors });
    await page.evaluate(() => { Object.assign(village.P, { x: 2, z: 54 }); village.view.yaw = 0; }); await page.keyboard.down('KeyS'); const fell = await page.waitForFunction(() => village.P.y < -10, null, { timeout: 30000 }).then(() => true, () => false); await page.keyboard.up('KeyS');
    await page.waitForFunction(() => village.P.y > 0, null, { timeout: 30000 }).catch(() => {}); const sq = await at(); await page.click('#bSet'); await page.click('#settings [data-b=lobby]'); const back = await page.evaluate(() => village.mode); await page.reload(); await ready(page);
    rec('V2 Village: 섬 끝은 낭떠러지라 떨어지면 광장으로 돌아오고, 로비 버튼으로 돌아오고, 이름·머리가 남아 있음', fell && Math.hypot(sq.x, sq.z) < 10 && back === 'lobby' && await page.inputValue('#lbName') === '은우' && await page.evaluate(() => village.look.hair) === 19, { fell, sq, back });
    await ctx.close();
    const m = await b3.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); const t = await setup(m, { session: { value: U } });
    await t.page.goto(base + '/village/'); await ready(t.page); await t.page.tap('#lbGo'); await t.page.waitForFunction(() => window.village.mode === 'play');
    const z0 = await t.page.evaluate(() => village.P.z), cdp = await m.newCDPSession(t.page), touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 90, y }] });
    await touch('touchStart', 600); await touch('touchMove', 650); await t.page.waitForFunction(z => village.P.z > z + 1, z0, { timeout: 20000 }).catch(() => {}); const z1 = await t.page.evaluate(() => village.P.z); await touch('touchEnd');
    rec('V3 Village 휴대폰: 왼쪽을 끌면 조이스틱으로 걷고 떼면 사라짐, 점프 버튼', z1 > z0 + 1 && await t.page.locator('#jump').isVisible() && !(await t.page.locator('#stick').isVisible()) && !t.errors.length, { z0, z1, e: t.errors });
    await m.close();
    // EP World 에서 옮겨 온 것: 접속·채팅·마이크·시점·앉기·이모트·신고와 차단
    const small = { viewport: { width: 640, height: 400 }, permissions: ['microphone'] }, enter = async (p, n) => { await p.fill('#lbName', n); await p.click('#lbGo'); await p.waitForFunction(() => village.mode === 'play'); };
    { const c = await b3.newContext({ viewport: small.viewport }); await c.grantPermissions(['microphone'], { origin: 'http://127.0.0.1:8795' }).catch(() => {});
      const { page: p, errors: e } = await setup(c, { session: { value: U } });
      await p.addInitScript(() => { window.__seed = { 'village_players/u2': { sess: 's2', name: '친구', handle: 'f', photo: '', x: 2, z: 3, ry: 0, look: '134215', ts: Date.now() } }; });
      await p.goto(base + '/village/'); await ready(p); await p.waitForSelector('#me .w-avatar', { timeout: 15000 }); await enter(p, '은우'); await p.waitForFunction(() => village.net && village.people.all.size === 1, null, { timeout: 20000 });
      await p.keyboard.press('Enter'); await p.keyboard.type('hello <b>'); await p.keyboard.press('Enter'); await p.waitForSelector('#chat .msg'); await p.waitForFunction(() => /친구/.test(document.getElementById('people').textContent));
      const r1 = await p.evaluate(() => { const d = window.__fdb.docs, k = Object.keys(d), me = d['village_players/u1']; return { me: me && [me.name, me.look], chat: k.filter(x => /^village_chat\//.test(x)).map(x => d[x].text), log: k.filter(x => /^village_chat_log\//.test(x)).length, visit: k.filter(x => /^village_visits\//.test(x)).length, line: document.querySelector('#chat .tx').textContent, people: document.getElementById('people').innerText, other: village.people.all.get('u2').look }; });
      rec('V4 Village 접속: 로그인하면 마을에 있는 사람이 보이고, 채팅이 가고, 방문·채팅 기록이 남음', r1.me?.[0] === '은우' && /^\d{6}$/.test(r1.me[1]) && r1.chat.join() === 'hello <b>' && r1.log === 1 && r1.visit === 1 && /은우: hello <b>/.test(r1.line) && /Online 2/.test(r1.people) && r1.other === '134215/' && !e.length, { r1, e });
      const eyes = []; for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); eyes.push(await p.evaluate(() => village.eye)); }
      await p.keyboard.press('Shift'); const g = await p.evaluate(() => village.act.k); await p.keyboard.press('Shift'); const l = await p.evaluate(() => village.act.k); await p.keyboard.press('Space'); const up = await p.evaluate(() => village.act);
      await p.keyboard.press('KeyT'); await p.keyboard.press('Digit3'); const dance = await p.evaluate(() => [village.act.k, document.getElementById('wheel').hidden]);
      await p.evaluate(() => { const a = 0.39, k = 7.2; Object.assign(village.P, { x: Math.sin(a) * k, z: Math.cos(a) * k }); }); await p.keyboard.press('Space'); await p.waitForFunction(() => !village.P.air, null, { timeout: 8000 }); await p.keyboard.press('Shift'); const seat = await p.evaluate(() => village.act?.k);
      const bar = await p.evaluate(() => { const v = [...document.querySelectorAll('#barR > *')].filter(x => x.offsetWidth).map(x => x.id || x.className), f = v.findIndex(x => /w-fs/.test(x)); return (f < 0 || f === v.length - 2) && [...document.querySelectorAll('#barR [data-key]')].filter(x => x.offsetWidth).every(x => getComputedStyle(x, '::before').content.length > 2); });
      rec('V5 Village: Tab 은 앞 → 1인칭 → 뒤, Shift 는 벤치·땅에 앉기 → 눕기, T 댄스, 전체화면은 프로필 바로 왼쪽', eyes.join() === '1,2,0' && g === 'ground' && l === 'lie' && up === null && dance.join() === 'robot,true' && seat === 'sit' && bar, { eyes, g, l, up, dance, seat, bar });
      await p.click('#people .ph'); await p.click('#people [data-u=u2]'); await p.waitForSelector('.w-report form'); const dlg = await p.locator('.w-report form').innerText(); await p.keyboard.press('Escape'); await p.evaluate(() => village.safety.set('u2', true, '친구')); await p.waitForFunction(() => village.people.all.size === 0, null, { timeout: 8000 });
      await p.click('#bSet'); await p.click('#settings [data-b=lobby]'); const left = await p.evaluate(() => !village.net && !window.__fdb.docs['village_players/u1']);
      rec('V6 Village: 목록에서 신고·차단, 차단하면 사라지고, 로비로 나가면 접속 표시도 지워짐', /신고/.test(dlg) && left && !e.length, { dlg, left, e }); await c.close(); }
    { const c = await b3.newContext({ viewport: small.viewport }); const { page: p, errors: e } = await setup(c, { session: { value: { user: null, customToken: null } } });
      await p.goto(base + '/village/'); await ready(p); await p.waitForSelector('#bIn:visible', { timeout: 15000 }); const scan = await p.$('#lkScan');
      await enter(p, ''); const solo = await p.evaluate(() => ({ net: !!village.net, mic: getComputedStyle(document.getElementById('bMic')).display, w: (window.__fb?.writes ?? []).length }));
      rec('V7 Village: 로그인 안 해도 혼자 걷고(로그인 버튼, 저장 없음), 얼굴 스캔은 없음', !solo.net && solo.mic === 'none' && solo.w === 0 && !scan && !e.length, { solo, e });
      // PC: 마을을 눌러 마우스가 잠긴 채로 클릭해 상점을 열고, 나무 곡괭이·도끼를 사서 캐고 벤다(잠긴 채 클릭이 먹통이던 사고)
      const own = () => p.evaluate(() => structuredClone(village.own)), to = (x, z) => p.evaluate(([x, z]) => Object.assign(village.P, { x, z, ry: Math.PI }), [x, z]), label = t => p.waitForFunction(t => !document.getElementById('use').hidden && document.getElementById('use').textContent === t, t, { timeout: 20000 }), isLocked = () => p.evaluate(() => !!document.pointerLockElement), cx = [small.viewport.width / 2, small.viewport.height / 2];
      const vein = (await p.evaluate(() => village.mine.veins.map(v => [v.kind, v.x, v.z, v.r]))).find(v => v[0] === 'stone' && v[2] > -45), atVein = async () => { await to(vein[1], vein[2] + vein[3] + 0.9); await label('돌 캐기'); };
      await p.mouse.click(...cx); await p.waitForFunction(() => document.pointerLockElement); await atVein(); await p.mouse.click(...cx); await p.waitForFunction(() => /곡괭이가 없어요/.test(document.body.textContent)); const none = (await own()).goods.stone === 0;
      await to(-9.4, -7.6); await label('상점 열기'); const lk = await isLocked(); await p.mouse.click(...cx); await p.waitForSelector('#store:not([hidden]) [data-buy]'); const goods = await p.locator('#store li b').allTextContents(); await p.click('[data-buy=pick]'); await p.click('[data-buy=axe]'); const got = await own(); await p.click('#store [data-x]'); await p.waitForSelector('#store', { state: 'hidden' });
      const dig = async (k, n) => { await p.mouse.move(...cx); await p.mouse.down(); await p.waitForFunction(([k, n]) => village.own.goods[k] === n, [k, n], { timeout: 30000 }); await p.mouse.up(); };
      await atVein(); await dig('stone', 2); const feed = await p.textContent('#got'), gone = await p.evaluate(() => village.mine.veins.some(v => v.back > 0 && !v.m.visible));
      const tree = await p.evaluate(() => { const t = village.woods.trees.find(t => t.z > 10 && t.z < 30 && Math.abs(t.x) < 30); return [t.x, t.z, t.r]; }); await to(tree[0], tree[1] + tree[2] + 0.7); await label('나무 베기'); await dig('wood', 3);
      rec('V9 Village 상점: PC 에서 마우스가 잠긴 채 클릭해도 열리고, 나무 곡괭이·도끼를 사서 돌을 캐고 나무를 벰', none && lk && goods.join() === '나무 곡괭이,나무 도끼' && got.pick === 1 && got.axe === 1 && got.coins === 0 && gone && feed === '돌+22' && !e.length, { none, lk, goods, got, gone, feed, e });
      // E = 내 아이템: 끝없이 쌓이고 1.3K 처럼 줄여 보임, 팔기, 저장
      await p.evaluate(() => { village.own.goods.stone = 1300; village.store.after(); }); await p.keyboard.press('KeyE'); await p.waitForSelector('#inv:not([hidden])'); const slots = (await p.locator('#inv .slots li').allTextContents()).filter(Boolean); await p.keyboard.press('KeyE'); const shut = await p.isHidden('#inv');
      await to(-9.4, -7.6); await label('상점 열기'); await p.click('#use', { force: true }).catch(() => {}); if (await p.isHidden('#store')) await p.mouse.click(...cx); await p.click('[data-sell=all]'); const end = await own(), kept = await p.evaluate(() => JSON.parse(localStorage.getItem('village.bag')));
      rec('V11 Village 내 아이템(E): 가진 것이 모두 나오고(1.3K), 팔면 코인이 늘고 저장됨', slots.join() === '나무 곡괭이,나무 도끼,나무3,돌1.3K' && shut && end.coins === 1300 * 4 + 9 && end.goods.stone === 0 && kept.coins === end.coins && !e.length, { slots, shut, end, kept, e }); await c.close(); }
    { const c = await b3.newContext({ viewport: small.viewport }); const { page: p, errors: e } = await setup(c, { session: { value: { user: null, customToken: null } } });
      await p.goto(base + '/village/'); await ready(p); await enter(p, ''); const g = () => p.evaluate(() => ({ w: village.renderer.domElement.width, sun: village.sun.castShadow, n: village.shade.redrawn, gl: village.renderer.getContext().getError() })), wait = ms => p.waitForTimeout(ms);
      await wait(1500); const a = await g(); await wait(1200); const b = await g(); await p.keyboard.press('KeyI'); const pre = await p.inputValue('#settings [data-p]'); await p.selectOption('#settings [data-p]', 'calm'); await wait(600); const calm = await g();
      await p.selectOption('#settings [data-p]', 'best'); await wait(600); const best = await g(); await p.selectOption('#settings [data-k=res]', '0.75'); const mixed = [await p.inputValue('#settings [data-p]'), (await g()).w]; await p.reload(); await ready(p); const kept = (await g()).w;
      rec('V10 Village 그래픽 설정: 기본은 보통, 서 있으면 마을 그림자를 다시 안 그림, 가볍게·최고·하나씩 바꾸기가 바로 먹고 남아 있음', pre === 'mid' && a.n === b.n && a.w === 640 && calm.w === 320 && !calm.sun && best.w === 640 && best.sun && mixed.join() === ',480' && kept === 480 && !best.gl && !e.length, { pre, a, b, calm, best, mixed, kept, e }); await c.close(); }
    { // 두 사람이 P2P 로: 곡괭이질과 목소리가 상대에게 간다(*.eunupark.com 밖 데모, BroadcastChannel)
      const c = await b3.newContext({ viewport: small.viewport }), url = 'http://127.0.0.1:8795/village/', e = [];
      const open = async (n) => { const p = await c.newPage(); p.on('pageerror', x => e.push(x.message)); await p.goto(url + '?name=' + n); await ready(p); await enter(p, n); return p; };
      const a = await open('A'), b = await open('B'), ok = (p, f) => p.waitForFunction(f, null, { timeout: 40000 }).then(() => true, () => false);
      await b.waitForTimeout(300); const p2p = await ok(b, () => [...village.net.remote.values()].some(r => r.via === 'p2p')); await a.evaluate(() => { village.look.face = { ...village.look.face, jc: 2, es: 10 }; }); const mine = await ok(b, () => [...village.net.remote.values()].some(r => /^200005555a5{17}$/.test(r.fc))); const dig = (await a.evaluate(() => { village.own.pick = 1; clearInterval(window.__d); window.__d = setInterval(() => village.doAct('mine1'), 300); }), await ok(b, () => [...village.people.all.values()].some(o => o.held > 0)));
      await a.bringToFront(); await a.keyboard.press('KeyM'); const mic = await ok(a, () => village.net.micOn); await b.bringToFront(); const heard = await ok(b, () => [...village.net.remote.values()].some(r => r.heard > 0.05));
      rec('V8 Village 두 사람: P2P 로 이어져 바꾼 얼굴과 곡괭이질이 상대에게 보이고 목소리가 들림', p2p && mine && dig && mic && heard && !e.length, { p2p, mine, dig, mic, heard, e }); await c.close(); }
    await b3.close(); }
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
