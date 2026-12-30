// 집 아이디·프로필·놀러 가기(화면 없음). world_ids/{아이디} { uid, ts } → world_homes/{uid} { data, id, vis, name, look, bio, ts }
// 누가 볼 수 있는지는 firebase/firestore.rules 가 막는다. 여기서는 까닭을 알려 주기만 한다.

export const VIS = [['all', '모두', '아이디를 아는 사람은 누구나 놀러 올 수 있어요'], ['friends', '친구만', 'Connect 나 Chill 에서 친구인 사람만 올 수 있어요'], ['only', '나만', '아무도 못 들어와요']];
export const BIO = 100;
export const cleanId = (v) => String(v ?? '').trim().replace(/^@+/, '').toLowerCase();
export const okId = (id) => /^[a-z0-9][a-z0-9_.]{2,19}$/.test(id);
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
    const who = await slow(store.read('world_ids', id)); if (!who) return { err: `@${id} 라는 아이디가 없어요` };
    const uid = String(who.uid); if (uid === me.uid) return { uid, mine: true };
    if (store.safety?.has(uid)) return { err: '차단한 사람의 집이에요' };
    let row = null; try { row = await slow(store.read('world_homes', uid)); } catch (e) { if (!denied(e)) throw e; }
    if (!row || row.id !== id || (store.local && row.vis !== 'all')) return { err: '지금은 들어갈 수 없는 집이에요' }; // 나만 · 친구만 · 나를 차단함(어느 쪽인지는 알리지 않는다)
    return { uid, row };
  } catch (e) { console.warn('world home: find', e?.code || e); return { err: '집을 찾지 못했어요. 잠시 뒤 다시 해 주세요.' }; }
}

// 아이디·소개·공개 범위 저장 → { row } 또는 { err }. row = 지금 내 집 문서(없으면 null)
export async function saveProfile(store, me, row, { id, bio, vis, look }) {
  id = cleanId(id);
  if (!okId(id)) return { err: '아이디는 영어 소문자·숫자로 3~20자예요 (. _ 도 돼요)' };
  if (!VIS.some((v) => v[0] === vis)) return { err: '누가 놀러 올 수 있는지 골라 주세요' };
  const old = row?.id || '', d = { uid: me.uid, id, vis, bio: line(bio, BIO), name: line(me.name, 40), look: look || '', ...(row ? {} : { data: '', ts: Date.now() }) };
  try {
    if (id !== old) {
      const has = await slow(store.read('world_ids', id)); if (has && has.uid !== me.uid) return { err: '다른 사람이 쓰고 있는 아이디예요' };
      await slow(store.claim(id, old, d));
    } else await slow(store.patch('world_homes', me.uid, d));
    return { row: { ...row, ...d } };
  } catch (e) { console.warn('world home: profile', e?.code || e); return { err: '저장하지 못했어요. 잠시 뒤 다시 해 주세요.' }; }
}
