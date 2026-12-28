// What an open shutter does. Whatever moves while it is open leaves a streak along its path. People, giants, blades and
// cloth are drawn a second time, small, as nothing but speed; everything else only moves because the camera does, and the
// depth picture tells us how. `post.ts` turns the two into streaks.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Fn, attribute, mix, modelViewMatrix, positionLocal, uniform, vec3, vec4, type N } from './tsl';
import { folkIn } from '../world/lod';
const T = TSL as any, was: N = T.positionPrevious;

/** the layer of things that move by themselves */ export const MOVERS = 5;
/** let these leave streaks of their own */
export function movers(...roots: THREE.Object3D[]) { for (const r of roots) r.traverse((o: any) => { if (o.isMesh && !/_ink|glass|halo|overlay/.test(o.name) && !o.material?.transparent) o.layers.enable(MOVERS); }); }

/** a material that puts its vertices somewhere itself has to tell the speed picture too, or it would seem to jump there from its rest pose */
export const told = (place: N): N => Fn((_: any, b: any) => { const from = positionLocal.toVar(), to = vec3(place).toVar(); if (b.needsPreviousData()) was.addAssign(to.sub(from)); return to; })();

const before = new WeakMap<THREE.Object3D, THREE.Matrix4>();
class SpeedNode extends (THREE as any).Node {
  static get type() { return 'SpeedNode'; }
  now = uniform(new THREE.Matrix4()) as N; then = uniform(new THREE.Matrix4()) as N; root = uniform(new THREE.Matrix4()) as N; /** 1 = it was picked up and put down somewhere else, or has not been drawn for a while */ jump = uniform(0) as N; /** nothing honest goes further than this between two pictures, m */ far = 2;
  constructor() { super('vec4'); const s = this as any; s.updateBeforeType = s.updateType = s.updateAfterType = 'object'; }
  updateBefore({ object }: any) { const p = object.geometry.attributes.prev; if (p && !before.has(object)) { p.array.set(object.geometry.attributes.position.array); p.needsUpdate = true; } }
  update({ object }: any) {
    const was = before.get(object), now = object.matrixWorld, skin = object.isSkinnedMesh && object.bindMode === 'attached', a = (was ?? now).elements, b = now.elements; /* a skin's last place is already told in the world: only its bones moved it */ this.root.value.copy(was && !skin ? was : now);
    let j = !was || Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]) > this.far || a[8] * b[8] + a[9] * b[9] + a[10] * b[10] < 0.55 * Math.hypot(b[8], b[9], b[10]) * Math.hypot(a[8], a[9], a[10]) ? 1 : 0; const P = object.geometry.attributes, p = P.prev?.array, q = P.position.array; if (p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > this.far) j = 1; if (object.userData.fresh) { j = 1; object.userData.fresh = false; } this.jump.value = j;
  }
  updateAfter({ object }: any) { const m = before.get(object); if (m) m.copy(object.matrixWorld); else before.set(object, object.matrixWorld.clone()); const p = object.geometry.attributes.prev; if (p) { p.array.set(object.geometry.attributes.position.array); p.needsUpdate = true; } }
  setup(b: any) {
    const p0: N = mix(b.geometry.hasAttribute('prev') ? attribute('prev', 'vec3') : was, positionLocal, this.jump), a = this.now.mul(modelViewMatrix).mul(positionLocal), z = this.then.mul(this.root).mul(p0), d = a.xy.div(a.w).sub(z.xy.div(z.w));
    return vec4(d.x.mul(0.5), d.y.mul(-0.5), a.w, 1);
  }
}

/** draws the movers as speed: xy = how far each point travelled since the last picture (in parts of the picture), z = how far away it is */
export class Movers {
  private node = new SpeedNode() as any; private mat = new THREE.NodeMaterial(); private mrt: any; private black = new THREE.Color(0); private keep = new THREE.Color();
  target = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false });
  constructor() { this.target.texture.name = 'velocity'; const m = this.mat as any; m.name = 'speed'; m.lights = false; m.fog = false; m.side = THREE.DoubleSide; m.colorNode = vec3(0);
    // the library forgets that a face in the last picture wore an expression too: a shut eye or an open mouth would count as movement and smear the face for as long as it lasts
    const place = m.setupPosition; m.setupPosition = function (this: any, b: any) { const g = b.geometry, morphs = g.morphAttributes; if (!morphs.position || !b.needsPreviousData()) return place.call(this, b); T.morphReference(b.object); was.addAssign(positionLocal.sub(T.positionGeometry)); g.morphAttributes = {}; try { return place.call(this, b); } finally { g.morphAttributes = morphs; } };
    this.mrt = T.mrt({ velocity: this.node }); }
  /** `then` = last picture's projection x view, `dt` = how long ago that was */
  draw(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, then: THREE.Matrix4, dt: number) {
    this.node.far = 0.4 + 48 * dt;
    this.node.now.value.copy(cam.projectionMatrix); this.node.then.value.copy(then); const k = cam.layers.mask, a = r.getClearAlpha(); r.getClearColor(this.keep as any); cam.layers.set(MOVERS); r.setClearColor(this.black, 0); r.setMRT(this.mrt); (scene as any).overrideMaterial = this.mat; r.setRenderTarget(this.target);
    const back = folkIn(1); try { r.render(scene, cam); } finally { back(); (scene as any).overrideMaterial = null; r.setMRT(null as any); cam.layers.mask = k; r.setClearColor(this.keep, a); }
  }
}
