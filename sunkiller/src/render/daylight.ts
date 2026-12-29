// The light that does not come straight from the sun, everywhere in a place.
//  1. How open the sky is: little of it reaches the foot of a cliff, the space under a bridge or a lane between two houses, and what does come in
//     comes from the open side.
//  2. What sunlit things hand on: a bright path lights the wall beside it from below, in the colour of the path; under an arch it is gold when the
//     stones outside lie in a golden sun.
//  3. What things under an open sky hand on to those that see no sky at all.
// Worked out once when the place is ready, from the very things that stand in it. They are laid into a coarse block of boxes. Then the place is
// looked at with the eyes of the sun: whatever it sees is lit, in its own true colour, painted moss and all. Rays go out from every cell near a
// surface, and what they meet on their way is kept for all directions. Surfaces read it from one small block of numbers (cel.ts); the colour and
// strength of the sun and the sky are multiplied in there, so the light may change at any time. Where nobody has worked anything out, the sky is
// open and nothing is handed on.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { clamp, dot, float, max, mix, saturate, texture, uniform, vec3, type N } from './tsl';
import { allLods } from '../world/lod';
import { stands, STILL, SWAYS } from './shade';
import { G } from './globals';

/** cells across, up and along; three blocks of them lie on top of each other: the sky, the light handed on, where that comes from */
const W = 80, H = 24, D = 112, ALL = W * H * D, every = <X>(v: X): N => (uniform(v) as N).setGroup((TSL as any).renderGroup);
const data = new Uint8Array(ALL * 3 * 4), tex = new THREE.Data3DTexture(data, W, H * 3, D); tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.generateMipmaps = false;
/** where cell (x, y, z) of block b lies in the numbers */ const slot = (x: number, y: number, z: number, b = 0) => ((z * 3 + b) * H + y) * W + x;
/** the brightest light handed on that can be written down, in parts of full sunlight on white */ const TOP = 0.5;
const blank = () => { for (let z = 0; z < D; z++) for (let b = 0; b < 3; b++) { const s = slot(0, 0, z, b) * 4, e = s + H * W * 4; for (let i = s; i < e; i += 4) { data[i] = data[i + 1] = data[i + 2] = b === 1 ? 0 : 128; data[i + 3] = b === 0 ? 255 : 0; } } tex.needsUpdate = true; }; blank();
/** the corner of the block, 1 / its size; how far a point steps away from its own surface before it asks, m; z and x changed over (the longer side gets more boxes) */ const lo = every(new THREE.Vector3()), inv = every(new THREE.Vector3(1, 1, 1)), away = every(1), swap = every(0), /** 0 = the sky is open everywhere */ known = every(0);

/** what reaches this point without coming straight from the sun, for a surface that looks along `n`. `sky`: the part of the sky that is open, 0..1; `sun`: what sunlit things hand on, for a white sun of strength 1; `hand`: what things under the open sky hand on, for a white sky */
export function around(P: N, n: N): { sky: N; sun: N; hand: N; /** the same for any other direction, for nothing: how open the sky is there */ to: (d: N) => N } {
  const q0 = P.add(n.mul(away)).sub(lo), q = mix(q0, q0.zyx, swap).mul(inv).toVar(), y = clamp(q.y.mul(H), 0.5, H - 0.5).toVar(), at = (b: number): N => (TSL as any).texture3D(tex, vec3(q.x, y.add(b * H).div(H * 3), q.z)).level(0);
  const t = at(0).toVar(), c = at(1).toVar(), d = at(2).toVar(), turned = max(dot(d.rgb.mul(2).sub(1.0039), n).mul(2.5).add(1), 0); /* a little more from one side than it really is: shapes read better (after Ghost of Tsushima) */
  return { sky: mix(float(1), saturate(t.a.add(dot(t.rgb.mul(2).sub(1.0039), n))), known), sun: c.rgb.mul(c.rgb).mul(TOP).mul(turned).mul(known), hand: mix(d.a, c.a, n.y.mul(0.5).add(0.5)).mul(known), to: (e) => mix(float(1), saturate(t.a.add(dot(t.rgb.mul(2).sub(1.0039), e))), known) };
}

