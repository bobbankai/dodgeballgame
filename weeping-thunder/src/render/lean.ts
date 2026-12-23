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
/** WebGPU allows the ordinary shadow look-up only where every pixel goes the same way. Shadow maps have no smaller copies to choose from, so the one that never asks gives the same answer anywhere. */
export function branching(r: THREE.WebGPURenderer) {
  const B = r.backend as any; if (!B.isWebGPUBackend || B.branching) return; B.branching = true; const make = B.createNodeBuilder.bind(B);
  B.createNodeBuilder = (o: any, q: any) => { const b = make(o, q), was = b.generateTextureCompare; b.generateTextureCompare = function (...a: any[]) { return was.apply(this, a).replace('textureSampleCompare(', 'textureSampleCompareLevel('); }; return b; };
}
/** It will never be moved again. */
/** How many dots a far thing may be out by, drawn with fewer triangles. */ export const MISS = .35;
export const still = (o: THREE.Object3D) => { o.updateMatrix(); o.matrixAutoUpdate = false; };
