import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  publicDir: '.assets',
  server: { host: '127.0.0.1', strictPort: true, port: 4640 },
  preview: { host: '127.0.0.1', strictPort: true, port: 4640 },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 600, sourcemap: false },
})
