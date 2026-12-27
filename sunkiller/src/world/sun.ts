// The sun, close enough to touch. Its shell is broken into pieces from the start: whole, the seams cannot be seen; as it
// cracks, the seams open from wherever it was touched; and when it goes, those are the pieces that fly. All of the breaking
// is a function of one number, T (seconds since it broke), so it can be slowed to a crawl, held, or run backwards.
import * as THREE from 'three/webgpu';
import { G, PointLight } from '../render/globals';
import { noise, triNoise } from '../render/noise';
import type { Stage } from '../render/stage';
import { Fn, abs, acos, atan, attribute, cameraPosition, cos, cross, dot, exp, float, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, saturate, select, sin, smoothstep, step, uniform, uv, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import { Rng, clamp } from '../core/math';

const C = (h: string): N => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** a sphere cut into the regions nearest to `n` seeds; pieces are smaller round `dense` */
export function shell(R: number, n: number, dense: THREE.Vector3, thick = 0.5, seed = 5) {
  const rn = new Rng(seed), S: THREE.Vector3[] = []; for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.399963 + rn.range(-0.35, 0.35), r = Math.sqrt(1 - y * y), p = V(Math.cos(a) * r, y + rn.range(-0.5, 0.5) / n * 2, Math.sin(a) * r).normalize(), k = 1 - p.angleTo(dense) / Math.PI; p.lerp(dense, 0.42 * Math.pow(k, 5)).normalize(); p.x += rn.range(-0.03, 0.03); p.y += rn.range(-0.03, 0.03); S.push(p.normalize()); }
  const pos: number[] = [], nor: number[] = [], cell: number[] = [], dat: number[] = []; // dat: distance to the seam, inside (0 outer face .. 1 the side that was hidden)
  for (const s of S) {
    const u = V(0, 1, 0.01).cross(s).normalize(), w = V().crossVectors(s, u); let P: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; const near = S.filter((q) => q !== s && q.dot(s) > 0.6);
    for (const q of near) { const d = V().subVectors(s, q), A = d.dot(u), B = d.dot(w), K = d.dot(s), out: [number, number][] = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = a[0] * A + a[1] * B + K, fb = b[0] * A + b[1] * B + K; if (fa >= 0) out.push(a); if (fa * fb < 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } P = out; if (P.length < 3) break; }
    if (P.length < 3) continue; const top = P.map(([x, y]) => V().copy(s).addScaledVector(u, x).addScaledVector(w, y).normalize()), r = rn.next(), th = thick * rn.range(0.55, 1.25), mid = V(); for (const p of top) mid.add(p); mid.divideScalar(top.length).normalize();
    const put = (p: THREE.Vector3, h: number, nn: THREE.Vector3, e: number, ins: number) => { pos.push(p.x * h, p.y * h, p.z * h); nor.push(nn.x, nn.y, nn.z); cell.push(mid.x, mid.y, mid.z, r); dat.push(e, ins); }, m = top.length, lo = V().copy(mid).negate();
    for (let i = 0; i < m; i++) { const a = top[i], b = top[(i + 1) % m], e = V().subVectors(b, a), L = e.length() || 1e-6, d = (V().subVectors(mid, a).cross(e).length() / L) * R; const ccw = V().subVectors(a, mid).cross(V().subVectors(b, mid)).dot(mid) > 0, [p, q] = ccw ? [a, b] : [b, a], sd = V().crossVectors(V().subVectors(q, p), mid).normalize(), h = R - th;
      put(mid, R, mid, d, 0); put(p, R, p, 0, 0); put(q, R, q, 0, 0); put(p, R, sd, 0, 0.5); put(p, h, sd, 0, 1); put(q, h, sd, 0, 1); put(p, R, sd, 0, 0.5); put(q, h, sd, 0, 1); put(q, R, sd, 0, 0.5); put(mid, h - 0.12, lo, d, 1); put(q, h, lo, 0, 1); put(p, h, lo, 0, 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('cell', new THREE.Float32BufferAttribute(cell, 4)); g.setAttribute('dat', new THREE.Float32BufferAttribute(dat, 2)); return g;
}

export class Sun {
  group = new THREE.Group(); mesh: THREE.Mesh; core: THREE.Mesh; halo: THREE.Mesh; light: PointLight; at: THREE.Vector3;
  /** 0..1 how far the cracks have run */ crack = uniform(0) as N; /** 0..1 how much fire has gone out of it */ dim = uniform(0) as N; /** radians of shell missing round the touch */ hole = uniform(0) as N; /** seconds since it broke; negative = whole */ T = uniform(-1) as N; /** 0..1 drawn in on itself */ suck = uniform(0) as N; /** the thin white fire round what is left */ ring = uniform(0) as N; /** brightness of everything */ heat = uniform(1) as N; /** a warm place under a hand: 0..1 */ palm = uniform(0) as N; private td = uniform(V(0, 0, -1)) as N; private gone = uniform(0) as N; glow = 1;
  constructor(private stage: Stage, parent: THREE.Object3D, p: THREE.Vector3, public R = 7.5, touch = V(0, -0.5, -0.86).normalize(), n = 430) {
    this.at = p.clone(); this.group.position.copy(p); this.td.value.copy(touch); parent.add(this.group); const t = G.time, { crack, dim, hole, T, suck, heat, palm, td } = this;
    const m = new THREE.NodeMaterial(); m.name = 'sun'; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; const cell = attribute('cell', 'vec4'), dat = attribute('dat', 'vec2'), P0 = positionGeometry, cp = cell.xyz.mul(R), r = cell.w, h1 = r.mul(17.13).fract(), h2 = r.mul(41.7).fract(), h3 = r.mul(93.1).fract();
    const ang = acos(dot(cell.xyz, td).clamp(-1, 1)), tt = max(T.sub(ang.mul(0.16)).sub(h1.mul(0.10)), 0), spd = r.mul(13).add(5).add(smoothstep(0.9, 0, ang).mul(9)), fly = spd.mul(float(1).sub(exp(tt.mul(-0.75)))).div(0.75), dir = normalize(cell.xyz.add(vec3(h1, h2, h3).sub(0.5).mul(0.75))), ax = normalize(vec3(h2, h3, h1).sub(0.5).add(0.001)), an = tt.mul(r.mul(2.6).add(0.7)).mul(float(1).sub(tt.mul(0.03))), cs = cos(an), sn = sin(an), rot = (v: N): N => v.mul(cs).add(cross(ax, v).mul(sn)).add(ax.mul(dot(ax, v)).mul(cs.oneMinus()));
    const lift = smoothstep(0.55, 1, crack).mul(h2.mul(0.16).add(0.02)).add(suck.mul(-1.1)), there = step(hole, ang).mul(smoothstep(9, 6, tt.sub(r.mul(2)))); m.positionNode = cp.add(cell.xyz.mul(lift)).add(dir.mul(fly)).add(vec3(0, -0.42, 0).mul(tt.mul(tt))).add(rot(P0.sub(cp)).mul(there.max(0.0001)));
    const vP = varying(P0), vN = varying(rot(attribute('normal', 'vec3'))), vt = varying(tt), vr = varying(r);
    m.fragmentNode = Fn(() => {
      const D = normalize(vP), Nw = normalize(vN), Vw = normalize(cameraPosition.sub(positionWorld)), e = dat.x, ins = smoothstep(0.02, 0.5, dat.y);
      // slow weather: broad bands that wander, puffs riding on them, thin bright threads between
      const sp = vec3(D.x, D.y.mul(1.5), D.z).mul(7.5), w0 = triNoise(sp.add(vec3(t.mul(0.10), t.mul(-0.06), t.mul(0.05))), D, 0.045), q = sp.add(vec3(w0.r.sub(0.5), w0.g.sub(0.5), w0.b.sub(0.5)).mul(7)).add(vec3(t.mul(-0.16), t.mul(0.12), 0)), a = triNoise(q, D, 0.085), b = triNoise(q.mul(1.0).add(vec3(0, t.mul(0.35), 0)), D, 0.23), v = a.g.mul(0.62).add(b.g.mul(0.38)), thr = smoothstep(0.62, 0.9, b.b.mul(0.55).add(a.b.mul(0.45)));
      const fr = pow(saturate(float(1).sub(abs(dot(Nw, Vw)))), 2.2); let c: N = mix(C('#d8480a'), C('#ff8a14'), smoothstep(0.34, 0.50, v)); c = mix(c, C('#ffb734'), smoothstep(0.50, 0.60, v)); c = mix(c, C('#ffe08a'), smoothstep(0.66, 0.78, v)); c = c.mul(smoothstep(0.30, 0.75, v).mul(0.75).add(0.72)).add(C('#ffc65a').mul(thr).mul(0.8)); c = mix(c, C('#ffe9b4').mul(2.1), fr.mul(0.85));
      // the palm: the place he is holding goes soft and white
      const pa = acos(dot(D, td).clamp(-1, 1)), near = exp(pa.mul(pa).mul(-46)); c = c.add(C('#fff2cc').mul(near.mul(palm).mul(1.7)).mul(sin(t.mul(3.1)).mul(0.12).add(1))); const rip = sin(pa.mul(34).sub(t.mul(5))).mul(0.5).add(0.5); c = c.add(C('#ffd98a').mul(pow(rip, 5).mul(exp(pa.mul(-4.2))).mul(palm).mul(0.55)));
      // the fire going out of it
      const lum = dot(c, vec3(0.35, 0.5, 0.15)), ember = C('#8e1c06').mul(pow(saturate(lum), 1.6)).mul(0.9).add(C('#140607')); const dk = saturate(dim.mul(1.7).sub(v.mul(0.7))); c = mix(c, ember, dk);
      // seams, running out from the touch in tongues
      const n1 = triNoise(D.mul(7.5), D, 0.10).r, n2 = triNoise(D.mul(7.5), D, 0.55).a, front = crack.mul(4.6).sub(pa).sub(n1.sub(0.42).mul(2.6)), wid = saturate(front.mul(0.55)).mul(0.030).add(saturate(front.sub(0.8).mul(0.5)).mul(0.05)).mul(step(0.0001, crack)), ee = e.add(n2.sub(0.5).mul(0.035)), cr = smoothstep(wid, wid.mul(0.45), ee).mul(step(0.001, wid)), tip = saturate(front.mul(3)).mul(smoothstep(1.4, 0.1, front)), hot = exp(abs(ee.sub(wid)).mul(-26)).mul(step(0.001, wid));
      c = c.add(C('#fff0c8').mul(hot).mul(tip.mul(5).add(0.9)).mul(dk.mul(0.6).oneMinus())); c = mix(c, C('#0a0305'), cr);
      // once it flies: crust outside, still molten where it was hidden
      const cool = exp(vt.mul(-0.42).sub(vr.mul(vt).mul(0.35))), out = smoothstep(0.0, 0.25, vt), crust = mix(ember.mul(1.2), c, cool.mul(0.55)), rimE = exp(e.mul(-9)).mul(cool).mul(3.2), inner = mix(C('#3a0a05'), mix(C('#ff7a1c').mul(2.2), C('#fff0c4').mul(4.2), saturate(cool.mul(1.3).sub(0.35))), cool); c = mix(c, crust.add(C('#ff8a2a').mul(rimE)), out); c = mix(c, inner, ins.mul(max(out, crack)));
      c = c.mul(mix(heat, float(1), out)); return vec4(mix(c, G.silBg, G.silW), out.mul(0.9));
    })();
    this.mesh = new THREE.Mesh(shell(R, n, touch), m); this.mesh.frustumCulled = false; this.mesh.name = 'sun'; this.group.add(this.mesh);
    // what was inside: a night with a white edge
    const k = new THREE.NodeMaterial(); k.name = 'dead sun'; k.lights = false; (k as any).fog = false; k.fragmentNode = Fn(() => { const Nw = normalize(varying(attribute('normal', 'vec3'))), Vw = normalize(cameraPosition.sub(positionWorld)), f = saturate(dot(Nw, Vw)), th = atan(Nw.y, Nw.x), n = noise(vec2(th.mul(0.32), t.mul(0.03))).r, edge = smoothstep(0.30, 0.0, f), sw = noise(vec2(th.mul(0.4774).add(f.mul(1.6)).add(t.mul(0.05)), f.mul(0.7).sub(t.mul(0.05)))).b; let c: N = C('#05040c').add(C('#2b2350').mul(smoothstep(0.55, 0.9, sw)).mul(0.35)); c = c.add(C('#eef4ff').mul(pow(edge, 5)).mul(n.mul(2).add(4.5)).mul(this.ring)); return vec4(mix(c, G.silBg, G.silW), 1); })();
    this.core = new THREE.Mesh(new THREE.SphereGeometry(R * 0.86, 64, 40), k); this.core.visible = false; this.core.name = 'dead sun'; this.group.add(this.core);
    // the air round it
    const hm = new THREE.NodeMaterial(); hm.name = 'sun air'; hm.lights = false; (hm as any).fog = false; hm.transparent = true; hm.depthWrite = false; hm.blending = THREE.CustomBlending; hm.blendSrc = hm.blendDst = hm.blendSrcAlpha = hm.blendDstAlpha = THREE.OneFactor;
    hm.fragmentNode = Fn(() => { const q = uv().sub(0.5).mul(2), d = length(q), th = atan(q.y, q.x), K = 1 / 3.1, o = max(d.sub(K), 0).div(1 - K), n = noise(vec2(th.mul(0.4774), t.mul(0.012).add(o.mul(0.12)))).r.mul(0.6).add(noise(vec2(th.mul(1.4324).add(t.mul(0.008)), t.mul(-0.02).add(o.mul(0.2)))).b.mul(0.4)), fall = pow(saturate(o.oneMinus()), 3), g = exp(o.mul(-7)).mul(0.62).add(exp(o.mul(mix(float(9), 3.0, smoothstep(0.35, 0.72, n))).negate()).mul(0.34)).mul(fall).mul(smoothstep(K * 0.90, K, d)); const live = mix(C('#ffb45a'), C('#ff7e2a'), saturate(o.mul(2.2))).mul(g).mul(this.gone.oneMinus()).mul(heat).mul(dim.mul(0.85).oneMinus()), dead = C('#cfe0ff').mul(exp(o.mul(mix(float(26), 7, smoothstep(0.4, 0.75, n))).negate())).mul(fall).mul(smoothstep(K * 0.80, K * 0.88, d)).mul(this.ring).mul(0.75); return vec4(live.mul(0.95).add(dead).mul(G.silW.oneMinus()), 0); })();
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(R * 6.2, R * 6.2), hm); this.halo.renderOrder = 12; this.halo.frustumCulled = false; this.halo.name = 'sun air'; this.group.add(this.halo); void min; void select;
    this.light = stage.lights.add({ color: new THREE.Color('#ffb45e'), intensity: 0, radius: R * 2.6, glow: 0.12, priority: 0.5 }); this.light.pos.copy(this.point(touch, 1.4)); stage.sunAt = this.at;
  }
  /** a place on it (or `h` metres off it), in the world, for a direction from its middle */ point(d: THREE.Vector3, h = 0) { return d.clone().normalize().multiplyScalar(this.R + h).add(this.at); }
  /** where its skin is nearest to a place at the same height */ touchAt(from: THREE.Vector3, y: number, out = V()) { const dy = clamp(y - this.at.y, -this.R * 0.98, this.R * 0.98), r = Math.sqrt(this.R * this.R - dy * dy), dx = from.x - this.at.x, dz = from.z - this.at.z, l = Math.hypot(dx, dz) || 1; return out.set(this.at.x + (dx / l) * r, y, this.at.z + (dz / l) * r); }
  /** the cracks will run from here */ set touch(p: THREE.Vector3) { this.td.value.copy(p).sub(this.at).normalize(); } get touch() { return (this.td.value as THREE.Vector3).clone().multiplyScalar(this.R).add(this.at); }
  whole() { this.crack.value = this.dim.value = this.hole.value = this.suck.value = this.ring.value = this.palm.value = 0; this.T.value = -1; this.heat.value = 1; this.gone.value = 0; this.core.visible = false; this.mesh.visible = true; this.core.scale.setScalar(1); }
  /** for a lens that looks out from inside it */ hide = false;
  /** the shell is long gone: only the black disc and its edge */ dead() { this.whole(); this.mesh.visible = false; this.core.visible = true; this.ring.value = 1; this.gone.value = 1; }
  update() {
    const c = this.stage.cam.getWorldPosition(V()), T = this.T.value as number; this.halo.quaternion.copy(this.stage.cam.getWorldQuaternion(new THREE.Quaternion())); void c; const alive = 1 - clamp(T * 2.2); if (this.mesh.visible) this.gone.value = 1 - alive; this.core.visible = this.core.visible || this.hole.value > 0.01 || T > 0 || this.crack.value > 0.5; this.mesh.visible = this.mesh.visible && T < 11; this.group.visible = !this.hide; this.light.intensity = 2.0 * this.glow * (this.heat.value as number) * (this.mesh.visible ? alive : 0) * (1 - 0.85 * (this.dim.value as number));
  }
  dispose() { this.group.removeFromParent(); this.stage.lights.remove(this.light); if (this.stage.sunAt === this.at) this.stage.sunAt = null; this.mesh.geometry.dispose(); }
}
