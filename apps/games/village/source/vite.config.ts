import { defineConfig } from 'vite';

// SINGLE=1 => one JS bundle (used to make a single self-contained HTML file)
const single = process.env.SINGLE === '1';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    outDir: single ? 'dist-single' : 'dist',
    assetsInlineLimit: single ? 100_000_000 : 4096,
    rollupOptions: single ? { output: { inlineDynamicImports: true } } : undefined,
  },
  test: { environment: 'node' },
} as any);
