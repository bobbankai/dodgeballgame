// Things that stand close together take light from each other. Two things are read out of the depths of the picture before, at half its size:
//   how much of the sky a point loses to whatever is beside it: the horizon to both sides of a few slices (after Jimenez et al. 2016, "Practical Realtime Strategies for Accurate Indirect Occlusion")
//   the short shadows of small things, walked through the picture towards the sun: pebbles, leaves and grass are too fine for the shadow maps
//   whether anything stands between a point and the strongest lamp nearby (globals.ts, LightRig): grass, legs and railings throw long shadows round his light
// A surface looks up where it stood one picture ago, so nothing has to be drawn twice for it. Only light that comes from all around is taken by the first, only the sun's by the second.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Break, Fn, If, Loop, abs, acos, cos, cross, dot, float, floor, fwidth, length, max, min, mix, mod, normalize, saturate, screenCoordinate, select, sign, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4, type N } from './tsl';
import { G } from './globals';

const every = <X>(v: X): N => (uniform(v) as N).setGroup((TSL as any).renderGroup);
const picture = () => new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
const raw = picture(), done = picture();
/** x how much of the picture before can be used (0 or 1), yz its size in points */ const last = every(new THREE.Vector3(0, 4, 4)), then = every(new THREE.Matrix4());
/** how far things take light from each other, m, close to the lens; how much of what the horizon says is used; how long the short shadows are, m */ export const reach = every(new THREE.Vector3(0.75, 1.5, 0.30));

/** at this point of the world: x the part of the light from all around that still arrives, y the part of the sun's that small things nearby let through, z the part of the strongest lamp's */
export const nook = Fn(([P]: N[]) => {
  const h = then.mul(vec4(P, 1)).toVar(), iz = float(1).div(max(h.w, 1e-4)).toVar(), lean = fwidth(iz).toVar(), out = vec3(1, 1, 1).toVar();
  If(last.x.greaterThan(0.5).and(h.w.greaterThan(0.05)), () => {
    const size = last.yz, t = vec2(h.x.mul(iz).mul(0.5).add(0.5), h.y.mul(iz).mul(-0.5).add(0.5)).mul(size).toVar(), b = floor(t).toVar(), f = t.sub(b).toVar(), w = float(0).toVar(), s = vec3(0).toVar(), slack = iz.mul(0.02).add(lean.mul(2.5)).toVar();
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = texture(done.texture, b.add(vec2(x + 0.5, y + 0.5)).clamp(vec2(0.5), size.sub(0.5)).div(size), float(0)).toVar(), c = (x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus()).add(0.004).mul(smoothstep(1, 0.4, abs(k.g.sub(iz)).div(slack))); s.addAssign(k.rba.mul(c)); w.addAssign(c); }
    If(w.greaterThan(1e-4), () => { out.assign(s.div(w)); });
  });
  return out;
});

