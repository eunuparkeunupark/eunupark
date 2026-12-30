// 사진 압축: Storage 없이 Firestore 문서에 넣을 수 있게 브라우저에서 JPEG data URL 로 줄인다.
// 원본(photo): 긴 변 1600px, ≤ 600KB / 썸네일(thumb): 비율 그대로 긴 변 520px, ≤ 60KB(그리드 카드가 비율대로 보인다)
// 프로필(avatar): 정사각 256px, ≤ 60KB / 영상 포스터(poster): 영상 첫 장면, 긴 변 520px, ≤ 60KB

async function loadBitmap(file) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // createImageBitmap 이 못 여는 형식(일부 HEIC 등)은 <img> 로 한 번 더 시도
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch {
      throw new Error('This image format is not supported. Try a JPG or PNG.');
    } finally { URL.revokeObjectURL(url); }
  }
}

function encode(canvas, maxChars) {
  for (const q of [0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= maxChars) return url;
  }
  return null;
}

function draw(src, sx, sy, sw, sh, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  return c;
}

/** 전체 사진을 비율 유지로 줄인다. 너무 크면 해상도를 더 낮춰 다시 시도. */
function fit(src, maxSide, maxChars, minSide = 400) {
  const sw = src.width || src.videoWidth; const sh = src.height || src.videoHeight;
  for (let side = maxSide; side >= minSide; side = Math.round(side * 0.8)) {
    const k = Math.min(1, side / Math.max(sw, sh));
    const url = encode(draw(src, 0, 0, sw, sh, Math.round(sw * k), Math.round(sh * k)), maxChars);
    if (url) return url;
  }
  throw new Error('This photo is too large to save.');
}

/** 가운데를 정사각형으로 잘라 줄인다. */
function square(src, side, maxChars) {
  const s = Math.min(src.width, src.height);
  for (let px = side; px >= 120; px = Math.round(px * 0.8)) {
    const url = encode(draw(src, (src.width - s) / 2, (src.height - s) / 2, s, s, Math.min(px, s), Math.min(px, s)), maxChars);
    if (url) return url;
  }
  throw new Error('This photo is too large to save.');
}

/** 사진 1장 → { photo, thumb, w, h } (photo·thumb 는 data URL, w·h 는 원본 비율) */
export async function compressPhoto(file) {
  const src = await loadBitmap(file);
  return { photo: fit(src, 1600, 600_000), thumb: fit(src, 520, 60_000, 120), w: src.width, h: src.height };
}

/** 썸네일은 글 문서 하나(1MiB)에 다 들어가야 한다. 합이 넘치면 큰 것만 몫에 맞춰 다시 줄인다. */
export async function slimThumbs(thumbs, max = 900_000) {
  if (thumbs.reduce((n, t) => n + t.length, 0) <= max) return thumbs;
  const each = Math.floor(max / thumbs.length);
  return Promise.all(thumbs.map(async (t) => {
    if (t.length <= each) return t;
    const img = new Image();
    img.src = t;
    await img.decode();
    return fit(img, 520, each, 120);
  }));
}

/** 영상 파일 → { poster(data URL), w, h, dur(초) }. 1초(짧으면 중간) 장면을 포스터로. */
export function videoPoster(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'auto'; v.muted = true; v.playsInline = true;
    const fail = () => { URL.revokeObjectURL(url); reject(new Error("Can't read this video. Try an MP4 or WebM file.")); };
    v.onerror = fail;
    v.onloadeddata = () => {
      v.onseeked = () => {
        try {
          const out = { poster: fit(v, 520, 60_000, 120), w: v.videoWidth, h: v.videoHeight, dur: Math.round(v.duration || 0) };
          URL.revokeObjectURL(url); resolve(out);
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      v.currentTime = Math.min(1, (v.duration || 2) / 2);
    };
    v.src = url;
  });
}

/** 오디오 길이(초) */
export function audioDuration(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const a = document.createElement('audio');
    a.preload = 'metadata';
    a.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(Number.isFinite(a.duration) ? Math.round(a.duration) : 0); };
    a.onerror = () => { URL.revokeObjectURL(url); resolve(0); };
    a.src = url;
  });
}

/** 프로필 사진 → data URL */
export async function compressAvatar(file) {
  return square(await loadBitmap(file), 256, 60_000);
}

/** 저장된 이미지 주소가 우리가 만든 data URL(또는 https)인지 확인. 그 밖의 스킴은 쓰지 않는다. */
export function safeImg(u) {
  return typeof u === 'string' && (/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(u) || /^https:\/\//i.test(u)) ? u : null;
}

/** 가족 트리 사진: 작게(트리 문서 하나에 다 들어가야 한다). */
export async function compressFace(file) {
  return square(await loadBitmap(file), 160, 14_000);
}
