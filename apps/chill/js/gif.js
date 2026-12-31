// 작은 GIF 만들기: 색은 6×7×6 단계로 고정, 계속 반복. frames = RGBA 배열들, delay = 1/100초
export function gif(w, h, frames, delay = 40) {
  const out = [], b = (...v) => { for (const x of v) out.push(x & 255); }, u16 = (v) => b(v, v >> 8);
  for (const c of 'GIF89a') b(c.charCodeAt(0)); u16(w); u16(h); b(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) i < 252 ? b((i / 42 | 0) * 51, Math.round((i / 6 | 0) % 7 * 42.5), (i % 6) * 51) : b(0, 0, 0);
  b(0x21, 0xff, 11); for (const c of 'NETSCAPE2.0') b(c.charCodeAt(0)); b(3, 1, 0, 0, 0);
  for (const f of frames) {
    b(0x21, 0xf9, 4, 4); u16(delay); b(0, 0, 0x2c); u16(0); u16(0); u16(w); u16(h); b(0, 8);
    let acc = 0, n = 0, size = 9, next = 258, blk = []; let dict = new Map();
    const flush = () => { if (blk.length) { out.push(blk.length); for (const x of blk) out.push(x); blk = []; } }, put = (c) => { acc |= c << n; n += size; while (n >= 8) { blk.push(acc & 255); acc >>= 8; n -= 8; if (blk.length === 255) flush(); } };
    put(256); const at = (i) => Math.round(f[i * 4] / 51) * 42 + Math.round(f[i * 4 + 1] / 42.5) * 6 + Math.round(f[i * 4 + 2] / 51); let p = at(0);
    for (let i = 1; i < w * h; i++) { const c = at(i), k = p * 256 + c, d = dict.get(k); if (d !== undefined) { p = d; continue; } put(p); if (next < 4096) { dict.set(k, next++); if (next > 1 << size && size < 12) size++; } else { put(256); dict = new Map(); next = 258; size = 9; } p = c; }
    put(p); put(257); if (n) blk.push(acc & 255); flush(); b(0);
  }
  b(0x3b); return new Uint8Array(out);
}
