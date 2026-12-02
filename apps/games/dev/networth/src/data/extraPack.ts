import type { GameEvent, Synergy, WorldEvent } from "../engine/types";

// 추가 팩 — 돌발 / 월드 / 시너지

export const EXTRA_RANDOM: GameEvent[] = [
  { id: "r_stray_cat", t: "길고양이", q: "집 앞에 새끼 고양이가 울고 있다.", age: [6, 80], c: [
    { l: "데려와 키운다", fx: { m: -1e6, s: { happy: 5, mental: 3 }, f: ["pet"] }, x: "평생 집사가 되었다.", log: "길고양이를 입양" },
    { l: "보호소에 연락", fx: { s: { rep: 1 } }, x: "좋은 가족을 찾았다고 한다.", log: "길고양이를 보호소에 맡김" },
  ]},
  { id: "r_nft", t: "NFT 열풍", q: "친구가 NFT로 대박 났다며 추천한다.", age: [18, 60], c: [
    { l: "구매", fx: { m: -1e7 }, r: { p: 0.2, st: "luck", win: { m: 8e7, x: "희귀 NFT가 8배!" }, lose: { m: 5e5, x: "거래량 0. 디지털 쓰레기." } }, log: "NFT 투자", tag: ["coin", "risky"] },
    { l: "패스", fx: { s: { sense: 1 } }, x: "그림 파일에 1000만원?", log: "NFT 패스", tag: ["safe"] },
  ]},
  { id: "r_ipo_lottery", t: "공모주 청약", q: "인기 공모주 청약 경쟁률이 1500:1이다.", age: [20, 75], c: [
    { l: "증거금 대출까지", fx: { loan: 5e7 }, r: { p: 0.5, win: { m: 6e6, repay: 1, x: "따상! 600만원 수익." }, lose: { m: 1e5, repay: 1, x: "1주 배정. 치킨값." } }, log: "공모주 영끌 청약", tag: ["invest", "risky"] },
    { l: "균등 배정만", fx: { m: 5e5 }, x: "소소한 50만원 수익.", log: "공모주 균등 청약", tag: ["safe"] },
  ]},
  { id: "r_bitcoin_halving", t: "반감기", q: "비트코인 반감기가 다가온다.", age: [18, 80], c: [
    { l: "선매수", fx: { inv: { coin: 0.2 }, f: ["crypto_holder"] }, r: { p: 0.55, win: { ax: { coin: 1.8 }, x: "반감기 랠리!" }, lose: { ax: { coin: 0.7 }, x: "이번엔 달랐다." } }, log: "반감기 코인 선매수", tag: ["coin", "risky"] },
    { l: "관망", fx: {}, x: "코인은 안 한다.", log: "반감기 관망" },
  ]},
  { id: "r_neighbor_fire", t: "아랫집 화재", q: "아랫집에서 불이 나 우리 집까지 번졌다.", age: [10, 80], c: [
    { l: "화재 보험", req: { f: ["insured"] }, fx: { m: 5e6 }, x: "보험으로 리모델링까지.", log: "화재 피해 (보험 처리)" },
    { l: "자비 수리", fx: { m: -2e7, s: { mental: -3 } }, x: "수리비 2000만원.", log: "화재 피해 수리" },
  ]},
  { id: "r_job_poach", t: "헤드헌팅", q: "경쟁사에서 연봉 50% 인상을 제안했다.", age: [27, 55], req: { job: true }, c: [
    { l: "이직", fx: { sal: 1.5 }, r: { p: 0.7, win: { x: "새 회사에서도 인정받았다." }, lose: { sal: 0.7, s: { mental: -4 }, x: "조직 문화가 안 맞아 고생." } }, log: "연봉 50% 이직", tag: ["risky"] },
    { l: "카운터 오퍼", fx: { sal: 1.2 }, x: "현 회사가 연봉을 올려줬다.", log: "카운터 오퍼로 연봉 인상", tag: ["safe"] },
  ]},
  { id: "r_inheritance_sibling", t: "형제의 부탁", q: "형제가 사업 보증을 서달라고 한다.", age: [25, 70], c: [
    { l: "보증 선다", r: { p: 0.45, win: { s: { happy: 3 }, x: "사업이 잘 풀렸다." }, lose: { m: -1.5e8, s: { mental: -6 }, x: "보증 빚 1.5억을 떠안았다." } }, log: "형제의 보증을 섬", tag: ["family", "risky"] },
    { l: "거절", fx: { s: { mental: -2 } }, x: "가족 사이가 서먹해졌다.", log: "형제 보증 거절", tag: ["safe"] },
  ]},
  { id: "r_tv_appear", t: "방송 출연", q: "생활 정보 프로그램에서 인터뷰 요청이 왔다.", age: [15, 80], c: [
    { l: "출연", r: { p: 0.4, st: "charm", win: { s: { rep: 5 }, f: ["creator"], side: 3e6, x: "방송 후 SNS 팔로워 급증!" }, lose: { s: { mental: -1 }, x: "편집으로 3초 나왔다." } }, log: "방송 출연", tag: ["fame"] },
    { l: "거절", fx: {}, x: "조용히 살고 싶다.", log: "방송 출연 거절" },
  ]},
  { id: "r_burglary_crypto", t: "피싱 문자", q: "\"[택배] 주소 확인 바랍니다\" 링크가 왔다.", age: [12, 80], c: [
    { l: "클릭", r: { p: 0.3, win: { x: "다행히 백신이 막았다." }, lose: { m: -1e7, s: { mental: -3 }, x: "폰이 해킹되어 1000만원 피해." } }, log: "피싱 링크 클릭", tag: ["risky"] },
    { l: "삭제", fx: { s: { sense: 1 } }, x: "스미싱은 삭제.", log: "피싱 문자 삭제", tag: ["safe"] },
  ]},
  { id: "r_good_deed", t: "선행", q: "지하철에서 쓰러진 사람을 봤다.", age: [12, 80], c: [
    { l: "심폐소생술", r: { p: 0.7, st: "int", win: { s: { rep: 8, mental: 4 }, f: ["hero", "kind_heart"], x: "생명을 구했다. 의인상 수상." }, lose: { s: { mental: -2 }, x: "구급대원이 올 때까지 최선을 다했다." } }, log: "쓰러진 사람에게 심폐소생술", tag: ["happy"] },
    { l: "119 신고", fx: { s: { rep: 2 } }, x: "빠른 신고로 도왔다.", log: "응급 상황 신고" },
  ]},
  { id: "r_market_crash_personal", t: "폭락장", q: "보유 주식이 하루 만에 -20%.", age: [20, 80], req: { f: ["stock_holder"] }, c: [
    { l: "패닉 셀", fx: { ax: { stock: 0.8 }, sell: { stock: 1 }, s: { mental: -3 } }, x: "바닥에서 팔았다.", log: "폭락장에 패닉 셀" },
    { l: "추가 매수", fx: { ax: { stock: 0.8 }, inv: { stock: 0.3 } }, r: { p: 0.6, st: "sense", win: { ax: { stock: 1.5 }, x: "V자 반등!" }, lose: { ax: { stock: 0.85 }, x: "더 떨어졌다." } }, log: "폭락장에 추가 매수", tag: ["invest", "risky"] },
    { l: "앱 삭제", fx: { ax: { stock: 0.8 }, s: { mental: 2 } }, x: "안 보면 안 떨어진다.", log: "폭락장에 앱 삭제" },
  ]},
  { id: "r_family_reunion", t: "명절", q: "명절에 친척들이 연봉과 결혼을 묻는다.", age: [20, 50], c: [
    { l: "자랑한다", fx: { s: { happy: 2, charm: -1 } }, x: "분위기가 묘해졌다.", log: "명절에 자랑" },
    { l: "도망간다", fx: { m: -1e6, s: { happy: 3 } }, x: "명절엔 혼자 여행.", log: "명절 도피" },
  ]},
  { id: "r_lucky_pick", t: "경품 당첨", q: "마트 경품 추첨 응모권이 생겼다.", age: [8, 80], c: [
    { l: "응모", r: { p: 0.1, st: "luck", win: { m: 3e7, x: "1등 자동차 당첨!" }, lose: { x: "꽝." } }, log: "마트 경품 응모" },
  ]},
  { id: "r_dental", t: "임플란트", q: "이가 아프다. 치과에 가야 한다.", age: [35, 85], c: [
    { l: "임플란트", d: "500만원", fx: { m: -5e6, s: { health: 4 } }, x: "새 이로 갈비를 뜯는다.", log: "임플란트 시술", tag: ["health"] },
    { l: "버틴다", fx: { s: { health: -4, happy: -2 } }, x: "죽만 먹는다.", log: "치과 치료를 미룸" },
  ]},
];

