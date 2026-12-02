import type { GameEvent } from "../../engine/types";

// 챕터 9 · 대학 · 군대 (21살)
export const CH09: GameEvent[] = [
  { id: "c09_military", t: "군대", q: "입영 통지서가 날아왔다.", w: 3, req: { nf: ["military_academy", "us_citizen"] }, c: [
    { l: "육군 현역", d: "18개월", fx: { m: 2e7, s: { hp: 5, grit: 5, mental: 3 }, f: ["military_done"] }, x: "병장 월급 모아 2000만원. 장병적금 최고.", log: "육군 만기 전역", tag: ["safe"] },
    { l: "카투사", d: "", req: { f: ["english"] }, r: { p: 0.3, st: "luck", win: { m: 2e7, s: { charm: 3, int: 2 }, f: ["military_done", "english"], x: "카투사 당첨! 영어 실력 상승." }, lose: { m: 2e7, s: { hp: 5, grit: 4 }, f: ["military_done"], x: "탈락. 일반 육군으로." } }, log: "카투사 지원", tag: ["global"] },
    { l: "산업기능요원", d: "", req: { any: ["cs_major", "ee_major", "coder", "certified"] }, fx: { m: 5e7, s: { int: 2, sense: 2 }, f: ["military_done", "work_exp"] }, x: "스타트업에서 군 복무. 경력+월급.", log: "산업기능요원으로 복무", tag: ["tech"] },
    { l: "학사장교", d: "", fx: { m: 4e7, s: { charm: 3, grit: 4 }, f: ["military_done", "officer_exp"] }, x: "소위 계급장. 리더십 상승.", log: "장교로 복무", tag: ["safe"] },
  ]},
  { id: "c09_campus", t: "대학 생활", q: "대학 생활, 무엇에 집중할까?", w: 3, c: [
    { l: "학점 4.3", d: "", fx: { s: { int: 4, happy: -2 }, f: ["high_gpa"] }, x: "도서관 지박령.", log: "학점 관리에 올인", tag: ["edu"] },
    { l: "동아리·인맥", d: "", fx: { s: { charm: 5, happy: 4 }, f: ["network"] }, x: "선후배 인맥이 평생 재산.", log: "동아리와 인맥 쌓기", tag: ["happy"] },
    { l: "대외활동·인턴", d: "", fx: { s: { charm: 2, grit: 2 }, f: ["intern_exp"] }, x: "스펙 한 줄 추가.", log: "인턴과 대외활동", tag: ["edu"] },
    { l: "알바로 생활비", d: "", fx: { m: 2e7, s: { grit: 4, int: -1 } }, x: "과외 3개 + 카페 알바.", log: "알바로 생활비를 벌며 대학 생활", tag: ["frugal"] },
  ]},
  { id: "c09_exchange", t: "교환학생", q: "교환학생 선발 공고!", req: { any: ["univ_top", "univ_mid", "univ_kaist", "univ_local"] }, c: [
    { l: "미국", d: "1500만원", fx: { m: -1.5e7, s: { charm: 3, int: 2 }, f: ["english", "exchange"] }, x: "보스턴에서 한 학기.", log: "미국 교환학생", tag: ["global"] },
    { l: "유럽", d: "1200만원", fx: { m: -1.2e7, s: { charm: 3, happy: 4 }, f: ["exchange", "traveler"] }, x: "주말마다 다른 나라.", log: "유럽 교환학생", tag: ["global", "happy"] },
    { l: "안 간다", d: "", fx: { m: 2e6 }, x: "취업 준비가 먼저.", log: "교환학생 포기", tag: ["frugal"] },
  ]},
  { id: "c09_startup", t: "학생 창업", q: "창업 동아리 친구가 같이 하자고 한다.", c: [
    { l: "휴학하고 올인", d: "", fx: { inv: { biz: 0.5 }, f: ["startup_early"] }, r: { p: 0.3, st: "sense", win: { m: 2e8, s: { rep: 6, sense: 4 }, f: ["exit_once"], x: "시리즈 A 투자 유치 후 대기업에 매각! 20대 초반에 엑시트." }, lose: { s: { mental: -4, grit: 4 }, x: "1년 반 만에 폐업. 경험만 남았다." } }, log: "휴학하고 창업", tag: ["biz", "risky"] },
    { l: "학업과 병행", d: "", fx: { inv: { biz: 0.1 }, s: { grit: 2 } }, x: "사이드 프로젝트로 유지.", log: "학업과 창업 병행", tag: ["biz"] },
    { l: "거절", d: "", fx: {}, x: "\"나는 안정이 좋아.\"", log: "창업 제안을 거절", tag: ["safe"] },
  ]},
  { id: "c09_coin", t: "코인 대세장", q: "비트코인이 신고가를 찍었다. 다들 코인 얘기뿐.", w: 1.5, c: [
    { l: "알바비 전부 + 마통", d: "", fx: { loan: 2e7, inv: { coin: 0.9 }, f: ["crypto_holder"] }, x: "레버리지까지 썼다. 운명은 시장에.", log: "마이너스 통장까지 코인 몰빵", tag: ["coin", "risky"] },
    { l: "소액만", d: "", fx: { inv: { coin: 0.15 }, f: ["crypto_holder"] }, x: "잃어도 되는 만큼만.", log: "코인 소액 투자", tag: ["coin"] },
    { l: "ETF 적립식", d: "", fx: { inv: { stock: 0.3 }, f: ["stock_holder"] }, x: "S&P500에 매달 30만원.", log: "ETF 적립식 투자 시작", tag: ["invest", "safe"] },
    { l: "안 한다", d: "", fx: { m: 1e6 }, x: "\"그거 다 거품이야.\"", log: "코인 열풍을 무시", tag: ["safe"] },
  ]},
  { id: "c09_cert", t: "자격증", q: "취업용 자격증을 준비할까?", c: [
    { l: "CPA(회계사)", d: "2년", req: { min: { int: 55 } }, fx: { m: -1e7 }, r: { p: 0.35, st: "int", win: { f: ["cpa_pass"], s: { rep: 4 }, x: "회계사 시험 합격!" }, lose: { s: { mental: -4 }, x: "2차 불합격. 시간만 흘렀다." } }, log: "회계사 시험 도전", tag: ["edu", "risky"] },
    { l: "로스쿨", d: "3년 1억", req: { min: { int: 60 } }, fx: { m: -1e8 }, r: { p: 0.5, st: "int", win: { f: ["law_school"], s: { rep: 5 }, x: "변호사 시험 합격!" }, lose: { s: { mental: -5 }, x: "변시 탈락… 5회 제한이 압박." } }, log: "로스쿨 진학", tag: ["edu"] },
    { l: "행정고시", d: "", req: { min: { int: 60 } }, fx: { m: -2e7 }, r: { p: 0.25, st: "grit", win: { f: ["gosi_pass"], s: { rep: 6 }, x: "행시 합격! 5급 사무관." }, lose: { s: { mental: -5, happy: -3 }, x: "3년 고시 낭인 후 포기." } }, log: "행정고시 도전", tag: ["edu", "risky"] },
    { l: "토익 900 + 컴활", d: "", fx: { m: -1e6, s: { int: 1 }, f: ["basic_spec"] }, x: "기본 스펙 완성.", log: "토익과 기본 자격증", tag: ["safe"] },
  ]},
  { id: "c09_med_life", t: "의대 생활", q: "본과 진입. 피도 눈물도 없는 시험 지옥.", req: { f: ["med_school"] }, c: [
    { l: "성형외과 목표", d: "", fx: { s: { sense: 3 }, f: ["med_plastic"] }, x: "강남 개원을 꿈꾼다.", log: "성형외과 전공을 목표로" },
    { l: "필수과 (내과·외과)", d: "", fx: { s: { rep: 5, mental: -2 }, f: ["med_essential"] }, x: "생명을 살리는 길.", log: "필수과를 선택", tag: ["safe"] },
    { l: "의대 그만두기", d: "", fx: { s: { happy: 4 }, rf: ["med_school"], f: ["univ_top", "med_dropout"] }, x: "적성에 안 맞았다. 다른 길로.", log: "의대를 그만둠", tag: ["risky"] },
  ]},
  { id: "c09_love", t: "캠퍼스 커플", q: "운명 같은 사람을 만났다.", c: [
    { l: "연애 시작", d: "", fx: { s: { happy: 6, charm: 2 }, f: ["college_love"] }, x: "벚꽃 아래 첫 데이트.", log: "캠퍼스 커플", tag: ["happy"] },
    { l: "취업이 먼저", d: "", fx: { s: { int: 2 } }, x: "연애는 사치다.", log: "연애보다 취업 준비", tag: ["edu"] },
  ]},
  { id: "c09_athlete_career", t: "프로 시즌", q: "프로 2년 차. 주전 경쟁이 치열하다.", req: { f: ["pro_career"] }, c: [
    { l: "해외 진출", d: "", r: { p: 0.3, st: "hp", win: { m: 1e9, s: { rep: 10 }, f: ["star_athlete"], x: "유럽 리그 이적! 연봉 10억." }, lose: { m: -2e7, s: { mental: -3 }, x: "적응 실패. 국내 복귀." } }, log: "해외 리그 진출 도전", tag: ["fame", "risky"] },
    { l: "국내에서 롱런", d: "", fx: { m: 2e8, s: { hp: -2 } }, x: "꾸준한 주전. 연봉 1억+.", log: "국내 리그 주전", tag: ["safe"] },
  ]},
  { id: "c09_idol_career", t: "아이돌 활동", q: "데뷔 2년 차. 정산이 아직 0원이다.", req: { f: ["debuted"] }, c: [
    { l: "버티기", d: "", r: { p: 0.25, st: "charm", win: { m: 2e9, s: { rep: 12 }, f: ["top_star"], x: "역주행 대박! 월드투어 매진." }, lose: { s: { mental: -5 }, x: "그룹 해체. 20대 중반의 재시작." } }, log: "아이돌로 버팀", tag: ["fame", "risky"] },
    { l: "배우 전향", d: "", r: { p: 0.35, st: "charm", win: { m: 3e8, s: { rep: 6 }, f: ["actor_career"], x: "드라마 조연으로 눈도장!" }, lose: { s: { mental: -2 }, x: "단역만 전전." } }, log: "배우로 전향", tag: ["fame"] },
  ]},
  { id: "c09_parent_loan", t: "부모님 부탁", q: "부모님이 급하게 돈이 필요하시다고 한다.", c: [
    { l: "적금 깨서 드림", d: "", fx: { mp: -0.3, s: { mental: 2, happy: 2 } }, x: "가족이니까.", log: "부모님께 모은 돈을 드림", tag: ["family"] },
    { l: "거절", d: "", fx: { s: { mental: -3 } }, x: "냉정하지만 내 미래도 중요하다.", log: "부모님 부탁을 거절" },
  ]},
  { id: "c09_youtube_univ", t: "유튜브 부업", q: "대학 생활 브이로그를 시작할까?", c: [
    { l: "꾸준히 업로드", d: "", r: { p: 0.25, st: "charm", win: { m: 5e7, s: { rep: 5 }, f: ["creator"], side: 2e7, x: "구독자 30만! 광고 수익 월 200." }, lose: { s: { int: -1 }, x: "구독자 1200명에서 정체." } }, log: "유튜브 부업 시작", tag: ["fame", "risky"] },
    { l: "블로그 체험단", d: "", fx: { m: 3e6, s: { sense: 1 } }, x: "맛집 공짜로 먹으며 리뷰.", log: "블로그 체험단 활동", tag: ["frugal"] },
  ]},
  { id: "c09_exempt", t: "병역 특례", q: "국제 대회에서 메달을 따면 병역 특례!", req: { any: ["pro_career", "music_track", "esports_track"] }, c: [
    { l: "올인", d: "", r: { p: 0.3, st: "grit", win: { s: { rep: 8 }, f: ["military_done", "medalist"], x: "금메달! 병역 면제 + 포상금." }, lose: { s: { mental: -2 }, x: "4위. 입대 준비." } }, log: "국가대표 메달 도전", tag: ["fame", "risky"] },
    { l: "그냥 입대", d: "", fx: { s: { grit: 4 }, f: ["military_done"] }, x: "의무를 다했다.", log: "현역 입대" },
  ]},
  { id: "c09_scam", t: "다단계 권유", q: "선배가 '월 1000 버는 부업'을 소개한다.", c: [
    { l: "솔깃해서 가입", d: "500만원", r: { p: 0.1, win: { m: 2e7, x: "운 좋게 상위 라인!" }, lose: { m: -5e6, s: { mental: -3, rep: -2 }, f: ["scam_victim"], x: "다단계였다. 친구도 잃었다." } }, log: "다단계에 가입", tag: ["risky"] },
    { l: "거절", d: "", fx: { s: { sense: 2 } }, x: "세상에 공짜는 없다.", log: "다단계 권유를 거절", tag: ["safe"] },
  ]},
  { id: "c09_grad_school", t: "대학원", q: "교수님이 대학원 진학을 권하신다.", req: { min: { int: 60 } }, c: [
    { l: "해외 박사", d: "", fx: { s: { int: 6 }, f: ["phd", "english"] }, x: "미국 박사 과정. 전액 펀딩.", log: "해외 박사 과정", tag: ["edu", "global"] },
    { l: "국내 석사", d: "", fx: { m: -2e7, s: { int: 3 }, f: ["masters"] }, x: "연구실 생활 2년.", log: "국내 석사 진학", tag: ["edu"] },
    { l: "취업", d: "", fx: {}, x: "공부는 여기까지.", log: "대학원 대신 취업 준비" },
  ]},
];
