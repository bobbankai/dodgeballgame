// Ground and water. A terrain is a height function sampled on a grid: the mesh, the floor people stand on and the
// picture the grass reads its heights from all come from the same numbers, so nothing floats and nothing sinks.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { CelMaterial, fogged } from '../render/cel';
import { G, MAX_LIGHTS } from '../render/globals';
import { noise, triNoise } from '../render/noise';
import { horizon } from '../render/sky';
import { Fn, abs, cameraPosition, dot, exp, float, length, max, mix, normalize, positionWorld, pow, reflect, saturate, screenUV, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4, type N } from '../render/tsl';
import { clamp, fbm2, lerp, noise2, sstep } from '../core/math';

export interface TerrainOpts {
  x0: number; z0: number; x1: number; z1: number; /** metres between grid points */ step: number; height(x: number, z: number): number;
  /** painted colour, linear, written into `out`. `ny` = how level it is (1 flat) */ color(out: THREE.Color, x: number, z: number, h: number, ny: number): void;
  /** occlusion painted in, 0..1 */ ao?(x: number, z: number, h: number): number; /** leave out squares nobody will ever see */ skip?(x: number, z: number): boolean; chunk?: number; detail?: number; gloss?: number;
  /** extra paint in the shader (tracks, stains, light): gets {P, N, base} */ paint?: (c: { P: N; N: N; base: N }) => N; cast?: boolean;
}
export class Terrain {
  h: Float32Array; nx: number; nz: number; meshes: THREE.Mesh[] = [];
  constructor(public o: TerrainOpts) {
    this.nx = Math.round((o.x1 - o.x0) / o.step) + 1; this.nz = Math.round((o.z1 - o.z0) / o.step) + 1; this.h = new Float32Array(this.nx * this.nz); for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.h[j * this.nx + i] = o.height(o.x0 + i * o.step, o.z0 + j * o.step);
  }
  /** exactly the height of the drawn surface */
  at = (x: number, z: number) => {
    const o = this.o, u = clamp((x - o.x0) / o.step, 0, this.nx - 1.001), v = clamp((z - o.z0) / o.step, 0, this.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.nx + i, H = this.h, h00 = H[k], h10 = H[k + 1], h01 = H[k + this.nx], h11 = H[k + this.nx + 1];
    return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  };
  inside(x: number, z: number, m = 0) { const o = this.o; return x > o.x0 + m && x < o.x1 - m && z > o.z0 + m && z < o.z1 - m; }
  normal(x: number, z: number, out = new THREE.Vector3()) { const e = this.o.step * 0.75; return out.set(this.at(x - e, z) - this.at(x + e, z), 2 * e, this.at(x, z - e) - this.at(x, z + e)).normalize(); }
  build(parent: THREE.Object3D) {
    const o = this.o, C = o.chunk ?? 40, mat = new CelMaterial({ kind: 'ground', vc: true, detail: o.detail ?? 0.35, gloss: o.gloss ?? 0, albedo: o.paint }), n = new THREE.Vector3(), c = new THREE.Color(); mat.name = 'terrain';
    for (let cz = 0; cz < this.nz - 1; cz += C) for (let cx = 0; cx < this.nx - 1; cx += C) {
      const w = Math.min(C, this.nx - 1 - cx), d = Math.min(C, this.nz - 1 - cz), P = new Float32Array((w + 1) * (d + 1) * 3), Nn = new Float32Array(P.length), K = new Uint16Array((w + 1) * (d + 1) * 4), ix: number[] = [];
      for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) { const a = j * (w + 1) + i, gi = cx + i, gj = cz + j, x = o.x0 + gi * o.step, z = o.z0 + gj * o.step, y = this.h[gj * this.nx + gi], e = o.step; n.set(this.g(gi - 1, gj) - this.g(gi + 1, gj), 2 * e, this.g(gi, gj - 1) - this.g(gi, gj + 1)).normalize(); P.set([x, y, z], a * 3); Nn.set([n.x, n.y, n.z], a * 3); o.color(c, x, z, y, n.y); K.set([clamp(c.r) * 65535, clamp(c.g) * 65535, clamp(c.b) * 65535, clamp(o.ao ? o.ao(x, z, y) : 1) * 65535], a * 4); }
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { if (o.skip?.(o.x0 + (cx + i + 0.5) * o.step, o.z0 + (cz + j + 0.5) * o.step)) continue; const a = j * (w + 1) + i, b = a + 1, e = a + w + 1, f = e + 1; ix.push(a, e, b, b, e, f); }
      if (!ix.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 4, true)); g.setIndex(ix); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = o.cast ?? false; m.matrixAutoUpdate = false; m.name = 'terrain'; parent.add(m); this.meshes.push(m);
    } return this;
  }
  private g(i: number, j: number) { return this.h[clamp(j, 0, this.nz - 1) * this.nx + clamp(i, 0, this.nx - 1)]; }
  /** the heights as a picture for shaders. r = height; g, b, a = whatever `more` puts there (plant density, tint, ...) */
  field(size = 256, more?: (x: number, z: number, h: number) => [number, number, number]) { return new Field(this.o.x0, this.o.z0, this.o.x1, this.o.z1, size, (x, z) => { const h = this.at(x, z), m = more?.(x, z, h) ?? [1, 0, 0]; return [h, m[0], m[1], m[2]]; }); }
}
/** four numbers per point over a rectangle of ground, readable from any shader */
export class Field {
  tex: THREE.DataTexture; private u: N;
  constructor(public x0: number, public z0: number, public x1: number, public z1: number, public size: number, f: (x: number, z: number) => [number, number, number, number]) {
    const d = new Uint16Array(size * size * 4); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const v = f(x0 + ((i + 0.5) / size) * (x1 - x0), z0 + ((j + 0.5) / size) * (z1 - z0)); for (let k = 0; k < 4; k++) d[(j * size + i) * 4 + k] = THREE.DataUtils.toHalfFloat(clamp(v[k], -65000, 65000)); }
    this.tex = new THREE.DataTexture(d, size, size, THREE.RGBAFormat, THREE.HalfFloatType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping; this.tex.needsUpdate = true; this.u = uniform(new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)));
  }
  /** sample at a world xz (works in vertex shaders too) */ read(xz: N): N { return texture(this.tex, xz.sub(this.u.xy).mul(this.u.zw)).level(0); }
  dispose() { this.tex.dispose(); }
}

