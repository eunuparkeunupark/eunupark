// 프리셋(룩) 목록과 필름 색 표. 색은 33×33×33 표(looks/*.bin 과 Photo 의 ../photo/films/*.bin)를 grade.js 셰이더가 입힌다.
// 표 만들기: tools/make-looks.py, 출처·라이선스: looks/LICENSE.txt, ../photo/films/LICENSE.txt

export const FILM_N = 33;
const OWN = 'hollywood tealorange clean blockbuster golden bluehour bleach day night breakingbad mexico saul joker batman dune bladerunner matrix madmax interstellar oppenheimer lalaland her budapest amelie mood chungking drive fightclub godfather twilight potter peaky euphoria stranger oldboy parasite neon fade nineties noir'.split(' ');
const PHOTO = 'portra400 portra800 gold200 kodachrome64 ektachrome fuji400h superia400 velvia50 800t xpro200 px680 px70 pola669 trix400 trix1600 hp5 delta3200 pola665'.split(' ');
// 프로젝트에 저장되는 이름 → 파일. 이 표에 없는 이름은 쓰지 않는다 (Photo 것은 p- 가 붙는다)
export const FILMS = Object.freeze(Object.assign(Object.create(null), Object.fromEntries([...OWN.map((id) => [id, `looks/${id}.bin`]), ...PHOTO.map((id) => ['p-' + id, `../photo/films/${id}.bin`])])));
export const isFilm = (id) => typeof id === 'string' && !!FILMS[id];

