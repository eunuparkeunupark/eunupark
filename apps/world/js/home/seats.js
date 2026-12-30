// 앉거나 누울 수 있는 자리: 가구 하나 → 세계 좌표(m) 자리들. ry = 캐릭터가 보는 쪽(+z 가 정면)
import { ITEMS } from '../house/catalog.js';
const ONE = { armchair: 46, recliner: 48, pouf: 42, bean_bag: 38, lounge_chair: 40, wing_chair: 47, rocking_chair: 45, chair: 46, office_chair: 48, gaming_chair: 50, stool: 70, toilet: 42, piano: null };
const BED = { bed_double: 56, bed_queen: 56, bed_king: 56, bed_single: 54, bed_low: 42, bed_canopy: 56, futon: 16, sunbed: 40 };
export function seatsOf(it) {
  const d = ITEMS[it.type], out = [], w = it.w / 100, dp = it.d / 100, th = -it.r * Math.PI / 180, z0 = (it.z || 0) / 100;
  const put = (lx, lz, y, o = {}) => { if (it.mx) lx = -lx; out.push({ x: it.x / 100 + lx * Math.cos(th) + lz * Math.sin(th), z: it.y / 100 - lx * Math.sin(th) + lz * Math.cos(th), y: y / 100 + z0, ry: th, it: it.id, ...o }); };
  if (BED[it.type]) { const n = w > 1.4 ? 2 : 1; for (let i = 0; i < n; i++) put(n > 1 ? (i ? 1 : -1) * w * 0.23 : 0, -dp / 2 + 1.86, BED[it.type], { lie: true }); }
  else if (ONE[it.type]) put(0, it.type === 'chair' || it.type === 'stool' ? 0.02 : 0.08, ONE[it.type]);
  else if (it.type === 'bench') for (const s of w > 1 ? [-1, 1] : [0]) put(s * w * 0.25, 0, 46);
  else if (d.cat === 'Sofa') { // 소파: 팔걸이를 뺀 폭을 사람 수로
    const n = Math.max(1, Math.min(4, Math.floor((w - 0.3) / 0.62))), sw = (w - 0.4) / n, lz = it.type === 'sectional' ? -dp / 2 + 0.5 : 0.08;
    for (let i = 0; i < n; i++) put(-(w - 0.4) / 2 + sw * (i + 0.5), lz, 46);
  }
  return out;
}
