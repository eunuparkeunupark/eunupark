// Ancestry: 가족 트리 화면. 관계 계산·배치는 family-graph.js(순수), 여기서는 그리기·편집.
//   디자인: 빨간 118px 동그라미(그림자) + 이름 24px + 관계 18px 회색, 검은 6px 선
//   (부부 가로선 → 가운데에서 내려와 자녀 가로 막대 → 각 자녀로).
import {
  ME, normFamily, toStored, addRelative, removeNode, pruneUnreachable, relationLabels, inverseKind,
  partnersOf, parentsOf, layout, ROW,
} from './family-graph.js';
import { compressFace } from './image.js';
import { h, avatarEl, toast, switchEl } from './ui.js';

const U = 118;          // 동그라미 지름(px) = 배치 단위 1
const PAD = 120;        // 가장자리 여백
const LABEL = 66;       // 동그라미 아래 이름·관계 높이
const SVGNS = 'http://www.w3.org/2000/svg';

const svg = (tag, attrs) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

/** 트리 하나를 그린다. opts: { family, owner(그 트리 주인 프로필), users{uid:user}, onNode(id), onAdd(id, btn), readOnly } */
function drawTree(f, { owner, users, labels, onNode, onAdd, readOnly }) {
  const L = layout(f);
  const px = (x) => (x - L.minX) * U + PAD;
  const py = (y) => (y - L.minY) * U + PAD;
  const width = (L.maxX - L.minX) * U + PAD * 2;
  const height = (L.maxY - L.minY) * U + PAD * 2 + LABEL;
  const lines = svg('svg', { class: 'tree-lines', width, height, viewBox: `0 0 ${width} ${height}` });
  const seg = (x1, y1, x2, y2) => lines.append(svg('line', { x1, y1, x2, y2 }));

  for (const [a, b] of L.couples) {
    const A = L.pos[a]; const B = L.pos[b];
    if (A && B && A.y === B.y) seg(px(A.x), py(A.y), px(B.x), py(B.y));
  }
  for (const fam of L.families) {
    const ps = fam.parents.filter((p) => L.pos[p]);
    const kids = fam.children.filter((c) => L.pos[c]);
    if (!ps.length || !kids.length) continue;
    const pY = py(Math.max(...ps.map((p) => L.pos[p].y)));
    const cY = py(Math.min(...kids.map((c) => L.pos[c].y)));
    const sameRow = ps.length === 2 && L.pos[ps[0]].y === L.pos[ps[1]].y;
    const dropX = sameRow ? (px(L.pos[ps[0]].x) + px(L.pos[ps[1]].x)) / 2 : px(L.pos[ps[0]].x);
    // 부부면 부부 선 가운데에서, 한 부모면 이름 아래에서 내려온다
    const startY = sameRow ? pY : pY + U / 2 + LABEL;
    const busY = Math.max(startY + 12, cY - U / 2 - Math.min(52, (ROW * U - U - LABEL) / 2));
    seg(dropX, startY, dropX, busY);
    const xs = kids.map((c) => px(L.pos[c].x));
    const lo = Math.min(dropX, ...xs); const hi = Math.max(dropX, ...xs);
    if (hi - lo > 0.5) seg(lo, busY, hi, busY);
    for (const c of kids) seg(px(L.pos[c].x), busY, px(L.pos[c].x), py(L.pos[c].y) - U / 2);
  }

  const nodes = Object.entries(L.pos).map(([id, p]) => {
    const n = f.nodes[id];
    const linked = n.uid ? users[n.uid] : null;
    const person = id === ME ? owner : { name: n.name || linked?.name || '', avatar: n.avatar || linked?.avatar || null };
    const name = id === ME ? owner.name : (n.ph ? 'Unknown' : (n.name || linked?.name || 'No name'));
    const face = person.avatar ? avatarEl(person, U) : h('span', { class: 'fc-initial' }, (name || '?').trim().slice(0, 1).toUpperCase());
    const circle = h('button', {
      type: 'button', class: `fcircle${n.ph ? ' ph' : ''}${n.uid || id === ME ? ' linked' : ''}`,
      'aria-label': `${name}, ${labels[id]}`, onClick: () => onNode(id),
    }, n.ph ? null : face);
    const add = readOnly ? null : h('button', {
      type: 'button', class: 'fadd', 'aria-label': `Add a relative of ${name}`, title: 'Add relative',
      onClick: (e) => { e.stopPropagation(); onAdd(id, e.currentTarget); },
    }, '+');
    return h('div', { class: 'fnode', style: { left: `${px(p.x)}px`, top: `${py(p.y)}px` }, 'data-id': id },
      circle, add,
      h('div', { class: 'fname' }, name),
      h('div', { class: 'frel' }, id === ME ? (readOnly ? '' : 'Me') : labels[id]));
  });
  const tree = h('div', { class: 'tree', style: { width: `${width}px`, height: `${height}px` } }, lines, ...nodes);
  return { tree, width, height, meX: L.pos[ME] ? px(L.pos[ME].x) : width / 2, meY: L.pos[ME] ? py(L.pos[ME].y) : height / 2 };
}