/** how high the ground lies, everywhere in the place: the lowest thing within a few steps, smoothed (metres). Mist lies on it (air.ts) */
const LW = 256, LH = 256, ground = new Uint16Array(LW * LH), landTex = new THREE.DataTexture(ground, LW, LH, THREE.RedFormat, THREE.HalfFloatType); landTex.minFilter = landTex.magFilter = THREE.LinearFilter; landTex.needsUpdate = true; const spread = every(new THREE.Vector4(0, 0, 1, 1));
export const land = (P: N): N => max(texture(landTex, P.xz.sub(spread.xy).mul(spread.zw), float(0)).r, G.sea.x);
/** how open the sky is from here towards `d` */
export const skyTo = (P: N, d: N): N => { const q0 = P.sub(lo), q = mix(q0, q0.zyx, swap).mul(inv), t = (TSL as any).texture3D(tex, vec3(q.x, clamp(q.y.mul(H), 0.5, H - 0.5).div(H * 3), q.z)).level(0) as N; return mix(float(1), saturate(t.a.add(dot(t.rgb.mul(2).sub(1.0039), d))), known); };
/** at this point in the air: how much of the sky is open */
export const skyAt = (P: N): N => { const q0 = P.sub(lo), q = mix(q0, q0.zyx, swap).mul(inv), t = (TSL as any).texture3D(tex, vec3(q.x, clamp(q.y.mul(H), 0.5, H - 0.5).div(H * 3), q.z)).level(0) as N; return mix(float(1), saturate(t.a.add(t.g.sub(0.502))), known); };
/** the lowest place within a few steps of every point, out of what is seen from above */
function settle(q: Seen, x0: number, z0: number, w: number, d: number) {
  const low = new Float32Array(LW * LH).fill(1e9), f16 = (i: number) => THREE.DataUtils.fromHalfFloat(q.px[i]);
  for (let j = 0; j < q.h; j++) for (let i = 0; i < q.w; i++) { const f = f16(j * q.row + i * 4 + 3); if (!(f > 3)) continue; const x = q.o.x + q.x.x * i + q.y.x * j - q.d.x * f, y = q.o.y + q.x.y * i + q.y.y * j - q.d.y * f, z = q.o.z + q.x.z * i + q.y.z * j - q.d.z * f, X = Math.floor(((x - x0) / w) * LW), Z = Math.floor(((z - z0) / d) * LH); if (X < 0 || Z < 0 || X >= LW || Z >= LH) continue; const n = Z * LW + X; if (y < low[n]) low[n] = y; }
  /** along the rows, then along the columns */ const both = (a: Float32Array, rx: number, rz: number, f: (at: (k: number) => number, from: number, to: number) => number) => { let b = new Float32Array(a.length); for (let z = 0; z < LH; z++) for (let x = 0; x < LW; x++) b[z * LW + x] = f((k) => a[z * LW + k], Math.max(0, x - rx), Math.min(LW - 1, x + rx)); a = b; b = new Float32Array(a.length); for (let x = 0; x < LW; x++) for (let z = 0; z < LH; z++) b[z * LW + x] = f((k) => a[k * LW + x], Math.max(0, z - rz), Math.min(LH - 1, z + rz)); return b; };
  const rx = Math.max(1, Math.round((4 / w) * LW)), rz = Math.max(1, Math.round((4 / d) * LH)), least = (at: (k: number) => number, a: number, b: number) => { let m = 1e9; for (let k = a; k <= b; k++) { const v = at(k); if (v < m) m = v; } return m; }, mean = (at: (k: number) => number, a: number, b: number) => { let s = 0, n = 0; for (let k = a; k <= b; k++) { const v = at(k); if (v < 1e8) { s += v; n++; } } return n ? s / n : 1e9; };
  let g = both(low, rx, rz, least); g = both(g, rx, rz, mean); g = both(g, rx, rz, mean); let bottom = 1e9; for (const v of g) if (v < bottom) bottom = v; for (let i = 0; i < g.length; i++) ground[i] = THREE.DataUtils.toHalfFloat(g[i] > 1e8 ? bottom : g[i]); landTex.needsUpdate = true; spread.value.set(x0, z0, 1 / w, 1 / d);
}

