import { defineConfig } from 'vite';

// Relative base './' works seamlessly on both GitHub Pages repository subpaths
// (https://<user>.github.io/<repo>/) and custom domains (https://example.com/).
// Override with VITE_BASE='/' if you specifically need root-absolute paths.
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
