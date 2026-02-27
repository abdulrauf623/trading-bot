import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Forward /api/* to the Next.js long-term-evaluator backend.
      // The backend proxy quote route (/api/proxy/quote?symbol=X) keeps Alpaca
      // credentials server-side and deduplicates quote fetches via DB cache.
      '/api': {
        target: process.env.VITE_API_BASE_URL || 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
