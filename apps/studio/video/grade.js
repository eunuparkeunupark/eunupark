// Video Edit 색보정 + 효과(VST) 엔진. WebGL 우버 셰이더 하나로 클립(또는 조정 레이어 아래 화면 전체)을 처리한다.
// 미리보기와 MP4 내보내기가 같은 render() 를 쓴다. 크기 값은 프로젝트 픽셀 기준(ppu = 출력 픽셀 / 프로젝트 픽셀).

/* ---------------- 기본값 · 항목 ---------------- */
export const DEFAULT_GRADE = {
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, bright: 0,
  temp: 0, tint: 0, hue: 0, sat: 100, vibrance: 0,
  shC: '#2a7a8c', shA: 0, midC: '#c0a080', midA: 0, hiC: '#ffb060', hiA: 0, balance: 0,
  rGain: 100, gGain: 100, bGain: 100, curves: null,
  sharpen: 0, blur: 0, fade: 0, vignette: 0, vigSoft: 50,
  mix: 100,
};
// 기본 탭 섹션. [키, 이름, 최소, 최대] / {color:키, amt:키, label}
export const GRADE_SECTIONS = [
  { id: 'light', label: '라이트', rows: [['exposure', '노출', -100, 100], ['contrast', '대비', -100, 100], ['highlights', '하이라이트', -100, 100], ['shadows', '섀도', -100, 100], ['whites', '화이트', -100, 100], ['blacks', '블랙', -100, 100], ['bright', '밝기', -100, 100]] },
  { id: 'color', label: '색', rows: [['temp', '색온도', -100, 100], ['tint', '틴트', -100, 100], ['hue', '색조', -180, 180], ['sat', '채도', 0, 200], ['vibrance', '바이브런스', -100, 100]] },
  { id: 'wheels', label: '컬러 휠', rows: [{ color: 'shC', amt: 'shA', label: '섀도' }, { color: 'midC', amt: 'midA', label: '미드톤' }, { color: 'hiC', amt: 'hiA', label: '하이라이트' }, ['balance', '밸런스', -100, 100]] },
  { id: 'rgb', label: 'RGB · 커브', rows: [['rGain', 'R', 0, 200], ['gGain', 'G', 0, 200], ['bGain', 'B', 0, 200], 'curves'] },
  { id: 'detail', label: '디테일', rows: [['sharpen', '선명도', 0, 100], ['blur', '흐림', 0, 100], ['fade', '페이드', 0, 100], ['vignette', '비네트', -100, 100], ['vigSoft', '부드러움', 0, 100]] },
];
export const SECTION_KEYS = Object.fromEntries(GRADE_SECTIONS.map((s) => [s.id, s.rows.flatMap((r) => typeof r === 'string' ? [r] : Array.isArray(r) ? [r[0]] : [r.color, r.amt])]));

/* ---------------- 프리셋 (색보정) ---------------- */
export const LOOKS = [
  { id: 'original', label: '원본', g: {} },
  { id: 'bw', label: '흑백', g: { sat: 0, contrast: 15, blacks: -5 } },
  { id: 'cinematic', label: 'Cinematic', g: { contrast: 22, temp: 6, sat: 92, shC: '#008a8a', shA: 40, hiC: '#ff9a3c', hiA: 32, fade: 6, vignette: 25, highlights: -10 } },
  { id: 'streetsun', label: 'Street Sun', g: { exposure: 10, temp: 22, tint: -14, contrast: 6, highlights: 12, shadows: 22, fade: 32, sat: 84, vibrance: -10, hiC: '#e6d46a', hiA: 38, shC: '#2f5b4a', shA: 24, midC: '#d9b97a', midA: 10 } },
  { id: 'kodak', label: 'Kodak 2383', g: { contrast: 26, sat: 108, temp: 6, shC: '#0b6d77', shA: 28, hiC: '#ffbf7a', hiA: 26, fade: 8, blacks: -8 } },
  { id: 'eterna', label: 'Fuji Eterna', g: { contrast: -12, sat: 78, shC: '#1f6b5a', shA: 22, midC: '#7aa29a', midA: 12, fade: 16, highlights: -12 } },
  { id: 'bleach', label: 'Bleach Bypass', g: { sat: 38, contrast: 48, highlights: -12, sharpen: 25, blacks: -10 } },
  { id: 'drill', label: 'Drill Moody', g: { temp: -28, sat: 58, contrast: 32, exposure: -22, shC: '#1a2a55', shA: 45, hiC: '#cfdcff', hiA: 12, vignette: 45, fade: 10 } },
  { id: 'golden', label: 'Golden Hour', g: { temp: 42, tint: 6, hiC: '#ffb347', hiA: 38, sat: 115, highlights: 8, shadows: 8, vignette: 18 } },
  { id: 'vintage', label: 'Vintage 90s', g: { fade: 36, sat: 80, temp: 16, tint: 8, contrast: -14, hiC: '#ffe0a0', hiA: 22, shC: '#5a3a6a', shA: 22 } },
  { id: 'matte', label: 'Faded Matte', g: { fade: 55, contrast: -20, sat: 85, highlights: -10 } },
  { id: 'noir', label: 'Noir', g: { sat: 0, contrast: 58, blacks: -30, highlights: 10, vignette: 52 } },
  { id: 'sepia', label: 'Sepia', g: { sat: 22, temp: 55, midC: '#a0703c', midA: 55, hiC: '#ffe2b0', hiA: 25, fade: 16, contrast: 8 } },
  { id: 'cross', label: 'Cross Process', g: { contrast: 26, sat: 128, shC: '#2050a0', shA: 38, hiC: '#f0f060', hiA: 36, tint: -8 } },
  { id: 'neon', label: 'Neon Night', g: { tint: 30, temp: -22, sat: 135, shC: '#3a00a0', shA: 42, hiC: '#00e0ff', hiA: 26, contrast: 22, vignette: 20 } },
  { id: 'ice', label: 'Ice Cold', g: { temp: -52, sat: 74, highlights: 10, hiC: '#cfe8ff', hiA: 30, contrast: 10 } },
  { id: 'pastel', label: 'Pastel', g: { fade: 42, contrast: -26, sat: 72, exposure: 16, highlights: -16 } },
  { id: 'vivid', label: 'Vivid Pop', g: { vibrance: 50, sat: 125, contrast: 22, sharpen: 22 } },
  // 영화 · 뮤직비디오
  { id: 'tealorange', label: 'Teal & Orange', g: { contrast: 28, sat: 112, vibrance: 12, shC: '#00a0b4', shA: 55, midC: '#d89a6a', midA: 10, hiC: '#ff8c32', hiA: 42, highlights: -14, shadows: -6, blacks: -6, vignette: 22 } },
  { id: 'matrix', label: 'Matrix Green', g: { temp: -18, tint: -46, sat: 62, contrast: 34, exposure: -8, shC: '#0b3d1a', shA: 48, midC: '#3c8c4a', midA: 30, hiC: '#c8ffb0', hiA: 22, blacks: -14, vignette: 30 }, fx: [['grain', { amount: 22, a: 2 }]] },
  { id: 'bladerunner', label: 'Blade Runner', g: { temp: 30, tint: 18, sat: 92, contrast: 30, exposure: -14, shC: '#00507a', shA: 58, midC: '#c85a28', midA: 22, hiC: '#ffb050', hiA: 46, highlights: -20, fade: 10, vignette: 40 }, fx: [['bloom', { amount: 45, a: 60, b: 30 }]] },
  { id: 'moonlight', label: 'Moonlight', g: { temp: -16, tint: 22, sat: 118, vibrance: 22, contrast: 18, shC: '#1a2c8c', shA: 50, midC: '#3a8a7a', midA: 18, hiC: '#ffcfa0', hiA: 24, blacks: -10, fade: 6 } },
  { id: 'euphoria', label: 'Euphoria', g: { temp: -10, tint: 48, sat: 132, contrast: 20, shC: '#3a0a8c', shA: 55, midC: '#c040c0', midA: 22, hiC: '#ff8ad8', hiA: 34, highlights: -8, vignette: 26 }, fx: [['bloom', { amount: 40, a: 55, b: 26 }]] },
  { id: 'y2k', label: 'Y2K Digicam', g: { exposure: 14, contrast: 18, sat: 120, temp: -12, tint: 6, highlights: 22, whites: 18, sharpen: 35, hiC: '#d8f0ff', hiA: 20 }, fx: [['grain', { amount: 18, a: 1 }], ['chromab', { amount: 60, a: 4 }]] },
  { id: 'camcorder', label: 'Camcorder', g: { contrast: 6, sat: 104, temp: 4, highlights: 8, whites: 6 }, fx: [['camcorder', { amount: 100, a: 1, b: 35, c: 45, d: 2 }]] },
  { id: 'super8', label: 'Super 8', g: { temp: 30, tint: 8, sat: 88, contrast: 16, fade: 26, highlights: -14, hiC: '#ffc070', hiA: 30, shC: '#5a3a2a', shA: 22, vignette: 45, vigSoft: 70 }, fx: [['film', { amount: 90, a: 60, b: 70, c: 55 }]] },
  { id: 'madmax', label: 'Mad Max Desert', g: { temp: 55, tint: 10, sat: 125, contrast: 38, exposure: 4, shC: '#0a5a6a', shA: 46, hiC: '#ff8a1a', hiA: 52, midC: '#e08a3a', midA: 24, blacks: -12, highlights: -10, sharpen: 25 } },
  { id: 'wongkarwai', label: 'Wong Kar-wai', g: { temp: 18, tint: -26, sat: 128, contrast: 26, exposure: -10, shC: '#0a5a3a', shA: 46, midC: '#c8a020', midA: 18, hiC: '#ff6040', hiA: 30, fade: 12, vignette: 30 }, fx: [['dirblur', { amount: 30, a: 14, b: 0 }]] },
  { id: 'rage', label: 'Rage Red', g: { temp: 30, tint: 30, sat: 140, contrast: 52, exposure: -16, shC: '#3a0000', shA: 60, midC: '#e00020', midA: 40, hiC: '#ff6a6a', hiA: 30, blacks: -28, vignette: 55 }, fx: [['grain', { amount: 30, a: 2 }]] },
  { id: 'coldwar', label: 'Cold War B&W', g: { sat: 0, contrast: 46, blacks: -18, whites: 12, highlights: -8, sharpen: 20, vignette: 30 }, fx: [['grain', { amount: 35, a: 2 }]] },
  { id: 'sincity', label: 'Sin City', g: { sat: 115, contrast: 70, blacks: -35, whites: 25, sharpen: 30, vignette: 35 }, fx: [['selcolor', { amount: 100, a: 0, b: 24 }]] },
  { id: 'dayfornight', label: 'Day for Night', g: { exposure: -38, temp: -55, tint: 6, sat: 55, contrast: 20, shC: '#0a1a5a', shA: 60, hiC: '#9ab8ff', hiA: 30, highlights: -30, vignette: 40 } },
  { id: 'trapnoir', label: 'Trap Noir', g: { sat: 0, contrast: 62, exposure: -10, blacks: -32, highlights: 14, sharpen: 25, vignette: 50 }, fx: [['bloom', { amount: 35, a: 70, b: 20 }], ['grain', { amount: 30, a: 2 }]] },
  { id: 'vaporwave', label: 'Vaporwave', g: { temp: -20, tint: 40, sat: 125, contrast: 10, fade: 20, shC: '#5a20c0', shA: 50, hiC: '#30f0ff', hiA: 36, midC: '#ff60c0', midA: 18 }, fx: [['chromab', { amount: 70, a: 6 }]] },
];

