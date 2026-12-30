// 마스크: 사진의 한 부분만 골라 보정한다. 모양(부분들) → 0~1 세기 그림 → grade.js 셰이더가 그 세기만큼 보정값을 더한다.
// 마스크 하나 = { id, name, on, inv, adj: { exposure… }, parts: [ 부분… ] }, 부분끼리는 op(add 더하기 · sub 빼기 · and 겹치는 곳만)로 합친다.
// 자리(x, y)는 사진의 0~1(왼쪽 위가 0), 크기(r, rx, ry)는 긴 변에 대한 비율이라 미리보기와 저장한 사진이 같다.
// 붓 자국과 AI 가 찾은 그림은 무거워서 보정값에 직접 넣지 않고 이름표(id)만 둔다. 내용은 maskData(프로젝트의 mk)에 한 번만 있다: 기록 100줄이 같은 자국을 같이 쓴다.
export const MASK_MAX = 8, PART_MAX = 12;
const TR = { temp: 'linear-gradient(90deg,#3a7bd5,#ddd,#f2b13a)', tint: 'linear-gradient(90deg,#3cb043,#ddd,#d23fb6)', lum: 'linear-gradient(90deg,#111,#fff)', sat: 'linear-gradient(90deg,#888,#e5412f,#e8d02a,#3fb345,#2f6fe0)', hue: 'linear-gradient(90deg,#2cc6c4,#2f6fe0,#d93fb6,#e5412f,#e8d02a,#3fb345,#2cc6c4)' };
export const LOCAL = [
  { label: '톤', rows: [['exposure', '노출', -4, 4, 0.01, TR.lum], ['contrast', '대비', -100, 100, 1], ['highlights', '밝은 영역', -100, 100, 1], ['shadows', '어두운 영역', -100, 100, 1], ['whites', '흰색 계열', -100, 100, 1], ['blacks', '검정 계열', -100, 100, 1]] },
  { label: '색', rows: [['temp', '색온도', -100, 100, 1, TR.temp], ['tint', '색조', -100, 100, 1, TR.tint], ['hue', '색 바꾸기', -180, 180, 1, TR.hue], ['saturation', '채도', -100, 100, 1, TR.sat]] },
  { label: '질감', rows: [['texture', '텍스처', -100, 100, 1], ['clarity', '부분 대비', -100, 100, 1], ['dehaze', '디헤이즈', -100, 100, 1], ['sharpen', '선명도', -100, 100, 1], ['nr', '노이즈 감소', 0, 100, 1], ['grain', '그레인', 0, 100, 1]] },
];
// 셰이더의 u_la/u_lb 차례 (grade.js 의 lv(번호) 와 짝)
export const LKEYS = ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'temp', 'tint', 'saturation', 'hue', 'texture', 'clarity', 'dehaze', 'sharpen', 'nr', 'grain'];
export const LROWS = Object.fromEntries(LOCAL.flatMap((g) => g.rows.map((r) => [r[0], r])));
export const PARTS = { subject: '피사체', sky: '하늘', background: '배경', object: '물체', brush: '브러시', linear: '선형', radial: '원형', color: '색', luma: '밝기' };
const AI = ['subject', 'sky', 'background', 'object'], OPS = ['add', 'sub', 'and'];
export const isAI = (t) => AI.includes(t);

