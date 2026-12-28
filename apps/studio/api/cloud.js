'use strict';
// Vercel serverless function: EP Music 의 Cloud = EP Music 이 회원 모두에게 주는 공식 소리. 읽기는 로그인한 회원 누구나, 올리기·지우기는 관리자만. 파일은 Firebase Storage 에 둔다.
// 서비스 계정 키 없이 그 사람의 로그인 토큰으로 Storage 를 부른다 → firebase/storage.rules 가 한 번 더 막는다. 브라우저에서 바로 부르지 않는 것은 버킷에 CORS 설정이 따로 필요해서다.
// Env vars (모두 optional):
//   ALLOWED_EMAILS            올릴 수 있는 관리자, 쉼표 구분 (기본 tcoaep@gmail.com). 바꾸면 firebase/storage.rules 의 이메일도 같이
//   FIREBASE_STORAGE_BUCKET   기본 whyhot-60910.firebasestorage.app
//   FIREBASE_STORAGE_URL      에뮬레이터 테스트용
//
// 저장 모양(파일마다 하나씩 올리면 1,000개가 넘어 느리고 쓰기 횟수도 든다):
//   music/<올린 관리자 uid>/<묶음>/<번호>       묶음 하나(한 번에 올린 것) = 파일들을 이어 붙인 긴 바이트열을 CHUNK 로 자른 조각
//   music/<올린 관리자 uid>/<묶음>/index.json   { v:1, files:[{ n:이름, d:폴더, p:묶음, o:시작, c:압축 크기, s:원래 크기, m:0 그대로 | 8 deflate }] }
//   목록이 묶음마다 따로라서 두 탭이 동시에 올려도 서로 덮어쓰지 않는다.
//
// GET                          → { files, chunk, admin }  (files 의 줄마다 u = 올린 관리자)
// GET  ?by=&pack=&n=&a=&b=     → 조각 n 의 a..b 바이트
// 관리자만: POST ?pack=&n= (바이너리) → 조각 저장, POST { action:'add', files } / { action:'del', files:[{u,p,o}] } → { files }

const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const ALLOWED = (process.env.ALLOWED_EMAILS || 'tcoaep@gmail.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET || 'whyhot-60910.firebasestorage.app';
const CHUNK = 4000000; // Vercel 함수는 본문을 4.5MB 까지만 받는다
const PACK = /^[a-z0-9]{8,24}$/, UID = /^[\w-]{1,128}$/;
const MAX_FILES = 20000;

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return { status: 401 };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  const u = r.ok ? ((await r.json()).users || [])[0] : null;
  if (!u || !UID.test(u.localId || '')) return { status: 401 };
  let email = u.emailVerified ? u.email : '';
  if (!email) {
    // SSO(커스텀 토큰) 로그인: 위에서 Google 이 토큰을 받아들였으니 페이로드의 클레임을 믿어도 된다.
    try { const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); if (c.sso_email && c.sso_email_verified) email = c.sso_email; } catch { /* 클레임 없음 */ }
  }
  return { uid: u.localId, token, admin: !!email && ALLOWED.includes(String(email).toLowerCase()) };
}

const int = (v, max) => { const n = typeof v === 'string' && /^\d+$/.test(v) ? +v : v; return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : -1; };
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f/\\|]/g, ' ').trim().slice(0, max) : '');
/* 화면이 보낸 파일 한 줄을 정해진 모양으로만 남긴다. 이상하면 null. */
function cleanFile(f) {
  if (!f || typeof f !== 'object' || !PACK.test(f.p)) return null;
  const x = { n: text(f.n, 200), d: text(f.d, 100), p: f.p, o: int(f.o, 4e9), c: int(f.c, 4e9), s: int(f.s, 4e9), m: f.m === 8 ? 8 : 0 };
  return x.n && x.o >= 0 && x.c > 0 && x.s > 0 ? x : null;
}

