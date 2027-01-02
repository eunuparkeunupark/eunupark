// EUNUPARK / VILLAGE as real 3D low-poly signs. Same proportions as the EP banner (.w-flag in wae.css).
import * as THREE from 'three';
import { Lump } from './kit';
import { GLYPHS, KERN } from './letters';

const TIP = 0.495, H = 1.376, DEEP = 0.2;
const textWidth = (w: string) => [...w].reduce((a, c, i) => a + GLYPHS[c].w + (KERN[c + w[i + 1]] ?? 0), 0) / 1000;
const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

function sign(L: Lump, word: string, color: string, tail: number, x: number, y: number) {
  const inner = textWidth(word), w = TIP + 0.07 + inner + TIP + tail, b = 0.035;
  const s = new THREE.Shape([[TIP, 0], [w, 0], [w - TIP, H / 2], [w, H], [TIP, H], [0, H / 2]].map(([a, c]) => new THREE.Vector2(a, c)));
  const c0 = new THREE.Color(color), up = new THREE.Color('#ffffff'), down = new THREE.Color('#000000');
  const shade = (yy: number) => { const t = yy / H; return c0.clone().lerp(t > 0.5 ? up : down, Math.abs(t - 0.5) * (color === '#121317' ? 0.09 : 0.22)); };
  L.at({ at: [x, y, 0] }, () => {
    L.add(flat(new THREE.ExtrudeGeometry(s, { depth: DEEP, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 })), shade, { at: [0, 0, -DEEP - b], tint: 0.04 });
    let px = TIP + 0.07; const py = H / 2 - 0.35;
    [...word].forEach((ch, i) => {
      const loops = GLYPHS[ch].o.map((o) => { const a: THREE.Vector2[] = []; for (let k = 0; k < o.length; k += 2) a.push(new THREE.Vector2(o[k] / 1000, o[k + 1] / 1000)); return a; });
      for (const sh of toShapes(loops)) L.add(flat(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false, curveSegments: 1 })), '#ffffff', { at: [px, py, -0.02], tint: 0 });
      px += (GLYPHS[ch].w + (KERN[ch + word[i + 1]] ?? 0)) / 1000;
    });
  });
  return w;
}
/** the font's outlines overlap (stems and bars are separate loops): loops turning one way are solid, the other way are holes */
function toShapes(loops: THREE.Vector2[][]) {
  const area = (a: THREE.Vector2[]) => THREE.ShapeUtils.area(a), main = Math.sign(loops.map(area).sort((a, b) => Math.abs(b) - Math.abs(a))[0]);
  const solid = loops.filter((l) => Math.sign(area(l)) === main).map((l) => new THREE.Shape(l));
  for (const h of loops.filter((l) => Math.sign(area(l)) !== main)) {
    const s = solid.find((q) => inside(h[0], q.getPoints())) ?? solid[0]; s.holes.push(new THREE.Path(h));
  }
  return solid;
}
const inside = (p: THREE.Vector2, a: THREE.Vector2[]) => {
  let r = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) if (a[i].y > p.y !== a[j].y > p.y && p.x < ((a[j].x - a[i].x) * (p.y - a[i].y)) / (a[j].y - a[i].y) + a[i].x) r = !r;
  return r;
};

/** 1 unit = 1em; origin = top middle */
export function makeTitle() {
  const L = new Lump(21), W = TIP + 0.07 + textWidth('EUNUPARK') + TIP + 0.07;
  sign(L, 'EUNUPARK', '#121317', 0.07, -W / 2, -H);
  const w2 = TIP + 0.07 + textWidth('VILLAGE') + TIP + 0.17;
  sign(L, 'VILLAGE', '#6aa84f', 0.17, W / 2 - w2, -H * 2 - 0.12);
  // light baked into the facets, so the letters stay pure white in any scene light
  const g = L.geometry(), n = g.attributes.normal, c = g.attributes.color;
  for (let i = 0; i < n.count; i++) { const k = n.getZ(i) > 0.99 ? 1 : 0.72 + 0.34 * n.getY(i) - 0.1 * n.getX(i); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }));
  return { mesh: m, width: W, height: H * 2 + 0.12 };
}
