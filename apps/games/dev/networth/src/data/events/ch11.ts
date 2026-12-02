import type { GameEvent } from "../../engine/types";

// 챕터 11 · 독립 (29살) — 집, 투자, 이직
export const CH11: GameEvent[] = [
  { id: "c11_house", t: "내 집 마련", q: "독립할 집을 구해야 한다.", w: 5, c: [
    { l: "영끌 아파트 매수", d: "대출 6억", fx: { loan: 6e8, inv: { re: 1 }, f: ["own_home", "youngkkeul"] }, x: "영혼까지 끌어모아 서울 아파트. 대출 이자 월 250.", log: "영끌로 아파트 매수", tag: ["re", "risky"] },
    { l: "청약 도전", d: "", req: { f: ["sub_account"] }, r: { p: 0.35, st: "luck", win: { m: 3e8, inv: { re: 0.8 }, f: ["own_home", "sub_win"], x: "청약 당첨!! 시세차익 3억 로또." }, lose: { s: { mental: -2 }, f: ["jeonse"], x: "또 떨어졌다. 전세로." } }, log: "아파트 청약 도전", tag: ["re"] },
    { l: "전세", d: "대출 2억", fx: { loan: 2e8, f: ["jeonse"] }, r: { p: 0.88, win: { x: "무난한 전세 생활." }, lose: { m: -2e8, s: { mental: -6 }, f: ["jeonse_scam"], x: "전세 사기를 당했다… 보증금 2억 증발." } }, log: "전세로 독립", tag: ["safe"] },
    { l: "월세 + 투자", d: "", fx: { inv: { stock: 0.5 }, f: ["monthly_rent", "stock_holder"], life: 1.1 }, x: "집 대신 주식을 샀다.", log: "월세 살며 주식 투자", tag: ["invest"] },
    { l: "부모님 집", d: "캥거루", fx: { m: 3e7, life: 0.7, s: { happy: -2 } }, x: "월세 0원. 대신 잔소리.", log: "부모님 집에 계속 삶", tag: ["frugal"] },
  ]},
  { id: "c11_career_jump", t: "이직 제안", q: "헤드헌터에게 연락이 왔다.", w: 2, req: { job: true }, c: [
    { l: "연봉 30% 점프", d: "", fx: { sal: 1.3, s: { mental: -1 } }, x: "새 회사, 새 직급.", log: "연봉 30% 올려 이직", tag: ["risky"] },
    { l: "스타트업 C레벨", d: "", fx: { sal: 0.8, inv: { biz: 0.1 }, f: ["stock_option"] }, r: { p: 0.3, st: "sense", win: { ax: { biz: 8 }, m: 5e8, x: "회사가 상장했다! 스톡옵션 대박." }, lose: { x: "회사가 정체 중." } }, log: "스타트업 임원으로 이직", tag: ["biz", "risky"] },
    { l: "남는다", d: "", fx: { s: { rep: 3 }, sal: 1.05 }, x: "의리로 남았다. 팀장 승진.", log: "회사에 남아 승진", tag: ["safe"] },
  ]},
  { id: "c11_invest", t: "재테크 공부", q: "월급만으론 부족하다. 무엇에 투자할까?", w: 3, c: [
    { l: "미국 지수 ETF", d: "", fx: { inv: { stock: 0.6 }, s: { sense: 2 }, f: ["stock_holder"] }, x: "S&P500과 나스닥. 장기 보유.", log: "미국 ETF 장기 투자", tag: ["invest", "safe"] },
    { l: "개별 성장주", d: "", fx: { inv: { stock: 0.6 } }, r: { p: 0.45, st: "sense", win: { ax: { stock: 2 }, x: "AI 반도체 주식 5배!" }, lose: { ax: { stock: 0.5 }, x: "물렸다. -50%." } }, log: "개별 성장주 투자", tag: ["invest", "risky"] },
    { l: "코인 몰빵", d: "", fx: { inv: { coin: 0.8 }, f: ["crypto_holder"] }, x: "이번 사이클은 다르다!", log: "코인에 몰빵", tag: ["coin", "risky"] },
    { l: "예금·금", d: "", fx: { m: 5e6, s: { mental: 2 } }, x: "잃지 않는 것이 이기는 것.", log: "예금과 금에 분산", tag: ["safe"] },
  ]},
  { id: "c11_side_job", t: "N잡러", q: "퇴근 후 부업을 할까?", c: [
    { l: "스마트스토어", d: "", r: { p: 0.4, st: "sense", win: { side: 2.4e7, s: { sense: 3 }, x: "월 200 부수입 달성!" }, lose: { m: -5e6, x: "재고만 쌓였다." } }, log: "스마트스토어 부업", tag: ["biz"] },
    { l: "전자책·강의", d: "", r: { p: 0.35, st: "int", win: { side: 1.5e7, s: { rep: 3 }, x: "강의가 팔리기 시작했다." }, lose: { s: { mental: -1 }, x: "3권 팔렸다." } }, log: "전자책과 온라인 강의", tag: ["edu"] },
    { l: "쉼이 필요해", d: "", fx: { s: { health: 3, happy: 3 } }, x: "퇴근 후엔 헬스와 넷플릭스.", log: "부업 대신 휴식", tag: ["happy"] },
  ]},
  { id: "c11_fire", t: "파이어족", q: "극단적으로 아껴서 40대 은퇴를 해볼까?", c: [
    { l: "파이어 선언", d: "", fx: { life: 0.6, s: { happy: -3, grit: 4 }, f: ["fire_mode"] }, x: "도시락, 중고, 무지출 챌린지.", log: "파이어족 선언", tag: ["frugal"] },
    { l: "욜로", d: "", fx: { life: 1.4, s: { happy: 6 }, f: ["yolo"] }, x: "인생은 한 번뿐! 오마카세와 해외여행.", log: "욜로 라이프", tag: ["luxury", "happy"] },
    { l: "적당히", d: "", fx: { s: { mental: 2 } }, x: "저축 50%, 소비 50%.", log: "적당한 소비 습관", tag: ["safe"] },
  ]},
  { id: "c11_car", t: "첫 차", q: "차를 살까?", c: [
    { l: "수입차 리스", d: "", fx: { m: -3e7, life: 1.15, s: { charm: 3, happy: 3 } }, x: "외제차 키를 테이블에.", log: "수입차를 리스", tag: ["luxury"] },
    { l: "중고 경차", d: "", fx: { m: -8e6, s: { mental: 1 } }, x: "잘 굴러가면 그만.", log: "중고 경차 구매", tag: ["frugal"] },
    { l: "대중교통", d: "", fx: { m: 2e6 }, x: "지하철이 제일 빠르다.", log: "차 없이 생활", tag: ["frugal"] },
  ]},
  { id: "c11_burnout", t: "번아웃", q: "야근이 계속된다. 몸과 마음이 무너진다.", w: 1.2, req: { job: true }, c: [
    { l: "퇴사하고 휴식", d: "", fx: { job: null, s: { health: 6, mental: 6, happy: 5 } }, x: "6개월 쉬었다. 다시 숨을 쉰다.", log: "번아웃으로 퇴사", tag: ["happy"] },
    { l: "버틴다", d: "", fx: { sal: 1.1, s: { health: -6, mental: -5 }, f: ["burnout"] }, x: "승진은 했지만 위장병이 생겼다.", log: "번아웃을 참고 버팀" },
    { l: "휴직 후 대학원", d: "", fx: { m: -3e7, s: { int: 4, mental: 3 }, f: ["masters"] }, x: "MBA로 재충전.", log: "휴직하고 MBA", tag: ["edu"] },
  ]},
  { id: "c11_parents_house", t: "부모님 도움", q: "부모님이 결혼 자금을 미리 주겠다고 하신다.", req: { any: ["rich", "gangnam", "landlord_family"] }, c: [
    { l: "증여받아 집 사기", d: "", fx: { m: 5e8, inv: { re: 0.8 }, f: ["own_home"] }, x: "부모님 찬스로 서울 아파트.", log: "부모님 도움으로 집 마련", tag: ["re"] },
    { l: "내 힘으로", d: "", fx: { s: { grit: 5, rep: 3 } }, x: "스스로 일어서겠다.", log: "부모님 도움을 거절", tag: ["frugal"] },
  ]},
  { id: "c11_landlord", t: "갭투자", q: "부동산 카페에서 갭투자 성공담이 넘친다.", req: { money: 1e8 }, c: [
    { l: "지방 아파트 3채", d: "", fx: { loan: 3e8, inv: { re: 0.8 }, f: ["multi_home"] }, r: { p: 0.45, st: "sense", win: { ax: { re: 1.4 }, x: "지방 호재로 상승!" }, lose: { ax: { re: 0.75 }, s: { mental: -4 }, x: "역전세. 보증금 돌려줄 돈이 없다." } }, log: "지방 아파트 갭투자 3채", tag: ["re", "risky"] },
    { l: "오피스텔 월세", d: "", fx: { inv: { re: 0.5 }, side: 6e6 }, x: "월세 50만원이 들어온다.", log: "오피스텔 월세 투자", tag: ["re"] },
    { l: "안 한다", d: "", fx: {}, x: "부동산은 한 채면 충분.", log: "갭투자를 하지 않음", tag: ["safe"] },
  ]},
  { id: "c11_unemployed", t: "재취업", q: "다시 일자리를 찾아야 한다.", req: { job: false }, w: 3, c: [
    { l: "경력직 재취업", d: "", fx: { job: "office_sme", sal: 1.1 }, x: "경력을 인정받았다.", log: "경력직으로 재취업", tag: ["safe"] },
    { l: "공무원 재도전", d: "", r: { p: 0.35, st: "grit", win: { job: "civil_9", x: "늦깎이 공무원!" }, lose: { job: "parttime", x: "계약직으로." } }, log: "공무원에 재도전", tag: ["safe"] },
    { l: "부트캠프 → 개발자", d: "", fx: { m: -1e7 }, r: { p: 0.5, st: "int", win: { job: "it_dev", f: ["coder"], x: "6개월 만에 개발자 전직!" }, lose: { job: "parttime", x: "취업 실패." } }, log: "개발자 부트캠프", tag: ["tech"] },
  ]},
  { id: "c11_scam", t: "투자 리딩방", q: "카톡 리딩방에서 '수익률 300%'를 보장한다.", c: [
    { l: "들어간다", d: "", r: { p: 0.08, win: { m: 5e7, x: "기적적으로 수익을 냈다." }, lose: { mp: -0.2, s: { mental: -6 }, f: ["scam_victim"], x: "사기였다. 원금 전액 증발." } }, log: "투자 리딩방에 가입", tag: ["risky"] },
    { l: "신고한다", d: "", fx: { s: { rep: 2, sense: 3 } }, x: "금감원에 신고했다.", log: "투자 사기를 신고", tag: ["safe"] },
  ]},
  { id: "c11_health_check", t: "건강검진", q: "회사 건강검진에서 이상 소견이 나왔다.", c: [
    { l: "정밀 검사", d: "", fx: { m: -3e6, s: { health: 5 } }, x: "조기 발견! 간단히 치료됐다.", log: "건강검진으로 조기 치료", tag: ["health"] },
    { l: "무시", d: "", r: { p: 0.6, win: { x: "별 일 아니었다." }, lose: { m: -3e7, s: { health: -12 }, f: ["health_issue"], x: "1년 뒤 큰 수술을 받았다." } }, log: "건강검진 결과 무시", tag: ["risky"] },
  ]},
  { id: "c11_founder_round", t: "투자 라운드", q: "회사가 성장 중이다. 다음 투자 라운드!", req: { f: ["founder"] }, c: [
    { l: "시리즈 B", d: "", r: { p: 0.45, st: "sense", win: { ax: { biz: 4 }, sal: 2, s: { rep: 6 }, x: "시리즈 B 300억 유치! 유니콘을 향해." }, lose: { ax: { biz: 0.4 }, s: { mental: -4 }, x: "투자 혹한기. 구조조정." } }, log: "시리즈 B 투자 유치 도전", tag: ["biz", "risky"] },
    { l: "M&A 매각", d: "", fx: { sell: { biz: 1 }, mp: 0.1, job: "big_corp", f: ["exit_once"] }, x: "대기업에 회사를 팔았다. 엑시트!", log: "회사를 매각하고 엑시트", tag: ["safe"] },
  ]},
];
