// The air itself. Mist is not a colour laid over what is far away: it is lit. It glows towards the sun, it is dark where a hill, a roof or a
// tree keeps the sun off, so light stands in it as beams; under open sky it is pale, in a lane between houses it is not; round a lamp it burns.
// One walk per point of a small picture: a dozen steps from the lens to whatever is seen, close together near by and further apart later on.
// At every step the shadow maps say whether the sun gets there, the map of the open sky how much sky, the lamplight map how much of that.
// Neighbouring points take their steps at sixteen different places, and the mean over each four by four of them has neither grain nor bands.
// What is written is what has to be added to the finished surfaces, and how much of them still comes through. Every surface already carries
// the plain mist of its distance (cel.ts, `hazed`); that part is only given its light here, not laid on twice.
// (after Wronski 2014, "Volumetric Fog", and Patry 2021, "Real-Time Samurai Cinema"; walked per point because WebGL2 cannot fill a block of air)
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Fn, Loop, abs, exp, float, floor, length, max, min, mix, mod, pow, saturate, screenCoordinate, select, smoothstep, sqrt, step, dot, texture, uniform, uv, vec2, vec4, vec3, type N } from './tsl';
import { G, poolTex } from './globals';
import { noise } from './noise';
import { A as SKY, faroff, horizon, reaches, shine } from './sky';
import { land, skyAt } from './daylight';
import type { SunShade } from './shade';

const every = <X>(v: X): N => (uniform(v) as N).setGroup((TSL as any).renderGroup), picture = () => new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
/** how far the walk goes, m. Beyond that lies only the plain mist */ export const REACH = 150;
interface Lens { fwd: N; right: N; up: N; pos: N; near: N; far: N }

