// SSO 브라우저 테스트 실행기. 앱마다 정적 서버를 띄우고(실제 도메인은 --host-resolver-rules 로 흉내),
// auth.eunupark.com / Firebase API 는 각 테스트가 가짜 응답한다. 하나라도 FAIL 이면 종료 코드 1.
//   node tests/sso/run.cjs            # 전체 (hot/pin/study 는 먼저 npm run build 필요)
//   node tests/sso/run.cjs memo pin  # 일부만
//   node tests/sso/run.cjs --except world chill  # 이것만 빼고 전부(CI 가 나눠 돌릴 때: 새 앱을 APPS 에만 넣으면 저절로 여기 들어간다)
// CI 에서는 실패한 앱을 한 번 더 돌린다(러너가 느려 시간 초과가 날 때가 있다). 다시 돌려 통과한 것은 표시한다.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '../..');
const APPS = {
  memo: { port: 8765, dir: 'apps/memo' },
  hot: { port: 8766, dir: 'apps/hot/dist', build: true },
  study: { port: 8768, dir: 'apps/study/dist', build: true },
  invest: { port: 8769, dir: 'apps/invest/public' },
  pin: { port: 8770, dir: 'apps/pin/dist', build: true },
  connect: { port: 8771, dir: 'apps/connect/public' },
  connectcall: { port: 8791, dir: 'apps/connect/public' }, // 채팅의 전화·영상 통화
  connectpush: { port: 8793, dir: 'apps/connect/public' }, // 닫아 둔 Connect 로 오는 전화 알림
  connectmotion: { port: 8794, dir: 'apps/connect/public' }, // 화면 전환·손가락 동작·바로 바뀌는 좋아요
  studiolink: { port: 8792, dir: 'apps/connect/public' }, // Connect 의 사진·영상·음악을 EP Studio 에서 고쳐 오기
  games: { port: 8772, dir: 'apps/games' },
  village: { port: 8795, dir: 'apps/games' }, // Games 의 Village(3D·P2P)
  villagemine: { port: 8796, dir: 'apps/games' }, // Village 의 상점·광산·땅 파기·무기고
  villagehunt: { port: 8797, dir: 'apps/games' }, // Village 의 동물·가죽갑바·체력
  studio: { port: 8773, dir: 'apps/studio' },
  design: { port: 8774, dir: 'apps/studio' },
  video: { port: 8775, dir: 'apps/studio' },
  music: { port: 8776, dir: 'apps/studio' },
  imageedit: { port: 8777, dir: 'apps/studio' },
  assist: { port: 8790, dir: 'apps/studio' }, // 다섯 도구의 AI 채팅
  fitness: { port: 8778, dir: 'apps/fitness' },
  group: { port: 8779, dir: 'apps/group' },
  home: { port: 8780, dir: 'apps/home' },
  world: { port: 8782, dir: 'apps/world' },
  worldhome: { port: 8782, dir: 'apps/world' }, // EP World 의 집
  worldmeet: { port: 8782, dir: 'apps/world' }, // 집에서 두 사람이 만나기
  lightworld: { port: 8783, dir: 'apps/world' }, // EP World 2D(/light/)
  chill: { port: 8784, dir: 'apps/chill' },
  tbh: { port: 8785, dir: 'apps/tbh' },
  admin: { port: 8786, dir: 'apps/admin' },
  chillapp: { port: 8788, dir: 'apps/chill' }, // 앱(Google Play)으로 낼 때 필요한 것·두 언어
  chillpush: { port: 8789, dir: 'apps/chill' }, // 푸시 알림·부르기·앱을 나갔을 때·다시 들어가기
  auth: { port: 8787, dir: 'apps/auth/public' },
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

function serve(dir, port) {
  const root = path.join(ROOT, dir);
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, p);
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) {
      if (path.extname(p)) return res.writeHead(404).end();
      file = path.join(root, 'index.html'); // SPA fallback
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok, bad) => server.once('error', bad).listen(port, '127.0.0.1', () => ok(server)));
}

// world(3D 장면)·studio(House 3D)는 무겁고(village 도 3D) chill 은 시나리오가 많아 CI 러너에서 3분을 넘긴다
const LIMIT = { village: 420000, villagemine: 420000, villagehunt: 420000, world: 420000, worldhome: 420000, worldmeet: 420000, studio: 420000, chill: 480000, connect: 300000 };

function run(file) {
  return new Promise((ok) => {
    const child = spawn(process.execPath, [path.join(__dirname, file)], { cwd: __dirname });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), LIMIT[path.basename(file, '.cjs')] || 180000);
    child.on('close', (code) => { clearTimeout(timer); ok({ code, out }); });
  });
}

(async () => {
  const args = process.argv.slice(2), except = args[0] === '--except';
  const names = except ? Object.keys(APPS).filter((n) => !args.includes(n)) : args.length ? args : Object.keys(APPS);
  if (except) for (const a of args.slice(1)) if (!APPS[a]) { console.log(`✗ 알 수 없는 앱: ${a}`); process.exit(1); }
  let pass = 0, fail = 0;
  for (const name of names) {
    const app = APPS[name];
    if (!app) { console.log(`✗ 알 수 없는 앱: ${name}`); fail++; continue; }
    if (app.build && !fs.existsSync(path.join(ROOT, app.dir, 'index.html'))) {
      console.log(`✗ ${name}: ${app.dir} 없음 — 먼저 cd apps/${name} && npm run build`); fail++; continue;
    }
    const server = await serve(app.dir, app.port);
    const good = (r) => r.code === 0 && /^PASS /m.test(r.out) && !/^FAIL /m.test(r.out);
    let r = await run(`${name}.cjs`), again = '';
    if (!good(r) && process.env.CI) {
      console.log(`… ${name}: 실패(code ${r.code}), 한 번 더 돌림\n${(r.out.match(/^FAIL .*/gm) || [r.out.slice(-800)]).join('\n').slice(0, 1500)}`);
      r = await run(`${name}.cjs`); if (good(r)) again = ' (두 번째에 통과)';
    }
    server.close();
    const { code, out } = r;
    const lines = out.split('\n').filter((l) => /^(PASS|FAIL) /.test(l));
    const p = lines.filter((l) => l.startsWith('PASS')).length;
    const f = lines.length - p;
    pass += p; fail += f;
    if (!lines.length || code !== 0) { fail++; console.log(`✗ ${name}: 실행 실패 (code ${code})\n${out.slice(-1500)}`); continue; }
    console.log(`${f ? '✗' : '✓'} ${name}: ${p} 통과${f ? `, ${f} 실패` : ''}${again}`);
    for (const l of lines) if (l.startsWith('FAIL')) console.log('    ' + l.slice(0, 600));
  }
  console.log(`\nSSO 브라우저 테스트: ${pass} 통과, ${fail} 실패`);
  process.exit(fail ? 1 : 0);
})();
