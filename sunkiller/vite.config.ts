import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  root: import.meta.dirname,
  // relative paths, so the built game runs from any address, folder or zip
  base: './',
  publicDir: 'public',
  server: { port: 5199, strictPort: true, hmr: false /* several tools photograph pages while files change */, fs: { allow: ['..', '/tmp/claude-0'] } },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: command === 'build' ? 'index.html' : undefined },
  },
}));
