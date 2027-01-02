// 게임 찾기(게임 탭·Offline 목록 공용 pick.js 가 씀). 이름을 그대로 안 쳐도 찾는다:
//  다른 이름(할리갈리 → 동물 파이브) · 띄어쓰기 없이 · 치는 중인 글자(할ㄹ) · 초성(ㄷㅁㅍ) · 비슷하게 틀린 글자(윳노리) · 한/영을 안 바꾸고 친 것(gkfflrkffl)
// 새 게임은 WORDS 에 사람들이 부를 만한 말을 넣는다(화면에는 안 나옴, 테스트 tests/unit/chill-search.test.mjs 가 빠진 게임을 잡음).
export const WORDS = {
  race: '얼굴 레이스,카트라이더,카트,마리오카트,자동차 경주,레이싱,운전,달리기 게임,부스터,고개 운전,face race,kart,car racing,driving',
  rope: '한 줄 탈출,줄 탈출,점프맵,로프,밧줄,협동,같이 점프,스테이지,단계,사막,공원,도서관,학교,감옥,stage,픽셀파크,파쿠르,rope escape,jump map,pico park,chained together,parkour,co-op',
  dub: '더빙 게임,성우,목소리 연기,녹음,만화 더빙,애니,대사,dubbing,voice acting,voice over',
  iron: '철인 3종,철인삼종,트라이애슬론,허들,수영,자전거,장애물 달리기,올림픽,점프,triathlon,running,hurdles,olympics',
  snake: '지렁이 게임,지렁이 키우기,지렁이,뱀,뱀 게임,스네이크,슬리더,snake battle,snake,slither io,worms',
  jumprope: '줄넘기,단체 줄넘기,긴 줄넘기,꼬마야 꼬마야,오징어 게임 줄넘기,점프,뛰기,운동,jump rope,skipping rope,double dutch',
  land: '땅따먹기,땅 먹기,영역 싸움,색칠,종이 땅,스플래툰,land grab,paper io,splix,territory,splatoon',
  tele: '텔레스트레이션,그림 이어 그리기,그림 전달,갈틱폰,릴레이 그림,말 전하기,그림,sketch and pass,gartic phone,telestrations,telephone,drawing,따라 그리기,애니메이션,깜깜이,친구 그리기,이야기 그리기,배경과 주인공,빠진 조각,머리 몸통 다리,샌드위치,다 같이 한 장,명작 대결,animation,masterpiece,exquisite corpse',
  face: '표정 따라하기,표정,얼굴 흉내,이모지 따라하기,윙크,copy the face,expression,emoji,mimic',
  orange: '오렌지 게임,오렌지,손 크기,점점 크게,orange game,bigger',
  stare: '눈싸움,눈 깜빡임,눈 안 감기,눈 크게 뜨기,staring contest,blink',
  cham: '참참참,고개 돌리기,뿅망치,look away',
  mugung: '무궁화 꽃이 피었습니다,무궁화,오징어 게임,오징어게임,얼음 땡,술래,움직이면 탈락,red light green light,squid game,statues,freeze',
  yum: '냠냠,먹기,먹방,음식 먹기,입 벌리기,yum yum,eating,food,mukbang',
  parts: '누구 눈코입?,눈코입,얼굴 섞기,얼굴 맞히기,누구게,whose face,face mix,guess who',
  dodge: '폭탄 피하기,똥 피하기,피하기,장애물 피하기,bomb dodge,dodge,avoid',
  shout: '고요 속의 외침,입 모양,헤드폰,신서유기,소리 없이,이어폰,silent shout,whisper challenge,lip reading',
  act: '몸으로 말해요,몸짓,제스처,스피드 몸짓,몸으로 설명,가족오락관,charades,body language,gesture',
  yang: '내 게 뭘까?,양세찬 게임,양세찬,이마에 붙이기,나는 누구,이름 맞히기,스무고개,콜마이네임,what am i,who am i,heads up,forehead',
  liar: '라이어게임,라이어,거짓말쟁이,제시어,스파이,스파이폴,범인 찾기,liar game,liar,spyfall,impostor,undercover',
  mafia: '마피아,마피아 게임,늑대인간,타뷸라의 늑대,의사,경찰,시민,어몽어스,mafia,werewolf,among us',
  speed: '스피드 퀴즈,설명하기,단어 설명,말로 설명,speed quiz,taboo,describe',
  bomb: '폭탄 돌리기,시한폭탄,폭탄,돌리기,pass the bomb,hot potato,catch phrase',
  wordchain: '끝말잇기,끝말,쿵쿵따,단어 잇기,말 잇기,끄투,word chain,shiritori',
  hunmin: '훈민정음,초성 게임,초성 단어,자음 게임,세종대왕,한글,hangul words,korean initials',
  draw: '뭘 그렸게?,캐치마인드,그림 맞히기,그림 퀴즈,그림 그리기,마인드,what did i draw,skribbl,pictionary,drawing,catch mind',
  chosung: '초성퀴즈,초성,자음 퀴즈,ㄱㄴㄷ,initials quiz,initials',
  balance: '밸런스 게임,둘 중 하나,골라,양자택일,이것 저것,vs,would you rather,this or that',
  ox: 'OX 퀴즈,오엑스,오엑스 퀴즈,상식 퀴즈,참 거짓,맞다 틀리다,o x quiz,true or false,trivia',
  yut: '윷놀이,윷,명절,설날,민속놀이,말판,도개걸윷모,yutnori,yut',
  bingo: '빙고,빙고 게임,세 줄,bingo',
  yacht: '요트 다이스,야추,야찌,요트,주사위,주사위 게임,포커 다이스,yacht dice,yahtzee,dice',
  davinci: '다빈치 코드,숫자 추리,숫자 맞히기,타일,코다,number code,da vinci code,coda',
  ship: '배틀십,해전,배 침몰,전함,군함,바다 전투,sea battle,battleship',
  bell: '동물 파이브,동물 5,동물 다섯,동물 오,할리갈리,할리 갈리,과일 종 치기,종 치기,벨,파이브,animal five,halli galli,ring the bell',
  cards: '색깔 카드,우노,원카드,원 카드,카드 게임,색 맞추기,라스트 원,color cards,uno,one card',
  four: '사목,4목,커넥트 포,네 개 잇기,입체 사목,four in a row,connect four,connect 4',
  omok: '오목,5목,바둑,바둑돌,다섯 개 잇기,five in a row,gomoku,go',
  chess: '체스,서양 장기,장기,체크메이트,chess,checkmate',
  dance: '댄스타임,댄스,춤,춤추기,저스트 댄스,흔들기,리듬,dance time,just dance,rhythm',
  copy: '따라해보세요!,춤 따라하기,안무 따라하기,댄스 챌린지,틱톡,릴레이 댄스,copy the dance,tiktok,choreography',
  finger: '손가락 뽑기,손가락,뽑기,벌칙 뽑기,제비뽑기,당첨,finger picker,chooser,random pick',
  wheel: '돌림판,룰렛,뽑기,돌려돌려 돌림판,추첨,wheel,roulette,spinner',
};

