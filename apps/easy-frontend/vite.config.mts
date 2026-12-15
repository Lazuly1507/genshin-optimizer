import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '',
  root: __dirname,
  cacheDir: '../../node_modules/.vite/apps/easy-frontend',
  server: { port: 4201, host: 'localhost' },
  preview: { port: 4301, host: 'localhost' },
  plugins: [react()],
  build: {
    outDir: '../../dist/apps/easy-frontend',
    reportCompressedSize: true,
  },
  test: {
    watch: false,
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})
