// 행인·점원·요리사처럼 누구나 보게 되는 사람들의 옷·머리 메시(SDF 라 만드는 데 휴대폰에서 몇 초)를 미리 구워 data/people.bin 으로 만든다.
// js/geocache.js 가 첫 방문 때 이것을 먼저 찾는다. 판 = clothes·hair·sdf·look·v/folk.js 내용의 해시(geocache.js 와 같은 식).
//   node apps/world/tools/bake-people.cjs          Playwright 로 휴대폰 화면(?bakepeople)을 띄워 굽는다(1분쯤)
//   node apps/world/tools/bake-people.cjs --check  소스가 바뀌었는데 다시 굽지 않았으면 실패(scripts/check.sh)
const fs = require('fs'), path = require('path'), zlib = require('zlib'), http = require('http');
const APP = path.resolve(__dirname, '..'), OUT = path.join(APP, 'data/people.bin');
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const ver = hash(['clothes.js', 'hair.js', 'sdf.js', 'look.js', 'v/folk.js'].map((f) => fs.readFileSync(path.join(APP, 'js', f), 'utf8')).join('\n'));

if (process.argv.includes('--check')) {
  let have = null; try { const b = zlib.gunzipSync(fs.readFileSync(OUT)); have = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).ver; } catch {}
  if (have !== ver) { console.error(`people.bin 판 ${have} ≠ 소스 ${ver}: node apps/world/tools/bake-people.cjs`); process.exit(1); }
  process.exit(0);
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = http.createServer((q, r) => {
  const f = path.join(APP, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(APP)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); });
});
(async () => {
  await new Promise((r) => srv.listen(0, r)); const { chromium, devices } = require('playwright');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ ...devices['Galaxy S9+'], viewport: { width: 120, height: 240 } }); await ctx.addInitScript(() => localStorage.setItem('epw.look', '0000000000000000000006'));
  const p = await ctx.newPage(); await p.goto(`http://localhost:${srv.address().port}/index.html?enter&gfx=mid&t=13&bakepeople`);
  await p.waitForFunction(() => window.__world, null, { timeout: 90000 }); const first = await p.evaluate(() => [...window.__geoBake.keys()].filter((k) => !k.startsWith('npc:')));
  await p.waitForFunction(() => window.__world.street.people.length >= 10, null, { timeout: 120000, polling: 300 });
  const raw = await p.evaluate((first) => [...window.__geoBake].filter(([k]) => first.includes(k) || k.startsWith('npc:')).map(([k, o]) => ({ k, groups: o.groups, index: o.index && Array.from(o.index), attrs: Object.fromEntries(Object.entries(o.attrs).map(([n, a]) => [n, { z: a.size, d: Array.from(a.array) }])) })), first); // 들어올 때까지 쓰인 것(점원·요리사) + 행인의 합치고 줄인 메시. 행인만 쓰는 옷 원본은 뺀다
  await b.close(); srv.close();
  const chunks = []; let off = 0;
  const put = (buf) => { const o = off; chunks.push(buf); off += buf.length; return o; };
  const zz = (v) => (v << 1) ^ (v >> 31), planes = (vals, n) => { const b = Buffer.alloc(vals.length * n); vals.forEach((u, i) => { for (let k = 0; k < n; k++) b[k * vals.length + i] = (u >>> (8 * k)) & 255; }); return b; };
  const Q12 = 2047;
  const items = raw.sort((a, b) => (a.k < b.k ? -1 : 1)).map((g) => {
    const v = g.attrs.position.d.length / 3, it = { k: g.k, a: {}, v };
    for (const [n, { z, d }] of Object.entries(g.attrs)) {
      const bytes = n === 'normal' || n === 'color', a = (it.a[n] = { z, o: off });
      if (n === 'color') { let m = 0; for (const x of d) if (x > m) m = x; a.m = m || 1; }
      if (!bytes) { a.c = []; a.h = []; a.q = n === 'uv' ? 8191 : Q12; }
      for (let j = 0; j < z; j++) {
        const col = []; for (let i = 0; i < v; i++) col.push(d[i * z + j]);
        let p = 0;
        if (bytes) put(Buffer.from(col.map((x) => { const q = n === 'color' ? Math.round(Math.sqrt(Math.max(0, x) / a.m) * 255) : Math.round(x * 127) + 127, r = (q - p) & 255; p = q; return r; })));
        else { let lo = Infinity, hi = -Infinity; for (const x of col) { if (x < lo) lo = x; if (x > hi) hi = x; } const c = (lo + hi) / 2, h = (hi - lo) / 2 || 1; a.c.push(c); a.h.push(h); put(planes(col.map((x) => { const q = Math.round(((x - c) / h) * a.q), r = zz(q - p); p = q; return r; }), 2)); }
      }
    }
    if (g.index) { let p = 0; it.i = { n: g.index.length, o: put(planes(g.index.map((x) => { const r = zz(x - p); p = x; return r; }), 3)) }; }
    if (g.groups.length) it.g = g.groups.map((x) => [x.start, x.count, x.materialIndex]);
    return it;
  });
  const head = Buffer.from(JSON.stringify({ ver, items })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const gz = zlib.gzipSync(Buffer.concat([len, head, Buffer.alloc((4 - (head.length % 4)) % 4), ...chunks]), { level: 9 });
  fs.writeFileSync(OUT, gz); console.log(`people.bin ${items.length}개, ${(off / 1e6).toFixed(1)}MB → gzip ${(gz.length / 1e6).toFixed(2)}MB, 판 ${ver}`);
  if (process.argv.includes('-v')) for (const it of items) console.log(it.v, it.k.slice(0, 90));
})().catch((e) => { console.error(e); process.exit(1); });