// g: 색보정 값(+ film = 색 표), fx: 딸린 효과. gr 입자 [세기, 크기], ha 할레이션, bl 렌즈 앞 미스트 필터 번짐, vg 비네트
const L = (id, label, d, { film = id, gr = [22, 30], ha = 0, bl = 0, vg = 0, g = {}, fx = [] } = {}) => ({
  id, label, d, g: { ...(film ? { film } : {}), ...(vg ? { vignette: vg, vigSoft: 80 } : {}), ...g },
  fx: [...(bl ? [['mist', { amount: bl * 2 }]] : []), ...(ha ? [['halation', { amount: ha }]] : []), ...fx, ...(gr ? [['filmgrain', { amount: gr[0], a: gr[1] }]] : [])],
});
export const LOOKS = [
  { id: 'original', label: '원본', d: '프리셋 없이 원래 색', g: {} },
  // 시네마: 장면을 가리지 않는 기본 영화 색
  L('hollywood', 'Hollywood', '극장 영화의 기본 색. 어디에나 어울려요', { gr: [18, 26], ha: 18, vg: 10 }),
  L('tealorange', 'Teal & Orange', '청록 그림자, 따뜻한 피부. 가장 많이 쓰는 영화 색', { gr: [16, 26], ha: 14, vg: 12 }),
  L('clean', 'Clean Film', '자연스러운 색에 필름 느낌만 살짝', { gr: [12, 22], ha: 8 }),
  L('blockbuster', 'Blockbuster', '차갑고 묵직한 액션 영화', { gr: [18, 26], vg: 18 }),
  L('golden', 'Golden Hour', '해 지기 직전의 금빛', { gr: [16, 26], ha: 26, bl: 16 }),
  L('bluehour', 'Blue Hour', '해 진 뒤의 푸른 공기', { gr: [22, 30], ha: 20, vg: 12 }),
  L('day', '35mm Day', '낮에 쓰는 영화 필름을 상영본에 인화한 색', { gr: [20, 28], ha: 12 }),
  L('night', '35mm Night', '밤과 실내에 쓰는 영화 필름', { gr: [32, 34], ha: 30 }),
  L('bleach', 'Bleach Bypass', '은을 남긴 현상. 라이언 일병 구하기처럼 거칠게', { gr: [36, 34], vg: 14 }),
  L('fade', 'Faded Film', '검정이 떠 있는 바랜 필름', { gr: [22, 30], ha: 10 }),
  // 영화 · 드라마: 그 작품의 분위기
  L('breakingbad', 'Breaking Bad', '뉴멕시코 사막의 누런 먼지와 열기', { gr: [30, 32], ha: 12, vg: 14 }),
  L('mexico', 'Mexico', '국경 너머 노랗게 타는 장면', { gr: [28, 32], ha: 14, vg: 16 }),
  L('saul', 'Better Call Saul', '또렷한 대비, 노란 빛과 청록 그림자', { gr: [16, 26], vg: 16 }),
  L('joker', 'Joker', '초록이 낀 도시, 바랜 주황 불빛', { gr: [30, 32], ha: 22, vg: 18 }),
  L('batman', 'The Batman', '어둠 속의 붉은 주황', { gr: [30, 34], ha: 34, vg: 26 }),
  L('dune', 'Dune', '색을 덜어 낸 모래와 햇빛', { gr: [20, 28], bl: 14, vg: 8 }),
  L('bladerunner', 'Blade Runner 2049', '주황 안개에 잠긴 도시', { gr: [16, 26], bl: 24, vg: 16 }),
  L('matrix', 'The Matrix', '초록 형광 빛', { gr: [24, 30], vg: 18 }),
  L('madmax', 'Mad Max', '타는 주황 사막, 짙은 파란 하늘', { gr: [16, 26], vg: 14 }),
  L('interstellar', 'Interstellar', '차분하고 서늘한 우주와 들판', { gr: [22, 28], ha: 12, bl: 10 }),
  L('oppenheimer', 'Oppenheimer', '깊은 그림자, 점잖은 갈색', { gr: [24, 28], ha: 12, vg: 14 }),
  L('lalaland', 'La La Land', '보랏빛 저녁, 선명한 원색', { gr: [18, 28], ha: 28, bl: 12 }),
  L('her', 'Her', '분홍과 살구색의 포근한 빛', { gr: [14, 26], bl: 20 }),
  L('budapest', 'Grand Budapest', '파스텔 분홍 동화', { gr: [14, 26], bl: 8 }),
  L('amelie', 'Amélie', '초록과 빨강, 꿀빛 파리', { gr: [22, 30], ha: 16, vg: 14 }),
  L('mood', 'In the Mood for Love', '화양연화. 짙은 빨강과 어두운 초록', { gr: [32, 34], ha: 30, vg: 22 }),
  L('chungking', 'Chungking Express', '중경삼림. 청록 형광등과 네온', { gr: [38, 36], ha: 34, vg: 12 }),
  L('drive', 'Drive', 'LA 의 밤, 파랑과 주황 가로등', { gr: [18, 28], ha: 30, vg: 18 }),
  L('fightclub', 'Fight Club', '누렇고 푸르스름한 지하실', { gr: [34, 34], ha: 12, vg: 22 }),
  L('godfather', 'The Godfather', '호박빛 방, 삼켜질 듯한 어둠', { gr: [32, 34], ha: 16, vg: 28 }),
  L('twilight', 'Twilight', '비 오는 숲의 푸른 회색', { gr: [22, 30], vg: 12 }),
  L('potter', 'Harry Potter', '빛바랜 청록과 촛불', { gr: [20, 28], bl: 10, vg: 22 }),
  L('peaky', 'Peaky Blinders', '연기 낀 거리, 재와 구릿빛', { gr: [26, 30], bl: 12, vg: 24 }),
  L('euphoria', 'Euphoria', '보라 밤과 반짝이는 살결', { gr: [30, 32], ha: 34, bl: 14 }),
  L('stranger', 'Stranger Things', '80년대 밤, 빨간 불빛', { gr: [30, 32], ha: 34, vg: 18 }),
  L('oldboy', 'Oldboy', '올드보이. 초록 벽과 검붉은 색', { gr: [36, 34], ha: 14, vg: 24 }),
  L('parasite', 'Parasite', '기생충. 차분한 초록 회색', { gr: [12, 24], vg: 10 }),
  // 필름: 실제로 잰 사진 필름 색 (Photo 와 같은 표)
  L('portra400', 'Portra 400', '부드럽고 따뜻한 피부', { film: 'p-portra400', gr: [22, 30], ha: 14 }),
  L('gold200', 'Gold 200', '노랗게 물든 여름 햇빛', { film: 'p-gold200', gr: [28, 32], ha: 26 }),
  L('800t', 'CineStill 800T', '네온과 가로등 둘레의 붉은 빛', { film: 'p-800t', gr: [32, 34], ha: 75 }),
  L('kodachrome64', 'Kodachrome', '옛 잡지 같은 깊은 색', { film: 'p-kodachrome64', gr: [18, 26], ha: 14 }),
  L('ektachrome', 'Ektachrome', '맑고 서늘한 슬라이드', { film: 'p-ektachrome', gr: [16, 26] }),
  L('fuji400h', 'Fuji 400H', '밝고 깨끗한 웨딩 필름', { film: 'p-fuji400h', gr: [20, 28], g: { exposure: 6 } }),
  L('superia400', 'Superia 400', '초록이 살아나는 동네 필름', { film: 'p-superia400', gr: [30, 32], ha: 20 }),
  L('velvia50', 'Velvia 50', '풍경을 위한 가장 진한 색', { film: 'p-velvia50', gr: [12, 24], g: { exposure: 5 } }),
  // 흑백
  L('noir', 'Film Noir', '깊은 검정과 날카로운 빛', { gr: [36, 34], bl: 10, vg: 34 }),
  L('trix400', 'Tri-X 400', '다큐멘터리의 표준 흑백', { film: 'p-trix400', gr: [40, 36], g: { contrast: 6 } }),
  L('hp5', 'HP5 Plus', '회색이 풍부한 부드러운 흑백', { film: 'p-hp5', gr: [36, 34] }),
  L('trix1600', 'Tri-X Push', '거칠고 진한 거리의 흑백', { film: 'p-trix1600', gr: [58, 44], g: { contrast: 10 }, vg: 16 }),
  L('silver', 'Silver Screen', '1930년대 은막의 뽀얀 빛', { film: 'p-pola665', gr: [30, 34], bl: 34, vg: 20 }),
  L('sincity', 'Sin City', '빨강만 남긴 흑백', { film: '', gr: [26, 30], vg: 30, g: { contrast: 48, blacks: -22, whites: 14 }, fx: [['selcolor', { amount: 100, a: 0, b: 24 }]] }),
  // 빈티지 · 뮤직비디오
  L('neon', 'Neon Night', '보라와 청록의 뮤직비디오 밤', { gr: [24, 30], ha: 34, bl: 18 }),
  L('nineties', '90s Film', '90년대 가족 앨범', { gr: [32, 34], ha: 16, vg: 10 }),
  L('super8', 'Super 8', '흔들리는 8mm 홈 무비', { film: 'p-px680', gr: null, vg: 38, g: { exposure: 6 }, fx: [['film', { amount: 90, a: 55, b: 70, c: 55 }]] }),
  L('camcorder', 'Camcorder', '90년대 캠코더 테이프', { film: '', gr: null, g: { contrast: 6, sat: 104, temp: 4, highlights: 8, whites: 6 }, fx: [['camcorder', { amount: 100, a: 1, b: 35, c: 45, d: 2 }]] }),
  L('y2k', 'Y2K Digicam', '2000년대 디지털카메라', { film: '', gr: null, g: { exposure: 14, contrast: 18, sat: 116, temp: -12, tint: 6, highlights: 16, whites: 14, sharpen: 35 }, fx: [['grain', { amount: 14, a: 1 }], ['chromab', { amount: 45, a: 3 }]] }),
  L('polaroid', 'Polaroid', '노란 하이라이트의 즉석 사진', { film: 'p-px70', gr: [18, 34], bl: 14, vg: 14, g: { exposure: 8 } }),
  L('xpro', 'Cross Process', '교차 현상한 강한 색', { film: 'p-xpro200', gr: [28, 32], vg: 20 }),
];
const between = (a, b) => { const i = LOOKS.findIndex((l) => l.id === a); return LOOKS.slice(i, LOOKS.findIndex((l) => l.id === b) + 1).map((l) => l.id); };
// 종류 칩. 원본은 모든 종류의 맨 앞에 보인다
export const LOOK_GROUPS = [
  { id: 'best', label: '추천', items: ['hollywood', 'tealorange', 'breakingbad', 'portra400', 'lalaland', 'golden', 'joker', 'bladerunner', '800t', 'dune', 'mood', 'gold200', 'noir', 'super8'] },
  { id: 'movie', label: '영화 · 드라마', items: between('breakingbad', 'parasite') },
  { id: 'cinema', label: '시네마', items: between('hollywood', 'fade') },
  { id: 'film', label: '필름', items: between('portra400', 'velvia50') },
  { id: 'mono', label: '흑백', items: between('noir', 'sincity') },
  { id: 'retro', label: '빈티지', items: between('neon', 'xpro') },
];

