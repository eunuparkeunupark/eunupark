import * as THREE from 'three';

export type IconKind = 'book' | 'flame' | 'dollar' | 'pencil' | 'globe' | 'soon';

/** 아이콘 하나를 (0,0)-(s,s) 영역에 검정 실루엣으로 그린다. */
function drawGlyph(ctx: CanvasRenderingContext2D, kind: IconKind, s: number) {
  ctx.save();
  ctx.fillStyle = '#111';
  ctx.strokeStyle = '#111';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const c = s / 2;
  switch (kind) {
    case 'book': {
      const lw = s * 0.045;
      ctx.lineWidth = lw;
      const top = s * 0.3, bot = s * 0.72, mid = c;
      const l = s * 0.18, r = s * 0.82;
      // 왼쪽 페이지
      ctx.beginPath();
      ctx.moveTo(mid, top + s * 0.04);
      ctx.quadraticCurveTo(mid - s * 0.14, top - s * 0.04, l, top);
      ctx.lineTo(l, bot);
      ctx.quadraticCurveTo(mid - s * 0.14, bot - s * 0.05, mid, bot + s * 0.02);
      ctx.closePath();
      ctx.stroke();
      // 오른쪽 페이지
      ctx.beginPath();
      ctx.moveTo(mid, top + s * 0.04);
      ctx.quadraticCurveTo(mid + s * 0.14, top - s * 0.04, r, top);
      ctx.lineTo(r, bot);
      ctx.quadraticCurveTo(mid + s * 0.14, bot - s * 0.05, mid, bot + s * 0.02);
      ctx.closePath();
      ctx.stroke();
      // 표지 테두리
      ctx.beginPath();
      ctx.moveTo(l - s * 0.04, top + s * 0.06);
      ctx.lineTo(l - s * 0.04, bot + s * 0.05);
      ctx.lineTo(mid, bot + s * 0.08);
      ctx.lineTo(r + s * 0.04, bot + s * 0.05);
      ctx.lineTo(r + s * 0.04, top + s * 0.06);
      ctx.stroke();
      // 줄
      ctx.lineWidth = lw * 0.6;
      for (let i = 0; i < 3; i++) {
        const y = top + s * 0.1 + i * s * 0.1;
        ctx.beginPath(); ctx.moveTo(l + s * 0.06, y); ctx.lineTo(mid - s * 0.06, y + s * 0.01); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mid + s * 0.06, y + s * 0.01); ctx.lineTo(r - s * 0.06, y); ctx.stroke();
      }
      break;
    }
    case 'flame': {
      ctx.beginPath();
      ctx.moveTo(c, s * 0.12);
      ctx.bezierCurveTo(s * 0.66, s * 0.3, s * 0.82, s * 0.45, s * 0.78, s * 0.64);
      ctx.bezierCurveTo(s * 0.74, s * 0.8, s * 0.6, s * 0.88, c, s * 0.88);
      ctx.bezierCurveTo(s * 0.38, s * 0.88, s * 0.24, s * 0.8, s * 0.22, s * 0.64);
      ctx.bezierCurveTo(s * 0.2, s * 0.5, s * 0.3, s * 0.42, s * 0.36, s * 0.36);
      ctx.bezierCurveTo(s * 0.37, s * 0.46, s * 0.42, s * 0.5, s * 0.46, s * 0.5);
      ctx.bezierCurveTo(s * 0.42, s * 0.36, s * 0.46, s * 0.22, c, s * 0.12);
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.moveTo(c, s * 0.5);
      ctx.bezierCurveTo(s * 0.62, s * 0.6, s * 0.64, s * 0.72, s * 0.6, s * 0.78);
      ctx.bezierCurveTo(s * 0.56, s * 0.84, s * 0.44, s * 0.84, s * 0.4, s * 0.78);
      ctx.bezierCurveTo(s * 0.36, s * 0.7, s * 0.42, s * 0.6, c, s * 0.5);
      ctx.fill();
      break;
    }
    case 'dollar': {
      ctx.font = `900 ${s * 0.78}px Georgia, 'Times New Roman', serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', c, c + s * 0.04);
      break;
    }
    case 'pencil': {
      ctx.translate(c, c);
      ctx.rotate(Math.PI / 4);
      const w = s * 0.2, h = s * 0.62;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h * 0.78, s * 0.03);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-w / 2, h * 0.32);
      ctx.lineTo(w / 2, h * 0.32);
      ctx.lineTo(0, h / 2 + s * 0.02);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'globe': {
      ctx.lineWidth = s * 0.045;
      const r = s * 0.34;
      ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(c, c, r * 0.45, r, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c, c - r); ctx.lineTo(c, c + r); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c - r, c); ctx.lineTo(c + r, c); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c - r * 0.87, c - r * 0.5); ctx.lineTo(c + r * 0.87, c - r * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c - r * 0.87, c + r * 0.5); ctx.lineTo(c + r * 0.87, c + r * 0.5); ctx.stroke();
      break;
    }
    case 'soon': {
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${s * 0.15}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Coming', c, c - s * 0.09);
      ctx.fillText('Soon', c, c + s * 0.09);
      break;
    }
  }
  ctx.restore();
}

/** 원형 배경 + 아이콘 캔버스 */
export function iconCanvas(kind: IconKind, color: string, size = 256, ring?: string): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  const r = size * 0.47;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (ring) {
    ctx.lineWidth = size * 0.04;
    ctx.strokeStyle = ring;
    ctx.stroke();
  }
  // 살짝 입체감
  const g = ctx.createRadialGradient(size * 0.38, size * 0.32, size * 0.05, size / 2, size / 2, r);
  g.addColorStop(0, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  ctx.fill();
  drawGlyph(ctx, kind, size);
  return cv;
}

const urlCache = new Map<string, string>();
export function iconDataUrl(kind: IconKind, color: string, size = 128): string {
  const key = `${kind}|${color}|${size}`;
  let u = urlCache.get(key);
  if (!u) {
    u = iconCanvas(kind, color, size).toDataURL();
    urlCache.set(key, u);
  }
  return u;
}

/** 투명 배경 위 문양만 */
export function glyphCanvas(kind: IconKind, size = 256): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  drawGlyph(cv.getContext('2d')!, kind, size);
  return cv;
}

export interface HeadMesh {
  group: THREE.Group;
  materials: THREE.MeshLambertMaterial[];
}

/** 머리: 단색 구 + 앞면(+Z)에만 문양이 새겨진 곡면 데칼. 뒤/옆에선 문양이 안 보임 */
export function headMesh(kind: IconKind, color: string): HeadMesh {
  const r = 0.21;
  const group = new THREE.Group();
  const ball = new THREE.MeshLambertMaterial({ color });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), ball);
  sphere.castShadow = true;
  const tex = new THREE.CanvasTexture(glyphCanvas(kind, 256));
  tex.colorSpace = THREE.SRGBColorSpace;
  const decalMat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const span = 1.9; // 앞면 약 110°
  const cap = new THREE.SphereGeometry(r * 1.01, 24, 24, Math.PI / 2 - span / 2, span, Math.PI / 2 - span / 2, span);
  const decal = new THREE.Mesh(cap, decalMat);
  decal.renderOrder = 3;
  group.add(sphere, decal);
  return { group, materials: [ball, decalMat] };
}

/** HUD/카드용 SVG 아이콘 */
export const SVG = {
  eye: `<svg viewBox="0 0 64 64" width="100%" height="100%"><path d="M8 26 Q32 46 56 26" fill="none" stroke="#111" stroke-width="5" stroke-linecap="round"/><g stroke="#111" stroke-width="4.5" stroke-linecap="round"><line x1="16" y1="35" x2="12" y2="42"/><line x1="26" y1="39" x2="24" y2="47"/><line x1="38" y1="39" x2="40" y2="47"/><line x1="48" y1="35" x2="52" y2="42"/></g></svg>`,
  brain: `<svg viewBox="0 0 64 64" width="100%" height="100%"><path d="M14 38c-6-2-7-11-1-14-2-7 5-12 10-9 3-5 11-5 13 0 5-3 12 0 12 6 6 1 8 9 3 13 2 6-4 11-9 9-3 4-9 4-12 1-4 3-11 1-12-3-3 0-5-1-4-3z" fill="#f2a4a4" stroke="#b5565c" stroke-width="2"/><path d="M22 22c3 2 3 6 0 8M32 17c-2 4 0 8 4 9M42 22c-3 3-2 7 2 8M20 36c4-1 7 1 8 4M38 36c3-2 7-1 8 2M30 30c2 2 2 5 0 7" fill="none" stroke="#b5565c" stroke-width="2" stroke-linecap="round"/><path d="M40 50c1 3 4 5 7 5" fill="none" stroke="#8a6a5a" stroke-width="3" stroke-linecap="round"/></svg>`,
  book3d: `<svg viewBox="0 0 64 64" width="100%" height="100%"><path d="M6 22 L32 30 L58 20 L58 44 L32 54 L6 46Z" fill="#d9d9d9" stroke="#777" stroke-width="1.5"/><path d="M6 22 Q20 14 32 22 Q44 12 58 20 L32 30Z" fill="#f4f4f4" stroke="#999" stroke-width="1.2"/><path d="M32 30 L32 54" stroke="#777" stroke-width="1.5"/><g stroke="#bbb" stroke-width="1"><path d="M10 27 L30 33"/><path d="M10 32 L30 38"/><path d="M34 33 L54 26"/><path d="M34 38 L54 31"/></g></svg>`,
};