/** 끌어서 이동 · 휠/핀치 확대가 되는 틀. */
function panZoom(wrap, inner, { width, height, meX, meY }) {
  let s = 1; let tx = 0; let ty = 0;
  const apply = () => { inner.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`; };
  const clampS = (v) => Math.min(1.6, Math.max(0.2, v));
  const fit = () => {
    const W = wrap.clientWidth || 800; const H = wrap.clientHeight || 600;
    s = clampS(Math.min(1, W / width, H / height));
    tx = (W - width * s) / 2; ty = (H - height * s) / 2;
    // 너무 크면 나를 가운데로
    if (width * s > W) tx = W / 2 - meX * s;
    if (height * s > H) ty = H / 2 - meY * s;
    apply();
  };
  const zoomAt = (k, cx, cy) => {
    const ns = clampS(s * k);
    tx = cx - (cx - tx) * (ns / s); ty = cy - (cy - ty) * (ns / s); s = ns; apply();
  };
  const pts = new Map();
  let last = null; let moved = 0;
  wrap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a, input, .fmenu')) return;
    wrap.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; last = null;
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) {
      tx += e.clientX - prev[0]; ty += e.clientY - prev[1]; moved += Math.abs(e.clientX - prev[0]) + Math.abs(e.clientY - prev[1]); apply();
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const r = wrap.getBoundingClientRect();
      if (last) zoomAt(d / last, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      last = d;
    }
  });
  const up = (e) => { pts.delete(e.pointerId); last = null; };
  wrap.addEventListener('pointerup', up);
  wrap.addEventListener('pointercancel', up);
  wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = wrap.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  return { fit, zoom: (k) => zoomAt(k, wrap.clientWidth / 2, wrap.clientHeight / 2), get moved() { return moved; } };
}

async function linkedUsers(f, data) {
  const users = {};
  await Promise.all(Object.values(f.nodes).filter((n) => n.uid).map(async (n) => {
    try { users[n.uid] = await data.getUserById(n.uid); } catch { /* 없는 계정 */ }
  }));
  return users;
}

/** 트리를 틀에 넣고(이동·확대 버튼 포함) 돌려준다. */
function mountTree(host, f, opts) {
  const wrap = h('div', { class: 'tree-wrap' });
  const { tree, ...size } = drawTree(f, opts);
  wrap.append(tree);
  const pz = panZoom(wrap, tree, size);
  const tools = h('div', { class: 'tree-tools' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom in', onClick: () => pz.zoom(1.25) }, '+'),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom out', onClick: () => pz.zoom(0.8) }, '−'),
    h('button', { type: 'button', class: 'icon-btn fit', 'aria-label': 'Fit to screen', onClick: () => pz.fit() }, 'Fit'));
  host.replaceChildren(wrap, tools);
  requestAnimationFrame(() => pz.fit());
  return pz;
}

/** 남의 프로필에서 보는 트리(읽기만). 관계 이름은 그 사람 기준. */
export async function familyReadOnly(host, { owner, data }) {
  host.replaceChildren(h('p', { class: 'muted center' }, 'Loading…'));
  let f;
  try { f = normFamily(await data.getFamily(owner.id)); } catch { host.replaceChildren(h('p', { class: 'empty' }, 'This family tree is private.')); return; }
  if (Object.keys(f.nodes).length < 2) { host.replaceChildren(h('p', { class: 'empty' }, 'No family added yet.')); return; }
  const users = await linkedUsers(f, data);
  const box = h('div', { class: 'tree-box ro' });
  host.replaceChildren(box);
  mountTree(box, f, {
    owner, users, labels: relationLabels(f), readOnly: true,
    onNode: (id) => { const u = f.nodes[id].uid && users[f.nodes[id].uid]; if (u && u.id !== owner.id) location.hash = `#/u/${u.username}`; },
    onAdd: () => {},
  });
}