/* ---------------- 색 표 받기 ---------------- */
const tables = new Map(), going = new Map(), failed = new Map(), subs = new Set();
export const filmTable = (id) => tables.get(id) || null;
// 표를 새로 받을 때마다 알린다 (미리보기·썸네일을 다시 그리게)
export const onFilm = (f) => { subs.add(f); };
// 압축을 푼 바이트 → 셰이더가 읽는 1089×33 RGBA (파랑 단면 33장을 옆으로)
export function unpackFilm(d) {
  const n = FILM_N; if (d.length !== n ** 3 * 3) throw new Error('film table size');
  d = d.slice(); for (let i = 3; i < d.length; i++) d[i] += d[i - 3];
  const o = new Uint8Array(n ** 3 * 4);
  for (let b = 0, i = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 3) { const k = (g * n * n + b * n + r) * 4; o[k] = d[i]; o[k + 1] = d[i + 1]; o[k + 2] = d[i + 2]; o[k + 3] = 255; }
  return o;
}
export function loadFilm(id) {
  if (!isFilm(id)) return Promise.reject(new Error('no such film'));
  if (tables.has(id)) return Promise.resolve(tables.get(id));
  if (going.has(id)) return going.get(id);
  const p = (async () => {
    const r = await fetch(new URL(FILMS[id], import.meta.url)); if (!r.ok) throw new Error('film ' + r.status);
    let b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const t = unpackFilm(b); tables.set(id, t); failed.delete(id); for (const f of subs) f(id); return t;
  })();
  going.set(id, p); p.catch(() => failed.set(id, Date.now())).finally(() => going.delete(id));
  return p;
}
// 그리는 쪽: 있으면 바로, 없으면 받기 시작하고 null (실패하면 5초 뒤 다시)
export function wantFilm(id) {
  const t = tables.get(id); if (t || !isFilm(id)) return t || null;
  if (!going.has(id) && Date.now() - (failed.get(id) || 0) > 5000) loadFilm(id).catch((e) => console.warn(id, e));
  return null;
}
// 내보내기처럼 표가 꼭 있어야 하는 일의 앞에서 기다린다
export const needFilms = (clips) => Promise.all([...new Set((clips || []).map((c) => c && c.grade && c.grade.film).filter(isFilm))].map(loadFilm));
