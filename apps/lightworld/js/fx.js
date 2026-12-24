// 작은 입자들: 떨어지는 잎·물방울·눈물·물결 고리. 좌표는 맵 m(x, z) + 높이 h(m). 사람·나무 위에 그림(라벨 아래).
import { S, K, HK } from './park.js';

const LEAF = { oak: '#5f9a3e', elm: '#6aa845', poplar: '#86b452', pine: '#3a7446', round: '#64a248', birch: '#9cc562', maple: '#e07b2f', cherry: '#f4b2c8' };

export function createFx(park) {
  const ps = [], rings = [];
  const add = (p) => { if (ps.length < 600) ps.push(p); };
  return {
    leaf(x, z, h, kind) { add({ t: 'leaf', x, z, h, vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.3, vy: -0.6, life: 3, col: LEAF[kind] || LEAF.oak, ph: Math.random() * 6 }); },
    drops(x, z, h, n = 10, sp = 2.5, col = '#8fd0ff') { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = sp * (0.4 + Math.random() * 0.6); add({ t: 'drop', x, z, h, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 1.5 + Math.random() * 2.5, life: 1.2, col }); } },
    tear(x, z, h, vx) { add({ t: 'drop', x, z, h, vx, vz: 0.2, vy: 0.6, life: 0.9, col: '#6fc0ff', r: 1.6 }); },
    drip(x, z, h) { add({ t: 'drop', x: x + (Math.random() - 0.5) * 0.4, z, h, vx: 0, vz: 0, vy: 0, life: 0.8, col: '#9ad7ff', r: 1.2 }); },
    ring(x, z, r = 0.6, life = 1.2) { if (rings.length < 120) rings.push({ x, z, r, age: 0, life }); },
    splash(x, z, k = 1) { this.ring(x, z, 0.5 * k, 1.4); this.ring(x, z, 0.2 * k, 1.0); this.drops(x, z, 0.2, Math.round(14 * k), 3 * k); },
    update(dt) {
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]; p.life -= dt;
        if (p.t === 'leaf') { p.ph += dt * 4; p.x += (p.vx + Math.sin(p.ph) * 0.8) * dt; p.z += p.vz * dt; p.h = Math.max(0, p.h + p.vy * dt); if (p.h === 0) p.life = Math.min(p.life, 0.6); }
        else { p.vy -= 9.8 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.h += p.vy * dt; if (p.h < 0) { p.life = 0; } }
        if (p.life <= 0) ps.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i--) { rings[i].age += dt; if (rings[i].age > rings[i].life) rings.splice(i, 1); }
    },
    // 바닥 물결 고리(사람 아래에)
    drawGround(g, ox, oy) {
      g.lineWidth = 1.2;
      for (const r of rings) { const p = park.toPx(r.x, r.z), k = r.age / r.life, rr = (r.r + k * 1.2) * S; g.beginPath(); g.ellipse(p.x - ox, p.z * K - oy, rr, rr * K, 0, 0, Math.PI * 2); g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; g.stroke(); }
    },
    draw(g, ox, oy) {
      for (const p of ps) {
        const q = park.toPx(p.x, p.z), X = q.x - ox, Y = q.z * K - oy - p.h * HK * S;
        g.globalAlpha = Math.min(1, p.life * 2);
        if (p.t === 'leaf') { g.save(); g.translate(X, Y); g.rotate(Math.sin(p.ph) * 0.8); g.beginPath(); g.ellipse(0, 0, 2.6, 1.3, 0, 0, Math.PI * 2); g.fillStyle = p.col; g.fill(); g.restore(); }
        else { g.beginPath(); g.ellipse(X, Y, p.r || 1.4, (p.r || 1.4) * 1.3, 0, 0, Math.PI * 2); g.fillStyle = p.col; g.fill(); }
      }
      g.globalAlpha = 1;
    },
  };
}
