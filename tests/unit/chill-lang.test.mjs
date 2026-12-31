// EP Chill 화면 글자가 한국어·영어로 짝지어 있는지: 한글은 L('한국어', 'English')(호스트가 보내는 말은 B) 안에만 있어야 하고, 영어 쪽에는 한글이 없어야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../../apps/chill/js/', import.meta.url);
const HAN = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
// 언어마다 목록을 따로 두는 자료(KOR·ENG)
const DATA = ['games/balance.js', 'games/ox.js', 'games/liar-words.js'];
// 화면 글자가 아닌 한글: 초성 표·한글 검사·저장하는 통화 값
const OK = {
  'games/chosung.js': ["'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'"], 'games/wordchain.js': ["'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'"],
  'plan.js': ["'원'"], 'plansync.js': ["'원'"],
};
const files = [...readdirSync(DIR).filter((f) => f.endsWith('.js')), ...readdirSync(new URL('games/', DIR)).map((f) => `games/${f}`)].filter((f) => f !== 'i18n.js');

// 아주 작은 자바스크립트 훑기: 주석을 지우고, 글자(' " `)와 정규식을 구분하며 L(…)·tr(…)·B(…) 를 찾는다
export function scan(src) {
  let i = 0, out = ''; const calls = [];
  const str = (q) => { let s = src[i++]; while (i < src.length && src[i] !== q) { if (src[i] === '\\') s += src[i++]; s += src[i++]; } return s + src[i++]; };
  const tpl = () => { let s = src[i++]; while (src[i] !== '`') { if (src[i] === '\\') { s += src[i++] + src[i++]; continue; } if (src[i] === '$' && src[i + 1] === '{') { i += 2; s += '${' + code('}') + '}'; i++; continue; } s += src[i++]; } i++; return s + '`'; };
  const rx = () => { let s = src[i++], cls = false; while (cls || src[i] !== '/') { if (src[i] === '\\') s += src[i++]; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; s += src[i++]; } i++; return s + '/'; };
  function code(end) { // end 가 나올 때까지(괄호 짝을 맞춤)
    let s = '', d = 0; const args = [0];
    while (i < src.length) {
      const c = src[i];
      if (!d && c === end) return s;
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 2; continue; }
      if (c === "'" || c === '"') { s += str(c); continue; }
      if (c === '`') { s += tpl(); continue; }
      if (c === '/' && /(^|[(,=:[!&|?{};+\-*%<>~^]|\b(return|typeof|case|in|of))\s*$/.test(s.slice(-12))) { s += rx(); continue; }
      const m = /(^|[^\w$.])(L|tr|B)$/.exec(s.slice(-4));
      if (c === '(' && m && !/function\s+\w+$/.test(s.slice(-20))) { const at = i++; const a = []; for (;;) { a.push(arg()); if (src[i++] === ')') break; } if (a.length === 2 && /['"`]/.test(a[0]) && HAN.test(a[0])) { calls.push({ fn: m[2], ko: a[0], en: a[1], at }); s += '()'; } else { i = at + 1; s += '('; d++; } continue; }
      if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--;
      s += c; i++;
    }
    return s;
  }
  function arg() { let s = '', d = 0; for (;;) { const c = src[i]; if (!d && (c === ',' || c === ')')) return s; if (c === "'" || c === '"') { s += str(c); continue; } if (c === '`') { s += tpl(); continue; } if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; s += c; i++; if (i >= src.length) return s; } }
  out = code('\0');
  return { out, calls };
}
const line = (src, at) => src.slice(0, at).split('\n').length;

test('한글은 L(한국어, 영어) 안에만 있다', () => {
  const bad = [];
  for (const f of files) {
    if (DATA.includes(f) || f === 'gamesearch.js') continue; // 게임 찾기 말 표는 화면에 안 나옴
    let { out } = scan(readFileSync(new URL(f, DIR), 'utf8'));
    out = out.replace(/\/\/[^\n]*/g, '').replace(/\[\^?(가-힣|ㄱ-ㅎ)[^\]]*\]/g, ''); // 셰이더 주석·한글 검사 정규식
    for (const t of OK[f] || []) out = out.split(t).join('');
    for (const m of out.matchAll(/[^\n]{0,30}[가-힣ㄱ-ㅎㅏ-ㅣ][^\n]{0,30}/g)) bad.push(`${f}: ${m[0].trim()}`);
  }
  assert.deepEqual(bad, []);
});

test('영어 쪽에는 한글이 없고 한국어 쪽은 비어 있지 않다', () => {
  const bad = []; let n = 0;
  for (const f of files) {
    const src = readFileSync(new URL(f, DIR), 'utf8');
    for (const c of scan(src).calls) {
      n++;
      const own = c.en.replace(/\$\{[^}]*\}/g, ''); // 끼워 넣은 식 안의 L 은 따로 본다
      if (HAN.test(own.replace(/(L|tr|B)\([^)]*\)/g, ''))) bad.push(`${f}:${line(src, c.at)} ${c.en}`);
    }
  }
  assert.deepEqual(bad, []); assert.ok(n > 1000, `L 이 ${n}개뿐이면 훑기가 잘못된 것`);
});

test('영어만 있는 화면 글자가 없다', () => {
  const bad = [], fine = /^(EP|VS|LIVE|LAST|ONE|FIVE|YouTube|QR|MP4|AI)\b/;
  for (const f of files) {
    const { out } = scan(readFileSync(new URL(f, DIR), 'utf8'));
    for (const m of out.matchAll(/(?:>|aria-label="|title="|placeholder="|toast\(['"`])([A-Z][A-Za-z'’!?.]+(?: [A-Za-z'’!?.]+)*)(?=<|"|'|`)/g)) if (!fine.test(m[1])) bad.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(bad, []);
});

test('자료는 두 언어가 다 있고 영어 목록에 한글이 없다', () => {
  for (const f of DATA) {
    const src = readFileSync(new URL(f, DIR), 'utf8'), a = src.indexOf('const ENG = ['), b = src.indexOf('\n];', a);
    assert.ok(src.includes('const KOR = [') && a > 0, f); assert.ok(!HAN.test(src.slice(a, b)), `${f} 영어 목록에 한글`);
    assert.match(src, /KO \? KOR : ENG/);
  }
});

test('index.html: 영어 글자마다 data-ko 가 있다', () => {
  const html = readFileSync(new URL('../index.html', DIR), 'utf8'), body = html.slice(html.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const bad = [];
  for (const m of body.matchAll(/<(\w+)([^>]*)>([^<]*)/g)) {
    const [, tag, at, text] = m, need = /[A-Za-z]{2}/.test(text.trim()) || /(aria-label|placeholder)="[^"]*[A-Za-z]{2}/.test(at);
    if (HAN.test(text) || HAN.test(at.replace(/data-ko="[^"]*"/g, ''))) bad.push(`한글: ${m[0]}`);
    if (need && !/data-ko=/.test(at) && !/EP|Chill/i.test(text + at)) bad.push(`짝 없음: ${tag} ${text.trim() || at}`);
  }
  assert.deepEqual(bad, []);
});
