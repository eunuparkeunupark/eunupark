import type { GameEvent } from "../engine/types";

/*
 * 반전(후속) 이벤트.
 * - chain: true  → 과거 선택지의 `then`으로 예약됐을 때만 등장 (links.ts 에서 연결)
 * - chain 없음   → 조건(req)이 맞으면 돌발 풀에서 등장하는 상황형 반전
 * 모두 twist: true (UI에 "반전!" 배지)
 */
const T = (e: Omit<GameEvent, "twist">): GameEvent => ({ ...e, twist: true });
const C = (e: Omit<GameEvent, "twist" | "chain">): GameEvent => ({ ...e, twist: true, chain: true });

export const TWIST_EVENTS: GameEvent[] = [
  // ── 과자 체인: 용돈으로 과자 → 그 맛에 빠짐 → 과자 회사 투자 → 해외 대박/위기
  C({ id: "t_snack_fan", t: "인생 과자", q: "그때 용돈으로 사 먹던 그 과자, 아직도 매일 먹는다. 반 친구들까지 중독됐다.", c: [
    { l: "과자 회사 주식을 산다", d: "용돈 전부", img: "snack", fx: { inv: { stock: 0.1 }, s: { sense: 4 }, f: ["snack_investor"], then: [{ id: "t_snack_global", after: 3 }] }, x: "증권 앱에서 과자 회사 이름을 검색했다.", log: "좋아하던 과자 회사 주식을 삼", tag: ["invest"] },
    { l: "과자 리뷰 블로그", img: "phone", fx: { s: { charm: 3 }, then: [{ id: "t_snack_blog", after: 2 }] }, x: "'과자 덕후의 리뷰'를 시작했다.", log: "과자 리뷰 블로그 시작", tag: ["fame"] },
    { l: "그냥 맛있게 먹는다", img: "snack", fx: { s: { happy: 4, health: -2 } }, x: "행복은 가까이에.", log: "인생 과자를 즐김" },
  ]}),
  C({ id: "t_snack_global", age: [16, 85], t: "과자의 역습", q: "속보: 어릴 적 그 과자가 미국에서 'K-스낵' 열풍! 과자 회사 주가가 들썩인다.", c: [
    { l: "끝까지 보유", img: "chart_up", r: { p: 0.6, st: "luck", win: { ax: { stock: 3 }, s: { happy: 6 }, x: "주가 10배! 과자가 나를 부자로 만들었다." }, lose: { ax: { stock: 0.6 }, x: "반짝 유행이 끝나고 주가가 꺼졌다." } }, log: "과자 회사 주식 끝까지 보유", tag: ["invest", "risky"] },
    { l: "반은 판다", img: "money", fx: { ax: { stock: 1.8 }, sell: { stock: 0.5 } }, x: "수익 실현. 나머지는 운에 맡긴다.", log: "과자 회사 주식 절반 매도", tag: ["safe"] },
    { l: "회사에 입사 지원", img: "briefcase", fx: { ax: { stock: 1.8 }, job: "big_corp", s: { happy: 4 } }, x: "덕업일치! 과자 회사 마케팅팀 합격.", log: "좋아하던 과자 회사에 입사" },
  ]}),
  C({ id: "t_snack_blog", t: "과자 블로거", q: "과자 리뷰 블로그가 업계에 알려졌다. 과자 회사에서 신제품 맛 개발 자문 제의가 왔다.", c: [
    { l: "자문 수락", img: "snack", fx: { m: 1e7, s: { rep: 4 }, f: ["creator"], side: 3e6 }, x: "내 이름이 들어간 한정판 과자가 나왔다.", log: "과자 신제품 자문", tag: ["fame"] },
    { l: "공부에 집중", img: "book", fx: { s: { int: 3 } }, x: "블로그는 추억으로.", log: "과자 블로그를 접음" },
  ]}),

  // ── 대학 운명
  C({ id: "t_univ_fate", t: "모교의 운명", q: "다니던 대학에 큰일이 생겼다는 기사가 떴다…", c: [
    { l: "기사를 열어본다", img: "school", r: { p: 0.45, st: "luck", win: { s: { rep: 6, happy: 4 }, sal: 1.1, f: ["univ_rising"], x: "AI 특성화로 모교 순위가 급상승! 졸업장 가치가 올랐다." }, lose: { s: { mental: -6, rep: -4 }, sal: 0.92, f: ["univ_closed"], x: "재단 비리로 모교가 폐교됐다. 졸업장이 휴지가 될 판." } }, log: "모교에 큰일이 생김" },
  ]}),
  T({ id: "t_univ_closed_follow", t: "폐교의 여파", q: "모교 폐교 후 학위 인정 문제가 생겼다.", age: [23, 45], req: { f: ["univ_closed"] }, w: 3, c: [
    { l: "편입·재입학", img: "school", fx: { m: -2e7 }, r: { p: 0.55, st: "int", win: { s: { rep: 4 }, rf: ["univ_closed"], x: "다른 대학 학위를 받았다." }, lose: { s: { mental: -3 }, x: "편입 시험에 떨어졌다." } }, log: "폐교 후 편입", tag: ["edu"] },
    { l: "집단 소송", img: "gavel", r: { p: 0.5, win: { m: 3e7, x: "재단에서 배상금을 받았다." }, lose: { m: -5e6, x: "소송비만 날렸다." } }, log: "폐교 집단 소송", tag: ["risky"] },
    { l: "실력으로 증명", img: "trophy", fx: { s: { grit: 5 } }, x: "학벌 대신 포트폴리오로.", log: "학벌 대신 실력으로" },
  ]}),

  // ── 학원 원장 사기
  C({ id: "t_hagwon_scam", t: "학원 원장 잠적", q: "다니던 학원 원장이 1년 치 선납 학원비를 들고 사라졌다!", c: [
    { l: "학부모들과 고소", img: "gavel", r: { p: 0.4, win: { m: 1e7, x: "원장이 잡혀서 일부 돌려받았다." }, lose: { m: -1.5e7, s: { mental: -3 }, x: "돈은 끝내 못 받았다." } }, log: "학원비 사기 고소" },
    { l: "독학 전환", img: "book", fx: { m: -1.5e7, s: { grit: 5, int: 2 } }, x: "오히려 혼자 공부하는 법을 배웠다.", log: "학원 사기 후 독학", tag: ["frugal"] },
  ]}),

  // ── 첫사랑
  C({ id: "t_firstlove_return", age: [22, 60], t: "첫사랑의 재등장", q: "중학교 첫사랑을 우연히 다시 만났다. 알고 보니 재벌 2세가 되어 있었다.", c: [
    { l: "다시 연락한다", img: "heart", r: { p: 0.4, st: "charm", win: { marry: true, m: 3e8, s: { happy: 10 }, f: ["spouse_rich"], x: "첫사랑과 결혼! 영화 같은 일이 일어났다." }, lose: { s: { mental: -3 }, x: "이미 약혼자가 있었다." } }, log: "첫사랑과 재회", tag: ["risky", "family"] },
    { l: "사업 파트너로", img: "briefcase", fx: { inv: { biz: 0.2 }, s: { rep: 3 } }, x: "투자를 받아 공동 사업을 시작했다.", log: "첫사랑과 사업 파트너", tag: ["biz"] },
    { l: "추억으로 남긴다", img: "heart", fx: { s: { mental: 3 } }, x: "좋은 기억은 그대로.", log: "첫사랑을 추억으로" },
  ]}),

  // ── 돌잡이 돈뭉치
  C({ id: "t_dol_money_saved", age: [18, 85], t: "할머니의 통장", q: "할머니가 '네가 돌잡이 때 잡은 돈'이라며 통장을 건네셨다. 그때부터 적금을 부어 오셨단다.", c: [
    { l: "감사히 받는다", img: "piggy", fx: { m: 3e7, s: { happy: 6 } }, x: "통장에 3000만원이 찍혀 있었다.", log: "할머니가 돌잡이 돈으로 모은 통장" },
    { l: "할머니께 여행 선물", img: "plane", fx: { m: 1e7, s: { happy: 8, charm: 2 } }, x: "할머니와 첫 해외여행.", log: "할머니와 해외여행", tag: ["family"] },
  ]}),

  // ── 아기 때 산 비트코인
  C({ id: "t_btc_baby_wallet", age: [16, 85], t: "아빠의 하드디스크", q: "이사하다가 아빠의 옛날 하드디스크가 나왔다. 네가 아기 때 샀던 비트코인 지갑이 들어 있다고?", c: [
    { l: "복구 업체에 맡긴다", img: "coin", fx: { m: -3e6 }, r: { p: 0.45, win: { m: 4e8, s: { happy: 8 }, f: ["crypto_holder"], x: "복구 성공! 비트코인 4억어치." }, lose: { s: { mental: -2 }, x: "하드가 완전히 망가져 있었다." } }, log: "아기 때 비트코인 지갑 복구 시도", tag: ["coin", "risky"] },
    { l: "그냥 버린다", img: "trash", fx: { then: [{ id: "t_btc_regret", after: 3 }] }, x: "고물상에 넘겼다.", log: "옛날 하드디스크를 버림" },
  ]}),
  C({ id: "t_btc_regret", t: "그 하드디스크", q: "뉴스: '고물상에서 산 하드디스크에서 비트코인 수억 원 발견'. 사진 속 하드디스크가… 낯이 익다.", c: [
    { l: "소송을 건다", img: "gavel", r: { p: 0.2, win: { m: 1e8, x: "일부를 돌려받았다!" }, lose: { m: -1e7, s: { mental: -6 }, x: "패소. 소유권은 그 사람에게." } }, log: "버린 하드디스크 소송", tag: ["risky"] },
    { l: "웃어넘긴다", img: "heart", fx: { s: { mental: 4 } }, x: "인생은 원래 이런 거지.", log: "버린 비트코인을 웃어넘김" },
  ]}),

  // ── 강아지 유튜브 스타
  C({ id: "t_dog_star", t: "콩이의 데뷔", q: "장난삼아 올린 콩이 영상이 해외에서 1억 뷰! 반려견 콘텐츠 회사에서 연락이 왔다.", c: [
    { l: "채널을 키운다", img: "dog", r: { p: 0.55, st: "charm", win: { side: 2.4e7, m: 3e7, s: { happy: 6 }, f: ["creator"], x: "콩이 굿즈가 완판. 강아지가 효자." }, lose: { m: 5e6, x: "반짝 인기였다." } }, log: "반려견 유튜브 채널 운영", tag: ["fame"] },
    { l: "평범하게 키운다", img: "dog", fx: { s: { happy: 4, mental: 2 } }, x: "콩이는 그냥 우리 가족.", log: "반려견 유명세를 거절" },
  ]}),

  // ── 할아버지 땅 유물
  C({ id: "t_land_relic", t: "땅속의 비밀", q: "할아버지가 물려준 시골 땅에서 공사 중 고려 시대 유물이 나왔다!", c: [
    { l: "문화재청에 신고", img: "trophy", fx: { m: 5e7, s: { rep: 8 } }, x: "보상금 5000만원과 감사패.", log: "땅에서 유물 발견, 신고", tag: ["safe"] },
    { l: "땅값 협상", img: "house", r: { p: 0.4, st: "sense", win: { m: 2.5e8, x: "국가가 땅을 비싸게 매입했다." }, lose: { ax: { re: 0.7 }, x: "개발 제한으로 땅이 묶였다." } }, log: "유물 땅 매각 협상", tag: ["re", "risky"] },
  ]}),

  // ── 전세 집주인 파산
  C({ id: "t_landlord_bust", t: "집주인 파산", q: "전세 사는 집 집주인이 파산했다는 등기가 날아왔다.", c: [
    { l: "보증보험 청구", img: "shield", r: { p: 0.7, win: { x: "보증보험으로 보증금을 지켰다." }, lose: { m: -1.2e8, s: { mental: -6 }, x: "보증보험 가입이 안 되어 있었다…" } }, log: "집주인 파산, 보증보험 청구", tag: ["safe"] },
    { l: "그 집을 낙찰받는다", img: "house", fx: { m: -8e7, inv: { re: 0.3 }, f: ["own_home"] }, x: "울며 겨자 먹기로 내 집이 됐다.", log: "파산한 집주인의 집을 낙찰", tag: ["re"] },
  ]}),

  // ── 스타트업 운명
  C({ id: "t_startup_fate", t: "스톡옵션의 운명", q: "다니던 스타트업에 큰 소식이 있다고 전체 회의가 소집됐다.", c: [
    { l: "회의실로 간다", img: "briefcase", r: { p: 0.45, st: "luck", win: { m: 3e8, ax: { biz: 5 }, s: { happy: 8 }, x: "대기업이 회사를 인수했다! 스톡옵션이 3억이 됐다." }, lose: { ax: { biz: 0 }, job: null, s: { mental: -5 }, x: "회사가 문을 닫는다는 발표. 스톡옵션은 휴지." } }, log: "스타트업의 운명이 결정됨", tag: ["risky"] },
  ]}),

  // ── 로또 번호 꿈
  C({ id: "t_lotto_dream_regret", t: "그 번호", q: "아빠가 꿈에서 봤다던 그 번호… 오늘 1등 번호랑 똑같다.", c: [
    { l: "아빠에게 말한다", img: "dice", fx: { s: { mental: -3, happy: 2 } }, x: "아빠가 그날 이후 매주 그 번호를 산다.", log: "말렸던 로또 번호가 1등" },
    { l: "그 번호로 산다", img: "dice", r: { p: 0.03, st: "luck", win: { m: 2e9, x: "기적처럼 또 1등!" }, lose: { m: -5e3, x: "같은 번호는 두 번 오지 않았다." } }, log: "꿈의 번호로 로또", tag: ["risky"] },
  ]}),

  // ── 상사가 처남
  C({ id: "t_boss_inlaw", age: [27, 60], t: "세상 좁다", q: "결혼식장에 나타난 신부 측 오빠가… 그 까다롭던 첫 직장 상사다.", c: [
    { l: "깍듯하게 인사", img: "ring", fx: { s: { charm: 3 }, sal: 1.15 }, x: "처남(?)이 된 상사가 커리어를 밀어줬다.", log: "첫 직장 상사가 처남이 됨" },
    { l: "어색하게 웃는다", img: "heart", fx: { s: { mental: -1, happy: 2 } }, x: "명절이 조금 어색해졌다.", log: "상사가 처남, 어색한 명절" },
  ]}),

  // ── 어릴 적 그림
  C({ id: "t_child_painting", t: "다섯 살의 그림", q: "유치원 때 그린 그림이 엄마 SNS에서 화제가 되어 갤러리에서 연락이 왔다.", c: [
    { l: "경매에 내놓는다", img: "brush", r: { p: 0.4, st: "luck", win: { m: 8e7, s: { rep: 5 }, x: "'천재 아동 화가'로 8000만원에 낙찰!" }, lose: { m: 3e6, x: "300만원. 그래도 신기하다." } }, log: "어릴 적 그림 경매", tag: ["art", "risky"] },
    { l: "가보로 간직", img: "brush", fx: { s: { happy: 4 } }, x: "거실에 걸어 두었다.", log: "어릴 적 그림을 간직" },
  ]}),

  // ── 영어 유치원
  C({ id: "t_english_dub", t: "원어민 발음", q: "영어 유치원에서 다진 발음 덕에 애니메이션 더빙 오디션 제안이 왔다.", c: [
    { l: "도전", img: "mic", r: { p: 0.5, st: "charm", win: { m: 1.5e7, s: { charm: 3, rep: 3 }, f: ["child_actor"], x: "디즈니 애니 한국판 더빙 주인공!" }, lose: { s: { mental: -1 }, x: "아쉽게 탈락." } }, log: "애니 더빙 오디션", tag: ["fame"] },
    { l: "공부가 우선", img: "book", fx: { s: { int: 2 } }, x: "학업에 집중.", log: "더빙 제안 거절" },
  ]}),

  // ── 숲 유치원 친구
  C({ id: "t_forest_friend", age: [24, 70], t: "흙투성이 친구", q: "숲 유치원에서 같이 진흙 놀이하던 친구가 친환경 스타트업 CEO가 되어 찾아왔다.", c: [
    { l: "공동창업 합류", img: "plant", fx: { job: "startup_ceo", inv: { biz: 0.3 }, f: ["founder"] }, r: { p: 0.45, st: "sense", win: { ax: { biz: 4 }, x: "ESG 투자 붐으로 회사가 급성장!" }, lose: { ax: { biz: 0.3 }, x: "투자 혹한기에 고전 중." } }, log: "숲유치원 친구와 창업", tag: ["biz", "risky"] },
    { l: "투자만", img: "money", fx: { m: -3e7 }, r: { p: 0.35, win: { m: 2e8, x: "엔젤 투자 7배!" }, lose: { x: "투자금은 추억이 됐다." } }, log: "숲유치원 친구 회사에 투자", tag: ["invest"] },
    { l: "응원만", img: "heart", fx: { s: { happy: 2 } }, x: "멀리서 응원한다.", log: "옛 친구를 응원" },
  ]}),

  // ── 반장 친구 정치인
  C({ id: "t_classmate_politician", age: [28, 70], t: "반장 선거의 추억", q: "초등학교 반장 선거 때 내 참모였던 친구가 국회의원이 됐다. 정책 보좌관 자리를 제안한다.", c: [
    { l: "보좌관이 된다", img: "gavel", fx: { job: "civil_5", s: { rep: 6 } }, x: "여의도 입성.", log: "국회 보좌관이 됨" },
    { l: "후원만", img: "heart", fx: { m: -1e6, s: { rep: 3 }, f: ["network"] }, x: "든든한 인맥이 생겼다.", log: "정치인 친구 후원" },
  ]}),

  // ── 경시대회
  C({ id: "t_olympiad_fund", t: "재단의 연락", q: "어릴 적 수학 경시대회 금상을 기억한 과학 재단에서 전액 장학금을 제안했다.", c: [
    { l: "장학생이 된다", img: "medal", fx: { m: 3e7, s: { int: 3, rep: 4 }, f: ["scholarship", "network"] }, x: "등록금·생활비 전액 지원.", log: "과학 재단 장학생 선발", tag: ["edu"] },
  ]}),

  // ── 게임 계정
  C({ id: "t_game_account", age: [14, 85], t: "레전드 계정", q: "어릴 적 미친 듯이 키운 게임 계정이 '레전드 계정'으로 거래 시장에 올라왔다. 문의가 쏟아진다.", c: [
    { l: "판다", img: "gamepad", fx: { m: 2.5e7, s: { happy: 3 } }, x: "게임 계정이 2500만원에 팔렸다.", log: "어릴 적 게임 계정을 판매", tag: ["invest"] },
    { l: "다시 키운다", img: "gamepad", r: { p: 0.3, st: "grit", win: { m: 5e7, s: { rep: 4 }, f: ["creator"], x: "복귀 방송 대박!" }, lose: { s: { int: -2 }, x: "시간만 날렸다." } }, log: "옛 게임 계정으로 복귀", tag: ["fame"] },
  ]}),

  // ── 포켓몬 카드 빈티지
  C({ id: "t_card_vintage", t: "빈티지 카드", q: "초등학생 때 모은 카드 바인더를 발견했다. 그중 한 장이 경매에서 수천만 원에 거래된다는데?", c: [
    { l: "감정 후 경매", img: "card", r: { p: 0.55, st: "luck", win: { m: 4e7, x: "1st 에디션! 4000만원 낙찰." }, lose: { m: 3e5, x: "아쉽게 B급 판정." } }, log: "어릴 적 카드 경매", tag: ["invest", "risky"] },
    { l: "더 오를 때까지", img: "card", fx: { then: [{ id: "t_card_vintage2", after: 3 }] }, x: "금고에 넣어 두었다.", log: "빈티지 카드를 보관" },
  ]}),
  C({ id: "t_card_vintage2", t: "카드의 귀환", q: "보관해 둔 카드 시세가 다시 움직인다.", c: [
    { l: "판다", img: "card", r: { p: 0.5, win: { m: 1.2e8, x: "역대 최고가 경신! 1.2억." }, lose: { m: 8e6, x: "거품이 꺼진 뒤였다." } }, log: "빈티지 카드 매도", tag: ["invest"] },
  ]}),

  // ── 초딩 유튜브 흑역사
  C({ id: "t_old_video_meme", t: "흑역사 소환", q: "초등학생 때 올린 유튜브 영상이 밈이 되어 전국에 퍼졌다.", c: [
    { l: "밈을 즐긴다", img: "phone", r: { p: 0.5, st: "charm", win: { m: 3e7, s: { rep: 5 }, f: ["creator"], x: "광고 섭외가 들어왔다! 흑역사가 효자." }, lose: { s: { mental: -2 }, x: "놀림만 받았다." } }, log: "흑역사 영상이 밈이 됨", tag: ["fame"] },
    { l: "삭제 요청", img: "trash", fx: { m: -2e6, s: { mental: 2 } }, x: "디지털 장의사에게 맡겼다.", log: "흑역사 영상 삭제" },
  ]}),

  // ── 중학생 첫 주식
  C({ id: "t_first_stock_10x", age: [16, 85], t: "잊었던 첫 주식", q: "중학생 때 처음 산 주식 알림이 울렸다. '보유 종목 +900%'", c: [
    { l: "익절", img: "chart_up", fx: { m: 3e7, s: { happy: 5, sense: 3 } }, x: "용돈 100만원이 1000만원 넘게 됐다.", log: "첫 주식 10배 익절", tag: ["invest"] },
    { l: "더 간다", img: "chart_up", r: { p: 0.5, win: { m: 8e7, x: "또 올랐다!" }, lose: { m: 1e7, x: "절반 반납했지만 그래도 수익." } }, log: "첫 주식 계속 보유", tag: ["invest", "risky"] },
  ]}),

  // ── 연습생 동기
  C({ id: "t_trainee_friends", age: [18, 60], t: "그때 그 연습생", q: "같이 연습하던 동기들이 데뷔해 월드 스타가 됐다. 그 회사가 상장한다.", c: [
    { l: "우리사주처럼 공모주 청약", img: "chart_up", r: { p: 0.6, win: { m: 5e7, x: "따상! 동기들 덕에 돈을 벌었다." }, lose: { m: 5e6, x: "공모가 근처." } }, log: "연습생 동기 회사 공모주", tag: ["invest"] },
    { l: "안무가로 합류", img: "mic", fx: { job: "musician", s: { charm: 4 } }, x: "무대 뒤의 주역.", log: "안무가로 엔터 업계 합류", tag: ["art"] },
  ]}),

  // ── 해커톤
  C({ id: "t_hackathon_unicorn", age: [20, 70], t: "그 앱", q: "중학교 해커톤에서 만든 앱 아이디어를 똑같이 만든 회사가 유니콘이 됐다.", c: [
    { l: "당시 코드를 공개", img: "laptop", r: { p: 0.4, st: "rep", win: { m: 1e8, s: { rep: 8 }, x: "회사가 원작자로 인정하고 지분을 줬다." }, lose: { s: { mental: -3 }, x: "증명하지 못했다." } }, log: "해커톤 앱 원작자 주장", tag: ["tech", "risky"] },
    { l: "그 회사에 지원", img: "briefcase", fx: { job: "it_dev", sal: 1.3 }, x: "면접관이 내 포트폴리오에 놀랐다.", log: "유니콘 기업에 입사", tag: ["tech"] },
  ]}),

  // ── 다단계 선배
  C({ id: "t_mlm_arrest", t: "그 선배", q: "뉴스에 대학 시절 다단계를 권하던 선배 얼굴이 나왔다. 피해액 300억.", c: [
    { l: "안도한다", img: "shield", fx: { s: { mental: 4, sense: 3 } }, x: "그때 거절해서 다행이다.", log: "다단계 선배 구속 뉴스" },
  ]}),
  C({ id: "t_mlm_victim", t: "피해자 모임", q: "가입했던 다단계 업체 대표가 구속됐다. 피해자 모임에서 연락이 왔다.", c: [
    { l: "피해 보상 소송", img: "gavel", r: { p: 0.4, win: { m: 4e6, x: "일부를 돌려받았다." }, lose: { m: -1e6, x: "남은 재산이 없었다." } }, log: "다단계 피해 소송" },
    { l: "잊는다", img: "trash", fx: { s: { mental: 2 } }, x: "수업료였다고 생각하자.", log: "다단계 피해를 잊음" },
  ]}),

  // ── 영끌 아파트
  C({ id: "t_apt_fate", t: "우리 아파트 단톡방", q: "아파트 단톡방이 난리가 났다.", c: [
    { l: "단톡방 확인", img: "house", r: { p: 0.5, st: "luck", win: { ax: { re: 1.6 }, s: { happy: 6 }, x: "GTX 역 확정 + 재건축 안전진단 통과! 집값 폭등." }, lose: { ax: { re: 0.7 }, s: { mental: -6 }, x: "부실시공 발견. 지하 주차장에 금이 갔다." } }, log: "영끌 아파트에 큰일이 생김", tag: ["re"] },
  ]}),

  // ── 청약 당첨
  C({ id: "t_sub_premium", t: "분양권 프리미엄", q: "청약 당첨된 아파트 분양권 프리미엄이 3억이 붙었다.", c: [
    { l: "입주한다", img: "house", fx: { ax: { re: 1.2 }, s: { happy: 5 } }, x: "새 아파트 첫 입주.", log: "청약 아파트 입주", tag: ["re"] },
    { l: "전매로 판다", img: "money", fx: { m: 3e8, sell: { re: 0.6 } }, x: "프리미엄 3억 확정.", log: "분양권 전매", tag: ["safe"] },
  ]}),

  // ── 결혼정보회사 배우자
  C({ id: "t_spouse_secret", t: "배우자의 비밀", q: "결혼 1년 차, 배우자 이름으로 된 우편물이 왔다.", c: [
    { l: "열어본다", img: "mail", r: { p: 0.5, st: "luck", win: { m: 5e8, x: "배우자가 숨겨둔 건물 등기였다! 깜짝 선물이란다." }, lose: { m: -1.5e8, s: { mental: -8 }, x: "배우자 명의의 숨겨진 빚 1.5억…" } }, log: "배우자의 비밀이 드러남", tag: ["family", "risky"] },
    { l: "모른 척", img: "heart", fx: { s: { mental: -2 } }, x: "판도라의 상자는 닫아 두자.", log: "배우자 우편물을 모른 척" },
  ]}),

  // ── 카페
  C({ id: "t_cafe_fate", t: "카페 2년 차", q: "카페 앞에 사람들이 줄을 서 있다. 무슨 일이지?", c: [
    { l: "나가 본다", img: "coffee", r: { p: 0.5, st: "charm", win: { sal: 2, ax: { biz: 2 }, s: { happy: 6 }, x: "연예인이 SNS에 올려 성지 등극! 매출 3배." }, lose: { sal: 0.6, s: { mental: -4 }, x: "건물주가 임대료 3배 인상 통보하러 온 줄이었다." } }, log: "카페에 큰 변화", tag: ["biz"] },
  ]}),

  // ── 치킨집 비법 소스
  C({ id: "t_chicken_sauce", t: "비법 소스", q: "치킨집 비법 소스가 입소문 나서 대기업이 소스 레시피를 사겠다고 한다.", c: [
    { l: "레시피 판매", img: "chicken", fx: { m: 3e8, s: { happy: 4 } }, x: "소스 하나로 3억.", log: "치킨 비법 소스 레시피 판매", tag: ["safe"] },
    { l: "직접 프랜차이즈", img: "chicken", fx: { job: "franchise", inv: { biz: 0.3 } }, r: { p: 0.45, st: "sense", win: { ax: { biz: 5 }, x: "가맹점 200개 돌파!" }, lose: { ax: { biz: 0.3 }, x: "가맹 사업은 다른 세상이었다." } }, log: "치킨 프랜차이즈 사업", tag: ["biz", "risky"] },
  ]}),

  // ── 스마트팜
  C({ id: "t_farm_fate", t: "농장의 한 해", q: "올해 농사 결과가 나왔다.", c: [
    { l: "수확한다", img: "plant", r: { p: 0.5, st: "luck", win: { m: 1e8, f: ["farm_brand"], x: "우리 딸기가 백화점 납품 브랜드가 됐다!" }, lose: { m: -5e7, s: { mental: -4 }, x: "역대급 가뭄으로 농사를 망쳤다." } }, log: "스마트팜 수확", tag: ["risky"] },
  ]}),

  // ── 파이어족 / 욜로
  C({ id: "t_fire_bored", t: "파이어의 역설", q: "아끼고 아껴 경제적 자유에 다가왔지만… 너무 지루하다.", c: [
    { l: "재취업", img: "briefcase", fx: { job: "office_sme", s: { happy: 3 } }, x: "일하는 게 오히려 즐겁다.", log: "파이어 후 재취업" },
    { l: "취미 사업", img: "plant", fx: { inv: { biz: 0.1 }, s: { happy: 5 } }, x: "좋아하는 일을 작게 시작.", log: "파이어 후 취미 사업" },
    { l: "계속 아낀다", img: "piggy", fx: { s: { mental: -2 }, ax: { stock: 1.1 } }, x: "통장은 웃고 나는 운다.", log: "파이어 계속 유지", tag: ["frugal"] },
  ]}),
  C({ id: "t_yolo_bill", t: "카드 명세서", q: "욜로 3년의 카드 명세서가 날아왔다. 리볼빙 잔액이 무섭다.", c: [
    { l: "적금 깨서 정리", img: "card", fx: { mp: -0.1, life: 0.8, s: { mental: 2 } }, x: "정신 차렸다.", log: "욜로 카드빚 정리", tag: ["frugal"] },
    { l: "다음 달의 내가", img: "card", fx: { loan: 3e7, s: { mental: -4 } }, x: "빚이 빚을 낳는다.", log: "카드빚을 미룸", tag: ["risky"] },
  ]}),

  // ── 골프장 회장
  C({ id: "t_golf_chairman", t: "골프장의 인연", q: "골프장에서 같은 조가 된 노신사가 알고 보니 중견기업 회장이었다. 내 이야기를 마음에 들어 한다.", c: [
    { l: "스카우트 수락", img: "golf", fx: { job: "consultant", sal: 1.6, s: { rep: 5 } }, x: "회장 직속 전략실장이 됐다.", log: "골프장에서 만난 회장에게 스카우트" },
    { l: "투자 유치 요청", img: "money", req: { f: ["founder"] }, fx: { ax: { biz: 3 }, s: { rep: 3 } }, x: "회장이 내 회사에 투자했다.", log: "골프장에서 투자 유치", tag: ["biz"] },
    { l: "좋은 인연으로", img: "golf", fx: { s: { charm: 2 }, f: ["network"] }, x: "명함만 주고받았다.", log: "골프장 인연" },
  ]}),

  // ── 꼬마빌딩 임차인
  C({ id: "t_building_tenant", t: "1층 임차인", q: "꼬마빌딩 1층 임차인이 바뀐다는 연락이 왔다.", c: [
    { l: "누가 들어오나 본다", img: "building", r: { p: 0.5, st: "luck", win: { ax: { re: 1.4 }, side: 3e7, x: "대형 커피 프랜차이즈 입점! 건물 가치가 뛰었다." }, lose: { side: -3e7, s: { mental: -4 }, x: "1년째 공실…" } }, log: "꼬마빌딩 1층 임차인 변경", tag: ["re"] },
  ]}),

  // ── 미술품 위작
  C({ id: "t_art_verdict", t: "감정 결과", q: "사 두었던 미술품의 정밀 감정 결과가 나왔다.", c: [
    { l: "봉투를 연다", img: "brush", r: { p: 0.5, st: "luck", win: { m: 5e8, x: "작가 미공개 진품! 감정가 5억." }, lose: { m: -8e7, s: { mental: -5 }, x: "위작이었다." } }, log: "미술품 감정 결과", tag: ["risky"] },
  ]}),

  // ── 장학재단 보답
  C({ id: "t_scholar_return", t: "장학생의 편지", q: "예전에 강연에서 만나 장학금을 받게 도와준 아이가 세계적인 과학자가 되어 편지를 보냈다.", c: [
    { l: "편지를 읽는다", img: "mail", fx: { s: { happy: 10, rep: 8 } }, x: "'선생님 덕분에 꿈을 이뤘습니다.' 눈물이 났다.", log: "장학생이 세계적 과학자가 됨" },
  ]}),

  // ── 카투사 선임
  C({ id: "t_army_buddy", age: [23, 50], t: "군대 선임", q: "군대에서 매일 같이 행정반을 지키던 선임이 재벌 3세였다. 자기 회사로 오라고 한다.", c: [
    { l: "입사", img: "briefcase", fx: { job: "big_corp", sal: 1.3, s: { rep: 3 } }, x: "선임 덕에 고속 승진 코스.", log: "군대 선임 회사에 입사" },
    { l: "인맥으로만", img: "heart", fx: { f: ["network"], s: { charm: 2 } }, x: "가끔 소주 한잔하는 사이.", log: "군대 선임과 인맥 유지" },
  ]}),

  // ── 교환학생 친구
  C({ id: "t_exchange_friend", age: [24, 55], t: "외국 친구", q: "교환학생 시절 룸메이트가 실리콘밸리 창업자가 되어 한국 지사장을 제안했다.", c: [
    { l: "한국 지사장", img: "globe", fx: { job: "startup_ceo", sal: 3, inv: { biz: 0.1 } }, r: { p: 0.5, win: { ax: { biz: 6 }, x: "회사가 나스닥에 상장했다!" }, lose: { sal: 0.5, x: "한국 시장 철수." } }, log: "외국 친구 회사 한국 지사장", tag: ["global", "risky"] },
    { l: "거절", img: "heart", fx: { s: { mental: 1 } }, x: "지금 자리가 좋다.", log: "지사장 제안 거절" },
  ]}),

  // ── 창업 실패 교훈
  C({ id: "t_startup_lesson", age: [22, 60], t: "실패의 가치", q: "대학 때 망한 창업 경험을 본 대기업 신사업팀이 스카우트 제의를 했다.", c: [
    { l: "합류", img: "briefcase", fx: { job: "big_corp", sal: 1.25, s: { rep: 3 } }, x: "실패가 최고의 스펙이 됐다.", log: "창업 실패 경험으로 신사업팀 합류" },
    { l: "다시 창업", img: "rocket", fx: { job: "startup_ceo", inv: { biz: 0.3 }, f: ["founder"] }, r: { p: 0.45, st: "grit", win: { ax: { biz: 5 }, x: "두 번째는 달랐다. 투자 유치 성공!" }, lose: { ax: { biz: 0.3 }, x: "또 실패. 하지만 포기하지 않는다." } }, log: "재창업", tag: ["biz", "risky"] },
  ]}),

  // ── 배달 라이더 앱
  C({ id: "t_rider_app", t: "라이더의 아이디어", q: "배달하며 느낀 불편함으로 만든 앱 기획서가 공모전 대상을 받았다.", c: [
    { l: "창업", img: "rocket", fx: { job: "startup_ceo", inv: { biz: 0.2 }, f: ["founder"] }, r: { p: 0.4, st: "sense", win: { ax: { biz: 6 }, x: "라이더 커뮤니티 앱이 대박!" }, lose: { ax: { biz: 0.3 }, x: "대기업이 비슷한 서비스를 냈다." } }, log: "라이더 경험으로 앱 창업", tag: ["biz", "tech"] },
    { l: "상금만 받는다", img: "money", fx: { m: 2e7 }, x: "상금 2000만원.", log: "앱 공모전 상금" },
  ]}),

  // ── 첫 월급 명품
  C({ id: "t_luxury_resell", t: "명품의 배신(?)", q: "첫 월급으로 산 명품 지갑, 그 브랜드가 가격을 3번 올렸다. 중고가가 산 값보다 비싸다.", c: [
    { l: "리셀", img: "bag", fx: { m: 4e6 }, x: "샤테크 성공.", log: "첫 명품 리셀로 수익", tag: ["invest"] },
    { l: "계속 쓴다", img: "bag", fx: { s: { happy: 2 } }, x: "추억이 담긴 지갑.", log: "첫 명품을 계속 사용" },
  ]}),

  // ── 첫 월급 미국주식
  C({ id: "t_first_salary_stock", t: "첫 월급 주식", q: "첫 월급으로 산 미국 주식이 AI 붐을 타고 날아올랐다.", c: [
    { l: "익절", img: "chart_up", fx: { ax: { stock: 2.5 }, sell: { stock: 0.5 }, s: { happy: 5 } }, x: "1주가 10배.", log: "첫 월급 주식 10배", tag: ["invest"] },
    { l: "평생 보유", img: "chart_up", fx: { ax: { stock: 2.5 }, f: ["stock_holder"] }, x: "손자에게 물려줄 주식.", log: "첫 월급 주식 평생 보유", tag: ["invest"] },
  ]}),

  // ── 캥거루 → 부모님 집 재개발
  C({ id: "t_parents_redevelop", t: "부모님 집", q: "같이 살던 부모님 집이 재개발 구역으로 지정됐다. 부모님이 지분을 증여해 주신다고 한다.", c: [
    { l: "감사히 받는다", img: "house", fx: { m: 2e8, s: { happy: 5 }, f: ["own_home"] }, x: "새 아파트 입주권이 생겼다.", log: "부모님 집 재개발 지분 증여", tag: ["re"] },
    { l: "부모님 노후에", img: "heart", fx: { s: { happy: 6, rep: 2 } }, x: "부모님 노후 자금으로.", log: "재개발 이익을 부모님 노후에" },
  ]}),

  // ── 아기 모델 레트로 밈
  C({ id: "t_baby_ad_retro", age: [18, 85], t: "레트로 광고", q: "아기 때 찍은 분유 광고가 '레트로 감성'으로 재조명! 그 회사가 30년 기념 광고에 다시 섭외했다.", c: [
    { l: "출연", img: "mic", fx: { m: 3e7, s: { rep: 5, charm: 3 } }, x: "'그 아기가 이렇게 컸다' 화제.", log: "아기 광고 30년 만의 재출연", tag: ["fame"] },
    { l: "거절", img: "heart", fx: {}, x: "그때의 나는 그때로.", log: "레트로 광고 거절" },
  ]}),

  // ── VIP 조리원 동기
  C({ id: "t_vip_moms", t: "조리원 동기", q: "엄마의 VIP 조리원 동기 모임에서 비상장 바이오 회사 투자 정보가 돌았다.", c: [
    { l: "엄마가 투자", img: "money", r: { p: 0.4, win: { m: 2e8, x: "신약 승인으로 대박!" }, lose: { m: -8e7, x: "임상 실패…" } }, log: "조리원 동기 정보로 투자", tag: ["invest", "risky"] },
    { l: "패스", img: "shield", fx: {}, x: "엄마가 신중했다.", log: "조리원 투자 정보 패스", tag: ["safe"] },
  ]}),

  // ── 할머니 집
  C({ id: "t_grandma_will", age: [18, 85], t: "할머니의 유언", q: "어릴 때 나를 키워주신 할머니가 돌아가시며 손주 몫을 따로 남기셨다.", c: [
    { l: "할머니 집을 물려받는다", img: "house", fx: { m: 1e8, s: { mental: 3 }, f: ["own_home"] }, x: "할머니 냄새가 나는 집.", log: "할머니께 집을 물려받음", tag: ["family"] },
    { l: "형제와 나눈다", img: "heart", fx: { m: 4e7, s: { happy: 4, rep: 2 } }, x: "공평하게.", log: "할머니 유산을 형제와 나눔", tag: ["family"] },
  ]}),

  // ── 동아리 인맥
  C({ id: "t_club_cofounder", age: [23, 50], t: "동아리 단톡방", q: "대학 동아리 단톡방에 '창업할 사람 구함'. 동아리 회장이 시리즈 A를 받았다.", c: [
    { l: "합류", img: "rocket", fx: { job: "startup_dev", sal: 1.2, inv: { biz: 0.1 }, f: ["stock_option"] }, r: { p: 0.4, win: { ax: { biz: 8 }, m: 2e8, x: "상장 대박! 스톡옵션 2억." }, lose: { ax: { biz: 0.2 }, x: "피봇만 4번째." } }, log: "동아리 회장 스타트업 합류", tag: ["biz", "risky"] },
    { l: "응원", img: "heart", fx: {}, x: "단톡방 이모티콘만.", log: "동아리 창업 응원" },
  ]}),

  // ── 공무원
  C({ id: "t_civil_twist", t: "공무원 10년", q: "인사 발표가 났다.", c: [
    { l: "확인한다", img: "briefcase", r: { p: 0.55, st: "rep", win: { sal: 1.2, s: { rep: 4 }, x: "특별 승진! 최연소 과장." }, lose: { s: { mental: -4 }, x: "섬 지역 발령. 3년간 배 타고 출근." } }, log: "공무원 인사 발표" },
  ]}),

  // ── 의사
  C({ id: "t_doctor_twist", t: "병원 소식", q: "병원 원무과에서 급히 찾는다.", c: [
    { l: "가 본다", img: "hospital", r: { p: 0.5, st: "int", win: { m: 2e8, s: { rep: 8 }, x: "내가 개발한 수술법이 특허 등록! 기술료 2억." }, lose: { m: -1e8, s: { mental: -6 }, x: "의료 소송에 휘말렸다." } }, log: "병원에 큰일이 생김" },
  ]}),

  // ── 유튜버
  C({ id: "t_youtuber_twist", t: "채널 알림", q: "채널에 낯선 알림이 왔다.", c: [
    { l: "확인", img: "phone", r: { p: 0.5, st: "charm", win: { m: 3e8, s: { rep: 6 }, x: "글로벌 브랜드 1년 독점 계약! 3억." }, lose: { sal: 0.3, s: { mental: -6 }, x: "저작권 경고 3회로 채널 정지…" } }, log: "유튜브 채널에 큰일" },
  ]}),

  // ── 코인 몰빵 후
  C({ id: "t_coin_fate", t: "코인 알림", q: "새벽 3시, 코인 거래소 앱 알림이 울렸다.", c: [
    { l: "앱을 연다", img: "coin", r: { p: 0.45, st: "luck", win: { ax: { coin: 5 }, s: { happy: 6 }, x: "보유 코인이 대형 거래소 상장! 5배 폭등." }, lose: { ax: { coin: 0.05 }, s: { mental: -8 }, x: "거래소 해킹. 자산 95% 증발." } }, log: "새벽의 코인 알림", tag: ["coin", "risky"] },
  ]}),

  // ── 개별 성장주 CEO
  C({ id: "t_ceo_classmate", t: "주주총회", q: "투자한 회사 주주총회에 갔더니 단상 위 CEO가 고등학교 짝꿍이다.", c: [
    { l: "아는 척한다", img: "chart_up", fx: { ax: { stock: 1.3 }, f: ["network"] }, x: "짝꿍이 경영 비전을 따로 설명해줬다. 더 샀다.", log: "투자한 회사 CEO가 고교 짝꿍", tag: ["invest"] },
    { l: "조용히 나온다", img: "shield", fx: { s: { mental: 1 } }, x: "투자는 투자일 뿐.", log: "주주총회에서 조용히 나옴" },
  ]}),

  // ── 친구 회사
  C({ id: "t_friend_company_fate", t: "친구 회사 뉴스", q: "투자했던 친구 회사 이름이 경제 뉴스 1면에 올랐다.", c: [
    { l: "기사를 읽는다", img: "news", r: { p: 0.45, st: "luck", win: { m: 4e8, x: "코스닥 상장! 엔젤 지분이 4억이 됐다." }, lose: { m: -1e7, s: { mental: -4 }, x: "대표 횡령으로 압수수색…" } }, log: "투자한 친구 회사 뉴스", tag: ["invest"] },
  ]}),

  // ── 해외 이민
  C({ id: "t_emigrant_land", t: "이민 10년", q: "이민 가서 산 동네 땅이 신도시 부지로 지정됐다.", c: [
    { l: "판다", img: "globe", fx: { m: 3e8 }, x: "해외에서 부동산 대박.", log: "이민 간 곳 땅값 폭등", tag: ["re"] },
    { l: "보유", img: "house", fx: { inv: { re: 0.2 }, ax: { re: 1.3 } }, x: "더 오를 거라 믿는다.", log: "해외 땅 보유" },
  ]}),

  // ── 자서전 드라마
  C({ id: "t_memoir_drama", t: "자서전의 운명", q: "내가 쓴 책을 읽은 드라마 PD가 판권을 사고 싶다고 한다.", c: [
    { l: "판권 판매", img: "mic", fx: { m: 2e8, s: { rep: 8, happy: 6 } }, x: "내 인생이 드라마가 된다.", log: "자서전 드라마 판권 판매", tag: ["fame"] },
  ]}),

  // ── 보이스피싱 범인 검거
  C({ id: "t_phishing_caught", t: "범인 검거", q: "노후자금을 가져간 사기 조직이 검거됐다는 경찰 연락이 왔다.", c: [
    { l: "피해금 환수 신청", img: "shield", r: { p: 0.5, win: { m: 5e7, x: "피해금 대부분을 돌려받았다." }, lose: { m: 5e6, x: "일부만 돌아왔다." } }, log: "사기 피해금 환수" },
  ]}),

  // ── 길고양이
  C({ id: "t_lucky_cat", t: "행운의 고양이", q: "데려온 길고양이가 매일 밤 같은 곳을 긁는다. 벽지를 뜯어 보니…", c: [
    { l: "벽을 열어본다", img: "cat", r: { p: 0.35, st: "luck", win: { m: 5e7, x: "전 집주인이 숨겨둔 금괴가 나왔다! (신고 후 보상금)" }, lose: { m: -3e6, x: "곰팡이였다. 수리비만." } }, log: "고양이가 긁던 벽 속의 비밀", tag: ["risky"] },
  ]}),

  // ── 상황형 반전 (조건만 맞으면 돌발로 등장)
  T({ id: "t_company_scandal", t: "회사 분식회계", q: "다니는 회사의 분식회계가 터졌다. 주가 -60%, 구조조정 예고.", age: [25, 60], req: { any: ["big_corp", "semicon", "banker"] }, w: 3, c: [
    { l: "선제 이직", img: "briefcase", fx: { sal: 0.95 }, x: "빠르게 탈출했다.", log: "분식회계 터진 회사에서 이직", tag: ["safe"] },
    { l: "버티며 자사주 줍기", img: "chart_down", fx: { inv: { stock: 0.2 } }, r: { p: 0.45, win: { ax: { stock: 2 }, x: "회사가 살아났다! 바닥에서 산 주식 2배." }, lose: { ax: { stock: 0.4 }, job: null, x: "결국 상장폐지. 일자리도 잃었다." } }, log: "분식회계 회사에서 버팀", tag: ["risky"] },
  ]}),
  T({ id: "t_hometown_factory", t: "고향의 변신", q: "고향 시골 마을에 대기업 반도체 공장이 들어선다는 발표!", age: [20, 75], req: { any: ["rural", "farm", "island", "local"] }, w: 3, c: [
    { l: "부모님 땅을 지킨다", img: "factory", fx: { m: 1.5e8, s: { happy: 5 } }, x: "보상금과 땅값 상승.", log: "고향에 반도체 공장 유치", tag: ["re"] },
    { l: "고향으로 돌아가 사업", img: "store", fx: { inv: { biz: 0.2 } }, r: { p: 0.55, win: { ax: { biz: 3 }, x: "공장 앞 식당이 대박!" }, lose: { ax: { biz: 0.5 }, x: "경쟁 가게가 너무 많다." } }, log: "고향으로 돌아가 사업", tag: ["biz"] },
  ]}),
  T({ id: "t_dad_hidden_stock", t: "아버지의 서랍", q: "부도났던 아버지의 낡은 서랍에서 30년 전 주권 증서가 나왔다.", age: [20, 70], req: { any: ["debt_family", "poor"] }, w: 3, c: [
    { l: "증권사에 확인", img: "news", r: { p: 0.4, st: "luck", win: { m: 2e8, x: "지금은 대기업이 된 회사 주식! 2억." }, lose: { m: 1e5, x: "상장폐지된 회사였다." } }, log: "아버지가 남긴 주권 발견", tag: ["invest"] },
  ]}),
  T({ id: "t_uncle_usa", t: "미국의 큰아버지", q: "연락 끊긴 큰아버지가 미국에서 돌아가시며 유일한 상속인으로 나를 지정했다.", age: [25, 75], w: 1.5, c: [
    { l: "상속받는다", img: "globe", r: { p: 0.5, win: { m: 6e8, x: "LA 세탁소 체인 6억!" }, lose: { m: -5e7, x: "의료비 빚까지 상속됐다." } }, log: "미국 큰아버지의 유산", tag: ["risky"] },
    { l: "한정승인", img: "shield", fx: { m: 5e7 }, x: "빚을 넘지 않는 선에서.", log: "큰아버지 유산 한정승인", tag: ["safe"] },
  ]}),
  T({ id: "t_chaebol_probe", t: "비자금 수사", q: "할아버지 그룹이 비자금 수사를 받는다. 내 명의 계좌도 조사 대상이다.", age: [20, 70], req: { f: ["chaebol"] }, w: 2, c: [
    { l: "자진 신고", img: "gavel", fx: { mp: -0.2, s: { rep: 5 } }, x: "깨끗하게 정리했다.", log: "재벌가 비자금 자진 신고", tag: ["safe"] },
    { l: "버틴다", img: "skull", r: { p: 0.5, win: { x: "무혐의." }, lose: { mp: -0.4, s: { rep: -15 }, x: "추징금 폭탄과 언론 뭇매." } }, log: "비자금 수사를 버팀", tag: ["risky"] },
  ]}),
  T({ id: "t_identity_theft", t: "명의 도용", q: "모르는 대출 독촉장이 왔다. 누군가 내 명의를 도용했다.", age: [20, 80], w: 1.5, c: [
    { l: "경찰 신고", img: "shield", r: { p: 0.7, win: { x: "범인을 잡고 대출을 무효화했다." }, lose: { m: -3e7, x: "일부 빚을 떠안았다." } }, log: "명의 도용 피해 신고" },
  ]}),
  T({ id: "t_old_teacher", t: "은사의 부탁", q: "초등학교 담임 선생님이 학교 근처 땅을 싸게 넘기겠다고 하신다. 노후 자금이 필요하시단다.", age: [30, 65], w: 1.5, c: [
    { l: "시세대로 산다", img: "house", fx: { m: -1e8 }, r: { p: 0.5, win: { m: 2.5e8, s: { rep: 5 }, x: "학교 옆 재개발로 땅값이 올랐다." }, lose: { m: 9e7, x: "그대로였지만 선생님은 기뻐하셨다." } }, log: "은사의 땅을 매입", tag: ["re"] },
    { l: "그냥 돕는다", img: "heart", fx: { m: -1e7, s: { happy: 6, rep: 4 } }, x: "선생님께 1000만원을 드렸다.", log: "은사를 도움" },
  ]}),
  T({ id: "t_genealogy", t: "족보의 비밀", q: "족보를 정리하다 조상님 명의의 땅이 아직 남아 있다는 걸 알게 됐다.", age: [25, 80], w: 1.5, c: [
    { l: "조상 땅 찾기 신청", img: "scroll", r: { p: 0.4, st: "luck", win: { m: 1.5e8, x: "세종시 땅 3필지를 찾았다!" }, lose: { m: -3e6, x: "이미 국가에 귀속된 땅이었다." } }, log: "조상 땅 찾기", tag: ["re"] },
  ]}),
  T({ id: "t_viral_review", t: "별점 하나", q: "무심코 쓴 식당 리뷰 때문에 그 식당 사장님이 찾아왔다.", age: [15, 70], w: 1.5, c: [
    { l: "사과한다", img: "heart", fx: { s: { charm: 3 }, f: ["kind_heart"] }, x: "사장님과 친해져 단골이 됐다.", log: "식당 리뷰로 사장님과 화해" },
    { l: "리뷰를 지킨다", img: "phone", r: { p: 0.5, win: { s: { rep: 4 }, x: "솔직 리뷰어로 유명해졌다." }, lose: { m: -5e6, x: "명예훼손으로 고소당했다." } }, log: "식당 리뷰 논란", tag: ["risky"] },
  ]}),
];

