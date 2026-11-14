import { defineConfig } from 'vite';

// 빌드 결과는 저장소 루트의 /servicewar 로 (정적 호스팅)
export default defineConfig({
  base: './',
  build: { outDir: '../../servicewar', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
});
