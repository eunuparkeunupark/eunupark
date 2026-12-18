// 책방 책: 저작권이 끝난(퍼블릭 도메인) 고전만 본문을 담는다(data/books/<id>.txt, Gutenberg 머리말·꼬리말은 뺐음).
// 한국 책(ko)은 한국 저작권법으로 보호가 끝난 작품만(1962년 이전에 세상을 떠난 지은이)(위키문헌 ko.wikisource.org 판, tools/fetch-ko-books.py). pr = 산문(첫 줄 제목, '# ' 장 제목, 줄마다 문단), 아니면 시집.
// 책장 클릭 → 고르기 창(openPicker) → fruit.js 의 물건 kind 'bk:<id>' 로 손에 → 들고 클릭(짧게) = 읽기(read), 꾹 = 던지기.
// 읽기 창: 1인칭으로 펼친 책 두 쪽(좁은 화면은 한 쪽), 오른쪽/왼쪽 누르기·←→·Space 로 종이가 넘어감(CSS 3D), Esc·× 로 닫음.
// 읽던 자리는 이 브라우저 localStorage `epw.bk.<id>` (문단 번호).
import * as THREE from 'three';

export const BOOKS = [
  { id: 'ko_main', t: '마인(魔人)', a: '김내성', y: 1939, c: '#1b1b1b', ko: 1, pr: 1 },
  { id: 'ko_baekgamyeon', t: '백가면', a: '김내성', y: 1937, c: '#3a3f4a', ko: 1, pr: 1 },
  { id: 'ko_chilchil', t: '칠칠단의 비밀', a: '방정환', y: 1927, c: '#8a2a2a', ko: 1, pr: 1 },
  { id: 'ko_dongsaeng', t: '동생을 찾으러', a: '방정환', y: 1925, c: '#2e5a8a', ko: 1, pr: 1 },
  { id: 'ko_misterbang', t: '미스터 방', a: '채만식', y: 1946, c: '#6a5a2a', ko: 1, pr: 1 },
  { id: 'ko_muyeong', t: '무영탑', a: '현진건', y: 1939, c: '#4a5a3a', ko: 1, pr: 1 },
  { id: 'ko_jeokdo', t: '적도', a: '현진건', y: 1934, c: '#9a3a1a', ko: 1, pr: 1 },
  { id: 'ko_jeolmeun', t: '젊은 그들', a: '김동인', y: 1931, c: '#2a4a6a', ko: 1, pr: 1 },
  { id: 'ko_takryu', t: '탁류', a: '채만식', y: 1937, c: '#4a4a3a', ko: 1, pr: 1 },
  { id: 'ko_adada', t: '백치 아다다', a: '계용묵', y: 1935, c: '#7a6a8a', ko: 1, pr: 1 },
  { id: 'ko_gyeonghui', t: '경희', a: '나혜석', y: 1918, c: '#a0506a', ko: 1, pr: 1 },
  { id: 'ko_dukkeobi', t: '두꺼비', a: '김유정', y: 1936, c: '#5a6a2a', ko: 1, pr: 1 },
  { id: 'ko_ttaraji', t: '따라지', a: '김유정', y: 1937, c: '#6a4a2a', ko: 1, pr: 1 },
  { id: 'ko_sangol', t: '산골', a: '김유정', y: 1935, c: '#3a6a4a', ko: 1, pr: 1 },
  { id: 'ko_jongsaeng', t: '종생기', a: '이상', y: 1937, c: '#2a2a4a', ko: 1, pr: 1 },
  { id: 'ko_gohyang', t: '고향', a: '현진건', y: 1926, c: '#6a3a2a', ko: 1, pr: 1 },
  { id: 'sowol', t: '진달래꽃', a: '김소월', y: 1925, c: '#b8434f', ko: 1 },
  { id: 'dongju', t: '하늘과 바람과 별과 시', a: '윤동주', y: 1948, c: '#1f3a66', ko: 1 },
  { id: 'yongun', t: '님의 침묵', a: '한용운', y: 1926, c: '#5a3b22', ko: 1 },
  { id: 'ko_unsu', t: '운수 좋은 날', a: '현진건', y: 1924, c: '#7a1e24', ko: 1, pr: 1 },
  { id: 'ko_binche', t: '빈처', a: '현진건', y: 1921, c: '#1f3a66', ko: 1, pr: 1 },
  { id: 'ko_sul', t: '술 권하는 사회', a: '현진건', y: 1921, c: '#2d5e3a', ko: 1, pr: 1 },
  { id: 'ko_bsagam', t: 'B사감과 러브레터', a: '현진건', y: 1925, c: '#5a3b22', ko: 1, pr: 1 },
  { id: 'ko_halmoni', t: '할머니의 죽음', a: '현진건', y: 1923, c: '#6b4e8a', ko: 1, pr: 1 },
  { id: 'ko_dongbaek', t: '동백꽃', a: '김유정', y: 1936, c: '#2f6f73', ko: 1, pr: 1 },
  { id: 'ko_bombom', t: '봄봄', a: '김유정', y: 1935, c: '#8b2a1f', ko: 1, pr: 1 },
  { id: 'ko_sonakbi', t: '소낙비', a: '김유정', y: 1935, c: '#24406e', ko: 1, pr: 1 },
  { id: 'ko_manmubang', t: '만무방', a: '김유정', y: 1935, c: '#9a3a5a', ko: 1, pr: 1 },
  { id: 'ko_kongbat', t: '금 따는 콩밭', a: '김유정', y: 1935, c: '#3f6b3a', ko: 1, pr: 1 },
  { id: 'ko_nodaji', t: '노다지', a: '김유정', y: 1935, c: '#b8832a', ko: 1, pr: 1 },
  { id: 'ko_ttaengbyeot', t: '땡볕', a: '김유정', y: 1937, c: '#3a2a1a', ko: 1, pr: 1 },
  { id: 'ko_hong', t: '홍길동전', a: '김유정', y: 1935, c: '#5a1218', ko: 1, pr: 1 },
  { id: 'ko_memil', t: '메밀꽃 필 무렵', a: '이효석', y: 1936, c: '#3f5a7a', ko: 1, pr: 1 },
  { id: 'ko_samryong', t: '벙어리 삼룡이', a: '나도향', y: 1925, c: '#7a4a2e', ko: 1, pr: 1 },
  { id: 'ko_mullebang', t: '물레방아', a: '나도향', y: 1925, c: '#4a5a2a', ko: 1, pr: 1 },
  { id: 'ko_ppong', t: '뽕', a: '나도향', y: 1925, c: '#7a1e24', ko: 1, pr: 1 },
  { id: 'ko_gamja', t: '감자', a: '김동인', y: 1925, c: '#1f3a66', ko: 1, pr: 1 },
  { id: 'ko_baettaragi', t: '배따라기', a: '김동인', y: 1921, c: '#2d5e3a', ko: 1, pr: 1 },
  { id: 'ko_sonata', t: '광염 소나타', a: '김동인', y: 1930, c: '#5a3b22', ko: 1, pr: 1 },
  { id: 'ko_balgarak', t: '발가락이 닮았다', a: '김동인', y: 1932, c: '#6b4e8a', ko: 1, pr: 1 },
  { id: 'ko_bulgeunsan', t: '붉은 산', a: '김동인', y: 1932, c: '#2f6f73', ko: 1, pr: 1 },
  { id: 'ko_gwanghwasa', t: '광화사', a: '김동인', y: 1935, c: '#8b2a1f', ko: 1, pr: 1 },
  { id: 'ko_talchul', t: '탈출기', a: '최서해', y: 1925, c: '#24406e', ko: 1, pr: 1 },
  { id: 'ko_hongyeom', t: '홍염', a: '최서해', y: 1927, c: '#9a3a5a', ko: 1, pr: 1 },
  { id: 'ko_nalgae', t: '날개', a: '이상', y: 1936, c: '#3f6b3a', ko: 1, pr: 1 },
  { id: 'ko_bongbyeol', t: '봉별기', a: '이상', y: 1936, c: '#b8832a', ko: 1, pr: 1 },
  { id: 'ko_readymade', t: '레디메이드 인생', a: '채만식', y: 1934, c: '#3a2a1a', ko: 1, pr: 1 },
  { id: 'ko_chisuk', t: '치숙', a: '채만식', y: 1938, c: '#5a1218', ko: 1, pr: 1 },
  { id: 'ko_taepyeong', t: '태평천하', a: '채만식', y: 1938, c: '#3f5a7a', ko: 1, pr: 1 },
  { id: 'ko_mujeong', t: '무정', a: '이광수', y: 1917, c: '#7a4a2e', ko: 1, pr: 1 },
  { id: 'ko_heuk', t: '흙', a: '이광수', y: 1932, c: '#4a5a2a', ko: 1, pr: 1 },
  { id: 'ko_sangnoksu', t: '상록수', a: '심훈', y: 1935, c: '#7a1e24', ko: 1, pr: 1 },
  { id: 'ko_yuksa', t: '육사시집', a: '이육사', y: 1946, c: '#1f3a66', ko: 1 },
  { id: 'ko_jiyong', t: '정지용 시집', a: '정지용', y: 1935, c: '#2d5e3a', ko: 1 },
  { id: 'ko_yeongnang', t: '영랑시집', a: '김영랑', y: 1935, c: '#5a3b22', ko: 1 },
  { id: 'ko_geunari', t: '그날이 오면', a: '심훈', y: 1949, c: '#6b4e8a', ko: 1 },
  { id: 'ko_sanghwa', t: '빼앗긴 들에도 봄은 오는가', a: '이상화', y: 1926, c: '#2f6f73', ko: 1 },
  { id: 'alice', t: "Alice's Adventures in Wonderland", a: 'Lewis Carroll', y: 1865, c: '#3f6b8a' },
  { id: 'peterpan', t: 'Peter Pan', a: 'J. M. Barrie', y: 1911, c: '#2d5e3a' },
  { id: 'oz', t: 'The Wonderful Wizard of Oz', a: 'L. Frank Baum', y: 1900, c: '#3f7a3a' },
  { id: 'anne', t: 'Anne of Green Gables', a: 'L. M. Montgomery', y: 1908, c: '#2f6f73' },
  { id: 'garden', t: 'The Secret Garden', a: 'Frances Hodgson Burnett', y: 1911, c: '#6a8a4a' },
  { id: 'littlewomen', t: 'Little Women', a: 'Louisa May Alcott', y: 1868, c: '#9a3a5a' },
  { id: 'pride', t: 'Pride and Prejudice', a: 'Jane Austen', y: 1813, c: '#7a1e24' },
  { id: 'carol', t: 'A Christmas Carol', a: 'Charles Dickens', y: 1843, c: '#8b2a1f' },
  { id: 'sherlock', t: 'The Adventures of Sherlock Holmes', a: 'Arthur Conan Doyle', y: 1892, c: '#24406e' },
  { id: 'treasure', t: 'Treasure Island', a: 'Robert Louis Stevenson', y: 1883, c: '#b8832a' },
  { id: 'junglebook', t: 'The Jungle Book', a: 'Rudyard Kipling', y: 1894, c: '#cc5a2a' },
  { id: 'timemachine', t: 'The Time Machine', a: 'H. G. Wells', y: 1895, c: '#3a4a5a' },
  { id: 'frankenstein', t: 'Frankenstein', a: 'Mary Shelley', y: 1818, c: '#3a2a1a' },
  { id: 'dracula', t: 'Dracula', a: 'Bram Stoker', y: 1897, c: '#5a1218' },
  { id: 'doriangray', t: 'The Picture of Dorian Gray', a: 'Oscar Wilde', y: 1890, c: '#6b4e8a' },
];
export const bookOf = (id) => BOOKS.find((b) => b.id === id);

