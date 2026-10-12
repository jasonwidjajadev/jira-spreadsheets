import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    tsconfigPaths: true,
  },
  // @atlaskit/icon/core/* only ships CommonJS, and because this package is
  // "type": "module" Vite 8 hands back { default: Icon } instead of Icon for a
  // default import, which crashes React. This restores the old interop.
  legacy: {
    inconsistentCjsInterop: true,
  },
  server: {
    port: 5173,
    strictPort: true,
    host: 'localhost',
  },
})