/* ---------------- 효과 (VST) ---------------- */
// p: [키, 이름, 최소, 최대, 기본, 셰이더로 넘길 때 나누는 값]
// sp: 우버 셰이더 대신 따로 그리는 패스(분리형 가우시안, 블룸, 잔상). ai: 사람 마스크가 필요한 효과(render 의 opt.mask)
export const EFFECTS = [
  { id: 'oldtv', label: 'Old TV', amount: 80, p: [['a', '스캔라인', 2, 40, 10, 1], ['b', '노이즈', 0, 100, 50, 100]] },
  { id: 'pixelate', label: 'Pixelate', amount: 100, p: [['a', '픽셀 크기', 2, 120, 16, 1]] },
  { id: 'vhs', label: 'VHS', amount: 70, p: [['a', '번짐', 0, 100, 50, 100], ['b', '트래킹', 0, 100, 40, 100]] },
  { id: 'crt', label: 'CRT', amount: 70, p: [['a', '휨', 0, 100, 50, 100]] },
  { id: 'glitch', label: 'Glitch', amount: 50, p: [['a', '속도', 0, 100, 50, 100], ['b', '블록', 0, 100, 50, 100]] },
  { id: 'rgbsplit', label: 'RGB Split', amount: 60, p: [['a', '거리', 1, 60, 12, 1], ['b', '각도', 0, 360, 0, 1], ['c', '방사형', 0, 1, 0, 1]] },
  { id: 'grain', label: 'Film Grain', amount: 40, p: [['a', '입자 크기', 1, 8, 2, 1], ['b', '색 입자', 0, 100, 20, 100]] },
  { id: 'blur', label: 'Blur', amount: 100, sp: 'blur', p: [['a', '반경', 1, 60, 12, 1]] },
  { id: 'glow', label: 'Glow', amount: 60, sp: 'glow', p: [['a', '기준 밝기', 0, 95, 60, 100], ['b', '반경', 4, 60, 18, 1]] },
  { id: 'posterize', label: 'Posterize', amount: 100, p: [['a', '단계', 2, 16, 5, 1]] },
  { id: 'halftone', label: 'Halftone', amount: 100, p: [['a', '점 크기', 4, 60, 14, 1]] },
  { id: 'duotone', label: 'Duotone', amount: 100, p: [], colors: [['c1', '어두운 색', '#1b1b5e'], ['c2', '밝은 색', '#ffb347']] },
  { id: 'mirror', label: 'Mirror', amount: 100, p: [['a', '모드', 0, 2, 0, 1]] },
  { id: 'fisheye', label: 'Fisheye', amount: 50, p: [] },
  { id: 'shake', label: 'Shake', amount: 40, p: [['a', '속도', 0, 100, 50, 100]] },
  { id: 'lightleak', label: 'Light Leak', amount: 60, p: [['a', '속도', 0, 100, 40, 100]] },
  { id: 'letterbox', label: 'Letterbox', amount: 100, p: [] },
  { id: 'invert', label: 'Invert', amount: 100, p: [] },
  { id: 'chromakey', label: 'Chroma Key', amount: 100, p: [['a', '허용치', 0, 100, 30, 100], ['b', '부드러움', 0, 100, 20, 100], ['c', '스필 제거', 0, 100, 50, 100]], colors: [['key', '키 색', '#00ff00']] },
  { id: 'lumakey', label: 'Luma Key', amount: 100, p: [['a', '기준', 0, 100, 20, 100], ['b', '부드러움', 0, 100, 10, 100], ['c', '반전', 0, 1, 0, 1]] },
  { id: 'dirblur', label: 'Directional Blur', amount: 100, p: [['a', '거리', 1, 120, 30, 1], ['b', '각도', 0, 360, 0, 1]] },
  { id: 'zoomblur', label: 'Zoom Blur', amount: 100, p: [['a', '강도', 0, 100, 40, 100]] },
  { id: 'wave', label: 'Wave', amount: 100, p: [['a', '진폭', 0, 100, 30, 100], ['b', '주기', 1, 40, 8, 1], ['c', '속도', 0, 100, 40, 100]] },
  { id: 'twirl', label: 'Twirl', amount: 100, p: [['a', '각도', -360, 360, 180, 1], ['b', '반경', 5, 100, 50, 100]] },
  { id: 'kaleido', label: 'Kaleidoscope', amount: 100, p: [['a', '조각', 2, 16, 6, 1], ['b', '회전', 0, 360, 0, 1]] },
  { id: 'chromab', label: 'Chromatic Aberration', amount: 100, p: [['a', '거리', 0, 40, 8, 1]] },
  { id: 'edgeglow', label: 'Edge Glow', amount: 100, p: [['a', '두께', 1, 6, 2, 1]] },
  { id: 'filmburn', label: 'Film Burn', amount: 80, p: [['a', '속도', 0, 100, 40, 100]] },
  { id: 'dust', label: 'Dust & Scratches', amount: 70, p: [['a', '양', 0, 100, 50, 100]] },
  { id: 'strobe', label: 'Strobe', amount: 70, p: [['a', '속도', 1, 30, 8, 1]] },
  { id: 'lensflare', label: 'Lens Flare', amount: 80, p: [['a', 'X', 0, 100, 72, 100], ['b', 'Y', 0, 100, 25, 100]] },
  { id: 'film', label: 'Film Emulation', amount: 80, p: [['a', '할레이션', 0, 100, 50, 100], ['b', '입자', 0, 100, 40, 100], ['c', '게이트 흔들림', 0, 100, 30, 100]] },
  { id: 'anamorphic', label: 'Anamorphic Streak', amount: 70, sp: 'streak', p: [['a', '기준 밝기', 0, 95, 70, 100], ['b', '길이', 10, 100, 60, 100]], colors: [['tint', '색', '#4f8dff']] },
  { id: 'bloom', label: 'Bloom', amount: 60, sp: 'glow', p: [['a', '기준 밝기', 0, 95, 55, 100], ['b', '반경', 4, 80, 28, 1]] },
  { id: 'rays', label: 'Light Rays', amount: 70, p: [['a', 'X', 0, 100, 50, 100], ['b', 'Y', 0, 100, 15, 100], ['c', '기준 밝기', 0, 95, 55, 100]] },
  { id: 'dither', label: 'Dither 1-bit', amount: 100, p: [['a', '점 크기', 1, 8, 2, 1]], colors: [['d1', '어두운 색', '#0a0a0a'], ['d2', '밝은 색', '#f2f2f2']] },
  { id: 'ascii', label: 'ASCII', amount: 100, p: [['a', '글자 크기', 4, 32, 10, 1], ['b', '원래 색', 0, 1, 1, 1]] },
  { id: 'nightvision', label: 'Night Vision', amount: 100, p: [['a', '노이즈', 0, 100, 40, 100]] },
  { id: 'thermal', label: 'Thermal', amount: 100, p: [] },
  { id: 'deepfry', label: 'Deep Fry', amount: 80, p: [['a', '강도', 0, 100, 60, 100]] },
  { id: 'pixelsort', label: 'Pixel Sort', amount: 100, p: [['a', '기준 밝기', 0, 100, 55, 100], ['b', '길이', 0, 100, 40, 100], ['c', '세로', 0, 1, 1, 1]] },
  { id: 'colorcycle', label: 'Color Cycle', amount: 80, p: [['a', '속도', 0, 100, 40, 100]] },
  { id: 'echo', label: 'Echo', amount: 80, sp: 'echo', p: [['a', '잔상', 0, 95, 75, 100]] },
  { id: 'cartoon', label: 'Cartoon', amount: 100, p: [['a', '선 두께', 1, 6, 2, 1], ['b', '단계', 2, 10, 5, 1]] },
  { id: 'datamosh', label: 'Datamosh', amount: 70, sp: 'mosh', p: [['a', '블록', 8, 64, 24, 1], ['b', '속도', 0, 100, 50, 100]] },
  { id: 'selcolor', label: 'Color Keep', amount: 100, p: [['a', '색상', 0, 360, 0, 1], ['b', '범위', 5, 90, 24, 1]] },
  // AI: 사람 인식 (render 의 opt.mask: R 사람, G 뼈대)
  { id: 'xray', label: 'X-Ray Skeleton', amount: 100, ai: true, p: [['a', '몸 어둡게', 0, 100, 75, 100], ['b', '뼈 밝기', 0, 100, 90, 100]], colors: [['bone', '뼈 색', '#e6f4ff']] },
  { id: 'silhouette', label: 'Black Silhouette', amount: 100, ai: true, p: [['a', '림 라이트', 0, 100, 40, 100]], colors: [['rim', '림 색', '#ffffff']] },
  { id: 'aura', label: 'Neon Aura', amount: 100, ai: true, p: [['a', '두께', 1, 40, 12, 1], ['b', '펄스', 0, 100, 30, 100], ['c', '번짐', 0, 100, 60, 100]], colors: [['c1', '색 1', '#ff2bd6'], ['c2', '색 2', '#2bf0ff']] },
  { id: 'bodyglow', label: 'Body Glow', amount: 100, ai: true, p: [['a', '밝기', 0, 100, 60, 100], ['b', '반경', 2, 40, 14, 1]], colors: [['glow', '색', '#ffd27a']] },
  { id: 'colorpop', label: 'Color Pop', amount: 100, ai: true, p: [['a', '배경 어둡게', 0, 100, 20, 100]] },
  { id: 'bgfx', label: 'Background', amount: 100, ai: true, p: [['a', '모드', 0, 3, 0, 1], ['b', '흐림', 1, 60, 20, 1]], colors: [['bg', '색', '#101010']] },
  { id: 'thermalbody', label: 'Thermal Body', amount: 100, ai: true, p: [] },
  { id: 'personglitch', label: 'Person Glitch', amount: 80, ai: true, p: [['a', '속도', 0, 100, 50, 100], ['b', 'RGB 분리', 0, 40, 10, 1]] },
  { id: 'negperson', label: 'Negative Person', amount: 100, ai: true, p: [] },
  { id: 'trail', label: 'Echo Trail', amount: 100, ai: true, sp: 'echo', p: [['a', '잔상', 0, 95, 82, 100]], colors: [['tc', '잔상 색', '#8a5cff']] },
  // 옛 캠코더 (u_fx 번호가 셰이더에 박혀 있어서 새 효과는 늘 맨 끝에 붙인다. 보이는 순서는 EFFECTS_UI)
  { id: 'camcorder', label: 'Camcorder', amount: 100, p: [['a', '포맷', 0, 2, 1, 1], ['b', '테이프 마모', 0, 100, 35, 100], ['c', '손떨림 · 자동', 0, 100, 45, 100],
    ['d', '화면 표시', 0, 3, 2, 1], ['e', '연도', 1985, 2009, 1998, 1], ['f', '월', 1, 12, 12, 1], ['g', '일', 1, 31, 24, 1], ['h', '시', 0, 23, 16, 1], ['i', '화면비', 0, 1, 0, 1]] },
];
// 모드 슬라이더의 이름 (값 → 표시)
// 배열이면 첫 값(a), 객체면 키마다
export const EFFECT_MODES = { mirror: ['좌우', '상하', '네 방향'], bgfx: ['흐림', '검정', '단색', '흑백'],
  camcorder: { a: ['VHS-C', 'Hi8', 'MiniDV'], d: ['끔', '날짜', 'REC + 날짜', 'PLAY + 날짜'], i: ['원래 비율', '4:3'] } };
export const modeOf = (id, k) => { const m = EFFECT_MODES[id]; return !m ? null : Array.isArray(m) ? (k === 'a' ? m : null) : m[k] || null; };
export const EFFECT_INDEX = Object.fromEntries(EFFECTS.map((e, i) => [e.id, i]));
// 목록에 보이는 순서 (Camcorder 는 VHS · CRT 옆)
export const EFFECTS_UI = (() => { const l = EFFECTS.filter((e) => e.id !== 'camcorder'); l.splice(l.findIndex((e) => e.id === 'crt') + 1, 0, EFFECTS[EFFECT_INDEX.camcorder]); return l; })();
export function newEffect(id) {
  const d = EFFECTS[EFFECT_INDEX[id]]; const fx = { type: id, amount: d.amount };
  for (const [k, , , , def] of d.p) fx[k] = def;
  for (const [k, , def] of d.colors || []) fx[k] = def;
  return fx;
}

/* ---------------- 커브 ---------------- */
export const IDENTITY_CURVE = [[0, 0], [1, 1]];
const isIdentityCurve = (p) => !p || (p.length === 2 && p[0][0] === 0 && p[0][1] === 0 && p[1][0] === 1 && p[1][1] === 1);
export const curvesIdentity = (cv) => !cv || ['m', 'r', 'g', 'b'].every((k) => isIdentityCurve(cv[k]));
// 단조 큐빅(Fritsch–Carlson) 보간
export function curveFn(pts) {
  const p = (pts && pts.length >= 2 ? pts : IDENTITY_CURVE).slice().sort((a, b) => a[0] - b[0]);
  const n = p.length, xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    return Math.min(1, Math.max(0, y));
  };
}
function buildLut(cv) {
  const fm = curveFn(cv.m), f = [curveFn(cv.r), curveFn(cv.g), curveFn(cv.b)];
  const a = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) { const x = fm(i / 255); for (let c = 0; c < 3; c++) a[i * 4 + c] = Math.round(f[c](x) * 255); a[i * 4 + 3] = 255; }
  return a;
}

/* ---------------- 셰이더 ---------------- */
const FX = (id) => EFFECT_INDEX[id];
// ASCII 글자 모양 (4x5, 위 줄부터). 밝기 순서.
const GLYPHS = [
  ['0000', '0000', '0000', '0000', '0000'], ['0000', '0000', '0000', '0000', '0100'], ['0000', '0100', '0000', '0100', '0000'],
  ['0000', '0000', '1110', '0000', '0000'], ['0000', '1110', '0000', '1110', '0000'], ['0000', '0100', '1110', '0100', '0000'],
  ['1010', '0100', '1110', '0100', '1010'], ['1010', '1111', '1010', '1111', '1010'], ['1101', '1010', '0100', '0101', '1011'],
  ['0110', '1001', '1011', '1000', '0111'],
].map((rows) => rows.reduce((s, r, y) => s + [...r].reduce((a, b, x) => a + (b === '1' ? 2 ** (y * 4 + x) : 0), 0), 0));
const glyphGLSL = GLYPHS.map((v, i) => `${i ? 'else ' : ''}if(gi<${i}.5) code=${v}.0;`).join(' ');

