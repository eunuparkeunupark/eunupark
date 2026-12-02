import type { GameEvent } from "../../engine/types";

// 챕터 13 · 커리어 · 투자 (42살)
export const CH13: GameEvent[] = [
  { id: "c13_peak", t: "커리어 정점", q: "40대, 커리어의 정점이다. 다음 단계는?", w: 4, req: { job: true }, c: [
    { l: "임원 도전", d: "", fx: { s: { health: -4 } }, r: { p: 0.35, st: "charm", win: { sal: 1.8, s: { rep: 8 }, x: "상무 승진! 법인카드와 기사가 생겼다." }, lose: { sal: 0.9, s: { mental: -4 }, x: "임원 승진 탈락. 권고사직 압박." } }, log: "임원 승진 도전", tag: ["risky"] },
    { l: "독립·창업", d: "", fx: { job: "startup_ceo", inv: { biz: 0.4 }, f: ["founder"] }, r: { p: 0.35, st: "sense", win: { ax: { biz: 4 }, s: { rep: 6 }, x: "업계 경험으로 창업 대성공!" }, lose: { ax: { biz: 0.3 }, s: { mental: -5 }, x: "40대 창업, 현실은 냉혹했다." } }, log: "40대에 창업", tag: ["biz", "risky"] },
    { l: "전문가로 롱런", d: "", fx: { sal: 1.15, s: { rep: 4, mental: 2 } }, x: "업계 최고 전문가로 인정받는다.", log: "전문가로 롱런", tag: ["safe"] },
    { l: "워라밸 전환", d: "", fx: { sal: 0.8, s: { happy: 6, health: 4 } }, x: "연봉은 줄었지만 저녁이 생겼다.", log: "워라밸을 택함", tag: ["happy"] },
  ]},
  { id: "c13_realestate", t: "부동산 대세", q: "부동산 시장이 요동친다. 어떻게 할까?", w: 3, c: [
    { l: "꼬마빌딩 매수", d: "대출 20억", req: { money: 1e9 }, fx: { loan: 2e9, inv: { re: 1 }, side: 6e7, f: ["building_owner"] }, x: "성수동 꼬마빌딩. 월세 500.", log: "꼬마빌딩을 매수", tag: ["re", "risky"] },
    { l: "재건축 아파트", d: "", req: { money: 3e8 }, fx: { inv: { re: 0.7 } }, r: { p: 0.5, st: "sense", win: { ax: { re: 1.6 }, x: "재건축 확정! 가격 폭등." }, lose: { ax: { re: 0.9 }, x: "조합 비리로 사업 지연." } }, log: "재건축 아파트 투자", tag: ["re"] },
    { l: "부동산 매도", d: "", fx: { sell: { re: 0.5 }, repay: 0.6 }, x: "고점이라 판단하고 절반 정리.", log: "부동산 절반 매도", tag: ["safe"] },
    { l: "관망", d: "", fx: { s: { mental: 1 } }, x: "지켜본다.", log: "부동산 관망", tag: ["safe"] },
  ]},
  { id: "c13_stock", t: "포트폴리오 점검", q: "투자 포트폴리오를 재조정할 때다.", w: 2, c: [
    { l: "미국 빅테크 집중", d: "", fx: { inv: { stock: 0.6 } }, r: { p: 0.6, st: "sense", win: { ax: { stock: 1.6 }, x: "AI 랠리로 +60%!" }, lose: { ax: { stock: 0.8 }, x: "기술주 조정 -20%." } }, log: "미국 빅테크에 집중 투자", tag: ["invest"] },
    { l: "배당주·채권", d: "", fx: { inv: { stock: 0.4 }, side: 8e6 }, x: "매달 배당이 들어온다.", log: "배당주와 채권으로 재조정", tag: ["safe"] },
    { l: "코인 비중 확대", d: "", fx: { inv: { coin: 0.4 }, f: ["crypto_holder"] }, x: "비트코인 ETF까지 생겼다!", log: "코인 비중 확대", tag: ["coin", "risky"] },
    { l: "현금 확보", d: "", fx: { sell: { stock: 0.5, coin: 1 } }, x: "위기가 올 때를 대비.", log: "현금 비중 확대", tag: ["safe"] },
  ]},
  { id: "c13_kid_univ", t: "자녀 입시", q: "자녀가 고3이다.", req: { kids: true }, c: [
    { l: "의대 반 + 컨설팅", d: "1억", fx: { m: -1e8 }, r: { p: 0.35, win: { s: { happy: 8, rep: 5 }, x: "자녀 의대 합격!" }, lose: { s: { mental: -3 }, x: "재수 시작." } }, log: "자녀 의대 입시 올인", tag: ["edu"] },
    { l: "해외 유학", d: "연 1억", req: { money: 1e9 }, fx: { m: -4e8, s: { rep: 3 } }, x: "자녀를 미국 대학에 보냈다.", log: "자녀 해외 유학", tag: ["global", "luxury"] },
    { l: "알아서 하게", d: "", fx: { s: { happy: 2 } }, x: "아이의 인생은 아이의 것.", log: "자녀 입시를 맡김", tag: ["frugal"] },
  ]},
  { id: "c13_health", t: "건강 적신호", q: "40대 건강검진. 수치가 위험하다.", w: 2, c: [
    { l: "PT + 식단", d: "연 1000만원", fx: { m: -1e7, s: { health: 10, hp: 5 } }, x: "체지방 10% 감량. 몸이 가벼워졌다.", log: "건강 관리에 투자", tag: ["health"] },
    { l: "골프 입문", d: "", fx: { m: -2e7, s: { charm: 3, health: 3, rep: 3 }, life: 1.1, f: ["golfer"] }, x: "필드에서 비즈니스 인맥이 넓어진다.", log: "골프 입문", tag: ["luxury"] },
    { l: "괜찮겠지", d: "", r: { p: 0.55, win: { x: "다행히 별 문제 없었다." }, lose: { m: -5e7, s: { health: -15 }, f: ["health_issue"], x: "심근경색으로 쓰러졌다." } }, log: "건강 경고를 무시", tag: ["risky"] },
  ]},
  { id: "c13_layoff", t: "구조조정", q: "회사가 대규모 구조조정을 발표했다.", w: 1.5, req: { job: true }, c: [
    { l: "희망퇴직 + 위로금", d: "연봉 3년치", fx: { mp: 0.05, m: 1.5e8, job: null }, x: "위로금 1.5억을 받고 나왔다.", log: "희망퇴직", tag: ["safe"] },
    { l: "버틴다", d: "", r: { p: 0.6, st: "rep", win: { s: { mental: -2 }, x: "살아남았다." }, lose: { job: null, s: { mental: -6 }, x: "결국 해고 통보." } }, log: "구조조정을 버팀" },
    { l: "먼저 이직", d: "", fx: { sal: 0.95, s: { rep: 2 } }, x: "선제적으로 이직했다.", log: "구조조정 전 이직" },
  ]},
  { id: "c13_franchise", t: "프랜차이즈", q: "회사를 나와 무엇을 할까?", req: { job: false }, w: 3, c: [
    { l: "치킨집", d: "창업비 2억", fx: { m: -2e8, job: "chicken_shop" }, r: { p: 0.4, st: "grit", win: { sal: 1.6, x: "동네 1등 치킨집!" }, lose: { sal: 0.5, s: { mental: -4 }, x: "옆에 같은 브랜드가 생겼다." } }, log: "치킨집 창업", tag: ["biz", "risky"] },
    { l: "프랜차이즈 본사", d: "", req: { money: 5e8 }, fx: { m: -3e8, job: "franchise", inv: { biz: 0.3 } }, r: { p: 0.3, st: "sense", win: { ax: { biz: 5 }, x: "가맹점 300개! 본사 대표." }, lose: { ax: { biz: 0.2 }, x: "가맹점주 소송 폭탄." } }, log: "프랜차이즈 본사 창업", tag: ["biz", "risky"] },
    { l: "재취업", d: "", fx: { job: "office_sme", s: { mental: -1 } }, x: "중소기업 임원으로.", log: "중소기업에 재취업", tag: ["safe"] },
    { l: "공인중개사", d: "", r: { p: 0.5, st: "int", win: { job: "realtor", x: "공인중개사 합격! 부동산 개업." }, lose: { job: "parttime", x: "시험 낙방." } }, log: "공인중개사 도전", tag: ["re"] },
  ]},
  { id: "c13_affair", t: "유혹", q: "동창회에서 옛 연인을 만났다.", req: { married: true }, w: 0.6, c: [
    { l: "선을 지킨다", d: "", fx: { s: { mental: 3, rep: 2 } }, x: "추억은 추억으로.", log: "유혹을 뿌리침" },
    { l: "흔들린다", d: "", r: { p: 0.3, win: { s: { happy: 3 }, x: "아무도 몰랐다." }, lose: { mp: -0.5, marry: false, s: { rep: -10, mental: -8 }, f: ["divorced"], x: "들켰다. 위자료와 재산 분할." } }, log: "옛 연인에게 흔들림", tag: ["risky"] },
  ]},
  { id: "c13_parent_inherit", t: "부모님의 유산", q: "부모님이 돌아가셨다. 유산 정리를 해야 한다.", w: 1.5, c: [
    { l: "형제와 원만히", d: "", fx: { m: 1.5e8, s: { mental: 2 } }, x: "공평하게 나눴다.", log: "부모님 유산을 원만히 상속" },
    { l: "소송전", d: "", r: { p: 0.5, st: "int", win: { m: 4e8, s: { mental: -4 }, f: ["family_feud"], x: "소송에서 이겼다. 하지만 형제를 잃었다." }, lose: { m: -5e7, s: { mental: -6 }, f: ["family_feud"], x: "변호사비만 날리고 졌다." } }, log: "유산 상속 소송", tag: ["risky"] },
    { l: "상속 포기", d: "빚이 더 많음", req: { any: ["debt_family", "poor"] }, fx: { s: { mental: 3 } }, x: "부모님 빚은 상속하지 않았다.", log: "상속 포기 (빚 회피)", tag: ["safe"] },
  ]},
  { id: "c13_chaebol_war", t: "경영권 분쟁", q: "형제들과 그룹 경영권 다툼이 시작됐다.", req: { f: ["chaebol"] }, c: [
    { l: "지분 싸움", d: "", r: { p: 0.45, st: "sense", win: { mp: 1, s: { rep: 5 }, f: ["group_chairman"], x: "그룹 회장 취임!" }, lose: { mp: -0.3, s: { rep: -5 }, x: "패배. 계열사 하나 받고 물러났다." } }, log: "그룹 경영권 분쟁", tag: ["biz", "risky"] },
    { l: "지분 팔고 독립", d: "", fx: { mp: 0.2, s: { happy: 5 } }, x: "지분을 현금화하고 자유를 얻었다.", log: "지분을 팔고 그룹을 떠남", tag: ["safe"] },
  ]},
  { id: "c13_star", t: "인생 2막", q: "SNS에 올린 취미 영상이 화제다.", c: [
    { l: "중년 크리에이터", d: "", r: { p: 0.25, st: "charm", win: { side: 5e7, s: { rep: 6, happy: 4 }, f: ["creator"], x: "'40대 아재 요리' 채널 구독자 50만!" }, lose: { s: { happy: 1 }, x: "가족만 봤다." } }, log: "중년 크리에이터 도전", tag: ["fame", "risky"] },
    { l: "책 출간", d: "", r: { p: 0.3, st: "int", win: { m: 1e8, s: { rep: 5 }, x: "베스트셀러 작가!" }, lose: { m: -5e6, x: "초판도 안 팔렸다." } }, log: "책 출간", tag: ["art"] },
  ]},
  { id: "c13_global", t: "해외 이주", q: "아이 교육과 삶의 질을 위해 해외 이주를 고민한다.", c: [
    { l: "캐나다 이민", d: "", fx: { mp: -0.1, s: { happy: 5, health: 3 }, f: ["emigrated"], sal: 0.85 }, x: "밴쿠버의 여유로운 삶.", log: "캐나다로 이민", tag: ["global", "happy"] },
    { l: "한국에 남기", d: "", fx: {}, x: "그래도 한국이 편하다.", log: "한국에 남음" },
  ]},
];
