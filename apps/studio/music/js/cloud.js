'use strict';
/* Cloud: the official EP Music sounds, the same for every member (Firebase Storage behind ../api/cloud), sorted by what the file name says.
   The drums among them are picked in + › Drums (drums.js), not in this tab. Only the admin adds and deletes them. Files anyone else adds stay in their own browser.
   Files are packed one after another (deflated) and the pack is cut into chunks, so a 1,000-file kit is about 100 uploads.
   Where the cloud is not available (other accounts, local files), the tab shows the sounds saved in this browser. */

const CLOUD = { on: false, admin: false, token: null, files: [], chunk: 4000000, loading: null, up: null };
const CLOUD_LM = 1; // fixed lastModified: the same cloud file always gets the same sample key

/* ---------- kinds, from the file name ---------- */
const CATS = ['Kick', '808', 'Bass', 'Snare', 'Clap', 'Hi Hat', 'Open Hat', 'Cymbal', 'Perc', 'FX', 'Vox', 'One Shot', 'Loop', 'MIDI', 'Other'];
const CAT_WORDS = [
  ['Loop', 'loops?'],
  ['Open Hat', 'open(?:ed)? ?hi ?hats?|(?:hi ?)?hats? open|open ?hats?|open|oh'],
  ['Hi Hat', 'closed ?(?:hi ?)?hats?|hi ?hats?|hats?|hh|ch'],
  ['Cymbal', 'cymbals?|crash(?:es)?|rides?|splash'],
  ['808', '808s?'],
  ['Bass', 'bass(?:es)?(?: pluck)?|subs?|reese'],
  ['Kick', 'kicks?|kik|bd|bass ?drums?'],
  ['Snare', 'snares?|snr|sd'],
  ['Clap', 'claps?|snaps?|clp'],
  ['Perc', 'percs?|percussions?|rims?|rimshots?|stomps?|toms?|congas?|bongos?|shakers?|tambourines?|cowbells?|triangles?|clave|woodblocks?|tick'],
  ['FX', 's?fx|effects?|risers?|sweeps?|impacts?|transitions?|uplifters?|downlifters?|foley|noises?|textures?|ambien(?:t|ce)|atmos?'],
  ['Vox', 'vox|vocals?|voices?|chants?|ad ?libs?|acapellas?'],
  ['One Shot', 'one ?shots?|synths?|leads?|pads?|plucks?|keys|pianos?|bells?|guitars?|strings?|flutes?|brass|chords?|stabs?|arps?|melod(?:y|ies)'],
].map(([cat, w]) => [cat, new RegExp(`(?<![a-z0-9])(?:${w})(?![a-z0-9])`, 'g')]);
/* The last kind named wins ("RIM PERC" is a perc, "808 Kick" a kick); at the same end the longer word wins ("open hat" over "hat"). */
function catIn(s) {
  s = String(s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z]{2})(\d)/g, '$1 $2').toLowerCase().replace(/[_\-.+&()[\]]+/g, ' ').replace(/\s+/g, ' ');
  let best = null;
  for (const [cat, re] of CAT_WORDS) for (const m of s.matchAll(re)) { const end = m.index + m[0].length; if (!best || end > best.end || (end === best.end && m[0].length > best.len)) best = { cat, end, len: m[0].length }; }
  return best && best.cat;
}
/* The kind when the text is nothing but its name ("HI HAT"), so "Zay 808" and "RIM PERC" keep their words. */
const kindOnly = (s) => { s = s.trim().toLowerCase(); const c = CAT_WORDS.find(([, re]) => (s.match(re) || [])[0] === s); return c && c[0]; };
/* "KICK - NAME [MAKER].wav", "MAKER - NAME FX 4 - BELL.wav": the first part between " - " that names a kind, then the folder it came from. */
function soundCat(name, dir = '') {
  if (isMelName(name)) return 'MIDI';
  for (const part of baseName(name).split(' - ')) { const c = catIn(part); if (c) return c; }
  return (dir && catIn(dir)) || 'Other';
}

