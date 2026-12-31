// The real app code as one script for jsdom, talking to the stand-in server. Maps are left out (no WebGL).
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
export default defineConfig({
  root: here('../..'),
  logLevel: 'warn',
  define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://127.0.0.1:5599'), 'process.env.NODE_ENV': '"development"' },
  plugins: [
    react(),
    { name: 'no-maps', enforce: 'pre', load: (id) => (id.endsWith('/src/ui/maps.tsx') ? 'const N=()=>null; export const RouteMap=N, ShopsMap=N, PinPicker=N, SpotMap=N' : null) },
  ],
  build: {
    outDir: here('./.build'),
    emptyOutDir: true,
    minify: false,
    copyPublicDir: false,
    lib: { entry: here('../../src/main.tsx'), formats: ['iife'], name: 'Jirani', fileName: () => 'app.js' },
  },
})