const num = (v, a, b, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d);
const sid = (v) => (typeof v === 'string' && /^[\w-]{1,24}$/.test(v) ? v : '');
function cleanPart(p) {
  if (!p || !Object.hasOwn(PARTS, p.t)) return null;
  const o = { t: p.t, op: OPS.includes(p.op) ? p.op : 'add', inv: !!p.inv };
  if (isAI(p.t)) { o.b = sid(p.b); return o.b ? o : null; }
  if (p.t === 'brush') return { ...o, st: (Array.isArray(p.st) ? p.st : []).map(sid).filter(Boolean).slice(0, 3000) };
  if (p.t === 'linear') return { ...o, x0: num(p.x0, -1, 2, 0.5), y0: num(p.y0, -1, 2, 0.2), x1: num(p.x1, -1, 2, 0.5), y1: num(p.y1, -1, 2, 0.6) };
  if (p.t === 'radial') return { ...o, x: num(p.x, -1, 2, 0.5), y: num(p.y, -1, 2, 0.5), rx: num(p.rx, 0.005, 2, 0.2), ry: num(p.ry, 0.005, 2, 0.2), rot: num(p.rot, -360, 360, 0), f: num(p.f, 0, 100, 60) };
  if (p.t === 'color') return { ...o, c: [0, 1, 2].map((i) => num(p.c?.[i], 0, 1, 0.5)), r: num(p.r, 1, 100, 35) };
  const lo = num(p.lo, 0, 100, 60); return { ...o, lo, hi: Math.max(lo, num(p.hi, 0, 100, 100)), f: num(p.f, 0, 100, 20) };
}
// 저장된 값·붙여넣은 값 정리: 아는 칸만, 범위 안으로
export function normalizeMasks(list) {
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    if (out.length >= MASK_MAX) break;
    const id = m && sid(m.id); if (!id || out.some((x) => x.id === id)) continue;
    const parts = (Array.isArray(m.parts) ? m.parts : []).map(cleanPart).filter(Boolean).slice(0, PART_MAX); if (!parts.length) continue;
    const adj = {}; for (const k of LKEYS) { const v = num(m.adj?.[k], LROWS[k][2], LROWS[k][3], 0); if (v) adj[k] = v; }
    out.push({ id, name: typeof m.name === 'string' && m.name ? m.name.slice(0, 40) : PARTS[parts[0].t], on: m.on !== false, inv: !!m.inv, adj, parts });
  }
  return out;
}
export const maskIds = (masks) => (masks || []).flatMap((m) => m.parts.flatMap((p) => (p.t === 'brush' ? p.st : isAI(p.t) ? [p.b] : [])));

/* ---------------- 무거운 내용 (붓 자국 · 찾은 그림) ---------------- */
let data = {}; const strokes = new Map(), pics = new Map();
export function maskData(o) { if (o !== data) { data = o || {}; strokes.clear(); pics.clear(); } return data; }
const Q = 65535; // 자리 -0.5 ~ 1.5 를 16비트로
export function packStroke({ r, f, a, e, pts }) {
  const u = new Uint8Array(pts.length * 2); for (let i = 0; i < pts.length; i++) { const v = Math.round(Math.min(1, Math.max(0, pts[i] / 2 + 0.25)) * Q); u[i * 2] = v & 255; u[i * 2 + 1] = v >> 8; }
  let s = ''; for (const b of u) s += String.fromCharCode(b);
  return `${+r.toFixed(5)};${Math.round(f)};${Math.round(a)};${e ? 1 : 0};${btoa(s)}`;
}
export function unpackStroke(str) {
  const [r, f, a, e, b] = String(str || '').split(';'); let s = ''; try { s = atob(b || ''); } catch {}
  const n = Math.min(s.length >> 2, 20000), pts = new Float32Array(n * 2);
  for (let i = 0; i < n * 2; i++) pts[i] = ((s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8)) / Q - 0.25) * 2;
  return { r: num(r, 0.0005, 1, 0.02), f: num(f, 0, 100, 50), a: num(a, 1, 100, 100), e: e === '1', pts };
}
const stroke = (id) => { if (!strokes.has(id)) strokes.set(id, data[id] ? unpackStroke(data[id]) : null); return strokes.get(id); };
const picIds = (masks) => (masks || []).flatMap((m) => m.parts.filter((p) => isAI(p.t)).map((p) => p.b));
export const masksReady = (masks) => picIds(masks).every((id) => pics.has(id));
export async function loadMasks(masks) {
  await Promise.all(picIds(masks).filter((id) => !pics.has(id)).map(async (id) => {
    const src = data[id], own = data; let im = null;
    if (typeof src === 'string' && src.startsWith('data:image/')) { im = new Image(); im.src = src; try { await im.decode(); } catch { im = null; } }
    if (own === data) pics.set(id, im); // 못 여는 그림은 빈 부분으로
  }));
}