export const EXTRA_WORLD: WorldEvent[] = [
  { id: "w_worldcup", t: "월드컵 4강", news: "\"대한민국 월드컵 4강 신화 재현!\"", years: [2002, 2080], hit: [{ req: { f: ["chicken_shop"] }, fx: { m: 3e7 }, x: "월드컵 특수로 치킨 매출 폭발" }, { req: { any: ["soccer", "pro_career"] }, fx: { s: { rep: 4 } }, x: "축구 열기로 몸값 상승" }] },
  { id: "w_gtx", t: "GTX 개통", news: "\"수도권 광역급행철도 개통, 역세권 집값 들썩\"", years: [2024, 2040], ax: { re: 1.1 }, hit: [{ req: { f: ["own_home"] }, fx: { ax: { re: 1.1 } }, x: "보유 아파트가 GTX 역세권이 되었다" }] },
  { id: "w_four_day", t: "주 4일제", news: "\"주 4일 근무제 전면 도입\"", years: [2030, 2060], hit: [{ req: { job: true }, fx: { s: { happy: 6, health: 3 } }, x: "주 4일제로 삶의 질이 올랐다" }] },
  { id: "w_k_semicon_boom", t: "반도체 슈퍼사이클", news: "\"메모리 반도체 가격 2배, 수출 사상 최대\"", years: [2016, 2050], ax: { stock: 1.2 }, cycle: "boom", hit: [{ req: { f: ["semicon"] }, fx: { m: 8e7 }, x: "반도체 성과급 연봉의 100%" }] },
  { id: "w_bank_run", t: "뱅크런", news: "\"저축은행 영업정지, 예금자 패닉\"", years: [2011, 2080], hit: [{ req: { f: ["frugal_life"] }, fx: { m: -1e7 }, x: "5천만원 초과 예금이 묶였다" }] },
  { id: "w_lithium", t: "2차전지 광풍", news: "\"2차전지주 1년 만에 10배\"", years: [2022, 2040], ax: { stock: 1.25 }, cycle: "bubble", hit: [{ req: { f: ["stock_early"] }, fx: { m: 3e7 }, x: "2차전지 주식으로 대박" }] },
  { id: "w_housing_supply", t: "공급 폭탄", news: "\"수도권 신도시 100만 호 공급\"", years: [2025, 2070], ax: { re: 0.88 }, hit: [{ req: { any: ["jeonse", "monthly_rent"] }, fx: { s: { happy: 3 } }, x: "집값 안정으로 내 집 마련 기회" }] },
  { id: "w_aging_pension", t: "연금 고갈 논쟁", news: "\"국민연금 2055년 고갈 전망\"", years: [2023, 2060], hit: [{ req: { f: ["pension_saver"] }, fx: { s: { mental: 3 } }, x: "개인연금을 들어둬서 다행" }] },
  { id: "w_ai_agent", t: "AI 에이전트 시대", news: "\"1인 기업이 AI 직원 100명을 쓴다\"", years: [2026, 2050], ax: { biz: 1.3 }, hit: [{ req: { any: ["founder", "ai_native"] }, fx: { ax: { biz: 1.5 }, sal: 1.2 }, x: "AI 에이전트로 사업 효율 폭증" }] },
  { id: "w_k_beauty", t: "K-뷰티 열풍", news: "\"K-뷰티 수출 100억 달러 돌파\"", years: [2015, 2050], hit: [{ req: { f: ["plastic_surgeon"] }, fx: { sal: 1.3 }, x: "외국인 의료 관광객 급증" }, { req: { f: ["ecommerce"] }, fx: { m: 5e7 }, x: "K-뷰티 해외 판매 대박" }] },
  { id: "w_tourism", t: "관광 대국", news: "\"외국인 관광객 연 3000만 명 시대\"", years: [2025, 2070], hit: [{ req: { any: ["cafe_owner", "chef", "island"] }, fx: { m: 3e7 }, x: "관광객 특수로 매출 증가" }] },
  { id: "w_won_strong", t: "원화 강세", news: "\"원/달러 1000원 붕괴\"", years: [2030, 2080], ax: { stock: 0.92 }, hit: [{ req: { any: ["abroad_life", "emigrated"] }, fx: { mp: -0.04 }, x: "원화 환산 해외 자산 감소" }] },
];

