'use strict';
// Vercel serverless function: EP Music 의 Cloud(내 소리 파일 보관함). 파일은 비공개 Vercel Blob 저장소에 두고, 허용된 계정이 자기 것만 읽고 쓴다.
// Env vars:
//   BLOB_READ_WRITE_TOKEN 또는 BLOB_STORE_ID   Vercel → Storage 에서 Blob(Private) 저장소를 studio 프로젝트에 연결하면 저절로 생긴다. 없으면 503.
//   ALLOWED_EMAILS                             optional, 쉼표 구분 (기본 tcoaep@gmail.com)
//
// 저장 모양(무료 저장소는 쓰기 횟수가 한 달 2천 번이라 파일마다 하나씩 올리지 않는다):
//   music/<uid>/index.json      { v:1, files:[{ n:이름, d:폴더, p:묶음, o:시작, c:압축 크기, s:원래 크기, m:0 그대로 | 8 deflate }] }
//   music/<uid>/<묶음>/<번호>   묶음 하나 = 파일들을 이어 붙인 긴 바이트열을 CHUNK 로 자른 조각
//
// GET                          → { files, chunk }
// GET  ?pack=&n=&a=&b=         → 조각 n 의 a..b 바이트
// POST ?pack=&n=  (바이너리)   → 조각 저장
// POST { action:'add', files } / { action:'del', files:[{p,o}] } → { files }

const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const ALLOWED = (process.env.ALLOWED_EMAILS || 'tcoaep@gmail.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const CHUNK = 4000000; // Vercel 함수는 본문을 4.5MB 까지만 받는다
const PACK = /^[a-z0-9]{8,24}$/;
const MAX_FILES = 20000;

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return { status: 401 };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  const u = r.ok ? ((await r.json()).users || [])[0] : null;
  if (!u || !/^[\w-]{1,128}$/.test(u.localId || '')) return { status: 401 };
  let email = u.emailVerified ? u.email : '';
  if (!email) {
    // SSO(커스텀 토큰) 로그인: 위에서 Google 이 토큰을 받아들였으니 페이로드의 클레임을 믿어도 된다.
    try { const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); if (c.sso_email && c.sso_email_verified) email = c.sso_email; } catch { /* 클레임 없음 */ }
  }
  if (!email || !ALLOWED.includes(String(email).toLowerCase())) return { status: 403 };
  return { uid: u.localId };
}

const int = (v, max) => { const n = typeof v === 'string' && /^\d+$/.test(v) ? +v : v; return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : -1; };
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f/\\|]/g, ' ').trim().slice(0, max) : '');
/* 화면이 보낸 파일 한 줄을 정해진 모양으로만 남긴다. 이상하면 null. */
function cleanFile(f) {
  if (!f || typeof f !== 'object' || !PACK.test(f.p)) return null;
  const x = { n: text(f.n, 200), d: text(f.d, 100), p: f.p, o: int(f.o, 4e9), c: int(f.c, 4e9), s: int(f.s, 4e9), m: f.m === 8 ? 8 : 0 };
  return x.n && x.o >= 0 && x.c > 0 && x.s > 0 ? x : null;
}

let blobApi = null;
const blob = () => blobApi || (blobApi = require('@vercel/blob'));
const useBlob = (b) => { blobApi = b; }; // 테스트용

