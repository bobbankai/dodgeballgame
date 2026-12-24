// The frame. A phone's chip is held up by memory long before it runs out of sums, so as little as possible is written down and read again:
// shadows -> mirror -> the world (four samples a pixel that never leave the chip; kept are its colour with how near it is, and how it faces with what it is) -> a half-size
// copy of its shape, for the dark of nooks and the light caught by the air -> the finished picture (occlusion, worn edges, ink, hair shadow, rim light) with the effects laid
// over it in the same go -> a half-size copy of that, from which glow, focus and local brightness are read -> finish (tone, grade, impact frames) -> enlarged along
// its edges and sharpened, straight onto the screen.
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, uniform, common, texture, textureLoad, ivec2, uv, sign, mix, smoothstep, saturate, max, min, abs, dot, normalize, length, pow, exp, exp2, step, screenCoordinate, cos, sin, sqrt, Loop, int, floor, fract, select, mrt, atan, clamp, log2, normalView, positionGeometry } from './tsl';
import { U, lights } from './env'; import { SunShadow, INK_LAYER, type Detail } from './shadow'; import { sane, ign, nz, hash12, brush } from './noise'; import { ID, gbuf, facing, depthOf, kept, opened, exposure, focus, focusR, dof, coc, SPOT } from './gbuf'; import { enlarge, rcas, smooth } from './upscale'; import { BRIEF, branching, MISS, oneGo, veiling, type Go } from './lean';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
type Q = { px: number; out: number; msaa: number; near: number; far: number; taps: number; ao: number; steps: number; bloom: number; grass: number; lights: number; half: number; mirror: number; tex: number; fx: number };
/** px: pixels drawn. out: pixels shown, reached by sharp upscaling. tex: size of the painted surfaces. */
export const QUALITY: Record<Quality, Q> = {
  low: { px: .8e6, out: 2.2e6, msaa: 4, near: 1024, far: 1024, taps: 4, ao: 5, steps: 0, bloom: 5, grass: .45, lights: 4, half: .4, mirror: .34, tex: 512, fx: .6 },
  medium: { px: 1.25e6, out: 3.1e6, msaa: 4, near: 1536, far: 1024, taps: 9, ao: 7, steps: 8, bloom: 5, grass: .7, lights: 6, half: .42, mirror: .42, tex: 512, fx: .8 },
  high: { px: 2.3e6, out: 3.8e6, msaa: 4, near: 2048, far: 2048, taps: 9, ao: 11, steps: 14, bloom: 6, grass: 1, lights: 8, half: .5, mirror: .5, tex: 1024, fx: 1 },
  ultra: { px: 3.8e6, out: 6e6, msaa: 4, near: 2048, far: 2048, taps: 9, ao: 14, steps: 16, bloom: 6, grass: 1.4, lights: 8, half: .5, mirror: .5, tex: 1024, fx: 1 }, // the soft edge of a shadow is as wide with nine looks at a map of 2048 as it was with sixteen at 3072
};
const HF = THREE.HalfFloatType, LUM = vec3(.24, .64, .12), NEAR = THREE.NearestFilter;
const rt = (o: any = {}) => { const t = new THREE.RenderTarget(4, 4, { type: HF, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, ...o }); t.texture.name = 'output'; return t; };
export const quadMat = (n: any, blend?: any) => { const m: any = new THREE.NodeMaterial(); m.vertexNode = vec4(positionGeometry.xy, 0, 1); /* no matrices, so nothing to send for it */ m.fragmentNode = n; m.depthTest = m.depthWrite = false; if (blend) { m.blending = blend; m.transparent = true; } return m; };
export class Pipeline {
  main: THREE.RenderTarget; /** its shape at half the size: facing, kind, nearness */ geo = rt({ magFilter: NEAR, minFilter: NEAR }); /** how open to the sky, and how much sunlit air lies before it */ nook = rt({ format: THREE.RGFormat }); nookB = rt({ format: THREE.RGFormat }); /** the finished picture; its fourth number: how near */ hdr = rt(); /** the same at half the size */ soft = rt(); dof = rt(); le = rt({ format: THREE.RGFormat }); leB = rt({ format: THREE.RGFormat }); ldr = rt({ type: THREE.UnsignedByteType }); aa = rt({ type: THREE.UnsignedByteType }); chain: THREE.RenderTarget[] = [];
  shadow: SunShadow; q: Q; fx = new THREE.Scene(); scale = 1; W = 0; H = 0; OW = 0; OH = 0;
  /** Given up when a machine cannot keep pace: 1 without shafts of light in the air, 2 with coarser occlusion too. */
  air = 0;
  u = {
    exposure, bloom: common(.5), bloomTh: common(1.2), sat: common(1.06), con: common(1.04), punch: common(1.45), mid: common(.36), lift: common(new THREE.Color(0x0a0e20)), gain: common(new THREE.Color(0xffffff)), tint: common(new THREE.Color(0xffffff)), vig: common(.12), grain: common(.012), sharp: common(.75),
    shadows: common(.34), highs: common(.26), detail: common(.32),
    ca: common(0), radial: common(0), radC: common(new THREE.Vector2(.5, .5)), impact: common(0), impactA: common(new THREE.Color(0xffffff)), impactB: common(new THREE.Color(0x05030a)), lines: common(0), fade: common(0), fadeCol: common(new THREE.Color(0)), desat: common(0), sepia: common(0),
    focus, focusR, dof, ao: common(1), ink: common(.6), edge: common(1), hurt: common(0), debug: common(0), warp: common(0), /** the picture itself cut in two: the normal of the line, how far it lies from the middle, how far the halves have slipped (heights of the screen) */ cut: common(new THREE.Vector4(0, 1, 0, 0)), /** how bright that wound is */ cutA: common(0), /** a push running outwards through the air: middle and radius on the screen, strength */ wave: common(new THREE.Vector4(.5, .5, 0, 0)), /** the page: figures as ink, everything else as bare paper; y turns it over into white on black */ page: common(new THREE.Vector2(0, 0)), cutW: common(.004), cutC: common(new THREE.Color(1, 1, 1)), /** the finishing of a filmed picture: towards where light spills into it (x, y, up), how much of it, how much shade is laid over the side turned away */ film: common(new THREE.Vector4(1, .4, 0, 0)), veil: common(new THREE.Color(1, .8, .6)), shade: common(new THREE.Color(.5, .5, .8)), /** how much of the whole picture, not only what burns in it, goes into the glow: a mist before the lens */ mist: common(0), out: common(new THREE.Vector2(1, 1)), leSize: common(new THREE.Vector2(1, 1)),
  };
  private quad = new (THREE.QuadMesh as any)(); private mats: any = {}; private dofOn = false; mirror: { render(p: Pipeline): void } | null = null; preFrame: (() => void)[] = [];
  /** Passes that can go to the chip together. */ go: Go; private gpu: boolean; private gl: any = null;
  constructor(public r: THREE.WebGPURenderer, public scene: THREE.Scene, public cam: THREE.PerspectiveCamera, public quality: Quality) {
    this.gpu = !!(r.backend as any).isWebGPUBackend; this.gl = this.gpu ? null : (r.backend as any).gl; branching(r); veiling(r, o => o.context.textures?.[0] === this.hdr.texture && o.object !== this.over && !o.material.deep); this.go = oneGo(r); cam.layers.enable(INK_LAYER); this.q = QUALITY[quality]; lights.max = this.q.lights; this.shadow = new SunShadow(this.q);
    this.main = new THREE.RenderTarget(4, 4, { count: 2, type: HF, samples: this.q.msaa, ...BRIEF, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter } as any); const [A, C] = this.main.textures; A.name = 'aux'; A.type = THREE.UnsignedByteType; /* first, since there the chip looks how much of a pixel a leaf covers */ C.name = 'output'; for (const t of [A, C]) t.minFilter = t.magFilter = NEAR;
    scene.matrixWorldAutoUpdate = false; /* `settle` does it, once a frame */ const slim = !this.gpu || r.hasFeature('rg11b10ufloat-renderable') ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : {}; for (let i = 1; i < this.q.bloom; i++) this.chain.push(rt(slim)); this.build();
    const o = this.over = new (THREE.QuadMesh as any)(this.mats.resolve) as THREE.Mesh; o.renderOrder = -1e9; o.frustumCulled = false; o.matrixAutoUpdate = false; this.fx.add(o); if (this.gl) (o as any).onAfterRender = () => this.gl.colorMask(true, true, true, false);
  }
  /** The finished picture as the first thing in the scene of effects. */ private over!: THREE.Mesh;
  /** What effects ask to know how far behind them the world begins (`depthOf`). */ get aux() { return this.main.textures[1]; }
  viewPos(u: any, d: any) { return vec3(u.x.mul(2).sub(1).mul((U.projInfo as any).x), u.y.oneMinus().mul(2).sub(1).mul((U.projInfo as any).y), -1).mul(d); }
  private build() {
    const Q = this.q, aux = this.main.textures[0], col = this.main.textures[1], u = this.u, M = this.mats, sh = this.shadow, PI2 = U.projInfo as any;
    const A = (p: any) => texture(aux, p).level(0), C = (p: any) => texture(col, p).level(0), G = (p: any) => texture(this.geo.texture, p).level(0), px = vec2(1).div(U.res);
    const nrm = (xy: any) => vec3(xy, sqrt(max(float(1).sub(dot(xy, xy)), .0001)));
    M.geo = quadMat(Fn(() => { const p = uv().toVar(), a = A(p).toVar(); return vec4(facing(a), a.z, C(p).w); })());
    // --- half: how much of the sky a point sees; and how much of the air before it the sun reaches
    const nook = (nAO: number, steps: number) => quadMat(Fn(() => {
      const p = uv().toVar(), a = G(p).toVar(), d = depthOf(a).toVar(), P = this.viewPos(p, d).toVar(), n = nrm(a.xy).toVar(); const r0 = ign(screenCoordinate.xy).toVar();
      const occ = float(0).toVar();
      if (nAO) { // two reaches at once: the crease under a sill, and the dark under the eaves
        const R = 1.1, rs = float(R).div(d).div(PI2.y).mul(.5).clamp(.006, .2);
        for (let i = 0; i < nAO; i++) {
          const k = (i + .5) / nAO, an = r0.mul(6.2832).add(i * 2.39996), o = vec2(cos(an).mul(PI2.y).div(PI2.x), sin(an)).mul(rs.mul(Math.pow(k, .8) * .95 + .05)); const uv2 = p.add(o); const v = this.viewPos(uv2, depthOf(G(uv2))).sub(P); const vv = dot(v, v);
          occ.addAssign(max(0, dot(v, n).sub(d.mul(.003).add(.01))).div(vv.add(.02)).mul(smoothstep(R * R, 0, vv)).mul(R));
        }
        occ.assign(saturate(occ.mul(1.55 / nAO)).mul(smoothstep(80, 34, d)).mul(u.ao).mul(step(.1, abs(a.z.sub(ID.foliage))).mul(.42).add(.58))); // grass and leaves shade each other everywhere: in full they would go murky close by
      }
      const vis = float(0).toVar(); if (steps) {
        const s = steps, wd = (U.viewInv as any).mul(vec4(this.viewPos(p, 1), 0)).xyz.toVar(), rd = normalize(wd).toVar(), L = min(length(wd).mul(d), 46).toVar(), dt = L.div(s);
        Loop({ start: int(0), end: int(s), type: 'int', condition: '<' }, ({ i }: any) => { const t = float(i).add(r0).mul(dt); const q = (U.camPos as any).add(rd.mul(t)).toVar(); const den = q.y.sub(U.fogBase).mul(U.fogFall).negate().clamp(-5, 2).exp(); vis.addAssign(sh.tap(q).mul(den)); }); vis.mulAssign(dt);
      }
      return vec4(float(1).sub(occ), vis, 0, 1);
    })()); M.nook = [nook(Q.ao, Q.steps), nook(Q.ao, 0), nook(Math.max(4, Q.ao >> 1), 0)];
    const blur = (src: any, dir: [number, number]) => quadMat(Fn(() => {
      const p = uv().toVar(), z = depthOf(G(p)).toVar(), o = vec2(dir[0], dir[1]).mul(px).mul(1 / this.q.half), s = vec2(0).toVar(), w = float(0).toVar();
      for (let i = -3; i <= 3; i++) { const q = p.add(o.mul(i)); const k = exp(abs(depthOf(G(q)).sub(z)).mul(-22).div(z.mul(.2).add(1))).mul(Math.exp(-i * i / 7)).add(1e-4); s.addAssign(texture(src, q).level(0).xy.mul(k)); w.addAssign(k); }
      return vec4(s.div(w), 0, 1);
    })());
    M.blurX = blur(this.nook.texture, [1, 0]); M.blurY = blur(this.nookB.texture, [0, 1]);
    // --- resolve
    M.resolve = quadMat(Fn(() => {
      const p = uv().toVar(), c = C(p).toVar(), a = A(p).toVar(), d = depthOf(c).toVar(), h = texture(this.nook.texture, p).level(0).toVar(), n = nrm(facing(a)).toVar(), id = a.z.toVar();
      const isC = smoothstep(.55, .7, id).toVar(), rgb = opened(c).toVar(), clear = max(d.sub(U.fogStart), 0).mul(U.fogDen).negate().exp().toVar(), sky = step(2000, d);
      const occ = mix(float(1), h.x, mix(float(1), float(.5), isC).mul(clear)); rgb.mulAssign(mix(mix(U.shadeTint, vec3(.5), .3).mul(.34), vec3(1), occ.mul(occ.mul(.3).add(.7))));
      const w = px.mul(clamp(float(1.5).sub(d.mul(.012)), .8, 1.5)); const by = (x: any, y: any) => { const q = p.add(vec2(x, y)).toVar(), g = A(q).toVar(); return vec4(facing(g), g.z, C(q).w).toVar(); }, L = by(w.x.negate(), 0), R = by(w.x, 0), T = by(0, w.y.negate()), B = by(0, w.y);
      const lap = abs(L.w.add(R.w).sub(c.w.mul(2))).add(abs(T.w.add(B.w).sub(c.w.mul(2)))).mul(d).toVar();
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
      const face = smoothstep(.05, .02, abs(id.sub(ID.face))).toVar(); If(face.greaterThan(0), () => { const film = smoothstep(.08, .5, (U.key as any).w).toVar(), lv = normalize(mix(sv, (U.view as any).mul(vec4((U.key as any).xyz, 0)).xyz, film)).toVar(), hq = p.add(vec2(lv.x, lv.y.abs().add(.25).negate()).mul(float(.022).div(d).div(PI2.y).mul(.5)).mul(asp)).toVar();
        rgb.mulAssign(mix(vec3(1), vec3(.80, .60, .62), face.mul(smoothstep(.9, .97, A(hq).z)).mul(smoothstep(.004, .012, d.sub(depthOf(C(hq))))).mul(smoothstep(-.35, .15, lv.z)))); });
      // rim: where a figure ends against something further off, light catches the edge
      If(isC.greaterThan(0), () => { const rw = clamp(float(.0135).div(d).div(PI2.y).mul(.5), .0011, .009); const rd2 = normalize(n.xy.add(sv.xy.mul(.35)).add(1e-4)), ro = vec2(rd2.x, rd2.y.negate()).mul(asp).mul(rw).toVar(), beyond = (k: number) => smoothstep(.12, .3, depthOf(C(p.add(ro.mul(k)))).sub(d)); const rim = beyond(.72).add(beyond(.84)).add(beyond(.96)).add(beyond(1.08)).mul(.25) /* four looks, so that its inner side runs out softly instead of in stairs */.mul(isC).mul(smoothstep(.25, .75, length(n.xy))).mul(smoothstep(-.35, .7, dot(normalize(n.xy.add(1e-4)), normalize(sv.xy.add(1e-4))))).mul(sv.z.negate().mul(.5).add(.5).mul(.7).add(.3));
        const lum = dot(rgb, LUM); rgb.addAssign(U.rimCol.mul(U.rimPow).mul(rim).mul(clear).mul(rgb.div(lum.add(.05)).mul(.45).add(.24)).mul(mix(float(1), float(.5), face))); });
      // the air: beams where the sun gets through, and lamps that glow in the damp, their light gathered along the ray in closed form
      const wd = (U.viewInv as any).mul(vec4(this.viewPos(p, 1), 0)).xyz.toVar(), dist = min(length(wd).mul(d), 60).toVar(), rd = normalize(wd).toVar(); if (Q.steps) rgb.addAssign(U.fogSun.mul(h.y).mul(pow(saturate(dot(rd, U.sunDir).mul(.5).add(.5)), 6).mul(1.4).add(.05)).mul((U.rays as any).mul(U.fogDen).mul(.4).mul(U.sunPow)));
      Loop({ start: int(0), end: int(U.lightN), type: 'int', condition: '<' }, ({ i }: any) => {
        const lp = (U.lightPos as any).element(i), q = lp.xyz.sub(U.camPos).toVar(), b = dot(q, rd).toVar(), h2 = max(dot(q, q).sub(b.mul(b)), .0025).toVar();
        If(h2.lessThan(lp.w.mul(lp.w)), () => { const h = sqrt(h2).toVar(), I = atan(dist.sub(b).div(h)).sub(atan(b.negate().div(h))).div(h); rgb.addAssign((U.lightCol as any).element(i).rgb.mul(max(I, 0)).mul(.0075).mul(pow(saturate(float(1).sub(h.div(lp.w))), 1.5)).mul(U.fogDen.mul(18).add(.2).min(1)).mul(dot(q, q).mul(.6).min(1))); }); // a ray that passes a lamp out of its reach takes nothing from it, and an eye that is where a lamp hangs is not blinded by the air around it
      });
      return vec4(sane(rgb), c.w);
    })());
    // --- half the size, with the nearest of four for its distance. A single burning dot is held back, or it would flicker as a blot
    M.soft = quadMat(Fn(() => { const at = ivec2(uv().mul(U.res).sub(.49)).toVar(), hi = ivec2(U.res).sub(1), s = vec4(0).toVar(), near = float(0).toVar(); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const c = textureLoad(this.hdr.texture, clamp(at.add(ivec2(x, y)), ivec2(0, 0), hi)).toVar(), w = float(1).div(max(c.r, max(c.g, c.b)).mul(u.exposure).mul(.12).add(1)); s.addAssign(vec4(c.rgb.mul(w), w)); near.assign(max(near, c.a)); } return vec4(s.rgb.div(s.a), near); })());
    // --- bloom: only what is brighter than the picture can show
    const bright = (c0: any) => { const c = c0.mul(u.exposure).toVar(), l = max(c.r, max(c.g, c.b)).toVar(); c.assign(select(l.lessThan(5000), c, vec3(0))); c.mulAssign(max(smoothstep(u.bloomTh.mul(.7), u.bloomTh.mul(1.7), l), u.mist)); return c.min(24); };
    const down = (src: any, first: boolean) => { const t = uniform(new THREE.Vector2()); const m = quadMat(Fn(() => {
      const p = uv(), s = vec4(0).toVar(); const o: [number, number, number][] = [[0, 0, .125], [-2, -2, .03125], [2, -2, .03125], [-2, 2, .03125], [2, 2, .03125], [0, -2, .0625], [0, 2, .0625], [-2, 0, .0625], [2, 0, .0625], [-1, -1, .125], [1, -1, .125], [-1, 1, .125], [1, 1, .125]]; const wS = float(0).toVar();
      for (const [x, y, w] of o) { const c = texture(src, p.add(vec2(x, y).mul(t))).level(0).rgb.toVar(); if (first) { const b = bright(c).toVar(), ww = float(w).div(max(b.r, max(b.g, b.b)).mul(.12).add(1)); s.addAssign(vec4(b.mul(ww), 0)); wS.addAssign(ww); } else { s.addAssign(vec4(c.mul(w), 0)); wS.addAssign(w); } }
      return vec4(s.rgb.div(wS), 1);
    })()); m.t = t; return m; };
    const upm = (src: any) => { const t = uniform(new THREE.Vector2()); const m = quadMat(Fn(() => { const p = uv(), s = vec3(0).toVar(); for (const [x, y, w] of [[-1, -1, 1], [0, -1, 2], [1, -1, 1], [-1, 0, 2], [0, 0, 4], [1, 0, 2], [-1, 1, 1], [0, 1, 2], [1, 1, 1]]) s.addAssign(texture(src, p.add(vec2(x, y).mul(t).mul(1.15))).level(0).rgb.mul(w / 16)); return vec4(s.mul(.74), 1); })(), THREE.CustomBlending); m.blendSrc = m.blendDst = THREE.OneFactor; /* added as it is: the slim pictures have no fourth number to weigh it by */ m.t = t; return m; };
    M.down = this.chain.map((_, i) => down(i ? this.chain[i - 1].texture : this.soft.texture, i === 0)); M.up = this.chain.slice(1).map(c => upm(c.texture));
    // --- focus: what lies behind the sharp place and what lies before it, gathered apart. The far part goes on beneath the figures that stand before it, so that they can be laid over it along
    // their own fine outline (`M.final`); the fourth number says how much of this spot something near and blurred covers
    const S2 = (q: any) => texture(this.soft.texture, q).level(0);
    M.dof = quadMat(Fn(() => {
      const at = uv().mul(U.res).mul(.5).toVar(), hi = ivec2(U.res.mul(.5)).sub(1), L = (q: any) => textureLoad(this.soft.texture, clamp(ivec2(q), ivec2(0, 0), hi)); /* whole dots only: between two, a figure's colour would be taken for something far behind it */
      const x0 = L(at).toVar(), d0 = depthOf(x0).min(900).toVar(), c0 = coc(d0).toVar(), lim = select(c0.greaterThan(0), c0.mul(1.6), float(1)).toVar(), F = vec4(x0.rgb, 1).mul(step(.001, c0).add(.002)).toVar(), N = vec4(0).toVar(), an = ign(screenCoordinate.xy).mul(6.2832), R = U.res.y.mul(.5 * SPOT);
      const tap = (x: any, r: number) => { const z = depthOf(x).min(900).toVar(), c = coc(z).toVar(), hot = max(x.r, max(x.g, x.b)).mul(.35).add(1).toVar(), n = max(c.negate(), 0).toVar(); const f = smoothstep(r - .15, r + .1, select(z.greaterThan(d0), min(c, lim), c)).mul(step(.001, c)).mul(hot); F.addAssign(vec4(x.rgb.mul(f), f)); const k = smoothstep(r - .15, r + .1, n).mul(smoothstep(.06, .3, n)).div(max(n.mul(n), .04).mul(27)).toVar(); N.addAssign(vec4(x.rgb.mul(k), k)); };
      tap(x0, 0); for (let i = 0; i < 26; i++) { const r = Math.sqrt((i + .5) / 26), th = an.mul(.25).add(i * 2.39996); tap(L(at.add(vec2(cos(th), sin(th)).mul(R.mul(r)))).toVar(), r); }
      const near = saturate(N.a).toVar(); return vec4(mix(F.rgb.div(F.a), N.rgb.div(max(N.a, 1e-4)), near), near);
    })());
    // --- local exposure: how bright each neighbourhood is, kept inside the outline of things
    M.le0 = quadMat(Fn(() => { const p = uv(), s = float(0).toVar(); for (const [x, y] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) s.addAssign(log2(dot(S2(p.add(vec2(x, y).mul(px))).rgb.mul(u.exposure).min(60), LUM).add(1e-3)).mul(.25)); return vec4(s, log2(depthOf(S2(p))), 0, 1); })());
    const melts = (y: any) => smoothstep(.06, .3, abs(coc(exp2(y).min(900)))).mul(u.dof); /* what is out of focus has no outline to stop at: kept there, this coarse picture would show its steps as stitches in the soft sky */
    const leBlur = (src: any, dir: [number, number]) => quadMat(Fn(() => { const p = uv().toVar(), c = texture(src, p).level(0).toVar(), s = float(0).toVar(), w = float(0).toVar(), mc = melts(c.y).toVar(); for (let i = -6; i <= 6; i++) { const x = texture(src, p.add(vec2(dir[0], dir[1]).mul(i * 1.7).div(u.leSize))).level(0).toVar(); const dl = x.x.sub(c.x).div(2.6), k = exp(abs(x.y.sub(c.y)).mul(-2.2).sub(dl.mul(dl)).mul(float(1).sub(min(mc, melts(x.y))))).mul(Math.exp(-i * i / 20)).add(1e-5); s.addAssign(x.x.mul(k)); w.addAssign(k); } return vec4(s.div(w), c.y, 0, 1); })());
    M.leX = leBlur(this.le.texture, [1, 0]); M.leY = leBlur(this.leB.texture, [0, 1]);
    const around = (p: any, d: any, soft?: any) => { const q = p.mul(u.leSize).sub(.5).toVar(), b = floor(q).toVar(), f = q.sub(b).toVar(), z = log2(d).toVar(), s = float(0).toVar(), w = float(0).toVar(), pl = float(0).toVar(); for (let k = 0; k < 4; k++) { const ox = k & 1, oy = k >> 1; const t = texture(this.le.texture, b.add(vec2(ox + .5, oy + .5)).div(u.leSize)).level(0).toVar(); const bw = (ox ? f.x : f.x.oneMinus()).mul(oy ? f.y : f.y.oneMinus()).toVar(), ww = bw.mul(exp(abs(t.y.sub(z)).mul(-5))).add(1e-4).toVar(); s.addAssign(t.x.mul(ww)); w.addAssign(ww); if (soft) pl.addAssign(t.x.mul(bw)); } return soft ? mix(s.div(w), pl, soft) : s.div(w); /* `soft`: what is out of focus has no outline to stop at */ };
    // --- finish
    const gt = (x: any) => { const P = 1, a = 1.03, m = .20, l = .40, c = 1.06; const l0 = (P - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a * P / (P - S1); const w0 = float(1).sub(smoothstep(0, m, x)), w2 = step(m + l0, x), w1 = float(1).sub(w0).sub(w2); const TT = pow(x.div(m).max(1e-5), vec3(c)).mul(m), S = float(P).sub(exp(x.sub(S0).mul(-C2 / P)).mul(P - S1)), LL = x.sub(m).mul(a).add(m); return TT.mul(w0).add(LL.mul(w1)).add(S.mul(w2)); };
    // `loud`: everything a blow does to the lens. A quiet frame would only multiply all of it by nothing, so it has its own shorter shader, and draws the same picture
    M.final = (dofOn: boolean, loud: boolean, film = true) => quadMat(Fn(() => {
      const p = uv().toVar(), asp = PI2.x.div(PI2.y), side = float(1).toVar();
      if (loud) {
        const C = u.cut as any, W = u.wave as any; side.assign(dot(vec2(p.x.sub(.5).mul(asp), float(.5).sub(p.y)), C.xy).sub(C.z)); p.addAssign(vec2(C.y.div(asp), C.x).mul(sign(side)).mul(C.w));
        const wd = vec2(p.x.sub(W.x).mul(asp), p.y.sub(W.y)).toVar(), wr = length(wd).max(1e-4).toVar(), wk = wr.sub(W.z).div(.10).toVar(); p.addAssign(wd.div(wr).mul(vec2(float(1).div(asp), 1)).mul(wk.mul(exp(wk.mul(wk).negate()))).mul(W.w));
        p.addAssign(vec2(sin(p.y.mul(26).add(U.realTime.mul(1.6))), cos(p.x.mul(22).add(U.realTime.mul(1.3)))).mul(u.warp.mul(.004))); p.assign(float(1).sub(abs(float(1).sub(abs(p))))); // past its edge the picture is seen again in reverse, not smeared
      }
      const cv = p.sub(u.radC).toVar(); // how blurred this dot is: told at full size, and where an outline runs through it, by how much of it lies behind (the half-size picture alone would cut figures out with stairs two dots wide)
      const blurred = (q: any, a: any) => { let hi = a, lo = a; for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const n = texture(this.hdr.texture, q.add(vec2(x, y).mul(px))).level(0).a.toVar(); hi = max(hi, n); lo = min(lo, n); } hi = hi.toVar(); lo = lo.toVar(); const m = (v: any) => smoothstep(.06, .3, coc(float(1).div(max(v, 1e-5)).min(900))); return mix(m(lo), m(hi), saturate(a.sub(lo).div(hi.sub(lo).max(1e-6)))); };
      const mask = float(0).toVar(), S = (q: any, first = false) => { const s = texture(this.hdr.texture, q).level(0); if (!dofOn) return s.rgb; const b = (x: any) => texture(this.dof.texture, x).level(0), y = b(q.add(px)).add(b(q.sub(px))).mul(.5).toVar() /* between its dots, twice: its grain is gone */, k = max(blurred(q, s.a.toVar()), smoothstep(.0, .9, y.a)).mul(u.dof).toVar(); if (first) mask.assign(k); return mix(s.rgb, y.rgb, k); };
      const c = vec3(0).toVar(), here = texture(this.hdr.texture, p).level(0).toVar(), dHere = depthOf(here).toVar(); if (!loud) c.assign(dofOn ? S(p, true) : here.rgb); else {
        const ca = u.ca.mul(.009).mul(length(cv).add(.15)); c.assign(vec3(S(p.add(cv.mul(ca))).r, S(p, true).g, S(p.sub(cv.mul(ca))).b));
        const rb = vec3(0).toVar(), j = ign(screenCoordinate.xy); for (let i = 1; i <= 6; i++) rb.addAssign(texture(this.hdr.texture, p.sub(cv.mul(u.radial.mul(.16).mul(float(i).add(j).div(6.5))))).level(0).rgb); c.assign(mix(c, rb.div(6), saturate(u.radial.mul(2)).mul(smoothstep(.06, .45, length(cv.mul(vec2(asp, 1)))))));
      }
      c.mulAssign(u.exposure);
      // dark corners are opened, burning ones held back, and the small differences inside each are pushed apart
      const soft = dofOn ? mask : null, far0 = step(2500, dHere).mul(-.75).add(1), far = soft ? mix(far0, .6, soft) : far0; const l0 = log2(dot(c, LUM).add(1e-3)).toVar(), lb = around(p, dHere, soft).toVar(), mid = Math.log2(.17), bs = lb.sub(mid).toVar(); const open = select(bs.lessThan(0), bs.mul(u.shadows).negate().min(1.7), bs.mul(u.highs).negate().max(-1.4)); c.mulAssign(exp2(open.add(clamp(l0.sub(lb), -1.6, 1.6).mul(u.detail).mul(far))));
      { const g = texture(this.chain[0].texture, p).level(0).rgb.mul(.74).toVar(); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.addAssign(bright(S2(p.add(vec2(x, y).mul(1.7).mul(px))).rgb).mul(.25)); c.mulAssign(float(1).sub(u.mist.mul(u.bloom))); c.addAssign(g.mul(u.bloom)); } // the finest ring of the glow is read from the half-size copy itself
      // tone: filmic per channel, pulled back toward the true hue so strong colours stay strong
      const pk = max(c.r, max(c.g, c.b)).max(1e-4), t1 = gt(c), t2 = c.div(pk).mul(gt(vec3(pk)).x); const t = mix(t1, t2, .45).toVar();
      const l = dot(t, vec3(.2126, .7152, .0722)).toVar(); t.assign(mix(vec3(l), t, u.sat.mul(float(1).sub(u.desat))).max(0)); t.addAssign(u.lift.mul(float(1).sub(l)).mul(float(1).sub(l))); t.mulAssign(mix(vec3(1), u.gain, l)); t.mulAssign(u.tint);
      t.assign(mix(t, vec3(1.08, .9, .68).mul(pow(l, .92)).add(vec3(.03, .015, .0)), u.sepia));
      const s = pow(saturate(t), vec3(1 / 2.2)).toVar();
      // contrast turns about the middle of the picture: blacks go down to black, lights come up, what lies between stays put
      const ck = u.con.mul(u.punch), cp = u.mid, S1 = (x: any) => mix(cp.mul(pow(x.div(cp), ck)), float(1).sub(cp.oneMinus().mul(pow(max(x.oneMinus(), 0).div(cp.oneMinus()), ck))), step(cp, x)), sl = dot(s, vec3(.3, .59, .11)).max(.002).toVar(); s.assign(saturate(mix(s.mul(S1(sl).div(sl)), vec3(S1(s.x), S1(s.y), S1(s.z)), .45)));
      if (film) { // the last hand laid on a drawn picture before it is filmed: light that spills into the lens from where the lamp stands, fanning out in slow beams, and a wash of shade over the side turned away from it
        const P = vec2(uv().x.sub(.5).mul(asp), float(.5).sub(uv().y)).toVar(), F = u.film as any, half = abs(F.x).mul(asp).add(abs(F.y)).mul(.5).toVar(), side = dot(P, F.xy).div(half).toVar(), ro = P.sub(F.xy.mul(half.add(.20))).toVar(), rl = length(ro).toVar(), an = atan(ro.y.mul(F.x).sub(ro.x.mul(F.y)), dot(ro, F.xy).negate()).toVar();
        const n = nz(vec2(an.mul(.31).add(U.realTime.mul(.0021)), rl.mul(.035).sub(U.realTime.mul(.006)))).toVar(), beam = smoothstep(.36, .74, n.r.mul(.62).add(n.g.mul(.38))).mul(exp(rl.mul(-1.05))), glow = exp(rl.mul(rl).mul(-1.7));
        s.mulAssign(mix(vec3(1), u.shade, smoothstep(.25, -1.15, side).mul(F.w))); s.assign(float(1).sub(float(1).sub(s).mul(float(1).sub(u.veil.mul(saturate(glow.mul(.62).add(beam.mul(.72)).mul(F.z)))))));
      }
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
    /** for looking inside: 1 how surfaces turn, 2 occlusion, 3 depth, 4 local brightness */ M.peek = quadMat(Fn(() => { const a = A(uv()), d = depthOf(C(uv())), D = u.debug; return vec4(select(D.greaterThan(3.5), vec3(exp2(around(uv(), d))), select(D.greaterThan(2.5), vec3(d.div(30)), select(D.greaterThan(1.5), vec3(texture(this.nook.texture, uv()).x), a.xyz))), 1); })());
    M.last = [M.final(false, false, false) /* play, as plain as it can be */, M.final(true, false), M.final(false, true), M.final(true, true), M.final(false, false)];
    // --- to the screen, with a breath of grain. On a phone the dots are finer than the eye: one pass enlarges and sharpens. Where they can be seen, the stairs left in near-level lines are taken out first
    const grain = () => hash12(screenCoordinate.xy.add(fract(U.realTime).mul(171))).sub(.5).mul(u.grain.mul(float(1).sub(u.fade))), keen = u.sharp.mul(float(1).sub(u.impact)).mul(float(1).sub(u.fade)), show = (c: any) => quadMat(Fn(() => vec4(c.rgb.add(grain()), 1))());
    M.smooth = quadMat(smooth(this.ldr.texture, px)); M.show = [show(enlarge(this.ldr.texture, U.res, keen, this.gpu)), show(enlarge(this.aa.texture, U.res, keen, this.gpu)), show(rcas(this.aa.texture, u.out, keen))];
  }
  /** Can single dots of this screen be told apart? */ fine = false;
  /** The canvas takes the sharpness of the screen; the world is drawn as large as the machine allows. */
  resize(w: number, h: number, dpr: number) {
    const os = Math.min(dpr, Math.sqrt(this.q.out / (w * h))), OW = Math.max(8, Math.round(w * os)), OH = Math.max(8, Math.round(h * os)); const s = Math.min(os, Math.sqrt(this.q.px / (w * h)) * this.scale); let W = Math.max(8, Math.round(w * s / 2) * 2), H = Math.max(8, Math.round(h * s / 2) * 2); if (W > OW * .93) { W = OW; H = OH; } this.fine = dpr > 1.9; if (W === this.W && H === this.H && OW === this.OW && OH === this.OH) return;
    if (OW !== this.OW || OH !== this.OH) { this.OW = OW; this.OH = OH; this.r.setPixelRatio(1); this.r.setSize(OW, OH, false); (this.u.out as any).value.set(OW, OH); } this.W = W; this.H = H;
    this.main.setSize(W, H); this.hdr.setSize(W, H); this.ldr.setSize(W, H); if (!this.fine) this.aa.setSize(W, H); const hw = Math.ceil(W * this.q.half), hh = Math.ceil(H * this.q.half); for (const t of [this.geo, this.nook, this.nookB]) t.setSize(hw, hh); this.soft.setSize(W >> 1, H >> 1); this.dof.setSize(W >> 1, H >> 1); const lw = Math.max(8, W >> 3), lh = Math.max(8, H >> 3); this.le.setSize(lw, lh); this.leB.setSize(lw, lh); (this.u.leSize as any).value.set(lw, lh);
    let a = W >> 1, b = H >> 1; this.chain.forEach((c, i) => { this.mats.down[i].t.value.set(1 / a, 1 / b); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); c.setSize(a, b); if (i) this.mats.up[i - 1].t.value.set(1 / a, 1 / b); });
    (U.res as any).value.set(W, H); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  syncCamera(c: THREE.PerspectiveCamera = this.cam) {
    c.updateMatrixWorld(); (U.camPos as any).value.setFromMatrixPosition(c.matrixWorld); c.getWorldDirection((U.camFwd as any).value); (U.view as any).value.copy(c.matrixWorldInverse); (U.viewInv as any).value.copy(c.matrixWorld); const t = Math.tan(c.fov * Math.PI / 360) / c.zoom; (U.projInfo as any).value.set(t * c.aspect, t, 0, 0); const e = c.projectionMatrix.elements, two = this.gpu ? 1 : 2; (U.depthK as any).value.set(two / e[14], (e[10] + 1 - two) / e[14]);
  }
  /** How finely the scenery is drawn, asked before each picture of the world. */ detail: Detail = null;
  draw(m: any, t: THREE.RenderTarget | null) { this.r.setRenderTarget(t); this.quad.material = m; this.quad.render(this.r); }
  mrtNode = mrt({ output: kept(), aux: gbuf(normalView, 0) });
  /** Told when a picture is begun and when all of it is sent. */ watch: { begin(): void; end(): void } | null = null;
  render(focus: THREE.Vector3) {
    const r = this.r, M = this.mats, u = this.u as any; this.watch?.begin(); this.syncCamera(); r.autoClear = true; for (const f of this.preFrame) f();
    this.shadow.render(r, this.scene, focus, (U.camPos as any).value, this.detail); if (this.mirror) this.mirror.render(this); this.detail?.((U.camPos as any).value, 2 / (this.cam.projectionMatrix.elements[5] * this.H) * MISS);
    this.go.open(); try {
      r.setClearColor(0x000000, 1); r.setMRT(this.mrtNode); r.setRenderTarget(this.main); r.render(this.scene, this.cam); r.setMRT(null);
      this.draw(M.geo, this.geo); this.draw(M.nook[this.air], this.nook); this.draw(M.blurX, this.nookB); this.draw(M.blurY, this.nook);
      r.setRenderTarget(this.hdr); try { r.render(this.fx, this.cam); } finally { this.gl?.colorMask(true, true, true, true); } this.draw(M.soft, this.soft);
      for (let i = 0; i < this.chain.length; i++) this.draw(M.down[i], this.chain[i]); r.autoClear = false; for (let i = this.chain.length - 1; i > 0; i--) this.draw(M.up[i - 1], this.chain[i - 1]); r.autoClear = true;
      this.draw(M.le0, this.le); this.draw(M.leX, this.leB); this.draw(M.leY, this.le); this.dofOn = u.dof.value > .01; if (this.dofOn) this.draw(M.dof, this.dof); const loud = u.ca.value > 0 || u.radial.value > 0 || u.lines.value > 0 || u.impact.value > 0 || u.warp.value > 0 || u.cutA.value > 0 || u.cut.value.w !== 0 || u.wave.value.w !== 0 || u.page.value.x > 0; if (this.fresh) { this.fresh = false; for (const m of M.last) this.draw(m, this.ldr); this.draw(M.dof, this.dof); } this.draw(u.debug.value > 0 ? M.peek : M.last[(this.dofOn ? 1 : 0) + (loud ? 2 : 0) || (u.film.value.z > .002 || u.film.value.w > .002 ? 4 : 0)], this.ldr);
      if (this.fine) this.draw(M.show[0], null); else { this.draw(M.smooth, this.aa); this.draw(M.show[this.W === this.OW ? 2 : 1], null); }
    } finally { this.go.close(); } this.watch?.end();
  }
  /** Set: all versions of the last shader are made ready with the next picture (`Game.ready`). A blow must not wait for its shader. */ fresh = false;
}
