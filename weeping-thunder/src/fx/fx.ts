// Effects, drawn over the finished world: brush slashes, bolts, sparks, dust, ink, shock rings, cracks. Two instanced
// pools of cards that face the eye, one pool of cards that lie in a plane, ribbons for blades and lightning.
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, uniform, attribute, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraWorldMatrix, normalize, dot, cross, mix, smoothstep, saturate, floor, fract, sin, cos, varying, length, max, min, positionGeometry, abs, step, pow, atan, uv } from '../render/tsl';
import { U, lights } from '../render/env'; import { nz, brush } from '../render/noise'; import { soft, viewZ } from '../render/weather'; import { Pipeline } from '../render/pipeline';
export const VP = (p: any) => cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1)); const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), c0 = new THREE.Color();
const rnd = (a = 1, b?: number) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const matBase = (add: boolean) => { const m: any = new THREE.MeshBasicNodeMaterial(); m.transparent = true; m.depthTest = m.depthWrite = false; m.side = THREE.DoubleSide; m.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending; m.fog = false; return m; };
/** Sends the chip the first `n` numbers of a list that changes every frame, and nothing at all when none are in use. */
export const send = (a: any, n: number) => { a.clearUpdateRanges(); if (n > 0) { a.addUpdateRange(0, n); a.needsUpdate = true; } };
/** A smooth line through points, three quarters round each corner as a wrist would draw it (Catmull and Rom). */
const curve = (a: number, b: number, c: number, d: number, f: number) => .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
const along = (L: THREE.Vector3[], n: number, u: number, o: THREE.Vector3) => { const i = Math.min(n - 2, Math.floor(u)), f = u - i, a = L[Math.max(0, i - 1)], b = L[i], c = L[i + 1], d = L[Math.min(n - 1, i + 2)]; o.set(curve(a.x, b.x, c.x, d.x, f), curve(a.y, b.y, c.y, d.y, f), curve(a.z, b.z, c.z, d.z, f)); };
export function instanced(n: number, attrs: Record<string, number>, b: THREE.BufferGeometry = new THREE.PlaneGeometry(2, 2)) { const g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.setAttribute('position', b.getAttribute('position')); g.setAttribute('uv', b.getAttribute('uv')); const A: Record<string, THREE.InstancedBufferAttribute> = {}; for (const k in attrs) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * attrs[k]), attrs[k]); A[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A[k]); } g.instanceCount = 0; return { g, A }; }

