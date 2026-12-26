// EP Music Cloud 테스트용: 진짜 api/cloud.js 를 메모리 Blob 저장소 + 가짜 Google 토큰 확인으로 돌린다.
process.env.ALLOWED_EMAILS = 'me@x.com'; process.env.BLOB_READ_WRITE_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || 'fake';
const cloud = require('../../apps/studio/api/cloud.js');
const mem = new Map(); let tag = 0; const opts = { range: true, failPut: () => false };
cloud.useBlob({
  async put(path, body, o) {
    if (o.access !== 'private') throw new Error('must be private');
    if (opts.failPut(path)) throw new Error('storage down');
    const old = mem.get(path);
    if (old && !o.allowOverwrite) throw new Error('exists');
    if (o.ifMatch && (!old || old.etag !== o.ifMatch)) throw new Error('precondition');
    mem.set(path, { body: Buffer.from(body), etag: `"${++tag}"` }); return { url: path };
  },
  async get(path, o) {
    const x = mem.get(path); if (!x) return null;
    const m = opts.range && o.headers && /bytes=(\d+)-(\d+)/.exec(o.headers.Range);
    return { stream: new Response(m ? x.body.subarray(+m[1], +m[2] + 1) : x.body).body, headers: new Headers(m ? { 'content-range': 'x' } : {}), blob: { etag: 'W/' + x.etag } };
  },
  async list({ prefix }) { return { blobs: [...mem.keys()].filter((k) => k.startsWith(prefix)).map((url) => ({ url })), hasMore: false }; },
  async del(urls) { for (const u of urls) mem.delete(u); },
});
// 토큰은 'uid:email' 글자 그대로
const realFetch = global.fetch;
global.fetch = async (url, o) => {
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
