import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // react-draggable (used by react-grid-layout) reads `process.env.DRAGGABLE_DEBUG`
  // at runtime, but Vite doesn't polyfill Node's `process` in the browser.
  // Without this, dragging throws "process is not defined" and silently breaks.
  define: {
    'process.env': {},
  },
})
