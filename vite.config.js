import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Dev tenancy fix:
 * - If you run frontend on localhost:5173, browser sends Host=localhost
 * - Backend resolves tenant by Host, so it may 404
 *
 * Solution:
 * - Use Vite proxy so /api requests go to a tenant host (demo.local) with changeOrigin=true
 * - Set VITE_API_URL=/api in .env for dev
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        secure: false,
        configure: (proxy, _options) => {
          proxy.on('proxyReq', (proxyReq, req, _res) => {
            // Set Host header for tenant resolution
            proxyReq.setHeader('Host', 'beauty.local');
          });
        },
      },
    },
  },
})
