// 추천 집: 벽·문·바닥·벽지·가구까지 다 되어 있는 집. walls·doors·fin·items 는 예전 크기(875×665cm)로 적혀 있고 grow.js 가 넓힌다. more = 넓어진 자리에 더 놓는 것(지금 크기 1240×940cm 의 자리).
// 단위 cm, 물건 = [종류, x, y, 돌림(0 = 등이 북쪽 · 90 동쪽 · 180 남쪽 · 270 서쪽), 바꿀 값]
// 고치면 tests/unit/world-home.test.mjs 가 겹치거나 문을 막는 가구가 없는지 본다.
const kitchen = (o = {}) => [
  ['fridge', 566, 44, 0], ['dishwasher', 634, 38, 0], ['sink', 704, 38, 0, o], ['stove', 774, 38, 0], ['counter', 836, 38, 0, { w: 62, ...o }],
  ['wall_cabinet', 634, 26, 0, { w: 60, ...o }], ['wall_cabinet', 704, 26, 0, { w: 80, ...o }], ['range_hood', 774, 33, 0], ['wall_cabinet', 836, 26, 0, { w: 62, ...o }], ['coffee_machine', 842, 34, 0],
];
const island = (o = {}) => [['island', 690, 176, 0, { w: 170, d: 76, ...o }], ['stool', 646, 240, 180], ['stool', 734, 240, 180], ['fruit_bowl', 690, 176, 0], ['pendant_trio', 690, 176, 0]];
const bath = [['bathtub', 417, 46, 0], ['toilet', 353, 132, 270], ['vanity', 491, 136, 90], ['mirror', 514, 136, 90], ['bath_mat', 418, 112, 0], ['downlight', 417, 110, 0]];
// 넓어진 집에 더하는 것: 주방 줄 양 끝, 욕실 빈 벽, 남쪽 작은 창 커튼
const more = (o = {}) => [['tall_cabinet', 785, 38, 0, { w: 72, ...o }], ['counter', 1195.5, 38, 0, { w: 72, ...o }], ['wall_cabinet', 1195.5, 26, 0, { w: 72, ...o }], ['kettle', 1195, 34, 0],
  ['washer', 703, 266, 90], ['towels', 703, 266, 90], ['shower', 494, 251, 180], ['snake_plant', 475, 36, 0]];
const drape = (c, t = 'curtain', w = 230) => [t, 601, 923, 180, { w, ...(c ? { c } : {}) }];
const BATH = [[312, 214, 522, 214], [522, 0, 522, 214]], bathDoor = ['door', 418, 214, { w: 88, flip: 1 }], tiles = [417, 110, 'checker', 'subway', '#ffffff'];