// 캠코더 화면 표시(OSD) 글꼴 5x7. 위 4줄 = 20비트, 아래 3줄 = 15비트 (왼쪽 칸이 낮은 비트)
const OSD_CH = '0123456789 :.>*ABCDEFGJLMNOPRSTUVY';
const OSD_FONT = {
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00010 00100 01000 11111',
  3: '11111 00010 00100 00010 00001 10001 01110', 4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110',
  9: '01110 10001 10001 01111 00001 00010 01100', ' ': '00000 00000 00000 00000 00000 00000 00000', ':': '00000 01100 01100 00000 01100 01100 00000',
  '.': '00000 00000 00000 00000 00000 01100 01100', '>': '10000 11000 11100 11110 11100 11000 10000', '*': '00000 01110 11111 11111 11111 01110 00000',
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11100 10010 10001 10001 10001 10010 11100', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', J: '00111 00010 00010 00010 00010 10010 01100', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000', R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  Y: '10001 10001 01010 00100 00100 00100 00100',
};
const OID = (ch) => OSD_CH.indexOf(ch);
const osdFontGLSL = [...OSD_CH].map((ch, i) => {
  const rows = OSD_FONT[ch].split(' '); let hi = 0, lo = 0;
  rows.forEach((r, y) => [...r].forEach((b, x) => { if (b === '1') { if (y < 4) hi += 2 ** (y * 5 + x); else lo += 2 ** ((y - 4) * 5 + x); } }));
  return `if(id<${i}.5) return vec2(${hi}.0,${lo}.0);`;
}).join(' ');
const osdMonGLSL = [...'JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC'].map((ch, i) => `if(i<${i}.5) return ${OID(ch)}.0;`).join(' ');

const VS = `attribute vec2 a_pos; varying vec2 v_uv;
void main(){ v_uv = vec2((a_pos.x+1.0)*0.5, (1.0-a_pos.y)*0.5); gl_Position = vec4(a_pos,0.0,1.0); }`;
const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); float a=hash(i), b=hash(i+vec2(1.0,0.0)), c=hash(i+vec2(0.0,1.0)), d=hash(i+vec2(1.0,1.0)); vec2 u=f*f*(3.0-2.0*f); return mix(mix(a,b,u.x),mix(c,d,u.x),u.y); }
float luma(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
bool inb(vec2 uv){ return uv.x>=0.0 && uv.x<=1.0 && uv.y>=0.0 && uv.y<=1.0; }
vec4 unpm(vec4 c){ return c.a>0.0001 ? vec4(c.rgb/c.a, c.a) : vec4(0.0); }
`;
const FS = HEAD + `
uniform sampler2D u_tex; uniform sampler2D u_lut; uniform sampler2D u_pmask;
uniform vec2 u_res; uniform float u_ppu; uniform float u_time;
uniform vec4 u_g0, u_g1, u_g2, u_g3, u_g4, u_g5;
uniform vec3 u_shC, u_midC, u_hiC, u_c1, u_c2;
uniform float u_pm, u_flip, u_hasMask;
uniform vec4 u_fx[${EFFECTS.length}];
uniform vec4 u_cam, u_cam2; // 캠코더: (표시, 연도, 월, 일), (시, 4:3)
vec2 g_off;
float luma6(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
vec2 iq6(vec3 c){ return vec2(dot(c, vec3(0.596,-0.274,-0.322)), dot(c, vec3(0.211,-0.523,0.312))); }
vec3 yiq2rgb(float y, vec2 q){ return vec3(y+0.956*q.x+0.621*q.y, y-0.272*q.x-0.647*q.y, y-1.106*q.x+1.703*q.y); }
// ---- 캠코더 색 ----
float band(float a, float c, float w){ float d = abs(mod(a-c+3.14159265, 6.2831853)-3.14159265); return exp(-d*d/(w*w)); }
// YIQ 평면에서 색마다 돌리고(색조) 늘린다(채도). 각: 살색 0.05 · 빨강 0.34 · 자홍 1.09 · 파랑 2.37 · 청록 -2.8 · 초록 -2.05 · 노랑 -0.77
// VHS-C: 빨강·살색이 뜨겁고 주황 쪽, 초록은 노랗게 · 탁하게, 파랑은 청록 쪽으로 빠지고 옅음
// Hi8: 살색이 살짝 분홍(당시 CCD), 초록 약간 노랑, 하늘 청록, 전체 채도 높음 / MiniDV: 깨끗하고 진함, 하늘만 살짝 청록
vec2 camHue(vec2 iq, float fmt){
  float ch = length(iq); if(ch<1e-4) return iq; float an = atan(iq.y, iq.x);
  float wS=band(an,0.05,0.35), wR=band(an,0.34,0.35), wM=band(an,1.09,0.4), wB=band(an,2.37,0.55), wG=band(an,-2.05,0.6), wY=band(an,-0.77,0.4);
  float rot, sat;
  if(fmt<0.5){ rot = wG*0.22 + wB*0.16 - wS*0.07 - wM*0.1; sat = 1.0 + wR*0.18 + wS*0.06 + wY*0.04 - wG*0.2 - wB*0.22; }
  else if(fmt<1.5){ rot = wG*0.14 + wB*0.12 + wS*0.06; sat = 1.12 + wR*0.12 + wS*0.02 - wG*0.05 - wB*0.02; }
  else { rot = wG*0.05 + wB*0.07 - wS*0.03; sat = 1.16 + wB*0.06 + wR*0.04; }
  an += rot; return vec2(cos(an), sin(an))*ch*sat;
}
// ---- 캠코더 OSD ----
vec2 glyph5(float id){ ${osdFontGLSL} return vec2(0.0); }
float monCh(float m, float k){ float i=(m-1.0)*3.0+k; ${osdMonGLSL} return 10.0; }
float gbit(float id, vec2 c){
  if(c.x<0.0 || c.y<0.0 || c.x>=5.0 || c.y>=7.0) return 0.0;
  vec2 g = glyph5(id); float r=floor(c.y), x=floor(c.x);
  float v = r<4.0 ? g.x : g.y; float idx = (r<4.0 ? r : r-4.0)*5.0 + x;
  return mod(floor(v/exp2(idx)+0.0001), 2.0); }
float dg(float v, float p){ return mod(floor(v/p+0.0001), 10.0); }
// 줄: 0 시각 "4:37:12 PM", 1 날짜 "DEC 24 1998", 2 "* REC" / "> PLAY", 3 "SP" / 테이프 카운터
float osdCh(float line, float i){
  if(line<0.5){
    float S = u_cam2.x*3600.0 + 37.0*60.0 + 12.0 + floor(u_time);
    float h24 = mod(floor(S/3600.0), 24.0), mi = mod(floor(S/60.0), 60.0), se = mod(floor(S), 60.0);
    float h12 = mod(h24, 12.0); if(h12<0.5) h12 = 12.0;
    if(i<0.5) return h12>=9.5 ? 1.0 : 10.0; if(i<1.5) return mod(h12, 10.0); if(i<2.5) return 11.0;
    if(i<3.5) return floor(mi/10.0); if(i<4.5) return mod(mi, 10.0); if(i<5.5) return 11.0;
    if(i<6.5) return floor(se/10.0); if(i<7.5) return mod(se, 10.0); if(i<8.5) return 10.0;
    if(i<9.5) return h24<12.0 ? ${OID('A')}.0 : ${OID('P')}.0; return ${OID('M')}.0;
  }
  if(line<1.5){
    if(i<2.5) return monCh(clamp(u_cam.z,1.0,12.0), i); if(i<3.5) return 10.0;
    if(i<4.5) return u_cam.w>=9.5 ? floor(u_cam.w/10.0) : 10.0; if(i<5.5) return mod(u_cam.w, 10.0); if(i<6.5) return 10.0;
    if(i<7.5) return dg(u_cam.y, 1000.0); if(i<8.5) return dg(u_cam.y, 100.0); if(i<9.5) return dg(u_cam.y, 10.0); return dg(u_cam.y, 1.0);
  }
  if(line<2.5){
    if(u_cam.x<2.5){ if(i<0.5) return 14.0; if(i<1.5) return 10.0; if(i<2.5) return ${OID('R')}.0; if(i<3.5) return ${OID('E')}.0; return ${OID('C')}.0; }
    if(i<0.5) return 13.0; if(i<1.5) return 10.0; if(i<2.5) return ${OID('P')}.0; if(i<3.5) return ${OID('L')}.0; if(i<4.5) return ${OID('A')}.0; return ${OID('Y')}.0;
  }
  if(u_cam.x<2.5){ if(i<0.5) return ${OID('S')}.0; return ${OID('P')}.0; }
  float tc = floor(u_time); float th = mod(floor(tc/3600.0), 10.0), tm = mod(floor(tc/60.0), 60.0), ts = mod(tc, 60.0);
  if(i<0.5) return th; if(i<1.5) return 11.0; if(i<2.5) return floor(tm/10.0); if(i<3.5) return mod(tm, 10.0); if(i<4.5) return 11.0; if(i<5.5) return floor(ts/10.0); return mod(ts, 10.0);
}
// 켜진 글자 칸이면 1, 빨간 점(●)이면 2
float osdLine(vec2 fp, float line, float n){
  if(fp.x<0.0 || fp.y<0.0 || fp.y>=7.0 || fp.x>=n*6.0) return 0.0;
  float sl = floor(fp.x/6.0); float id = osdCh(line, sl);
  return gbit(id, vec2(fp.x-sl*6.0, fp.y))*(abs(id-14.0)<0.5 ? 2.0 : 1.0); }
void osdDraw(inout vec4 o, vec2 lp, vec2 org, float fpx, float line, float n){
  vec2 fp = (lp-org)/fpx;
  if(fp.x<-1.0 || fp.y<-1.0 || fp.x>n*6.0+1.0 || fp.y>8.0) return;
  float a0 = osdLine(fp+vec2(-0.2,0.0), line, n), a1 = osdLine(fp+vec2(0.2,0.0), line, n);
  float on = (min(a0,1.0)+min(a1,1.0))*0.5; bool red = max(a0,a1)>1.5;
  float sh = max(max(osdLine(fp+vec2(-0.45,-0.45),line,n), osdLine(fp+vec2(0.45,-0.45),line,n)), max(osdLine(fp+vec2(-0.45,0.55),line,n), osdLine(fp+vec2(0.55,0.55),line,n)));
  vec3 col = red ? vec3(0.93,0.1,0.08) : vec3(0.95,0.96,0.93);
  float al = max(on, min(sh,1.0)*0.7);
  if(al>0.0) o = vec4(mix(o.rgb*(1.0-al), col, on), max(o.a, al));
}
vec4 osdAll(vec2 lp, vec2 F){
  vec4 o = vec4(0.0); float fpx = max(1.0, F.y*0.0066); vec2 mg = F*vec2(0.07, 0.075);
  float rx = F.x - mg.x - 65.0*fpx;
  osdDraw(o, lp, vec2(rx, F.y-mg.y-7.0*fpx), fpx, 1.0, 11.0);
  osdDraw(o, lp, vec2(rx, F.y-mg.y-17.0*fpx), fpx, 0.0, 11.0);
  if(u_cam.x>1.5){
    osdDraw(o, lp, mg, fpx, 2.0, u_cam.x<2.5 ? 5.0 : 6.0);
    float n3 = u_cam.x<2.5 ? 2.0 : 7.0;
    osdDraw(o, lp, vec2(F.x-mg.x-(n3*6.0-1.0)*fpx, mg.y), fpx, 3.0, n3);
  }
  return o;
}
// 늘 premultiplied 로 돌려준다 (u_pm: 입력이 이미 premultiplied, u_flip: 프레임버퍼 입력)
vec4 tex(vec2 uv){ if(!inb(uv)) return vec4(0.0); vec4 c = texture2D(u_tex, u_flip>0.5 ? vec2(uv.x, 1.0-uv.y) : uv); if(u_pm<0.5) c.rgb *= c.a; return c; }
vec4 tap(vec2 uv){ vec4 c = tex(uv); if(g_off.x != 0.0 || g_off.y != 0.0){ c.r = tex(uv+g_off).r; c.b = tex(uv-g_off).b; } return c; }
vec4 blurTap(vec2 uv, float r){
  vec4 s = tap(uv); float n = 1.0;
  for(int i=0;i<12;i++){ float a = float(i)*0.5235988; vec2 d = vec2(cos(a),sin(a))*r/u_res; s += tap(uv+d); s += tap(uv+d*0.5); n += 2.0; }
  return s/n;
}
// 사람 마스크: R 사람, G 뼈대 (원본 이미지 좌표)
vec4 PM(vec2 q){ return (u_hasMask>0.5 && inb(q)) ? texture2D(u_pmask, q) : vec4(0.0); }
float pmSoft(vec2 q, float r){ float m=PM(q).r; for(int i=0;i<16;i++){ float a=float(i)*0.3926991; vec2 d=vec2(cos(a),sin(a))*r/u_res; m += PM(q+d).r + PM(q+d*0.5).r; } return m/33.0; }
float pmMin(vec2 q, float r){ float m=PM(q).r; for(int i=0;i<12;i++){ float a=float(i)*0.5235988; m=min(m, PM(q+vec2(cos(a),sin(a))*r/u_res).r); } return m; }
vec3 thermalC(float x){ x=clamp(x,0.0,1.0);
  vec3 c = mix(vec3(0.0,0.0,0.12), vec3(0.15,0.0,0.6), smoothstep(0.0,0.2,x));
  c = mix(c, vec3(0.75,0.0,0.6), smoothstep(0.2,0.4,x)); c = mix(c, vec3(1.0,0.2,0.0), smoothstep(0.4,0.6,x));
  c = mix(c, vec3(1.0,0.85,0.0), smoothstep(0.6,0.8,x)); return mix(c, vec3(1.0), smoothstep(0.8,1.0,x)); }
vec3 hueRot(vec3 c, float an){ float cs=cos(an), sn=sin(an);
  vec3 q = vec3(dot(c,vec3(0.299,0.587,0.114)), dot(c,vec3(0.596,-0.274,-0.322)), dot(c,vec3(0.211,-0.523,0.312)));
  q.yz = vec2(q.y*cs-q.z*sn, q.y*sn+q.z*cs);
  return vec3(dot(q,vec3(1.0,0.956,0.621)), dot(q,vec3(1.0,-0.272,-0.647)), dot(q,vec3(1.0,-1.106,1.703))); }
float hue01(vec3 c){ float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)), d=mx-mn; if(d<1e-4) return -1.0;
  float h = mx==c.r ? mod((c.g-c.b)/d, 6.0) : (mx==c.g ? (c.b-c.r)/d+2.0 : (c.r-c.g)/d+4.0); return h/6.0; }