/* Firebase Storage REST (Firebase JS SDK 가 보내는 것과 같은 요청). */
const fail = (status, msg) => Object.assign(new Error(msg), { status });
function store({ token, admin }) {
  const root = `${process.env.FIREBASE_STORAGE_URL || 'https://firebasestorage.googleapis.com'}/v0/b/${BUCKET}/o`, home = 'music/';
  const at = (path) => `${root}/${encodeURIComponent(home + path)}`;
  const call = async (url, o = {}, none = false) => {
    const r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: `Firebase ${token}` } });
    if (r.ok) return r;
    const why = (await r.text().catch(() => '')).slice(0, 300);
    if (r.status === 404 && none) return null;
    console.error('storage', o.method || 'GET', r.status, why);
    // 관리자가 거절당하면 새 규칙을 아직 게시하지 않았다는 뜻. 회원이면 손님·정지 계정이거나 같은 이유라 화면은 이 브라우저 소리만 보여 준다
    if (r.status === 401 || r.status === 403) throw admin ? fail(503, 'Publish the latest Firebase Storage rules first.') : fail(403, 'Not allowed');
    if (r.status === 404 || r.status === 412) throw fail(503, 'Firebase Storage is not turned on yet.');
    throw fail(502, 'Cloud storage error');
  };
  return {
    get: (path, range) => call(`${at(path)}?alt=media`, { headers: range ? { Range: range } : {} }, true),
    async put(path, body, type) {
      const cut = `epm${Date.now()}${Math.random().toString(36).slice(2)}`;
      await call(`${root}?name=${encodeURIComponent(home + path)}`, {
        method: 'POST', headers: { 'X-Goog-Upload-Protocol': 'multipart', 'Content-Type': `multipart/related; boundary=${cut}` },
        body: Buffer.concat([Buffer.from(`--${cut}\r\nContent-Type: application/json; charset=utf-8\r\n\r\n${JSON.stringify({ name: home + path, contentType: type })}\r\n--${cut}\r\nContent-Type: ${type}\r\n\r\n`), body, Buffer.from(`\r\n--${cut}--`)]),
      });
    },
    del: (path) => call(at(path), { method: 'DELETE' }, true),
    async list(dir = '') { // 바로 아래 것들의 이름만
      const items = [], dirs = []; let page = '';
      do {
        const j = await (await call(`${root}?${new URLSearchParams({ prefix: home + dir, delimiter: '/', maxResults: '1000', ...(page ? { pageToken: page } : {}) })}`)).json();
        const cut = (home + dir).length;
        items.push(...(j.items || []).map((x) => x.name.slice(cut))); dirs.push(...(j.prefixes || []).map((x) => x.slice(cut).replace(/\/$/, '')));
        page = j.nextPageToken || '';
      } while (page);
      return { items, dirs };
    },
  };
}
/* 한 번에 몇 개씩만 나란히 */
async function many(list, fn, k = 12) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(k, list.length) }, async () => { while (i < list.length) { const n = i++; out[n] = await fn(list[n]); } }));
  return out;
}

