// Two sun cascades that follow the action: a sharp one around the fight, a wide one for the place.
import * as THREE from 'three/webgpu';
import { Fn, If, common, vec2, vec3, vec4, float, texture, normalWorld, min, max, abs, mix, smoothstep, sqrt, floor, dot } from './tsl';
import { nz } from './noise';
import { U } from './env'; import { shared } from './keep';
/** What throws a shadow; and, of that, what never moves. */
export const SHADOW_LAYER = 1, STILL_LAYER = 2; /** Outlines: nobody misses them in a puddle. */ export const INK_LAYER = 3;
const mat: any = shared(new THREE.NodeMaterial()); mat.isShadowPassMaterial = true; mat.name = 'shadow'; mat.colorNode = vec4(0, 0, 0, 1); mat.fog = false; mat.lights = false;
/** Picks how finely the scenery is drawn for the next picture (`Place.lighten`). */ export type Detail = ((eye: THREE.Vector3 | null, out: number) => void) | null;
class Cascade {
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200); rt: THREE.RenderTarget; depth: THREE.DepthTexture; m = common(new THREE.Matrix4()); texel = common(0);
  constructor(public size: number, public res: number) {
    this.depth = new THREE.DepthTexture(res, res); this.depth.compareFunction = THREE.LessEqualCompare; this.depth.minFilter = this.depth.magFilter = THREE.LinearFilter; this.depth.type = THREE.UnsignedShortType; // steps of 3 mm, for half the memory. Never FloatType: iPhones cannot filter float pictures, so three then leaves out this map's sampler and every lit surface is refused
    this.rt = new THREE.RenderTarget(res, res, { count: 0 as any }); this.rt.depthTexture = this.depth; this.cam.layers.set(SHADOW_LAYER);
  }
  place(focus: THREE.Vector3, dir: THREE.Vector3) {
    const c = this.cam, s = this.size; c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 220;
    const up = Math.abs(dir.y) > .97 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    c.position.copy(focus).addScaledVector(dir, 110); c.up.copy(up); c.lookAt(focus); c.updateMatrixWorld();
    // snap to texels so edges do not swim
    const t = 2 * s / this.res, v = focus.clone().applyMatrix4(c.matrixWorldInverse), r = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion);
    const o = new THREE.Vector3(), a = o.dot(r); void a; const px = c.position.dot(r), py = c.position.dot(u); void v;
    c.position.addScaledVector(r, Math.round(px / t) * t - px).addScaledVector(u, Math.round(py / t) * t - py); c.updateMatrixWorld(); c.updateProjectionMatrix();
    (this.texel as any).value = t;
  }
  commit(gl: boolean) {
    // clip -> texture space; WebGPU depth is already 0..1, and three turns a rendered picture the right way up for WebGL by itself
    const b = gl ? new THREE.Matrix4().set(.5, 0, 0, .5, 0, -.5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1) : new THREE.Matrix4().set(.5, 0, 0, .5, 0, -.5, 0, .5, 0, 0, 1, 0, 0, 0, 0, 1);
    (this.m as any).value.copy(b).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse);
  }
}
export class SunShadow {
  near: Cascade; far: Cascade; frame = 0; enabled = true; amount = common(1); private taps: number;
  every = 3; /** The wide map holds only what never moves, and is drawn again only when it must be. */ still = false; stale = true; private at0 = new THREE.Vector3(1e9, 0, 0); private dir0 = new THREE.Vector3(); private age = 0;
  constructor(q: { near: number; far: number; taps: number }) { if (q.far < 1100) { this.every = 4; this.still = true; } this.near = new Cascade(13, q.near); this.far = new Cascade(62, q.far); if (this.still) this.far.cam.layers.set(STILL_LAYER); this.taps = q.taps; }
  render(r: THREE.WebGPURenderer, scene: THREE.Scene, focus: THREE.Vector3, camPos: THREE.Vector3, detail: Detail = null) {
    const dir = (U.sunDir as any).value as THREE.Vector3, gl = !(r.backend as any).isWebGPUBackend; const old = scene.overrideMaterial, bg = scene.background; scene.overrideMaterial = mat; scene.background = null;
    const prev = r.getRenderTarget(), mrtN = r.getMRT(); r.setMRT(null);
    const toCam = focus.clone().sub(camPos).setY(0); const lead = toCam.lengthSq() > .01 ? toCam.normalize() : toCam;
    const wide = focus.clone().addScaledVector(lead, 26), due = this.stale || this.frame % this.every === (this.every > 1 ? 1 : 0) /* not in the same picture as a new mirror */ && (!this.still || this.at0.distanceToSquared(wide) > 20 || this.dir0.dot(dir) < .99997 || this.age > 150); this.age++;
    for (const c of due ? [this.near, this.far] : [this.near]) { c.cam.coordinateSystem = r.coordinateSystem; c.place(c === this.near ? focus.clone().addScaledVector(lead, 2.5) : wide, dir); c.commit(gl); detail?.(null, 2 * c.size / c.res * (c === this.near ? .9 : .4)); r.setRenderTarget(c.rt); r.render(scene, c.cam); }
    if (due) { this.at0.copy(wide); this.dir0.copy(dir); this.stale = false; this.age = 0; }
    this.frame++; scene.overrideMaterial = old; scene.background = bg; r.setRenderTarget(prev); r.setMRT(mrtN);
  }
  /** One hardware-filtered tap per cascade; used by the air. */
  tap = Fn(([p]: any) => {
    const a = (this.near.m as any).mul(vec4(p, 1)).xyz.toVar(), v = float(1).toVar();
    If(max(abs(a.x.sub(.5)), abs(a.y.sub(.5))).lessThan(.49), () => { v.assign(texture(this.near.depth, a.xy).level(0).compare(a.z.sub(.0006))); }).Else(() => { const b = (this.far.m as any).mul(vec4(p, 1)).xyz.toVar(); If(max(abs(b.x.sub(.5)), abs(b.y.sub(.5))).lessThan(.49), () => { v.assign(texture(this.far.depth, b.xy).level(0).compare(b.z.sub(.001))); }); });
    return v;
  });
  /** For the corners of small things: four filtered looks round about, and nothing to step off from. */
  corner(p: any) { return Fn(() => {
    const a = (this.near.m as any).mul(vec4(p, 1)).xyz.toVar(), v = float(1).toVar(), at = (c: Cascade, q: any, r: number, off: number) => { const s = float(0).toVar(); for (const [x, y] of [[-.4, -1], [1, -.4], [.4, 1], [-1, .4]]) s.addAssign(texture(c.depth, q.xy.add(vec2(x, y).mul(r / c.res))).level(0).compare(q.z.sub(off))); return s.mul(.25); };
    If(max(abs(a.x.sub(.5)), abs(a.y.sub(.5))).lessThan(.46), () => { v.assign(at(this.near, a, 1.5, .0006)); }).Else(() => { const b = (this.far.m as any).mul(vec4(p, 1)).xyz.toVar(), ib = max(abs(b.x.sub(.5)), abs(b.y.sub(.5))).toVar(); If(ib.lessThan(.495), () => { v.assign(mix(at(this.far, b, .8, .0012), 1, smoothstep(.44, .495, ib))); }); });
    v.assign(mix(float(1), v, this.amount)); If(U.cloudSh.greaterThan(0), () => { v.mulAssign(this.cloud(p)); }); return v;
  })(); }
  /** What drifting clouds leave of the sun. */
  private cloud(p: any) { return mix(float(1), smoothstep(.36, .60, nz(p.xz.mul(.0085).add(vec2(U.time.mul(.0032), U.time.mul(.0013)))).level(0).r), U.cloudSh); }
  /** A tent of 3, 5 or 7 texels from 4, 9 or 16 filtered looks (after Castano, The Witness). Edges come out smooth and hold still. */
  private tent(depth: any, res: number, q: any, z: any, n: number) {
    const u = q.mul(res).toVar(), b = floor(u.add(.5)).toVar(), s = u.add(.5).sub(b).toVar(), o = b.sub(.5).div(res).toVar(), S = float(0).toVar();
    const [w, d, sum]: [any[], any[], number] = n < 9 ? [[s.mul(-2).add(3), s.mul(2).add(1)], [s.negate().add(2), s, 0], 16] : n < 16 ? [[s.mul(-3).add(4), vec2(7), s.mul(3).add(1)], [s.mul(-2).add(3), s.add(3), s], 144] : [[s.mul(-5).add(6), s.mul(-11).add(28), s.mul(11).add(17), s.mul(5).add(1)], [s.mul(-4).add(5), s.mul(-4).add(16), s.mul(7).add(5), s], 2704];
    const at = n < 9 ? [-1, 1] : n < 16 ? [-2, 0, 2] : [-3, -1, 1, 3]; const W = w.map(x => x.toVar()), D = at.map((k, i) => d[i].div(W[i]).add(k).toVar());
    for (let i = 0; i < at.length; i++) for (let j = 0; j < at.length; j++) S.addAssign(texture(depth, o.add(vec2(D[i].x, D[j].y).div(res))).level(0).compare(z).mul(W[i].x).mul(W[j].y));
    return S.div(sum);
  }
  /** Sun visibility at a surface. `lit`: whether the sun can reach it at all; where it cannot, nothing is looked up and the answer is 0. Each point asks one map, and both only where the sharp one hands over to the wide one. */
  at(p: any, n: any, lit: any = null, most = 99) {
    const taps = Math.min(this.taps, most);
    return Fn(() => {
      const v = float(lit ? 0 : 1).toVar(), look = () => {
        const nl = dot(n, U.sunDir), slant = sqrt(max(float(1).sub(nl.mul(nl)), .02)).toVar(); // step off the surface by exactly what the kernel could dip under it
        const pa = (this.near.m as any).mul(vec4(p.add(n.mul((this.near.texel as any).mul(slant.mul(3.7).add(.4)).add(.004))), 1)).xyz.toVar(), ia = max(abs(pa.x.sub(.5)), abs(pa.y.sub(.5))).toVar(), A = float(1).toVar(), B = float(1).toVar();
        If(ia.lessThan(.49), () => { A.assign(this.tent(this.near.depth, this.near.res, pa.xy, pa.z.sub(.0004), taps)); });
        If(ia.greaterThan(.43), () => {
          const pb = (this.far.m as any).mul(vec4(p.add(n.mul((this.far.texel as any).mul(slant.mul(2.8).add(.3)).add(.01))), 1)).xyz.toVar(), ib = max(abs(pb.x.sub(.5)), abs(pb.y.sub(.5))).toVar();
          If(ib.lessThan(.495), () => { B.assign(mix(this.tent(this.far.depth, this.far.res, pb.xy, pb.z.sub(.0011), 4), 1, smoothstep(.44, .495, ib))); });
        });
        v.assign(mix(float(1), mix(A, B, smoothstep(.43, .49, ia)), this.amount));
      };
      if (lit) If(lit, look); else look();
      If(U.cloudSh.greaterThan(0), () => { v.mulAssign(this.cloud(p)); });
      return v;
    })();
  }
}
