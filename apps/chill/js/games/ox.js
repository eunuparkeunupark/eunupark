// OX 퀴즈(2~10명): 상식 문제 10개. 한 문제 12초 동안 O·X 중 하나를 고름(바꿔도 됨, 누가 어디 섰는지 모두에게 보임 = 캠이 그쪽 칸으로).
// 모두 고르면 3초 뒤 정답. 정답 공개(6초): 맞힌 쪽 초록·틀린 쪽 빨강, 틀린 사람은 불에 타서 탈락. 모두 틀리면 아무도 탈락하지 않음.
// 한 명만 남거나 10문제가 끝나면 살아남은 사람이 승리. 화면은 js/oxui.js.
import { L, B, KO } from '../i18n.js';
const T = { q: 12000, early: 3000, reveal: 6000 };
const TOTAL = 10;
// [문제, 정답(1 = O, 0 = X), 짧은 풀이]
const KOR = [
  ['박혁거세는 알에서 태어났다', 1, '신라를 세운 박혁거세는 알에서 태어났다는 신화가 전해져요'],
  ['세종대왕은 조선의 4대 왕이다', 1, '태조·정종·태종 다음 네 번째 왕이에요'],
  ['훈민정음을 처음 만들었을 때 글자는 28자였다', 1, '지금은 그중 4자를 안 써서 24자예요'],
  ['임진왜란은 1592년에 일어났다', 1, '1592년부터 1598년까지 이어졌어요'],
  ['고려를 세운 사람은 왕건이다', 1, '918년에 고려를 세웠어요'],
  ['조선을 세운 사람은 이성계다', 1, '1392년에 조선을 세웠어요'],
  ['신사임당은 율곡 이이의 어머니다', 1, '그래서 오만 원권과 오천 원권이 모자 사이예요'],
  ['경복궁은 고려 시대에 지었다', 0, '조선 태조 때(1395년) 지었어요'],
  ['독도는 동도와 서도, 두 큰 섬과 작은 바위섬들로 되어 있다', 1, '동도·서도와 89개의 작은 섬으로 되어 있어요'],
  ['한라산은 남한에서 가장 높은 산이다', 1, '높이 1,947m 예요'],
  ['남한에서 가장 긴 강은 한강이다', 0, '낙동강이 더 길어요'],
  ['태극기의 네 괘는 건·곤·감·리다', 1, '하늘·땅·물·불을 뜻해요'],
  ['무궁화는 우리나라 나라꽃이다', 1, '애국가에도 나와요'],
  ['바나나는 나무에서 열린다', 0, '바나나는 아주 큰 풀이에요'],
  ['토마토는 식물학적으로 열매다', 1, '꽃이 지고 씨를 품은 열매예요'],
  ['문어의 심장은 세 개다', 1, '아가미 심장 둘 + 몸 심장 하나'],
  ['거미는 곤충이다', 0, '다리가 8개인 거미류예요. 곤충은 다리 6개'],
  ['박쥐는 새다', 0, '새끼를 낳아 젖을 먹이는 포유류예요'],
  ['고래는 물고기다', 0, '폐로 숨 쉬는 포유류예요'],
  ['펭귄은 북극에 산다', 0, '펭귄은 남반구에 살아요'],
  ['낙타 혹에는 물이 들어 있다', 0, '혹에는 지방이 들어 있어요'],
  ['달은 스스로 빛을 낸다', 0, '햇빛을 반사해서 밝게 보여요'],
  ['태양계에서 가장 뜨거운 행성은 금성이다', 1, '두꺼운 이산화탄소 대기 때문에 수성보다 뜨거워요'],
  ['태양계에서 가장 큰 행성은 토성이다', 0, '목성이 가장 커요'],
  ['우주에서는 소리가 들리지 않는다', 1, '소리를 전할 공기가 없어서요'],
  ['어른의 뼈는 약 206개다', 1, '아기 때는 300개쯤인데 자라면서 붙어요'],
  ['금붕어의 기억력은 3초다', 0, '몇 달 동안 기억한다는 연구가 있어요'],
  ['기린의 목뼈 개수는 사람과 같다', 1, '둘 다 7개예요. 기린은 하나하나가 길어요'],
  ['코끼리는 네 발을 다 떼고 점프하지 못한다', 1, '몸이 너무 무거워서 점프를 못 해요'],
  ['상어의 뼈대는 연골로 되어 있다', 1, '딱딱한 뼈가 아니라 물렁뼈예요'],
  ['달팽이는 이빨이 있다', 1, '혀처럼 생긴 치설에 아주 작은 이빨이 수천 개 있어요'],
  ['북극곰의 피부는 검은색이다', 1, '털은 투명하고 피부는 검어요'],
  ['번개는 천둥소리보다 먼저 보인다', 1, '빛이 소리보다 훨씬 빨라요'],
  ['다이아몬드는 탄소로 되어 있다', 1, '연필심(흑연)과 같은 탄소예요'],
  ['공기 중에 가장 많은 기체는 산소다', 0, '질소가 약 78%로 가장 많아요'],
  ['지구에서 가장 넓은 바다는 대서양이다', 0, '태평양이 가장 넓어요'],
  ['에베레스트산은 해발 고도로 세계에서 가장 높은 산이다', 1, '약 8,849m 예요'],
  ['오스트레일리아의 수도는 시드니다', 0, '수도는 캔버라예요'],
  ['캐나다의 수도는 토론토다', 0, '수도는 오타와예요'],
  ['브라질 사람들은 주로 스페인어를 쓴다', 0, '브라질은 포르투갈어를 써요'],
  ['피라미드는 이집트에만 있다', 0, '수단·멕시코 같은 곳에도 있어요'],
  ['만리장성은 우주에서 맨눈으로 보인다', 0, '폭이 좁아서 맨눈으로는 안 보여요'],
  ['면적이 가장 넓은 나라는 러시아다', 1, '두 번째인 캐나다보다 훨씬 넓어요'],
  ['지금 인구가 가장 많은 나라는 인도다', 1, '2023년에 중국을 넘었어요'],
  ['올림픽 오륜기의 고리는 다섯 개다', 1, '다섯 대륙을 뜻해요'],
  ['축구는 한 팀에 11명이 경기장에서 뛴다', 1, '골키퍼까지 11명이에요'],
  ['탁구공은 노란색만 쓸 수 있다', 0, '공식 경기에서는 흰색이나 주황색을 써요'],
  ['마라톤 거리는 42.195km 다', 1, '1908년 런던 올림픽 때 정해졌어요'],
  ['일반 피아노 건반은 88개다', 1, '흰 건반 52개 + 검은 건반 36개'],
  ['모나리자는 레오나르도 다빈치가 그렸다', 1, '프랑스 루브르 박물관에 있어요'],
  ["'별이 빛나는 밤'은 피카소의 그림이다", 0, '빈센트 반 고흐의 그림이에요'],
  ['베토벤은 귀가 안 들리게 된 뒤에도 작곡했다', 1, '교향곡 9번(합창)도 그 뒤에 썼어요'],
  ['1년은 정확히 365일이다', 0, '약 365.24일이라서 4년마다 윤년이 있어요'],
  ['시계의 시침은 하루에 두 바퀴 돈다', 1, '12시간에 한 바퀴예요'],
  ['빨간 물감과 파란 물감을 섞으면 초록색이 된다', 0, '보라색이 돼요'],
  ['빛의 삼원색은 빨강·초록·파랑이다', 1, '셋을 다 섞으면 흰빛이 돼요'],
  ['같은 부피면 얼음이 물보다 무겁다', 0, '얼음이 더 가벼워서 물에 떠요'],
  ['소금물은 맹물보다 낮은 온도에서 언다', 1, '그래서 겨울에 길에 염화칼슘을 뿌려요'],
  ['김장 문화는 유네스코 인류무형문화유산이다', 1, '2013년에 올랐어요'],
  ['붕어빵에는 붕어가 들어간다', 0, '붕어 모양 틀에 구운 팥빵이에요'],
  ['혀는 부위마다 느끼는 맛이 따로 정해져 있다', 0, '혀 전체가 모든 맛을 느껴요'],
  ['개미는 자기 몸무게보다 훨씬 무거운 것을 들 수 있다', 1, '몸무게의 수십 배를 들어요'],
  ['해파리는 뇌가 없다', 1, '몸 전체에 퍼진 신경망으로 움직여요'],
  ['물고기도 잠을 잔다', 1, '눈꺼풀이 없어서 눈을 뜬 채로 쉬어요'],
  ['고양이는 단맛을 못 느낀다', 1, '단맛을 느끼는 유전자가 작동하지 않아요'],
  ['개는 색을 전혀 못 본다', 0, '파랑과 노랑 계열은 구분해요'],
  ['소의 위는 네 칸으로 나뉘어 있다', 1, '되새김질을 하려고 네 칸이에요'],
  ['코알라는 곰이다', 0, '배에 주머니가 있는 유대류예요'],
  ['판다는 곰과 동물이다', 1, '대나무를 먹는 곰이에요'],
  ['손톱은 발톱보다 빨리 자란다', 1, '손톱이 두세 배쯤 빨라요'],
  ['남극에도 사막이 있다', 1, '비·눈이 아주 적어서 남극 대륙 전체가 사막이에요'],
  ['남극은 북극보다 춥다', 1, '남극은 높은 얼음 대륙, 북극은 바다라서요'],
  ['지구에서는 늘 달의 같은 면만 보인다', 1, '달이 한 바퀴 도는 동안 스스로도 한 바퀴 돌아서요'],
  ['명왕성은 지금도 태양계의 행성이다', 0, '2006년에 왜소행성이 됐어요'],
  ['만 원권에는 세종대왕이 그려져 있다', 1, '뒷면에는 혼천의가 있어요'],
  ['천 원권에는 이순신 장군이 그려져 있다', 0, '천 원권은 퇴계 이황, 이순신은 100원 동전이에요'],
  ['서울 지하철 2호선은 동그랗게 도는 순환선이다', 1, '본선이 한 바퀴를 돌아요'],
  ['한국과 일본의 표준시는 같다', 1, '둘 다 세계 표준시보다 9시간 빨라요'],
  ['우리나라 광역시는 6곳이다', 1, '부산·대구·인천·광주·대전·울산'],
  ['우리나라에서 가장 큰 섬은 제주도다', 1, '두 번째는 거제도예요'],
  ['꿀벌은 침을 쏘면 대부분 죽는다', 1, '침에 갈고리가 있어서 몸에서 떨어져 나가요'],
  ['사람의 몸은 절반 넘게 물이다', 1, '어른은 약 60% 가 물이에요'],
  ['카멜레온은 기분과 온도에 따라 몸 색을 바꾼다', 1, '숨으려고만 바꾸는 게 아니에요'],
  ['딸기의 씨는 열매 안쪽에 있다', 0, '겉에 박힌 작은 점들이 씨(열매)예요'],
];
// 영어로 할 때(한국에서만 아는 문제는 빼고 따로 씀)
const ENG = [
  ["Bananas grow on trees", 0, "A banana plant is actually a giant herb"],
  ["A tomato is a fruit", 1, "It grows from a flower and holds seeds"],
  ["An octopus has three hearts", 1, "Two for the gills, one for the body"],
  ["Spiders are insects", 0, "They have eight legs, so they're arachnids"],
  ["Bats are birds", 0, "They're mammals and feed milk to their young"],
  ["Whales are fish", 0, "They're mammals that breathe air"],
  ["Penguins live at the North Pole", 0, "They live in the southern half of the world"],
  ["A camel's hump is full of water", 0, "It stores fat"],
  ["The moon makes its own light", 0, "It reflects sunlight"],
  ["Venus is the hottest planet", 1, "Its thick air traps more heat than Mercury"],
  ["Saturn is the biggest planet", 0, "Jupiter is"],
  ["You can't hear sound in space", 1, "There's no air to carry it"],
  ["Adults have about 206 bones", 1, "Babies have around 300, and some join up"],
  ["A goldfish forgets after 3 seconds", 0, "Studies show they remember for months"],
  ["Giraffes have as many neck bones as people", 1, "Both have seven"],
  ["Elephants can't jump", 1, "They can't get all four feet off the ground"],
  ["A shark's skeleton is cartilage", 1, "No hard bones at all"],
  ["Snails have teeth", 1, "Thousands of tiny ones on the tongue"],
  ["A polar bear's skin is black", 1, "The fur is see-through"],
  ["You see lightning before you hear thunder", 1, "Light is much faster than sound"],
  ["Diamonds are made of carbon", 1, "Just like the graphite in a pencil"],
  ["Air is mostly oxygen", 0, "About 78% is nitrogen"],
  ["The Atlantic is the biggest ocean", 0, "The Pacific is"],
  ["Everest is the highest mountain above sea level", 1, "About 8,849 m"],
  ["Sydney is the capital of Australia", 0, "It's Canberra"],
  ["Toronto is the capital of Canada", 0, "It's Ottawa"],
  ["People in Brazil mostly speak Spanish", 0, "They speak Portuguese"],
  ["Pyramids are only in Egypt", 0, "Sudan and Mexico have them too"],
  ["You can see the Great Wall from the moon", 0, "It's far too narrow"],
  ["Russia is the largest country by area", 1, "Much larger than Canada, in second place"],
  ["India has the most people of any country", 1, "It passed China in 2023"],
  ["The Olympic flag has five rings", 1, "They stand for five continents"],
  ["A soccer team has 11 players on the field", 1, "That includes the goalkeeper"],
  ["A marathon is 42.195 km", 1, "Set at the 1908 London Olympics"],
  ["A piano has 88 keys", 1, "52 white and 36 black"],
  ["Leonardo da Vinci painted the Mona Lisa", 1, "It hangs in the Louvre"],
  ["Picasso painted The Starry Night", 0, "Vincent van Gogh did"],
  ["Beethoven kept composing after going deaf", 1, "His Ninth Symphony came after"],
  ["A year is exactly 365 days", 0, "About 365.24, so we have leap years"],
  ["The hour hand goes around twice a day", 1, "Once every 12 hours"],
  ["Red and blue paint make green", 0, "They make purple"],
  ["Red, green and blue are the primary colors of light", 1, "Mix all three and you get white"],
  ["Ice is heavier than the same volume of water", 0, "It's lighter, so it floats"],
  ["Salt water freezes at a lower temperature", 1, "That's why roads get salted"],
  ["Each part of the tongue tastes just one flavor", 0, "The whole tongue tastes everything"],
  ["Ants can lift more than their own weight", 1, "Many times more"],
  ["Jellyfish have no brain", 1, "They have a net of nerves"],
  ["Fish sleep", 1, "Most rest with their eyes open"],
  ["Cats can't taste sweetness", 1, "Their gene for it doesn't work"],
  ["Dogs see no color at all", 0, "They can tell blue from yellow"],
  ["A cow's stomach has four parts", 1, "It helps them digest grass"],
  ["Koalas are bears", 0, "They're marsupials with a pouch"],
  ["Giant pandas are bears", 1, "Bears that eat bamboo"],
  ["Fingernails grow faster than toenails", 1, "Two or three times faster"],
  ["Antarctica is a desert", 1, "It gets very little rain or snow"],
  ["The South Pole is colder than the North Pole", 1, "It's high land, while the north is sea"],
  ["We always see the same side of the moon", 1, "It spins once per trip around us"],
  ["Pluto is still a planet", 0, "It became a dwarf planet in 2006"],
  ["Honeybees usually die after stinging a person", 1, "The barbed stinger pulls out"],
  ["More than half of your body is water", 1, "About 60% in adults"],
  ["Strawberry seeds are on the inside", 0, "They're the little dots outside"],
  ["South Korea and Japan share a time zone", 1, "Both are nine hours ahead of UTC"],
];
export const QS = KO ? KOR : ENG;
const isBot = (u) => String(u).startsWith('bot:');
const live = (S) => S.alive.filter((u) => !(S.gone || []).includes(u));

