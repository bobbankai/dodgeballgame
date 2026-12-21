import { defineConfig } from 'vite';
export default defineConfig({
  base: './', optimizeDeps: { include: ['three', 'three/webgpu', 'three/tsl', 'three/addons/loaders/GLTFLoader.js', 'three/addons/utils/SkeletonUtils.js', 'three/addons/utils/BufferGeometryUtils.js', 'three-mesh-bvh'] },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  server: { host: '127.0.0.1', port: 5180, hmr: false, watch: { ignored: ['**/tools/**', '**/raw/**'] } },
});
