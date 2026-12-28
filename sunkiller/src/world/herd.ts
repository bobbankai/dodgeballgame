// Many of the same thing standing about: every single one is drawn in the version that fits how far away it is, and none that stands outside the picture.
// The chosen ones are copied into three lists (near, further off, far), so it takes three draws however many there are, and only when the lens has
// moved or turned a little. What stands behind the lens may still throw a shadow into the picture: for the shadows there are complete lists of their own (kit.ts).
import * as THREE from 'three/webgpu';
import { ends, onView, showing } from './lod';

export interface HerdOpts { name: string; /** the thing itself. Its triangles come in up to three versions, one list behind the other; `runs` says where each begins and how long it is */ geo: THREE.BufferGeometry; runs: [number, number][]; mat: THREE.Material; ms: THREE.Matrix4[]; cols: THREE.Color[]; /** it moves in the wind: metres it may leave its place */ slack?: number }
/** metres from the thing itself at which its first and second lighter version take over */ const FROM = [16, 44];
const eye = new THREE.Vector3(), ahead = new THREE.Vector3(), c = new THREE.Vector3(), both = new THREE.Matrix4(), cone = new THREE.Frustum(), at = new THREE.Matrix4();
export class Herd {
  meshes: THREE.InstancedMesh[] = []; n: number; private P: Float32Array; private M: Float32Array; private C: Float32Array; private K: Uint8Array; private was = new THREE.Vector3(1e9, 0, 0); private then = new THREE.Vector3(); private lens = 0; private all = false;
  constructor(parent: THREE.Object3D, o: HerdOpts) {
    const n = (this.n = o.ms.length); this.P = new Float32Array(n * 4); this.M = new Float32Array(n * 16); this.C = new Float32Array(n * 3); this.K = new Uint8Array(n); if (!o.geo.boundingSphere) o.geo.computeBoundingSphere(); const b = o.geo.boundingSphere!; parent.updateWorldMatrix(true, false);
    o.ms.forEach((m, i) => { m.toArray(this.M, i * 16); o.cols[i].toArray(this.C, i * 3); at.multiplyMatrices(parent.matrixWorld, m); c.copy(b.center).applyMatrix4(at).toArray(this.P, i * 4); this.P[i * 4 + 3] = b.radius * at.getMaxScaleOnAxis() + (o.slack ?? 0); });
    const runs = o.runs.length > 1 && o.runs[2][1] < o.runs[0][1] * 0.95 ? o.runs : o.runs.slice(0, 1); runs.forEach((r, k) => {
      const g = new THREE.BufferGeometry(); for (const a in o.geo.attributes) g.setAttribute(a, o.geo.attributes[a]); g.setIndex(o.geo.index); g.setDrawRange(r[0], r[1]); g.boundingSphere = b.clone();
      const m = new THREE.InstancedMesh(g, o.mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); m.name = o.name + ['', ' further', ' far'][k]; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; m.visible = false; parent.add(m); this.meshes.push(m);
    }); ends.set(this.meshes[0], onView((cam, z) => this.look(cam, z)));
  }
  /** choose again, if the lens is not where it was */
  private look(cam: THREE.PerspectiveCamera, z: number) {
    const e = cam.matrixWorld.elements, all = showing(); eye.set(e[12], e[13], e[14]); ahead.set(-e[8], -e[9], -e[10]); if (all === this.all && Math.abs(z / this.lens - 1) < 0.02 && eye.distanceToSquared(this.was) < 0.25 && ahead.dot(this.then) > 0.9986) return; this.all = all; this.lens = z; this.was.copy(eye); this.then.copy(ahead);
    cone.setFromProjectionMatrix(both.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem); const p = cone.planes, { P, K, M, C, meshes, n } = this, L = meshes.length, num = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const x = P[i * 4], y = P[i * 4 + 1], w = P[i * 4 + 2], r = P[i * 4 + 3], dx = x - eye.x, dy = y - eye.y, dz = w - eye.z, D = Math.sqrt(dx * dx + dy * dy + dz * dz), away = -(r + 0.6 + 0.06 * D); let out = false; if (!all) for (let k = 0; k < 4; k++) { const q = p[k].normal; if (q.x * x + q.y * y + q.z * w + p[k].constant < away) { out = true; break; } } if (out) continue;
      const d = Math.max(0, D - r) * z; let k = d > FROM[1] ? 2 : d > FROM[0] ? 1 : 0; if (k < K[i] && d > FROM[k] * 0.92) k = K[i]; if (k >= L) k = L - 1; K[i] = k; const m = meshes[k], j = num[k]++; const A = m.instanceMatrix.array as Float32Array, B = m.instanceColor!.array as Float32Array; for (let q = 0; q < 16; q++) A[j * 16 + q] = M[i * 16 + q]; B[j * 3] = C[i * 3]; B[j * 3 + 1] = C[i * 3 + 1]; B[j * 3 + 2] = C[i * 3 + 2];
    }
    for (let k = 0; k < L; k++) { const m = meshes[k], a = m.instanceMatrix, b = m.instanceColor!; if (all && !num[k]) { a.array.set(M.subarray(0, 16)); num[k] = 1; } m.visible = num[k] > 0; m.count = num[k]; if (!num[k]) continue; a.clearUpdateRanges(); a.addUpdateRange(0, num[k] * 16); a.needsUpdate = true; b.clearUpdateRanges(); b.addUpdateRange(0, num[k] * 3); b.needsUpdate = true; }
  }
}
