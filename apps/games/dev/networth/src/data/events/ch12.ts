import type { GameEvent } from "../../engine/types";

// 챕터 12 · 결혼 · 가족 (33살)
export const CH12: GameEvent[] = [
  { id: "c12_marriage", t: "결혼", q: "결혼을 진지하게 생각할 나이. 어떤 선택을 할까?", w: 5, req: { married: false }, c: [
    { l: "연애 결혼", d: "", fx: { marry: true, m: -3e7, s: { happy: 8, mental: 3 } }, x: "사랑하는 사람과 소박한 결혼식.", log: "연애 결혼", tag: ["family", "happy"] },
    { l: "결혼정보회사", d: "가입비 1000만원", fx: { m: -1e7 }, r: { p: 0.5, st: "charm", win: { marry: true, m: 2e8, s: { happy: 4 }, f: ["spouse_rich"], x: "조건 좋은 배우자와 결혼! 양가 지원 빵빵." }, lose: { s: { mental: -3 }, x: "10번 만났지만 인연이 없었다." } }, log: "결혼정보회사로 배우자 찾기", tag: ["risky"] },
    { l: "호화 결혼식", d: "1억", req: { money: 2e8 }, fx: { marry: true, m: -1e8, s: { happy: 6, rep: 4 }, life: 1.2 }, x: "신라호텔 결혼식. 하객 800명.", log: "호텔에서 호화 결혼식", tag: ["luxury", "family"] },
    { l: "비혼", d: "", fx: { s: { happy: 3, mental: 2 }, f: ["single_life"], life: 0.9 }, x: "혼자가 편하다. 나를 위해 산다.", log: "비혼을 선택", tag: ["frugal"] },
  ]},
  { id: "c12_kids", t: "자녀 계획", q: "아이를 가질까?", w: 4, req: { married: true, kids: false }, c: [
    { l: "한 명", d: "", fx: { kids: 1, s: { happy: 6 } }, x: "건강한 아이가 태어났다.", log: "첫 아이가 태어남", tag: ["family"] },
    { l: "둘 이상", d: "다자녀 혜택", fx: { kids: 2, m: 2e7, s: { happy: 8, mental: -2 } }, x: "북적북적 다둥이 가족.", log: "아이 둘을 낳음", tag: ["family"] },
    { l: "딩크", d: "", fx: { s: { happy: 2 }, f: ["dink"] }, x: "둘만의 인생을 즐긴다.", log: "딩크족을 선택", tag: ["frugal"] },
  ]},
  { id: "c12_dual_income", t: "맞벌이", q: "배우자와 경제 계획을 세운다.", req: { married: true }, c: [
    { l: "맞벌이 + 공동 투자", d: "", fx: { side: 2e7, s: { happy: -2 } }, x: "둘이 벌어 하나처럼 모은다.", log: "맞벌이로 공동 투자", tag: ["safe"] },
    { l: "한 명 육아 전념", d: "", fx: { side: -1e7, s: { happy: 4 } }, x: "가족의 시간이 늘었다.", log: "배우자가 육아에 전념", tag: ["family"] },
    { l: "배우자 사업 지원", d: "", fx: { inv: { biz: 0.3 } }, r: { p: 0.4, st: "luck", win: { ax: { biz: 3 }, side: 3e7, x: "배우자 사업 대박!" }, lose: { ax: { biz: 0.2 }, x: "배우자 사업 실패." } }, log: "배우자 사업을 지원", tag: ["biz", "risky"] },
  ]},
  { id: "c12_house_upgrade", t: "집 갈아타기", q: "가족이 늘자 더 넓은 집이 필요하다.", w: 2, c: [
    { l: "강남 상급지 이동", d: "대출 10억", req: { money: 5e8 }, fx: { sell: { re: 1 }, loan: 1e9, inv: { re: 1 }, f: ["gangnam_home", "own_home"] }, x: "드디어 강남 입성.", log: "강남 아파트로 갈아탐", tag: ["re", "risky"] },
    { l: "신도시 새 아파트", d: "대출 4억", fx: { loan: 4e8, inv: { re: 0.9 }, f: ["own_home"] }, x: "GTX 역세권 새 아파트.", log: "신도시 아파트 매수", tag: ["re"] },
    { l: "지금 집 유지", d: "", fx: { m: 1e7 }, x: "좁아도 대출 없는 게 최고.", log: "집을 바꾸지 않음", tag: ["safe", "frugal"] },
    { l: "지방 전원주택", d: "", fx: { s: { happy: 6, health: 4 }, f: ["country_house"] }, x: "마당 있는 집. 아이들이 뛰어논다.", log: "지방 전원주택으로 이사", tag: ["happy"] },
  ]},
  { id: "c12_kid_edu", t: "자녀 교육", q: "아이 교육 방침을 정할 때다.", req: { kids: true }, w: 2, c: [
    { l: "사교육 올인", d: "", fx: { life: 1.3, s: { happy: -3 } }, x: "월 300 학원비. 노후는 나중에.", log: "자녀 사교육에 올인", tag: ["edu"] },
    { l: "국제학교", d: "", req: { money: 1e9 }, fx: { life: 1.5, s: { rep: 2 } }, x: "연 4000만원 국제학교.", log: "자녀를 국제학교에", tag: ["luxury", "global"] },
    { l: "자기주도", d: "", fx: { s: { happy: 3 }, life: 0.95 }, x: "아이 스스로 선택하게 한다.", log: "자녀 자기주도 교육", tag: ["frugal"] },
  ]},
  { id: "c12_promotion", t: "승진 경쟁", q: "팀장 자리를 놓고 동기와 경쟁 중이다.", req: { job: true }, c: [
    { l: "야근과 접대", d: "", fx: { s: { health: -5, happy: -3 } }, r: { p: 0.55, st: "grit", win: { sal: 1.3, s: { rep: 5 }, x: "팀장 승진!" }, lose: { s: { mental: -3 }, x: "동기가 승진했다." } }, log: "승진을 위해 올인", tag: ["risky"] },
    { l: "가족 우선", d: "", fx: { s: { happy: 4, mental: 2 } }, x: "승진보다 아이의 저녁.", log: "승진보다 가족을 택함", tag: ["family"] },
    { l: "이직으로 승부", d: "", fx: { sal: 1.2 }, x: "경쟁사 팀장으로 이직.", log: "경쟁사로 이직", tag: ["risky"] },
  ]},
  { id: "c12_divorce", t: "부부 위기", q: "배우자와 갈등이 깊어졌다.", req: { married: true }, w: 0.8, c: [
    { l: "부부 상담", d: "", fx: { m: -5e6, s: { mental: 3, happy: 2 } }, x: "서로를 다시 이해하게 됐다.", log: "부부 상담으로 극복" },
    { l: "이혼", d: "재산 분할", fx: { mp: -0.45, marry: false, s: { mental: -6 }, f: ["divorced"] }, x: "재산의 절반이 사라졌다.", log: "이혼", tag: ["risky"] },
  ]},
  { id: "c12_inlaws", t: "처가·시댁", q: "배우자 부모님이 사업 자금을 빌려달라고 하신다.", req: { married: true }, c: [
    { l: "빌려드린다", d: "1억", r: { p: 0.4, win: { m: 1e7, s: { happy: 3 }, x: "사업이 잘 돼서 이자까지 받았다." }, lose: { m: -1e8, s: { mental: -4 }, x: "돈은 돌아오지 않았다." } }, log: "배우자 부모님께 1억 빌려드림", tag: ["family", "risky"] },
    { l: "정중히 거절", d: "", fx: { s: { mental: -2 } }, x: "명절 분위기가 냉랭해졌다.", log: "배우자 부모님 부탁 거절" },
  ]},
  { id: "c12_side_rich", t: "투자 기회", q: "대학 동기가 비상장 회사 지분을 권한다.", c: [
    { l: "1억 투자", d: "", fx: { m: -1e8 }, r: { p: 0.25, st: "sense", win: { m: 1e9, s: { rep: 3 }, x: "그 회사가 상장했다! 10배." }, lose: { x: "회사가 망했다. 1억 증발." } }, log: "비상장 지분에 1억 투자", tag: ["invest", "risky"] },
    { l: "소액 5000만원", d: "", fx: { m: -5e7 }, r: { p: 0.25, st: "sense", win: { m: 5e8, x: "상장 대박! 10배." }, lose: { x: "휴지 조각이 되었다." } }, log: "비상장 지분에 5000만원 투자", tag: ["invest", "risky"] },
    { l: "거절", d: "", fx: {}, x: "모르는 건 안 한다.", log: "비상장 투자 거절", tag: ["safe"] },
  ]},
  { id: "c12_single", t: "1인 가구", q: "혼자 사는 삶을 더 풍요롭게.", req: { married: false }, c: [
    { l: "자기계발 투자", d: "", fx: { m: -2e7, s: { int: 4, charm: 3 }, sal: 1.1 }, x: "MBA와 외국어. 몸값이 올랐다.", log: "자기계발에 투자", tag: ["edu"] },
    { l: "반려동물과 함께", d: "", fx: { m: -5e6, s: { happy: 6, mental: 4 } }, x: "고양이 두 마리와 행복하게.", log: "반려동물과 1인 가구", tag: ["happy"] },
    { l: "늦은 연애 시작", d: "", r: { p: 0.5, st: "charm", win: { marry: true, s: { happy: 7 }, x: "늦게 만난 인연과 결혼했다." }, lose: { s: { mental: -2 }, x: "역시 혼자가 편하다." } }, log: "늦은 연애", tag: ["family"] },
  ]},
  { id: "c12_wedding_gift", t: "축의금", q: "결혼식 축의금이 3000만원 들어왔다.", req: { married: true }, c: [
    { l: "신혼 여행", d: "몰디브", fx: { m: 1e7, s: { happy: 6 } }, x: "몰디브 수상 빌라.", log: "몰디브로 신혼여행", tag: ["luxury"] },
    { l: "전부 대출 상환", d: "", fx: { m: 3e7, repay: 0.1 }, x: "빚부터 갚았다.", log: "축의금으로 대출 상환", tag: ["frugal"] },
    { l: "주식 투자", d: "", fx: { m: 3e7, inv: { stock: 0.2 } }, x: "신혼 투자 포트폴리오 시작.", log: "축의금으로 주식 투자", tag: ["invest"] },
  ]},
  { id: "c12_parents_care", t: "부모님 노후", q: "부모님 노후 준비가 안 되어 있다.", req: { any: ["poor", "middle", "local", "single_parent", "debt_family", "rural"] }, c: [
    { l: "매달 생활비 지원", d: "", fx: { side: -1.2e7, s: { happy: 3, mental: 2 } }, x: "매달 100만원씩 보내드린다.", log: "부모님 생활비 지원 시작", tag: ["family"] },
    { l: "형제와 분담", d: "", fx: { side: -5e6 }, x: "삼남매가 나눠서.", log: "형제와 부모님 부양 분담", tag: ["family"] },
    { l: "어렵다", d: "", fx: { s: { mental: -3 } }, x: "내 코가 석 자다.", log: "부모님 지원을 못 함" },
  ]},
  { id: "c12_poor_struggle", t: "생활고", q: "대출 이자에 생활비까지 허덕인다.", req: { moneyMax: 3e7 }, c: [
    { l: "대리운전 투잡", d: "", fx: { side: 1.5e7, s: { health: -4, grit: 3 } }, x: "밤 10시부터 새벽 3시까지.", log: "대리운전 투잡", tag: ["frugal"] },
    { l: "개인회생", d: "", fx: { repay: 1, m: 0, s: { rep: -5, mental: 3 }, f: ["rehab"] }, x: "빚 일부를 탕감받고 새출발.", log: "개인회생 신청" },
    { l: "로또 매주 5만원", d: "", r: { p: 0.02, st: "luck", win: { m: 2e9, f: ["lotto_winner"], x: "로또 1등 20억!!!" }, lose: { m: -2.6e6, x: "1년 동안 꽝." } }, log: "매주 로또를 삼", tag: ["risky"] },
  ]},
];
