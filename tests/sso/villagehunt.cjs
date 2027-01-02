// Games Village 의 동물: 때려잡으면 가죽 → 공방에서 가죽갑바 → 갑바마다 능력(개구리 높이뛰기, 비둘기 날기 …), 아이템 바 위·캐릭터 위 체력바, 덤비는 악어와 쓰러지기, 남에게도 보이기.
const { base, setup, launch, ready, enter, stuck } = require('./village-kit.cjs')(8797);
const SHOT = process.env.SHOT, shot = (p, n) => (SHOT ? p.screenshot({ path: `${SHOT}/villagehunt-${n}.png` }) : null);
(async () => {
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  const b = await launch(), anon = { session: { value: { user: null, customToken: null } } }, cx = [320, 200], yes = (p, f, a, ms = 20000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
  const bag = (o) => localStorage.setItem('village.bag', JSON.stringify({ v: 2, coins: 0, goods: {}, bar: [null, null, null, null, null], on: 0, ...o }));
  { const c = await b.newContext({ viewport: { width: 640, height: 400 } }), { page: p, errors: e } = await setup(c, anon);
    await p.addInitScript(() => localStorage.getItem('village.bag') || localStorage.setItem('village.bag', JSON.stringify({ v: 2, coins: 0, axe: 1, goods: { froghide: 3, cowhide: 1 }, bar: ['axe', null, null, null, null], on: 0 })));
    await p.goto(base + '/village/'); await ready(p); await enter(p, '');
    // 이 동물 하나만 내 앞에 세워 둔다(나머지는 저 멀리)
    const put = (k, hp) => p.evaluate(([k, hp]) => { const B = village.beasts, a = B.list.find(a => a.k === k && !a.gone); for (const o of B.list) if (o !== a) { o.x = o.hx = o.tx = -40; o.z = o.hz = o.tz = 30; o.wait = 1e9; } Object.assign(village.P, { x: 3, z: 30, ry: Math.PI }); Object.assign(a, { x: 3, z: 28.9, hx: 3, hz: 28.9, tx: 3, tz: 28.9, wait: 1e9, rest: 1e9, scare: 0, mad: false }); if (hp) a.hp = hp; window.__a = a; }, [k, hp]);
    const bars = () => p.evaluate(() => { const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.top, r.bottom, r.left, r.right].map(Math.round); }; return { mine: document.querySelector('#hp b').textContent, over: document.querySelector('#tags > .hpo b').textContent, hp: box('#hp'), bar: box('#bar5'), head: box('#tags > .hpo'), shown: document.querySelector('#tags > .hpo').checkVisibility() }; });
    await p.waitForFunction(() => document.querySelector('#hp b').textContent === '100/100'); await p.waitForTimeout(300); const h0 = await bars();
    rec('H1 체력바: 아이템 바 바로 위와 캐릭터 머리 위에 있고, 옆에 숫자가 나옴', h0.mine === '100/100' && h0.over === '100' && h0.hp[1] <= h0.bar[0] && h0.bar[0] - h0.hp[1] < 16 && h0.shown && h0.head[3] > h0.head[2] && Math.abs((h0.head[2] + h0.head[3]) / 2 - 320) < 40 && h0.head[1] < h0.hp[0] && !e.length, { h0, e });

    // 돼지를 나무 도끼로 때려잡으면 가죽이 튀어나와 나에게 온다
    await put('pig'); await p.waitForFunction(() => document.getElementById('use').textContent === '돼지 때리기').catch(() => stuck(p, e, '돼지 때리기')); await p.mouse.move(...cx); await p.mouse.down(); const hurt = await yes(p, () => __a.hp < 45 && [...document.querySelectorAll('#tags .hpo')].length > 1); await shot(p, 'pig'); const got = await yes(p, () => village.own.goods.pighide === 1, null, 40000); await p.mouse.up(); const feed = await p.textContent('#got'), gone = await p.evaluate(() => __a.gone > 0);
    rec('H2 동물: 때리면 체력바가 줄고, 잡으면 그 동물 가죽이 나와 내 것이 됨', hurt && got && gone && /돼지 가죽/.test(feed) && !e.length, { hurt, got, gone, feed, e });

    // 공방: 개구리 가죽 셋 → 개구리 가죽갑바, 바로 입고 높이 뛴다
    const high = async () => { await p.waitForFunction(() => !village.P.air && !village.act); const y = await p.evaluate(() => { window.__y = 0; window.__y0 = village.P.y; clearInterval(window.__i); window.__i = setInterval(() => { __y = Math.max(__y, village.P.y - __y0); }, 8); return village.P.y; }); await p.keyboard.press('Space'); await p.waitForFunction(() => village.P.air); await p.waitForFunction(() => !village.P.air, null, { timeout: 30000 }); return p.evaluate(() => __y); };
    const low = await high(); await p.evaluate(() => { const c = village.crew[1]; Object.assign(village.P, { x: c.x + Math.sin(c.ry) * 1.9, z: c.z + Math.cos(c.ry) * 1.9, ry: c.ry + Math.PI }); }); await p.waitForFunction(() => document.getElementById('use').textContent === '말 걸기'); await p.mouse.click(...cx); await p.waitForSelector('#craft [data-sew]'); const top = await p.textContent('#craft li b'), ready2 = await p.locator('#craft [data-sew]:enabled').count(); await shot(p, 'craft');
    await p.click('#craft [data-sew=frog]'); const own = await p.evaluate(() => structuredClone(village.own)), said = await p.textContent('#craft .say'); await p.click('#craft [data-bench=tool]'); const tools = await p.locator('#craft li b').count(); await p.click('#craft [data-x]'); await p.evaluate(() => Object.assign(village.P, { x: 3, z: 30 })); const jump = await high();
    rec('H3 공방: 개구리 가죽 세 장으로 개구리 가죽갑바를 만들어 입으면 훨씬 높이 뜀', top === '개구리 가죽갑바' && ready2 === 1 && own.worn === 'frog' && own.armor.join() === 'frog' && own.goods.froghide === 0 && /네 배 높이/.test(said) && tools === 4 && low < 1.1 && jump > low * 3 && !e.length, { top, ready2, own, said, tools, low, jump, e });

    // E 창에서 벗고 입기, 저장
    await p.keyboard.press('KeyE'); await p.click('#inv [data-wear=frog]'); const offed = await p.evaluate(() => village.own.worn); await p.click('#inv [data-wear=frog]'); await shot(p, 'bag'); await p.keyboard.press('KeyE'); const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('village.bag')));
    rec('H4 내 아이템 창에서 갑바를 벗고 입을 수 있고 저장됨', offed === null && saved.worn === 'frog' && saved.armor.join() === 'frog' && !e.length, { offed, saved, e });

    // 비둘기 갑바: 점프를 누르고 있으면 계속 올라가고, 떼면 천천히 내려온다. 지붕과 산 위도 지나간다
    await p.evaluate(() => { village.own.armor = ['frog', 'pigeon', 'croc']; village.own.worn = 'pigeon'; village.store.after(); Object.assign(village.P, { x: 3, z: 30 }); }); await p.keyboard.down('Space'); const up = await yes(p, () => village.P.y > 12); await shot(p, 'fly'); await p.keyboard.up('Space'); const fall = await yes(p, () => village.P.vy < -2.5) && await p.evaluate(() => village.P.vy >= -3.5); await p.evaluate(() => Object.assign(village.P, { x: 3, z: -67, y: 34, vy: 0, air: true })); const peak = await yes(p, () => !village.P.air, null, 30000) && await p.evaluate(() => [village.P.x, village.P.y, village.P.z]);
    await p.evaluate(() => Object.assign(village.P, { x: -3, z: -58, y: 3, vy: 0, air: false })); await p.waitForTimeout(300); await p.keyboard.down('Space'); await p.waitForTimeout(3000); const cave = await p.evaluate(() => village.P.y); await p.keyboard.up('Space'); // 동굴 천장은 못 뚫는다
    rec('H5 비둘기 가죽갑바: 점프를 누르고 있으면 하늘을 날고, 떼면 천천히 내려오고, 산 위에 내려앉고, 동굴 천장에는 막힘', cave > 3.5 && cave < 9 && up && fall && peak && peak[1] > 4 && Math.hypot(peak[0] - 3, peak[2] + 67) < 1.5 && !e.length, { up, fall, peak, cave, e });

    // 악어는 덤빈다: 체력이 닳고, 다 닳으면 쓰러졌다가 광장에서 일어난다. 가만히 있으면 다시 찬다
    await p.evaluate(() => { village.own.worn = null; }); await put('croc'); await p.evaluate(() => { __a.rest = 0; __a.z = 27.4; }); const bit = await yes(p, () => village.life.hp < 100), red = await bars(); await shot(p, 'croc'); await p.evaluate(() => { __a.x = __a.hx = __a.tx = -40; __a.mad = false; village.life.hp = 60; village.life.calm = 9; }); const heal = await yes(p, () => village.life.hp > 63);
    await p.evaluate(() => village.wound(999, { x: 3, z: 20 })); const down = await yes(p, () => village.life.down > 0 && village.act?.k === 'lie'), zero = await p.textContent('#hp b'); const again = await yes(p, () => !village.life.down && village.life.hp === 100 && Math.hypot(village.P.x, village.P.z) < 9 && !village.act);
    rec('H6 악어가 물면 체력이 닳고, 쉬면 다시 차고, 다 닳으면 쓰러졌다가 광장에서 다시 일어남', bit && red.mine !== '100/100' && heal && down && zero === '0/100' && again && !e.length, { bit, red, heal, down, zero, again, e });
    // 튜토리얼 끝의 두 단계, 다 마친 사람에게는 다시 안 나옴
    await p.evaluate(() => localStorage.setItem('village.guide', JSON.stringify({ i: 10, n: 0 }))); await p.reload(); await ready(p); await enter(p, ''); await p.waitForTimeout(500); const quiet = await p.isHidden('#guide'); await p.evaluate(() => localStorage.setItem('village.guide', JSON.stringify({ i: 10, n: 0, v: 2 }))); await p.evaluate(() => { village.own.armor = []; village.own.worn = null; village.store.after(); }); await p.reload(); await ready(p); await enter(p, ''); const ask = await yes(p, () => /가죽을 모으세요/.test(document.querySelector('#guide b')?.textContent) && !!village.guide.spot);
    rec('H7 튜토리얼: 가죽 모으기·갑바 만들기가 이어지고, 예전에 다 마친 사람에게는 다시 안 나옴', quiet && ask && !e.length, { quiet, ask, e }); await c.close(); }
  { // 휴대폰: 체력바가 버튼들과 겹치지 않고, 점프 버튼을 누르고 있으면 난다
    const c = await b.newContext({ viewport: { width: 360, height: 700 }, hasTouch: true, isMobile: true }), { page: p, errors: e } = await setup(c, anon); await p.addInitScript(bag, { armor: ['pigeon'], worn: 'pigeon', axe: 1, bar: ['axe', null, null, null, null] }); await p.goto(base + '/village/'); await ready(p); await p.tap('#lbGo'); await p.waitForFunction(() => village.mode === 'play' && document.querySelector('#hp b').textContent); await p.waitForTimeout(900);
    const hits = await p.evaluate(() => { const A = document.getElementById('hp').getBoundingClientRect(); document.getElementById('use').hidden = false; return ['#bar5', '#jump', '#sit', '#use', '#map', '#guide', '#side', '#bar'].filter(s => { const x = document.querySelector(s), B = x?.getBoundingClientRect(); return x && B.width && A.left < B.right && B.left < A.right && A.top < B.bottom && B.top < A.bottom; }); }); await shot(p, 'phone');
    const q = await p.locator('#jump').boundingBox(), cdp = await c.newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q.x + q.width / 2, y: q.y + q.height / 2 }] }); const fly = await yes(p, () => village.P.y > 8); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); const land = await yes(p, () => !village.P.air, null, 40000);
    rec('H8 휴대폰: 체력바가 다른 버튼과 겹치지 않고, 점프 버튼을 누르고 있으면 남', !hits.length && fly && land && !e.length, { hits, fly, land, e }); await c.close(); }
  { // 두 사람: 입은 갑바와 남은 체력이 서로 보인다
    const c = await b.newContext({ viewport: { width: 480, height: 320 } });
    const host = 'http://127.0.0.1:8797', A = await c.newPage(), B = await c.newPage(), errs = []; for (const q of [A, B]) q.on('pageerror', x => errs.push(x.message));
    await A.goto(host + '/village/'); await ready(A); await enter(A, 'A'); await B.goto(host + '/village/'); await ready(B); await enter(B, 'B');
    await A.bringToFront(); await A.evaluate(() => { village.own.armor = ['cow']; village.own.worn = 'cow'; village.life.hp = 72; village.life.calm = -1e9; }); await B.bringToFront(); const seen = await yes(B, () => [...village.net.remote.values()].some(r => r.ar === 1 && r.hp === 72) && [...document.querySelectorAll('#tags .hpo b')].some(x => x.textContent === '72'), null, 30000); await shot(B, 'two');
    rec('H9 남이 입은 가죽갑바와 남은 체력이 보임', seen && !errs.length, { seen, errs, r: await B.evaluate(() => [...(village.net?.remote.values() ?? [])].map(r => [r.ar, r.hp, r.via])) }); await c.close(); }
  await b.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
