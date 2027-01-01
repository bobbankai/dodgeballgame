// What the surface of still water does, shared by the water itself (world/terrain.ts) and by the pass that finds what it mirrors (post.ts).
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { G } from './globals';
import { noise } from './noise';
import { A, burn, veiled } from './sky';
import { dot, exp, float, floor, fract, length, max, mix, pow, saturate, sin, smoothstep, step, texture, uniform, vec2, vec3, type N } from './tsl';
/** what footsteps, blows and falling stones do to it: a few crests running out from each, bending everything mirrored there */
const rings = (xz: N, t: N): N => { let s: N = vec2(0); for (let i = 0; i < 10; i++) { const r = G.rings.element(i), a = t.sub(r.z), d = xz.sub(r.xy), q = max(length(d), 0.02), x = q.sub(a.mul(1.15)), w = sin(x.mul(17)).mul(exp(x.mul(x).mul(-7))).mul(exp(a.mul(-1.1))).mul(r.w).div(q.mul(0.8).add(1)).mul(step(0, a)); s = s.add(d.div(q).mul(w)); } return s.mul(0.17); };
/** something small touches it from below now and then: one ring, soon gone. Every few steps of the ground has its own clock */
const drops = (xz: N, t: N): N => { const c = xz.div(3.1), k = floor(c), h = noise(k.mul(0.0931).add(0.017)), far = h.b.mul(7).add(6), a = fract(t.div(far).add(h.a.mul(7.3))).mul(far), d = xz.sub(k.add(h.rg.mul(0.5).add(0.25)).mul(3.1)), q = max(length(d), 0.02), x = q.sub(a.mul(0.34)); return d.div(q).mul(sin(x.mul(38)).mul(exp(x.mul(x).mul(-90))).mul(exp(a.mul(-1.5))).mul(0.075)); };
/** the wind's own ripples: short along the wind, long across it, with flat backs, so that what is mirrored falls into strokes. Gone before they get finer than a point of the picture */
const WIND = vec2(0.42, 0.9075), ACROSS = vec2(0.9075, -0.42);
export const chop = (xz: N, t: N, amp: N, dist: N): N => { const a = dot(xz, WIND), b = dot(xz, ACROSS), where = smoothstep(0.30, 0.62, noise(xz.mul(0.021).add(t.mul(0.004))).r).mul(0.75).add(0.25), n = noise(vec2(a.mul(0.46).sub(t.mul(0.055)), b.mul(0.115).add(t.mul(0.006)))).r.sub(0.5), m = noise(vec2(a.mul(0.21).sub(t.mul(0.03)), b.mul(0.07))).r.sub(0.5), s = smoothstep(-0.20, 0.20, n).sub(0.5).mul(0.078).add(smoothstep(-0.22, 0.22, m).sub(0.5).mul(0.060)); return WIND.mul(s.mul(where)).mul(amp).mul(exp(dist.mul(-0.022))); };
/** how much the surface leans at a place, in x and z. amp: 0 glass, 1 a breeze */
export const slope = (xz: N, t: N, amp: N, dist: N): N => { const a = noise(xz.mul(0.070).add(vec2(t.mul(0.010), t.mul(0.006)))), b = noise(xz.mul(0.23).add(vec2(t.mul(-0.016), t.mul(0.021)))); return vec2(a.r.sub(0.5).add(b.r.sub(0.5).mul(0.6)), a.g.sub(0.5).add(b.g.sub(0.55).mul(0.6))).mul(amp).mul(0.055).add(chop(xz, t, amp, dist)).add(rings(xz, t)).add(drops(xz, t).mul(exp(dist.mul(-0.07)))); };
/** small wrinkles that break a lamp's reflection into strokes; gone in the distance */
export const wrinkle = (xz: N, t: N, amp: N, dist: N): N => { const c = noise(xz.mul(0.53).add(vec2(t.mul(0.030), t.mul(-0.024)))), e = noise(xz.mul(1.35).add(vec2(t.mul(-0.05), t.mul(0.037)))); return vec2(c.r.sub(0.5).add(e.g.sub(0.5).mul(0.7)), c.g.sub(0.5).add(e.r.sub(0.5).mul(0.7))).mul(amp).mul(exp(dist.mul(-0.03))).mul(float(0.62)); };
/** the sky as it lies on the water where the picture itself knows nothing: its plain colours, and the ring of light round the dead sun, broken into strokes by the ripples */
export const mirrored = (R: N, mist?: N): N => { const g = saturate(dot(R, A.dir)), s = pow(g, 520), low = pow(g, 60); return veiled(R, mist).add(A.sunCol.mul(A.a.z).mul(smoothstep(0.16, 0.42, s).mul(0.34).add(low.mul(0.035))).mul(burn.oneMinus())); };
/** how much of a mirror it is, seen at this angle (1 = from straight above): the last hand's breadth before the shore lets the ground through */
export const gleam = (nv: N, depth: N): N => mix(G.sea.y, float(1), pow(float(1).sub(nv), 4)).mul(smoothstep(-0.05, 0.22, depth).mul(0.5).add(0.5));
/** how much a puddle mirrors, seen at the slant `nv`. At his feet one looks through it to the stones, a few steps on it is a mirror */
export const puddle = (nv: N): N => float(0.04).add(pow(nv.oneMinus(), 3.4).mul(0.92));
/** set by the water while it is being drawn, read right after by the picture */ export const SEEN = { water: false, pools: false };

