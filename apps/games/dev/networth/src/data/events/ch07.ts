import type { GameEvent } from "../../engine/types";

// 챕터 7 · 고등학교 (17살)
export const CH07: GameEvent[] = [
  { id: "c07_track", t: "문과 vs 이과", q: "진로를 정해야 한다. 어느 쪽으로 갈까?", w: 3, c: [
    { l: "이과 (의대 목표)", d: "", req: { min: { int: 55 } }, fx: { s: { int: 3, happy: -2 }, f: ["med_track"] }, x: "목표는 의대. 하루 4시간 수면.", log: "의대를 목표로 이과 선택", tag: ["edu"] },
    { l: "이과 (공대)", d: "", fx: { s: { int: 2 }, f: ["eng_track"] }, x: "반도체·AI 시대엔 공대!", log: "공대 진로로 이과 선택", tag: ["tech", "edu"] },
    { l: "문과 (경영·경제)", d: "", fx: { s: { sense: 3, charm: 1 }, f: ["biz_track"] }, x: "CEO가 되는 꿈.", log: "경영 진로로 문과 선택", tag: ["biz"] },
    { l: "문과 (법·행정)", d: "", fx: { s: { int: 2, rep: 1 }, f: ["law_track"] }, x: "법조인이나 고시가 목표.", log: "법조인 진로로 문과 선택", tag: ["edu"] },
    { l: "예체능", d: "", fx: { s: { charm: 3, int: -1 }, f: ["art_track"] }, x: "실기 준비 시작.", log: "예체능 진로 선택", tag: ["art"] },
  ]},
  { id: "c07_tutor", t: "과외", q: "성적을 올리기 위해 무엇을 할까?", w: 2, c: [
    { l: "대치동 1타 과외", d: "월 300만원", req: { money: 1e8 }, fx: { m: -7.2e7, s: { int: 7, happy: -3 } }, x: "시간당 30만원. 성적이 수직 상승.", log: "대치동 1타 과외", tag: ["edu", "luxury"] },
    { l: "인강 + 독서실", d: "월 20만원", fx: { m: -4.8e6, s: { int: 4, grit: 3 } }, x: "새벽 1시까지 독서실.", log: "인강과 독서실로 공부", tag: ["edu", "frugal"] },
    { l: "대학생 과외", d: "월 60만원", fx: { m: -1.4e7, s: { int: 4 } }, x: "명문대 형/누나에게 과외받았다.", log: "대학생 과외", tag: ["edu"] },
    { l: "공부 대신 알바", d: "", fx: { m: 8e6, s: { int: -3, grit: 4, sense: 2 } }, x: "편의점 야간 알바. 돈의 가치를 배웠다.", log: "고등학교 때 알바", tag: ["frugal"] },
  ]},
  { id: "c07_dropout", t: "자퇴 고민", q: "학교 생활이 맞지 않는다. 자퇴하고 검정고시를 볼까?", c: [
    { l: "자퇴 후 검정고시", d: "", r: { p: 0.5, st: "grit", win: { s: { int: 4, mental: 2 }, f: ["ged"], x: "시간을 아껴 수능에 올인했다." }, lose: { s: { int: -3, mental: -4 }, f: ["ged"], x: "생활이 무너졌다." } }, log: "고등학교 자퇴", tag: ["risky"] },
    { l: "버틴다", d: "", fx: { s: { grit: 3 } }, x: "졸업장은 받자.", log: "학교를 끝까지 다님" },
  ]},
  { id: "c07_love", t: "고딩 연애", q: "같은 학원 그 사람이 고백했다.", c: [
    { l: "사귄다", d: "", fx: { s: { happy: 6, int: -2, charm: 3 } }, x: "학원 끝나고 편의점 데이트.", log: "고등학교 때 연애", tag: ["happy"] },
    { l: "수능 끝나고", d: "", fx: { s: { int: 2, mental: -1 } }, x: "\"수능 끝나고 만나자.\"", log: "연애를 미룸", tag: ["edu"] },
  ]},
  { id: "c07_award", t: "교내 대회", q: "생기부를 채울 교내 대회!", c: [
    { l: "과학 탐구대회", d: "", r: { p: 0.45, st: "int", win: { s: { rep: 4, int: 2 }, f: ["good_record"], x: "금상! 생기부 한 줄 추가." }, lose: { s: { int: 1 }, x: "참가상." } }, log: "과학 탐구대회 참가", tag: ["edu"] },
    { l: "영어 말하기", d: "", r: { p: 0.45, st: "charm", win: { s: { rep: 4 }, f: ["good_record"], x: "대상!" }, lose: { x: "떨려서 말을 더듬었다." } }, log: "영어 말하기 대회", tag: ["global"] },
    { l: "학생회장 출마", d: "", r: { p: 0.4, st: "charm", win: { s: { charm: 4, rep: 6 }, f: ["student_president", "good_record"], x: "전교 학생회장 당선!" }, lose: { s: { mental: -2 }, x: "낙선." } }, log: "학생회장 출마", tag: ["fame"] },
  ]},
  { id: "c07_crypto_teen", t: "코인 열풍", q: "반 친구가 코인으로 100만원을 1000만원으로 만들었다고 한다.", c: [
    { l: "알바비 전부 코인", d: "", fx: { f: ["crypto_early"] }, r: { p: 0.4, st: "luck", win: { m: 2e7, s: { sense: 3 }, x: "알트코인 떡상! 고3이 2000만원 부자." }, lose: { m: -3e6, s: { mental: -3, int: -2 }, x: "상장폐지. 공부도 못 했다." } }, log: "고등학생 때 코인 투자", tag: ["coin", "risky"] },
    { l: "지켜만 본다", d: "", fx: { s: { int: 1 } }, x: "\"수능이 먼저야.\"", log: "코인 열풍을 지켜봄", tag: ["safe"] },
  ]},
  { id: "c07_vocational", t: "기능 대회", q: "특성화고에서 기능경기대회 대표로 뽑혔다.", req: { f: ["vocational_hs"] }, c: [
    { l: "출전", d: "", r: { p: 0.45, st: "grit", win: { s: { rep: 5, grit: 3 }, f: ["skill_master"], x: "전국 금메달! 대기업 고졸 채용 추천." }, lose: { s: { grit: 2 }, x: "아쉽게 입상 실패." } }, log: "기능경기대회 출전", tag: ["tech"] },
    { l: "자격증 3개", d: "", fx: { s: { grit: 3, int: 1 }, f: ["certified"] }, x: "전기기능사·용접기능사·지게차.", log: "기술 자격증 3개 취득", tag: ["safe"] },
  ]},
  { id: "c07_audition", t: "오디션 프로그램", q: "TV 오디션 프로그램 예선 공고가 떴다.", req: { any: ["idol_track", "trainee", "star_kid", "band", "music_track"] }, c: [
    { l: "지원", d: "", r: { p: 0.25, st: "charm", win: { m: 5e7, s: { charm: 5, rep: 8 }, f: ["debuted"], x: "최종 데뷔조 합격! 아이돌 데뷔!" }, lose: { s: { mental: -4 }, x: "2차 예선 탈락." } }, log: "오디션 프로그램 출연", tag: ["fame", "risky"] },
    { l: "꿈을 접는다", d: "", fx: { s: { int: 3, happy: -3 }, rf: ["idol_track", "trainee"] }, x: "현실을 택했다.", log: "연예인의 꿈을 접음" },
  ]},
  { id: "c07_athlete", t: "고교 리그", q: "전국 대회 결승전, 스카우터가 지켜본다.", req: { any: ["sports_track", "soccer", "swimmer"] }, c: [
    { l: "올인", d: "", r: { p: 0.4, st: "hp", win: { s: { rep: 6, hp: 3 }, f: ["pro_scouted"], x: "MVP! 프로 구단 스카우트 확정." }, lose: { s: { mental: -3 }, x: "결승 패배. 스카우트 무산." } }, log: "고교 전국 대회 결승", tag: ["sports", "risky"] },
    { l: "체대 진학 준비", d: "", fx: { s: { int: 2 }, f: ["pe_univ"] }, x: "선수 대신 체대 입시.", log: "체대 진학 준비", tag: ["sports", "safe"] },
  ]},
  { id: "c07_parents_divorce", t: "가정 불화", q: "수험생인데 집안이 시끄럽다.", w: 0.6, c: [
    { l: "기숙학원 입소", d: "월 300만원", fx: { m: -1.8e7, s: { int: 4, mental: 2 } }, x: "집을 떠나 공부에 집중.", log: "기숙학원에 들어감", tag: ["edu"] },
    { l: "꿋꿋이 버팀", d: "", fx: { s: { grit: 5, mental: -3 } }, x: "이어폰 끼고 버텼다.", log: "가정 불화 속에서 버팀" },
  ]},
  { id: "c07_ai_tool", t: "AI 공부법", q: "AI 튜터로 공부하는 친구들이 늘었다.", c: [
    { l: "AI 튜터 활용", d: "월 3만원", fx: { m: -7e5, s: { int: 4 }, f: ["ai_native"] }, x: "모르는 건 바로 AI에게. 효율 3배.", log: "AI 튜터로 공부", tag: ["tech", "edu"] },
    { l: "숙제 대신 시키기", d: "", fx: { s: { int: -3, happy: 2 } }, x: "숙제는 완벽했지만 시험은 망했다.", log: "AI로 숙제를 때움" },
    { l: "아날로그 공부", d: "", fx: { s: { grit: 3, int: 1 } }, x: "손으로 쓰는 오답노트.", log: "손글씨 오답노트" },
  ]},
  { id: "c07_rich_abroad", t: "유학 루트", q: "해외 대학 진학을 준비할까?", req: { money: 2e8 }, c: [
    { l: "SAT·AP 올인", d: "컨설팅 5000만원", fx: { m: -5e7, s: { int: 3 }, f: ["abroad_prep", "english"] }, x: "미국 입시 컨설팅 시작.", log: "미국 대학 입시 준비", tag: ["global", "edu"] },
    { l: "국내 입시", d: "", fx: { s: { int: 1 } }, x: "한국 대학을 목표로.", log: "국내 입시 선택" },
  ]},
  { id: "c07_health", t: "수험생 건강", q: "공부하느라 몸이 망가지고 있다.", c: [
    { l: "보약 + 운동", d: "300만원", fx: { m: -3e6, s: { health: 5, hp: 3 } }, x: "체력이 곧 실력.", log: "수험생 보약과 운동", tag: ["health"] },
    { l: "에너지 드링크", d: "", fx: { s: { int: 2, health: -5 } }, x: "하루 3캔.", log: "에너지 드링크로 버팀" },
  ]},
  { id: "c07_webtoon_debut", t: "웹툰 연재", q: "취미로 올린 웹툰이 플랫폼 PD 눈에 띄었다.", req: { any: ["webtoon_kid", "art_track", "manga_kid"] }, c: [
    { l: "정식 연재", d: "", r: { p: 0.4, st: "grit", win: { m: 3e7, s: { rep: 5 }, f: ["webtoon_pro"], x: "고등학생 웹툰 작가 데뷔!" }, lose: { s: { int: -3, mental: -2 }, x: "조회수 부진으로 조기 종료." } }, log: "고등학생 웹툰 연재", tag: ["art", "risky"] },
    { l: "입시 후로 미룸", d: "", fx: { s: { int: 2 } }, x: "대학 가서 다시.", log: "웹툰 연재를 미룸" },
  ]},
  { id: "c07_startup_teen", t: "고딩 창업", q: "친구와 만든 서비스가 반응이 좋다.", req: { any: ["coder", "app_dev", "little_merchant", "reseller", "hackathon_win"] }, c: [
    { l: "법인 설립", d: "", fx: { inv: { biz: 0.3 }, f: ["teen_ceo"] }, r: { p: 0.35, st: "sense", win: { m: 5e7, s: { rep: 6 }, x: "투자 유치! 뉴스에 '10대 CEO'." }, lose: { m: -5e6, s: { int: -2 }, x: "학업과 병행하다 흐지부지." } }, log: "고등학생 때 창업", tag: ["biz", "risky"] },
    { l: "포트폴리오로만", d: "", fx: { s: { rep: 3 }, f: ["good_record"] }, x: "입시 포트폴리오에 넣었다.", log: "창업 경험을 포트폴리오로" },
  ]},
  { id: "c07_sat_mock", t: "모의고사", q: "3월 모의고사 성적표가 나왔다. 예상보다 낮다.", c: [
    { l: "재정비", d: "", fx: { s: { grit: 4, int: 2 } }, x: "플래너를 새로 샀다.", log: "모의고사 후 재정비", tag: ["edu"] },
    { l: "멘탈 붕괴", d: "", fx: { s: { mental: -4 } }, x: "일주일 동안 공부를 못 했다.", log: "모의고사로 멘탈 붕괴" },
    { l: "수시로 전략 변경", d: "", fx: { s: { charm: 2, rep: 2 } }, x: "내신과 생기부에 집중.", log: "수시로 전략 변경" },
  ]},
];
