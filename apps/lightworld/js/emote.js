// 이모트·댄스(EP World emote.js 를 2D 로): E = 감정 휠, R = 댄스 휠(흰 팔각형 8칸, 1~8·클릭, Esc 닫기).
// 감정은 정해진 시간 뒤 끝나고, 댄스는 움직일 때까지. 고르면 카메라 쪽을 보고 함(2D 에서 잘 보이게).
// pose(k, t) → { sx, bob, lift, hands:[왼,오른]{f,r,up}, feet, head:{f,up}, mark } 단위는 캐릭터 1단위(U). main.js 의 body() 가 씀.
export const EMOTES = [
  { k: 'wave', n: '손 인사', d: 2.6 }, { k: 'clap', n: '박수', d: 3 }, { k: 'thumb', n: '따봉', d: 2.6 }, { k: 'cry', n: '눈물', d: 5 },
  { k: 'laugh', n: '빵 터짐', d: 3 }, { k: 'heart', n: '하트', d: 3 }, { k: 'bow', n: '꾸벅', d: 2.2 }, { k: 'joy', n: '신남', d: 3 },
];
export const DANCES = [
  { k: 'bounce', n: '둠칫둠칫' }, { k: 'groove', n: '그루브' }, { k: 'robot', n: '로봇' }, { k: 'shuffle', n: '셔플' },
  { k: 'floss', n: '플로스' }, { k: 'disco', n: '디스코' }, { k: 'armwave', n: '웨이브' }, { k: 'wiggle', n: '실룩샐룩' },
];
const ALL = new Map([...EMOTES, ...DANCES].map((e) => [e.k, e]));
const ACT = { hit: 0.3, throw: 0.35, eat: 0.6, pet: 3.6 }; // 짧은 동작(클릭·먹기·쓰다듬기)
export const emoteLen = (k) => ACT[k] ?? ALL.get(k)?.d ?? Infinity;
export const isAct = (k) => k in ACT;
export const isEmote = (k) => ALL.has(k) || k in ACT || k === 'swim';
const BEAT = 60 / 110;
const H = (f, r, up) => ({ f, r, up });
const S = Math.sin, A = Math.abs, PI = Math.PI;

