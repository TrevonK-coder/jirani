import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const page = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// base './' so the build also works when hosted under a sub-path.
// Two apps from one codebase: Jirani (index.html) and Jirani Nipeleke rides (nipeleke.html).
export default defineConfig({
  base: './',
  build: {
    // Older Android phones: many in Kenya run a web engine from 2021 or before.
    target: ['chrome87', 'safari14'],
    // The map engine (MapLibre) is one ~1 MB chunk, loaded only when a map is shown.
    chunkSizeWarningLimit: 1200,
    rollupOptions: { input: { main: page('./index.html'), nipeleke: page('./nipeleke.html') } },
  },
  plugins: [react()],
})
