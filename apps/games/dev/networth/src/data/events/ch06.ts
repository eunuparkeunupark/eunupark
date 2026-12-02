import type { GameEvent } from "../../engine/types";

// 챕터 6 · 중학교 (14살)
export const CH06: GameEvent[] = [
  { id: "c06_highschool_track", t: "고등학교 진학", q: "어느 고등학교를 목표로 할까?", w: 4, c: [
    { l: "과학고·영재고", d: "학원비 월 200만원", req: { min: { int: 60 } }, fx: { m: -7.2e7 }, r: { p: 0.35, st: "int", win: { s: { int: 6, rep: 5 }, f: ["science_hs"], x: "과학고 합격! 이공계 엘리트 코스." }, lose: { s: { mental: -4 }, x: "불합격. 일반고로 간다." } }, log: "과학고 입시 도전", tag: ["edu", "risky"] },
    { l: "외고·국제고", d: "월 150만원", req: { min: { int: 55 } }, fx: { m: -5.4e7 }, r: { p: 0.4, st: "int", win: { s: { int: 4, charm: 3 }, f: ["foreign_hs", "english"], x: "외고 합격! 글로벌 인재 코스." }, lose: { s: { mental: -3 }, x: "불합격." } }, log: "외고 입시 도전", tag: ["edu", "global"] },
    { l: "자사고", d: "연 1000만원", req: { money: 8e7 }, fx: { m: -3e7, s: { int: 4, rep: 3 }, f: ["private_hs"] }, x: "명문 자사고에 진학했다.", log: "자사고 진학", tag: ["edu", "luxury"] },
    { l: "일반고", d: "", fx: { s: { happy: 3 } }, x: "집 앞 일반고로.", log: "일반고 진학" },
    { l: "특성화고", d: "빠른 취업", fx: { s: { grit: 4, sense: 2 }, f: ["vocational_hs"] }, x: "기술을 배워 빨리 돈을 벌자.", log: "특성화고 진학", tag: ["safe", "frugal"] },
  ]},
  { id: "c06_crush", t: "첫사랑", q: "같은 반 그 아이에게 설렌다.", c: [
    { l: "고백한다", d: "", r: { p: 0.45, st: "charm", win: { s: { happy: 6, charm: 3 }, f: ["first_love"], x: "\"나도 너 좋아했어.\" 세상이 핑크빛." }, lose: { s: { mental: -4, grit: 3 }, x: "\"우리 그냥 친구로 지내자.\"" } }, log: "첫사랑에게 고백", tag: ["risky"] },
    { l: "몰래 짝사랑", d: "", fx: { s: { mental: -1, int: 1 } }, x: "일기장에만 이름을 적었다.", log: "첫사랑을 짝사랑" },
    { l: "공부에 집중", d: "", fx: { s: { int: 3 } }, x: "연애는 대학 가서.", log: "연애보다 공부", tag: ["edu"] },
  ]},
  { id: "c06_stock_lesson", t: "주식 공부", q: "유튜브에서 '중학생이 주식으로 1억' 영상을 봤다.", c: [
    { l: "부모 명의로 투자", d: "용돈 전부", fx: { s: { sense: 4 }, f: ["stock_early"] }, r: { p: 0.45, st: "sense", win: { m: 5e6, x: "2차전지 주식이 3배! 학교에서 주식왕." }, lose: { m: -2e6, x: "테마주에 물렸다." } }, log: "중학생 때 주식 투자 시작", tag: ["invest", "risky"] },
    { l: "경제 책 읽기", d: "", fx: { s: { sense: 5, int: 2 } }, x: "'부자 아빠 가난한 아빠'를 읽었다.", log: "경제 공부 시작", tag: ["invest", "edu"] },
    { l: "관심 없음", d: "", fx: {}, x: "그래프는 수학 시간에만.", log: "주식에 관심 없음" },
  ]},
  { id: "c06_game_rank", t: "게임 랭커", q: "게임 랭킹이 전국 100위권이다.", req: { any: ["gamer", "esports_kid"] }, c: [
    { l: "프로팀 테스트", d: "", r: { p: 0.3, st: "grit", win: { s: { rep: 5, int: -2 }, f: ["esports_track"], x: "프로팀 유스 합격!" }, lose: { s: { mental: -3 }, x: "탈락. 현실의 벽." } }, log: "프로게이머 테스트", tag: ["fame", "risky"] },
    { l: "게임 접고 공부", d: "", fx: { s: { int: 4, happy: -3 }, rf: ["esports_kid"] }, x: "계정을 친구에게 넘겼다.", log: "게임을 접고 공부", tag: ["edu"] },
  ]},
  { id: "c06_hagwon_war", t: "내신 전쟁", q: "중간고사가 다가온다.", c: [
    { l: "밤샘 공부", d: "", fx: { s: { int: 4, health: -3 } }, r: { p: 0.5, st: "int", win: { s: { rep: 3 }, x: "전교 5등!" }, lose: { s: { mental: -2 }, x: "시험 날 졸았다." } }, log: "밤새워 시험 공부", tag: ["edu"] },
    { l: "족보 구하기", d: "", fx: { s: { charm: 2, int: 1 } }, x: "선배 족보로 효율 공부.", log: "족보로 시험 대비" },
    { l: "포기", d: "", fx: { s: { happy: 3, int: -2 } }, x: "PC방 직행.", log: "시험을 포기함" },
  ]},
  { id: "c06_delinquent", t: "일탈", q: "친구들이 학교 뒤에서 담배를 권한다.", c: [
    { l: "거절", d: "", fx: { s: { mental: 3, health: 1 } }, x: "\"나 안 해.\"", log: "일탈의 유혹을 거절" },
    { l: "어울린다", d: "", fx: { s: { charm: 2, health: -4, int: -3 }, f: ["delinquent"] }, x: "학생부에 기록이 남았다.", log: "불량 서클에 어울림", tag: ["risky"] },
  ]},
  { id: "c06_coding_comp", t: "해커톤", q: "청소년 해커톤 대회가 열린다.", req: { f: ["coder"] }, c: [
    { l: "앱 출품", d: "", r: { p: 0.4, st: "int", win: { m: 5e6, s: { int: 3, rep: 5 }, f: ["hackathon_win"], x: "대상! 상금 500만원에 IT 기업 인턴 제의." }, lose: { s: { grit: 2 }, x: "본선 진출 실패." } }, log: "청소년 해커톤 출전", tag: ["tech"] },
    { l: "앱 직접 출시", d: "", r: { p: 0.3, st: "sense", win: { m: 2e7, s: { sense: 3 }, f: ["app_dev"], x: "시간표 앱 다운로드 10만!" }, lose: { s: { mental: -1 }, x: "다운로드 31회." } }, log: "중학생 앱 출시", tag: ["tech", "biz"] },
  ]},
  { id: "c06_trainee_debut", t: "연습생 생활", q: "기획사에서 데뷔조에 넣어준다고 한다.", req: { any: ["trainee", "star_kid"] }, c: [
    { l: "학교 자퇴하고 올인", d: "", fx: { s: { charm: 5, int: -6 }, f: ["idol_track", "dropout"] }, x: "하루 14시간 연습.", log: "학교를 그만두고 연습생 올인", tag: ["fame", "risky"] },
    { l: "학업과 병행", d: "", fx: { s: { charm: 2, int: -1, health: -2 } }, x: "새벽 연습, 낮엔 학교.", log: "연습생과 학업 병행" },
    { l: "포기", d: "", fx: { s: { int: 2 }, rf: ["trainee"] }, x: "연습생 계약을 해지했다.", log: "연습생 포기" },
  ]},
  { id: "c06_family_crisis", t: "아빠의 실직", q: "아빠가 회사에서 권고사직을 당했다.", w: 0.7, c: [
    { l: "학원 끊기", d: "", fx: { m: 1e7, s: { int: -2, grit: 4 } }, x: "독학으로 버텨보기로 했다.", log: "아빠 실직으로 학원을 끊음", tag: ["frugal"] },
    { l: "치킨집 창업", d: "", r: { p: 0.4, win: { m: 3e7, x: "동네 맛집으로 소문났다!" }, lose: { m: -6e7, s: { happy: -4 }, f: ["debt_family"], x: "1년 만에 폐업. 빚만 남았다." } }, log: "아빠가 치킨집 창업", tag: ["biz", "risky"] },
    { l: "재취업 응원", d: "", fx: { m: -1e7, s: { mental: 2 } }, x: "아빠는 6개월 만에 재취업했다.", log: "아빠의 재취업" },
  ]},
  { id: "c06_reading_club", t: "토론 동아리", q: "동아리를 하나 골라야 한다.", c: [
    { l: "토론·모의UN", d: "", fx: { s: { int: 2, charm: 3 }, f: ["debater"] }, x: "말빨이 늘었다.", log: "모의UN 동아리", tag: ["edu", "global"] },
    { l: "밴드", d: "", fx: { m: -1e6, s: { charm: 4, happy: 4 }, f: ["band"] }, x: "학교 축제 무대!", log: "밴드 동아리", tag: ["art"] },
    { l: "로봇", d: "", fx: { s: { int: 3, sense: 1 }, f: ["robotics"] }, x: "로봇 대회 지역 예선 통과.", log: "로봇 동아리", tag: ["tech"] },
    { l: "투자 동아리", d: "", fx: { s: { sense: 4 } }, x: "모의 투자 대회 3위.", log: "투자 동아리", tag: ["invest"] },
  ]},
  { id: "c06_abroad_study", t: "조기 유학", q: "부모님이 미국 보딩스쿨 유학을 제안한다.", req: { money: 3e8 }, c: [
    { l: "미국 보딩스쿨", d: "연 9000만원", fx: { m: -2.7e8, s: { int: 4, charm: 4, mental: -3 }, f: ["boarding_school", "english", "global_net"] }, x: "뉴잉글랜드 보딩스쿨. 아이비리그가 보인다.", log: "미국 보딩스쿨 유학", tag: ["global", "luxury", "edu"] },
    { l: "한국에 남기", d: "", fx: { s: { happy: 3 } }, x: "가족 곁에 남았다.", log: "유학 대신 한국에 남음" },
  ]},
  { id: "c06_parttime_teen", t: "용돈 벌기", q: "용돈이 부족하다.", c: [
    { l: "중고거래 리셀", d: "", r: { p: 0.55, st: "sense", win: { m: 5e6, s: { sense: 3 }, f: ["reseller"], x: "한정판 운동화 리셀로 500만원." }, lose: { m: -1e6, x: "가품을 샀다…" } }, log: "중고 리셀로 용돈 벌기", tag: ["biz", "risky"] },
    { l: "전단지 알바", d: "", fx: { m: 1e6, s: { grit: 3, hp: 1 } }, x: "땀 흘려 번 첫 돈.", log: "전단지 알바", tag: ["frugal"] },
    { l: "부모님께 조르기", d: "", fx: { m: -5e5, s: { charm: 1 } }, x: "애교로 해결.", log: "용돈 인상 협상 성공" },
  ]},
  { id: "c06_sports_injury", t: "부상", q: "운동하다 무릎 인대를 다쳤다.", req: { any: ["sports_track", "soccer", "swimmer"] }, c: [
    { l: "수술 후 재활", d: "1000만원", fx: { m: -1e7 }, r: { p: 0.6, st: "grit", win: { s: { grit: 4 }, x: "완벽히 복귀했다!" }, lose: { s: { hp: -5 }, rf: ["sports_track"], x: "선수 생활은 접어야 했다." } }, log: "인대 부상 후 재활", tag: ["sports"] },
    { l: "운동 그만두기", d: "", fx: { s: { int: 2, happy: -3 }, rf: ["sports_track"] }, x: "공부로 진로를 틀었다.", log: "부상으로 운동을 그만둠" },
  ]},
  { id: "c06_mental", t: "번아웃", q: "공부에 지쳐 아무것도 하기 싫다.", c: [
    { l: "상담 센터", d: "", fx: { m: -1e6, s: { mental: 5, happy: 3 } }, x: "마음이 한결 가벼워졌다.", log: "청소년 상담을 받음", tag: ["health"] },
    { l: "버틴다", d: "", fx: { s: { grit: 3, mental: -3 } }, x: "이를 악물었다.", log: "번아웃을 참고 버팀" },
    { l: "1년 쉬기", d: "", fx: { s: { happy: 5, int: -2 } }, x: "제주도 한 달 살기.", log: "중학교 때 쉼표", tag: ["happy"] },
  ]},
  { id: "c06_rich_kid_life", t: "명품 열풍", q: "반 친구들이 명품 패딩을 입고 다닌다.", c: [
    { l: "나도 산다", d: "300만원", fx: { m: -3e6, s: { charm: 2, happy: 2 } }, x: "패딩 하나로 인싸 등극.", log: "명품 패딩을 삼", tag: ["luxury"] },
    { l: "유행은 무시", d: "", fx: { s: { mental: 2, sense: 1 } }, x: "\"내 스타일대로.\"", log: "유행을 무시함", tag: ["frugal"] },
  ]},
  { id: "c06_grandpa_will", t: "할아버지의 편지", q: "할아버지가 돌아가시며 손주에게 남긴 것이 있다.", w: 0.7, c: [
    { l: "삼성전자 주식", d: "", fx: { m: 2e7, inv: { stock: 0.05 } }, x: "1990년에 사신 주식. 손대지 말라는 유언.", log: "할아버지께 주식을 물려받음", tag: ["invest"] },
    { l: "낡은 일기장", d: "", fx: { s: { mental: 5, grit: 4 } }, x: "할아버지의 인생이 담겨 있었다.", log: "할아버지의 일기장을 받음" },
  ]},
];
