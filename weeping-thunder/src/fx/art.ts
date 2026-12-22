// What only the great Forms call up: rain that hangs in the air, threads of light that stay where he passed, a column of leaves,
// the world above the weather, and a dragon made of lightning. All of it is made once, drawn once unseen while the game loads
// (`wake`), and then sleeps: a thing nobody sees costs nothing.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, uniform, attribute, cameraPosition, cameraWorldMatrix, normalize, dot, cross, mix, smoothstep, saturate, fract, floor, sin, cos, varying, length, max, min, positionGeometry, positionWorld, positionLocal, positionView, normalWorld, normalView, normalLocal, abs, step, pow, exp, mrt, select, mod, Loop, If, Break, uv, atan, log2, texture } from '../render/tsl';
import { U, type Mood } from '../render/env'; import { skyColor, cloudAt, deckSide } from '../render/sky'; import { nz, hash12, sane } from '../render/noise'; import { soft, viewZ, quads } from '../render/weather'; import { BEHIND } from '../render/lean'; import { ID, gbuf } from '../render/gbuf'; import { ambient, lampLight, throughAir } from '../render/lit'; import { VP, matBase, instanced } from './fx'; import { quadMat, type Pipeline } from '../render/pipeline';
const V3 = THREE.Vector3, u1 = (v: number) => uniform(v) as any, u3 = (x = 0, y = 0, z = 0) => uniform(new V3(x, y, z)) as any, UP = new V3(0, 1, 0);
/** Light laid over what is there, or water in front of it, in one draw: colour already times cover. */
const both = (m: any) => { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation; return m; };
const solid = (z: any, id = ID.foliage, n: any = vec2(0)) => mrt({ aux: gbuf(n, id, z) });

