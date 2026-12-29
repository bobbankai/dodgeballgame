// From the lit scene to the screen. HDR scene -> volumetric glow + sun shafts -> bloom -> depth of field -> composite
// (lens, grade, impact frames, the cut that slides the picture apart, letterbox, fades). `look` holds every knob a
// cutscene can turn.
import * as THREE from 'three/webgpu';
import { Air } from './air';
import type { SunShade } from './shade';
import { G, MAX_LIGHTS } from './globals';
import { noise } from './noise';
import { Nooks } from './nook';
import { hazed } from './cel';
import { figureIn, inkAt, inkIn, lineUnit, poolIn, sceneryInk } from './ink';
import { A as SKY, hidden } from './sky';
import { skyTo } from './daylight';
import { SEEN, depthAt, gleam, mirrored, puddle, shore, slope } from './water';
import { Movers } from './motion';
import { Break, Fn, If, abs, atan, clamp, cos, dot, exp, float, floor, fract, interleavedGradientNoise, length, luminance, max, min, mix, mod, normalize, perspectiveDepthToViewZ, pow, reflect, saturate, screenCoordinate, select, sign, sin, smoothstep, sqrt, step, texture, uniform, uv, vec2, vec3, vec4, Loop, type N } from './tsl';

const f = (v: number) => uniform(v) as N, V2 = (x = 0.5, y = 0.5) => uniform(new THREE.Vector2(x, y)) as N, V3 = (x = 1, y = 1, z = 1) => uniform(new THREE.Vector3(x, y, z)) as N, C = (h: string) => uniform(new THREE.Color(h)) as N;
export const look = {
  exposure: f(1), bloom: f(0.55), bloomTint: C('#ffffff'), vol: f(1), god: f(0.6), godCol: C('#ffffff'),
  lift: V3(0, 0, 0), gamma: V3(1, 1, 1), gain: V3(1, 1, 1), sat: f(1.06), contrast: f(1.04), shadowTint: C('#7f8fb8'), highTint: C('#fff2dc'), split: f(0.14), /* contrast: 1 is a quarter more than the light itself has, in stops */
  vignette: f(0.34), grain: f(0.022), ca: f(0.00012), radial: f(0), centre: V2(), zoom: f(0),
  /** 0 none, 1 = cropped to 2.39:1 (never more than a quarter of the picture) */ letterbox: f(0), fade: f(0), fadeCol: C('#000000'), flash: f(0), flashCol: C('#fff6e0'),
  /** impact frames: 1 = light is paper, 2 = inverted; `ink` / `paper` are display colours */ impact: f(0), ink: C('#000000'), paper: C('#ffffff'), thresh: f(0.4),
  /** speed lines: + white, - black */ lines: f(0), linesR: f(0.32),
  /** the cut: angle (rad), offset along it, brightness and thickness of the seam */ cutA: f(0), cutOff: f(0), cutGlow: f(0), cutW: f(0.004), cutCol: C('#ffd27a'), cutX: f(2), /** how far above the middle it runs, and how far the halves have come apart (parts of the picture's height) */ cutY: f(0), cutGap: f(0),
  /** how long the shutter stays open, in parts of the time between two pictures: 0.5 is film */ shutter: f(0.5),
  focus: f(5), aperture: f(0), focusRange: f(0.8), hurt: f(0), mono: f(0), wobble: f(0),
  /** how much glow, mist and shafts of light are held off drawn lines, and off people and creatures, 0..1 */ inkHold: f(0.88), clear: f(0.5), /** light and dark next to each other drawn further apart, 0..1 */ clarity: f(0), /** the same for the smallest things, a point or two wide, 0..1 */ sharp: f(0.7),
};
export type LookKey = keyof typeof look;
const DEF = Object.fromEntries(Object.entries(look).map(([k, u]) => [k, typeof u.value === 'number' ? u.value : u.value.clone()])) as Record<LookKey, any>;
export function resetLook(keys: LookKey[] = Object.keys(look) as LookKey[]) { for (const k of keys) { const u = look[k]; if (typeof u.value === 'number') u.value = DEF[k]; else u.value.copy(DEF[k]); } }

class Pass {
  mesh: THREE.QuadMesh; mat: THREE.NodeMaterial;
  constructor(node: N, name: string) { this.mat = new THREE.NodeMaterial(); this.mat.name = name; (this.mat as any).fragmentNode = node; this.mat.depthTest = false; this.mat.depthWrite = false; this.mesh = new THREE.QuadMesh(this.mat); }
  run(r: THREE.WebGPURenderer, t: THREE.RenderTarget | null) { r.setRenderTarget(t); this.mesh.render(r); }
}
const rt = (o: any = {}) => { const t = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, ...o }); return t; };
const LV = 6, PICK = { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter };

