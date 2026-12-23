// The frame: shadows -> mirror -> main (lit, fogged colour + normals/kind/depth) -> occlusion & lit air at half size ->
// resolve (occlusion, worn edges, ink, hair shadow, rim light) -> effects over it -> bloom -> focus -> local exposure ->
// finish (tone, grade, impact frames) at the working size -> sharp enlargement to the real size of the screen.
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, uniform, common, texture, uv, sign, mix, smoothstep, saturate, max, min, abs, dot, normalize, length, pow, exp, exp2, step, screenCoordinate, cos, sin, sqrt, Loop, int, floor, fract, select, mrt, output, atan, clamp, log2, normalView, positionView } from './tsl';
import { U, lights } from './env'; import { SunShadow, type Detail } from './shadow'; import { sane, ign, nz, hash12, brush } from './noise'; import { ID, gbuf, depthOf } from './gbuf'; import { easu, rcas, smooth } from './upscale'; import { BRIEF, branching, MISS } from './lean';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
type Q = { px: number; out: number; msaa: number; near: number; far: number; taps: number; ao: number; steps: number; bloom: number; grass: number; lights: number; half: number; mirror: number; tex: number; fx: number };
/** px: pixels drawn. out: pixels shown, reached by sharp upscaling. tex: size of the painted surfaces. */
export const QUALITY: Record<Quality, Q> = {
  low: { px: .8e6, out: 2.2e6, msaa: 4, near: 1024, far: 1024, taps: 4, ao: 5, steps: 0, bloom: 5, grass: .45, lights: 4, half: .4, mirror: .34, tex: 512, fx: .6 },
  medium: { px: 1.25e6, out: 3.1e6, msaa: 4, near: 1536, far: 1024, taps: 9, ao: 7, steps: 8, bloom: 5, grass: .7, lights: 6, half: .42, mirror: .42, tex: 512, fx: .8 },
  high: { px: 2.3e6, out: 3.8e6, msaa: 4, near: 2048, far: 2048, taps: 9, ao: 11, steps: 14, bloom: 6, grass: 1, lights: 8, half: .5, mirror: .5, tex: 1024, fx: 1 },
  ultra: { px: 3.8e6, out: 6e6, msaa: 4, near: 3072, far: 2048, taps: 16, ao: 16, steps: 22, bloom: 6, grass: 1.4, lights: 8, half: .5, mirror: .75, tex: 1024, fx: 1 },
};
const HF = THREE.HalfFloatType, LUM = vec3(.24, .64, .12);
const rt = (o: any = {}) => { const t = new THREE.RenderTarget(4, 4, { type: HF, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, ...o }); t.texture.name = 'output'; return t; };
export const quadMat = (n: any, blend?: any) => { const m: any = new THREE.NodeMaterial(); m.fragmentNode = n; m.depthTest = m.depthWrite = false; if (blend) { m.blending = blend; m.transparent = true; } return m; };
export class Pipeline {
  main: THREE.RenderTarget; half = rt(); halfB = rt(); hdr = rt(); dof = rt(); le = rt(); leB = rt(); ldr = rt({ type: THREE.UnsignedByteType }); aa = rt({ type: THREE.UnsignedByteType }); up = rt({ type: THREE.UnsignedByteType }); chain: THREE.RenderTarget[] = [];
  shadow: SunShadow; q: Q; fx = new THREE.Scene(); scale = 1; W = 0; H = 0; OW = 0; OH = 0;
  /** Given up when a machine cannot keep pace: 1 without shafts of light in the air, 2 with coarser occlusion too. */
  air = 0;
  u = {
    exposure: common(.6), bloom: common(.5), bloomTh: common(1.2), sat: common(1.06), con: common(1.04), punch: common(1.45), mid: common(.36), lift: common(new THREE.Color(0x0a0e20)), gain: common(new THREE.Color(0xffffff)), tint: common(new THREE.Color(0xffffff)), vig: common(.12), grain: common(.012), sharp: common(.75),
    shadows: common(.34), highs: common(.26), detail: common(.32),
    ca: common(0), radial: common(0), radC: common(new THREE.Vector2(.5, .5)), impact: common(0), impactA: common(new THREE.Color(0xffffff)), impactB: common(new THREE.Color(0x05030a)), lines: common(0), fade: common(0), fadeCol: common(new THREE.Color(0)), desat: common(0), sepia: common(0),
    focus: common(6), focusR: common(3), dof: common(0), ao: common(1), ink: common(.6), edge: common(1), hurt: common(0), debug: common(0), warp: common(0), /** the picture itself cut in two: the normal of the line, how far it lies from the middle, how far the halves have slipped (heights of the screen) */ cut: common(new THREE.Vector4(0, 1, 0, 0)), /** how bright that wound is */ cutA: common(0), /** a push running outwards through the air: middle and radius on the screen, strength */ wave: common(new THREE.Vector4(.5, .5, 0, 0)), /** the page: figures as ink, everything else as bare paper; y turns it over into white on black */ page: common(new THREE.Vector2(0, 0)), cutW: common(.004), cutC: common(new THREE.Color(1, 1, 1)), out: common(new THREE.Vector2(1, 1)), leSize: common(new THREE.Vector2(1, 1)),
  };
  private quad = new (THREE.QuadMesh as any)(); private mats: any = {}; private dofOn = false; mirror: { render(p: Pipeline): void } | null = null; preFrame: (() => void)[] = [];
  constructor(public r: THREE.WebGPURenderer, public scene: THREE.Scene, public cam: THREE.PerspectiveCamera, public quality: Quality) {
    branching(r); this.q = QUALITY[quality]; lights.max = this.q.lights; this.shadow = new SunShadow(this.q);
    this.main = new THREE.RenderTarget(4, 4, { count: 2, type: HF, samples: this.q.msaa, ...BRIEF, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter } as any); this.main.textures[0].name = 'output'; this.main.textures[1].name = 'aux'; this.main.textures[1].minFilter = this.main.textures[1].magFilter = THREE.NearestFilter;
    scene.matrixWorldAutoUpdate = false; /* `settle` does it, once a frame */ for (let i = 0; i < this.q.bloom; i++) this.chain.push(rt()); this.build();
  }
  get aux() { return this.main.textures[1]; }
  viewPos(u: any, d: any) { return vec3(u.x.mul(2).sub(1).mul((U.projInfo as any).x), u.y.oneMinus().mul(2).sub(1).mul((U.projInfo as any).y), -1).mul(d); }
  private build() {
    const Q = this.q, col = this.main.textures[0], aux = this.main.textures[1], u = this.u, M = this.mats, sh = this.shadow, PI2 = U.projInfo as any;
    const A = (p: any) => texture(aux, p).level(0), px = vec2(1).div(U.res);
    const nrmOf = (a: any) => { const xy = a.xy; return vec3(xy, sqrt(max(float(1).sub(dot(xy, xy)), .0001))); };
    // --- half: rgb = light caught by the air, a = occlusion
    const half = (nAO: number, steps: number) => quadMat(Fn(() => {
      const p = uv().toVar(), a = A(p).toVar(), d = depthOf(a).toVar(), P = this.viewPos(p, d).toVar(), n = nrmOf(a).toVar(); const r0 = ign(screenCoordinate.xy).toVar();
      const occ = float(0).toVar();
      if (nAO) { // two reaches at once: the crease under a sill, and the dark under the eaves
        const R = 1.1, rs = float(R).div(d).div(PI2.y).mul(.5).clamp(.006, .2);
        for (let i = 0; i < nAO; i++) {
          const k = (i + .5) / nAO, an = r0.mul(6.2832).add(i * 2.39996), o = vec2(cos(an).mul(PI2.y).div(PI2.x), sin(an)).mul(rs.mul(Math.pow(k, .8) * .95 + .05)); const uv2 = p.add(o); const v = this.viewPos(uv2, depthOf(A(uv2))).sub(P); const vv = dot(v, v);
          occ.addAssign(max(0, dot(v, n).sub(d.mul(.003).add(.01))).div(vv.add(.02)).mul(smoothstep(R * R, 0, vv)).mul(R));
        }
        occ.assign(saturate(occ.mul(1.55 / nAO)).mul(smoothstep(80, 34, d)).mul(u.ao).mul(step(.1, abs(a.z.sub(ID.foliage))).mul(.42).add(.58))); // grass and leaves shade each other everywhere: in full they would go murky close by
      }
      const wd = (U.viewInv as any).mul(vec4(this.viewPos(p, 1), 0)).xyz.toVar(), vis = float(0).toVar(), air = vec3(0).toVar(), dist = min(length(wd).mul(d), 60).toVar(), rd = normalize(wd).toVar();
      if (steps) {
        const s = steps, L = min(dist, 46).toVar(), dt = L.div(s);
        Loop({ start: int(0), end: int(s), type: 'int', condition: '<' }, ({ i }: any) => { const t = float(i).add(r0).mul(dt); const q = (U.camPos as any).add(rd.mul(t)).toVar(); const den = q.y.sub(U.fogBase).mul(U.fogFall).negate().clamp(-5, 2).exp(); vis.addAssign(sh.tap(q).mul(den)); });
        const c = dot(rd, U.sunDir), ph = pow(saturate(c.mul(.5).add(.5)), 6).mul(1.4).add(.05); air.addAssign(U.fogSun.mul(vis.mul(dt)).mul(ph).mul(U.rays).mul(U.fogDen).mul(.4).mul(U.sunPow));
      }
      // lamps glow in the damp: light integrated along the ray in closed form
      Loop({ start: int(0), end: int(U.lightN), type: 'int', condition: '<' }, ({ i }: any) => {
        const lp = (U.lightPos as any).element(i), lc = (U.lightCol as any).element(i), q = lp.xyz.sub(U.camPos), b = dot(q, rd), h2 = max(dot(q, q).sub(b.mul(b)), .0025).toVar();
        If(h2.lessThan(lp.w.mul(lp.w)), () => { const h = sqrt(h2).toVar(), I = atan(dist.sub(b).div(h)).sub(atan(b.negate().div(h))).div(h); air.addAssign(lc.rgb.mul(max(I, 0)).mul(.0075).mul(pow(saturate(float(1).sub(h.div(lp.w))), 1.5)).mul(U.fogDen.mul(18).add(.2).min(1))); }); // a ray that passes a lamp out of its reach takes nothing from it
      });
      return vec4(air, float(1).sub(occ));
    })()); M.half = [half(Q.ao, Q.steps), half(Q.ao, 0), half(Math.max(4, Q.ao >> 1), 0)];
    const blur = (src: any, dir: [number, number]) => quadMat(Fn(() => {
      const p = uv().toVar(), z = depthOf(A(p)).toVar(), o = vec2(dir[0], dir[1]).mul(px).mul(1 / this.q.half), s = vec4(0).toVar(), w = float(0).toVar();
      for (let i = -3; i <= 3; i++) { const q = p.add(o.mul(i)); const k = exp(abs(depthOf(A(q)).sub(z)).mul(-22).div(z.mul(.2).add(1))).mul(Math.exp(-i * i / 7)).add(1e-4); s.addAssign(texture(src, q).level(0).mul(k)); w.addAssign(k); }
      return s.div(w);
    })());
    M.blurX = blur(this.half.texture, [1, 0]); M.blurY = blur(this.halfB.texture, [0, 1]);
    // --- resolve
    M.resolve = quadMat(Fn(() => {
      const p = uv().toVar(), c = texture(col, p).level(0).toVar(), a = A(p).toVar(), d = depthOf(a).toVar(), h = texture(this.half.texture, p).level(0).toVar(), n = nrmOf(a).toVar(), id = a.z.toVar(); c.rgb.divAssign(float(1).sub(max(c.r, max(c.g, c.b)).mul(u.exposure)).max(1 / 65));
      const isC = smoothstep(.55, .7, id).toVar(), rgb = c.rgb.toVar(), clear = max(d.sub(U.fogStart), 0).mul(U.fogDen).negate().exp().toVar(), sky = step(2000, d);
      const occ = mix(float(1), h.a, mix(float(1), float(.5), isC).mul(clear)); rgb.mulAssign(mix(mix(U.shadeTint, vec3(.5), .3).mul(.34), vec3(1), occ.mul(occ.mul(.3).add(.7))));
      const w = px.mul(clamp(float(1.5).sub(d.mul(.012)), .8, 1.5)); const L = A(p.sub(vec2(w.x, 0))).toVar(), R = A(p.add(vec2(w.x, 0))).toVar(), T = A(p.sub(vec2(0, w.y))).toVar(), B = A(p.add(vec2(0, w.y))).toVar();
      const lap = abs(L.w.add(R.w).sub(a.w.mul(2))).add(abs(T.w.add(B.w).sub(a.w.mul(2)))).mul(d).toVar();
      // only built things are inked here: figures carry their own line, leaves and water none. A merged pixel holds a blend of kinds, so ask its neighbours too
      const far4 = max(max(L.z, R.z), max(T.z, B.z)).toVar(), built = smoothstep(.10, .03, max(id, far4)).toVar(), solid = max(built, smoothstep(.7, .74, min(id, min(min(L.z, R.z), min(T.z, B.z))))).toVar();
      // worn edges and creases read from how the surface turns: the painter's last pass of light and dark
      const turn = R.x.sub(L.x).add(T.y.sub(B.y)).mul(smoothstep(.07, .02, lap)).mul(solid).mul(smoothstep(60, 12, d)).mul(clear).mul(mix(float(1), float(.35), isC)).mul(u.edge).toVar();
      rgb.mulAssign(saturate(turn.mul(1.1)).mul(.42).add(1)); rgb.mulAssign(mix(vec3(1), mix(U.shadeTint, vec3(.5), .5).mul(.6), saturate(turn.mul(-1.1)).mul(.6)));
      // ink: silhouettes and creases, thinner and paler with distance, broken like a dry pen
      const cr = abs(L.xy.sub(R.xy)).add(abs(T.xy.sub(B.xy))); const e = smoothstep(.022, .08, lap).mul(.9).max(smoothstep(.6, 1.4, cr.x.add(cr.y)).mul(.6)).mul(built).mul(clear).mul(smoothstep(85, 14, d)).mul(nz(p.mul(U.res).div(210)).g.mul(.6).add(.6)).mul(float(1).sub(sky));
      rgb.mulAssign(mix(vec3(1), mix(U.shadeTint, vec3(.2), .5).mul(.34), saturate(e.mul(u.ink))));
      const sv = normalize((U.view as any).mul(vec4(U.sunDir, 0)).xyz).toVar(), asp = vec2(PI2.y.div(PI2.x), 1);
      // the fringe throws a small clean shadow on the face, as it is drawn
      const face = smoothstep(.05, .02, abs(id.sub(ID.face))).toVar(); If(face.greaterThan(0), () => { const hs = A(p.add(vec2(sv.x, sv.y.abs().add(.25).negate()).mul(float(.022).div(d).div(PI2.y).mul(.5)).mul(asp))).toVar();
        rgb.mulAssign(mix(vec3(1), vec3(.80, .60, .62), face.mul(smoothstep(.9, .97, hs.z)).mul(smoothstep(.004, .012, d.sub(depthOf(hs)))).mul(smoothstep(-.35, .15, sv.z)))); });
      // rim: where a figure ends against something further off, light catches the edge
      If(isC.greaterThan(0), () => { const rw = clamp(float(.017).div(d).div(PI2.y).mul(.5), .0012, .011); const rd2 = normalize(n.xy.add(sv.xy.mul(.35)).add(1e-4)); const far = depthOf(A(p.add(vec2(rd2.x, rd2.y.negate()).mul(asp).mul(rw)))); const rim = smoothstep(.12, .3, far.sub(d)).mul(isC).mul(smoothstep(.25, .75, length(n.xy))).mul(smoothstep(-.35, .7, dot(normalize(n.xy.add(1e-4)), normalize(sv.xy.add(1e-4))))).mul(sv.z.negate().mul(.5).add(.5).mul(.7).add(.3));
        const lum = dot(rgb, LUM); rgb.addAssign(U.rimCol.mul(U.rimPow).mul(rim).mul(clear).mul(rgb.div(lum.add(.05)).mul(.45).add(.24)).mul(mix(float(1), float(.5), face))); });
      rgb.addAssign(h.rgb); return vec4(sane(rgb), 1);
    })());
    // --- bloom: only what is brighter than the picture can show
    const down = (src: any, first: boolean) => { const t = uniform(new THREE.Vector2()); const m = quadMat(Fn(() => {
      const p = uv(), s = vec4(0).toVar(); const o: [number, number, number][] = [[0, 0, .125], [-2, -2, .03125], [2, -2, .03125], [-2, 2, .03125], [2, 2, .03125], [0, -2, .0625], [0, 2, .0625], [-2, 0, .0625], [2, 0, .0625], [-1, -1, .125], [1, -1, .125], [-1, 1, .125], [1, 1, .125]]; const wS = float(0).toVar();
      for (const [x, y, w] of o) { const c = texture(src, p.add(vec2(x, y).mul(t))).level(0).rgb.toVar(); if (first) { c.mulAssign(u.exposure); const l = max(c.r, max(c.g, c.b)).toVar(); c.assign(select(l.lessThan(5000), c, vec3(0))); l.assign(max(c.r, max(c.g, c.b))); c.mulAssign(smoothstep(u.bloomTh.mul(.7), u.bloomTh.mul(1.7), l)); const ww = float(w).div(l.mul(.12).add(1)); s.addAssign(vec4(c.min(24).mul(ww), 0)); wS.addAssign(ww); } else { s.addAssign(vec4(c.mul(w), 0)); wS.addAssign(w); } }
      return vec4(s.rgb.div(wS), 1);
    })()); m.t = t; return m; };
    const upm = (src: any) => { const t = uniform(new THREE.Vector2()); const m = quadMat(Fn(() => { const p = uv(), s = vec3(0).toVar(); for (const [x, y, w] of [[-1, -1, 1], [0, -1, 2], [1, -1, 1], [-1, 0, 2], [0, 0, 4], [1, 0, 2], [-1, 1, 1], [0, 1, 2], [1, 1, 1]]) s.addAssign(texture(src, p.add(vec2(x, y).mul(t).mul(1.15))).level(0).rgb.mul(w / 16)); return vec4(s.mul(.74), 1); })(), THREE.AdditiveBlending); m.t = t; return m; };
    M.down = this.chain.map((_, i) => down(i ? this.chain[i - 1].texture : this.hdr.texture, i === 0)); M.up = this.chain.slice(1).map(c => upm(c.texture));
    // --- focus
    const coc = (d: any) => clamp(d.sub(u.focus).div(u.focusR), -1, 1).mul(smoothstep(0, .25, abs(d.sub(u.focus)).div(u.focusR))); const dz = (q: any) => depthOf(A(q)).min(900);
    M.dof = quadMat(Fn(() => {
      const p = uv().toVar(), d0 = dz(p).toVar(), c0 = coc(d0).toVar(), s = vec4(texture(this.hdr.texture, p).level(0).rgb, 1).toVar(), an = ign(screenCoordinate.xy).mul(6.2832); const mx = abs(c0).toVar();
      for (let i = 0; i < 26; i++) { const r = Math.sqrt((i + .5) / 26), th = an.mul(.25).add(i * 2.39996); const o = vec2(cos(th).mul(PI2.y).div(PI2.x), sin(th)).mul(r * .013); const q = p.add(o), z = dz(q).toVar(), c = abs(coc(z)).toVar(); const near = step(z, d0); const k = smoothstep(r - .15, r + .1, mix(min(c, abs(c0).mul(1.6)), c, near)); const x = texture(this.hdr.texture, q).level(0).rgb.toVar(); const b = k.mul(max(x.r, max(x.g, x.b)).mul(.35).add(1)); s.addAssign(vec4(x.mul(b), b)); mx.assign(max(mx, k.mul(c).mul(near))); }
      return vec4(s.rgb.div(s.a), mx);
    })());
    // --- local exposure: how bright each neighbourhood is, kept inside the outline of things
    M.le0 = quadMat(Fn(() => { const p = uv(), s = float(0).toVar(); for (const [x, y] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) s.addAssign(log2(dot(texture(this.hdr.texture, p.add(vec2(x, y).mul(px))).level(0).rgb.mul(u.exposure).min(60), LUM).add(1e-3)).mul(.25)); return vec4(s, log2(depthOf(A(p))), 0, 1); })());
    const leBlur = (src: any, dir: [number, number]) => quadMat(Fn(() => { const p = uv().toVar(), c = texture(src, p).level(0).toVar(), s = float(0).toVar(), w = float(0).toVar(); for (let i = -6; i <= 6; i++) { const x = texture(src, p.add(vec2(dir[0], dir[1]).mul(i * 1.7).div(u.leSize))).level(0).toVar(); const dl = x.x.sub(c.x).div(2.6), k = exp(abs(x.y.sub(c.y)).mul(-2.2).sub(dl.mul(dl))).mul(Math.exp(-i * i / 20)).add(1e-5); s.addAssign(x.x.mul(k)); w.addAssign(k); } return vec4(s.div(w), c.y, 0, 1); })());
    M.leX = leBlur(this.le.texture, [1, 0]); M.leY = leBlur(this.leB.texture, [0, 1]);
    const around = (p: any) => { const q = p.mul(u.leSize).sub(.5).toVar(), b = floor(q).toVar(), f = q.sub(b).toVar(), z = log2(depthOf(A(p))).toVar(), s = float(0).toVar(), w = float(0).toVar(); for (let k = 0; k < 4; k++) { const ox = k & 1, oy = k >> 1; const t = texture(this.le.texture, b.add(vec2(ox + .5, oy + .5)).div(u.leSize)).level(0).toVar(); const ww = (ox ? f.x : f.x.oneMinus()).mul(oy ? f.y : f.y.oneMinus()).mul(exp(abs(t.y.sub(z)).mul(-5))).add(1e-4).toVar(); s.addAssign(t.x.mul(ww)); w.addAssign(ww); } return s.div(w); };
    // --- finish
    const gt = (x: any) => { const P = 1, a = 1.03, m = .20, l = .40, c = 1.06; const l0 = (P - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a * P / (P - S1); const w0 = float(1).sub(smoothstep(0, m, x)), w2 = step(m + l0, x), w1 = float(1).sub(w0).sub(w2); const TT = pow(x.div(m).max(1e-5), vec3(c)).mul(m), S = float(P).sub(exp(x.sub(S0).mul(-C2 / P)).mul(P - S1)), LL = x.sub(m).mul(a).add(m); return TT.mul(w0).add(LL.mul(w1)).add(S.mul(w2)); };
    // `loud`: everything a blow does to the lens. A quiet frame would only multiply all of it by nothing, so it has its own shorter shader, and draws the same picture
    M.final = (dofOn: boolean, loud: boolean) => quadMat(Fn(() => {
      const p = uv().toVar(), asp = PI2.x.div(PI2.y), side = float(1).toVar();
      if (loud) {
        const C = u.cut as any, W = u.wave as any; side.assign(dot(vec2(p.x.sub(.5).mul(asp), float(.5).sub(p.y)), C.xy).sub(C.z)); p.addAssign(vec2(C.y.div(asp), C.x).mul(sign(side)).mul(C.w));
        const wd = vec2(p.x.sub(W.x).mul(asp), p.y.sub(W.y)).toVar(), wr = length(wd).max(1e-4).toVar(), wk = wr.sub(W.z).div(.10).toVar(); p.addAssign(wd.div(wr).mul(vec2(float(1).div(asp), 1)).mul(wk.mul(exp(wk.mul(wk).negate()))).mul(W.w));
        p.addAssign(vec2(sin(p.y.mul(26).add(U.realTime.mul(1.6))), cos(p.x.mul(22).add(U.realTime.mul(1.3)))).mul(u.warp.mul(.004))); p.assign(float(1).sub(abs(float(1).sub(abs(p))))); // past its edge the picture is seen again in reverse, not smeared
      }
      const cv = p.sub(u.radC).toVar(); const S = (q: any) => { const s = texture(this.hdr.texture, q).level(0).rgb; if (!dofOn) return s; const b = texture(this.dof.texture, q).level(0); return mix(s, b.rgb, smoothstep(.06, .3, b.a).mul(u.dof)); };
      const c = vec3(0).toVar(); if (!loud) c.assign(S(p)); else {
        const ca = u.ca.mul(.009).mul(length(cv).add(.15)); c.assign(vec3(S(p.add(cv.mul(ca))).r, S(p).g, S(p.sub(cv.mul(ca))).b));
        const rb = vec3(0).toVar(), j = ign(screenCoordinate.xy); for (let i = 1; i <= 6; i++) rb.addAssign(texture(this.hdr.texture, p.sub(cv.mul(u.radial.mul(.16).mul(float(i).add(j).div(6.5))))).level(0).rgb); c.assign(mix(c, rb.div(6), saturate(u.radial.mul(2)).mul(smoothstep(.06, .45, length(cv.mul(vec2(asp, 1)))))));
      }
      c.mulAssign(u.exposure);
      // dark corners are opened, burning ones held back, and the small differences inside each are pushed apart
      const far = step(2500, depthOf(A(p))).mul(-.75).add(1); const l0 = log2(dot(c, LUM).add(1e-3)).toVar(), lb = around(p).toVar(), mid = Math.log2(.17), bs = lb.sub(mid).toVar(); const open = select(bs.lessThan(0), bs.mul(u.shadows).negate().min(1.7), bs.mul(u.highs).negate().max(-1.4)); c.mulAssign(exp2(open.add(clamp(l0.sub(lb), -1.6, 1.6).mul(u.detail).mul(far))));
      c.addAssign(texture(this.chain[0].texture, p).level(0).rgb.mul(u.bloom));
      // tone: filmic per channel, pulled back toward the true hue so strong colours stay strong
      const pk = max(c.r, max(c.g, c.b)).max(1e-4), t1 = gt(c), t2 = c.div(pk).mul(gt(vec3(pk)).x); const t = mix(t1, t2, .45).toVar();
      const l = dot(t, vec3(.2126, .7152, .0722)).toVar(); t.assign(mix(vec3(l), t, u.sat.mul(float(1).sub(u.desat))).max(0)); t.addAssign(u.lift.mul(float(1).sub(l)).mul(float(1).sub(l))); t.mulAssign(mix(vec3(1), u.gain, l)); t.mulAssign(u.tint);
      t.assign(mix(t, vec3(1.08, .9, .68).mul(pow(l, .92)).add(vec3(.03, .015, .0)), u.sepia));
      const s = pow(saturate(t), vec3(1 / 2.2)).toVar();
      // contrast turns about the middle of the picture: blacks go down to black, lights come up, what lies between stays put
      const ck = u.con.mul(u.punch), cp = u.mid, S1 = (x: any) => mix(cp.mul(pow(x.div(cp), ck)), float(1).sub(cp.oneMinus().mul(pow(max(x.oneMinus(), 0).div(cp.oneMinus()), ck))), step(cp, x)), sl = dot(s, vec3(.3, .59, .11)).max(.002).toVar(); s.assign(saturate(mix(s.mul(S1(sl).div(sl)), vec3(S1(s.x), S1(s.y), S1(s.z)), .45)));
      const q = uv().sub(.5); s.mulAssign(float(1).sub(u.vig.mul(smoothstep(.3, .95, length(q.mul(vec2(1.15, 1)))).mul(1.1)))); s.assign(mix(s, vec3(.55, .02, .04), u.hurt.mul(smoothstep(.3, .85, length(q))).mul(.65)));
      if (loud) { // drawn speed lines
      const pol = vec2(atan(cv.y, cv.x.mul(asp)).mul(9), length(cv)); const ln = smoothstep(.62, .8, nz(vec2(pol.x.mul(.11), floor(U.realTime.mul(24)).mul(.37))).g).mul(smoothstep(float(.62).sub(u.lines.mul(.32)), .8, length(cv.mul(vec2(1.15, 1))))).mul(u.lines); s.assign(mix(s, vec3(1), saturate(ln).mul(.85)));
      // impact frame: the picture becomes two inks for a few frames
      const k = dot(s, vec3(.35, .5, .15)).add(brush(uv().mul(vec2(asp, 1)).mul(1.7)).b.sub(.5).mul(.12)); const two = mix(u.impactB, u.impactA, smoothstep(.36, .42, k)); s.assign(mix(s, two, u.impact));
      
      const K = u.page as any, fib = nz(uv().mul(vec2(asp, 1)).mul(3.1)).g.sub(.5).mul(.05).add(nz(uv().mul(vec2(asp.mul(.6), 6))).r.sub(.5).mul(.05)).toVar(), man = smoothstep(.60, .70, A(p).z), hi = smoothstep(.50, .62, dot(s, vec3(.35, .5, .15))); const sheet = mix(mix(vec3(.955, .925, .865).add(fib), vec3(.02, .016, .03), man.mul(float(1).sub(hi.mul(.92)))), vec3(1), 0).toVar(); sheet.assign(mix(sheet, vec3(.97, .98, 1).sub(sheet).max(.0), K.y)); s.assign(mix(s, sheet, K.x));
      // the cut itself: a hard bright line, or on paper one stroke of a full brush, dry at the end
      const al = dot(vec2(uv().x.sub(.5).mul(asp), float(.5).sub(uv().y)), vec2((u.cut as any).y.negate(), (u.cut as any).x)).toVar(), wd2 = u.cutW.mul(nz(vec2(al.mul(.55), 3.1)).r.mul(1.1).add(.45)).mul(smoothstep(1.05, .25, abs(al).div(asp.max(1)))).toVar(), dry = mix(float(1), smoothstep(.30, .52, nz(vec2(al.mul(.22), side.div(wd2).mul(.16))).g.add(smoothstep(.5, -.3, al).mul(.35))), smoothstep(.006, .012, u.cutW));
      s.assign(mix(s, u.cutC, saturate(smoothstep(wd2, wd2.mul(.45), abs(side)).mul(dry).add(exp(abs(side).mul(-46)).mul(.45).mul(float(1).sub(K.x)))).mul(u.cutA))); }
      s.assign(mix(s, u.fadeCol, u.fade)); s.addAssign(hash12(screenCoordinate.xy.add(fract(U.realTime).mul(171))).sub(.5).div(255));
      return vec4(s, 1);
    })());
    /** for looking inside: 1 how surfaces turn, 2 occlusion, 3 depth, 4 local brightness */ M.peek = quadMat(Fn(() => { const a = texture(aux, uv()).level(0), D = u.debug; return vec4(select(D.greaterThan(3.5), vec3(exp2(around(uv()))), select(D.greaterThan(2.5), vec3(depthOf(a).div(30)), select(D.greaterThan(1.5), vec3(texture(this.half.texture, uv()).a), a.xyz.mul(.5).add(.5)))), 1); })());
    M.last = [M.final(false, false), M.final(true, false), M.final(false, true), M.final(true, true)];
    // --- to the screen: enlarge along the edges, sharpen, and a breath of grain
    M.smooth = quadMat(smooth(this.ldr.texture, px)); M.easu = quadMat(easu(this.aa.texture, U.res)); const show = (src: any) => quadMat(Fn(() => { const s = rcas(src, u.out, u.sharp.mul(float(1).sub(u.impact)).mul(float(1).sub(u.fade))).rgb; return vec4(s.add(hash12(screenCoordinate.xy.add(fract(U.realTime).mul(171))).sub(.5).mul(u.grain.mul(float(1).sub(u.fade)))), 1); })()); M.showA = show(this.aa.texture); M.showB = show(this.up.texture);
  }
  /** The canvas takes the sharpness of the screen; the world is drawn as large as the machine allows. */
  resize(w: number, h: number, dpr: number) {
    const os = Math.min(dpr, Math.sqrt(this.q.out / (w * h))), OW = Math.max(8, Math.round(w * os)), OH = Math.max(8, Math.round(h * os)); const s = Math.min(os, Math.sqrt(this.q.px / (w * h)) * this.scale); let W = Math.max(8, Math.round(w * s)), H = Math.max(8, Math.round(h * s)); if (W > OW * .93) { W = OW; H = OH; } if (W === this.W && H === this.H && OW === this.OW && OH === this.OH) return;
    if (OW !== this.OW || OH !== this.OH) { this.OW = OW; this.OH = OH; this.r.setPixelRatio(1); this.r.setSize(OW, OH, false); (this.u.out as any).value.set(OW, OH); } this.W = W; this.H = H; if (W !== OW) this.up.setSize(OW, OH);
    this.main.setSize(W, H); this.hdr.setSize(W, H); this.ldr.setSize(W, H); this.aa.setSize(W, H); const hw = Math.ceil(W * this.q.half), hh = Math.ceil(H * this.q.half); this.half.setSize(hw, hh); this.halfB.setSize(hw, hh); this.dof.setSize(W >> 1, H >> 1); const lw = Math.max(8, W >> 3), lh = Math.max(8, H >> 3); this.le.setSize(lw, lh); this.leB.setSize(lw, lh); (this.u.leSize as any).value.set(lw, lh);
    let a = W, b = H; this.chain.forEach((c, i) => { this.mats.down[i].t.value.set(1 / a, 1 / b); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); c.setSize(a, b); if (i) this.mats.up[i - 1].t.value.set(1 / a, 1 / b); });
    (U.res as any).value.set(W, H); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  syncCamera(c: THREE.PerspectiveCamera = this.cam) {
    c.updateMatrixWorld(); (U.camPos as any).value.setFromMatrixPosition(c.matrixWorld); c.getWorldDirection((U.camFwd as any).value); (U.view as any).value.copy(c.matrixWorldInverse); (U.viewInv as any).value.copy(c.matrixWorld); const t = Math.tan(c.fov * Math.PI / 360) / c.zoom; (U.projInfo as any).value.set(t * c.aspect, t, 0, 0);
  }
  /** How finely the scenery is drawn, asked before each picture of the world. */ detail: Detail = null;
  draw(m: any, t: THREE.RenderTarget | null) { this.r.setRenderTarget(t); this.quad.material = m; this.quad.render(this.r); }
  /** Each sample of a pixel is squeezed as the screen would show it before they are averaged, and opened again after: a lamp's edge then has steps in between instead of stairs. */
  private squash = vec4(output.rgb.div(max(output.r, max(output.g, output.b)).mul(this.u.exposure).max(0).min(64).add(1)), output.a);
  mrtNode = mrt({ output: this.squash, aux: gbuf(normalView, 0, positionView.z.negate()) });
  render(focus: THREE.Vector3) {
    const r = this.r, M = this.mats, u = this.u as any; this.syncCamera(); r.autoClear = true; for (const f of this.preFrame) f();
    this.shadow.render(r, this.scene, focus, (U.camPos as any).value, this.detail); if (this.mirror) this.mirror.render(this); this.detail?.((U.camPos as any).value, 2 / (this.cam.projectionMatrix.elements[5] * this.H) * MISS);
    r.setClearColor(0x000000, 1); r.setMRT(this.mrtNode); r.setRenderTarget(this.main); r.render(this.scene, this.cam); r.setMRT(null);
    this.draw(M.half[this.air], this.half); this.draw(M.blurX, this.halfB); this.draw(M.blurY, this.half); this.draw(M.resolve, this.hdr);
    r.autoClear = false; if (this.fx.children.length) { r.setRenderTarget(this.hdr); r.render(this.fx, this.cam); } r.autoClear = true;
    for (let i = 0; i < this.chain.length; i++) this.draw(M.down[i], this.chain[i]); r.autoClear = false; for (let i = this.chain.length - 1; i > 0; i--) this.draw(M.up[i - 1], this.chain[i - 1]); r.autoClear = true;
    this.draw(M.le0, this.le); this.draw(M.leX, this.leB); this.draw(M.leY, this.le); this.dofOn = u.dof.value > .01; if (this.dofOn) this.draw(M.dof, this.dof); const loud = u.ca.value > 0 || u.radial.value > 0 || u.lines.value > 0 || u.impact.value > 0 || u.warp.value > 0 || u.cutA.value > 0 || u.cut.value.w !== 0 || u.wave.value.w !== 0 || u.page.value.x > 0; if (this.fresh) { this.fresh = false; for (const m of M.last) this.draw(m, this.ldr); this.draw(M.dof, this.dof); } this.draw(u.debug.value > 0 ? M.peek : M.last[(this.dofOn ? 1 : 0) + (loud ? 2 : 0)], this.ldr);
    this.draw(M.smooth, this.aa); if (this.W !== this.OW) { this.draw(M.easu, this.up); this.draw(M.showB, null); } else this.draw(M.showA, null);
  }
  /** Set: all versions of the last shader are made ready with the next picture (`Game.ready`). A blow must not wait for its shader. */ fresh = false;
}
