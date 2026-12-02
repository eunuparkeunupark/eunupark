import type { GameEvent } from "../../engine/types";

// 챕터 15 · 노년 · 유산 (70살)
export const CH15: GameEvent[] = [
  { id: "c15_legacy", t: "마지막 결정", q: "인생의 마지막 장. 남은 재산을 어떻게 할까?", w: 4, c: [
    { l: "자녀에게 상속", d: "", fx: { s: { happy: 4 } }, x: "가족에게 모든 것을 남긴다.", log: "재산을 자녀에게 상속하기로", tag: ["family"] },
    { l: "장학재단 설립", d: "재산 20%", req: { money: 1e9 }, fx: { mp: -0.2, s: { rep: 15, happy: 8 }, f: ["philanthropist"] }, x: "이름을 딴 장학재단. 수백 명의 꿈을 응원한다.", log: "장학재단 설립", tag: ["happy"] },
    { l: "다 쓰고 간다", d: "", fx: { life: 1.8, s: { happy: 10 } }, x: "세계 크루즈 여행. 인생은 즐기라고 있는 것.", log: "남은 돈을 즐기며 쓰기로", tag: ["luxury", "happy"] },
    { l: "마지막 투자", d: "", fx: { inv: { stock: 0.5 } }, r: { p: 0.5, st: "sense", win: { ax: { stock: 1.8 }, x: "마지막 투자가 대박!" }, lose: { ax: { stock: 0.7 }, x: "노욕이었다." } }, log: "70살에 마지막 투자", tag: ["invest", "risky"] },
  ]},
  { id: "c15_health_old", t: "노년의 건강", q: "몸이 예전 같지 않다.", w: 2, c: [
    { l: "프리미엄 실버타운", d: "", req: { money: 1e9 }, fx: { m: -3e8, s: { health: 10, happy: 6 } }, x: "호텔 같은 실버타운. 의사가 상주한다.", log: "프리미엄 실버타운 입주", tag: ["luxury", "health"] },
    { l: "꾸준한 운동", d: "", fx: { s: { health: 6, happy: 3 } }, x: "매일 아침 공원 산책 1만 보.", log: "노년에도 꾸준한 운동", tag: ["health"] },
    { l: "자녀와 합가", d: "", req: { kids: true }, fx: { m: 2e7, s: { happy: 4 } }, x: "손주들과 함께하는 노년.", log: "자녀와 함께 삶", tag: ["family"] },
  ]},
  { id: "c15_grandkids", t: "손주", q: "손주가 대학에 간다고 한다.", req: { kids: true }, c: [
    { l: "등록금 전액", d: "", fx: { m: -4e7, s: { happy: 6 } }, x: "할아버지/할머니 찬스!", log: "손주 등록금을 내줌", tag: ["family"] },
    { l: "주식 증여", d: "", fx: { mp: -0.03, s: { happy: 5 } }, x: "\"이건 묻어둬라.\"", log: "손주에게 주식 증여", tag: ["family", "invest"] },
    { l: "용돈만", d: "", fx: { m: -1e6, s: { happy: 2 } }, x: "봉투 하나.", log: "손주에게 용돈" },
  ]},
  { id: "c15_memoir", t: "자서전", q: "인생을 기록으로 남기고 싶다.", c: [
    { l: "자서전 출간", d: "", r: { p: 0.25, st: "rep", win: { m: 2e8, s: { rep: 6 }, x: "베스트셀러! 강연 요청이 쏟아진다." }, lose: { m: -1e7, x: "가족들만 읽었다." } }, log: "자서전 출간", tag: ["art"] },
    { l: "유튜브 시니어", d: "", r: { p: 0.2, st: "charm", win: { side: 5e7, s: { happy: 6 }, f: ["creator"], x: "'70대 할매 먹방' 구독자 80만!" }, lose: { s: { happy: 2 }, x: "구독자 손주 3명." } }, log: "시니어 유튜버 도전", tag: ["fame", "risky"] },
    { l: "조용히", d: "", fx: { s: { mental: 3 } }, x: "기억은 마음속에.", log: "조용히 인생을 정리" },
  ]},
  { id: "c15_scam_old", t: "보이스피싱", q: "\"아들이 사고를 당했어요. 합의금이 급합니다.\"", c: [
    { l: "송금한다", d: "", r: { p: 0.1, win: { x: "은행 직원이 막아줬다!" }, lose: { m: -8e7, s: { mental: -8 }, x: "보이스피싱이었다." } }, log: "보이스피싱 전화를 받음", tag: ["risky"] },
    { l: "아들에게 직접 확인", d: "", fx: { s: { mental: 2, sense: 1 } }, x: "\"엄마/아빠, 나 멀쩡해.\"", log: "보이스피싱을 간파" },
  ]},
  { id: "c15_building_sell", t: "건물 정리", q: "보유 부동산을 어떻게 할까?", req: { any: ["building_owner", "multi_home", "own_home"] }, c: [
    { l: "고점 매도", d: "", fx: { sell: { re: 1 }, repay: 1 }, x: "부동산을 정리하고 현금화.", log: "부동산 전부 매도", tag: ["safe"] },
    { l: "끝까지 보유", d: "", fx: { s: { mental: 1 } }, r: { p: 0.5, st: "luck", win: { ax: { re: 1.3 }, x: "재개발 발표! 마지막 대박." }, lose: { ax: { re: 0.9 }, x: "인구 감소로 가격 하락." } }, log: "부동산 끝까지 보유", tag: ["re"] },
  ]},
  { id: "c15_donation", t: "기부", q: "어려운 이웃을 위해 기부할까?", c: [
    { l: "1억 기부", d: "", req: { money: 3e8 }, fx: { m: -1e8, s: { rep: 10, happy: 8 } }, x: "아너 소사이어티 가입.", log: "1억 기부", tag: ["happy"] },
    { l: "작은 정기 후원", d: "", fx: { m: -5e6, s: { happy: 4, rep: 2 } }, x: "매달 아이 한 명을 후원.", log: "정기 후원", tag: ["happy"] },
    { l: "나중에", d: "", fx: {}, x: "아직은…", log: "기부를 미룸" },
  ]},
  { id: "c15_last_love", t: "황혼의 동반자", q: "배우자와의 남은 시간.", req: { married: true }, c: [
    { l: "세계 일주", d: "", fx: { m: -1e8, s: { happy: 10 } }, x: "신혼여행 때 못 간 곳들을 모두.", log: "배우자와 세계 일주", tag: ["luxury", "happy"] },
    { l: "고향으로", d: "", fx: { s: { happy: 6, health: 3 } }, x: "어린 시절 마을에서 조용히.", log: "배우자와 고향으로", tag: ["happy"] },
  ]},
  { id: "c15_coin_wallet", t: "잊혀진 지갑", q: "옛날 USB에서 코인 지갑을 발견했다!", req: { any: ["crypto_early", "crypto_holder", "kid_coin", "crypto_family"] }, c: [
    { l: "비밀번호 찾기", d: "", r: { p: 0.4, st: "int", win: { m: 1e9, x: "기억해냈다! 수십 년 묵은 비트코인 10억." }, lose: { s: { mental: -2 }, x: "비밀번호를 끝내 기억하지 못했다." } }, log: "잊혀진 코인 지갑 발견", tag: ["coin", "risky"] },
  ]},
  { id: "c15_will", t: "유언장", q: "유언장을 작성한다.", c: [
    { l: "공정하게", d: "", fx: { s: { mental: 4 } }, x: "모든 자녀에게 똑같이.", log: "공정한 유언장 작성" },
    { l: "효도한 자녀에게", d: "", fx: { s: { rep: -2 } }, x: "효도 순으로 나눴다. 분쟁의 씨앗?", log: "효도 순으로 유언장 작성" },
    { l: "사회 환원", d: "", req: { money: 1e9 }, fx: { mp: -0.3, s: { rep: 20, happy: 8 }, f: ["philanthropist"] }, x: "재산의 30%를 사회에.", log: "재산 사회 환원 유언", tag: ["happy"] },
  ]},
  { id: "c15_lotto_old", t: "노인정 내기", q: "노인정에서 고스톱 판이 벌어졌다.", c: [
    { l: "판돈 크게", d: "", r: { p: 0.45, st: "luck", win: { m: 5e6, s: { happy: 4 }, x: "광박! 동네 타짜 등극." }, lose: { m: -1e7, s: { happy: -2 }, x: "연금 한 달 치를 잃었다." } }, log: "노인정 고스톱", tag: ["risky"] },
    { l: "구경만", d: "", fx: { s: { happy: 2 } }, x: "훈수 두는 재미.", log: "고스톱 구경" },
  ]},
];