// ── hills made by hand ──
/** a rounded bump of radius r, 1 in the middle */ export const bump = (x: number, z: number, cx: number, cz: number, r: number) => { const d = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r); return d >= 1 ? 0 : (1 - d) * (1 - d); };
/** ridged mountains, 0..1 */ export const ridges = (x: number, z: number, f: number) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < 4; i++) { s += a * (1 - Math.abs(noise2(x * f, z * f) * 2 - 1)); t += a; a *= 0.5; f *= 2.1; x += 31.7; z += 11.3; } return s / t; };
/** distance from a point to a polyline, and how far along it (0..1) */
export function along(x: number, z: number, L: readonly (readonly [number, number])[]) { let best = 1e9, at = 0, tot = 0, acc = 0; for (let i = 1; i < L.length; i++) tot += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), d = Math.hypot(x - ax - dx * t, z - az - dz * t), l = Math.sqrt(l2); if (d < best) { best = d; at = (acc + t * l) / tot; } acc += l; } return [best, at] as const; }
export { fbm2, noise2, lerp, sstep, clamp };

// ── still water ──
const T: any = TSL;
export interface WaterOpts { y: number; /** outline as a rectangle */ x0: number; z0: number; x1: number; z1: number; /** heights of the bed, so the shore can be thin and clear */ bed?: Field; deep?: string; shallow?: string; /** mirror the scene itself (one more pass at `res` of the picture's size) */ mirror?: boolean; res?: number; ripple?: number; /** how much of a mirror it is when seen from above, 0..1 */ base?: number; edge?: string; seg?: number }
/** what footsteps, blows and falling stones do to it: a few crests running out from each, bending everything mirrored there */
const rings = (xz: N, t: N): N => { let s: N = vec2(0); for (let i = 0; i < 10; i++) { const r = G.rings.element(i), a = t.sub(r.z), d = xz.sub(r.xy), q = max(length(d), 0.02), x = q.sub(a.mul(1.15)), w = sin(x.mul(17)).mul(exp(x.mul(x).mul(-7))).mul(exp(a.mul(-1.1))).mul(r.w).div(q.mul(0.8).add(1)).mul(step(0, a)); s = s.add(d.div(q).mul(w)); } return s.mul(0.17); };
/** black shallow water: a true mirror where the machine can afford it, the sky's colours where it cannot */
export function water(o: WaterOpts) {
  const m = new THREE.NodeMaterial(); m.name = 'water'; m.lights = false; (m as any).fog = false; m.transparent = true; m.depthWrite = true; m.blending = THREE.CustomBlending; m.blendSrc = m.blendSrcAlpha = THREE.OneFactor; m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; const amp = uniform(o.ripple ?? 1) as N, C = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
  let mir: any = null; if (o.mirror) { mir = T.reflector({ resolutionScale: o.res ?? 0.5, bounces: false, generateMipmaps: false }); mir.target.rotateX(-Math.PI / 2); mir.target.position.set((o.x0 + o.x1) / 2, o.y, (o.z0 + o.z1) / 2); }
  m.fragmentNode = Fn(() => {
    const P = positionWorld, V = normalize(cameraPosition.sub(P)), t = G.time, d = length(cameraPosition.sub(P)), far = exp(d.mul(-0.030)), a = noise(P.xz.mul(0.070).add(vec2(t.mul(0.010), t.mul(0.006)))), b = noise(P.xz.mul(0.23).add(vec2(t.mul(-0.016), t.mul(0.021)))), sl = vec2(a.r.sub(0.5).add(b.r.sub(0.5).mul(0.6)), a.g.sub(0.5).add(b.g.sub(0.55).mul(0.6))).mul(amp).mul(0.10).add(rings(P.xz, t)), n = normalize(vec3(sl.x, 1, sl.y)), R = reflect(V.negate(), n), nv = saturate(dot(n, V)), F = mix(float(o.base ?? 0.22), 1, pow(float(1).sub(nv), 4));
    const depth = o.bed ? float(o.y).sub(o.bed.read(P.xz).r) : float(1), cover = smoothstep(0.0, 0.34, depth), sky = horizon(vec3(R.x, max(R.y, 0.02), R.z)); let ref: N = sky; if (mir) { const q = mir.uvNode ?? screenUV, off = sl.mul(vec2(0.55, 1.4)).mul(far.mul(0.7).add(0.3)); mir.uvNode = q.add(off.mul(0.55)); ref = mir.rgb; }
    let c: N = mix(C(o.shallow ?? '#0c1518'), C(o.deep ?? '#030608'), smoothstep(0.1, 0.9, depth)).mul(G.up.mul(1.6).add(0.15)); c = mix(c, ref, F);
    let s: N = vec3(0); for (let i = 0; i < MAX_LIGHTS; i++) { const L4 = G.lp.element(i), l = L4.xyz.sub(P), q = length(l), k = saturate(float(1).sub(q.div(L4.w.mul(1.6)))), h = normalize(l.div(max(q, 0.01)).add(V)); s = s.add(G.lc.element(i).rgb.mul(k.mul(k)).mul(pow(saturate(dot(n, h)), 90).mul(1.6).add(0.012))); } c = c.add(s);
    const line = smoothstep(0.05, 0.0, abs(depth.sub(0.045).add(sin3(P, t)))).mul(0.35); c = c.add(C(o.edge ?? '#5f7f86').mul(line).mul(G.up.mul(1.4).add(G.key.mul(0.35))));
    c = mix(c, G.silBg, G.silW); return vec4(fogged(c, P, G.silW.oneMinus()).mul(cover.mul(0.35).add(0.65).mul(smoothstep(0, 0.05, depth))), cover.mul(0.35).add(0.65).mul(smoothstep(0, 0.05, depth)));
  })();
  const g = new THREE.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0, o.seg ?? 1, o.seg ?? 1).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, m); mesh.position.set((o.x0 + o.x1) / 2, o.y, (o.z0 + o.z1) / 2); mesh.renderOrder = 2; mesh.name = 'water'; if (mir) mesh.add(mir.target), mir.target.position.set(0, 0, 0); void step; void triNoise;
  return { mesh, /** roughness of the surface: 0 glass, 1 a breeze */ ripple: amp };
}
const sin3 = (P: N, t: N) => noise(P.xz.mul(0.11).add(t.mul(0.012))).r.sub(0.5).mul(0.05);