export function pose(k, t) {
  const b = t / BEAT, p = { sx: 0, bob: 0, lift: 0, hands: null, feet: null, head: null, mark: null };
  switch (k) {
    case 'wave': p.hands = [null, H(0.04, 0.27 + S(t * 11) * 0.08, 0.8)]; break;
    case 'clap': { const g = A(S((t / 0.52) * PI)); p.hands = [H(0.2, -(0.025 + g * 0.13), 0.42), H(0.2, 0.025 + g * 0.13, 0.42)]; break; }
    case 'thumb': p.hands = [null, H(0.2, 0.2, 0.52)]; p.mark = 'thumb'; break;
    case 'cry': p.hands = [H(0.24, -0.08, 0.64), H(0.24, 0.08, 0.64)]; p.head = { f: 0.02, up: -0.03 }; p.sx = S(t * 24) * 0.008; p.bob = A(S(t * 6)) * 0.015; p.mark = 'tears'; break;
    case 'laugh': p.bob = A(S(t * 14)) * 0.035; p.hands = [H(0.16, -0.12, 0.24), H(0.16, 0.12, 0.24)]; p.head = { f: -0.02, up: 0.02 }; p.mark = 'laugh'; break;
    case 'heart': p.hands = [H(0.06, -0.08, 0.96), H(0.06, 0.08, 0.96)]; p.mark = 'heart'; break;
    case 'bow': { const k2 = Math.min(1, t / 0.4) * (t > 1.6 ? Math.max(0, 1 - (t - 1.6) / 0.4) : 1); p.head = { f: 0.12 * k2, up: -0.1 * k2 }; p.hands = [H(0.06, -0.12, 0.2), H(0.06, 0.12, 0.2)]; break; }
    case 'joy': p.lift = A(S(t * 7)) * 0.22; p.hands = [H(0.02, -0.26, 0.86), H(0.02, 0.26, 0.86)]; break;
    case 'bounce': p.bob = A(S(b * PI)) * 0.05; p.hands = [H(0.16, -0.2, 0.34 + S(b * PI * 2) * 0.08), H(0.16, 0.2, 0.34 - S(b * PI * 2) * 0.08)]; break;
    case 'groove': { p.sx = S(b * PI) * 0.12; p.bob = A(S(b * PI)) * 0.03; const up = (b % 8) > 6;
      p.hands = up ? [H(0.02, -0.24, 0.85), H(0.02, 0.24, 0.85)] : [H(0.1, -0.22 + p.sx, 0.3), H(0.1, 0.22 + p.sx, 0.3)];
      p.feet = [H(0.03, -0.09 + p.sx * (S(b * PI) > 0 ? 1 : 0.3), 0.035), H(0.03, 0.09 + p.sx * (S(b * PI) < 0 ? 1 : 0.3), 0.035)]; break; }
    case 'robot': { const q = Math.floor(b * 2) % 4, T = [[0.3, 0.5, 0.1, 0.25], [0.1, 0.25, 0.3, 0.55], [0.25, 0.7, 0.25, 0.2], [0.1, 0.3, 0.1, 0.7]][q];
      p.hands = [H(T[0], -0.24, T[1]), H(T[2], 0.24, T[3])]; p.head = { f: [0, 0.03, -0.03, 0][q], up: 0 }; break; }
    case 'shuffle': { const s = S(b * PI * 2); p.bob = A(s) * 0.03; p.feet = [H(0.04 + Math.max(0, s) * 0.2, -0.1, 0.04 + Math.max(0, s) * 0.05), H(0.04 + Math.max(0, -s) * 0.2, 0.1, 0.04 + Math.max(0, -s) * 0.05)];
      p.hands = [H(0.12, -0.2, 0.34 + s * 0.06), H(0.12, 0.2, 0.34 - s * 0.06)]; break; }
    case 'floss': { const s = S(b * PI * 2), side = s * 0.28; p.sx = -s * 0.04; p.hands = [H(s > 0 ? 0.12 : -0.1, side - 0.06, 0.2), H(s > 0 ? -0.1 : 0.12, side + 0.06, 0.2)]; break; }
    case 'disco': { const up = Math.floor(b) % 2 === 0; p.sx = S(b * PI) * 0.04; p.hands = [H(0.04, -0.17, 0.2), up ? H(0.08, 0.32, 0.9) : H(0.18, -0.08, 0.1)]; break; }
    case 'armwave': p.sx = S(t * 3) * 0.03; p.hands = [H(0.04, -0.3, 0.72 + S(t * 6) * 0.1), H(0.04, 0.3, 0.72 + S(t * 6 + 1.6) * 0.1)]; break;
    case 'wiggle': p.sx = S(t * 14) * 0.05; p.bob = A(S(t * 7)) * 0.015; p.hands = [H(-0.02, -0.19, 0.24), H(-0.02, 0.19, 0.24)]; break;
    case 'swim': { const s = S(t * 5); p.hands = [H(0.18 + s * 0.16, -0.22, 0.42 + Math.cos(t * 5) * 0.1), H(0.18 - s * 0.16, 0.22, 0.42 - Math.cos(t * 5) * 0.1)]; break; }
    case 'hit': { const k2 = Math.sin(Math.min(1, t / 0.28) * PI); p.hands = [null, H(0.1 + k2 * 0.3, 0.12, 0.36)]; break; }
    case 'pet': p.hands = [null, H(0.34 + S(t * 4) * 0.08, 0.06, 0.12)]; break;
    case 'eat': { const k2 = Math.sin(Math.min(1, t / 0.5) * PI); p.hands = [null, H(0.12 + k2 * 0.06, 0.18 - k2 * 0.12, 0.3 + k2 * 0.32)]; break; }
    case 'throw': { const k2 = Math.min(1, t / 0.3); p.hands = [null, H(-0.1 + k2 * 0.45, 0.16, 0.5 + S(k2 * PI) * 0.2)]; break; }
  }
  return p;
}

// 휠 UI: open('emote'|'dance', onPick)
export function createWheel(root) {
  let cb = null, kind = null;
  const close = () => { root.hidden = true; kind = null; cb = null; };
  function open(k, onPick) {
    if (kind === k) return close();
    kind = k; cb = onPick;
    const list = k === 'dance' ? DANCES : EMOTES;
    root.innerHTML = `<div class="wh-oct"><div class="wh-t">${k === 'dance' ? 'Dance (R)' : 'Emote (E)'}</div>${list.map((e, i) => {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2, x = Math.cos(a) * 112, y = Math.sin(a) * 112;
      return `<button data-i="${i}" style="transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px)"><b>${i + 1}</b>${e.n}</button>`;
    }).join('')}</div>`;
    root.hidden = false;
  }
  root.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (b) { const list = kind === 'dance' ? DANCES : EMOTES, f = cb; const it = list[+b.dataset.i]; close(); f && f(it.k); }
    else if (!e.target.closest('.wh-oct')) close();
  });
  return {
    open, close, get open_() { return !!kind; },
    key(code) { // 1~8 고르기, Esc 닫기. 처리했으면 true
      if (!kind) return false;
      if (code === 'Escape') { close(); return true; }
      const m = /^Digit([1-8])$/.exec(code) || /^Numpad([1-8])$/.exec(code);
      if (m) { const list = kind === 'dance' ? DANCES : EMOTES, f = cb, it = list[+m[1] - 1]; close(); f && f(it.k); return true; }
      return false;
    },
  };
}
