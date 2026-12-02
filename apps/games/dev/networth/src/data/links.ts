import type { GameEvent, Then } from "../engine/types";

/*
 * 기존 선택지 → 나중에 터질 반전(twists.ts) 연결표.
 * 키: 이벤트 id → 선택지 라벨 (확률 선택지의 결과에만 걸려면 "라벨:win" / "라벨:lose")
 * 값: Then[] — after = 몇 챕터 뒤, p = 예약 확률
 */
export const LINKS: Record<string, Record<string, Then[]>> = {
  c01_doljabi: { "돈 뭉치": [{ id: "t_dol_money_saved", after: 6, p: 0.84 }] },
  c01_gift_money: { "비트코인:win": [{ id: "t_btc_baby_wallet", after: 6, p: 0.7 }], "우량주 장기투자": [{ id: "t_first_stock_10x", after: 7, p: 0.42 }] },
  c01_grandpa_land: { "시골 땅:lose": [{ id: "t_land_relic", after: 4, p: 0.7 }] },
  c01_baby_model: { "도전!:win": [{ id: "t_baby_ad_retro", after: 8, p: 0.84 }] },
  c01_care: { "강남 VIP 조리원": [{ id: "t_vip_moms", after: 1, p: 0.95 }] },
  c02_pet: { "강아지 입양": [{ id: "t_dog_star", after: 2, p: 0.49 }] },
  c02_lottery_parent: { "말린다": [{ id: "t_lotto_dream_regret", after: 3, p: 0.42 }] },
  c02_daycare: { "할머니 집": [{ id: "t_grandma_will", after: 7, p: 0.84 }] },
  x01_nanny: { "외할머니": [{ id: "t_grandma_will", after: 8, p: 0.7 }] },
  c03_allowance: { "과자 사 먹기": [{ id: "t_snack_fan", after: 2, p: 0.95 }] },
  c03_kinder: { "영어 유치원": [{ id: "t_english_dub", after: 2, p: 0.56 }], "숲 유치원": [{ id: "t_forest_friend", after: 7, p: 0.84 }] },
  c03_talent: { "그림": [{ id: "t_child_painting", after: 6, p: 0.7 }] },
  x03_drawing_contest: { "참가:win": [{ id: "t_child_painting", after: 6, p: 0.56 }] },
  c03_chess: { "닌텐도": [{ id: "t_game_account", after: 6, p: 0.42 }] },
  c04_academy: { "학원 5개": [{ id: "t_hagwon_scam", after: 1, p: 0.49 }] },
  c04_class_pres: { "친구 선거운동": [{ id: "t_classmate_politician", after: 7, p: 0.7 }], "출마:win": [{ id: "t_classmate_politician", after: 7, p: 0.42 }] },
  c04_math_olymp: { "도전:win": [{ id: "t_olympiad_fund", after: 3, p: 0.95 }] },
  c04_game_addict: { "프로게이머의 꿈 응원": [{ id: "t_game_account", after: 4, p: 0.7 }] },
  c04_entertainment: { "공부가 먼저": [{ id: "t_trainee_friends", after: 4, p: 0.28 }] },
  c05_pocket_biz: { "포켓몬 카드 리셀": [{ id: "t_card_vintage", after: 5, p: 0.7 }] },
  c05_youtube: { "게임 방송": [{ id: "t_old_video_meme", after: 4, p: 0.7 }], "공부 브이로그": [{ id: "t_old_video_meme", after: 4, p: 0.49 }] },
  c06_crush: { "고백한다:win": [{ id: "t_firstlove_return", after: 4, p: 0.56 }], "몰래 짝사랑": [{ id: "t_firstlove_return", after: 5, p: 0.35 }] },
  c06_stock_lesson: { "부모 명의로 투자": [{ id: "t_first_stock_10x", after: 3, p: 0.56 }] },
  c06_trainee_debut: { "포기": [{ id: "t_trainee_friends", after: 3, p: 0.7 }] },
  c06_coding_comp: { "앱 출품": [{ id: "t_hackathon_unicorn", after: 4, p: 0.56 }] },
  c08_csat: { "인서울 안정 지원": [{ id: "t_univ_fate", after: 2, p: 0.7 }], "지방 국립대 장학금": [{ id: "t_univ_fate", after: 2, p: 0.84 }] },
  c08_poor_choice: { "바로 생업": [{ id: "t_rider_app", after: 3, p: 0.42 }] },
  c09_scam: { "거절": [{ id: "t_mlm_arrest", after: 2, p: 0.95 }], "솔깃해서 가입:lose": [{ id: "t_mlm_victim", after: 1, p: 0.95 }] },
  c09_military: { "카투사:win": [{ id: "t_army_buddy", after: 2, p: 0.56 }], "육군 현역": [{ id: "t_army_buddy", after: 2, p: 0.21 }] },
  c09_exchange: { "미국": [{ id: "t_exchange_friend", after: 3, p: 0.49 }], "유럽": [{ id: "t_exchange_friend", after: 3, p: 0.49 }] },
  c09_startup: { "휴학하고 올인:lose": [{ id: "t_startup_lesson", after: 1, p: 0.95 }] },
  c09_campus: { "동아리·인맥": [{ id: "t_club_cofounder", after: 2, p: 0.7 }] },
  c09_coin: { "알바비 전부 + 마통": [{ id: "t_coin_fate", after: 2, p: 0.95 }] },
  c10_job_main: { "스타트업": [{ id: "t_startup_fate", after: 2, p: 0.95 }] },
  c10_biz_start: { "카페 창업": [{ id: "t_cafe_fate", after: 1, p: 0.95 }] },
  c10_jobless: { "스마트팜 귀농": [{ id: "t_farm_fate", after: 1, p: 0.95 }] },
  c10_skill_jobs: { "배달 라이더": [{ id: "t_rider_app", after: 2, p: 0.56 }] },
  c10_first_salary: { "명품 지갑": [{ id: "t_luxury_resell", after: 3, p: 0.95 }], "미국 주식": [{ id: "t_first_salary_stock", after: 3, p: 0.84 }] },
  c10_public: { "9급 공무원:win": [{ id: "t_civil_twist", after: 3, p: 0.95 }] },
  c10_pro_jobs: { "대학병원 전공의": [{ id: "t_doctor_twist", after: 3, p: 0.84 }] },
  c10_creative: { "풀타임 유튜버:win": [{ id: "t_youtuber_twist", after: 2, p: 0.95 }] },
  x10_first_boss: { "참고 배운다": [{ id: "t_boss_inlaw", after: 2, p: 0.42 }] },
  c11_house: {
    "영끌 아파트 매수": [{ id: "t_apt_fate", after: 2, p: 0.95 }],
    "청약 도전:win": [{ id: "t_sub_premium", after: 1 }],
    "전세:win": [{ id: "t_landlord_bust", after: 1, p: 0.42 }],
    "부모님 집": [{ id: "t_parents_redevelop", after: 2, p: 0.49 }],
  },
  c11_invest: { "코인 몰빵": [{ id: "t_coin_fate", after: 2, p: 0.95 }], "개별 성장주": [{ id: "t_ceo_classmate", after: 2, p: 0.49 }] },
  c11_fire: { "파이어 선언": [{ id: "t_fire_bored", after: 2, p: 0.95 }], "욜로": [{ id: "t_yolo_bill", after: 1, p: 0.95 }] },
  x11_friend_startup: { "투자만": [{ id: "t_friend_company_fate", after: 2, p: 0.95 }] },
  c12_marriage: { "결혼정보회사:win": [{ id: "t_spouse_secret", after: 1, p: 0.84 }] },
  c13_health: { "골프 입문": [{ id: "t_golf_chairman", after: 1, p: 0.84 }] },
  c13_realestate: { "꼬마빌딩 매수": [{ id: "t_building_tenant", after: 1, p: 0.95 }] },
  c13_franchise: { "치킨집:win": [{ id: "t_chicken_sauce", after: 1, p: 0.84 }] },
  c13_global: { "캐나다 이민": [{ id: "t_emigrant_land", after: 1, p: 0.7 }] },
  c13_star: { "책 출간:win": [{ id: "t_memoir_drama", after: 1, p: 0.95 }] },
  x13_lecture: { "재능 기부": [{ id: "t_scholar_return", after: 2, p: 0.95 }] },
  c14_second_job: { "치킨집 (국룰):win": [{ id: "t_chicken_sauce", after: 1, p: 0.7 }], "귀농·귀촌": [{ id: "t_farm_fate", after: 1, p: 0.95 }] },
  c14_hobby: { "미술품 컬렉팅": [{ id: "t_art_verdict", after: 1, p: 0.84 }] },
  c14_scam_old: { "노후자금 투자:lose": [{ id: "t_phishing_caught", after: 1, p: 0.84 }] },
  r_stray_cat: { "데려와 키운다": [{ id: "t_lucky_cat", after: 2, p: 0.42 }] },
};

/** 연결표를 이벤트 데이터에 붙인다 (한 번만). 못 찾은 키 목록 반환 */
export function applyLinks(events: Map<string, GameEvent>): string[] {
  const missing: string[] = [];
  for (const [eid, map] of Object.entries(LINKS)) {
    const ev = events.get(eid);
    if (!ev) {
      missing.push(eid);
      continue;
    }
    for (const [key, thens] of Object.entries(map)) {
      const [label, branch] = key.split(":");
      const choice = ev.c.find((c) => c.l === label);
      if (!choice) {
        missing.push(`${eid} / ${label}`);
        continue;
      }
      const target = branch === "win" ? choice.r?.win : branch === "lose" ? choice.r?.lose : (choice.fx ??= {});
      if (!target) {
        missing.push(`${eid} / ${key}`);
        continue;
      }
      target.then = [...(target.then ?? []), ...thens.filter((t) => !target.then?.some((x) => x.id === t.id))];
    }
  }
  return missing;
}
