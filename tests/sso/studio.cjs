// EP Studio 홈: SSO + 도구들(design·video·music·imageedit·house _users/{uid}/projects)의 최근 프로젝트 모음, House 도구의 SSO 저장
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const origin = 'http://studio.eunupark.com:8773', base = origin;
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[],writes:[],reads:[]}).cfg=c;return{c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const saved=(()=>{try{return JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch{return null}})();
    const auth={currentUser:saved, authStateReady: async()=>{}};
    const persist=()=>{try{if(auth.currentUser)auth.currentUser.getIdToken=async()=>'T';auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch{}};
    export const getAuth=()=>auth;
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser={uid:'u1',displayName:null,email:null,photoURL:null};persist();return{}};
    export const signOut=async()=>{st().calls.push('signOut');auth.currentUser=null;persist()};`,
  'firebase-firestore.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const DOCS={
      'design_users/u1/projects':[{id:'d1',data:{name:'Poster',w:1920,h:1080,updated:300,data:'[]'}}],
      'video_users/u1/projects':[{id:'v1',data:{name:'Vlog',w:1920,h:1080,duration:83,updated:400,data:'{"clips":[],"thumb":"data:image/jpeg;base64,AAAA","thumbAt":400}'}}],
      'music_users/u1/projects':[{id:'m1',data:{name:'Beat',bpm:120,duration:62,updated:100,data:'{}'}}],
      'imageedit_users/u1/projects':[{id:'p1',data:{name:'Sunset',w:30,h:20,thumb:'data:image/jpeg;base64,AAAA',updated:200,data:'{}'}}],
      'house_users/u1/projects':[{id:'h1',data:{name:'Flat',thumb:'data:image/jpeg;base64,AAAA',updated:250,data:'{"walls":[],"rooms":[],"opens":[],"items":[]}'}}],
    };
    export const getFirestore=()=>({});
    export const collection=(d,...p)=>({path:p.join('/')});
    export const orderBy=(f,dir)=>({orderBy:f+' '+dir});
    export const limit=(n)=>({limit:n});
    export const query=(c,...m)=>({path:c.path,mods:m});
    export const getDocs=async(q)=>{st().reads.push('query:'+q.path+'|'+(q.mods||[]).map(m=>m.orderBy||('limit '+m.limit)).join(','));const ds=(DOCS[q.path]||[]).map(x=>({id:x.id,data:()=>x.data}));return{docs:ds,forEach:f=>ds.forEach(f)}};
    export const doc=(c,id)=>({path:c.path+'/'+id});
    export const setDoc=async(r,d)=>{st().writes.push('set:'+r.path)};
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
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'studio');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const cards = await page.$$eval('#recent a.sh-old', as => as.map(a => [a.dataset.tool, a.getAttribute('href'), a.querySelector('.sh-badge')?.getAttribute('src')]));
    const want = ['video_users', 'design_users', 'imageedit_users', 'music_users', 'house_users'].every(c => fb.reads.includes('query:' + c + '/u1/projects|updated desc,limit 100'));
    rec('S1 세션 있음 → 커스텀 토큰 로그인, 도구들의 프로젝트를 최근 순으로 모아 보여 줌(왼쪽 위 도구 로고, 링크는 그 도구의 프로젝트)',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && want && !fb.writes.length
      && JSON.stringify(cards) === JSON.stringify([['video', 'video/#/p/v1', 'video/favicon.svg'], ['design', 'design/#d-d1', 'design/favicon.svg'], ['house', 'house/#/p/h1', 'house/favicon.svg'], ['photo', 'photo/#/p/p1', 'photo/favicon.svg'], ['music', 'music/#/p/m1', 'music/favicon.svg']]) && !errors.length,
      { calls: fb.calls, reads: fb.reads, writes: fb.writes, cards, ini, errors });
    const vid = await page.$eval('#recent a[data-tool=video]', a => [a.querySelector('.sh-th img')?.getAttribute('src'), a.querySelector('.sh-len')?.textContent]);
    rec('S1b Video 카드: data 안의 첫 화면 썸네일, 오른쪽 아래 길이', JSON.stringify(vid) === '["data:image/jpeg;base64,AAAA","1:23"]', { vid });
    await signOut(page); await page.waitForTimeout(1500);
    rec('S2 로그아웃 → 로그인 화면', await gateShown(page), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    rec('S3 세션 없음 → 로그인 화면(게이트)', await gateShown(page) && !errors.length, { errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await ctx.addInitScript(() => { localStorage.setItem('epmusic-projects', JSON.stringify([{ id: 'lm', name: 'Local beat', bpm: 90, duration: 5, updated: 5 }])); });
    await page.goto('http://127.0.0.1:8773/'); await page.waitForTimeout(2000);
    const cards = await page.$$eval('#recent a.sh-old', as => as.map(a => a.getAttribute('href')));
    rec('S4 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐, 이 브라우저에 저장된 프로젝트를 보여 줌', reqs.length === 0 && !(await gateShown(page)) && JSON.stringify(cards) === '["music/#/p/lm"]' && !errors.length, { reqs, cards, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/house/'); await page.waitForTimeout(3000);
    const old = await page.$$eval('#recRow [data-open]', bs => bs.map(b => b.dataset.open));
    const ok1 = !(await gateShown(page)) && (await avatarInitial(page)) === '박' && JSON.stringify(old) === '["h1"]';
    await page.click('[data-new="room"]'); await page.waitForTimeout(3500);
    const fb = await page.evaluate(() => window.__fb); const editor = await page.isVisible('#editor');
    const sets = fb.writes.filter(w => /^set:house_users\/u1\/projects\/[\w-]+$/.test(w));
    rec('S5 House: 세션 있음 → house_users/u1/projects 를 읽어 Old 에 보여 주고, 새 도면을 만들면 내 컬렉션에 저장(썸네일 포함 한 번 더)',
      ok1 && fb.reads.includes('query:house_users/u1/projects|') && editor && sets.length >= 2 && !errors.length, { old, reads: fb.reads, writes: fb.writes, editor, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 900, height: 520 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/house/'); await page.waitForTimeout(2500); await page.click('[data-new="apt"]'); await page.waitForTimeout(800);
    const hid2d = !(await page.isVisible('#bEyes')) && !(await page.isVisible('#bWall')); await page.click('#bMode');
    const st = () => page.evaluate(() => { const c = window.__house.v3.cam; return { x: c.position.x, y: c.position.y, z: c.position.z, fov: c.fov, t: document.querySelector('#bEyes').textContent, tall: !document.querySelector('#tall').hidden, v: document.querySelector('#tallV').textContent }; });
    await page.waitForFunction(() => window.__house.v3); await page.waitForTimeout(800); const sky = await st();
    await page.click('#bEyes'); await page.waitForFunction(() => window.__house.v3.cam.fov === 70); await page.waitForTimeout(300); const eyes = await st();
    // 오른쪽 버튼을 누른 채 끌면 고개가 돌고(100px = 0.4rad), 그냥 움직이면 안 돈다
    const yaw = () => page.evaluate(() => window.__house.v3.cam.rotation.y); const y0 = await yaw(); await page.mouse.move(400, 250); await page.mouse.move(500, 250); await page.waitForTimeout(200); const y1 = await yaw();
    await page.mouse.down({ button: 'right' }); await page.mouse.move(600, 250, { steps: 4 }); await page.mouse.up({ button: 'right' }); await page.waitForTimeout(300); const y2 = await yaw(), look = Math.abs(y1 - y0) < 0.01 && Math.abs(y1 - y2 - 0.4) < 0.02 && !(await page.evaluate(() => document.pointerLockElement));
    await page.evaluate(() => { const e = document.querySelector('#tallIn'); e.value = 100; e.dispatchEvent(new Event('input')); }); await page.waitForFunction(() => Math.abs(window.__house.v3.cam.position.y - 0.89) < 0.01); const low = await st();
    // 거실에서 동쪽으로: 벽(x 6m)에는 막히고, 문(z 3.3m)은 지나간다
    const go = async (z) => { await page.evaluate((q) => window.__house.v3.put(5.4, q, -Math.PI / 2), z); await page.keyboard.down('w'); await page.waitForFunction(() => window.__house.v3.cam.position.x > 6.5, null, { timeout: 7000 }).catch(() => {}); await page.keyboard.up('w'); return (await st()).x; };
    const wall = await go(2), door = await go(3.3);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__house.v3.cam.fov === 45); await page.waitForTimeout(200); const back = await st();
    rec('S6 House 3D: Sky → Eyes 는 방 안 1인칭(키 170 = 눈높이 1.59m, 막대로 바뀜), 벽에 막히고 문은 지나가며, Esc 로 원래 Sky 자리',
      hid2d && look && sky.t === 'Sky' && !sky.tall && eyes.t === 'Eyes' && eyes.tall && eyes.v === '170' && Math.abs(eyes.y - 1.59) < 0.01 && low.v === '100' && wall > 5.6 && wall < 5.76 && door > 6.5 && back.t === 'Sky' && !back.tall && Math.abs(back.y - sky.y) < 0.05 && !errors.length, { hid2d, look, sky, eyes, low, wall, door, back, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    // AI 도면: 그림(벽 24/12cm, 1cm = 1px)을 만들어 올리고, 서버는 벽이 8px 까지 어긋난 답을 주는 것으로 흉내 낸다
    const W = [[0, 0, 900, 0, 24], [900, 0, 900, 600, 24], [900, 600, 0, 600, 24], [0, 600, 0, 0, 24], [500, 0, 500, 600, 12]], j = [6, -7, 5, 8, -6], q = (v) => v + 60, calls = [];
    const reading = { image_kind: 'floor_plan', dimensions: [{ text: '9,000', cm: 900, x1: q(0), y1: 20, x2: q(900), y2: 20 }, { text: '6,000', cm: 600, x1: 20, y1: q(0), x2: 20, y2: q(600) }], cm_per_pixel: 1.3, scale_basis: '', ceiling_cm: 250, note: '',
      walls: W.map((w, i) => { const v = w[0] === w[2]; return { id: i + 1, x1: q(w[0]) + (v ? j[i] : 3), y1: q(w[1]) + (v ? 3 : j[i]), x2: q(w[2]) + (v ? j[i] : -3), y2: q(w[3]) + (v ? -3 : j[i]), thickness_px: w[4] + 2, exterior: w[4] > 20 }; }).concat({ id: 6, x1: q(560), y1: q(182), x2: q(820), y2: q(182), thickness_px: 12, exterior: false }), // 6번은 글자 줄을 벽으로 잘못 읽은 것
      doors: [{ wall: 5, x1: q(504), y1: q(303), x2: q(496), y2: q(385), type: 'door_glass', hinge: 'start', swing_x: q(560), swing_y: q(340) }], windows: [{ wall: 3, x1: q(203), y1: q(4), x2: q(377), y2: q(4), type: 'window_grid' }],
      rooms: [{ name: 'Living Room', x: q(200), y: q(300), floor: 'herring', wall_finish: 'linen', wall_color: '#eee6d8' }, { name: '<b>Bed', x: q(700), y: q(300), floor: 'oak', wall_finish: 'leaves', wall_color: 'red;}' }],
      furniture: [{ type: 'sofa', x: q(250), y: q(536), w_px: 210, d_px: 92, facing: 180, color: '#8899aa' }, { type: 'nope', x: 1, y: 1, w_px: 1, d_px: 1, facing: 0, color: '' }] };
    await page.route('**/api/floorplan', (r) => { const b = r.request().postDataJSON(); calls.push([b.mode, b.furnish, r.request().headers().authorization, !!b.overlay, b.width, b.height, (b.issues || []).join('|')]); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(reading) }); });
    await page.goto(base + '/house/'); await page.waitForTimeout(2500);
    const lists = require('../../apps/studio/api/floorplan.js').LISTS, unknown = await page.evaluate(async (L) => { const C = await import('/house/js/catalog.js'); return [...L.FURNITURE.filter((k) => !C.ITEMS[k]), ...L.DOORS.filter((k) => C.OPENINGS[k]?.kind !== 'door'), ...L.WINDOWS.filter((k) => C.OPENINGS[k]?.kind !== 'window'), ...L.FLOORS.filter((k) => !C.FLOORS[k]), ...L.WALLS.filter((k) => !C.WALLS[k])]; }, lists);
    await page.click('[data-new="room"]'); await page.waitForTimeout(600);
    const png = await page.evaluate((W) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1400; c.height = 1050; x.fillStyle = '#fff'; x.fillRect(0, 0, 1400, 1050); x.fillStyle = '#111'; for (const [a, b, d, e, t] of W) x.fillRect(60 + Math.min(a, d) - t / 2, 60 + Math.min(b, e) - t / 2, Math.abs(d - a) + t, Math.abs(e - b) + t); x.fillStyle = '#fff'; x.fillRect(260, 46, 180, 28); x.fillRect(552, 360, 16, 85); x.fillStyle = '#111'; x.font = '700 40px Arial'; x.fillText('BEDROOM 2', 640, 256); return c.toDataURL().split(',')[1]; }, W);
    await page.evaluate(() => document.querySelector('#dlgAI').showModal());
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#aiPick')]); await fc.setFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.waitForFunction(() => !document.querySelector('#aiGo').disabled); await page.click('#aiGo'); await page.waitForFunction(() => !document.querySelector('#dlgAI').open, null, { timeout: 15000 }).catch(() => {});
    const r = await page.evaluate(() => { const p = window.__house.app.plan, near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); const pts = p.walls.flatMap((w) => [w.a, w.b]); return { walls: p.walls.length, off: Math.max(...[[0, 0], [900, 0], [900, 600], [0, 600], [500, 0], [500, 600]].map((c) => Math.min(...pts.map((e) => near(e, c))))), h: p.def.h, rooms: p.rooms.map((m) => [m.name, m.floor]).sort(), opens: p.opens.map((o) => [o.type, o.w]).sort(), items: p.items.map((i) => [i.type, i.r, Math.round(i.y + i.d / 2)]), fin: [...new Set(p.walls.flatMap((w) => [w.sl, w.sr]).filter(Boolean).map((f) => f.f + f.c))].sort() }; });
    rec('S7 House AI: 읽기 → 겹쳐 보고 고치기 두 번 부르고, 어긋난 벽을 그림에 맞춰 1cm 안으로, 문·창·가구·벽지까지 만들고 모르는 값은 버림',
      !unknown.length && JSON.stringify(calls.map((c) => c.slice(0, 4))) === '[["read",true,"Bearer T",false],["check",true,"Bearer T",true]]' && /Wall 6: only/.test(calls[1][6]) && r.walls === 7 && r.off <= 1.5 && r.h === 250 && JSON.stringify(r.rooms) === '[["Living Room","herring"],["bBed","oak"]]' && r.opens.length === 2 && r.opens[0][0] === 'door_glass' && Math.abs(r.opens[0][1] - 85) <= 3 && r.opens[1][0] === 'window_grid' && Math.abs(r.opens[1][1] - 180) <= 3 && JSON.stringify(r.items) === '[["sofa",180,588]]' && JSON.stringify(r.fin) === '["leaves#ffffff","linen#eee6d8"]' && !errors.length, { unknown, calls, r, errors });
    // 밑그림은 저절로 깔리지 않고, 도구 줄 버튼·I 키로 켜고 끈다. 저장에도 남는다. 둘러보기(H)에서는 끌어도 화면만 움직이고 아무것도 안 바뀐다
    const bgAt = () => page.evaluate(() => { const v = window.__house.v2.V, c = document.querySelector('#c2d'), k = c.width / c.clientWidth, d = c.getContext('2d').getImageData((610 * v.s + v.ox) * k, (150 * v.s + v.oy) * k, 170 * v.s * k, 34 * v.s * k).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 125) n++; return { ink: n, text: document.querySelector('#bBg').textContent, hidden: document.querySelector('#bBg').hidden }; });
    await page.evaluate(() => { const a = window.__house.app; a.namesOn = false; a.dimsOn = false; a.redraw(); }); await page.waitForTimeout(300); const b0 = await bgAt(); await page.click('#bBg'); await page.waitForTimeout(300); const b1 = await bgAt(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/house-image-on.png' }); await page.keyboard.press('i'); await page.waitForTimeout(300); const b2 = await bgAt();
    const snap = () => page.evaluate(() => { const h = window.__house, { walls, items, opens } = h.app.plan; return { plan: JSON.stringify({ walls, items, opens }), ox: h.v2.V.ox, sel: h.app.sel, tool: h.app.tool, left: getComputedStyle(document.querySelector('#left')).display }; });
    await page.keyboard.press('h'); await page.waitForTimeout(300); const sofaAt = () => page.evaluate(() => { const v = window.__house.v2.V, i = window.__house.app.plan.items[0], b = document.querySelector('#c2d').getBoundingClientRect(); return [b.x + i.x * v.s + v.ox, b.y + i.y * v.s + v.oy]; }), l0 = await snap(), sofa = await sofaAt();
    await page.mouse.click(...sofa); await page.mouse.dblclick(...sofa); await page.mouse.move(...sofa); await page.mouse.down(); await page.mouse.move(sofa[0] + 80, sofa[1] - 30, { steps: 5 }); await page.mouse.up(); const l1 = await snap(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/house-look.png' });
    await page.keyboard.press('f'); await page.waitForTimeout(300); await page.mouse.click(...(await sofaAt())); const l2 = await snap();
    rec('S10 House: 글씨 있는 원본 그림은 바닥에 안 깔리고 Image 버튼·I 로 켜고 끔, 둘러보기(H)는 끌면 화면만 움직이고 아무것도 고르거나 바꾸지 않음',
      !b0.hidden && b0.text === 'Image off' && b1.ink > b0.ink + 200 && b1.text === 'Image on' && b2.ink === b0.ink && l0.tool === 'look' && l0.left === 'none' && l1.plan === l0.plan && Math.abs(l1.ox - l0.ox - 80) < 1 && !l1.sel && l2.sel?.kind === 'item' && l2.left !== 'none' && !errors.length, { b0, b1, b2, l0, l1, l2, errors });
    await page.evaluate(() => { window.__house.app.namesOn = window.__house.app.dimsOn = true; });
    // 벽지: 방을 고르고 Wallpaper 를 누르면 그 방을 두른 면만 바뀐다. 걸레받이도 켜고 끔, 찾기 칸
    await page.evaluate(() => { const h = window.__house.app; h.select({ kind: 'room', id: h.plan.rooms.find((m) => m.name === 'Living Room').id }); });
    await page.click('[data-finish="brick"]'); await page.click('[data-trim="w"]');
    const wp = await page.evaluate(() => { const p = window.__house.app.plan, n = (f) => p.walls.flatMap((w) => [w.sl, w.sr]).filter((x) => x?.f === f).length; return { brick: n('brick'), leaves: n('leaves'), linen: n('linen'), trim: p.rooms.find((m) => m.name === 'Living Room').trim }; });
    await page.fill('#find', 'book'); const cards = await page.$$eval('.cards button', (b) => b.length); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/house-wallpaper.png' });
    rec('S8 House: 방 벽지·징두리판을 바꾸고, 물건 찾기 칸으로 책을 찾음', wp.brick >= 4 && wp.leaves >= 4 && !wp.linen && wp.trim.w === true && cards >= 8 && cards < 60 && !errors.length, { wp, cards, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 900, height: 520 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    // 144Hz 모니터 흉내: 콜백마다 시각이 1/144초씩 간다(실제 그리기 속도와 상관없이 셀 수 있게)
    await ctx.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let t = 0, n = 0; window.__ticks = () => n; raf(function f() { t += 1000 / 144; n++; raf(f); }); window.requestAnimationFrame = (cb) => raf(() => cb(t)); });
    await page.goto(base + '/house/'); await page.waitForTimeout(2500); await page.click('[data-new="room"]');
    // 2D 를 보는 동안 3D 를 뒤에서 만들어 한 장 그려 두고(무늬는 Worker 가), 누르면 바로 3D
    await page.waitForFunction(() => window.__house.v3?.ready && window.__house.v3.stats.frames, null, { timeout: 30000 }); const pre = await page.evaluate(() => ({ mode: window.__house.app.mode, run: window.__house.v3.running })); await page.click('#bMode'); await page.waitForFunction(() => window.__house.v3.stats.frames > 1);
    const st = () => page.evaluate(() => ({ ...window.__house.v3.stats, n: window.__ticks(), run: window.__house.v3.running, w: document.querySelector('#v3d canvas').width }));
    const rest = async () => { let a = await st(); for (let i = 0; i < 70; i++) { await page.waitForTimeout(700); const b = await st(); /* 느린 CI 는 끌고 난 뒤 천천히 멈추는 데 오래 걸린다 */ if (!b.run && b.frames === a.frames) return b; a = b; } return { ...a, stuck: true }; };
    const did = async (f, arg) => { const a = await rest(); await f(arg); const b = await rest(); return [b.frames - a.frames, b.shadows - a.shadows, !!b.stuck]; };
    const ev = (f) => () => page.evaluate(f);
    const idle = await did(() => page.waitForTimeout(1500)), sel = await did(ev(() => { const { app } = window.__house; app.select({ kind: 'item', id: app.plan.items[0]?.id }); })), edit = await did(ev(() => { const { app } = window.__house; app.plan.walls[0].h = 200; app.commit('t'); })), wallB = await did(() => page.click('#bWall')), size = await did(() => page.setViewportSize({ width: 860, height: 500 }));
    const turn = await did(async () => { await page.mouse.move(400, 250); await page.mouse.down(); await page.mouse.move(520, 270, { steps: 6 }); await page.mouse.up(); });
    // Eyes: 키를 누르고 있는 동안 60/144 만 그리고, 떼면 멈춘다. 숨긴 탭·2D 에서는 키를 눌러도 안 그린다
    await page.click('#bEyes'); await page.waitForFunction(() => window.__house.v3.cam.fov === 70); await rest(); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(500); const a = await st(); await page.waitForTimeout(2500); const b = await st(), rate = (b.frames - a.frames) / (b.n - a.n) * 144;
    const hide = (v) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await hide(true); const h0 = await st(); await page.waitForTimeout(1000); await page.evaluate(() => window.__house.v3.setHeight(150)); const h1 = await st(); await page.keyboard.up('ArrowLeft'); const shown = await did(() => hide(false)); const eyes = await did(() => page.waitForTimeout(1200));
    const w1 = (await st()).w; await page.click('#bView'); const opts = await page.$$eval('.pop.menu button', (x) => x.map((e) => e.textContent.replace('✓', '')).filter((q) => q.startsWith('3D'))); await page.click('.pop.menu button:has-text("1.5×")'); const w15 = (await rest()).w, saved = await page.evaluate(() => localStorage.getItem('ephouse-ratio3d'));
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__house.v3.cam.fov === 45); await page.click('#bMode'); const d0 = await st(); await page.evaluate(() => window.__house.v3.select(null)); await page.waitForTimeout(500); const d1 = await st();
    rec('S9 House 3D 는 필요할 때만 그림: 가만히 있으면 0번, 고르기·편집·벽·창 크기·끌기 때 그리고 멈춤, 그림자는 편집·벽 때만, 144Hz 에서도 60번 이하, 숨긴 탭·2D 에서 멈춤, 선명도 1·1.5·2. 2D 에서 미리 준비해 둠',
      pre.mode === '2d' && !pre.run && idle[0] === 0 && eyes[0] === 0 && sel[0] >= 1 && sel[1] === 0 && edit[0] >= 1 && edit[1] >= 1 && wallB[0] >= 1 && wallB[1] >= 1 && size[0] >= 1 && size[1] === 0 && turn[0] > 5 && ![idle, sel, edit, wallB, size, turn, shown, eyes].some((x) => x[2])
      && rate > 50 && rate <= 63 && !h0.run && !h1.run && h1.frames === h0.frames && shown[0] >= 1 && opts.length === 3 && Math.abs(w15 / w1 - 1.5) < 0.01 && saved === '1.5' && !d1.run && d1.frames === d0.frames && !errors.length,
      { pre, idle, sel, edit, wallB, size, turn, rate, h0, h1, shown, eyes, w1, w15, saved, opts, d0, d1, errors }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