/** which way the sun stood when the place was looked at */ const stood = new THREE.Vector3(0, 1, 0);
/** the light may have turned since then (a shot lights a face from where it looks best): how much of what was handed on still holds */
export const holds = (d: THREE.Vector3) => { const k = Math.max(0, Math.min(1, (d.dot(stood) - 0.45) / 0.5)); return 0.4 + 0.6 * k * k * (3 - 2 * k); };

/** what the last look found, for tests */ export let info: Record<string, any> = {};
interface Eyes { r: THREE.WebGPURenderer; scene: THREE.Scene; gl: boolean; post: { scene: THREE.RenderTarget }; lightAt: THREE.Vector3 | null }
interface Seen { w: number; h: number; px: Uint16Array; row: number; o: THREE.Vector3; x: THREE.Vector3; y: THREE.Vector3; d: THREE.Vector3; a: number }

/** the place as it looks from far out along `d`: true colours, and how far away everything is. `n` points along the longer side */
async function look(st: Eyes, box: THREE.Box3, d: THREE.Vector3, n: number): Promise<Seen> {
  const x = new THREE.Vector3(0, 1, 0), y = new THREE.Vector3(), c = new THREE.Vector3(), l = new THREE.Vector3(1e9, 1e9, 1e9), g = new THREE.Vector3(-1e9, -1e9, -1e9), v = new THREE.Vector3(); if (Math.abs(d.y) > 0.999) x.set(0, 0, 1); x.cross(d).normalize(); y.crossVectors(d, x);
  for (let i = 0; i < 8; i++) { c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z); v.set(c.dot(x), c.dot(y), c.dot(d)); l.min(v); g.max(v); }
  const wide = g.x - l.x, high = g.y - l.y, deep = g.z - l.z, k = n / Math.max(wide, high), w = Math.max(32, Math.ceil((wide * k) / 32) * 32), h = Math.max(32, Math.ceil((high * k) / 32) * 32), mid = new THREE.Vector3().addScaledVector(x, (l.x + g.x) / 2).addScaledVector(y, (l.y + g.y) / 2);
  const cam = new THREE.OrthographicCamera(-wide / 2, wide / 2, high / 2, -high / 2, 1, deep + 20), o = mid.clone().addScaledVector(d, g.z + 8); cam.layers.set(STILL); cam.layers.enable(SWAYS); cam.matrixAutoUpdate = false; cam.matrix.makeBasis(x, y, d).setPosition(o); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert(); cam.updateProjectionMatrix();
  // (the same kind of target as the game's own picture, so no material has to be made ready twice)
  const own = st.post.scene, t = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, samples: own.samples, depthBuffer: true, generateMipmaps: false }); t.depthTexture = new THREE.DepthTexture(w, h); t.depthTexture.type = THREE.FloatType;
  const was = st.r.getRenderTarget(); G.survey.value = 1; try { st.r.setRenderTarget(t); st.r.render(st.scene, cam); } finally { G.survey.value = 0; st.r.setRenderTarget(was); }
  const px = (await st.r.readRenderTargetPixelsAsync(t, 0, 0, w, h)) as Uint16Array; t.dispose(); const row = px.length / h; if (st.gl) { /* from the bottom up there */ const line = new Uint16Array(row); for (let i = 0; i < h >> 1; i++) { const a = i * row, b = (h - 1 - i) * row; line.set(px.subarray(a, a + row)); px.copyWithin(a, b, b + row); px.set(line, b); } }
  const sx = wide / w, sy = high / h; return { w, h, px, row, o: o.addScaledVector(x, -wide / 2 + sx / 2).addScaledVector(y, high / 2 - sy / 2), x: x.multiplyScalar(sx), y: y.multiplyScalar(-sy), d, a: sx * sy };
}

