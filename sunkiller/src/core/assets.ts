import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const loader = new GLTFLoader(), BASE = import.meta.env.BASE_URL;
export const url = (p: string) => (/^(https?:|\/@|blob:|data:)/.test(p) ? p : BASE + p);
export interface Glb { scene: THREE.Group; textures: Record<string, THREE.Texture>; extras: any; parser: any; animations: THREE.AnimationClip[] }
export const progress = { done: 0, total: 0, on: () => {} };
const track = <T,>(p: Promise<T>) => { progress.total++; progress.on(); return p.finally(() => { progress.done++; progress.on(); }); };
/** two lighter versions of every person and creature (chars/lod.bin, made by tools/chars/lod.mjs): triangle lists that share their points. Without the file, or when somebody has changed since it was made, they are simply always drawn in full */
type Folk = Promise<{ head: Record<string, { nv: number; ni: number; lods: [number, number][] }>; data: Uint16Array } | null>; let folk: Folk | null = null;
const folkBook = (): Folk => (folk ??= fetch(url('chars/lod.bin')).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => { const n = new Uint32Array(b, 0, 1)[0]; return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), data: new Uint16Array(b, 4 + n) }; }).catch(() => null));
/** all three lists one after the other in one buffer. `userData.runs` = where each begins and how long it is; which one is drawn is told by the draw range (world/lod.ts) */
async function lighter(p: string, root: THREE.Object3D) {
  const b = await folkBook(); if (!b) return; root.traverse((x: any) => {
    const r = x.isMesh ? b.head[`${p}/${x.name}`] : undefined, g = x.geometry; if (!r || !g.index || g.attributes.position.count !== r.nv || g.index.count !== r.ni) return; const runs: [number, number][] = [[0, r.ni]]; let n = r.ni; for (const [o, k] of r.lods) if (o < 0) runs.push([0, r.ni]); else { runs.push([n, k]); n += k; }
    const u = new (r.nv > 65535 ? Uint32Array : Uint16Array)(n); u.set(g.index.array); r.lods.forEach(([o, k], i) => { if (o >= 0) u.set(b.data.subarray(o, o + k), runs[i + 1][0]); }); g.setIndex(new THREE.BufferAttribute(u, 1)); g.userData.runs = runs; g.setDrawRange(0, r.ni);
  });
}
export const loadGlb = (p: string): Promise<Glb> => track((async () => {
  const buf = await (await fetch(url(p))).arrayBuffer(), g = await loader.parseAsync(buf, ''), ex = (g.scene.userData ?? {}) as any, textures: Record<string, THREE.Texture> = {};
  for (const [k, i] of Object.entries(ex.extraTextures ?? {})) { const t = (await g.parser.getDependency('texture', i as number)) as THREE.Texture; t.colorSpace = k.endsWith('_emi') ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; textures[k] = t; }
  if (/^(chars|giants)\//.test(p)) await lighter(p.slice(0, -4), g.scene); return { scene: g.scene as any, textures, extras: ex, parser: g.parser, animations: g.animations as any };
})());
export const loadBin = (p: string) => track(fetch(url(p)).then((r) => { if (!r.ok) throw new Error(p + ' ' + r.status); return r.arrayBuffer(); }));
export const loadJson = <T,>(p: string): Promise<T> => track(fetch(url(p)).then((r) => r.json()));
