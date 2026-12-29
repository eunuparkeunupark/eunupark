// 더빙 게임(1~8명): 만화 장면(js/dubscenes.js)이나 한 사람이 올린 영상을 고르면 한 번 같이 보고, 대사(부분)마다 돌아가며 목소리를 녹음한다.
// 녹음하는 동안 다른 사람에게는 안 들리고(js/dubui.js), 다 끝나면 목소리를 합쳐 처음부터 끝까지 같이 본다. 이기는 사람은 없다.
// 목소리·영상은 상태에 싣지 않는다: DataChannel 조각(js/clips.js)으로 모두에게 보내고 'sent'. 서버에 남기지 않는다.
// 단계: pick → (내 영상이면 load) → show(같이 보기, 건너뛰기 됨) → 부분마다 ready → rec → mix(늦은 목소리 기다림) → reveal → 끝
import { L, B } from '../i18n.js';
import { sceneOf } from '../dubscenes.js';
import { go, humans, isBot, newId } from './kit.js';
export const READY = 4200, PAD = 350, MAXLEN = 40, GAP = 900; // rec = 부분 길이 + PAD, reveal 끝에 GAP
export function partsOf(s) {
  const c = s.scene ? sceneOf(s.scene) : null; if (c) return c.lines;
  return Array.from({ length: s.np || 0 }, (_, i) => ({ s: (s.len / s.np) * i, d: s.len / s.np, w: 0, t: '' }));
}
export const lenOf = (s) => (s.scene ? sceneOf(s.scene)?.dur || 0 : s.len || 0);
function begin(S, ctx) { // 부분 나누기: 사람만, 순서대로 돌아가며
  const who = humans(S), n = partsOf(S).length; S.by = Array.from({ length: n }, (_, i) => who[i % who.length]); S.got = new Array(n).fill(0);
  go(S, 'show', ctx, lenOf(S) * 1000 + 700);
}
const part = (S, i, ctx) => { const P = partsOf(S); if (i >= P.length) { go(S, 'mix', ctx, 9000); return; } S.i = i; go(S, 'ready', ctx, READY + (i ? 0 : 1000)); };
const num = (v, a, b, d) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d);

