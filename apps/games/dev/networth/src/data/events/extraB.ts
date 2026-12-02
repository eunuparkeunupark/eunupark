import type { GameEvent } from "../../engine/types";

// 추가 이벤트 팩 B — 챕터 6~10 (청소년 ~ 사회 초년생)
export const EXTRA_B: Record<number, GameEvent[]> = {
  6: [
    { id: "x06_school_trip_abroad", t: "해외 수학여행", q: "학교에서 일본 수학여행을 간다. 참가비 150만원.", c: [
      { l: "간다", fx: { m: -1.5e6, s: { charm: 2, happy: 4 } }, x: "도쿄 타워 앞에서 단체 사진.", log: "일본 수학여행", tag: ["global"] },
      { l: "안 간다", fx: { m: 1.5e6, s: { happy: -2 } }, x: "학교에 남아 자습.", log: "수학여행 불참", tag: ["frugal"] },
    ]},
    { id: "x06_idol_fan", t: "덕질", q: "아이돌에 빠졌다. 앨범·굿즈가 끝이 없다.", c: [
      { l: "올인 덕질", fx: { m: -3e6, s: { happy: 6, int: -2 } }, x: "콘서트 1열 성공!", log: "아이돌 덕질 올인", tag: ["luxury", "happy"] },
      { l: "굿즈 리셀", r: { p: 0.5, st: "sense", win: { m: 3e6, s: { sense: 3 }, f: ["reseller"], x: "한정판 포카로 300만원 수익." }, lose: { m: -1e6, x: "가격이 떨어졌다." } }, log: "아이돌 굿즈 리셀", tag: ["biz"] },
      { l: "적당히", fx: { s: { happy: 2 } }, x: "음원만 스트리밍.", log: "적당한 팬 활동" },
    ]},
    { id: "x06_class_rank", t: "전교 등수", q: "기말고사에서 전교 10등 안에 들 기회다.", c: [
      { l: "올인", fx: { s: { int: 3, health: -2 } }, r: { p: 0.45, st: "int", win: { s: { rep: 4 }, f: ["good_record"], x: "전교 3등!" }, lose: { s: { mental: -2 }, x: "전교 14등. 아쉽다." } }, log: "전교 10등 도전", tag: ["edu"] },
      { l: "밸런스", fx: { s: { int: 1, happy: 2 } }, x: "중간 정도면 만족.", log: "공부와 놀기의 밸런스" },
    ]},
    { id: "x06_part_time_cafe", t: "주말 알바", q: "중학생도 할 수 있는 주말 알바를 찾았다.", c: [
      { l: "카페 알바", fx: { m: 2e6, s: { charm: 2, grit: 2, int: -1 } }, x: "라테 아트를 배웠다.", log: "중학생 때 카페 알바", tag: ["frugal"] },
      { l: "공부", fx: { s: { int: 2 } }, x: "알바는 나중에.", log: "알바 대신 공부", tag: ["edu"] },
    ]},
    { id: "x06_school_violence_witness", t: "목격자", q: "친구가 금품을 뺏기는 걸 목격했다.", c: [
      { l: "신고한다", fx: { s: { rep: 3, mental: 2 }, f: ["kind_heart"] }, x: "용기 있는 행동이었다.", log: "학교 폭력을 신고함" },
      { l: "외면", fx: { s: { mental: -3 } }, x: "오래도록 마음에 남았다.", log: "학교 폭력을 외면함" },
    ]},
    { id: "x06_vision_board", t: "꿈 목록", q: "진로 수업에서 '10년 후 나'를 써야 한다.", c: [
      { l: "CEO", fx: { s: { sense: 2, grit: 2 }, f: ["dream_ceo"] }, x: "\"30살에 회사를 차린다.\"", log: "꿈: CEO", tag: ["biz"] },
      { l: "의사", fx: { s: { int: 2 }, f: ["dream_doctor"] }, x: "\"사람을 살리는 의사.\"", log: "꿈: 의사", tag: ["edu"] },
      { l: "건물주", fx: { s: { sense: 3 }, f: ["dream_landlord"] }, x: "선생님이 웃었다.", log: "꿈: 건물주", tag: ["re"] },
      { l: "크리에이터", fx: { s: { charm: 3 }, f: ["dream_creator"] }, x: "\"구독자 100만 유튜버.\"", log: "꿈: 크리에이터", tag: ["fame"] },
    ]},
    { id: "x06_glasses_lasik", t: "외모 고민", q: "외모에 신경 쓰이기 시작했다.", c: [
      { l: "피부과 관리", d: "100만원", fx: { m: -1e6, s: { charm: 3 } }, x: "여드름이 사라졌다.", log: "피부과 관리", tag: ["luxury"] },
      { l: "운동으로", fx: { s: { hp: 3, charm: 2, health: 2 } }, x: "운동이 최고의 관리.", log: "운동으로 외모 관리", tag: ["sports"] },
      { l: "신경 안 씀", fx: { s: { mental: 2 } }, x: "내면이 중요하다.", log: "외모에 신경 쓰지 않음" },
    ]},
    { id: "x06_city_kid_rural", t: "시골 체험", q: "도시 아이들이 우리 마을로 농촌 체험을 왔다.", req: { any: ["rural", "farm"] }, c: [
      { l: "가이드 알바", fx: { m: 5e5, s: { charm: 3 } }, x: "도시 친구들과 인스타 맞팔.", log: "농촌 체험 가이드", tag: ["biz"] },
      { l: "구경만", fx: {}, x: "신기해하는 모습이 신기하다.", log: "농촌 체험 구경" },
    ]},
  ],
  7: [
    { id: "x07_driver_license", t: "운전면허", q: "고3 수능 끝나고 운전면허를 딸까?", c: [
      { l: "따둔다", d: "80만원", fx: { m: -8e5, s: { grit: 1 }, f: ["driver"] }, x: "한 번에 합격!", log: "운전면허 취득" },
      { l: "나중에", fx: {}, x: "대중교통이면 충분.", log: "운전면허 미취득" },
    ]},
    { id: "x07_debate", t: "토론 대회", q: "전국 고교 토론 대회 출전 제의.", req: { any: ["debater", "law_track", "reader"] }, c: [
      { l: "출전", r: { p: 0.45, st: "int", win: { s: { rep: 5, charm: 3 }, f: ["good_record"], x: "전국 우승!" }, lose: { s: { grit: 2 }, x: "8강 탈락." } }, log: "전국 토론 대회 출전", tag: ["edu"] },
      { l: "공부 집중", fx: { s: { int: 2 } }, x: "내신이 먼저.", log: "토론 대회 불참" },
    ]},
    { id: "x07_hagwon_scandal", t: "시험지 유출", q: "학원에서 학교 시험지가 유출됐다는 소문이 돈다.", c: [
      { l: "모른 척 받는다", r: { p: 0.5, win: { s: { int: 2 }, x: "성적이 올랐다. 하지만 찜찜하다." }, lose: { s: { rep: -10, mental: -5 }, x: "적발되어 0점 처리. 생기부에 기록." } }, log: "유출 시험지를 받음", tag: ["risky"] },
      { l: "신고", fx: { s: { rep: 5, mental: 2 } }, x: "정직이 최선.", log: "시험지 유출 신고" },
    ]},
    { id: "x07_mentor", t: "멘토", q: "대학생 멘토링 프로그램에 뽑혔다.", c: [
      { l: "SKY 멘토", fx: { s: { int: 3, grit: 2 } }, x: "공부법이 완전히 바뀌었다.", log: "SKY 대학생 멘토링", tag: ["edu"] },
      { l: "창업가 멘토", fx: { s: { sense: 3, charm: 2 }, f: ["dream_ceo"] }, x: "세상을 보는 눈이 달라졌다.", log: "창업가 멘토링", tag: ["biz"] },
    ]},
    { id: "x07_family_trip", t: "가족 여행", q: "수험생인데 가족 해외여행 계획이 잡혔다.", c: [
      { l: "같이 간다", fx: { m: -3e6, s: { happy: 5, mental: 3, int: -1 } }, x: "숨 돌릴 수 있었다.", log: "고3 가족 여행", tag: ["happy"] },
      { l: "혼자 남아 공부", fx: { s: { int: 3, happy: -3 } }, x: "텅 빈 집에서 공부.", log: "가족 여행 대신 공부", tag: ["edu"] },
    ]},
    { id: "x07_youtube_study", t: "공부 유튜버", q: "공부 브이로그가 갑자기 떴다.", req: { any: ["youtuber_kid", "creator"] }, c: [
      { l: "계속 업로드", fx: { side: 6e6 }, r: { p: 0.5, st: "grit", win: { s: { rep: 4 }, x: "구독자 20만, 성적도 유지." }, lose: { s: { int: -3 }, x: "성적이 떨어졌다." } }, log: "공부 유튜버 활동", tag: ["fame"] },
      { l: "수능 후로 휴식", fx: { s: { int: 2 } }, x: "입시 끝나고 돌아올게요.", log: "유튜브 잠시 중단" },
    ]},
    { id: "x07_scholarship_essay", t: "장학 재단", q: "대기업 장학 재단 고교 장학생 모집.", c: [
      { l: "지원", r: { p: 0.3, st: "int", win: { m: 1.5e7, s: { rep: 4 }, f: ["scholarship", "network"], x: "장학생 선발! 대학 등록금까지 지원." }, lose: { s: { grit: 1 }, x: "서류 탈락." } }, log: "장학 재단 지원", tag: ["edu"] },
      { l: "패스", fx: {}, x: "나와는 거리가 멀다.", log: "장학 재단 미지원" },
    ]},
    { id: "x07_sleep", t: "수면 부족", q: "하루 4시간 자며 공부 중이다.", c: [
      { l: "6시간은 잔다", fx: { s: { health: 4, int: 1 } }, x: "컨디션이 좋아졌다.", log: "수면 6시간 사수", tag: ["health"] },
      { l: "4당5락", fx: { s: { int: 3, health: -5, mental: -3 } }, x: "코피를 쏟았다.", log: "4시간 수면 강행" },
    ]},
  ],
  8: [
    { id: "x08_univ_life_cost", t: "자취방", q: "대학 근처 자취를 할까?", c: [
      { l: "원룸 월세", d: "월 60만원", fx: { m: -1.4e7, s: { happy: 4 }, life: 1.05 }, x: "첫 독립 생활!", log: "대학가 원룸 자취", tag: ["happy"] },
      { l: "기숙사", fx: { m: -4e6, s: { charm: 2 } }, x: "룸메이트와 친해졌다.", log: "대학 기숙사 생활", tag: ["frugal"] },
      { l: "통학", fx: { s: { grit: 2, hp: -1 } }, x: "왕복 3시간 통학.", log: "집에서 통학", tag: ["frugal"] },
    ]},
    { id: "x08_cut_line", t: "추가 합격", q: "예비 번호를 받았다. 추가 합격 전화를 기다린다.", c: [
      { l: "기다린다", r: { p: 0.5, st: "luck", win: { s: { happy: 6, rep: 3 }, f: ["univ_top"], x: "마지막 날 추가 합격 전화!" }, lose: { s: { mental: -3 }, f: ["univ_mid"], x: "전화는 오지 않았다." } }, log: "추가 합격을 기다림", tag: ["risky"] },
      { l: "안정 학교 등록", fx: { f: ["univ_mid"], s: { mental: 2 } }, x: "확실한 쪽을 택했다.", log: "안정 대학 등록", tag: ["safe"] },
    ]},
    { id: "x08_parents_pressure", t: "부모님의 기대", q: "부모님은 의대를 원하지만 나는 다른 꿈이 있다.", req: { any: ["doctor_family", "tiger_parent", "lawyer_family"] }, c: [
      { l: "부모님 뜻대로", fx: { s: { mental: -4, int: 2 } }, x: "꿈을 접고 부모님 길로.", log: "부모님 뜻대로 진로 결정" },
      { l: "내 꿈대로", fx: { s: { happy: 5, grit: 3 }, f: ["own_path"] }, x: "집안이 뒤집혔지만 내 길을 간다.", log: "부모님과 맞서 내 꿈을 택함", tag: ["risky"] },
    ]},
    { id: "x08_orientation", t: "새내기 OT", q: "대학 OT에서 선배들이 술을 권한다.", c: [
      { l: "분위기 맞추기", fx: { s: { charm: 3, health: -2 }, f: ["network"] }, x: "인싸가 되었다.", log: "새내기 OT 인싸" },
      { l: "적당히", fx: { s: { mental: 2 } }, x: "선을 지켰다.", log: "새내기 OT 적당히" },
    ]},
    { id: "x08_scholar_poor", t: "근로 장학생", q: "학교 근로 장학생을 모집한다.", c: [
      { l: "지원", fx: { m: 4e6, s: { grit: 2, rep: 1 } }, x: "도서관 근로로 용돈 해결.", log: "근로 장학생", tag: ["frugal"] },
      { l: "외부 과외", fx: { m: 8e6, s: { int: 1 } }, x: "과외 2개로 짭짤.", log: "대학생 과외 알바" },
    ]},
  ],
  9: [
    { id: "x09_double_major", t: "복수전공", q: "복수전공을 할까?", c: [
      { l: "컴공 복전", fx: { s: { int: 3 }, f: ["coder", "cs_major"] }, x: "문과생 코딩 도전 성공.", log: "컴퓨터공학 복수전공", tag: ["tech"] },
      { l: "경영 복전", fx: { s: { sense: 3 }, f: ["biz_major"] }, x: "취업 시장의 치트키.", log: "경영학 복수전공", tag: ["biz"] },
      { l: "안 한다", fx: { s: { happy: 3 } }, x: "하나라도 잘하자.", log: "복수전공 안 함" },
    ]},
    { id: "x09_internship_big", t: "인턴십", q: "대기업 하계 인턴 합격!", c: [
      { l: "정규직 전환 노림", fx: { s: { grit: 3, health: -1 }, f: ["intern_exp"] }, r: { p: 0.4, st: "charm", win: { f: ["big_corp_offer"], x: "정규직 전환 확정!" }, lose: { x: "전환 실패. 경력만 남았다." } }, log: "대기업 인턴", tag: ["safe"] },
      { l: "스타트업 인턴으로", fx: { s: { sense: 3 }, f: ["intern_exp"] }, x: "작은 회사에서 많은 걸 배웠다.", log: "스타트업 인턴", tag: ["biz"] },
    ]},
    { id: "x09_dating_app", t: "소개팅", q: "친구가 소개팅을 주선해줬다.", c: [
      { l: "나간다", r: { p: 0.5, st: "charm", win: { s: { happy: 5 }, f: ["college_love"], x: "첫눈에 반했다." }, lose: { s: { mental: -1 }, x: "어색한 2시간." } }, log: "소개팅", tag: ["happy"] },
      { l: "거절", fx: { s: { int: 1 } }, x: "지금은 내 일이 먼저.", log: "소개팅 거절" },
    ]},
    { id: "x09_stock_club", t: "투자 동아리", q: "학교 투자 동아리에서 모의 펀드를 운용한다.", c: [
      { l: "운용역 지원", fx: { s: { sense: 5 }, f: ["stock_early"] }, x: "실전 같은 모의 투자.", log: "대학 투자 동아리 운용역", tag: ["invest"] },
      { l: "실전 투자", fx: { inv: { stock: 0.3 } }, r: { p: 0.5, st: "sense", win: { ax: { stock: 1.5 }, x: "실전 수익률 50%!" }, lose: { ax: { stock: 0.7 }, x: "실전은 달랐다." } }, log: "대학생 실전 주식 투자", tag: ["invest", "risky"] },
    ]},
    { id: "x09_travel_backpack", t: "배낭여행", q: "방학에 배낭여행을 떠날까?", c: [
      { l: "남미 3개월", d: "800만원", fx: { m: -8e6, s: { charm: 4, mental: 4, happy: 5 }, f: ["traveler"] }, x: "우유니 사막의 일몰.", log: "남미 배낭여행", tag: ["global", "happy"] },
      { l: "국내 일주", fx: { m: -1e6, s: { happy: 3 } }, x: "자전거 국토 종주.", log: "국내 자전거 일주", tag: ["frugal"] },
    ]},
    { id: "x09_side_coding", t: "외주 개발", q: "코딩 실력으로 외주 프로젝트 제의가 들어왔다.", req: { any: ["coder", "cs_major", "app_dev"] }, c: [
      { l: "수락", fx: { m: 1.5e7, s: { int: 2, health: -2 } }, x: "밤새 코딩. 통장은 두둑.", log: "대학생 외주 개발", tag: ["tech"] },
      { l: "학업 우선", fx: { s: { int: 2 } }, x: "학점이 더 중요하다.", log: "외주 거절" },
    ]},
    { id: "x09_debt_student", t: "학자금 상환", q: "학자금 대출 이자가 쌓인다.", req: { any: ["poor", "debt_family", "scholarship"] }, c: [
      { l: "알바로 조기 상환", fx: { repay: 0.5, s: { grit: 3, int: -1 } }, x: "빚을 절반 줄였다.", log: "학자금 조기 상환", tag: ["frugal"] },
      { l: "취업 후 상환", fx: {}, x: "나중의 내가 갚겠지.", log: "학자금 상환 유예" },
    ]},
  ],
  10: [
    { id: "x10_first_boss", t: "첫 상사", q: "첫 직장 상사가 까다롭다.", req: { job: true }, c: [
      { l: "참고 배운다", fx: { s: { grit: 4, mental: -2 }, sal: 1.05 }, x: "인정받기 시작했다.", log: "까다로운 상사 밑에서 버팀", tag: ["safe"] },
      { l: "부서 이동 요청", fx: { s: { mental: 2 } }, x: "새 팀은 분위기가 좋다.", log: "부서 이동" },
      { l: "퇴사", fx: { job: null, s: { happy: 3 } }, x: "1년도 안 돼 퇴사.", log: "첫 직장 조기 퇴사", tag: ["risky"] },
    ]},
    { id: "x10_saving_challenge", t: "1억 모으기", q: "'5년 안에 1억 모으기' 챌린지를 할까?", c: [
      { l: "도전", fx: { life: 0.8, s: { grit: 3, happy: -2 }, f: ["frugal_life"] }, x: "가계부 앱과 짠테크.", log: "1억 모으기 챌린지 시작", tag: ["frugal"] },
      { l: "즐기며 살기", fx: { life: 1.1, s: { happy: 3 } }, x: "20대는 즐겨야지.", log: "20대를 즐기기로", tag: ["luxury"] },
    ]},
    { id: "x10_company_stock", t: "우리사주", q: "회사가 상장한다. 우리사주를 살까?", req: { job: true }, c: [
      { l: "대출 받아 최대 청약", fx: { loan: 3e7, m: -3e7 }, r: { p: 0.5, st: "luck", win: { m: 9e7, x: "상장 첫날 3배!" }, lose: { m: 1.5e7, x: "공모가 밑으로 떨어졌다." } }, log: "우리사주 최대 청약", tag: ["invest", "risky"] },
      { l: "조금만", fx: { m: -5e6 }, r: { p: 0.5, win: { m: 1.2e7, x: "쏠쏠한 수익." }, lose: { m: 3e6, x: "본전 근처." } }, log: "우리사주 소량 청약", tag: ["invest"] },
      { l: "안 산다", fx: {}, x: "회사와 내 돈은 분리.", log: "우리사주 미청약", tag: ["safe"] },
    ]},
    { id: "x10_job_cert", t: "직무 자격증", q: "업무에 도움 될 자격증을 딸까?", req: { job: true }, c: [
      { l: "퇴근 후 공부", fx: { m: -1e6, s: { int: 2, health: -1 }, sal: 1.08, f: ["certified"] }, x: "자격 수당이 붙었다.", log: "직무 자격증 취득", tag: ["edu"] },
      { l: "운동", fx: { s: { health: 4, hp: 3 } }, x: "체력이 곧 경쟁력.", log: "퇴근 후 운동", tag: ["health"] },
    ]},
    { id: "x10_dorm_life", t: "사회 초년생 집", q: "회사 근처 집을 구한다.", c: [
      { l: "회사 기숙사", fx: { m: 5e6, s: { happy: -1 } }, x: "월세 0원. 대신 사생활도 0.", log: "회사 기숙사 생활", tag: ["frugal"] },
      { l: "청년 임대주택", r: { p: 0.4, st: "luck", win: { m: 1e7, s: { happy: 3 }, x: "청년 임대주택 당첨!" }, lose: { m: -5e6, x: "탈락. 월세로." } }, log: "청년 임대주택 신청", tag: ["safe"] },
      { l: "오피스텔", fx: { m: -1e7, s: { happy: 3 }, life: 1.1 }, x: "역세권 오피스텔.", log: "오피스텔 입주", tag: ["luxury"] },
    ]},
    { id: "x10_pension_start", t: "연금 저축", q: "선배가 연금저축·IRP를 추천한다.", c: [
      { l: "최대 납입", fx: { inv: { stock: 0.2 }, f: ["pension_saver"] }, x: "세액공제와 노후 준비를 동시에.", log: "연금저축 최대 납입", tag: ["safe", "invest"] },
      { l: "나중에", fx: {}, x: "노후는 먼 이야기.", log: "연금저축 미가입" },
    ]},
    { id: "x10_military_late", t: "늦은 입대", q: "입영 연기가 끝났다. 이제 군대에 가야 한다.", req: { nf: ["military_done", "military_academy", "us_citizen"] }, c: [
      { l: "현역 입대", fx: { m: 2e7, s: { hp: 4, grit: 4 }, f: ["military_done"] }, x: "늦깎이 이병.", log: "늦은 나이에 입대", tag: ["safe"] },
      { l: "전문연구요원", req: { any: ["phd", "masters", "univ_kaist"] }, fx: { m: 6e7, s: { int: 3 }, f: ["military_done"] }, x: "연구하면서 병역 해결.", log: "전문연구요원으로 복무", tag: ["tech"] },
    ]},
  ],
};
