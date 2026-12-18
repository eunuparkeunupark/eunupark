// index.html 의 <link rel="modulepreload"> 목록을 만든다(게임 모듈 100여 개를 import 사슬로 하나씩 발견하며 받던 것을 처음에 한꺼번에).
// js/main.js·loadchar.js·store-fire.js·wae-shell.js 에서 정적 import 를 따라가 모은다(동적 import() 는 넣지 않음).
//   node apps/world/tools/make-preload.mjs          index.html 을 고침
//   node apps/world/tools/make-preload.mjs --check  목록이 최신이 아니면 실패(scripts/check.sh)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOTS = ['js/main.js', 'js/loadchar.js', 'js/store-fire.js', 'wae/wae-shell.js'];
const MAP = { three: 'vendor/three.module.min.js', 'three/addons/': 'vendor/' }; // index.html 의 importmap 과 같게
const START = '<!-- modulepreload:start (tools/make-preload.mjs) -->', END = '<!-- modulepreload:end -->';

const seen = new Set();
const order = [];
const RE = /(?:^|[;\n])\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g;
function spec(from, s) {
  if (s === 'three') return MAP.three;
  if (s.startsWith('three/addons/')) return MAP['three/addons/'] + s.slice('three/addons/'.length);
  if (s.startsWith('.')) return relative(APP, join(dirname(join(APP, from)), s)).split('\\').join('/');
  return null; // https:// 등 밖의 것
}
function walk(f) {
  if (seen.has(f)) return; seen.add(f);
  let src; try { src = readFileSync(join(APP, f), 'utf8'); } catch { return; }
  // 주석 속 import 문구는 빼고 본다
  src = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const m of src.matchAll(RE)) { const t = spec(f, m[1]); if (t) walk(t); }
  order.push(f);
}
for (const r of ROOTS) walk(r);
const list = order.filter((f) => !f.endsWith('.css'));
const block = START + '\n' + list.map((f) => `<link rel="modulepreload" href="./${f}">`).join('\n') + '\n' + END;

const html = readFileSync(join(APP, 'index.html'), 'utf8');
const a = html.indexOf(START), b = html.indexOf(END);
const anchor = '<script type="importmap">';
let out;
if (a >= 0 && b > a) out = html.slice(0, a) + block + html.slice(b + END.length);
else { const i = html.indexOf('</script>', html.indexOf(anchor)) + '</script>'.length; out = html.slice(0, i) + '\n' + block + html.slice(i); } // importmap 바로 뒤(앞에 두면 importmap 이 무시됨)

if (process.argv.includes('--check')) {
  if (out !== html) { console.error('apps/world/index.html 의 modulepreload 목록이 최신이 아님: node apps/world/tools/make-preload.mjs'); process.exit(1); }
  console.log(`modulepreload ${list.length}개 최신`);
} else { writeFileSync(join(APP, 'index.html'), out); console.log(`modulepreload ${list.length}개`); }