function go(S, ph, ctx, ms) { S.ph = ph; S.t0 = ctx.now(); S.until = S.t0 + ms; }
function next(S, ctx) {
  S.burn = []; S.saved = false;
  if (S.n >= TOTAL || (S.order.length > 1 && live(S).length <= 1)) { finish(S); return; }
  S.n++;
  let q; do q = Math.floor(ctx.rnd() * QS.length); while (S.used.includes(q) && S.used.length < QS.length);
  S.used.push(q); S.q = q; S.picks = {}; S.round = `${S.id}:${S.n}`;
  go(S, 'q', ctx, T.q);
}
function reveal(S, ctx) {
  const ans = QS[S.q][1], al = live(S);
  const wrong = al.filter((u) => S.picks[u] !== ans);
  for (const u of al) if (S.picks[u] === ans) S.right[u] = (S.right[u] || 0) + 1;
  if (wrong.length && wrong.length === al.length) S.saved = true; // 모두 틀림: 아무도 탈락하지 않음
  else { S.burn = wrong; S.alive = S.alive.filter((u) => !wrong.includes(u)); S.dead.push(...wrong); }
  go(S, 'reveal', ctx, T.reveal);
}
function finish(S) {
  S.ph = 'end';
  const win = live(S);
  S.over = win.length ? { win } : { text: B('아무도 살아남지 못했어요', 'No one survived') };
}

