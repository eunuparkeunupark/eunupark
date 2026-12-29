// Fitness SSO + Firestore(fitness_users/{uid}/plans/main) + AI 코치(/api/plan) + 공통 셸 브라우저 테스트
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const base = 'http://fitness.eunupark.com:8778';
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[],writes:[],reads:[]}).cfg=c;return{c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const tok=u=>u&&Object.assign(u,{getIdToken:async()=>'IDT'});
    const saved=(()=>{try{return JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch{return null}})();
    const auth={currentUser:tok(saved), authStateReady: async()=>{}};
    const persist=()=>{try{auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch{}};
    export const getAuth=()=>auth;
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser=tok({uid:'u1',displayName:null,email:null,photoURL:null});persist();return{}};
    export const signOut=async()=>{st().calls.push('signOut');auth.currentUser=null;persist()};`,
  'firebase-firestore.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    export const getFirestore=()=>({});
    export const doc=(d,...p)=>({path:p.join('/')});
    export const getDoc=async(r)=>{st().reads.push(r.path);return{exists:()=>false,data:()=>undefined}};
    export const setDoc=async(r,d)=>{if(window.__denyPhotos&&/fitness_photos/.test(r.path))throw new Error('permission-denied');st().writes.push('set:'+r.path+'|'+Object.keys(d).sort().join(','))};
    export const deleteDoc=async(r)=>{st().writes.push('del:'+r.path)};`,
};
const PLAN = { summary: 'Test split', days: [
  { focus: 'Pull', exercises: [{ id: 'pull_up', sets: 3, reps: '10', why: 'back' }, { id: 'nope', sets: 3, reps: '8', why: '' }, { id: 'db_curl', sets: 3, reps: '10', kg: 12.5, why: 'arms' }] },
  { focus: 'Legs', exercises: [{ id: 'box_jump', sets: 4, reps: '5', why: 'dunk' }] },
  { focus: 'Push', exercises: [{ id: 'push_up', sets: 3, reps: '20', why: 'chest' }] },
] };
const BODY = { ok: true, summary: '어깨가 좋아졌어요.', muscles: [{ id: 'shoulders', trend: 'same', volume: 'more', note: '어깨 운동을 더 넣을게요.' }, { id: 'quads', trend: 'up', volume: 'less', note: '허벅지는 줄일게요.' }] };
async function setup(ctx, { session, authDown, apiFail }) {
  const page = await ctx.newPage(); const errors = [], reqs = [], api = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (['fitness.eunupark.com', '127.0.0.1'].includes(u.hostname)) {
      if (u.pathname === '/api/plan') {
        api.push({ auth: r.request().headers().authorization, body: JSON.parse(r.request().postData() || '{}') });
        if (apiFail) return r.fulfill({ status: 502, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'down' }) });
        return r.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(api[api.length - 1].body.task === 'body' ? BODY : PLAN) });
      }
      return r.continue();
    }
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs, api };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' };
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('.slot:not(.empty) .name')].map((e) => e.textContent));
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP fitness.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext();
    const { page, errors, reqs, api } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'fitness');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const title = await page.title(); const logo = await page.evaluate(() => document.querySelector('.w-logo')?.textContent);
    const empty = await page.evaluate(() => document.querySelectorAll('.slot.empty').length);
    const grid = await page.evaluate(() => $('gdVal').textContent + 'x' + $('geVal').textContent);
    rec('F1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, 탭 제목 Fitness, 처음엔 빈칸 12개(칸 수 3x4), 플랜은 fitness_users/u1/plans/main 에서 읽음',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && title === 'Fitness' && logo === 'Fitness' && empty === 12 && grid === '3x4' && fb.reads.includes('fitness_users/u1/plans/main') && !errors.length, { calls: fb.calls, reads: fb.reads, ini, title, logo, empty, grid, errors });
    await page.click('#genBtn'); await page.waitForTimeout(200);
    const noGoal = await page.evaluate(() => document.getElementById('pfOverlay').hidden && /body part/.test(document.getElementById('status').textContent));
    await page.hover('#bodyFig .rg[data-goal="calves"] >> nth=0');
    const hov = await page.evaluate(() => document.querySelectorAll('#bodyFig .rg.hov[data-goal="calves"]').length === 2 && document.querySelectorAll('#bodyFig .bp.hov').length === 2);
    await page.click('#bodyFig .rg[data-goal="shoulders"] >> nth=0'); await page.click('#bodyFig .rg[data-goal="biceps"] >> nth=1');
    const figN = await page.evaluate(() => [...document.querySelectorAll('#bodyFig .bn')].map((e) => e.textContent).join(''));
    await page.click('#genBtn'); await page.waitForTimeout(200);
    const asked = await page.evaluate(() => !document.getElementById('pfOverlay').hidden);
    await page.fill('#pfOther', 'basketball 2x a week');
    await page.click('#pfSex [data-v="male"]'); await page.fill('#pfAge', '25'); await page.fill('#pfHeight', '180'); await page.fill('#pfWeight', '75');
    await page.fill('#pfRows [data-f="kg"]', '12.5'); await page.click('#pfSave'); await page.waitForTimeout(2500);
    const c = await cards(page); const fb2 = await page.evaluate(() => window.__fb);
    const sugg = await page.evaluate(() => !document.querySelector('#suggCard, #reviewBtn') && !/suggestion/i.test(document.body.innerText));
    const figs = await page.evaluate(() => [...document.querySelectorAll('.slot:not(.empty) .fig svg path')].length > 20);
    const slots = await page.evaluate(() => document.querySelectorAll('.slot').length);
    const kg = await page.evaluate(() => [...document.querySelectorAll('.slot .kg')].map((e) => e.textContent).join('|'));
    const me = await page.evaluate(() => document.getElementById('meSum').textContent);
    rec('F2 목표 없이 Build → 그림을 고르라는 안내, 부위에 마우스 → 양쪽 흰 반투명 + "+", 어깨·팔을 누르면 그림에 순위 숫자(1·1·2·2) → Build my plan → 처음엔 About you 질문(성별·나이·키·몸무게·덤벨) → 저장하고 짜기, /api/plan 에 프로필·덤벨· ID 토큰·목표·시간·요일 수·칸 수 전송, 목록에 없는 운동은 버리고 카드 채움(운동 그림, 칸 수 유지), 제안 창은 없음, 계정에 저장(data,updated)',
      asked && api.length === 1 && api[0].body.profile.sex === 'male' && api[0].body.profile.height === 180 && JSON.stringify(api[0].body.dumbbells) === '{"mode":"fixed","pairs":[{"kg":12.5,"count":2}]}' && kg === '12.5 kg' && /Male · 25 y · 180 cm · 75 kg/.test(me) && api[0].auth === 'Bearer IDT' && api[0].body.task === 'build' && api[0].body.days === 3 && api[0].body.perDay === 4 && (api[0].body.gear || []).length === 25 && api[0].body.minutes === 60 && noGoal && hov && figN === '1122' && JSON.stringify(api[0].body.goals.map((g) => g.id)) === '["shoulders","biceps"]' && api[0].body.other === 'basketball 2x a week'
      && c.join('|') === 'Pull Up|Dumbbell Curl|Box Jump|Push Up' && figs && slots === 12 && sugg && fb2.writes.includes('set:fitness_users/u1/plans/main|data,updated'), { noGoal, hov, figN, asked, api, c, kg, me, figs, slots, sugg, writes: fb2.writes });
    // 칸을 누르면 편집: 지금 운동 + 나에게 맞는 순서 1~10위(더 보기 20)
    await page.click('.day >> nth=0 >> .slot >> nth=1'); await page.waitForTimeout(100);
    const list = () => page.evaluate(() => ({ t: document.getElementById('edTitle').textContent, now: (document.querySelector('#edList .rk.now') || { parentElement: {} }).parentElement.dataset?.id, rk: [...document.querySelectorAll('#edList .rk:not(.now)')].map((e) => +e.textContent), ids: [...document.querySelectorAll('#edList .rk:not(.now)')].map((e) => e.parentElement.dataset.id), more: !!document.querySelector('#edList .more') }));
    const l1 = await list(); const bi = await page.evaluate((ids) => ids.slice(0, 5).every((id) => EX[id].p.includes('biceps')), l1.ids);
    await page.click('#edList .more'); const l2 = await list();
    await page.click(`#edList [data-id="${l1.ids[0]}"]`); const pick = await page.evaluate(() => ({ reps: +document.getElementById('edReps').value, kg: +document.getElementById('edKg').value })); await page.click('#edSave'); await page.waitForTimeout(150);
    const swapped = await page.evaluate(() => S.days[0].slots[1].id);
    rec('F11 운동 칸을 누르면 교체 순위: 맨 위 지금 운동, 아래 1~10위(같은 부위가 위), 더 보기 = 20위, 고르면 5 단위 반복 + 시작 무게로 바뀜',
      l1.t === 'A2 · Dumbbell Curl' && l1.now === 'db_curl' && l1.rk.join() === '1,2,3,4,5,6,7,8,9,10' && l1.more && bi && l2.rk.length === 20 && l2.rk[19] === 20 && !l2.more && pick.reps % 5 === 0 && swapped === l1.ids[0], { l1, l2: l2.rk.length, bi, pick, swapped });
    await page.click('.day >> nth=2 >> .slot >> nth=0'); await page.fill('#edSearch', 'parallel'); await page.click('#edList [data-id="dips"]'); await page.click('#edSave'); await page.waitForTimeout(150);
    rec('F3 이름으로 찾아 교체 → C1 이 Parallel Bar Dip 으로 바뀜', (await cards(page))[3] === 'Parallel Bar Dip', { c: await cards(page) });
    const wkFirst = await page.evaluate(() => !document.getElementById('wk').hidden && getComputedStyle(document.querySelector('.panel')).display !== 'none');
    await page.click('#wkBtn');
    const wkHidden = await page.evaluate(() => document.getElementById('wk').hidden && getComputedStyle(document.querySelector('.panel')).display === 'none');
    await page.click('#wkBtn'); await page.click('#gdPlus'); await page.click('#gePlus'); await page.waitForTimeout(200);
    const g = await page.evaluate(() => ({ n: document.querySelectorAll('.slot').length, d: document.querySelectorAll('.day').length, grid: $('gdVal').textContent + 'x' + $('geVal').textContent, keep: [...document.querySelectorAll('.slot:not(.empty) .name')].length }));
    rec('F9 빈 플랜이면 Edit workout 메뉴(설정 + 오른쪽 Goals·Level·Build)가 열려 있고, 누르면 모두 닫힘, 다시 열어 칸 수 4x5 → 20칸, 채운 운동은 그대로', wkFirst && wkHidden && g.n === 20 && g.grid === '4x5' && g.keep === 4, { ...g, wkFirst, wkHidden });
    await page.evaluate(() => document.querySelector('.goal').scrollIntoView({ block: 'center' })); // 아래 툴바에 가려지지 않게
    const r2 = await page.locator('.goal').nth(1).boundingBox();
    await page.mouse.move(r2.x + 80, r2.y + r2.height / 2); await page.mouse.down(); await page.waitForTimeout(400);
    await page.mouse.move(r2.x + 80, r2.y - r2.height, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(100);
    const gl = await page.evaluate(() => [...document.querySelectorAll('.goal .gl')].map((e) => e.textContent).join('|'));
    const rk = await page.evaluate(() => getComputedStyle(document.querySelector('.goal .rk')).backgroundColor);
    rec('F12 목표 줄을 꾹 눌러 위로 끌면 순서가 바뀜(1위 빨간 원)', gl === 'Bigger biceps|Wider shoulders' && rk === 'rgb(204, 0, 0)', { gl, rk });
    await page.click('[data-g="cable"]'); await page.click('[data-g="barbell"]'); await page.click('#genBtn'); await page.waitForTimeout(1500);
    const gear = (api[1] && api[1].body.gear) || [];
    await page.click('.slot.empty'); await page.fill('#edSearch', 'Lat Pull'); await page.waitForTimeout(100);
    const need = await page.evaluate(() => document.querySelector('#edList .need')?.textContent || '');
    await page.click('#edClose');
    rec('F10 기구 체크 해제(케이블·바벨) → /api/plan 의 gear 에서 빠짐, 편집기에서 Lat Pulldown 에 "Needs: Cable machine"', gear.length === 23 && !gear.includes('cable') && !gear.includes('barbell') && need === 'Needs: Cable machine' && api[1].body.goals[0].id === 'biceps', { gear, need, goals: api[1] && api[1].body.goals });
    await signOut(page); await page.waitForTimeout(1500);
    rec('F4 로그아웃 → POST /api/logout 후 로그인 화면', reqs.includes('POST /api/logout') && await gateShown(page), { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const gated = await gateShown(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await clickGateLogin(page); await nav;
    rec('F5 세션 없음 → 로그인 화면(게이트), 버튼이 auth 로그인으로 이동(return 포함)', gated && page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { url: page.url(), gated, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    const fb = await s.page.evaluate(() => window.__fb);
    rec('F6 다른 곳에서 로그아웃 → 새로고침하면 Firebase 로그아웃 + 로그인 화면', fb.calls.includes('signOut') && await gateShown(s.page), { calls: fb.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500);
    rec('F7 인증 서버 장애 → 로그아웃으로 보지 않음(게이트 없음)', !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors, api } = await setup(ctx, { session: { value: U } });
    await page.addInitScript(() => { if (!localStorage.getItem('wae-fitness')) localStorage.setItem('wae-fitness', JSON.stringify({ goal: '- Bigger traps\n- Run 5k', goals: [{ id: 'arms' }, { id: 'jump' }], minutes: 60, days: [{ focus: '', slots: [null] }] })); });
    await page.goto('http://127.0.0.1:8778/'); await page.waitForTimeout(2500);
    const mig = await page.evaluate(() => [...document.querySelectorAll('.goal .gl')].map((e) => e.textContent).join('|'));
    await page.click('#exampleBtn'); await page.waitForTimeout(300);
    const local = await page.evaluate(() => (JSON.parse(localStorage.getItem('wae-fitness') || '{}').days || []).length);
    await page.click('#bodyView [data-v="back"]'); await page.click('#bodyFig .rg[data-goal="glutes"] >> nth=0');
    const gl8 = await page.evaluate(() => [...document.querySelectorAll('.goal .gl')].map((e) => e.textContent).join('|'));
    await page.click('#genBtn'); await page.click('#pfSkip'); await page.waitForTimeout(500);
    const st = await page.evaluate(() => document.getElementById('status').textContent);
    // 반복 범위·앞모습 그림·사람 윤곽
    const dose = await page.evaluate(() => {
      const a = COACH.fitDose('lateral_raise', '6', 10), b = COACH.fitDose('plank', '30s', 0), c = COACH.fitDose('bulgarian_split', '5/leg', 20);
      const ids = Object.keys(EX), poses = new Set(window.exercisePoseIds);
      return { a, b: b.reps, c: c.reps, missing: ids.filter((id) => !poses.has(id)), same: exerciseSVG('lateral_raise') === exerciseSVG('front_raise'),
        sil: !!document.querySelector('#bodyFig .sil') && !!document.querySelector('#bodyFig clipPath') };
    });
    await page.click('.slot >> nth=0'); await page.fill('#edSearch', 'side'); await page.waitForTimeout(100);
    await page.click('#edList [data-id="lateral_raise"]'); const best = await page.evaluate(() => document.getElementById('edBest').textContent); await page.click('#edClose');
    rec('F13 반복 범위: 사이드 레터럴 레이즈 6회 → 15회·더 가벼운 무게, 버티기·"/leg" 는 그대로 형식 유지, 편집기에 "Best 15–20 reps", 모든 운동에 그림, 사이드 레터럴은 프런트 레이즈와 다른 앞모습, 목표 그림은 사람 윤곽(clipPath)',
      dose.a.reps === '15' && dose.a.kg < 10 && dose.b === '30s' && dose.c === '10/leg' && !dose.missing.length && !dose.same && dose.sil && best === 'Best 15–20 reps', { dose, best });
    await page.reload(); await page.waitForTimeout(1500);
    const closed = await page.evaluate(() => document.getElementById('wk').hidden && getComputedStyle(document.querySelector('.panel')).display === 'none');
    rec('F8 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 옛 글 목표는 버리고 옛 arms 는 이두·삼두로, 뒤 그림에서 엉덩이 고름, 플랜이 있으면 다시 열 때 메뉴는 닫힘, 예시는 이 브라우저 저장, 로그인 안 해도 코드 플래너가 짬', reqs.length === 0 && !(await gateShown(page)) && !errors.length && local === 3 && api.length === 0 && /Built by the planner/.test(st) && mig === 'Bigger biceps|Bigger triceps' && gl8 === 'Bigger biceps|Bigger triceps|Glutes' && closed, { reqs, errors, local, st, mig, gl8, closed }); await ctx.close(); }
  // 코드 플래너: 모든 운동에 그림·반복 범위, 사용자 목표 그대로 짜기, 맨몸만, 나쁜 플랜 제안
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8778/'); await page.waitForTimeout(2000);
    const r = await page.evaluate(() => {
      const ids = Object.keys(EX), poses = new Set(window.exercisePoseIds);
      const noPose = ids.filter((id) => !poses.has(id)), noReps = ids.filter((id) => !COACH.REPS[id]);
      const frames = ids.filter((id) => !/<svg/.test(exerciseFrame(id, 0.5)));
      const gear = ['db', 'pullup', 'bench', 'pushup_bars'];
      const can = (g) => (id) => EX[id].eq.every((n) => n.split('|').some((x) => g.includes(x)));
      const ctx = { goals: [{ id: 'shoulders' }, { id: 'traps' }, { id: 'back' }, { id: 'core' }], EX, canDo: can(gear), minutes: 60, days: 3, perDay: 5, level: 'intermediate', profile: { sex: 'male', weight: 72 }, dumbbells: { mode: 'fixed', pairs: [{ kg: 5, count: 2 }, { kg: 10, count: 2 }, { kg: 15, count: 2 }] } };
      const t0 = performance.now(), o = COACH.optimize(ctx), ms = performance.now() - t0;
      const all = o.days.flatMap((d) => d.slots.filter(Boolean));
      const latDays = o.days.filter((d) => d.slots.some((x) => x && ['lateral_raise', 'lu_raise'].includes(x.id))).length;
      const VP = ['pull_up', 'chin_up', 'inverted_row'], ROW = ['db_row', 'chest_supported_row', 'inverted_row'];
      const bw = COACH.optimize({ ...ctx, goals: [{ id: 'chest' }, { id: 'quads' }], canDo: can([]), dumbbells: null });
      const bad = [{ slots: [{ id: 'crunch', sets: 3, reps: '15' }, { id: 'db_curl', sets: 3, reps: '12', kg: 10 }] }, { slots: [{ id: 'crunch', sets: 3, reps: '15' }, { id: 'calf_raise', sets: 3, reps: '15' }] }];
      const c2 = { ...ctx, days: 2 }, sg = COACH.alternatives(bad, 0, 1, c2), v0 = COACH.score(bad, c2).total;
      const v1 = COACH.score([{ slots: [bad[0].slots[0], COACH.alternatives([{ slots: [bad[0].slots[0], null] }, bad[1]], 0, 1, c2)[0]] }, bad[1]], c2).total;
      const five = [...all, ...sg].every((x) => parseInt(x.reps) % 5 === 0) && EX[sg[0].id].p.includes('biceps') && sg.every((x) => can(gear)(x.id) && x.id !== 'crunch' && x.id !== 'db_curl');
      const kgOk = all.filter((x) => EX[x.id].eq.some((n) => n === 'db')).every((x) => [5, 10, 15].includes(x.kg));
      return { noPose, noReps, frames, ms: Math.round(ms), latDays, vp: all.some((x) => VP.includes(x.id)), row: all.some((x) => ROW.includes(x.id)),
        within: o.score.minutes.every((m) => m <= 60), gearOk: all.every((x) => can(gear)(x.id)), full: o.days.every((d) => d.slots.every(Boolean)), missing: o.score.missing.length,
        bwFull: bw.days.every((d) => d.slots.every(Boolean)) && bw.days.flatMap((d) => d.slots).every((x) => !EX[x.id].eq.length), kgOk, five, better: v1 > v0 };
    });
    rec('F14 코드 플래너: 운동 156개 모두 그림·움직이는 그림·반복 범위, 어깨·승모·등·복근 목표 → 레터럴 레이즈 2일 이상·턱걸이류·로우, 하루 60분 안, 가진 기구·덤벨 무게만, 빈칸 없음·핵심 운동 빠짐없음, 300ms 안, 맨몸만이어도 다 채움, 반복은 모두 5 단위, 교체 1위는 같은 부위·빈 칸 1위는 점수를 올림',
      Object.keys(await page.evaluate(() => EX)).length === 156 && !r.noPose.length && !r.noReps.length && !r.frames.length && r.latDays >= 2 && r.vp && r.row && r.within && r.gearOk && r.full && !r.missing && r.ms < 300 && r.bwFull && r.kgOk && r.five && r.better && !errors.length, { ...r, errors });
    await ctx.close(); }
  // 움직이는 그림: 근육 색, 기구는 제자리, 바닥 짚은 손은 그대로, 아놀드 프레스 덤벨이 처음부터 있음
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8778/'); await page.waitForTimeout(2000);
    const r = await page.evaluate(() => {
      const hit = (svg, c) => (svg.match(new RegExp('fill="' + c + '"', 'g')) || []).length;
      const curl = exerciseSVG('db_curl');
      // 벤치(다리 두 개 + 상판 rect) 화면 자리가 프레임마다 같은가(1px 안)
      const box = document.createElement('div'); box.style.width = '320px'; document.body.appendChild(box);
      const bench = (t) => { box.innerHTML = exerciseFrame('bulgarian_split', t); return [...box.querySelectorAll('rect')].slice(0, 3).map((e) => { const q = e.getBoundingClientRect(); return [q.x, q.y, q.width, q.height]; }).flat(); };
      const b0 = bench(0), benchSame = [0.3, 0.6, 1].every((t) => bench(t).every((v, i) => Math.abs(v - b0[i]) < 1));
      const arnold = (exerciseFrame('arnold_press', 0).match(/fill="#2b2b30"/g) || []).length;
      // 바닥 고정: 몸이 바닥 아래로 내려가지 않고, 바닥을 짚은 손발은 제자리(마운틴 클라이머·푸시업·불가리안·박스 점프 등 전부)
      const D = window.__figDbg; let worst = 0, drift = 0;
      for (const id of exercisePoseIds) {
        const P = D.planOf(id);
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, B = D.buildAny(D.poseAt(id, t)), o = P.offT(B, t);
          worst = Math.max(worst, B.bodyG + o[1] - P.fl);
          for (const pn of P.pins) { const e = pn.limb === 'leg' ? B.legs[pn.k].an : B.arms[pn.k].w; if (id !== 'decline_push_up') drift = Math.max(drift, Math.hypot(e[0] + o[0] - pn.W[0], e[1] + o[1] - pn.W[1])); }
        }
      }
      const mc = D.planOf('mountain_climber').pins.map((x) => x.limb + x.k).join(',');
      return { primary: hit(curl, '#ec5a3c') > 0, second: hit(curl, '#f7b6a2') > 0, benchSame, arnold, worst: Math.round(worst), drift: Math.round(drift), mc };
    });
    rec('F17 그림에 쓰이는 근육 색(주동근 진한 빨강·보조근 옅은 빨강), 움직일 때 불가리안 스플릿 스쿼트 벤치는 제자리, 아놀드 프레스는 시작부터 덤벨, 156개 모두 몸이 바닥 아래로 안 내려가고 짚은 손발은 제자리(마운틴 클라이머 손 고정)',
      r.primary && r.second && r.benchSame && r.arnold >= 4 && r.worst <= 25 && r.drift <= 40 && /arm0/.test(r.mc) && !errors.length, { ...r, errors });
    await ctx.close(); }
  // AI 가 실패해도 플랜, 마우스를 대면 그림이 움직이고 떼면 원래대로, 머신 칸 All/None
  { const ctx = await browser.newContext(); const { page, errors, api } = await setup(ctx, { session: { value: U }, apiFail: true });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await page.click('#bodyFig .rg[data-goal="shoulders"] >> nth=0');
    await page.click('[data-gn="mach"]');
    const mach = await page.evaluate(() => MACHINES.every((g) => !S.gear.includes(g)) && S.gear.includes('kb'));
    await page.click('[data-ga="mach"]');
    const machOn = await page.evaluate(() => MACHINES.every((g) => S.gear.includes(g)));
    await page.click('#genBtn'); await page.click('#pfSkip'); await page.waitForTimeout(2000);
    const st = await page.evaluate(() => document.getElementById('status').textContent);
    const full = await page.evaluate(() => document.querySelectorAll('.slot:not(.empty)').length);
    await page.click('#wkBtn'); await page.waitForTimeout(200);
    const fig = page.locator('.slot .fig').first();
    const before = await fig.innerHTML();
    await fig.hover(); await page.waitForTimeout(150); const f1 = await fig.innerHTML(); await page.waitForTimeout(250); const f2 = await fig.innerHTML();
    await page.mouse.move(2, 2); await page.waitForTimeout(100);
    const after = await fig.innerHTML();
    rec('F15 AI 가 실패해도 코드 플래너가 12칸을 채움("Built by the planner"), 머신 칸 None/All, 카드에 마우스 → 한 사람이 움직임(프레임이 바뀜), 떼면 두 자세 그림으로',
      api.length === 1 && /Built by the planner/.test(st) && full === 12 && mach && machOn && /data-moving/.test(f1) && f1 !== f2 && after === before && !errors.length, { st, full, mach, machOn, moved: f1 !== f2, restored: after === before, errors });
    await ctx.close(); }
  // 휴대폰: 요일 탭·옆으로 넘기는 보드, 톡 = 움직임, 길게 = 편집, 가로 넘침 없음
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await page.click('#exampleBtn'); await page.waitForTimeout(300);
    const tabs = await page.evaluate(() => getComputedStyle(document.getElementById('daytabs')).display !== 'none' && document.querySelectorAll('#daytabs button').length === 3);
    await page.tap('#daytabs button >> nth=2'); await page.waitForTimeout(800);
    const onC = await page.evaluate(() => { const w = document.getElementById('boardWrap'), c = document.querySelectorAll('.day')[2].getBoundingClientRect(); return Math.abs(c.left - w.getBoundingClientRect().left) < 30 && document.querySelector('#daytabs [aria-selected="true"]').dataset.tab === '2'; });
    await page.tap('.day >> nth=2 >> .slot >> nth=0'); await page.waitForTimeout(400);
    const tapEdits = await page.evaluate(() => !document.getElementById('overlay').hidden && /C1/.test(document.getElementById('edTitle').textContent) && document.activeElement.id !== 'edSearch');
    const sheet = await page.evaluate(() => { const r = document.querySelector('#overlay .sheet').getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2 && r.width >= 389; }); await page.tap('#edClose'); await page.waitForTimeout(100);
    const b = await page.locator('.day >> nth=2 >> .slot >> nth=1').boundingBox();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 60, y: b.y + 60 }] }); await page.waitForTimeout(650);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
    const held = await page.evaluate(() => document.getElementById('overlay').hidden && !!document.querySelector('.slot[data-d="2"][data-i="1"] .fig.moving'));
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    rec('F16 휴대폰(390px): 요일 탭으로 C 로 넘김, 카드 톡 = 편집(아래에서 올라오는 시트, 자판은 안 뜸), 꾹 눌렀다 떼면 그림이 움직임, 가로 넘침 없음',
      tabs && onC && tapEdits && held && sheet && wide <= 390 && !errors.length, { tabs, onC, tapEdits, held, sheet, wide, errors });
    await ctx.close(); }
  // 카드 옮기기
  const planOf = (page) => page.evaluate(() => S.days.map((d) => d.slots.map((x) => (x ? x.id : '-')).join(' ')));
  const box = (page, d, i) => page.evaluate(([d, i]) => { const r = document.querySelector(`#board .slot[data-d="${d}"][data-i="${i}"]`).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + 30 }; }, [d, i]);
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 1200 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(2500); await page.click('#exampleBtn'); await page.waitForTimeout(300);
    const p0 = (await planOf(page)).map((x) => x.split(' '));
    const drag = async (from, to, { drop = true } = {}) => {
      await page.evaluate(([d, i]) => document.querySelector(`#board .slot[data-d="${d}"][data-i="${i}"]`).scrollIntoView({ block: 'center' }), from);
      const a = await box(page, ...from); await page.mouse.move(a.cx, a.cy); await page.mouse.down(); await page.waitForTimeout(330);
      const lifted = await page.evaluate(() => !!document.querySelector('.slot.lifted'));
      const b = await box(page, ...to); await page.mouse.move(b.cx, to[0] === from[0] ? b.cy + (to[1] > from[1] ? 40 : -10) : b.cy + 30, { steps: 8 });
      const swap = await page.evaluate(() => [...document.querySelectorAll('.slot.swap')].map((e) => e.dataset.d + ':' + e.dataset.i).join());
      if (!drop) await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(150); return { lifted, swap }; };
    const r1 = await drag([0, 0], [0, 2]); const p1 = await planOf(page);
    const okRow = p1[0] === [p0[0][1], p0[0][2], p0[0][0], p0[0][3]].join(' ') && r1.lifted && !r1.swap;
    const r2 = await drag([0, 3], [1, 1]); const p2 = (await planOf(page)).map((x) => x.split(' '));
    const okSwap = r2.swap === '1:1' && p2[0][3] === p0[1][1] && p2[1][1] === p0[0][3] && p2[1][0] === p0[1][0] && p2[1][2] === p0[1][2];
        await drag([0, 0], [2, 0], { drop: false }); const okEsc = JSON.stringify((await planOf(page)).map((x) => x.split(' '))) === JSON.stringify(p2);
    const closed = await page.evaluate(() => document.getElementById('overlay').hidden && !document.querySelector('.slot.lifted'));
    await page.waitForTimeout(1500); const saved = await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('wae-fitness')); return v.days[1].slots[1].id === S.days[1].slots[1].id && !/flash/.test(JSON.stringify(v)); });
    await page.focus('#board .slot[data-d="1"][data-i="0"]'); await page.keyboard.press('Alt+ArrowDown'); await page.keyboard.press('Alt+ArrowRight');
    const p3 = (await planOf(page)).map((x) => x.split(' ')); const okKey = p3[1][0] === p2[1][1] && p3[2][1] === p2[1][0] && p3[1][1] === p2[2][1];
    await page.evaluate(() => { S.days[2].slots[3] = null; render(); }); await drag([1, 2], [2, 3]); const p4 = (await planOf(page)).map((x) => x.split(' '));
    const okEmpty = p4[2][3] === p3[1][2] && p4[1][2] === '-';
    const c0 = await box(page, 0, 0); await page.mouse.click(c0.cx, c0.cy); await page.waitForTimeout(150);
    const click = await page.evaluate(() => !document.getElementById('overlay').hidden && /A1/.test(document.getElementById('edTitle').textContent));
    rec('F18 카드를 꾹 눌러 끌기: 같은 날이면 순서만 바뀜, 다른 날 카드 위에 놓으면 둘이 교체(테두리 표시), 빈 칸이면 옮김, Esc 취소, 저장, Alt+화살표, 클릭은 그대로 편집',
      okRow && okSwap && okEsc && closed && saved && okKey && okEmpty && click && !errors.length, { okRow, okSwap, okEsc, closed, saved, okKey, okEmpty, click, r1, r2, p0, p1, p2, errors });
    await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(2500); await page.click('#exampleBtn'); await page.waitForTimeout(300);
    await page.evaluate(() => { document.querySelector('#daytabs').scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(200);
    const p0 = (await planOf(page)).map((x) => x.split(' ')); const cdp = await ctx.newCDPSession(page);
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const glide = async (x0, y0, x1, y1) => { for (let k = 1; k <= 10; k++) { await T('touchMove', x0 + (x1 - x0) * k / 10, y0 + (y1 - y0) * k / 10); await page.waitForTimeout(16); } };
    // 같은 날 순서
    let a = await box(page, 0, 0), b = await box(page, 0, 1); const sy = await page.evaluate(() => scrollY);
    await T('touchStart', a.cx, a.y + 100); await page.waitForTimeout(520); await T('touchEnd'); await page.waitForTimeout(150); // 그림이 움직이는 중에도 끌림
    await T('touchStart', a.cx, a.y + 100); await page.waitForTimeout(520); await glide(a.cx, a.y + 100, a.cx, b.y + 140); await T('touchEnd'); await page.waitForTimeout(200);
    const p1 = (await planOf(page)).map((x) => x.split(' ')); const okRow = p1[0][0] === p0[0][1] && p1[0][1] === p0[0][0];
    // 탭 B 에 대서 넘긴 뒤 B 의 두 번째 카드에 놓기
    await page.evaluate(() => document.querySelector('#daytabs').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
    a = await box(page, 0, 0); const tab = await page.locator('#daytabs button >> nth=1').boundingBox();
    await T('touchStart', a.cx, a.y + 100); await page.waitForTimeout(520); await glide(a.cx, a.y + 100, tab.x + tab.width / 2, tab.y + 24); await page.waitForTimeout(1100);
    const onB = await page.evaluate(() => dayTab); b = await box(page, 1, 1); await glide(tab.x + tab.width / 2, tab.y + 24, 200, b.y + 60);
    const swap = await page.evaluate(() => [...document.querySelectorAll('.slot.swap')].map((e) => e.dataset.d + ':' + e.dataset.i).join()); await T('touchEnd'); await page.waitForTimeout(400);
    const p2 = (await planOf(page)).map((x) => x.split(' ')); const okSwap = onB === 1 && swap === '1:1' && p2[0][0] === p1[1][1] && p2[1][1] === p1[0][0];
    // 화면 오른쪽 끝에 대면 C 로
    b = await box(page, 1, 0); await T('touchStart', 200, b.y + 60); await page.waitForTimeout(520); await glide(200, b.y + 60, 382, b.y + 80); await page.waitForTimeout(950);
    const onC = await page.evaluate(() => dayTab); await glide(382, b.y + 80, 200, b.y + 80); await T('touchEnd'); await page.waitForTimeout(400);
    const p3 = (await planOf(page)).map((x) => x.split(' ')); const okEdge = onC === 2 && p3[2][0] === p2[1][0] && p3[1][0] === p2[2][0];
    const shut = await page.evaluate(() => document.getElementById('overlay').hidden && !document.querySelector('.slot.lifted') && !document.body.classList.contains('dragging'));
    // 바로 쓸어 올리면 그냥 스크롤
    const s0 = await page.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight - innerHeight - 400); return scrollY; }); await page.waitForTimeout(100); await T('touchStart', 200, 600); await glide(200, 600, 200, 300); await T('touchEnd'); await page.waitForTimeout(300);
    const s1 = await page.evaluate(() => scrollY); const scrolled = s1 > s0 + 100 && JSON.stringify((await planOf(page)).map((x) => x.split(' '))) === JSON.stringify(p3);
    rec('F19 휴대폰: 꾹 눌러 끌면 같은 날 순서 바꾸기, 위 B 탭이나 화면 끝에 대면 그날로 넘어가 카드와 교체, 바로 쓸면 스크롤',
      okRow && okSwap && okEdge && shut && scrolled && !errors.length, { okRow, okSwap, okEdge, shut, scrolled, onB, onC, swap, sy, s0, s1, p0, p1, p2, p3, errors });
    await ctx.close(); }
  // 아래 툴바 → 캘린더: 주별 몸 사진, AI 피드백, 플랜 반영
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } }); const { page, errors, api } = await setup(ctx, { session: { value: U } });
    page.on('dialog', (d) => d.accept());
    await page.addInitScript(() => { window.__denyPhotos = true; });
    await page.goto(base + '/'); await page.waitForTimeout(3000); await page.click('#exampleBtn'); await page.waitForTimeout(200);
    const bar = await page.evaluate(() => { const [a, b] = document.querySelectorAll('#tabs button'), st = document.getElementById('startBar').getBoundingClientRect(), t = document.getElementById('tabs').getBoundingClientRect(); return document.querySelectorAll('#tabs button').length === 2 && a.classList.contains('on') && a.getBoundingClientRect().x < b.getBoundingClientRect().x && Math.abs(t.bottom - innerHeight) < 2 && st.bottom <= t.top + 1; });
    await page.click('#tabs [data-v="cal"]'); await page.waitForTimeout(150);
    const open = await page.evaluate(() => location.hash === '#calendar' && document.getElementById('app').hidden && document.getElementById('calTitle').textContent === 'Week 1' && document.querySelectorAll('.cd').length === 7 && document.getElementById('startBar').getBoundingClientRect().height === 0);
    const img = await page.screenshot();
    const add = async (side) => { await page.click('#calShoot'); await page.waitForTimeout(300); await page.click(`#shotSide [data-s="${side}"]`); await page.setInputFiles('#shotIn', { name: 'a.png', mimeType: 'image/png', buffer: img }); await page.waitForSelector('#shotUse:visible'); await page.click('#shotUse'); await page.waitForTimeout(400); if (await page.isVisible('#shot')) await page.click('#shotX'); };
    await add('front'); await add('back');
    const shots = await page.evaluate(async () => { const w = calMon(dkey()), c = S.cal.checks[w], im = document.querySelectorAll('#calShots img'), n = im[0] && await new Promise((ok) => { const x = new Image(); x.onload = () => ok(x.width / x.height); x.src = im[0].src; }); return { two: im.length === 2, r: Math.abs(n - 0.75) < 0.01, meta: !!(c.front && c.back), note: document.getElementById('calNote').textContent, plan: !/data:image/.test(localStorage.getItem('wae-fitness')) }; });
    // 규칙이 아직 게시되지 않아 못 올린 사진도 새로 열면 이 기기에서 보이고, 되면 다시 올린다
    await page.addInitScript(() => { window.__denyPhotos = false; });
    await page.reload(); await page.waitForTimeout(3000);
    const again = await page.evaluate(() => ({ cal: !document.getElementById('cal').hidden, n: document.querySelectorAll('#calShots img').length, up: window.__fb.writes.filter((w) => /^set:fitness_photos\/u1\/shots\/\d{4}-\d\d-\d\d-(front|back)\|data,updated$/.test(w)).length }));
    await page.evaluate(() => { const w = calMon(dkey()); S.cal.checks[calAdd(w, -7)] = { front: 1 }; PH[calAdd(w, -7) + '-front'] = PH[w + '-front']; runS().log = { [calAdd(w, -7)]: 0 }; calUI(); });
    const wk = await page.evaluate(() => ({ t: document.getElementById('calTitle').textContent, n: document.querySelectorAll('#calWeeks button').length, prog: document.querySelectorAll('.prog button').length }));
    await page.click('#fbGo'); await page.waitForTimeout(500);
    const sent = api[api.length - 1].body;
    const okSent = sent.task === 'body' && sent.photos.map((p) => p.side + p.week + p.now).join() === 'front1false,front2true,back2true' && sent.photos.every((p) => /^data:image\/jpeg;base64,/.test(p.data)) && sent.trained.map((t) => t.days).join() === '1,0';
    const fb = await page.evaluate(() => ({ s: document.querySelector('.fb-sum').textContent, tags: [...document.querySelectorAll('.fb-ms em')].map((e) => e.textContent).join(), list: document.querySelectorAll('.fb-plan li').length }));
    const sets = () => page.evaluate(() => { const o = { quads: 0, shoulders: 0 }; S.days.forEach((d) => d.slots.forEach((x) => x && EX[x.id].p.slice(0, 1).forEach((m) => { if (m in o) o[m] += x.sets; }))); return o; });
    const a = await sets(); await page.click('#fbApply'); await page.waitForTimeout(150); const b = await sets();
    const done = await page.evaluate(() => S.bias.shoulders === 1 && S.bias.quads === -1 && !document.getElementById('fbApply') && !document.getElementById('fbGo') && /Plan updated/.test(document.getElementById('calFb').textContent));
    rec('F20 아래 툴바(운동·캘린더, Start 는 그 위) → 주별 화면(요일 7칸), 몸 사진 앞·뒤 저장(플랜 JSON 엔 사진 없음, 못 올리면 기기에 두고 다시 열 때 올림), 이전 주 사진과 함께 AI 에, 피드백 → Update my plan 이면 어깨 세트가 늘고 허벅지는 줄어듦',
      bar && open && shots.two && shots.r && shots.meta && shots.plan && /this device/.test(shots.note) && again.cal && again.n === 2 && again.up === 2 && wk.t === 'Week 2' && wk.n === 2 && wk.prog === 2 && okSent && fb.s === '어깨가 좋아졌어요.' && fb.tags === 'More sets,Fewer sets' && fb.list > 1 && b.shoulders > a.shoulders && b.quads < a.quads && done && !errors.length,
      { bar, open, shots, again, wk, okSent, fb, a, b, done, errors });
    await page.click('#calShots [data-del="back"]'); await page.waitForTimeout(300);
    const del = await page.evaluate(() => ({ w: window.__fb.writes.some((x) => /^del:fitness_photos\/u1\/shots\/.*-back$/.test(x)), n: document.querySelectorAll('#calShots img').length }));
    await page.click('#tabs [data-v="work"]'); await page.waitForTimeout(100);
    rec('F21 사진 지우기(계정에서도), 운동 탭으로 돌아오면 보드·Start 가 다시', del.w && del.n === 1 && await page.isVisible('#board') && await page.isVisible('#startBtn') && !errors.length, { del, errors });
    await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
