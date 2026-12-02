import type { GameEvent } from "../../engine/types";

// 챕터 5 · 초등 고학년 (11살)
export const CH05: GameEvent[] = [
  { id: "c05_middle_prep", t: "중학교 준비", q: "중학교 진학 전, 무엇을 준비할까?", w: 3, c: [
    { l: "국제중 입시", d: "학원비 월 120만원", req: { min: { int: 55 } }, fx: { m: -2.9e7 }, r: { p: 0.35, st: "int", win: { s: { int: 5, rep: 4 }, f: ["intl_middle", "english"], x: "국제중 합격! 엄마가 동네에 떡을 돌렸다." }, lose: { s: { mental: -3 }, x: "불합격. 일반 중학교로." } }, log: "국제중 입시 도전", tag: ["edu", "risky"] },
    { l: "수학 선행 3년", d: "월 80만원", fx: { m: -1.9e7, s: { int: 5, happy: -4 }, f: ["advanced_math"] }, x: "초6이 고1 수학을 푼다.", log: "수학 3년 선행", tag: ["edu"] },
    { l: "그냥 즐기기", d: "", fx: { s: { happy: 5, charm: 3 } }, x: "초등학교의 마지막을 즐겼다.", log: "초등 시절을 마음껏 즐김", tag: ["happy"] },
  ]},
  { id: "c05_youtube", t: "유튜버의 꿈", q: "친구들이 다 유튜브를 한다. 나도 해볼까?", c: [
    { l: "게임 방송", d: "", r: { p: 0.25, st: "charm", win: { m: 3e7, s: { rep: 5, charm: 3 }, f: ["youtuber_kid"], x: "구독자 10만! 실버 버튼 획득." }, lose: { s: { int: -2 }, x: "구독자 34명. 공부할 시간만 날렸다." } }, log: "초딩 유튜버 도전", tag: ["fame", "risky"] },
    { l: "공부 브이로그", d: "", r: { p: 0.3, st: "int", win: { m: 1e7, s: { int: 2, rep: 4 }, f: ["youtuber_kid"], x: "'초6 공부법' 영상 떡상!" }, lose: { s: { mental: -1 }, x: "아무도 안 봤다." } }, log: "공부 브이로그 시작", tag: ["fame"] },
    { l: "보는 것만", d: "", fx: { s: { happy: 2, int: -1 } }, x: "매일 밤 쇼츠 무한 스크롤.", log: "유튜브 시청자로 남음" },
  ]},
  { id: "c05_smartphone", t: "첫 스마트폰", q: "드디어 스마트폰을 사준다고 한다.", c: [
    { l: "최신 아이폰", d: "150만원", fx: { m: -1.5e6, s: { charm: 2, happy: 3 } }, x: "반에서 제일 좋은 폰!", log: "최신 아이폰을 받음", tag: ["luxury"] },
    { l: "키즈폰", d: "", fx: { s: { int: 2, happy: -2 } }, x: "전화랑 문자만 된다…", log: "키즈폰을 받음", tag: ["frugal"] },
    { l: "중고폰 + 주식 1주", d: "", fx: { m: -3e5, s: { sense: 3 }, f: ["kid_stock"] }, x: "남은 돈으로 애플 주식을 샀다.", log: "폰 대신 애플 주식을 삼", tag: ["invest"] },
  ]},
  { id: "c05_science", t: "과학 영재원", q: "교육청 과학 영재원 모집 공고가 붙었다.", req: { min: { int: 55 } }, c: [
    { l: "지원", d: "", r: { p: 0.4, st: "int", win: { s: { int: 5, rep: 3 }, f: ["science_gifted"], x: "영재원 합격! 과학고 루트 진입." }, lose: { s: { mental: -2 }, x: "탈락. 내년을 노린다." } }, log: "과학 영재원 지원", tag: ["edu"] },
    { l: "관심 없음", d: "", fx: {}, x: "과학은 시험 볼 때만.", log: "영재원 미지원" },
  ]},
  { id: "c05_move_daechi", t: "대치동 이사", q: "엄마가 대치동 이사를 고민한다.", req: { nf: ["daechi"], money: 1e8 }, c: [
    { l: "대치동 전세", d: "", fx: { m: -2e7, s: { int: 5, happy: -4 }, f: ["daechi", "gangnam"] }, x: "학원가 한복판. 밤 10시에도 불야성.", log: "대치동으로 이사", tag: ["edu"] },
    { l: "지금 동네 유지", d: "", fx: { s: { happy: 2 } }, x: "친구들과 헤어지기 싫었다.", log: "이사하지 않음" },
  ]},
  { id: "c05_sports_pro", t: "체육 특기생", q: "운동부 코치가 체육 중학교 진학을 권한다.", req: { any: ["soccer", "swimmer", "sports_kid"] }, c: [
    { l: "체육중 진학", d: "", fx: { m: -1e7, s: { hp: 6, int: -4 }, f: ["sports_track"] }, x: "운동선수의 길을 택했다.", log: "체육 중학교로 진학", tag: ["sports", "risky"] },
    { l: "공부와 병행", d: "", fx: { s: { hp: 2, int: 1 } }, x: "운동은 취미로 남겼다.", log: "운동은 취미로" },
  ]},
  { id: "c05_puberty", t: "사춘기 시작", q: "사춘기가 일찍 왔다. 부모님과 자주 부딪힌다.", c: [
    { l: "대화로 풀기", d: "", fx: { s: { mental: 3, happy: 2 } }, x: "가족 여행에서 속 얘기를 나눴다.", log: "사춘기를 대화로 넘김", tag: ["family"] },
    { l: "방문 쾅", d: "", fx: { s: { mental: -2, grit: 2 } }, x: "\"엄마가 뭘 알아!\"", log: "사춘기 반항" },
    { l: "운동으로 발산", d: "", fx: { s: { hp: 4, mental: 2 } }, x: "농구 코트에서 땀으로 풀었다.", log: "운동으로 사춘기를 넘김", tag: ["sports"] },
  ]},
  { id: "c05_pocket_biz", t: "꼬마 사업가", q: "학교 앞에서 슬라임이 유행이다.", c: [
    { l: "슬라임 만들어 팔기", d: "", r: { p: 0.55, st: "sense", win: { m: 2e6, s: { sense: 4, charm: 2 }, f: ["little_merchant"], x: "한 달 매출 200만원! 선생님께 걸렸지만." }, lose: { m: -2e5, s: { rep: -2 }, x: "재료비만 쓰고 반품 폭탄." } }, log: "슬라임 장사", tag: ["biz"] },
    { l: "포켓몬 카드 리셀", d: "", r: { p: 0.5, st: "luck", win: { m: 3e6, s: { sense: 3 }, x: "레어 카드가 50만원에 팔렸다!" }, lose: { m: -5e5, x: "가짜 카드를 샀다." } }, log: "포켓몬 카드 리셀", tag: ["invest", "risky"] },
    { l: "관심 없음", d: "", fx: {}, x: "돈보다 친구.", log: "장사에 관심 없음" },
  ]},
  { id: "c05_violin_comp", t: "음악 콩쿠르", q: "음악 선생님이 콩쿠르 출전을 권한다.", req: { any: ["piano", "violin", "music_kid"] }, c: [
    { l: "출전", d: "레슨비 500만원", fx: { m: -5e6 }, r: { p: 0.4, st: "grit", win: { s: { charm: 4, rep: 4 }, f: ["music_track"], x: "1등! 예중 진학 추천서." }, lose: { s: { mental: -2 }, x: "입상 실패." } }, log: "음악 콩쿠르 출전", tag: ["art"] },
    { l: "취미로만", d: "", fx: { s: { happy: 2 } }, x: "좋아하는 곡만 친다.", log: "음악은 취미로" },
  ]},
  { id: "c05_divorce_custody", t: "가족의 변화", q: "아빠 회사가 지방으로 이전한다.", c: [
    { l: "온 가족 이사", d: "", fx: { s: { charm: -1, happy: -1, hp: 2 }, f: ["moved_local"] }, x: "새 학교, 새 친구.", log: "아빠 따라 지방으로 이사" },
    { l: "주말 부부", d: "", fx: { m: -5e6, s: { mental: -1 } }, x: "아빠는 금요일 밤에만 온다.", log: "아빠와 주말 가족" },
    { l: "아빠 이직", d: "", r: { p: 0.5, win: { m: 2e7, x: "더 좋은 조건으로 이직했다." }, lose: { m: -2e7, x: "이직 후 연봉이 깎였다." } }, log: "아빠가 이직함" },
  ]},
  { id: "c05_webtoon", t: "그림 실력", q: "공책 구석 낙서가 반에서 인기다.", req: { any: ["art_kid", "manga_kid"] }, c: [
    { l: "웹툰 공모전", d: "", r: { p: 0.3, st: "charm", win: { m: 5e6, s: { rep: 4 }, f: ["webtoon_kid"], x: "어린이 웹툰 공모전 대상!" }, lose: { s: { grit: 2 }, x: "낙선. 그래도 계속 그린다." } }, log: "웹툰 공모전 도전", tag: ["art"] },
    { l: "미술 학원", d: "월 30만원", fx: { m: -1e7, s: { charm: 3 }, f: ["art_track"] }, x: "입시 미술의 시작.", log: "미술 학원 등록", tag: ["art", "edu"] },
  ]},
  { id: "c05_english_lv", t: "영어 실력", q: "영어 실력을 어떻게 키울까?", c: [
    { l: "어학연수 1년", d: "5000만원", req: { money: 1e8 }, fx: { m: -5e7, s: { int: 3, charm: 3 }, f: ["english", "lived_abroad"] }, x: "뉴질랜드 1년. 귀가 트였다.", log: "초등 해외 어학연수 1년", tag: ["global", "luxury"] },
    { l: "전화 영어", d: "월 15만원", fx: { m: -3.6e6, s: { int: 2 } }, x: "필리핀 선생님과 매일 10분.", log: "전화 영어", tag: ["edu", "frugal"] },
    { l: "미드로 독학", d: "", fx: { s: { int: 1, happy: 2 } }, r: { p: 0.4, st: "grit", win: { f: ["english"], x: "자막 없이 본다!" }, lose: { x: "결국 한글 자막." } }, log: "미드로 영어 공부", tag: ["global"] },
  ]},
  { id: "c05_chaebol_school", t: "후계자 수업", q: "그룹 계열사 견학. 아이에게 질문이 쏟아진다.", req: { f: ["chaebol"] }, c: [
    { l: "총명하게 답변", d: "", r: { p: 0.5, st: "int", win: { s: { rep: 6 }, f: ["heir_favored"], x: "할아버지 눈에 들었다." }, lose: { s: { mental: -3 }, x: "사촌이 더 똑똑해 보였다." } }, log: "계열사 견학", tag: ["biz"] },
    { l: "관심 없음", d: "", fx: { s: { happy: 2 } }, x: "엘리베이터만 타고 놀았다.", log: "경영에 관심 없음" },
  ]},
  { id: "c05_sick", t: "성장통", q: "키가 반에서 제일 작다.", c: [
    { l: "성장 호르몬 주사", d: "연 1500만원", req: { money: 5e7 }, fx: { m: -3e7 }, r: { p: 0.6, win: { s: { charm: 4, hp: 2 }, x: "1년에 10cm가 컸다!" }, lose: { s: { mental: -2 }, x: "효과는 미미했다." } }, log: "성장 호르몬 주사", tag: ["luxury"] },
    { l: "줄넘기 + 우유", d: "", fx: { s: { hp: 3, health: 2 } }, x: "매일 줄넘기 1000개.", log: "줄넘기로 키 크기", tag: ["sports"] },
  ]},
  { id: "c05_volunteer", t: "봉사 활동", q: "학교 봉사 시간을 어떻게 채울까?", c: [
    { l: "유기견 보호소", d: "", fx: { s: { mental: 3, happy: 3 } }, x: "강아지들이 반겨준다.", log: "유기견 보호소 봉사", tag: ["happy"] },
    { l: "엄마가 대리 신청", d: "", fx: { s: { rep: -1 } }, x: "서류상으로만 봉사왕.", log: "봉사 시간을 서류로 채움" },
    { l: "독거노인 도시락", d: "", fx: { s: { charm: 2, rep: 3 }, f: ["kind_heart"] }, x: "할머니가 사탕을 쥐여주셨다.", log: "독거노인 도시락 봉사" },
  ]},
  { id: "c05_rural_city", t: "도시로의 유학", q: "시골 학교가 폐교 위기다.", req: { any: ["rural", "farm", "island"] }, c: [
    { l: "도시 학교로 전학", d: "", fx: { m: -1e7, s: { int: 3, happy: -2 }, f: ["moved_city"] }, x: "처음 본 에스컬레이터.", log: "도시로 전학" },
    { l: "작은 학교에 남기", d: "", fx: { s: { charm: 3, happy: 3 } }, x: "전교생 12명. 모두가 가족.", log: "시골 학교에 남음" },
  ]},
];
