// Far things are drawn with fewer triangles. Every piece has two lighter versions that share its points (world/lod.bin, made by
// tools/world/lod.mjs); a chunk keeps all three triangle lists one after the other and says each frame which stretch to draw.
import * as THREE from 'three/webgpu';
import { loadBin } from '../core/assets';
interface Row { nv: number; ni: number; lods: [number, number][] }
let book: Promise<Map<string, { s: Row | null; l: Row | null }>> | null = null, data: Uint16Array;
/** read the lists once. Without the file, or when a piece has changed since it was made, things are simply drawn in full */
export const lodBook = () => (book ??= loadBin('world/lod.bin').then((b) => { const n = new Uint32Array(b, 0, 1)[0], j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); data = new Uint16Array(b, 4 + n); return new Map(Object.entries(j)) as any; }).catch(() => new Map()));
export async function lodsOf(name: string, part: 's' | 'l', nv: number, ni: number): Promise<Uint16Array[] | undefined> { const r = (await lodBook()).get(name)?.[part]; return r && r.nv === nv && r.ni === ni ? r.lods.map(([o, n]: [number, number]) => data.subarray(o, o + n)) : undefined; }

interface Far { mesh: THREE.Mesh; /** nothing: wherever it is just now */ at: THREE.Vector3 | null; r: number; runs: [number, number][]; k: number }
const all = new Map<THREE.Mesh, Far>(), v = new THREE.Vector3();
/** metres from the edge of a chunk at which the first and second lighter version take over, seen through an ordinary lens */ export const FROM = [20, 52];
/** what has to be told when a thing leaves for good */ export const ends = new WeakMap<THREE.Object3D, () => void>();
export function addLod(mesh: THREE.Mesh, runs: [number, number][], at: THREE.Vector3 | null, r: number) { mesh.geometry.setDrawRange(runs[0][0], runs[0][1]); if (runs.length > 1 && runs[2][1] < runs[0][1] * 0.95) all.set(mesh, { mesh, at: at?.clone() ?? null, r, runs, k: 0 }); }
export function dropLod(root: THREE.Object3D) { root.traverse((o) => { all.delete(o as THREE.Mesh); ends.get(o)?.(); ends.delete(o); }); }
/** everything in this version, whatever the distance. The answer puts it back */
export function allLods(k: number) { for (const f of all.values()) f.mesh.geometry.setDrawRange(f.runs[k][0], f.runs[k][1]); return () => { for (const f of all.values()) f.mesh.geometry.setDrawRange(f.runs[f.k][0], f.runs[f.k][1]); }; }
// ── people and creatures: their lighter versions come with them (core/assets.ts) ──
interface Folk { parts: THREE.Mesh[]; see: THREE.Object3D[]; far: number; k: number; /** everything they are drawn with, if they may be left out while they are outside the picture */ all: (() => THREE.Object3D[]) | null; hid: [THREE.Object3D, number][] | null; here: boolean }
/** whoever is outside the picture lies on this layer only: no camera but those of the shadows looks at it */ export const UNSEEN = 9;
const folk = new Set<WeakRef<Folk>>(), /* kept alive by whoever it belongs to */ whose = new WeakMap<THREE.Object3D, Folk>(), w = new THREE.Vector3(), c = new THREE.Vector3(), ball = new THREE.Sphere(), cone = new THREE.Frustum(), both = new THREE.Matrix4(); /** metres from the lens at which the first and second lighter version of a person take over */ const AWAY = [4, 13];
const wear = (f: Folk, k: number) => { for (const m of f.parts) { const r = m.geometry.userData.runs[k]; m.geometry.setDrawRange(r[0], r[1]); } };
const back = (f: Folk) => { for (const [m, k] of f.hid!) { m.layers.mask = k; m.userData.fresh = true; } f.hid = null; };
/** `see` = the places on the body (bones) that count for how near somebody is; `far` = how many times bigger than a person; `all` = what is left undrawn while they are outside the picture */
export function addFolk(meshes: THREE.Mesh[], see: THREE.Object3D[], far = 1, all: (() => THREE.Object3D[]) | null = null) { const f: Folk = { parts: meshes.filter((m) => m.geometry.userData.runs), see, far, k: 0, all, hid: null, here: true }; if (!see.length || !meshes.length) return; whose.set(meshes[0], f); folk.add(new WeakRef(f)); }
const each = (g: (f: Folk) => void) => { for (const r of folk) { const f = r.deref(); if (!f) folk.delete(r); else g(f); } };
/** everybody this many versions lighter than they are seen: for shadows and the speed picture, where nobody could tell. The answer puts them back */
export function folkIn(more: number) { each((f) => { if (f.here) wear(f, Math.min(2, f.k + more)); }); return () => each((f) => { if (f.here) wear(f, f.k); }); }
const present = (o: THREE.Object3D) => { let p: THREE.Object3D = o; for (;;) { if (!p.visible) return false; if (!p.parent) return (p as any).isScene === true; p = p.parent; } };
// ── small single things: a bead, a bell, a cage ──
interface Tiny { r: number; k: number; put: [THREE.Object3D, number, boolean][] } const tiny = new Set<WeakRef<THREE.Object3D>>(), tinies = new WeakMap<THREE.Object3D, Tiny>();
/** a thing about `r` metres big, with everything that hangs on it: seen from further off it throws no shadow and has no line round it, and at last it is not drawn at all */
export function small(o: THREE.Object3D, r: number) { if (!tinies.has(o)) tiny.add(new WeakRef(o)); tinies.set(o, { r, k: 0, put: [] }); return o; }
function pickTiny(z: number) {
  for (const q of tiny) {
    const o = q.deref(); if (!o) { tiny.delete(q); continue; } const t = tinies.get(o)!, there = present(o), e = o.matrixWorld.elements, d = (Math.hypot(e[12] - v.x, e[13] - v.y, e[14] - v.z) * z) / t.r; let k = allIn || !there ? 0 : d > 300 ? 2 : d > 75 ? 1 : 0; if (k < t.k && there && !allIn && d > (k ? 300 : 75) * 0.9) k = t.k; if (k === t.k) continue;
    if (t.k) for (const [m, l, s] of t.put) { m.layers.mask = l; m.castShadow = s; } t.k = k; t.put = []; if (k) o.traverse((m: any) => { if (!m.isMesh) return; t.put.push([m, m.layers.mask, m.castShadow]); m.castShadow = false; if (k === 2 || /ink/.test(m.name) || /ink/.test(m.material?.name ?? '')) m.layers.mask = 0; });
  }
}
let allIn = false; /** are they made just now? */ export const showing = () => allIn; /** while the pictures before the curtain are made, everybody is drawn, so that nothing has to be made ready later */ export const everyone = (on: boolean) => { allIn = on; };
/** `q` as below, but counted twice: a small picture needs far less of a person than of a house */
function pickFolk(cam: THREE.PerspectiveCamera, z: number) {
  cone.setFromProjectionMatrix(both.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem); each((f) => {
    f.here = present(f.see[0]); if (!f.here) return; let d = 1e9; c.set(0, 0, 0); for (const b of f.see) { w.setFromMatrixPosition(b.matrixWorld); c.addScaledVector(w, 1 / f.see.length); d = Math.min(d, v.distanceTo(w)); } d *= z / f.far; let k = d > AWAY[1] ? 2 : d > AWAY[0] ? 1 : 0; if (k < f.k && d > AWAY[k] * 0.92) k = f.k; if (k !== f.k) { f.k = k; wear(f, k); }
    if (!f.all) return; const out = !allIn && !cone.intersectsSphere(ball.set(c, 2 * f.far + 0.3)); if (out === !!f.hid) return; if (!out) return back(f); f.hid = []; for (const r of f.all()) r.traverse((o: any) => { if (o.isMesh && o.layers.mask !== 1 << UNSEEN) { f.hid!.push([o, o.layers.mask]); o.layers.set(UNSEEN); } });
  });
}
const views = new Set<(cam: THREE.PerspectiveCamera, z: number) => void>();
/** called once a frame, before drawing, with the camera as it will be and what a metre from it counts as (more through a wide lens and in a small picture). Returns the way to stop it */ export const onView = (f: (cam: THREE.PerspectiveCamera, z: number) => void) => { views.add(f); return () => { views.delete(f); }; };
/** once a frame, before drawing. `q` below 1 changes over sooner */
export function pickLod(cam: THREE.PerspectiveCamera, q = 1) {
  const z = Math.tan((cam.fov * Math.PI) / 360) / 0.52 / q; cam.getWorldPosition(v); for (const f of views) f(cam, z);
  for (const f of all.values()) { const d = Math.max(0, v.distanceTo(f.at ?? w.setFromMatrixPosition(f.mesh.matrixWorld)) - f.r) * z; let k = d > FROM[1] ? 2 : d > FROM[0] ? 1 : 0; if (k < f.k && d > FROM[k] * 0.92) k = f.k; if (k !== f.k) { f.k = k; f.mesh.geometry.setDrawRange(f.runs[k][0], f.runs[k][1]); } }
  pickFolk(cam, z / q); pickTiny(z / q);
}
