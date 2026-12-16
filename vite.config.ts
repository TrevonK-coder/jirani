import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the build also works when hosted under a sub-path.
export default defineConfig({
  base: './',
  // The map engine (MapLibre) is one ~1 MB chunk, loaded only when a map is shown.
  build: { chunkSizeWarningLimit: 1200 },
  plugins: [react()],
})