float bayer2(vec2 a){ a=floor(a); return fract(a.x/2.0 + a.y*a.y*0.75); }
float bayer8(vec2 a){ return bayer2(a*0.25)*0.0625 + bayer2(a*0.5)*0.25 + bayer2(a); }
void main(){
  vec2 uv = v_uv; float t = u_time; vec4 f; float fr = floor(t*24.0);
  // ---- 기하 ----
  f = u_fx[14]; if(f.x>0.0){ float tt=floor(t*(6.0+f.y*18.0)); vec2 o=vec2(hash(vec2(tt,1.3))-0.5, hash(vec2(tt,7.1))-0.5)*0.035*f.x; float z=1.0+0.06*f.x; uv=(uv-0.5)/z+0.5+o; }
  f = u_fx[${FX('film')}]; if(f.x>0.0){ uv += vec2(vnoise(vec2(t*4.0,1.0))-0.5, vnoise(vec2(t*3.0,7.0))-0.5)*0.006*f.w*f.x; float z=1.0+0.01*f.w*f.x; uv=(uv-0.5)/z+0.5; }
  // ---- 옛 캠코더: 손떨림(손 + 광학 보정이 남긴 느린 흔들림) · 싸구려 줌렌즈 술통 왜곡 · 오버스캔 · 아날로그 시간축 흔들림 ----
  vec4 cm = u_fx[${FX('camcorder')}]; float cmA = cm.x; vec4 cbox = vec4(0.0,0.0,1.0,1.0);
  float cmAna = 1.0-step(1.5, cm.y); // VHS-C · Hi8 = 아날로그 테이프, MiniDV = 디지털
  float cmFocus = 0.0, cmMean = 0.4, cmEdge = 0.0, cmRs = 0.0;
  if(cmA>0.0){
    float ar = u_res.x/u_res.y;
    if(u_cam2.y>0.5){ float fw=min(1.0,(4.0/3.0)/ar), fh=min(1.0,ar/(4.0/3.0)); cbox=vec4(0.5-fw*0.5, 0.5-fh*0.5, fw, fh); }
    vec2 q0 = (v_uv-cbox.xy)/cbox.zw;
    float hs = cm.w*cmA, wr = cm.z*cmA, fld = floor(t*59.94);
    // 자동 초점이 가끔 헤맴 (약 9초마다 60% 확률로 0.9초)
    float fph = t/9.0; float fk = fract(fph);
    cmFocus = step(hash(vec2(floor(fph), 21.0)), 0.6)*smoothstep(0.0,0.04,fk)*(1.0-smoothstep(0.04,0.1,fk))*cm.w;
    vec2 d = (uv-0.5)*vec2(ar,1.0);
    float rot = (vnoise(vec2(t*0.37, 11.0))-0.5)*0.03*hs;
    d = mat2(cos(rot),sin(rot),-sin(rot),cos(rot))*d;
    vec2 drift = (vec2(vnoise(vec2(t*0.53,3.1)), vnoise(vec2(t*0.47,8.7)))-0.5)*0.034
               + (vec2(vnoise(vec2(t*2.7,1.7)), vnoise(vec2(t*2.3,5.2)))-0.5)*0.009
               + (vec2(hash(vec2(fld,1.0)), hash(vec2(fld,2.0)))-0.5)*0.0012;
    d += drift*hs;
    d *= 1.0 + 0.05*cmA*(dot(d,d)-0.3);
    d /= 1.0 + 0.03*cmA + 0.05*hs;
    uv = d/vec2(ar,1.0)+0.5;
    float ln = floor(q0.y*480.0);
    uv.x += cmAna*((vnoise(vec2(ln*0.045, t*6.0))-0.5)*0.0022*(0.3*cmA+wr) + (hash(vec2(ln, fld))-0.5)*0.0006*wr);
    uv.x += cmAna*wr*(1.0-smoothstep(0.0,0.05,q0.y))*(vnoise(vec2(t*3.0, 2.0))-0.3)*0.02;
    float hsw = smoothstep(0.975, 0.995, q0.y);
    uv.x += cmAna*cmA*hsw*(0.012 + 0.03*vnoise(vec2(q0.y*90.0, t*15.0)))*(0.4+cm.z);
    float tbd = abs(q0.y - fract(t*0.045+0.3));
    if(cmAna>0.5 && cm.z>0.35 && tbd<0.025) uv.x += (hash(vec2(ln, fld))-0.5)*0.03*(cm.z-0.35)*cmA*(1.0-tbd/0.025);
    // 녹화 시작 지직 (클립 첫 0.45초: 아날로그는 화면이 위로 말려 올라가며 줄이 흔들림)
    cmRs = (1.0-smoothstep(0.0, 0.45, t))*min(1.0, wr*1.3);
    if(cmAna>0.5){ uv.y += cmRs*cmRs*0.12; uv.x += cmRs*(hash(vec2(ln*0.3, fld))-0.5)*0.04; }
  }
  f = u_fx[22]; if(f.x>0.0){ float ph=t*f.w*10.0; uv += vec2(sin(uv.y*f.z*6.2831853+ph), cos(uv.x*f.z*6.2831853+ph*0.8))*f.y*0.04*f.x; }
  f = u_fx[23]; if(f.x>0.0){ vec2 asp=vec2(u_res.x/u_res.y,1.0); vec2 d=(uv-0.5)*asp; float r=length(d); float R=max(0.01,f.z*0.7);
    if(r<R){ float k=1.0-r/R; float ang=radians(f.y)*k*k*f.x; float cs=cos(ang), sn=sin(ang); d=vec2(d.x*cs-d.y*sn, d.x*sn+d.y*cs); uv=d/asp+0.5; } }
  f = u_fx[24]; if(f.x>0.0){ vec2 asp=vec2(u_res.x/u_res.y,1.0); vec2 d=(uv-0.5)*asp; float r=length(d); float seg=6.2831853/max(2.0,floor(f.y+0.5));
    float an=atan(d.y,d.x)+radians(f.z); an=mod(an,seg); an=abs(an-seg*0.5); uv=mix(uv, vec2(cos(an),sin(an))*r/asp+0.5, f.x); }
  f = u_fx[12]; if(f.x>0.0){ if(f.y<0.5 || f.y>1.5){ if(uv.x>0.5) uv.x=1.0-uv.x; } if(f.y>0.5){ if(uv.y>0.5) uv.y=1.0-uv.y; } }
  f = u_fx[13]; if(f.x>0.0){ vec2 c=uv-0.5; float r2=dot(c,c); float k=f.x*1.6; uv=0.5+c*(1.0+k*r2)/(1.0+k*0.5); }
  float curv = u_fx[3].x*u_fx[3].y + u_fx[0].x*0.25;
  vec2 cuv = uv;
  if(curv>0.0){ vec2 c=uv*2.0-1.0; c += c*(c.yx*c.yx)*curv*0.18; uv=c*0.5+0.5; cuv=uv; }
  bool outside = curv>0.0 && !inb(uv);
  f = u_fx[2]; if(f.x>0.0){
    uv.x += sin(uv.y*40.0+t*3.0)*0.0015*f.x + (vnoise(vec2(uv.y*120.0, t*8.0))-0.5)*0.004*f.x;
    float band = fract(t*0.15*(0.5+f.z)); if(abs(uv.y-(1.0-band)) < 0.03*f.z) uv.x += (hash(vec2(floor(uv.y*300.0), floor(t*30.0)))-0.5)*0.03*f.x;
    if(uv.y > 0.955) uv.x += (vnoise(vec2(uv.y*80.0, t*20.0))-0.3)*0.05*f.x; // 헤드 스위칭
  }
  f = u_fx[4]; if(f.x>0.0){ float tt=floor(t*(4.0+f.y*20.0)); float band=floor(uv.y*(8.0+hash(vec2(tt,3.0))*30.0)); if(hash(vec2(band,tt)) < f.x*0.35) uv.x += (hash(vec2(band*1.7,tt))-0.5)*0.15*f.x;
    vec2 bs = vec2(6.0+hash(vec2(tt,5.0))*20.0, 4.0+hash(vec2(tt,8.0))*14.0); vec2 bl = floor(uv*bs);
    if(hash(bl+tt*0.71) < f.z*f.x*0.18) uv += (vec2(hash(bl+tt), hash(bl-tt))-0.5)*0.08*f.x; }
  f = u_fx[${FX('personglitch')}]; if(f.x>0.0 && PM(uv).r>0.3){ float tt=floor(t*(4.0+f.y*22.0)); float band=floor(uv.y*(20.0+hash(vec2(tt,2.0))*40.0));
    if(hash(vec2(band,tt)) < 0.45*f.x) uv.x += (hash(vec2(band*1.3,tt))-0.5)*0.08*f.x; }
  f = u_fx[0]; if(f.x>0.0){
    uv.x += (hash(vec2(floor(t*24.0),2.0))-0.5)*0.003*f.x;
    vec2 b = mix(vec2(1.0), vec2(max(1.0,f.y*u_ppu*0.9), max(1.0,f.y*u_ppu)), f.x); uv=(floor(uv*u_res/b)+0.5)*b/u_res;
  }
  f = u_fx[1]; if(f.x>0.0){ vec2 b = vec2(mix(1.0, max(1.0, f.y*u_ppu), f.x)); uv=(floor(uv*u_res/b)+0.5)*b/u_res; }
  f = u_fx[${FX('dither')}]; if(f.x>0.0){ vec2 b=vec2(max(1.0,f.y*u_ppu)); uv=(floor(uv*u_res/b)+0.5)*b/u_res; }
  float acell = max(4.0, u_fx[${FX('ascii')}].y*u_ppu);
  if(u_fx[${FX('ascii')}].x>0.0){ vec2 b=vec2(acell); uv=(floor(uv*u_res/b)+0.5)*b/u_res; }
  // ---- 샘플링 (색 분리) ----
  g_off = vec2(0.0);
  f = u_fx[5]; if(f.x>0.0){ float an=radians(f.z); vec2 dir = f.w>0.5 ? (uv-0.5)*2.0*vec2(u_res.x/u_res.y,1.0) : vec2(cos(an),sin(an)); g_off += dir*f.y*u_ppu*f.x/u_res; }
  f = u_fx[4]; if(f.x>0.0) g_off += vec2((hash(vec2(floor(t*12.0),9.0))-0.5)*0.02*f.x, 0.0);
  f = u_fx[2]; if(f.x>0.0) g_off += vec2(f.y*5.0*u_ppu*f.x, 0.0)/u_res;
  f = u_fx[0]; if(f.x>0.0) g_off += vec2(3.0*u_ppu*f.x, 0.0)/u_res;
  f = u_fx[25]; if(f.x>0.0) g_off += (uv-0.5)*2.0*f.y*u_ppu*f.x/u_res.x;
  f = u_fx[${FX('personglitch')}]; if(f.x>0.0 && PM(uv).r>0.3){ float tt=floor(t*(3.0+f.y*12.0)); g_off += vec2(f.z*u_ppu*(0.5+hash(vec2(tt,4.0))), (hash(vec2(tt,6.0))-0.5)*f.z*u_ppu)*f.x/u_res; }
  vec4 s; float br = u_g4.y*24.0*u_ppu;
  if(br > 0.5) s = blurTap(uv, br); else s = tap(uv);
  // 캠코더 신호. 테이프·센서가 실제로 담을 수 있던 만큼만:
  // 밝기 해상도 가로 VHS 약 240 · Hi8 400 · DV 500 TV선, 세로는 인터레이스 + 콤 필터로 줄 수보다 낮게, 모서리는 싸구려 줌렌즈라 더 흐림.
  // 색 해상도는 훨씬 낮음: 아날로그 컬러 언더(약 0.5MHz) → 가로로 넓게 번지고 오른쪽으로 밀리며 두 줄씩 섞임, DV 4:1:1 → 가로 4칸 덩어리.
  // 윤곽 보정(디테일): 1화소 남짓한 흰 테두리(검은 쪽은 셋업에 눌려 약함), 아주 작은 결은 코어링으로 지움.
  // 아날로그 신호 반사의 옅은 고스트, 복합 영상의 크로스 컬러(촘촘한 무늬에 무지개 반짝임), 줄마다 색 진하기·색조 흔들림.
  // 렌즈 베일링 글레어 + CCD 블루밍, 밝은 경계의 보라 프린지(Hi8·DV), CCD 세로 번짐(하얗게 날아간 작은 광원 위아래로만).
  if(cmA>0.0){
    float fwPx = cbox.z*u_res.x, fhPx = cbox.w*u_res.y;
    float nat = cm.y<0.5 ? 300.0 : (cm.y<1.5 ? 500.0 : 660.0);
    float vres = cm.y<0.5 ? 300.0 : (cm.y<1.5 ? 350.0 : 420.0);
    vec2 qs = (uv-cbox.xy)/cbox.zw; float rc = length(qs-0.5)*1.41;
    vec2 ph = vec2(fwPx/nat/u_res.x, fhPx/vres/u_res.y)*(1.0 + 1.1*rc*rc + 3.5*cmFocus);
    float Y=0.0, wt=0.0;
    for(int i=-2;i<=2;i++) for(int j=-1;j<=1;j++){ float x=float(i), y=float(j); float w=exp(-x*x/2.2-y*y/1.2);
      Y += luma6(unpm(tap(uv+ph*vec2(x*0.62, y*0.6))).rgb)*w; wt += w; }
    Y /= wt;
    float Yw=0.0, ww=0.0;
    for(int i=-3;i<=3;i++){ float x=float(i); float w=exp(-x*x/4.5); Yw += luma6(unpm(tap(uv+vec2(ph.x*x*1.05, 0.0))).rgb)*w; ww += w; }
    Yw /= ww;
    float Y0 = luma6(unpm(s).rgb);
    float dd = Y-Yw; dd = sign(dd)*max(abs(dd)-0.012, 0.0); cmEdge = abs(dd);
    float sk = (cm.y<0.5 ? 1.25 : (cm.y<1.5 ? 1.05 : 1.15))*(1.0-0.85*cmFocus);
    float Ys = Y + dd*sk*(dd>0.0 ? 1.0 : 0.55);
    Ys = mix(Ys, luma6(unpm(tap(uv+vec2(ph.x*3.5, 0.0))).rgb), 0.07*cmAna);
    // 색
    float lnI = floor(qs.y*480.0);
    vec2 cc = uv + vec2(cmAna*fwPx/720.0*3.0/u_res.x, 0.0); float cw;
    if(cmAna>0.5) cw = fwPx/(cm.y<0.5 ? 42.0 : 52.0)/u_res.x*0.3;
    else { float bw = 4.0*fwPx/720.0/u_res.x; cc.x = (floor((cc.x-cbox.x)/bw)+0.5)*bw+cbox.x; cw = bw*0.18; }
    vec2 IQ = vec2(0.0); float wc = 0.0;
    for(int i=-4;i<=4;i++){ float x=float(i); float w=exp(-x*x/8.0); IQ += iq6(unpm(tap(cc+vec2(cw*x, (mod(x+4.0,2.0)-0.5)*1.6*ph.y*cmAna))).rgb)*w; wc += w; }
    IQ /= wc;
    if(cmAna>0.5){
      float fld = floor(t*59.94); float wr = cm.z;
      IQ *= 1.0 + (vnoise(vec2(lnI*0.35, t*9.0))-0.5)*0.2*(0.4+wr);
      float pe = (vnoise(vec2(lnI*0.08, t*4.0))-0.5)*0.14*(0.3+wr); IQ = vec2(IQ.x*cos(pe)-IQ.y*sin(pe), IQ.x*sin(pe)+IQ.y*cos(pe));
      float hf = Y0-Y; float sc = qs.x*190.0*6.2831853 + lnI*3.14159265 + fld*3.14159265;
      IQ += hf*0.55*vec2(cos(sc), sin(sc))*(0.6+wr);
    }
    // 글레어 · 블루밍 · 보라 프린지
    float gl = 0.0;
    for(int k=0;k<8;k++){ float a=float(k)*0.7853982+0.39; vec2 dv=vec2(cos(a),sin(a));
      gl += max(luma6(unpm(tap(uv+dv*ph*3.0)).rgb)-0.78, 0.0) + max(luma6(unpm(tap(uv+dv*ph*8.5)).rgb)-0.78, 0.0)*0.6; }
    gl /= 8.0;
    Ys += gl*1.2;
    float pf = clamp(gl*5.0 - max(Y-0.5, 0.0)*5.0, 0.0, 1.0)*(cm.y<0.5 ? 0.15 : (cm.y<1.5 ? 0.6 : 1.0));
    IQ += vec2(0.02, 0.11)*pf;
    // CCD 세로 번짐: 하얗게 클립된 작은 광원이 있는 세로줄만
    float sm = 0.0; for(int j=0;j<24;j++){ vec3 cs = unpm(tex(vec2(uv.x, cbox.y+(float(j)+0.5)/24.0*cbox.w))).rgb; sm += smoothstep(0.988, 1.0, min(cs.r, min(cs.g, cs.b))); }
    sm /= 24.0; Ys += sm*(1.0-smoothstep(0.004, 0.022, sm))*7.0;
    // 장면 평균 밝기 (자동 노출 · 게인)
    float mL = 0.0; for(int i=0;i<3;i++) for(int j=0;j<3;j++) mL += luma6(unpm(tex(cbox.xy + cbox.zw*vec2(0.2+0.3*float(i), 0.2+0.3*float(j)))).rgb);
    cmMean = mL/9.0;
    float sa = s.a;
    s = mix(s, vec4(yiq2rgb(Ys, IQ)*sa, sa), cmA);
  }
  f = u_fx[2]; if(f.x>0.0){ vec3 cb=vec3(0.0); for(int i=-3;i<=3;i++) cb += tap(uv+vec2(float(i)*(1.0+f.y*4.0)*u_ppu/u_res.x, 0.0)).rgb; cb/=7.0;
    s.rgb = mix(s.rgb, luma(s.rgb) + (cb-luma(cb)), f.x); }
  f = u_fx[20]; if(f.x>0.0){ float an=radians(f.z); vec2 st=vec2(cos(an),sin(an))*f.y*u_ppu*f.x/u_res; vec4 acc=vec4(0.0); for(int i=0;i<16;i++) acc += tap(uv+st*(float(i)/15.0-0.5)); s = acc/16.0; }
  f = u_fx[21]; if(f.x>0.0){ vec4 acc=vec4(0.0); for(int i=0;i<16;i++){ float k=1.0-f.y*0.5*f.x*float(i)/15.0; acc += tap(0.5+(uv-0.5)*k); } s = acc/16.0; }
  f = u_fx[${FX('pixelsort')}]; if(f.x>0.0 && luma(unpm(s).rgb) > f.y){ vec2 dir = f.w>0.5 ? vec2(0.0,1.0) : vec2(1.0,0.0); float len=f.z*0.3;
    vec4 best=s; float bl=luma(unpm(s).rgb);
    for(int i=1;i<24;i++){ vec4 q=tap(uv-dir*len*float(i)/23.0); float lq=luma(unpm(q).rgb); if(lq<f.y) break; if(lq>bl){ bl=lq; best=q; } }
    s = mix(s, best, f.x); }
  vec3 rays = vec3(0.0);
  f = u_fx[${FX('rays')}]; if(f.x>0.0){ vec2 lp=vec2(f.y,f.z); float w=1.0, tw=0.0;
    for(int i=0;i<28;i++){ vec2 q=mix(uv, lp, float(i)/28.0*0.85); vec3 cq=unpm(tap(q)).rgb; rays += max(cq-f.w, 0.0)/(1.0-f.w+0.001)*w; tw+=w; w*=0.94; }
    rays = rays/tw*1.8; }
  float eg = 0.0; float ew = max(u_fx[26].x>0.0 ? u_fx[26].y : 0.0, u_fx[${FX('cartoon')}].x>0.0 ? u_fx[${FX('cartoon')}].y : 0.0);
  if(ew>0.0){ vec2 o=vec2(ew*u_ppu)/u_res;
    float a0=luma(tap(uv+vec2(-o.x,-o.y)).rgb), a1=luma(tap(uv+vec2(0.0,-o.y)).rgb), a2=luma(tap(uv+vec2(o.x,-o.y)).rgb);
    float b0=luma(tap(uv+vec2(-o.x,0.0)).rgb), b2=luma(tap(uv+vec2(o.x,0.0)).rgb);
    float c0=luma(tap(uv+vec2(-o.x,o.y)).rgb), c1=luma(tap(uv+vec2(0.0,o.y)).rgb), c2=luma(tap(uv+vec2(o.x,o.y)).rgb);
    float gx=(a2+2.0*b2+c2)-(a0+2.0*b0+c0), gy=(c0+2.0*c1+c2)-(a0+2.0*a1+a2); eg = clamp(length(vec2(gx,gy))*1.5, 0.0, 1.0); }
  if(u_g4.x > 0.0){ vec2 o = vec2(max(1.0,u_ppu))/u_res; vec4 nb=(tap(uv+vec2(o.x,0.0))+tap(uv-vec2(o.x,0.0))+tap(uv+vec2(0.0,o.y))+tap(uv-vec2(0.0,o.y)))*0.25; s.rgb += (s.rgb-nb.rgb)*u_g4.x*3.0; }
  vec3 hal = vec3(0.0);
  f = u_fx[${FX('film')}]; if(f.x>0.0 && f.y>0.0){ vec3 hb=unpm(blurTap(uv, 14.0*u_ppu)).rgb; hal = vec3(1.0,0.32,0.12)*max(luma(hb)-0.55,0.0)*2.2*f.y; }
  vec3 bgv = vec3(0.0); float bgk = 0.0;
  f = u_fx[${FX('bgfx')}]; if(f.x>0.0){ bgk = 1.0; if(f.y<0.5) bgv = unpm(blurTap(uv, max(1.0,f.z*u_ppu))).rgb; }
  s = unpm(s);
  if(outside) s = vec4(0.0,0.0,0.0,1.0);
  vec3 orig = clamp(s.rgb, 0.0, 1.0);
  // ---- 키잉 ----
  float ka = 1.0;
  f = u_fx[18]; if(f.x>0.0){
    vec2 cc = vec2(dot(orig,vec3(-0.1687,-0.3313,0.5)), dot(orig,vec3(0.5,-0.4187,-0.0813)));
    vec2 kc = vec2(dot(u_c1,vec3(-0.1687,-0.3313,0.5)), dot(u_c1,vec3(0.5,-0.4187,-0.0813)));
    float d = distance(cc, kc); float tol = f.y*0.35, sf = max(0.002, f.z*0.25);
    ka *= mix(1.0, smoothstep(tol, tol+sf, d), f.x);
    float sp = (1.0-smoothstep(tol, tol+sf+0.2, d))*f.w*f.x; orig = mix(orig, vec3(luma(orig)), sp); }
  f = u_fx[19]; if(f.x>0.0){ float k = smoothstep(f.y, f.y+max(0.002,f.z), luma(orig)); if(f.w>0.5) k = 1.0-k; ka *= mix(1.0, k, f.x); }
  vec3 c = orig;
  // ---- 색보정 ----
  c = pow(pow(c, vec3(2.2))*exp2(u_g0.x), vec3(1.0/2.2));
  c *= vec3(1.0+u_g1.w*0.16, 1.0-u_g2.x*0.12, 1.0-u_g1.w*0.16);
  c += u_g1.z*0.2;
  float bp = -u_g1.y*0.12, wp = 1.0-u_g1.x*0.25; c = (c-bp)/max(wp-bp, 0.05);
  float L = luma(clamp(c,0.0,1.0));
  c += u_g0.w*0.3*(1.0-L)*(1.0-L);
  c += u_g0.z*0.3*L*L;
  c = (c-0.45)*(1.0+u_g0.y)+0.45;
  L = clamp(luma(c),0.0,1.0); float bal = u_g5.y*0.25;
  float ws = 1.0-smoothstep(0.0, 0.55+bal, L), wh = smoothstep(0.45+bal, 1.0, L), wm = clamp(1.0-abs(L-(0.5+bal))*2.0, 0.0, 1.0);
  c += u_shC*ws + u_midC*wm + u_hiC*wh;
  c *= u_g3.xyz;
  if(u_g5.z > 0.5){ c = clamp(c,0.0,1.0)*(255.0/256.0)+0.5/256.0; c = vec3(texture2D(u_lut, vec2(c.r,0.5)).r, texture2D(u_lut, vec2(c.g,0.5)).g, texture2D(u_lut, vec2(c.b,0.5)).b); }
  if(u_g2.y != 0.0) c = hueRot(c, u_g2.y);
  L = luma(c); float sat = max(c.r,max(c.g,c.b)) - min(c.r,min(c.g,c.b));
  c = mix(vec3(L), c, u_g2.z*(1.0+u_g2.w*(1.0-clamp(sat,0.0,1.0))));
  c = c*(1.0-u_g4.z*0.3)+u_g4.z*0.12;
  c = mix(orig, clamp(c,0.0,1.0), u_g3.w);
  // ---- 스타일 ----
  vec2 p = v_uv*u_res;
  f = u_fx[${FX('selcolor')}]; if(f.x>0.0){ float h=hue01(orig); float d = h<0.0 ? 1.0 : abs(fract(h - f.y/360.0 + 0.5)-0.5)*360.0; float sw = max(0.0, max(orig.r,max(orig.g,orig.b))-min(orig.r,min(orig.g,orig.b)));
    float keep = (1.0-smoothstep(f.z*0.5, f.z, d))*smoothstep(0.08, 0.25, sw); c = mix(c, mix(vec3(luma(c)), c, keep), f.x); }
  f = u_fx[9]; if(f.x>0.0){ float lv=max(2.0,f.y)-1.0; c = mix(c, floor(c*lv+0.5)/lv, f.x); }
  f = u_fx[${FX('cartoon')}]; if(f.x>0.0){ float lv=max(2.0,f.z)-1.0; vec3 q = floor(clamp(mix(vec3(luma(c)), c, 1.25),0.0,1.0)*lv+0.5)/lv; q *= 1.0-smoothstep(0.18, 0.45, eg); c = mix(c, q, f.x); }
  f = u_fx[11]; if(f.x>0.0){ c = mix(c, mix(u_c1, u_c2, luma(c)), f.x); }
  f = u_fx[10]; if(f.x>0.0){ float cell=max(3.0, f.y*u_ppu); vec2 q=mat2(0.7071,-0.7071,0.7071,0.7071)*p; vec2 g=mod(q,cell)-cell*0.5;
    float rad=cell*0.5*sqrt(1.0-clamp(luma(c),0.0,1.0))*1.35; float dt=1.0-smoothstep(rad-1.0, rad+1.0, length(g)); c = mix(c, mix(vec3(0.97), c*0.55, dt), f.x); }
  f = u_fx[${FX('dither')}]; if(f.x>0.0){ float b=max(1.0,f.y*u_ppu); float th=bayer8(p/b); c = mix(c, mix(u_c1, u_c2, step(th, luma(c)*1.02)), f.x); }
  f = u_fx[${FX('ascii')}]; if(f.x>0.0){ vec2 cp = mod(p, acell)/acell; float gx=floor(cp.x*5.0), gy=floor(cp.y*6.0); float on=0.0;
    float gi = floor(clamp(luma(c),0.0,0.999)*10.0); float code=0.0; ${glyphGLSL}
    if(gx<4.0 && gy<5.0){ float idx=gy*4.0+gx; on = mod(floor(code/exp2(idx)), 2.0); }
    vec3 ac = f.y>0.5 ? clamp(c*1.5,0.0,1.0)*on : vec3(0.25,1.0,0.45)*on; c = mix(c, ac, f.x); }
  f = u_fx[${FX('thermal')}]; if(f.x>0.0) c = mix(c, thermalC(luma(c)), f.x);
  f = u_fx[${FX('nightvision')}]; if(f.x>0.0){ float l=luma(c)*1.7 + (hash(p*0.5+fr*0.37)-0.5)*0.35*f.y; l *= 0.92+0.08*sin(p.y*1.4/max(1.0,u_ppu));
    vec3 nv = vec3(0.12,1.0,0.3)*clamp(l,0.0,1.3); nv *= 1.0-smoothstep(0.35, 0.72, length((v_uv-0.5)*vec2(u_res.x/u_res.y,1.0))); c = mix(c, nv, f.x); }
  f = u_fx[${FX('deepfry')}]; if(f.x>0.0){ float k=f.y; vec3 q=(c-0.5)*(1.0+2.2*k)+0.5; q = mix(vec3(luma(q)), q, 1.0+3.0*k); q *= vec3(1.12,0.96,0.72);
    float lv = 14.0-9.0*k; q = floor(clamp(q,0.0,1.0)*lv+0.5)/lv; q += (hash(floor(p/8.0)+fr*0.13)-0.5)*0.12*k; c = mix(c, clamp(q,0.0,1.0), f.x); }
  f = u_fx[${FX('colorcycle')}]; if(f.x>0.0){ c = mix(c, clamp(hueRot(c, t*(0.6+f.y*8.0) + luma(c)*6.2831853),0.0,1.0), f.x); }
  f = u_fx[0]; if(f.x>0.0){
    float per=max(2.0, f.y*u_ppu); float sl=0.5+0.5*cos(6.2831853*p.y/per); c *= 1.0-f.x*0.7*(1.0-sl);
    c = mix(c, vec3(luma(c)), f.x*0.3); c = (c-0.5)*(1.0+0.35*f.x)+0.5;
    c += (hash(p*0.37+fr*0.173)-0.5)*0.25*f.x*f.z; c *= 1.0-f.x*0.1*hash(vec2(fr,5.0));
    c *= 1.0-f.x*0.9*smoothstep(0.3, 0.8, length((v_uv-0.5)*vec2(1.0,0.9)));
  }
  f = u_fx[3]; if(f.x>0.0){ float m=mod(floor(p.x/max(1.0,u_ppu*1.5)),3.0); vec3 mask = m<1.0 ? vec3(1.0,0.35,0.35) : (m<2.0 ? vec3(0.35,1.0,0.35) : vec3(0.35,0.35,1.0));
    c = mix(c, c*mask*1.6, f.x*0.6); float sl=0.5+0.5*cos(6.2831853*p.y/max(2.0,3.0*u_ppu)); c *= 1.0-f.x*0.35*(1.0-sl);
    c += c*c*0.25*f.x; vec2 cd = abs(cuv-0.5)*2.0; float corner = smoothstep(0.86, 1.0, max(cd.x, cd.y)*0.6 + length(cd)*0.4);
    c *= 1.0-f.x*0.6*smoothstep(0.45, 0.85, length(v_uv-0.5)); c *= 1.0-corner*f.x; }
  f = u_fx[2]; if(f.x>0.0){ c = mix(c, vec3(luma(c)), 0.2*f.x); c.b += 0.03*f.x; c = hueRot(c, (vnoise(vec2(t*2.0, v_uv.y*3.0))-0.5)*0.12*f.x);
    c += (hash(vec2(floor(p.y*0.5), fr))-0.5)*0.08*f.x;
    float band = fract(t*0.15*(0.5+f.z)); if(abs(v_uv.y-(1.0-band)) < 0.02*f.z) c += hash(p+fr)*0.5*f.x;
    if(v_uv.y > 0.955) c = mix(c, vec3(hash(p*0.7+fr)), 0.35*f.x); }
  f = u_fx[4]; if(f.x>0.0){ float tt=floor(t*(4.0+f.y*20.0)); vec2 bl=floor(v_uv*vec2(12.0,9.0)); float hb=hash(bl+tt*1.31);
    if(hb < 0.05*f.x*(0.5+f.z)) c = c.brg; else if(hb > 1.0-0.03*f.x*(0.5+f.z)) c = 1.0-c; }
  f = u_fx[6]; if(f.x>0.0){ float sz=max(1.0, f.y*u_ppu); vec2 q=p/sz; L=luma(c);
    float n = vnoise(q + vec2(fr*17.31, fr*9.73))*0.65 + vnoise(q*2.13 + vec2(fr*3.1, fr*27.9))*0.35 - 0.5;
    float w = 0.35 + 2.2*L*(1.0-L); c += n*0.42*f.x*w;
    c += (vec3(vnoise(q*1.3+fr*5.1+11.0), vnoise(q*1.3+fr*4.3+23.0), vnoise(q*1.3+fr*6.7+37.0))-0.5)*0.12*f.x*f.z*w; }
  f = u_fx[${FX('film')}]; if(f.x>0.0){ L=luma(c);
    float n = (vnoise(p/max(1.0,1.6*u_ppu) + vec2(fr*13.1, fr*7.7)) - 0.5)*0.7 + (hash(p+fr)-0.5)*0.3;
    vec3 q = c + hal + n*0.3*f.z*(0.3+2.4*L*(1.0-L));
    q = q/(1.0+q*0.12)*1.08; q *= 1.0 - 0.06*vnoise(vec2(t*9.0, 3.0))*f.x; q = q*0.94+0.03;
    c = mix(c, clamp(q,0.0,1.0), f.x); }
  // 캠코더 색 · 톤 · 잡음:
  // 자동 노출(장면 평균을 중간으로 끌어올림, 어두우면 게인 업 → 잡음이 크게 늘고 색이 빠지며 누래짐) · 숨쉬기, 자동 화이트밸런스 흔들림,
  // 포맷 색(camHue), 비디오 감마의 S + CCD 니 + 클립(포맷마다 다른 색으로 하얗게 날아감), 7.5 IRE 셋업 + 어두운 곳 색 끼임,
  // 잡음: 아날로그는 줄마다 가로로 길게 번진 밝기 잡음 + 굵은 색 얼룩 줄, DV 는 고운 잡음 + 경계 둘레 모스키토 + 8x8 블록,
  // 테이프 드롭아웃 · 헤드 스위칭 · 트래킹 띠 · 좌우 블랭킹 가장자리, 녹화 시작 지직, 렌즈 비네트
  if(cmA>0.0){
    vec2 q = (v_uv-cbox.xy)/cbox.zw; vec2 lp = q*vec2(cbox.z*u_res.x, cbox.w*u_res.y);
    float wr = cm.z, hs = cm.w, fld = floor(t*59.94), lnI = floor(q.y*480.0);
    float nat = cm.y<0.5 ? 300.0 : (cm.y<1.5 ? 500.0 : 660.0);
    vec3 k = c;
    float ae = clamp(pow(0.42/max(cmMean, 0.03), 0.45), 0.85, 2.1); float gu = smoothstep(1.3, 2.0, ae);
    k *= mix(1.0, min(ae, 1.6), 0.55);
    k *= 1.0 + (vnoise(vec2(t*0.23, 4.0))-0.5)*0.14*hs;
    float wb = (vnoise(vec2(t*0.071, 9.0))-0.5)*2.0*hs; k *= vec3(1.0+0.05*wb, 1.0, 1.0-0.06*wb);
    k *= cm.y<0.5 ? vec3(1.04,1.0,0.93) : (cm.y<1.5 ? vec3(1.01,1.01,0.97) : vec3(0.98,1.0,1.03));
    float Y = clamp(luma6(k), 0.0, 1.3); vec2 iq = camHue(iq6(k), cm.y)*(1.0-0.45*gu) + vec2(0.012,-0.018)*gu;
    float Yc = clamp(Y, 0.0, 1.0); Y = mix(Y, Yc*Yc*(3.0-2.0*Yc), 0.2);
    if(Y>0.78) Y = 0.78 + (Y-0.78)*0.42;
    Y *= 1.08;
    k = yiq2rgb(Y, iq);
    vec3 ct = cm.y<0.5 ? vec3(1.0,0.97,0.86) : (cm.y<1.5 ? vec3(1.0,0.99,0.95) : vec3(0.93,1.0,1.0));
    float hi = smoothstep(0.82, 0.98, Y); k = mix(k, vec3(max(k.r,max(k.g,k.b)))*ct, hi*0.6); k = min(k, vec3(0.975));
    float shd = pow(1.0-clamp(Y,0.0,1.0), 3.0);
    k += (cm.y<0.5 ? vec3(-0.004,0.012,0.03) : (cm.y<1.5 ? vec3(0.012,0.004,-0.004) : vec3(0.0,0.004,0.012)))*shd;
    float ped = cmAna>0.5 ? 0.055 : 0.035; k = k*(1.0-ped)+ped;
    float shw = 0.35 + 1.1*(1.0-Yc)*(0.5+Yc);
    if(cmAna>0.5){
      float n = (vnoise(vec2(q.x*nat*1.3+fld*37.0, lnI))-0.5)*1.4 + (vnoise(vec2(q.x*nat*3.1-fld*53.0, lnI+0.5))-0.5)*0.6;
      k += n*(0.018+0.04*wr)*(1.0+2.8*gu)*shw;
      float cl = floor(q.y*240.0);
      vec2 cn = vec2(vnoise(vec2(q.x*30.0+fld*13.1, cl)), vnoise(vec2(q.x*30.0-fld*7.7, cl+57.0)))-0.5;
      k += yiq2rgb(0.0, cn*(0.035+0.07*wr)*(1.0+2.0*gu)*shw);
    } else {
      vec2 pc = floor(lp/max(1.0, cbox.w*u_res.y/720.0));
      k += (hash(pc+fld*0.71)-0.5)*1.4*(0.008+0.012*wr)*(1.0+3.0*gu)*shw;
      vec2 cc2 = floor(q*vec2(180.0, 480.0));
      k += yiq2rgb(0.0, (vec2(hash(cc2+fld*0.37), hash(cc2-fld*0.53))-0.5)*(0.012+0.016*wr)*(1.0+2.0*gu)*shw);
      k += (hash(floor(lp/2.0)+fld*1.13)-0.5)*cmEdge*2.2;
      vec2 blk = floor(q*vec2(720.0,480.0)/8.0); k += (hash(blk+fld*0.31)-0.5)*0.014*(0.4+wr);
      if(hash(blk*1.31+floor(t*29.97)) > 1.0-0.002*wr*wr) k = mix(k, vec3(luma6(k))*vec3(0.8,1.05,0.9), 0.9);
      if(cmRs>0.0){ vec2 bb = floor(q*vec2(720.0,480.0)/16.0); if(hash(bb+fld) < cmRs*0.6) k = mix(k, vec3(luma6(k))+vec3(0.0,0.05,0.0), 0.8); }
    }
    if(cmAna>0.5){
      float fl = floor(q.y*240.0); float h = hash(vec2(fl, fld));
      if(h < 0.0006+0.01*wr*wr){ float x0 = hash(vec2(fl*1.7, fld+3.0)); float len = 0.01+0.2*hash(vec2(fl, fld+9.0)); float dx = q.x-x0;
        if(dx>0.0 && dx<len) k = mix(k, vec3(0.85+0.15*hash(lp+fld)), 0.9*(1.0-dx/len*0.7)); }
      k = mix(k, vec3(hash(lp*0.5+fld))*0.6+k*0.4, smoothstep(0.975,0.99,q.y)*0.6);
      float tbd = abs(q.y-fract(t*0.045+0.3));
      if(wr>0.35 && tbd<0.025){ float nn = hash(vec2(floor(lp.x*0.3), lnI)+fld);
        k = mix(k, vec3(step(0.7, nn)), min(1.0,(wr-0.35)*1.2)*(1.0-tbd/0.025)*step(0.6, hash(vec2(lnI, fld)))); }
      float ej = (vnoise(vec2(lnI*0.12, t*5.0))-0.5)*0.004;
      float bl = 1.0 - smoothstep(0.009, 0.013, q.x+ej) + smoothstep(0.991, 0.995, q.x+ej);
      k = mix(k, vec3(0.04+0.06*hash(lp+fld)), clamp(bl,0.0,1.0)*0.9);
      if(cmRs>0.0){ float rb = smoothstep(0.12, 0.0, abs(q.y-fract(0.9-t*2.4)));
        vec3 rn = vec3(hash(lp*0.3+fld), hash(lp*0.3+fld+5.0), hash(lp*0.3+fld+9.0));
        k = mix(k, mix(vec3(luma6(rn)), rn, 0.6), clamp(cmRs*(0.25+rb), 0.0, 0.85)); }
    }
    k *= 1.0-0.3*smoothstep(0.35, 0.95, length((q-0.5)*vec2(1.0,0.85))*1.25);
    c = mix(c, clamp(k,0.0,1.0), cmA);
  }
  f = u_fx[15]; if(f.x>0.0){ float tt=t*(0.1+f.y*0.6); vec2 c1=vec2(0.5+0.45*sin(tt*1.3), 0.35+0.3*cos(tt)); float d=length((v_uv-c1)*vec2(1.0,0.7));
    vec3 lc=mix(vec3(1.0,0.45,0.1), vec3(1.0,0.15,0.35), 0.5+0.5*sin(tt*2.1)); c = 1.0-(1.0-c)*(1.0-lc*f.x*0.85*smoothstep(0.75,0.0,d)); }
  f = u_fx[26]; if(f.x>0.0){ c = mix(c, c*0.15 + eg*(orig*1.6+0.25), f.x); }
  f = u_fx[27]; if(f.x>0.0){ float sp=0.2+f.y*2.0; float n=vnoise(v_uv*vec2(2.5,1.8)+vec2(t*sp*0.7, t*sp*0.3));
    float e=smoothstep(0.25, 0.75, length(v_uv-0.5)*1.4+(n-0.5)*0.9); float fl=0.6+0.4*vnoise(vec2(t*sp*6.0, 2.0));
    vec3 bc=mix(vec3(1.0,0.35,0.05), vec3(1.0,0.85,0.5), n); c = 1.0-(1.0-c)*(1.0-bc*e*fl*f.x); }
  f = u_fx[28]; if(f.x>0.0){ float amt=f.y*f.x; float xs=hash(vec2(fr,11.0));
    if(hash(vec2(fr,13.0)) < 0.7*amt){ float sc=1.0-smoothstep(0.0, max(1.0,u_ppu), abs(p.x-xs*u_res.x)); c = mix(c, c*0.35, sc*0.8*f.x); }
    vec2 cell=floor(p/max(2.0,3.0*u_ppu)); if(hash(cell+fr*1.37) > 1.0-0.004*amt) c = mix(c, vec3(hash(cell+2.0) > 0.5 ? 0.95 : 0.05), f.x); }
  f = u_fx[29]; if(f.x>0.0){ c = mix(c, vec3(1.0), step(fract(t*f.y), 0.2)*f.x*0.9); }
  f = u_fx[30]; if(f.x>0.0){ vec2 asp=vec2(u_res.x/u_res.y,1.0); vec2 lp=vec2(f.y,f.z); float d=length((v_uv-lp)*asp);
    vec3 fl=vec3(1.0,0.92,0.75)*(0.012/(d*d+0.012))*0.9;
    fl += vec3(0.9,0.8,1.0)*exp(-abs(v_uv.y-lp.y)*u_res.y/(3.0*max(1.0,u_ppu)))*exp(-abs(v_uv.x-lp.x)*2.0)*0.35;
    for(int i=1;i<4;i++){ vec2 gp=mix(lp, vec2(1.0)-lp, float(i)*0.4); float rr=0.03+0.025*float(i); fl += vec3(0.4,0.7,1.0)*(1.0-smoothstep(rr*0.6, rr, length((v_uv-gp)*asp)))*0.12; }
    c = 1.0-(1.0-c)*(1.0-clamp(fl,0.0,1.0)*f.x); }
  f = u_fx[${FX('rays')}]; if(f.x>0.0) c = 1.0-(1.0-c)*(1.0-clamp(rays*vec3(1.0,0.95,0.85),0.0,1.0)*f.x);
  // ---- AI (사람) ----
  if(u_hasMask>0.5){
    vec4 m4 = PM(uv); float m = m4.r;
    f = u_fx[${FX('xray')}]; if(f.x>0.0){ vec3 body = mix(c*(1.0-f.y), vec3(luma(c))*vec3(0.45,0.65,1.0)*(1.0-f.y*0.7), 0.6);
      c = mix(c, body, m*f.x); c = 1.0-(1.0-c)*(1.0-clamp(u_c1*m4.g*f.z*1.4,0.0,1.0)*f.x); }
    f = u_fx[${FX('silhouette')}]; if(f.x>0.0){ float rim = m*(1.0-pmMin(uv, 4.0*u_ppu)); c = mix(c, vec3(0.0), m*f.x); c += u_c1*rim*f.y*f.x*1.6; }
    f = u_fx[${FX('aura')}]; if(f.x>0.0){ float r=f.y*u_ppu; float halo=pmSoft(uv, r); float edge=smoothstep(0.02,0.3,halo)*(1.0-smoothstep(0.4,0.95,m));
      float soft=halo*(1.0-m)*1.8; float g=mix(edge, soft, f.w); float pulse=1.0+f.z*0.6*sin(t*7.0);
      vec3 col=mix(u_c1, u_c2, 0.5+0.5*sin(v_uv.y*7.0+v_uv.x*3.0+t*2.5)); c = 1.0-(1.0-c)*(1.0-clamp(col*g*pulse*f.x*1.3,0.0,1.0)); }
    f = u_fx[${FX('bodyglow')}]; if(f.x>0.0){ float halo=pmSoft(uv, f.z*u_ppu); c += (c*c*0.8+u_c1*0.25)*m*f.y*f.x; c = 1.0-(1.0-c)*(1.0-clamp(u_c1*halo*f.y*1.4,0.0,1.0)*f.x); }
    f = u_fx[${FX('colorpop')}]; if(f.x>0.0){ vec3 gr=vec3(luma(c))*(1.0-f.y*0.8); c = mix(c, gr, (1.0-m)*f.x); }
    f = u_fx[${FX('bgfx')}]; if(f.x>0.0){ vec3 b = f.y<0.5 ? bgv : (f.y<1.5 ? vec3(0.0) : (f.y<2.5 ? u_c1 : vec3(luma(c)))); c = mix(c, b, (1.0-m)*f.x); }
    f = u_fx[${FX('thermalbody')}]; if(f.x>0.0){ c = mix(c, thermalC(luma(c)*0.6+0.4), m*f.x); c = mix(c, vec3(0.02,0.0,0.18)+luma(c)*vec3(0.1,0.1,0.45), (1.0-m)*f.x*0.8); }
    f = u_fx[${FX('personglitch')}]; if(f.x>0.0 && m>0.3){ float tt=floor(t*(4.0+f.y*22.0)); vec2 bl=floor(v_uv*vec2(16.0,24.0)); float hb=hash(bl+tt*0.77);
      if(hb<0.08*f.x) c=c.gbr; else if(hb>1.0-0.05*f.x) c=1.0-c; c += (hash(vec2(floor(p.y*0.5), fr))-0.5)*0.12*f.x*m; }
    f = u_fx[${FX('negperson')}]; if(f.x>0.0) c = mix(c, 1.0-c, m*f.x);
  }
  if(u_g4.w != 0.0){ float d=length(v_uv-0.5)*1.4142; float v=smoothstep(0.85-u_g5.x*0.75, 1.2, d); if(u_g4.w>0.0) c *= 1.0-v*u_g4.w; else c = mix(c, vec3(1.0), -v*u_g4.w); }
  f = u_fx[17]; if(f.x>0.0) c = mix(c, 1.0-c, f.x);
  float a = s.a*ka;
  f = u_fx[16]; if(f.x>0.0){ float h = mix(1.0, min(1.0, (u_res.x/u_res.y)/2.39), f.x); if(abs(v_uv.y-0.5) > h*0.5){ c=vec3(0.0); a=1.0; } }
  if(cmA>0.0){ vec2 q = (v_uv-cbox.xy)/cbox.zw;
    if(!inb(q)){ c = mix(c, vec3(0.0), cmA); a = mix(a, 1.0, cmA); }
    else if(u_cam.x>0.5){ vec2 F = cbox.zw*u_res; vec4 o = osdAll(q*F, F); c = mix(c, o.rgb, o.a*cmA); a = max(a, o.a*cmA); } }
  c = clamp(c, 0.0, 1.0);
  gl_FragColor = vec4(c*a, a);
}`;
// 따로 그리는 패스: 0 가우시안(1방향) 1 밝은 부분만 + 긴 가로 번짐 2 합성(블룸) 3 잔상 표시 4 잔상 갱신 5 데이터모시 6 복사
const SP = HEAD + `
uniform sampler2D u_tex, u_tex2, u_pmask; uniform vec2 u_res, u_dir; uniform float u_mode, u_rad, u_amt, u_th, u_time, u_hasMask, u_p1;
uniform vec3 u_col;
vec4 T1(vec2 uv){ return inb(uv) ? texture2D(u_tex, vec2(uv.x, 1.0-uv.y)) : vec4(0.0); }
vec4 T2(vec2 uv){ return inb(uv) ? texture2D(u_tex2, vec2(uv.x, 1.0-uv.y)) : vec4(0.0); }
float PMr(vec2 q){ return (u_hasMask>0.5 && inb(q)) ? texture2D(u_pmask, q).r : 0.0; }
vec4 bright(vec4 c){ vec4 u=unpm(c); return c*smoothstep(u_th, u_th+0.2, luma(u.rgb)); }
void main(){
  vec2 uv=v_uv; vec2 st=u_dir/u_res;
  if(u_mode<0.5){ vec4 s=vec4(0.0); float tw=0.0; float k=u_rad/12.0;
    for(int i=-12;i<=12;i++){ float x=float(i); float w=exp(-x*x/72.0); s += T1(uv+st*x*k)*w; tw += w; } gl_FragColor = s/tw; return; }
  if(u_mode<1.5){ vec4 s=vec4(0.0); float tw=0.0; float k=u_rad/12.0;
    for(int i=-12;i<=12;i++){ float x=float(i); float w = u_p1>0.5 ? exp(-abs(x)/4.0) : exp(-x*x/72.0); s += bright(T1(uv+st*x*k))*w; tw += w; } gl_FragColor = s/tw*(u_p1>0.5 ? 2.5 : 1.0); return; }
  if(u_mode<2.5){ vec4 b=T1(uv); vec4 g=T2(uv); vec4 g2=vec4(0.0);
    for(int i=0;i<8;i++){ float a=float(i)*0.7853982; g2 += T2(uv+vec2(cos(a),sin(a))*u_rad*2.0/u_res); } g = g + g2/8.0*0.6;
    vec3 gc = g.rgb*u_col*u_amt*1.6; vec3 o = b.rgb + gc*(1.0-b.rgb*0.4); float a = max(b.a, clamp(max(o.r,max(o.g,o.b)),0.0,1.0));
    gl_FragColor = vec4(min(o, vec3(a)), a); return; }
  if(u_mode<3.5){ vec4 cu=T1(uv); vec4 h=T2(uv); float m=PMr(uv);
    vec4 o = u_p1>0.5 ? mix(cu + h*(1.0-cu), cu, m) : max(cu, h); gl_FragColor = o; return; }
  if(u_mode<4.5){ vec4 cu=T1(uv); vec4 h=T2(uv)*u_amt; vec4 add = u_p1>0.5 ? vec4(cu.rgb*0.6+u_col*0.5, 1.0)*cu.a*PMr(uv) : cu; gl_FragColor = max(add, h); return; }
  if(u_mode<5.5){ float b=max(4.0,u_rad); float tt=floor(u_time*(2.0+u_p1*20.0)); vec2 bl=floor(uv*u_res/b);
    float h=hash(bl+tt*0.37); if(h < u_amt*0.75){ vec2 o=(vec2(hash(bl*1.7+tt), hash(bl*2.3-tt))-0.5)*b*1.5/u_res; gl_FragColor=T2(uv+o); } else gl_FragColor=T1(uv); return; }
  gl_FragColor = T1(uv);
}`;

const hex = (h) => { const n = parseInt(String(h || '#808080').slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const chroma = (h, amt) => { const [r, g, b] = hex(h); const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; const k = (amt || 0) / 100 * 0.35; return [(r - l) * k, (g - l) * k, (b - l) * k]; };

export function gradeIsDefault(g) {
  if (!g) return true;
  for (const k in DEFAULT_GRADE) { if (k === 'curves') { if (!curvesIdentity(g.curves)) return false; continue; } if (/C$/.test(k)) continue; if (g[k] !== undefined && g[k] !== DEFAULT_GRADE[k]) return false; }
  return true;
}
export const needsGrade = (g, fx) => !gradeIsDefault(g) || (fx && fx.some((f) => f.on !== false && f.amount > 0));
// 사람 마스크가 필요한 효과가 켜져 있는가
export const needsMask = (fx) => !!fx && fx.some((f) => f.on !== false && f.amount > 0 && EFFECTS[EFFECT_INDEX[f.type]]?.ai);

export function createGrader() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2;
  const opts = { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, alpha: true };
  const gl = cv.getContext('webgl', opts) || cv.getContext('experimental-webgl', opts);
  if (!gl) return { ok: false, render: () => null };
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const link = (fs) => { const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(pr, 0, 'a_pos'); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); return pr; };
  let prog, sprog;
  try { prog = link(FS); sprog = link(SP); }
  catch (e) { console.error('grade shader', e); return { ok: false, render: () => null }; }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const uni = (pr, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(pr, n)]));
  const U = uni(prog, ['u_tex', 'u_lut', 'u_pmask', 'u_res', 'u_ppu', 'u_time', 'u_g0', 'u_g1', 'u_g2', 'u_g3', 'u_g4', 'u_g5', 'u_shC', 'u_midC', 'u_hiC', 'u_c1', 'u_c2', 'u_pm', 'u_flip', 'u_hasMask', 'u_fx', 'u_cam', 'u_cam2']);
  const V = uni(sprog, ['u_tex', 'u_tex2', 'u_pmask', 'u_res', 'u_dir', 'u_mode', 'u_rad', 'u_amt', 'u_th', 'u_time', 'u_hasMask', 'u_p1', 'u_col']);
  const mkTex = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const tex = mkTex(0), lut = mkTex(1), mtex = mkTex(3), dummy = mkTex(4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.useProgram(prog); gl.uniform1i(U.u_tex, 0); gl.uniform1i(U.u_lut, 1); gl.uniform1i(U.u_pmask, 3);
  gl.useProgram(sprog); gl.uniform1i(V.u_tex, 0); gl.uniform1i(V.u_tex2, 4); gl.uniform1i(V.u_pmask, 3);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  let lutKey = '';
  const fxArr = new Float32Array(EFFECTS.length * 4);
  const mkFb = () => ({ t: mkTex(2), f: gl.createFramebuffer(), w: 0, h: 0 });
  const ensureFb = (o, w, h) => {
    if (o.w === w && o.h === h) return false;
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    o.w = w; o.h = h; return true;
  };
  const fbs = [mkFb(), mkFb(), mkFb(), mkFb()];
  // 잔상·데이터모시: 클립(효과)마다 이전 프레임을 기억한다
  const hist = new Map();
  function histOf(key, w, h, time) {
    let o = hist.get(key);
    if (!o) { if (hist.size >= 12) { const [k0, v0] = hist.entries().next().value; for (const b of v0.b) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); } hist.delete(k0); } o = { b: [mkFb(), mkFb()], i: 0, t: -1 }; hist.set(key, o); }
    else { hist.delete(key); hist.set(key, o); }
    const resized = ensureFb(o.b[0], w, h) | ensureFb(o.b[1], w, h);
    const fresh = resized || o.t < 0 || time < o.t - 1e-4 || time - o.t > 0.5;
    o.t = time; return { o, fresh };
  }
  function setGrade(g) {
    const useLut = !curvesIdentity(g.curves);
    if (useLut) { const k = JSON.stringify(g.curves); if (k !== lutKey) { lutKey = k; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lut); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildLut(g.curves)); } }
    gl.uniform4f(U.u_g0, g.exposure / 50, g.contrast / 100, g.highlights / 100, g.shadows / 100);
    gl.uniform4f(U.u_g1, g.whites / 100, g.blacks / 100, g.bright / 100, g.temp / 100);
    gl.uniform4f(U.u_g2, g.tint / 100, g.hue * Math.PI / 180, g.sat / 100, g.vibrance / 100);
    gl.uniform4f(U.u_g3, g.rGain / 100, g.gGain / 100, g.bGain / 100, g.mix / 100);
    gl.uniform4f(U.u_g4, g.sharpen / 100, g.blur / 100, g.fade / 100, g.vignette / 100);
    gl.uniform4f(U.u_g5, g.vigSoft / 100, g.balance / 100, useLut ? 1 : 0, 0);
    gl.uniform3fv(U.u_shC, chroma(g.shC, g.shA)); gl.uniform3fv(U.u_midC, chroma(g.midC, g.midA)); gl.uniform3fv(U.u_hiC, chroma(g.hiC, g.hiA));
  }
  const pv = (f) => { const d = EFFECTS[EFFECT_INDEX[f.type]]; return d.p.map(([k, , , , def, div]) => (f[k] ?? def) / div); };
  const cols = (f) => { const d = EFFECTS[EFFECT_INDEX[f.type]]; return (d.colors || []).map(([k, , def]) => hex(f[k] || def)); };
  function setFx(list) {
    fxArr.fill(0); let cc = null;
    for (const f of list) { const v = pv(f); fxArr.set([f.amount / 100, v[0] ?? 0, v[1] ?? 0, v[2] ?? 0], EFFECT_INDEX[f.type] * 4); if (!cc && EFFECTS[EFFECT_INDEX[f.type]].colors) cc = cols(f); }
    gl.uniform4fv(U.u_fx, fxArr);
    const cam = list.find((f) => f.type === 'camcorder'), cv2 = cam ? pv(cam) : null;
    gl.uniform4f(U.u_cam, cv2 ? Math.round(cv2[3]) : 0, cv2 ? Math.round(cv2[4]) : 1998, cv2 ? Math.round(cv2[5]) : 12, cv2 ? Math.round(cv2[6]) : 24);
    gl.uniform4f(U.u_cam2, cv2 ? Math.round(cv2[7]) : 16, cv2 ? Math.round(cv2[8]) : 0, 0, 0);
    gl.uniform3fv(U.u_c1, cc ? cc[0] : [0, 0, 0]); gl.uniform3fv(U.u_c2, cc && cc[1] ? cc[1] : [1, 1, 1]);
  }
  const bindIn = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const target = (fb, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb ? fb.f : null); gl.viewport(0, 0, w, h); };
  function spDraw(mode, set) {
    if (mode < 2 || mode > 5) bindIn(4, dummy); // 쓰지 않는 샘플러가 출력 fb 를 가리키면 피드백 오류
    gl.uniform1f(V.u_mode, mode); gl.uniform2f(V.u_dir, 0, 0); gl.uniform1f(V.u_p1, 0); gl.uniform3f(V.u_col, 1, 1, 1);
    set && set(); gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  // 한 단계: 입력 fb(in) → 출력 fb(out, null 이면 화면). 쓸 수 있는 여분 fb 들: spare
  function special(f, inFb, outFb, spare, w, h, o) {
    const d = EFFECTS[EFFECT_INDEX[f.type]], v = pv(f), amt = f.amount / 100, ppu = o.ppu;
    gl.useProgram(sprog); gl.uniform2f(V.u_res, w, h); gl.uniform1f(V.u_time, o.time); gl.uniform1f(V.u_hasMask, o.hasMask ? 1 : 0);
    gl.uniform1f(V.u_amt, amt); gl.uniform1f(V.u_th, 0); gl.uniform1f(V.u_rad, 0);
    const A = spare[0], B = spare[1];
    if (d.sp === 'blur') {
      const rad = Math.max(0.5, v[0] * ppu * amt);
      // in → A(가로) → out(세로). out 이 null(화면)이어도 된다
      bindIn(0, inFb.t); target(A, w, h); spDraw(0, () => { gl.uniform1f(V.u_rad, rad); gl.uniform2f(V.u_dir, 1, 0); });
      bindIn(0, A.t); target(outFb, w, h); spDraw(0, () => { gl.uniform1f(V.u_rad, rad); gl.uniform2f(V.u_dir, 0, 1); });
      return;
    }
    if (d.sp === 'glow' || d.sp === 'streak') {
      const streak = d.sp === 'streak', th = v[0];
      const rad = streak ? v[1] * w * 0.5 : Math.max(2, v[1] * ppu);
      bindIn(0, inFb.t); target(A, w, h); spDraw(1, () => { gl.uniform1f(V.u_th, th); gl.uniform1f(V.u_rad, rad); gl.uniform2f(V.u_dir, 1, 0); gl.uniform1f(V.u_p1, streak ? 1 : 0); });
      bindIn(0, A.t); target(B, w, h); spDraw(0, () => { gl.uniform1f(V.u_rad, streak ? Math.max(2, 3 * ppu) : rad); gl.uniform2f(V.u_dir, streak ? 1 : 0, streak ? 0 : 1); });
      bindIn(0, inFb.t); bindIn(4, B.t); target(outFb, w, h);
      const col = streak ? cols(f)[0] : [1, 1, 1];
      spDraw(2, () => { gl.uniform1f(V.u_rad, streak ? 0 : rad); gl.uniform3fv(V.u_col, col); });
      return;
    }
    if (d.sp === 'echo' || d.sp === 'mosh') {
      const { o: H, fresh } = histOf(`${o.key}:${f.id || f.type}:${w}x${h}`, w, h, o.time);
      const cur = H.b[H.i], nxt = H.b[1 - H.i];
      if (fresh) { bindIn(0, inFb.t); target(cur, w, h); spDraw(6); }
      const person = !!d.ai;
      if (d.sp === 'echo') {
        bindIn(0, inFb.t); bindIn(4, cur.t); target(nxt, w, h);
        spDraw(4, () => { gl.uniform1f(V.u_p1, person ? 1 : 0); gl.uniform3fv(V.u_col, person ? cols(f)[0] : [1, 1, 1]); gl.uniform1f(V.u_amt, v[0] * amt); });
        bindIn(0, inFb.t); bindIn(4, nxt.t); target(outFb, w, h); spDraw(3, () => gl.uniform1f(V.u_p1, person ? 1 : 0));
      } else {
        const set = () => { gl.uniform1f(V.u_rad, v[0] * ppu); gl.uniform1f(V.u_p1, v[1]); };
        bindIn(0, inFb.t); bindIn(4, cur.t); target(nxt, w, h); spDraw(5, set);
        target(outFb, w, h); spDraw(5, set);
      }
      H.i = 1 - H.i;
    }
  }
  // o.mask: 사람 마스크 캔버스(원본과 같은 비율). o.key: 잔상 기억용 이름
  function render(src, outW, outH, grade, fx, o = {}) {
    const ro = { time: o.time || 0, ppu: o.ppu || 1, key: o.key || 'k', hasMask: false };
    outW = Math.max(1, Math.min(4096, Math.round(outW))); outH = Math.max(1, Math.min(4096, Math.round(outH)));
    if (cv.width !== outW || cv.height !== outH) { cv.width = outW; cv.height = outH; }
    bindIn(0, tex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch (e) { return null; }
    if (o.mask) { bindIn(3, mtex); try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.mask); ro.hasMask = true; } catch (e) { /* 마스크 없이 */ } }
    const g = { ...DEFAULT_GRADE, ...(grade || {}) };
    const act = (fx || []).filter((f) => f && f.on !== false && EFFECT_INDEX[f.type] !== undefined && f.amount > 0);
    // 단계: 효과가 하나고 따로 그릴 필요가 없으면 색보정과 한 번에. 아니면 효과마다 한 단계(첫 단계에 색보정).
    const steps = [];
    if (act.length === 1 && !EFFECTS[EFFECT_INDEX[act[0].type]].sp) steps.push({ fx: act });
    else {
      if (!act.length || EFFECTS[EFFECT_INDEX[act[0].type]].sp) steps.push({ fx: [] });
      for (const f of act) steps.push(EFFECTS[EFFECT_INDEX[f.type]].sp ? { sp: f } : { fx: [f] });
    }
    let cur = -1; // 현재 결과가 담긴 fb 번호 (-1 = 원본 텍스처)
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i], last = i === steps.length - 1;
      const free = [0, 1, 2, 3].filter((k) => k !== cur);
      free.slice(0, st.sp ? 3 : 1).forEach((k) => ensureFb(fbs[k], outW, outH));
      const outIdx = last ? -1 : free[0], outFb = last ? null : fbs[outIdx];
      if (st.sp) { special(st.sp, fbs[cur], outFb, (last ? free.slice(0, 2) : free.slice(1, 3)).map((k) => fbs[k]), outW, outH, ro); }
      else {
        gl.useProgram(prog);
        setGrade(cur < 0 ? g : DEFAULT_GRADE); setFx(st.fx);
        gl.uniform2f(U.u_res, outW, outH); gl.uniform1f(U.u_ppu, ro.ppu); gl.uniform1f(U.u_time, ro.time); gl.uniform1f(U.u_hasMask, ro.hasMask ? 1 : 0);
        gl.uniform1f(U.u_pm, cur < 0 ? 0 : 1); gl.uniform1f(U.u_flip, cur < 0 ? 0 : 1);
        bindIn(0, cur < 0 ? tex : fbs[cur].t); target(outFb, outW, outH);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      cur = outIdx;
    }
    bindIn(0, tex);
    return cv;
  }
  return { ok: true, render, canvas: cv, resetHistory: () => { for (const v of hist.values()) v.t = -1; } };
}
