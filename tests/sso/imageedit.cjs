// Image Edit SSO + Firestore(imageedit_users/{uid}/projects, presets) + 공통 셸 브라우저 테스트
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const origin = 'http://studio.eunupark.com:8777', base = origin + '/photo';
// 업로드용 작은 PNG (2×2)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAwMDAwMDAAAANAAH/jOxYAAAAAElFTkSuQmCC', 'base64');
const FILE = { name: 'photo.png', mimeType: 'image/png', buffer: PNG };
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
    // 로그인 전에 이 브라우저에 만든 프로젝트 하나
    await ctx.addInitScript(() => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('epimage-projects', JSON.stringify([{ id: 'loc1', name: 'Local', w: 2, h: 2, thumb: '', updated: 1, s: {}, hist: null, hi: 0, snaps: [], file: { name: 'a.png' } }])); } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'imageedit');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const title = await page.title(); const logo = await page.evaluate(() => document.querySelector('.w-logo')?.textContent);
    const rec1 = await page.evaluate(() => [...document.querySelectorAll('#recRow [data-open]')].map((e) => e.dataset.open));
    rec('E1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, 탭 제목은 Photo · EP Studio, 로고는 Studio',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && title === 'Photo · EP Studio' && logo === 'Studio' && !errors.length, { calls: fb.calls, ini, title, logo, errors });
    rec('E1b 프로젝트·프리셋 목록은 imageedit_users/u1/{projects,presets} 에서 읽고, 로그인 전 프로젝트는 계정으로 올림(보정값은 JSON data), Record 에 보임',
      fb.reads.includes('list:imageedit_users/u1/projects') && fb.reads.includes('list:imageedit_users/u1/presets') && fb.writes.includes('set:imageedit_users/u1/projects/loc1|data,h,name,thumb,updated,w') && rec1.includes('loc1'), { reads: fb.reads, writes: fb.writes, rec1 });
    await page.setInputFiles('#fileIn', FILE); await page.waitForTimeout(1500);
    const fb2 = await page.evaluate(() => window.__fb);
    const ed = await page.evaluate(() => !document.querySelector('#editor').hidden && location.hash.startsWith('#/p/'));
    rec('E1c 사진 올리기 → 계정에 새 프로젝트 저장 후 편집기 열림', ed && fb2.writes.some((w) => /^set:imageedit_users\/u1\/projects\/(?!loc1)/.test(w)), { ed, writes: fb2.writes });
    // 프리셋: 무늬 있는 사진으로
    const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 240; c.height = 160; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 240, 0); g.addColorStop(0, '#205030'); g.addColorStop(0.5, '#c08060'); g.addColorStop(1, '#f4f0ff'); x.fillStyle = g; x.fillRect(0, 0, 240, 160); x.fillStyle = '#2050c0'; x.fillRect(20, 20, 60, 60); return c.toDataURL().split(',')[1]; });
    await page.evaluate(() => { location.hash = ''; }); await page.waitForTimeout(300);
    await page.setInputFiles('#fileIn', { name: 'color.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.waitForFunction(() => { const i = [...document.querySelectorAll('#pBody img[data-pt]')]; return i.length === 9 && i.every((e) => e.src); }, null, { timeout: 20000 }).catch(() => {});
    const mean = () => page.evaluate(() => { ENG.render(V.peek || S, {}); const t = document.createElement('canvas'); t.width = t.height = 1; const q = document.createElement('canvas'); q.width = 8; q.height = 8; const x = q.getContext('2d'); x.drawImage(document.querySelector('#pvCanvas'), 0, 0, 8, 8); return [...x.getImageData(0, 0, 8, 8).data].filter((_, i) => i % 4 < 3); });
    const far = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
    const look = () => page.evaluate(() => ({ on: document.querySelector('#pBody .pcard.on')?.dataset.look, film: S.film, exp: S.exposure, id: S.look && S.look.id }));
    // 자동: 사진마다 푼 느낌 여덟, 버튼은 어울리는 것부터 차례로, 필름까지 입힌 밝기를 실제 화면과 똑같이 셈한다
    const orig = await mean(), ids = await page.evaluate(() => [...document.querySelectorAll('#pBody [data-look]')].map((e) => e.dataset.look)), au = () => page.evaluate(() => ({ id: S.look && S.look.id, v: !!(S.look && S.look.v), exp: S.exposure, film: S.film, n: P.hist.length, on: document.querySelector('#pBody .pcard.on')?.dataset.look }));
    const press = async () => { const n = (await au()).n; await page.click('#pBody [data-act="auto"]'); await page.waitForFunction((n) => P.hist.length > n, n, { timeout: 8000 }).catch(() => {}); return au(); };
    const a1 = await press(), am1 = await mean(); await page.evaluate(() => { S.exposure = Math.round((S.exposure + 0.3) * 100) / 100; presetState = null; commit('노출'); }); const a2 = await au(), a3 = await press(), only = await page.evaluate(() => S.look.v.exposure || 0);
    await page.fill('#pAmt', '0'); const zero = await page.evaluate(() => S.exposure); await page.fill('#pAmt', '100');
    await page.click('[data-look=""]'); await page.waitForTimeout(100); const a4 = await au(); await page.evaluate(() => { goHist(0); P.hist.length = 1; renderPanel(); }); await page.waitForTimeout(200); const am4 = await mean();
    rec('E1k 자동: 처음에 자동 카드 8개, 누르면 첫 카드(이 사진에서 푼 값 + 필름), 또 누르면 다음 느낌, 더 만진 노출은 남고, 원본 카드·강도 0 은 내 값만',
      ids.length === 9 && ids.slice(1).every((x) => x.startsWith('a:')) && a1.id === ids[1] && a1.v && a1.on === ids[1] && a3.id === ids[2] && Math.abs(a3.exp - only - 0.3) < 0.011 && Math.abs(zero - 0.3) < 0.011 && a4.id === null && a4.film === '' && Math.abs(a4.exp - 0.3) < 0.011 && far(orig, am1) > 2 && far(orig, am4) < 1 && !errors.length, { ids, a1, a2, a3, only, zero, a4, d: [far(orig, am1), far(orig, am4)], errors });
    const cpu = await page.evaluate(async () => { const { develop } = window.EPI_LIB; await loadFilm('portra400'); let worst = 0; const src = document.createElement('canvas'); src.width = 24; src.height = 16; src.getContext('2d').drawImage(IMG.src, 0, 0, 24, 16); const d = src.getContext('2d').getImageData(0, 0, 24, 16).data, px = new Float32Array(24 * 16 * 3); for (let i = 0; i < 24 * 16; i++) for (let c = 0; c < 3; c++) px[i * 3 + c] = d[i * 4 + c] / 255;
      const cv = document.createElement('canvas'), e = createEngine(cv); e.setImage(src, 24, 16); const out = [];
      for (const o of [{ exposure: 0.6, contrast: 20 }, { exposure: -0.4, contrast: -20, whites: 20, blacks: -20 }, { highlights: -40, shadows: 40, temp: 15, tint: -8 }, { film: 'portra400', filmAmt: 85, saturation: -20, dehaze: 15, shL: 12, hiL: -8 }]) { const s = normalize(o); e.render(s); const q = document.createElement('canvas'); q.width = 24; q.height = 16; const x = q.getContext('2d'); x.drawImage(cv, 0, 0); const g = x.getImageData(0, 0, 24, 16).data, c = develop(px, s); let m = 0; for (let i = 0; i < 24 * 16; i++) for (let j = 0; j < 3; j++) m += Math.abs(g[i * 4 + j] / 255 - c[i * 3 + j]); out.push(+(m / (24 * 16 * 3)).toFixed(4)); } e.dispose(); return out; });
    rec('E1l 자동이 셈한 결과(auto.js develop)와 실제 셰이더 그림이 같다', cpu.every((v) => v < 0.012), { cpu });
    await page.click('[data-cat="best"]'); await page.waitForFunction(() => { const i = [...document.querySelectorAll('#pBody img[data-pt]')]; return i.length === 13 && i.every((e) => e.src); }, null, { timeout: 20000 }).catch(() => {});
    const p0 = await mean(), l0 = await look();
    await page.hover('[data-look="gold200"]'); await page.waitForFunction(() => !!V.peek, null, { timeout: 5000 }).catch(() => {}); const p1 = await mean(), l1 = await look();
    await page.mouse.move(200, 400); await page.waitForTimeout(200); const p2 = await mean();
    await page.click('[data-look="gold200"]'); await page.waitForTimeout(400); const p3 = await mean(), l3 = await look();
    rec('E1f 추천 프리셋(원본 + 12)은 대면 큰 사진에 미리보기만, 떼면 원래대로, 누르면 필름 색이 들어감',
      l0.on === '' && l1.film === '' && far(p0, p1) > 4 && far(p0, p2) < 1 && far(p1, p3) < 1 && l3.on === 'gold200' && l3.film === 'gold200' && !errors.length, { l0, l1, l3, d: [far(p0, p1), far(p0, p2), far(p1, p3)], errors });
    await page.click('[data-tab="basic"]'); await page.fill('[data-v="exposure"]', '0.5'); await page.press('[data-v="exposure"]', 'Enter'); await page.waitForTimeout(200);
    await page.click('[data-tab="presets"]'); await page.click('[data-cat="mono"]'); await page.click('[data-look="hp5"]'); await page.waitForTimeout(400); const l4 = await look(), p4 = await mean();
    await page.click('#pTabs [data-tab="presets"]'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); const l5 = await look();
    await page.keyboard.press('Control+z'); await page.waitForTimeout(200); const l6 = await look();
    const grey = p4.every((v, i) => i % 3 || (Math.abs(v - p4[i + 1]) < 3 && Math.abs(v - p4[i + 2]) < 3));
    rec('E1g 프리셋을 바꿔도 내가 맞춘 노출은 남고, 흑백은 회색, → 로 다음 프리셋, Ctrl+Z 로 돌아옴',
      l4.id === 'hp5' && Math.abs(l4.exp - 0.5) < 1e-6 && grey && l5.id === 'delta3200' && l6.id === 'hp5' && !errors.length, { l4, l5, l6, grey, errors });
    await page.click('[data-look=""]'); await page.waitForTimeout(100); const l7 = await look(); await page.click('[data-look="hp5"]'); await page.waitForTimeout(200);
    await page.click('#bExport'); await page.selectOption('#xFmt', 'image/png'); const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#xGo')]);
    const saved = fs.readFileSync(await dl.path()).toString('base64');
    const same = await page.evaluate(async (b) => { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); ENG.render(S, {}); const px = (s) => { const q = document.createElement('canvas'); q.width = 240; q.height = 160; const x = q.getContext('2d'); x.drawImage(s, 0, 0); return x.getImageData(0, 0, 240, 160).data; }; const a = px(im), c = px(document.querySelector('#pvCanvas')); let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - c[i])); return { w: im.width, h: im.height, d }; }, saved);
    rec('E1h 원본 카드로 프리셋을 빼면 노출만 남고, 저장한 사진은 화면과 같은 색', l7.id === null && l7.film === '' && Math.abs(l7.exp - 0.5) < 1e-6 && same.w === 240 && same.h === 160 && same.d <= 2 && !errors.length, { l7, same, errors });
    // 마스크: 선형 그라디언트로 위만 어둡게 → 되돌리기, 붓으로 칠하기, 저장 조각은 프로젝트 데이터에. 그레인 종류
    const half = () => page.evaluate(() => { ENG.render(S, {}); const q = document.createElement('canvas'); q.width = 2; q.height = 8; const x = q.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(document.querySelector('#pvCanvas'), 0, 0, 2, 8); const d = x.getImageData(0, 0, 2, 8).data, m = (y) => (d[y * 8] + d[y * 8 + 1] + d[y * 8 + 2] + d[y * 8 + 4] + d[y * 8 + 5] + d[y * 8 + 6]) / 6; return [m(0), m(7)]; });
    const m0 = await half(); await page.click('#pTabs [data-tab="masks"]'); const soon = await page.evaluate(() => document.querySelector('#panel').textContent.includes('Soon'));
    await page.click('[data-mknew="linear"]'); await page.fill('[data-mlv="exposure"]', '-3'); await page.press('[data-mlv="exposure"]', 'Enter'); await page.waitForTimeout(150); const m1 = await half();
    await page.keyboard.press('Control+z'); await page.waitForTimeout(100); const m2 = await half(); await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(100);
    await page.click('[data-mknew="brush"]'); const bx = await page.locator('#pvCanvas').boundingBox(); await page.mouse.move(bx.x + bx.width * 0.2, bx.y + bx.height * 0.8); await page.mouse.down(); await page.mouse.move(bx.x + bx.width * 0.8, bx.y + bx.height * 0.8, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(150);
    const mk = await page.evaluate(() => { const d = JSON.parse(packData(P)), st = S.masks[1].parts[0].st; return { n: S.masks.length, st: st.length, kept: st.every((id) => typeof d.mk[id] === 'string'), len: packData(P).length }; });
    rec('E1i 마스크 → 선형으로 위쪽만 어두워지고 되돌리면 그대로, 붓 자국은 프로젝트 데이터에 저장, Soon 없음', !soon && m1[0] < m0[0] - 40 && Math.abs(m1[1] - m0[1]) < 3 && Math.abs(m2[0] - m0[0]) < 1 && mk.n === 2 && mk.st === 1 && mk.kept && mk.len < 780000 && !errors.length, { soon, m0, m1, m2, mk, errors });
    const rough = await page.evaluate(() => { const sd = (o) => { ENG.render({ ...S, masks: [], ...o }, {}); const q = document.createElement('canvas'); q.width = 40; q.height = 40; const x = q.getContext('2d'); x.drawImage(document.querySelector('#pvCanvas'), 100, 60, 40, 40, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data; let s = 0, t = 0, n = 0; for (let i = 0; i < d.length; i += 4) { s += d[i]; t += d[i] * d[i]; n++; } return [Math.sqrt(t / n - (s / n) ** 2), s / n]; }; return ['soft', 'film', 'rough'].map((grainType) => sd({ grainType, grain: 80, grainSize: 60 })); });
    rec('E1j 그레인 → 깨진 입자가 고운 입자보다 훨씬 거칠고, 밝기는 거의 그대로', rough[2][0] > rough[0][0] * 1.5 && Math.abs(rough[2][1] - rough[0][1]) < 14 && !errors.length, { rough, errors });
    await page.evaluate(() => { S.masks = []; commit('마스크 지우기'); setTab('basic'); draw(); });
    const bar = await require('./ui.cjs').studioBar(page, ['hist', 'info', 'panel'], 'imageedit_users');
    rec('E1d 편집기 위 막대 → 이름을 고치면 계정에 저장되고 저장 상태가 Saved, 오른쪽 위 스위치가 패널을 하나씩 켜고 끔', bar.ok && !errors.length, { bar, errors });
    const ph = await require('./ui.cjs').studioPhone(page, '#pv', '#panel');
    rec('E1e 휴대폰 → 도구 줄 아래 위·아래 두 칸이 화면을 채우고, 가운데 손잡이로 나누고, 더보기 메뉴가 열리고, 넓히면 PC 화면으로', ph.ok && !errors.length, { ph, errors });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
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
    await page.goto('http://127.0.0.1:8777/photo/'); await page.waitForTimeout(2500);
    await page.setInputFiles('#fileIn', FILE); await page.waitForTimeout(1200);
    const local = await page.evaluate(() => JSON.parse(localStorage.getItem('epimage-projects') || '[]').map((p) => p.w + 'x' + p.h));
    rec('E6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 이 브라우저 저장', reqs.length === 0 && !(await gateShown(page)) && !errors.length && local.includes('2x2'), { reqs, errors, local }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
