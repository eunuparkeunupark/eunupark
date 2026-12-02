import type { GameEvent } from "../../engine/types";

// 챕터 3 · 유치원 (5살)
export const CH03: GameEvent[] = [
  { id: "c03_kinder", t: "유치원", q: "이제 유치원을 갈 나이다, 어떤 유치원에 갈까?", w: 6, c: [
    { l: "영어 유치원", d: "50만원/달", fx: { m: -1.8e7, s: { int: 5, charm: 2, happy: -2 }, f: ["english_kinder", "english"] }, x: "\"Good morning!\" 매일 아침 영어로 인사한다.", log: "영어 유치원을 감", tag: ["edu", "global"] },
    { l: "일반 유치원", d: "무료", fx: { s: { charm: 3, happy: 3 } }, x: "친구들과 뛰어놀며 무럭무럭.", log: "일반 유치원을 감" },
    { l: "숲 유치원", d: "30만원/달", fx: { m: -1.08e7, s: { hp: 6, happy: 5, health: 3 }, f: ["nature_kid"] }, x: "비 오는 날에도 숲에서 진흙 놀이.", log: "숲 유치원을 감", tag: ["health"] },
    { l: "몬테소리", d: "80만원/달", req: { money: 6e7 }, fx: { m: -2.9e7, s: { int: 4, grit: 4, mental: 2 }, f: ["montessori"] }, x: "스스로 고르고 스스로 정리하는 법을 배웠다.", log: "몬테소리 유치원을 감", tag: ["edu", "luxury"] },
  ]},
  { id: "c03_talent", t: "재능 발견", q: "선생님이 아이에게 특별한 재능이 있다고 한다. 무엇일까?", w: 2, c: [
    { l: "그림", d: "", fx: { s: { charm: 3 }, f: ["art_kid"] }, x: "크레파스로 그린 그림이 상을 받았다.", log: "그림에 재능을 보임", tag: ["art"] },
    { l: "숫자", d: "", fx: { s: { int: 4, sense: 2 }, f: ["math_kid"] }, x: "다섯 살에 두 자릿수 곱셈을 한다.", log: "수학에 재능을 보임", tag: ["edu"] },
    { l: "운동", d: "", fx: { s: { hp: 5 }, f: ["sports_kid"] }, x: "달리기 시합에서 늘 1등.", log: "운동에 재능을 보임", tag: ["sports"] },
    { l: "노래·춤", d: "", fx: { s: { charm: 5 }, f: ["star_kid"] }, x: "재롱잔치의 센터.", log: "노래와 춤에 재능을 보임", tag: ["fame"] },
  ]},
  { id: "c03_piano", t: "피아노 학원", q: "동네 아이들은 다 피아노를 배운다.", c: [
    { l: "피아노", d: "월 15만원", fx: { m: -5.4e6, s: { charm: 2, grit: 2 }, f: ["piano"] }, x: "바이엘부터 시작.", log: "피아노를 배움", tag: ["art"] },
    { l: "바이올린 개인 레슨", d: "월 60만원", req: { money: 5e7 }, fx: { m: -2.2e7, s: { charm: 3, grit: 3 }, f: ["violin", "music_kid"] }, x: "엄마의 꿈, 바이올리니스트?", log: "바이올린 개인 레슨", tag: ["art", "luxury"] },
    { l: "태권도", d: "월 12만원", fx: { m: -4.3e6, s: { hp: 5, mental: 3 } }, x: "노란 띠 땄다!", log: "태권도를 배움", tag: ["sports"] },
    { l: "학원 안 감", d: "", fx: { m: 2e6, s: { happy: 3 } }, x: "놀이터가 학원이다.", log: "학원을 다니지 않음", tag: ["frugal"] },
  ]},
  { id: "c03_friend", t: "첫 친구", q: "유치원에서 단짝이 생겼다. 그 친구는…", c: [
    { l: "재벌집 아들", d: "", fx: { s: { charm: 2, rep: 3 }, f: ["rich_friend"] }, x: "생일 파티가 호텔에서 열렸다.", log: "재벌집 친구를 사귐" },
    { l: "옆집 쌍둥이", d: "", fx: { s: { happy: 4, mental: 2 }, f: ["childhood_friend"] }, x: "평생 갈 소꿉친구.", log: "평생 친구를 만남" },
    { l: "말썽꾸러기", d: "", fx: { s: { charm: 2, grit: 3, int: -1 } }, x: "같이 혼나면서 우정이 깊어졌다.", log: "말썽꾸러기 친구" },
  ]},
  { id: "c03_allowance", t: "첫 용돈", q: "엄마가 일주일 용돈 천 원을 준다.", c: [
    { l: "돼지 저금통", d: "", fx: { m: 1e5, s: { sense: 3, grit: 2 } }, x: "동전이 쌓이는 소리가 좋다.", log: "첫 용돈을 저금함", tag: ["frugal", "safe"] },
    { l: "과자 사 먹기", d: "", fx: { s: { happy: 3 } }, x: "인생은 지금 이 순간.", log: "용돈은 과자로", tag: ["happy"] },
    { l: "친구에게 장사", d: "", fx: { m: 1e5, s: { sense: 5, charm: 1 }, f: ["little_merchant"] }, x: "딱지를 사서 비싸게 팔았다. 사업가의 싹.", log: "유치원에서 딱지 장사", tag: ["biz"] },
  ]},
  { id: "c03_english_test", t: "영어 레벨 테스트", q: "엄마 친구 아들이 영유 레벨 테스트 1등이란다.", req: { any: ["english_kinder", "english_play"] }, c: [
    { l: "원어민 과외 추가", d: "월 100만원", fx: { m: -1.2e7, s: { int: 3, happy: -4 }, f: ["english"] }, x: "다섯 살의 하루 스케줄이 꽉 찼다.", log: "원어민 과외까지 추가", tag: ["edu"] },
    { l: "비교하지 않기", d: "", fx: { s: { happy: 3, mental: 3 } }, x: "\"우리 애는 우리 애 속도로.\"", log: "비교 육아 거부" },
  ]},
  { id: "c03_kids_youtube", t: "키즈 유튜브", q: "아빠가 아이 일상을 유튜브에 올려보자고 한다.", c: [
    { l: "채널 개설", d: "", r: { p: 0.3, st: "charm", win: { m: 8e7, s: { rep: 6, charm: 4, mental: -2 }, f: ["kid_youtuber"], x: "구독자 50만! 장난감 협찬이 쏟아진다." }, lose: { s: { mental: -1 }, x: "조회수 12회. 할머니만 봤다." } }, log: "키즈 유튜브 채널 개설", tag: ["fame", "risky"] },
    { l: "안 한다", d: "", fx: { s: { mental: 2 } }, x: "아이의 초상권을 지켰다.", log: "유튜브 제안 거절" },
  ]},
  { id: "c03_hospital_kid", t: "골절", q: "미끄럼틀에서 떨어져 팔이 부러졌다.", c: [
    { l: "보험 처리", d: "", req: { f: ["insured"] }, fx: { m: 2e6, s: { mental: 1 } }, x: "보험 덕분에 오히려 돈이 남았다.", log: "골절, 보험으로 처리" },
    { l: "병원비 자부담", d: "", fx: { m: -3e6, s: { grit: 2 } }, x: "깁스에 친구들이 낙서를 해줬다.", log: "미끄럼틀에서 팔 골절" },
  ]},
  { id: "c03_chess", t: "두뇌 게임", q: "집에서 즐기는 놀이는?", c: [
    { l: "바둑·체스", d: "", fx: { m: -1e6, s: { int: 4, mental: 2 } }, x: "할아버지를 이겼다!", log: "바둑에 빠짐", tag: ["edu"] },
    { l: "부루마블", d: "", fx: { s: { sense: 4, happy: 2 } }, x: "서울에 호텔을 짓는 꿈.", log: "부루마블 마스터", tag: ["invest", "re"] },
    { l: "닌텐도", d: "", fx: { m: -5e5, s: { happy: 4 }, f: ["gamer"] }, x: "마리오 점프 실력은 동네 최강.", log: "게임에 빠짐" },
  ]},
  { id: "c03_parent_invest", t: "엄마의 재테크", q: "엄마가 아이 교육비를 굴리려 한다.", c: [
    { l: "강남 아파트 갭투자", d: "대출 3억", req: { money: 1e8 }, fx: { loan: 3e8, inv: { re: 0.8 } }, x: "전세 끼고 강남 아파트를 샀다.", log: "엄마의 강남 갭투자", tag: ["re", "risky"] },
    { l: "적립식 펀드", d: "", fx: { inv: { stock: 0.2 } }, x: "매달 꼬박꼬박 펀드에 넣는다.", log: "교육비로 적립식 펀드", tag: ["invest", "safe"] },
    { l: "예금", d: "", fx: { m: 2e6 }, x: "원금 보장이 최고.", log: "교육비를 예금에", tag: ["safe"] },
  ]},
  { id: "c03_sibling_born", t: "동생 탄생", q: "엄마 배 속에 동생이 생겼다!", req: { nf: ["sibling"] }, c: [
    { l: "기뻐한다", d: "", fx: { m: -1e7, s: { happy: 3, charm: 2, grit: 2 }, f: ["sibling"] }, x: "형/언니가 되는 연습을 한다.", log: "동생이 태어남", tag: ["family"] },
    { l: "질투한다", d: "", fx: { m: -1e7, s: { mental: -2, grit: 4 }, f: ["sibling"] }, x: "엄마 사랑을 빼앗겼다. 독기가 생긴다.", log: "동생에게 질투를 느낌" },
  ]},
  { id: "c03_recital", t: "재롱잔치", q: "재롱잔치에서 맡은 역할은?", c: [
    { l: "주인공", d: "", fx: { s: { charm: 4, rep: 2 } }, x: "백설공주/왕자님 역할. 부모님 오열.", log: "재롱잔치 주인공", tag: ["fame"] },
    { l: "나무 3", d: "", fx: { s: { mental: 3, grit: 2 } }, x: "끝까지 안 움직였다. 그것도 재능.", log: "재롱잔치에서 나무 역할" },
    { l: "무대 공포로 울음", d: "", fx: { s: { mental: -2, happy: -1 } }, x: "무대 위에서 엉엉 울었다.", log: "재롱잔치에서 울어버림" },
  ]},
  { id: "c03_reading", t: "전집 영업", q: "전집 판매원이 300만원짜리 과학 전집을 권한다.", c: [
    { l: "구매", d: "300만원", fx: { m: -3e6 }, r: { p: 0.5, st: "int", win: { s: { int: 5 }, f: ["reader"], x: "닳도록 읽었다. 과학 박사!" }, lose: { s: { int: 1 }, x: "책장 인테리어가 됐다." } }, log: "300만원 전집을 구매", tag: ["edu"] },
    { l: "도서관 이용", d: "", fx: { s: { int: 2, grit: 1 }, f: ["reader"] }, x: "매주 도서관 나들이.", log: "도서관을 애용함", tag: ["frugal", "edu"] },
  ]},
  { id: "c03_rural_life", t: "시골 유치원", q: "읍내 유치원까지 버스로 40분이다.", req: { any: ["rural", "farm", "island"] }, c: [
    { l: "도시 이모 집으로 유학", d: "", fx: { m: -5e6, s: { int: 3, happy: -3 }, f: ["moved_city"] }, x: "다섯 살에 엄마 품을 떠났다.", log: "도시로 조기 유학", tag: ["edu"] },
    { l: "자연 속에서", d: "", fx: { s: { hp: 5, happy: 4, mental: 3 } }, x: "개구리 잡고 메뚜기 쫓고.", log: "시골에서 뛰어놀며 자람" },
  ]},
  { id: "c03_poor_kinder", t: "유치원비 고민", q: "형편이 어려워 유치원비가 부담이다.", req: { any: ["poor", "debt_family"] }, c: [
    { l: "지원금 유치원", d: "", fx: { s: { charm: 2 } }, x: "누리과정 지원으로 다닐 수 있었다.", log: "지원금으로 유치원을 다님" },
    { l: "엄마가 알바 추가", d: "", fx: { m: 5e6, s: { happy: -2, grit: 3 } }, x: "엄마가 새벽 알바를 시작했다.", log: "엄마가 알바를 늘림" },
  ]},
  { id: "c03_chaebol_kid", t: "후계 교육", q: "할아버지가 손주를 회장실로 불렀다.", req: { f: ["chaebol"] }, c: [
    { l: "경영 수업", d: "", fx: { s: { int: 3, sense: 5, happy: -3 }, f: ["heir_training"] }, x: "다섯 살에 재무제표를 봤다.", log: "다섯 살에 경영 수업", tag: ["biz"] },
    { l: "평범하게 키워달라", d: "", fx: { s: { happy: 4, charm: 3 } }, x: "엄마가 할아버지에게 맞섰다.", log: "평범한 아이로 자람" },
  ]},
  { id: "c03_lost", t: "미아", q: "놀이공원에서 엄마 손을 놓쳤다!", c: [
    { l: "직원에게 도움 요청", d: "", fx: { s: { mental: 3, int: 1 } }, x: "침착하게 엄마 전화번호를 말했다.", log: "미아가 됐지만 침착하게 대처" },
    { l: "울면서 찾아다님", d: "", fx: { s: { mental: -2 } }, x: "2시간 만에 엄마를 만났다.", log: "놀이공원에서 미아가 됨" },
  ]},
];
