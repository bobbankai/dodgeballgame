import { defineConfig } from 'vite'; import { createHash } from 'node:crypto'; import { readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'; import { deflateSync } from 'node:zlib';
const all = (dir: string) => (readdirSync(dir, { recursive: true, withFileTypes: true }) as any[]).filter(f => f.isFile()).map(f => `${f.parentPath}/${f.name}`.replace(/\\/g, '/'));
/** A short stamp for every file the game downloads, so a changed file has a new address and an unchanged one stays cached. */
const stamps = () => Object.fromEntries(all('public').filter(p => !/\/_raw_/.test(p)).map(p => [p.replace(/^public\//, ''), createHash('sha1').update(readFileSync(p)).digest('hex').slice(0, 8)]));
/** Most hosts send models and motion as they are, though they would shrink by half. So they are squeezed here, marked "WTZ1", and opened by core/net.ts. */
const squeeze = () => { let dir = 'dist'; return { name: 'squeeze', apply: 'build' as const, configResolved(c: any) { dir = c.build.outDir; }, closeBundle() { for (const p of all(dir)) { if (/\/_raw_/.test(p)) { rmSync(p); continue; } if (!/\.(glb|bin)$/.test(p)) continue; const b = readFileSync(p); if (b.toString('latin1', 0, 4) === 'WTZ1') continue; const z = deflateSync(b, { level: 9 }); if (z.length < b.length * .9) writeFileSync(p, Buffer.concat([Buffer.from('WTZ1'), z])); } } }; };
export default defineConfig(({ command }) => ({
  define: { __FILES__: JSON.stringify(command === 'build' ? stamps() : {}) }, plugins: [squeeze()],
  base: './', optimizeDeps: { include: ['three', 'three/webgpu', 'three/tsl', 'three/addons/loaders/GLTFLoader.js', 'three/addons/utils/SkeletonUtils.js', 'three/addons/utils/BufferGeometryUtils.js', 'three-mesh-bvh'] },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  server: { host: '127.0.0.1', port: 5180, hmr: false, watch: { ignored: ['**/tools/**', '**/raw/**'] } },
}));
