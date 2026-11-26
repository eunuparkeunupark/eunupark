// 사진 압축: Storage 없이 Firestore 문서에 넣을 수 있게 브라우저에서 JPEG data URL 로 줄인다.
// 원본(photo): 긴 변 1600px, ≤ 600KB / 썸네일(thumb): 가운데 정사각 480px, ≤ 60KB / 프로필(avatar): 정사각 256px, ≤ 60KB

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
function fit(src, maxSide, maxChars) {
  const sw = src.width; const sh = src.height;
  for (let side = maxSide; side >= 400; side = Math.round(side * 0.8)) {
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

/** 일기 사진 1장 → { photo, thumb } (둘 다 data URL) */
export async function compressPhoto(file) {
  const src = await loadBitmap(file);
  return { photo: fit(src, 1600, 600_000), thumb: square(src, 480, 60_000) };
}

/** 프로필 사진 → data URL */
export async function compressAvatar(file) {
  return square(await loadBitmap(file), 256, 60_000);
}

/** 저장된 이미지 주소가 우리가 만든 data URL(또는 https)인지 확인. 그 밖의 스킴은 쓰지 않는다. */
export function safeImg(u) {
  return typeof u === 'string' && (/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(u) || /^https:\/\//i.test(u)) ? u : null;
}