export class Post {
  scene: THREE.RenderTarget; half = rt(); /** what the water mirrors, as light to add to it */ wet = rt(); vol = rt(); shaft = rt(); dof = rt(); dof0 = rt(); down = Array.from({ length: LV }, () => rt()); up = Array.from({ length: LV - 1 }, () => rt());
  private cam = { near: f(0.1), far: f(1000), right: V3(), up: V3(), fwd: V3(), pos: V3(), sun: V2(), sunVis: f(0) };
  private pWet: Pass; private vp = uniform(new THREE.Matrix4()) as N; private uWet = f(0); wetSteps = uniform(18, 'int') as N; private pHalf: Pass; private pDown: Pass[]; private pUp: Pass[]; private pVol: Pass; private pShaft: Pass; private pDof: Pass; private pDofB: Pass; private pOut: Pass; private w = 0; private h = 0;
  useDof = true; useVol = true; useWet = true; bloomLevels = LV; /** the bent air (vfx/warp.ts): a scene of cards, drawn only while some are alive */ warps: { scene: THREE.Scene; count: number } | null = null; warp = rt(); useWarp = true; private uWarp = f(0); /** distance from the lens at a point of the screen (0..1, from the top left) */ viewZ!: (q: N) => N; private sea!: (q: N) => N;
  /** streaks: things that move while the shutter is open */ useBlur = true; /** 0..1 on top of `look.shutter`: the player's wish, and less while he steers */ blur = 1; private movers = new Movers(); private flow = rt(PICK); private far1 = rt(PICK); private far2 = rt(PICK); private far3 = rt(PICK); private streak = rt(); private pFlow!: Pass; private pFar!: Pass[]; private pStreak!: Pass; private uShut = f(0); private uStreak = f(0); private tileK = f(4); taps = uniform(9, 'int') as N; private then = uniform(new THREE.Matrix4()) as N; private still = true; private lastT = -1; private lastP = new THREE.Vector3(); private lastF = new THREE.Vector3();
  /** the lines of the scenery (ink.ts) */ lines = rt({ type: THREE.UnsignedByteType }); private pInk!: Pass; private reach = f(1); private thin = f(1);
  /** what things standing close together take from each other (nook.ts) */ nooks!: Nooks; /** the light in the air (air.ts) */ air!: Air; shade: SunShade | null = null; private fresh = true; private lastQ = new THREE.Vector3(); private lastG = new THREE.Vector3();
  private own = f(1); private began: THREE.Matrix4 | null = null; /** the next picture has nothing to do with the last one: a cut, a jump. Told where the new camera stood one picture ago, its own movement still streaks */ cutTo(cam?: THREE.PerspectiveCamera) { this.still = this.fresh = true; this.began = cam ? new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse) : null; } /** real seconds since the last picture: whoever runs the clock adds to it */ since = 0;
  constructor(samples: number) {
    this.scene = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer: true, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }); this.scene.depthTexture = new THREE.DepthTexture(4, 4); this.scene.depthTexture.type = THREE.FloatType;
    const c = this.cam, tS = this.scene.texture, tD = this.scene.depthTexture, px = (t: THREE.Texture) => vec2(1).div(vec2(texture(t).size(0))), viewZ = (q: N) => perspectiveDepthToViewZ(texture(tD, q).r, c.near, c.far).negate(); this.viewZ = viewZ;
    const rayAt = (q: N) => { const n = q.mul(2).sub(1); return c.fwd.add(c.right.mul(n.x)).add(c.up.mul(n.y.negate())); }, onSea = (y: N, z: N) => abs(y.sub(G.sea.x)).lessThan(z.mul(G.pixel).mul(length(c.up)).mul(1.1).add(0.003)); this.sea = (q: N) => onSea(c.pos.y.add(rayAt(q).y.mul(viewZ(q))), viewZ(q));
    this.nooks = new Nooks(tS, c, viewZ, rayAt); this.air = new Air(tS, c, viewZ, rayAt);
    this.pInk = new Pass(sceneryInk(tS, tD, c, this.reach, this.thin, hazed), 'ink');
    const coc = (z: N) => clamp(z.sub(look.focus).abs().sub(look.focusRange).max(0).div(max(z, 0.3)).mul(look.aperture).mul(select(z.lessThan(look.focus), float(1.35), float(1))), 0, 1).mul(select(z.lessThan(look.focus), float(-1), float(1)));
    // Still water mirrors the picture itself: the bounced ray is walked through the depth buffer until it passes behind something. What leaves
    // the frame keeps the sky's plain colours, which the water already carries, so only the difference is written.
    this.pWet = new Pass(Fn(() => {
      const full = vec2(texture(tS).size(0)), q = floor(uv().mul(full)).add(0.5).div(full), ray = rayAt(q).toVar(), z = viewZ(q).toVar(), P = c.pos.add(ray.mul(z)).toVar(), out = vec3(0).toVar();
      const sea = onSea(P.y, z).and(c.pos.y.greaterThan(G.sea.x)).and(z.lessThan(140)).toVar(), /* a puddle, unless stone or somebody stands right beside this point (the edge between ground and stone gives the same number by chance) */ dot1 = (x: number, y: number) => texture(tS, q.add(vec2(x, y).div(full)), float(0)).a, pool = float(0).toVar();
      If(sea.not().and(z.lessThan(60)), () => { pool.assign(poolIn(texture(tS, q, float(0)).a)); If(pool.greaterThan(0.05), () => { pool.mulAssign(smoothstep(6.4, 7.0, max(max(dot1(2, 0), dot1(-2, 0)), max(dot1(0, 2), dot1(0, -2)))).oneMinus()); }); });
      If(sea.or(pool.greaterThan(0.05)), () => {
        const sl = slope(P.xz, G.time, select(sea, G.sea.z, float(0.10)), z).mul(select(sea, float(1), float(0.7))), N3 = normalize(vec3(sl.x, 1, sl.y)), D = normalize(ray), R0 = reflect(D, N3), R = normalize(vec3(R0.x, max(R0.y, 0.02), R0.z)).toVar(), deep = depthAt(P.xz).toVar(), nv = saturate(dot(N3, D.negate())).toVar(), F = select(sea, gleam(nv, deep).mul(shore(deep)), pool.mul(puddle(nv)));
        const at = (Q: N) => { const h = this.vp.mul(vec4(Q, 1)); return vec3(h.x.div(h.w).mul(0.5).add(0.5), h.y.div(h.w).mul(-0.5).add(0.5), h.w); }, s = float(0.10).mul(interleavedGradientNoise(screenCoordinate.xy).mul(0.6).add(0.7)).toVar(), was = float(0).toVar(), hit = float(0).toVar(), k = vec3(0).toVar();
        Loop(this.wetSteps, () => { k.assign(at(P.add(R.mul(s)))); If(k.x.lessThan(0).or(k.x.greaterThan(1)).or(k.y.lessThan(0)).or(k.y.greaterThan(1)).or(k.z.lessThan(0.05)), () => { Break(); }); const over = k.z.sub(viewZ(k.xy)); If(over.greaterThan(0.004).and(over.lessThan(s.sub(was).mul(1.7).add(0.25))), () => { hit.assign(1); Break(); }); was.assign(s); s.assign(s.mul(1.30).add(0.06)); });
        const col = vec3(0).toVar(), w = float(0).toVar();
        If(hit.greaterThan(0.5), () => { Loop(5, () => { const m = was.add(s).mul(0.5).toVar(); k.assign(at(P.add(R.mul(m)))); If(k.z.greaterThan(viewZ(k.xy)), () => { s.assign(m); }).Else(() => { was.assign(m); }); }); col.assign(texture(tS, k.xy).rgb.min(12)); w.assign(1); })
          .Else(() => { k.assign(at(P.add(R.mul(900)))); const t4 = texture(tS, k.xy); col.assign(t4.rgb.min(6)); w.assign(step(0.05, k.z).mul(saturate(t4.a).oneMinus())); }); // nothing in the way: the clouds
        const e = smoothstep(0, 0.07, k.x).mul(smoothstep(1, 0.93, k.x)).mul(smoothstep(0, 0.10, k.y)).mul(smoothstep(1, 0.97, k.y));
        const had = mirrored(R, hidden(P, R)).toVar(); If(sea.not(), () => { had.assign(mix(G.up.mul(0.3), had, skyTo(P.add(vec3(0, 0.5, 0)), R))); }); // (what the ground itself carries where nobody stands in the way: cel.ts)
        out.assign(col.mul(0.94).sub(had).mul(F).mul(w.mul(e)).mul(hazed(P).oneMinus()).mul(G.silW.oneMinus()));
      });
      return vec4(out, 1);
    })(), 'wet');
    // half resolution colour with the circle of confusion in alpha; bright dots tamed so bloom does not flicker
    this.pHalf = new Pass(Fn(() => { const q = uv(), p = px(tS); let s: N = vec3(0), w: N = float(0); for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const Q = q.add(vec2(x, y).mul(p)), k = texture(tS, Q).rgb.min(60).mul(inkAt(this.lines.texture, Q).rgb), kw = float(1).div(luminance(k).mul(0.35).add(1)); s = s.add(k.mul(kw)); w = w.add(kw); } const z = viewZ(q).toVar(), m = this.air.at(q, z).toVar(); return vec4(max(s.div(w).add(texture(this.wet.texture, q).rgb.mul(this.uWet)), 0).mul(m.a).add(m.rgb).max(0), coc(z)); })(), 'half');
    this.pDown = this.down.map((_, i) => { const src = i === 0 ? this.half.texture : this.down[i - 1].texture; return new Pass(Fn(() => { const q = uv(), p = px(src), T = (x: number, y: number) => texture(src, q.add(vec2(x, y).mul(p))).rgb;
      return vec4(T(0, 0).mul(0.125).add(T(-1, -1).add(T(1, -1)).add(T(-1, 1)).add(T(1, 1)).mul(0.125)).add(T(-2, 0).add(T(2, 0)).add(T(0, -2)).add(T(0, 2)).mul(0.0625)).add(T(-2, -2).add(T(2, -2)).add(T(-2, 2)).add(T(2, 2)).mul(0.03125)), 1); })(), 'down' + i); });
    const mixUp = [0.55, 0.62, 0.68, 0.72, 0.74];
    this.pUp = this.up.map((_, i) => { const lo = i === LV - 2 ? this.down[LV - 1].texture : this.up[i + 1].texture, hi = this.down[i].texture; return new Pass(Fn(() => { const q = uv(), p = px(lo), T = (x: number, y: number) => texture(lo, q.add(vec2(x, y).mul(p))).rgb;
      const b = T(0, 0).mul(4).add(T(-1, 0).add(T(1, 0)).add(T(0, -1)).add(T(0, 1)).mul(2)).add(T(-1, -1)).add(T(1, -1)).add(T(-1, 1)).add(T(1, 1)).div(16); return vec4(mix(texture(hi, q).rgb, b, mixUp[i]), 1); })(), 'up' + i); });
    // light hanging in the air: each lamp's scattering has a closed form along the view ray; plus shafts from the sun
    this.pVol = new Pass(Fn(() => {
      const q = uv(), n = q.mul(2).sub(1), ray = c.fwd.add(c.right.mul(n.x)).add(c.up.mul(n.y.negate())).toVar(), len = length(ray), d = ray.div(len), T = min(viewZ(q).mul(len), 90); let s: N = vec3(0);
      for (let i = 0; i < MAX_LIGHTS; i++) { const L = G.lp.element(i), K = G.lc.element(i), o = c.pos.sub(L.xyz), b = dot(d, o), h2 = max(dot(o, o).sub(b.mul(b)), 0), inv = float(1).div(sqrt(h2.add(0.035))), I = inv.mul(atan(T.add(b).mul(inv)).sub(atan(b.mul(inv)))), w = saturate(float(1).sub(h2.div(L.w.mul(L.w)))); s = s.add(K.rgb.mul(I).mul(w.mul(w)).mul(K.a)); }
      return vec4(s.mul(0.016), 1);
    })(), 'vol');
    this.pShaft = new Pass(Fn(() => {
      const q = uv(), dl = c.sun.sub(q), j = interleavedGradientNoise(screenCoordinate.xy), s = vec3(0).toVar(); const N_ = 22, st = dl.mul(0.92 / N_);
      Loop(N_, ({ i }: any) => { const p = q.add(st.mul(float(i).add(j))), inb = step(0, p.x).mul(step(p.x, 1)).mul(step(0, p.y)).mul(step(p.y, 1)), sky = saturate(texture(tS, p).a).oneMinus(), k = texture(this.half.texture, p).rgb.min(8); s.addAssign(k.mul(sky).mul(inb).mul(float(1).sub(float(i).div(N_)).mul(0.9).add(0.1))); });
      return vec4(s.mul(2 / N_).mul(c.sunVis), 1);
    })(), 'shaft');
    // round bokeh on a golden-angle disc; sharp things in front do not smear
    this.pDof = new Pass(Fn(() => {
      const q = uv(), hp = px(this.half.texture), m = texture(this.half.texture, q).toVar(), R = float(13), acc = vec3(m.rgb).toVar(), w = float(1).toVar(), near = float(0).toVar(), a0 = interleavedGradientNoise(screenCoordinate.xy).mul(6.283);
      Loop(28, ({ i }: any) => { const r = sqrt(float(i).add(0.5).div(28)), th = float(i).mul(2.39996).add(a0.mul(0.15)), o = vec2(cos(th), sin(th)).mul(r).mul(R), s = texture(this.half.texture, q.add(o.mul(hp))).toVar(), rc = abs(s.a).mul(R), fg = step(s.a, -0.02), lim = mix(min(rc, abs(m.a).mul(R).mul(2).add(0.5)), rc, fg), k = smoothstep(r.mul(R).sub(1.5), r.mul(R).add(0.5), lim), b = k.mul(luminance(s.rgb).mul(0.35).min(2.5).add(1)); acc.addAssign(s.rgb.mul(b)); w.addAssign(b); near.addAssign(k.mul(fg)); });
      return vec4(acc.div(w), saturate(max(abs(m.a).mul(3.2), near.div(28).mul(3.4))));
    })(), 'dof');
    // the gaps between the samples, filled
    this.pDofB = new Pass(Fn(() => { const q = uv(), p = px(this.dof0.texture), T = (x: number, y: number) => texture(this.dof0.texture, q.add(vec2(x, y).mul(p))); return T(0, 0).mul(4).add(T(1.3, 0.4).add(T(-0.4, 1.3)).add(T(-1.3, -0.4)).add(T(0.4, -1.3)).mul(2.4)).add(T(1.6, 2.2).add(T(-2.2, 1.6)).add(T(-1.6, -2.2)).add(T(2.2, -1.6)).mul(1.4)).div(19.2); })(), 'dof-fill');
    // how far every point of the picture travels while the shutter is open, and the longest path in each neighbourhood
    const MAX = 0.085, wide = vec2(G.pixel.mul(this.uW), 1);
    this.pFlow = new Pass(Fn(() => {
      const full = vec2(texture(tS).size(0)), q = floor(uv().mul(full)).add(0.5).div(full), z = viewZ(q).toVar(), m = texture(this.movers.target.texture, uv()).toVar(), h = this.then.mul(vec4(c.pos.add(rayAt(q).mul(min(z, 500))), 1)).toVar(), cam = select(h.w.greaterThan(0.01), q.sub(vec2(h.x.div(h.w).mul(0.5).add(0.5), h.y.div(h.w).mul(-0.5).add(0.5))), vec2(0));
      const v = select(m.z.greaterThan(0).and(this.own.greaterThan(0.5)).and(abs(m.z.sub(z)).lessThan(z.mul(0.03).add(0.06))), m.xy, cam).mul(this.uShut).toVar(), L = length(v.mul(wide)).toVar(), /* the eye follows what moves slowly, and then it is sharp: a face, a drawn line. Only what is too fast to follow leaves a streak */ k = min(float(1), float(MAX).div(max(L, 1e-5))).mul(smoothstep(0.0035, 0.013, L)).toVar(); return vec4(v.mul(k), z, L.mul(k));
    })(), 'flow');
    const longest = (src: THREE.Texture, n: number, span: N) => Fn(() => { const q = uv(), p = px(src), best = vec4(0).toVar(); Loop(n * n, ({ i }: any) => { const x = float(i.mod(n)), y = float(i.div(n)), s = texture(src, q.add(vec2(x, y).add(0.5).div(n).sub(0.5).mul(span).mul(p))).toVar(); If(s.w.greaterThan(best.w), () => { best.assign(s); }); }); return best; })();
    this.pFar = [new Pass(longest(this.flow.texture, 4, float(4)), 'far1'), new Pass(longest(this.far1.texture, 6, this.tileK), 'far2'), new Pass(longest(this.far2.texture, 3, float(3)), 'far3')];
    // Then the exposure: at each moment the shutter is open, does something in front pass over this point, or has what was here moved away and let us see behind it?
    this.pStreak = new Pass(Fn(() => {
      const q = uv(), j = interleavedGradientNoise(screenCoordinate.xy), j2 = interleavedGradientNoise(screenCoordinate.xy.add(vec2(37, 17))), n = texture(this.far3.texture, q.add(vec2(j2, fract(j2.mul(7.31))).sub(0.5).mul(px(this.far3.texture)).mul(0.55))).toVar(), out = vec4(0).toVar();
      If(n.w.greaterThan(0.0009), () => {
        const c0 = texture(this.flow.texture, q).toVar(), acc = vec3(0).toVar(), ws = float(0).toVar(), own = mix(n.xy, c0.xy, smoothstep(0, 0.002, c0.w)).toVar(), num = float(this.taps), l0 = max(c0.w, 1e-5);
        Loop(this.taps, ({ i }: any) => {
          const t = float(i).add(j).div(num).sub(0.5), d = select(i.mod(2).equal(1), own, n.xy), S = q.add(d.mul(t)), s = texture(this.flow.texture, S).toVar(), e = d.mul(wide), L = max(length(e), 1e-5), D = abs(t).mul(L), dir = e.div(L), l1 = max(s.w, 1e-5);
          const front = saturate(float(1).sub(s.z.sub(c0.z).div(c0.z.mul(0.02).add(0.02)))), cov = (l: N) => saturate(l.mul(0.56).sub(D).div(l.mul(0.12).add(1e-5))), al = (w: N, l: N) => saturate(abs(dot(w.mul(wide).div(l), dir)).mul(1.6).sub(0.6)), w = max(front.mul(cov(s.w)).mul(al(s.xy, l1)), front.oneMinus().mul(cov(c0.w)).mul(al(c0.xy, l0)));
          const h = texture(this.half.texture, S).rgb, b = texture(this.dof.texture, S); acc.addAssign(select(look.aperture.greaterThan(0.001), mix(h, b.rgb, smoothstep(0.05, 0.75, b.a)), h).mul(w)); ws.addAssign(w);
        });
        out.assign(vec4(acc.div(max(ws, 1e-4)), ws.div(num).mul(smoothstep(0.0011, 0.0032, n.w))));
      });
      return out;
    })(), 'streak');
    this.pOut = new Pass(this.composite(tS), 'composite');
  }
  private composite(tS: THREE.Texture) {
    const bloom = this.up[0].texture, vol = this.vol.texture, shaft = this.shaft.texture, dof = this.dof.texture, S = look, t = G.time;
    const wet = this.wet.texture, /* few looks at something very bright leave a comb: fill the gap between two of them, along the way it went, each counted by how much of it is streak */ smooth = (q: N) => { const p = vec2(1).div(vec2(texture(this.streak.texture).size(0))), gap = texture(this.far3.texture, q).xy.div(float(this.taps)).toVar(), T = (k: number, x: number, y: number) => { const s = texture(this.streak.texture, q.add(gap.mul(k)).add(vec2(x, y).mul(p))); return vec4(s.rgb.mul(s.a), s.a); }, s = T(-0.9, 0.25, 0.4).add(T(-0.45, -0.4, 0.25)).add(T(0, 0.3, -0.3)).add(T(0.45, 0.4, -0.25)).add(T(0.9, -0.25, -0.4)).toVar(); return vec4(s.rgb.div(max(s.a, 1e-4)), s.a.mul(0.2)); }, grab = (q: N, add: N, b: N = texture(this.streak.texture, q), ink: N = inkAt(this.lines.texture, q), mist: N = this.air.at(q, this.viewZ(q)).toVar()) => { const s = max(texture(tS, q).rgb.mul(ink.rgb).add(add), 0).mul(mist.a).add(mist.rgb).max(0), d = texture(dof, q); return mix(select(S.aperture.greaterThan(0.001), mix(s, d.rgb, smoothstep(0.05, 0.75, d.a)), s), b.rgb, b.a.mul(this.uStreak)); };
    const soft4 = (t: THREE.Texture, q: N) => { const p = vec2(1).div(vec2(texture(t).size(0))), T = (x: number, y: number) => texture(t, q.add(vec2(x, y).mul(p))).rgb; return T(-0.9, -0.4).add(T(0.4, -0.9)).add(T(0.9, 0.4)).add(T(-0.4, 0.9)).mul(0.25); };
    return Fn(() => {
      const asp = G.pixel.mul(this.uW), q0 = uv(), q = q0.toVar(), p0 = q0.sub(0.5).mul(vec2(asp, 1));
      // the cut slides the two halves of the picture along the blade
      const ca_ = cos(S.cutA), sa = sin(S.cutA), side = p0.x.mul(sa.negate()).add(p0.y.mul(ca_)).sub(S.cutY), along = p0.x.mul(ca_).add(p0.y.mul(sa)), reach = smoothstep(S.cutX, S.cutX.sub(0.12), along); q.addAssign(vec2(ca_.div(asp), sa).mul(sign(side)).mul(S.cutOff).mul(reach)); q.subAssign(vec2(sa.negate().div(asp), ca_).mul(sign(side)).mul(min(abs(side), S.cutGap)).mul(reach));
      q.assign(q.sub(S.centre).mul(float(1).sub(S.zoom)).add(S.centre)); q.addAssign(vec2(noise(vec2(q.y.mul(1.4), t.mul(0.21))).r.sub(0.5), noise(vec2(q.x.mul(1.4), t.mul(0.17))).g.sub(0.5)).mul(S.wobble));
      const wp = vec4(0).toVar(); If(this.uWarp.greaterThan(0.5), () => { wp.assign(texture(this.warp.texture, q0)); }); q.addAssign(wp.xy);
      const dl = q.sub(S.centre), r2 = dot(dl, dl), col = vec3(0).toVar(), wa = vec3(0).toVar(), held = float(0).toVar(); If(this.uWet.greaterThan(0.5).and(this.sea(q)), () => { wa.assign(soft4(wet, q)); });
      If(S.radial.greaterThan(0.0005), () => { const j = interleavedGradientNoise(screenCoordinate.xy), s = vec3(0).toVar(); Loop(12, ({ i }: any) => { const k = float(1).sub(S.radial.mul(float(i).add(j).div(12))), a = S.centre.add(dl.mul(k)), o = dl.mul(S.ca.mul(4)).mul(k); const wd = texture(wet, a).rgb.mul(this.uWet); s.addAssign(vec3(grab(a.add(o), wd).r, grab(a, wd).g, grab(a.sub(o), wd).b)); }); col.assign(s.div(12)); })
        .Else(() => { const o = dl.mul(r2.mul(4).add(0.3)).mul(S.ca.mul(6)).add(wp.xy.mul(0.05)); const b = smooth(q).toVar(), ln = inkAt(this.lines.texture, q).toVar(); held.assign(ln.a.mul(float(1).sub(b.a.mul(this.uStreak)))); /* people stand in front of the mist more than in it, and ink stays ink */ const m0 = this.air.at(q, this.viewZ(q)).toVar(), keep = max(inkIn(texture(tS, q).a), ln.a.mul(0.9)).mul(S.inkHold).mul(0.75).toVar(), m = mix(m0, vec4(0, 0, 0, 1), keep).toVar(); col.assign(vec3(grab(q.add(o), wa, b, undefined, m).r, grab(q, wa, b, ln, m).g, grab(q.sub(o), wa, b, undefined, m).b)); });
      // light goes on under the ink, not over it; and the air lies behind people more than in front of them. What is out of focus or streaked has lost its lines already
      const mark = texture(tS, q).a, crisp = float(1).sub(select(S.aperture.greaterThan(0.001), smoothstep(0.05, 0.75, texture(dof, q).a), float(0))).mul(float(1).sub(saturate(S.radial.mul(6)))), air = float(1).sub(max(inkIn(mark), held.mul(0.9)).mul(crisp).mul(S.inkHold)).mul(float(1).sub(figureIn(mark).mul(crisp).mul(S.clear))).toVar();
      // the finest detail, brought out as far as its surroundings allow: next to a black line or a glare hardly at all (after AMD's contrast adaptive sharpening)
      If(S.sharp.greaterThan(0.001), () => { const p = vec2(1).div(vec2(texture(tS).size(0))), lum = (c: N) => { const l = luminance(max(c, 0)); return l.div(l.add(1)); }, T = (x: number, y: number) => lum(texture(tS, q.add(vec2(x, y).mul(p))).rgb), m = lum(texture(tS, q).rgb).toVar(), a = T(0, -1).toVar(), b = T(-1, 0).toVar(), c = T(1, 0).toVar(), d = T(0, 1).toVar(), lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d))), w = sqrt(saturate(min(lo, float(1).sub(hi)).div(max(hi, 1e-4)))).mul(S.sharp).mul(crisp).mul(-0.2).toVar(), n = clamp(m.add(a.add(b).add(c).add(d).mul(w)).div(w.mul(4).add(1)), 0.0001, 0.98); col.mulAssign(clamp(n.div(float(1).sub(n)).div(max(m.div(float(1).sub(m)), 1e-4)), 0.7, 1.4)); });
      const vv = texture(vol, q).rgb.mul(S.vol).add(soft4(shaft, q).mul(S.god).mul(S.godCol)); col.addAssign(vv.mul(max(G.sil, G.silW).oneMinus()).mul(air));
      const bl = texture(bloom, q).rgb.mul(step(S.impact, 0.5)).mul(air); // printed frames are ink: nothing glows
      col.addAssign(bl.mul(S.bloom).mul(S.bloomTint)); col.addAssign(max(bl.sub(1.2), 0).mul(S.bloom).mul(0.35));
      col.addAssign(select(wp.z.greaterThan(0), vec3(1.0, 0.66, 0.24), vec3(0.34, 0.38, 0.62)).mul(abs(wp.z)).mul(1.4));
      // a point that is darker than what surrounds it is drawn a little darker still, a lighter one lighter
      If(S.clarity.greaterThan(0.001), () => { const wide = texture(this.down[2].texture, q).rgb, a = luminance(col).add(0.012), b = luminance(max(wide, 0)).add(0.012); col.mulAssign(clamp(pow(a.div(b), S.clarity), 0.62, 1.45)); });
      // exposure and grade
      let c: N = col.mul(S.exposure).mul(S.gain).add(S.lift.mul(0.05)); c = pow(max(c, 0), S.gamma); const l0 = luminance(c); c = max(mix(vec3(l0), c, S.sat), 0);
      // contrast in stops round middle grey, as film has it: every stop below it sinks a little further, every stop above it rises, and the darks keep their colours instead of being cut off
      c = c.mul(pow(clamp(luminance(c), 1e-4, 0.65).div(0.18), S.contrast.sub(0.75)));
      const toe = smoothstep(0.42, 0, l0); c = mix(c, c.mul(S.shadowTint.mul(1.7)).add(S.shadowTint.mul(0.004)), toe.mul(S.split)); c = mix(c, c.mul(S.highTint), smoothstep(0.4, 1.1, l0).mul(S.split.mul(2)));
      // neutral tone curve: colours stay themselves until they are nearly white
      const x = min(c.r, min(c.g, c.b)), off = select(x.lessThan(0.08), x.sub(x.mul(x).mul(6.25)), float(0.04)); let k: N = c.sub(off.mul(0.6)); const pk = max(k.r, max(k.g, k.b)), sc = 0.70, d = 1 - sc, np = float(1).sub(float(d * d).div(pk.add(d - sc))), kk = k.mul(np.div(max(pk, 1e-4))), gg = float(1).sub(float(1).div(pk.sub(np).mul(0.13).add(1)));
      // fire does not turn pink on its way to white: the hotter an orange gets, the more it is gold, then straw, then white
      const warm = saturate(k.r.sub(k.b).div(max(k.r, 1e-3))).mul(smoothstep(-0.02, 0.10, k.r.sub(k.g))), hot = smoothstep(0, 2.6, pk.sub(sc)).mul(warm).mul(0.62), kw = vec3(kk.r, mix(kk.g, max(kk.g, kk.r.mul(0.80)), hot), kk.b), to = mix(vec3(np), vec3(np, np.mul(0.92), np.mul(0.66)), warm.mul(gg.mul(gg).oneMinus()));
      k = select(pk.lessThan(sc), k, mix(kw, to, gg)); k = saturate(k);
      let e: N = select(k.lessThanEqual(0.0031308), k.mul(12.92), pow(max(k, 1e-5), 1 / 2.4).mul(1.055).sub(0.055)); // display space from here on
      e = mix(e, vec3(luminance(e)).mul(vec3(0.96, 1, 1.05)), S.mono);
      // speed lines from the vanishing point
      const pv = q0.sub(S.centre).mul(vec2(asp, 1)), rr = length(pv), an = atan(pv.y, pv.x).mul(0.1591549), fr = floor(t.mul(14)), ln = noise(vec2(an.mul(3).add(fr.mul(0.37)), fr.mul(0.131))).a.mul(0.6).add(noise(vec2(an.mul(1).add(fr.mul(0.17)), fr.mul(0.071))).b.mul(0.4)), lm = smoothstep(0.60, 0.72, ln).mul(smoothstep(S.linesR, S.linesR.add(0.42), rr.add(ln.mul(0.18)))).mul(abs(S.lines)); e = mix(e, select(S.lines.greaterThan(0), vec3(1), vec3(0)), saturate(lm));
      // impact frames: two inks
      const li = luminance(e).add(noise(q0.mul(vec2(asp, 1)).mul(3)).a.sub(0.5).mul(0.05)), bw = smoothstep(S.thresh.sub(0.02), S.thresh.add(0.02), li), im = select(S.impact.greaterThan(1.5), bw.oneMinus(), bw); e = select(S.impact.greaterThan(0.5), mix(S.ink, S.paper, im), e);
      // the glowing seam of the cut
      const sd = max(abs(side).sub(S.cutGap), 0), hold = max(S.cutGap, 1e-4), inn = smoothstep(S.cutGap.add(0.0015), S.cutGap.sub(0.0015), abs(side)).mul(step(0.0005, S.cutGap)).mul(reach), mid = saturate(float(1).sub(abs(side).div(hold))); /* what is behind the world: a sunrise, streaming out sideways */ const rush = noise(vec2(along.mul(0.35).sub(t.mul(0.9)), side.mul(5.5))).r.mul(0.6).add(noise(vec2(along.mul(0.8).sub(t.mul(1.7)), side.mul(17))).a.mul(0.4)); e = mix(e, mix(mix(vec3(1.0, 0.62, 0.22), vec3(1.0, 0.83, 0.47), smoothstep(0.0, 0.40, mid.add(rush.sub(0.5).mul(0.7)))), vec3(1.0, 0.98, 0.90), smoothstep(0.30, 0.78, mid.add(rush.sub(0.5).mul(0.9)))), inn.mul(saturate(S.cutGlow.mul(1.4)))); const seam = exp(sd.div(S.cutW).mul(-1)).mul(1.6).add(exp(sd.div(S.cutW.mul(9)).mul(-1)).mul(0.5)).mul(inn.oneMinus()); e = e.add(mix(S.cutCol, vec3(1), exp(sd.div(S.cutW).mul(-1.6))).mul(seam).mul(S.cutGlow).mul(reach));
      // lens and film
      const vg = smoothstep(0.35, 1.08, length(q0.sub(0.5).mul(vec2(mix(float(1), asp, 0.35), 1)).mul(1.55))); e = e.mul(float(1).sub(vg.mul(S.vignette))); e = mix(e, mix(e, vec3(0.42, 0.02, 0.03), 0.55), vg.mul(S.hurt));
      const gn = fract(sin(dot(floor(screenCoordinate.xy.div(1.0)).add(mod(floor(t.mul(24)), 61).mul(7.3)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5); e = e.add(gn.mul(S.grain).mul(float(1).sub(luminance(e).mul(0.6))));
      { /* a flash opens the shutter: what is bright burns out first, and only its peak is blank paper */ const f = saturate(S.flash); e = saturate(e.div(max(vec3(1).sub(S.flashCol.mul(f).mul(0.94)), 0.03))); e = mix(e, S.flashCol, pow(f, 5)); } e = mix(e, S.fadeCol, saturate(S.fade)); const bar = clamp(float(1).sub(asp.div(2.39)), 0, 0.24).mul(S.letterbox).mul(0.5); e = e.mul(step(bar, q0.y)).mul(step(q0.y, float(1).sub(bar)));
      return vec4(saturate(e.add(gn.mul(0.004))), 1);
    })();
  }
  private uW = f(1280);
  setSize(w: number, h: number) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.uW.value = w; G.pixel.value = 1 / h; const unit = lineUnit(w, h, this.scene.samples > 1); G.line.value = unit / h; this.reach.value = Math.max(1, Math.round(unit)); this.thin.value = Math.min(1, unit + 0.12); const q = (t: THREE.RenderTarget, d: number) => t.setSize(Math.max(2, Math.ceil(w / d)), Math.max(2, Math.ceil(h / d)));
    this.scene.setSize(w, h); this.nooks.setSize(w, h); this.air.setSize(w, h); this.lines.setSize(w, h); q(this.half, 2); q(this.wet, 2); q(this.warp, 2); q(this.vol, 4); q(this.shaft, 4); q(this.dof, 2); q(this.dof0, 2); q(this.movers.target, 2); q(this.flow, 2); q(this.streak, 2); q(this.far1, 8); const tk = Math.min(8, Math.max(2, Math.round(h / 8 / 22))); this.tileK.value = tk; q(this.far2, 8 * tk); q(this.far3, 8 * tk); this.still = true; this.down.forEach((t, i) => q(t, 4 << i)); this.up.forEach((t, i) => q(t, 4 << i));
  }
  private m = new THREE.Matrix4(); private v = new THREE.Vector3();
  private motion(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const c = this.cam, t = G.time.value as number, F = c.fwd.value as THREE.Vector3, P = c.pos.value as THREE.Vector3, on = this.useBlur && this.blur > 0.01 && look.shutter.value > 0.01; if (!on) { this.uStreak.value = 0; this.still = true; return; }
    // a jump nobody told us about: another place, another direction, or a long time since the last picture
    const real = this.since > 0 ? this.since : t - this.lastT; this.since = 0; if (this.still || real > 0.13 || real <= 0 || P.distanceToSquared(this.lastP) > 9 || F.dot(this.lastF) < 0.80 * F.length() * this.lastF.length()) this.still = true; this.own.value = 1; if (this.began) { /* the first picture of a shot: only the lens moves */ this.then.value.copy(this.began); this.began = null; this.own.value = 0; this.still = real > 0.13 || real <= 0; }
    const still = this.still; this.still = false; this.lastT = t; this.lastP.copy(P); this.lastF.copy(F); /* open for as long as a film camera's, whatever the frame rate: a 60 Hz screen joins its streaks end to end */ this.uShut.value = still ? 0 : Math.min(1, look.shutter.value / 24 / real) * this.blur; this.uStreak.value = still ? 0 : 1;
    this.movers.draw(r, scene, cam, this.then.value, Math.max(0, Math.min(0.13, real))); if (!still) { this.pFlow.run(r, this.flow); this.pFar[0].run(r, this.far1); this.pFar[1].run(r, this.far2); this.pFar[2].run(r, this.far3); this.pStreak.run(r, this.streak); }
    this.then.value.copy(this.m);
  }
  render(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, out: THREE.RenderTarget | null = null) {
    const c = this.cam, e = cam.matrixWorld.elements, th = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom; c.near.value = cam.near; c.far.value = cam.far; c.pos.value.setFromMatrixPosition(cam.matrixWorld); c.right.value.set(e[0], e[1], e[2]).multiplyScalar(th * cam.aspect); c.up.value.set(e[4], e[5], e[6]).multiplyScalar(th); c.fwd.value.set(-e[8], -e[9], -e[10]);
    { const L = G.sunDir.value as THREE.Vector3, x = L.x * e[0] + L.y * e[1] + L.z * e[2], y = (L.x * e[4] + L.y * e[5] + L.z * e[6]) * 0.8 + 0.3, l = Math.max(1, Math.hypot(x, y)); (G.pen.value as THREE.Vector2).set(x / l, y / l); }
    const s = this.v.copy(SKY.dir.value), face = s.dot(c.fwd.value); this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); s.multiplyScalar(500).add(c.pos.value).applyMatrix4(this.m); c.sun.value.set(s.x * 0.5 + 0.5, 0.5 - s.y * 0.5); const off = Math.max(Math.abs(s.x), Math.abs(s.y)); c.sunVis.value = Math.max(0, Math.min(1, (face - 0.1) * 2.5)) * Math.max(0, Math.min(1, 2.4 - off));
    // the renderer counts pictures by the browser's clock; we may draw several in one tick, or wait a minute between two
    (r as any)._nodes?.nodeFrame?.update();
    SEEN.water = SEEN.pools = false; r.setRenderTarget(this.scene);
    if (this.nooks.on) { // another place all of a sudden: the picture before knows nothing about it, so this one is drawn twice
      const P = c.pos.value as THREE.Vector3, F = c.fwd.value as THREE.Vector3; if (this.fresh || P.distanceToSquared(this.lastQ) > 9 || F.dot(this.lastG) < 0.8 * F.length() * this.lastG.length()) this.nooks.forget(); this.fresh = false; this.lastQ.copy(P); this.lastG.copy(F);
      if (!this.nooks.known) { r.render(scene, cam); this.nooks.run(r, this.m); r.setRenderTarget(this.scene); }
    }
    r.render(scene, cam); this.nooks.run(r, this.m); const wet = this.useWet && (SEEN.water || SEEN.pools); this.uWet.value = wet ? 1 : 0; if (wet) { this.vp.value.copy(this.m); this.pWet.run(r, this.wet); }
    this.pInk.run(r, this.lines); if (this.shade) this.air.run(r, this.shade);
    const wn = this.useWarp && this.warps ? this.warps.count : 0; this.uWarp.value = wn ? 1 : 0; if (wn) { r.setRenderTarget(this.warp); r.render(this.warps!.scene, cam); }
    this.pHalf.run(r, this.half); for (let i = 0; i < LV; i++) this.pDown[i].run(r, this.down[i]); for (let i = LV - 2; i >= 0; i--) this.pUp[i].run(r, this.up[i]);
    this.pVol.run(r, this.vol); if (look.god.value > 0.001) this.pShaft.run(r, this.shaft);
    if (look.aperture.value > 0.001) { this.pDof.run(r, this.dof0); this.pDofB.run(r, this.dof); }
    this.motion(r, scene, cam); this.pOut.run(r, out); r.setRenderTarget(null);
  }
}
void normalize;
