// How open the sky is, everywhere in a place: little of it reaches the foot of a cliff, the space under a bridge or a lane between two houses, and
// what does come in comes from the open side. Worked out once when the place is ready, from the very shapes that stand in it: they are laid
// into a coarse block of boxes, rays go out from every box near a surface, and what they meet on their way is kept for six directions.
// Surfaces read it from one small block of numbers (cel.ts); where nobody has worked anything out, the sky is open.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { dot, float, mix, saturate, uniform, type N } from './tsl';
import { allLods } from '../world/lod';
import { STILL } from './shade';

const W = 80, H = 24, D = 112, every = <X>(v: X): N => (uniform(v) as N).setGroup((TSL as any).renderGroup);
const data = new Uint8Array(W * H * D * 4), tex = new THREE.Data3DTexture(data, W, H, D); tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.generateMipmaps = false;
for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = data[i + 2] = 128; data[i + 3] = 255; } tex.needsUpdate = true;
/** the corner of the block, 1 / its size; how far a point steps away from its own surface before it asks, m; z and x changed over (the longer side gets more boxes) */ const lo = every(new THREE.Vector3()), inv = every(new THREE.Vector3(1, 1, 1)), away = every(1), swap = every(0), /** 0 = the sky is open everywhere */ known = every(0);

/** at this point, for a surface that looks along `n`: the part of the sky that is open, 0..1 */
export const open = (P: N, n: N): N => { const q0 = P.add(n.mul(away)).sub(lo), q = mix(q0, q0.zyx, swap).mul(inv), t = (TSL as any).texture3D(tex, q).level(0) as N; return mix(float(1), saturate(t.a.add(dot(t.rgb.mul(2).sub(1.0039), n))), known); };