// ------------------------------------------------------------------ threads of light
/** Straight lines that shoot from one point to another, hum there, and are all cut at the same instant (`snap`: seconds since, or below 0). */
export class Threads {
  mesh: THREE.Mesh; n = 0; now = u1(0); snap = u1(-1); pow = u1(1); private A: any; private g: THREE.InstancedBufferGeometry;
  constructor(aux: THREE.Texture, public cap = 120) {
    const { g, A } = instanced(cap, { ta: 4, tb: 4 }); this.g = g; this.A = A; const m = matBase(true), a = attribute('ta', 'vec4'), b = attribute('tb', 'vec4'), q = positionGeometry.xy, t = this.now, sn = this.snap, cutT = max(sn, 0);
    const u = q.y.mul(.5).add(.5), D = b.xyz.sub(a.xyz), age = t.sub(a.w), P = a.xyz.add(D.mul(u.mul(saturate(age.div(.09))))).sub(vec3(0, 1, 0).mul(cutT.mul(cutT).mul(fract(b.w.mul(9.7)).mul(2.2).add(.5)).mul(u.mul(u.oneMinus()).mul(4)))), V = P.sub(cameraPosition), d = length(V), S = normalize(cross(D, V)), w0 = float(.017), w = max(w0, d.mul(U.projInfo.y).mul(5).div(U.res.y));
    m.vertexNode = VP(P.add(S.mul(q.x.mul(w)))); const vx = varying(q.x), vu = varying(u.mul(length(D))), vs = varying(b.w), vk = varying(w0.div(w).pow(.4)), vz = varying(viewZ(P)), va = varying(age);
    m.colorNode = Fn(() => {
      const x = abs(vx), core = smoothstep(.36, .08, x), gl = pow(float(1).sub(x).max(0), 3).mul(.34), run = pow(saturate(float(1).sub(abs(fract(vu.mul(.16).sub(t.mul(.55)).add(vs)).sub(.5)).mul(7))), 2); const whole = sn.lessThan(0), fl = select(whole, float(1), exp(cutT.mul(-7)).mul(1.9).add(.85)), brk = select(whole, float(1), smoothstep(cutT.mul(1.5).sub(.04), cutT.mul(1.5).add(.05), nz(vec2(vu.mul(.31), vs.mul(7))).g));
      return vec4(mix(vec3(.26, .60, 1.15), vec3(1.5, 1.75, 2), core).mul(core.add(gl)).mul(run.mul(1.6).add(.62).add(exp(va.max(0).mul(-8)).mul(2.4))).mul(fl.mul(brk).mul(vk).mul(this.pow)).mul(soft(aux, vz, .12)).mul(smoothstep(.12, .5, vz)), 1);
    })(); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  add(a: THREE.Vector3, b: THREE.Vector3) { const i = this.n < this.cap ? this.n++ : Math.random() * this.cap | 0; this.A.ta.array.set([a.x, a.y, a.z, this.now.value], i * 4); this.A.tb.array.set([b.x, b.y, b.z, Math.random()], i * 4); this.A.ta.needsUpdate = this.A.tb.needsUpdate = true; this.g.instanceCount = this.n; }
  clear() { this.n = 0; this.g.instanceCount = 0; this.snap.value = -1; this.pow.value = 1; }
  sleep() { this.clear(); }
}
// ------------------------------------------------------------------ drops
/** Water that hangs where it was when the world stopped; or, with `lit`, light that rises. */
export class Drops {
  mesh: THREE.Mesh; c = u3(); box = u3(8.4, 3.5, 8.4); amt = u1(0); /** radius of a push running outwards through them */ wave = u1(-9); fall = u1(0); rise = u1(0); lit = u1(0);
  constructor(aux: THREE.Texture, k = 1) {
    const sd = attribute('seed', 'vec4'), m = both(matBase(false)), q = positionGeometry.xy, B = this.box, g0 = sd.xyz.sub(vec3(.5, 0, .5)).mul(B), y = mod(g0.y.add(this.rise.mul(sd.w.mul(.9).add(.6))), B.y), f = this.fall, r0 = length(g0.xz), wv = exp(r0.sub(this.wave).div(.5).pow(2).negate());
    const p = this.c.add(vec3(g0.x, y.sub(f.mul(f).mul(4.9)), g0.z)).add(vec3(g0.x, 0, g0.z).div(r0.max(.05)).mul(wv.mul(.20))), d = length(p.sub(cameraPosition)), want = pow(sd.w, 3).mul(.024).add(.0085).mul(wv.mul(.7).add(1)).mul(mix(float(1), float(.8), this.lit)), px = d.mul(U.projInfo.y).mul(2.5).div(U.res.y), s = max(want, px).mul(mix(float(1), float(2.6), this.lit)).mul(step(sd.x.add(sd.z.mul(7)).fract(), this.amt)), R = cameraWorldMatrix, X = R.mul(vec4(1, 0, 0, 0)).xyz, Y = R.mul(vec4(0, 1, 0, 0)).xyz;
    const wp = p.add(X.mul(q.x.mul(s))).add(mix(Y, vec3(0, 1, 0), saturate(f.mul(6))).mul(q.y.mul(s).mul(f.mul(26).min(18).add(1)))); m.vertexNode = VP(wp); const vq = varying(q), vz = varying(viewZ(wp)), va = varying(min(want.div(px), 1).pow(.7).mul(wv.mul(1.2).add(1))), vs = varying(sd.w);
    m.colorNode = Fn(() => {
      // a drop is a lens: the sky lies at its bottom, the ground at its top, and one bright window sits on its shoulder
      const r = length(vq).toVar(), a = smoothstep(1, .84, r).mul(.80).toVar(), sky = U.ambTop.mul(U.ambPow).mul(1.5).add(U.skyHor.mul(.45)).add(U.sunCol.mul(U.sunPow).mul(.22)), c = mix(sky.mul(1.35), sky.mul(.10), smoothstep(-.75, .55, vq.y)).toVar(); c.mulAssign(smoothstep(1.04, .72, r).mul(.75).add(.25)); c.addAssign(sky.add(.5).mul(smoothstep(.30, .12, length(vq.sub(vec2(-.32, .38)))).mul(1.7)));
      const l = pow(float(1).sub(r).max(0), 2.2), glow = mix(vec3(.30, .66, 1.2), vec3(1.6, 1.85, 2.1), smoothstep(.45, .85, float(1).sub(r))).mul(l.mul(1.5)).mul(sin(this.rise.mul(5).add(vs.mul(60))).mul(.3).add(.8)); const near = soft(aux, vz, .1).mul(smoothstep(.16, .5, vz)).mul(va.min(1.8));
      return vec4(mix(c.mul(a), glow, this.lit).mul(near), a.mul(float(1).sub(this.lit)).mul(near.min(1)));
    })(); this.mesh = new THREE.Mesh(quads(Math.round(1500 * k), new THREE.PlaneGeometry(2, 2)), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  sleep() { this.amt.value = this.fall.value = this.rise.value = this.lit.value = 0; this.wave.value = -9; this.box.value.set(8.4, 3.5, 8.4); }
}
// ------------------------------------------------------------------ a column of leaves
function leafShape() { // five points and a stalk, cupped
  const L: [number, number][] = [[0, 1], [20, .52], [46, .92], [68, .42], [98, .70], [122, .32], [160, .40], [174, .16], [178, .62], [182, .62], [186, .16], [200, .40], [238, .32], [262, .70], [292, .42], [314, .92], [340, .52]]; const p = [0, 0, .10], ix: number[] = [], w = [.5, .5];
  L.forEach(([a, r], i) => { const t = a * Math.PI / 180, x = Math.sin(t) * r * .6, y = Math.cos(t) * r * .6; p.push(x, y, -.55 * (x * x + y * y * .6)); w.push(.5, .5); ix.push(0, 1 + (i + 1) % L.length, 1 + i); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(w, 2)); g.setIndex(ix); return g;
}
export class Vortex {
  leaves: THREE.Mesh; wind: THREE.Mesh; c = u3(); spin = u1(0); up = u1(0); amt = u1(0); rad = u1(1); high = u1(7); burst = u1(0); now = u1(0); gust = u1(0);
  constructor(aux: THREE.Texture, k = 1) {
    const sd = attribute('seed', 'vec4'), h = fract(sd.y.add(this.up.mul(sd.w.mul(.5).add(.75)))), R = mix(float(.7), float(3.5), pow(h, 1.35)).mul(this.rad).mul(sd.x.mul(.55).add(.72)), an = sd.z.mul(6.2832).add(this.spin.mul(float(1.5).sub(h.mul(.75))).mul(sd.w.mul(.3).add(.85))), dir = vec3(cos(an), 0, sin(an)), b = this.burst, thrown = float(1).sub(exp(b.mul(-1.9)));
    const c0 = this.c.add(dir.mul(R)).add(vec3(0, h.mul(this.high).add(sin(this.now.mul(2.3).add(sd.x.mul(40))).mul(.16)), 0)), flown = c0.add(dir.mul(sd.x.mul(9).add(2.5)).add(vec3(0, sd.w.mul(4.2).sub(.6), 0)).mul(thrown)).sub(vec3(0, b.mul(b).mul(.55).add(b.mul(.5)), 0)), p = vec3(flown.x, max(flown.y, this.c.y.add(.03)), flown.z), lies = step(flown.y, this.c.y.add(.03)).mul(step(.02, b));
    const t = this.now.mul(sd.w.mul(.8).add(1)).mul(mix(float(5.5), float(2), saturate(b))), a = t.add(sd.x.mul(50)), e = t.mul(.77).add(sd.y.mul(50)), X = normalize(mix(vec3(cos(a), sin(a).mul(sin(e)), sin(a).mul(cos(e)).negate()), vec3(cos(sd.x.mul(50)), .08, sin(sd.x.mul(50))), lies)), Y = normalize(mix(vec3(0, cos(e), sin(e)), vec3(sin(sd.x.mul(50)).negate(), .05, cos(sd.x.mul(50))), lies)), Z = cross(X, Y), g = positionGeometry, d0 = length(p.sub(cameraPosition));
    const s = sd.x.mul(.09).add(.10).mul(step(fract(sd.x.mul(3.7).add(sd.w)), this.amt)).mul(smoothstep(0, .07, h)).mul(smoothstep(1, .90, h)).mul(smoothstep(.25, 1.1, d0)), wp = p.add(X.mul(g.x).add(Y.mul(g.y)).add(Z.mul(g.z)).mul(s)); const m: any = new THREE.MeshBasicNodeMaterial(); m.side = THREE.DoubleSide; m.vertexNode = VP(wp); const vP = varying(wp), vN = varying(Z), vS = varying(sd.w), vq = varying(g.xy), lamp = varying(lampLight(p, vec3(0, 1, 0), vec3(0, 1, 0), float(0), float(3), float(0), float(1)).rgb);
    const C = [0xc83222, 0xe4662a, 0xf0a63a, 0xa82a2c].map(v => { const q = new THREE.Color(v); return vec3(q.r, q.g, q.b); });
    m.colorNode = Fn(() => { let col: any = C[0]; C.forEach((q, i) => { if (i) col = mix(col, q, step(i / C.length, vS)); }); const N = normalize(vN), L = abs(dot(N, U.sunDir)).mul(.7).add(.3), V = normalize(cameraPosition.sub(vP)), tr = saturate(dot(V, U.sunDir.negate())).mul(.7), vein = smoothstep(.05, .0, abs(vq.x)).mul(.25).add(1); return vec4(sane(throughAir(col.mul(vein).mul(ambient(N).mul(1.1).add(U.sunCol.mul(U.sunPow).mul(L.add(tr))).add(lamp).add(U.flashCol.mul(U.flash)).add(.16)), vP)), 1); })(); m.mrtNode = solid(viewZ(vP));
    this.leaves = new THREE.Mesh(quads(Math.round(900 * k), leafShape()), m); this.leaves.frustumCulled = false;
    const w = matBase(true), q = uv(), P = positionLocal, wide = mix(float(.75), float(3.7), pow(q.y, 1.35)).mul(this.rad), wq = this.c.add(vec3(P.x.mul(wide), q.y.mul(this.high), P.z.mul(wide))); w.vertexNode = VP(wq); const vW = varying(wq), nn = varying(normalize(vec3(P.x, -.35, P.z))), wz = varying(viewZ(wq));
    w.colorNode = Fn(() => { const x = q.x.mul(2), y = q.y, sp = this.spin.mul(.16), /* long lines that climb as they turn, not clouds */ n = nz(vec2(q.x.add(y.mul(.8)).add(sp), y.mul(5.5).add(q.x).sub(sp.mul(.2)))).g, n2 = nz(vec2(x.add(y.mul(1.3)).add(sp.mul(1.6)), y.mul(12).add(x).sub(sp.mul(.3)))).g, f = abs(dot(normalize(nn), normalize(cameraPosition.sub(vW)))), str = smoothstep(.56, .78, n).mul(.75).add(smoothstep(.60, .82, n2).mul(.6)); return vec4(ambient(vec3(0, 1, 0)).add(U.sunCol.mul(U.sunPow).mul(.3)).add(vec3(.10, .16, .22)).mul(str).mul(smoothstep(0, .12, y)).mul(smoothstep(1, .55, y)).mul(smoothstep(.05, .6, f)).mul(this.gust).mul(soft(aux, wz, .4)).mul(smoothstep(.4, 2, wz)).mul(.75), 1); })();
    this.wind = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 14, true), w); this.wind.frustumCulled = false; this.wind.renderOrder = 6;
  }
  sleep() { for (const u of [this.spin, this.up, this.amt, this.burst, this.gust]) u.value = 0; this.rad.value = 1; this.high.value = 7; }
}
// ------------------------------------------------------------------ a standing column of light; stones thrown out of the ground
export class Pillar {
  mesh: THREE.Mesh; a = u1(0); now = u1(0); col = uniform(new THREE.Color(0x8fd4ff)) as any;
  constructor(aux: THREE.Texture) { const m = matBase(true), q = uv(), wz = varying(viewZ(positionWorld)), V = cameraPosition.sub(positionWorld).mul(vec3(1, 0, 1)); m.colorNode = Fn(() => { const f = abs(dot(normalize(normalWorld), normalize(V))).toVar(), n = nz(vec2(q.x.mul(3), q.y.mul(.32).sub(this.now.mul(.9)))).g, n2 = nz(vec2(q.x.mul(7), q.y.mul(.7).sub(this.now.mul(1.7)))).g, n3 = nz(vec2(q.x.mul(17), q.y.mul(1.1).sub(this.now.mul(2.6)))).g, turn = abs(fract(q.x.mul(2).add(q.y.mul(9)).sub(this.now.mul(1.4))).sub(.5)).mul(2), band = smoothstep(.86, 1, turn), wire = smoothstep(.60, .74, n3).toVar(), core = pow(f, 2.4).toVar(), s = smoothstep(.3, .8, n.mul(.55).add(n2.mul(.45))).toVar(); /* a white heart, and round it threads that race upwards and turn */ const k = core.mul(s.mul(.95).add(.42)).add(f.mul(wire).mul(.75)).add(band.mul(f).mul(.5)).mul(this.a); return vec4(mix(this.col.mul(1.25), vec3(1.75, 1.95, 2.15), saturate(core.mul(s.add(.25)).add(wire.mul(.4)).mul(this.a))).mul(k).mul(smoothstep(1, .35, q.y)).mul(smoothstep(0, .02, q.y)).mul(soft(aux, wz, .6)), 1); })(); this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, .5, 0), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; }
  at(p: THREE.Vector3, r: number, h = 40) { this.mesh.position.copy(p).y -= .2; this.mesh.scale.set(r, h, r); }
  sleep() { this.a.value = 0; }
}
export class Stones {
  mesh: THREE.Mesh; c = u3(); t = u1(-1); pow = u1(1); /** 0..1: hanging just off the ground instead of flying */ lift = u1(0);
  constructor(k = 1) {
    const g0 = new THREE.IcosahedronGeometry(1, 0), P = g0.getAttribute('position') as THREE.BufferAttribute; g0.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.count * 2), 2)); const G: any = quads(Math.round(110 * k), g0); G.setAttribute('normal', g0.getAttribute('normal'));
    const sd = attribute('seed', 'vec4'), t = max(this.t, 0), a0 = sd.x.mul(6.2832), dir = vec3(cos(a0), 0, sin(a0)), v = sd.y.mul(6.5).add(1.6).mul(this.pow), vy = sd.z.mul(7).add(3).mul(this.pow), dr = float(1).sub(exp(t.mul(-1.1))).div(1.1), fly = this.c.add(dir.mul(sd.w.mul(1.1).add(.3).add(v.mul(dr)))).add(vec3(0, max(vy.mul(t).sub(t.mul(t).mul(8.5)), -.02), 0)), air = step(.02, vy.mul(t).sub(t.mul(t).mul(8.5)));
    const hov = this.c.add(dir.mul(sd.w.mul(3.4).add(.7))).add(vec3(0, this.lift.mul(sd.y.mul(1.5).add(.15)).add(sin(sd.z.mul(30).add(U.realTime.mul(2.2))).mul(.03)), 0)), hovering = step(this.t, -.5), p = mix(fly, hov, hovering), w = mix(min(t, vy.div(8.5)).mul(sd.w.mul(9).add(3)), this.lift.mul(1.6), hovering).add(sd.z.mul(20)), ax = normalize(vec3(sd.y.sub(.5), sd.z.sub(.5), sd.w.sub(.5)).add(.01)); void air;
    const turn = (q: any) => q.mul(cos(w)).add(cross(ax, q).mul(sin(w))).add(ax.mul(dot(ax, q)).mul(float(1).sub(cos(w)))), s = pow(sd.w, 2.2).mul(.15).add(.03).mul(smoothstep(3.4, 2.2, t)).mul(mix(float(1), saturate(this.lift.mul(4)).mul(.7), hovering)), wp = p.add(turn(positionGeometry.mul(vec3(1, .7, .85))).mul(s)); const m: any = new THREE.MeshBasicNodeMaterial(); m.vertexNode = VP(wp); const vP = varying(wp), vN = varying(turn(normalLocal)), lamp = varying(lampLight(p, vec3(0, 1, 0), vec3(0, 1, 0), float(0), float(3), float(0), float(1)).rgb), vs = varying(sd.y);
    m.colorNode = Fn(() => { const N = normalize(vN), lit = smoothstep(-.02, .10, dot(N, U.sunDir)); return vec4(sane(throughAir(mix(vec3(.16, .15, .19), vec3(.30, .28, .30), vs).mul(ambient(N).add(U.sunCol.mul(U.sunPow).mul(lit)).add(lamp).add(U.flashCol.mul(U.flash))), vP)), 1); })(); m.mrtNode = solid(viewZ(vP)); this.mesh = new THREE.Mesh(G, m); this.mesh.frustumCulled = false;
  }
  sleep() { this.t.value = -1; this.lift.value = 0; this.pow.value = 1; }
}
// ------------------------------------------------------------------ above the weather
/** Everything the eye sees when it is over the clouds: a sea of them below, lit by a moon too large, and stars. */
export class CloudSea {
  mesh: THREE.Mesh; /** how far the eye is over the clouds */ high = u1(20); fly = uniform(new THREE.Vector2()) as any; storm = u1(0); now = u1(0); hole = uniform(new THREE.Vector4(0, 0, 0, 0)) as any;
  private map = new THREE.RenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); private paint: any;
  constructor() {
    const m: any = new THREE.MeshBasicNodeMaterial(); m.side = THREE.BackSide; m.depthWrite = false; m.name = 'cloudsea'; const M = U.sunDir as any, A = float(17); // the light of the hour is the moon
    const T = 480, dome = (p: any, l?: any) => { const d = (l ? nz(p).level(l) : nz(p)).a; return float(1).sub(d.mul(d)).max(0).sqrt(); };
    // the lie of the clouds is worked out once for a square of them, heaps on heaps pushed about by slow noise: height, and the push
    this.paint = quadMat(Fn(() => { const p = uv(), w = vec2(nz(p.mul(2)).level(4).r, nz(p.mul(2).add(.47)).level(4).r).sub(.5).mul(.052).toVar(); const h = smoothstep(.18, .82, nz(p.add(w).add(.12)).r).mul(.42).add(dome(p.add(w)).mul(.31)).add(dome(p.mul(3).add(w.mul(3)).add(.37)).mul(.19)).add(dome(p.mul(7).add(w.mul(7)).add(.11)).mul(.085)); return vec4(h, 0, w); })());
    const px = U.projInfo.y.mul(2).div(U.res.y), big = (p: any, l: any) => texture(this.map.texture, p.div(T)).level(l).toVar(), dent = (p: any) => exp(length(p.sub(this.hole.xy)).div(this.hole.z.max(.01)).pow(2).negate()).mul(this.hole.w);
    m.colorNode = Fn(() => {
      const rd = normalize(positionWorld.sub(cameraPosition)).toVar(), mu = dot(rd, M).toVar(), y = rd.y.toVar(), hz = length(rd.xz).max(1e-3), toM = saturate(dot(rd.xz.div(hz), normalize(M.xz)).mul(.5).add(.5)).toVar(); const c = skyColor(rd).toVar(); c.addAssign(U.skyHor.mul(pow(saturate(float(1).sub(abs(y).mul(3.6))), 3)).mul(pow(toM, 6)).mul(.55));
      const g = rd.xz.div(abs(y).add(.55)).mul(64).toVar(), id = floor(g), h = hash12(id).toVar(), f = fract(g).sub(.5).sub(vec2(hash12(id.add(7.1)), hash12(id.add(3.7))).sub(.5).mul(.6)); c.addAssign(smoothstep(.09, 0, length(f)).mul(smoothstep(.66, 1, h)).mul(1.7).mul(sin(this.now.mul(h.mul(3).add(.6)).add(h.mul(90))).mul(.3).add(.75)).mul(smoothstep(.02, .24, y)).mul(mix(vec3(.7, .85, 1), vec3(1, .85, .7), fract(h.mul(17)))));
      // the moon, near enough to read: grey seas, a few craters, the bright splash of a young one with its rays
      const sR = Math.sin(.228), X = normalize(cross(M, vec3(0, 1, 0))), Y = cross(X, M), q = vec2(dot(rd, X), dot(rd, Y)).div(sR).toVar(), rr = length(q).toVar(), front = step(0, mu), disc = smoothstep(1.0, .986, rr).mul(front).toVar(); const wob = nz(q.mul(.21).add(vec2(.13, .62))).r.sub(.5).mul(.55).add(nz(q.mul(.62)).g.sub(.5).mul(.30)).toVar(), seas = float(0).toVar();
      for (const [x, y2, a, b2, k] of [[-.28, .52, .34, .30, 1], [.25, .46, .21, .19, .95], [.44, .15, .25, .20, 1], [.79, .29, .09, .13, .9], [.70, -.07, .14, .20, .85], [.50, -.27, .10, .10, .8], [-.66, .16, .27, .46, .9], [-.57, -.42, .13, .12, .9], [-.24, -.36, .25, .19, .85], [-.36, .0, .24, .16, .8], [.04, .20, .12, .09, .7], [-.02, .80, .42, .055, .55]]) seas.assign(max(seas, smoothstep(1.28, .70, length(q.sub(vec2(x, y2)).div(vec2(a, b2))).add(wob)).mul(k)));
      const spot = (x: number, y2: number, r: number) => exp(length(q.sub(vec2(x, y2))).div(r).pow(2).negate()), ty = q.sub(vec2(-.13, -.68)), tl = length(ty).toVar(), ray = smoothstep(.50, .85, nz(vec2(atan(ty.y, ty.x.add(1e-4)).mul(.47), .37)).g).mul(exp(tl.mul(-2.1))).mul(smoothstep(.05, .14, tl)).mul(.55).add(spot(-.13, -.68, .055)).add(spot(-.335, .165, .045).mul(.9)).add(spot(-.60, .14, .030).mul(.8)).add(spot(-.74, .40, .035).mul(.9)), cr = nz(q.mul(.71).add(.21)).a.toVar(), rough = smoothstep(.12, -.45, q.y).mul(.7).add(.3); const pit = smoothstep(.13, .19, cr).mul(smoothstep(.27, .19, cr)).mul(.085).sub(smoothstep(.18, .06, cr).mul(.055)).mul(rough).mul(step(.45, hash12(floor(q.mul(.71).add(.21).mul(8))))).add(nz(q.mul(.9)).r.sub(.5).mul(.10));
      const moon = mix(vec3(.95, .905, .80), vec3(.44, .51, .66), seas.mul(.92)).mul(float(1).sub(rr.mul(rr).mul(.17))).add(vec3(.95, .92, .84).mul(pit.add(ray.mul(.24)))).toVar(); moon.addAssign(vec3(.5, .56, .66).mul(smoothstep(.90, 1, rr)).mul(.22)); const halo = rr.sub(1).max(0); c.addAssign(vec3(.34, .46, .82).mul(exp(halo.mul(-1.15)).mul(.30).add(exp(halo.mul(-7)).mul(.30))).mul(front).mul(float(1).sub(disc))); c.assign(mix(c, moon, disc));
      // the heaped clouds round the horizon are the game's own; they stand back from the moon, all but the lowest
      const cl = cloudAt(rd).toVar(); c.assign(mix(c, cl.rgb, cl.a.mul(float(1).sub(exp(rr.sub(.9).max(0).div(1.1).pow(2).negate()).mul(front).mul(smoothstep(.02, .10, y)).mul(.96)))));
      // the sea of cloud: the ray goes down through it in steps, then feels its way back to where it went in
      If(y.lessThan(-.003), () => {
        const H = this.high, down = y.negate(), t = H.sub(A).max(.6).div(down).toVar(), end = H.div(down).toVar(), foot = px.div(down.max(.012).sqrt()).toVar(); // never a longer step than the clouds could rise to meet
        Loop({ start: int(0), end: int(20), type: 'int', condition: '<' }, () => { const q = rd.xz.mul(t).add(this.fly).toVar(), gap = y.mul(t).add(H).sub(big(q, log2(t.mul(foot).mul(512 / T)).max(0)).r.sub(dent(q)).mul(A)).toVar(); If(gap.lessThan(t.mul(.0010).add(.02)), () => { Break(); }); t.addAssign(max(gap.div(hz.mul(.75).add(down)), t.mul(.004))); }); t.assign(min(t, end));
        const p = rd.xz.mul(t).add(this.fly).toVar(), L = normalize(M.xz), F = t.mul(foot).toVar(), l0 = log2(F.mul(512 / T)).max(0).toVar(), l1 = log2(F.mul(256 * .0163)).max(0).toVar(), l2 = log2(F.mul(256 * .043)).max(0).toVar(), e = F.mul(1.6).add(.5).toVar(), sl = M.y.div(length(M.xz));
        const at = (q: any) => { const b = big(q, l0), w = b.zw.mul(T * .8), d1 = dome(q.add(w).mul(.0163).add(.61), l1).toVar(), d2 = dome(vec2(q.x.mul(.83).sub(q.y.mul(.56)), q.x.mul(.56).add(q.y.mul(.83))).add(w).mul(.043), l2).toVar(); return { h: b.r.sub(dent(q)).add(d1.mul(.105)).add(d2.mul(.040)).mul(A).toVar(), d: d1.mul(.62).add(d2.mul(.38)).toVar() }; }, C = at(p), Cl = at(p.add(L.mul(e))), Cs = at(p.add(vec2(L.y.negate(), L.x).mul(e))), hc = big(p, l0).r.mul(A), h9 = big(p.add(L.mul(9)), l0).r.mul(A), h32 = big(p.add(L.mul(32)), l0).r.mul(A);
        const gl = C.h.sub(Cl.h).div(e).toVar(), gs = C.h.sub(Cs.h).div(e).toVar(), N = normalize(vec3(gl, .80, gs)).toVar(), sh = smoothstep(2.0, -.5, h9.sub(hc).sub(sl.mul(9))).mul(smoothstep(5, -1.5, h32.sub(hc).sub(sl.mul(32)))).toVar(), nl = N.x.mul(length(M.xz)).add(N.y.mul(M.y)).toVar(), top = C.h.div(A).toVar();
        const lk = log2(F.mul(1024 / 104)).max(0), dk = deckSide(p.div(104).add(big(p, l0).zw.mul(1.6)), M, lk).toVar(), pf = mix(float(.42), dk.x.mul(1.15), smoothstep(.10, .45, dk.y)).toVar();
        const lit = smoothstep(.10, .80, nl.mul(.72).add(C.d.sub(.62).mul(.22)).add(pf.sub(.40).mul(1.05))).mul(sh).toVar(), rim = smoothstep(.45, 1.5, gl).mul(sh).mul(pow(toM, 5)).mul(smoothstep(1500, 200, t)), deep = smoothstep(.20, .95, top).mul(.55).add(C.d.sub(.30).mul(.62)).add(pf.sub(.4).mul(.5)); const cc = mix(mix(vec3(.012, .021, .078), vec3(.066, .108, .295), saturate(deep)), U.cloudLit.mul(.86), lit).toVar(); cc.addAssign(vec3(.95, .93, .92).mul(rim).mul(.75));
        // lightning walks about inside it
        const cs = float(74), cell = floor(p.div(cs)), fl = hash12(cell.add(floor(this.now.mul(6)).mul(.37))), ctr = p.div(cs).sub(cell).sub(.5).sub(vec2(hash12(cell.add(3.1)), hash12(cell.add(9.7))).sub(.5).mul(.3)), near = saturate(float(1).sub(dot(ctr, ctr).mul(8.5))); cc.addAssign(vec3(.30, .52, 1.15).mul(smoothstep(.62, 1, fl)).mul(near.mul(near)).mul(this.storm).mul(float(1.35).sub(top)).mul(1.5)); cc.addAssign(vec3(.35, .75, 1.7).mul(exp(length(p.sub(this.hole.xy)).div(this.hole.z.max(.01).mul(1.35)).pow(2).negate())).mul(this.hole.w));
        const far = mix(U.skyHor.mul(.42), U.skyHor.mul(1.5), pow(toM, 7)); cc.assign(mix(cc, far, float(1).sub(exp(t.mul(-.0021))))); c.assign(mix(c, cc, smoothstep(-.003, -.016, y)));
      });
      return vec4(sane(c), 1);
    })(); m.mrtNode = mrt({ aux: gbuf(vec2(0), ID.env, float(5000)) }); this.mesh = new THREE.Mesh(new THREE.SphereGeometry(BEHIND.dome, 40, 24), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = BEHIND.sky; this.mesh.onBeforeRender = (_r, _s, cam) => { this.mesh.position.setFromMatrixPosition(cam.matrixWorld); this.mesh.updateMatrixWorld(); };
  }
  /** Once, while the game loads. */ bake(pipe: Pipeline) { if (!this.paint) return; pipe.draw(this.paint, this.map); pipe.r.setRenderTarget(null); this.paint.dispose(); this.paint = null; }
  sleep() { this.storm.value = 0; this.hole.value.set(0, 0, 0, 0); this.high.value = 20; this.fly.value.set(0, 0); }
}
/** The night up there; `az` is where the moon stands. */
export const ALOFT = (az: number): Mood => ({ heap: .62, sun: [az, 21], sunCol: 0xd4deff, sunPow: 1.7, ambTop: 0x5a74e0, ambBot: 0x3c4688, ambPow: .74, shade: 0x5c6cd4, skyTop: 0x03051a, skyMid: 0x0b1546, skyHor: 0x33499c, glow: 0x6478d0, stars: 0, cloud: 0, cloudLit: 0xb4c0ea, cloudDark: 0x101844, fog: 0x1c2a66, fogSun: 0x6a80d0, fogDen: 0, rays: 0, fill: 0xc8d4ff, fillPow: .62, rim: 0xdce6ff, rimPow: 2.6, wind: 1.7, wet: 0, exposure: 1, lampK: 1, grade: { mid: .34, sat: 1.12, bloom: .36 } });
// ------------------------------------------------------------------ the dragon
type Bits = { p: number[]; n: number[]; d: number[]; i: number[] };
const bits = (): Bits => ({ p: [], n: [], d: [], i: [] });
/** A skin over rings: each ring is [z, half width, half height, height of its middle, flatness of the underside]. `d` = along, around, glow, kind. */
function loft(B: Bits, rings: number[][], seg: number, glow: (u: number, a: number) => number, kind = 0, at: (v: THREE.Vector3) => THREE.Vector3 = v => v) {
  const o = B.p.length / 3, v = new V3(); rings.forEach(([z, w, h, y, fl = 1], i) => { for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), q = c < 0 ? c * fl : c; at(v.set(s * w, y + q * h, z)); B.p.push(v.x, v.y, v.z); B.n.push(0, 0, 0); B.d.push(i / (rings.length - 1), j / seg, glow(i / (rings.length - 1), c), kind); } });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const a = o + i * (seg + 1) + j, b = a + seg + 1; B.i.push(a, b, a + 1, a + 1, b, b + 1); }
}
/** A tapering horn, whisker or tooth along a line of points. */
function horn(B: Bits, P: THREE.Vector3[], r0: number, r1: number, seg: number, glow: [number, number], kind = 0, n = 9, both = false) {
  const C = new THREE.CatmullRomCurve3(P), F = C.computeFrenetFrames(n, false), o = B.p.length / 3, v = new V3(); for (let i = 0; i <= n; i++) { const u = i / n, c = C.getPointAt(u), r = (r0 + (r1 - r0) * Math.pow(u, .8)) * (both ? Math.pow(Math.sin(Math.PI * (.015 + u * .97)), .55) : 1); for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2; v.copy(c).addScaledVector(F.normals[i], Math.cos(a) * r).addScaledVector(F.binormals[i], Math.sin(a) * r); B.p.push(v.x, v.y, v.z); B.n.push(0, 0, 0); B.d.push(u, j / seg, glow[0] + (glow[1] - glow[0]) * u, kind); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = o + i * (seg + 1) + j, b = a + seg + 1; B.i.push(a, a + 1, b, a + 1, b + 1, b); }
}
/** One lock of the mane: a flat blade that bends. */
function lock(B: Bits, a: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, L: number, w: number, bend: THREE.Vector3, n = 7) { const o = B.p.length / 3, p = new V3(); for (let i = 0; i <= n; i++) { const u = i / n, k = w * Math.sin(Math.PI * Math.min(1, .18 + u * .9)) * (1 - u * .25); p.copy(a).addScaledVector(dir, L * u).addScaledVector(bend, L * u * u); for (const s of [-1, 1]) { B.p.push(p.x + side.x * k * s, p.y + side.y * k * s, p.z + side.z * k * s); B.n.push(0, 0, 0); B.d.push(u, s, .15 + u * .85, 2); } } for (let i = 0; i < n; i++) { const q = o + i * 2; B.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
const geo = (B: Bits) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('dg', new THREE.Float32BufferAttribute(B.d, 4)); g.setIndex(B.i); g.computeVertexNormals(); return g; };
const v = (x: number, y: number, z: number) => new V3(x, y, z);
/** Its head, facing +z, about two metres from the first of the neck to the tip of the nose. */
function headShape() {
  const B = bits(); loft(B, [[-.62, .40, .42, -.02], [-.40, .47, .50, .02], [-.16, .52, .50, .06], [.04, .47, .47, .08, .9], [.20, .36, .38, .06, .7], [.40, .285, .27, .02, .55], [.62, .25, .21, .0, .5], [.84, .245, .195, .01, .5], [1.02, .27, .22, .025, .5], [1.14, .23, .19, .02, .55], [1.21, .12, .10, .0, .7], [1.23, .01, .01, -.01]], 18, (u, c) => c > .75 ? .5 : .08);
  const hinge = v(0, -.12, -.10), qx = new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), .46); const jaw = (p: THREE.Vector3) => p.sub(hinge).applyQuaternion(qx).add(hinge); loft(B, [[-.36, .30, .20, -.20], [-.10, .36, .20, -.22], [.15, .29, .15, -.21], [.45, .215, .11, -.19], [.75, .185, .095, -.18], [.95, .17, .10, -.17], [1.04, .09, .06, -.17], [1.06, .01, .01, -.17]], 14, (u, c) => c < -.6 ? .35 : .05, 0, jaw);
  // the inside of the mouth burns
  loft(B, [[-.10, .20, .17, -.12], [.10, .19, .12, -.13], [.30, .10, .05, -.16], [.34, .01, .01, -.17]], 8, () => 3.4, 3);
  for (const s of [-1, 1]) {
    for (const [z, x, L] of [[1.08, .15, .15], [.96, .22, .24], [.80, .21, .11], [.64, .21, .12], [.48, .225, .11], [.32, .25, .10]] as const) { const y = -.085; horn(B, [v(s * x, y + .02, z), v(s * x * 1.02, y - L * .55, z + .015), v(s * x * .98, y - L, z - .02)], .032 + L * .06, .003, 5, [1.0, 1.7], 1, 3); }
    for (const [z, x, L] of [[.96, .12, .19], [.80, .155, .10], [.62, .165, .10], [.44, .18, .09]] as const) horn(B, [v(s * x, -.11, z), v(s * x * 1.05, -.11 + L * .6, z + .01), v(s * x, -.11 + L, z - .015)].map(jaw), .028 + L * .05, .003, 5, [1.0, 1.7], 1, 3);
    horn(B, [v(s * .21, .42, -.22), v(s * .30, .66, -.50), v(s * .46, .80, -.98), v(s * .50, 1.12, -1.50)], .085, .010, 8, [.25, 2.2], 1, 12); horn(B, [v(s * .34, .70, -.62), v(s * .56, .78, -.72), v(s * .66, 1.0, -.92)], .05, .008, 6, [.4, 2.0], 1, 6); // antlers
    horn(B, [v(s * .15, .40, .16), v(s * .27, .43, .06), v(s * .40, .50, -.14), v(s * .56, .66, -.40)], .070, .012, 7, [.3, 1.4], 1, 7); // brow
    horn(B, [v(s * .22, .04, 1.05), v(s * .50, .10, 1.10), v(s * .82, -.05, .70), v(s * 1.05, -.05, .0), v(s * 1.05, .10, -.9)], .030, .005, 5, [.6, 2.2], 2, 16); // whisker
    lock(B, v(s * .44, .10, -.20), v(s * .72, .22, -.66).normalize(), v(0, 1, .2).normalize(), .80, .17, v(0, .10, -.2), 5); lock(B, v(s * .42, -.12, -.25), v(s * .62, -.18, -.76).normalize(), v(0, 1, 0), .70, .13, v(0, -.12, -.2), 5); // frill
    loft(B, Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - .5) * Math.PI, c = Math.max(.02, Math.cos(a)); return [.18 + Math.sin(a) * .098, .075 * c, .066 * c, .245]; }), 20, () => 7, 4, p => p.add(v(s * .318, 0, -.02))); // eye
    const lid = (z: number, y: number, x: number) => v(s * x, y, z); horn(B, [lid(.315, .185, .335), lid(.27, .262, .372), lid(.17, .318, .392), lid(.06, .318, .388), lid(-.03, .262, .392)], .040, .034, 8, [0, 0], 5, 18, true); horn(B, [lid(.315, .185, .335), lid(.25, .178, .376), lid(.15, .172, .402), lid(.05, .200, .405), lid(-.03, .262, .392)], .027, .027, 8, [0, 0], 5, 18, true); horn(B, [lid(.42, .235, .285), lid(.32, .325, .335), lid(.18, .400, .352), lid(.02, .415, .355), lid(-.16, .36, .41)], .056, .050, 8, [.1, .5], 5, 18, true); // lids and brow
    loft(B, [[.98, .01, .01, .19], [1.03, .055, .05, .19], [1.09, .05, .045, .185], [1.13, .01, .01, .17]], 6, () => .6, 0, p => p.add(v(s * .12, .02, 0)));
  }
  for (let i = 0; i < 22; i++) { const a = (i / 21 - .5) * 3.9, c = Math.cos(a), s = Math.sin(a); lock(B, v(s * .40, .06 + c * .42, -.34 - (i % 3) * .09), v(s * .42, c * .42, -1).normalize(), v(c, -s, 0), 1.05 + (i * 7 % 5) * .13, .085, v(s * .06, .10, 0)); }
  for (let i = 0; i < 6; i++) lock(B, jaw(v((i - 2.5) * .045, -.27, .72 - i % 2 * .16)), v((i - 2.5) * .05, -.62, -.62).normalize(), v(1, 0, 0), .42 + (i % 3) * .08, .035, v(0, 0, -.3), 5); // beard
  return geo(B);
}
const RN = 72, SN = 12, GAP = .34;
export class Dragon {
  root = new THREE.Group(); now = u1(0); /** 0 nothing, 1 whole */ form = u1(0); pow = u1(1); head: THREE.Mesh; private body: THREE.Mesh; private P: THREE.BufferAttribute; private N: THREE.BufferAttribute; dist = 0; private line: THREE.Vector3[] = []; private len: number[] = []; amp = .55; size = 1; private c = Array.from({ length: RN }, () => new V3()); private t = new V3(); private n = new V3(); private b = new V3(); private a = new V3(); private m = new THREE.Matrix4();
  constructor() {
    const mat = (kindly: boolean) => { // night-blue scales with light running between them; white where the current is
      const m: any = new THREE.MeshBasicNodeMaterial(); m.side = THREE.DoubleSide; const d = attribute('dg', 'vec4'), T = this.now; if (kindly) { const k = step(1.5, d.w).mul(step(d.w, 2.5)), u = d.x; m.positionNode = positionLocal.add(vec3(sin(T.mul(5).sub(u.mul(5)).add(positionLocal.x.mul(4))).mul(.13), sin(T.mul(6.1).sub(u.mul(4.4)).add(positionLocal.z.mul(3))).mul(.12), 0).mul(u.mul(u)).mul(k)); }
      const D = varying(d), torn = nz(positionLocal.xy.mul(.23).add(positionLocal.z.mul(.19))).g.mul(.9).add(.05), lockK = step(1.5, D.w).mul(step(D.w, 2.5)).mul(kindly ? 1 : 0), fray = nz(vec2(D.x.mul(.9).sub(T.mul(.55)), D.y.mul(.16).add(positionLocal.x.mul(.7)))).g; m.maskNode = torn.lessThan(this.form).and(fray.greaterThan(lockK.mul(smoothstep(.15, 1.05, abs(D.y).mul(.55).add(D.x.mul(.62)))).mul(.72)));
      m.colorNode = Fn(() => {
        const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = normalize(normalWorld).toVar(); N.mulAssign(select(dot(N, V).lessThan(0), float(-1), float(1))); const k = D.w, al = D.x, ar = D.y, nv = saturate(dot(N, V)).toVar(), body = float(1).sub(step(.5, k)).toVar(), bone = step(.5, k).mul(step(k, 1.5)), mane = step(1.5, k).mul(step(k, 2.5)), throat = step(2.5, k).mul(step(k, 3.5)), eye = step(3.5, k).mul(step(k, 4.5)), lidK = step(4.5, k);
        // scales: discs in rows, each lying over the one behind it
        const q = vec2(ar.mul(kindly ? 30 : 14), kindly ? al.mul(21) : al.mul(RN * GAP * 4.1)).toVar(), row = floor(q.y); q.x.addAssign(mod(row, 2).mul(.5)); const f = vec2(fract(q.x).sub(.5), fract(q.y)), d1 = length(f).toVar(), over = step(d1, .64), rim = smoothstep(.085, .015, abs(d1.sub(.63))), dome = mix(smoothstep(.62, .95, d1).mul(.5).add(.35), float(1).sub(d1.mul(.55)), over); const sk = kindly ? smoothstep(1.0, .5, al) : float(1);
        const lit = smoothstep(-.05, .14, dot(N, U.sunDir)), up = N.y.mul(.5).add(.5), E = vec3(.16, .50, 1.20); const c = mix(vec3(.010, .020, .070), vec3(.030, .095, .285), saturate(lit.mul(.55).add(up.mul(.55)))).mul(mix(float(1), dome, body.mul(sk))).toVar(); c.addAssign(vec3(.05, .13, .30).mul(pow(nv, 14)).mul(body).mul(.8));
        const wave = pow(saturate(sin(al.mul(kindly ? 3 : 24).sub(T.mul(kindly ? 5 : 8.5))).mul(.5).add(.5)), 5).toVar(), zz = smoothstep(.82, .92, nz(P.xy.mul(kindly ? 1.1 : .42).add(P.z.mul(.31)).add(vec2(T.mul(.9), T.mul(-1.4)))).b); c.addAssign(E.mul(rim.mul(body).mul(sk).mul(wave.mul(2.6).add(.30)))); c.addAssign(vec3(.7, 1.15, 1.8).mul(zz).mul(body.mul(.9).add(.2))); c.addAssign(E.mul(D.z).mul(body).mul(wave.mul(1.2).add(.4)));
        c.assign(mix(c, mix(vec3(.10, .20, .42), vec3(.62, .84, 1.05), saturate(D.z.mul(.55))).mul(lit.mul(.6).add(up.mul(.5)).add(.25)).add(E.mul(D.z.mul(D.z)).mul(.22)), bone)); c.assign(mix(c, mix(vec3(.03, .09, .34), vec3(.55, 1.15, 1.75), pow(al, 1.6)).mul(fray.mul(1.5).add(.35)).mul(wave.mul(.5).add(.8)), mane)); c.assign(mix(c, vec3(.75, 1.5, 2.6).mul(pow(nv, .7)), throat));
        // the eye: pale iris, a slit, and light leaking from its corners
        const ey = positionLocal.sub(vec3(0, .245, .18)), sl = smoothstep(.005, .001, abs(ey.z).sub(float(.013).mul(float(1).sub(abs(ey.y).div(.052)).max(0)))); c.assign(mix(c, mix(mix(vec3(1.5, 2.3, 2.7), vec3(.10, .55, 1.5), smoothstep(.012, .060, length(ey.zy))).mul(nz(vec2(ey.y.mul(3), ey.z.mul(3)).div(length(ey.zy).add(.02)).mul(.16)).g.mul(.8).add(.65)), vec3(.004, .01, .03), sl), eye)); c.assign(mix(c, mix(vec3(.012, .024, .085), vec3(.05, .15, .42), saturate(lit.mul(.4).add(up.mul(.6)))).add(E.mul(D.z).mul(.6)), lidK)); c.addAssign(mix(E, vec3(1.0, 1.4, 1.8), pow(float(1).sub(nv), 6)).mul(pow(float(1).sub(nv), 3.6)).mul(body.mul(1.5).add(bone.mul(.5))));
        const e = smoothstep(.10, .0, this.form.sub(torn)).mul(step(this.form, .985)); c.addAssign(vec3(1.2, 1.9, 3).mul(e).mul(1.6)); return vec4(sane(throughAir(c.mul(this.pow), P)), 1);
      })(); m.mrtNode = mrt({ aux: gbuf(normalView, ID.body, positionView.z.negate()) }); return m;
    };
    this.head = new THREE.Mesh(headShape(), mat(true)); this.head.frustumCulled = false; const B = bits(); for (let i = 0; i < RN; i++) for (let j = 0; j <= SN; j++) { B.p.push(0, 0, 0); B.n.push(0, 1, 0); B.d.push(i / (RN - 1), j / SN, Math.abs(j / SN - .5) > .42 ? .35 : .05, 0); }
    for (let i = 0; i < RN - 1; i++) for (let j = 0; j < SN; j++) { const a = i * (SN + 1) + j, b = a + SN + 1; B.i.push(a, a + 1, b, a + 1, b + 1, b); } const o = B.p.length / 3; for (let i = 0; i < RN; i++) for (let k = 0; k < 3; k++) { B.p.push(0, 0, 0); B.n.push(0, 1, 0); B.d.push(i / (RN - 1), 0, k === 2 ? 1.9 : .3, 1); if (k === 2) B.i.push(o + i * 3, o + i * 3 + 1, o + i * 3 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.P = new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', this.N = new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('dg', new THREE.Float32BufferAttribute(B.d, 4)); g.setIndex(B.i); this.P.setUsage(THREE.DynamicDrawUsage); this.N.setUsage(THREE.DynamicDrawUsage); this.body = new THREE.Mesh(g, mat(false)); this.body.frustumCulled = false; this.root.add(this.body, this.head);
  }
  /** The way it will fly: a smooth line through these points, travelled by `dist` metres from the first. */
  path(p: THREE.Vector3[]) { const C = new THREE.CatmullRomCurve3(p, false, 'centripetal'), n = Math.max(40, p.length * 22); this.line = C.getPoints(n); this.len = [0]; for (let i = 1; i <= n; i++) this.len.push(this.len[i - 1] + this.line[i].distanceTo(this.line[i - 1])); }
  get far() { return this.len[this.len.length - 1] || 0; }
  /** Where the line is `s` metres in; before its start and past its end it goes straight on. */
  private on(s: number, o: THREE.Vector3) { const L = this.len, n = L.length - 1; if (s <= 0) return o.copy(this.line[0]).sub(this.line[1]).normalize().multiplyScalar(-s).add(this.line[0]); if (s >= L[n]) return o.copy(this.line[n]).sub(this.line[n - 1]).normalize().multiplyScalar(s - L[n]).add(this.line[n]); let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] > s) b = m; else a = m; } return o.copy(this.line[a]).lerp(this.line[b], (s - L[a]) / Math.max(1e-5, L[b] - L[a])); }
  update(dt: number) {
    if (!this.root.visible || !this.line.length) return; this.now.value += dt; const T = this.now.value, { c, t, n, b, a, size: S } = this, P = this.P.array as Float32Array, N = this.N.array as Float32Array; n.set(0, 1, 0);
    for (let i = 0; i < RN; i++) { const s = this.dist - i * GAP * S; this.on(s, c[i]); this.on(s + .3, t).sub(c[i]).normalize(); b.crossVectors(UP, t); if (b.lengthSq() < .02) b.set(1, 0, 0); b.normalize(); const k = this.amp * Math.min(1, i / 7) * S, q = s * .62 / S - T * 1.6; c[i].addScaledVector(b, Math.sin(q) * k).addScaledVector(a.crossVectors(t, b), Math.cos(q * .83 + 1) * k * .55); }
    for (let i = 0; i < RN; i++) {
      t.copy(c[Math.max(0, i - 1)]).sub(c[Math.min(RN - 1, i + 1)]).normalize(); n.addScaledVector(UP, .10).addScaledVector(t, -n.dot(t) - .10 * t.y).normalize(); n.addScaledVector(t, -n.dot(t)).normalize(); b.crossVectors(n, t); const u = i / (RN - 1), r = S * .42 * Math.min(1, .86 + u * 1.2) * Math.pow(Math.max(0, 1 - u), .62) * (1 - .1 * Math.exp(-(((u - .12) / .08) ** 2))) + .012;
      if (i === 0) { this.m.makeBasis(b, n, t); this.head.quaternion.setFromRotationMatrix(this.m); this.head.position.copy(c[0]).addScaledVector(t, .52 * S); this.head.scale.setScalar(S); }
      for (let j = 0; j <= SN; j++) { const an = j / SN * Math.PI * 2, x = Math.sin(an), y = Math.cos(an), o = (i * (SN + 1) + j) * 3; N[o] = b.x * x + n.x * y; N[o + 1] = b.y * x + n.y * y; N[o + 2] = b.z * x + n.z * y; P[o] = c[i].x + N[o] * r; P[o + 1] = c[i].y + N[o + 1] * r; P[o + 2] = c[i].z + N[o + 2] * r; }
      const o = (RN * (SN + 1) + i * 3) * 3, h = r * (i % 3 === 0 ? 1.35 : .8), w = GAP * S * .55; for (let k = 0; k < 3; k++) { const f = k === 0 ? w : k === 1 ? -w : -w * 2.6, e = k === 2 ? r + h : r * .9; P[o + k * 3] = c[i].x + n.x * e + t.x * f; P[o + k * 3 + 1] = c[i].y + n.y * e + t.y * f; P[o + k * 3 + 2] = c[i].z + n.z * e + t.z * f; N[o + k * 3] = b.x; N[o + k * 3 + 1] = b.y; N[o + k * 3 + 2] = b.z; }
    } this.P.needsUpdate = this.N.needsUpdate = true;
  }
  at(i: number, o = new V3()) { return o.copy(this.c[Math.max(0, Math.min(RN - 1, i))]); }
  /** A point of the head: across, up, and forward. */
  local(x: number, y: number, z: number, o = new V3()) { return o.set(x, y, z).multiplyScalar(this.size).applyQuaternion(this.head.quaternion).add(this.head.position); }
  sleep() { this.form.value = 0; this.pow.value = 1; this.amp = .55; this.size = 1; this.dist = 0; }
}
// ------------------------------------------------------------------ all of it together
export class ArtFx {
  threads: Threads; drops: Drops; vortex: Vortex; pillar: Pillar; stones: Stones; sea: CloudSea; dragon: Dragon; private all: { o: THREE.Object3D; k: string }[];
  constructor(private pipe: Pipeline, scene: THREE.Scene, k = 1) {
    const a = pipe.aux; this.threads = new Threads(a); this.drops = new Drops(a, k); this.vortex = new Vortex(a, k); this.pillar = new Pillar(a); this.stones = new Stones(k); this.sea = new CloudSea(); this.dragon = new Dragon(); pipe.fx.add(this.threads.mesh, this.drops.mesh, this.vortex.wind, this.pillar.mesh); scene.add(this.vortex.leaves, this.stones.mesh, this.sea.mesh, this.dragon.root);
    this.all = [{ o: this.threads.mesh, k: 'threads' }, { o: this.drops.mesh, k: 'drops' }, { o: this.vortex.wind, k: 'vortex' }, { o: this.vortex.leaves, k: 'vortex' }, { o: this.pillar.mesh, k: 'pillar' }, { o: this.stones.mesh, k: 'stones' }, { o: this.sea.mesh, k: 'sea' }, { o: this.dragon.root, k: 'dragon' }]; this.sleep();
  }
  /** Everything of it that stands in the world. */ get roots() { return this.all.map(e => e.o); }
  show(k: string, on = true) { for (const e of this.all) if (e.k === k) e.o.visible = on; }
  /** For one frame, everything: the graphics chip learns each shader before it is needed. Nothing of it can be seen. */
  wake() { this.sea.bake(this.pipe); this.threads.add(new V3(0, -900, 0), new V3(0, -901, 0)); this.dragon.path([new V3(0, -900, 0), new V3(0, -900, 9)]); for (const e of this.all) e.o.visible = true; this.dragon.update(0); }
  sleep() { for (const e of this.all) e.o.visible = false; for (const q of [this.threads, this.drops, this.vortex, this.pillar, this.stones, this.sea, this.dragon]) q.sleep(); }
  tick(rdt: number) { this.threads.now.value += rdt; this.vortex.now.value += rdt; this.pillar.now.value += rdt; this.sea.now.value += rdt; this.dragon.update(rdt); }
}
