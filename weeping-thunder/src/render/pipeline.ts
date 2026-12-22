// The frame: shadows -> mirror -> main (colour + normals/id/depth) -> occlusion & air at half size -> resolve (occlusion,
// rim light, ink, fog) -> effects over it -> bloom -> focus -> finish (grade, impact frames, grain).
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uniform, texture, uv, mix, smoothstep, saturate, max, min, abs, dot, normalize, length, pow, exp, step, screenCoordinate, cos, sin, sqrt, Loop, int, floor, fract, select, mrt, output, atan, clamp, sign, log2, normalView, positionView } from './tsl';
import { U, lights } from './env'; import { SunShadow } from './shadow'; import { airAt } from './lit'; import { sane, ign, nz, hash12, brush } from './noise'; import { ID } from './toon';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export const QUALITY: Record<Quality, { px: number; msaa: number; near: number; far: number; taps: number; ao: number; steps: number; bloom: number; grass: number; lights: number; half: number; mirror: number }> = {
  low: { px: .62e6, msaa: 0, near: 1024, far: 1024, taps: 5, ao: 0, steps: 0, bloom: 4, grass: .3, lights: 4, half: .5, mirror: .3 },
  medium: { px: 1.0e6, msaa: 4, near: 1536, far: 1024, taps: 6, ao: 6, steps: 8, bloom: 5, grass: .55, lights: 5, half: .4, mirror: .4 },
  high: { px: 2.1e6, msaa: 4, near: 2048, far: 2048, taps: 9, ao: 9, steps: 14, bloom: 6, grass: 1, lights: 8, half: .5, mirror: .5 },
  ultra: { px: 3.7e6, msaa: 4, near: 3072, far: 2048, taps: 12, ao: 14, steps: 22, bloom: 6, grass: 1.4, lights: 8, half: .5, mirror: .75 },
};
const HF = THREE.HalfFloatType;
const rt = (o: any = {}) => { const t = new THREE.RenderTarget(4, 4, { type: HF, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, ...o }); t.texture.name = 'output'; return t; };
const quadMat = (n: any, blend?: any) => { const m: any = new THREE.NodeMaterial(); m.fragmentNode = n; m.depthTest = m.depthWrite = false; if (blend) { m.blending = blend; m.transparent = true; } return m; };
export class Pipeline {
  main: THREE.RenderTarget; half = rt(); halfB = rt(); hdr = rt(); dist = rt(); dof = rt(); chain: THREE.RenderTarget[] = [];
  shadow: SunShadow; q: any; fx = new THREE.Scene(); distort = new THREE.Scene(); scale = 1; W = 0; H = 0;
  u = {
    exposure: uniform(.6), bloom: uniform(.5), bloomTh: uniform(2.1), sat: uniform(1.06), con: uniform(1.04), lift: uniform(new THREE.Color(0x0a0e20)), gain: uniform(new THREE.Color(0xffffff)), tint: uniform(new THREE.Color(0xffffff)), vig: uniform(.32), grain: uniform(.03),
    ca: uniform(0), radial: uniform(0), radC: uniform(new THREE.Vector2(.5, .5)), impact: uniform(0), impactA: uniform(new THREE.Color(0xffffff)), impactB: uniform(new THREE.Color(0x05030a)), lines: uniform(0), fade: uniform(0), fadeCol: uniform(new THREE.Color(0)), desat: uniform(0), sepia: uniform(0),
    focus: uniform(6), focusR: uniform(3), dof: uniform(0), ao: uniform(1), ink: uniform(.55), hurt: uniform(0), debug: uniform(0), warp: uniform(0),
  };
  private quad = new (THREE.QuadMesh as any)(); private mats: any = {}; private dofOn = false; mirror: { render(p: Pipeline): void } | null = null; preFrame: (() => void)[] = [];
  constructor(public r: THREE.WebGPURenderer, public scene: THREE.Scene, public cam: THREE.PerspectiveCamera, public quality: Quality) {
    this.q = QUALITY[quality]; lights.max = this.q.lights; this.shadow = new SunShadow(this.q);
    this.main = new THREE.RenderTarget(4, 4, { count: 2, type: HF, samples: this.q.msaa, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter } as any); this.main.textures[0].name = 'output'; this.main.textures[1].name = 'aux'; this.main.textures[1].minFilter = this.main.textures[1].magFilter = THREE.NearestFilter;
    this.fx.matrixWorldAutoUpdate = true; for (let i = 0; i < this.q.bloom; i++) this.chain.push(rt()); this.build();
  }
  get aux() { return this.main.textures[1]; }
  viewPos(u: any, d: any) { return vec3(u.x.mul(2).sub(1).mul((U.projInfo as any).x), u.y.oneMinus().mul(2).sub(1).mul((U.projInfo as any).y), -1).mul(d); }
  private build() {
    const Q = this.q, col = this.main.textures[0], aux = this.main.textures[1], u = this.u, M = this.mats, sh = this.shadow;
    const A = (p: any) => texture(aux, p).level(0), px = vec2(1).div(U.res);
    const nrmOf = (a: any) => { const xy = a.xy; return vec3(xy, sqrt(max(float(1).sub(dot(xy, xy)), .0001))); };
    // --- half: rgb = light caught by the air, a = occlusion
    M.half = quadMat(Fn(() => {
      const p = uv().toVar(), a = A(p).toVar(), d = a.w.toVar(), P = this.viewPos(p, d).toVar(), n = nrmOf(a).toVar(); const r0 = ign(screenCoordinate.xy).toVar();
      const occ = float(0).toVar();
      if (Q.ao) {
        const R = float(.75), rs = R.div(d).div((U.projInfo as any).y).mul(.5).clamp(.004, .16);
        for (let i = 0; i < Q.ao; i++) {
          const k = (i + .5) / Q.ao, an = r0.mul(6.2832).add(i * 2.39996), o = vec2(cos(an).mul((U.projInfo as any).y).div((U.projInfo as any).x), sin(an)).mul(rs.mul(Math.sqrt(k) * .95 + .05)); const uv2 = p.add(o); const b = A(uv2); const v = this.viewPos(uv2, b.w).sub(P); const vv = dot(v, v);
          occ.addAssign(max(0, dot(v, n).sub(d.mul(.0035).add(.012))).div(vv.add(.02)).mul(smoothstep(R.mul(R), 0, vv)).mul(R));
        }
        occ.assign(saturate(occ.mul(1.9 / Q.ao)).mul(smoothstep(70, 30, d)));
      }
      const wd = (U.viewInv as any).mul(vec4(this.viewPos(p, 1), 0)).xyz.toVar(), vis = float(0).toVar(), air = vec3(0).toVar(), dist = min(length(wd).mul(d), 60).toVar(), rd = normalize(wd).toVar();
      if (Q.steps) {
        const s = Q.steps, L = min(dist, 46).toVar(), dt = L.div(s);
        Loop({ start: int(0), end: int(s), type: 'int', condition: '<' }, ({ i }: any) => { const t = float(i).add(r0).mul(dt); const q = (U.camPos as any).add(rd.mul(t)).toVar(); const den = q.y.sub(U.fogBase).mul(U.fogFall).negate().clamp(-5, 2).exp(); vis.addAssign(sh.tap(q).mul(den)); });
        const c = dot(rd, U.sunDir), ph = pow(saturate(c.mul(.5).add(.5)), 5).mul(1.35).add(.12); air.addAssign(U.fogSun.mul(vis.mul(dt)).mul(ph).mul(U.rays).mul(U.fogDen).mul(.4).mul(U.sunPow));
      }
      // lamps glow in the damp: light integrated along the ray in closed form
      Loop({ start: int(0), end: int(U.lightN), type: 'int', condition: '<' }, ({ i }: any) => {
        const lp = (U.lightPos as any).element(i), lc = (U.lightCol as any).element(i), q = lp.xyz.sub(U.camPos), b = dot(q, rd), h2 = max(dot(q, q).sub(b.mul(b)), .0025), h = sqrt(h2);
        const I = atan(dist.sub(b).div(h)).sub(atan(b.negate().div(h))).div(h); air.addAssign(lc.rgb.mul(max(I, 0)).mul(.011).mul(saturate(float(1).sub(h.div(lp.w)))).mul(U.fogDen.mul(18).add(.25).min(1.4)));
      });
      return vec4(air, float(1).sub(occ));
    })());
    const blur = (src: any, dir: [number, number]) => quadMat(Fn(() => {
      const p = uv().toVar(), a = A(p).toVar(), o = vec2(dir[0], dir[1]).mul(px).mul(1 / this.q.half), s = vec4(0).toVar(), w = float(0).toVar();
      for (let i = -3; i <= 3; i++) { const q = p.add(o.mul(i)); const b = A(q), k = exp(abs(b.w.sub(a.w)).mul(-22).div(a.w.mul(.2).add(1))).mul(Math.exp(-i * i / 7)).add(1e-4); s.addAssign(texture(src, q).level(0).mul(k)); w.addAssign(k); }
      return s.div(w);
    })());
    M.blurX = blur(this.half.texture, [1, 0]); M.blurY = blur(this.halfB.texture, [0, 1]);
    // --- resolve
    M.resolve = quadMat(Fn(() => {
      const p = uv().toVar(), c = texture(col, p).level(0).toVar(), a = A(p).toVar(), d = a.w.toVar(), h = texture(this.half.texture, p).level(0).toVar(), n = nrmOf(a).toVar(), id = a.z.toVar();
      const isC = smoothstep(.55, .7, id).toVar(), sky = step(2000, d).toVar(), rgb = c.rgb.toVar();
      const occ = mix(1, h.a, u.ao.mul(mix(float(1), float(.45), isC))); rgb.mulAssign(mix(U.shadeTint.mul(.35).add(.12), vec3(1), occ.mul(occ.mul(.35).add(.65))));
      // ink: silhouettes and creases, thinner and paler with distance, broken like a dry pen
      const w = px.mul(clamp(float(1.5).sub(d.mul(.012)), .8, 1.5)); const L = A(p.sub(vec2(w.x, 0))), R = A(p.add(vec2(w.x, 0))), T = A(p.sub(vec2(0, w.y))), B = A(p.add(vec2(0, w.y)));
      const iz = float(1).div(d), lap = abs(float(1).div(L.w).add(float(1).div(R.w)).sub(iz.mul(2))).add(abs(float(1).div(T.w).add(float(1).div(B.w)).sub(iz.mul(2)))).mul(d);
      const cr = abs(L.xy.sub(R.xy)).add(abs(T.xy.sub(B.xy))); const fol = float(1).sub(smoothstep(.02, .12, abs(id.sub(ID.foliage)))).add(float(1).sub(smoothstep(.02, .12, abs(id.sub(ID.water)))));
      const e = smoothstep(.02, .075, lap).mul(.9).max(smoothstep(.55, 1.35, cr.x.add(cr.y)).mul(.7)).mul(saturate(float(1).sub(fol))).mul(float(1).sub(isC)).mul(smoothstep(85, 14, d)).mul(nz(p.mul(U.res).div(210)).g.mul(.6).add(.6));
      rgb.mulAssign(mix(vec3(1), mix(U.shadeTint, vec3(.2), .5).mul(.32), saturate(e.mul(u.ink))));
      // rim: where a figure ends against something further off, light catches the edge
      const rw = clamp(float(.019).div(d).div((U.projInfo as any).y).mul(.5), .0012, .012), sv = normalize((U.view as any).mul(vec4(U.sunDir, 0)).xyz); const rd2 = normalize(n.xy.add(sv.xy.mul(.35)).add(1e-4)); const o = vec2(rd2.x, rd2.y.negate()).mul(vec2(rw.mul((U.projInfo as any).y).div((U.projInfo as any).x), rw));
      const far = A(p.add(o)).w; const rim = smoothstep(.12, .3, far.sub(d)).mul(isC).mul(smoothstep(.25, .75, length(n.xy))).mul(smoothstep(-.15, .75, dot(normalize(n.xy.add(1e-4)), normalize(sv.xy.add(1e-4))))).mul(sv.z.negate().mul(.5).add(.5).mul(.8).add(.2));
      const lum = dot(rgb, vec3(.3, .6, .1)); rgb.addAssign(U.rimCol.mul(U.rimPow).mul(rim).mul(rgb.div(lum.add(.05)).mul(.45).add(.22)).mul(mix(float(1), float(.55), smoothstep(.72, .78, id).mul(float(1).sub(smoothstep(.8, .9, id))))));
      const W = (U.viewInv as any).mul(vec4(this.viewPos(p, d.min(900)), 1)).xyz; const f = airAt(W, U.camPos).toVar(); rgb.assign(mix(rgb, f.rgb, f.a.mul(float(1).sub(sky)))); rgb.addAssign(h.rgb);
      return vec4(sane(rgb), 1);
    })());
    // --- bloom
    const down = (src: any, first: boolean) => { const t = uniform(new THREE.Vector2()); const m = quadMat(Fn(() => {
      const p = uv(), s = vec4(0).toVar(); const o: [number, number, number][] = [[0, 0, .125], [-2, -2, .03125], [2, -2, .03125], [-2, 2, .03125], [2, 2, .03125], [0, -2, .0625], [0, 2, .0625], [-2, 0, .0625], [2, 0, .0625], [-1, -1, .125], [1, -1, .125], [-1, 1, .125], [1, 1, .125]]; const wS = float(0).toVar();
      for (const [x, y, w] of o) { const c = texture(src, p.add(vec2(x, y).mul(t))).level(0).rgb.toVar(); if (first) { const l = max(c.r, max(c.g, c.b)).toVar(); c.assign(select(l.lessThan(5000), c, vec3(0))); l.assign(max(c.r, max(c.g, c.b))); const k = smoothstep(u.bloomTh.mul(.75), u.bloomTh.mul(1.6), l); c.mulAssign(k); const ww = float(w).div(l.mul(.12).add(1)); s.addAssign(vec4(c.min(30).mul(ww), 0)); wS.addAssign(ww); } else { s.addAssign(vec4(c.mul(w), 0)); wS.addAssign(w); } }
      return vec4(s.rgb.div(wS), 1);
    })()); m.t = t; return m; };
    const up = (src: any) => { const t = uniform(new THREE.Vector2()); const m = quadMat(Fn(() => { const p = uv(), s = vec3(0).toVar(); for (const [x, y, w] of [[-1, -1, 1], [0, -1, 2], [1, -1, 1], [-1, 0, 2], [0, 0, 4], [1, 0, 2], [-1, 1, 1], [0, 1, 2], [1, 1, 1]]) s.addAssign(texture(src, p.add(vec2(x, y).mul(t).mul(1.15))).level(0).rgb.mul(w / 16)); return vec4(s.mul(.82), 1); })(), THREE.AdditiveBlending); m.t = t; return m; };
    M.down = this.chain.map((_, i) => down(i ? this.chain[i - 1].texture : this.hdr.texture, i === 0)); M.up = this.chain.slice(1).map(c => up(c.texture));
    // --- focus
    const coc = (d: any) => clamp(d.sub(u.focus).div(u.focusR), -1, 1).mul(smoothstep(0, .25, abs(d.sub(u.focus)).div(u.focusR)));
    M.dof = quadMat(Fn(() => {
      const p = uv().toVar(), d0 = A(p).w.min(900), c0 = coc(d0).toVar(), s = vec4(texture(this.hdr.texture, p).level(0).rgb, 1).toVar(), an = ign(screenCoordinate.xy).mul(6.2832); const mx = abs(c0).toVar();
      for (let i = 0; i < 26; i++) { const r = Math.sqrt((i + .5) / 26), th = an.mul(.25).add(i * 2.39996); const o = vec2(cos(th).mul((U.projInfo as any).y).div((U.projInfo as any).x), sin(th)).mul(r * .013); const q = p.add(o); const c = abs(coc(A(q).w.min(900))).toVar(); const near = step(A(q).w, d0); const k = smoothstep(r - .15, r + .1, mix(min(c, abs(c0).mul(1.6)), c, near)); const x = texture(this.hdr.texture, q).level(0).rgb.toVar(); const b = k.mul(max(x.r, max(x.g, x.b)).mul(.35).add(1)); s.addAssign(vec4(x.mul(b), b)); mx.assign(max(mx, k.mul(c).mul(near))); }
      return vec4(s.rgb.div(s.a), mx);
    })());
    // --- finish
    const gt = (x: any) => { const P = 1, a = 1.02, m = .22, l = .38, c = 1.28; const l0 = (P - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a * P / (P - S1); const w0 = float(1).sub(smoothstep(0, m, x)), w2 = step(m + l0, x), w1 = float(1).sub(w0).sub(w2); const TT = pow(x.div(m).max(1e-5), vec3(c)).mul(m), S = float(P).sub(exp(x.sub(S0).mul(-C2 / P)).mul(P - S1)), LL = x.sub(m).mul(a).add(m); return TT.mul(w0).add(LL.mul(w1)).add(S.mul(w2)); };
    M.final = (dofOn: boolean) => quadMat(Fn(() => {
      const p = uv().toVar(), asp = (U.projInfo as any).x.div((U.projInfo as any).y); const dv = texture(this.dist.texture, p).level(0).xy; p.addAssign(dv); const wv = vec2(sin(p.y.mul(26).add(U.realTime.mul(1.6))), cos(p.x.mul(22).add(U.realTime.mul(1.3)))).mul(u.warp.mul(.004)); p.addAssign(wv);
      const cv = p.sub(u.radC).toVar(); const S = (q: any) => { const s = texture(this.hdr.texture, q).level(0).rgb; if (!dofOn) return s; const b = texture(this.dof.texture, q).level(0); return mix(s, b.rgb, smoothstep(.06, .3, b.a).mul(u.dof)); };
      const ca = u.ca.mul(.009).mul(length(cv).add(.15)); const c = vec3(S(p.add(cv.mul(ca))).r, S(p).g, S(p.sub(cv.mul(ca))).b).toVar();
      const rb = vec3(0).toVar(), j = ign(screenCoordinate.xy); for (let i = 1; i <= 6; i++) rb.addAssign(texture(this.hdr.texture, p.sub(cv.mul(u.radial.mul(.16).mul(float(i).add(j).div(6.5))))).level(0).rgb); c.assign(mix(c, rb.div(6), saturate(u.radial.mul(2)).mul(smoothstep(.06, .45, length(cv.mul(vec2(asp, 1)))))));
      const bl = texture(this.chain[0].texture, p).level(0).rgb; c.addAssign(bl.mul(u.bloom)); c.mulAssign(u.exposure);
      // tone: filmic per channel, pulled back toward the true hue so strong colours stay strong
      const pk = max(c.r, max(c.g, c.b)).max(1e-4), t1 = gt(c), t2 = c.div(pk).mul(gt(vec3(pk)).x); const t = mix(t1, t2, .42).toVar();
      const l = dot(t, vec3(.2126, .7152, .0722)).toVar(); t.assign(mix(vec3(l), t, u.sat.mul(float(1).sub(u.desat)))); t.addAssign(u.lift.mul(float(1).sub(l)).mul(float(1).sub(l))); t.mulAssign(mix(vec3(1), u.gain, l)); t.mulAssign(u.tint);
      t.assign(mix(t, vec3(1.08, .9, .68).mul(pow(l, .92)).add(vec3(.03, .015, .0)), u.sepia));
      const s = pow(saturate(t), vec3(1 / 2.2)).toVar(); s.assign(mix(s, s.mul(s).mul(float(3).sub(s.mul(2))), u.con.sub(1).mul(2))); 
      const q = uv().sub(.5); s.mulAssign(float(1).sub(u.vig.mul(smoothstep(.25, .95, length(q.mul(vec2(1.15, 1)))).mul(1.1)))); s.assign(mix(s, vec3(.55, .02, .04), u.hurt.mul(smoothstep(.3, .85, length(q))).mul(.65)));
      // drawn speed lines
      const pol = vec2(atan(cv.y, cv.x.mul(asp)).mul(9), length(cv)); const ln = smoothstep(.62, .8, nz(vec2(pol.x.mul(.11), floor(U.realTime.mul(24)).mul(.37))).g).mul(smoothstep(float(.62).sub(u.lines.mul(.32)), .8, length(cv.mul(vec2(1.15, 1))))).mul(u.lines); s.assign(mix(s, vec3(1), saturate(ln).mul(.85)));
      // impact frame: the picture becomes two inks for a few frames
      const k = dot(pow(s, vec3(1.0)), vec3(.35, .5, .15)).add(brush(uv().mul(vec2(asp, 1)).mul(1.7)).b.sub(.5).mul(.12)); const two = mix(u.impactB, u.impactA, smoothstep(.36, .42, k)); s.assign(mix(s, two, u.impact));
      s.addAssign(hash12(screenCoordinate.xy.add(fract(U.realTime).mul(171))).sub(.5).mul(u.grain)); s.assign(mix(s, u.fadeCol, u.fade));
      const dbg = texture(aux, uv()).level(0); return vec4(select(u.debug.greaterThan(2.5), vec3(dbg.w.div(30)), select(u.debug.greaterThan(1.5), vec3(texture(this.half.texture, uv()).a), select(u.debug.greaterThan(.5), dbg.xyz.mul(.5).add(.5), s))), 1);
    })());
    M.finalA = M.final(false); M.finalB = M.final(true);
    this.blank.material = quadMat(vec4(0, 0, 0, 0));
  }
  private blank = new (THREE.QuadMesh as any)();
  resize(w: number, h: number, dpr: number) {
    const s = Math.min(dpr, Math.sqrt(this.q.px / (w * h))) * this.scale; const W = Math.max(8, Math.round(w * s)), H = Math.max(8, Math.round(h * s)); if (W === this.W && H === this.H) return; this.W = W; this.H = H;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.main.setSize(W, H); this.hdr.setSize(W, H); const hw = Math.ceil(W * this.q.half), hh = Math.ceil(H * this.q.half); this.half.setSize(hw, hh); this.halfB.setSize(hw, hh); this.dist.setSize(W >> 1, H >> 1); this.dof.setSize(W >> 1, H >> 1);
    let a = W, b = H; this.chain.forEach((c, i) => { this.mats.down[i].t.value.set(1 / a, 1 / b); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); c.setSize(a, b); if (i) this.mats.up[i - 1].t.value.set(1 / a, 1 / b); });
    (U.res as any).value.set(W, H); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  syncCamera(c: THREE.PerspectiveCamera = this.cam) {
    c.updateMatrixWorld(); (U.camPos as any).value.setFromMatrixPosition(c.matrixWorld); c.getWorldDirection((U.camFwd as any).value); (U.view as any).value.copy(c.matrixWorldInverse); (U.viewInv as any).value.copy(c.matrixWorld); const t = Math.tan(c.fov * Math.PI / 360) / c.zoom; (U.projInfo as any).value.set(t * c.aspect, t, 0, 0);
  }
  private draw(m: any, t: THREE.RenderTarget | null) { this.r.setRenderTarget(t); this.quad.material = m; this.quad.render(this.r); }
  mrtNode = mrt({ output, aux: vec4(normalView.xy, 0, positionView.z.negate()) });
  render(focus: THREE.Vector3) {
    const r = this.r, M = this.mats; this.syncCamera(); r.autoClear = true; for (const f of this.preFrame) f();
    this.scene.updateMatrixWorld(); this.shadow.render(r, this.scene, focus, (U.camPos as any).value); if (this.mirror) this.mirror.render(this);
    r.setClearColor(0x000000, 1); r.setMRT(this.mrtNode); r.setRenderTarget(this.main); r.render(this.scene, this.cam); r.setMRT(null);
    this.draw(M.half, this.half); this.draw(M.blurX, this.halfB); this.draw(M.blurY, this.half); this.draw(M.resolve, this.hdr);
    r.autoClear = false; if (this.fx.children.length) { r.setRenderTarget(this.hdr); r.render(this.fx, this.cam); } r.autoClear = true;
    r.setClearColor(0x000000, 0); r.setRenderTarget(this.dist); if (this.distort.children.some(c => c.visible)) { r.render(this.distort, this.cam); this.hadDist = true; } else if (this.hadDist) { this.blank.render(r); this.hadDist = false; } r.setClearColor(0x000000, 1);
    for (let i = 0; i < this.chain.length; i++) this.draw(M.down[i], this.chain[i]); r.autoClear = false; for (let i = this.chain.length - 1; i > 0; i--) this.draw(M.up[i - 1], this.chain[i - 1]); r.autoClear = true;
    this.dofOn = (this.u.dof as any).value > .01; if (this.dofOn) this.draw(M.dof, this.dof); this.draw(this.dofOn ? M.finalB : M.finalA, null);
  }
  private hadDist = true;
}
void sign; void log2; void fract;
