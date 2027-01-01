import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// SINGLE=1 => one JS bundle (used to make a single self-contained HTML file)
const single = process.env.SINGLE === '1';

export default defineConfig({
  base: './',
  // the person is shared with EP World (apps/world/js/low), which has no node_modules of its own
  resolve: { alias: [{ find: /^three$/, replacement: fileURLToPath(new URL('./node_modules/three/build/three.module.js', import.meta.url)) }] },
  server: { fs: { allow: ['../../../..'] } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    outDir: single ? 'dist-single' : 'dist',
    assetsInlineLimit: single ? 100_000_000 : 4096,
    rollupOptions: single ? { output: { inlineDynamicImports: true } } : undefined,
  },
  test: { environment: 'node' },
} as any);
