import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the build also works when hosted under a sub-path.
export default defineConfig({
  base: './',
  plugins: [react()],
})