export const PRESETS = [
  { id: 'two', name: '침실 두 개', walls: [[312, 0, 312, 665], [0, 335, 312, 335], ...BATH], doors: [['door', 312, 274, { w: 92 }], ['door', 312, 396, { w: 92, hinge: 1 }], bathDoor],
    fin: [[600, 450, 'oak', 'paint', '#f3efe7'], [150, 170, 'oak', 'paint', '#dfe5e8'], [150, 500, 'oak', 'paint', '#e6ece4'], tiles],
    items: [
      ['bed_queen', 157, 118, 0], ['nightstand', 38, 30, 0], ['nightstand', 276, 30, 0], ['table_lamp', 38, 30, 0], ['book_stack', 276, 30, 0], ['dresser', 72, 304, 180], ['rug_moroccan', 157, 190, 0], ['curtain', 18, 165, 270, { w: 190, c: '#dfe3e2' }], ['ceiling_light', 157, 168, 0],
      ['desk', 44, 500, 270, { c: '#c9a273' }], ['office_chair', 108, 500, 90], ['desk_lamp', 40, 548, 270], ['laptop', 48, 496, 270], ['bed_single', 250, 553, 180], ['bookshelf', 90, 358, 0], ['rug_round', 160, 470, 0, { w: 120, d: 120 }], ['ceiling_light', 157, 500, 0],
      ...bath, ...kitchen(), ...island(),
      ['rug_persian', 672, 480, 90], ['sofa_gray', 542, 480, 270, { w: 210 }], ['coffee_table', 662, 480, 90], ['magazines', 662, 500, 20], ['tv_stand', 844, 480, 90], ['tv', 846, 480, 90], ['floor_lamp', 542, 622, 0], ['plant', 832, 622, 0], ['ceiling_light', 600, 400, 0], ['curtain', 672, 648, 180, { w: 320 }],
      ['round_table', 404, 560, 0], ['chair', 404, 486, 0], ['chair', 404, 630, 180], ['flowers', 404, 560, 0], ['wall_art', 320, 560, 270], ['doormat', 826, 266, 90],
    ], more: [
      ...more(), drape(), ['wardrobe', 405, 215, 90], ['snake_plant', 32, 380, 0], ['curtain', 18, 707, 270, { w: 250, c: '#dfe3e2' }], ['cube_shelf', 230, 498, 0], ['teddy', 215, 498, 0], ['wall_art', 160, 931, 180], ['bench', 160, 910, 180], ['nightstand', 302, 911, 180], ['table_lamp', 302, 911, 180],
      ['console_table', 694, 327, 0, { w: 90 }], ['vase_tall', 670, 327, 0], ['photo_frame', 714, 327, 0], ['mirror_round', 694, 311, 0], ['shoe_cabinet', 1214, 478, 90], ['bookcase_wide', 1215, 592, 90, { w: 120 }], ['armchair', 800, 590, 0, { c: '#c4744a' }], ['side_table', 878, 580, 0], ['table_lamp', 878, 580, 0], ['monstera', 1090, 865, 0], ['rug_runner', 640, 420, 0],
    ] },
  { id: 'studio', name: '트인 원룸', walls: [[312, 0, 312, 214], ...BATH], doors: [bathDoor],
    fin: [[600, 450, 'herring', 'paint', '#ffffff'], tiles],
    items: [
      ...bath, ...kitchen({ c: '#6f8a7d' }),
      ['bed_low', 158, 122, 0, { c: '#efe6d6' }], ['paper_lantern', 158, 170, 0], ['rug_shag', 158, 260, 0, { w: 240, d: 110 }], ['sheers', 16, 165, 270, { w: 190 }], ['book_piles', 40, 270, 0], ['mirror_tall', 276, 250, 90],
      ['cube_shelf', 100, 350, 0], ['cube_shelf', 211, 350, 0], ['vase', 80, 350, 0], ['table_clock', 130, 350, 0], ['succulent', 200, 350, 0],
      ['desk', 44, 500, 270, { c: '#c9a273' }], ['chair', 104, 500, 90], ['laptop', 48, 500, 270], ['desk_lamp', 38, 550, 270], ['monstera', 56, 610, 0, { w: 80, d: 80 }],
      ['rug_striped', 330, 520, 0, { w: 240, d: 170 }], ['sofa', 330, 606, 180], ['coffee_table', 330, 505, 0], ['tea_set', 330, 505, 0], ['arc_lamp', 200, 632, 0], ['armchair', 476, 510, 90, { c: '#c4744a' }],
      ['dining_table', 700, 420, 0, { w: 160 }], ['chair', 655, 356, 0], ['chair', 745, 356, 0], ['chair', 655, 484, 180], ['chair', 745, 484, 180], ['pampas', 700, 420, 0, { h: 70 }], ['pendant', 700, 420, 0], ['olive_tree', 822, 606, 0], ['sheers', 672, 649, 180, { w: 310 }], ['doormat', 826, 266, 90],
    ], more: [
      ...more({ c: '#6f8a7d' }), drape(null, 'sheers'), ['sheers', 16, 707, 270, { w: 250 }], ['wardrobe', 372, 38, 0], ['clothes_rack', 414, 170, 90], ['nightstand', 285, 30, 0], ['table_lamp', 285, 30, 0], ['rug_runner', 640, 420, 0], ['bookcase_wide', 356, 350, 0, { w: 170 }], ['console_table', 694, 327, 0, { w: 90 }], ['vase_tall', 670, 327, 0], ['mirror_round', 694, 311, 0],
      ['easel', 720, 590, 30], ['stool', 775, 685, 30], ['piano', 640, 895, 180], ['shoe_cabinet', 1214, 478, 90], ['sideboard', 1209, 610, 90], ['turntable', 1209, 640, 90], ['cube_shelf', 1214, 762, 90], ['lounge_chair', 790, 840, 200], ['floor_lamp', 905, 890, 0], ['ceiling_light', 600, 470, 0], ['ceiling_light', 330, 700, 0], ['rug', 992, 594, 0, { w: 280, d: 220, c: '#efe8da' }],
    ] },
  { id: 'one', name: '큰 침실 하나', walls: [[312, 0, 312, 665], ...BATH], doors: [['door_double', 312, 300, { w: 140 }], bathDoor],
    fin: [[600, 450, 'ash', 'paint', '#e9e4da'], [150, 330, 'ash', 'limewash', '#b7c6cf'], [417, 110, 'marble', 'subway', '#ffffff']],
    items: [
      ['bed_king', 116, 333, 270], ['nightstand', 28, 200, 270], ['nightstand', 28, 466, 270], ['table_lamp', 28, 200, 270], ['table_lamp', 28, 466, 270], ['rug', 160, 333, 90, { w: 280, d: 200, c: '#efe8da' }], ['wardrobe', 90, 38, 0, { w: 160 }], ['wardrobe', 240, 38, 0, { w: 130 }],
      ['dressing_table', 110, 634, 180], ['pouf', 110, 578, 0], ['wing_chair', 244, 594, 135], ['tripod_lamp', 280, 504, 0, { w: 44, d: 44 }], ['ceiling_light', 157, 333, 0], ['curtain', 18, 145, 270, { w: 150, c: '#8c9aa5' }], ['curtain', 18, 540, 270, { w: 100, c: '#8c9aa5' }],
      ...bath, ...kitchen({ c: '#3f5466' }), ...island({ c: '#f4f4f2' }),
      ['rug_shag', 610, 500, 90, { w: 250, d: 190 }], ['sectional', 409, 510, 270, { w: 270, c: '#8d939a' }], ['coffee_table', 600, 510, 90, { c: '#26262a' }], ['candles', 600, 520, 90], ['fireplace', 847, 500, 90], ['tv_wall', 865, 500, 90, { z: 125 }], ['bookshelf', 851, 385, 90, { w: 80, c: '#8a5a3b' }], ['palm', 816, 612, 0, { w: 80, d: 80 }],
      ['curtain', 672, 648, 180, { w: 330, c: '#8c9aa5' }], ['ceiling_light', 600, 420, 0], ['gallery_wall', 320, 520, 270], ['doormat', 826, 266, 90],
    ], more: [
      ...more({ c: '#3f5466' }), drape('#8c9aa5'), ['wardrobe', 405, 200, 90, { w: 130 }], ['wall_art', 434, 640, 90], ['bench', 260, 471, 90], ['snake_plant', 32, 685, 0], ['round_table', 640, 460, 0], ['chair', 566, 460, 270], ['chair', 714, 460, 90], ['chair', 640, 386, 0], ['chair', 640, 534, 180], ['flowers', 640, 460, 0], ['pendant', 640, 460, 0],
      ['shoe_cabinet', 1214, 478, 90], ['armchair', 850, 880, 180], ['side_table', 930, 880, 0], ['table_lamp', 930, 880, 0], ['olive_tree', 1187, 580, 0],
    ] },
  { id: 'game', name: '게임하는 집', walls: [[312, 0, 312, 335], [0, 335, 312, 335], ...BATH], doors: [['door_barn', 312, 274], bathDoor],
    fin: [[600, 450, 'smoked', 'paint', '#41566b'], [150, 170, 'smoked', 'stars', '#ffffff'], [417, 110, 'gray_tile', 'subway', '#ffffff']],
    items: [
      ['bed_queen', 157, 118, 0, { c: '#3f5466' }], ['nightstand', 38, 30, 0, { c: '#26262a' }], ['nightstand', 276, 30, 0, { c: '#26262a' }], ['globe', 38, 30, 0], ['dresser', 72, 304, 180, { c: '#26262a' }], ['blinds', 12, 165, 270, { w: 150 }], ['ceiling_light', 157, 180, 0],
      ...bath, ...kitchen({ c: '#26262a' }), ['bar_table', 640, 200, 0], ['stool', 584, 200, 270], ['stool', 696, 200, 90],
      ['desk_curved', 46, 430, 270, { c: '#26262a' }], ['gaming_chair', 114, 430, 90], ['monitor', 30, 430, 270], ['keyboard', 58, 430, 270], ['speaker', 28, 380, 270], ['speaker', 28, 484, 270],
      ['desk_curved', 46, 581, 270, { c: '#26262a' }], ['gaming_chair', 114, 581, 90, { c: '#2f5d8a' }], ['monitor', 30, 581, 270], ['keyboard', 58, 581, 270], ['pc', 34, 530, 270],
      ['rug_round', 300, 520, 0, { c: '#2f4456', w: 200, d: 200 }], ['bean_bag', 246, 560, 200], ['bean_bag', 354, 560, 160, { c: '#2f5d8a' }], ['tv_stand', 220, 364, 0, { c: '#26262a', w: 150 }], ['tv', 220, 362, 0], ['console', 270, 364, 0],
      ['pool_table', 650, 450, 0], ['pendant_trio', 650, 450, 0], ['drums', 520, 590, 180, { w: 140, d: 115 }], ['guitar', 832, 380, 90], ['speaker_floor', 846, 560, 90], ['speaker_floor', 846, 620, 90], ['shelf_industrial', 849, 480, 90, { w: 90 }], ['string_lights', 672, 652, 180], ['snake_plant', 780, 630, 0], ['doormat', 826, 266, 90],
    ], more: [
      ...more({ c: '#26262a' }), drape('#2f4456'), ['wardrobe', 405, 215, 90, { c: '#26262a' }], ['snake_plant', 32, 390, 0], ['blinds', 12, 707, 270, { w: 212, h: 215, z: 70 }], ['shelf_industrial', 330, 865, 0, { w: 110 }], ['speaker', 300, 865, 0], ['dumbbells', 90, 900, 180], ['punching_bag', 60, 840, 0], ['treadmill', 212, 842, 180],
      ['sofa_gray', 300, 700, 180, { c: '#3f5466' }], ['rug', 285, 610, 0, { w: 240, d: 150, c: '#2f4456' }], ['coffee_table', 290, 620, 0, { c: '#26262a' }], ['ping_pong', 640, 470, 0], ['pendant_trio', 640, 470, 0], ['shoe_cabinet', 1214, 478, 90, { c: '#26262a' }], ['bookcase_wide', 1215, 575, 90, { w: 90, c: '#26262a' }], ['ceiling_light', 300, 700, 0],
    ] },
  { id: 'books', name: '책이 있는 집', walls: [[312, 0, 312, 335], [0, 335, 312, 335], [312, 335, 312, 665], ...BATH], doors: [['door_glass', 312, 274], ['door_french', 312, 428], bathDoor],
    fin: [[600, 450, 'walnut', 'paint', '#6f8073'], [150, 170, 'walnut', 'linen', '#e8cfc0'], [150, 500, 'walnut', 'paint', '#7a3f37'], [417, 110, 'marble', 'subway', '#ffffff']],
    items: [
      ['bed_canopy', 157, 118, 0], ['nightstand', 38, 30, 0, { c: '#5b3620' }], ['nightstand', 276, 30, 0, { c: '#5b3620' }], ['table_lamp', 38, 30, 0], ['book_open', 276, 30, 0], ['bookcase_low', 78, 312, 180, { c: '#5b3620' }], ['chandelier', 157, 190, 0, { w: 60, d: 60, h: 60, z: 215 }], ['curtain', 18, 165, 270, { w: 190, c: '#b9a48c' }],
      ['library_wall', 157, 360, 0], ['desk', 44, 500, 270], ['office_chair', 108, 500, 90, { c: '#5b3620' }], ['desk_lamp', 38, 548, 270], ['book_ends', 36, 460, 270], ['notebook', 52, 500, 270], ['globe', 36, 516, 270], ['wing_chair', 256, 606, 160], ['rug_kilim', 190, 520, 90, { w: 180, d: 120 }], ['book_piles', 160, 628, 0], ['ceiling_light', 157, 500, 0],
      ...bath, ...kitchen({ c: '#5b3620' }), ['dining_table', 690, 190, 0, { w: 160, c: '#5b3620' }], ['chair', 645, 254, 180], ['chair', 735, 254, 180], ['chair', 645, 122, 0], ['chair', 735, 122, 0], ['candles', 690, 190, 0], ['chandelier', 690, 190, 0],
      ['grand_piano', 420, 560, 180], ['rug_persian', 690, 500, 90, { w: 260, d: 180 }], ['bookcase_classic', 847, 390, 90, { w: 90 }], ['fireplace', 847, 510, 90, { w: 130 }], ['mirror_round', 865, 510, 90, { z: 130 }], ['bookcase_classic', 847, 624, 90, { w: 66 }], ['lounge_chair', 600, 440, 290], ['armchair', 590, 560, 260, { c: '#7a3f37' }], ['side_table', 540, 500, 0], ['book_stack', 540, 500, 0], ['floor_lamp', 526, 636, 0], ['curtain', 672, 648, 180, { w: 320, c: '#b9a48c' }], ['ceiling_light', 600, 420, 0], ['doormat', 826, 266, 90],
    ], more: [
      ...more({ c: '#5b3620' }), drape('#b9a48c'), ['bookcase_classic', 417, 205, 90, { c: '#5b3620' }], ['bookcase_classic', 417, 95, 90, { w: 90, c: '#5b3620' }], ['rug_persian', 222, 300, 0, { w: 200, d: 130 }], ['armchair', 60, 380, 0, { c: '#7a3f37' }], ['curtain', 18, 707, 270, { w: 250, c: '#b9a48c' }], ['bookcase_wide', 90, 915, 180, { w: 160 }],
      ['bookcase_classic', 468, 478, 270, { w: 80 }], ['bookcase_classic', 694, 328, 0, { w: 90 }], ['round_table', 690, 500, 0, { c: '#5b3620' }], ['chair', 616, 500, 270], ['chair', 764, 500, 90], ['book_stack', 690, 510, 0], ['pendant', 690, 500, 0], ['shoe_cabinet', 1214, 478, 90], ['bookcase_classic', 1212, 572, 90, { w: 80 }], ['sofa', 960, 560, 0, { c: '#6f8073' }], ['palm', 1090, 860, 0, { w: 90, d: 90 }],
    ] },
  { id: 'kids', name: '아이가 있는 집', walls: [[312, 0, 312, 665], [0, 300, 312, 300], ...BATH], doors: [['door', 312, 250, { w: 80 }], ['door', 312, 370, { w: 90, hinge: 1 }], bathDoor],
    fin: [[600, 450, 'oak', 'paint', '#fbf3e4'], [150, 150, 'oak', 'paint', '#e8cfc0'], [150, 480, 'oak', 'clouds', '#ffffff'], [417, 110, 'tile', 'mosaic', '#ffffff']],
    items: [
      ['bed_queen', 157, 118, 0, { c: '#d99aa0' }], ['nightstand', 38, 30, 0], ['nightstand', 276, 30, 0], ['table_lamp', 38, 30, 0], ['photo_frame', 276, 30, 0], ['tall_dresser', 60, 270, 180], ['sheers', 16, 165, 270, { w: 180 }], ['ceiling_light', 157, 168, 0],
      ['bunk_bed', 60, 552, 180], ['tipi', 246, 596, 0, { w: 105, d: 105 }], ['kids_table', 90, 400, 0, { w: 110, d: 70 }], ['rug_round', 200, 480, 0, { w: 130, d: 130, c: '#9bb0c4' }], ['rocking_horse', 200, 480, 30], ['toy_box', 60, 328, 0], ['bookcase_low', 246, 323, 0, { w: 100 }], ['teddy', 220, 323, 0], ['toy_blocks', 274, 323, 0], ['ceiling_light', 157, 480, 0],
      ...bath, ...kitchen({ c: '#9bb0c4' }), ['dining_table', 690, 190, 0, { w: 160, c: '#c9a273' }], ['chair', 645, 254, 180], ['chair', 735, 254, 180], ['chair', 645, 122, 0], ['chair', 735, 122, 0], ['flowers', 690, 190, 0], ['pendant_trio', 690, 190, 0],
      ['rug', 640, 490, 90, { w: 230, d: 170, c: '#efe8da' }], ['sofa', 524, 490, 270, { c: '#e6c35c' }], ['pouf', 650, 440, 0, { c: '#d99aa0' }], ['pouf', 650, 530, 0, { c: '#9bb0c4' }], ['tv_stand', 844, 480, 90, { c: '#efede8' }], ['tv', 846, 480, 90], ['cat_tree', 832, 616, 0], ['fish_tank', 846, 354, 90, { w: 70 }], ['piano', 349, 520, 270, { c: '#f4f4f2' }], ['stool', 410, 520, 90, { h: 48 }], ['plant', 470, 624, 0], ['ceiling_light', 600, 400, 0], ['blinds_wood', 672, 653, 180, { w: 260 }], ['doormat', 826, 266, 90],
    ], more: [
      ...more({ c: '#9bb0c4' }), drape('#f4f1ea'), ['wardrobe', 405, 215, 90], ['crib', 45, 300, 0], ['sheers', 16, 707, 270, { w: 250 }], ['toy_box', 240, 452, 0], ['cube_shelf', 230, 914, 180], ['teddy', 205, 914, 180], ['toy_blocks', 250, 914, 180], ['easel', 390, 640, 90], ['string_lights', 230, 928, 180, { w: 300, z: 250 }], ['bean_bag', 340, 730, 0, { c: '#e6c35c' }],
      ['kids_table', 640, 480, 0], ['rug_round', 640, 480, 0, { w: 220, d: 220, c: '#d99aa0' }], ['cube_shelf', 690, 328, 0], ['photo_frame', 670, 328, 0], ['shoe_cabinet', 1214, 468, 90], ['armchair', 890, 830, 180, { c: '#9bb0c4' }], ['floor_lamp', 965, 850, 0], ['monstera', 1090, 860, 0],
    ] },
];
