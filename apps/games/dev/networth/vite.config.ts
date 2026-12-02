import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 빌드 결과는 apps/games/networth 로 (정적 호스팅, whygames.eunupark.com/networth/)
export default defineConfig({
  base: "/networth/",
  plugins: [react()],
  build: { outDir: "../../networth", emptyOutDir: true },
  server: {
    port: 5173,
    // 로컬 개발: Express(server/index.ts)가 배포용 함수와 같은 경로를 흉내 냄
    proxy: { "/api": "http://localhost:8787" },
  },
});
