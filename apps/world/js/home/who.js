// 집 프로필·놀러 가기(화면 없음). 아이디는 EP 아이디 하나(집 아이디를 따로 만들지 않는다): diary_usernames/{아이디} { uid } → world_homes/{uid} { data, vis, name, look, bio, ts }
// 누가 볼 수 있는지는 firebase/firestore.rules 가 막는다. 여기서는 까닭을 알려 주기만 한다.

export const VIS = [['all', '모두', '아이디를 아는 사람은 누구나 놀러 올 수 있어요'], ['friends', '친구만', 'Connect 나 Chill 에서 친구인 사람만 올 수 있어요'], ['only', '나만', '아무도 못 들어와요']];
export const BIO = 100;
export const cleanId = (v) => String(v ?? '').trim().replace(/^@+/, '').toLowerCase();
export const okId = (id) => /^[a-z0-9_.]{3,24}$/.test(id) && !/^__.*__$/.test(id); // EP 아이디 모양(apps/auth/lib/profile.js)
export const canHome = (store, me) => (store.local ? !/[?&]guest\b/.test(location.search) : !!me.email && !/^guest_/.test(me.uid)); // 구글로 로그인한 회원만
export const GUEST = '집은 구글로 로그인한 사람만 갈 수 있어요';
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n);

// 남이 적은 값은 여기서 한 번 거른다(화면에는 textContent 로만 넣는다)
export function profileOf(row) {
  const r = row || {};
  return { id: okId(r.id) ? r.id : '', name: line(r.name, 40), bio: line(r.bio, BIO), look: /^[0-9]{1,48}$/.test(r.look) ? r.look : '', vis: VIS.some((v) => v[0] === r.vis) ? r.vis : '' };
}
const denied = (e) => /permission/i.test(String(e?.code || e?.message || e));
const slow = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000))]);

// 아이디로 집 찾기 → { uid, row } 또는 { err }
export async function findHome(store, me, raw) {
  const id = cleanId(raw);
  if (!okId(id)) return { err: '아이디를 다시 확인해 주세요' };
  try {
    const who = await slow(store.read('diary_usernames', id)); if (!who) return { err: `@${id} 라는 아이디가 없어요` };
    const uid = String(who.uid); if (uid === me.uid) return { uid, mine: true };
    if (store.safety?.has(uid)) return { err: '차단한 사람의 집이에요' };
    let row = null; try { row = await slow(store.read('world_homes', uid)); } catch (e) { if (!denied(e)) throw e; }
    if (!row || (store.local && row.vis !== 'all')) return { err: '지금은 들어갈 수 없는 집이에요' }; // 나만 · 친구만 · 나를 차단함(어느 쪽인지는 알리지 않는다)
    const u = await slow(store.read('diary_users', uid)).catch(() => null); // 옛 아이디로 찾아와도 지금 아이디를 보여 준다
    return { uid, row: { ...row, id: okId(u?.username) ? u.username : id } };
  } catch (e) { console.warn('world home: find', e?.code || e); return { err: '집을 찾지 못했어요. 잠시 뒤 다시 해 주세요.' }; }
}

// 소개·공개 범위 저장 → { row } 또는 { err }. row = 지금 내 집 문서(없으면 null)
export async function saveProfile(store, me, row, { bio, vis, look }) {
  if (!VIS.some((v) => v[0] === vis)) return { err: '누가 놀러 올 수 있는지 골라 주세요' };
  const d = { uid: me.uid, vis, bio: line(bio, BIO), name: line(me.name, 40), look: look || '', ...(row ? {} : { data: '', ts: Date.now() }) };
  try {
    await slow(store.patch('world_homes', me.uid, d));
    return { row: { ...row, ...d } };
  } catch (e) { console.warn('world home: profile', e?.code || e); return { err: '저장하지 못했어요. 잠시 뒤 다시 해 주세요.' }; }
}