async function readPack(st, u, p) {
  const r = await st.get(`${u}/${p}/index.json`); if (!r) return [];
  const j = await r.json();
  return (Array.isArray(j.files) ? j.files : []).map(cleanFile).filter((f) => f && f.p === p).map((f) => ({ ...f, u }));
}
async function readAll(st) {
  const who = (await st.list()).dirs.filter((d) => UID.test(d));
  const packs = (await many(who, async (u) => (await st.list(`${u}/`)).dirs.filter((d) => PACK.test(d)).map((p) => [u, p]))).flat();
  return (await many(packs, ([u, p]) => readPack(st, u, p))).flat();
}
async function writePack(st, u, p, files) {
  const dir = `${u}/${p}/`;
  if (files.length > MAX_FILES) throw fail(413, 'Too many files');
  if (files.length) return st.put(`${dir}index.json`, Buffer.from(JSON.stringify({ v: 1, files: files.map(({ u: _, ...f }) => f) })), 'application/json');
  // 파일이 하나도 안 남은 묶음은 조각까지 지워 자리를 비운다. 목록을 먼저 지워야 중간에 끊겨도 없는 소리가 보이지 않는다
  await st.del(`${dir}index.json`);
  await many((await st.list(dir)).items, (n) => st.del(dir + n));
}
const byPack = (files) => { const m = new Map(); for (const f of files) { const k = `${f.u}/${f.p}`; if (!m.has(k)) m.set(k, []); m.get(k).push(f); } return [...m.values()]; };
async function bodyBytes(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > CHUNK) return null; parts.push(c); }
  return Buffer.concat(parts);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const who = await verify(req);
    if (!who.uid) return res.status(who.status).json({ error: 'Not allowed' });
    if (req.method !== 'GET' && !who.admin) return res.status(403).json({ error: 'Not allowed' });
    const st = store(who), q = req.query || {};

    if (q.pack !== undefined) {
      const n = int(q.n, 100000);
      if (!PACK.test(q.pack) || n < 0) return res.status(400).json({ error: 'Bad request' });
      if (req.method === 'POST') {
        const body = await bodyBytes(req);
        if (!body || !body.length || body.length > CHUNK) return res.status(413).json({ error: 'Bad size' });
        await st.put(`${who.uid}/${q.pack}/${n}`, body, 'application/octet-stream');
        return res.status(200).json({ ok: true });
      }
      const a = int(q.a, CHUNK), b = int(q.b, CHUNK);
      if (req.method !== 'GET' || a < 0 || b <= a || !UID.test(q.by || '')) return res.status(400).json({ error: 'Bad request' });
      const r = await st.get(`${q.by}/${q.pack}/${n}`, `bytes=${a}-${b - 1}`);
      if (!r) return res.status(404).json({ error: 'Not found' });
      let buf = Buffer.from(await r.arrayBuffer());
      if (r.status !== 206) buf = buf.subarray(a, b); // Range 를 무시하고 조각을 통째로 준 경우
      if (buf.length !== b - a) return res.status(502).json({ error: 'Incomplete file' });
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=31536000, immutable'); // 묶음 번호는 다시 쓰지 않으니 한 번 받은 소리는 그 브라우저가 기억
      return res.status(200).send(buf);
    }

    if (req.method === 'GET') return res.status(200).json({ files: await readAll(st), chunk: CHUNK, admin: who.admin });
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST only' });
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
    const list = b && Array.isArray(b.files) ? b.files : [];
    if (!list.length || list.length > MAX_FILES) return res.status(400).json({ error: 'Bad request' });
    if (b.action === 'add') {
      const add = list.map(cleanFile);
      if (add.includes(null)) return res.status(400).json({ error: 'Bad request' });
      for (const files of byPack(add)) { const u = who.uid, { p } = files[0], old = await readPack(st, u, p), have = new Set(old.map((f) => f.o)); await writePack(st, u, p, [...old, ...files.filter((f) => !have.has(f.o))]); }
      return res.status(200).json({ files: await readAll(st) });
    }
    if (b.action === 'del') {
      if (list.some((f) => !f || !PACK.test(f.p) || !UID.test(f.u || ''))) return res.status(400).json({ error: 'Bad request' });
      for (const files of byPack(list)) { const { u, p } = files[0], gone = new Set(files.map((f) => f.o)); await writePack(st, u, p, (await readPack(st, u, p)).filter((f) => !gone.has(f.o))); }
      return res.status(200).json({ files: await readAll(st) });
    }
    return res.status(400).json({ error: 'Bad request' });
  } catch (e) {
    if (!e.status) console.error('cloud', e);
    return res.status(e.status || 502).json({ error: e.status ? e.message : 'Cloud storage error' });
  }
};
module.exports.CHUNK = CHUNK;
