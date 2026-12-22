// Two sun cascades that follow the action: a sharp one around the fight, a wide one for the place.
import * as THREE from 'three/webgpu';
import { Fn, uniform, vec2, vec3, vec4, float, texture, normalWorld, min, max, abs, mix, smoothstep, screenCoordinate, cos, sin, sqrt, Loop, int, select, dot } from './tsl';
import { ign, nz } from './noise';
import { U } from './env';
export const SHADOW_LAYER = 1;
const mat: any = new THREE.NodeMaterial(); mat.isShadowPassMaterial = true; mat.name = 'shadow'; mat.colorNode = vec4(0, 0, 0, 1); mat.fog = false; mat.lights = false;
class Cascade {
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200); rt: THREE.RenderTarget; depth: THREE.DepthTexture; m = uniform(new THREE.Matrix4()); texel = uniform(0);
  constructor(public size: number, public res: number) {
    this.depth = new THREE.DepthTexture(res, res); this.depth.compareFunction = THREE.LessEqualCompare; this.depth.minFilter = this.depth.magFilter = THREE.LinearFilter; this.depth.type = THREE.FloatType;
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
  near: Cascade; far: Cascade; frame = 0; enabled = true; amount = uniform(1); private taps: number;
  every = 3;
  constructor(q: { near: number; far: number; taps: number }) { if (q.far < 1100) this.every = 5; this.near = new Cascade(13, q.near); this.far = new Cascade(62, q.far); this.taps = q.taps; }
  render(r: THREE.WebGPURenderer, scene: THREE.Scene, focus: THREE.Vector3, camPos: THREE.Vector3) {
    const dir = (U.sunDir as any).value as THREE.Vector3, gl = !(r.backend as any).isWebGPUBackend; const old = scene.overrideMaterial, bg = scene.background; scene.overrideMaterial = mat; scene.background = null;
    const prev = r.getRenderTarget(), mrtN = r.getMRT(); r.setMRT(null);
    const toCam = focus.clone().sub(camPos).setY(0); const lead = toCam.lengthSq() > .01 ? toCam.normalize() : toCam;
    for (const [c, every, ahead] of [[this.near, 1, 2.5], [this.far, this.every, 26]] as [Cascade, number, number][]) {
      if (this.frame % every) continue; c.cam.coordinateSystem = r.coordinateSystem; c.place(focus.clone().addScaledVector(lead, ahead), dir); c.commit(gl); r.setRenderTarget(c.rt); r.render(scene, c.cam);
    }
    this.frame++; scene.overrideMaterial = old; scene.background = bg; r.setRenderTarget(prev); r.setMRT(mrtN);
  }
  /** One hardware-filtered tap per cascade; used by the air. */
  tap = Fn(([p]: any) => {
    const a = (this.near.m as any).mul(vec4(p, 1)).xyz, b = (this.far.m as any).mul(vec4(p, 1)).xyz;
    const ia = max(abs(a.x.sub(.5)), abs(a.y.sub(.5))), ib = max(abs(b.x.sub(.5)), abs(b.y.sub(.5)));
    const sa = texture(this.near.depth, a.xy).level(0).compare(a.z.sub(.0006)), sb = texture(this.far.depth, b.xy).level(0).compare(b.z.sub(.001));
    return select(ia.lessThan(.49), sa, select(ib.lessThan(.49), sb, float(1)));
  });
  /** Soft sun visibility at a surface. */
  at(p: any, n: any, soft: any = float(1)) {
    const taps = this.taps;
    return Fn(() => {
      const ph = ign(screenCoordinate.xy).mul(.5).add(.6).toVar(); // a mostly still kernel: the toon ramp turns noise into dots
      const nl = dot(n, U.sunDir), slant = sqrt(max(float(1).sub(nl.mul(nl)), .02)).toVar(); // step off the surface by exactly what the kernel could dip under it
      const pa = (this.near.m as any).mul(vec4(p.add(n.mul((this.near.texel as any).mul(slant.mul(3.7).add(.4)).add(.004))), 1)).xyz.toVar(), pb = (this.far.m as any).mul(vec4(p.add(n.mul((this.far.texel as any).mul(slant.mul(2.8).add(.3)).add(.01))), 1)).xyz.toVar();
      const ia = max(abs(pa.x.sub(.5)), abs(pa.y.sub(.5))), ib = max(abs(pb.x.sub(.5)), abs(pb.y.sub(.5)));
      const sa = float(0).toVar(), sb = float(0).toVar();
      for (let i = 0; i < taps; i++) {
        const a = ph.add(i * 2.39996), r = Math.sqrt((i + .5) / taps); const o = vec2(cos(a), sin(a)).mul(r);
        sa.addAssign(texture(this.near.depth, pa.xy.add(o.mul(soft).mul(2.6 / this.near.res))).level(0).compare(pa.z.sub(.0004)));
        if (i < Math.max(3, taps >> 1)) sb.addAssign(texture(this.far.depth, pb.xy.add(o.mul(1.7 / this.far.res))).level(0).compare(pb.z.sub(.0011)));
      }
      const A = sa.div(taps), B = mix(sb.div(Math.max(3, taps >> 1)), 1, smoothstep(.44, .495, ib));
      const cloud = smoothstep(.36, .60, nz(p.xz.mul(.0085).add(vec2(U.time.mul(.0032), U.time.mul(.0013)))).r); return mix(float(1), mix(A, B, smoothstep(.43, .49, ia)), this.amount).mul(mix(float(1), cloud, U.cloudSh));
    })();
  }
}
