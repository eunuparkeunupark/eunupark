// 배포할 때만 쓰는 묶기: 모듈 100여 개를 내용 해시가 붙은 파일 몇 개(b/*.js)로 묶고 줄인다(요청 수·받는 양이 줄고, 1년 캐시라 다시 올 때 확인 요청도 없다).
// 개발·테스트는 지금처럼 빌드 없이 js/ 를 그대로 쓴다. .github/workflows/deploy.yml 이 배포 직전에 --inplace 로 돌리고, 실패하면 묶지 않은 채 배포한다.
//   node apps/world/tools/build.mjs <폴더>     앱을 그 폴더에 복사해 묶는다(로컬 확인용)
//   node apps/world/tools/build.mjs --inplace  이 폴더의 index.html 을 고치고 b/ 를 만든다(CI 전용, 커밋하지 말 것)
import { cpSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..'), arg = process.argv[2];
if (!arg) { console.error('쓰는 법: build.mjs <폴더> | --inplace'); process.exit(1); }
const APP = arg === '--inplace' ? SRC : resolve(arg);
if (APP !== SRC) cpSync(SRC, APP, { recursive: true });

// esbuild 는 앱에 package.json 을 두지 않으려고 임시 폴더에 판을 고정해 깐다
const VER = '0.25.12', dir = join(tmpdir(), 'epw-esbuild-' + VER);
if (!existsSync(join(dir, 'node_modules/esbuild'))) execSync(`npm install --no-audit --no-fund --prefix "${dir}" esbuild@${VER}`, { stdio: 'inherit' });
const esbuild = createRequire(join(dir, 'x.js'))('esbuild');

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const geoVer = hash(['clothes.js', 'hair.js', 'sdf.js', 'look.js', 'v/folk.js'].map((f) => readFileSync(join(APP, 'js', f), 'utf8')).join('\n')); // js/geocache.js·bake-people.cjs 와 같은 식

const ENTRY = ['js/main.js', 'js/loadchar.js', 'js/store-local.js', 'js/store-fire.js'];
rmSync(join(APP, 'b'), { recursive: true, force: true });
const res = await esbuild.build({
  absWorkingDir: APP, entryPoints: ENTRY, outdir: 'b', bundle: true, splitting: true, format: 'esm', minify: true, target: ['es2022'], charset: 'utf8', metafile: true, legalComments: 'none',
  entryNames: '[name]-[hash]', chunkNames: 'c-[hash]', define: { __GEO_VER__: JSON.stringify(geoVer) }, external: ['https://*'], logLevel: 'warning',
  plugins: [{ name: 'epw', setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: join(APP, 'vendor/three.module.min.js') }));
    b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: join(APP, 'vendor', a.path.slice('three/addons/'.length)) }));
    // 워클릿·데이터 경로(import.meta.url 기준)는 원래 파일 자리를 가리키게: b/ 는 js/ 와 같은 깊이
    b.onLoad({ filter: /\/js\/.*\.js$/ }, (a) => { const s = readFileSync(a.path, 'utf8'); return { loader: 'js', contents: s.replaceAll('import.meta.url', `new URL(${JSON.stringify('../' + relative(APP, a.path).split('\\').join('/'))}, import.meta.url)`) }; });
  } }],
});
const outs = Object.entries(res.metafile.outputs), of = (e) => outs.find(([, o]) => o.entryPoint === e)?.[0];
let html = readFileSync(join(APP, 'index.html'), 'utf8');
for (const e of ENTRY) { const o = of(e), a = `import('./${e}')`; if (!o || !html.includes(a)) throw new Error('index.html 에서 못 찾음: ' + e); html = html.replaceAll(a, `import('./${o}')`); }
// 미리 받기 목록: 항상 쓰는 묶음만(동적 import 인 후처리·데모 저장소는 뺀다)
const pre = new Set(), walk = (f) => { if (pre.has(f)) return; pre.add(f); for (const i of res.metafile.outputs[f].imports) if (i.kind === 'import-statement' && res.metafile.outputs[i.path]) walk(i.path); };
for (const e of ENTRY) if (e !== 'js/store-local.js') walk(of(e));
const S = '<!-- modulepreload:start (tools/make-preload.mjs) -->', E = '<!-- modulepreload:end -->', i = html.indexOf(S), j = html.indexOf(E);
if (i < 0 || j < i) throw new Error('modulepreload 자리가 없음');
html = html.slice(0, i) + [...pre, 'wae/wae-lang.js', 'wae/wae-shell.js'].map((f) => `<link rel="modulepreload" href="./${f}">`).join('\n') + html.slice(j + E.length);
writeFileSync(join(APP, 'index.html'), html);
console.log(`묶음 ${outs.length}개, ${(outs.reduce((s, [, o]) => s + o.bytes, 0) / 1024).toFixed(0)}KB, 미리 받기 ${pre.size}개`);