async function readIndex(uid) {
  const r = await blob().get(`music/${uid}/index.json`, { access: 'private', useCache: false });
  if (!r) return { files: [], etag: null };
  const j = JSON.parse(await new Response(r.stream).text());
  return { files: (Array.isArray(j.files) ? j.files : []).map(cleanFile).filter(Boolean), etag: String(r.blob.etag || '').replace(/^W\//, '') || null, had: true };
}
/* 읽고 고쳐 쓰기. 그 사이 다른 탭이 썼으면(etag 다름) 새로 읽어 다시 한다. */
async function editIndex(uid, fn) {
  for (let i = 0; ; i++) {
    const { files, etag, had } = await readIndex(uid), next = fn(files);
    if (next.length > MAX_FILES) throw Object.assign(new Error('Too many files'), { status: 413 });
    try {
      await blob().put(`music/${uid}/index.json`, JSON.stringify({ v: 1, files: next }), {
        access: 'private', contentType: 'application/json', cacheControlMaxAge: 60, allowOverwrite: !!had, ...(etag && i < 2 ? { ifMatch: etag } : {}),
      });
      return { files: next, was: files };
    } catch (e) { if (i >= 2) throw e; }
  }
}
async function dropPack(uid, pack) {
  let cursor;
  do {
    const r = await blob().list({ prefix: `music/${uid}/${pack}/`, cursor });
    if (r.blobs.length) await blob().del(r.blobs.map((b) => b.url));
    cursor = r.hasMore ? r.cursor : null;
  } while (cursor);
}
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
    if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) return res.status(503).json({ error: 'No Blob store connected' });
    const { uid } = who, q = req.query || {};

    if (q.pack !== undefined) {
      const n = int(q.n, 100000);
      if (!PACK.test(q.pack) || n < 0) return res.status(400).json({ error: 'Bad request' });
      const path = `music/${uid}/${q.pack}/${n}`;
      if (req.method === 'POST') {
        const body = await bodyBytes(req);
        if (!body || !body.length || body.length > CHUNK) return res.status(413).json({ error: 'Bad size' });
        await blob().put(path, body, { access: 'private', contentType: 'application/octet-stream', allowOverwrite: true });
        return res.status(200).json({ ok: true });
      }
      const a = int(q.a, CHUNK), b = int(q.b, CHUNK);
      if (req.method !== 'GET' || a < 0 || b <= a) return res.status(400).json({ error: 'Bad request' });
      const r = await blob().get(path, { access: 'private', headers: { Range: `bytes=${a}-${b - 1}` } });
      if (!r || !r.stream) return res.status(404).json({ error: 'Not found' });
      let buf = Buffer.from(await new Response(r.stream).arrayBuffer());
      if (!r.headers.get('content-range')) buf = buf.subarray(a, b); // Range 를 무시하고 조각을 통째로 준 경우
      if (buf.length !== b - a) return res.status(502).json({ error: 'Incomplete file' });
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).send(buf);
    }

    if (req.method === 'GET') return res.status(200).json({ files: (await readIndex(uid)).files, chunk: CHUNK });
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST only' });
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
    const list = b && Array.isArray(b.files) ? b.files : [];
    if (!list.length || list.length > MAX_FILES) return res.status(400).json({ error: 'Bad request' });
    const at = (f) => `${f && f.p}:${f && f.o}`;
    if (b.action === 'add') {
      const add = list.map(cleanFile);
      if (add.includes(null)) return res.status(400).json({ error: 'Bad request' });
      const { files } = await editIndex(uid, (old) => { const have = new Set(old.map(at)); return [...old, ...add.filter((f) => !have.has(at(f)))]; });
      return res.status(200).json({ files });
    }
    if (b.action === 'del') {
      const gone = new Set(list.map(at));
      const { files, was } = await editIndex(uid, (old) => old.filter((f) => !gone.has(at(f))));
      // 파일이 하나도 안 남은 묶음은 조각까지 지워 자리를 비운다
      const left = new Set(files.map((f) => f.p));
      for (const p of new Set(was.map((f) => f.p))) if (!left.has(p)) await dropPack(uid, p);
      return res.status(200).json({ files });
    }
    return res.status(400).json({ error: 'Bad request' });
  } catch (e) {
    console.error('cloud', e);
    return res.status(e.status || 502).json({ error: e.status ? e.message : 'Cloud storage error' });
  }
};
module.exports.useBlob = useBlob;
module.exports.CHUNK = CHUNK;
