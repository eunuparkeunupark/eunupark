// Everyone else: their bodies, name tags and speech bubbles.
import * as THREE from 'three';
import { clamp } from '../low/kit';
import { makePerson, openLook, type Person } from '../low/person';
import { hearK } from '../net/net.js';
import { prefs } from './prefs';
import { sound } from './sound';

interface One { p: Person; tag: HTMLElement; look: string; x: number; y: number; z: number; ry: number; speed: number; act: string | null; began: number; clap: number; step: number; held: number; vis: boolean }
export function makePeople(scene: THREE.Scene, layer: HTMLElement) {
  const all = new Map<string, One>(), v = new THREE.Vector3(), out = { x: 0, y: 0, z: 0, ry: 0 }, talk = new Map<string, { el: HTMLElement; t: number }[]>();
  /** screen position of a point, or null when it is behind us or too far to read */
  const spot = (cam: THREE.PerspectiveCamera, x: number, y: number, z: number, far: number) => {
    v.set(x, y, z); const d = v.distanceTo(cam.position); v.project(cam); if (v.z > 1 || d > far || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) return null; return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, d };
  };
  const pin = (el: HTMLElement, s: { x: number; y: number; d: number } | null, lift = 0) => { el.hidden = !s; if (s) el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - lift).toFixed(1)}px) translate(-50%, -100%)`; };
  return {
    all,
    /** a line of chat floats over the head for five seconds */
    say(uid: string, text: string) { const el = document.createElement('div'); el.className = 'bub'; el.textContent = text.slice(0, 120); el.hidden = true; layer.append(el); const l = talk.get(uid) ?? []; l.push({ el, t: performance.now() }); while (l.length > 2) l.shift()!.el.remove(); talk.set(uid, l); },
    /** a short word rises from a spot and fades: what you just dug out */
    pop(cam: THREE.PerspectiveCamera, x: number, y: number, z: number, text: string) { const s = spot(cam, x, y, z, 40); if (!s) return; const e = document.createElement('div'); e.className = 'got'; e.textContent = text; e.style.left = s.x + 'px'; e.style.top = s.y + 'px'; layer.append(e); setTimeout(() => e.remove(), 1100); },
    bubbles(cam: THREE.PerspectiveCamera, where: (uid: string) => { x: number; y: number; z: number } | null) {
      const now = performance.now();
      for (const [uid, l] of talk) {
        while (l.length && now - l[0].t > 5000) l.shift()!.el.remove(); if (!l.length) { talk.delete(uid); continue; }
        const w = where(uid), s = w && spot(cam, w.x, w.y, w.z, 30); let lift = s ? clamp(34 - s.d * 0.3, 24, 34) : 0; for (let i = l.length - 1; i >= 0; i--) { pin(l[i].el, s, lift); lift += l[i].el.offsetHeight + 6; }
      }
    },
    update(net: any, t: number, dt: number, cam: THREE.PerspectiveCamera, me: { x: number; y: number; z: number }) {
      for (const [uid, o] of all) if (!net.remote.has(uid)) { o.p.dispose(); o.tag.remove(); all.delete(uid); }
      const now = Date.now();
      for (const [uid, r] of net.remote) {
        let o = all.get(uid);
        if (!o) { const tag = document.createElement('div'); tag.className = 'tag'; tag.hidden = true; layer.append(tag); const look = r.look ?? ''; all.set(uid, (o = { p: makePerson(openLook(look)), tag, look, x: r.x, y: r.y, z: r.z, ry: r.ry, speed: 0, act: null, began: 0, clap: 0, step: 0, held: 0, vis: true })); scene.add(o.p.root); }
        const look = r.look ?? ''; if (look !== o.look) { o.look = look; o.p.set(openLook(look)); }
        const s = net.sample(r, now, out), px = o.x, pz = o.z;
        if (s && Math.hypot(s.x - o.x, s.z - o.z) < 12) { o.x = s.x; o.y = s.y; o.z = s.z; o.ry = s.ry; }
        else if (s || Math.hypot(r.x - o.x, r.z - o.z) > 30) { o.x = r.x; o.y = r.y; o.z = r.z; o.ry = r.ry; }
        else { const k = 1 - Math.exp(-2 * dt); o.x += (r.x - o.x) * k; o.z += (r.z - o.z) * k; o.y = r.y; o.ry = r.ry; } // only the 10 s presence row so far: stroll over
        const go = Math.hypot(o.x - px, o.z - pz) / Math.max(dt, 1e-3); o.speed += (Math.min(go, 8) - o.speed) * (1 - Math.exp(-10 * dt));
        if (r.act !== o.act) { o.act = r.act; o.began = t - (r.since || 0); o.clap = 0; }
        const d = Math.hypot(o.x - me.x, o.z - me.z); o.p.root.visible = d < 90; o.p.root.position.set(o.x, o.y, o.z); o.p.root.rotation.y = o.ry;
        o.p.pose(t, r.act ? 0 : o.speed < 0.25 ? 0 : o.speed, r.air, dt, o.act, t - o.began); o.p.blink(t + uid.charCodeAt(uid.length - 1) * 0.37); const loud = Math.max(r.lvl || 0, r.heard || 0); o.p.talk(loud, dt);
        if (o.act?.startsWith('mine')) { o.p.tool(+o.act[4]); o.held = t + 12; } else if (o.held && t > o.held) { o.held = 0; o.p.tool(0); } // they are mining
        if (o.speed > 1 && !r.air && !o.act) { o.step += o.speed * dt; if (o.step > 1.5) { o.step = 0; sound.step(1 - hearK(d) * 0.7); } } if (o.act === 'clap') { const n = Math.floor((t - o.began) / 0.26); if (n !== o.clap) { o.clap = n; sound.clap(1 - hearK(d)); } }
        if (o.tag.textContent !== (r.name || '…')) o.tag.textContent = r.name || '…'; o.tag.classList.toggle('loud', loud > 0.12);
        pin(o.tag, prefs.tags ? spot(cam, o.x, o.y + (o.act === 'lie' ? 1.1 : 1.78), o.z, 32) : null);
      }
    },
    clear() { for (const o of all.values()) { o.p.dispose(); o.tag.remove(); } all.clear(); for (const l of talk.values()) for (const b of l) b.el.remove(); talk.clear(); },
    spot, pin,
  };
}
