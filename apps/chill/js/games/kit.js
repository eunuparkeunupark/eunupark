// 말로 노는 게임(내 게 뭘까?·스피드 퀴즈·폭탄 돌리기·빙고·윷놀이) 규칙·화면의 공통 부분.
import { L } from '../i18n.js';
import { fresh } from '../drawui.js';
export const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
export const isBot = (u) => String(u).startsWith('bot:');
export const live = (S) => S.order.filter((u) => !S.gone.includes(u));
export const humans = (S) => live(S).filter((u) => !isBot(u));
export const newId = () => Math.random().toString(36).slice(2, 8);
export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[\s\-'’.]+/g, '').toLowerCase();
export function go(S, ph, ctx, ms) { S.ph = ph; S.t0 = ctx.now(); S.until = S.t0 + ms; }
export const any = (a, ctx) => a[Math.floor(ctx.rnd() * a.length)];
export function mix(a, ctx) { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(ctx.rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
// 틀린 답·한 말: 칸 아래 4초 말풍선
export const BUBBLE = 4000;
export const say = (S, uid, t, ctx) => { S.chat = [...S.chat, { u: uid, t, k: (S.seq = (S.seq || 0) + 1), at: ctx.now() }].slice(-12); };
export const hush = (S, ctx) => { const n = S.chat.length; S.chat = S.chat.filter((c) => ctx.now() - c.at < BUBBLE + 1000); return S.chat.length !== n; };
export const chatPub = (S) => S.chat.map((c) => ({ u: c.u, t: c.t, k: `${S.id}:${c.k}` }));
export const bubble = (s, u) => { const c = [...(s.chat || [])].reverse().find((x) => x.u === u && fresh(x.k, BUBBLE)); return c ? `<span class="dr-say">${esc(c.t)}</span>` : ''; };
const SEND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>';
export const form = (a, hint, max = 30) => `<form class="dr-form" data-a="${a}"><input class="dr-in" name="pt-${a}" maxlength="${max}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" autofocus placeholder="${hint}"><button class="dr-go" aria-label="${L('보내기', 'Send')}">${SEND}</button></form>`;
export const secs = (s) => `<b class="dr-sec"><span data-until="${s.until}"></span></b>`;
// 순위표: rows = [uid, 오른쪽 글자, 이겼나]
export const rank = (rows, nm) => `<div class="dr-card dr-rank cs-rank">${rows.map(([u, v, w], i) => `<div${w ? ' class="win"' : ''}><span>${i + 1}</span><b>${nm(u)}</b><i>${esc(v)}</i></div>`).join('')}</div>`;
export const panel = (body, cls = '') => `<div class="g-panel pt-panel ${cls}">${body}</div>`;
export const bar = (l, r = '') => `<div class="dr-top"><div class="dr-w"><span class="dr-n">${l}</span></div>${r}</div>`;
