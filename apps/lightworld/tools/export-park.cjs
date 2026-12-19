// EP World 가운데 공원(울타리 안) 배치를 3D 맵에서 그대로 뽑아 data/park.json 으로 쓴다(Light World 2D 지도용).
// 손으로 다시 적지 않으려고 EP World 를 브라우저로 띄워 window.__world.map 을 읽는다.
// 쓰기: node apps/lightworld/tools/export-park.cjs   (Playwright 필요, EP World 를 고치면 다시 돌린다)
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../../world'), OUT = path.join(__dirname, '../data/park.json');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.txt': 'text/plain' };

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, u.endsWith('/') ? u + 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  page.on('pageerror', (e) => console.error('page:', e.message));
  await page.goto(`http://127.0.0.1:${port}/?enter&lite&nop2p`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__world?.map?.benches?.length, null, { timeout: 600000, polling: 1000 });
  await page.waitForFunction(() => window.__world?.bikes?.list?.length, null, { timeout: 600000, polling: 1000 }); // 자전거는 로비 뒤에 지어짐
  await page.waitForTimeout(3000);
  const data = await page.evaluate(async () => {
    const m = window.__world.map, P = m.park, r2 = (v) => Math.round(v * 100) / 100;
    const inPark = (x, z, e = 0) => x > P.x0 - e && x < P.x1 + e && z > P.z0 - e && z < P.z1 + e;
    const imp = (f) => import(new URL('./js/' + f, location.href).href);
    const [court, concert, golf, swings, board, proj, notice, bd, bx, mapM] = await Promise.all(['court.js', 'concert.js', 'golf.js', 'swings.js', 'board.js', 'projector.js', 'notice.js', 'games/badminton.js', 'games/boxing.js', 'map.js'].map(imp));
    const pt = (o) => ({ x: r2(o.x), z: r2(o.z) });
    const G = golf.GOLF, CW = G.w / 3, CD = G.d / 3; // golf.js 의 cell() 과 같은 칸 배치
    const toW = (i, [lx, lz]) => { const row = Math.floor(i / 3), c = i % 3, col = row % 2 ? 2 - c : c; return [r2(G.x - G.w / 2 + CW * (col + 0.5) + (row % 2 ? -1 : 1) * lx), r2(G.z - G.d / 2 + CD * (row + 0.5) + lz)]; };
    return {
      park: P, plaza: m.plaza, deskArea: m.deskArea,
      fountain: { x: m.fountain.x, z: m.fountain.z, rIn: m.fountain.rIn, rim: m.fountain.rim, pillar: m.fountain.pillar },
      pond: { x: m.pond.x, z: m.pond.z, rx: m.pond.rx, rz: m.pond.rz, rim: m.pond.rim },
      loop: { ...mapM.LOOP, w: mapM.LOOP_W }, sports: mapM.SPORTS, futsal: mapM.FUTSAL,
      paths: m.paths.filter((p) => !p.am && p.pts.some(([x, z]) => inPark(x, z))).map((p) => ({ w: p.w, pts: p.pts.map(([x, z]) => [r2(x), r2(z)]) })),
      benches: m.benches.filter((b) => inPark(b.x, b.z)).map((b) => ({ x: r2(b.x), z: r2(b.z), ry: r2(b.ry), chair: !!b.chair, seats: b.seats.map((s) => ({ id: s.id, x: r2(s.x), z: r2(s.z) })) })),
      desks: m.desks.map(pt),
      lamps: m.lamps.filter((l) => inPark(l.x, l.z)).map(pt),
      trees: m.trees.filter((t) => inPark(t.position.x, t.position.z)).map((t) => ({ x: r2(t.position.x), z: r2(t.position.z), r: r2(t.userData.r), k: t.userData.kind })),
      beds: m.beds.filter((b) => inPark(b.x, b.z)).map((b) => ({ x: r2(b.x), z: r2(b.z), r: r2(b.r), f: b.flowers.map((f) => [r2(f.x - b.x), r2(f.z - b.z), f.c]) })),
      colliders: m.colliders.filter((c) => inPark(c.x, c.z, 0.5) && !c.bench).map((c) => ({ x: r2(c.x), z: r2(c.z), r: r2(c.r), ...(c.k ? { k: c.k } : {}), ...(c.ry != null ? { ry: r2(c.ry) } : {}) })),
      rects: m.rects.filter((r) => inPark((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, 1)).map((r) => ({ x0: r2(r.x0), x1: r2(r.x1), z0: r2(r.z0), z1: r2(r.z1), tag: r.tag || '' })),
      court: { x: court.COURT.x, z: court.COURT.z, w: court.COURT.w, l: court.COURT.l, fence: court.COURT.fence, arc: court.COURT.arc, hoops: [court.COURT.hoopN, court.COURT.hoopS] },
      badminton: { x: bd.BD.x, z: bd.BD.z, w: bd.BD.w, l: bd.BD.l, fence: bd.BD.fence },
      ring: { x: bx.RING.x, z: bx.RING.z, half: bx.RING.half, rect: bx.RING.rect },
      concert: concert.CONCERT, golf: golf.GOLF, golfStart: golf.START,
      golfHoles: golf.HOLES.map((H, i) => ({ poly: H.poly.map((q) => toW(i, q)), obs: (H.obs || []).map((o) => o.map((q) => toW(i, q))), tee: toW(i, H.tee), cup: toW(i, H.cup), mill: !!H.mill, tunnel: !!H.tunnel })),
      swings: swings.SPOTS.map((s) => ({ ...pt(s), ry: r2(s.ry), kind: s.kind })),
      boards: board.BOARDS.map((b) => ({ ...pt(b), ry: r2(b.ry) })),
      projectors: proj.PROJ.map((p) => ({ px: r2(p.px), pz: r2(p.pz), sx: r2(p.sx), sz: r2(p.sz), ry: r2(p.ry) })),
      notice: { board: notice.BOARD, box: notice.BOX, spawn: notice.SPAWN },
      bikes: window.__world.bikes.list.map((b) => ({ x: r2(b.home.x), z: r2(b.home.z), ry: r2(b.home.ry) })), // EP World 3D 의 ry(local +z 가 앞)
      gates: [[0, P.z0], [0, P.z1], [P.x0, 0], [P.x1, 0], [-108, P.z0], [-108, P.z1], [P.x0, -79]],
    };
  });
  fs.writeFileSync(OUT, JSON.stringify(data));
  console.log('park.json', (fs.statSync(OUT).size / 1024).toFixed(0) + 'KB', Object.entries(data).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `${k} ${v.length}`).join(', '));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
