// What the surface of still water does, shared by the water itself (world/terrain.ts) and by the pass that finds what it mirrors (post.ts).
import { G } from './globals';
import { noise } from './noise';
import { exp, float, length, max, sin, step, vec2, type N } from './tsl';
/** what footsteps, blows and falling stones do to it: a few crests running out from each, bending everything mirrored there */
const rings = (xz: N, t: N): N => { let s: N = vec2(0); for (let i = 0; i < 10; i++) { const r = G.rings.element(i), a = t.sub(r.z), d = xz.sub(r.xy), q = max(length(d), 0.02), x = q.sub(a.mul(1.15)), w = sin(x.mul(17)).mul(exp(x.mul(x).mul(-7))).mul(exp(a.mul(-1.1))).mul(r.w).div(q.mul(0.8).add(1)).mul(step(0, a)); s = s.add(d.div(q).mul(w)); } return s.mul(0.17); };
/** how much the surface leans at a place, in x and z. amp: 0 glass, 1 a breeze */
export const slope = (xz: N, t: N, amp: N): N => { const a = noise(xz.mul(0.070).add(vec2(t.mul(0.010), t.mul(0.006)))), b = noise(xz.mul(0.23).add(vec2(t.mul(-0.016), t.mul(0.021)))); return vec2(a.r.sub(0.5).add(b.r.sub(0.5).mul(0.6)), a.g.sub(0.5).add(b.g.sub(0.55).mul(0.6))).mul(amp).mul(0.10).add(rings(xz, t)); };
/** small wrinkles that break a lamp's reflection into strokes; gone in the distance */
export const wrinkle = (xz: N, t: N, amp: N, dist: N): N => { const c = noise(xz.mul(0.53).add(vec2(t.mul(0.030), t.mul(-0.024)))), e = noise(xz.mul(1.35).add(vec2(t.mul(-0.05), t.mul(0.037)))); return vec2(c.r.sub(0.5).add(e.g.sub(0.5).mul(0.7)), c.g.sub(0.5).add(e.r.sub(0.5).mul(0.7))).mul(amp).mul(exp(dist.mul(-0.03))).mul(float(0.62)); };
/** set by the water while it is being drawn, read right after by the picture */ export const SEEN = { water: false };
