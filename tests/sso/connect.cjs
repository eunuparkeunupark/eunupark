// Connect(옛 Diary + 옛 Connect 통합) SSO + 공통 셸(오른쪽 위 프로필·알림, + 버튼) + 작성기 브라우저 테스트
const { chromium } = require('playwright');
const { avatarInitial, gateShown, signOut } = require('./ui.cjs');
const { base, setup, U, SEED, loggedOutView, profileLoggedOut } = require('./connect-kit.cjs')(8771);
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whyconnect.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]); let F; // 올려 볼 파일들(C7 에서 만듦)
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/#/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'connect');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const bellBeforeAvatar = await page.evaluate(() => { const r = document.querySelector('.w-header-right'); const b = r && r.querySelector('#bell'), a = r && r.querySelector('.w-avatar'); return !!(b && a && (b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING)); });
    const fab = await page.evaluate(() => { const f = document.querySelector('.w-fab'); if (!f) return null; const s = getComputedStyle(f); const b = document.querySelector('#bar').getBoundingClientRect(), r = f.getBoundingClientRect(); return s.position === 'fixed' && s.right === '24px' && r.bottom <= b.top; });
    rec('C1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, diary_* 컬렉션',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && fb.writes.some(w => /diary_users\/u1/.test(w)) && !fb.writes.some(w => /:(users|posts)\//.test(w)) && !errors.length, { calls: fb.calls, writes: fb.writes, ini, errors });
    rec('C1b 알림 벨은 오른쪽 위 프로필 왼쪽, + 버튼은 오른쪽 아래(툴바 위)', bellBeforeAvatar && fab === true, { bellBeforeAvatar, fab });
    await signOut(page); await page.waitForTimeout(1000);
    const fb2 = await page.evaluate(() => window.__fb);
    rec('C2 로그아웃 → POST /api/logout + Firebase signOut, 로그인 게이트', reqs.includes('POST /api/logout') && fb2.calls.includes('signOut') && await loggedOutView(page), { reqs, calls: fb2.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } }, seed: SEED });
    await page.goto(base + '/#/u/jdavid'); await page.waitForTimeout(2500);
    const prof = await profileLoggedOut(page) && (await page.locator('.profile h1', { hasText: 'Johnson David' }).count()) === 1 && (await page.locator('.follow-btn').count()) === 0;
    const noBar = !(await page.locator('#bar').isVisible()) && !(await page.locator('.w-fab').isVisible());
    await page.locator('.p-chat').click(); await page.waitForTimeout(300);
    const prompt = await page.locator('.login-prompt').count() === 1;
    await page.keyboard.press('Escape');
    await page.goto(base + '/#/'); await page.waitForTimeout(800);
    const gated = await loggedOutView(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await page.locator('.w-gate-btn').click(); await nav; const url = new URL(page.url());
    rec('C3 세션 없음 → 프로필은 보이고(Follow·툴바 없음) Chat 을 누르면 로그인 창, 홈은 게이트, 게이트 버튼이 auth 로그인으로(return 포함)', prof && noBar && prompt && gated && url.origin + url.pathname === 'https://auth.eunupark.com/login' && url.searchParams.get('return') === base + '/#/' && !errors.length, { url: page.url(), prof, noBar, gated, prompt, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000);
    rec('C4 다른 곳에서 로그아웃 → 새로고침하면 로그인 게이트', await loggedOutView(s.page), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/#/'); await s.page.waitForTimeout(3500);
    rec('C5 인증 서버 장애 → 저장된 로그인 유지', (await s.page.locator('.w-avatar').count()) === 1 && !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8771/#/'); await page.waitForTimeout(2500);
    rec('C6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건)', reqs.length === 0, { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    const shot = require('./ui.cjs').shot;
    const entries = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fakedb') || '{}')).filter(([k]) => /^diary_entries\/[^/]+$/.test(k)).map(([k, v]) => ({ id: k.split('/')[1], ...v })));
    const post = async () => { const ti = page.locator('.c-title'); if (await ti.count() && !(await ti.inputValue())) await ti.fill('제목'); await page.locator('.composer button[type=submit]').click(); await page.waitForURL(/#\/e\/[^/]+$/, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(700); };
    await page.goto(base + '/#/'); await page.waitForTimeout(2500);
    await page.goto(base + '/#/new'); await page.waitForTimeout(1200);
    const form = await page.evaluate(() => ({ kids: [...document.querySelector('.c-fields').children].map((x) => x.className), add: document.querySelector('.c-addfile span:not(.ico)')?.textContent, any: !document.querySelector('.c-fields input[type=file]').accept && document.querySelector('.c-fields input[type=file]').multiple, picks: document.querySelectorAll('.composer .seg, .composer [role=radio]:not(.vis-row)').length }));
    await shot(page, 'connect-new');
    rec('C7 + 작성기 = 제목 + Add file(아무 파일, 여러 개) + 글 칸, 종류 고르기 없음', form.kids.join() === 'c-title,c-tiles-wrap,c-body' && form.add === 'Add file' && form.any && !form.picks, form);
    await page.locator('.composer button[type=submit]').click(); await page.waitForTimeout(200);
    const empty = await page.locator('.composer .form-error').textContent();
    await page.locator('textarea.c-body').fill('짧은 글'); await page.locator('.composer button[type=submit]').click(); await page.waitForTimeout(200); const still = page.url().endsWith('#/new');
    await page.locator('.c-title').fill('첫 글'); await page.locator('.c-title').press('Enter'); const toBody = await page.evaluate(() => document.activeElement.className === 'c-body' && location.hash === '#/new'); await post();
    const [t] = await entries();
    rec('C8 제목이 없으면 안 올라감, 제목에서 Enter 는 글 칸으로, 글만 쓰면 짧은 글(post)', /Add a title/.test(empty) && still && toBody && t.type === 'post' && t.title === '첫 글' && t.mood === 0 && t.body === '짧은 글' && !t.items && (await page.locator('.entry .badge').count()) === 0 && !errors.length, { empty, still, toBody, t, errors });

    // 사진 둘 + 음악 + PDF 를 한 글에
    const png = async (c) => Buffer.from((await page.evaluate((c) => { const k = document.createElement('canvas'); k.width = 640; k.height = 480; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 640, 480); x.fillStyle = '#fff'; x.beginPath(); x.arc(320, 240, 120, 0, 7); x.fill(); return k.toDataURL('image/png'); }, c)).split(',')[1], 'base64');
    const wav = Buffer.alloc(44 + 8000 * 2); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 16000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(16000, 40);
    F = { red: { name: 'red.png', mimeType: 'image/png', buffer: await png('#c96a5b') }, blue: { name: 'blue.png', mimeType: 'image/png', buffer: await png('#5b86c9') },
      song: { name: 'My song.wav', mimeType: 'audio/wav', buffer: wav }, pdf: { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') } };
    await page.goto(base + '/#/new'); await page.waitForTimeout(800);
    await page.locator('.c-fields input[type=file]').setInputFiles([F.red, F.song, F.pdf]);
    await page.locator('.c-tile .c-remove').nth(2).waitFor(); await page.locator('.c-fields input[type=file]').setInputFiles([F.blue]);
    await page.locator('.c-tile .c-remove').nth(3).waitFor(); await page.waitForTimeout(300);
    await page.locator('.c-title').fill('산책'); await page.locator('.c-itemcap').nth(0).fill('붉은 원\n두 번째 줄\n세 번째 줄'); await page.locator('.c-itemcap').nth(1).fill('돌아오며 들은 노래'); await page.locator('textarea.c-body').fill('오늘 찍은 사진이랑 노래'); await shot(page, 'connect-new-files'); await post();
    const m = (await entries()).find((e) => e.type === 'mixed');
    const shown = { photos: await page.locator('.entry .e-photo').count(), music: await page.locator('.entry .e-music').count(), file: await page.locator('.entry .e-file', { hasText: 'notes.pdf' }).count(), body: await page.locator('.entry .e-body').innerText().catch(() => ''), title: await page.locator('.entry .e-title').innerText(), caps: (await page.locator('.entry figcaption').allInnerTexts()).join('|'), order: await page.evaluate(() => { const y = (s) => document.querySelector('.entry ' + s).getBoundingClientRect().top; return y('.e-title') < y('.e-body') && y('.e-body') < y('.e-photo') && y('.e-photo') < y('figcaption') && y('.e-car figcaption') < y('.e-stats') && y('.e-music') < y('.e-stats'); }) };
    await shot(page, 'connect-entry');
    rec('C9 사진·음악·PDF 를 한 글에 섞어 올림(mixed, 순서대로), 파일마다 캡션과 본문·제목이 따로', !!m && m.items.map((x) => x.k).join('') === 'pafp' && m.thumbs.length === 4 && m.items[2].p0 === 1 && m.title === '산책' && m.caps?.length === 4 && m.caps[1] === '돌아오며 들은 노래' && m.body === '오늘 찍은 사진이랑 노래' && shown.title === '산책' && /^붉은 원\n두 번째 줄\n세 번째 줄\|돌아오며 들은 노래$/.test(shown.caps) && shown.order && shown.photos === 2 && shown.music === 1 && shown.file === 1 && /노래/.test(shown.body) && !errors.length, { items: m?.items, shown, errors });

    // 프로필: 종류만 뽑아 보기
    const uname = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb'))['diary_users/u1'].username);
    await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(1200); await shot(page, 'connect-all');
    const cardEl = page.locator('.grid a.media-card').first(), overAt = () => cardEl.locator('.over').evaluate((e) => { const c = getComputedStyle(e), n = c.backgroundColor.match(/[\d.]+/g); return { op: +c.opacity, text: e.innerText, grey: n[0] === n[1] && n[1] === n[2], blur: /blur/.test(c.backdropFilter) }; });
    await page.mouse.move(2, 2); await page.waitForTimeout(300); const off = await overAt(); await cardEl.hover(); await page.waitForTimeout(400); const on = await overAt(); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/connect-hover.png` });
    rec('C9a 사진 카드에 마우스를 대면 흐린 회색 위에 제목만', off.op === 0 && on.op === 1 && on.text.trim() === '산책' && on.grey && on.blur, { off, on });
    const film = await page.locator('.grid .card').evaluateAll((els) => els.map((c) => { const k = c.getBoundingClientRect(), p = c.querySelector('.film-pic').getBoundingClientRect(); return { t: c.querySelector('.film-title').textContent, d: c.querySelector('.film-date').textContent, n: [...c.querySelectorAll('.film-n')].map((x) => x.textContent).join(), side: Math.round(p.left - k.left), foot: Math.round(k.bottom - p.bottom), sq: Math.abs(p.width - p.height) < 1, bg: getComputedStyle(c).backgroundColor }; }));
    rec('C9q 카드 = 필름 사진: 흰 테두리, 굵은 아래쪽에 제목·날짜·좋아요·댓글 수', film.length === 2 && film.every((f) => f.t && /^[A-Z][a-z]{2} \d+, \d{4}$/.test(f.d) && f.n === '0,0' && f.side >= 8 && f.foot >= f.side * 4 && f.sq && f.bg === 'rgb(255, 255, 255)') && film[0].t === '산책', film);
    const chips = await page.locator('.chips .chip').evaluateAll((els) => els.map((e) => (e.innerText.trim() || !e.querySelector('svg') ? '글자' : e.getAttribute('aria-label')))); const all = await page.locator('.grid .card').count();
    const tap = async (k) => { await page.locator(`.chip[data-k="${k}"]`).click(); await page.waitForTimeout(250); };
    await tap('p'); const photos = await page.locator('.grid button.card img').count(); await shot(page, 'connect-photos');
    await page.locator('.grid button.card').first().click(); await page.waitForTimeout(500);
    const count1 = await page.locator('.viewer-count').textContent(); await shot(page, 'connect-photo-view');
    // 사진 뒤는 거의 검정, 캡처하려는 낌새(단축키·창이 초점을 잃음·앱을 벗어남)면 사진이 까맣게
    const black = () => page.evaluate(() => /brightness\(0\)/.test(getComputedStyle(document.querySelector('.viewer .on img')).filter));
    const fire = (type, init) => page.evaluate(([t, i]) => { window.dispatchEvent(i ? new KeyboardEvent(t, i) : new Event(t)); }, [type, init]);
    const guard = { dim: await page.evaluate(() => getComputedStyle(document.querySelector('.overlay')).backgroundColor), plain: await black() };
    await fire('blur'); guard.blur = await black(); await shot(page, 'connect-nocap'); await fire('focus'); guard.focus = await black();
    await fire('keydown', { key: 'Shift', shiftKey: true, metaKey: true }); guard.keys = await black(); await fire('pointerdown'); guard.click = await black();
    await fire('keyup', { key: 'PrintScreen' }); guard.prt = await black(); await fire('pointerdown');
    guard.menu = await page.evaluate(() => !document.querySelector('.viewer .on img').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
    await page.emulateMedia({ media: 'print' }); guard.print = await page.evaluate(() => getComputedStyle(document.querySelector('.viewer .on img')).visibility); await page.emulateMedia({ media: null });
    rec('C9h 사진을 크게 보면 뒤가 검고, 캡처하려 하면 사진이 까맣게(돌아오면 다시 보임), 우클릭 저장·인쇄 막음', guard.dim === 'rgba(0, 0, 0, 0.92)' && !guard.plain && guard.blur && !guard.focus && guard.keys && !guard.click && guard.prt && guard.menu && guard.print === 'hidden' && !errors.length, { guard, errors });
    await page.keyboard.press('ArrowRight'); const count2 = await page.locator('.viewer-count').textContent();
    await page.locator('.viewer .post-link').click(); await page.waitForTimeout(700); const toPost = page.url().endsWith('#/e/' + m.id) && !(await page.locator('.viewer').count());
    await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(1000);
    await tap('a'); const songs = await page.locator('.media-row .e-music', { hasText: 'My song' }).count(); await shot(page, 'connect-music');
    await page.locator('.media-row .e-play').click(); await page.waitForTimeout(600); const plays = await page.evaluate(() => /^blob:/.test(document.querySelector('.media-row audio')?.src || ''));
    await tap('f'); const files = await page.locator('.media-row .e-file').count();
    await tap('v'); const none = await page.locator('.empty').innerText(); await tap('t'); const texts = await page.locator('.grid .card').evaluateAll((els) => els.map((e) => e.getAttribute('href')).join()); await shot(page, 'connect-text'); await tap('');
    rec('C9b 프로필 아이콘 All·Photo·Video·Music·File·Text: 글에서 그 파일만 뽑아 봄, Text 는 글만 있는 글, 사진은 이어 넘기고 View post 로 그 글', chips.join() === 'All,Photo,Video,Music,File,Text' && texts === '#/e/' + t.id && all === 2 && photos === 2 && count1 === '1 / 2' && count2 === '2 / 2' && toPost && songs === 1 && plays && files === 1 && none === 'No videos yet' && !errors.length, { chips, all, photos, count1, count2, toPost, songs, plays, files, none, texts, errors });

    // 고치기: 글에 파일을 더하면 mixed, 섞은 글에서 음악을 빼면 그 조각만 지움
    await page.goto(base + '/#/e/' + t.id + '/edit'); await page.waitForTimeout(900);
    await page.locator('.c-fields input[type=file]').setInputFiles([F.pdf]); await page.locator('.c-tile .c-remove').waitFor(); await post();
    await page.goto(base + '/#/e/' + m.id + '/edit'); await page.waitForTimeout(900);
    await page.locator('.c-tile .c-remove').nth(1).click(); await post();
    const after = await page.evaluate(([a, b]) => { const d = JSON.parse(localStorage.getItem('__fakedb')); return { t: d['diary_entries/' + a], m: d['diary_entries/' + b], song: `diary_entries/${b}/media/0` in d, pdf: `diary_entries/${b}/media/1` in d, ph: [0, 1, 2, 3].filter((i) => `diary_entries/${b}/photos/${i}` in d).join('') }; }, [t.id, m.id]);
    rec('C9c 고치기: 글에 파일 더하기 → mixed, 음악 빼기 → 그 조각만 지우고 사진 자리 맞춤', after.t.type === 'mixed' && after.t.items[0].k === 'f' && after.t.body === '짧은 글' && after.m.caps.length === 3 && !after.m.caps[1] && after.m.items.map((x) => x.k).join('') === 'pfp' && !after.song && after.pdf && after.ph === '02' && !errors.length, { after: { ...after, t: { ...after.t, thumbs: 0 }, m: { ...after.m, thumbs: 0 } }, errors });

    // 날짜 따로 정하기: 보이는 날짜만 바뀌고 진짜 올린 때는 Original date 버튼으로
    const today = await page.evaluate(() => new Date().toLocaleDateString('en-CA'));
    await page.goto(base + '/#/e/' + t.id); await page.waitForTimeout(800); const plain = await page.locator('.orig-btn').count();
    await page.goto(base + '/#/new'); await page.waitForTimeout(900); const d0 = await page.locator('.c-date').inputValue();
    await page.locator('.c-title').fill('작년 여름'); await page.locator('textarea.c-body').fill('바다에 갔던 날'); await page.locator('.c-date').fill(''); await page.locator('.composer button[type=submit]').click(); await page.waitForTimeout(200); const noDate = await page.locator('.composer .form-error').textContent();
    await page.locator('.c-date').fill('2025-07-15'); await shot(page, 'connect-date'); await post();
    const dated = (await entries()).find((e) => e.title === '작년 여름');
    const label = await page.locator('.entry .e-date').innerText(); const ob = page.locator('.orig-btn'); const closed = await ob.innerText(); await ob.click(); const open = await ob.innerText(); await shot(page, 'connect-date-original');
    await page.goto(base + '/#/e/' + dated.id + '/edit'); await page.waitForTimeout(900); const kept = await page.locator('.c-date').inputValue(); await page.locator('.c-date').fill('2024-02-29'); await post();
    const re = (await entries()).find((e) => e.id === dated.id);
    const year = new Date().getFullYear();
    rec('C9p 글 날짜 정하기(기본 오늘, 고칠 때도), 진짜 올린 때는 그대로 · Original date 버튼으로 보임', !plain && d0 === today && /Check the date/.test(noDate) && dated.date === '2025-07-15' && Date.now() - dated.createdAt < 60000 && label === 'Jul 15, 2025' && closed === 'Original date' && new RegExp('^Posted .*' + year + '.*[AP]M$').test(open) && kept === '2025-07-15' && re.date === '2024-02-29' && re.createdAt === dated.createdAt && !errors.length, { plain, d0, today, noDate, dated, label, closed, open, kept, re: re.date, errors });
    await page.locator('.e-more .icon-btn').click(); page.once('dialog', (d) => d.accept()); await page.locator('.e-menu .danger').click(); await page.waitForTimeout(900);

    // 옛 종류 글도 같은 화면: 사진마다 캡션 있는 Photo, 제목 있는 Music, Video, Article
    await page.evaluate((ids) => { const d = JSON.parse(localStorage.getItem('__fakedb')); const th = d['diary_entries/' + ids].thumbs[0]; const u = 'u1'; const base = { uid: u, date: '2026-01-02', mood: 0, visibility: 'anyone', likes: 0, views: 0, comments: 0, body: '' };
      Object.assign(d, { 'diary_entries/9100000000001a': { ...base, seq: 11, type: 'photo', title: 'Old photos', thumbs: [th, th], caps: ['first', ''], body: 'first', createdAt: 5 },
        'diary_entries/9100000000002a': { ...base, seq: 12, type: 'music', title: 'Old track', thumbs: [], media: { mime: 'audio/mpeg', size: 10, parts: 1, dur: 61 }, createdAt: 4 },
        'diary_entries/9100000000003a': { ...base, seq: 13, type: 'video', title: 'Old video', thumbs: [th], w: 640, h: 480, media: { mime: 'video/mp4', size: 10, parts: 1, dur: 30 }, createdAt: 3 },
        'diary_entries/9100000000004a': { ...base, seq: 14, type: 'article', title: 'Old article', thumbs: [th], blocks: [{ side: 'left', html: '<b>hi</b>', photo: 0 }], body: 'hi', createdAt: 2 } });
      localStorage.setItem('__fakedb', JSON.stringify(d)); }, m.id);
    await page.goto('about:blank'); await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(2500); await shot(page, 'connect-old');
    const n = {}; for (const k of ['p', 'v', 'a', 'f']) { await tap(k); n[k] = await page.locator('.grid button.card, .media-row').count(); }
    await tap('v'); await page.locator('.grid button.card').click(); await page.waitForTimeout(400); const vbox = await page.locator('.viewer .e-video').boundingBox(); await page.keyboard.press('Escape'); await tap('');
    await page.goto(base + '/#/e/9100000000001a'); await page.waitForTimeout(700); const cap = await page.locator('.entry figcaption').allInnerTexts();
    await page.goto(base + '/#/e/9100000000001a/edit'); await page.waitForTimeout(700); const oldForm = [await page.locator('.c-title').inputValue(), await page.locator('.c-itemcap').count(), await page.locator('textarea.c-body').count()].join(), oldBody = await page.locator('textarea.c-body').inputValue();
    await page.locator('.c-title').fill('Old photos 2'); await post();
    await page.goto(base + '/#/e/9100000000004a/edit'); await page.waitForTimeout(700); const art = await page.locator('.is-article .rt').count(); await page.locator('.title-big').fill('Old article 2'); await post();
    const old = Object.fromEntries((await entries()).map((e) => [e.id, e]));
    rec('C9d 옛 Photo·Music·Video·Article 글도 뽑아 보기·고치기(제목·캡션 그대로)', JSON.stringify(n) === JSON.stringify({ p: 5, v: 1, a: 1, f: 2 }) && vbox.width > 500 && cap.join() === 'first' && oldForm === 'Old photos,2,1' && oldBody === '' && old['9100000000001a'].title === 'Old photos 2' && old['9100000000001a'].type === 'photo' && old['9100000000001a'].caps[0] === 'first' && art === 1 && old['9100000000004a'].title === 'Old article 2' && old['9100000000004a'].blocks[0].photo === 0 && !errors.length, { n, vbox, cap, oldForm, art, errors });

    // 사진 20장까지. 큰 썸네일이 많아도 글 문서(1MiB)에 들어가게 줄인다
    await page.goto(base + '/#/new'); await page.waitForTimeout(800);
    await page.locator('.c-fields input[type=file]').setInputFiles(Array.from({ length: 21 }, (_, i) => ({ ...(i % 2 ? F.blue : F.red), name: `p${i}.png` })));
    await page.locator('#toast', { hasText: 'Up to 20 in one post' }).waitFor({ timeout: 15000 }).catch(() => {}); const over = await page.locator('#toast', { hasText: 'Up to 20 in one post' }).count();
    await page.waitForTimeout(300); const full = [await page.locator('.c-tile .c-remove').count(), await page.locator('.c-add').count()].join(); await shot(page, 'connect-new-20'); await post();
    const big = (await entries()).find((e) => e.thumbs.length === 20); const bigPh = await page.evaluate((id) => Object.keys(JSON.parse(localStorage.getItem('__fakedb'))).filter((k) => k.startsWith(`diary_entries/${id}/photos/`)).length, big?.id);
    const grid = await page.locator('.entry .e-photo').count(); await shot(page, 'connect-entry-20');
    // 사진은 한 장씩: 첫 장 + 그 캡션, 버튼·키·밀기로 넘기면 캡션과 번호가 따라간다
    await page.evaluate((id) => { const d = JSON.parse(localStorage.getItem('__fakedb')); const e = d['diary_entries/' + id]; e.caps = e.thumbs.map((_, i) => (i === 2 ? '' : `cap ${i + 1}`)); e.body = '소개 글'; localStorage.setItem('__fakedb', JSON.stringify(d)); }, big?.id);
    await page.reload(); await page.locator('.entry .e-stage').waitFor(); await page.waitForTimeout(600);
    const car = () => page.evaluate(() => { const q = (s) => document.querySelector('.entry ' + s); const st = q('.e-stage').getBoundingClientRect(); const c = q('.e-car figcaption');
      const inView = [...document.querySelectorAll('.entry .e-slide')].map((s, i) => [i + 1, s.getBoundingClientRect()]).filter(([, b]) => b.right > st.left + 2 && b.left < st.right - 2).map(([i]) => i).join();
      return { inView, n: q('.e-count').textContent, cap: c.hidden ? '' : c.textContent, prev: !q('.e-nav.prev').hidden, next: !q('.e-nav.next').hidden, dot: [...document.querySelectorAll('.entry .e-dots i')].findIndex((x) => x.classList.contains('on')) + 1, y: Math.round(scrollY),
        order: q('.e-title').getBoundingClientRect().top < q('.e-body').getBoundingClientRect().top && q('.e-body').getBoundingClientRect().top < st.top && st.bottom <= c.getBoundingClientRect().top + (c.hidden ? 1e9 : 0) && c.getBoundingClientRect().bottom <= q('.e-stats').getBoundingClientRect().top }; });
    const c1 = await car(); await page.locator('.entry .e-nav.next').click(); await page.waitForTimeout(700); const c2 = await car(); await shot(page, 'connect-entry-swipe');
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700); const c3 = await car();
    await page.evaluate(() => { const t = document.querySelector('.entry .e-track-x'); t.dispatchEvent(new Event('pointerdown')); t.scrollTo({ left: t.clientWidth * 19, behavior: 'instant' }); }); await page.waitForTimeout(500); const c20 = await car();
    await page.locator('.entry .e-slide').nth(19).locator('.e-photo').click(); await page.waitForTimeout(300); const vc = await page.locator('.viewer-count').innerText(); await page.keyboard.press('Escape');
    const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500); const cm = await car(); await page.setViewportSize(vp); await page.waitForTimeout(300);
    await page.locator('.entry .e-stats button[aria-label=Comments]').click(); await page.waitForTimeout(300); const cmt = await page.locator('.entry .compose input').isVisible();
    rec('C9g 사진은 한 장씩 넘겨 봄: 제목·소개 글 → 첫 사진 → 그 사진의 글 → 좋아요·댓글, 버튼·키·밀기로 넘김', c1.inView === '1' && c1.n === '1 / 20' && c1.cap === 'cap 1' && !c1.prev && c1.next && c1.order && c2.inView === '2' && c2.n === '2 / 20' && c2.cap === 'cap 2' && c2.dot === 2 && c2.order && c2.y === c1.y && c3.inView === '3' && c3.cap === '' && c20.inView === '20' && c20.n === '20 / 20' && c20.cap === 'cap 20' && !c20.next && vc === '20 / 20' && cm.inView === '20' && cmt && !errors.length, { c1, c2, c3, c20, vc, cm, cmt, errors });
    await page.goto(base + `/#/e/${big?.id}/edit`); await page.waitForTimeout(1200); await page.evaluate(() => { window.__fb.writes.length = 0; }); await page.locator('.c-tile .c-remove').nth(19).click(); await post();
    const cut = await page.evaluate((id) => { const d = JSON.parse(localStorage.getItem('__fakedb')); return { n: d['diary_entries/' + id].thumbs.length, last: `diary_entries/${id}/photos/19` in d, eighteen: `diary_entries/${id}/photos/18` in d, wrote: window.__fb.writes.filter((w) => /^set:.*photos/.test(w)).length }; }, big?.id);
    const slim = await page.evaluate(async () => { const { slimThumbs } = await import('/image.js'); const k = document.createElement('canvas'); k.width = 520; k.height = 390; const x = k.getContext('2d'); const im = x.createImageData(520, 390); for (let i = 0; i < im.data.length; i++) im.data[i] = i % 4 === 3 ? 255 : Math.random() * 130 + 60; x.putImageData(im, 0, 0);
      const t = k.toDataURL('image/jpeg', 0.6); const out = await slimThumbs(Array(20).fill(t)); return { before: t.length * 20, after: out.reduce((n, y) => n + y.length, 0), jpeg: out.every((y) => y.startsWith('data:image/jpeg')), same: (await slimThumbs(['a', 'b'])).join('') === 'ab' }; });
    rec('C9e 사진 20장까지(21번째는 안내), 고칠 때는 바뀐 사진만, 썸네일 합은 문서 한도 안', over >= 1 && full === '20,0' && bigPh === 20 && grid === 20 && cut.n === 19 && !cut.last && cut.eighteen && cut.wrote === 0 && slim.before > 900000 && slim.after <= 900000 && slim.jpeg && slim.same && !errors.length, { over, full, bigPh, grid, cut, slim, errors });

    // 끌어서 순서 바꾸기(마우스): 새 글과 고치기
    await page.goto(base + '/#/new'); await page.waitForTimeout(800);
    await page.locator('.c-fields input[type=file]').setInputFiles([F.red, F.song, F.pdf, F.blue]); await page.locator('.c-tile .c-remove').nth(3).waitFor(); await page.waitForTimeout(300);
    const kinds = () => page.locator('.c-tile.item .c-slot').evaluateAll((els) => els.map((x) => x.className.slice(-1)).join(''));
    const mid = async (i) => { const b = await page.locator('.c-tile.item').nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const pull = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 6 }); };
    const start = await kinds(); const p0 = await mid(0), p2 = await mid(2);
    await pull(p0, p2); await page.waitForTimeout(250); const lifted = await page.locator('.c-tiles.sorting .c-tile.drag').count(); await shot(page, 'connect-reorder'); await page.mouse.up(); await page.waitForTimeout(250); const dragged = await kinds();
    const x3 = await page.locator('.c-tile .c-remove').nth(3).boundingBox(); await pull([x3.x + 14, x3.y + 14], p0); await page.mouse.up(); await page.waitForTimeout(250); const byX = await kinds();
    await pull(p0, p2); await page.keyboard.press('Escape'); await page.mouse.up(); const esc = await kinds();
    await post(); const so = (await entries()).find((e) => e.items?.map((x) => x.k).join('') === 'pafp');
    await page.goto(base + `/#/e/${so?.id}/edit`); await page.waitForTimeout(1000);
    await pull(await mid(3), await mid(0)); await page.mouse.up(); await page.waitForTimeout(250); await post();
    const so2 = (await entries()).find((e) => e.id === so?.id);
    rec('C9f 칸을 끌어 순서 바꾸기(마우스): 새 글·고치기 모두 저장, ✕ 를 잡고 끌어도 안 지움, Esc 취소', start === 'pafp' && lifted === 1 && dragged === 'afpp' && byX === 'pafp' && esc === 'pafp' && so2?.items.map((x) => x.k).join('') === 'ppaf' && so.thumbs[0] !== so.thumbs[3] && so2.thumbs[0] === so.thumbs[3] && so2.thumbs[1] === so.thumbs[0] && !errors.length, { start, lifted, dragged, byX, esc, so2: so2?.items, errors });
    await ctx.close(); }
  // 휴대폰: 진짜 터치(CDP)로 꾹 눌러 끌기, 그냥 밀면 화면이 넘어감, 아래 끝으로 끌면 저절로 넘어감
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const { page, errors } = await setup(ctx, { session: { value: U } });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const slide = async (a, b) => { for (let i = 1; i <= 8; i++) { await touch('touchMove', a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8); await page.waitForTimeout(16); } };
    await page.goto(base + '/#/new'); await page.waitForTimeout(2500);
    await page.locator('.c-fields input[type=file]').setInputFiles([F.red, ...Array.from({ length: 17 }, (_, i) => ({ ...F.blue, name: `b${i}.png` }))]); await page.locator('.c-tile .c-remove').nth(17).waitFor(); await page.waitForTimeout(400);
    const red = await page.locator('.c-tile.item img').first().getAttribute('src');
    const where = () => page.locator('.c-tile.item img').evaluateAll((els, r) => els.findIndex((x) => x.getAttribute('src') === r), red);
    const mid = async (i) => { const b = await page.locator('.c-tile.item').nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const top = () => page.evaluate(() => scrollY); const toTop = async () => { await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(200); };
    await toTop();
    const s = await mid(4); await touch('touchStart', ...s); await slide(s, [s[0], s[1] - 160]); const none = await page.locator('.sorting').count(); await touch('touchEnd'); await page.waitForTimeout(600); const swiped = await top(), still = await where();
    await toTop(); const a = await mid(0), b = await mid(2);
    await touch('touchStart', ...a); await page.waitForTimeout(400); const held = await page.locator('.c-tile.drag').count(); await slide(a, b); await page.waitForTimeout(250); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/connect-reorder-phone.png` }); const fixed = await top(); await touch('touchEnd'); await page.waitForTimeout(300); const at4 = await where();
    // 끄는 중에 화면을 돌리면 취소하고 그대로 둔다
    const t = await mid(2); await touch('touchStart', ...t); await page.waitForTimeout(400); await page.setViewportSize({ width: 700, height: 390 }); await page.waitForTimeout(300); await touch('touchMove', t[0], t[1] + 5); await page.waitForTimeout(100); const turned = await page.locator('.sorting').count(); await touch('touchEnd'); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400); await toTop(); const kept = await where();
    const c = await mid(2); await touch('touchStart', ...c); await page.waitForTimeout(400); await slide(c, [c[0], 834]); await page.waitForTimeout(1500); const auto = await top(); await touch('touchEnd'); await page.waitForTimeout(300); const far = await where();
    rec('C9g 휴대폰: 꾹 눌러 끌면 순서 이동(화면은 그대로), 그냥 밀면 화면이 넘어감, 아래 끝으로 끌면 저절로 넘어가 멀리도 옮김', swiped > 60 && !none && still === 0 && held === 1 && fixed === 0 && at4 === 2 && !turned && kept === 2 && auto > 60 && far > 10 && !errors.length, { swiped, none, still, held, fixed, at4, turned, kept, auto, far, errors });
    await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, api } = await setup(ctx, { session: { value: U }, seed: SEED });
    const shot = require('./ui.cjs').shot;
    const cur = () => page.locator('#bar a[aria-current="page"]').evaluateAll((els) => els.map((a) => a.dataset.k).join(','));
    await page.goto(base + '/#/'); await page.waitForTimeout(3000);
    const bar = await page.locator('#bar a').evaluateAll((els) => els.map((a) => `${a.getAttribute('aria-label')}:${a.textContent.trim()}:${!!a.querySelector('svg')}`));
    const atBottom = await page.evaluate(() => { const r = document.querySelector('#bar').getBoundingClientRect(); return Math.round(r.bottom) === innerHeight && r.width === document.documentElement.clientWidth; });
    const oldTabs = await page.evaluate(() => /Ancestry|Recommendation/.test(document.body.innerText) || !!document.querySelector('.tabs-top'));
    rec('C10 아래 툴바 Home·Today·Chat·Profile(아이콘만), 위 탭·Ancestry·Recommendation 없음', bar.join('|') === 'Home::true|Today::true|Chat::true|Profile::true' && atBottom && !oldTabs && await cur() === 'home', { bar, atBottom, oldTabs, cur: await cur() });
    const posts = await page.locator('.home-feed .entry .e-title').allInnerTexts();
    await shot(page, 'connect-home');
    rec('C10b 홈 = 사람들 글 최신순(공개 + 친구공개, 남의 나만 보기는 없음)', posts.join(',') === 'Morning walk,Friends only note', { posts });

    await page.locator('#bar [data-k="today"]').click(); await page.waitForTimeout(1200);
    const today = (await page.locator('.today .today-map').count()) === 1 && (await page.locator('.today-side .opt-chip', { hasText: '25M from me' }).count()) === 1 && (await page.locator('.consent').count()) === 1 && !/\bnull\b/.test(await page.locator('.today-side').innerText());
    const fits = await page.evaluate(() => document.querySelector('.today').getBoundingClientRect().bottom <= document.querySelector('#bar').getBoundingClientRect().top);
    await shot(page, 'connect-today');
    rec('C11 나뭇가지 = Today(지도·Range·공유 시작 카드, 툴바에 안 가림, + 없음)', today && fits && await cur() === 'today' && !(await page.locator('.w-fab').isVisible()), { today, fits, cur: await cur() });
    const nShare = () => api.filter((x) => x === 'POST /api/share').length;
    await page.locator('.consent .btn').click(); await page.locator('.loc-ask').waitFor(); await shot(page, 'connect-location-consent');
    await page.locator('.loc-ask .btn.secondary').click(); await page.waitForTimeout(300); const no = nShare();
    await page.locator('.consent .btn').click(); await page.locator('.loc-ask .btn:not(.secondary)').click(); await page.waitForTimeout(800);
    rec('C11b Start sharing → 위치 수집 동의 창, 취소하면 안 켜지고 동의하면 동의한 판을 담아 POST /api/share', no === 1 && nShare() === 3 && !(await page.locator('.loc-ask').count()), { no, api });

    await page.locator('#bar [data-k="home"]').click(); await page.waitForTimeout(1000);
    await page.locator('.home-feed .e-author').first().click(); await page.waitForTimeout(1500);
    const prof = page.url().endsWith('#/u/jdavid') && (await page.locator('.profile h1', { hasText: 'Johnson David' }).count()) === 1 && (await page.locator('.p-together', { hasText: 'Spent 52d 21h together' }).count()) === 1 && (await page.locator('.follow-btn').count()) === 0 && await cur() === '';
    const views = await page.locator('.view-tabs .view-btn').evaluateAll((els) => els.map((b) => b.dataset.k));
    await shot(page, 'connect-profile');
    rec('C12 글 위 프로필 → 그 사람 프로필(함께한 시간, 그리드·달력·공개한 Lists)', prof && views.join(',') === 'grid,calendar,lists', { prof, views, url: page.url() });

    await page.locator('.p-chat').click(); await page.waitForTimeout(1200);
    const room = page.url().endsWith('#/chat/jdavid') && (await page.locator('.chat-who', { hasText: 'Johnson David' }).count()) === 1 && await cur() === 'chat';
    await page.locator('.chat-form textarea').fill('안녕 <b>hi</b>'); await page.keyboard.press('Shift+Enter'); await page.keyboard.type('둘째 줄');
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const mine = await page.locator('.msg.mine .bubble').allInnerTexts();
    const bold = await page.locator('.bubble b').count();
    const chatDoc = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb'))['connect_chats/u1_u2']);
    const reply = (id, text) => page.evaluate(([id, text]) => { const at = Date.now(); window.__put('connect_chats/u1_u2/messages/' + id, { from: 'u2', text, at }); window.__put('connect_chats/u1_u2', { last: { text, from: 'u2' }, at }); }, [id, text]);
    await reply('r1', 'Hey! Lunch tomorrow?'); await page.waitForTimeout(500);
    const got = await page.locator('.msg:not(.mine) .bubble').allInnerTexts();
    const quiet = (await page.locator('#bar a.unread').count()) === 0;
    await shot(page, 'connect-chat');
    rec('C13 프로필의 Chat → 대화창, 보내기(HTML 은 글자로)·받기 실시간, 보고 있으면 읽음', room && mine.join() === '안녕 <b>hi</b>\n둘째 줄' && !bold && chatDoc.uids.join() === 'u1,u2' && got.join() === 'Hey! Lunch tomorrow?' && quiet, { room, mine, bold, chatDoc, got, quiet });
    // 첨부: + → 사진·음악·파일을 글과 함께, 새 말이 와도 재생은 이어짐, 원본은 조각, 지우면 조각도
    const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0x7d, 0, 0]), Buffer.from('WAVEfmt '), Buffer.from([16, 0, 0, 0, 1, 0, 1, 0, 0x40, 0x1f, 0, 0, 0x80, 0x3e, 0, 0, 2, 0, 16, 0]), Buffer.from('data'), Buffer.from([0, 0x7d, 0, 0]), Buffer.alloc(32000)]);
    const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 420; const g = c.getContext('2d'); g.fillStyle = '#7aa6c2'; g.fillRect(0, 0, 640, 420); g.fillStyle = '#f2c14e'; g.fillRect(80, 90, 260, 200); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
    const left = await page.evaluate(() => document.querySelector('.chat-add').getBoundingClientRect().right <= document.querySelector('.chat-form textarea').getBoundingClientRect().left);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.chat-add').click()]);
    await fc.setFiles([{ name: 'pic.png', mimeType: 'image/png', buffer: png }, { name: 'My song.wav', mimeType: 'audio/wav', buffer: wav }, { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]);
    await page.locator('.tray-x').nth(2).waitFor(); await page.locator('.chat-form textarea').fill('이거 들어봐'); await shot(page, 'connect-chat-tray');
    await page.locator('.chat-form [aria-label="Send"]:not([disabled])').click(); await page.locator('.msg.mine .bubble', { hasText: '이거 들어봐' }).waitFor({ timeout: 8000 }); await page.waitForTimeout(300);
    const sent = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fakedb')); const ks = Object.keys(d).filter((k) => /^connect_chats\/u1_u2\/messages\//.test(k)); return { kinds: ks.filter((k) => !k.includes('/media/') && d[k].file).map((k) => d[k].file.k).sort().join(''), parts: ks.filter((k) => /\/media\/0$/.test(k) && d[k].from === 'u1').length }; });
    const tray = await page.locator('.tray-item').count();
    await page.locator('.bubble-file.k-a .e-play').click(); await page.locator('.bubble-file audio').waitFor(); await page.evaluate(() => { const a = document.querySelector('.bubble-file audio'); a.loop = true; window.__a = a; return a.play(); });
    await page.evaluate(() => { const at = Date.now(); window.__put('connect_chats/u1_u2/messages/r1f', { from: 'u2', text: '', at, file: { k: 'p', mime: 'image/jpeg', size: 5, parts: 1, thumb: 'https://evil.example/x.png' } }); }); await reply('r1b', 'Nice!'); await page.waitForTimeout(500);
    const still = await page.evaluate(() => window.__a.isConnected && !window.__a.paused);
    const evil = await page.locator('.chat-body img[src^="http"]').count();
    await shot(page, 'connect-chat-files');
    await page.locator('.msg.mine .bubble-file.k-p').click(); await page.waitForTimeout(400); const big = /^data:image\/jpeg/.test(await page.locator('.viewer .on img').getAttribute('src')); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const before = await page.locator('.msg.mine .bubble-file').count();
    for (let i = before; i > 0; i--) { await page.locator('.msg.mine .msg-more').first().click(); page.once('dialog', (d) => d.accept()); await page.locator('.msg.picked .msg-del').click(); await page.waitForTimeout(250); }
    const rest = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('__fakedb'))).filter((k) => /^connect_chats\/.*\/media\//.test(k)).length);
    page.once('dialog', (d) => d.accept()); await page.locator('.msg.mine .bubble', { hasText: '이거 들어봐' }).click(); await page.locator('.msg.picked .msg-del').click(); await page.waitForTimeout(300);
    rec('C13a 채팅 첨부: 입력칸 왼쪽 + → 사진·음악·파일, 새 말이 와도 재생 이어짐, 크게 보기, 지우면 조각도, 바깥 그림 주소는 안 불러옴', left && sent.kinds === 'afp' && sent.parts === 3 && tray === 0 && still && !evil && big && before === 3 && rest === 0 && !errors.length, { left, sent, tray, still, evil, big, before, rest, errors });
    await page.locator('.msg.mine .bubble').click(); page.once('dialog', (d) => d.accept()); await page.locator('.msg.picked .msg-del').click(); await page.waitForTimeout(400);
    const gone = (await page.locator('.msg.mine').count()) === 0;
    page.once('dialog', (d) => d.accept()); await page.locator('.chat-more .icon-btn').click(); await page.locator('.chat-more .menu button', { hasText: 'Block' }).click(); await page.waitForTimeout(400);
    const blocked = (await page.locator('.chat-form').count()) === 0 && await page.evaluate(() => window.__fb.writes.includes('set:connect_blocks/u1/u/u2'));
    rec('C13b 내 말 지우기 · Block 하면 입력칸 없음', gone && blocked, { gone, blocked });

    await page.locator('#bar [data-k="home"]').click(); await page.waitForTimeout(600);
    await reply('r2', 'See you at noon'); await page.waitForTimeout(400);
    const dot = (await page.locator('#bar [data-k="chat"].unread').count()) === 1;
    await page.locator('#bar [data-k="chat"]').click(); await page.waitForTimeout(700);
    const row = await page.locator('.chat-row.unread').innerText().catch(() => '');
    await shot(page, 'connect-chats');
    await page.setViewportSize({ width: 390, height: 844 }); await page.locator('.chat-row').click(); await page.waitForTimeout(900);
    const phone = !(await page.locator('#bar').isVisible()) && !(await page.locator('.chat-list').isVisible()) && await page.evaluate(() => document.querySelector('.chat-foot').getBoundingClientRect().bottom <= innerHeight + 1);
    const read = (await page.locator('#bar a.unread').count()) === 0;
    await page.locator('.chat-back').click(); await page.waitForTimeout(500);
    const back = await page.locator('#bar').isVisible() && await page.locator('.chat-list').isVisible();
    await page.setViewportSize({ width: 1280, height: 720 });
    rec('C14 안 읽은 채팅 = 툴바 점 + 목록 강조, 휴대폰은 대화창만(툴바 숨김)·뒤로', dot && /Johnson David/.test(row) && /See you at noon/.test(row) && phone && read && back && !errors.length, { dot, row, phone, read, back, errors });

    // C13b 에서 David 를 차단해 둔 상태: 내 Lists·피드에서 빠지고, 풀면 돌아온다
    await page.goto(base + '/#/lists'); await page.waitForTimeout(1500);
    const hidden = (await page.locator('.list-row').count()) === 0 && await cur() === 'me';
    await page.goto(base + '/#/'); await page.waitForTimeout(1200);
    const feedHidden = !/Johnson David/.test(await page.locator('#app').innerText());
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fakedb')); delete d['connect_blocks/u1/u/u2']; localStorage.setItem('__fakedb', JSON.stringify(d)); });
    await page.reload(); await page.waitForTimeout(1000);
    await page.goto(base + '/#/lists'); await page.waitForTimeout(1500);
    await page.locator('.friend-btn').click(); await page.waitForTimeout(300);
    const friended = await page.evaluate(() => 'connect_friends/u1/u/u2' in JSON.parse(localStorage.getItem('__fakedb'))) && await cur() === 'me' && (await page.locator('.friend-btn').innerText()) === 'Friend';
    rec('C14c 차단한 사람은 Lists·피드에서 안 보이고, 풀면 돌아옴. Add friend → connect_friends 에 저장', hidden && feedHidden && friended, { hidden, feedHidden, friended });
    const lrow = page.locator('.list-row').first();
    const listOk = await cur() === 'me' && (await page.locator('.list-row').count()) === 1 && /Johnson David/.test(await lrow.innerText()) && /Spent 52d 21h together/.test(await lrow.innerText());
    await page.locator('.lists-top .switch').click(); await page.waitForTimeout(500);
    const pub = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb'))['diary_users/u1'].listPublic === true) && (await page.locator('.lists-top', { hasText: 'Shown on your profile' }).count()) === 1;
    await shot(page, 'connect-me');
    await page.locator('.list-row').first().click({ position: { x: 100, y: 30 } }); await page.waitForTimeout(1200);
    await page.locator('.p-actions .e-more .icon-btn').click(); await page.locator('.p-actions .menu button', { hasText: 'Report' }).click();
    await page.locator('.w-report input[value=spam]').check(); await page.locator('.w-report textarea').fill('ads'); await shot(page, 'connect-report');
    await page.locator('.w-report button[type=submit]').click(); await page.waitForTimeout(800);
    const rep = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fakedb')); return { r: Object.entries(d).filter(([k]) => k.startsWith('wae_reports/')).map(([, v]) => v), b: 'connect_blocks/u1/u/u2' in d, f: 'connect_friends/u1/u/u2' in d }; });
    rec('C14d 프로필 ⋯ → Report: wae_reports 에 남고 같이 차단(친구에서도 빠짐)', rep.r.length === 1 && rep.r[0].from === 'u1' && rep.r[0].target === 'u2' && rep.r[0].reason === 'spam' && rep.r[0].note === 'ads' && rep.b && !rep.f, rep);
    await page.locator('.w-report .w-btn', { hasText: 'OK' }).click();
    await page.goto(base + '/#/recs'); await page.waitForTimeout(800);
    rec('C14b Lists 는 내 프로필 안(Public 토글), 옛 #/lists·#/recs 주소도 이어짐', listOk && pub && await cur() === 'home' && /#\/$/.test(page.url()), { listOk, pub, url: page.url() });

    // 위 줄: 글자 로고 대신 C 하나, 검색창은 가운데(PC 는 화면 한가운데, 휴대폰은 C 와 오른쪽 버튼 사이를 채움)
    const top = () => page.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(); const s = b('#search'), l = b('.topbar .w-logo'), r = b('.w-header-right');
      const right = Math.min(...[...document.querySelectorAll('.w-header-right button')].map((e) => e.getBoundingClientRect()).filter((x) => x.width).map((x) => x.left));
      return { off: Math.round(s.left + s.width / 2 - innerWidth / 2), w: Math.round(s.width), gapL: Math.round(s.left - l.right), gapR: Math.round(right - s.right), logo: Math.round(l.width), word: getComputedStyle(document.querySelector('.topbar .w-logo-name')).display, over: document.documentElement.scrollWidth > innerWidth, r: r.width > 0 }; });
    const pc = await top(); await shot(page, 'connect-top'); await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(300); const ph = await top(); await shot(page, 'connect-top-phone'); await page.setViewportSize({ width: 1280, height: 720 });
    rec('C15a 위 줄: C 로고만, 검색창 가운데(PC·휴대폰)', pc.word === 'none' && pc.logo === 40 && Math.abs(pc.off) <= 1 && pc.w >= 400 && !pc.over && ph.logo === 36 && ph.w >= 120 && ph.gapL >= 8 && Math.abs(ph.gapL - ph.gapR) <= 1 && !ph.over, { pc, ph });

    await page.locator('#search-q').click(); await page.locator('#search-q').fill('park'); await page.locator('#search-q').press('Enter'); await page.waitForTimeout(800);
    const stabs = await page.locator('.chips .chip').evaluateAll((els) => els.map((e) => e.firstChild.textContent));
    rec('C15 위 가운데 검색창 → #/search, 탭 All/Users/Title/Content', /#\/search\?q=park$/.test(page.url()) && stabs.join(',') === 'All,Users,Title,Content' && !(await gateShown(page)) && !/\bnull\b/.test(await page.locator('.search-body').innerText()), { url: page.url(), stabs });

    await page.locator('.w-avatar').click(); await page.getByRole('menuitem', { name: 'Edit profile' }).first().click(); await page.waitForTimeout(400);
    const settings = (await page.locator('.settings h2', { hasText: 'Edit profile' }).count()) === 1 && (await page.getByRole('button', { name: 'Change photo' }).count()) === 1 && (await page.getByRole('button', { name: 'Delete my location history' }).count()) === 1;
    rec('C16 프로필 수정(사진·이름·소개·공개범위·댓글 + 위치 기록 지우기)', settings, {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U }, seed: SEED });
    await page.goto(base + '/#/'); await page.waitForTimeout(2500);
    const uname = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb') || '{}')['diary_users/u1']?.username);
    await page.goto(base + '/#/u/' + uname); await page.waitForTimeout(1200);
    const view = await page.evaluate(() => [...document.querySelectorAll('.view-tabs .view-btn')].map((b) => ({ k: b.dataset.k, text: b.textContent.trim(), svg: !!b.querySelector('svg'), bg: getComputedStyle(b).backgroundColor })));
    rec('C17 내 프로필 보기 전환 = 배경 없는 아이콘(글자 없음): 그리드·달력·Lists', view.map((v) => v.k).join(',') === 'grid,calendar,lists' && view.every((v) => !v.text && v.svg && v.bg === 'rgba(0, 0, 0, 0)') && !errors.length, { view, errors });
    // 오늘 칸이 Today 탭의 .today 스타일을 물려받아 화면만큼 커진 적이 있다
    await page.goto(base + '/#/u/jdavid'); await page.waitForTimeout(1200); // 글이 있어야 달력이 뜬다
    await page.locator('.view-btn[data-k=calendar]').click({ timeout: 5000 }); await page.waitForTimeout(400);
    for (let i = 0; i < 3 && !(await page.locator('.cal-cell.is-today').count()); i++) { await page.click('.cal-head [aria-label="Next month"]'); await page.waitForTimeout(400); } // 마지막 글이 있는 달부터 열려서 월초에는 지난달이 보인다
    const cal = await page.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }; const t = document.querySelector('.cal-cell.is-today'); const o = document.querySelector('.cal-cell:not(.blank):not(.is-today)'); return t && o && { today: r(t), other: r(o) }; });
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/connect-calendar.png' });
    rec('C17b 달력의 오늘 칸은 다른 날과 같은 크기', !!cal && Math.abs(cal.today[0] - cal.other[0]) <= 1 && Math.abs(cal.today[1] - cal.other[1]) <= 1, cal); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: { ...U, user: { ...U.user, handle: 'eunu.k' } } } });
    await page.goto(base + '/#/'); await page.waitForTimeout(2500); await page.locator('.w-avatar').click(); await page.getByRole('menuitem', { name: 'Edit profile' }).first().click();
    const row = await page.locator('.set-id').textContent(), link = await page.getAttribute('.set-id a', 'href'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/connect-edit.png' });
    await page.locator('.settings .field input').first().fill('은우'); await page.locator('.settings .field textarea').fill('안녕'); await page.locator('.settings [type=submit]').click(); await page.waitForTimeout(800);
    const db = await page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb') || '{}')['diary_users/u1']), sent = reqs.filter((x) => x.profile);
    rec('C18 프로필 수정: 이름은 EP 프로필(auth)로 보내고 소개는 Connect 에, 아이디는 보여 주고 바꾸기는 공통 설정으로', /^@.+Change$/.test(row) && link === 'https://eunupark.com/settings' && sent.length === 1 && sent[0].profile.name === '은우' && !('picture' in sent[0].profile) && db.bio === '안녕' && !errors.length, { row, link, sent, db, errors }); await ctx.close(); }
  // 지운 글은 세지 않음 · 지운 옛 글이 되살아나지 않음
  { const P = (id, seq, days) => ({ [`diary_entries/${id}`]: { uid: 'u1', type: 'post', seq, date: '2026-12-20', title: `글 ${seq}`, body: 'b', thumbs: [], mood: 0, visibility: 'anyone', likes: 0, views: 0, comments: 0, createdAt: Date.now() - days * 86400e3 } });
    const prof = { 'diary_users/u1': { username: 'eunu', name: '박은우', bio: '', avatar: null, accountType: 'anyone', commentPolicy: 'allowed', entryCount: 0, postCount: 8 }, 'diary_usernames/eunu': { uid: 'u1' } };
    const old = (id) => ({ [`connect_posts/${id}`]: { uid: 'u1', type: 'post', title: 'Old one', excerpt: 'x', blocks: [{ side: 'left', html: 'x' }], createdAt: Date.now() - 90 * 86400e3 } });
    const nums = (page) => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fakedb')); return Object.entries(d).filter(([k, v]) => /^diary_entries\/[^/]+$/.test(k) && v.uid === 'u1').map(([, v]) => [v.seq, v.title]).sort((a, b) => a[0] - b[0]).map((x) => x.join(' ')).join('|') + ' /' + d['diary_users/u1'].postCount; });
    const add = async (page, t) => { await page.goto(base + '/#/new'); await page.waitForTimeout(900); const no = await page.locator('.c-day b').innerText(); await page.locator('.c-title').fill(t); await page.locator('textarea.c-body').fill('b'); await page.locator('.composer [type=submit]').click(); await page.waitForURL(/#\/e\/[^/]+$/, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500); return no; };
    const del = async (page, id) => { await page.goto(base + '/#/e/' + id); await page.locator('.back').waitFor(); /* 준비될 때까지 옛 화면이 남아 있다 */ await page.locator('.e-more > button').click(); await page.locator('.e-menu .danger').click(); await page.waitForURL(/#\/u\//, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(900); };
    const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U }, seed: { ...SEED, ...prof, ...old('zz1'), ...P('8100000000001a', 8, 1), ...P('8100000000009a', 1, 20) } }); page.on('dialog', (d) => d.accept());
    await page.goto(base + '/#/'); await page.waitForTimeout(2500); const kept = await nums(page), home = (await page.locator('.home-feed').innerText()).match(/#\d+(?=\s)/g)?.join(); // 옛 글(zz1)은 전에 지운 것 → 안 가져옴. 홈에도 바로 새 번호
    const no3 = await add(page, '새 글'), a1 = await nums(page);
    await del(page, '8100000000001a'); const a2 = await nums(page); const no4 = await add(page, '그다음'), a3 = await nums(page);
    rec('C18b 지운 글은 번호에 안 셈: #1·#8 만 남으면 #1·#2, 가운데를 지우면 뒤가 당겨지고 다음 글은 이어서', no3 === '#3' && /#2/.test(home) && !/#8/.test(home) && a1 === '1 글 1|2 글 8|3 새 글 /3' && a2 === '1 글 1|2 새 글 /2' && no4 === '#3' && a3 === '1 글 1|2 새 글|3 그다음 /3' && !errors.length, { kept, home, no3, a1, a2, no4, a3, errors }); await ctx.close();
    const c2 = await browser.newContext(); const s2 = await setup(c2, { session: { value: U }, seed: { ...SEED, ...prof, 'diary_users/u1': { ...prof['diary_users/u1'], postCount: 0 }, ...old('zz1') } }), p2 = s2.page; p2.on('dialog', (d) => d.accept());
    await p2.goto(base + '/#/'); await p2.waitForTimeout(2500); const got = await nums(p2); await del(p2, 'cn_zz1'); const gone = await nums(p2); await p2.goto(base + '/#/'); await p2.reload(); await p2.waitForTimeout(2500); const later = await nums(p2);
    rec('C18c 옛 글 가져오기는 처음 온 사람만 한 번, 지우면 다시 안 옴(#1·#8 이던 사람에게도 안 옴)', kept === '1 글 1|2 글 8 /2' && got === '1 Old one /1' && gone === ' /0' && later === ' /0' && !s2.errors.length, { kept, got, gone, later, errors: s2.errors }); await c2.close(); }
  // 공개범위 다섯 단계: 글마다 · 프로필 · 친한 친구
  { const E = (id, v, x = {}) => ({ [`diary_entries/80000000000${id}`]: { uid: 'u2', type: 'post', seq: 9, date: '2026-12-20', title: '', body: `David ${v}`, thumbs: [], mood: 0, visibility: v, likes: 0, views: 0, comments: 0, createdAt: Date.now() - 3 * 86400e3, ...x } });
    const seed = { ...SEED, ...E('11a', 'members'), ...E('12a', 'close') };
    const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U }, seed });
    const shot = require('./ui.cjs').shot; const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('__fakedb')));
    const mine = async () => Object.entries(await db()).filter(([k, v]) => /^diary_entries\/[^/]+$/.test(k) && v.uid === 'u1').map(([k, v]) => ({ id: k.split('/')[1], ...v }));
    const feed = async () => { await page.goto(base + '/#/'); await page.reload(); await page.waitForTimeout(1800); return page.locator('#app').innerText(); };
    const f1 = await feed(); // David 의 회원 공개 글은 보이고, 친한 친구 글은 별을 받기 전이라 안 보임
    await page.evaluate(() => window.__put('connect_friends/u2/u/u1', { close: true })); const f2 = await feed();
    await page.goto(base + '/#/u/jdavid'); await page.waitForTimeout(1200); const p2 = await page.locator('.profile-body').innerText();
    rec('C19 홈·프로필: Members 글은 로그인하면, Close friends 글은 나를 친한 친구로 넣은 사람 것만', /David members/.test(f1) && !/David close/.test(f1) && /David close/.test(f2) && /David members/.test(p2) && /David close/.test(p2) && !/Secret/.test(f2 + p2), { f1, f2, p2 });

    const write = async (text, v) => { await page.goto(base + '/#/new'); await page.waitForTimeout(700); await page.locator('.c-title').fill('제목'); await page.locator('textarea.c-body').fill(text);
      if (v) { await page.locator('.vis-pick').click(); if (v === 'close') await shot(page, 'connect-vis-pick'); await page.locator(`.vis-menu [data-v=${v}]`).click(); }
      const label = await page.locator('.vis-pick').innerText(); await page.locator('.composer [type=submit]').click(); await page.waitForURL(/#\/e\/[^/]+$/, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(600); return label.trim(); };
    const l1 = await write('follows profile'), l2 = await write('for close', 'close'); await shot(page, 'connect-vis-entry');
    const [w2, w1] = [(await mine()).find((e) => e.body === 'for close'), (await mine()).find((e) => e.body === 'follows profile')];
    rec('C20 글쓰기: 그대로 두면 프로필대로, 고르면 이 글만(own)', l1 === 'Anyone' && l2 === 'Close friends' && w1.visibility === 'anyone' && !('own' in w1) && w2.visibility === 'close' && w2.own === true, { l1, l2, w1, w2 });

    await page.locator('.vis-btn').click(); await page.waitForTimeout(200); await shot(page, 'connect-vis-post'); await page.locator('.modal [data-v=only]').click(); await page.waitForTimeout(400);
    const quick = (await mine()).find((e) => e.id === w2.id).visibility === 'only' && /Only me/.test(await page.locator('.vis-btn').getAttribute('aria-label')) && (await page.locator('.modal').count()) === 0;
    await page.locator('.w-avatar').click(); await page.getByRole('menuitem', { name: 'Edit profile' }).first().click(); await page.waitForTimeout(300);
    await page.locator('.settings [data-v=members]').click(); await shot(page, 'connect-vis-profile'); await page.locator('.settings [type=submit]').click(); await page.waitForTimeout(900);
    const a = await mine(); const u1 = (await db())['diary_users/u1'];
    rec('C21 글 카드의 아이콘으로 바로 바꿈, 프로필을 바꾸면 따로 정한 글만 그대로', quick && u1.accountType === 'members' && a.find((e) => e.id === w1.id).visibility === 'members' && a.find((e) => e.id === w2.id).visibility === 'only', { quick, a, t: u1.accountType });

    await page.goto(base + `/#/e/${w2.id}/edit`); await page.waitForTimeout(900); const el = await page.locator('.vis-pick').innerText(); // 고치기: 지금 값이 보이고, 프로필과 같게로 되돌리기
    await page.locator('.vis-pick').click(); await page.locator('.vis-menu [data-v=profile]').click(); await page.locator('.composer [type=submit]').click(); await page.waitForTimeout(1000);
    const back = (await mine()).find((e) => e.id === w2.id);
    rec('C22 고치기에서 Same as profile 로 되돌리기', el.trim() === 'Only me' && back.visibility === 'members' && !back.own, { el, back });

    await page.goto(base + '/#/lists'); await page.waitForTimeout(1300); const star = page.locator('.list-row .close-btn');
    const before = await star.isVisible(); await page.locator('.friend-btn').click(); await page.waitForTimeout(200); await star.click(); await page.waitForTimeout(300);
    const st = (await db())['connect_friends/u1/u/u2']; await shot(page, 'connect-vis-lists'); await star.click(); await page.waitForTimeout(300); const st2 = (await db())['connect_friends/u1/u/u2'];
    rec('C23 Lists: 친구로 넣으면 별이 나오고, 별 = 친한 친구(다시 누르면 친구)', !before && st?.close === true && !!st2 && !st2.close && !errors.length, { before, st, st2, errors }); await ctx.close();

    // 로그인 안 함: 회원 공개 프로필·글은 로그인 버튼
    const c2 = await browser.newContext(); const s2 = await setup(c2, { session: { value: { user: null } }, seed: { ...SEED, 'diary_users/u2': { ...SEED['diary_users/u2'], accountType: 'members' }, ...E('11a', 'members'), 'diary_entries/8000000000001a': { ...SEED['diary_entries/8000000000001a'], visibility: 'members' } } });
    await s2.page.goto(base + '/#/u/jdavid'); await s2.page.waitForTimeout(2500); const out2 = await s2.page.locator('.profile-body').innerText(); await shot(s2.page, 'connect-vis-out');
    rec('C24 로그인 전에는 Members 글이 안 보이고 Sign in 버튼', /Sign in to see posts/.test(out2) && !/David members/.test(out2) && !s2.errors.length, { out2, e: s2.errors }); await c2.close(); }
  // 프로필 공유: 왼쪽 위 버튼 → 누가 볼 수 있는 링크인지 고르고 복사
  { const seed = { ...SEED, 'diary_entries/8000000000013a': { uid: 'u2', type: 'post', seq: 4, date: '2026-12-20', title: 'Close note', body: 'x', thumbs: [], mood: 0, visibility: 'close', likes: 0, views: 0, comments: 0, createdAt: Date.now() - 4 * 86400e3 } };
    delete seed['connect_friends/u2/u/u1'];
    const shot = require('./ui.cjs').shot; const ctx = await browser.newContext(); const { page, errors, api } = await setup(ctx, { session: { value: U }, seed });
    await page.addInitScript(() => { window.__copied = []; window.__shared = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true }); navigator.share = async (d) => { window.__shared.push(d.url); }; });
    await page.goto(base + '/#/'); await page.waitForTimeout(1800); await page.locator('#bar [data-k=me]').click(); await page.locator('.p-share').waitFor(); const myUrl = page.url();
    const at = await page.evaluate(() => { const b = document.querySelector('.p-share').getBoundingClientRect(), p = document.querySelector('.topbar .c-mark, .topbar .w-logo').getBoundingClientRect(), a = document.querySelector('.p-avatar').getBoundingClientRect(); return { left: b.left - p.left, w: b.width, h: b.height, above: b.top <= a.top + 2 && b.right < a.left }; });
    await shot(page, 'connect-share-button'); await page.locator('.p-share').click();
    const opts = await page.locator('.share-box .vis-row b').allInnerTexts(); const copy = page.locator('.share-btns .btn', { hasText: 'Copy link' });
    await copy.click(); const quiet = api.filter((x) => x === 'POST /api/link').length === 0;
    await page.locator('.share-box [data-v=friends]').click(); await page.waitForTimeout(300); await shot(page, 'connect-share'); await copy.click();
    await page.locator('.share-box [data-v=close]').click(); await page.waitForTimeout(300); await page.locator('.share-btns .btn', { hasText: 'Share' }).last().click();
    await page.locator('.share-box .link-btn').click(); await page.waitForTimeout(300); await copy.click(); await page.waitForTimeout(100);
    const got = await page.evaluate(() => ({ c: window.__copied, s: window.__shared })); const k = (s) => `${myUrl}?k=${s.padEnd(22, '0')}`;
    rec('C25 내 프로필 왼쪽 위 공유 버튼 → Everyone·Friends·Close friends 링크를 골라 복사·공유, Reset link 로 새 링크', Math.abs(at.left) < 1 && at.w === 36 && at.h === 36 && at.above && opts.join() === 'Everyone,Friends,Close friends' && quiet && JSON.stringify(got) === JSON.stringify({ c: [myUrl, k('Fold'), k('Cnew')], s: [k('Cold')] }), { at, opts, quiet, got, myUrl });
    await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(200); await shot(page, 'connect-share-phone'); const over = await page.evaluate(() => { const m = document.querySelector('.modal'); return m.scrollWidth > m.clientWidth || document.documentElement.scrollWidth > innerWidth; });
    await page.keyboard.press('Escape'); await page.setViewportSize({ width: 1280, height: 720 });

    await page.goto(base + '/#/u/jdavid'); await page.waitForTimeout(1200); const before = await page.locator('.profile-body').innerText();
    await page.goto(base + '/#/u/jdavid?k=' + 'bad'.padEnd(22, '0')); await page.locator('.p-invite', { hasText: 'no longer works' }).waitFor(); await page.waitForTimeout(500); const bad = [page.url(), await page.locator('.profile-body').innerText()];
    await page.goto(base + '/#/u/jdavid?k=' + 'K2'.padEnd(22, '0')); await page.waitForTimeout(1500); const after = await page.locator('.profile-body').innerText(); const said = await page.locator('#toast').innerText();
    await page.locator('.p-share').click(); const theirs = (await page.locator('.share-box .vis-row').count()) === 0 && /#\/u\/jdavid$/.test(await page.locator('.share-url').inputValue()); await shot(page, 'connect-share-theirs'); const at2 = page.url();
    await page.keyboard.press('Escape'); await page.goto(base + '/#/'); await page.waitForTimeout(1200); const home = /Close note/.test(await page.locator('#app').innerText());
    rec('C26 남의 공유 링크를 열면 그 단계 글이 프로필과 홈에 보이고 주소에서 열쇠가 사라짐, 끊긴 링크는 안내, 남의 프로필은 주소만 공유', !over && !/Close note/.test(before + bad[1]) && bad[0].endsWith('#/u/jdavid') && /Close note/.test(after) && /Close friends posts/.test(said) && at2.endsWith('#/u/jdavid') && theirs && home && !errors.length, { over, before, bad, after, said, url: at2, theirs, home, errors }); await ctx.close();

    // 게시된 규칙이 친구·친한 친구 글을 거절해도(목록·글 모두) 서버가 다시 확인해서 보여 준다. 서버까지 안 되면 숨기지 않고 알린다
    { const c3 = await browser.newContext(); const s3 = await setup(c3, { session: { value: U }, seed }); await s3.page.addInitScript(() => { window.__deny = ['friends', 'close']; }); const app = () => s3.page.locator('#app').innerText();
      await s3.page.goto(base + '/#/u/jdavid?k=' + 'K2'.padEnd(22, '0')); await s3.page.locator('.grid a', { hasText: 'Close note' }).waitFor({ timeout: 6000 }).catch(() => {}); const list = await app();
      await s3.page.goto(base + '/#/e/8000000000013a'); await s3.page.reload(); await s3.page.locator('.entry .e-title', { hasText: 'Close note' }).waitFor({ timeout: 6000 }).catch(() => {}); const one = await app();
      await s3.page.goto(base + '/#/'); await s3.page.reload(); await s3.page.waitForTimeout(1500); const feed = await app();
      await s3.page.route('**/api/see', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' })); await s3.page.goto(base + '/#/u/jdavid'); await s3.page.reload(); await s3.page.locator('.profile h1').waitFor(); await s3.page.waitForTimeout(500); const down = await s3.page.locator('.p-invite').innerText().catch(() => '');
      rec('C28 규칙이 친한 친구 글 읽기를 거절해도 링크로 들어온 사람에게 프로필·글·홈에 다 보이고, 서버도 안 되면 알려 줌', [list, one, feed].every((t) => /Close note/.test(t)) && /didn’t load/.test(down) && !s3.errors.length, { list: list.slice(0, 300), one: one.slice(0, 200), feed: feed.slice(0, 200), down, errors: s3.errors }); await c3.close(); }

    const c2 = await browser.newContext(); const s2 = await setup(c2, { session: { value: { user: null } }, seed }); const link = base + '/#/u/jdavid?k=' + 'K2'.padEnd(22, '0'); let to = '';
    s2.page.on('request', (r) => { if (r.url().includes('/login')) to = new URL(r.url()).searchParams.get('return') || ''; });
    await s2.page.goto(link); await s2.page.locator('.p-invite').waitFor(); await shot(s2.page, 'connect-share-out'); const kept = s2.page.url() === link; await s2.page.locator('.p-invite .btn').click(); await s2.page.waitForTimeout(800);
    rec('C27 로그인 전에 공유 링크를 열면 Sign in 안내, 로그인하고 같은 링크로 돌아옴', kept && to === link && !s2.api.includes('POST /api/link'), { kept, to, api: s2.api }); await c2.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
