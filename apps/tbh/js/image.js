// 사진을 줄여 data URL 로(Storage 를 안 쓴다). 투명한 그림은 WebP(안 되는 브라우저는 PNG), 나머지는 JPEG. max 글자 수를 넘으면 더 줄인다.
export const IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export async function shrink(file, { edge, max, square = false }) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    let sw = im.naturalWidth, sh = im.naturalHeight, sx = 0, sy = 0;
    if (!sw || !sh) throw new Error('size');
    if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    let k = Math.min(1, edge / Math.max(sw, sh)), q = 0.84, alpha = null;
    for (let i = 0; i < 12; i++) {
      cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
      g.drawImage(im, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
      if (alpha === null) {
        alpha = false;
        if (!/jpe?g/.test(file.type)) { const d = g.getImageData(0, 0, cv.width, cv.height).data; for (let p = 3; p < d.length; p += 16) if (d[p] < 250) { alpha = true; break; } }
      }
      const out = cv.toDataURL(alpha ? 'image/webp' : 'image/jpeg', q);
      if (out.length <= max) return out;
      if (q > 0.65) q -= 0.1; else k *= 0.8;
    }
    throw new Error('too big');
  } finally { URL.revokeObjectURL(url); }
}