// ── 글자를 낱자로 풀기 ──
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const SPLIT = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ', ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ' };
const KEYS = { r: 'ㄱ', R: 'ㄲ', s: 'ㄴ', e: 'ㄷ', E: 'ㄸ', f: 'ㄹ', a: 'ㅁ', q: 'ㅂ', Q: 'ㅃ', t: 'ㅅ', T: 'ㅆ', d: 'ㅇ', w: 'ㅈ', W: 'ㅉ', c: 'ㅊ', z: 'ㅋ', x: 'ㅌ', v: 'ㅍ', g: 'ㅎ', k: 'ㅏ', o: 'ㅐ', i: 'ㅑ', O: 'ㅒ', j: 'ㅓ', p: 'ㅔ', u: 'ㅕ', P: 'ㅖ', h: 'ㅗ', y: 'ㅛ', n: 'ㅜ', b: 'ㅠ', m: 'ㅡ', l: 'ㅣ' };
const flat = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const jamo = (s) => { let o = ''; for (const c of s) { const n = c.codePointAt(0) - 0xac00; if (n >= 0 && n < 11172) { const a = CHO[Math.floor(n / 588)], b = JUNG[Math.floor((n % 588) / 28)], d = JONG[n % 28]; o += a + (SPLIT[b] || b) + (SPLIT[d] || d); } else o += SPLIT[c] || c; } return o; };
const cho = (s) => [...s].map((c) => { const n = c.codePointAt(0) - 0xac00; return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c; }).join('');
// 소리가 비슷한 낱자를 하나로(ㅐ=ㅔ, ㄲ=ㄱ …)
const SAME = { ㅐ: 'ㅔ', ㅒ: 'ㅔ', ㅖ: 'ㅔ', ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ' };
const sound = (j) => [...j].map((c) => SAME[c] || c).join('');
// q 가 t 안의 어느 토막과 가장 비슷한지: 고쳐야 하는 낱자 수
function near(q, t) {
  let p = new Array(t.length + 1).fill(0);
  for (let i = 1; i <= q.length; i++) { const c = [i]; for (let j = 1; j <= t.length; j++) c[j] = Math.min(p[j - 1] + (q[i - 1] === t[j - 1] ? 0 : 1), p[j] + 1, c[j - 1] + 1); p = c; }
  return Math.min(...p);
}
const TERMS = {};
const termsOf = (k, name) => (TERMS[`${k}|${name}`] ||= [...new Set([name, ...(WORDS[k] || '').split(',')].map(flat).filter(Boolean))].map((f, i) => ({ f, j: jamo(f), s: sound(jamo(f)), c: cho(f), main: i < 2 ? 4 : 0 })));
const HAN = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;

function word(q, terms) {
  const f = flat(q); if (!f) return 0;
  const j = jamo(f), s = sound(j), only = /^[ㄱ-ㅎ]+$/.test(f), key = /^[a-z]{4,}$/i.test(q) ? jamo([...q].map((c) => KEYS[c] || KEYS[c.toLowerCase()]).join('')) : '';
  let best = 0;
  for (const t of terms) {
    let v = 0;
    if (t.f === f) v = 100;
    else if (t.f.startsWith(f)) v = 92;
    else if (f.length > 1 && t.f.includes(f)) v = 84;
    else if (only && t.c.startsWith(cho(f))) v = 88;
    else if (only && f.length > 1 && t.c.includes(f)) v = 78;
    else if (t.j.startsWith(j)) v = 86; // 치는 중인 글자
    else if (j.length > 3 && t.j.includes(j)) v = 76;
    else if (t.f.length > 1 && f.includes(t.f) && (HAN.test(t.f) || t.f.length > 3)) v = 72; // '할리갈리 하자' 처럼 더 길게 친 것
    else if (key && t.j.startsWith(key)) v = 82;
    else if (key && key.length > 4 && t.j.includes(key)) v = 72;
    else if (!only && s.length > 3) { const d = near(s, t.s), max = Math.floor(s.length * 0.3); if (d <= max) v = 70 - (d / s.length) * 60; }
    if (v) best = Math.max(best, v + t.main);
  }
  return best;
}
export function score(q, k, name = '') {
  const terms = termsOf(k, name); let v = word(q, terms);
  // 여러 낱말: 하나하나 맞는지(순서가 달라도)
  const parts = String(q).trim().split(/\s+/).filter((x) => flat(x)); if (parts.length > 1) { const a = parts.map((x) => word(x, terms)); if (a.every((x) => x >= 60)) v = Math.max(v, a.reduce((x, y) => x + y, 0) / a.length - 4); }
  return v;
}
// list: [{ key, name }] → 잘 맞는 순서대로. 딱 맞는 게 있으면 어렴풋이 비슷한 것은 뺀다
export function find(q, list, fav = () => false) {
  const r = list.map((g, i) => ({ g, i, v: score(q, g.key, g.name) })).filter((x) => x.v > 0), top = Math.max(0, ...r.map((x) => x.v));
  return r.filter((x) => x.v >= top - 26).sort((a, b) => b.v + (fav(b.g.key) ? 3 : 0) - a.v - (fav(a.g.key) ? 3 : 0) || a.i - b.i).map((x) => x.g);
}
