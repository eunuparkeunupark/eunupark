// 코드로 그리는 16×24 픽셀 캐릭터. 나중에 직접 만든 스프라이트 이미지로 교체하려면
// PixelCharacter 컴포넌트에서 이 함수 대신 이미지 경로를 쓰면 됩니다.

export type Stage = "baby" | "kid" | "teen" | "adult" | "elder";
export type Mood = "normal" | "happy" | "sad";

export const W = 16;
export const H = 24;

export function stageForAge(age: number): Stage {
  if (age < 3) return "baby";
  if (age < 13) return "kid";
  if (age < 20) return "teen";
  if (age < 60) return "adult";
  return "elder";
}

export interface Palette {
  shirt: string;
  shirtShade: string;
  hair?: string;
}

const C = {
  hair: "#3b2a20",
  gray: "#cfcfcf",
  skin: "#f5c9a4",
  skinShade: "#e0a982",
  eye: "#1d1d1d",
  mouth: "#b5453a",
  blush: "#f29a8f",
  pants: "#3a3f5c",
  shoes: "#1d1d1d",
  cane: "#8a5a2b",
  tear: "#4fc3f7",
  white: "#ffffff",
};

type Grid = (string | null)[][];

function blank(): Grid {
  return Array.from({ length: H }, () => Array<string | null>(W).fill(null));
}
function rect(g: Grid, x: number, y: number, w: number, h: number, c: string) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (j >= 0 && j < H && i >= 0 && i < W) g[j][i] = c;
}
function px(g: Grid, x: number, y: number, c: string) {
  if (y >= 0 && y < H && x >= 0 && x < W) g[y][x] = c;
}

interface Body {
  hairRows: number;
  torso: number;
  legs: number;
  shoes: boolean;
  bald?: boolean;
}

const BODY: Record<Stage, Body> = {
  baby: { hairRows: 1, torso: 3, legs: 2, shoes: false },
  kid: { hairRows: 2, torso: 4, legs: 4, shoes: true },
  teen: { hairRows: 2, torso: 5, legs: 6, shoes: true },
  adult: { hairRows: 2, torso: 5, legs: 7, shoes: true },
  elder: { hairRows: 2, torso: 5, legs: 6, shoes: true, bald: true },
};

