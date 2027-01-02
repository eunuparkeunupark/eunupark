// Everyone else: their bodies, name tags and speech bubbles.
import * as THREE from 'three';
import { clamp } from '../low/kit';
import { makePerson, openLook, type Person } from '../low/person';
import { swims } from '../low/land';
import { levelOf, powersOf, wearOf } from '../low/species';
import { hearK } from '../net/net.js';
import { toolIn } from './moves';
import { prefs } from './prefs';
import { sound } from './sound';

interface One { p: Person; tag: HTMLElement; look: string; x: number; y: number; z: number; ry: number; speed: number; act: string | null; began: number; clap: number; step: number; held: number; vis: boolean; hp: HTMLElement | null }
/** a bar and, next to it, how much is left */
export const hpBar = () => { const el = document.createElement('div'); el.className = 'hpo'; el.innerHTML = '<span><i></i></span><b></b>'; el.hidden = true; return el; };
export const paintHp = (el: HTMLElement, hp: number, max: number, full = false) => { const n = Math.ceil(hp), text = full ? `${n}/${max}` : String(n), b = el.querySelector('b')!; if (b.textContent !== text) b.textContent = text; el.style.setProperty('--hp', (Math.max(0, Math.min(1, hp / max))).toFixed(3)); el.classList.toggle('low', hp / max <= 0.3); };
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
    bubbles(cam: THREE.PerspectiveCamera, where: (uid: string) => { x: number; y: number; z: number } | null) {
      const now = performance.now();
      for (const [uid, l] of talk) {
        while (l.length && now - l[0].t > 5000) l.shift()!.el.remove(); if (!l.length) { talk.delete(uid); continue; }
        const w = where(uid), s = w && spot(cam, w.x, w.y, w.z, 30); let lift = s ? clamp(34 - s.d * 0.3, 24, 34) + 19 : 0; for (let i = l.length - 1; i >= 0; i--) { pin(l[i].el, s, lift); lift += l[i].el.offsetHeight + 6; }
      }
    },
    update(net: any, t: number, dt: number, cam: THREE.PerspectiveCamera, me: { x: number; y: number; z: number }) {
      for (const [uid, o] of all) if (!net.remote.has(uid)) { o.p.dispose(); o.tag.remove(); o.hp?.remove(); all.delete(uid); }
      const now = Date.now();
      for (const [uid, r] of net.remote) {
        let o = all.get(uid);
        if (!o) { const tag = document.createElement('div'); tag.className = 'tag'; tag.hidden = true; layer.append(tag); const look = (r.look ?? '') + '/' + (r.fc ?? ''); all.set(uid, (o = { p: makePerson(openLook(r.look, r.fc)), tag, look, x: r.x, y: r.y, z: r.z, ry: r.ry, speed: 0, act: null, began: 0, clap: 0, step: 0, held: 0, vis: true, hp: null })); scene.add(o.p.root); }
        const look = (r.look ?? '') + '/' + (r.fc ?? ''); if (look !== o.look) { o.look = look; o.p.set(openLook(r.look, r.fc)); }
        const s = net.sample(r, now, out), px = o.x, pz = o.z;
        if (s && Math.hypot(s.x - o.x, s.z - o.z) < 12) { o.x = s.x; o.y = s.y; o.z = s.z; o.ry = s.ry; }
        else if (s || Math.hypot(r.x - o.x, r.z - o.z) > 30) { o.x = r.x; o.y = r.y; o.z = r.z; o.ry = r.ry; }
        else { const k = 1 - Math.exp(-2 * dt); o.x += (r.x - o.x) * k; o.z += (r.z - o.z) * k; o.y = r.y; o.ry = r.ry; } // only the 10 s presence row so far: stroll over
        const go = Math.hypot(o.x - px, o.z - pz) / Math.max(dt, 1e-3); o.speed += (Math.min(go, 8) - o.speed) * (1 - Math.exp(-10 * dt));
        if (r.act !== o.act) { o.act = r.act; o.began = t - (r.since || 0); o.clap = 0; }
        const d = Math.hypot(o.x - me.x, o.z - me.z); o.p.root.visible = d < 90; o.p.root.position.set(o.x, o.y, o.z); o.p.root.rotation.y = o.ry;
        o.p.swim(!r.air && swims(o.x, o.y, o.z)); o.p.pose(t, r.act ? 0 : o.speed < 0.25 ? 0 : o.speed, r.air, dt, o.act, t - o.began); o.p.blink(t + uid.charCodeAt(uid.length - 1) * 0.37); const loud = Math.max(r.lvl || 0, r.heard || 0); o.p.talk(loud, dt);
        o.held = toolIn(o.act) || (o.act ? 0 : r.hd || 0); o.p.tool(o.held); // what they hold, or are working with
        if (o.speed > 1 && !r.air && !o.act && !swims(o.x, o.y, o.z)) { o.step += o.speed * dt; if (o.step > 1.5) { o.step = 0; sound.step(1 - hearK(d) * 0.7); } } if (o.act === 'clap') { const n = Math.floor((t - o.began) / 0.26); if (n !== o.clap) { o.clap = n; sound.clap(1 - hearK(d)); } }
        if (o.tag.textContent !== (r.name || '…')) o.tag.textContent = r.name || '…'; o.tag.classList.toggle('loud', loud > 0.12);
        o.p.armor(r.ar || 0); if (r.hp != null && !o.hp) layer.append((o.hp = hpBar())); const at = spot(cam, o.x, o.y + (o.act === 'lie' ? 1.1 : 1.66), o.z, 32), life = r.hp != null; if (o.hp) { if (life) paintHp(o.hp, r.hp, powersOf(wearOf(r.ar || 0), levelOf(r.ar || 0)).life); pin(o.hp, life ? at : null); }
        pin(o.tag, prefs.tags ? at : null, life ? 19 : 0);
      }
    },
    clear() { for (const o of all.values()) { o.p.dispose(); o.tag.remove(); o.hp?.remove(); } all.clear(); for (const l of talk.values()) for (const b of l) b.el.remove(); talk.clear(); },
    spot, pin,
  };
}