export default {
  key: 'ox', title: L('OX 퀴즈', 'O/X Quiz'), min: 2, max: 10,
  rules: L('O 와 X 중 정답 쪽에 서세요. 틀리면 불에 타서 탈락!', 'Stand on O for true or X for false. Get it wrong and you burn!'),
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, alive: players.slice(), dead: [], n: 0, used: [], right: {}, picks: {}, burn: [], gone: [] });
    next(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over || S.ph !== 'q' || !live(S).includes(uid) || m.a !== 'pick') return;
    S.picks[uid] = +m.v === 1 ? 1 : 0;
    if (live(S).every((u) => u in S.picks)) S.until = Math.min(S.until, ctx.now() + T.early);
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'q') reveal(S, ctx); else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'q' || !live(S).includes(uid) || uid in S.picks) return null;
    if (mem.r !== S.round) { mem.r = S.round; mem.at = ctx.now() + 1500 + ctx.rnd() * 7000; return null; }
    if (ctx.now() < mem.at) return null;
    const ans = QS[S.q][1];
    return { a: 'pick', v: ctx.rnd() < 0.7 ? ans : 1 - ans };
  },
  leave(S, uid, ctx) {
    (S.gone ||= []).push(uid); delete S.picks?.[uid];
    if (live(S).filter((u) => !isBot(u)).length < 1) { finish(S); return; }
    if (S.ph === 'q' && live(S).length && live(S).every((u) => u in S.picks)) S.until = Math.min(S.until, ctx.now() + T.early);
  },
  pub(S) {
    const open = S.ph !== 'q', Q = QS[S.q] || ['', 1, ''];
    return {
      id: S.id, round: S.round, order: S.order, ph: S.ph, until: S.until, n: S.n, total: TOTAL,
      q: Q[0], ans: open ? Q[1] : null, note: open ? Q[2] : '', picks: S.picks, alive: live(S), dead: S.dead, burn: S.burn || [], saved: !!S.saved,
      right: S.right, gone: S.gone || [],
    };
  },
  status(s) { return s.ph === 'q' ? L('O 와 X 중에 골라 주세요', 'O for true, X for false') : s.ph === 'reveal' ? (s.saved ? L('모두 틀려서 아무도 탈락하지 않았어요', 'Everyone was wrong, so no one is out') : '') : ''; },
  badge(s, u) { return s.dead.includes(u) ? L('탈락', 'Out') : String(s.right[u] || 0); },
  view() { return '<div class="ox-slot"></div>'; },
};