export function buildSprite(stage: Stage, mood: Mood, pal: Palette): Grid {
  const g = blank();
  const b = BODY[stage];
  const headH = 7;
  const total = b.hairRows + headH + (stage === "baby" ? 0 : 1) + b.torso + b.legs + (b.shoes ? 1 : 0);
  let y = H - total - 1; // 바닥에서 1칸 띄움
  const hair = stage === "elder" ? C.gray : (pal.hair ?? C.hair);

  // 머리카락
  if (stage === "baby") {
    rect(g, 7, y, 2, 1, hair);
  } else if (b.bald) {
    rect(g, 4, y, 2, 1, hair);
    rect(g, 10, y, 2, 1, hair);
    rect(g, 3, y + 1, 10, 1, hair);
    rect(g, 6, y + 1, 4, 1, C.skin);
  } else {
    rect(g, 4, y, 8, 1, hair);
    rect(g, 3, y + 1, 10, 1, hair);
  }
  y += b.hairRows;

  // 얼굴 (7행)
  const hy = y;
  rect(g, 3, hy, 10, 2, hair);
  rect(g, 4, hy, 8, 2, C.skin);
  if (stage !== "baby" && !b.bald) {
    rect(g, 4, hy, 8, 1, hair); // 앞머리
    px(g, 3, hy + 2, hair);
    px(g, 12, hy + 2, hair);
  }
  rect(g, 4, hy + 2, 8, 3, C.skin);
  rect(g, 5, hy + 5, 6, 1, C.skin);
  rect(g, 6, hy + 6, 4, 1, C.skinShade);
  if (stage === "baby") {
    rect(g, 3, hy + 1, 10, 4, C.skin);
    rect(g, 4, hy + 5, 8, 1, C.skin);
  }

  // 눈
  const ey = hy + 2;
  if (mood === "happy") {
    // ^ ^ 웃는 눈
    px(g, 5, ey, C.eye);
    px(g, 6, ey - 1 < hy ? ey : ey, C.eye);
    px(g, 9, ey, C.eye);
    px(g, 10, ey, C.eye);
    px(g, 5, ey + 1, C.skin);
  } else {
    px(g, 5, ey, C.eye);
    px(g, 10, ey, C.eye);
    px(g, 5, ey + 1, C.eye);
    px(g, 10, ey + 1, C.eye);
  }
  if (stage === "elder") {
    // 안경
    px(g, 4, ey, "#555");
    px(g, 6, ey, "#555");
    px(g, 9, ey, "#555");
    px(g, 11, ey, "#555");
    rect(g, 7, ey, 2, 1, "#555");
  }
  // 볼터치
  if (stage === "baby" || stage === "kid" || mood === "happy") {
    px(g, 4, ey + 2, C.blush);
    px(g, 11, ey + 2, C.blush);
  }
  // 입
  const my = hy + 5;
  if (mood === "happy") {
    px(g, 6, my - 1, C.mouth);
    px(g, 9, my - 1, C.mouth);
    rect(g, 7, my, 2, 1, C.mouth);
  } else if (mood === "sad") {
    rect(g, 7, my - 1, 2, 1, C.mouth);
    px(g, 6, my, C.mouth);
    px(g, 9, my, C.mouth);
    px(g, 5, ey + 2, C.tear);
    px(g, 5, ey + 3, C.tear);
  } else {
    rect(g, 7, my, 2, 1, C.mouth);
  }
  y = hy + headH;

  // 목
  if (stage !== "baby") {
    rect(g, 7, y, 2, 1, C.skinShade);
    y += 1;
  }

  // 몸통 + 팔
  const tw = stage === "baby" ? 6 : stage === "kid" ? 6 : 8;
  const tx = (W - tw) / 2;
  rect(g, tx, y, tw, b.torso, pal.shirt);
  rect(g, tx, y + b.torso - 1, tw, 1, pal.shirtShade);
  if (stage === "adult") {
    // 넥타이
    rect(g, 7, y, 2, 1, C.white);
    rect(g, 7, y + 1, 2, b.torso - 2, pal.shirtShade);
  }
  const armUp = mood === "happy";
  for (const side of [-1, 1]) {
    const ax = side < 0 ? tx - 1 : tx + tw;
    if (armUp) {
      rect(g, ax, y - 2, 1, 3, pal.shirt);
      px(g, ax, y - 3, C.skin);
    } else {
      rect(g, ax, y + 1, 1, b.torso - 1, pal.shirt);
      px(g, ax, y + b.torso, C.skin);
    }
  }
  y += b.torso;

  // 다리
  const lw = stage === "baby" ? 2 : 3;
  const gap = stage === "baby" ? 0 : 0;
  const lx1 = W / 2 - lw - gap;
  const lx2 = W / 2 + gap;
  rect(g, lx1, y, lw, b.legs, stage === "baby" ? pal.shirt : C.pants);
  rect(g, lx2, y, lw, b.legs, stage === "baby" ? pal.shirt : C.pants);
  if (stage === "baby") rect(g, lx1, y + b.legs - 1, lw * 2, 1, C.skin);
  y += b.legs;
  if (b.shoes) {
    rect(g, lx1 - 1, y, lw + 1, 1, C.shoes);
    rect(g, lx2, y, lw + 1, 1, C.shoes);
  }

  // 지팡이
  if (stage === "elder") {
    rect(g, 13, y - b.legs - 1, 1, b.legs + 2, C.cane);
    rect(g, 12, y - b.legs - 1, 2, 1, C.cane);
  }
  return g;
}

const cache = new Map<string, string>();

export function spriteDataUrl(stage: Stage, mood: Mood, pal: Palette): string {
  const key = `${stage}|${mood}|${pal.shirt}|${pal.hair ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === "undefined") return "";
  const g = buildSprite(stage, mood, pal);
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = g[y][x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }
  const url = cv.toDataURL("image/png");
  cache.set(key, url);
  return url;
}

export const PALETTES: Palette[] = [
  { shirt: "#ff6a00", shirtShade: "#c94f00" },
  { shirt: "#2f6fe4", shirtShade: "#1f4ea6", hair: "#1d1d1d" },
  { shirt: "#18a865", shirtShade: "#0f7a49", hair: "#6b3d1e" },
  { shirt: "#b23bd6", shirtShade: "#7f2a99", hair: "#2a2a2a" },
];
