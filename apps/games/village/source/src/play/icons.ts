// Little cut-stone pictures of everything you can own, in the same flat facets as the 3D.
import { BEASTS, type Species } from '../low/species';
import { METAL, hideFrom } from '../low/tools';
import { GOODS, isKind, type Bag, type Good, type Item, type Kind } from './bag';

const svg = (b: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${b}</svg>`;
const dark = (c: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const log = svg('<path fill="#8a5a33" d="M3 20L19 6l8 9-16 13z"/><path fill="#a9713f" d="M3 20L19 6l4 4L7 24z"/><path fill="#e6bf8a" d="M3 20l4-2 5 5-1 5-5-1z"/><path fill="#c9975f" d="M5 21l3-1 2 3-1 2-3-1z"/>');
const sod = svg('<path fill="#8b5d3b" d="M3 13l12 6v10L4 23z"/><path fill="#74492c" d="M29 12l-14 7v10l13-7z"/><path fill="#7cb850" d="M3 11L17 4l12 6-14 8z"/><path fill="#93cb64" d="M3 11L17 4l2 7-4 7z"/><path fill="#5f9a40" d="M3 11l12 7v4l-3-3-2 1-3-4-3 1z"/><path fill="#4f8637" d="M29 10l-14 8v4l4-3 2 1 3-4 4 1z"/>');
const clod = svg('<path fill="#9d6d45" d="M5 14l8-8 9 3 6 9-5 8-13 1-7-6z"/><path fill="#b07f55" d="M5 14l8-8 9 3-6 7z"/><path fill="#7b5235" d="M16 16l12 2-5 8-13 1z"/><path fill="#8b5d3b" d="M5 14l11 2-6 11-7-6z"/>');
const G = '#4f9a3f', GD = '#3c7a31';
/** one pointed leaf with its rib */
const leafy = (c: string) => svg(`<path fill="${c}" d="M5 27C3 13 12 4 28 4c0 15-8 24-20 22z"/><path fill="${dark(c, 0.82)}" d="M28 4c0 15-8 24-20 22z"/><path fill="${dark(c, 0.6)}" d="M3 30L22 9l1 1L5 31z"/>`);
const round = (c: string, top: string) => svg(`<path fill="${c}" d="M9 9l7-2 7 2 6 8-3 9-7 4h-6l-7-4-3-9z"/><path fill="${dark(c, 1.0)}" d="M9 9l7-2-2 11-11-1z"/><path fill="${dark(c, 0.84)}" d="M23 9l6 8-3 9-12-8z"/><path fill="${dark(c, 0.7)}" d="M14 18l12 8-7 4h-6l-7-4z"/>${top}`), stalk = '<path fill="#6b472b" d="M15 9l1-7 2 1-1 6z"/>', blade = `<path fill="${G}" d="M17 6l7-4 3 2-5 4z"/>`;
const PIC: Partial<Record<Good, string>> = {
  wood: log, grass: sod, dirt: clod,
  needle: svg(['M15 30L14 6h3l1 24z', 'M16 25L3 15l2-2 12 9z', 'M16 25l12-11 2 2-13 12z', 'M15 17L5 7l2-2 9 9z', 'M16 17L26 5l2 2-11 13z', 'M14 10l1-8h2l1 8z'].map((d, i) => `<path fill="${dark('#5aa966', 1 - (i % 3) * 0.14)}" d="${d}"/>`).join('')),
  petal: svg([0, 72, 144, 216, 288].map((a, i) => `<path fill="${dark('#f2a7bd', 1 - (i % 2) * 0.08)}" transform="rotate(${a} 16 16)" d="M16 16l-6-8 3-6 3 2 3-2 3 6z"/>`).join('') + '<path fill="#f6d35a" d="M16 12l3 3-1 4h-4l-1-4z"/>'),
  maple: svg('<path fill="#d2492c" d="M16 1l3 7 5-3-1 7 7-1-4 6 4 3-9 3-4 3h-2l-4-3-9-3 4-3-4-6 7 1-1-7 5 3z"/><path fill="#b23c24" d="M16 1l3 7 5-3-1 7 7-1-4 6 4 3-9 3-5 3z"/><path fill="#7d2a18" d="M15 14h2l1 17h-3z"/>'),
  apple: round('#dd4438', stalk + blade), orange: round('#f59a2f', `<path fill="${GD}" d="M14 7l2-2 3 2-2 2z"/>` + blade),
  cherry: svg(`<path fill="none" stroke="${GD}" stroke-width="2" d="M10 20L18 4l5 15"/><path fill="${G}" d="M18 4l8-2 2 3-7 3z"/><path fill="#c9263f" d="M5 19l5-3 5 3 1 6-4 4H7l-4-4z"/><path fill="#a11c33" d="M10 22l6 3-4 4H7z"/><path fill="#d3304a" d="M18 18l5-3 5 3 1 6-4 4h-4l-4-4z"/><path fill="#a11c33" d="M23 21l6 3-4 4h-4z"/>`),
  strawberry: svg(`<path fill="#e33c44" d="M5 11l11-4 11 4 1 7-7 9-5 3-5-3-7-9z"/><path fill="#c22934" d="M16 17l12 1-7 9-5 3z"/><path fill="${G}" d="M16 9L6 12l3-5-4-2 7-1 4-3 4 3 7 1-4 2 3 5z"/>${[[10, 16], [15, 20], [20, 16], [17, 25], [12, 23], [22, 21]].map(([x, y]) => `<path fill="#ffe39a" d="M${x} ${y}l1 2h-2z"/>`).join('')}`),
  carrot: svg(`<path fill="${G}" d="M19 12l-1-9 3 1 1 5 4-6 3 2-3 5 5 0 0 3-8 3z"/><path fill="#f0802f" d="M14 10l9 8-8 7L3 30l5-12z"/><path fill="#cf6720" d="M23 18l-8 7L3 30l11-11z"/>`),
  cabbage: svg(`<path fill="#5fa443" d="M3 17l5-10 8-4 9 4 4 10-4 9-9 4-9-3z"/><path fill="#9fd67a" d="M8 17l3-7 6-3 6 4 2 7-4 6-7 1z"/><path fill="#cdeaa8" d="M12 15l5-4 5 4-2 6-5 1z"/><path fill="#4d8a36" d="M25 26l4-9-4-1-4 8-7 1-2 2 4 3z"/>`),
  wheat: svg('<path fill="#b5803a" d="M15 30l1-18h1l0 18z"/>' + [0, 1, 2, 3].map((i) => `<path fill="#e5bd55" d="M16 ${20 - i * 4}l-7-3 0-4 6 3z"/><path fill="#cfa23c" d="M17 ${20 - i * 4}l7-3 0-4-6 3z"/>`).join('') + '<path fill="#f0cb62" d="M14 6l2-5 3 5-2 4z"/>'),
  pumpkin: svg(`<path fill="#4f8f3c" d="M14 8l1-6 4 1-1 5z"/><path fill="#ef8a2c" d="M3 17l4-8 9-2 9 2 4 8-3 9-6 3h-8l-6-3z"/><path fill="#d4741f" d="M12 8l4-1 4 1 2 9-3 12h-6l-3-12z"/><path fill="#b9611a" d="M25 9l4 8-3 9-5 3 3-12z"/>`),
  corn: svg(`<path fill="#f6cf45" d="M12 6l5-5 5 5 1 12-6 11-6-11z"/><path fill="#dcb02f" d="M17 1l5 5 1 12-6 11z"/><path fill="none" stroke="#c99a25" d="M12 9h10M11 13h12M11 17h12M17 2v20"/><path fill="#7dbb4e" d="M4 12l9 8 4 11-9-5z"/><path fill="${G}" d="M29 11l-8 9-4 11 9-6z"/>`),
};
const pelt = (k: Species) => { const [a, b] = BEASTS[k].hide, d = dark(a, 0.8); return svg(`<path fill="${dark(a, 0.58)}" d="M12 3h8l1 5 8-3 1 6-6 4v4l6 4-3 6-7-2-2 4h-4l-2-4-7 2-3-6 6-4v-4L2 11l1-6 8 3z"/><path fill="${a}" d="M13 3h6l1 6 8-3 1 4-6 4v6l6 4-2 4-7-2-2 3h-4l-2-3-7 2-2-4 6-4v-6l-6-4 1-4 8 3z"/><path fill="${d}" d="M20 9l8-3 1 4-6 4v6l6 4-2 4-7-2-2 3h-2V14z"/><path fill="${b}" d="M12 12l4-1 1 4-4 1zM17 19l4-1 1 3-4 2zM11 20l3-1 0 4-3 0z"/>`); };
/** a leather vest in the animal's colours; what flies has its wings on it */
export const armorIcon = (k: Species) => {
  const [a, b] = BEASTS[k].hide, d = dark(a, 0.8), fly = k === 'pigeon' || k === 'chicken', horn = k === 'cow', ears = k === 'bear' || k === 'wolf' || k === 'fox' || k === 'rabbit';
  return svg((fly ? `<path fill="${b}" d="M8 10L0 6l1 9 3 1 1 4 5-2zM24 10l8-4-1 9-3 1-1 4-5-2z"/>` : '') + (horn ? '<path fill="#e9dcc0" d="M6 7L3 1l1 7zM26 7l3-6-1 7z"/>' : '') + (ears ? `<path fill="${dark(b, 0.9)}" d="M5 8l1-6 5 4zM27 8l-1-6-5 4z"/>` : '') + `<path fill="${dark(a, 0.6)}" d="M5 6l7-3 4 4 4-4 7 3 1 8-3 1v14l-9 2-9-2V15l-3-1z"/><path fill="${a}" d="M6 7l6-3 4 5v20l-8-2V14l-3-1z"/><path fill="${d}" d="M26 7l-6-3-4 5v20l8-2V14l3-1z"/><path fill="${b}" d="M11 12l5 2 5-2v7l-5 3-5-3z"/><path fill="#5c3a24" d="M8 22l8 2 8-2v3l-8 2-8-2z"/><path fill="#f4c542" d="M14 23h4v4h-4z"/>`);
};
export const goodIcon = (o: Good) => { const c = GOODS[o].color, from = hideFrom(o); if (from) return pelt(from); return PIC[o] ?? (o === 'leaf' || o === 'deep' || o === 'lime' || o === 'amber' ? leafy(c) : svg(`<path fill="${c}" d="M9 6l9-2 8 8-9 5z"/><path fill="${dark(c, 0.86)}" d="M9 6l8 11-6 11-7-12z"/><path fill="${dark(c, 0.72)}" d="M26 12l2 9-8 7-3-11z"/><path fill="${dark(c, 0.6)}" d="M17 17l3 11-9 0z"/>`)); };
export const toolIcon = (k: Kind, tier: number) => {
  const [a, w] = METAL[tier - 1], d = dark(a, 0.8);
  if (k === 'pick') return svg(`<path fill="${w}" d="M7 28l-3-3 15-15 3 3z"/><path fill="${a}" d="M9 4l12 2 5 5 2 12-4-7-9-8z"/><path fill="${d}" d="M9 4l6 4 2 2 5-4z"/>`);
  if (k === 'axe') return svg(`<path fill="${w}" d="M7 29l-3-3L19 7l3 3z"/><path fill="${a}" d="M14 9l5-6 9 7c1 5-1 9-5 11l-3-6z"/><path fill="${d}" d="M25 7l3 3c1 5-1 9-5 11l-1-2c3-3 4-7 3-12z"/>`);
  if (k === 'hoe') return svg(`<path fill="${w}" d="M6 30l-3-3L21 7l3 3z"/><path fill="${d}" d="M17 3l6-1 5 6-2 4-4-3z"/><path fill="${a}" d="M17 3l5 5-9 8-7-6z"/>`);
  if (k === 'sword') return svg(`<path fill="${w}" d="M6 29l-3-3 6-6 3 3z"/><path fill="${a}" d="M11 17L24 4l6-2-2 6-13 13z"/><path fill="${d}" d="M15 21L28 8l2-6-17 17z"/><path fill="${dark(a, 0.62)}" d="M6 17l3-2 8 8-2 3z"/>`);
  return svg(`<path fill="${w}" d="M19 16l-3-3L26 3l3 3z"/><path fill="${w}" d="M23 2l2-1 6 6-1 2z"/><path fill="${a}" d="M11 11l10 10-6 7-12 2 1-13z"/><path fill="${d}" d="M21 21l-6 7-12 2L16 16z"/>`);
};
export const coin = svg('<path fill="#ffd75a" d="M10 3h12l7 7v12l-7 7H10l-7-7V10z"/><path fill="#e0a92c" d="M12 8h8l4 4v8l-4 4h-8l-4-4v-8z"/><path fill="#ffe48c" d="M14 11h4l3 3v4l-3 3h-4l-3-3v-4z"/>');
export const heart = svg('<path fill="#e5483d" d="M3 9l5-5 5 1 3 4 3-4 5-1 5 5 0 7-13 13L3 16z"/><path fill="#b9322b" d="M29 9v7L16 29l0-10z"/><path fill="#ff8d7e" d="M6 10l3-3 3 1-5 6z"/>');
export const shield = svg('<path fill="#8fa3b8" d="M16 2l12 4-1 12-5 7-6 5-6-5-5-7L4 6z"/><path fill="#c9d6e2" d="M16 2v28l-6-5-5-7L4 6z"/><path fill="#5f7389" d="M16 14l11 4-5 7-6 5z"/>');
export const talk = svg('<path fill="#fff" d="M5 5l11-2 11 2 2 10-3 7-9 1-6 6-1-6-5-2-2-8z"/><path fill="#16181d" d="M9 11h3v4H9zM15 11h3v4h-3zM21 11h3v4h-3z"/>');
export const sack = svg('<path fill="#8a5a33" d="M11 9V5h10v4h-3V7h-4v2z"/><path fill="#b98a57" d="M6 11l4-3h12l4 3 1 17H5z"/><path fill="#9c7346" d="M6 11h20l.4 7-10.4 3-10.4-3z"/><path fill="#f4c542" d="M14 18h4v5h-4z"/>');
export const itemIcon = (b: Bag, i: Item) => (isKind(i) ? toolIcon(i, b[i]) : goodIcon(i));

/** bigger pictures for the guide */
export const scene = {
  cow: svg('<path fill="#2f2b2a" d="M1 11l7 1-1 4-4 0zM31 11l-7 1 1 4 4 0z"/><path fill="#e9dcc0" d="M8 9L5 2l6 5zM24 9l3-7-6 5z"/><path fill="#f6f0e6" d="M8 8l8-3 8 3 1 9-4 6H11l-4-6z"/><path fill="#33302f" d="M17 5l7 3 1 9-3 3-5-5z"/><path fill="#f0aea4" d="M9 20l7-2 7 2 1 6-4 4h-8l-4-4z"/><path fill="#7a4a48" d="M12 23h2v3h-2zM18 23h2v3h-2z"/><path fill="#16181d" d="M10 13h3v3h-3zM19 13h3v3h-3z"/><path fill="#fff" d="M21 13h1v1h-1zM12 13h1v1h-1z"/>'),
  tree: svg('<path fill="#8a5f3b" d="M14 19h4l1 12h-6z"/><path fill="#6fb04a" d="M4 15l3-8 8-5 9 3 5 8-4 8-10 2-8-3z"/><path fill="#5d9a3c" d="M24 5l5 8-4 8-10 2 6-9z"/><path fill="#86c55f" d="M7 7l8-5 2 8-9 4z"/><path fill="#d8392f" d="M10 15l2-1 1 2-2 2zM20 11l2-1 1 2-2 2zM17 18l2-1 1 2-2 2z"/>'),
  mine: svg('<path fill="#8f877e" d="M1 30L9 9l7-7 8 6 7 22z"/><path fill="#a79e93" d="M1 30L9 9l7-7-2 12-5 16z"/><path fill="#f3f6f8" d="M11 7l5-5 6 4-3 3-3-2-2 3z"/><path fill="#6b472b" d="M8 30V17l8-3 8 3v13z"/><path fill="#2b2230" d="M11 30V19l5-2 5 2v11z"/><path fill="#ffcf3a" d="M13 27l2-2 2 2-1 3h-2z"/>'),
  farm: svg('<path fill="#7a5336" d="M1 24l15-7 15 7-15 7z"/><path fill="#9a6e49" d="M5 24l15-5 3 1-14 6zM12 27l14-5 3 2-13 6z"/><path fill="#f0802f" d="M8 22l3-1 0 4zM20 23l3-1 0 4z"/><path fill="#4f9a3f" d="M9 21L5 12l4 5 1-8 2 8 4-4-4 8zM21 22l-4-9 4 5 1-8 2 8 4-4-4 8z"/>'),
  shop: svg('<path fill="#b5654a" d="M4 13h24v17H4z"/><path fill="#9fdcf2" d="M14 18h11v8H14z"/><path fill="#3f6b34" d="M7 18h5v12H7z"/><path fill="#c8342a" d="M2 6h6l-1 8H1zM14 6h5v8h-5zM25 6h5l1 8h-6z"/><path fill="#fff8ec" d="M8 6h6v8H7zM19 6h6v8h-6z"/>'),
  done: svg('<path fill="#ffcf3a" d="M16 1l4 10 11 1-8 7 2 11-9-6-9 6 2-11-8-7 11-1z"/><path fill="#e0a92c" d="M16 1l4 10 11 1-8 7 2 11-9-6z"/>'),
};
