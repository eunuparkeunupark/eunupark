import type { GameEvent } from "../../engine/types";

// 챕터 14 · 중년의 갈림길 (55살)
export const CH14: GameEvent[] = [
  { id: "c14_retire_plan", t: "은퇴 준비", q: "은퇴가 가까워졌다. 노후 전략은?", w: 4, c: [
    { l: "연금·배당 파이프라인", d: "", fx: { inv: { stock: 0.5 }, side: 1.5e7, s: { mental: 3 } }, x: "매달 들어오는 현금 흐름을 만들었다.", log: "연금과 배당으로 노후 준비", tag: ["safe"] },
    { l: "부동산 월세", d: "", fx: { inv: { re: 0.5 }, side: 2e7 }, x: "상가 하나 사서 월세 받기.", log: "상가 월세로 노후 준비", tag: ["re"] },
    { l: "현역 연장", d: "", req: { job: true }, fx: { s: { health: -3 }, f: ["work_longer"] }, x: "일할 수 있을 때까지.", log: "은퇴 없이 계속 일함", tag: ["grit"] },
    { l: "아무 준비 없음", d: "", fx: { s: { happy: 2 } }, x: "어떻게든 되겠지.", log: "노후 준비를 하지 않음", tag: ["risky"] },
  ]},
  { id: "c14_second_job", t: "제2의 직업", q: "회사를 나온 후, 무엇을 할까?", w: 3, c: [
    { l: "치킨집 (국룰)", d: "", fx: { m: -1.5e8, job: "chicken_shop" }, r: { p: 0.35, st: "grit", win: { x: "생각보다 장사가 잘 됐다!" }, lose: { sal: 0.4, s: { mental: -5 }, x: "1년 만에 폐업." } }, log: "50대 치킨집 창업", tag: ["biz", "risky"] },
    { l: "컨설팅·자문", d: "", req: { any: ["big_corp", "network", "golfer"] }, fx: { job: "consultant", sal: 0.7, s: { rep: 3 } }, x: "경력을 살려 자문 활동.", log: "자문 컨설턴트", tag: ["safe"] },
    { l: "요양보호사 자격", d: "", fx: { job: "care_worker", s: { mental: 3 } }, x: "보람 있는 일.", log: "요양보호사로 제2의 인생", tag: ["safe"] },
    { l: "귀농·귀촌", d: "", fx: { job: "farmer", s: { happy: 6, health: 5 }, f: ["country_house"] }, x: "텃밭 가꾸며 사는 삶.", log: "귀농", tag: ["happy"] },
  ]},
  { id: "c14_health_big", t: "큰 병", q: "정밀 검진에서 암 의심 소견이 나왔다.", w: 1.5, c: [
    { l: "최고 병원 + 신약", d: "1억", fx: { m: -1e8 }, r: { p: 0.8, win: { s: { health: 10, mental: 3 }, x: "완치! 새로운 삶." }, lose: { s: { health: -10 }, x: "치료가 길어진다." } }, log: "암 치료 (최고 병원)", tag: ["health"] },
    { l: "보험 처리", d: "", req: { f: ["insured"] }, fx: { m: 5e7, s: { health: 5 } }, x: "어릴 때 들어둔 보험이 1억을 지급했다!", log: "어릴 때 보험으로 치료비 해결", tag: ["safe"] },
    { l: "표준 치료", d: "", fx: { m: -2e7 }, r: { p: 0.6, win: { s: { health: 5 }, x: "회복했다." }, lose: { s: { health: -15, happy: -5 }, x: "후유증이 남았다." } }, log: "암 치료", tag: ["health"] },
  ]},
  { id: "c14_kid_marry", t: "자녀 결혼", q: "자녀가 결혼한다. 집을 해줘야 할까?", req: { kids: true }, c: [
    { l: "아파트 증여", d: "", fx: { mp: -0.2, s: { happy: 5 } }, x: "자녀에게 신혼집을 마련해줬다.", log: "자녀에게 신혼집 증여", tag: ["family"] },
    { l: "전세 자금만", d: "", fx: { m: -1e8, s: { happy: 3 } }, x: "1억 보태줬다.", log: "자녀 전세 자금 지원", tag: ["family"] },
    { l: "스스로 하게", d: "", fx: { s: { mental: 1 } }, x: "\"우리도 맨손으로 시작했다.\"", log: "자녀 결혼 지원 안 함", tag: ["frugal"] },
  ]},
  { id: "c14_scam_old", t: "투자 사기", q: "지인이 '원금 보장 연 20%' 상품을 소개한다.", c: [
    { l: "노후자금 투자", d: "", r: { p: 0.05, win: { m: 1e8, x: "운 좋게 원금+이자를 받았다." }, lose: { mp: -0.3, s: { mental: -8, happy: -5 }, f: ["scam_victim"], x: "폰지 사기였다. 노후자금 증발." } }, log: "고수익 상품에 투자", tag: ["risky"] },
    { l: "의심한다", d: "", fx: { s: { sense: 3 } }, x: "\"원금 보장에 20%? 사기다.\"", log: "투자 사기를 간파", tag: ["safe"] },
  ]},
  { id: "c14_gold_age", t: "황혼 로맨스", q: "새로운 인연이 찾아왔다.", req: { married: false }, c: [
    { l: "재혼", d: "", fx: { marry: true, s: { happy: 8 } }, r: { p: 0.5, win: { m: 2e8, x: "상대방도 자산가였다!" }, lose: { m: -5e7, x: "자녀들이 반대해서 갈등." } }, log: "황혼 재혼", tag: ["family"] },
    { l: "친구로", d: "", fx: { s: { happy: 4 } }, x: "좋은 동반자로.", log: "황혼의 좋은 친구" },
  ]},
  { id: "c14_crisis", t: "자산 위기", q: "보유 자산이 크게 흔들린다.", req: { money: 5e8 }, c: [
    { l: "손절", d: "", fx: { sell: { stock: 0.7, coin: 1 }, s: { mental: -3 } }, x: "잃은 건 아쉽지만 더 잃지는 않았다.", log: "위기에 손절", tag: ["safe"] },
    { l: "물타기", d: "", fx: { inv: { stock: 0.4 } }, r: { p: 0.55, st: "sense", win: { ax: { stock: 1.5 }, x: "반등! 바닥에서 산 게 대박." }, lose: { ax: { stock: 0.6 }, x: "더 떨어졌다." } }, log: "위기에 물타기", tag: ["invest", "risky"] },
    { l: "버틴다", d: "", fx: { s: { grit: 3 } }, x: "시간이 해결해 주겠지.", log: "자산 위기를 버팀" },
  ]},
  { id: "c14_ceo_exit", t: "회사 매각", q: "운영하던 회사에 인수 제안이 들어왔다.", req: { any: ["founder", "family_biz", "group_chairman"] }, c: [
    { l: "매각", d: "", fx: { sell: { biz: 1 }, mp: 0.2, job: null, s: { happy: 4 } }, x: "평생 일군 회사를 넘겼다. 거액의 엑시트.", log: "회사를 매각", tag: ["safe"] },
    { l: "상장", d: "", r: { p: 0.4, st: "sense", win: { ax: { biz: 3 }, s: { rep: 8 }, x: "코스닥 상장! 주식 부자." }, lose: { ax: { biz: 0.6 }, x: "상장 심사 탈락." } }, log: "회사 상장 도전", tag: ["biz", "risky"] },
    { l: "자녀 승계", d: "", fx: { s: { rep: 2 }, mp: -0.05 }, x: "자녀에게 물려주기로.", log: "회사를 자녀에게 승계", tag: ["family"] },
  ]},
  { id: "c14_parent_care", t: "부모님 간병", q: "노부모님이 치매 진단을 받으셨다.", c: [
    { l: "고급 요양원", d: "월 500만원", fx: { side: -6e7, s: { mental: 2 } }, x: "최고의 시설에 모셨다.", log: "부모님을 고급 요양원에", tag: ["family", "luxury"] },
    { l: "직접 간병", d: "", fx: { s: { health: -6, mental: -4, happy: -3 } }, x: "새벽마다 깨는 생활.", log: "부모님을 직접 간병", tag: ["family", "frugal"] },
    { l: "공공 요양원", d: "", fx: { side: -1.5e7 }, x: "장기요양보험 덕분에 부담이 덜했다.", log: "부모님을 공공 요양원에", tag: ["safe"] },
  ]},
  { id: "c14_hobby", t: "취미 투자", q: "은퇴 후 즐길 취미를 찾는다.", c: [
    { l: "미술품 컬렉팅", d: "", fx: { m: -1e8 }, r: { p: 0.35, st: "sense", win: { m: 4e8, x: "산 그림의 작가가 세계적으로 떴다!" }, lose: { m: 3e7, x: "인테리어로 만족." } }, log: "미술품 컬렉팅", tag: ["luxury", "risky"] },
    { l: "등산·자전거", d: "", fx: { m: -5e6, s: { health: 6, happy: 4 } }, x: "주말마다 산을 오른다.", log: "등산과 자전거", tag: ["health"] },
    { l: "캠핑카", d: "", fx: { m: -8e7, s: { happy: 7 } }, x: "전국 일주.", log: "캠핑카 구매", tag: ["luxury", "happy"] },
  ]},
  { id: "c14_inherit_tax", t: "상속 설계", q: "자산이 많아졌다. 상속세가 걱정이다.", req: { money: 3e9 }, c: [
    { l: "사전 증여 설계", d: "", fx: { mp: -0.15, s: { mental: 3 } }, x: "세무사와 10년 증여 플랜.", log: "사전 증여로 상속 설계", tag: ["safe"] },
    { l: "가족 법인", d: "", fx: { mp: -0.05, s: { sense: 2 } }, x: "가족 법인으로 절세.", log: "가족 법인 설립", tag: ["biz"] },
    { l: "그냥 둔다", d: "", fx: {}, x: "죽고 나서 알아서들 하겠지.", log: "상속 설계를 하지 않음" },
  ]},
  { id: "c14_reverse_mortgage", t: "주택연금", q: "집은 있는데 현금이 없다.", req: { f: ["own_home"] }, c: [
    { l: "주택연금 가입", d: "", fx: { side: 2.4e7, s: { mental: 3 } }, x: "평생 매달 200만원.", log: "주택연금 가입", tag: ["safe"] },
    { l: "다운사이징", d: "", fx: { sell: { re: 0.4 }, s: { happy: -1 } }, x: "작은 집으로 옮기고 차액은 현금.", log: "집을 줄여 현금 확보", tag: ["frugal"] },
  ]},
];