// ── 3D 책(손에 드는 양장본): 앞표지에 제목, 금박 띠, 크림색 종이 단면 ──
const coverCache = new Map();
function coverTex(b) {
  if (coverCache.has(b.id)) return coverCache.get(b.id);
  const c = document.createElement('canvas'); c.width = 256; c.height = 360; const x = c.getContext('2d');
  x.fillStyle = b.c; x.fillRect(0, 0, 256, 360);
  for (let i = 0; i < 2200; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; x.fillRect(Math.random() * 256, Math.random() * 360, 2, 2); }
  x.strokeStyle = '#e2c27a'; x.lineWidth = 3; x.strokeRect(16, 16, 224, 328); x.lineWidth = 1; x.strokeRect(24, 24, 208, 312);
  x.fillStyle = '#f0d9a0'; x.textAlign = 'center'; x.font = `700 ${b.t.length > 18 ? 22 : 28}px Georgia, 'Asta Sans', serif`;
  const words = b.t.split(' '), lines = []; let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (x.measureText(n).width > 190 && cur) { lines.push(cur); cur = w; } else cur = n; }
  if (cur) lines.push(cur);
  lines.forEach((l, i) => x.fillText(l, 128, 130 + i * 32 - (lines.length - 1) * 16));
  x.font = "400 16px Georgia, 'Asta Sans', serif"; x.fillText(b.a, 128, 300);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; coverCache.set(b.id, t); return t;
}
const pageM = new THREE.MeshStandardMaterial({ color: '#f3ead2', roughness: 0.9 });
export function makeBookMesh(id) {
  const b = bookOf(id) || BOOKS[0], out = new THREE.Group(), g = new THREE.Group(); out.add(g);
  const cm = new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.6 }), front = new THREE.MeshStandardMaterial({ map: coverTex(b), roughness: 0.6 });
  const W = 0.15, H = 0.21, T = 0.034;
  const pages = new THREE.Mesh(new THREE.BoxGeometry(W - 0.01, H - 0.012, T - 0.008), pageM); pages.position.x = 0.004; g.add(pages);
  for (const s of [-1, 1]) { const cv = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.004), s > 0 ? [cm, cm, cm, cm, front, cm] : cm); cv.position.z = s * (T / 2 - 0.002); g.add(cv); }
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(T / 2, T / 2, H, 10, 1, false, Math.PI, Math.PI), cm); sp.position.x = -W / 2; g.add(sp);
  g.rotation.set(0, -0.4, 0.1);
  out.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  out.userData.body = out; return out;
}