/** what the last look found, for tests */ export let info: Record<string, any> = {};
/** look at everything that stands in this scene. Answers how long it took, ms */
export function daylight(scene: THREE.Object3D): number {
  const t0 = performance.now(), box = new THREE.Box3(), b = new THREE.Box3(), back = allLods(2), list: THREE.Mesh[] = []; known.value = 0; scene.updateMatrixWorld();
  scene.traverseVisible((o: any) => { if (!o.isMesh || !o.castShadow || !o.layers.isEnabled(STILL) || o.name === 'rupture' || o.userData.noDay) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox); if (b.isEmpty()) return; list.push(o); if (o.isInstancedMesh) { o.computeBoundingBox(); b.copy(o.boundingBox); } box.union(b.applyMatrix4(o.matrixWorld)); });
  if (!list.length || box.isEmpty()) { back(); return performance.now() - t0; }
  box.min.addScalar(-1); box.max.addScalar(1); box.max.y += 2; const turn = box.max.x - box.min.x > box.max.z - box.min.z, w = box.max.x - box.min.x, h = box.max.y - box.min.y, d = box.max.z - box.min.z;
  // the boxes things are laid into: as high as wide, about half a million of them
  const c = Math.max(0.9, Math.cbrt((w * h * d) / 5.5e5)), nx = Math.ceil(w / c), ny = Math.ceil(h / c), nz = Math.ceil(d / c), full = new Float32Array(nx * ny * nz), x0 = box.min.x, y0 = box.min.y, z0 = box.min.z, one = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3();
  const lay = (g: THREE.BufferGeometry, m: THREE.Matrix4) => {
    const p = g.attributes.position as THREE.BufferAttribute, ix = g.index, from = g.drawRange.start, to = Math.min(ix ? ix.count : p.count, from + g.drawRange.count);
    for (let i = from; i + 2 < to; i += 3) {
      const a = ix ? ix.getX(i) : i, e = ix ? ix.getX(i + 1) : i + 1, f = ix ? ix.getX(i + 2) : i + 2; A.fromBufferAttribute(p, a).applyMatrix4(m); B.fromBufferAttribute(p, e).applyMatrix4(m).sub(A); C.fromBufferAttribute(p, f).applyMatrix4(m).sub(A); const area = E.crossVectors(B, C).length() / 2; if (!(area > 1e-7)) continue; const n = Math.min(400, Math.max(1, Math.ceil(area / (c * c * 0.3)))), part = area / n;
      for (let k = 0; k < n; k++) { let u = n === 1 ? 1 / 3 : (k + 0.5) / n, v = n === 1 ? 1 / 3 : (k * 0.6180339887 + 0.37) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } F.copy(A).addScaledVector(B, u).addScaledVector(C, v); const X = Math.floor((F.x - x0) / c), Y = Math.floor((F.y - y0) / c), Z = Math.floor((F.z - z0) / c); if (X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz) full[(Z * ny + Y) * nx + X] += part; }
    }
  };
  for (const m of list) { const i = m as any; if (i.isInstancedMesh) { for (let k = 0; k < i.count; k++) { i.getMatrixAt(k, one); one.premultiply(m.matrixWorld); lay(m.geometry, one); } } else lay(m.geometry, m.matrixWorld); } back();
  // how much of a ray each box lets through, and the same for boxes twice as wide
  const pass = (a: Float32Array, k: number) => { for (let i = 0; i < a.length; i++) a[i] = Math.exp(a[i] * k); }, mx = Math.ceil(nx / 2), my = Math.ceil(ny / 2), mz = Math.ceil(nz / 2), wide = new Float32Array(mx * my * mz); for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) wide[((z >> 1) * my + (y >> 1)) * mx + (x >> 1)] += full[(z * ny + y) * nx + x]; const near = Float32Array.from(full); pass(full, -2.6 / (c * c)); pass(wide, -2.6 / (4 * c * c));
  // rays: evenly over everything from a little below the horizon upwards
  const R: number[][] = []; for (let i = 0; i < 30; i++) { const y = 1 - (i + 0.5) * (1.06 / 30), r = Math.sqrt(1 - y * y), a = i * 2.399963; R.push([Math.cos(a) * r, y, Math.sin(a) * r]); } const V = new Float32Array(R.length), six = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]], whole = six.map((q) => R.reduce((s, r) => s + Math.max(0, r[0] * q[0] + r[1] * q[1] + r[2] * q[2]), 0));
  const sx = turn ? D : W, sz = turn ? W : D, gx = w / sx, gy = h / H, gz = d / sz, tile = (x: number, y: number, z: number) => (turn ? (x * H + y) * W + z : (z * H + y) * W + x) * 4, shut = new Uint8Array(W * H * D), stuck = (x: number, y: number, z: number) => { const X = Math.floor(x / c), Y = Math.floor(y / c), Z = Math.floor(z / c); return X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz && near[(Z * ny + Y) * nx + X] > 0.35 * c * c; }; let rays = 0;
  for (let k = 0; k < sz; k++) for (let j = 0; j < H; j++) for (let i = 0; i < sx; i++) {
    const px = (i + 0.5) * gx, py = (j + 0.5) * gy, pz = (k + 0.5) * gz, q = tile(i, j, k), X = Math.floor(px / c), Y = Math.floor(py / c), Z = Math.floor(pz / c); let any = false; // far from everything nobody will ever ask
    for (let a = -2; a <= 2 && !any; a++) for (let e = -2; e <= 2 && !any; e++) for (let f = -2; f <= 2; f++) { const xx = X + f, yy = Y + e, zz = Z + a; if (xx >= 0 && yy >= 0 && zz >= 0 && xx < nx && yy < ny && zz < nz && near[(zz * ny + yy) * nx + xx] > 0) { any = true; break; } }
    if (!any) { data[q] = data[q + 1] = data[q + 2] = 128; data[q + 3] = 255; continue; } rays++;
    let up = 0; while (up < 4 && stuck(px, py + up * c * 0.5, pz)) up++; const qy = py + (up < 4 ? up * c * 0.5 : 0); // where the floor runs through the box one looks from above it
    for (let r = 0; r < R.length; r++) {
      const [dx, dy, dz] = R[r]; let t = c * 1.25, v = 1; for (let s = 0; s < 7 && v > 0.03; s++, t += c) { const xx = Math.floor((px + dx * t) / c), yy = Math.floor((qy + dy * t) / c), zz = Math.floor((pz + dz * t) / c); if (xx < 0 || zz < 0 || xx >= nx || zz >= nz || yy >= ny || yy < 0) break; v *= full[(zz * ny + yy) * nx + xx]; }
      for (let s = 0, u = 2 * c; s < 10 && v > 0.03; s++, t += u) { const xx = Math.floor((px + dx * t) / u), yy = Math.floor((qy + dy * t) / u), zz = Math.floor((pz + dz * t) / u); if (xx < 0 || zz < 0 || xx >= mx || zz >= mz || yy >= my || yy < 0) break; v *= wide[(zz * my + yy) * mx + xx]; } V[r] = v;
    }
    const o = six.map((n, m) => { let s = 0; for (let r = 0; r < R.length; r++) s += V[r] * Math.max(0, R[r][0] * n[0] + R[r][1] * n[1] + R[r][2] * n[2]); return s / whole[m]; }), a = (o[0] + o[1] + o[2] + o[3]) / 4, put = (m: number, x: number) => { data[q + m] = Math.max(0, Math.min(255, Math.round(x * 127.5 + 128))); }; put(0, (o[0] - o[1]) / 2); put(1, o[4] - a); put(2, (o[2] - o[3]) / 2); data[q + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255); if (Math.max(...o) < 0.16) shut[q >> 2] = 1;
  }
  // under the ground and inside walls nobody asks, but what lies right beside is mixed from there too: it takes over what its neighbours see
  const beside = [1, -1, W, -W, W * H, -W * H]; for (let n = 0; n < 3; n++) { const done: number[] = []; for (let q = W * H; q < shut.length - W * H; q++) { if (shut[q] !== 1) continue; let k = 0, s0 = 0, s1 = 0, s2 = 0, s3 = 0; for (const b of beside) { const e = q + b; if (shut[e] === 1) continue; k++; s0 += data[e * 4]; s1 += data[e * 4 + 1]; s2 += data[e * 4 + 2]; s3 += data[e * 4 + 3]; } if (k) { data[q * 4] = s0 / k; data[q * 4 + 1] = s1 / k; data[q * 4 + 2] = s2 / k; data[q * 4 + 3] = s3 / k; done.push(q); } } for (const q of done) shut[q] = 0; }
  tex.needsUpdate = true; lo.value.copy(box.min); inv.value.set(1 / (turn ? d : w), 1 / h, 1 / (turn ? w : d)); swap.value = turn ? 1 : 0; away.value = Math.max(c, Math.min(gx, gz)) * 0.8; known.value = 1; info = { c, nx, ny, nz, rays, box: [...box.min.toArray(), ...box.max.toArray()].map(Math.round), casters: list.length }; return performance.now() - t0;
}
/** the place is gone: open sky again. Also the way to look at a picture without it: daytime(0) */ export const daytime = (k: number) => { known.value = k; };
