import type { GameEvent } from "../../engine/types";

// 챕터 10 · 취업 (25살) — 직업 결정
export const CH10: GameEvent[] = [
  { id: "c10_job_main", t: "첫 직장", q: "취업 시즌. 합격 통보가 온 곳 중 어디로 갈까?", w: 5, c: [
    { l: "대기업", d: "연봉 5200", req: { any: ["univ_top", "univ_mid", "univ_kaist", "univ_abroad", "intern_exp"] }, r: { p: 0.55, st: "int", win: { job: "big_corp", s: { rep: 4 }, x: "대기업 최종 합격! 사원증이 반짝." }, lose: { job: "office_sme", s: { mental: -2 }, x: "대기업 탈락. 중견기업으로." } }, log: "대기업에 지원", tag: ["safe"] },
    { l: "공기업", d: "연봉 4500 · 정년 보장", r: { p: 0.45, st: "int", win: { job: "public_corp", x: "공기업 합격. 워라밸 최고." }, lose: { job: "office_sme", x: "NCS 탈락. 중소기업으로." } }, log: "공기업에 지원", tag: ["safe"] },
    { l: "스타트업", d: "연봉 4200 + 스톡옵션", fx: { job: "startup_dev", inv: { biz: 0.05 }, f: ["stock_option"] }, x: "판교 스타트업. 스톡옵션 1만 주.", log: "스타트업에 입사", tag: ["tech", "risky"] },
    { l: "중소기업", d: "연봉 3000", fx: { job: "office_sme", s: { mental: 1 } }, x: "작지만 탄탄한 회사.", log: "중소기업에 입사", tag: ["safe"] },
  ]},
  { id: "c10_pro_jobs", t: "전문직의 시작", q: "자격을 갖췄다. 어디서 커리어를 시작할까?", w: 4, req: { any: ["med_school", "law_school", "cpa_pass", "gosi_pass"] }, c: [
    { l: "대학병원 전공의", d: "", req: { f: ["med_school"] }, fx: { job: "doctor_hosp", s: { health: -3, rep: 5 } }, x: "주 80시간 전공의 생활.", log: "대학병원 의사로 시작", tag: ["safe"] },
    { l: "피부·성형 개원 준비", d: "대출 5억", req: { f: ["med_school"] }, fx: { loan: 5e8, job: "plastic_surgeon" }, r: { p: 0.6, st: "charm", win: { s: { rep: 4 }, x: "강남 개원 대박! 예약 3개월 대기." }, lose: { sal: 0.5, s: { mental: -4 }, x: "경쟁이 치열해 환자가 없다." } }, log: "강남에 성형외과 개원", tag: ["biz", "risky"] },
    { l: "대형 로펌", d: "", req: { f: ["law_school"] }, fx: { job: "lawyer_firm", s: { health: -2 } }, x: "새벽 3시 퇴근의 연속.", log: "대형 로펌 변호사", tag: ["edu"] },
    { l: "판사·검사 임용", d: "", req: { f: ["law_school"] }, r: { p: 0.4, st: "int", win: { job: "judge", s: { rep: 8 }, x: "법관 임용!" }, lose: { job: "lawyer", x: "임용 탈락. 개업 변호사로." } }, log: "법관 임용 도전", tag: ["safe"] },
    { l: "빅4 회계법인", d: "", req: { f: ["cpa_pass"] }, fx: { job: "cpa" }, x: "감사 시즌의 시작.", log: "회계법인 입사", tag: ["safe"] },
    { l: "5급 사무관", d: "", req: { f: ["gosi_pass"] }, fx: { job: "civil_5", s: { rep: 6 } }, x: "세종시 공무원 생활.", log: "5급 사무관 임용", tag: ["safe"] },
  ]},
  { id: "c10_tech_jobs", t: "개발자 시장", q: "개발자 채용 시장이 뜨겁다.", w: 3, req: { any: ["cs_major", "coder", "ee_major", "univ_kaist", "hackathon_win", "ai_native"] }, c: [
    { l: "네카라쿠배", d: "", r: { p: 0.5, st: "int", win: { job: "it_dev", s: { rep: 4 }, x: "판교 대형 IT 기업 합격!" }, lose: { job: "startup_dev", x: "스타트업 개발자로." } }, log: "대형 IT 기업 지원", tag: ["tech"] },
    { l: "반도체 회사", d: "성과급 대박", fx: { job: "semicon" }, x: "평택 반도체 라인 엔지니어.", log: "반도체 엔지니어", tag: ["tech", "safe"] },
    { l: "실리콘밸리 도전", d: "", req: { f: ["english"] }, r: { p: 0.3, st: "int", win: { job: "big_tech", f: ["silicon_valley"], x: "구글 합격!! 연봉 1.6억 + RSU." }, lose: { job: "it_dev", x: "비자 문제로 한국 IT 기업에." } }, log: "실리콘밸리 취업 도전", tag: ["global", "tech", "risky"] },
    { l: "AI 연구소", d: "", req: { any: ["phd", "masters", "univ_kaist", "ai_native"] }, fx: { job: "ai_researcher", s: { rep: 4 } }, x: "AI 연구원. 몸값이 해마다 뛴다.", log: "AI 연구원으로 취업", tag: ["tech"] },
  ]},
  { id: "c10_finance_jobs", t: "금융권", q: "금융권 공채가 열렸다.", w: 2, req: { any: ["biz_major", "univ_top", "univ_abroad", "ivy", "high_gpa"] }, c: [
    { l: "투자은행(IB)", d: "", r: { p: 0.35, st: "int", win: { job: "ib_banker", s: { health: -3 }, x: "IB 애널리스트. 주 100시간, 연봉 1.2억." }, lose: { job: "banker", x: "시중은행으로." } }, log: "투자은행 지원", tag: ["risky"] },
    { l: "시중은행", d: "", fx: { job: "banker" }, x: "안정적인 은행원.", log: "은행원으로 입행", tag: ["safe"] },
    { l: "자산운용사", d: "", r: { p: 0.4, st: "sense", win: { job: "fund_manager", s: { sense: 4 }, x: "주니어 펀드매니저!" }, lose: { job: "sales", x: "증권사 영업직으로." } }, log: "자산운용사 지원", tag: ["invest"] },
    { l: "전략 컨설팅", d: "", r: { p: 0.35, st: "charm", win: { job: "consultant", x: "MBB 컨설턴트 합격." }, lose: { job: "big_corp", x: "대기업 전략팀으로." } }, log: "컨설팅펌 지원", tag: ["edu"] },
  ]},
  { id: "c10_public", t: "공무원·교사", q: "안정적인 직업을 원한다.", w: 2, c: [
    { l: "임용고시", d: "", req: { f: ["edu_univ"] }, r: { p: 0.6, st: "grit", win: { job: "teacher", x: "임용 합격! 선생님이 되었다." }, lose: { job: "parttime", f: ["gosi_prep"], x: "임용 탈락. 기간제 교사로." } }, log: "임용고시 응시", tag: ["safe"] },
    { l: "9급 공무원", d: "", r: { p: 0.4, st: "grit", win: { job: "civil_9", x: "9급 합격!" }, lose: { job: "parttime", s: { mental: -3 }, x: "공시 낭인. 알바로 버틴다." } }, log: "공무원 시험 응시", tag: ["safe"] },
    { l: "경찰·소방", d: "", req: { min: { hp: 50 } }, r: { p: 0.5, st: "hp", win: { job: "police", s: { rep: 3 }, x: "경찰 합격!" }, lose: { job: "firefighter", x: "소방관이 되었다." } }, log: "경찰·소방 지원", tag: ["safe"] },
    { l: "간호사", d: "", req: { f: ["nursing"] }, fx: { job: "nurse" }, x: "대학병원 간호사.", log: "간호사로 취업", tag: ["safe"] },
  ]},
  { id: "c10_creative", t: "꿈을 직업으로", q: "좋아하는 일로 먹고살 수 있을까?", w: 1.5, c: [
    { l: "풀타임 유튜버", d: "", r: { p: 0.25, st: "charm", win: { job: "youtuber", s: { rep: 6 }, f: ["creator"], x: "구독자 100만 돌파! 연예인급 인기." }, lose: { job: "parttime", s: { mental: -3 }, x: "수익 0. 편의점 알바 병행." } }, log: "전업 유튜버 도전", tag: ["fame", "risky"] },
    { l: "웹툰 작가", d: "", req: { any: ["art_kid", "art_track", "webtoon_kid", "webtoon_pro", "manga_kid", "art_univ"] }, r: { p: 0.35, st: "grit", win: { job: "webtoon", s: { rep: 5 }, x: "네이버 정식 연재 확정!" }, lose: { job: "designer", x: "디자이너로 취업." } }, log: "웹툰 작가 도전", tag: ["art", "risky"] },
    { l: "디자이너", d: "", fx: { job: "designer" }, x: "에이전시 디자이너.", log: "디자이너로 취업", tag: ["art"] },
    { l: "셰프", d: "", fx: { job: "chef", s: { hp: -1, grit: 3 } }, x: "파인다이닝 막내부터.", log: "요리사로 시작", tag: ["art"] },
  ]},
  { id: "c10_biz_start", t: "창업", q: "월급쟁이 말고 내 사업을 해볼까?", w: 1.5, c: [
    { l: "IT 스타트업 창업", d: "", fx: { job: "startup_ceo", inv: { biz: 0.5 }, f: ["founder"] }, r: { p: 0.35, st: "sense", win: { m: 3e8, ax: { biz: 3 }, s: { rep: 6 }, x: "시드 투자 유치! 기업가치 100억." }, lose: { ax: { biz: 0.3 }, s: { mental: -4 }, x: "투자 유치 실패. 버티기 모드." } }, log: "IT 스타트업 창업", tag: ["biz", "tech", "risky"] },
    { l: "온라인 쇼핑몰", d: "", fx: { job: "ecommerce", inv: { biz: 0.3 }, f: ["founder"] }, x: "자사몰 오픈. 사입부터 CS까지 혼자.", log: "온라인 쇼핑몰 창업", tag: ["biz"] },
    { l: "카페 창업", d: "대출 1억", fx: { loan: 1e8, job: "cafe_owner", inv: { biz: 0.6 } }, x: "감성 카페 오픈. 인스타 맛집 될까?", log: "카페 창업", tag: ["biz", "risky"] },
    { l: "가업 승계", d: "", req: { any: ["merchant_family", "family_biz", "chaebol", "heir_training"] }, fx: { job: "heir_ceo", s: { rep: 3 } }, x: "부모님 회사를 물려받았다.", log: "가업을 승계", tag: ["biz", "safe"] },
  ]},
  { id: "c10_chaebol_job", t: "그룹 입사", q: "할아버지 그룹에 입사했다.", req: { f: ["chaebol"] }, c: [
    { l: "경영 수업 코스", d: "", fx: { job: "chaebol_exec", s: { rep: 5 }, f: ["heir_line"] }, x: "입사 3년 만에 상무. 낙하산 소리를 듣는다.", log: "그룹 임원으로 초고속 승진", tag: ["biz"] },
    { l: "독립해서 창업", d: "", fx: { job: "startup_ceo", inv: { biz: 0.3 }, f: ["founder"] }, x: "아버지 돈 없이 해보겠다!", log: "재벌가를 떠나 창업", tag: ["biz", "risky"] },
  ]},
  { id: "c10_skill_jobs", t: "기술직", q: "손기술로 먹고살 길을 찾는다.", w: 1.5, c: [
    { l: "전기 기술자", d: "", fx: { job: "electrician", s: { grit: 2 } }, x: "AI가 못 하는 일. 수요가 끝이 없다.", log: "전기 기술자로 시작", tag: ["safe"] },
    { l: "설비·타일", d: "", fx: { job: "plumber", s: { hp: 2 } }, x: "일당 30만원. 몸은 고되지만 수입은 짭짤.", log: "설비 기술자로 시작", tag: ["frugal"] },
    { l: "화물차 기사", d: "차량 할부 1억", fx: { loan: 1e8, job: "trucker" }, x: "25톤 트럭 오너가 되었다.", log: "화물차 기사로 시작", tag: ["frugal"] },
    { l: "배달 라이더", d: "", fx: { job: "delivery", s: { hp: 2, health: -2 } }, x: "하루 12시간 배달.", log: "배달 라이더로 시작" },
  ]},
  { id: "c10_abroad_work", t: "해외 취업", q: "해외에서 일할 기회가 생겼다.", req: { any: ["english", "exchange", "traveler", "univ_abroad"] }, c: [
    { l: "싱가포르 금융", d: "", r: { p: 0.4, st: "charm", win: { job: "overseas", sal: 1.6, f: ["abroad_life"], x: "싱가포르 연봉 8천 + 낮은 세금." }, lose: { job: "big_corp", x: "국내 대기업으로." } }, log: "싱가포르 취업 도전", tag: ["global"] },
    { l: "호주 기술 이민", d: "", fx: { job: "overseas", f: ["abroad_life"], s: { happy: 4 } }, x: "시드니의 워라밸.", log: "호주로 이민", tag: ["global", "happy"] },
    { l: "국내에 남기", d: "", fx: { job: "office_sme" }, x: "가족 곁이 좋다.", log: "국내 취업" },
  ]},
  { id: "c10_pro_athlete", t: "선수 생활", q: "프로 선수로서의 커리어를 이어간다.", req: { any: ["pro_career", "star_athlete", "esports_track"] }, c: [
    { l: "FA 대박 노리기", d: "", r: { p: 0.4, st: "hp", win: { job: "athlete", sal: 3, m: 1e9, x: "FA 계약 4년 60억!" }, lose: { job: "athlete", s: { mental: -3 }, x: "부상 이탈. 연봉 삭감." } }, log: "FA 계약 도전", tag: ["sports", "risky"] },
    { l: "은퇴 후 코치", d: "", fx: { job: "coach", s: { mental: 3 } }, x: "선수 생활을 접고 지도자의 길.", log: "선수 은퇴 후 코치", tag: ["safe"] },
  ]},
  { id: "c10_entertain", t: "연예계", q: "연예계 커리어의 분수령.", req: { any: ["top_star", "actor_career", "debuted"] }, c: [
    { l: "솔로 활동", d: "", r: { p: 0.4, st: "charm", win: { job: "idol", sal: 4, m: 2e9, x: "솔로 앨범 밀리언셀러!" }, lose: { job: "influencer", x: "인플루언서로 전향." } }, log: "솔로 활동", tag: ["fame", "risky"] },
    { l: "배우", d: "", fx: { job: "actor", s: { charm: 2 } }, x: "연기에 집중한다.", log: "배우의 길", tag: ["fame"] },
  ]},
  { id: "c10_jobless", t: "취업 한파", q: "50곳에 지원했지만 모두 탈락이다.", w: 1.2, c: [
    { l: "눈 낮춰 취업", d: "", fx: { job: "office_sme", s: { mental: -2 } }, x: "일단 경력을 쌓자.", log: "눈을 낮춰 취업", tag: ["safe"] },
    { l: "1년 더 준비", d: "", fx: { m: -1.5e7, s: { grit: 3 } }, r: { p: 0.5, st: "int", win: { job: "big_corp", x: "1년 후 대기업 합격!" }, lose: { job: "parttime", s: { mental: -4 }, x: "또 탈락. 계약직으로." } }, log: "취업 재수", tag: ["risky"] },
    { l: "부모님 가게", d: "", req: { any: ["merchant_family", "farm"] }, fx: { job: "chicken_shop", s: { happy: 2 } }, x: "부모님 가게를 함께 운영.", log: "부모님 가게에서 일함", tag: ["family"] },
    { l: "스마트팜 귀농", d: "", fx: { job: "farmer", s: { happy: 4, hp: 3 } }, x: "청년 농부 지원금 받고 귀농.", log: "청년 귀농", tag: ["risky"] },
  ]},
  { id: "c10_first_salary", t: "첫 월급", q: "첫 월급이 들어왔다! 어떻게 쓸까?", w: 1.5, c: [
    { l: "부모님 선물", d: "", fx: { m: -2e6, s: { happy: 4, mental: 2 } }, x: "부모님 빨간 내복과 용돈.", log: "첫 월급으로 부모님 선물", tag: ["family"] },
    { l: "전액 적금", d: "", fx: { m: 2e6, s: { grit: 2 }, life: 0.9 }, x: "짠테크 시작. 1억 모으기 프로젝트.", log: "첫 월급 전액 저축", tag: ["frugal", "safe"] },
    { l: "명품 지갑", d: "", fx: { m: -3e6, s: { happy: 3 }, life: 1.1 }, x: "나를 위한 선물.", log: "첫 월급으로 명품 구매", tag: ["luxury"] },
    { l: "미국 주식", d: "", fx: { inv: { stock: 0.5 }, f: ["stock_holder"] }, x: "엔비디아 1주부터.", log: "첫 월급으로 미국 주식", tag: ["invest"] },
  ]},
];