// ── 책 본문 → 블록 ──
function parse(txt, ko) {
  const out = [];
  if (ko === 'pr') { // 한국 산문: 첫 줄 제목, '# ' = 장, 나머지 줄 = 문단
    txt.split('\n').forEach((l, i) => { if (!l.trim()) return; if (i === 0) out.push({ k: 'title', s: l }); else if (l.startsWith('# ')) out.push({ k: 'h', s: l.slice(2), br: true }); else out.push({ k: 'p', s: l }); });
    return out;
  }
  if (ko) { // 시집: '# 제목', 빈 줄 = 연 사이
    const lines = txt.split('\n'); let first = true;
    for (const l of lines) {
      if (l.startsWith('# ')) { out.push({ k: first ? 'title' : 'h', s: l.slice(2), br: !first }); first = false; }
      else if (!l.trim()) out.push({ k: 'gap' });
      else out.push({ k: 'line', s: l });
    }
    if (out[1] && out[1].k === 'line') out.splice(1, 1); // 지은이 줄은 표지에 이미 있음
    if (out[1] && out[1].k === 'h') out[1].br = false; // 표지 다음 쪽에서 바로 첫 시
    return out;
  }
  const head = /^(CHAPTER|Chapter|STAVE|Stave|BOOK|PART|ADVENTURE|Letter|LETTER|[IVXLC]+\.?(\s|$))/;
  txt.split('\n').forEach((l, i) => { if (!l) return; if (i === 0) out.push({ k: 'title', s: l }); else if (l.length < 70 && head.test(l)) out.push({ k: 'h', s: l, br: true }); else out.push({ k: 'p', s: l }); });
  return out;
}

