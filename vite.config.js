import { defineConfig } from 'vite';

// base './' so the build works from an itch.io subfolder
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
