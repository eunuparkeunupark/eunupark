import type { WorldEvent } from "../engine/types";
import { EXTRA_WORLD } from "./extraPack";

/** 월드(거시) 이벤트 — 두 플레이어 모두에게 동시에 영향 */
const BASE_WORLD_EVENTS: WorldEvent[] = [
  // ── 실제 역사 기반 (출생연도 1994~2005 기준으로 겹침)
  { id: "w_imf", t: "IMF 외환위기", news: "\"국가 부도 위기… IMF 구제금융 신청\"", years: [1997, 1998], ax: { stock: 0.5, re: 0.75 }, sal: 0.85, cycle: "bust", hit: [{ req: { any: ["merchant_family", "family_biz"] }, fx: { mp: -0.2 }, x: "IMF로 집안 사업이 휘청였다" }] },
  { id: "w_dotcom", t: "닷컴 버블", news: "\"벤처 열풍, 코스닥 사상 최고치\"", years: [1999, 2001], ax: { stock: 1.3 }, cycle: "bubble" },
  { id: "w_card_crisis", t: "카드 대란", news: "\"신용불량자 400만 명 시대\"", years: [2003, 2004], sal: 0.97, hit: [{ req: { any: ["poor", "debt_family"] }, fx: { m: -5e6 }, x: "카드 대란으로 집안 빚이 늘었다" }] },
  { id: "w_2008", t: "글로벌 금융위기", news: "\"리먼 브라더스 파산… 코스피 반토막\"", years: [2008, 2009], ax: { stock: 0.55, re: 0.88, coin: 1 }, sal: 0.92, cycle: "bust" },
  { id: "w_smartphone", t: "스마트폰 혁명", news: "\"아이폰 국내 출시, 모바일 시대 개막\"", years: [2009, 2011], ax: { stock: 1.15 }, hit: [{ req: { any: ["it_family", "coder"] }, fx: { mp: 0.05 }, x: "모바일 붐으로 IT 업계가 호황" }] },
  { id: "w_bitcoin_2017", t: "1차 코인 광풍", news: "\"비트코인 2000만원 돌파, 김치 프리미엄 50%\"", years: [2017, 2018], ax: { coin: 2.5 }, cycle: "bubble", hit: [{ req: { any: ["kid_coin", "crypto_family"] }, fx: { m: 5e7 }, x: "어릴 때 산 코인이 폭등했다" }] },
  { id: "w_seoul_apt", t: "서울 집값 폭등", news: "\"서울 아파트 평균 10억 돌파\"", years: [2018, 2021], ax: { re: 1.6 }, cycle: "boom", hit: [{ req: { f: ["school_district"] }, fx: { m: 2e8 }, x: "부모님이 산 학군지 아파트가 폭등" }] },
  { id: "w_covid", t: "코로나 팬데믹", news: "\"WHO 팬데믹 선언, 전 세계 봉쇄\"", years: [2020, 2021], ax: { stock: 0.75, re: 1.05 }, sal: 0.95, hit: [{ req: { any: ["merchant_family", "family_biz"] }, fx: { mp: -0.1 }, x: "코로나로 가게 매출이 급감" }, { req: { f: ["chicken_shop"] }, fx: { m: 2e7 }, x: "배달 특수로 치킨집 매출 폭증" }] },
  { id: "w_donghak", t: "동학개미 운동", news: "\"개인 투자자 1000만 시대, 코스피 3000\"", years: [2020, 2021], ax: { stock: 1.5, coin: 2 }, cycle: "bubble" },
  { id: "w_rate_hike", t: "고금리 충격", news: "\"기준금리 3.5%… 영끌족 비명\"", years: [2022, 2023], ax: { re: 0.8, stock: 0.8, coin: 0.35 }, cycle: "bust", hit: [{ req: { f: ["youngkkeul"] }, fx: { m: -5e7 }, x: "금리 폭등으로 대출 이자가 두 배" }] },
  { id: "w_ai_boom", t: "생성형 AI 혁명", news: "\"AI가 모든 산업을 바꾼다, 엔비디아 시총 1위\"", years: [2023, 2026], ax: { stock: 1.5 }, hit: [{ req: { any: ["coder", "cs_major", "ai_native", "ee_major"] }, fx: { sal: 1.2 }, x: "AI 붐으로 몸값이 폭등" }, { req: { f: ["semicon"] }, fx: { m: 5e7 }, x: "반도체 성과급 대박" }] },
  { id: "w_jeonse_crisis", t: "전세 사기 대란", news: "\"빌라왕 사태, 피해자 수천 명\"", years: [2022, 2024], hit: [{ req: { f: ["jeonse"] }, fx: { m: -3e7 }, x: "전세 사기 여파로 보증금 일부를 잃었다" }] },
  { id: "w_btc_etf", t: "비트코인 ETF 승인", news: "\"美 SEC, 비트코인 현물 ETF 승인\"", years: [2024, 2025], ax: { coin: 1.8 }, cycle: "boom" },
  { id: "w_kospi5000", t: "코스피 5000", news: "\"밸류업 정책 효과, 코스피 사상 첫 5000\"", years: [2025, 2030], ax: { stock: 1.4 }, cycle: "boom" },
  // ── 근미래 / 가상 시나리오
  { id: "w_robot", t: "휴머노이드 로봇 상용화", news: "\"가정용 로봇 1대 1000만원 시대\"", years: [2028, 2040], ax: { stock: 1.25 }, sal: 0.95, hit: [{ req: { any: ["electrician", "plumber", "craftsman"] }, fx: { sal: 1.15 }, x: "로봇이 못 하는 숙련 기술직 몸값 상승" }] },
  { id: "w_ai_layoff", t: "AI 대량 실업", news: "\"화이트칼라 일자리 30% AI 대체\"", years: [2029, 2045], sal: 0.85, cycle: "bust", hit: [{ req: { f: ["ai_native"] }, fx: { sal: 1.3 }, x: "AI를 다루는 사람은 오히려 귀해졌다" }] },
  { id: "w_basic_income", t: "기본소득 도입", news: "\"전 국민 월 50만원 기본소득 시행\"", years: [2030, 2050], hit: [{ req: {}, fx: { side: 6e6 }, x: "기본소득으로 매달 50만원" }] },
  { id: "w_unification", t: "남북 경제협력", news: "\"남북 경제특구 지정, 개성·신의주 개발\"", years: [2030, 2060], ax: { re: 1.2, stock: 1.15 }, cycle: "boom", hit: [{ req: { f: ["farm"] }, fx: { m: 1e8 }, x: "접경 지역 땅값이 폭등했다" }] },
  { id: "w_pop_cliff", t: "인구 절벽", news: "\"출생아 15만 명대, 지방 소멸 가속\"", years: [2030, 2070], ax: { re: 0.85 }, hit: [{ req: { any: ["rural", "local"] }, fx: { ax: { re: 0.8 } }, x: "지방 부동산 가치가 폭락" }, { req: { f: ["gangnam_home"] }, fx: { ax: { re: 1.2 } }, x: "강남 쏠림 심화로 강남 집값은 상승" }] },
  { id: "w_pension_reform", t: "연금 개혁", news: "\"국민연금 수령 나이 68세로 상향\"", years: [2030, 2060], hit: [{ req: { min: {} }, fx: { side: -2e6 }, x: "연금 개혁으로 노후 소득 감소" }] },
  { id: "w_climate", t: "기후 재난", news: "\"역대급 폭염·태풍, 해안가 침수\"", years: [2030, 2080], ax: { re: 0.95 }, hit: [{ req: { f: ["island"] }, fx: { m: -3e7 }, x: "태풍으로 고향 집이 피해를 입었다" }] },
  { id: "w_green_energy", t: "에너지 전환 붐", news: "\"수소·원전 르네상스, 에너지주 급등\"", years: [2028, 2050], ax: { stock: 1.2 }, cycle: "boom" },
  { id: "w_space", t: "우주 산업 붐", news: "\"민간 우주여행 대중화, 우주주 열풍\"", years: [2035, 2060], ax: { stock: 1.3 }, cycle: "bubble" },
  { id: "w_coin_ban", t: "코인 규제 쇼크", news: "\"주요국 스테이블코인 외 전면 규제\"", years: [2027, 2060], ax: { coin: 0.3 }, cycle: "bust" },
  { id: "w_coin_mania", t: "코인 슈퍼사이클", news: "\"비트코인 10억 돌파, 디지털 금 등극\"", years: [2030, 2070], ax: { coin: 2.5 }, cycle: "bubble" },
  { id: "w_great_depression", t: "대공황급 침체", news: "\"글로벌 부채 위기, 세계 증시 -50%\"", years: [2035, 2075], ax: { stock: 0.5, re: 0.75, coin: 0.4, biz: 0.6 }, sal: 0.85, cycle: "bust" },
  { id: "w_recovery", t: "슈퍼 호황", news: "\"20년 만의 대호황, 실업률 역대 최저\"", years: [2035, 2080], ax: { stock: 1.5, re: 1.2, biz: 1.3 }, sal: 1.1, cycle: "boom" },
  { id: "w_life_extension", t: "수명 연장 신약", news: "\"노화 억제 신약 승인, 기대수명 100세\"", years: [2040, 2080], hit: [{ req: { money: 1e9 }, fx: { s: { health: 15 }, m: -5e7 }, x: "고가의 노화 억제 치료를 받았다" }, { req: { moneyMax: 1e9 }, fx: { s: { mental: -2 } }, x: "부자들만 오래 산다는 박탈감" }] },
  { id: "w_inflation", t: "초인플레이션", news: "\"물가 상승률 9%… 현금 가치 급락\"", years: [2025, 2080], ax: { re: 1.25, stock: 1.1, coin: 1.3 }, hit: [{ req: { f: ["fire_mode"] }, fx: { mp: -0.05 }, x: "현금 위주 파이어 계획이 흔들렸다" }] },
  { id: "w_tax_hike", t: "부유세 신설", news: "\"순자산 50억 이상 부유세 2% 부과\"", years: [2035, 2080], hit: [{ req: { money: 5e9 }, fx: { mp: -0.06 }, x: "부유세 납부" }] },
  { id: "w_gangnam_crash", t: "강남 집값 급락", news: "\"강남 아파트 고점 대비 -35%\"", years: [2030, 2080], ax: { re: 0.8 }, hit: [{ req: { any: ["gangnam_home", "building_owner"] }, fx: { ax: { re: 0.8 } }, x: "보유한 강남 부동산이 크게 떨어졌다" }] },
  { id: "w_semicon_war", t: "반도체 전쟁", news: "\"미중 반도체 패권 전쟁, K-반도체 수혜\"", years: [2024, 2045], ax: { stock: 1.2 }, hit: [{ req: { f: ["semicon"] }, fx: { sal: 1.2 }, x: "반도체 엔지니어 연봉 급등" }] },
  { id: "w_kwave", t: "K-콘텐츠 전성기", news: "\"K-드라마·K-팝 글로벌 매출 100조\"", years: [2020, 2050], hit: [{ req: { any: ["top_star", "actor_career", "webtoon", "creator", "idol_track"] }, fx: { sal: 1.4, m: 1e8 }, x: "K-콘텐츠 붐으로 몸값 폭등" }] },
  { id: "w_medical_reform", t: "의대 정원 확대", news: "\"의대 정원 2배, 의사 공급 과잉 우려\"", years: [2024, 2050], hit: [{ req: { f: ["med_school"] }, fx: { sal: 0.85 }, x: "의사 수 증가로 수입 감소" }] },
  { id: "w_pandemic2", t: "신종 팬데믹", news: "\"새 바이러스 확산, 국경 봉쇄\"", years: [2035, 2075], ax: { stock: 0.8 }, sal: 0.93, hit: [{ req: { f: ["insured"] }, fx: { m: 1e7 }, x: "보험 덕분에 치료비 부담이 없었다" }] },
  { id: "w_silver_economy", t: "실버 이코노미", news: "\"60세 이상 인구 40%, 시니어 산업 급성장\"", years: [2045, 2080], ax: { stock: 1.1, biz: 1.2 }, hit: [{ req: { f: ["care_worker"] }, fx: { sal: 1.3 }, x: "요양 인력 수요 폭발" }] },
  { id: "w_war_scare", t: "지정학 위기", news: "\"동아시아 긴장 고조, 원화 급락\"", years: [2025, 2080], ax: { stock: 0.8, coin: 1.2 }, hit: [{ req: { any: ["abroad_life", "emigrated", "us_citizen"] }, fx: { mp: 0.05 }, x: "해외 자산이 원화 약세로 상승" }] },
  { id: "w_metaverse", t: "메타버스 열풍", news: "\"가상 부동산 거래액 10조\"", years: [2026, 2045], ax: { coin: 1.5, stock: 1.05 }, cycle: "bubble", hit: [{ req: { any: ["gamer", "esports_kid", "coder"] }, fx: { m: 3e7 }, x: "게임 실력이 메타버스에서 돈이 되었다" }] },
];

export const WORLD_EVENTS: WorldEvent[] = [...BASE_WORLD_EVENTS, ...EXTRA_WORLD];