export const EXTRA_SYNERGIES: Synergy[] = [
  { id: "s_dream_ceo_founder", req: { f: ["dream_ceo", "founder"] }, fx: { s: { grit: 5, happy: 4 } }, tagBonus: [{ tag: "biz", p: 0.08 }], x: "중학생 때 꿈꾼 CEO가 되었다" },
  { id: "s_dream_doctor", req: { f: ["dream_doctor", "med_school"] }, fx: { s: { happy: 6 } }, x: "꿈꾸던 의사의 길을 걷다" },
  { id: "s_dream_landlord", req: { f: ["dream_landlord", "building_owner"] }, fx: { s: { happy: 8 }, side: 1e7 }, x: "진로 시간에 비웃음 산 '건물주' 꿈을 이뤘다" },
  { id: "s_dream_creator", req: { f: ["dream_creator", "creator"] }, fx: { s: { charm: 4 }, side: 1e7 }, x: "꿈꾸던 크리에이터가 되었다" },
  { id: "s_own_path", req: { f: ["own_path"], min: { happy: 65 } }, fx: { s: { mental: 6 } }, x: "부모님 반대를 무릅쓰고 택한 길이 옳았다" },
  { id: "s_mba_global", req: { f: ["mba", "global_net"] }, fx: { sal: 1.15 }, x: "MBA 동문 네트워크로 글로벌 커리어" },
  { id: "s_pension_long", req: { f: ["pension_saver"], min: {} , money: 5e8 }, fx: { side: 6e6 }, x: "사회초년생 때 시작한 연금이 든든한 노후 소득으로" },
  { id: "s_frugal_rich", req: { f: ["frugal_life"], money: 1e9 }, fx: { s: { happy: 6 } }, x: "짠테크로 시작해 10억을 만들었다" },
  { id: "s_early_retire_happy", req: { f: ["early_retire"], min: { health: 50 } }, fx: { s: { happy: 8 } }, x: "건강할 때 은퇴해 인생 2막을 즐기다" },
  { id: "s_hero_rep", req: { f: ["hero"], job: true }, fx: { sal: 1.05, s: { rep: 5 } }, x: "의인으로 알려져 커리어에도 도움" },
  { id: "s_writer_kid", req: { f: ["writer_kid"], any: ["journalist", "writer", "webtoon"] }, fx: { s: { charm: 3 } }, x: "학교 신문 기자의 꿈이 이어졌다" },
  { id: "s_lefty_artist", req: { f: ["lefty"], any: ["art_kid", "art_univ", "webtoon"] }, fx: { s: { charm: 4 } }, x: "왼손잡이 예술가의 독특한 감각" },
];
