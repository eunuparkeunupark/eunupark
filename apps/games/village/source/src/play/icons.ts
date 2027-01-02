// Little cut-stone pictures of everything you can own, in the same flat facets as the 3D.
import { METAL } from '../low/tools';
import { GOODS, isKind, type Bag, type Good, type Item, type Kind } from './bag';

const svg = (b: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${b}</svg>`;
const dark = (c: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const log = svg('<path fill="#8a5a33" d="M3 20L19 6l8 9-16 13z"/><path fill="#a9713f" d="M3 20L19 6l4 4L7 24z"/><path fill="#e6bf8a" d="M3 20l4-2 5 5-1 5-5-1z"/><path fill="#c9975f" d="M5 21l3-1 2 3-1 2-3-1z"/>');
const sod = svg('<path fill="#8b5d3b" d="M3 13l12 6v10L4 23z"/><path fill="#74492c" d="M29 12l-14 7v10l13-7z"/><path fill="#7cb850" d="M3 11L17 4l12 6-14 8z"/><path fill="#93cb64" d="M3 11L17 4l2 7-4 7z"/><path fill="#5f9a40" d="M3 11l12 7v4l-3-3-2 1-3-4-3 1z"/><path fill="#4f8637" d="M29 10l-14 8v4l4-3 2 1 3-4 4 1z"/>');
const clod = svg('<path fill="#9d6d45" d="M5 14l8-8 9 3 6 9-5 8-13 1-7-6z"/><path fill="#b07f55" d="M5 14l8-8 9 3-6 7z"/><path fill="#7b5235" d="M16 16l12 2-5 8-13 1z"/><path fill="#8b5d3b" d="M5 14l11 2-6 11-7-6z"/>');
export const goodIcon = (o: Good) => { const c = GOODS[o].color; return o === 'wood' ? log : o === 'grass' ? sod : o === 'dirt' ? clod : svg(`<path fill="${c}" d="M9 6l9-2 8 8-9 5z"/><path fill="${dark(c, 0.86)}" d="M9 6l8 11-6 11-7-12z"/><path fill="${dark(c, 0.72)}" d="M26 12l2 9-8 7-3-11z"/><path fill="${dark(c, 0.6)}" d="M17 17l3 11-9 0z"/>`); };
export const toolIcon = (k: Kind, tier: number) => {
  const [a, w] = METAL[tier - 1], d = dark(a, 0.8);
  if (k === 'pick') return svg(`<path fill="${w}" d="M7 28l-3-3 15-15 3 3z"/><path fill="${a}" d="M9 4l12 2 5 5 2 12-4-7-9-8z"/><path fill="${d}" d="M9 4l6 4 2 2 5-4z"/>`);
  if (k === 'axe') return svg(`<path fill="${w}" d="M7 29l-3-3L19 7l3 3z"/><path fill="${a}" d="M14 9l5-6 9 7c1 5-1 9-5 11l-3-6z"/><path fill="${d}" d="M25 7l3 3c1 5-1 9-5 11l-1-2c3-3 4-7 3-12z"/>`);
  return svg(`<path fill="${w}" d="M19 16l-3-3L26 3l3 3z"/><path fill="${w}" d="M23 2l2-1 6 6-1 2z"/><path fill="${a}" d="M11 11l10 10-6 7-12 2 1-13z"/><path fill="${d}" d="M21 21l-6 7-12 2L16 16z"/>`);
};
export const coin = svg('<path fill="#ffd75a" d="M10 3h12l7 7v12l-7 7H10l-7-7V10z"/><path fill="#e0a92c" d="M12 8h8l4 4v8l-4 4h-8l-4-4v-8z"/><path fill="#ffe48c" d="M14 11h4l3 3v4l-3 3h-4l-3-3v-4z"/>');
export const sack = svg('<path fill="#8a5a33" d="M11 9V5h10v4h-3V7h-4v2z"/><path fill="#b98a57" d="M6 11l4-3h12l4 3 1 17H5z"/><path fill="#9c7346" d="M6 11h20l.4 7-10.4 3-10.4-3z"/><path fill="#f4c542" d="M14 18h4v5h-4z"/>');
export const itemIcon = (b: Bag, i: Item) => (isKind(i) ? toolIcon(i, b[i]) : goodIcon(i));
