import type { GameEvent } from "../../engine/types";

// 챕터 4 · 초등학교 입학 (8살)
export const CH04: GameEvent[] = [
  { id: "c04_school", t: "초등학교", q: "어느 초등학교에 입학할까?", w: 4, c: [
    { l: "동네 공립초", d: "무료", fx: { s: { charm: 3, happy: 3 } }, x: "걸어서 5분. 동네 친구들과 함께.", log: "동네 공립초에 입학" },
    { l: "사립초", d: "연 1000만원", req: { money: 6e7 }, fx: { m: -6e7, s: { int: 4, rep: 3 }, f: ["private_elem"] }, x: "추첨 경쟁률 10:1을 뚫었다.", log: "사립초등학교에 입학", tag: ["edu", "luxury"] },
    { l: "국제학교", d: "연 3000만원", req: { money: 2e8 }, fx: { m: -1.8e8, s: { int: 4, charm: 4 }, f: ["intl_school", "english", "global_net"] }, x: "반 친구들 국적이 12개.", log: "국제학교에 입학", tag: ["global", "luxury"] },
    { l: "대안학교", d: "연 600만원", fx: { m: -3.6e7, s: { happy: 6, charm: 3, int: -2 }, f: ["alt_school"] }, x: "시험 없는 학교. 텃밭 가꾸기가 수업.", log: "대안학교에 입학", tag: ["happy"] },
  ]},
  { id: "c04_academy", t: "학원 뺑뺑이", q: "방과 후 일정을 정하자.", w: 3, c: [
    { l: "학원 5개", d: "월 150만원", fx: { m: -5.4e7, s: { int: 6, happy: -6, mental: -3 }, f: ["academy_kid"] }, x: "수학·영어·논술·코딩·피아노. 밤 9시 귀가.", log: "초등학생 때 학원 5개", tag: ["edu"] },
    { l: "학원 1~2개", d: "월 40만원", fx: { m: -1.4e7, s: { int: 3 } }, x: "적당히, 꾸준히.", log: "학원 1~2개를 다님", tag: ["edu", "safe"] },
    { l: "학원 안 다님", d: "", fx: { s: { happy: 5, charm: 2 } }, x: "해 질 때까지 놀이터.", log: "학원을 다니지 않음", tag: ["frugal", "happy"] },
    { l: "엄마표 홈스쿨", d: "", fx: { s: { int: 4, mental: 2, charm: -1 } }, x: "엄마가 직접 문제집을 채점한다.", log: "엄마표 공부", tag: ["edu", "frugal"] },
  ]},
  { id: "c04_coding", t: "코딩 교육", q: "학교에서 코딩 수업이 시작됐다. 흥미가 생긴다.", c: [
    { l: "코딩 학원 등록", d: "월 30만원", fx: { m: -1.08e7, s: { int: 3, sense: 1 }, f: ["coder"] }, x: "스크래치로 게임을 만들었다.", log: "코딩을 배우기 시작", tag: ["tech", "edu"] },
    { l: "유튜브로 독학", d: "", fx: { s: { int: 2, grit: 3 }, f: ["coder"] }, r: { p: 0.5, st: "int", win: { s: { int: 3 }, x: "혼자서 웹사이트를 만들었다!" }, lose: { x: "에러 메시지에 지쳐 포기했다." } }, log: "코딩을 독학함", tag: ["tech"] },
    { l: "관심 없음", d: "", fx: { s: { happy: 1 } }, x: "컴퓨터는 게임용.", log: "코딩에 관심 없음" },
  ]},
  { id: "c04_sports_team", t: "스포츠 클럽", q: "체육 선생님이 축구부/수영부 선수를 뽑는다.", req: { min: { hp: 50 } }, c: [
    { l: "축구부 입단", d: "", fx: { m: -5e6, s: { hp: 6, charm: 3, int: -2 }, f: ["soccer"] }, x: "주장 완장을 찼다.", log: "초등 축구부 입단", tag: ["sports"] },
    { l: "수영 선수반", d: "", fx: { m: -8e6, s: { hp: 7, grit: 4, int: -2 }, f: ["swimmer"] }, x: "새벽 5시 수영장. 전국 대회 목표.", log: "수영 선수반", tag: ["sports"] },
    { l: "공부에 집중", d: "", fx: { s: { int: 2 } }, x: "운동은 취미로만.", log: "운동부 제안 거절", tag: ["edu"] },
  ]},
  { id: "c04_bully", t: "교실의 그림자", q: "반에서 따돌림당하는 친구가 있다.", c: [
    { l: "편들어준다", d: "", fx: { s: { mental: 3, rep: 4, charm: 2 }, f: ["kind_heart"] }, r: { p: 0.6, st: "charm", win: { s: { happy: 2 }, x: "친구가 생겼고 반 분위기가 바뀌었다." }, lose: { s: { mental: -4 }, f: ["bullied"], x: "나까지 표적이 됐다…" } }, log: "따돌림당하는 친구 편을 듦" },
    { l: "모른 척", d: "", fx: { s: { mental: -1 } }, x: "마음 한구석이 불편했다.", log: "따돌림을 모른 척함" },
    { l: "선생님께 알림", d: "", fx: { s: { rep: 2, mental: 1 } }, x: "어른이 해결해줬다.", log: "선생님께 알림" },
  ]},
  { id: "c04_class_pres", t: "반장 선거", q: "반장 선거에 나갈까?", c: [
    { l: "출마", d: "", r: { p: 0.45, st: "charm", win: { s: { charm: 4, rep: 4, mental: 2 }, f: ["class_president"], x: "당선! 사탕 공약이 통했다." }, lose: { s: { mental: -2, grit: 2 }, x: "2표 차 낙선." } }, log: "반장 선거 출마", tag: ["fame"] },
    { l: "친구 선거운동", d: "", fx: { s: { charm: 3 } }, x: "킹메이커의 재능.", log: "친구 선거 참모" },
  ]},
  { id: "c04_math_olymp", t: "수학 경시대회", q: "담임 선생님이 수학 경시대회를 추천한다.", req: { min: { int: 55 } }, c: [
    { l: "도전", d: "", fx: { m: -3e6 }, r: { p: 0.35, st: "int", win: { s: { int: 5, rep: 5 }, f: ["olympiad"], x: "전국 금상! 영재원 합격." }, lose: { s: { mental: -2, int: 1 }, x: "본선 탈락. 그래도 경험." } }, log: "수학 경시대회 도전", tag: ["edu", "risky"] },
    { l: "패스", d: "", fx: { s: { happy: 2 } }, x: "경쟁은 사양.", log: "경시대회 불참" },
  ]},
  { id: "c04_game_addict", t: "게임 중독?", q: "하루 5시간 게임을 한다.", req: { any: ["gamer", "screen_kid"] }, c: [
    { l: "프로게이머의 꿈 응원", d: "", fx: { s: { grit: 2, int: -2 }, f: ["esports_kid"] }, x: "랭킹이 오른다. 엄마는 한숨.", log: "프로게이머를 꿈꿈", tag: ["fame", "risky"] },
    { l: "게임 압수", d: "", fx: { s: { happy: -3, int: 2 } }, x: "컴퓨터 비밀번호가 바뀌었다.", log: "게임기 압수" },
    { l: "게임 만들기로 전환", d: "", fx: { s: { int: 3 }, f: ["coder"] }, x: "하는 것보다 만드는 게 더 재밌다!", log: "게임을 직접 만들기 시작", tag: ["tech"] },
  ]},
  { id: "c04_kid_account", t: "어린이 경제교실", q: "은행에서 어린이 경제교실이 열렸다.", c: [
    { l: "주식 계좌 개설", d: "세뱃돈 투자", fx: { inv: { stock: 0.05 }, s: { sense: 5 }, f: ["kid_stock"] }, x: "세뱃돈으로 첫 주식을 샀다.", log: "초등학생 때 첫 주식 매수", tag: ["invest"] },
    { l: "적금 통장", d: "", fx: { m: 5e5, s: { sense: 2, grit: 2 } }, x: "매달 용돈의 절반을 저금.", log: "어린이 적금 가입", tag: ["safe", "frugal"] },
    { l: "안 감", d: "", fx: {}, x: "돈 얘기는 지루하다.", log: "경제교실 불참" },
  ]},
  { id: "c04_glasses", t: "시력 저하", q: "칠판 글씨가 안 보인다.", c: [
    { l: "드림렌즈", d: "200만원", fx: { m: -2e6, s: { charm: 1 } }, x: "자는 동안 시력 교정.", log: "드림렌즈를 착용" },
    { l: "안경", d: "", fx: { m: -2e5 }, x: "똑똑해 보인다는 소리를 듣는다.", log: "안경을 쓰기 시작" },
  ]},
  { id: "c04_parents_fight", t: "부모님 사업", q: "부모님 가게 매출이 줄었다.", req: { any: ["merchant_family", "family_biz"] }, c: [
    { l: "온라인 판매 제안", d: "", r: { p: 0.5, st: "sense", win: { m: 5e7, s: { sense: 3 }, x: "스마트스토어 대박! 꼬마 마케터." }, lose: { m: -5e6, x: "광고비만 날렸다." } }, log: "부모님 가게에 온라인 판매를 제안", tag: ["biz", "tech"] },
    { l: "알바하며 돕기", d: "", fx: { s: { grit: 3, happy: -1 } }, x: "주말마다 가게 일을 도왔다.", log: "부모님 가게를 도움", tag: ["family"] },
  ]},
  { id: "c04_book_club", t: "독서왕", q: "학교 독서왕 대회가 열렸다.", c: [
    { l: "100권 도전", d: "", fx: { s: { int: 4, grit: 3 }, f: ["reader"] }, x: "1년 동안 132권을 읽었다.", log: "독서왕 수상", tag: ["edu"] },
    { l: "만화책만", d: "", fx: { s: { happy: 3, charm: 1 }, f: ["manga_kid"] }, x: "만화 그리기에 빠졌다.", log: "만화책에 빠짐", tag: ["art"] },
  ]},
  { id: "c04_entertainment", t: "길거리 캐스팅", q: "엔터 회사 명함을 받았다! 아역 연습생 제의.", req: { min: { charm: 55 } }, c: [
    { l: "연습생 시작", d: "", fx: { m: -1e7, s: { charm: 5, int: -3, happy: -2 }, f: ["trainee"] }, x: "학교 끝나고 매일 연습실.", log: "아역 연습생이 됨", tag: ["fame", "risky"] },
    { l: "공부가 먼저", d: "", fx: { s: { int: 2 } }, x: "명함은 서랍 속으로.", log: "캐스팅 제의 거절" },
  ]},
  { id: "c04_free_lunch", t: "급식 지원", q: "급식비 지원 대상자로 선정됐다.", req: { any: ["poor", "debt_family", "orphan"] }, c: [
    { l: "당당히 받는다", d: "", fx: { m: 1.5e6, s: { mental: 2 } }, x: "밥은 밥이다.", log: "급식 지원을 받음" },
    { l: "친구들 눈치", d: "", fx: { m: 1.5e6, s: { mental: -3, grit: 3 } }, x: "남몰래 받았다. 언젠가 성공하겠다고 다짐.", log: "가난이 부끄러웠던 어린 시절" },
  ]},
  { id: "c04_summer_camp", t: "여름 방학", q: "여름방학 계획은?", c: [
    { l: "해외 영어 캠프", d: "800만원", req: { money: 5e7 }, fx: { m: -8e6, s: { int: 2, charm: 3 }, f: ["english"] }, x: "캐나다 4주. 외국 친구가 생겼다.", log: "해외 영어 캠프", tag: ["global", "luxury"] },
    { l: "시골 할머니 댁", d: "", fx: { s: { happy: 5, hp: 3 } }, x: "수박 먹고 개울에서 멱 감기.", log: "시골 할머니 댁에서 여름방학" },
    { l: "선행 학습 특강", d: "200만원", fx: { m: -2e6, s: { int: 3, happy: -3 } }, x: "방학인데 학기 중보다 바쁘다.", log: "방학 선행 특강", tag: ["edu"] },
  ]},
  { id: "c04_rich_friend_house", t: "친구네 집", q: "친구네 집에 놀러 갔더니 집이 엄청 넓다.", c: [
    { l: "부러워서 결심", d: "", fx: { s: { grit: 5, sense: 2 }, f: ["hungry"] }, x: "\"나도 커서 부자가 될 거야.\"", log: "부자가 되겠다고 결심" },
    { l: "우리 집이 최고", d: "", fx: { s: { happy: 3, mental: 2 } }, x: "작아도 따뜻한 우리 집.", log: "우리 집이 최고라고 느낌" },
  ]},
];
