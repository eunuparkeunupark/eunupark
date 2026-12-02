import type { GameEvent } from "../../engine/types";

// 챕터 8 · 입시 (19살) — 대학/진로 플래그 결정
export const CH08: GameEvent[] = [
  { id: "c08_csat", t: "수능 결과", q: "수능 성적표를 받았다. 어디에 원서를 넣을까?", w: 5, c: [
    { l: "의대 상향 지원", d: "", req: { min: { int: 60 } }, r: { p: 0.3, st: "int", win: { s: { rep: 8, int: 3 }, f: ["med_school"], x: "의대 합격!!! 가문의 영광." }, lose: { s: { mental: -3 }, f: ["univ_mid"], x: "의대 불합격. 다른 학과로 진학." } }, log: "의대에 지원", tag: ["edu", "risky"] },
    { l: "SKY 상경계열", d: "", req: { min: { int: 55 } }, r: { p: 0.4, st: "int", win: { s: { rep: 6 }, f: ["univ_top"], x: "SKY 합격! 과잠을 맞췄다." }, lose: { f: ["univ_mid"], x: "인서울 중위권 대학 합격." } }, log: "SKY에 지원", tag: ["edu"] },
    { l: "인서울 안정 지원", d: "", fx: { f: ["univ_mid"], s: { happy: 2 } }, x: "적당한 대학에 무난히 합격.", log: "인서울 대학에 진학", tag: ["safe"] },
    { l: "지방 국립대 장학금", d: "", fx: { m: 1e7, f: ["univ_local"], s: { happy: 2 } }, x: "4년 전액 장학금. 등록금 걱정 끝.", log: "지방 국립대 장학생", tag: ["frugal", "safe"] },
    { l: "재수", d: "기숙학원 3000만원", fx: { m: -3e7, f: ["retake"] }, r: { p: 0.5, st: "grit", win: { s: { int: 5 }, f: ["univ_top"], x: "재수 성공! 1년 늦었지만 원하는 대학." }, lose: { s: { mental: -5 }, f: ["univ_mid"], x: "재수 실패. 점수가 오히려 떨어졌다." } }, log: "재수를 선택", tag: ["edu", "risky"] },
  ]},
  { id: "c08_susi", t: "수시 결과", q: "수시 6장 중 결과가 나왔다.", w: 3, c: [
    { l: "KAIST·포스텍", d: "", req: { any: ["science_hs", "olympiad", "science_gifted", "eng_track"] }, r: { p: 0.45, st: "int", win: { s: { int: 4, rep: 5 }, f: ["univ_kaist"], x: "카이스트 합격. 공학 엘리트의 길." }, lose: { f: ["univ_mid"], x: "불합격. 인서울 공대로." } }, log: "카이스트 지원", tag: ["edu", "tech"] },
    { l: "학종으로 명문대", d: "", req: { any: ["good_record", "student_president", "class_president", "debater"] }, r: { p: 0.5, st: "charm", win: { s: { rep: 5 }, f: ["univ_top"], x: "학생부 종합전형으로 SKY 합격!" }, lose: { f: ["univ_mid"], x: "아쉽게 탈락." } }, log: "학종으로 명문대 지원", tag: ["edu"] },
    { l: "교대", d: "", fx: { f: ["edu_univ", "univ_mid"], s: { mental: 2 } }, x: "선생님이 되는 길.", log: "교대에 진학", tag: ["safe"] },
    { l: "간호학과", d: "", fx: { f: ["nursing", "univ_mid"] }, x: "취업률 100%.", log: "간호학과에 진학", tag: ["safe"] },
    { l: "사관학교", d: "", req: { min: { hp: 50 } }, fx: { f: ["military_academy"], s: { grit: 5, hp: 3 } }, x: "학비 무료, 월급까지. 장교의 길.", log: "사관학교에 입학", tag: ["safe"] },
  ]},
  { id: "c08_abroad_univ", t: "해외 대학 합격", q: "미국 대학 합격 통지서가 왔다!", req: { any: ["abroad_prep", "boarding_school", "intl_school", "abroad_born"] }, c: [
    { l: "아이비리그", d: "연 1억", req: { money: 3e8 }, fx: { m: -4e8, s: { int: 4, rep: 8 }, f: ["univ_abroad", "ivy", "global_net"] }, x: "아이비리그 입학. 전 세계 인맥.", log: "아이비리그에 입학", tag: ["global", "luxury"] },
    { l: "주립대 + 장학금", d: "", fx: { m: -8e7, s: { int: 2 }, f: ["univ_abroad"] }, x: "캘리포니아 주립대. 햇살 가득.", log: "미국 주립대에 입학", tag: ["global"] },
    { l: "국내 대학으로", d: "", fx: { f: ["univ_top"] }, x: "해외 대신 국내 명문대.", log: "해외 합격을 포기하고 국내로" },
  ]},
  { id: "c08_art_univ", t: "실기 시험", q: "예체능 실기 시험 날이다.", req: { any: ["art_track", "music_track", "pe_univ"] }, c: [
    { l: "명문 예대", d: "", r: { p: 0.4, st: "charm", win: { s: { rep: 5, charm: 3 }, f: ["art_univ"], x: "한예종 합격!" }, lose: { f: ["univ_local"], x: "실기에서 떨었다." } }, log: "예술대학 실기 시험", tag: ["art"] },
    { l: "체대", d: "", r: { p: 0.55, st: "hp", win: { f: ["univ_mid", "pe_major"], x: "체대 합격." }, lose: { f: ["univ_local"], x: "지방 체대로." } }, log: "체대 입시", tag: ["sports"] },
  ]},
  { id: "c08_no_univ", t: "대학 대신", q: "대학이 꼭 필요할까?", w: 1.5, c: [
    { l: "고졸 취업", d: "", fx: { f: ["no_univ"], job: "office_sme", s: { grit: 3 } }, x: "남들 대학 갈 때 연봉 3000으로 시작.", log: "고졸로 바로 취업", tag: ["safe", "frugal"] },
    { l: "대기업 고졸 공채", d: "", req: { any: ["vocational_hs", "skill_master", "certified"] }, r: { p: 0.5, st: "grit", win: { f: ["no_univ"], job: "semicon", x: "반도체 생산직 합격! 19살 대기업맨." }, lose: { f: ["no_univ"], job: "electrician", x: "기술직으로 취업했다." } }, log: "대기업 고졸 공채 지원", tag: ["safe"] },
    { l: "공무원 시험", d: "", fx: { f: ["no_univ", "gosi_prep"], m: -5e6 }, r: { p: 0.35, st: "grit", win: { job: "civil_9", x: "9급 공무원 합격! 철밥통." }, lose: { s: { mental: -4 }, x: "낙방. 내년에 다시." } }, log: "고졸 공무원 시험", tag: ["safe"] },
    { l: "기술 배우기", d: "", fx: { f: ["no_univ", "craftsman"], s: { grit: 4, hp: 2 } }, x: "타일·설비 기술을 배운다. 손기술이 재산.", log: "기술을 배우기 시작", tag: ["frugal"] },
  ]},
  { id: "c08_pro_debut", t: "프로 입단", q: "프로 구단 드래프트 날이다.", req: { any: ["pro_scouted", "esports_track", "debuted", "webtoon_pro"] }, c: [
    { l: "프로 데뷔", d: "", r: { p: 0.55, st: "grit", win: { m: 1e8, s: { rep: 8 }, f: ["pro_career", "no_univ"], x: "계약금 1억! 프로의 세계로." }, lose: { s: { mental: -5 }, f: ["univ_local"], x: "부상으로 입단 무산. 대학으로." } }, log: "프로 데뷔", tag: ["fame", "risky"] },
    { l: "대학 먼저", d: "", fx: { f: ["univ_mid"], s: { int: 2 } }, x: "보험처럼 학위부터.", log: "프로 대신 대학", tag: ["safe"] },
  ]},
  { id: "c08_tuition", t: "등록금", q: "첫 학기 등록금 고지서가 날아왔다. 500만원.", c: [
    { l: "부모님이 내줌", d: "", fx: { m: -5e6 }, x: "부모님께 감사.", log: "부모님이 등록금을 내줌" },
    { l: "학자금 대출", d: "", fx: { loan: 2e7, m: -5e6, s: { grit: 2 } }, x: "졸업과 동시에 빚 2000만원.", log: "학자금 대출을 받음" },
    { l: "성적 장학금 노림", d: "", r: { p: 0.45, st: "int", win: { m: 1.5e7, s: { rep: 2 }, x: "4년 내내 장학금!" }, lose: { m: -2e7, x: "장학금 놓침. 알바로 메꿨다." } }, log: "장학금에 도전", tag: ["edu"] },
  ]},
  { id: "c08_major", t: "전공 선택", q: "어떤 전공을 선택할까?", w: 2, c: [
    { l: "컴퓨터공학", d: "", fx: { s: { int: 2 }, f: ["cs_major"] }, x: "AI 시대의 정답.", log: "컴퓨터공학 전공", tag: ["tech"] },
    { l: "경영학", d: "", fx: { s: { sense: 2 }, f: ["biz_major"] }, x: "어디든 갈 수 있는 무난함.", log: "경영학 전공", tag: ["biz"] },
    { l: "전자·반도체", d: "", fx: { s: { int: 2 }, f: ["ee_major"] }, x: "삼성·하이닉스 계약학과.", log: "반도체 전공", tag: ["tech", "safe"] },
    { l: "철학", d: "", fx: { s: { int: 3, mental: 3, sense: -2 }, f: ["phil_major"] }, x: "인생의 의미를 탐구한다. 취업은…", log: "철학 전공", tag: ["happy"] },
    { l: "법학·행정", d: "", fx: { s: { int: 2 }, f: ["law_major"] }, x: "로스쿨·고시 루트.", log: "법학 전공", tag: ["edu"] },
  ]},
  { id: "c08_gap_year", t: "갭이어", q: "바로 대학 대신 1년을 쉬어볼까?", c: [
    { l: "세계 일주", d: "2000만원", req: { money: 3e7 }, fx: { m: -2e7, s: { charm: 4, mental: 4, happy: 5 }, f: ["traveler"] }, x: "40개국을 돌았다. 시야가 넓어졌다.", log: "갭이어 세계 일주", tag: ["global", "happy"] },
    { l: "워홀", d: "", fx: { m: 1e7, s: { charm: 3, grit: 3 }, f: ["english", "traveler"] }, x: "호주 농장에서 1년. 돈도 모았다.", log: "호주 워킹홀리데이", tag: ["global", "frugal"] },
    { l: "바로 진학", d: "", fx: { s: { int: 1 } }, x: "쉬는 건 사치.", log: "바로 대학에 진학" },
  ]},
  { id: "c08_chaebol_univ", t: "명문대 기부 입학?", q: "할아버지가 해외 명문대에 기부를 했다는 소문.", req: { f: ["chaebol"] }, c: [
    { l: "기부 입학", d: "10억", fx: { m: -1e9, s: { rep: -3 }, f: ["univ_abroad", "ivy", "global_net"] }, x: "스탠퍼드 입학. 뒷말은 무성하다.", log: "해외 명문대 입학", tag: ["luxury"] },
    { l: "실력으로", d: "", r: { p: 0.5, st: "int", win: { s: { rep: 8 }, f: ["univ_top"], x: "실력으로 SKY 합격. 재벌가의 자존심." }, lose: { f: ["univ_mid"], x: "생각보다 어려웠다." } }, log: "재벌가 자녀의 실력 입시" },
  ]},
  { id: "c08_poor_choice", t: "가장의 무게", q: "집안 형편이 어렵다. 대학을 가야 할까?", req: { any: ["poor", "debt_family", "orphan"] }, c: [
    { l: "장학금으로 진학", d: "", r: { p: 0.5, st: "int", win: { m: 1e7, s: { rep: 3 }, f: ["univ_mid", "scholarship"], x: "전액 장학생으로 합격!" }, lose: { f: ["univ_local"], loan: 2e7, x: "대출을 끼고 지방대로." } }, log: "장학금으로 대학 진학", tag: ["edu"] },
    { l: "바로 생업", d: "", fx: { f: ["no_univ"], job: "delivery", s: { grit: 5 } }, x: "동생들을 위해 바로 돈을 벌었다.", log: "대학 대신 생업", tag: ["frugal"] },
  ]},
];
