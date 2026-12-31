// YouTube 검색(서버 api/yt.js 가 대신 물어본다. 키는 브라우저에 오지 않음) → [{ v 영상, x 제목, c 채널, d 길이 '3:12', n '조회수 12만회' }]
import { L, KO } from './i18n.js';
const VID = /^[\w-]{11}$/, str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const clock = (s) => { s = Math.floor(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = (n) => String(n).padStart(2, '0'); return s ? `${h ? `${h}:${p(m)}` : m}:${p(s % 60)}` : ''; };
const views = (n) => (Number.isFinite(+n) && n !== null ? L(`조회수 ${new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 1 }).format(+n)}회`, `${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(+n)} views`) : '');
const WHY = {
  off: L('유튜브 검색이 아직 연결되지 않았어요', "YouTube search isn't connected yet"), full: L('오늘은 검색을 모두 썼어요. 주소를 붙여넣으면 볼 수 있어요', "Today's searches are used up. You can still paste a link"),
  mine: L('검색을 너무 많이 했어요. 조금 뒤에 다시 해 주세요', 'Too many searches. Try again in a while'), login: L('로그인을 확인하지 못했어요', "Couldn't check your sign-in"),
};
export async function ytSearch(q, token = '') {
  let r, j; try { r = await fetch(`/api/yt?${new URLSearchParams({ q, l: KO ? 'ko' : 'en' })}`, { headers: token ? { 'X-Id-Token': token } : {} }); j = await r.json(); } catch { throw new Error(L('지금은 검색할 수 없어요', "Search isn't available right now")); }
  if (!r.ok || !Array.isArray(j.items)) throw new Error(WHY[j.error] || L('지금은 검색할 수 없어요', "Search isn't available right now"));
  return j.items.filter((x) => x && VID.test(x.v)).slice(0, 30).map((x) => ({ v: x.v, x: str(x.x, 100), c: str(x.c, 60), d: x.live ? L('실시간', 'LIVE') : clock(x.d), n: x.live ? '' : views(x.n) }));
}