/** the lens (globals of post.ts) */ interface Lens { fwd: N; right: N; up: N; pos: N; near: N; far: N }
export class Nooks {
  /** slices, steps to each side, steps of the short shadows */ private slices = uniform(2, 'int') as N; private steps = uniform(3, 'int') as N; private walk = uniform(8, 'int') as N; on = true; private look: THREE.QuadMesh; private fill: THREE.QuadMesh;
  constructor(tS: THREE.Texture, c: Lens, viewZ: (q: N) => N, rayAt: (q: N) => N) {
    const pass = (n: N, name: string) => { const m = new THREE.NodeMaterial(); m.name = name; (m as any).fragmentNode = n; m.depthTest = m.depthWrite = false; return new THREE.QuadMesh(m); };
    this.look = pass(Fn(() => {
      const full = vec2(texture(tS).size(0)), snap = (q: N): N => floor(q.mul(full)).add(0.5).div(full), q = snap(uv()).toVar(), z = viewZ(q).toVar(), out = vec4(1, float(1).div(z), 1, 1).toVar();
      If(z.lessThan(110), () => {
        const P = rayAt(q).mul(z).toVar(), at = (x: number, y: number): N => { const p = q.add(vec2(x, y).div(full)); return rayAt(p).mul(viewZ(p)).toVar(); }, r = at(1, 0).sub(P), l = P.sub(at(-1, 0)), u = at(0, -1).sub(P), d = P.sub(at(0, 1)), flat = (a: N, b: N): N => select(abs(dot(a, c.fwd)).lessThan(abs(dot(b, c.fwd))), a, b);
        const Nn = normalize(cross(flat(r, l), flat(u, d))).toVar(), V = normalize(P.negate()).toVar(), tx = length(c.right).toVar(), ty = length(c.up).toVar(), X = c.right.div(tx).toVar(), Y = c.up.div(ty).toVar(), pt = floor(screenCoordinate.xy).toVar(), a = mod(pt.x.add(pt.y), 4).mul(4).add(mod(pt.x, 4)).add(0.5).div(16).toVar(), o = mod(pt.y.sub(pt.x).add(4096), 4).add(0.5).div(4).toVar();
        const R = reach.x.add(z.mul(0.022)).toVar(), k = vec2(1).div(vec2(tx, ty)).mul(float(0.5).div(z)).mul(R).toVar(), big = min(float(1), float(0.16).div(k.y)).toVar(), sky = float(0).toVar();
        k.mulAssign(big); R.mulAssign(big);
        const beside = (q2: N, low: N): N => { const p = snap(q2), D = rayAt(p).mul(viewZ(p)).sub(P), e = length(D).add(1e-5); return mix(low, dot(D, V).div(e), saturate(float(1).sub(e.sub(R.mul(0.35)).div(R.mul(0.65)))).mul(q2.x.greaterThan(0).and(q2.x.lessThan(1)).and(q2.y.greaterThan(0)).and(q2.y.lessThan(1)).select(float(1), float(0)))); };
        Loop(this.slices, ({ i }: any) => {
          const phi = float(i).add(a).div(float(this.slices)).mul(Math.PI).toVar(), cs = cos(phi).toVar(), sn = sin(phi).toVar(), D = X.mul(cs).add(Y.mul(sn)), side = D.sub(V.mul(dot(D, V))).toVar(), axis = normalize(cross(side, V)).toVar(), pn = Nn.sub(axis.mul(dot(Nn, axis))).toVar(), pl = max(length(pn), 1e-4).toVar(), cn = saturate(dot(pn, V).div(pl)).toVar(), n = sign(dot(side, pn)).mul(acos(cn)).toVar(), low0 = sin(n).negate().toVar(), low1 = sin(n).toVar(), h0 = low0.toVar(), h1 = low1.toVar();
          Loop({ start: 0, end: this.steps, type: 'int', name: 'j', condition: '<' }, ({ j }: any) => { const t = float(j).add(o).div(float(this.steps)), s = t.mul(t).mul(0.94).add(0.012), off = vec2(cs, sn.negate()).mul(k).mul(s).toVar(), one = vec2(1.6).div(full), fix = off.mul(max(float(1), one.y.div(max(length(off.mul(vec2(full.x.div(full.y), 1))), 1e-6)))).toVar(); h0.assign(max(h0, beside(q.add(fix), low0))); h1.assign(max(h1, beside(q.sub(fix), low1))); });
          const g0 = acos(h1.clamp(-1, 1)).negate(), g1 = acos(h0.clamp(-1, 1)), arc = (g: N): N => cn.add(g.mul(2).mul(sin(n))).sub(cos(g.mul(2).sub(n))).mul(0.25); sky.addAssign(pl.mul(arc(g0).add(arc(g1))));
        });
        out.x.assign(saturate(sky.div(float(this.slices))).pow(reach.y));
        // towards the sun: whatever rises above this very plane and stands before the ray, but not far before it, keeps the light off
        If(dot(Nn, G.sunDir).greaterThan(0.03), () => {
          const L = G.sunDir, far = reach.z.add(z.mul(0.014)).toVar(), rise = z.mul(0.0011).add(0.004).toVar(), thick = z.mul(0.012).add(0.16).toVar();
          Loop(this.walk, ({ i }: any) => {
            const t = float(i).add(o).div(float(this.walk)).toVar(), Q = P.add(L.mul(far.mul(t))).toVar(), w = dot(Q, c.fwd).toVar(), p = vec2(dot(Q, X).div(w.mul(tx)).mul(0.5).add(0.5), dot(Q, Y).div(w.mul(ty)).mul(-0.5).add(0.5)).toVar();
            If(p.x.lessThan(0).or(p.x.greaterThan(1)).or(p.y.lessThan(0)).or(p.y.greaterThan(1)).or(w.lessThan(0.05)), () => { Break(); });
            const e = snap(p).toVar(), zb = viewZ(e).toVar(), gap = w.sub(zb).toVar(); If(gap.greaterThan(0).and(gap.lessThan(thick)).and(dot(Nn, rayAt(e).mul(zb).sub(P)).greaterThan(rise)), () => { out.z.assign(t.mul(t).mul(0.8)); Break(); });
          });
        });
        // the same towards the strongest lamp, all the way. What it hangs on, or the hand that holds it, does not count
        const lamp = G.cast.xyz.sub(c.pos).sub(P).toVar(), dist = length(lamp).toVar(); If(G.castK.greaterThan(0.001).and(dist.lessThan(G.cast.w)).and(dist.greaterThan(G.castIn.add(0.05))).and(dot(Nn, lamp).greaterThan(0)), () => {
          const L = lamp.div(dist).toVar(), way = dist.sub(G.castIn).toVar(), n = this.walk.add(6), rise = z.mul(0.0014).add(0.006).toVar(), thick = z.mul(0.012).add(0.38).toVar();
          Loop(n, ({ i }: any) => {
            const u = float(i).add(a).div(float(n)).toVar(), t = u.mul(u).mul(0.6).add(u.mul(0.4)).toVar(), Q = P.add(L.mul(way.mul(t))).toVar(), w = dot(Q, c.fwd).toVar(), p = vec2(dot(Q, X).div(w.mul(tx)).mul(0.5).add(0.5), dot(Q, Y).div(w.mul(ty)).mul(-0.5).add(0.5)).toVar();
            If(p.x.lessThan(0).or(p.x.greaterThan(1)).or(p.y.lessThan(0)).or(p.y.greaterThan(1)).or(w.lessThan(0.05)), () => { Break(); });
            const e = snap(p).toVar(), zb = viewZ(e).toVar(), gap = w.sub(zb).toVar(); If(gap.greaterThan(0.004).and(gap.lessThan(thick)).and(dot(Nn, rayAt(e).mul(zb).sub(P)).greaterThan(rise)), () => { out.w.assign(smoothstep(0.75, 1, t)); Break(); });
          });
        });
      });
      return out;
    })(), 'nooks');
    // every four by four points hold the whole pattern of directions once: their mean has no grain. Only what lies in the same plane is counted
    this.fill = pass(Fn(() => {
      const S = raw.texture, size = vec2(texture(S).size(0)), b = floor(uv().mul(size)).toVar(), T = (x: number, y: number): N => texture(S, b.add(vec2(x, y)).div(size)), m = T(0.5, 0.5).toVar(), r = T(1.5, 0.5).g.sub(m.g), l = m.g.sub(T(-0.5, 0.5).g), d = T(0.5, 1.5).g.sub(m.g), u = m.g.sub(T(0.5, -0.5).g), gx = select(abs(r).lessThan(abs(l)), r, l).toVar(), gy = select(abs(d).lessThan(abs(u)), d, u).toVar(), iz = m.g.sub(gx.add(gy).mul(0.5)).toVar(), s = m.rba.mul(0.02).toVar(), w = float(0.02).toVar(), slack = m.g.mul(0.012).add(abs(gx).add(abs(gy)).mul(0.6)).toVar();
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const k = T(x, y).toVar(), c = smoothstep(1, 0.35, abs(k.g.sub(iz.add(gx.mul(x)).add(gy.mul(y)))).div(slack)); s.addAssign(k.rba.mul(c)); w.addAssign(c); }
      s.divAssign(w); return vec4(s.x, iz, s.y, s.z);
    })(), 'nooks-fill');
  }
  quality(slices: number, steps: number, walk: number) { this.on = slices > 0; if (this.on) { this.slices.value = slices; this.steps.value = steps; this.walk.value = walk; } else last.value.x = 0; }
  setSize(w: number, h: number) { w = Math.max(2, Math.ceil(w / 2)); h = Math.max(2, Math.ceil(h / 2)); raw.setSize(w, h); done.setSize(w, h); last.value.set(0, w, h); }
  /** what was there has nothing to do with the next picture */ forget() { last.value.x = 0; } get known() { return last.value.x > 0; }
  /** the depths of this picture are drawn: `m` is how its lens saw the world */
  run(r: THREE.WebGPURenderer, m: THREE.Matrix4) { if (!this.on) return; r.setRenderTarget(raw); this.look.render(r); r.setRenderTarget(done); this.fill.render(r); then.value.copy(m); last.value.x = 1; }
}
