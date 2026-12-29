// 밸런스 게임(2~10명): 둘 중 하나를 고르고 통화로 왜 골랐는지 떠드는 게임. 시간 제한·점수·승패가 없다(사용자가 정함: 친구들과 편하게 얘기하는 용도).
// 모두 고르면(또는 누가 '결과 보기'를 누르면) 공개: 양쪽 비율 막대 + 고른 사람 이름. 아무나 '다음 질문'을 누를 때까지 그대로 있다.
// 고르는 동안은 누가 골랐는지만 보이고 뭘 골랐는지는 공개 때까지 숨김(바꿀 수 있음), 마음에 안 들면 '다른 질문'.
// 질문은 직접 쓴 것(QUESTIONS, 폰 하나 판 onephone.js 도 같이 씀): 바로 답하기 어렵고 서로 우길 수 있는 웃긴 것만. 짜장/짬뽕 같은 뻔한 취향 질문은 넣지 말 것.
import { L, B, KO } from '../i18n.js';
const KOR = [
  // 극악
  ['토마토맛 토', '토맛 토마토'], ['똥맛 카레', '카레맛 똥'], ['팔만대장경 다 읽기', '대장내시경 팔만 번 하기'], ['평생 양말 젖어 있기', '평생 팬티 끼어 있기'],
  ['내 폰 알림음이 방귀 소리', '내 방귀 소리가 폰 알림음'], ['재채기할 때마다 방귀', '웃을 때마다 콧물'], ['머리카락이 전부 스파게티', '손가락이 전부 소시지'], ['평생 머리 못 감기', '평생 이 못 닦기'],
  ['바퀴벌레가 말 걸기', '모기가 이름 부르기'], ['내 방에 바퀴 한 마리 (못 찾음)', '내 방에 귀신 하나 (착함)'], ['바퀴 1마리가 사람만 함', '손톱만 한 바퀴 1만 마리'], ['매일 레고 한 번 밟기', '매일 새끼발가락 한 번 찧기'],
  ['평생 딸꾹질', '평생 재채기 나올랑 말랑'], ['민트초코 국밥', '김치찌개 빙수'], ['콜라에 밥 말아 먹기', '사이다에 라면 끓여 먹기'], ['얼굴에 배꼽', '배에 코'],
  // 흑역사·폰
  ['엄마한테 검색 기록 공개', '단톡방에 사진첩 공개'], ['내 속마음 전광판에 중계', '내 흑역사 유튜브 인기 1위'], ['뒷담을 당사자에게 전송', '고백을 가족 단톡에 전송'], ['전 애인 스토리에 실수로 하트', '짝사랑 3년 전 사진에 하트'],
  ['지하철에서 이어폰 빠져 아이돌 직캠', '수업 중에 이어폰 빠져 내 노래 녹음'], ['선생님한테 "엄마"라고 부르기', '친구 엄마한테 "자기야"라고 부르기'], ['잠꼬대 생중계', '샤워할 때 노래 생중계'], ['새벽 감성 글 박제', '중2 때 셀카 박제'],
  ['평생 숏폼 금지', '평생 배달 음식 금지'], ['폰 배터리 항상 3%', '와이파이 항상 한 칸'], ['카톡 1 평생 안 없어짐', '읽자마자 상대한테 알림 감'], ['AI 가 내 카톡 대신 답장', '엄마가 내 카톡 대신 답장'],
  ['평생 셀카는 기본 카메라만', '평생 사진은 증명사진만'], ['스크린타임 하루 1시간', '친구들한테 스크린타임 공개'],
  // 연애
  ['애인이 내 친구 깻잎 떼어 주기', '애인이 내 친구 패딩 잠가 주기'], ['애인이 내 친구 새우 까 주기', '애인이 내 친구랑 우산 같이 쓰기'], ['전 애인이 내 절친이랑 사귐', '절친이 내 짝사랑이랑 사귐'], ['환승이별 당하기', '잠수이별 당하기'],
  ['하루 연락 100번 하는 애인', '사흘에 한 번 연락하는 애인'], ['전 애인이랑 절친인 애인', '이성 친구 100명인 애인'], ['매일 싸우고 매일 화해', '절대 안 싸우는데 말도 안 함'], ['애인이 내 폰 매일 검사', '애인 폰에 비밀 폴더 있음'],
  ['첫 데이트에 국밥집', '첫 데이트에 PC방'], ['MBTI 로 사람 거르는 애인', '사주로 사람 거르는 애인'], ['내 생일 까먹은 애인', '전 애인 생일 챙기는 애인'], ['전 애인 결혼식 축가 부르기', '내 결혼식에 전 애인이 축가'],
  // 친구
  ['약속마다 2시간 늦는 친구', '약속마다 1시간 전에 취소하는 친구'], ['돈 안 갚는 친구', '돈 갚으라고 매일 말하는 친구'], ['내 비밀 다 말하고 다니는 친구', '나한테만 비밀 숨기는 친구'], ['한 입만 하고 반 먹는 친구', '"나 배불러" 하고 다 뺏어 먹는 친구'],
  ['여행 계획 분 단위로 짜는 친구', '공항에서 "우리 어디 가?" 하는 친구'], ['노래방에서 마이크 안 놓는 친구', '노래방에서 발라드만 10곡 부르는 친구'], ['내 옷 다 따라 사는 친구', '내 말투 다 따라 하는 친구'], ['T 100% 친구한테 고민 상담', 'F 100% 친구한테 팩트 체크'],
  ['무인도에 제일 시끄러운 친구랑', '무인도에 혼자'], ['친구들이랑 평생 같이 살기', '친구들 평생 1년에 하루만 보기'],
  // 돈·인생
  ['월 200 받는 백수', '월 1000 받고 주 6일 야근'], ['지금 1억', '50% 확률로 100억'], ['10년 전으로 가서 코인 사기', '10년 뒤로 가서 로또 번호 보기'], ['100억 받고 평생 폰 없이', '그냥 지금처럼 살기'],
  ['걸을 때마다 100원', '숨 참는 1초마다 500원'], ['외모 상위 1%', '통장 상위 1%'], ['얼굴 천재인데 말하면 깸', '평범한데 말하면 다 반함'], ['다 아는 연예인, 악플 100만', '아무도 모르는 부자'],
  ['시험 전날 아무것도 안 했는데 50점', '한 달 밤새웠는데 60점'], ['평생 월요일만', '평생 일요일 밤만'], ['기억 갖고 초등학교 1학년으로', '지금 당장 50살 건물주'], ['좋아하는 연예인이랑 하루', '현금 1000만 원'],
  // 초능력·상상
  ['투명 인간인데 옷은 보임', '하늘을 나는데 걷는 속도'], ['순간이동인데 알몸으로 도착', '시간 정지인데 나도 같이 멈춤'], ['남의 속마음 다 들림 (끌 수 없음)', '내 속마음 다 들림 (하루 10분)'], ['좀비 세상에 첫날 감염', '좀비 세상에 나 혼자 생존'],
  ['오리만 한 말 100마리와 싸우기', '말만 한 오리 1마리와 싸우기'], ['고릴라 1마리가 이긴다', '맨손 인간 100명이 이긴다'], ['동물이 나한테만 욕함', '동물이 나만 보면 도망감'], ['평생 BGM 이 따라다님', '평생 웃음 효과음이 따라다님'],
  ['모든 문을 발로만 열기', '모든 대답을 노래로만 하기'], ['평생 존댓말만 쓰기', '평생 사극 말투만 쓰기'], ['키 3m', '키 1m'], ['하루가 48시간', '일주일에 주말이 4일'],
  // 음식
  ['평생 떡볶이 금지', '평생 치킨 금지'], ['평생 라면만 먹기', '평생 라면 못 먹기'], ['마라탕에 밥 비벼 먹기', '탕후루를 국에 찍어 먹기'], ['평생 얼죽아', '평생 뜨거운 커피만'],
  ['치킨 다리 다 뺏기기', '피자 토핑 다 뺏기기'], ['김치 없는 라면', '단무지 없는 짜장면'],
];
// 영어로 할 때(옮긴 것이 아니라 영어로 웃긴 것으로 따로 씀)
const ENG = [
  ["Pizza-flavored ice cream", "Ice cream-flavored pizza"], ["Wet socks forever", "A wedgie forever"], ["Your ringtone is a fart", "Your farts sound like your ringtone"], ["Fart every time you sneeze", "Snort every time you laugh"],
  ["Spaghetti for hair", "Sausages for fingers"], ["Never wash your hair again", "Never brush your teeth again"], ["Cockroaches can talk to you", "Mosquitoes know your name"], ["A roach in your room you can't find", "A ghost in your room, but it's nice"],
  ["Step on a Lego every day", "Stub your toe every day"], ["Hiccup forever", "Always about to sneeze"], ["Mint chocolate soup", "Tuna milkshake"], ["Cereal with soda", "Coffee with orange juice"],
  ["A belly button on your face", "A nose on your belly"], ["Drink a cup of ketchup", "Eat a spoon of wasabi"], ["Mom sees your search history", "The group chat sees your camera roll"], ["Your thoughts on a billboard", "Your worst moment trending at #1"],
  ["Send the gossip to the person it's about", "Send your love letter to the family chat"], ["Like your ex's story by accident", "Like your crush's photo from three years ago"], ["Call your teacher Mom", "Call your friend's mom babe"], ["Livestream your sleep talking", "Livestream your shower singing"],
  ["Your middle school selfies go viral", "Your 3 a.m. posts go viral"], ["No short videos ever again", "No food delivery ever again"], ["Phone always at 3%", "Wi-Fi always at one bar"], ["AI answers all your texts", "Your mom answers all your texts"],
  ["One hour of screen time a day", "Your friends see all your screen time"], ["Your partner feeds your friend", "Your partner shares a coat with your friend"], ["Your ex dates your best friend", "Your best friend dates your crush"], ["Dumped by text", "Ghosted"],
  ["Texts you 100 times a day", "Texts you every three days"], ["Best friends with their ex", "Has 100 'just friends'"], ["Fight and make up every day", "Never fight, never talk"], ["Checks your phone every day", "Has a secret folder on theirs"],
  ["Judges people by zodiac sign", "Judges people by their playlist"], ["Forgets your birthday", "Remembers their ex's birthday"], ["Sing at your ex's wedding", "Your ex sings at yours"], ["Always two hours late", "Always cancels an hour before"],
  ["Never pays you back", "Asks for their money every day"], ["Tells everyone your secrets", "Hides secrets only from you"], ["Asks for one bite, eats half", "Says they're full, eats it all"], ["Plans the trip by the minute", "Asks at the airport where you're going"],
  ["Never lets go of the karaoke mic", "Sings ten slow songs in a row"], ["Copies all your clothes", "Copies the way you talk"], ["Desert island with your loudest friend", "Desert island alone"], ["Live with your friends forever", "See your friends one day a year"],
  ["$2,000 a month for nothing", "$10,000 a month, six-day weeks"], ["$100,000 now", "50% chance of $10 million"], ["Go back 10 years and buy crypto", "Go forward 10 years and see the lottery numbers"], ["$10 million but no phone ever", "Just live like now"],
  ["10 cents a step", "50 cents per second you hold your breath"], ["Top 1% looks", "Top 1% bank account"], ["Famous with a million haters", "Rich and nobody knows"], ["Studied nothing, got 50", "Studied all month, got 60"],
  ["Every day is Monday", "Every night is Sunday night"], ["Back to first grade with your memories", "Suddenly 50 with a big house"], ["A day with your favorite celebrity", "$10,000 in cash"], ["Invisible, but your clothes aren't", "Fly, but only at walking speed"],
  ["Teleport, but arrive naked", "Stop time, but you freeze too"], ["Hear everyone's thoughts, always", "Everyone hears yours, 10 minutes a day"], ["Bitten on day one of the zombies", "The only one left alive"], ["Fight 100 duck-sized horses", "Fight one horse-sized duck"],
  ["One gorilla wins", "100 people with bare hands win"], ["Animals only swear at you", "Animals run away from you"], ["Your own theme music everywhere", "A laugh track everywhere"], ["Open every door with your feet", "Sing every answer"],
  ["10 feet tall", "3 feet tall"], ["48-hour days", "Four-day weekends"], ["No pizza ever again", "No fried chicken ever again"], ["Only noodles forever", "Never noodles again"],
  ["Only iced coffee, even in winter", "Only hot coffee, even in summer"], ["Someone eats all your fries", "Someone eats all your pizza toppings"],
];
export const QUESTIONS = KO ? KOR : ENG;
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const isBot = (u) => String(u).startsWith('bot:');
const live = (S) => S.order.filter((u) => !(S.gone || []).includes(u));