/* ---------------- 세기 그림 (WebGL) ---------------- */
const PART = `precision highp float; varying vec2 v_uv; uniform sampler2D u_t, u_src; uniform float u_k, u_inv; uniform vec2 u_as, u_ts; uniform vec4 u_a, u_b;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 p = vec2(v_uv.x, 1.0 - v_uv.y) * u_as; float w = 1.0;
  if (u_k < 0.5) w = texture2D(u_t, v_uv).r; // 붓
  else if (u_k < 1.5) { // 찾은 그림: 작은 그림을 원본 사진의 가장자리에 맞춰 키운다
    vec3 g = texture2D(u_src, v_uv).rgb; vec2 c = floor(v_uv / u_ts); float s = 0.0, n = 0.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 q = (c + vec2(float(x), float(y)) + 0.5) * u_ts, o = v_uv / u_ts - c - 0.5 - vec2(float(x), float(y)); vec3 d = texture2D(u_src, q).rgb - g; float k = exp(-dot(o, o) * 0.45 - dot(d, d) * 70.0) + 1.0e-5; s += texture2D(u_t, q).r * k; n += k; }
    w = smoothstep(0.04, 0.96, s / n); }
  else if (u_k < 2.5) { vec2 d = u_b.xy - u_a.xy; w = 1.0 - smoothstep(0.0, 1.0, dot(p - u_a.xy, d) / max(dot(d, d), 1.0e-8)); }
  else if (u_k < 3.5) { vec2 d = p - u_a.xy; d = vec2(d.x * u_b.x + d.y * u_b.y, d.y * u_b.x - d.x * u_b.y) / u_a.zw; w = 1.0 - smoothstep(min(1.0 - u_b.z, 0.995), 1.0, length(d)); }
  else { vec3 c = texture2D(u_src, v_uv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    if (u_k < 4.5) { // 색: 밝기보다 색감 차이를 크게 본다
      float l0 = dot(u_a.rgb, vec3(0.2126, 0.7152, 0.0722)); vec3 a = (c - l) / (l * 0.7 + 0.3), b = (u_a.rgb - l0) / (l0 * 0.7 + 0.3); float d = length(a - b) + abs(l - l0) * 0.22;
      w = 1.0 - smoothstep(u_b.x * 0.55, u_b.x, d); }
    else w = smoothstep(u_a.x - u_a.z - 0.001, u_a.x, l) * (1.0 - smoothstep(u_a.y, u_a.y + u_a.z + 0.001, l)); }
  if (u_inv > 0.5) w = 1.0 - w;
  if (u_k > 1.5 && w > 0.0 && w < 1.0) w += (hash(v_uv * 911.0) - 0.5) / 255.0; // 넓은 그라디언트의 띠를 막는다
  gl_FragColor = vec4(clamp(w, 0.0, 1.0));
}`;
const SEG_V = `attribute vec2 a_pos; attribute vec4 a_seg; uniform vec2 u_as; varying vec2 v_p; varying vec4 v_s;
void main(){ v_p = a_pos; v_s = a_seg; vec2 q = a_pos / u_as; gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0); }`;
const SEG_F = `precision highp float; varying vec2 v_p; varying vec4 v_s; uniform vec3 u_r;
void main(){ vec2 a = v_p - v_s.xy, b = v_s.zw - v_s.xy; float t = clamp(dot(a, b) / max(dot(b, b), 1.0e-12), 0.0, 1.0); gl_FragColor = vec4(1.0 - smoothstep(u_r.y, u_r.z, length(a - b * t) / u_r.x)); }`;
const COPY = `precision highp float; varying vec2 v_uv; uniform sampler2D u_t; uniform float u_a; void main(){ gl_FragColor = vec4(texture2D(u_t, v_uv).r * u_a); }`;

