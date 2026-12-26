import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const loader = new GLTFLoader(), BASE = import.meta.env.BASE_URL;
export const url = (p: string) => (/^(https?:|\/@|blob:|data:)/.test(p) ? p : BASE + p);
export interface Glb { scene: THREE.Group; textures: Record<string, THREE.Texture>; extras: any; parser: any; animations: THREE.AnimationClip[] }
export const progress = { done: 0, total: 0, on: () => {} };
const track = <T,>(p: Promise<T>) => { progress.total++; progress.on(); return p.finally(() => { progress.done++; progress.on(); }); };
export const loadGlb = (p: string): Promise<Glb> => track((async () => {
  const buf = await (await fetch(url(p))).arrayBuffer(), g = await loader.parseAsync(buf, ''), ex = (g.scene.userData ?? {}) as any, textures: Record<string, THREE.Texture> = {};
  for (const [k, i] of Object.entries(ex.extraTextures ?? {})) { const t = (await g.parser.getDependency('texture', i as number)) as THREE.Texture; t.colorSpace = k.endsWith('_emi') ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; textures[k] = t; }
  return { scene: g.scene as any, textures, extras: ex, parser: g.parser, animations: g.animations as any };
})());
export const loadBin = (p: string) => track(fetch(url(p)).then((r) => { if (!r.ok) throw new Error(p + ' ' + r.status); return r.arrayBuffer(); }));
export const loadJson = <T,>(p: string): Promise<T> => track(fetch(url(p)).then((r) => r.json()));
