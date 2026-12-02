import type { GameEvent } from "../../engine/types";

// 챕터 2 · 영유아기 (3살)
export const CH02: GameEvent[] = [
  { id: "c02_daycare", t: "어린이집", q: "세 살, 낮에는 누가 돌봐줄까?", w: 3, c: [
    { l: "국공립 어린이집", d: "무료 · 대기 2년", r: { p: 0.5, st: "luck", win: { s: { charm: 4, happy: 3 }, x: "운 좋게 대기 순번이 빨리 왔다!" }, lose: { m: -6e6, s: { happy: -2 }, x: "대기 탈락. 사설 어린이집으로." } }, log: "국공립 어린이집 지원", tag: ["frugal"] },
    { l: "영어 놀이학교", d: "월 150만원", req: { money: 4e7 }, fx: { m: -3.6e7, s: { int: 4, charm: 2 }, f: ["english_play"] }, x: "\"Hello, teacher!\" 세 살 영어 유치부 생활.", log: "영어 놀이학교에 다님", tag: ["edu", "global", "luxury"] },
    { l: "할머니 집", d: "무료", fx: { s: { happy: 5, health: 3, int: -1 } }, x: "할머니 밥 먹고 쑥쑥 컸다.", log: "할머니 집에서 자람", tag: ["family", "frugal"] },
    { l: "엄마가 직접", d: "엄마 경력 단절", fx: { m: -2e7, s: { happy: 4, mental: 3, int: 2 } }, x: "엄마와 1:1. 대신 엄마 월급이 사라졌다.", log: "엄마가 직접 키움", tag: ["family"] },
  ]},
  { id: "c02_hangul", t: "한글 떼기", q: "옆집 아이는 벌써 한글을 뗐다고 한다.", c: [
    { l: "학습지 시작", d: "월 15만원", fx: { m: -3.6e6, s: { int: 4, happy: -2 } }, x: "매주 선생님이 오신다.", log: "세 살에 학습지 시작", tag: ["edu"] },
    { l: "그림책 읽어주기", d: "", fx: { s: { int: 3, happy: 3 }, f: ["reader"] }, x: "잠들기 전 그림책 세 권. 책을 좋아하게 됐다.", log: "그림책을 좋아하는 아이", tag: ["edu"] },
    { l: "때가 되면 알아서", d: "", fx: { s: { happy: 3 } }, x: "급할 것 없다.", log: "한글은 천천히" },
  ]},
  { id: "c02_tablet", t: "스마트폰 육아", q: "식당에서 아이가 운다. 유튜브를 틀어줄까?", c: [
    { l: "유튜브 틀어주기", d: "", fx: { s: { int: -2, sense: 1 }, f: ["screen_kid"] }, x: "조용해졌다. 대신 화면 없이는 밥을 안 먹는다.", log: "유튜브 육아" },
    { l: "절대 금지", d: "", fx: { s: { mental: 2, happy: -1, int: 1 } }, x: "울어도 버텼다. 대신 스티커북으로.", log: "미디어 금지 육아" },
    { l: "코딩 앱으로", d: "", fx: { s: { int: 2, sense: 1 }, f: ["coder_kid"] }, x: "블록 코딩 앱을 가지고 논다.", log: "세 살에 코딩 앱", tag: ["tech", "edu"] },
  ]},
  { id: "c02_sports_class", t: "첫 운동", q: "문화센터 수업을 하나 등록하려 한다.", c: [
    { l: "아기 수영", d: "", fx: { m: -1.2e6, s: { hp: 5, health: 3 } }, x: "물을 무서워하지 않게 됐다.", log: "아기 수영 시작", tag: ["sports"] },
    { l: "발레", d: "", fx: { m: -1.5e6, s: { charm: 4, hp: 2 } }, x: "튜튜 치마를 입고 빙글빙글.", log: "발레 시작", tag: ["art"] },
    { l: "음악 놀이", d: "", fx: { m: -1e6, s: { charm: 2, happy: 3 }, f: ["music_kid"] }, x: "탬버린 하나로 행복하다.", log: "음악 놀이 수업", tag: ["art"] },
  ]},
  { id: "c02_iq_test", t: "영재 검사", q: "엄마가 영재 검사를 받아보자고 한다.", c: [
    { l: "받아본다", d: "50만원", fx: { m: -5e5 }, r: { p: 0.3, st: "int", win: { s: { int: 5, rep: 3 }, f: ["gifted"], x: "상위 1% 영재 판정! 엄마가 흥분했다." }, lose: { s: { mental: -1 }, x: "평범한 아이라는 결과. 엄마가 살짝 실망." } }, log: "영재 검사를 받음", tag: ["edu"] },
    { l: "필요 없다", d: "", fx: { s: { happy: 2 } }, x: "\"애는 애답게.\"", log: "영재 검사 안 받음" },
  ]},
  { id: "c02_pet", t: "반려동물", q: "아이가 강아지를 키우고 싶어 한다.", c: [
    { l: "강아지 입양", d: "", fx: { m: -3e6, s: { happy: 6, mental: 3 }, f: ["pet"] }, x: "평생 친구 '콩이'가 생겼다.", log: "강아지 콩이를 입양", tag: ["happy"] },
    { l: "안 된다", d: "", fx: { s: { happy: -2 } }, x: "\"엄마가 다 키우게 될 거야.\"", log: "반려동물 금지" },
  ]},
  { id: "c02_allergy", t: "아토피", q: "피부가 빨갛게 올라온다. 아토피 진단.", c: [
    { l: "유기농 식단 + 한방", d: "연 500만원", fx: { m: -5e6, s: { health: 4 } }, x: "꾸준한 관리로 많이 좋아졌다.", log: "아토피를 관리함", tag: ["health"] },
    { l: "스테로이드 연고", d: "", r: { p: 0.6, win: { s: { health: 2 }, x: "금세 가라앉았다." }, lose: { s: { health: -4, mental: -2 }, x: "재발을 반복했다." } }, log: "아토피 치료" },
    { l: "시골 공기 좋은 곳으로", d: "", req: { nf: ["rural"] }, fx: { m: -1e7, s: { health: 6, happy: 3, int: -1 }, f: ["moved_rural"] }, x: "공기 좋은 곳으로 이사하니 씻은 듯이 나았다.", log: "아토피로 시골 이사", tag: ["health"] },
  ]},
  { id: "c02_child_ad", t: "아역 오디션", q: "키즈 모델 에이전시에서 연락이 왔다.", req: { min: { charm: 55 } }, c: [
    { l: "오디션 도전", d: "", r: { p: 0.4, st: "charm", win: { m: 2e7, s: { charm: 4, rep: 5 }, f: ["child_actor"], x: "광고 3편 출연! 꼬마 스타 탄생." }, lose: { m: -3e6, s: { mental: -2 }, x: "프로필 촬영비만 나갔다." } }, log: "아역 오디션 도전", tag: ["fame", "risky"] },
    { l: "거절", d: "", fx: {}, x: "평범한 어린 시절을 택했다.", log: "아역 제의 거절" },
  ]},
  { id: "c02_toy", t: "장난감", q: "생일 선물로 뭘 사줄까?", c: [
    { l: "레고", d: "", fx: { m: -3e5, s: { int: 2, grit: 2 } }, x: "하루 종일 레고 성을 쌓는다.", log: "레고에 빠짐", tag: ["edu"] },
    { l: "장난감 마트", d: "", fx: { m: -3e5, s: { charm: 2, sense: 2 } }, x: "\"이건 천원이에요~\" 계산을 배운다.", log: "가게 놀이를 좋아함", tag: ["invest"] },
    { l: "명품 유아복", d: "", fx: { m: -2e6, s: { charm: 1 } }, x: "사진은 예쁘게 나왔다.", log: "명품 유아복", tag: ["luxury"] },
  ]},
  { id: "c02_grandma_sick", t: "할머니 병환", q: "할머니가 편찮으시다. 부모님이 간병비를 고민한다.", c: [
    { l: "요양병원", d: "", fx: { m: -1e7 }, x: "전문 간병을 받으셨다.", log: "할머니 요양병원 입원", tag: ["family"] },
    { l: "집에서 모심", d: "", fx: { m: -2e6, s: { mental: 3, happy: -2 } }, x: "할머니 곁에서 정을 배웠다.", log: "할머니를 집에서 모심", tag: ["family"] },
  ]},
  { id: "c02_moving_abroad", t: "해외 주재원", q: "아빠가 해외 주재원 발령을 받았다!", req: { nf: ["poor"] }, c: [
    { l: "미국으로", d: "3년", fx: { m: 3e7, s: { charm: 3, int: 3 }, f: ["lived_abroad", "english"] }, x: "미국에서 유아기를 보냈다. 영어 발음이 원어민.", log: "미국 주재원 가족으로 3년", tag: ["global"] },
    { l: "싱가포르로", d: "3년", fx: { m: 4e7, s: { int: 3 }, f: ["lived_abroad", "english", "bilingual"] }, x: "영어와 중국어를 동시에.", log: "싱가포르에서 3년", tag: ["global"] },
    { l: "아빠만 혼자", d: "기러기", fx: { m: 5e7, s: { happy: -3 } }, x: "아빠 없는 3년. 통장은 넉넉해졌다.", log: "기러기 아빠", tag: ["safe"] },
  ]},
  { id: "c02_first_word", t: "첫 말", q: "말이 트였다! 가장 많이 하는 말은?", c: [
    { l: "\"왜?\"", d: "질문 폭격기", fx: { s: { int: 4 } }, x: "하루에 질문 300개.", log: "\"왜?\"를 달고 삶", tag: ["edu"] },
    { l: "\"내 거야!\"", d: "소유욕", fx: { s: { sense: 3, grit: 2 } }, x: "벌써 소유의 개념이 확실하다.", log: "\"내 거야!\"가 입버릇", tag: ["invest"] },
    { l: "\"같이 놀자\"", d: "", fx: { s: { charm: 4, happy: 2 } }, x: "어딜 가나 친구를 만든다.", log: "친구 좋아하는 아이" },
  ]},
  { id: "c02_divorce", t: "부모님의 위기", q: "부모님이 자주 싸운다.", w: 0.6, c: [
    { l: "부부 상담", d: "", fx: { m: -3e6, s: { mental: 2 } }, x: "상담 덕분에 다시 웃음이 돌아왔다.", log: "부모님이 부부 상담을 받음" },
    { l: "이혼", d: "", fx: { mp: -0.3, s: { mental: -5, grit: 6 }, f: ["divorced_parents"] }, x: "부모님이 헤어졌다. 재산도 반으로.", log: "부모님 이혼", tag: ["family"] },
  ]},
  { id: "c02_daycare_cctv", t: "어린이집 사건", q: "어린이집에서 아이가 다쳐서 왔다.", c: [
    { l: "CCTV 확인 & 소송", d: "", r: { p: 0.6, win: { m: 1e7, s: { mental: -1 }, x: "합의금을 받았다." }, lose: { m: -5e6, s: { mental: -3 }, x: "증거 불충분. 변호사비만 날렸다." } }, log: "어린이집 소송" },
    { l: "옮기기만", d: "", fx: { s: { mental: -1 } }, x: "조용히 다른 곳으로 옮겼다.", log: "어린이집을 옮김" },
  ]},
  { id: "c02_lottery_parent", t: "아빠의 로또", q: "아빠가 꿈에서 숫자를 봤다며 로또를 산다.", c: [
    { l: "10만원어치", d: "", r: { p: 0.03, st: "luck", win: { m: 1.5e9, f: ["family_lotto"], x: "1등 당첨!!! 집안이 뒤집어졌다." }, lose: { m: -1e5, x: "꽝. 아빠는 다음 주를 기약한다." } }, log: "아빠가 로또를 삼", tag: ["risky", "gambler"] },
    { l: "말린다", d: "", fx: {}, x: "\"그 돈으로 기저귀나 사.\"", log: "아빠의 로또를 말림", tag: ["safe"] },
  ]},
  { id: "c02_church", t: "주말 활동", q: "주말마다 가족이 하는 것은?", c: [
    { l: "캠핑", d: "", fx: { m: -2e6, s: { hp: 3, happy: 4 } }, x: "별을 보며 잠들었다.", log: "주말마다 가족 캠핑", tag: ["happy"] },
    { l: "박물관·도서관", d: "", fx: { s: { int: 3, happy: 1 } }, x: "공룡 화석 앞에서 눈이 반짝.", log: "주말마다 박물관", tag: ["edu"] },
    { l: "부모님 가게 돕기", d: "", req: { any: ["merchant_family", "farm", "island"] }, fx: { m: 2e6, s: { grit: 4, sense: 3 } }, x: "꼬마 점원. 손님들이 귀여워한다.", log: "부모님 가게를 도움", tag: ["biz"] },
  ]},
];
