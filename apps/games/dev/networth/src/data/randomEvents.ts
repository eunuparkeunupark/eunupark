import type { GameEvent } from "../engine/types";
import { EXTRA_RANDOM } from "./extraPack";
import { TAG_TWIST_EVENTS, TWIST_EVENTS } from "./twists";

/** 개인 돌발 이벤트 — 나이 범위 안에서 AI Director가 골라서 끼워넣음 */
const BASE_RANDOM_EVENTS: GameEvent[] = [
  // ── 어린 시절 (0~18)
  { id: "r_found_wallet", t: "길에서 주운 지갑", q: "길에서 두툼한 지갑을 주웠다.", age: [6, 80], c: [
    { l: "경찰서에 맡김", fx: { s: { rep: 3, mental: 2 } }, r: { p: 0.4, win: { m: 5e5, x: "주인이 사례금 50만원을 줬다!" }, lose: { x: "주인이 고맙다는 말만 했다." } }, log: "주운 지갑을 경찰서에 맡김" },
    { l: "현금만 슬쩍", fx: { m: 3e5 }, r: { p: 0.7, win: { s: { mental: -2 }, x: "마음이 찜찜하다." }, lose: { m: -1e6, s: { rep: -6 }, x: "CCTV에 찍혔다. 합의금까지." } }, log: "주운 지갑에서 현금을 챙김", tag: ["risky"] },
  ]},
  { id: "r_dog_bite", t: "개에게 물림", q: "동네 개에게 다리를 물렸다.", age: [3, 15], c: [
    { l: "견주에게 배상 요구", fx: { m: 2e6, s: { mental: -1 } }, x: "치료비와 위자료를 받았다.", log: "개에게 물려 배상받음" },
    { l: "그냥 넘어감", fx: { m: -3e5, s: { mental: 1 } }, x: "이웃끼리 좋게 넘어갔다.", log: "개에게 물렸지만 넘어감" },
  ]},
  { id: "r_school_fire", t: "학교 화재 대피", q: "학교에 불이 났다! 친구가 아직 안에 있다.", age: [8, 18], c: [
    { l: "구하러 간다", r: { p: 0.6, st: "hp", win: { s: { rep: 10, charm: 4 }, f: ["hero"], x: "친구를 구했다! 뉴스에 나왔다." }, lose: { m: -5e6, s: { health: -8 }, x: "연기를 마셔 입원했다." } }, log: "화재 속 친구를 구하러 감", tag: ["risky"] },
    { l: "소방관 부르기", fx: { s: { int: 1 } }, x: "침착하게 신고했다.", log: "화재 신고" },
  ]},
  { id: "r_kid_lotto", t: "뽑기 기계", q: "문방구 뽑기 기계에서 '1등' 캡슐이 나왔다!", age: [6, 13], c: [
    { l: "중고로 팔기", fx: { m: 3e5, s: { sense: 2 } }, x: "희귀 피규어를 30만원에 팔았다.", log: "뽑기 1등 피규어를 팔았음", tag: ["invest"] },
    { l: "소장", fx: { s: { happy: 4 } }, x: "보물 1호.", log: "뽑기 1등 피규어를 소장" },
  ]},
  { id: "r_genius_tv", t: "영재 발굴단", q: "TV 영재 프로그램 출연 제의가 왔다.", age: [5, 14], req: { min: { int: 60 } }, c: [
    { l: "출연", r: { p: 0.5, st: "int", win: { s: { rep: 6, charm: 2 }, f: ["tv_genius"], x: "방송 후 '천재 소년/소녀'로 유명해졌다." }, lose: { s: { mental: -4 }, x: "방송에서 실수. 악플이 달렸다." } }, log: "영재 프로그램 출연", tag: ["fame"] },
    { l: "거절", fx: { s: { mental: 2 } }, x: "조용히 크고 싶다.", log: "영재 프로그램 거절" },
  ]},
  { id: "r_moving_school", t: "전학", q: "부모님 사정으로 갑자기 전학을 가게 됐다.", age: [7, 17], c: [
    { l: "적극적으로 적응", fx: { s: { charm: 4, mental: 2 } }, x: "새 친구들이 금방 생겼다.", log: "전학 후 빠르게 적응" },
    { l: "혼자 지냄", fx: { s: { int: 2, happy: -3 } }, x: "책이 친구가 되었다.", log: "전학 후 외로운 시간" },
  ]},
  { id: "r_bullied", t: "학교 폭력", q: "일진들이 돈을 뜯으려 한다.", age: [10, 18], c: [
    { l: "맞선다", r: { p: 0.5, st: "hp", win: { s: { rep: 5, mental: 4 }, x: "다시는 건드리지 않았다." }, lose: { m: -2e6, s: { health: -5, mental: -3 }, x: "병원 신세를 졌다." } }, log: "학교 폭력에 맞섬", tag: ["risky"] },
    { l: "학폭위 신고", fx: { s: { mental: -1, rep: 1 } }, x: "가해자들이 징계를 받았다.", log: "학교 폭력을 신고" },
    { l: "돈을 준다", fx: { m: -5e5, s: { mental: -5 }, f: ["bullied"] }, x: "괴롭힘이 계속됐다.", log: "학폭에 시달림" },
  ]},
  { id: "r_talent_scout", t: "길거리 캐스팅", q: "명동에서 모델 에이전시 명함을 받았다.", age: [12, 25], req: { min: { charm: 60 } }, c: [
    { l: "모델 활동", r: { p: 0.45, st: "charm", win: { m: 3e7, s: { rep: 4, charm: 3 }, f: ["model"], x: "패션 화보 모델로 데뷔!" }, lose: { m: -2e6, x: "프로필 촬영비만 날렸다." } }, log: "모델 캐스팅에 응함", tag: ["fame", "risky"] },
    { l: "무시", fx: {}, x: "요즘 사기도 많다.", log: "모델 캐스팅 무시" },
  ]},
  { id: "r_inheritance_relative", t: "먼 친척의 유산", q: "얼굴도 모르는 먼 친척이 유산을 남겼다고 연락이 왔다.", age: [10, 80], w: 0.5, c: [
    { l: "받는다", r: { p: 0.5, st: "luck", win: { m: 3e8, x: "시골 땅과 예금 3억!" }, lose: { m: -5e7, x: "알고 보니 빚이 더 많았다." } }, log: "먼 친척의 유산", tag: ["risky"] },
    { l: "한정승인", fx: { m: 3e7 }, x: "빚을 넘지 않는 선에서 받았다.", log: "먼 친척 유산 한정승인", tag: ["safe"] },
  ]},
  // ── 청년기 (18~35)
  { id: "r_car_accident", t: "교통사고", q: "신호 대기 중 뒤에서 차가 들이받았다.", age: [18, 80], c: [
    { l: "합의금 협상", fx: { m: 5e6, s: { health: -3 } }, x: "합의금 500만원.", log: "교통사고 합의금을 받음" },
    { l: "입원 치료", fx: { m: 1.5e7, s: { health: 2, mental: -2 } }, x: "보험사에서 넉넉히 받았다.", log: "교통사고로 입원" },
  ]},
  { id: "r_crypto_airdrop", t: "에어드랍", q: "몇 년 전 받아둔 이상한 코인이 갑자기 거래소에 상장했다.", age: [18, 60], c: [
    { l: "바로 매도", fx: { m: 3e7 }, x: "3000만원이 생겼다!", log: "에어드랍 코인으로 3000만원", tag: ["coin"] },
    { l: "더 오를 거야", r: { p: 0.35, win: { m: 2e8, x: "100배 펌핑! 2억!" }, lose: { m: 3e6, x: "-90%. 300만원만 건졌다." } }, log: "에어드랍 코인을 보유", tag: ["coin", "risky"] },
  ]},
  { id: "r_jeonse_scam", t: "깡통 전세", q: "집주인이 연락 두절이다. 보증금이 위험하다.", age: [22, 45], req: { f: ["jeonse"] }, c: [
    { l: "경매 낙찰", fx: { m: -5e7, inv: { re: 0.2 }, f: ["own_home"] }, x: "울며 겨자 먹기로 그 집을 낙찰받았다.", log: "깡통 전세 집을 직접 낙찰" },
    { l: "보증보험 청구", r: { p: 0.7, win: { x: "보증보험으로 보증금을 돌려받았다." }, lose: { m: -1.5e8, s: { mental: -8 }, x: "보증보험이 없었다… 1.5억 손실." } }, log: "전세 보증보험 청구", tag: ["safe"] },
  ]},
  { id: "r_viral", t: "바이럴", q: "무심코 올린 영상이 1000만 뷰를 찍었다!", age: [12, 70], c: [
    { l: "광고 수익화", r: { p: 0.5, st: "charm", win: { m: 5e7, s: { rep: 5 }, f: ["creator"], x: "광고 협찬 5000만원!" }, lose: { m: 5e6, x: "반짝 인기였다." } }, log: "영상이 바이럴됨", tag: ["fame"] },
    { l: "계정 삭제", fx: { s: { mental: 2 } }, x: "유명세는 싫다.", log: "바이럴 후 계정 삭제" },
  ]},
  { id: "r_friend_loan", t: "친구의 부탁", q: "오랜 친구가 2000만원만 빌려달라고 한다.", age: [20, 70], c: [
    { l: "빌려준다", r: { p: 0.45, win: { s: { charm: 3 }, x: "1년 뒤 이자까지 갚았다. 진짜 친구." }, lose: { m: -2e7, s: { mental: -4 }, x: "연락이 끊겼다." } }, log: "친구에게 2000만원 빌려줌", tag: ["risky"] },
    { l: "거절", fx: { s: { charm: -2 } }, x: "우정에 금이 갔다.", log: "친구의 돈 부탁을 거절", tag: ["safe"] },
    { l: "그냥 준다 (500)", fx: { m: -5e6, s: { charm: 4, mental: 2 } }, x: "갚지 않아도 된다고 했다.", log: "친구에게 500만원을 그냥 줌" },
  ]},
  { id: "r_lotto", t: "로또", q: "꿈에 돌아가신 할머니가 숫자를 알려주셨다.", age: [19, 80], repeat: true, w: 0.7, c: [
    { l: "그 숫자로 구매", r: { p: 0.04, st: "luck", win: { m: 2.5e9, f: ["lotto_winner"], x: "1등 당첨!!! 25억!" }, lose: { m: -5e3, x: "숫자 하나 차이로 꽝." } }, log: "꿈에서 본 숫자로 로또", tag: ["risky"] },
    { l: "미신이야", fx: {}, x: "그냥 잤다.", log: "꿈 로또를 무시" },
  ]},
  { id: "r_side_hustle", t: "취미가 돈이 되다", q: "취미로 만든 굿즈가 SNS에서 인기다.", age: [16, 60], c: [
    { l: "사업화", fx: { inv: { biz: 0.1 } }, r: { p: 0.4, st: "sense", win: { side: 2e7, ax: { biz: 3 }, x: "월 매출 1000만원!" }, lose: { ax: { biz: 0.3 }, x: "재고만 남았다." } }, log: "취미를 사업화", tag: ["biz"] },
    { l: "취미로만", fx: { s: { happy: 3 } }, x: "좋아하는 건 좋아하는 대로.", log: "취미는 취미로" },
  ]},
  { id: "r_layoff_shock", t: "회사 부도", q: "다니던 회사가 갑자기 부도가 났다!", age: [22, 60], req: { job: true }, w: 0.8, c: [
    { l: "실업급여 + 재취업", fx: { job: null, m: 1e7, s: { mental: -4 } }, x: "실업급여를 받으며 구직.", log: "회사 부도로 실직" },
    { l: "동료들과 창업", fx: { job: "startup_ceo", inv: { biz: 0.3 } }, r: { p: 0.35, win: { ax: { biz: 3 }, x: "위기가 기회로!" }, lose: { ax: { biz: 0.2 }, x: "역시 쉽지 않다." } }, log: "회사 부도 후 동료들과 창업", tag: ["biz", "risky"] },
  ]},
  { id: "r_bonus", t: "성과급 대박", q: "회사 실적이 역대급이다! 성과급이 나왔다.", age: [24, 60], req: { job: true }, c: [
    { l: "자사주 매입", fx: { m: 3e7, inv: { stock: 0.2 } }, x: "회사를 믿는다.", log: "성과급으로 자사주 매입", tag: ["invest"] },
    { l: "대출 상환", fx: { m: 3e7, repay: 0.3 }, x: "빚부터 줄였다.", log: "성과급으로 대출 상환", tag: ["safe"] },
    { l: "플렉스", fx: { m: 1e7, s: { happy: 5 } }, x: "가족 해외여행.", log: "성과급으로 플렉스", tag: ["luxury"] },
  ]},
  { id: "r_lawsuit", t: "소송", q: "억울한 손해배상 소송에 휘말렸다.", age: [25, 80], w: 0.7, c: [
    { l: "변호사 선임", fx: { m: -1.5e7 }, r: { p: 0.7, st: "int", win: { s: { mental: 2 }, x: "승소!" }, lose: { m: -5e7, s: { mental: -4 }, x: "패소. 배상금까지." } }, log: "손해배상 소송", tag: ["safe"] },
    { l: "합의", fx: { m: -2e7, s: { mental: 1 } }, x: "시간이 아까워 합의했다.", log: "소송을 합의로 마무리" },
  ]},
  { id: "r_stock_tip", t: "찌라시", q: "지인이 '내일 상한가 갈 종목'을 알려줬다.", age: [20, 75], c: [
    { l: "풀매수", fx: { inv: { stock: 0.3 } }, r: { p: 0.3, win: { ax: { stock: 1.5 }, x: "진짜 상한가!" }, lose: { ax: { stock: 0.7 }, s: { mental: -3 }, x: "작전주였다. 하한가." } }, log: "찌라시 종목에 풀매수", tag: ["invest", "risky"] },
    { l: "무시", fx: { s: { sense: 2 } }, x: "공짜 정보는 없다.", log: "찌라시를 무시", tag: ["safe"] },
  ]},
  { id: "r_wedding_guest", t: "결혼식 시즌", q: "이번 달 결혼식만 7개다.", age: [26, 40], c: [
    { l: "다 간다", fx: { m: -1.5e6, s: { charm: 3 } }, x: "인맥 관리 완료.", log: "결혼식 7개 참석" },
    { l: "계좌로만", fx: { m: -7e5 }, x: "축의금만 보냈다.", log: "축의금만 송금", tag: ["frugal"] },
  ]},
  { id: "r_burnout_trip", t: "충동 퇴사 여행", q: "모든 게 지겹다. 떠나고 싶다.", age: [25, 50], c: [
    { l: "한 달 유럽 여행", fx: { m: -1e7, s: { happy: 8, mental: 5 } }, x: "산토리니의 노을.", log: "충동적으로 한 달 여행", tag: ["happy", "luxury"] },
    { l: "참는다", fx: { s: { mental: -3, grit: 2 } }, x: "다음 연휴를 기다린다.", log: "떠나고 싶은 마음을 참음" },
  ]},
  { id: "r_neighbor_noise", t: "층간 소음", q: "윗집 층간 소음이 심각하다.", age: [20, 80], c: [
    { l: "이사", fx: { m: -1e7, s: { happy: 3 } }, x: "결국 이사했다.", log: "층간 소음으로 이사" },
    { l: "대화로 해결", r: { p: 0.6, st: "charm", win: { s: { charm: 2, happy: 2 }, x: "윗집과 친해졌다." }, lose: { s: { mental: -4 }, x: "더 심해졌다." } }, log: "층간 소음 대화 시도" },
  ]},
  { id: "r_job_offer_abroad", t: "해외 스카우트", q: "해외 기업에서 스카우트 제의가 왔다.", age: [26, 50], req: { job: true, min: { int: 60 } }, c: [
    { l: "수락", fx: { sal: 1.6, f: ["abroad_life"], s: { happy: -2 } }, x: "두바이 연봉 2배, 세금 0%.", log: "해외 기업으로 스카우트", tag: ["global"] },
    { l: "거절", fx: { s: { happy: 2 } }, x: "가족 곁이 좋다.", log: "해외 스카우트 거절" },
  ]},
  { id: "r_patent", t: "특허", q: "업무 중 낸 아이디어가 특허가 됐다.", age: [25, 60], req: { any: ["coder", "cs_major", "ee_major", "phd", "univ_kaist"] }, c: [
    { l: "라이선스 판매", fx: { m: 1e8, s: { rep: 4 } }, x: "특허료 1억.", log: "특허 라이선스 판매", tag: ["tech"] },
    { l: "직접 사업화", fx: { inv: { biz: 0.3 } }, r: { p: 0.35, st: "sense", win: { ax: { biz: 5 }, x: "특허 기반 회사가 급성장!" }, lose: { ax: { biz: 0.3 }, x: "사업화는 다른 문제였다." } }, log: "특허를 직접 사업화", tag: ["biz", "tech", "risky"] },
  ]},
  { id: "r_twins", t: "쌍둥이!", q: "검진 결과, 쌍둥이라고 한다!", age: [28, 42], req: { married: true }, c: [
    { l: "기쁘게 맞이", fx: { kids: 2, s: { happy: 8, health: -3 } }, x: "두 배의 기쁨, 두 배의 육아.", log: "쌍둥이가 태어남", tag: ["family"] },
  ]},
  { id: "r_pet_sick", t: "반려동물 수술", q: "반려견이 큰 수술이 필요하다. 수술비 800만원.", age: [10, 80], req: { f: ["pet"] }, c: [
    { l: "수술한다", fx: { m: -8e6, s: { happy: 4 } }, x: "콩이가 다시 꼬리를 흔든다.", log: "반려견 수술" },
    { l: "포기", fx: { s: { happy: -8, mental: -4 } }, x: "평생의 후회.", log: "반려견 수술 포기" },
  ]},
  // ── 중장년 (35~)
  { id: "r_redevelop", t: "재개발 발표", q: "우리 동네가 재개발 구역으로 지정됐다!", age: [30, 80], req: { any: ["own_home", "multi_home", "building_owner", "farm"] }, c: [
    { l: "조합원으로 버티기", r: { p: 0.6, st: "luck", win: { ax: { re: 1.8 }, x: "새 아파트 입주권! 2배." }, lose: { ax: { re: 1.05 }, x: "사업이 10년째 지연 중." } }, log: "재개발 조합원", tag: ["re"] },
    { l: "프리미엄 받고 매도", fx: { ax: { re: 1.3 }, sell: { re: 0.5 } }, x: "프리미엄을 챙겨 팔았다.", log: "재개발 프리미엄 매도", tag: ["safe"] },
  ]},
  { id: "r_tax_audit", t: "세무조사", q: "국세청에서 세무조사 통지가 왔다.", age: [30, 80], req: { money: 1e9 }, c: [
    { l: "성실 대응", fx: { mp: -0.03, s: { rep: 2 } }, x: "추징금을 냈다.", log: "세무조사 성실 대응", tag: ["safe"] },
    { l: "버틴다", r: { p: 0.5, win: { x: "문제 없음 판정." }, lose: { mp: -0.12, s: { rep: -6 }, x: "가산세 폭탄." } }, log: "세무조사를 버팀", tag: ["risky"] },
  ]},
  { id: "r_old_friend_ceo", t: "동창의 성공", q: "동창이 대기업 회장이 되어 동업을 제안한다.", age: [35, 65], w: 0.6, c: [
    { l: "합류", fx: { inv: { biz: 0.3 } }, r: { p: 0.5, st: "charm", win: { ax: { biz: 3 }, sal: 1.3, x: "동창과 손잡고 대박!" }, lose: { ax: { biz: 0.4 }, s: { charm: -2 }, x: "동업은 역시 어렵다." } }, log: "동창의 동업 제안 수락", tag: ["biz", "risky"] },
    { l: "거절", fx: {}, x: "친구는 친구로.", log: "동창의 동업 제안 거절" },
  ]},
  { id: "r_kid_trouble", t: "자녀 사고", q: "자녀가 큰 사고를 쳤다. 합의금이 필요하다.", age: [40, 65], req: { kids: true }, c: [
    { l: "합의금 지급", fx: { m: -5e7, s: { mental: -3 } }, x: "자식 일이니까.", log: "자녀 사고 합의금 지급", tag: ["family"] },
    { l: "책임지게 한다", fx: { s: { mental: -2, rep: 2 } }, x: "스스로 감당하게 했다.", log: "자녀에게 책임을 지게 함" },
  ]},
  { id: "r_kid_success", t: "자녀의 성공", q: "자녀가 크게 성공했다!", age: [50, 80], req: { kids: true }, w: 0.7, c: [
    { l: "용돈을 받는다", fx: { side: 2.4e7, s: { happy: 8 } }, x: "매달 200만원 효도 용돈.", log: "성공한 자녀에게 효도받음", tag: ["family"] },
    { l: "괜찮다고 사양", fx: { s: { happy: 6, rep: 3 } }, x: "자랑스러운 것만으로 충분.", log: "자녀의 성공을 축하" },
  ]},
  { id: "r_health_scare", t: "응급실", q: "갑자기 쓰러져 응급실에 실려 갔다.", age: [40, 80], c: [
    { l: "생활 습관 개선", fx: { m: -1e7, s: { health: 8 } }, x: "술·담배를 끊었다.", log: "응급실 후 생활 습관 개선", tag: ["health"] },
    { l: "그대로 산다", fx: { m: -1e7 }, r: { p: 0.5, win: { x: "다행히 별 일 없었다." }, lose: { m: -5e7, s: { health: -12 }, x: "재발해서 대수술." } }, log: "응급실 후에도 그대로 삶", tag: ["risky"] },
  ]},
  { id: "r_old_stock", t: "잊었던 주식", q: "20년 전 샀다가 잊었던 주식 계좌를 발견했다!", age: [40, 80], req: { any: ["kid_stock", "stock_early", "stock_holder"] }, c: [
    { l: "확인해본다", r: { p: 0.6, win: { m: 1.5e8, x: "삼성전자가 10배가 되어 있었다!" }, lose: { m: 3e6, x: "상장폐지된 종목이었다. 300만원만." } }, log: "잊었던 주식 계좌 발견", tag: ["invest"] },
  ]},
  { id: "r_neighbor_rich", t: "이웃의 정보", q: "이웃이 땅 투자 정보를 귀띔해준다.", age: [35, 75], c: [
    { l: "투자", fx: { inv: { re: 0.3 } }, r: { p: 0.4, st: "luck", win: { ax: { re: 1.5 }, x: "GTX역 확정! 땅값 폭등." }, lose: { ax: { re: 0.8 }, x: "기획 부동산 사기였다." } }, log: "이웃 정보로 땅 투자", tag: ["re", "risky"] },
    { l: "패스", fx: {}, x: "남의 말 듣고 투자하지 않는다.", log: "땅 투자 정보를 무시", tag: ["safe"] },
  ]},
  { id: "r_quiz_show", t: "퀴즈쇼", q: "TV 퀴즈 프로그램에 출연하게 됐다!", age: [15, 75], req: { min: { int: 55 } }, c: [
    { l: "끝까지 도전", r: { p: 0.35, st: "int", win: { m: 5e7, s: { rep: 5 }, x: "최종 우승! 상금 5000만원." }, lose: { m: 1e6, x: "3단계 탈락. 참가비만." } }, log: "퀴즈쇼 출연", tag: ["risky"] },
    { l: "중간에 멈춤", fx: { m: 1e7 }, x: "1000만원 챙기고 하차.", log: "퀴즈쇼 중간 하차", tag: ["safe"] },
  ]},
  { id: "r_volunteer_award", t: "선행 표창", q: "꾸준한 봉사로 대통령 표창 후보에 올랐다.", age: [20, 80], req: { any: ["kind_heart", "hero", "philanthropist"] }, c: [
    { l: "수상", fx: { s: { rep: 10, happy: 5 } }, x: "청와대 표창.", log: "선행으로 표창 수상" },
  ]},
  { id: "r_hack", t: "해킹", q: "계좌가 해킹당했다!", age: [18, 80], w: 0.5, c: [
    { l: "즉시 신고", r: { p: 0.7, win: { m: -1e6, x: "빠른 신고로 대부분 회수." }, lose: { m: -2e7, s: { mental: -4 }, x: "2000만원 피해." } }, log: "계좌 해킹 피해", tag: ["safe"] },
  ]},
  { id: "r_crypto_crash", t: "거래소 파산", q: "이용하던 코인 거래소가 파산 위기다!", age: [18, 80], req: { f: ["crypto_holder"] }, c: [
    { l: "즉시 출금", r: { p: 0.55, win: { x: "간신히 빼냈다." }, lose: { ax: { coin: 0.2 }, s: { mental: -5 }, x: "출금 정지. 80% 손실." } }, log: "코인 거래소 파산 위기", tag: ["coin"] },
    { l: "믿고 기다림", r: { p: 0.3, win: { ax: { coin: 1.2 }, x: "구제 금융으로 회복!" }, lose: { ax: { coin: 0.1 }, s: { mental: -6 }, x: "거래소 파산. 휴지 조각." } }, log: "코인 거래소를 믿고 기다림", tag: ["coin", "risky"] },
  ]},
  { id: "r_dream_house", t: "급매물", q: "꿈꾸던 동네에 급매물이 나왔다. 시세보다 30% 싸다.", age: [28, 70], req: { money: 2e8 }, c: [
    { l: "잡는다", fx: { loan: 3e8, inv: { re: 0.7 }, f: ["own_home"] }, r: { p: 0.75, win: { ax: { re: 1.25 }, x: "진짜 급매였다! 바로 시세 회복." }, lose: { ax: { re: 0.85 }, x: "하자 매물이었다." } }, log: "급매물 아파트를 잡음", tag: ["re"] },
    { l: "패스", fx: {}, x: "싼 데는 이유가 있겠지.", log: "급매물을 패스", tag: ["safe"] },
  ]},
  { id: "r_ai_replace", t: "AI가 내 일을", q: "AI 도입으로 내 업무가 사라질 위기다.", age: [25, 60], req: { job: true }, c: [
    { l: "AI 활용 전문가로", r: { p: 0.55, st: "int", win: { sal: 1.3, f: ["ai_native"], x: "AI를 다루는 사람이 되었다. 연봉 상승." }, lose: { sal: 0.8, x: "적응이 쉽지 않다." } }, log: "AI 시대에 적응 시도", tag: ["tech"] },
    { l: "현장직 전환", fx: { job: "electrician", s: { hp: 2 } }, x: "AI가 못 하는 일을 찾아서.", log: "AI를 피해 현장직으로 전환" },
    { l: "버틴다", fx: { sal: 0.85, s: { mental: -3 } }, x: "역할이 줄었다.", log: "AI 도입 속 버팀" },
  ]},
  { id: "r_gift_stranger", t: "은인", q: "예전에 도와준 할머니가 돌아가시며 유산 일부를 남겼다.", age: [20, 80], req: { any: ["kind_heart", "hero"] }, c: [
    { l: "감사히 받음", fx: { m: 1e8, s: { happy: 5 } }, x: "선행이 돌아왔다.", log: "은인에게 유산을 받음" },
    { l: "기부", fx: { s: { rep: 8, happy: 6 } }, x: "할머니 이름으로 기부했다.", log: "받은 유산을 기부" },
  ]},
  { id: "r_casino", t: "카지노", q: "출장 중 마카오 카지노에 들렀다.", age: [21, 80], c: [
    { l: "1000만원 베팅", r: { p: 0.42, st: "luck", win: { m: 2e7, s: { happy: 4 }, x: "블랙잭 연승! +2000만." }, lose: { m: -1e7, s: { mental: -2 }, x: "1시간 만에 다 잃었다." } }, log: "카지노에서 1000만원 베팅", tag: ["risky"] },
    { l: "구경만", fx: { s: { happy: 1 } }, x: "공짜 음료만 마셨다.", log: "카지노 구경만", tag: ["safe"] },
  ]},
  { id: "r_elder_job", t: "시니어 일자리", q: "은퇴 후 시니어 일자리 제안이 왔다.", age: [62, 80], c: [
    { l: "경비·관리직", fx: { side: 1.8e7, s: { health: 1 } }, x: "소소하지만 꾸준한 수입.", log: "시니어 일자리 시작" },
    { l: "자원봉사", fx: { s: { happy: 5, rep: 3 } }, x: "보람 있는 노년.", log: "노년 자원봉사" },
  ]},
  { id: "r_dementia_fear", t: "건망증", q: "자꾸 깜빡깜빡한다.", age: [65, 85], c: [
    { l: "치매 예방 프로그램", fx: { m: -5e6, s: { int: 3, health: 3 } }, x: "두뇌 운동과 사회 활동.", log: "치매 예방 프로그램 참여", tag: ["health"] },
    { l: "신탁 설정", fx: { s: { mental: 3 } }, x: "재산 관리를 신탁에 맡겼다.", log: "치매 대비 신탁 설정", tag: ["safe"] },
  ]},
  { id: "r_crowdfunding", t: "크라우드펀딩", q: "아이디어 상품으로 크라우드펀딩을 해볼까?", age: [18, 60], c: [
    { l: "도전", fx: { m: -5e6 }, r: { p: 0.35, st: "charm", win: { m: 1e8, f: ["founder"], x: "펀딩 1억 달성!" }, lose: { s: { mental: -1 }, x: "목표 미달." } }, log: "크라우드펀딩 도전", tag: ["biz", "risky"] },
    { l: "그만둔다", fx: {}, x: "아이디어는 메모장에.", log: "크라우드펀딩 포기" },
  ]},
  { id: "r_gold_rush", t: "금값 폭등", q: "할머니가 물려주신 금반지가 생각났다.", age: [20, 80], c: [
    { l: "판다", fx: { m: 8e6 }, x: "금값이 3배가 되어 있었다.", log: "물려받은 금을 팜" },
    { l: "간직", fx: { s: { mental: 2 } }, x: "추억은 팔지 않는다.", log: "할머니 금반지를 간직" },
  ]},
  { id: "r_robbery", t: "빈집털이", q: "여행 간 사이 집에 도둑이 들었다.", age: [25, 80], c: [
    { l: "보험 처리", req: { f: ["insured"] }, fx: { m: -1e6 }, x: "보험으로 대부분 보상.", log: "도난 피해를 보험 처리" },
    { l: "피해 감수", fx: { m: -1.5e7, s: { mental: -3 } }, x: "명품 시계와 현금을 잃었다.", log: "빈집털이 피해" },
  ]},
  { id: "r_startup_angel", t: "엔젤 투자", q: "후배가 창업한 회사에 엔젤 투자를 부탁한다.", age: [30, 70], req: { money: 2e8 }, c: [
    { l: "5000만원 투자", fx: { m: -5e7 }, r: { p: 0.2, st: "sense", win: { m: 1.5e9, s: { rep: 4 }, x: "유니콘이 됐다! 30배." }, lose: { x: "회사가 문을 닫았다." } }, log: "후배 스타트업에 엔젤 투자", tag: ["invest", "risky"] },
    { l: "응원만", fx: {}, x: "마음으로 응원한다.", log: "엔젤 투자를 거절" },
  ]},
  { id: "r_fame_scandal", t: "구설수", q: "SNS에서 과거 발언이 논란이 됐다.", age: [16, 70], req: { any: ["creator", "top_star", "youtuber_kid", "model", "actor_career"] }, c: [
    { l: "사과문", fx: { s: { rep: -3, mental: -2 } }, x: "진심 어린 사과로 수습.", log: "논란 후 사과" },
    { l: "정면 반박", r: { p: 0.4, st: "charm", win: { s: { rep: 4 }, x: "오해가 풀렸다. 오히려 팬이 늘었다." }, lose: { sal: 0.5, s: { rep: -10 }, x: "광고 계약이 모두 끊겼다." } }, log: "논란에 정면 반박", tag: ["risky"] },
  ]},
  { id: "r_promotion_luck", t: "뜻밖의 승진", q: "상사가 갑자기 퇴사하면서 그 자리가 비었다.", age: [28, 55], req: { job: true }, c: [
    { l: "자원한다", r: { p: 0.6, st: "rep", win: { sal: 1.25, s: { rep: 4 }, x: "초고속 승진!" }, lose: { s: { mental: -2 }, x: "외부 인사가 왔다." } }, log: "공석에 자원", tag: ["risky"] },
    { l: "가만히", fx: {}, x: "때가 아니다.", log: "승진 기회를 지켜봄" },
  ]},
  { id: "r_medical_tour", t: "건강한 몸", q: "마라톤 대회에 나가볼까?", age: [20, 70], c: [
    { l: "풀코스 도전", r: { p: 0.5, st: "hp", win: { s: { health: 6, mental: 4, grit: 3 }, x: "완주! 인생 최고의 성취감." }, lose: { m: -2e6, s: { health: -3 }, x: "30km에서 부상." } }, log: "마라톤 풀코스 도전", tag: ["health"] },
    { l: "10km만", fx: { s: { health: 3, happy: 2 } }, x: "가볍게 완주.", log: "10km 마라톤 완주", tag: ["health"] },
  ]},
];

export const RANDOM_EVENTS: GameEvent[] = [...BASE_RANDOM_EVENTS, ...EXTRA_RANDOM, ...TWIST_EVENTS, ...TAG_TWIST_EVENTS];