/** the nearest point of a polyline: [x, z, distance, how far along 0..1] */
export function nearest(x: number, z: number, L: readonly (readonly [number, number])[]) { let b = 1e9, qx = 0, qz = 0, at = 0, acc = 0, tot = 0; for (let i = 1; i < L.length; i++) tot += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), X = ax + dx * t, Z = az + dz * t, d = Math.hypot(x - X, z - Z), l = Math.sqrt(l2); if (d < b) { b = d; qx = X; qz = Z; at = (acc + t * l) / tot; } acc += l; } return [qx, qz, b, at] as const; }
// ── what stands on the horizon: paper mountains, each row a little paler than the one before it ──
export interface SkyRow { r: number; h: [number, number]; f: number; seed?: number; /** how dark against the sky, 0 = black, 1 = lost in it */ k: number; /** [azimuth, height, width in degrees] */ peaks?: [number, number, number][]; base?: number }
export function skyline(rows: SkyRow[]) {
  const pos: number[] = [], u: number[] = [], ix: number[] = [], S = 220; for (const w of rows) { const v0 = pos.length / 3, sd = w.seed ?? 0; for (let i = 0; i <= S; i++) { const a = (i / S) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); let h = w.h[0] + (w.h[1] - w.h[0]) * Math.pow(ridges(x * 40 + sd, z * 40 + sd * 0.7, w.f), 1.5); for (const [az, ph, pw] of w.peaks ?? []) { let d = Math.abs(((a * 180) / Math.PI - az + 540) % 360 - 180) / pw; if (d < 1) { d = 1 - d; h = Math.max(h, ph * d * (0.55 + 0.45 * d) + (ridges(x * 90, z * 90, 0.9) - 0.5) * ph * 0.16 * (1 - d * 0.6)); } } pos.push(x * w.r, w.base ?? -30, z * w.r, x * w.r, h, z * w.r); u.push(0, w.k, 1, w.k); } for (let i = 0; i < S; i++) { const a = v0 + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); const m = new THREE.NodeMaterial(); m.name = 'skyline'; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide;
  m.fragmentNode = Fn(() => { const d = normalize(positionWorld.sub(cameraPosition)), q = (T.uv() as N), n = noise(positionWorld.xz.add(positionWorld.y.mul(0.7)).mul(0.012)).r, k = mix(float(1), q.y, smoothstep(0.35, 0.95, q.x.add(n.sub(0.5).mul(0.25)))); return vec4(mix(horizon(d).mul(k), G.silBg, G.silW), 1); })(); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'skyline'; mesh.renderOrder = -5; return mesh;
}