/** look at everything that stands in this scene, with the sun where it is now. Answers how long it took, ms */
export async function daylight(st: Eyes): Promise<number> {
  const t0 = performance.now(), scene = st.scene, box = new THREE.Box3(), b = new THREE.Box3(), back = allLods(2), list: THREE.Mesh[] = []; known.value = 0; scene.updateMatrixWorld(); let rest = t0; const breathe = async () => { if (performance.now() - rest < 60) return; await new Promise((r) => setTimeout(r)); rest = performance.now(); };
  scene.traverseVisible((o: any) => { if (!o.isMesh || !o.castShadow || !stands(o) || o.name === 'rupture' || o.userData.noDay) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox); if (b.isEmpty()) return; list.push(o); if (o.isInstancedMesh) { o.computeBoundingBox(); b.copy(o.boundingBox); } box.union(b.applyMatrix4(o.matrixWorld)); });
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
  for (const m of list) { const i = m as any; if (i.isInstancedMesh) { for (let k = 0; k < i.count; k++) { i.getMatrixAt(k, one); one.premultiply(m.matrixWorld); lay(m.geometry, one); } } else lay(m.geometry, m.matrixWorld); } back(); const t1 = performance.now(); await breathe();
  // the place with the eyes of the sun, and once from straight above for the colours of what lies in the shade
  const sun = new THREE.Vector3(); const from = st.lightAt; if (from) box.getCenter(sun).negate().add(from).normalize(); else sun.copy(G.sunDir.value); if (sun.y < 0.05) { sun.y = 0.05; sun.normalize(); } stood.copy(sun);
  const near = Float32Array.from(full), cells = full.length, mx = Math.ceil(nx / 2), my = Math.ceil(ny / 2), mz = Math.ceil(nz / 2), cc = c * c, half = (k: Uint16Array, i: number) => THREE.DataUtils.fromHalfFloat(k[i]);
  /** per box: light handed on (three colours), which way the lit faces look (three), as sums over square metres */ const lit = new Float32Array(cells * 6), pale = new Float32Array(cells * 2); let seen = 0; const views = [await look(st, box, sun, 768), await look(st, box, new THREE.Vector3(0.02, 1, 0.01).normalize(), 512)], t2 = performance.now(); rest = t2;
  for (const [k, q] of views.entries()) {
    const { w: vw, h: vh, px, row, o, x: vx, y: vy, d: vd, a: sq } = q, P = new Float32Array(vw * vh * 3), D_ = new Float32Array(vw * vh);
    for (let j = 0; j < vh; j++) for (let i = 0; i < vw; i++) { const f = half(px, j * row + i * 4 + 3), n = j * vw + i; if (!(f > 3)) continue; D_[n] = f; P[n * 3] = o.x + vx.x * i + vy.x * j - vd.x * f; P[n * 3 + 1] = o.y + vx.y * i + vy.y * j - vd.y * f; P[n * 3 + 2] = o.z + vx.z * i + vy.z * j - vd.z * f; }
    for (let j = 0; j < vh; j++) for (let i = 0; i < vw; i++) {
      const n = j * vw + i, f = D_[n]; if (!f) continue; let at = -1, best = 0; for (let s = -1; s <= 1; s++) { const X = Math.floor((P[n * 3] - x0 - vd.x * s * 0.3 * c) / c), Y = Math.floor((P[n * 3 + 1] - y0 - vd.y * s * 0.3 * c) / c), Z = Math.floor((P[n * 3 + 2] - z0 - vd.z * s * 0.3 * c) / c); if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; const m = (Z * ny + Y) * nx + X, area = near[m] * (s ? 0.8 : 1); if (area > best) { best = area; at = m; } } if (at < 0) continue;
      const s4 = j * row + i * 4, r = Math.min(1, half(px, s4) || 0), g = Math.min(1, half(px, s4 + 1) || 0), u = Math.min(1, half(px, s4 + 2) || 0), L = r * 0.3 + g * 0.55 + u * 0.15; pale[at * 2] += L * sq; pale[at * 2 + 1] += sq; if (k) continue; seen++;
      // which way this bit of surface looks: from its two neighbours, if they lie on the same thing
      let ax = vd.x, ay = vd.y, az = vd.z; const e = i + 1 < vw ? n + 1 : n - 1, l = j + 1 < vh ? n + vw : n - vw, step = Math.sqrt(sq) * 4; if (D_[e] && D_[l] && Math.abs(D_[e] - f) < step && Math.abs(D_[l] - f) < step) { const ux = P[e * 3] - P[n * 3], uy = P[e * 3 + 1] - P[n * 3 + 1], uz = P[e * 3 + 2] - P[n * 3 + 2], wx = P[l * 3] - P[n * 3], wy = P[l * 3 + 1] - P[n * 3 + 1], wz = P[l * 3 + 2] - P[n * 3 + 2]; let qx = uy * wz - uz * wy, qy = uz * wx - ux * wz, qz = ux * wy - uy * wx; const m = Math.hypot(qx, qy, qz); if (m > 1e-9) { const s = (qx * vd.x + qy * vd.y + qz * vd.z < 0 ? -1 : 1) / m; ax = qx * s; ay = qy * s; az = qz * s; } }
      const m = at * 6; lit[m] += r * sq; lit[m + 1] += g * sq; lit[m + 2] += u * sq; lit[m + 3] += ax * sq; lit[m + 4] += ay * sq; lit[m + 5] += az * sq;
    }
  }
  settle(views[1], x0, z0, w, d); const t3 = performance.now(); await breathe();
  // how much of a ray each box lets through, and the same for boxes twice as wide
  const pass = (a: Float32Array, k: number) => { for (let i = 0; i < a.length; i++) a[i] = Math.exp(a[i] * k); }, wide = new Float32Array(mx * my * mz); for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) wide[((z >> 1) * my + (y >> 1)) * mx + (x >> 1)] += full[(z * ny + y) * nx + x]; const broad = Float32Array.from(wide); pass(full, -2.6 / cc); pass(wide, -2.6 / (4 * cc));
  // what one box gives off: colour (0..2), which way its lit side looks (3..5), and what it hands on of an open sky (6)
  const glow = new Float32Array(cells * 7), glow2 = new Float32Array(mx * my * mz * 7);
  for (let z = 0, n = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, n++) {
    if (!near[n]) continue; const m = n * 6, s = n * 7, k = 1 / Math.max(0.15 * cc, Math.min(near[n], 1.3 * cc)), e = Math.max(1e-6, Math.hypot(lit[m + 3], lit[m + 4], lit[m + 5])); glow[s] = Math.min(1, lit[m] * k); glow[s + 1] = Math.min(1, lit[m + 1] * k); glow[s + 2] = Math.min(1, lit[m + 2] * k); glow[s + 3] = lit[m + 3] / e; glow[s + 4] = lit[m + 4] / e; glow[s + 5] = lit[m + 5] / e;
    // is the sky open above it? straight up and four times aslant
    let v = 0; for (let r = 0; r < 5; r++) { const dx = r === 1 ? 0.7 : r === 2 ? -0.7 : 0, dz = r === 3 ? 0.7 : r === 4 ? -0.7 : 0, dy = r ? 0.7 : 1; let q = 1; for (let i = 1; i < 9 && q > 0.05; i++) { const X = Math.floor(x + 0.5 + dx * i * 1.3), Y = Math.floor(y + 0.5 + dy * i * 1.3), Z = Math.floor(z + 0.5 + dz * i * 1.3); if (X < 0 || Z < 0 || X >= nx || Z >= nz || Y >= ny) break; q *= full[(Z * ny + Y) * nx + X]; } v += q * 0.2; } glow[s + 6] = v * (pale[n * 2 + 1] > 0 ? pale[n * 2] / pale[n * 2 + 1] : 0.2);
    const S = (((z >> 1) * my + (y >> 1)) * mx + (x >> 1)) * 7, g = near[n] / Math.max(1e-6, broad[S / 7]); for (let i = 0; i < 7; i++) glow2[S + i] += glow[s + i] * g; // (a mean over the surfaces in it)
  }
  // rays: evenly over everything, thirty from a little below the horizon upwards, twenty downwards
  const UPW = 30, R = new Float32Array(50 * 3), V = new Float32Array(UPW); for (let i = 0; i < 50; i++) { const y = i < UPW ? 1 - (i + 0.5) * (1.06 / UPW) : -0.06 - (i - UPW + 0.5) * (0.94 / 20), r = Math.sqrt(1 - y * y), a = i * 2.399963; R[i * 3] = Math.cos(a) * r; R[i * 3 + 1] = y; R[i * 3 + 2] = Math.sin(a) * r; }
  const six = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]], fan = six.map((q) => Float32Array.from({ length: UPW }, (_, r) => Math.max(0, R[r * 3] * q[0] + R[r * 3 + 1] * q[1] + R[r * 3 + 2] * q[2]))), whole = fan.map((f) => f.reduce((s, x) => s + x, 0)), o = new Float32Array(5);
  const sx = turn ? D : W, sz = turn ? W : D, gx = w / sx, gy = h / H, gz = d / sz, shut = new Uint8Array(ALL), id = (x: number, y: number, z: number) => (turn ? (x * H + y) * W + z : (z * H + y) * W + x), stuck = (x: number, y: number, z: number) => { const X = Math.floor(x / c), Y = Math.floor(y / c), Z = Math.floor(z / c); return X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz && near[(Z * ny + Y) * nx + X] > 0.35 * cc; }; let rays = 0, brightest = 0;
  const S0 = new Float32Array(8); /* gathered light: colour, direction, the sky's from above and from below (a floor is not lit by itself) */ const meet = (g: Float32Array, s: number, k: number, dx: number, dy: number, dz: number) => { // one box on the way of a ray, k = how much of the ray ends in it
    S0[dy > 0 ? 6 : 7] += g[s + 6] * k; const L = g[s] * 0.3 + g[s + 1] * 0.55 + g[s + 2] * 0.15; if (L <= 0) return; const f = -(g[s + 3] * dx + g[s + 4] * dy + g[s + 5] * dz), face = f <= -0.1 ? 0 : f >= 0.25 ? 1 : (f + 0.1) / 0.35; if (!face) return; const e = k * face; S0[0] += g[s] * e; S0[1] += g[s + 1] * e; S0[2] += g[s + 2] * e; S0[3] += L * e * dx; S0[4] += L * e * dy; S0[5] += L * e * dz; };
  for (let k = 0; k < sz; k++) {
    if (!(k & 3)) await breathe();
    for (let j = 0; j < H; j++) for (let i = 0; i < sx; i++) {
      const px = (i + 0.5) * gx, py = (j + 0.5) * gy, pz = (k + 0.5) * gz, q = id(i, j, k), X = Math.floor(px / c), Y = Math.floor(py / c), Z = Math.floor(pz / c); let any = false; // far from everything nobody will ever ask
      for (let a = -2; a <= 2 && !any; a++) for (let e = -2; e <= 2 && !any; e++) for (let f = -2; f <= 2; f++) { const xx = X + f, yy = Y + e, zz = Z + a; if (xx >= 0 && yy >= 0 && zz >= 0 && xx < nx && yy < ny && zz < nz && near[(zz * ny + yy) * nx + xx] > 0) { any = true; break; } }
      const x_ = q % W, y_ = ((q / W) | 0) % H, z_ = (q / (W * H)) | 0, q0 = slot(x_, y_, z_, 0) * 4, q1 = slot(x_, y_, z_, 1) * 4, q2 = slot(x_, y_, z_, 2) * 4; data[q0] = data[q0 + 1] = data[q0 + 2] = 128; data[q0 + 3] = 255; data[q1] = data[q1 + 1] = data[q1 + 2] = data[q1 + 3] = 0; data[q2] = data[q2 + 1] = data[q2 + 2] = 128; data[q2 + 3] = 0; if (!any) continue; rays++;
      let up = 0; while (up < 4 && stuck(px, py + up * c * 0.5, pz)) up++; const qy = py + (up < 4 ? up * c * 0.5 : 0); S0.fill(0); // where the floor runs through the box one looks from above it
      for (let r = 0; r < 50; r++) {
        const dx = R[r * 3], dy = R[r * 3 + 1], dz = R[r * 3 + 2], high = r < UPW, weigh = high ? 1.06 / UPW / 2 : 0.94 / 20 / 2; let t = high ? c * 1.25 : c * 0.7, v = 1, out = false;
        for (let s = 0; s < 7 && v > 0.03; s++, t += c) { const xx = Math.floor((px + dx * t) / c), yy = Math.floor((qy + dy * t) / c), zz = Math.floor((pz + dz * t) / c); if (xx < 0 || zz < 0 || xx >= nx || zz >= nz || yy >= ny || yy < 0) { out = true; break; } const m = (zz * ny + yy) * nx + xx; if (near[m] > 0) { const f = full[m]; meet(glow, m * 7, v * (1 - f) * weigh, dx, dy, dz); v *= f; } }
        if (!out) for (let s = 0, u = 2 * c; s < (high ? 10 : 5) && v > 0.03; s++, t += u) { const xx = Math.floor((px + dx * t) / u), yy = Math.floor((qy + dy * t) / u), zz = Math.floor((pz + dz * t) / u); if (xx < 0 || zz < 0 || xx >= mx || zz >= mz || yy >= my || yy < 0) break; const m = (zz * my + yy) * mx + xx; if (broad[m] > 0) { const f = wide[m]; meet(glow2, m * 7, v * (1 - f) * weigh, dx, dy, dz); v *= f; } } if (high) V[r] = v;
      }
      for (let m = 0; m < 5; m++) { const f = fan[m]; let s = 0; for (let r = 0; r < UPW; r++) s += V[r] * f[r]; o[m] = s / whole[m]; } const a = (o[0] + o[1] + o[2] + o[3]) / 4, side = (x: number) => Math.max(0, Math.min(255, Math.round(x * 127.5 + 128))); data[q0] = side((o[0] - o[1]) / 2); data[q0 + 1] = side(o[4] - a); data[q0 + 2] = side((o[2] - o[3]) / 2); data[q0 + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255); if (Math.max(o[0], o[1], o[2], o[3], o[4]) < 0.16) shut[q] = 1;
      const L = S0[0] * 0.3 + S0[1] * 0.55 + S0[2] * 0.15, root = (x: number) => Math.round(Math.sqrt(Math.min(1, x / TOP)) * 255); if (L > brightest) brightest = L; data[q1] = root(S0[0]); data[q1 + 1] = root(S0[1]); data[q1 + 2] = root(S0[2]); data[q1 + 3] = Math.round(Math.min(1, S0[6] / 0.53) * 255); data[q2 + 3] = Math.round(Math.min(1, S0[7] / 0.47) * 255); if (L > 1e-5) { data[q2] = side(S0[3] / L); data[q2 + 1] = side(S0[4] / L); data[q2 + 2] = side(S0[5] / L); }
    }
  }
  // under the ground and inside walls nobody asks, but what lies right beside is mixed from there too: it takes over what its neighbours see
  const beside = [1, -1, W, -W, W * H, -W * H], cell = (q: number, b: number) => slot(q % W, ((q / W) | 0) % H, (q / (W * H)) | 0, b) * 4, sum = new Float64Array(12); for (let n = 0; n < 3; n++) { const done: number[] = []; for (let q = W * H; q < ALL - W * H; q++) { if (shut[q] !== 1) continue; let k = 0; sum.fill(0); for (const e of beside) { if (shut[q + e] === 1) continue; k++; for (let m = 0; m < 3; m++) { const s = cell(q + e, m); for (let i = 0; i < 4; i++) sum[m * 4 + i] += data[s + i]; } } if (k) { for (let m = 0; m < 3; m++) { const s = cell(q, m); for (let i = 0; i < 4; i++) data[s + i] = sum[m * 4 + i] / k; } done.push(q); } } for (const q of done) shut[q] = 0; }
  tex.needsUpdate = true; lo.value.copy(box.min); inv.value.set(1 / (turn ? d : w), 1 / h, 1 / (turn ? w : d)); swap.value = turn ? 1 : 0; away.value = Math.max(c, Math.min(gx, gz)) * 0.8; known.value = 1; const t4 = performance.now(), ms = (x: number) => Math.round(x); info = { c, nx, ny, nz, rays, seen, brightest, sun: sun.toArray(), ms: { lay: ms(t1 - t0), look: ms(t2 - t1), sort: ms(t3 - t2), gather: ms(t4 - t3) }, box: [...box.min.toArray(), ...box.max.toArray()].map(Math.round), casters: list.length }; return t4 - t0;
}
/** the place is gone: open sky again. Also the way to look at a picture without it: daytime(0) */ export const daytime = (k: number) => { known.value = k; };