const CSS = `
#bkRead{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 60%,rgba(70,40,15,.55),rgba(12,7,3,.86));backdrop-filter:blur(3px);user-select:none;-webkit-user-select:none}
#bkRead[hidden]{display:none}
#bkRead .bk-book{position:relative;display:flex;width:min(1120px,94vw);height:min(740px,86vh);perspective:2600px;filter:drop-shadow(0 30px 40px rgba(0,0,0,.55))}
#bkRead .bk-cover{position:absolute;inset:-14px -16px;border-radius:10px;background:var(--bkc,#5a3b22);box-shadow:inset 0 0 0 3px rgba(226,194,122,.35),inset 0 0 40px rgba(0,0,0,.4)}
#bkRead .bk-pg{position:relative;flex:1;overflow:hidden;background:#fbf4e3;color:#2b2118;padding:54px 56px 52px;box-sizing:border-box;font-family:'Gowun Batang',Georgia,'Times New Roman',serif;font-size:19px;line-height:1.72}
#bkRead .bk-l{border-radius:6px 0 0 6px;background:linear-gradient(to left,rgba(90,60,25,.22),rgba(90,60,25,0) 9%),linear-gradient(#fbf4e3,#f6ecd5)}
#bkRead .bk-r{border-radius:0 6px 6px 0;background:linear-gradient(to right,rgba(90,60,25,.24),rgba(90,60,25,0) 9%),linear-gradient(#fbf4e3,#f6ecd5)}
#bkRead.one .bk-l{display:none}#bkRead.one .bk-r{border-radius:6px}
#bkRead .bk-run{position:absolute;top:22px;left:0;right:0;text-align:center;font:600 11px Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a08a6a}
#bkRead .bk-no{position:absolute;bottom:20px;left:0;right:0;text-align:center;font:500 12px Inter,sans-serif;color:#a08a6a}
#bkRead .bk-body p{margin:0;text-indent:1.6em;text-align:justify;hyphens:auto}
#bkRead .bk-body p.c{text-indent:0}
#bkRead .bk-body .ln{margin:0;white-space:pre-wrap}
#bkRead .bk-body .gap{height:1.72em}
#bkRead .bk-body h3{margin:.6em 0 1.1em;font-size:1.15em;text-align:center;letter-spacing:.04em;font-weight:700}
#bkRead .bk-body .ttl{padding-top:24%;text-align:center}
#bkRead .bk-body .ttl b{display:block;font-size:2em;line-height:1.25;margin-bottom:.6em}
#bkRead .bk-body .ttl i{display:block;font-style:normal;color:#7a6650}
#bkRead .bk-body .ttl small{display:block;margin-top:3em;font:500 12px Inter,sans-serif;color:#a08a6a;letter-spacing:.08em}
#bkRead .bk-body .by{margin:0 0 1.4em;text-align:right;color:#7a6650}
#bkRead .bk-leaf{position:absolute;top:0;bottom:0;width:50%;transform-style:preserve-3d;transition:transform .62s cubic-bezier(.3,.1,.25,1);pointer-events:none;z-index:3}
#bkRead.one .bk-leaf{width:100%}
#bkRead .bk-leaf>.bk-pg{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
#bkRead .bk-leaf>.bk-back{transform:rotateY(180deg)}
#bkRead .bk-leaf .bk-sh{position:absolute;inset:0;pointer-events:none;background:linear-gradient(to right,rgba(0,0,0,0),rgba(0,0,0,.18));opacity:0;transition:opacity .62s}
#bkRead .bk-x{position:absolute;top:18px;right:22px;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.92);font:600 20px Inter,sans-serif;color:#333;cursor:pointer;z-index:5}
#bkRead .bk-tip{position:absolute;bottom:16px;left:0;right:0;text-align:center;font:500 12px Inter,sans-serif;color:rgba(255,240,220,.7)}
#bkRead .bk-nav{position:absolute;top:0;bottom:0;width:50%;z-index:4;cursor:pointer}
#wpanel .bk-pick{width:min(860px,92vw)}
#wpanel .bk-tabs{display:flex;gap:6px;margin:4px 0 14px}
#wpanel .bk-tabs button{border:1px solid #ddd;background:#fff;border-radius:999px;padding:6px 14px;font:600 13px Inter,'Asta Sans',sans-serif;cursor:pointer}
#wpanel .bk-tabs button.on{background:#222;color:#fff;border-color:#222}
#wpanel .bk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:16px;max-height:min(60vh,520px);overflow:auto;padding:4px 4px 10px}
#wpanel .bk-card{border:0;background:none;padding:0;cursor:pointer;text-align:left;font-family:Inter,'Asta Sans',sans-serif}
#wpanel .bk-card .cv{position:relative;aspect-ratio:2/3;border-radius:3px 6px 6px 3px;background:var(--c);box-shadow:inset 6px 0 8px rgba(0,0,0,.25),0 6px 14px rgba(0,0,0,.22);display:flex;flex-direction:column;justify-content:center;align-items:center;padding:12px;box-sizing:border-box;color:#f0d9a0;text-align:center;font-family:Georgia,'Gowun Batang',serif;transition:transform .15s}
#wpanel .bk-card:hover .cv{transform:translateY(-4px) rotate(-1deg)}
#wpanel .bk-card .cv::after{content:'';position:absolute;inset:7px;border:1px solid rgba(240,217,160,.55);border-radius:2px}
#wpanel .bk-card .cv b{font-size:15px;line-height:1.25}
#wpanel .bk-card .cv i{font-style:normal;font-size:11px;margin-top:10px;opacity:.85}
#wpanel .bk-card .meta{margin-top:7px;font-size:12px;color:#555}
#wpanel .bk-note{font:500 12px Inter,'Asta Sans',sans-serif;color:#888;margin-top:6px}
@media (max-width:720px){#bkRead .bk-pg{padding:40px 26px 44px;font-size:17px}}
`;

