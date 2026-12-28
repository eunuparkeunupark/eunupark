// EP Music Cloud 테스트용: 진짜 api/cloud.js 를 메모리 Firebase Storage(REST) + 가짜 Google 토큰 확인으로 돌린다. 진짜 규칙·에뮬레이터는 firebase/test/storage.test.js.
process.env.ALLOWED_EMAILS = 'me@x.com';
const cloud = require('../../apps/studio/api/cloud.js');
const mem = new Map(); const opts = { range: true, failPut: () => false, down: 0 };
const ROOT = 'https://firebasestorage.googleapis.com/v0/b/whyhot-60910.firebasestorage.app/o';
async function storage(url, { method = 'GET', headers, body }) {
  const R = (b, status = 200) => new Response(b, { status }), u = new URL(url), admin = String(headers.Authorization).endsWith(':me@x.com');
  if (opts.down) return R('{}', opts.down);
  const path = url.startsWith(ROOT + '/') ? decodeURIComponent(u.pathname.split('/o/')[1]) : u.searchParams.get('name') || u.searchParams.get('prefix');
  if (!url.startsWith(ROOT) || !path.startsWith('music/') || (method !== 'GET' && !admin)) return R('{}', 403);
  if (method === 'POST') {
    if (opts.failPut(path)) return R('{}', 500);
    const cut = /boundary=(.+)$/.exec(headers['Content-Type'])[1], a = body.indexOf('\r\n\r\n', body.indexOf('\r\n--' + cut)) + 4;
    mem.set(path, Buffer.from(body.subarray(a, body.length - cut.length - 6))); return R('{}');
  }
  if (method === 'DELETE') return mem.delete(path) ? R(null, 204) : R('{}', 404);
  if (url.startsWith(ROOT + '/')) {
    const x = mem.get(path); if (!x) return R('{}', 404);
    const m = opts.range && /bytes=(\d+)-(\d+)/.exec(headers.Range); return m ? R(x.subarray(+m[1], +m[2] + 1), 206) : R(x);
  }
  const items = [], prefixes = new Set();
  for (const k of mem.keys()) if (k.startsWith(path)) { const i = k.indexOf('/', path.length); if (i < 0) items.push({ name: k }); else prefixes.add(k.slice(0, i + 1)); }
  return R(JSON.stringify({ items, prefixes: [...prefixes] }));
}
// 토큰은 'uid:email' 글자 그대로
const realFetch = global.fetch;
global.fetch = async (url, o) => {
  if (String(url).includes('firebasestorage')) return storage(String(url), o);
  if (!String(url).includes('identitytoolkit')) return realFetch(url, o);
  const [localId, email] = JSON.parse(o.body).idToken.split(':');
  return new Response(JSON.stringify(email ? { users: [{ localId, email, emailVerified: true }] } : {}), { status: email ? 200 : 400 });
};
async function call({ method = 'GET', url = '/api/cloud', headers = {}, body }) {
  const query = Object.fromEntries(new URL(url, 'http://x').searchParams), out = { status: 200, headers: {}, body: '' };
  if (body && /json/.test(headers['content-type'] || '')) body = JSON.parse(body);
  const res = { setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; }, status(s) { out.status = s; return res; }, json(j) { out.headers['content-type'] = 'application/json'; out.body = JSON.stringify(j); }, send(b) { out.body = b; } };
  await cloud({ method, headers, query, body }, res); return out;
}
module.exports = { call, mem, opts, CHUNK: cloud.CHUNK };
