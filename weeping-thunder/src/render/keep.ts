// What the renderer remembers. three.js keeps a record of every mesh it has ever drawn, with its shapes and textures, until somebody says the mesh is gone; and it throws a shader away with the last thing that wore it, only to build it again for the next.
// Here things that leave are forgotten at once, and shaders everybody shares are kept.
import type * as THREE from 'three/webgpu';
/** Say that these meshes will not be drawn again. (If one returns after all, the renderer simply learns it anew.) */
export function forget(o: THREE.Object3D, shapes = true) { o.traverse((m: any) => { if (!m.isMesh && !m.isPoints && !m.isLine) return; if (shapes) m.geometry?.dispose(); m.dispatchEvent({ type: 'dispose' }); }); }
/** The pixels of a picture that never changes are only needed until the graphics chip has them. */
export function handOver<T extends THREE.Texture>(t: T): T {
  t.onUpdate = () => { setTimeout(() => { const s = t.source as any, im = s.data; if (!im || im.gone) return; if (typeof im.close === 'function') { s.data = { width: im.width, height: im.height, gone: true }; im.close(); } else if (im.data) { im.data = null; im.gone = true; } else if (im instanceof HTMLImageElement) s.data = { width: im.width, height: im.height, gone: true }; }, 60); }; return t;
}
/** A material that outlives whatever wears it. */
export function shared<T extends THREE.Material>(m: T): T { m.userData.shared = true; return m; }
export function keepShaders(r: THREE.WebGPURenderer) {
  const P = (r as any)._pipelines, N = (r as any)._nodes; if (typeof P?._releasePipeline !== 'function' || typeof N?.delete !== 'function') return;
  P._releasePipeline = () => {}; P._releaseProgram = () => {}; const del = N.delete.bind(N);
  N.delete = (o: any) => { if (o?.isRenderObject && o.material?.userData?.shared) { const s = N.get(o).nodeBuilderState; if (s && s.usedTimes === 1) s.usedTimes = 2; } return del(o); };
}