function next(S, ctx) {
  const Q = S.qs || QUESTIONS;
  if (S.used.length >= Q.length) { S.ph = 'end'; S.over = { text: B('질문을 다 봤어요', 'No more questions') }; return; }
  let q; do q = Math.floor(ctx.rnd() * Q.length); while (S.used.includes(q));
  S.n++; S.used.push(q); S.q = q; S.votes = {}; S.round = `${S.id}:${S.n}`; S.ph = 'vote';
}
const full = (S) => live(S).every((u) => u in S.votes);

export default {
  key: 'balance', title: L('밸런스 게임', 'Would You Rather'), min: 2, max: 10,
  rules: L('둘 중 하나를 골라요. 시간 제한 없이 왜 골랐는지 얘기해 보세요.', 'Pick one of two. No time limit, so talk about why.'),
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, n: 0, used: [], gone: [], qs: ctx.pack ? ctx.pack.items.map((x) => [x.a, x.b]) : null }); // qs = 내 팩(packs.js)
    next(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over || (S.gone || []).includes(uid)) return;
    if (m.a === 'pick' && S.ph === 'vote') { S.votes[uid] = +m.v === 1 ? 1 : 0; if (full(S)) S.ph = 'reveal'; return; }
    if (+m.v !== S.n) return; // 버튼에 질문 번호를 실어 보냄: 둘이 같이 눌러도 한 번만 넘어감
    if (m.a === 'show' && S.ph === 'vote' && Object.keys(S.votes).length) S.ph = 'reveal';
    else if ((m.a === 'next' && S.ph === 'reveal') || (m.a === 'skip' && S.ph === 'vote')) next(S, ctx);
  },
  tick: () => false,
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'vote' || uid in S.votes) return null;
    if (mem.r !== S.round) { mem.r = S.round; mem.at = ctx.now() + 1500 + ctx.rnd() * 3500; return null; }
    return ctx.now() < mem.at ? null : { a: 'pick', v: ctx.rnd() < 0.5 ? 0 : 1 };
  },
  leave(S, uid) {
    (S.gone ||= []).push(uid); if (S.ph === 'vote') delete S.votes[uid];
    if (live(S).filter((u) => !isBot(u)).length < 1 || live(S).length < 2) { S.ph = 'end'; S.over = { text: B('끝!', 'Done!') }; return; }
    if (S.ph === 'vote' && full(S)) S.ph = 'reveal';
  },
  pub(S) {
    return {
      id: S.id, round: S.round, order: S.order, ph: S.ph, n: S.n, q: (S.qs || QUESTIONS)[S.q] || ['', ''],
      voted: Object.keys(S.votes || {}), votes: S.ph === 'vote' ? null : S.votes, gone: S.gone || [],
    };
  },
  priv(S, uid) { return S.ph === 'vote' && uid in (S.votes || {}) ? { pick: S.votes[uid] } : {}; },
  status(s) {
    if (s.ph === 'vote') return L('둘 중 하나를 골라 주세요', 'Pick one');
    const v = Object.values(s.votes || {}), b = v.filter(Boolean).length, a = v.length - b;
    return !a || !b ? L('모두 같은 쪽!', 'Everyone agrees!') : a === b ? L('딱 반반! 서로 설득해 보세요', 'A tie! Change their minds') : `${a} : ${b} ${L('왜 골랐는지 얘기해 보세요', 'Tell us why')}`;
  },
  badge: () => '',
  under(s, u, me, priv, over) {
    if (over) return '';
    if (s.ph === 'vote') return s.voted.includes(u) ? `<span class="dr-ok">${L('골랐어요', 'Picked')}</span>` : '';
    return s.votes && u in s.votes ? `<span class="bl-tag">${esc(s.q[s.votes[u]])}</span>` : '';
  },
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') return `<div class="g-panel bl-panel"><b class="bl-end">${L(`질문 ${s.n}개를 얘기했어요`, `You talked about ${s.n}`)}</b></div>`;
    const rev = s.ph === 'reveal', mine = rev ? s.votes?.[me] : priv?.pick;
    const n = rev ? [0, 1].map((k) => Object.values(s.votes).filter((v) => v === k).length) : [0, 0], tot = n[0] + n[1];
    const side = (k) => {
      const pct = tot ? Math.round((n[k] / tot) * 100) : 0;
      const who = rev ? Object.keys(s.votes).filter((u) => s.votes[u] === k).map(nm).join(', ') : '';
      const cls = `bl-opt bl-${k ? 'b' : 'a'}${mine === k ? ' sel' : ''}${rev && n[k] > n[1 - k] ? ' maj' : ''}${rev ? ' rev' : ''}`;
      const body = `<b>${esc(s.q[k])}</b>${rev ? `<span class="bl-pct">${pct}%</span><span class="bl-who">${who || '&nbsp;'}</span><i class="bl-bar" style="--p:${pct}%"></i>` : ''}`;
      return rev ? `<div class="${cls}">${body}</div>` : `<button class="${cls}" data-a="pick" data-v="${k}">${body}</button>`;
    };
    const b = (a, t, cls = '') => `<button class="tb-btn sm${cls}" data-a="${a}" data-v="${s.n}">${t}</button>`;
    const foot = rev ? b('next', L('다음 질문', 'Next question')) : (s.voted.length ? b('show', L('결과 보기', 'Show results')) : '') + b('skip', L('다른 질문', 'Another question'), ' ghost');
    return `<div class="g-panel bl-panel"><div class="bl-row">${side(0)}<span class="bl-vs">VS</span>${side(1)}</div><div class="bl-foot"><span class="dr-n">${s.n}</span>${foot}</div></div>`;
  },
};