/* ---------- 계정 연결 요청 ---------- */
/** 받은 요청 수락: 내 트리에 보낸 사람을 반대 관계로 넣고 accepted. */
export async function acceptFamReq(data, me, req) {
  const f = normFamily(await data.getFamily(me.id));
  const has = Object.values(f.nodes).some((n) => n.uid === req.from);
  let next = f;
  if (!has && req.kind) {
    try {
      next = addRelative(f, ME, req.kind, { name: req.fromUser?.name || '', uid: req.from }).family;
    } catch (e) { toast(e.message); }
  }
  if (next !== f) await data.saveFamily(toStored(next));
  await data.answerFamReq(req.id, 'accepted');
}

/** 내가 보낸 요청이 수락됐으면 그 사람 자리에 계정을 붙이고 요청을 지운다(로그인할 때·Ancestry 를 열 때). */
export async function syncFamReqs(data, me) {
  const { outgoing } = await data.listFamReqs();
  const done = outgoing.filter((r) => r.status !== 'pending');
  if (!done.length) return { outgoing, changed: false };
  let f = normFamily(await data.getFamily(me.id));
  let changed = false;
  for (const r of done) {
    if (r.status === 'accepted' && f.nodes[r.node] && !f.nodes[r.node].uid) { f.nodes[r.node].uid = r.to; changed = true; }
  }
  if (changed) { f = pruneUnreachable(f); await data.saveFamily(toStored(f)); }
  await Promise.all(done.map((r) => data.deleteFamReq(r.id).catch(() => {})));
  return { outgoing: outgoing.filter((r) => r.status === 'pending'), changed };
}

/* ---------- 내 트리(편집) ---------- */
const KIND_LABEL = { parent: 'Add parent', spouse: 'Add spouse', sibling: 'Add sibling', child: 'Add child' };

