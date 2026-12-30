// EP 프로필(사진·이름·아이디) 화면. 로그인 화면(처음 정하기)과 eunupark.com/settings(고치기)가 같이 쓴다. 서버: lib/profile.js
//   mountProfileForm(box, { lang, setup, authOrigin, onSaved, onSignOut }) → { setLang }
// wae.css 를 불러온 페이지에서 쓴다. 남이 쓴 글자는 textContent·value 로만 넣는다.
import { AUTH_ORIGIN, saveProfile } from './client.js'

const T = {
  ko: {
    title: '프로필 만들기', edit: '프로필', sub: '모든 서비스에서 다른 사람에게 이렇게 보여요.', photo: '사진 바꾸기', remove: '지우기', name: '이름', id: '아이디',
    hint: '영문 소문자, 숫자, _ . 3~24자', ok: '쓸 수 있는 아이디예요.', checking: '확인 중…', go: '시작하기', save: '저장', saved: '저장했어요.', out: '다른 계정으로 로그인',
    id_required: '아이디를 정해 주세요.', id_bad: '영문 소문자, 숫자, _ . 로 3~24자를 써 주세요.', id_reserved: '쓸 수 없는 아이디예요.', id_taken: '이미 다른 사람이 쓰고 있어요.',
    id_too_soon: (d) => `${d}부터 다시 바꿀 수 있어요.`, name_required: '이름을 적어 주세요.', picture_bad: '이 사진은 쓸 수 없어요. 다른 사진을 골라 주세요.',
    fail: '저장하지 못했어요. 다시 시도해 주세요.', load: '불러오지 못했어요.', retry: '다시 시도',
  },
  en: {
    title: 'Set up your profile', edit: 'Profile', sub: 'This is how others see you in every service.', photo: 'Change photo', remove: 'Remove', name: 'Name', id: 'ID',
    hint: '3–24 characters: a–z, 0–9, _ and .', ok: 'This ID is available.', checking: 'Checking…', go: 'Get started', save: 'Save', saved: 'Saved.', out: 'Use another account',
    id_required: 'Choose an ID.', id_bad: 'Use 3–24 characters: a–z, 0–9, _ and .', id_reserved: 'This ID is not available.', id_taken: 'Someone else is using this ID.',
    id_too_soon: (d) => `You can change it again on ${d}.`, name_required: 'Enter your name.', picture_bad: 'This photo can’t be used. Try another one.',
    fail: 'Could not save. Please try again.', load: 'Could not load your profile.', retry: 'Try again',
  },
}
const CSS = `
.epf{display:grid;gap:16px;width:100%;font-size:var(--w-fs-sm);color:var(--w-text)}
.epf h2{margin:0;font-size:var(--w-fs-lg);font-weight:700}
.epf p{margin:0}.epf .epf-sub{color:var(--w-text-2);margin-top:4px}
.epf-pic{display:flex;align-items:center;gap:16px}
.epf-face{width:80px;height:80px;flex:none;border-radius:50%;overflow:hidden;display:grid;place-items:center;padding:0;border:0;background:var(--w-surface);box-shadow:var(--w-sh-1);color:var(--w-text);font:700 28px/1 var(--w-font);cursor:pointer}
.epf-face img{width:100%;height:100%;object-fit:cover;display:block}
.epf-acts{display:flex;flex-wrap:wrap;gap:8px}
.epf label{display:grid;gap:6px;font-weight:600}
.epf .w-input{width:100%;height:44px;font-size:16px;font-weight:400}
.epf .w-input:disabled{background:var(--w-surface-2);color:var(--w-text-2)}
.epf-id{position:relative;display:block}.epf-id i{position:absolute;left:12px;top:0;line-height:44px;font-style:normal;font-weight:400;font-size:16px;color:var(--w-text-3)}.epf-id .w-input{padding-left:31px}
.epf-note{min-height:18px;font-size:var(--w-fs-xs);font-weight:400;line-height:1.5;color:var(--w-text-3)}
.epf-note.bad{color:#c22525}.epf-note.good{color:var(--w-text)}
.epf-end{display:grid;gap:8px;justify-items:center}.epf-end .w-btn{width:100%}
.epf.edit .epf-end{display:flex;align-items:center;justify-content:space-between}.epf.edit .epf-end .w-btn{width:auto;order:2}
.epf[aria-busy=true]{opacity:.6;pointer-events:none}`

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }

// 가운데 정사각형 256px JPEG 로 줄인다(원본은 올리지 않는다)
async function shrink(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image(); img.src = url; await img.decode()
    const s = Math.min(img.naturalWidth, img.naturalHeight), c = el('canvas', { width: 256, height: 256 }), g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.imageSmoothingQuality = 'high'
    g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 256, 256)
    return c.toDataURL('image/jpeg', 0.86)
  } finally { URL.revokeObjectURL(url) }
}

export async function mountProfileForm(box, { lang = 'ko', setup = false, authOrigin = AUTH_ORIGIN, onSaved, onSignOut } = {}) {
  let L = T[lang] || T.ko
  if (!document.getElementById('epf-css')) document.head.append(el('style', { id: 'epf-css', textContent: CSS }))
  const api = async (q) => { const r = await fetch(`${authOrigin}/api/prefs?${q}`, { credentials: 'include', cache: 'no-store' }); if (!r.ok) throw new Error(`http_${r.status}`); return r.json() }

  let cur
  try { cur = (await api('profile=1')).profile } catch {
    const again = el('button', { type: 'button', className: 'w-btn', textContent: L.retry })
    box.replaceChildren(el('div', { className: 'epf' }, el('p', { textContent: L.load }), again))
    return new Promise((ok) => { again.onclick = () => ok(mountProfileForm(box, { lang, setup, authOrigin, onSaved, onSignOut })) })
  }

  let picture // undefined = 그대로, null = 지움, data URL = 새 사진
  let good = null, seq = 0, timer = 0, note = '' // good = 서버가 써도 된다고 한 아이디
  const face = el('button', { type: 'button', className: 'epf-face' }), file = el('input', { type: 'file', accept: 'image/*', hidden: true })
  const bPhoto = el('button', { type: 'button', className: 'w-btn w-sm' }), bRemove = el('button', { type: 'button', className: 'w-btn w-sm' })
  const name = el('input', { className: 'w-input', name: 'name', maxLength: 40, value: cur.name, autocomplete: 'name' })
  const id = el('input', { className: 'w-input', name: 'id', maxLength: 24, value: cur.id, autocomplete: 'off', spellcheck: false, disabled: !!cur.nextIdAt })
  id.setAttribute('autocapitalize', 'none')
  const h2 = el('h2'), sub = el('p', { className: 'epf-sub' }), tName = el('span'), tId = el('span'), idNote = el('span', { className: 'epf-note' }), msg = el('p', { className: 'epf-note' })
  idNote.setAttribute('role', 'status'); msg.setAttribute('role', 'alert')
  const bSave = el('button', { type: 'submit', className: `w-btn w-primary${setup ? ' w-lg' : ''}` }), bOut = el('button', { type: 'button', className: 'w-btn w-ghost w-sm' })
  const form = el('form', { className: `epf${setup ? '' : ' edit'}`, noValidate: true },
    el('div', {}, h2, sub),
    el('div', { className: 'epf-pic' }, face, file, el('div', { className: 'epf-acts' }, bPhoto, bRemove)),
    el('label', {}, tName, name),
    el('label', {}, tId, el('span', { className: 'epf-id' }, el('i', { textContent: '@' }), id), idNote),
    el('div', { className: 'epf-end' }, msg, bSave, ...(setup && onSignOut ? [bOut] : [])))

  const day = (t) => new Date(t).toLocaleDateString(L === T.en ? 'en-US' : 'ko-KR', { month: 'long', day: 'numeric' })
  const why = (code, at) => (code === 'id_too_soon' ? L.id_too_soon(day(at)) : typeof L[code] === 'string' ? L[code] : L.fail)
  const say = (node, text, kind = '') => { node.textContent = text; node.className = `epf-note ${kind}` }
  function paintId() {
    if (cur.nextIdAt) return say(idNote, L.id_too_soon(day(cur.nextIdAt)))
    if (note === 'ok') return say(idNote, L.ok, 'good')
    if (note === 'checking') return say(idNote, L.checking)
    say(idNote, note ? why(note) : L.hint, note ? 'bad' : '')
  }
  function paintFace() {
    const src = picture === undefined ? cur.picture : picture
    const letter = () => { face.textContent = (name.value.trim() || id.value || '?').charAt(0).toUpperCase() }
    if (src) { const img = el('img', { src, alt: '', referrerPolicy: 'no-referrer' }); img.onerror = letter; face.replaceChildren(img) } else letter()
    bRemove.hidden = !src
  }
  function paint() {
    h2.textContent = setup ? L.title : L.edit; sub.textContent = L.sub; bPhoto.textContent = L.photo; bRemove.textContent = L.remove; face.setAttribute('aria-label', L.photo)
    tName.textContent = L.name; tId.textContent = L.id; bSave.textContent = setup ? L.go : L.save; bOut.textContent = L.out; msg.textContent = ''
    paintId()
  }
  async function check() {
    const v = id.value, n = ++seq
    if (!v) { note = ''; return paintId() }
    if (cur.set && v === cur.id) { note = ''; good = v; return paintId() }
    if (!/^[a-z0-9_.]{3,24}$/.test(v)) { note = 'id_bad'; return paintId() }
    note = 'checking'; paintId()
    try {
      const r = await api(`id=${encodeURIComponent(v)}`); if (n !== seq) return
      if (r.ok) good = v
      note = r.ok ? 'ok' : r.error
    } catch { if (n !== seq) return; note = '' } // 확인을 못 해도 저장할 때 서버가 다시 본다
    paintId()
  }
  id.addEventListener('input', (e) => {
    if (e.isComposing) return
    const v = id.value.toLowerCase().replace(/^@+|\s+/g, ''); if (v !== id.value) id.value = v
    msg.textContent = ''; clearTimeout(timer); seq++; note = ''
    if (v.length >= 3) timer = setTimeout(check, 300)
    paintId(); if (!(picture === undefined ? cur.picture : picture)) paintFace()
  })
  id.addEventListener('compositionend', () => id.dispatchEvent(new Event('input')))
  id.addEventListener('blur', () => { clearTimeout(timer); if (id.value !== good) check() })
  name.addEventListener('input', () => { msg.textContent = ''; if (!(picture === undefined ? cur.picture : picture)) paintFace() })
  face.onclick = bPhoto.onclick = () => file.click()
  bRemove.onclick = () => { picture = null; msg.textContent = ''; paintFace() }
  file.onchange = async () => {
    const f = file.files[0]; file.value = ''; if (!f) return
    try { picture = await shrink(f); say(msg, ''); paintFace() } catch { say(msg, L.picture_bad, 'bad') }
  }
  bOut.onclick = () => onSignOut()
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (!name.value.trim()) { say(msg, L.name_required, 'bad'); name.focus(); return }
    if (!id.value) { note = 'id_required'; paintId(); id.focus(); return }
    clearTimeout(timer); seq++
    form.setAttribute('aria-busy', 'true'); bSave.disabled = true; say(msg, '')
    try {
      const p = await saveProfile({ name: name.value, ...(!cur.nextIdAt && { id: id.value }), ...(picture !== undefined && { picture }) }, authOrigin)
      const moved = !cur.set || p.id !== cur.id
      cur = { ...cur, ...p, set: true, nextIdAt: moved ? Date.now() + 14 * 864e5 : cur.nextIdAt }
      picture = undefined; name.value = p.name; id.value = p.id; good = p.id; note = ''
      if (!setup) { id.disabled = !!cur.nextIdAt; paint(); paintFace(); say(msg, L.saved, 'good') }
      onSaved?.(p)
    } catch (err) {
      if (/^id_/.test(err.code || '') && err.code !== 'id_too_soon') { note = err.code; paintId(); id.focus() } else say(msg, why(err.code, err.nextIdAt), 'bad')
    }
    form.removeAttribute('aria-busy'); bSave.disabled = false
  }
  paint(); paintFace(); box.replaceChildren(form)
  if (setup) { (cur.name ? id : name).focus(); if (id.value) check() }
  return { setLang(l) { L = T[l] || T.ko; paint() } }
}