export function createMaskLayer(gl, { prog, tex, fbo, quad, two }) {
  let P = null, size = null, out = [], keys = [], br = null, brKey = null; const picTex = new Map(), mm = gl.getExtension('EXT_blend_minmax'), vb = gl.createBuffer();
  const U = (p, n) => p.u[n] || (p.u[n] = gl.getUniformLocation(p.p, n));
  const init = () => { P = { part: { p: prog(PART), u: {} }, seg: { p: prog(SEG_F, SEG_V), u: {} }, copy: { p: prog(COPY), u: {} } }; };
  const kill = (f) => { if (f) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); } };
  const at = (n) => { const k = Math.min(1, n / Math.max(size.w, size.h)); return [Math.max(1, Math.round(size.w * k)), Math.max(1, Math.round(size.h * k))]; };
  const full = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); };
  const draw = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  const clear = () => { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
  const blendOp = (op) => { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); if (op === 'sub') gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR); else if (op === 'and') gl.blendFunc(gl.ZERO, gl.SRC_COLOR); else gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ONE); };
  const copy = (from, a) => { gl.useProgram(P.copy.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform1i(U(P.copy, 'u_t'), 0); gl.uniform1f(U(P.copy, 'u_a'), a); draw(); };

  // 자국 하나: 선분마다 알약 모양을 가장 큰 값으로 겹쳐(이음새 없음) 한 장에 그린 뒤, 그 세기로 더하거나 지운다
  function paint(to, s) {
    const n = s.pts.length >> 1; if (!n) return; const [ax, ay] = size.as, seg = Math.max(1, n - 1), v = new Float32Array(seg * 36); let o = 0, x0 = 9, y0 = 9, x1 = -9, y1 = -9;
    for (let i = 0; i < seg; i++) {
      const j = Math.min(n - 1, i + 1), a = s.pts[i * 2] * ax, b = s.pts[i * 2 + 1] * ay, c = s.pts[j * 2] * ax, d = s.pts[j * 2 + 1] * ay;
      const l = Math.min(a, c) - s.r, r = Math.max(a, c) + s.r, t = Math.min(b, d) - s.r, m = Math.max(b, d) + s.r; x0 = Math.min(x0, l); x1 = Math.max(x1, r); y0 = Math.min(y0, t); y1 = Math.max(y1, m);
      for (const [x, y] of [[l, t], [r, t], [l, m], [l, m], [r, t], [r, m]]) { v[o++] = x; v[o++] = y; v[o++] = a; v[o++] = b; v[o++] = c; v[o++] = d; }
    }
    const T = br.one, sx = Math.floor(x0 / ax * T.w) - 1, sy = Math.floor((1 - y1 / ay) * T.h) - 1; gl.enable(gl.SCISSOR_TEST); gl.scissor(sx, sy, Math.max(0, Math.ceil(x1 / ax * T.w) + 1 - sx), Math.max(0, Math.ceil((1 - y0 / ay) * T.h) + 1 - sy));
    full(T); gl.disable(gl.BLEND); clear(); gl.enable(gl.BLEND);
    if (mm) { gl.blendEquation(mm.MAX_EXT); gl.blendFunc(gl.ONE, gl.ONE); } else blendOp('add');
    gl.useProgram(P.seg.p); gl.uniform2f(U(P.seg, 'u_as'), ax, ay); const px = 1.2 / (s.r * Math.max(T.w, T.h)), out1 = Math.max(1, px); gl.uniform3f(U(P.seg, 'u_r'), s.r, Math.min(1 - s.f / 100, out1 - px), out1);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    gl.drawArrays(gl.TRIANGLES, 0, seg * 6); gl.disableVertexAttribArray(1); quad();
    full(to); blendOp(s.e ? 'sub' : 'add'); copy(T.t, s.a / 100); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  }
  // 붓 부분: 이미 그린 자국은 두고 새 자국만 얹는다. live = 지금 긋고 있는 자국
  function brush(st, live) {
    if (!br) { const d = at(2048); br = { base: fbo(...d), one: fbo(...d), live: fbo(...d) }; brKey = null; }
    const had = brKey && brKey.length <= st.length && brKey.every((x, i) => x === st[i]) ? brKey.length : 0;
    if (!had) { full(br.base); gl.disable(gl.BLEND); clear(); }
    for (const id of st.slice(had)) { const s = stroke(id); if (s) paint(br.base, s); }
    brKey = st.slice(); if (!live) return br.base.t;
    full(br.live); gl.disable(gl.BLEND); copy(br.base.t, 1); paint(br.live, live); return br.live.t;
  }
  function picture(id, im) { if (!picTex.has(id)) picTex.set(id, im ? tex(0, 0, null, im) : null); return picTex.get(id); }
  function part(p, first, src, T, ch, live) {
    let k = 5, a = [0, 0, 0, 0], b = [0, 0, 0, 0], t = null, ts = [1, 1]; const [ax, ay] = size.as;
    if (p.t === 'brush') { k = 0; t = brush(p.st, live); }
    else if (isAI(p.t)) { const im = pics.get(p.b); k = 1; t = picture(p.b, im); if (!t) return; ts = [1 / im.naturalWidth, 1 / im.naturalHeight]; }
    else if (p.t === 'linear') { k = 2; a = [p.x0 * ax, p.y0 * ay, 0, 0]; b = [p.x1 * ax, p.y1 * ay, 0, 0]; }
    else if (p.t === 'radial') { k = 3; const r = p.rot * Math.PI / 180; a = [p.x * ax, p.y * ay, p.rx, p.ry]; b = [Math.cos(r), Math.sin(r), p.f / 100, 0]; }
    else if (p.t === 'color') { k = 4; a = [...p.c, 0]; b = [0.04 + (p.r / 100) ** 1.5 * 1.1, 0, 0, 0]; }
    else a = [p.lo / 100, p.hi / 100, p.f / 200, 0];
    full(T); gl.colorMask(ch === 0, ch === 1, ch === 2, ch === 3); blendOp(first ? 'add' : p.op); gl.useProgram(P.part.p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t || src);
    gl.uniform1i(U(P.part, 'u_t'), 0); gl.uniform1i(U(P.part, 'u_src'), 1); gl.uniform1f(U(P.part, 'u_k'), k); gl.uniform1f(U(P.part, 'u_inv'), p.inv ? 1 : 0);
    gl.uniform2f(U(P.part, 'u_as'), ax, ay); gl.uniform2f(U(P.part, 'u_ts'), ...ts); gl.uniform4f(U(P.part, 'u_a'), ...a); gl.uniform4f(U(P.part, 'u_b'), ...b); draw();
    gl.colorMask(true, true, true, true); gl.disable(gl.BLEND);
  }
  const reset = () => { out.forEach(kill); out = []; keys = []; if (br) Object.values(br).forEach(kill); br = brKey = null; for (const t of picTex.values()) if (t) gl.deleteTexture(t); picTex.clear(); size = null; };
  return {
    reset, max: two ? 8 : 4,
    // 세기 그림을 새로 그린다(모양이 바뀐 마스크만). live = { m: 마스크 id, p: 부분 번호, s: 자국 }
    prepare(masks, src, w, h, live) {
      if (!P) init(); if (!size || size.w !== w || size.h !== h) { reset(); size = { w, h, as: [w / Math.max(w, h), h / Math.max(w, h)] }; }
      const list = masks.slice(0, two ? 8 : 4);
      list.forEach((m, i) => {
        const pi = i >> 2, ch = i % 4, now = live && live.m === m.id ? live : null, ready = m.parts.every((p) => !isAI(p.t) || pics.has(p.b)), key = now ? null : JSON.stringify([m.inv, ready, m.parts]);
        if (!out[pi]) out[pi] = fbo(...at(4096)); if (key && keys[i] === key) return; keys[i] = key; const T = out[pi];
        full(T); gl.disable(gl.BLEND); gl.colorMask(ch === 0, ch === 1, ch === 2, ch === 3); clear(); gl.colorMask(true, true, true, true);
        m.parts.forEach((p, j) => part(p, j === 0, src, T, ch, now && now.p === j ? now.s : null));
        if (m.inv) { full(T); gl.colorMask(ch === 0, ch === 1, ch === 2, ch === 3); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ZERO); gl.useProgram(P.part.p); gl.uniform1f(U(P.part, 'u_k'), 9); gl.uniform1f(U(P.part, 'u_inv'), 0); gl.uniform4f(U(P.part, 'u_a'), -1, 2, 0, 0); draw(); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); }
      });
      return [out[0] && out[0].t, out[1] && out[1].t];
    },
  };
}