// ------------------------------------------------------------------ cards facing the eye
export type Card = { p: THREE.Vector3; v: THREE.Vector3; s: number; s1: number; c: THREE.Color; a: number; k: number; t: number; life: number; rot: number; vr: number; g: number; drag: number; st: number; floor?: number; pull?: THREE.Vector3; seed: number };
export const K = { spark: 0, star: 1, glow: 2, puff: 3, ink: 4, drop: 5, petal: 6, ring: 7, mote: 8 };
class Cards {
  list: Card[] = []; mesh: THREE.Mesh; private A: any; private g: THREE.InstancedBufferGeometry;
  constructor(public n: number, add: boolean, aux: THREE.Texture) {
    const { g, A } = instanced(n, { cp: 4, cc: 4, cm: 4, cv: 3 }); this.g = g; this.A = A; const m = matBase(add); const P = attribute('cp', 'vec4'), C = attribute('cc', 'vec4'), M = attribute('cm', 'vec4'), Vv = attribute('cv', 'vec3'); const q = positionGeometry.xy, R = cameraWorldMatrix; const X = R.mul(vec4(1, 0, 0, 0)).xyz, Y = R.mul(vec4(0, 1, 0, 0)).xyz, F = normalize(P.xyz.sub(cameraPosition)); const ca = cos(M.x), sa = sin(M.x);
    const face = X.mul(q.x.mul(ca).sub(q.y.mul(sa))).add(Y.mul(q.x.mul(sa).add(q.y.mul(ca)))).mul(P.w); const sp = length(Vv).max(.001), D = Vv.div(sp), S = normalize(cross(D, F)); const streak = D.mul(q.x.mul(P.w.add(sp.mul(M.w)))).add(S.mul(q.y).mul(P.w)); const wp = P.xyz.add(mix(face, streak, step(.001, M.w))); m.vertexNode = VP(wp);
    const vq = varying(q), vc = varying(C), vk = varying(M.y), vt = varying(M.z), vz = varying(viewZ(wp)), vs = varying(fract(P.w.mul(37).add(M.x.mul(3.1))));
    m.colorNode = Fn(() => {
      const r = length(vq).toVar(), a = float(0).toVar(), c = vc.rgb.toVar(), k = vk; const n = nz(vq.mul(.19).add(vec2(vs.mul(7), vs.mul(3)))).toVar();
      if (add) {
        If(k.lessThan(.5), () => { const e = float(1).sub(abs(vq.x)).max(0), w = float(1).sub(abs(vq.y)).max(0); a.assign(pow(w, 2).mul(pow(e, .6))); c.addAssign(pow(w, 7).mul(1.6)); })
          .ElseIf(k.lessThan(1.5), () => { const x = abs(vq.x), y = abs(vq.y); const s = float(.035).div(x.mul(y).mul(14).add(x.add(y).mul(.35)).add(.02)).mul(smoothstep(1, .15, r)); a.assign(s.min(4)); c.addAssign(s.mul(.5)); })
          .ElseIf(k.lessThan(2.5), () => { a.assign(pow(float(1).sub(r).max(0), 2.4)); })
          .ElseIf(k.lessThan(7.5), () => { const R0 = float(.86); a.assign(smoothstep(.14, 0, abs(r.sub(R0))).mul(n.g.mul(.8).add(.6))); })
          .Else(() => { a.assign(smoothstep(1, .2, r)); c.addAssign(smoothstep(.5, 0, r)); });
      } else {
        If(k.lessThan(3.5), () => { const d = float(1).sub(r).sub(float(1).sub(n.r).mul(.75)).sub(vt.mul(.62)); a.assign(smoothstep(.0, .10, d)); c.mulAssign(mix(float(.62), float(1.1), smoothstep(-.25, .5, vq.y.add(n.g.sub(.5)).add(d)))); })
          .ElseIf(k.lessThan(4.5), () => { // ink in the air: a dense wet rim, a thinner middle where the paper shows through, torn open from within as it goes
          const m = nz(vq.mul(.46).add(vec2(vs.mul(5), vs.mul(11)))).toVar(), d = float(1).sub(r).sub(n.b.mul(.66)).sub(m.r.mul(.16)).sub(vt.mul(.40)).toVar(), body = smoothstep(.02, .30, d).toVar(), hole = smoothstep(vt.mul(1.15).sub(.42), vt.mul(1.15).sub(.26), m.g.mul(.62).add(n.g.mul(.38)));
          a.assign(smoothstep(.0, .045, d).mul(mix(float(1), hole, smoothstep(.0, .10, d))).mul(mix(float(.96), m.b.mul(.34).add(.60), body))); c.mulAssign(mix(float(.55), m.r.mul(1.9).add(1.1), body)); c.addAssign(U.ambTop.mul(U.ambPow).mul(smoothstep(.25, .85, vq.y.mul(.55).add(m.g))).mul(body).mul(.05)); })
          .ElseIf(k.lessThan(5.5), () => { a.assign(smoothstep(.9, .75, r)); c.addAssign(smoothstep(.42, .16, length(vq.sub(vec2(-.3, .35)))).mul(smoothstep(.02, .3, max(vc.r, max(vc.g, vc.b))).mul(.5).add(.035))); /* water glints, ink only gleams */ })
          .Else(() => { const e = length(vec2(vq.x.mul(1.9), vq.y.add(vq.x.mul(vq.x).mul(.8)))); a.assign(smoothstep(.95, .85, e)); c.mulAssign(vq.y.mul(.25).add(.9)); });
        c.mulAssign(U.ambTop.mul(U.ambPow).add(U.sunCol.mul(U.sunPow).mul(.55)).add(U.flashCol.mul(U.flash)).mul(k.lessThan(4.5).and(k.greaterThan(3.5)).select(float(.35), float(1))));
      }
      return vec4(add ? c.mul(a).mul(vc.a).mul(soft(aux, vz.sub(.25), .3)).mul(smoothstep(.35, 1.3, vz)) : c, add ? 1 : a.mul(vc.a).mul(soft(aux, vz, .3)).mul(smoothstep(.35, 1.3, vz)));
    })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false;
  }
  add(o: Partial<Card> & { p: THREE.Vector3 }) { if (this.list.length >= this.n) this.list.shift(); const c: Card = { v: new THREE.Vector3(), s: .1, s1: -1, a: 1, k: 0, t: 0, life: .4, rot: 0, vr: 0, g: 0, drag: 0, st: 0, seed: Math.random(), ...o, c: o.c ? o.c.clone() : new THREE.Color(1, 1, 1), p: o.p.clone() } as Card; if (o.v) c.v = o.v.clone(); this.list.push(c); return c; }
  update(dt: number) {
    const L = this.list; let j = 0; for (const c of L) { c.t += dt; if (c.t >= c.life) continue; c.v.y -= c.g * dt; const d = Math.exp(-c.drag * dt); c.v.multiplyScalar(d); if (c.pull) c.v.addScaledVector(v0.copy(c.pull).sub(c.p), dt * 9); c.p.addScaledVector(c.v, dt); if (c.floor !== undefined && c.p.y < c.floor) { c.p.y = c.floor; c.v.y *= -.35; c.v.x *= .6; c.v.z *= .6; } c.rot += c.vr * dt; L[j++] = c; } L.length = j;
    const { cp, cc, cm, cv } = this.A, PA = cp.array, CA = cc.array, MA = cm.array, VA = cv.array; for (let i = 0; i < j; i++) { const c = L[i], u = c.t / c.life, s = c.s1 < 0 ? c.s : c.s + (c.s1 - c.s) * (1 - (1 - u) * (1 - u)); const f = c.k === K.puff || c.k === K.ink ? 1 : c.k === K.petal || c.k === K.drop ? Math.min(1, (1 - u) * 5) : (1 - u) * (1 - u * u * .3); const q = i * 4, e = i * 3; PA[q] = c.p.x; PA[q + 1] = c.p.y; PA[q + 2] = c.p.z; PA[q + 3] = s; CA[q] = c.c.r; CA[q + 1] = c.c.g; CA[q + 2] = c.c.b; CA[q + 3] = c.a * f; MA[q] = c.rot; MA[q + 1] = c.k; MA[q + 2] = u; MA[q + 3] = c.st; VA[e] = c.v.x; VA[e + 1] = c.v.y; VA[e + 2] = c.v.z; } send(cp, j * 4); send(cc, j * 4); send(cm, j * 4); send(cv, j * 3); this.g.instanceCount = j; this.mesh.visible = j > 0;
  }
}
// ------------------------------------------------------------------ cards lying in a plane
export type Plane = { p: THREE.Vector3; r: number; r1: number; x: THREE.Vector3; n: THREE.Vector3; c: THREE.Color; a: number; k: number; t: number; life: number; m: [number, number, number, number]; follow?: THREE.Object3D; off?: THREE.Vector3 };
export const P = { slash: 0, shock: 1, crack: 2, sigil: 3, warn: 4, splash: 5, scorch: 6, cone: 7 };
class Planes {
  list: Plane[] = []; mesh: THREE.Mesh; private A: any; private g: THREE.InstancedBufferGeometry;
  constructor(public n: number, add: boolean, aux: THREE.Texture) {
    const { g, A } = instanced(n, { pp: 4, px: 4, pn: 4, pc: 4, pm: 4 }); this.g = g; this.A = A; const m = matBase(add); const p0 = attribute('pp', 'vec4'), X = attribute('px', 'vec4'), N = attribute('pn', 'vec4'), C = attribute('pc', 'vec4'), M = attribute('pm', 'vec4'); const q = positionGeometry.xy; const Y = cross(N.xyz, X.xyz); const wp = p0.xyz.add(X.xyz.mul(q.x).add(Y.mul(q.y)).mul(p0.w)); m.vertexNode = VP(wp);
    const vq = varying(q), vc = varying(C), k = varying(X.w), t = varying(N.w), M4 = varying(M), vz = varying(viewZ(wp)), wP = varying(wp);
    m.colorNode = Fn(() => {
      const r = length(vq).toVar(), an = atan(vq.y, vq.x).toVar(), a = float(0).toVar(), c = vc.rgb.toVar();
      if (add) {
        If(k.lessThan(.5), () => { // a loaded brush swung hard: white at the lip, colour behind it, bristles torn at the tail
          const A0 = M4.x, dir = M4.y, th = M4.z, e = an.mul(dir), hd = mix(A0.negate().sub(.15), A0.add(.2), float(1).sub(pow(float(1).sub(saturate(t.mul(2.6))), 2.4))).toVar(), tl = mix(A0.negate().sub(.2), A0.add(.2), pow(saturate(t.mul(1.15).sub(.12)), 1.5)).toVar(); const u = saturate(e.sub(tl).div(max(hd.sub(tl), .05))).toVar(); const sh = pow(sin(u.mul(3.1416)).max(0), .55).mul(smoothstep(0, .25, u)).toVar(); const w = th.mul(sh), d = float(.97).sub(r).div(w.max(.001)).toVar();
          const br = nz(vec2(r.mul(2.3).add(M4.w), e.mul(.085).add(M4.w.mul(.37)))).g.mul(.6).add(nz(vec2(r.mul(5.1).add(M4.w.mul(2)), e.mul(.05))).r.mul(.4)).toVar(); const inside = smoothstep(-.03, .04, d).mul(smoothstep(1, .55, d.add(br.sub(.5).mul(1.1)))).mul(e.greaterThan(tl).and(e.lessThan(hd)).select(1, 0)); const tear = smoothstep(.0, .22, br.sub(float(1).sub(u).mul(.62)).add(.12)); a.assign(inside.mul(tear).mul(smoothstep(1, .55, t))); c.assign(mix(c, vec3(1.9), smoothstep(.42, .0, d).mul(.85).mul(smoothstep(.15, .6, u)))); c.mulAssign(1.5);
        }).ElseIf(k.lessThan(1.5), () => { const n = nz(vec2(an.mul(.32), t.mul(.3))).g; const w = mix(float(.3), float(.03), t); const d = float(.95).sub(r); a.assign(smoothstep(0, .02, d).mul(smoothstep(w.mul(n.add(.6)), 0, d)).mul(pow(float(1).sub(t), 1.4))); c.addAssign(smoothstep(.05, 0, d).mul(.9)); })
          .ElseIf(k.lessThan(2.5), () => { const n = nz(vq.mul(.33).add(M4.w)).toVar(), sec = nz(vec2(an.mul(.95).add(M4.w.mul(3)), .3)).b; const ln = smoothstep(.055, .0, abs(n.a.sub(nz(vq.mul(.33).add(M4.w).add(.05)).a)).add(r.mul(.02))).mul(smoothstep(.98, .3, r.add(sec.mul(.3)))); a.assign(ln.mul(pow(float(1).sub(t), 1.6)).mul(2)); })
          .ElseIf(k.lessThan(3.5), () => { const T = U.time; const ring = (R: any, w: number) => smoothstep(w, 0, abs(r.sub(R))); const rays = smoothstep(.72, .8, sin(an.mul(16).add(T.mul(1.2)))).mul(smoothstep(.02, 0, abs(r.sub(.74)).sub(.05))); const drops = smoothstep(.055, .03, length(vec2(fract(an.div(6.28318).mul(8).sub(T.mul(.06))).sub(.5).mul(.62), r.sub(.52)))); a.assign(ring(.92, .018).add(ring(.62, .010)).add(ring(.40, .008)).add(rays.mul(.8)).add(drops).mul(smoothstep(0, .15, t)).mul(smoothstep(1, .7, t)).mul(smoothstep(t.mul(6), t.mul(6).sub(.4), r))); })
          .ElseIf(k.lessThan(4.5), () => { const f = saturate(t.div(M4.x.max(.01))); a.assign(smoothstep(.035, 0, abs(r.sub(.96))).add(smoothstep(f, f.sub(.04), r).mul(.22)).add(smoothstep(.04, 0, abs(r.sub(f))).mul(.7)).mul(smoothstep(1, .92, r.sub(.02))).mul(smoothstep(1, .96, t))); })
          .ElseIf(k.lessThan(5.5), () => { const w = float(.12), R0 = t.mul(.85).add(.1); a.assign(smoothstep(w, 0, abs(r.sub(R0))).mul(float(1).sub(t)).add(smoothstep(w.mul(.6), 0, abs(r.sub(R0.mul(.55)))).mul(float(1).sub(t)).mul(.6))); })
          .ElseIf(k.lessThan(6.5), () => { a.assign(pow(float(1).sub(r).max(0), 1.6).mul(float(1).sub(t)).mul(nz(vq.mul(.4).add(M4.w)).r.mul(1.2))); })
          .Else(() => { const f = saturate(t.div(M4.x.max(.01))); const inA = smoothstep(M4.y, M4.y.sub(.05), abs(an)); a.assign(inA.mul(smoothstep(1, .97, r)).mul(smoothstep(f, f.sub(.05), r).mul(.28).add(.10).add(smoothstep(.03, 0, abs(r.sub(f))).mul(.6)).add(smoothstep(.06, 0, abs(abs(an).sub(M4.y).add(.04))).mul(.5))).mul(smoothstep(1, .96, t))); });
        return vec4(c.mul(a).mul(vc.a).mul(soft(aux, vz.sub(.45), .25)).mul(smoothstep(.9, 2.5, vz)), 1); // whatever sweeps past the lens must not cover the picture
      }
      // ink lying on the ground: burns, splashes, broken stone
      const n = nz(vq.mul(.36).add(M4.w)).toVar(); If(k.lessThan(2.5), () => { const sec = nz(vec2(an.mul(.62).add(M4.w), .7)).b; const cr = smoothstep(.07, .02, abs(n.r.sub(.5)).add(r.mul(.055))).add(smoothstep(.06, .01, abs(nz(vq.mul(.23).add(M4.w.mul(2))).r.sub(.5)).add(r.mul(.03)))); a.assign(saturate(cr).mul(smoothstep(1, .55, r.add(sec.mul(.35))))); }).Else(() => { a.assign(smoothstep(.05, .30, float(1).sub(r).sub(n.b.mul(.55)))); }); void wP; void brush;
      return vec4(c, a.mul(vc.a).mul(smoothstep(1, .6, t)).mul(soft(aux, vz.sub(.45), .25)));
    })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; void floor; void min; void saturate; void uv; void uniform; void dot;
  }
  add(o: Partial<Plane> & { p: THREE.Vector3; r: number }) { if (this.list.length >= this.n) this.list.shift(); const c: Plane = { r1: -1, x: new THREE.Vector3(1, 0, 0), n: new THREE.Vector3(0, 1, 0), a: 1, k: 0, t: 0, life: .4, m: [1, 1, .5, Math.random() * 9], ...o, c: o.c ? o.c.clone() : new THREE.Color(1, 1, 1), p: o.p.clone() } as Plane; this.list.push(c); return c; }
  /** `foe`: the enemies' time, which slows and stops on its own; a warning on the ground keeps it. */
  update(dt: number, foe = dt) {
    const L = this.list; let j = 0; for (const c of L) { c.t += c.k === P.warn ? foe : dt; if (c.t < c.life) L[j++] = c; } L.length = j; const { pp, px, pn, pc, pm } = this.A; for (let i = 0; i < j; i++) { const c = L[i], u = c.t / c.life, r = c.r1 < 0 ? c.r : c.r + (c.r1 - c.r) * (1 - (1 - u) ** 2.2); if (c.follow) { c.follow.getWorldPosition(c.p); if (c.off) c.p.add(c.off); } const q = i * 4, A = pp.array, X = px.array, N = pn.array, C = pc.array; A[q] = c.p.x; A[q + 1] = c.p.y; A[q + 2] = c.p.z; A[q + 3] = r; X[q] = c.x.x; X[q + 1] = c.x.y; X[q + 2] = c.x.z; X[q + 3] = c.k; N[q] = c.n.x; N[q + 1] = c.n.y; N[q + 2] = c.n.z; N[q + 3] = u; C[q] = c.c.r; C[q + 1] = c.c.g; C[q + 2] = c.c.b; C[q + 3] = c.a; pm.array.set(c.m, q); } send(pp, j * 4); send(px, j * 4); send(pn, j * 4); send(pc, j * 4); send(pm, j * 4); this.g.instanceCount = j; this.mesh.visible = j > 0;
  }
}
// ------------------------------------------------------------------ ribbons
const SEG = 26, JAG = 33;
/** Where the joints of a bolt lie between its ends: a great one has them closer together where it strikes. */
const steps: Record<number, number[]> = {}, STEP = (n: number) => steps[n] ||= Array.from({ length: n }, (_, i) => n < JAG ? i / (n - 1) : 1 - (1 - i / (n - 1)) ** 1.5);
class Ribbons {
  mesh: THREE.Mesh; pos: Float32Array; dat: Float32Array; col: Float32Array; g = new THREE.BufferGeometry(); used = 0;
  constructor(public n: number, bolt: boolean, aux: THREE.Texture, private seg = SEG) {
    const V = n * seg * 2; this.pos = new Float32Array(V * 3); this.dat = new Float32Array(V * 4); this.col = new Float32Array(V * 4); const ix: number[] = []; for (let k = 0; k < n; k++) for (let i = 0; i < seg - 1; i++) { const a = (k * seg + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.g.setIndex(ix); const A = (nm: string, a: Float32Array, s: number) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(nm, b); }; A('position', this.pos, 3); A('rd', this.dat, 4); A('rc', this.col, 4);
    const m = matBase(true), P0 = attribute('position', 'vec3'), d = varying(attribute('rd', 'vec4')), c = varying(attribute('rc', 'vec4')), z = varying(viewZ(P0)); m.vertexNode = VP(P0);
    m.colorNode = Fn(() => { const v = d.y, u = d.x; if (bolt) { const e = float(1).sub(abs(v)); const core = smoothstep(.62, .82, e), gl = pow(e.max(0), 2.2).mul(.5); return vec4(mix(c.rgb.mul(gl), vec3(1.6).add(c.rgb), core).mul(c.a).mul(soft(aux, z.sub(.2), .2)), 1); } const br = nz(vec2(v.mul(1.4).add(d.z), u.mul(.28).add(d.z.mul(.7)))).g; const a = pow(u.max(0), 1.3).mul(smoothstep(0, .3, br.add(u.mul(.8)).sub(.45))).mul(smoothstep(0, .12, v)); return vec4(mix(c.rgb, vec3(1.5), smoothstep(.72, 1, v).mul(u)).mul(a).mul(c.a).mul(mix(float(.35), float(1.2), v)).mul(soft(aux, z.sub(.3), .2)).mul(smoothstep(.7, 2.1, z)), 1); })();
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.g.setDrawRange(0, 0);
  }
  begin() { this.used = 0; }
  strip(A: THREE.Vector3[], B: THREE.Vector3[], n: number, c: THREE.Color, a: number, seed: number, bolt: boolean) { if (this.used >= this.n) return; const S = this.seg, o = this.used++ * S * 2; for (let i = 0; i < S; i++) { const k = Math.min(i, n - 1), u = k / Math.max(1, n - 1); for (let s = 0; s < 2; s++) { const p = s ? B[k] : A[k], q = o + i * 2 + s; this.pos[q * 3] = p.x; this.pos[q * 3 + 1] = p.y; this.pos[q * 3 + 2] = p.z; this.dat[q * 4] = u; this.dat[q * 4 + 1] = bolt ? s * 2 - 1 : s; this.dat[q * 4 + 2] = seed; this.col[q * 4] = c.r; this.col[q * 4 + 1] = c.g; this.col[q * 4 + 2] = c.b; this.col[q * 4 + 3] = a; } } }
  end() { this.g.setDrawRange(0, this.used * (this.seg - 1) * 6); const n = this.used * this.seg * 2; send(this.g.attributes.position, n * 3); send(this.g.attributes.rd, n * 4); send(this.g.attributes.rc, n * 4); this.mesh.visible = this.used > 0; }
}
export class Trail { tips: THREE.Vector3[] = []; roots: THREE.Vector3[] = []; on = false; a = 0; c = new THREE.Color(0x9fdcff); seed = Math.random() * 9; keep = 7; constructor(public obj: THREE.Object3D, public t0: THREE.Vector3, public t1: THREE.Vector3) {} }
type Bolt = { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Color; w: number; t: number; life: number; j: number; pts: THREE.Vector3[]; ws: number[]; re: number; fa?: () => THREE.Vector3; fb?: () => THREE.Vector3; amp: number; /** a branch: the bolt and the joint it grows from, and how far it reaches */ of?: Bolt; at: number; to: THREE.Vector3; lamp?: { pos: THREE.Vector3 } };
export class FX {
  add: Cards; mul: Cards; planes: Planes; ground: Planes; trails: Trail[] = []; bolts: Bolt[] = []; private tr: Ribbons; private br: Ribbons; private A = Array.from({ length: JAG }, () => new THREE.Vector3()); private B = Array.from({ length: JAG }, () => new THREE.Vector3()); private Q = Array.from({ length: JAG }, () => new THREE.Vector3());
  constructor(public pipe: Pipeline, k = 1) { const a = pipe.aux; this.add = new Cards(Math.round(420 * k), true, a); this.mul = new Cards(Math.round(260 * k), false, a); this.planes = new Planes(64, true, a); this.ground = new Planes(28, false, a); this.tr = new Ribbons(8, false, a); this.br = new Ribbons(56, true, a, JAG); [this.ground.mesh, this.mul.mesh, this.planes.mesh, this.tr.mesh, this.br.mesh, this.add.mesh].forEach((m, i) => { m.renderOrder = i; pipe.fx.add(m); }); }
  clear() { this.add.list.length = this.mul.list.length = this.planes.list.length = this.ground.list.length = this.bolts.length = 0; for (const t of this.trails) { t.tips.length = t.roots.length = 0; } }
  update(dt: number, cam: THREE.Vector3, foe = dt) {
    this.add.update(dt); this.mul.update(dt); this.planes.update(dt, foe); this.ground.update(dt); this.tr.begin();
    for (const t of this.trails) {
      t.a += ((t.on ? 1 : 0) - t.a) * Math.min(1, dt * (t.on ? 40 : 16)); if (t.on || t.tips.length) { if (t.on) { t.obj.updateWorldMatrix(true, false); const full = t.tips.length >= t.keep; t.tips.push((full ? t.tips.shift()! : new THREE.Vector3()).copy(t.t1).applyMatrix4(t.obj.matrixWorld)); t.roots.push((full ? t.roots.shift()! : new THREE.Vector3()).copy(t.t0).applyMatrix4(t.obj.matrixWorld)); } else { t.tips.shift(); t.roots.shift(); } }
      const n = t.tips.length; if (n < 3 || t.a < .02) continue; for (let i = 0; i < SEG; i++) { const u = i / (SEG - 1) * (n - 1); along(t.roots, n, u, this.A[i]); along(t.tips, n, u, this.B[i]); } this.tr.strip(this.A, this.B, SEG, t.c, t.a, t.seed, false);
    } this.tr.end(); this.br.begin(); let j = 0;
    for (const b of this.bolts) {
      b.t += dt; if (b.t > b.life) continue; this.bolts[j++] = b; b.re -= dt; if (b.of) { this.joint(b.of, b.at, b.a); b.b.copy(b.a).add(b.to); } if (b.fa) b.a.copy(b.fa()); if (b.fb) b.b.copy(b.fb()); if (b.re <= 0) { b.re = .045; this.jag(b); }
      const N = b.pts.length, U = STEP(N), Q = this.Q, end = Math.max(2.5, b.a.distanceTo(b.b) * 2), thin = b.w * (1 - .5 * b.t / b.life); for (let i = 0; i < N; i++) this.joint(b, i, Q[i]); b.lamp?.pos.copy(Q[N * .55 | 0]); /* its light is on the line, or a ball of glow hangs beside it */
      for (let i = 0; i < N; i++) { const u = U[i], q = Q[i], w = thin * b.ws[i] * (b.j ? (1 - u) ** .7 : Math.min(1, u * end, (1 - u) * end)); v1.copy(q).sub(cam); const near = v1.length() * .045 + 1e-4, p = Q[Math.max(0, i - 1)]; v0.copy(Q[Math.min(N - 1, i + 1)]).sub(p); const c = i ? v0.dot(v2.copy(q).sub(p)) / (v0.length() * v2.length() + 1e-6) : 1, W = w > 0 ? Math.max(near * .03, w / (1 + w / near)) * Math.max(.2, c) : 0; v1.cross(v0).normalize().multiplyScalar(W); /* pinched where it turns sharply */ /* close to the eye a bolt grows slower than it comes nearer, or it is a plank; far off it keeps a hair's breadth, or it is dots */ this.A[i].copy(q).sub(v1); this.B[i].copy(q).add(v1); } this.br.strip(this.A, this.B, N, b.c, (1 - b.t / b.life) ** .6 * (b.j ? .85 : 1), 0, true);
    } this.bolts.length = j; this.br.end();
  }
  private joint(b: Bolt, i: number, out: THREE.Vector3) { return out.copy(b.b).sub(b.a).multiplyScalar(STEP(b.pts.length)[i]).add(b.a).add(b.pts[i]); }
  /** Broken in the middle, each half again, and so on: crooked at every size. The breadth is broken the same way. */
  private jag(b: Bolt) { const N = b.pts.length, L = b.a.distanceTo(b.b) * b.amp, P = b.pts, W = b.ws, U = STEP(N); const off = (lo: number, hi: number, amp: number, k: number) => { if (hi - lo < 2) return; const m = (lo + hi) >> 1, r = L * (U[hi] - U[lo]) * amp, f = (U[m] - U[lo]) / (U[hi] - U[lo]); P[m].copy(P[lo]).lerp(P[hi], f).add(v1.set(rnd(-r, r), rnd(-r, r), rnd(-r, r))); W[m] = Math.max(.3, (W[lo] + W[hi]) / 2 + rnd(-k, k)); off(lo, m, amp * 1.12, k * .7); off(m, hi, amp * 1.12, k * .7); }; P[0].set(0, 0, 0); P[N - 1].set(0, 0, 0); W[0] = W[N - 1] = 1; off(0, N - 1, .13, .45); }
  // -------------------------------------------------------------- vocabulary
  bolt(a: THREE.Vector3, b: THREE.Vector3, o: { c?: number; w?: number; life?: number; amp?: number; branches?: number; fa?: () => THREE.Vector3; fb?: () => THREE.Vector3; light?: number } = {}) {
    const mk = (a: THREE.Vector3, b: THREE.Vector3, w: number, j: number, of?: Bolt, at = 0) => { const n = j > 1 ? 9 : j ? 17 : JAG, k: Bolt = { a: a.clone(), b: b.clone(), c: new THREE.Color(o.c ?? 0x7fd0ff).multiplyScalar(1.6), w, t: 0, life: o.life ?? .2, j, re: 0, amp: j ? Math.max(1, o.amp ?? 1) : o.amp ?? 1, pts: Array.from({ length: n }, () => new THREE.Vector3()), ws: new Array(n).fill(1), fa: j ? undefined : o.fa, fb: j ? undefined : o.fb, of, at, to: b.clone().sub(a) }; if (this.bolts.length > 54) this.bolts.shift(); this.bolts.push(k); return k; };
    const w = o.w ?? .05, main = mk(a, b, w, 0), L = a.distanceTo(b), D = b.clone().sub(a).normalize(), e = new THREE.Vector3(), out = (l: number, s: number) => e.copy(D).multiplyScalar(l * rnd(.4, 1)).add(v0.set(rnd(-1, 1), rnd(-.6, .4), rnd(-1, 1)).multiplyScalar(l * s));
    for (let i = 0; i < (o.branches ?? 0); i++) { const l = L * rnd(.14, .34), at = Math.round(rnd(.12, .85) * (JAG - 1)), k = mk(a, out(l, .75).add(a), w * .5, 1, main, at); if (l > 1.2) mk(a, out(l * .5, 1).add(a), w * .3, 2, k, Math.round(rnd(4, 11))); } if (o.light) main.lamp = lights.add(v0.copy(a).lerp(b, .7), o.c ?? 0x7fd0ff, o.light, 9, { life: (o.life ?? .2) * 1.4, prio: 4 });
  }
  strike(p: THREE.Vector3, o: { c?: number; h?: number; w?: number; r?: number; flash?: number } = {}) { // from the sky
    const top = p.clone().add(new THREE.Vector3(rnd(-3, 3), o.h ?? 16, rnd(-3, 3))); this.bolt(top, p, { c: o.c, w: o.w ?? .16, life: .34, branches: 4, light: 16 }); this.bolt(top, p, { c: o.c, w: (o.w ?? .16) * .5, life: .22, amp: 1.6 }); this.shock(p, o.r ?? 3, o.c ?? 0x8fdcff, .45); this.crack(p, (o.r ?? 3) * .6, o.c ?? 0x8fdcff); this.sparks(p, 22, o.c ?? 0xaee6ff, 8, { up: 1 }); (U.flash as any).value = Math.max((U.flash as any).value, o.flash ?? .5); (U.flashDir as any).value.set(0, 1, .2).normalize(); }
  sparks(p: THREE.Vector3, n: number, c: number, sp = 6, o: { dir?: THREE.Vector3; up?: number; s?: number; life?: number; g?: number; floor?: number; cone?: number } = {}) { c0.set(c).multiplyScalar(2); for (let i = 0; i < n; i++) { v0.set(rnd(-1, 1), rnd(-1, 1) + (o.up ?? .2), rnd(-1, 1)).normalize(); if (o.dir) v0.multiplyScalar(o.cone ?? .7).add(o.dir).normalize(); this.add.add({ p, v: v0.multiplyScalar(sp * rnd(.35, 1.1)), s: (o.s ?? .018) * rnd(.6, 1.3), c: c0, life: (o.life ?? .38) * rnd(.5, 1.3), g: o.g ?? 12, drag: 2.2, st: .028, k: K.spark, floor: o.floor }); } }
  star(p: THREE.Vector3, s = .6, c = 0xffffff, life = .16, rot = rnd(3)) { this.add.add({ p, s: s * .5, s1: s, c: c0.set(c).multiplyScalar(1.6), life, k: K.star, rot }); }
  glow(p: THREE.Vector3, s: number, c: number, life = .25, a = 1) { this.add.add({ p, s, s1: s * 1.5, c: c0.set(c), life, k: K.glow, a }); }
  puff(p: THREE.Vector3, n: number, c = 0xb8b4b0, s = .35, sp = 1.4, o: { up?: number; life?: number; dir?: THREE.Vector3; a?: number } = {}) { c0.set(c); for (let i = 0; i < n; i++) { const a = rnd(6.283); v0.set(Math.cos(a), rnd(.1, .6) * (o.up ?? 1), Math.sin(a)).multiplyScalar(sp * rnd(.5, 1.2)); if (o.dir) v0.addScaledVector(o.dir, sp); this.mul.add({ p: v1.copy(p).addScaledVector(v0, .05), v: v0, s: s * rnd(.5, .8), s1: s * rnd(1, 1.7), c: c0, life: (o.life ?? .7) * rnd(.7, 1.2), k: K.puff, rot: rnd(6), vr: rnd(-1, 1), drag: 3, a: o.a ?? .85 }); } }
  ink(p: THREE.Vector3, n: number, c = 0x1a1f3a, sp = 4, dir?: THREE.Vector3) { c0.set(c); for (let i = 0; i < n; i++) { v0.set(rnd(-1, 1), rnd(-.3, 1.2), rnd(-1, 1)).normalize(); if (dir) v0.multiplyScalar(.6).add(dir); const b = i % 3 === 0; this.mul.add({ p, v: v0.multiplyScalar(sp * rnd(.3, 1)), s: b ? rnd(.12, .26) : rnd(.03, .08), s1: b ? rnd(.3, .6) : -1, c: c0, life: rnd(.35, .8), k: b ? K.ink : K.drop, rot: rnd(6), g: b ? 2 : 13, drag: b ? 4 : 1 }); } }
  /** What is left of a sorrow: rain falling upward. */
  release(p: THREE.Vector3, h: number, c = 0x9fd8ff, n = 30) { c0.set(c).multiplyScalar(1.5); for (let i = 0; i < n; i++) { v0.set(rnd(-.4, .4), rnd(0, h), rnd(-.4, .4)).add(p); this.add.add({ p: v0, v: v1.set(rnd(-.15, .15), rnd(.8, 2.6), rnd(-.15, .15)), s: rnd(.012, .03), c: c0, life: rnd(1, 2.4), k: K.mote, g: -1.2, drag: .6 }); } }
  petals(p: THREE.Vector3, n: number, c: number, sp = 3) { for (let i = 0; i < n; i++) this.mul.add({ p, v: v0.set(rnd(-1, 1), rnd(0, 1), rnd(-1, 1)).multiplyScalar(sp), s: rnd(.05, .1), c: c0.set(c), life: rnd(.8, 1.8), k: K.petal, rot: rnd(6), vr: rnd(-6, 6), g: 1.4, drag: 2.4 }); }
  slash(p: THREE.Vector3, fwd: THREE.Vector3, roll: number, r: number, c: number, o: { arc?: number; th?: number; life?: number; dir?: number; pitch?: number; a?: number; follow?: THREE.Object3D } = {}) { // an arc centred on `fwd`, tilted by roll
    const f = fwd.clone().normalize(), up = new THREE.Vector3(0, 1, 0); if (o.pitch) f.applyAxisAngle(v0.copy(up).cross(f).normalize(), -o.pitch).normalize(); const n = up.clone().addScaledVector(f, -up.dot(f)).normalize().applyAxisAngle(f, roll); this.planes.add({ p, r, x: f, n, c: c0.set(c).multiplyScalar(1.3), life: o.life ?? .3, k: P.slash, m: [o.arc ?? 1.5, o.dir ?? 1, o.th ?? .34, rnd(9)], a: o.a ?? 1, follow: o.follow, off: o.follow ? p.clone().sub(o.follow.getWorldPosition(new THREE.Vector3())) : undefined }); }
  /** The ground as it is seen: where one wades, that is the water. */ private top(y: number) { const w = (U.waterY as any).value; return y < w && y > w - .6 ? w : y; }
  shock(p: THREE.Vector3, r: number, c = 0xffffff, life = .4, a = 1) { this.planes.add({ p: v0.copy(p).setY(this.top(p.y) + .06), r: r * .2, r1: r, c: c0.set(c).multiplyScalar(1.4), life, k: P.shock, a }); }
  crack(p: THREE.Vector3, r: number, c = 0x8fdcff) { this.ground.add({ p: v0.copy(p).setY(p.y + .03), r, c: c0.set(0x06060c), life: 3.2, k: P.crack, a: .85 }); this.planes.add({ p: v0.copy(p).setY(p.y + .035), r, c: c0.set(c).multiplyScalar(2), life: .8, k: P.crack }); }
  sigil(p: THREE.Vector3, r: number, c: number, life = 1) { this.planes.add({ p: v0.copy(p).setY(p.y + .05), r, c: c0.set(c).multiplyScalar(1.3), life, k: P.sigil }); }
  /** A danger zone that fills as the blow comes. */
  warn(p: THREE.Vector3, r: number, t: number, c = 0xff3b30) { return this.planes.add({ p: v0.copy(p).setY(p.y + .06), r, c: c0.set(c), life: t + .06, k: P.warn, m: [t / (t + .06), 0, 0, 0] }); }
  warnCone(p: THREE.Vector3, dir: THREE.Vector3, r: number, half: number, t: number, c = 0xff3b30) { return this.planes.add({ p: v0.copy(p).setY(p.y + .06), r, x: dir.clone().setY(0).normalize(), c: c0.set(c), life: t + .06, k: P.cone, m: [t / (t + .06), half, 0, 0] }); }
  splash(p: THREE.Vector3, r = .5, a = .5) { this.planes.add({ p: v0.copy(p).setY(this.top(p.y) + .03), r: r * .4, r1: r, c: c0.set(0xb8c8ff), life: .5, k: P.splash, a }); }
  hit(p: THREE.Vector3, dir: THREE.Vector3, k = 1, c = 0xbfe8ff) { this.star(p, .55 + .5 * k, 0xffffff, .13 + .05 * k); this.glow(p, .45 * k + .2, c, .2, .8); this.sparks(p, 8 + 10 * k | 0, c, 7 + 4 * k, { dir, up: .3 }); this.ink(p, 5 + 5 * k | 0, 0x1c2140, 4 + 2 * k, dir); lights.add(p, c, 5 * k, 6, { life: .16, prio: 3 }); }
  clang(p: THREE.Vector3, dir: THREE.Vector3, c = 0xffd890) { this.star(p, 1.1, 0xffffff, .2); this.sparks(p, 26, c, 10, { dir, up: .5, cone: 1.3 }); this.add.add({ p, s: .1, s1: .9, c: c0.set(c), life: .22, k: K.ring }); lights.add(p, c, 9, 8, { life: .2, prio: 4 }); }
}
// ------------------------------------------------------------------ the feel of a blow: stops, shakes, bent lenses
export class Feel {
  stop = 0; slow = 1; slowT = 0; slowTo = .25; shakeA = 0; shakeV = new THREE.Vector3(); kick = new THREE.Vector3(); fovK = 0; impactT = 0; private impQ: [number, number][] = []; caT = 0; linesT = 0; lines = 0; rad = 0; scale = 1; enabled = true; private t = 0;
  constructor(public pipe: Pipeline) {}
  hitstop(t: number) { if (this.enabled) this.stop = Math.max(this.stop, t); }
  shake(a: number, dir?: THREE.Vector3) { if (!this.enabled) return; this.shakeA = Math.min(1, Math.max(this.shakeA, a)); if (dir) this.kick.addScaledVector(dir, a * .3); }
  slowmo(k: number, t: number) { this.slowTo = k; this.slowT = t; }
  /** Two-ink pictures for a few frames, as in the hand-drawn thing. */
  /** For eyes that do not like flashing light: no inverted frames, dim lightning. */ soft = false;
  impact(n = 3, a = 0xffffff, b = 0x05030a) { if (this.soft) return; const u = this.pipe.u as any; u.impactA.value.set(a); u.impactB.value.set(b); this.impQ = []; for (let i = 0; i < n; i++) this.impQ.push([i % 2 ? 2 : 1, .042]); }
  lens(ca: number, rad = 0) { this.caT = Math.max(this.caT, ca); this.rad = Math.max(this.rad, rad); }
  speed(k: number, t = .3) { this.lines = Math.max(this.lines, k); this.linesT = t; }
  update(rdt: number) { // returns how fast the world should run
    this.t += rdt; const u = this.pipe.u as any; if (this.slowT > 0) this.slowT -= rdt; const want = this.slowT > 0 ? this.slowTo : 1; this.slow += (want - this.slow) * (1 - Math.exp(-rdt * (want < this.slow ? 30 : 9))); let k = this.slow; if (this.stop > 0) { this.stop -= rdt; k *= .03; }
    this.shakeA *= Math.exp(-rdt * 6.5); const s = this.shakeA * this.shakeA * .32; this.shakeV.set(Math.sin(this.t * 71) + Math.sin(this.t * 43), Math.sin(this.t * 61 + 1) + Math.sin(this.t * 37), Math.sin(this.t * 53 + 2)).multiplyScalar(s * .5).add(this.kick); this.kick.multiplyScalar(Math.exp(-rdt * 14)); this.fovK *= Math.exp(-rdt * 5);
    if (this.impQ.length) { const q = this.impQ[0]; q[1] -= rdt; u.impact.value = 1; if (q[0] === 2) { const a = u.impactA.value, b = u.impactB.value; if (!(q as any).s) { c0.copy(a); a.copy(b); b.copy(c0); (q as any).s = 1; } } else if (!(q as any).s) (q as any).s = 1; if (q[1] <= 0) this.impQ.shift(); } else u.impact.value = 0;
    this.caT *= Math.exp(-rdt * 7); if (this.caT < .012) this.caT = 0; u.ca.value = this.caT; this.rad *= Math.exp(-rdt * 6); u.radial.value = this.rad < .02 ? 0 : this.rad; if (this.linesT > 0) this.linesT -= rdt; else this.lines *= Math.exp(-rdt * 9); u.lines.value = this.lines < .02 ? 0 : this.lines; (U.flash as any).value *= Math.exp(-rdt * 9); if ((U.flash as any).value < .004) (U.flash as any).value = 0; return this.scale = k;
  }
}