/* ---------- talk to the server ---------- */
async function cloudReq(q, opt = {}) {
  const r = await fetch('../api/cloud' + q, { ...opt, headers: { ...opt.headers, authorization: 'Bearer ' + (await CLOUD.token()) } });
  if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error || `Cloud ${r.status}`), { status: r.status });
  return r;
}
const cloudJson = async (body) => { CLOUD.files = (await (await cloudReq('', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()).files; };
/* Loads the list once. 401/403 = not a member, 503 = storage not ready (say why). The tab stays on this browser. */
function cloudLoad() {
  return CLOUD.loading || (CLOUD.loading = (async () => {
    const auth = await window.__musicAuth; if (!auth || !auth.token) return;
    CLOUD.token = auth.token;
    try { const j = await (await cloudReq('')).json(); CLOUD.files = j.files; CLOUD.chunk = j.chunk; CLOUD.admin = j.admin; CLOUD.on = true; }
    catch (e) { if (e.status === 503) { CLOUD.loading = null; if (CLOUD.why !== e.message) toast(CLOUD.why = e.message); } else if (![401, 403, 404].includes(e.status)) { console.error('cloud', e); CLOUD.loading = null; toast('Couldn’t reach Cloud.'); } }
  })());
}
const fileCache = new Map(); // "pack:start" → File, so a sound is downloaded once per visit
async function cloudFile(f) {
  const id = `${f.p}:${f.o}`; if (fileCache.has(id)) return fileCache.get(id);
  const get = (async () => {
    const parts = [], end = f.o + f.c;
    for (let n = Math.floor(f.o / CLOUD.chunk); n * CLOUD.chunk < end; n++) {
      const base = n * CLOUD.chunk, a = Math.max(f.o, base) - base, b = Math.min(end, base + CLOUD.chunk) - base;
      parts.push(cloudReq(`?by=${f.u}&pack=${f.p}&n=${n}&a=${a}&b=${b}`).then((r) => r.blob()));
    }
    let data = new Blob(await Promise.all(parts));
    if (f.m === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    if (data.size !== f.s) throw new Error(`${f.n}: wrong size`);
    return new File([data], f.n, { lastModified: CLOUD_LM });
  })();
  fileCache.set(id, get); get.catch(() => fileCache.delete(id));
  return get;
}
/* A project opened on another device: get its missing sound from Cloud by name and size. */
async function cloudSample(key) {
  await cloudLoad(); if (!CLOUD.on) return null;
  const [n, s] = String(key).split('|'), f = CLOUD.files.find((x) => x.n === n && x.s === +s); if (!f) return null;
  const file = await cloudFile(f), rec = { blob: file, name: f.n, type: file.type, size: f.s };
  idb.put('samples', key, rec).catch(() => {});
  return rec;
}
/* A kit whose every file starts with its maker ("Cymatics - …"): that part is left off the tiles. */
function cloudMakers() {
  const by = new Map(); for (const f of CLOUD.files) { const i = f.n.indexOf(' - '), k = i > 0 ? f.n.slice(0, i + 3) : ''; if (!by.has(f.p)) by.set(f.p, { k, n: 0 }); const x = by.get(f.p); x.n++; if (x.k !== k) x.k = ''; }
  return new Map([...by].filter(([, x]) => x.k && x.n > 3 && !catIn(x.k)).map(([p, x]) => [p, x.k.length]));
}
const cloudEntries = (cut = cloudMakers()) => CLOUD.files.map((f) => ({ id: `c:${f.p}:${f.o}`, kind: isMelName(f.n) ? 'mel' : 'audio', name: f.n, short: f.n.slice(cut.get(f.p) || 0), cat: soundCat(f.n, f.d), cloud: f, handle: { getFile: () => cloudFile(f) } }))
  .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

/* ---------- collect files: loose files, folders, .zip ---------- */
const isZip = (f) => /\.zip$/i.test(f.name);
const cloudOk = (path) => { const n = path.split('/').pop(); return !/(^|\/)(__MACOSX|\.)/.test(path) && (AUDIO_EXT.test(n) || isMelName(n)); };
const dirOf = (path) => path.split('/').slice(-2, -1)[0] || '';
/* Call inside the drop event: folders can only be opened from there. */
function droppedFiles(dt) {
  const ens = [...dt.items].filter((i) => i.kind === 'file').map((i) => (i.webkitGetAsEntry && i.webkitGetAsEntry()) || i.getAsFile()), out = [];
  const walk = async (en, dir) => {
    if (en instanceof File) { out.push({ file: en, dir }); return; }
    if (en.isFile) { out.push({ file: await new Promise((ok, bad) => en.file(ok, bad)), dir }); return; }
    const rd = en.createReader();
    for (;;) { const list = await new Promise((ok, bad) => rd.readEntries(ok, bad)); if (!list.length) break; for (const x of list) await walk(x, en.name); }
  };
  return (async () => { for (const en of ens) if (en) await walk(en, ''); return out; })();
}
/* Reads a .zip without unpacking it: each file is a slice of the zip, still deflated, ready to upload. */
async function readZip(zip) {
  const view = async (a, b) => new DataView(await zip.slice(a, b).arrayBuffer());
  const tail0 = Math.max(0, zip.size - 65557), tail = await view(tail0, zip.size);
  let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  const count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
  if (start === 0xffffffff || count === 0xffff) throw new Error('zip64');
  const cd = await view(start, start + size), items = []; let bad = 0;
  for (let p = 0, i = 0; i < count && p + 46 <= cd.byteLength; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('broken zip');
    const flag = cd.getUint16(p + 8, true), m = cd.getUint16(p + 10, true), c = cd.getUint32(p + 20, true), s = cd.getUint32(p + 24, true);
    const nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true), at = cd.getUint32(p + 42, true);
    const raw = new Uint8Array(cd.buffer, p + 46, nl); p += 46 + nl + xl + cl;
    let path; try { path = new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch { path = new TextDecoder('euc-kr').decode(raw); }
    path = path.replace(/\\/g, '/');
    if (!cloudOk(path) || !c) continue;
    if ((flag & 1) || (m !== 0 && m !== 8)) { bad++; continue; }
    items.push({ n: path.split('/').pop(), d: dirOf(path), s, m, c, at });
  }
  for (const it of items) { const h = await view(it.at, it.at + 30), a = it.at + 30 + h.getUint16(26, true) + h.getUint16(28, true); it.data = zip.slice(a, a + it.c); }
  return { items, bad };
}

/* ---------- upload ---------- */
async function cloudAdd(list) {
  if (CLOUD.up) { toast('Wait for the current upload to finish.'); return; }
  const up = CLOUD.up = { done: 0, total: 0, stop: false }; renderFiles();
  const warn = (e) => e.preventDefault(); addEventListener('beforeunload', warn);
  try {
    let bad = 0; const all = [];
    for (const { file, dir } of list) {
      if (isZip(file)) { try { const z = await readZip(file); all.push(...z.items); bad += z.bad; } catch (e) { console.error(e); toast(`Couldn’t read ${file.name}.`); } }
      else if (cloudOk(file.name) && file.size) all.push({ n: file.name, d: dir, s: file.size, file });
    }
    const have = new Set(CLOUD.files.map((f) => `${f.n}|${f.s}`));
    const items = all.filter((x) => { const k = `${x.n}|${x.s}`; if (have.has(k)) return false; have.add(k); return true; });
    if (!items.length) { toast(all.length ? 'Those files are already in Cloud.' : 'No sound files there.'); return; }
    if (!confirm(`Add ${items.length.toLocaleString()} file${items.length === 1 ? '' : 's'} to Cloud? Everyone on EP Music will be able to use ${items.length === 1 ? 'it' : 'them'}.`)) return;
    up.total = items.length; renderFiles();
    await cloudUpload(items, up);
    toast(up.stop ? 'Upload stopped. Add the same files again to go on.' : `Added ${up.total.toLocaleString()} file${up.total === 1 ? '' : 's'} to Cloud${bad ? `, skipped ${bad}` : ''}.${items.some((x) => DRUMS.includes(soundCat(x.n, x.d))) ? ' Drums are in + › Drums.' : ''}`);
  } catch (e) { console.error('cloud upload', e); toast('Upload stopped. Add the same files again to go on.'); }
  finally { removeEventListener('beforeunload', warn); CLOUD.up = null; renderFiles(); }
}
/* Pours the files into one long byte stream, cut into chunks. A file is listed once every chunk up to its end is stored,
   so an upload that breaks keeps what is done and the next try only sends the rest. */
async function cloudUpload(items, up) {
  const pack = (uid() + uid()).padEnd(8, '0').slice(0, 16), CH = CLOUD.chunk;
  let buf = [], size = 0, at = 0, n = 0, failed = null, saved = 0;
  const placed = [], stored = new Set(), live = new Set();
  const flush = async (last) => {
    let k = 0; while (stored.has(k)) k++;
    const end = last ? Infinity : k * CH; let i = saved; while (i < placed.length && placed[i].o + placed[i].c <= end) i++;
    if (i === saved) return;
    await cloudJson({ action: 'add', files: placed.slice(saved, i) }); saved = i;
    up.done = i; renderFiles();
  };
  const send = async (k, body) => {
    for (let t = 0; ; t++) {
      try { await cloudReq(`?pack=${pack}&n=${k}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body }); stored.add(k); break; }
      catch (e) { if (t >= 3 || (e.status >= 400 && e.status < 500)) throw e; await new Promise((ok) => setTimeout(ok, 1000 * 2 ** t)); }
    }
    let c = 0; while (stored.has(c)) c++;
    up.done = Math.max(up.done, placed.filter((f) => f.o + f.c <= c * CH).length); cloudProgress();
  };
  const cut = async (len) => {
    const all = new Blob(buf), k = n++; buf = [all.slice(len)]; size -= len;
    const p = send(k, all.slice(0, len)).catch((e) => { failed = failed || e; }).finally(() => live.delete(p)); live.add(p);
    if (live.size >= 3) await Promise.race(live);
  };
  for (const it of items) {
    if (failed || up.stop) break;
    if (it.file) {
      it.data = await new Response(it.file.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob(); it.m = 8;
      if (it.data.size >= it.s) { it.data = it.file; it.m = 0; }
      it.c = it.data.size;
    }
    placed.push({ n: it.n, d: it.d, p: pack, o: at, c: it.c, s: it.s, m: it.m });
    buf.push(it.data); size += it.c; at += it.c;
    while (size >= CH && !failed) { await cut(CH); if (n % 12 === 0 && !failed) await flush(); }
  }
  if (size && !failed) await cut(size);
  await Promise.all(live);
  await flush(!failed);
  if (failed) throw failed;
}
function cloudProgress() {
  const u = CLOUD.up, el = $('#fpUp'); if (!u || !el) return;
  el.querySelector('span').textContent = u.total ? `Uploading ${u.done.toLocaleString()} / ${u.total.toLocaleString()}` : 'Reading files';
  el.style.setProperty('--p', `${u.total ? (u.done / u.total) * 100 : 0}%`);
}

/* ---------- delete ---------- */
function cloudMenu(tile, en) {
  closePlugMenu(); if (CLOUD.up) { toast('Wait for the current upload to finish.'); return; } // the upload is still writing this list
  const same = CLOUD.files.filter((f) => f.p === en.cloud.p), items = [{ id: 'one', letter: '1', name: 'Delete', desc: 'Remove it from Cloud for everyone' }];
  if (same.length > 1) items.push({ id: 'all', letter: String(same.length > 999 ? '1k' : same.length), name: `Delete all ${same.length.toLocaleString()}`, desc: 'Every file added in the same upload' });
  popMenu(tile, baseName(en.name), items, async (k) => {
    const files = k === 'all' ? same : [en.cloud];
    if (!confirm(k === 'all' ? `Delete ${files.length.toLocaleString()} files from Cloud for everyone?` : `Delete “${en.name}” from Cloud for everyone?`)) return;
    try { await cloudJson({ action: 'del', files: files.map(({ u, p, o }) => ({ u, p, o })) }); } catch (e) { console.error(e); toast('Couldn’t delete. Check your connection.'); }
    refreshLib();
  });
}
