/**
 * Page behaviour: the shrinking name, the top menu, the media grids and the
 * upload gate.
 *
 * Firebase is loaded lazily and defensively — if the SDK or the config is
 * missing, the name/intro/services/contacts half of the site still works and the
 * two media grids simply report that they are empty.
 */

const heroLogo = document.querySelector('.hero-logo')
const heroImg = heroLogo.querySelector('img')
const scrollHint = document.querySelector('.scroll-hint')
const navLinks = [...document.querySelectorAll('.topnav a')]

/* ---------- The signature: huge on load, shrinks into the menu ---------- */

function bigWidth() {
  return Math.min(420, Math.max(220, window.innerWidth * 0.32))
}

const PINNED_WIDTH = 130
const PINNED_TOP = 38

function heroProgress() {
  return Math.min(Math.max(window.scrollY / (window.innerHeight * 0.85), 0), 1)
}

function updateHero() {
  const progress = heroProgress()
  const big = bigWidth()

  heroImg.style.width = `${big - (big - PINNED_WIDTH) * progress}px`
  heroLogo.style.top = `${window.innerHeight * 0.5 + (PINNED_TOP - window.innerHeight * 0.5) * progress}px`
  scrollHint.style.opacity = String(Math.max(0, 1 - progress * 4))

  // The menu belongs to the pinned state, so it arrives as the name lands.
  const navOpacity = Math.max(0, (progress - 0.55) / 0.45)
  document.querySelector('.topnav').style.opacity = String(navOpacity)
  document.querySelector('.topnav').style.pointerEvents = navOpacity > 0.6 ? 'auto' : 'none'
}

/* ---------- Menu ink: white wherever it sits over a picture ---------- */

/** True when the thing painted behind this menu item is media, not the page. */
function isOverMedia(link) {
  const box = link.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2

  for (const el of document.elementsFromPoint(x, y)) {
    if (el.closest('.topnav, .hero-logo')) continue
    return Boolean(el.closest('.tile'))
  }
  return false
}

function updateNavInk() {
  navLinks.forEach((link) => link.classList.toggle('over-media', isOverMedia(link)))
  heroLogo.classList.toggle('over-media', isOverMedia(heroLogo))
}

function onScroll() {
  updateHero()
  updateNavInk()
}

let ticking = false
window.addEventListener(
  'scroll',
  () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => {
      onScroll()
      ticking = false
    })
  },
  { passive: true },
)
window.addEventListener('resize', onScroll)
onScroll()

/* ---------- Section reveal + menu navigation ---------- */

const revealer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) entry.target.classList.add('visible')
    })
  },
  { threshold: 0.15 },
)
document.querySelectorAll('.section').forEach((section) => revealer.observe(section))

// Smooth only for menu jumps; the wheel stays native so scrolling never feels laggy.
document.querySelectorAll('.topnav a, .hero-logo a').forEach((link) => {
  link.addEventListener('click', (event) => {
    const id = link.getAttribute('href')
    if (!id?.startsWith('#')) return
    event.preventDefault()
    if (id === '#top') window.scrollTo({ top: 0, behavior: 'smooth' })
    else document.querySelector(id)?.scrollIntoView({ behavior: 'smooth' })
  })
})

/* ---------- Media ---------- */

let mediaApi = null

/** Loads the Firebase layer once, tolerating a blocked CDN or missing config. */
async function getMedia() {
  if (mediaApi !== null) return mediaApi
  try {
    const api = await import('./media.js')
    mediaApi = api.isConfigured() ? api : false
  } catch (error) {
    console.warn('Media backend unavailable:', error)
    mediaApi = false
  }
  return mediaApi
}

function setGridState(kind, message) {
  document.querySelector(`#${kind} .grid-state`).textContent = message
}

function galleryTile(item) {
  const tile = document.createElement('button')
  tile.className = 'tile'
  tile.type = 'button'
  tile.title = item.title

  if (item.isVideo) {
    const video = document.createElement('video')
    video.src = item.url
    video.muted = true
    video.playsInline = true
    video.preload = 'metadata'
    tile.append(video, Object.assign(document.createElement('span'), { className: 'tile-badge play' }))
  } else {
    const img = document.createElement('img')
    img.src = item.url
    img.alt = item.title
    img.loading = 'lazy'
    tile.append(img)
  }

  tile.addEventListener('click', () => openLightbox(item))
  return tile
}

function musicTile(item) {
  const tile = document.createElement('button')
  tile.className = 'tile music-tile'
  tile.type = 'button'
  tile.title = item.title

  if (item.coverUrl) {
    const img = document.createElement('img')
    img.src = item.coverUrl
    img.alt = item.title
    img.loading = 'lazy'
    tile.append(img)
  } else {
    tile.classList.add('no-cover')
  }

  tile.append(Object.assign(document.createElement('span'), { className: 'tile-badge speaker' }))
  tile.addEventListener('click', () => toggleTrack(item, tile))
  return tile
}

