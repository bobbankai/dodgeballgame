// Loads one place: painted chunks, ground, leaves, water, grass, lamps, marks, and the map of where feet can go.
import * as THREE from 'three/webgpu';
import { paintMaterial, leafMaterial, groundMaterial, Ground, paintInit } from '../render/paint'; import { makeGrass, GrassOpt } from '../render/grass'; import { still, BEHIND } from '../render/lean'; import { forget, shared } from '../render/keep'; import { waterMaterial, WaterOpt } from '../render/water'; import { common, commonArray } from '../render/tsl'; import { lights, U, PLight } from '../render/env'; import { SunShadow } from '../render/shadow'; import { inflate } from '../core/net';
/** How far each lighter version of a piece may stray from its true shape, in metres (`FAR` in tools/env/geo.py; the ground's own versions are finer than these say). */
const FAR = [.015, .04, .10, .25];
type Piece = { g: THREE.BufferGeometry; v: number[]; box: THREE.Box3; by: THREE.Object3D; m: THREE.Mesh };
/** Undoes the packing: every column is stored as steps from one corner to the next. */
const steps = (A: any, n: number, k = 1): any => { const out = new A.constructor(n * k); for (let c = 0, p = 0; c < k; c++) for (let i = 0, v = 0, o = c; i < n; i++, o += k) out[o] = v = (v + A[p++]) | 0; return out; };
export type Mark = { p: [number, number, number]; ry: number; [k: string]: any };
let pm: any, lm: any, hm: any; /** Parts that go somewhere: what passes the windows of the train, the train, and who is in it. */ const MOVES = new Set(['move', 'train', 'riders']);
export class Place {
  private maps: THREE.Texture[] = []; root = new THREE.Group(); marks: Record<string, Mark> = {}; lamps: PLight[] = []; head: any; walk: any; hTex: THREE.DataTexture | null = null; ext: any = common(new THREE.Vector4(0, 0, 1, 0)); grass: any[] = []; water: THREE.Mesh | null = null; waterY = -999; rings = commonArray(Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 9, 0)), 'vec4'); private ringI = 0; terrain: any = null; private mats: THREE.Material[] = []; groups: Record<string, THREE.Group> = {}; private pieces: Piece[] = [];
  static async load(name: string, sun: SunShadow, q: { grass: number; size?: number }) { await paintInit(sun, q.size || 512); const P = new Place(); await P.build(await inflate(`env/${name}.bin`), sun, q); return P; }
  private async build(b: Uint8Array, sun: SunShadow, q: { grass: number }) {
    const dv = new DataView(b.buffer, b.byteOffset); if (String.fromCharCode(...b.subarray(0, 4)) !== 'WTL2') throw new Error('bad place file'); const hl = dv.getUint32(4, true), H = this.head = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + hl))), B = b.slice(8 + hl).buffer; this.marks = H.marks; pm ||= shared(paintMaterial()); hm ||= shared(paintMaterial(true)); lm ||= shared(leafMaterial());
    const over: { p: Int16Array; ix: Uint16Array | Uint32Array; i: number; r: number; o: number[] }[] = [];
    for (const c of H.chunks) {
      const n = c.n, quad = (T: any, at: number) => steps(new T(B, at, n * 4), n, 4), p = quad(Int16Array, c.p), ix = steps(c.w32 ? new Uint32Array(B, c.ix, c.m) : new Uint16Array(B, c.ix, c.m), c.m), q = steps(new Uint16Array(B, c.uv, n * 2), n, 2), uv = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) uv[i] = c.uo[i & 1] + q[i] * c.uo[2];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(quad(Int8Array, c.nn), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(quad(Uint8Array, c.c), 4, true)); g.setAttribute('lit', new THREE.BufferAttribute(quad(Uint8Array, c.l), 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(c.v[0], c.v[1]);
      const box = new THREE.Box3(new THREE.Vector3(c.b[0], c.b[1], c.b[2]), new THREE.Vector3(c.b[3], c.b[4], c.b[5])); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.center.sub(new THREE.Vector3().fromArray(c.o)).divideScalar(c.r); g.boundingSphere.radius = (g.boundingSphere.radius + .6) / c.r; if (c.g === 'over') over.push({ p, ix, i: c.i, r: c.r, o: c.o }); // cloth and leaves may swing half a metre
      const leaf = c.g === 'leaf', m = new THREE.Mesh(g, leaf ? lm : c.g === 'over' ? hm : pm); m.position.fromArray(c.o); m.scale.setScalar(c.r); m.layers.enable(1); if (!MOVES.has(c.g)) m.layers.enable(2); m.matrixAutoUpdate = false; m.updateMatrix(); m.name = c.g; const key = c.g === 'leaf' || c.g === 'over' || c.g === 'floor' ? 'solid' : c.g; (this.groups[key] ||= (() => { const G = new THREE.Group(); G.name = key; this.root.add(G); return G; })()).add(m); this.pieces.push({ g, v: c.v, box, by: m.parent!, m });
    }
    if (H.terrain) this.ground(H, B, sun, q);
    if (H.water) { const w = H.water as WaterOpt & { y: number; size: number; x?: number; z?: number }; this.waterY = w.y; const mat = waterMaterial(w, this.hTex, this.ext, sun, this.rings); const m = this.water = new THREE.Mesh(this.sheet(w.size, w.x || 0, w.y, w.z || 0), mat); m.position.set(w.x || 0, w.y, w.z || 0); m.renderOrder = BEHIND.ground; still(m); this.root.add(m); this.mats.push(mat); }
    for (const l of H.lamps) this.lamps.push(lights.add(new THREE.Vector3().fromArray(l.p), l.c, l.w, l.r, { baked: 1, flicker: .12 }));
    for (const k in this.groups) if (!MOVES.has(k)) still(this.groups[k]); this.train(null); // what passes the windows of the train is the one part that moves. The root may: a scene puts a bench down, a train comes by
    if (H.walk) { const w = H.walk; const n = w.nx * w.nz; this.walk = { ...w, h: steps(new Uint16Array(B, w.h, n), n), r: steps(new Uint16Array(B, w.r, n), n) }; this.roofs(over); }
    this.leafy(0, 0, 0); // counted now, behind the curtain, and not in the middle of a fight
  }
  /** The train of the snow halt, `x` metres from where it stops (null: it has not come). */
  train(x: number | null) { const T = this.groups.train; if (T) for (const G of [T, this.groups.riders]) { G.visible = x !== null; G.position.x = x || 0; this.asleep.delete(G); } }
  private woke = 0; private asleep = new Set<THREE.Object3D>();
  /** The first pictures of a place are drawn behind the curtain, and the whole of it, wherever the eye is: what comes into view further down the road is then long on the graphics chip. 2: with everything overhead as if it stood in the way of the eye; 1: as it is; 0: that was all. */
  wake(k: number) {
    this.woke = k; for (const p of this.pieces) p.m.frustumCulled = !k; if (this.water) this.water.frustumCulled = !k; for (const g of this.grass) g.wake = k > 0;
    if (k) { for (const G of Object.values(this.groups)) if (!G.visible) { G.visible = true; this.asleep.add(G); } } else { for (const G of this.asleep) G.visible = false; this.asleep.clear(); }
  }
  private lo: Float32Array | null = null; private hi: Float32Array | null = null; private tiny: Uint8Array | null = null;
  /** Roofs as the eye meets them: the lowest and highest point over each cell. Cords, lanterns and curtains are too small to matter (`tiny`), but for a picture that has been composed (`clad`). */
  private roofs(over: { p: Int16Array; ix: Uint16Array | Uint32Array; i: number; r: number; o: number[] }[]) {
    const w = this.walk, N = w.nx * w.nz, lo = this.lo = new Float32Array(N).fill(1e9), hi = this.hi = new Float32Array(N).fill(-1e9), X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
    for (const c of over) {
      const { p, ix } = c, k = c.r / 32767, [ox, oy, oz] = c.o;
      for (let t = 0; t < c.i; t += 3) {
        for (let e = 0; e < 3; e++) { const q = ix[t + e] * 4; X[e] = p[q] * k + ox; Y[e] = p[q + 1] * k + oy; Z[e] = p[q + 2] * k + oz; }
        const ux = X[1] - X[0], uy = Y[1] - Y[0], uz = Z[1] - Z[0], vx = X[2] - X[0], vy = Y[2] - Y[0], vz = Z[2] - Z[0], cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, L = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz); if (cx * cx + cy * cy + cz * cz < L * .0025) continue; // thinner than a hand
        const i0 = Math.max(0, Math.floor((Math.min(X[0], X[1], X[2]) - w.x0) / w.cell)), i1 = Math.min(w.nx - 1, Math.floor((Math.max(X[0], X[1], X[2]) - w.x0) / w.cell)), j0 = Math.max(0, Math.floor((Math.min(Z[0], Z[1], Z[2]) - w.z0) / w.cell)), j1 = Math.min(w.nz - 1, Math.floor((Math.max(Z[0], Z[1], Z[2]) - w.z0) / w.cell)), a = Math.min(Y[0], Y[1], Y[2]), b = Math.max(Y[0], Y[1], Y[2]);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const n = j * w.nx + i; if (a < lo[n]) lo[n] = a; if (b > hi[n]) hi[n] = b; }
      }
    }
    const tiny = this.tiny = new Uint8Array(N), seen = new Uint8Array(N), st: number[] = [], min = 1.1 / (w.cell * w.cell); for (let s = 0; s < N; s++) { if (seen[s] || hi[s] < -1e8) continue; const isle = [s]; seen[s] = 1; st.push(s); while (st.length) { const n = st.pop()!, i = n % w.nx; for (const m of [i ? n - 1 : -1, i < w.nx - 1 ? n + 1 : -1, n - w.nx, n + w.nx]) if (m >= 0 && m < N && !seen[m] && hi[m] > -1e8) { seen[m] = 1; st.push(m); isle.push(m); } } if (isle.length < min) for (const n of isle) tiny[n] = 1; }
  }
  /** Is there something right overhead: a stall's awning, a big umbrella? */
  low(x: number, y: number, z: number) { const w = this.walk; if (!w || !this.lo) return false; const i = Math.floor((x - w.x0) / w.cell), j = Math.floor((z - w.z0) / w.cell); if (i < 0 || j < 0 || i >= w.nx || j >= w.nz) return false; const n = j * w.nx + i, l = this.lo[n]; return !this.tiny![n] && l > y - .2 && l < y + 1.35; }
  /** Is this point inside a roof, or so close that the eye would be? */
  inRoof(x: number, y: number, z: number) { const w = this.walk; if (!w || !this.lo) return false; const i = Math.floor((x - w.x0) / w.cell), j = Math.floor((z - w.z0) / w.cell); if (i < 0 || j < 0 || i >= w.nx || j >= w.nz) return false; const n = j * w.nx + i; return !this.tiny![n] && y > this.lo[n] - .2 && y < this.hi![n] + .16; }
  /** Is anything at all between the ground and the sky here, be it only an umbrella somebody dropped? */
  clad(x: number, y: number, z: number) { const w = this.walk; if (!w || !this.lo) return false; const i = Math.floor((x - w.x0) / w.cell), j = Math.floor((z - w.z0) / w.cell); if (i < 0 || j < 0 || i >= w.nx || j >= w.nz) return false; const n = j * w.nx + i; return y > this.lo[n] - .1 && y < this.hi![n] + .1; }
  private lv: { n: Uint16Array; x: number; y: number; z: number; nx: number; ny: number; nz: number } | null = null;
  /** Are there leaves here? Known by how much leaf card there is in each cube of 70 cm round the ways one can walk, measured the first time somebody asks. */
  leafy(x: number, y: number, z: number) {
    if (!this.lv) {
      const W = this.walk, L: THREE.Mesh[] = [], a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const G of Object.values(this.groups)) for (const m of G.children as THREE.Mesh[]) if (m.name === 'leaf') { L.push(m); const r = m.scale.x, o = m.position; [o.x, o.y, o.z].forEach((v, i) => { a[i] = Math.min(a[i], v - r); b[i] = Math.max(b[i], v + r); }); }
      if (W) { a[0] = Math.max(a[0], W.x0 - 9); a[2] = Math.max(a[2], W.z0 - 9); b[0] = Math.min(b[0], W.x0 + W.nx * W.cell + 9); b[2] = Math.min(b[2], W.z0 + W.nz * W.cell + 9); let lo = 65535, hi = 0; for (const h of W.h) if (h) { if (h < lo) lo = h; if (h > hi) hi = h; } if (hi) { a[1] = Math.max(a[1], lo / 200 - 42); b[1] = Math.min(b[1], hi / 200 - 28); } }
      const C = .7, [nx, ny, nz] = [0, 1, 2].map(i => L.length && b[i] > a[i] ? Math.ceil((b[i] - a[i]) / C) + 1 : 0), n = new Uint16Array(nx * ny * nz), [ax, ay, az] = a; this.lv = { n, x: ax, y: ay, z: az, nx, ny, nz }; const put = (x: number, y: number, z: number, d: number) => { const i = Math.floor((x - ax) / C), j = Math.floor((y - ay) / C), k = Math.floor((z - az) / C); if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return; const q = i + nx * (j + ny * k); n[q] = Math.min(65535, n[q] + d); };
      if (n.length) for (const m of L) { // every card in pieces of a hand's length, by their size in thousandths of a square metre
        const g = m.geometry, r = m.scale.x, o = m.position; if (o.x + r < ax || o.x - r > b[0] || o.z + r < az || o.z - r > b[2]) continue; const P = g.getAttribute('position').array as Int16Array, I = g.index!.array, v = this.pieces.find(p => p.g === g)?.v, from = v ? v[0] : 0, to = v ? from + v[1] : I.length, k = r / 32767;
        for (let t = from; t < to; t += 3) { const p = I[t] * 4, q = I[t + 1] * 4, s = I[t + 2] * 4, x = P[p] * k + o.x, y = P[p + 1] * k + o.y, z = P[p + 2] * k + o.z, ux = (P[q] - P[p]) * k, uy = (P[q + 1] - P[p + 1]) * k, uz = (P[q + 2] - P[p + 2]) * k, vx = (P[s] - P[p]) * k, vy = (P[s + 1] - P[p + 1]) * k, vz = (P[s + 2] - P[p + 2]) * k, D = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * 500, e = Math.min(6, Math.ceil(Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz)) / .45)) || 1, d = D / (e * e);
          for (let i = 0; i < e; i++) for (let j = 0; j < e - i; j++) for (let h = 0; h < (j < e - i - 1 ? 2 : 1); h++) { const A = (i + (h + 1) / 3) / e, B = (j + (h + 1) / 3) / e; put(x + ux * A + vx * B, y + uy * A + vy * B, z + uz * A + vz * B, d); } }
      }
    }
    const G = this.lv, i = Math.floor((x - G.x) / .7), j = Math.floor((y - G.y) / .7), k = Math.floor((z - G.z) / .7); return i >= 0 && j >= 0 && k >= 0 && i < G.nx && j < G.ny && k < G.nz && G.n[i + G.nx * (j + G.ny * k)] > 180;
  }
  private ground(H: any, B: ArrayBuffer, sun: SunShadow, q: { grass: number }) {
    const T = H.terrain, n = T.n, h = Float32Array.from(steps(new Uint16Array(B, T.h, n * n), n * n), (v: any) => T.ho + v * T.hs), [w, c, l] = [T.w, T.c, T.l].map(at => steps(new Uint8Array(B, at, n * n * 4), n * n, 4)), s = T.size / (n - 1), far = steps(new Uint16Array(B, T.ix, T.m), T.m); let part = 0; this.terrain = { ...T, H: h }; const mat = groundMaterial(H.ground as Ground); this.mats.push(mat);
    const at = (i: number, j: number) => h[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))]; const step = 60;
    for (let J = 0; J < n - 1; J += step) for (let I = 0; I < n - 1; I += step) {
      const a = Math.min(step, n - 1 - I) + 1, b = Math.min(step, n - 1 - J) + 1, P = new Float32Array(a * b * 3), N = new Float32Array(a * b * 3), C = new Uint8Array(a * b * 4), W = new Uint8Array(a * b * 4), L = new Uint8Array(a * b * 4), ix: number[] = [];
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = j * a + i, K = (J + j) * n + I + i; P[k * 3] = T.x0 - T.size / 2 + (I + i) * s; P[k * 3 + 1] = h[K]; P[k * 3 + 2] = T.z0 - T.size / 2 + (J + j) * s; const nx = at(I + i - 1, J + j) - at(I + i + 1, J + j), nz = at(I + i, J + j - 1) - at(I + i, J + j + 1), ny = 2 * s, d = Math.hypot(nx, ny, nz); N[k * 3] = nx / d; N[k * 3 + 1] = ny / d; N[k * 3 + 2] = nz / d; for (let e = 0; e < 4; e++) { C[k * 4 + e] = c[K * 4 + e]; W[k * 4 + e] = w[K * 4 + e]; L[k * 4 + e] = l[K * 4 + e]; } }
      for (let I0 = 0; I0 < a - 1; I0 += 14) for (let j = 0; j < b - 1; j++) for (let i = I0; i < Math.min(I0 + 14, a - 1); i++) { const k = j * a + i; ix.push(k, k + a, k + 1, k + 1, k + a, k + a + 1); } // narrow strips: the chip still remembers the row before
      const v = [0, ix.length], own = T.v[part++]; for (let k = 0; k < own.length; k += 2) { if (own[k] < 0 || k && own[k] === own[k - 2]) v.push(v[k], v[k + 1]); else { v.push(ix.length, own[k + 1]); for (let i = 0; i < own[k + 1]; i++) ix.push(far[own[k] + i]); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('weight', new THREE.BufferAttribute(W, 4, true)); g.setAttribute('lit', new THREE.BufferAttribute(L, 4, true)); g.setIndex(ix); g.setDrawRange(0, v[1]); g.computeBoundingBox(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); this.pieces.push({ g, v, box: g.boundingBox!, by: this.root, m }); m.layers.enable(1); m.layers.enable(2); m.name = 'ground'; m.renderOrder = BEHIND.ground; still(m); this.root.add(m);
    }
    const hf = new Uint16Array(n * n); for (let i = 0; i < n * n; i++) hf[i] = THREE.DataUtils.toHalfFloat(h[i]); const tex = (d: any, f: any, ty: any) => { const t = new THREE.DataTexture(d, n, n, f, ty); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
    this.hTex = tex(hf, THREE.RedFormat, THREE.HalfFloatType); this.ext = common(new THREE.Vector4(T.x0, T.z0, T.size * n / (n - 1), 0)); const maps = { h: this.hTex, w: tex(new Uint8Array(w), THREE.RGBAFormat, THREE.UnsignedByteType), c: tex(new Uint8Array(c), THREE.RGBAFormat, THREE.UnsignedByteType), l: tex(new Uint8Array(l), THREE.RGBAFormat, THREE.UnsignedByteType), ext: this.ext, at: { h, w, n, x0: T.x0, z0: T.z0, size: T.size } }; this.maps = [maps.h, maps.w, maps.c, maps.l];
    if (H.grass && q.grass > 0) for (const o of [H.grass].flat() as GrassOpt[]) for (const g of makeGrass({ ...o, soil: H.ground?.tints?.[H.ground.layers.indexOf('grass')] }, maps, sun, q.grass)) { this.grass.push(g); this.root.add(g); }
  }
  /** The water, in pieces of a few metres. As one great square it was too much for the chip's arithmetic: now and then, for a single frame, it lay in front of the road it runs under. Where the ground covers it for good there is none. */
  private sheet(size: number, X: number, y: number, Z: number) {
    const T = this.terrain, n = Math.min(64, Math.ceil(size / 8)), c = size / n, P: number[] = [], ix: number[] = [], id = new Map<number, number>(), g = new THREE.BufferGeometry(), s = T ? T.size / (T.n - 1) : 1, ox = T ? T.x0 - T.size / 2 : 0, oz = T ? T.z0 - T.size / 2 : 0;
    const dry = (x: number, z: number) => { if (!T) return false; const a = Math.floor((x - ox) / s) - 1, b = Math.ceil((x + c - ox) / s) + 1, e = Math.floor((z - oz) / s) - 1, f = Math.ceil((z + c - oz) / s) + 1; if (a < 0 || e < 0 || b >= T.n || f >= T.n) return false; for (let j = e; j <= f; j++) for (let i = a; i <= b; i++) if (T.H[j * T.n + i] < y + .04) return false; return true; };
    const v = (i: number, j: number) => { const k = j * (n + 1) + i; let q = id.get(k); if (q === undefined) { id.set(k, q = P.length / 3); P.push(i * c - size / 2, 0, j * c - size / 2); } return q; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (dry(X - size / 2 + i * c, Z - size / 2 + j * c)) continue; const a = v(i, j), b = v(i, j + 1), d = v(i + 1, j), e = v(i + 1, j + 1); ix.push(a, b, d, d, b, e); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); return g;
  }
  /** The bare ground, wherever it is, also where nobody can go. */
  bed(x: number, z: number) { const T = this.terrain; if (!T) return 0; const s = (T.n - 1) / T.size, u = Math.max(0, Math.min(T.n - 1.001, (x - T.x0 + T.size / 2) * s)), v = Math.max(0, Math.min(T.n - 1.001, (z - T.z0 + T.size / 2) * s)), i = u | 0, j = v | 0, a = u - i, b = v - j, H = T.H, k = j * T.n + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + T.n] * (1 - a) + H[k + T.n + 1] * a) * b; }
  /** The water comes up (or goes back down, without a number). */
  flood(y = this.waterY) { const w = this.water; if (!w) return; w.position.y = y; w.updateMatrix(); w.updateMatrixWorld(true); (U.waterY as any).value = y; }
  ring(x: number, z: number, k = .22) { const r = (this.rings as any).array[this.ringI++ % 6]; r.set(x, z, 0, k); }
  private near = new THREE.Vector3();
  /** What stands far away is drawn with fewer triangles: for every piece the lightest version that is out by no more than `out` (what one metre away may be off by), or by no more than `out` anywhere, where a picture has no eye point (a shadow map). */
  lighten(eye: THREE.Vector3 | null, out: number) { for (const p of this.pieces) { const d = eye ? p.box.distanceToPoint(this.near.copy(eye).sub(p.by.position)) * out : out; let k = 0; while (k < 4 && FAR[k] <= d) k++; p.g.setDrawRange(p.v[k * 2], p.v[k * 2 + 1]); } }
  /** How far along a line the first thing of this place stands, what it is painted with, and how much of it the wind can move (0…1), worked out from its shapes. Leaves do not count, one sees through them. Only for checking a picture (`render/trust.ts`): far too slow for the game. */
  meet(o: THREE.Vector3, d: THREE.Vector3, max: number): [number, string, number] | null {
    const O = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Matrix4(), ray = new THREE.Ray(), q = new THREE.Vector3(); let best = max, name = '', loose = 0;
    for (const p of this.pieces) {
      if (p.m.name === 'leaf' || !p.by.visible || !p.m.visible || MOVES.has(p.by.name)) continue; ray.origin.copy(o).sub(p.by.position); ray.direction.copy(d); if (!p.box.containsPoint(ray.origin) && (!ray.intersectBox(p.box, q) || q.distanceTo(ray.origin) > best)) continue;
      M.copy(p.m.matrixWorld).invert(); O.copy(o).applyMatrix4(M); D.copy(o).add(d).applyMatrix4(M).sub(O); const I = p.g.index!.array, A = p.g.getAttribute('position'), X = A.array, s = A.itemSize, k = A.normalized ? 1 / 32767 : 1, two = (p.m.material as THREE.Material).side === THREE.DoubleSide, { x: ox, y: oy, z: oz } = O, { x: dx, y: dy, z: dz } = D;
      for (let i = p.v[0], e = i + p.v[1]; i < e; i += 3) {
        const a = I[i] * s, b = I[i + 1] * s, c = I[i + 2] * s, ax = X[a] * k, ay = X[a + 1] * k, az = X[a + 2] * k, ux = X[b] * k - ax, uy = X[b + 1] * k - ay, uz = X[b + 2] * k - az, vx = X[c] * k - ax, vy = X[c + 1] * k - ay, vz = X[c + 2] * k - az, px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (two ? det === 0 : det <= 0) continue;
        const tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; const t = (vx * qx + vy * qy + vz * qz) / det; if (t > .1 && t < best) { best = t; name = p.m.name; loose = s > 3 ? Math.max(X[a + 3], X[b + 3], X[c + 3]) * k : 0; }
      }
    } return name ? [best, name, loose] : null;
  }
  /** Fewer blades, evenly. */
  thin(k: number) { for (const g of this.grass) g.share(k); }
  /** What hangs overhead can open where it would hide the hero. Only the pieces near that line are drawn with the shader that asks; the others are plain walls to the chip. */
  private hung(cam: THREE.Vector3) { const s = (U.sight as any).value as THREE.Vector4, ray = this.ray, at = this.near; for (const p of this.pieces) { if (p.m.name !== 'over') continue; let on = s.w > 0; if (this.woke) on = this.woke > 1; else if (on) { ray.origin.copy(cam).sub(p.by.position); ray.direction.set(s.x, s.y, s.z).sub(cam); const L = ray.direction.length() || 1; ray.direction.divideScalar(L); this.wide.copy(p.box).expandByScalar(1.2); on = this.wide.containsPoint(ray.origin) || !!ray.intersectBox(this.wide, at) && at.distanceTo(ray.origin) < L; } p.m.material = on ? hm! : pm!; } }
  private ray = new THREE.Ray(); private wide = new THREE.Box3();
  update(dt: number, lens: THREE.PerspectiveCamera, cam: THREE.Vector3, fwd: THREE.Vector3) { this.hung(cam); for (const g of this.grass) g.follow(lens, cam, fwd); for (const r of (this.rings as any).array) { r.z += dt; r.w *= Math.exp(-dt * 2.2); } (U.waterY as any).value = this.waterY; }
  /** Walkable height at a point, or null. `raw` also answers over water and props. */
  height(x: number, z: number) { const w = this.walk; if (!w) return 0; const i = Math.floor((x - w.x0) / w.cell), j = Math.floor((z - w.z0) / w.cell); if (i < 0 || j < 0 || i >= w.nx || j >= w.nz) return null; const v = w.h[j * w.nx + i]; return v ? v / 200 - 40 : null; }
  raw(x: number, z: number) { const w = this.walk; if (!w) return null; const i = Math.floor((x - w.x0) / w.cell), j = Math.floor((z - w.z0) / w.cell); if (i < 0 || j < 0 || i >= w.nx || j >= w.nz) return null; return w.r[j * w.nx + i] / 200 - 40; }
  /** The ground under a foot. */
  under = (x: number, z: number, y: number) => this.smooth(x, z, y);
  smooth(x: number, z: number, y0: number) { const w = this.walk; if (!w) return 0; const u = (x - w.x0) / w.cell - .5, v = (z - w.z0) / w.cell - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; let s = 0, k = 0; for (let q = 0; q < 4; q++) { const ii = i + (q & 1), jj = j + (q >> 1); if (ii < 0 || jj < 0 || ii >= w.nx || jj >= w.nz) continue; const h = w.h[jj * w.nx + ii]; if (!h) continue; const y = h / 200 - 40; if (Math.abs(y - y0) > .8) continue; const ww = (q & 1 ? a : 1 - a) * (q >> 1 ? b : 1 - b); s += y * ww; k += ww; } return k > .001 ? s / k : y0; }
  open(x: number, z: number, y: number, step = .6) { const h = this.height(x, z); return h !== null && Math.abs(h - y) < step; }
  /** Slide a move along whatever is in the way. */
  move(p: THREE.Vector3, dx: number, dz: number, r = 0) { const L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / .12)); let hit = false; for (let i = 0; i < n; i++) { const sx = dx / n, sz = dz / n; void r; const y = p.y; if (this.open(p.x + sx, p.z + sz, y, .62)) { p.x += sx; p.z += sz; } else { hit = true; let done = false; const l = Math.hypot(sx, sz); if (l > 1e-6) { const a = Math.atan2(sx, sz); for (const da of [.35, -.35, .75, -.75, 1.15, -1.15, 1.45, -1.45]) { const k = Math.cos(da), nx = p.x + Math.sin(a + da) * l * k, nz = p.z + Math.cos(a + da) * l * k; if (this.open(nx, nz, y, .62)) { p.x = nx; p.z = nz; done = true; break; } } } if (!done) break; } p.y = this.smooth(p.x, p.z, p.y); } return hit; }
  nearest(x: number, z: number, y = 0) { if (this.height(x, z) !== null) return new THREE.Vector3(x, this.height(x, z)!, z); for (let r = .25; r < 12; r += .25) for (let a = 0; a < 16; a++) { const X = x + Math.cos(a / 8 * Math.PI) * r, Z = z + Math.sin(a / 8 * Math.PI) * r, h = this.height(X, Z); if (h !== null) return new THREE.Vector3(X, h, Z); } return new THREE.Vector3(x, y, z); }
  dispose() { this.root.removeFromParent(); forget(this.root); for (const l of this.lamps) lights.remove(l); this.mats.forEach(m => m.dispose()); for (const g of this.grass) g.material.dispose(); for (const t of this.maps) t.dispose(); this.maps.length = 0; }
}
