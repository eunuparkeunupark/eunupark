import type { GameEvent } from "../../engine/types";

// 추가 이벤트 팩 C — 챕터 11~15 (성인 ~ 노년)
export const EXTRA_C: Record<number, GameEvent[]> = {
  11: [
    { id: "x11_marriage_early", t: "결혼할 결심", q: "오래 만난 연인이 결혼 이야기를 꺼냈다.", w: 2.5, req: { married: false }, c: [
      { l: "스몰 웨딩", d: "1000만원", fx: { marry: true, m: -1e7, s: { happy: 7 } }, x: "가까운 사람들만 모시고 결혼했다.", log: "29살에 스몰 웨딩", tag: ["family", "frugal"] },
      { l: "번듯하게 결혼", d: "5000만원", fx: { marry: true, m: -5e7, s: { happy: 6, rep: 2 }, life: 1.1 }, x: "양가 체면을 세운 결혼식.", log: "29살에 결혼", tag: ["family"] },
      { l: "아직은 아니다", fx: { s: { mental: -2 } }, x: "연인은 떠났다.", log: "결혼을 미룸" },
    ]},
    { id: "x11_mba", t: "MBA", q: "해외 MBA 합격 통지가 왔다. 2년 학비 2억.", req: { job: true, min: { int: 55 } }, c: [
      { l: "간다", fx: { loan: 1e8, m: -2e8, s: { int: 3, charm: 3 }, sal: 1.5, f: ["mba", "global_net"] }, x: "MBA 후 연봉 1.5배.", log: "해외 MBA 유학", tag: ["edu", "global"] },
      { l: "포기", fx: { s: { mental: 1 } }, x: "지금 커리어에 집중.", log: "MBA 포기" },
    ]},
    { id: "x11_friend_startup", t: "친구의 창업", q: "친구가 공동창업자로 들어와 달라고 한다.", c: [
      { l: "합류", fx: { job: "startup_ceo", inv: { biz: 0.3 }, f: ["founder"] }, r: { p: 0.35, st: "sense", win: { ax: { biz: 4 }, x: "회사가 급성장 중!" }, lose: { ax: { biz: 0.3 }, x: "피봇만 3번째." } }, log: "친구 회사 공동창업", tag: ["biz", "risky"] },
      { l: "투자만", fx: { m: -2e7 }, r: { p: 0.3, win: { m: 1.5e8, x: "엔젤 투자 7배 수익!" }, lose: { x: "투자금 증발." } }, log: "친구 회사에 엔젤 투자", tag: ["invest"] },
      { l: "거절", fx: {}, x: "우정은 지켰다.", log: "공동창업 거절" },
    ]},
    { id: "x11_gold_bar", t: "금테크", q: "금값이 오른다는 뉴스.", c: [
      { l: "골드바 구매", fx: { inv: { stock: 0.15 }, s: { mental: 2 } }, x: "안전자산 확보.", log: "골드바 구매", tag: ["safe"] },
      { l: "무시", fx: {}, x: "금은 이자가 없다.", log: "금테크 패스" },
    ]},
    { id: "x11_dating_marriage", t: "결혼 압박", q: "명절마다 '결혼 언제 하니?'", c: [
      { l: "결혼 준비 시작", fx: { s: { happy: 2 }, f: ["marriage_ready"] }, x: "적금을 결혼 자금으로.", log: "결혼 준비 시작", tag: ["family"] },
      { l: "명절 여행", fx: { m: -2e6, s: { happy: 4 } }, x: "명절엔 해외로 도피.", log: "명절에 해외 도피", tag: ["happy"] },
    ]},
    { id: "x11_overtime", t: "야근 수당", q: "프로젝트 마감. 3개월 주 70시간 근무.", req: { job: true }, c: [
      { l: "버틴다", fx: { m: 1.5e7, s: { health: -5 } }, x: "보너스 1500만원.", log: "3개월 야근 강행" },
      { l: "칼퇴 사수", fx: { s: { health: 2, rep: -2 } }, x: "눈치는 보였지만 건강은 지켰다.", log: "칼퇴 사수" },
    ]},
    { id: "x11_car_accident_big", t: "접촉 사고", q: "출근길에 외제차와 접촉 사고가 났다. 내 과실이다.", c: [
      { l: "보험 처리", fx: { m: -2e6 }, x: "보험료가 올랐다.", log: "외제차 접촉 사고 (보험)" },
      { l: "현금 합의", fx: { m: -8e6 }, x: "할증을 피했지만 비쌌다.", log: "외제차 접촉 사고 (현금 합의)" },
    ]},
    { id: "x11_rich_parents_biz", t: "가업 제안", q: "부모님이 가업을 이어받으라고 하신다.", req: { any: ["merchant_family", "family_biz", "landlord_family"] }, c: [
      { l: "이어받는다", fx: { job: "heir_ceo", inv: { biz: 0.2 }, s: { rep: 3 } }, x: "2대 사장 취임.", log: "가업을 이어받음", tag: ["biz"] },
      { l: "내 길을 간다", fx: { s: { grit: 3 } }, x: "부모님이 서운해하셨다.", log: "가업 승계 거절" },
    ]},
  ],
  12: [
    { id: "x12_wedding_type", t: "신혼집", q: "신혼집을 어디에 구할까?", req: { married: true }, c: [
      { l: "양가 도움 받아 매수", fx: { m: 2e8, loan: 3e8, inv: { re: 0.9 }, f: ["own_home"] }, x: "시작부터 내 집.", log: "양가 도움으로 신혼집 매수", tag: ["re"] },
      { l: "신혼 특공 청약", r: { p: 0.35, st: "luck", win: { m: 2e8, inv: { re: 0.6 }, f: ["own_home", "sub_win"], x: "신혼부부 특별공급 당첨!" }, lose: { f: ["jeonse"], x: "탈락. 전세로 시작." } }, log: "신혼 특공 청약", tag: ["re"] },
      { l: "전세로 시작", fx: { loan: 2e8, f: ["jeonse"] }, x: "작은 전셋집에서 시작.", log: "전세 신혼집", tag: ["safe"] },
    ]},
    { id: "x12_baby_cost", t: "육아휴직", q: "아이가 태어났다. 누가 육아휴직을 할까?", req: { kids: true }, c: [
      { l: "내가", fx: { m: -2e7, s: { happy: 6, mental: 3 }, sal: 0.95 }, x: "아이의 첫걸음을 함께했다.", log: "내가 육아휴직", tag: ["family"] },
      { l: "배우자가", fx: { m: -1e7, s: { happy: 3 } }, x: "배우자가 휴직했다.", log: "배우자 육아휴직", tag: ["family"] },
      { l: "둘 다 일함", fx: { side: -1.2e7 }, x: "베이비시터와 함께.", log: "맞벌이 + 베이비시터" },
    ]},
    { id: "x12_side_landlord", t: "상가 투자", q: "부동산 사장님이 '월세 나오는 상가'를 추천한다.", req: { money: 3e8 }, c: [
      { l: "매수", fx: { loan: 2e8, inv: { re: 0.5 } }, r: { p: 0.55, st: "sense", win: { side: 1.8e7, x: "우량 임차인. 월세 150." }, lose: { ax: { re: 0.8 }, x: "공실 2년째…" } }, log: "상가 투자", tag: ["re", "risky"] },
      { l: "패스", fx: {}, x: "상가는 어렵다.", log: "상가 투자 패스", tag: ["safe"] },
    ]},
    { id: "x12_spouse_job", t: "배우자 이직", q: "배우자가 해외 지사 발령을 받았다.", req: { married: true }, c: [
      { l: "함께 간다", fx: { job: "overseas", s: { charm: 3, happy: 3 }, f: ["abroad_life"] }, x: "온 가족 해외 생활.", log: "배우자 따라 해외 이주", tag: ["global"] },
      { l: "기러기 가족", fx: { side: 2e7, s: { happy: -4 } }, x: "통장은 두둑, 마음은 허전.", log: "기러기 가족", tag: ["safe"] },
      { l: "배우자가 거절", fx: { s: { happy: 2 } }, x: "가족이 함께하는 게 우선.", log: "해외 발령 거절" },
    ]},
    { id: "x12_insurance_big", t: "가족 보험", q: "아이가 생기자 보험을 다시 짠다.", c: [
      { l: "종신+실비 풀세트", fx: { side: -3e6, f: ["insured"] }, x: "든든하다.", log: "가족 보험 풀세트", tag: ["safe"] },
      { l: "최소한만", fx: { f: ["insured"] }, x: "실비만.", log: "최소 보험", tag: ["frugal"] },
    ]},
    { id: "x12_career_change", t: "커리어 전환", q: "30대 중반, 완전히 다른 일을 해볼까?", req: { job: true }, c: [
      { l: "개발자로 전향", fx: { m: -1e7, sal: 0.8 }, r: { p: 0.5, st: "int", win: { job: "it_dev", f: ["coder"], x: "늦깎이 개발자 성공!" }, lose: { s: { mental: -3 }, x: "적응 실패. 원래 일로 복귀." } }, log: "30대 개발자 전향", tag: ["tech", "risky"] },
      { l: "공무원 시험", r: { p: 0.3, st: "grit", win: { job: "civil_9", x: "30대 공무원 합격!" }, lose: { m: -1e7, s: { mental: -3 }, x: "낙방." } }, log: "30대 공무원 도전", tag: ["safe"] },
      { l: "지금 일", fx: { sal: 1.05 }, x: "한 우물을 판다.", log: "현 직장 유지", tag: ["safe"] },
    ]},
    { id: "x12_family_trip_big", t: "가족 여행", q: "결혼 후 첫 해외 가족 여행.", c: [
      { l: "유럽 3주", fx: { m: -1.5e7, s: { happy: 8 } }, x: "평생 남을 추억.", log: "유럽 가족 여행", tag: ["luxury", "happy"] },
      { l: "동남아 1주", fx: { m: -4e6, s: { happy: 5 } }, x: "가성비 휴양.", log: "동남아 가족 여행", tag: ["happy"] },
      { l: "집콕", fx: { s: { happy: 1 } }, x: "돈 아끼자.", log: "여행 대신 집콕", tag: ["frugal"] },
    ]},
  ],
  13: [
    { id: "x13_sabbatical", t: "안식년", q: "회사에서 안식년 제도를 도입했다.", req: { job: true }, c: [
      { l: "1년 쉼", fx: { m: -3e7, s: { happy: 8, health: 6, mental: 6 } }, x: "제주도 1년 살기.", log: "안식년 제주 살이", tag: ["happy"] },
      { l: "계속 일함", fx: { sal: 1.05 }, x: "승진 레이스에 남는다.", log: "안식년 반납" },
    ]},
    { id: "x13_reits", t: "리츠 투자", q: "건물 없이 월세 받는 리츠에 투자할까?", c: [
      { l: "투자", fx: { inv: { re: 0.3 }, side: 5e6 }, x: "분기마다 배당.", log: "리츠 투자", tag: ["re", "safe"] },
      { l: "패스", fx: {}, x: "실물이 좋다.", log: "리츠 패스" },
    ]},
    { id: "x13_kid_sports", t: "자녀의 재능", q: "자녀가 운동에 재능을 보인다. 선수로 키울까?", req: { kids: true }, c: [
      { l: "선수 육성", fx: { side: -2e7 }, r: { p: 0.2, win: { m: 5e8, s: { happy: 10 }, x: "자녀가 국가대표가 됐다!" }, lose: { s: { happy: -2 }, x: "부상으로 은퇴." } }, log: "자녀를 운동선수로 육성", tag: ["risky"] },
      { l: "공부 병행", fx: { s: { happy: 2 } }, x: "취미로 즐기게.", log: "자녀 운동은 취미로" },
    ]},
    { id: "x13_mid_crisis_car", t: "중년의 로망", q: "갑자기 스포츠카가 사고 싶다.", c: [
      { l: "산다", d: "2억", fx: { m: -2e8, s: { happy: 7, charm: 3 } }, x: "바람을 가르는 40대.", log: "스포츠카 구매", tag: ["luxury"] },
      { l: "참는다", fx: { s: { mental: 2 } }, x: "통장이 웃는다.", log: "스포츠카 욕망을 참음", tag: ["frugal"] },
    ]},
    { id: "x13_lecture", t: "강연 요청", q: "업계 전문가로 강연 요청이 들어온다.", req: { min: { rep: 55 } }, c: [
      { l: "유료 강연", fx: { side: 2e7, s: { rep: 4 } }, x: "강연료 회당 200만원.", log: "유료 강연 활동", tag: ["fame"] },
      { l: "재능 기부", fx: { s: { rep: 6, happy: 3 } }, x: "후배들에게 경험을 나눴다.", log: "재능 기부 강연" },
    ]},
    { id: "x13_house_tax", t: "보유세 폭탄", q: "다주택 보유세가 크게 올랐다.", req: { any: ["multi_home", "building_owner"] }, c: [
      { l: "한 채만 남기고 매도", fx: { sell: { re: 0.5 }, repay: 0.5 }, x: "세금 부담을 덜었다.", log: "다주택 정리", tag: ["safe"] },
      { l: "버틴다", fx: { mp: -0.03 }, x: "세금을 내고 보유.", log: "보유세를 내며 버팀", tag: ["re"] },
      { l: "자녀에게 증여", req: { kids: true }, fx: { mp: -0.08, s: { happy: 3 } }, x: "증여세를 내고 자녀에게 넘겼다.", log: "부동산을 자녀에게 증여", tag: ["family"] },
    ]},
    { id: "x13_ai_invest", t: "AI 투자 비서", q: "AI 투자 비서가 포트폴리오를 자동으로 굴려준다고 한다.", c: [
      { l: "맡긴다", fx: { inv: { stock: 0.4 } }, r: { p: 0.55, win: { ax: { stock: 1.3 }, x: "AI가 시장을 이겼다." }, lose: { ax: { stock: 0.8 }, x: "AI도 하락장은 못 피했다." } }, log: "AI 투자 비서에 맡김", tag: ["tech", "invest"] },
      { l: "직접 한다", fx: { s: { sense: 2 } }, x: "내 돈은 내가.", log: "직접 투자 유지" },
    ]},
  ],
  14: [
    { id: "x14_grand_child", t: "손주 탄생", q: "첫 손주가 태어났다!", req: { kids: true }, c: [
      { l: "육아 도와주기", fx: { s: { happy: 7, health: -2 } }, x: "할머니/할아버지 육아.", log: "손주 육아를 도움", tag: ["family"] },
      { l: "용돈만", fx: { m: -1e7, s: { happy: 4 } }, x: "\"돈으로 할게, 몸은 못 해.\"", log: "손주에게 용돈", tag: ["family"] },
    ]},
    { id: "x14_early_retire", t: "조기 은퇴", q: "지금 은퇴해도 될까?", req: { job: true, money: 2e9 }, c: [
      { l: "은퇴", fx: { job: null, s: { happy: 8, health: 4 }, f: ["early_retire"] }, x: "자유인이 되었다.", log: "50대 조기 은퇴", tag: ["happy"] },
      { l: "70까지 일한다", fx: { sal: 1.05, s: { grit: 2 } }, x: "일이 곧 삶.", log: "은퇴하지 않음" },
    ]},
    { id: "x14_old_friend", t: "동창회", q: "30년 만의 동창회. 친구가 사업 투자를 권한다.", c: [
      { l: "투자", fx: { m: -1e8 }, r: { p: 0.3, st: "luck", win: { m: 3e8, x: "친구 사업이 대박!" }, lose: { s: { charm: -3 }, x: "돈도 친구도 잃었다." } }, log: "동창 사업에 투자", tag: ["risky"] },
      { l: "추억만", fx: { s: { happy: 4 } }, x: "그 시절 이야기로 충분.", log: "동창회에서 추억만" },
    ]},
    { id: "x14_health_insurance", t: "간병 보험", q: "노후 간병비가 걱정된다.", c: [
      { l: "간병 보험 가입", fx: { side: -3e6, f: ["insured"], s: { mental: 3 } }, x: "든든한 노후.", log: "간병 보험 가입", tag: ["safe"] },
      { l: "자식 믿는다", req: { kids: true }, fx: { s: { mental: -1 } }, x: "\"애들이 있잖아.\"", log: "자녀를 믿고 보험 미가입" },
    ]},
    { id: "x14_learning", t: "평생 학습", q: "늦었지만 하고 싶던 공부를 해볼까?", c: [
      { l: "대학원 진학", fx: { m: -3e7, s: { int: 4, happy: 4 } }, x: "50대 대학원생.", log: "50대에 대학원 진학", tag: ["edu"] },
      { l: "악기 배우기", fx: { m: -5e6, s: { happy: 5, charm: 2 } }, x: "색소폰 연주회 데뷔.", log: "악기를 배움", tag: ["art"] },
    ]},
    { id: "x14_rural_land", t: "귀촌 땅", q: "공기 좋은 곳에 땅을 사둘까?", c: [
      { l: "구매", fx: { inv: { re: 0.2 } }, r: { p: 0.4, st: "luck", win: { ax: { re: 1.3 }, x: "근처에 고속도로가 뚫렸다!" }, lose: { x: "그냥 조용한 시골 땅." } }, log: "시골 땅 구매", tag: ["re"] },
      { l: "패스", fx: {}, x: "도시가 편하다.", log: "시골 땅 패스" },
    ]},
  ],
  15: [
    { id: "x15_silver_love", t: "실버 동호회", q: "노인복지관 동호회에 가입할까?", c: [
      { l: "댄스 스포츠", fx: { s: { health: 5, happy: 6, charm: 2 } }, x: "복지관 댄스 퀸/킹.", log: "실버 댄스 동호회", tag: ["happy"] },
      { l: "바둑", fx: { s: { int: 3, happy: 3 } }, x: "동네 바둑 1인자.", log: "실버 바둑 동호회" },
    ]},
    { id: "x15_heir_fight", t: "자녀들의 다툼", q: "자녀들이 벌써 유산 때문에 다툰다.", req: { kids: true }, c: [
      { l: "미리 정리", fx: { mp: -0.1, s: { mental: 4 } }, x: "생전 증여로 분쟁을 막았다.", log: "생전 증여로 유산 정리", tag: ["family"] },
      { l: "모른 척", fx: { s: { happy: -4 } }, x: "명절이 조용해졌다.", log: "자녀 다툼을 모른 척" },
    ]},
    { id: "x15_robot_care", t: "AI 돌봄 로봇", q: "AI 돌봄 로봇을 들일까? 3000만원.", c: [
      { l: "구매", fx: { m: -3e7, s: { health: 5, happy: 3 } }, x: "말동무이자 간병인.", log: "AI 돌봄 로봇 구매", tag: ["tech"] },
      { l: "요양 서비스", fx: { side: -6e6, s: { health: 3 } }, x: "사람 손길이 좋다.", log: "방문 요양 서비스" },
    ]},
    { id: "x15_hometown", t: "고향 방문", q: "어린 시절 살던 동네를 찾아갔다.", c: [
      { l: "모교에 장학금", fx: { m: -3e7, s: { rep: 6, happy: 5 } }, x: "후배들에게 장학금을 전했다.", log: "모교에 장학금 기탁", tag: ["happy"] },
      { l: "추억 산책", fx: { s: { happy: 4, mental: 3 } }, x: "그 골목, 그 문방구.", log: "고향 추억 산책" },
    ]},
    { id: "x15_last_lotto", t: "마지막 로또", q: "\"평생 한 번은 1등 해보고 싶다.\"", c: [
      { l: "매주 구매", r: { p: 0.03, st: "luck", win: { m: 2e9, x: "인생 마지막 장에 로또 1등!" }, lose: { m: -2.6e6, x: "역시 꽝." } }, log: "70대 로또", tag: ["risky"] },
      { l: "됐다", fx: { s: { mental: 2 } }, x: "이미 충분히 살았다.", log: "로또를 사지 않음" },
    ]},
    { id: "x15_museum", t: "기증", q: "평생 모은 소장품을 어떻게 할까?", req: { money: 5e8 }, c: [
      { l: "박물관 기증", fx: { mp: -0.05, s: { rep: 10, happy: 5 } }, x: "이름을 딴 전시실이 생겼다.", log: "소장품 박물관 기증", tag: ["happy"] },
      { l: "경매", r: { p: 0.5, st: "sense", win: { m: 2e8, x: "경매에서 높은 가격에 낙찰!" }, lose: { m: 3e7, x: "유찰되어 헐값에." } }, log: "소장품 경매", tag: ["invest"] },
    ]},
  ],
};
