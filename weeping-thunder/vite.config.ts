import { defineConfig } from 'vite'; import { createHash } from 'node:crypto'; import { readdirSync, readFileSync } from 'node:fs';
/** A short stamp for every file the game downloads, so a changed file has a new address and an unchanged one stays cached. */
const stamps = () => Object.fromEntries((readdirSync('public', { recursive: true, withFileTypes: true }) as any[]).filter(f => f.isFile() && !f.name.startsWith('_raw_')).map(f => { const p = `${f.parentPath}/${f.name}`.replace(/\\/g, '/'); return [p.replace(/^public\//, ''), createHash('sha1').update(readFileSync(p)).digest('hex').slice(0, 8)]; }));
export default defineConfig(({ command }) => ({
  define: { __FILES__: JSON.stringify(command === 'build' ? stamps() : {}) },
  base: './', optimizeDeps: { include: ['three', 'three/webgpu', 'three/tsl', 'three/addons/loaders/GLTFLoader.js', 'three/addons/utils/SkeletonUtils.js', 'three/addons/utils/BufferGeometryUtils.js', 'three-mesh-bvh'] },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  server: { host: '127.0.0.1', port: 5180, hmr: false, watch: { ignored: ['**/tools/**', '**/raw/**'] } },
}));
