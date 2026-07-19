import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { whyhotApiPlugin } from './server/apiPlugin.js'

const trendsProxy = {
  // 브라우저 CORS를 피하기 위해 Google Trends RSS를 개발/프리뷰 서버가 중계한다.
  '/api/trends': {
    target: 'https://trends.google.com',
    changeOrigin: true,
    rewrite: (path) => {
      const url = new URL(path, 'http://localhost')
      const geo = url.searchParams.get('geo') || 'KR'
      return `/trending/rss?geo=${geo}`
    },
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), whyhotApiPlugin()],
  server: {
    proxy: trendsProxy,
  },
  preview: {
    proxy: trendsProxy,
  },
})