export async function viewFamily({ app, me, data, setMe, openModal, closeModal, errText }) {
  app.replaceChildren(h('div', { class: 'family' }, h('p', { class: 'muted center' }, 'Loading…')));
  let f; let pending = [];
  try {
    const r = await syncFamReqs(data, me).catch(() => ({ outgoing: [] }));
    pending = r.outgoing;
    f = normFamily(await data.getFamily(me.id));
  } catch (e) { app.replaceChildren(h('div', { class: 'error-box' }, errText(e))); return; }
  let users = await linkedUsers(f, data);

  const box = h('div', { class: 'tree-box' });
  const pub = switchEl('Public', me.familyPublic, async (on) => { me = await data.setPrefs({ familyPublic: on }); setMe(me); });
  pub.title = 'Show this family tree on your profile';
  const hint = h('p', { class: 'tree-hint muted' });
  app.replaceChildren(h('div', { class: 'family' },
    h('div', { class: 'family-top' }, pub, hint), box));

  const save = async (next) => {
    const pruned = pruneUnreachable(next);
    await data.saveFamily(toStored(pruned));
    f = pruned;
    users = await linkedUsers(f, data);
    paint();
  };

  const closeMenu = () => document.querySelectorAll('.fmenu').forEach((m) => m.remove());
  const openAdd = (id, btn) => {
    closeMenu();
    const partners = partnersOf(f, id);
    const items = [];
    if (parentsOf(f, id).filter((p) => !f.nodes[p].ph).length < 2) items.push(['parent', 'Add parent']);
    items.push(['spouse', 'Add spouse'], ['sibling', 'Add sibling']);
    if (partners.length > 1) {
      for (const p of partners) items.push([`child:${p}`, `Add child with ${f.nodes[p].name || (p === ME ? me.name : 'partner')}`]);
      items.push(['child:', 'Add child (no partner)']);
    } else items.push(['child', 'Add child']);
    const menu = h('div', { class: 'fmenu menu', role: 'menu' }, ...items.map(([k, label]) => h('button', {
      type: 'button', role: 'menuitem',
      onClick: (e) => {
        e.stopPropagation(); closeMenu();
        const [kind, co] = k.split(':');
        editNode(null, { from: id, kind, coParent: k.includes(':') ? (co || null) : undefined, title: label });
      },
    }, label)));
    const r = btn.getBoundingClientRect();
    menu.style.left = `${Math.min(window.innerWidth - 220, r.left)}px`;
    menu.style.top = `${r.bottom + 6}px`;
    document.body.append(menu);
    setTimeout(() => document.addEventListener('click', closeMenu, { once: true }));
  };

  /** 사람 편집 창. id = null 이면 새 사람(add = {from, kind, coParent}). */
  const editNode = (id, add) => {
    if (id === ME) { location.hash = `#/u/${me.username}`; return; }
    const n = id ? f.nodes[id] : { name: '', sex: '', born: '', avatar: null, uid: null };
    const linked = n.uid ? users[n.uid] : null;
    let avatar = n.avatar;
    const preview = h('div', { class: 'set-avatar' });
    const paintFace = () => preview.replaceChildren(avatarEl({ name: name.value || '?', avatar: avatar || linked?.avatar }, 72));
    const file = h('input', { type: 'file', class: 'sr', accept: 'image/*' });
    const name = h('input', { value: n.ph ? '' : n.name, maxlength: 40, placeholder: linked?.name || 'Name' });
    const sex = h('select', {},
      h('option', { value: '' }, 'Not set'), h('option', { value: 'f' }, 'Female'), h('option', { value: 'm' }, 'Male'));
    sex.value = n.sex;
    const born = h('input', { value: n.born, inputmode: 'numeric', maxlength: 4, placeholder: 'YYYY', pattern: '\\d{4}' });
    file.addEventListener('change', async () => {
      const fl = file.files[0];
      if (!fl) return;
      try { avatar = await compressFace(fl); paintFace(); } catch (e) { toast(e.message); }
    });
    name.addEventListener('input', paintFace);
    paintFace();
    const err = h('p', { class: 'form-error' });
    const submit = h('button', { class: 'btn', type: 'submit' }, 'Save');

    // 계정 연결
    const linkBox = h('div', { class: 'link-box' });
    const req = id && pending.find((r) => r.node === id);
    if (id && !n.ph) {
      if (linked) {
        linkBox.append(h('div', { class: 'link-row' }, avatarEl(linked, 32),
          h('span', {}, 'Linked to ', h('a', { href: `#/u/${linked.username}`, onClick: closeModal }, `@${linked.username}`)),
          h('button', { type: 'button', class: 'btn sm text', onClick: async () => {
            const next = structuredClone(f); next.nodes[id].uid = null;
            try { await save(next); closeModal(); } catch (e) { err.textContent = errText(e); }
          } }, 'Unlink')));
      } else if (req) {
        linkBox.append(h('p', { class: 'muted' }, `Request sent to @${req.toUser?.username || 'account'}. Waiting for them to accept.`),
          h('button', { type: 'button', class: 'btn sm text', onClick: async () => {
            await data.deleteFamReq(req.id).catch(() => {}); pending = pending.filter((r) => r !== req); closeModal();
          } }, 'Cancel request'));
      } else {
        const uname = h('input', { placeholder: 'username', maxlength: 40, autocomplete: 'off', 'aria-label': 'Username to link' });
        const send = h('button', { type: 'button', class: 'btn sm secondary', onClick: async () => {
          const q = uname.value.trim().replace(/^@/, '').toLowerCase();
          if (!q) return;
          send.disabled = true; err.textContent = '';
          try {
            const u = await data.getUserByUsername(q);
            if (!u) throw new Error('No account with that username');
            if (u.id === me.id) throw new Error('That is you');
            if (Object.values(f.nodes).some((x) => x.uid === u.id)) throw new Error('Already in your tree');
            const rel = relationLabels(f)[id];
            await data.sendFamReq(u.id, { rel, kind: inverseKind(f, id), node: id });
            pending.push({ id: `${me.id}_${u.id}`, node: id, to: u.id, toUser: u, status: 'pending' });
            linkBox.replaceChildren(h('p', { class: 'muted' }, `Request sent to @${u.username}.`));
          } catch (e) { err.textContent = errText(e); send.disabled = false; }
        } }, 'Send request');
        linkBox.append(h('div', { class: 'link-row' }, uname, send),
          h('small', { class: 'muted' }, 'They will be asked to confirm. Once they accept, their profile photo shows here.'));
      }
    }

    openModal(h('form', {
      class: 'settings fam-edit',
      onSubmit: async (e) => {
        e.preventDefault();
        if (born.value && !/^\d{4}$/.test(born.value)) { err.textContent = 'Birth year must be 4 digits'; return; }
        submit.disabled = true; err.textContent = '';
        const fields = { name: name.value.trim(), sex: sex.value, born: born.value, avatar: avatar || null };
        try {
          let next;
          if (id) {
            next = structuredClone(f);
            next.nodes[id] = { ...next.nodes[id], ...fields };
            delete next.nodes[id].ph;
          } else {
            next = addRelative(f, add.from, add.kind, fields, add.coParent !== undefined ? { coParent: add.coParent } : {}).family;
          }
          await save(next);
          closeModal();
        } catch (ex) { err.textContent = errText(ex); submit.disabled = false; }
      },
    },
    h('h2', {}, id ? (n.ph ? 'Add details' : 'Edit') : add.title),
    h('div', { class: 'set-row' }, preview, file,
      h('div', { class: 'set-actions' },
        h('button', { class: 'btn sm secondary', type: 'button', onClick: () => file.click() }, 'Photo'),
        avatar && h('button', { class: 'btn sm text', type: 'button', onClick: (e) => { avatar = null; paintFace(); e.currentTarget.remove(); } }, 'Remove'))),
    h('label', { class: 'field' }, h('span', {}, 'Name'), name),
    h('div', { class: 'field-row' },
      h('label', { class: 'field' }, h('span', {}, 'Sex'), sex),
      h('label', { class: 'field' }, h('span', {}, 'Born'), born)),
    id && !n.ph ? h('h3', {}, 'Account') : null,
    id && !n.ph ? linkBox : null,
    err,
    h('div', { class: 'row' },
      id ? h('button', { class: 'btn text danger', type: 'button', onClick: async () => {
        if (!confirm(`Remove ${n.name || 'this person'} from your family tree?`)) return;
        try { await save(removeNode(f, id)); closeModal(); } catch (ex) { err.textContent = errText(ex); }
      } }, 'Remove') : null,
      h('span', { class: 'grow' }),
      h('button', { class: 'btn secondary', type: 'button', onClick: closeModal }, 'Cancel'), submit)));
  };

  function paint() {
    const count = Object.keys(f.nodes).length;
    hint.textContent = count < 2 ? 'Press + next to yourself to add your family.' : `${count} people`;
    mountTree(box, f, {
      owner: me, users, labels: relationLabels(f), readOnly: false,
      onNode: (id) => editNode(id), onAdd: openAdd,
    });
  }
  paint();
  // 보낸 요청의 상대 이름(편집 창 안내용)
  for (const r of pending) data.getUserById(r.to).then((u) => { r.toUser = u; }).catch(() => {});
  return () => closeMenu();
}

export { KIND_LABEL };