/*
 * 성향별 범용 반전 — 해당 태그의 선택을 하면 일정 확률로 나중에 예약된다 (game.ts TAG_TWISTS).
 * "예전에 했던 그 선택"이 돌아오는 이야기라 어떤 인생에도 붙는다.
 */
export const TAG_TWIST_EVENTS: GameEvent[] = [
  C({ id: "tg_invest_1", age: [15, 85], t: "잊었던 계좌", q: "몇 년 전 투자해 놓고 잊었던 계좌에서 '휴면 해제' 안내 문자가 왔다.", c: [
    { l: "로그인해 본다", img: "chart_up", r: { p: 0.6, st: "luck", win: { m: 6e7, x: "그사이 3배가 되어 있었다!" }, lose: { m: 2e6, x: "수수료만 빠져나가 있었다." } }, log: "잊었던 투자 계좌 발견", tag: ["invest"] },
  ]}),
  C({ id: "tg_invest_2", age: [22, 85], t: "투자의 부메랑", q: "예전에 투자를 권했던 사람이 '네 덕분에 집 샀다'며 고마움의 표시를 하겠다고 한다.", c: [
    { l: "받는다", img: "gift", fx: { m: 2e7, s: { happy: 3 } }, x: "명품 시계와 봉투.", log: "투자 조언의 보답" },
    { l: "사양한다", img: "heart", fx: { s: { rep: 4 }, f: ["network"] }, x: "평판이 올랐다.", log: "투자 보답을 사양" },
  ]}),
  C({ id: "tg_coin_1", age: [18, 85], t: "코인의 망령", q: "예전에 거래하던 거래소가 파산 정리 절차를 끝내고 남은 자산을 돌려준다고 한다.", c: [
    { l: "코인으로 받는다", img: "coin", r: { p: 0.5, win: { m: 5e7, x: "그사이 코인이 올라 대박!" }, lose: { m: 3e6, x: "쥐꼬리만큼." } }, log: "파산 거래소 자산 환급 (코인)", tag: ["coin", "risky"] },
    { l: "현금으로 받는다", img: "money", fx: { m: 1e7 }, x: "확정 1000만원.", log: "파산 거래소 자산 환급 (현금)", tag: ["safe"] },
  ]}),
  C({ id: "tg_coin_2", age: [20, 85], t: "세무서 편지", q: "예전 코인 수익에 대한 세금 신고 누락 안내문이 왔다.", c: [
    { l: "성실 납부", img: "mail", fx: { m: -1.5e7 }, x: "가산세까지 냈다.", log: "코인 세금 추징" },
    { l: "이의 신청", img: "gavel", r: { p: 0.5, win: { x: "손실분 공제로 세금이 0원!" }, lose: { m: -2.5e7, x: "가산세가 더 붙었다." } }, log: "코인 세금 이의 신청", tag: ["risky"] },
  ]}),
  C({ id: "tg_re_1", age: [20, 85], t: "그 동네", q: "예전에 살았던(혹은 샀던) 동네에 대형 쇼핑몰 착공 소식.", c: [
    { l: "그 동네에 다시 투자", img: "house", fx: { inv: { re: 0.2 } }, r: { p: 0.55, st: "sense", win: { ax: { re: 1.4 }, x: "쇼핑몰 효과로 집값 상승!" }, lose: { ax: { re: 0.9 }, x: "착공이 무기한 연기됐다." } }, log: "예전 동네 재투자", tag: ["re"] },
    { l: "추억만", img: "heart", fx: { s: { happy: 2 } }, x: "그때 살 걸…", log: "예전 동네 소식을 들음" },
  ]}),
  C({ id: "tg_re_2", age: [25, 85], t: "등기부 등본", q: "예전 부동산 거래에서 서류 하나가 잘못된 게 발견됐다.", c: [
    { l: "법무사에게 맡김", img: "scroll", fx: { m: -5e6 }, x: "깔끔하게 정리.", log: "부동산 서류 오류 정리", tag: ["safe"] },
    { l: "그냥 둔다", img: "skull", r: { p: 0.5, win: { x: "아무 일도 없었다." }, lose: { m: -6e7, x: "소유권 소송에 휘말렸다." } }, log: "부동산 서류 오류 방치", tag: ["risky"] },
  ]}),
  C({ id: "tg_biz_1", age: [25, 80], t: "옛 거래처", q: "예전 사업할 때 거래하던 업체가 대기업에 인수되면서 협력사로 나를 추천했다.", c: [
    { l: "협력사 계약", img: "briefcase", fx: { side: 2.4e7, s: { rep: 3 } }, x: "안정적인 납품 계약.", log: "옛 거래처 덕에 대기업 협력사", tag: ["biz"] },
  ]}),
  C({ id: "tg_biz_2", age: [25, 85], t: "미수금", q: "예전에 받지 못한 사업 대금을 회수할 기회가 생겼다.", c: [
    { l: "소송", img: "gavel", r: { p: 0.6, win: { m: 4e7, x: "전액 회수!" }, lose: { m: -5e6, x: "상대가 파산했다." } }, log: "사업 미수금 소송" },
    { l: "합의", img: "money", fx: { m: 1.5e7 }, x: "절반이라도.", log: "사업 미수금 합의" },
  ]}),
  C({ id: "tg_edu_1", age: [22, 80], t: "그때 그 공부", q: "예전에 열심히 했던 공부가 갑자기 쓸모 있어졌다. 관련 분야 강사 제의가 들어왔다.", c: [
    { l: "주말 강의", img: "book", fx: { side: 1.2e7, s: { rep: 3 } }, x: "부수입이 생겼다.", log: "옛 공부로 강사 부업", tag: ["edu"] },
    { l: "책으로 낸다", img: "book", r: { p: 0.35, st: "int", win: { m: 5e7, x: "수험서 베스트셀러!" }, lose: { m: -3e6, x: "초판도 안 팔렸다." } }, log: "옛 공부로 책 출간", tag: ["edu"] },
  ]}),
  C({ id: "tg_edu_2", age: [20, 70], t: "옛 선생님", q: "예전 선생님이 나를 기억하고 좋은 자리를 추천해 주셨다.", c: [
    { l: "추천받은 곳으로", img: "briefcase", fx: { sal: 1.15, s: { happy: 3 } }, x: "선생님 덕분에 연봉이 올랐다.", log: "옛 선생님의 추천" },
  ]}),
  C({ id: "tg_fame_1", age: [12, 85], t: "알고리즘의 선택", q: "예전에 올린 영상이 몇 년 만에 알고리즘을 타고 역주행 중이다.", c: [
    { l: "후속 영상", img: "phone", r: { p: 0.5, st: "charm", win: { m: 4e7, side: 6e6, f: ["creator"], x: "역주행 성공! 구독자 폭증." }, lose: { s: { mental: -1 }, x: "후속작은 반응이 없었다." } }, log: "옛 영상 역주행", tag: ["fame"] },
  ]}),
  C({ id: "tg_fame_2", age: [15, 85], t: "과거 발언", q: "예전에 SNS에 쓴 글이 캡처되어 돌기 시작했다.", c: [
    { l: "해명", img: "mic", r: { p: 0.55, st: "charm", win: { s: { rep: 4 }, x: "오히려 진정성 있다는 평." }, lose: { s: { rep: -8 }, sal: 0.9, x: "논란이 커졌다." } }, log: "과거 SNS 글 논란", tag: ["fame"] },
    { l: "침묵", img: "shield", fx: { s: { mental: -2 } }, x: "시간이 해결해 줬다.", log: "과거 SNS 글 논란에 침묵" },
  ]}),
  C({ id: "tg_family_1", age: [25, 85], t: "가족의 보답", q: "예전에 가족을 도왔던 일을 형제가 잊지 않고 있었다. 사업이 잘돼 지분을 나눠 주겠단다.", c: [
    { l: "받는다", img: "gift", fx: { m: 5e7, s: { happy: 5 } }, x: "가족이 최고다.", log: "형제에게 지분을 받음", tag: ["family"] },
  ]}),
  C({ id: "tg_family_2", age: [20, 85], t: "가족 단톡방", q: "가족 단톡방에 '긴급회의' 공지가 떴다.", c: [
    { l: "들어가 본다", img: "phone", r: { p: 0.5, st: "luck", win: { m: 8e7, x: "부모님이 땅을 팔아 자식들에게 미리 나눠 주셨다." }, lose: { m: -3e7, x: "부모님 병원비 분담 회의였다." } }, log: "가족 긴급회의", tag: ["family"] },
  ]}),
  C({ id: "tg_risky_1", age: [18, 85], t: "그때의 도박", q: "예전에 무모하게 했던 선택이 다시 화제다. 결과가 이제야 나온다.", c: [
    { l: "결과 확인", img: "dice", r: { p: 0.5, st: "luck", win: { m: 1e8, s: { happy: 6 }, x: "그 도박이 대박으로 돌아왔다!" }, lose: { m: -5e7, s: { mental: -4 }, x: "그때의 대가를 이제 치른다." } }, log: "예전 도박의 결과", tag: ["risky"] },
  ]}),
  C({ id: "tg_risky_2", age: [22, 85], t: "보증서의 기억", q: "기억도 안 나는 옛날 계약서 한 장 때문에 연락이 왔다.", c: [
    { l: "변호사 상담", img: "gavel", fx: { m: -3e6 }, r: { p: 0.6, win: { m: 3e7, x: "오히려 받을 돈이 있었다!" }, lose: { m: -2e7, x: "책임이 남아 있었다." } }, log: "옛 계약서 분쟁" },
  ]}),
  C({ id: "tg_frugal_1", age: [20, 85], t: "티끌 모아", q: "예전부터 아껴 모은 습관을 알게 된 은행이 VIP 금리를 제안했다.", c: [
    { l: "특판 예금", img: "piggy", fx: { m: 1e7, s: { mental: 2 } }, x: "이자만 1000만원.", log: "짠테크 습관으로 특판 금리", tag: ["safe"] },
  ]}),
  C({ id: "tg_happy_1", age: [18, 75], t: "행복의 이자", q: "예전에 즐겁게 했던 일로 만난 친구가 인생 동업자가 되자고 한다.", c: [
    { l: "함께한다", img: "rocket", fx: { inv: { biz: 0.15 } }, r: { p: 0.45, win: { ax: { biz: 4 }, x: "좋아하는 일이 돈이 됐다!" }, lose: { ax: { biz: 0.5 }, x: "친구와 일하는 건 어려웠다." } }, log: "취미 친구와 동업", tag: ["biz"] },
    { l: "친구로 남는다", img: "heart", fx: { s: { happy: 4 } }, x: "우정을 지켰다.", log: "취미 친구와 우정 유지" },
  ]}),
];

/** 태그 → 범용 반전 후보 */
export const TAG_TWISTS: Record<string, string[]> = {
  invest: ["tg_invest_1", "tg_invest_2"],
  coin: ["tg_coin_1", "tg_coin_2"],
  re: ["tg_re_1", "tg_re_2"],
  biz: ["tg_biz_1", "tg_biz_2"],
  edu: ["tg_edu_1", "tg_edu_2"],
  fame: ["tg_fame_1", "tg_fame_2"],
  family: ["tg_family_1", "tg_family_2"],
  risky: ["tg_risky_1", "tg_risky_2"],
  frugal: ["tg_frugal_1"],
  happy: ["tg_happy_1"],
};
