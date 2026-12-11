// Inlines the single JS bundle + CSS into dist-single/red-border-village.html (one file, runs offline except web font)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const dir = 'dist-single';
let html = readFileSync(`${dir}/index.html`, 'utf8');
const assets = readdirSync(`${dir}/assets`);
for (const f of assets.filter((a) => a.endsWith('.css'))) {
  const css = readFileSync(`${dir}/assets/${f}`, 'utf8');
  html = html.replace(new RegExp(`<link rel="stylesheet"[^>]*${f}[^>]*>`), `<style>${css}</style>`);
}
for (const f of assets.filter((a) => a.endsWith('.js'))) {
  const js = readFileSync(`${dir}/assets/${f}`, 'utf8').replace(/<\/script/g, '<\\/script').replace(/\uFFFD/g, '\\uFFFD');
  html = html.replace(new RegExp(`<script type="module" crossorigin src="[^"]*${f}"></script>`), () => `<script type="module">${js}</script>`);
}
writeFileSync(`${dir}/red-border-village.html`, html);
console.log('wrote', `${dir}/red-border-village.html`, (html.length / 1024).toFixed(0) + ' KB');

// content-only variant (no doctype/html/head/body wrappers) for hosts that wrap the page themselves
const body = html
  .replace(/<!doctype html>/i, '')
  .replace(/<\/?html[^>]*>/gi, '')
  .replace(/<\/?head>/gi, '')
  .replace(/<\/?body>/gi, '')
  .replace(/<meta charset[^>]*>/i, '')
  .replace(/<meta name="viewport"[^>]*>/i, '');
writeFileSync(`${dir}/red-border-village-embed.html`, body.trim() + '\n');
console.log('wrote', `${dir}/red-border-village-embed.html`);
