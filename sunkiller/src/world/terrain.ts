// Ground and water. A terrain is a height function sampled on a grid: the mesh, the floor people stand on and the
// picture the grass reads its heights from all come from the same numbers, so nothing floats and nothing sinks.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { CelMaterial, fogged } from '../render/cel';
import { G, MAX_LIGHTS } from '../render/globals';
import { noise, triNoise } from '../render/noise';
import { KIND } from '../render/ink';
import { still } from '../render/shade';
import { hidden, horizon } from '../render/sky';
import { SEEN, depthAt, gleam, layBed, mirrored, shore, slope, soaked, wrinkle, type Bed } from '../render/water';
import { Fn, abs, attribute, cameraPosition, dot, exp, float, fract, length, max, mix, normalLocal, normalWorld, normalize, positionLocal, positionWorld, pow, reflect, saturate, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import { clamp, fbm2, lerp, noise2, sstep } from '../core/math';
import type { Plaza } from './plaza';
import { painted, reliefAt, stoneAt } from '../render/stone';
import { bluffRelief } from '../render/relief';
import { covered, wetness, type Cover } from '../render/ground';

export interface TerrainOpts {
  x0: number; z0: number; x1: number; z1: number; /** metres between grid points */ step: number; height(x: number, z: number): number;
  /** once all heights are there: change them as a whole (weather.ts) */ shape?(H: Float32Array, nx: number, nz: number): void;
  /** painted colour, linear, written into `out`. `ny` = how level it is (1 flat) */ color(out: THREE.Color, x: number, z: number, h: number, ny: number): void;
  /** occlusion painted in, 0..1 */ ao?(x: number, z: number, h: number): number; /** leave out squares nobody will ever see */ skip?(x: number, z: number): boolean; chunk?: number; detail?: number; gloss?: number;
  /** extra paint in the shader (tracks, stains, light): gets {P, N, base} */ paint?: (c: { P: N; N: N; base: N }) => N; cast?: boolean;
  /** where it is steep the rock below shows through: its tint against the painted colour, how strongly, how large its layers are */ rock?: { tint?: string; k?: number; size?: number };
  /** a laid stone floor somewhere in it (only the squares it touches pay for it) */ floor?: Plaza;
  /** there is water in this place: the ground beside it is dark with it */ damp?: boolean;
  /** what lies on it, painted: earth, leaves, pebbles ... (render/ground.ts; the place must have called loadGround with the same kinds) */ cover?: Cover;
}
export class Terrain {
  h: Float32Array; nx: number; nz: number; meshes: THREE.Mesh[] = [];
  constructor(public o: TerrainOpts) {
    this.nx = Math.round((o.x1 - o.x0) / o.step) + 1; this.nz = Math.round((o.z1 - o.z0) / o.step) + 1; this.h = new Float32Array(this.nx * this.nz); for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.h[j * this.nx + i] = o.height(o.x0 + i * o.step, o.z0 + j * o.step); o.shape?.(this.h, this.nx, this.nz);
  }
  /** exactly the height of the drawn surface */
  at = (x: number, z: number) => {
    const o = this.o, u = clamp((x - o.x0) / o.step, 0, this.nx - 1.001), v = clamp((z - o.z0) / o.step, 0, this.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.nx + i, H = this.h, h00 = H[k], h10 = H[k + 1], h01 = H[k + this.nx], h11 = H[k + this.nx + 1];
    return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  };
  inside(x: number, z: number, m = 0) { const o = this.o; return x > o.x0 + m && x < o.x1 - m && z > o.z0 + m && z < o.z1 - m; }
  normal(x: number, z: number, out = new THREE.Vector3()) { const e = this.o.step * 0.75; return out.set(this.at(x - e, z) - this.at(x + e, z), 2 * e, this.at(x, z - e) - this.at(x, z + e)).normalize(); }
  build(parent: THREE.Object3D) {
    const o = this.o, C = o.chunk ?? 40, k = o.rock, t = new THREE.Color(k?.tint ?? '#fff'), F = o.floor, at4 = o.cover && (varying(attribute('cover', 'vec4')) as N), lie = o.cover && covered(o.cover, positionWorld, at4), /* the same on the laid floor, where the slabs decide where water stays */ laidOn = F && o.cover && covered(o.cover, positionWorld, at4, F.low), shoreK = o.damp ? (soaked(positionWorld).toVar() as N) : null, dry: N = lie ? lie.smooth(normalWorld) : float(0.16), beside = (x: N): N => (shoreK ? mix(x, float(0.80), shoreK) : x), /* how much of the living rock shows: where it is steep */ rocky = (P: N, n: N): N => smoothstep(0.88, 0.70, n.y.add(noise(P.xz.mul(0.043)).r.sub(0.5).mul(0.34).add(noise(P.xz.mul(0.31)).r.sub(0.5).mul(0.10)))), /* the rock face: great broken blocks that hold from afar, and the grain of the stone close by. Ash and earth lie on its ledges */ crag = k ? reliefAt('cliff', positionWorld, normalWorld, k.size ?? 1) : null, bluff = k ? bluffRelief(positionWorld, normalWorld) : null, steep = k ? (rocky(positionWorld, normalWorld).toVar() as N) : null, ledge = bluff ? smoothstep(0.42, 1.0, bluff.by.y.mul(0.55).add(normalWorld.y)).mul(smoothstep(0.10, 0.45, bluff.by.y)) : float(0), crags = steep ? (steep.mul(ledge.mul(0.85).oneMinus()).toVar() as N) : null, chiselled = (n: N): N => (crag && crags && steep && bluff ? normalize(n.add(bluff.by.mul(steep).mul(0.85)).add(crag.by.mul(crags).mul(0.35))) : n), smooth: N = beside(crag && crags ? mix(dry, crag.smooth.mul(0.8), crags) : dry), paint = (a: { P: N; N: N; base: N }, asIs = false): N => {
      let c = o.paint ? o.paint(a) : a.base; if (lie) { c = lie.albedo(c); if (!asIs) c = lie.soak(c, normalWorld); } if (shoreK) c = c.mul(mix(vec3(1), vec3(0.40, 0.42, 0.48), shoreK)); if (!k) return c;
      const bare = crags!, s = stoneAt('cliff', a.P, a.N, k.size ?? 1), left = saturate(s.z.sub(0.42).mul(3)).mul(0.35); /* earth stays lying in the hollows of the rock */
      const deep = mix(vec3(0.30, 0.27, 0.32), vec3(1), smoothstep(0.05, 0.85, bluff!.open)); return mix(c, painted(c.mul(vec3(t.r, t.g, t.b)), s, k.k ?? 0.9, (k.k ?? 0.9) * 0.6), bare.mul(left.add(0.65))).mul(mix(vec3(1), deep.mul(bluff!.tone.mul(1.5).add(0.25)), steep!));
    }, own = o.cover ? 0 : o.detail ?? 0.35, wet = lie ? lie.stands(normalWorld) : null, wetF = laidOn ? laidOn.stands(normalWorld) : wet, kind = (w: N | null) => (w ? mix(float(KIND.ground), float(KIND.pool), w) : undefined), shut = bluff && steep ? attribute('color', 'vec4').a.mul(mix(float(1), bluff.open.mul(0.75).add(0.25), steep)) : undefined, mat = new CelMaterial({ kind: 'ground', vc: true, ao: shut, lines: kind(wet), pool: wet ?? undefined, detail: own, gloss: o.gloss ?? 0, smooth, albedo: k || o.paint || lie ? paint : undefined, normal: lie || crag ? (n: N) => chiselled(lie ? lie.normal(n) : n) : undefined }), laid = F && new CelMaterial({ kind: 'ground', vc: true, lines: kind(wetF), pool: wetF ?? undefined, detail: own, gloss: o.gloss ?? 0, smooth: beside(laidOn ? laidOn.sleek(F.smooth(laidOn.dry()), normalWorld) : F.smooth(float(0.16))), albedo: (a) => { const c = F.albedo({ base: paint(a, true) }); return laidOn ? laidOn.soak(c, normalWorld) : c; }, normal: laidOn ? (n) => F.normal(laidOn.normal(n), wetF ?? float(0)) : (n) => F.normal(n) }), n = new THREE.Vector3(), c = new THREE.Color(); mat.name = 'terrain'; for (const m of [mat, laid]) if (m) { m.shadowSide = THREE.FrontSide; /* an open skin: its underside never sees the sun. In the shadow maps it lies a hand deeper, so it shades the valley behind and never itself */ m.castShadowPositionNode = positionLocal.sub(normalLocal.mul(0.05)); } if (laid) laid.name = 'terrain floor';
    for (let cz = 0; cz < this.nz - 1; cz += C) for (let cx = 0; cx < this.nx - 1; cx += C) {
      const w = Math.min(C, this.nx - 1 - cx), d = Math.min(C, this.nz - 1 - cz), P = new Float32Array((w + 1) * (d + 1) * 3), Nn = new Float32Array(P.length), K = new Uint16Array((w + 1) * (d + 1) * 4), M = o.cover ? new Uint8Array((w + 1) * (d + 1) * 4) : null, ix: number[] = [];
      for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) { const a = j * (w + 1) + i, gi = cx + i, gj = cz + j, x = o.x0 + gi * o.step, z = o.z0 + gj * o.step, y = this.h[gj * this.nx + gi], e = o.step; n.set(this.g(gi - 1, gj) - this.g(gi + 1, gj), 2 * e, this.g(gi, gj - 1) - this.g(gi, gj + 1)).normalize(); P.set([x, y, z], a * 3); Nn.set([n.x, n.y, n.z], a * 3); o.color(c, x, z, y, n.y); K.set([clamp(c.r) * 65535, clamp(c.g) * 65535, clamp(c.b) * 65535, clamp(o.ao ? o.ao(x, z, y) : 1) * 65535], a * 4); if (M) { const m = o.cover!.mix(x, z, y, n.y); for (let q = 0; q < 3; q++) M[a * 4 + q] = clamp(m[q]) * 255; M[a * 4 + 3] = clamp(wetness(o.cover!, x, z, y) / 2) * 255; } }
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { if (o.skip?.(o.x0 + (cx + i + 0.5) * o.step, o.z0 + (cz + j + 0.5) * o.step)) continue; const a = j * (w + 1) + i, b = a + 1, e = a + w + 1, f = e + 1; ix.push(a, e, b, b, e, f); }
      if (!ix.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 4, true)); if (M) g.setAttribute('cover', new THREE.BufferAttribute(M, 4, true)); g.setIndex(ix); g.computeBoundingSphere(); const X0 = o.x0 + cx * o.step, Z0 = o.z0 + cz * o.step, on = F && Math.hypot(F.x - clamp(F.x, X0, X0 + w * o.step), F.z - clamp(F.z, Z0, Z0 + d * o.step)) < F.r, m = new THREE.Mesh(g, on ? laid! : mat); m.receiveShadow = true; m.castShadow = o.cast ?? true; still(m); m.matrixAutoUpdate = false; m.name = 'terrain'; if (wet) m.onBeforeRender = () => { SEEN.pools = true; }; parent.add(m); this.meshes.push(m);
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
export interface WaterOpts { y: number; /** outline as a rectangle */ x0: number; z0: number; x1: number; z1: number; /** the ground under it: clear and thin over its edge, dark where it is deep */ bed?: Bed; deep?: string; shallow?: string; ripple?: number; /** how much of a mirror it is when seen from above, 0..1 */ base?: number; edge?: string; seg?: number }
/** black shallow water. It carries the sky's colours by itself; what stands on its shores is mirrored by the picture (post.ts) */
export function water(o: WaterOpts) {
  const m = new THREE.NodeMaterial(); m.name = 'water'; m.lights = false; (m as any).fog = false; m.transparent = true; m.depthWrite = true; m.blending = THREE.CustomBlending; m.blendSrc = m.blendSrcAlpha = THREE.OneFactor; m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; const amp = uniform(o.ripple ?? 1) as N, C = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
  layBed(o.bed); m.fragmentNode = Fn(() => {
    const P = positionWorld, V = normalize(cameraPosition.sub(P)), t = G.time, d = length(cameraPosition.sub(P)), sl = slope(P.xz, t, amp, d).toVar(), n = normalize(vec3(sl.x, 1, sl.y)), R0 = reflect(V.negate(), n), R = normalize(vec3(R0.x, max(R0.y, 0.02), R0.z)), nv = saturate(dot(n, V)), depth = depthAt(P.xz).toVar(), F = gleam(nv, depth).toVar();
    const edge = shore(depth), /* the light that comes back from the bed goes through it twice, the flatter one looks the longer */ clear = exp(depth.max(0).div(nv.max(0.22)).mul(-2.6)), body = float(1).sub(clear.mul(F.oneMinus())).toVar(); let c: N = mix(C(o.shallow ?? '#12262a'), C(o.deep ?? '#04090c'), smoothstep(0.05, 0.6, depth)).mul(G.up.mul(1.5).add(G.key.mul(0.16)).add(0.05)).mul(clear.oneMinus()).mul(F.oneMinus()); /* far away the ripples hide each other's bright sides and are finer than a point of the picture: a lake is always darker than the sky that stands in it */ c = c.add(mirrored(R, hidden(P, R)).mul(F).mul(mix(float(1), float(0.50), smoothstep(0.80, 0.985, float(1).sub(nv)))));
    // lamps and blades lie on it as a column of short strokes, hard-edged like a pen's
    const wr = wrinkle(P.xz, t, amp, d), ns = normalize(vec3(sl.x.add(wr.x), 1, sl.y.add(wr.y))); let s: N = vec3(0); for (let i = 0; i < MAX_LIGHTS; i++) { const L4 = G.lp.element(i), l = L4.xyz.sub(P), q = length(l), k = saturate(float(1).sub(q.div(L4.w.mul(1.6)))), h = normalize(l.div(max(q, 0.01)).add(V)), g = saturate(dot(ns, h)), sp = pow(g, 900); s = s.add(G.lc.element(i).rgb.mul(k.mul(k)).mul(smoothstep(0.22, 0.40, sp).mul(1.1).add(pow(g, 60).mul(0.05)).add(0.012))); } c = c.add(s);
    // the shore drawn in a few quiet lines that wander outwards
    const wave = depth.mul(8.5).sub(t.mul(0.10)).add(noise(P.xz.mul(0.09)).r.sub(0.5).mul(1.6)), crest = abs(fract(wave).sub(0.5)), line0 = smoothstep(0.075, 0.03, crest).mul(smoothstep(0.03, 0.07, depth)).mul(smoothstep(0.42, 0.10, depth)).mul(noise(P.xz.mul(0.31).add(t.mul(0.008))).g.mul(1.5).sub(0.35).max(0)); c = c.add(C(o.edge ?? '#5f7f86').mul(line0).mul(0.42).mul(G.up.mul(1.4).add(G.key.mul(0.35))));
    const line = smoothstep(0.05, 0.0, abs(depth.sub(0.045).add(sin3(P, t)))).mul(0.35); c = c.add(C(o.edge ?? '#5f7f86').mul(line).mul(G.up.mul(1.4).add(G.key.mul(0.35))));
    c = mix(c.div(body), G.silBg, G.silW); const k = max(body, G.silW).mul(edge); return vec4(fogged(c, P, G.silW.oneMinus()).mul(k), k);
  })();
  const g = new THREE.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0, o.seg ?? 1, o.seg ?? 1).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, m); mesh.position.set((o.x0 + o.x1) / 2, o.y, (o.z0 + o.z1) / 2); mesh.renderOrder = 2; mesh.name = 'water'; mesh.onBeforeRender = () => { G.sea.value.set(o.y, o.base ?? 0.22, amp.value); SEEN.water = true; }; G.sea.value.set(o.y, o.base ?? 0.22, amp.value); void step; void triNoise;
  return { mesh, /** roughness of the surface: 0 glass, 1 a breeze */ ripple: amp };
}
const sin3 = (P: N, t: N) => noise(P.xz.mul(0.11).add(t.mul(0.012))).r.sub(0.5).mul(0.05);

/** the nearest point of a polyline: [x, z, distance, how far along 0..1] */
export function nearest(x: number, z: number, L: readonly (readonly [number, number])[]) { let b = 1e9, qx = 0, qz = 0, at = 0, acc = 0, tot = 0; for (let i = 1; i < L.length; i++) tot += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), X = ax + dx * t, Z = az + dz * t, d = Math.hypot(x - X, z - Z), l = Math.sqrt(l2); if (d < b) { b = d; qx = X; qz = Z; at = (acc + t * l) / tot; } acc += l; } return [qx, qz, b, at] as const; }
// ── what stands on the horizon: paper mountains, each row a little paler than the one before it ──
export interface SkyRow { r: number; h: [number, number]; f: number; seed?: number; /** how dark against the sky, 0 = black, 1 = lost in it */ k: number; /** [azimuth, height, width in degrees] */ peaks?: [number, number, number][]; base?: number }
export function skyline(rows: SkyRow[]) {
  const pos: number[] = [], u: number[] = [], ix: number[] = [], S = 760; for (const w of rows) { const v0 = pos.length / 3, sd = w.seed ?? 0; for (let i = 0; i <= S; i++) { const a = (i / S) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); let h = w.h[0] + (w.h[1] - w.h[0]) * Math.pow(ridges(x * 40 + sd, z * 40 + sd * 0.7, w.f), 1.5); for (const [az, ph, pw] of w.peaks ?? []) { let d = Math.abs(((a * 180) / Math.PI - az + 540) % 360 - 180) / pw; if (d < 1) { d = 1 - d; h = Math.max(h, ph * d * (0.55 + 0.45 * d) + ((ridges(x * 60, z * 60, 0.30) - 0.5) * 0.30 + (ridges(x * 90, z * 90, 0.9) - 0.5) * 0.10) * ph * (1 - d * 0.55)); } } pos.push(x * w.r, w.base ?? -30, z * w.r, x * w.r, h, z * w.r); u.push(0, w.k, 1, w.k); } for (let i = 0; i < S; i++) { const a = v0 + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); const m = new THREE.NodeMaterial(); m.name = 'skyline'; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide;
  m.fragmentNode = Fn(() => { const d = normalize(positionWorld.sub(cameraPosition)), q = (T.uv() as N), n = noise(positionWorld.xz.add(positionWorld.y.mul(0.7)).mul(0.012)).r, k = mix(float(1), q.y, smoothstep(0.35, 0.95, q.x.add(n.sub(0.5).mul(0.25)))); return vec4(mix(horizon(d).mul(k), G.silBg, G.silW), 1); })(); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'skyline'; mesh.renderOrder = -5; return mesh;
}
