// The same picture for less work. three.js is made for anything; what is done here holds only for this game, and says why.
import * as THREE from 'three/webgpu';
const plain = THREE.Object3D.prototype.updateMatrixWorld;
/** Where everything stands, worked out once a frame. three would do it anew for every picture it draws of the world (shadows, mirror, the view), down to the
 *  last joint of every hidden after-image, and for every wall. Whoever has `userData.rests` costs nothing while hidden; what has `matrixAutoUpdate` off is
 *  known to stand still. A scene that is walked here has `matrixWorldAutoUpdate` off, so that three leaves it alone. */
export function settle(o: THREE.Object3D, moved = false) {
  if (!o.visible && o.userData.rests) return; if (o.updateMatrixWorld !== plain) { o.updateMatrixWorld(moved); return; } // skinned bodies, and things that hang
  if (o.parent) { if (o.matrixAutoUpdate) { o.matrix.compose(o.position, o.quaternion, o.scale); moved = true; } if (moved || o.matrixWorldNeedsUpdate) { o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); o.matrixWorldNeedsUpdate = false; moved = true; } }
  const C = o.children; for (let i = 0, n = C.length; i < n; i++) settle(C[i], moved);
}
/** What the screen itself needs: nothing but colour. The world is drawn into pictures of our own first, so a depth buffer and a see-through screen would only be cleared and mixed for nothing. */
export const SCREEN = { antialias: false, depth: false, stencil: false, alpha: false };
/** Four samples a pixel are needed only until they are averaged. Said so, the chip never writes them to memory at all (about 100 MB a frame on a phone). */
export const BRIEF = { resolveDepthBuffer: false, storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false, storeMultisampledStencilBuffer: false };
/** Dear things that lie behind are drawn last: what is hidden then is never worked out. The dome of the sky has to stand behind all there is (the sea reaches out 700 m). */
export const BEHIND = { ground: 8, sky: 10, dome: 860 };
/** WebGPU allows the ordinary shadow look-up only where every pixel goes the same way, and never while corners are placed. Shadow maps have no smaller copies to choose from, so the one that never asks gives the same answer anywhere. */
export function branching(r: THREE.WebGPURenderer) {
  const B = r.backend as any; if (B.branching) return; B.branching = true; const make = B.createNodeBuilder.bind(B);
  B.createNodeBuilder = (o: any, q: any) => { const b = make(o, q), was = b.generateTextureCompare; b.generateTextureCompare = function (...a: any[]) { return was.call(this, a[0], a[1], a[2], a[3], a[4], a[5], 'fragment').replace('textureSampleCompare(', 'textureSampleCompareLevel('); }; return b; };
}
/** Everything the chip is told goes to it in one letter instead of twenty-six: in Safari each one is a trip to another process, and the chip starts anew with every letter. Only for passes that do not
 *  need the same shared numbers at different values, since those are all delivered before the letter is read (shadows, mirror and the view each look from somewhere else, so each has a letter of its own). */
export type Go = { open(): void; close(): void };
export function oneGo(r: THREE.WebGPURenderer): Go {
  const B = r.backend as any; if (!B.isWebGPUBackend) return { open() {}, close() {} }; if (B.go) return B.go; const D = B.device, Q = D.queue, make = D.createCommandEncoder.bind(D), send = Q.submit.bind(Q), held = {}; let on = false, inside = false, E: any = null, done: any = null;
  D.createCommandEncoder = (d: any) => { if (!on || inside) return make(d); /* a picture that arrives while things are being drawn makes its smaller copies at once, before them */ if (!E) { E = make({ label: 'frame' }); done = E.finish.bind(E); E.finish = () => held; const begin = E.beginRenderPass.bind(E); E.beginRenderPass = (x: any) => { const p = begin(x), end = p.end.bind(p); inside = true; p.end = () => { inside = false; end(); }; return p; }; } return E; }; Q.submit = (L: any[]) => { const l = [...L].filter(x => x !== held); if (l.length) send(l); };
  return B.go = { open() { on = true; }, close() { on = inside = false; if (E) { E = null; send([done()]); } } };
}
/** The fourth number of the finished picture says how near things are. What is laid over it (rain, sparks, light) leaves that number alone. */
export function veiling(r: THREE.WebGPURenderer, over: (o: any) => boolean) { const P = (r.backend as any).pipelineUtils; if (!(r.backend as any).isWebGPUBackend || P.veiling) return; P.veiling = true; const make = P.createRenderPipeline.bind(P), mask = P._getColorWriteMask.bind(P); let v = false; P.createRenderPipeline = (o: any, ps: any) => { v = over(o); try { return make(o, ps); } finally { v = false; } }; P._getColorWriteMask = (m: any) => v ? 7 : mask(m); }
/** How many dots a far thing may be out by, drawn with fewer triangles. */ export const MISS = .35;
/** It will never be moved again. */
export const still = (o: THREE.Object3D) => { o.updateMatrix(); o.matrixAutoUpdate = false; };