// ── the bed under it ── one picture of heights for whatever place there is, filled when its water is made
const BN = 256, bedTex = new THREE.DataTexture(new Uint16Array(BN * BN), BN, BN, THREE.RedFormat, THREE.HalfFloatType), rect = (uniform(new THREE.Vector4(0, 0, 0, 0)) as N).setGroup((TSL as any).renderGroup); bedTex.minFilter = bedTex.magFilter = THREE.LinearFilter; bedTex.wrapS = bedTex.wrapT = THREE.ClampToEdgeWrapping; bedTex.generateMipmaps = false; bedTex.needsUpdate = true;
export interface Bed { at(x: number, z: number): number; o: { x0: number; z0: number; x1: number; z1: number; step: number } }
/** the ground's own grid where it fits, so that the edge of the water is exactly where the two meet. Without a bed it is deep everywhere */
export function layBed(b?: Bed) {
  const d = bedTex.image.data as unknown as Uint16Array, h = THREE.DataUtils.toHalfFloat; if (!b) { d.fill(h(-100)); rect.value.set(0, 0, 0, 0); bedTex.needsUpdate = true; return; }
  const { x0, z0, x1, z1 } = b.o, s = Math.max(b.o.step, (x1 - x0) / (BN - 1), (z1 - z0) / (BN - 1)); for (let j = 0; j < BN; j++) for (let i = 0; i < BN; i++) d[j * BN + i] = h(Math.max(-100, Math.min(100, b.at(Math.min(x1, x0 + i * s), Math.min(z1, z0 + j * s)))));
  rect.value.set(x0 - s / 2, z0 - s / 2, 1 / (s * BN), 1 / (s * BN)); bedTex.needsUpdate = true;
}
/** metres of water under a point of its surface; below nothing where the ground looks out of it */
export const depthAt = (xz: N): N => G.sea.x.sub(texture(bedTex, xz.sub(rect.xy).mul(rect.zw)).level(0).r);
/** how much of the surface there is at all: the last centimetres run out softly */
export const shore = (depth: N): N => smoothstep(0.0, 0.035, depth);
/** ground and stones beside it drink: how wet something is at this height, 0..1 */
export const soaked = (P: N): N => smoothstep(0.20, 0.03, P.y.sub(G.sea.x).add(noise(P.xz.mul(0.29)).r.sub(0.5).mul(0.22))).mul(step(0.0001, rect.z));
void vec3;