export default {
  key: 'dub', title: L('더빙 게임', 'Dubbing'), min: 1, max: 8, rules: '',
  init(S, players, ctx) {
    Object.assign(S, { id: newId(), order: players, gone: [], ph: 'pick', scene: null, ad: false, len: 0, np: 0, st: 0, ar: 16 / 9, vu: null, name: '', ok: [], by: [], got: [], i: -1, t0: 0, until: 0, dj: players.includes(ctx.by) ? ctx.by : humans({ order: players, gone: [] })[0] });
  },
  input(S, uid, m, ctx) {
    if (S.over || !humans(S).includes(uid)) return;
    if (S.ph === 'pick') {
      if (m.a === 'scene' && sceneOf(m.v)) { S.scene = m.v; S.ad = !!m.ad; begin(S, ctx); }
      else if (m.a === 'mine') { // 내 영상: 길이 d·시작 st·가로세로 비 ar
        S.len = num(m.d, 4, MAXLEN, 0); if (!S.len) return; S.st = num(m.st, 0, 36000, 0); S.ar = num(m.ar, 0.5, 2.4, 16 / 9); S.name = String(m.v || '').slice(0, 40);
        S.np = Math.max(1, Math.min(Math.floor(S.len / 2), Math.max(humans(S).length, Math.round(S.len / 4.5)))); S.vu = uid; S.ad = true; S.ok = []; go(S, 'load', ctx, 60000);
      }
      return;
    }
    if (S.ph === 'load') { if (m.a === 'ready' && !S.ok.includes(uid)) S.ok.push(uid); else if (m.a === 'novid' && uid === S.vu) S.ph = 'pick'; if (humans(S).every((u) => S.ok.includes(u)) && S.ph === 'load') begin(S, ctx); return; }
    if (S.ph === 'show') { if (m.a === 'skip') part(S, 0, ctx); return; }
    if ((m.a === 'sent' || m.a === 'fail') && Number.isInteger(m.i) && S.by[m.i] === uid && m.i <= S.i && !S.got[m.i]) {
      S.got[m.i] = m.a === 'sent' ? 1 : 2; if (S.ph === 'mix' && S.got.every(Boolean)) S.until = Math.min(S.until, ctx.now() + 700);
    }
  },
  tick(S, ctx) {
    if (S.over || S.ph === 'pick' || ctx.now() < S.until) return false;
    if (S.ph === 'load') { if (S.ok.includes(S.vu) && S.ok.length > 1) begin(S, ctx); else if (humans(S).length === 1) begin(S, ctx); else S.ph = 'pick'; } // 못 받은 사람은 소리만
    else if (S.ph === 'show') part(S, 0, ctx);
    else if (S.ph === 'ready') go(S, 'rec', ctx, partsOf(S)[S.i].d * 1000 + PAD);
    else if (S.ph === 'rec') part(S, S.i + 1, ctx);
    else if (S.ph === 'mix') go(S, 'reveal', ctx, 600 + lenOf(S) * 1000 + GAP);
    else if (S.ph === 'reveal') { S.ph = 'end'; S.over = { text: B('더빙 완성!', 'Dub complete!') }; }
    return true;
  },
  leave(S, uid, ctx) {
    if (!S.gone.includes(uid)) S.gone.push(uid); const who = humans(S); if (!who.length) { S.ph = 'end'; S.over = { text: B('모두 나갔어요', 'Everyone left') }; return; }
    if (S.dj === uid) S.dj = who[0];
    if (S.ph === 'load' && uid === S.vu) { S.ph = 'pick'; return; }
    const from = ['ready', 'rec', 'mix', 'reveal', 'end'].includes(S.ph) ? S.i : -1;
    S.by.forEach((u, i) => { if (u !== uid) return; if (i > from) S.by[i] = who[i % who.length]; else if (!S.got[i]) S.got[i] = 2; }); // 남은 부분은 남은 사람에게
    if ((S.ph === 'ready') && S.by[S.i] === uid) part(S, S.i + 1, ctx);
  },
  pub(S, ctx) {
    return { id: S.id, order: S.order, ph: S.ph, scene: S.scene, ad: S.ad, len: S.len, np: S.np, st: S.st, ar: S.ar, vu: S.vu, ok: S.ok, by: S.by, got: S.got, i: S.i, dj: S.dj, cur: S.ph === 'ready' || S.ph === 'rec' ? S.by[S.i] : null, left: S.ph === 'pick' ? 0 : S.until - ctx.now() };
  },
  status(s, me, nm) {
    if (s.ph === 'pick') return L('더빙할 장면을 골라 주세요', 'Pick a scene to dub'); if (s.ph === 'load') return L('영상 받는 중', 'Receiving the video'); if (s.ph === 'show') return L('먼저 한번 보기', 'Watch it first'); if (s.ph === 'mix') return L('목소리 합치는 중', 'Mixing the voices'); if (s.ph === 'reveal') return L('완성본', 'The final cut');
    return s.cur ? L(`${s.cur === me ? L('내', 'you') : nm(s.cur)} 차례 · ${s.i + 1}/${partsOf(s).length}`, `Turn: ${s.cur === me ? L('내', 'you') : nm(s.cur)} · ${s.i + 1}/${partsOf(s).length}`) : '';
  },
  badge(s, u) { if (isBot(u) || !s.by.length) return ''; const n = s.by.filter((x) => x === u).length; return n ? `${s.by.filter((x, i) => x === u && s.got[i]).length}/${n}` : ''; },
  view() { return '<div class="g-panel db-panel"><div class="db-slot"></div></div>'; },
};