async function renderGrid(kind) {
  const api = await getMedia()
  if (!api) {
    setGridState(kind, 'Nothing here yet.')
    return
  }

  try {
    const items = await api.listMedia(kind)
    const grid = document.querySelector(`#${kind} .grid`)
    grid.replaceChildren(...items.map(kind === 'music' ? musicTile : galleryTile))
    setGridState(kind, items.length ? '' : 'Nothing here yet.')
  } catch (error) {
    console.warn(`Could not load ${kind}:`, error)
    setGridState(kind, 'Could not load.')
  }
}

renderGrid('gallery')
renderGrid('music')

/* ---------- Lightbox (photos and video) ---------- */

const lightbox = document.querySelector('.lightbox')

function openLightbox(item) {
  const stage = lightbox.querySelector('.lightbox-stage')
  if (item.isVideo) {
    const video = document.createElement('video')
    Object.assign(video, { src: item.url, controls: true, autoplay: true, playsInline: true })
    stage.replaceChildren(video)
  } else {
    const img = document.createElement('img')
    Object.assign(img, { src: item.url, alt: item.title })
    stage.replaceChildren(img)
  }
  lightbox.hidden = false
}

function closeLightbox() {
  lightbox.hidden = true
  lightbox.querySelector('.lightbox-stage').replaceChildren()
}

lightbox.addEventListener('click', closeLightbox)
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeLightbox()
    closeUpload()
  }
})

/* ---------- Music playback: one track at a time ---------- */

const player = new Audio()
let playingTile = null

function toggleTrack(item, tile) {
  if (playingTile === tile) {
    player.pause()
    tile.classList.remove('playing')
    playingTile = null
    return
  }
  playingTile?.classList.remove('playing')
  player.src = item.url
  player.play().catch((error) => console.warn('Playback failed:', error))
  tile.classList.add('playing')
  playingTile = tile
}

player.addEventListener('ended', () => {
  playingTile?.classList.remove('playing')
  playingTile = null
})

/* ---------- Upload gate ---------- */

const uploadPanel = document.querySelector('.upload')
const gateForm = uploadPanel.querySelector('.gate')
const uploadForm = uploadPanel.querySelector('.upload-form')
const gateError = uploadPanel.querySelector('.gate-error')
const uploadStatus = uploadPanel.querySelector('.upload-status')
const coverField = uploadPanel.querySelector('.cover-field')

function showUpload() {
  uploadPanel.hidden = false
  uploadPanel.querySelector('input[type="password"]').focus()
}

function closeUpload() {
  uploadPanel.hidden = true
  gateError.textContent = ''
  uploadStatus.textContent = ''
  gateForm.reset()
}

document.querySelector('.upload-trigger').addEventListener('click', showUpload)
uploadPanel.querySelector('.upload-close').addEventListener('click', closeUpload)

function showUploadForm() {
  gateForm.hidden = true
  uploadForm.hidden = false
}

getMedia().then((api) => {
  if (api) api.onAdminChange((signedIn) => signedIn && showUploadForm())
})

gateForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  gateError.textContent = ''
  const api = await getMedia()
  if (!api) {
    gateError.textContent = 'Firebase is not set up yet — see SETUP.md'
    return
  }
  try {
    await api.signInAdmin(new FormData(gateForm).get('password'))
    showUploadForm()
  } catch {
    gateError.textContent = 'Wrong password.'
  }
})

// A cover only makes sense for a track.
uploadForm.addEventListener('change', (event) => {
  if (event.target.name === 'kind') {
    coverField.hidden = new FormData(uploadForm).get('kind') !== 'music'
  }
})

uploadForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  const data = new FormData(uploadForm)
  const kind = data.get('kind')
  const files = [...uploadForm.querySelector('input[name="file"]').files]
  const cover = uploadForm.querySelector('input[name="cover"]').files[0] || null

  if (!files.length) {
    uploadStatus.textContent = 'Pick a file first.'
    return
  }

  const api = await getMedia()
  const button = uploadForm.querySelector('button[type="submit"]')
  button.disabled = true

  try {
    for (const [index, file] of files.entries()) {
      const label = files.length > 1 ? `(${index + 1}/${files.length}) ` : ''
      await api.uploadMedia(kind, file, {
        cover: kind === 'music' ? cover : null,
        onProgress: (pct) => {
          uploadStatus.textContent = `${label}Uploading ${file.name} — ${pct}%`
        },
      })
    }
    uploadStatus.textContent = 'Done.'
    uploadForm.reset()
    coverField.hidden = true
    renderGrid(kind)
  } catch (error) {
    uploadStatus.textContent = `Upload failed: ${error.message}`
  } finally {
    button.disabled = false
  }
})