export function createBooks({ controls, panel, h }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  if (!document.querySelector('link[data-bk-font]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&display=swap'; l.dataset.bkFont = '1'; document.head.appendChild(l); }
  const cache = new Map();
  const load = (id) => { if (!cache.has(id)) cache.set(id, fetch(`data/books/${id}.txt`).then((r) => (r.ok ? r.text() : Promise.reject(r.status)))); return cache.get(id); };

  // ── 고르기 창 ──
  function openPicker(onPick, side) {
    let tab = side === 'en' ? 'en' : 'ko';
    const grid = h('div', { class: 'bk-grid' });
    const draw = () => {
      grid.replaceChildren(...BOOKS.filter((b) => (tab === 'ko') === !!b.ko).map((b) => h('button', { class: 'bk-card', style: `--c:${b.c}`, onclick: () => { panel.close(); onPick(b); } },
        h('div', { class: 'cv' }, h('b', {}, b.t), h('i', {}, b.a)), h('div', { class: 'meta' }, `${b.a} · ${b.y}`))));
      for (const bt of tabs.children) bt.classList.toggle('on', bt.dataset.k === tab);
    };
    const tabs = h('div', { class: 'bk-tabs' }, ...[['ko', 'Korean'], ['en', 'English']].map(([k, n]) => h('button', { 'data-k': k, onclick: () => { tab = k; draw(); } }, `${n} ${BOOKS.filter((b) => (k === 'ko') === !!b.ko).length}`)));
    draw();
    panel.open(h('div', { class: 'wp-card bk-pick' }, h('h2', {}, '책 고르기'), tabs, grid, h('div', { class: 'bk-note' }, '저작권 보호 기간이 끝나 누구나 읽을 수 있는 고전이에요. 고르면 손에 들고, 클릭하면 펼쳐 읽어요.')));
  }

  // ── 읽기 창 ──
  const root = h('div', { id: 'bkRead', hidden: true });
  document.body.appendChild(root);
  let cur = null; // { b, blocks, pages: [[startBlock, startChar]], at }
  const one = () => innerWidth < 760 || innerHeight > innerWidth * 1.05;
  let ac = null;
  function rustle() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime, n = ac.sampleRate * 0.35, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) { const e = i / n; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * e) * (0.6 + 0.4 * Math.sin(e * 40)) * 0.5; }
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.6; g.gain.value = 0.18;
      s.connect(f).connect(g).connect(ac.destination); s.start(t);
    } catch { /* 소리 없이 */ }
  }
  // 한 쪽 DOM
  const pageEl = (cls) => h('div', { class: 'bk-pg ' + cls }, h('div', { class: 'bk-run' }), h('div', { class: 'bk-body' }), h('div', { class: 'bk-no' }));
  const blockEl = (b, from = 0) => {
    if (b.k === 'title') return h('div', { class: 'ttl' }, h('b', {}, b.s), h('i', {}, cur.b.a), h('small', {}, `${cur.b.y} · PUBLIC DOMAIN`));
    if (b.k === 'h') return h('h3', {}, b.s);
    if (b.k === 'by') return h('div', { class: 'by' }, b.s);
    if (b.k === 'gap') return h('div', { class: 'gap' });
    if (b.k === 'line') return h('div', { class: 'ln' }, b.s);
    return h('p', { class: from ? 'c' : '' }, b.s.slice(from));
  };
  // 재는 쪽(화면 밖): 실제 쪽과 같은 크기
  const meas = pageEl('bk-r'); meas.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;flex:none';
  let padV = 106;
  const fits = () => meas.lastChild.previousSibling.scrollHeight <= meas.clientHeight - padV;
  // 쪽 나누기: (블록, 글자) 에서 시작해 재는 쪽(meas)에 들어가는 만큼 채우고, 다음 시작점을 돌려줌
  function fill(bi, ci) {
    const B = cur.blocks, body = meas.querySelector('.bk-body'); body.replaceChildren();
    let i = bi, c = ci;
    while (i < B.length) {
      const b = B[i];
      if (b.br && body.childElementCount) break; // 새 장·새 시는 새 쪽
      if (b.k === 'title' && body.childElementCount) break;
      if (b.k === 'gap' && !body.childElementCount) { i++; continue; }
      const el = blockEl(b, c); body.appendChild(el);
      if (b.k === 'title') { i++; c = 0; break; }
      if (fits()) { i++; c = 0; continue; }
      if (b.k !== 'p') { if (body.childElementCount > 1) body.removeChild(el); else i++; break; }
      const words = b.s.slice(c).split(/(?<=\s)/); let lo = 0, hi = words.length;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; el.textContent = words.slice(0, mid).join(''); if (fits()) lo = mid; else hi = mid - 1; }
      if (lo === 0) { if (body.childElementCount > 1) { body.removeChild(el); break; } lo = 1; }
      const part = words.slice(0, lo).join(''); el.textContent = part; c += part.length;
      if (c >= b.s.length) { i++; c = 0; }
      break;
    }
    return [i, c];
  }
  function pageStart(n) { // n 번째 쪽 시작점(필요한 만큼만 앞에서부터 나눔)
    const P = cur.pages;
    while (P.length <= n && !cur.end) { const nx = fill(...P[P.length - 1]); if (nx[0] >= cur.blocks.length) { cur.end = P.length; break; } P.push(nx); }
    return n >= 0 && n < P.length ? P[n] : null;
  }
  function render(el, n) {
    const s = pageStart(n), body = el.querySelector('.bk-body');
    el.querySelector('.bk-run').textContent = n > 0 && s ? cur.b.t : '';
    el.querySelector('.bk-no').textContent = s && n > 0 ? String(n) : '';
    if (!s) { body.replaceChildren(); return; }
    fill(...s); body.replaceChildren(...[...meas.querySelector('.bk-body').childNodes].map((x) => x.cloneNode(true)));
  }
  let L, R, leaf, busy = false;
  function layout() {
    root.classList.toggle('one', one());
    const r = R.getBoundingClientRect(); meas.style.width = r.width + 'px'; meas.style.height = r.height + 'px'; const cs = getComputedStyle(meas); padV = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + 4;
  }
  const step = () => (one() ? 1 : 2);
  function show() { const s = step(); if (s === 2) { render(L, cur.at - 1); render(R, cur.at); } else render(R, cur.at); try { localStorage.setItem('epw.bk.' + cur.b.id, String((cur.pages[cur.at] || [0])[0])); } catch { /* */ } }
  function turn(dir) {
    if (busy || !cur) return;
    const s = step(), to = cur.at + dir * s;
    if (dir > 0 && !pageStart(s === 2 ? to - 1 : to)) return;
    if (dir < 0 && to < (s === 2 ? 1 : 0)) return;
    busy = true; rustle();
    const sh = h('div', { class: 'bk-sh' });
    let fr, bk, from, end;
    if (s === 2 && dir > 0) { // 오른쪽 종이를 왼쪽으로: 앞 = 지금 오른쪽, 뒤 = 새 왼쪽, 밑 = 새 오른쪽
      fr = pageEl('bk-r'); bk = pageEl('bk-l bk-back'); render(fr, cur.at); render(bk, to - 1); render(R, to);
      leaf.style.left = '50%'; leaf.style.transformOrigin = 'left center'; from = 0; end = -180;
    } else if (s === 2) { // 왼쪽 종이를 오른쪽으로: 앞 = 지금 왼쪽, 뒤 = 새 오른쪽, 밑 = 새 왼쪽
      fr = pageEl('bk-l'); bk = pageEl('bk-r bk-back'); render(fr, cur.at - 1); render(bk, to); render(L, to - 1);
      leaf.style.left = '0'; leaf.style.transformOrigin = 'right center'; from = 0; end = 180;
    } else if (dir > 0) { // 한 쪽: 지금 쪽이 왼쪽으로 넘어가며 사라지고 밑에 다음 쪽
      fr = pageEl('bk-r'); bk = pageEl('bk-l bk-back'); render(fr, cur.at); render(R, to);
      leaf.style.left = '0'; leaf.style.transformOrigin = 'left center'; from = 0; end = -180;
    } else { // 한 쪽 뒤로: 앞 쪽이 왼쪽에서 넘어와 덮음
      fr = pageEl('bk-r'); bk = pageEl('bk-l bk-back'); render(fr, to);
      leaf.style.left = '0'; leaf.style.transformOrigin = 'left center'; from = -180; end = 0;
    }
    leaf.replaceChildren(fr, bk, sh); leaf.hidden = false;
    leaf.style.transition = 'none'; leaf.style.transform = `rotateY(${from}deg)`; leaf.style.opacity = s === 1 && dir < 0 ? '0' : '1';
    void leaf.offsetWidth;
    leaf.style.transition = s === 1 ? 'transform .62s cubic-bezier(.3,.1,.25,1), opacity .62s' : '';
    leaf.style.transform = `rotateY(${end}deg)`; if (s === 1) leaf.style.opacity = dir > 0 ? '0' : '1';
    sh.style.opacity = '1';
    setTimeout(() => { cur.at = to; leaf.hidden = true; leaf.replaceChildren(); show(); busy = false; }, 640);
  }
  function close() { if (!cur) return; cur = null; root.hidden = true; root.replaceChildren(); controls.relock(); }
  addEventListener('keydown', (e) => {
    if (!cur) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'd' || e.key === 'D' || e.key === 'PageDown') turn(1);
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'PageUp') turn(-1);
    else { if (e.key !== 'Tab' && !e.ctrlKey && !e.metaKey) e.stopPropagation(); return; } // 읽는 동안 다른 키(WASD·Shift…)로 캐릭터가 움직이지 않게
    e.preventDefault(); e.stopPropagation();
  }, true);
  // 키를 뗀 것(keyup)은 막지 않는다: 막으면 읽기 전에 누르고 있던 W 등이 '눌린 채'로 남아 책을 닫은 뒤 캐릭터가 혼자 걸어간다
  addEventListener('resize', () => { if (!cur) return; const bi = (cur.pages[cur.at] || [0])[0]; layout(); cur.pages = [[0, 0]]; cur.end = 0; cur.at = 0; while (pageStart(cur.at + 1) && cur.pages[cur.at + 1][0] <= bi) cur.at++; if (step() === 2 && cur.at % 2 === 0) cur.at = Math.max(1, cur.at - 1); show(); });

  async function read(id) {
    const b = bookOf(id); if (!b) return;
    controls.unlock();
    cur = { b, blocks: [{ k: 'p', s: '…' }], pages: [[0, 0]], at: 0, end: 0 };
    L = pageEl('bk-l'); R = pageEl('bk-r'); leaf = h('div', { class: 'bk-leaf', hidden: true });
    const book = h('div', { class: 'bk-book', style: `--bkc:${b.c}` }, h('div', { class: 'bk-cover' }), L, R, leaf,
      h('div', { class: 'bk-nav', style: 'left:0', onclick: () => turn(-1) }), h('div', { class: 'bk-nav', style: 'right:0', onclick: () => turn(1) }));
    root.replaceChildren(book, h('button', { class: 'bk-x', onclick: close, 'aria-label': 'close' }, '×'), h('div', { class: 'bk-tip' }, '← →  넘기기   Esc  닫기'));
    root.appendChild(meas); root.hidden = false; layout();
    let txt; try { txt = await load(id); } catch { txt = '# ' + b.t + '\n책을 불러오지 못했어요.'; }
    if (!cur || cur.b !== b) return;
    if (document.fonts?.ready) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);
    cur.blocks = parse(txt, b.pr ? 'pr' : b.ko);
    // 읽던 자리
    const saved = +(localStorage.getItem('epw.bk.' + id) || 0);
    cur.at = step() === 2 ? 1 : 0;
    if (saved > 0) { while (pageStart(cur.at + step()) && cur.pages[cur.at + step()][0] <= saved) cur.at += step(); }
    show();
  }
  return { openPicker, read, close, get isOpen() { return !!cur; } };
}
