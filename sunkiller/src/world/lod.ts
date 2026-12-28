// Far things are drawn with fewer triangles. Every piece has two lighter versions that share its points (world/lod.bin, made by
// tools/world/lod.mjs); a chunk keeps all three triangle lists one after the other and says each frame which stretch to draw.
import * as THREE from 'three/webgpu';
import { loadBin } from '../core/assets';
interface Row { nv: number; ni: number; lods: [number, number][] }
let book: Promise<Map<string, { s: Row | null; l: Row | null }>> | null = null, data: Uint16Array;
/** read the lists once. Without the file, or when a piece has changed since it was made, things are simply drawn in full */
export const lodBook = () => (book ??= loadBin('world/lod.bin').then((b) => { const n = new Uint32Array(b, 0, 1)[0], j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); data = new Uint16Array(b, 4 + n); return new Map(Object.entries(j)) as any; }).catch(() => new Map()));
export async function lodsOf(name: string, part: 's' | 'l', nv: number, ni: number): Promise<Uint16Array[] | undefined> { const r = (await lodBook()).get(name)?.[part]; return r && r.nv === nv && r.ni === ni ? r.lods.map(([o, n]: [number, number]) => data.subarray(o, o + n)) : undefined; }

interface Far { mesh: THREE.Mesh; at: THREE.Vector3; r: number; runs: [number, number][]; k: number }
const all = new Map<THREE.Mesh, Far>(), v = new THREE.Vector3();
/** metres from the edge of a chunk at which the first and second lighter version take over, seen through an ordinary lens */ const FROM = [20, 52];
export function addLod(mesh: THREE.Mesh, runs: [number, number][], at: THREE.Vector3, r: number) { mesh.geometry.setDrawRange(runs[0][0], runs[0][1]); if (runs.length > 1 && runs[2][1] < runs[0][1] * 0.95) all.set(mesh, { mesh, at: at.clone(), r, runs, k: 0 }); }
export function dropLod(root: THREE.Object3D) { root.traverse((o) => { all.delete(o as THREE.Mesh); }); }
/** everything in this version, whatever the distance. The answer puts it back */
export function allLods(k: number) { for (const f of all.values()) f.mesh.geometry.setDrawRange(f.runs[k][0], f.runs[k][1]); return () => { for (const f of all.values()) f.mesh.geometry.setDrawRange(f.runs[f.k][0], f.runs[f.k][1]); }; }
const views = new Set<(cam: THREE.PerspectiveCamera) => void>();
/** called once a frame, before drawing, with the camera as it will be. Returns the way to stop it */ export const onView = (f: (cam: THREE.PerspectiveCamera) => void) => { views.add(f); return () => { views.delete(f); }; };
/** once a frame, before drawing. `q` below 1 changes over sooner */
export function pickLod(cam: THREE.PerspectiveCamera, q = 1) {
  const z = Math.tan((cam.fov * Math.PI) / 360) / 0.52 / q; cam.getWorldPosition(v); for (const f of views) f(cam);
  for (const f of all.values()) { const d = Math.max(0, v.distanceTo(f.at) - f.r) * z; let k = d > FROM[1] ? 2 : d > FROM[0] ? 1 : 0; if (k < f.k && d > FROM[k] * 0.92) k = f.k; if (k !== f.k) { f.k = k; f.mesh.geometry.setDrawRange(f.runs[k][0], f.runs[k][1]); } }
}