export class Air {
  on = true; private raw = picture(); private done = picture(); private walk?: THREE.QuadMesh; private fill: THREE.QuadMesh; private maps: unknown = null; private steps = uniform(14, 'int') as N; private size = every(new THREE.Vector2(4, 4)); /** 1 when there is a picture to take from */ private have = every(0); private div = 4;
  constructor(private tS: THREE.Texture, private c: Lens, private viewZ: (q: N) => N, private rayAt: (q: N) => N) {
    // four by four neighbours together have looked everywhere. Only those that end at about the same distance are counted
    this.fill = this.quad(Fn(() => {
      const S = this.raw.texture, size = this.size, b = floor(uv().mul(size)).toVar(), z0 = viewZ(this.snap(b.add(0.5).div(size))).toVar(), s = vec4(0).toVar(), w = float(0).toVar();
      Loop(16, ({ i }: any) => { const q = b.add(vec2(float(i.mod(4)), float(i.div(4)))).sub(1).clamp(vec2(0), size.sub(1)).add(0.5).div(size).toVar(), z = viewZ(this.snap(q)), k = smoothstep(0.35, 0.06, abs(z.sub(z0)).div(min(z, z0).add(0.5))).add(0.003).toVar(); s.addAssign(texture(S, q, float(0)).mul(k)); w.addAssign(k); });
      return s.div(w);
    })(), 'air-fill');
  }
  private quad(n: N, name: string) { const m = new THREE.NodeMaterial(); m.name = name; (m as any).fragmentNode = n; m.depthTest = m.depthWrite = false; return new THREE.QuadMesh(m); }
  /** the point of the big picture a small one stands for */ private snap(q: N): N { const full = vec2(texture(this.tS).size(0)); return floor(q.mul(full)).add(0.5).div(full); }
  /** (made when the shadow maps are there) */
  private make(shade: SunShade) {
    const { c, viewZ, rayAt } = this;
    return this.quad(Fn(() => {
      const q = this.snap(uv()).toVar(), z = viewZ(q).toVar(), ray = rayAt(q).toVar(), len = length(ray).toVar(), D = ray.div(len).toVar(), end = min(z.mul(len), REACH).toVar(), pt = floor(screenCoordinate.xy), j = mod(pt.x.add(pt.y), 4).mul(4).add(mod(pt.x, 4)).add(0.5).div(16).toVar(), plain = horizon(D).mul(G.fogTint).toVar();
      // towards the sun one sees in the sky mist is bright, away from it dull. (Its shadows fall as all others do: with the light of the place)
      const beam = shine(D).toVar();
      // what a surface shows already is mist as if light came to it from everywhere (`plain`), and the sky down there has just this colour: both are given the difference
      const add = vec3(0).toVar(), clear = float(1).toVar(), /* what the plain mist has let through so far */ left = float(1).toVar(), was = float(0).toVar(), n = float(this.steps), sum = float(0).toVar();
      Loop(this.steps, ({ i }: any) => {
        const next = end.mul(pow(float(i).add(1).div(n), 1.6)).toVar(), step = next.sub(was).toVar(), s = was.add(step.mul(j)).toVar(), P = c.pos.add(D.mul(s)).toVar();
        // how thick it is here: it lies in the hollows, in drifting banks whose tops rise and fall
        const drift = P.xz.add(vec2(P.y.mul(0.6), P.y.mul(-0.4))).sub(G.wind.xz.mul(G.time.mul(0.55))).toVar(), bank = smoothstep(0.32, 0.68, noise(drift.mul(0.021), float(0)).r.mul(0.62).add(noise(drift.mul(0.067).add(vec2(G.time.mul(0.004), 0.3)), float(0)).r.mul(0.38))).toVar();
        const up = P.y.sub(land(P)).sub(G.air.y.add(bank.sub(0.5).mul(G.air.z).mul(G.air.w))), low = exp(max(up, 0).div(max(G.air.z, 0.05)).negate()), mist = G.air.x.mul(smoothstep(1.5, 8, s)).mul(low).mul(mix(float(1), bank.mul(1.8), G.air.w)).mul(G.fogMix).toVar();
        // the plain mist of the surfaces, from where it begins
        const thick = G.fog.x.mul(exp(max(P.y.sub(G.fog.w), 0).mul(G.fog.z).negate())).mul(G.fogMix), pass = exp(max(next.sub(max(was, G.fog.y)), 0).mul(thick).negate()).toVar();
        const sky = skyAt(P).toVar(), seen = shade.seen(P).toVar();
        // lamps that stand still
        const T = texture(poolTex, P.xz.sub(G.pool.xy).mul(G.pool.zw), float(0)).toVar(), high = T.a.div(max(T.r, 1e-4)).toVar(), dy = high.sub(P.y), win = saturate(float(1).sub(dy.mul(dy).div(49))), lamp = G.poolCol.mul(T.r.mul(G.poolK).mul(win.mul(win)).mul(high.lessThan(G.poolTop).select(float(0.05), float(0)))).toVar();
        // a part of its light comes from the sun, the rest from as much of the sky as is open here
        const lit = plain.mul(sky.mul(0.7).add(0.3).mul(G.airDark.oneMinus()).add(seen.mul(G.airDark))).add(beam.mul(seen).mul(reaches(P))).add(lamp).toVar();
        // the plain mist gets its light; the banks have both their own body and their own light
        add.addAssign(clear.mul(left).mul(pass.oneMinus()).mul(lit.sub(plain))); sum.addAssign(seen.mul(step));
        const gone = float(1).sub(exp(mist.mul(step).negate())).toVar(); add.addAssign(clear.mul(gone).mul(lit.mul(1.1).add(G.aroundCol.mul(sky).mul(0.25))));
        clear.mulAssign(gone.oneMinus()); left.mulAssign(pass); was.assign(next);
      });
      // further out nobody asks the shadow maps any more: as much sun as the way had so far, evened out, down to the hills and the sky behind them
      const on = select(z.greaterThan(700), float(500), z.mul(len)).sub(REACH).max(0), k = max(D.y.mul(G.fog.z), 1e-5), body = float(1).sub(exp(k.mul(on).negate())).div(k), last = exp(G.fog.x.mul(exp(max(c.pos.y.add(D.y.mul(REACH)).sub(G.fog.w), 0).mul(G.fog.z).negate())).mul(body).mul(G.fogMix).negate()), sunny = mix(float(1), sum.div(max(end, 0.1)), 0.6);
      add.addAssign(clear.mul(left).mul(last.oneMinus()).mul(plain.mul(sunny.sub(1).mul(G.airDark)).add(beam.mul(sunny).mul(faroff()))));
      return vec4(add, clear);
    })(), 'air');
  }
  /** steps on the way, and how much smaller than the picture */ quality(steps: number, div: number) { this.on = steps > 0; this.steps.value = Math.max(1, steps); this.div = div; if (!this.on) this.have.value = 0; }
  setSize(w: number, h: number) { const a = Math.max(2, Math.ceil(w / this.div)), b = Math.max(2, Math.ceil(h / this.div)); this.raw.setSize(a, b); this.done.setSize(a, b); this.size.value.set(a, b); this.have.value = 0; }
  run(r: THREE.WebGPURenderer, shade: SunShade) {
    const maps = shade.maps; if (!this.on || !maps) { this.have.value = 0; return; } if (this.maps !== maps[0]) { this.maps = maps[0]; (this.walk?.material as THREE.Material | undefined)?.dispose(); this.walk = this.make(shade); }
    r.setRenderTarget(this.raw); this.walk!.render(r); r.setRenderTarget(this.done); this.fill.render(r); this.have.value = 1;
  }
  /** what the air adds at this point of the picture (rgb), and how much of what lies behind it comes through (a). `z` = how far away that is */
  at(q: N, z: N): N {
    const size = this.size, t = q.mul(size).sub(0.5).toVar(), b = floor(t).toVar(), f = t.sub(b).toVar(), s = vec4(0).toVar(), w = float(0).toVar();
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = b.add(vec2(x, y)).clamp(vec2(0), size.sub(1)).add(0.5).div(size).toVar(), zz = this.viewZ(this.snap(p)).toVar(), k = (x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus()).add(0.01).mul(smoothstep(0.30, 0.04, abs(zz.sub(z)).div(min(zz, z).add(0.4))).add(0.002)).toVar(); s.addAssign(texture(this.done.texture, p, float(0)).mul(k)); w.addAssign(k); }
    // the dead sun is a hole in the sky: mist never fills it
    const D = this.rayAt(q), m = saturate(dot(D, SKY.dir).div(length(D))), hole = smoothstep(1.10, 0.98, sqrt(m.oneMinus().mul(2)).div(SKY.a.w)).mul(SKY.b.y).mul(step(700, z)).mul(0.85), v = s.div(w); return mix(vec4(0, 0, 0, 1), vec4(v.rgb.mul(hole.oneMinus()), v.a), this.have);
  }
}
