// The world upside down, for still water and wet streets.
import * as THREE from 'three/webgpu'; import { texture, mrt, output } from './tsl'; import { U } from './env'; import { sane } from './noise'; import { mirrorTex } from './paint'; import type { Pipeline } from './pipeline';
const mk = () => { const t = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); t.texture.name = 'output'; return t; };
export class Mirror {
  rt = mk(); private rtB = mk(); private tex = texture(this.rt.texture); cam = new THREE.PerspectiveCamera(); on = false; hide: THREE.Object3D[] = []; every = 1; private n = 0; private from = new THREE.Vector3(1e9, 0, 0); private way = new THREE.Vector3(); private wide = 0; private only = mrt({ output }); // each surface also declares normals; here only its colour is kept
  constructor(public k: number) { mirrorTex.node = (p: any, lod: any) => sane(this.tex.sample(p).level(lod).rgb); }
  render(p: Pipeline) {
    (mirrorTex.on as any).value = this.on && this.k > 0 ? 1 : 0; if (!this.on || this.k <= 0) return; const y = (U.waterY as any).value as number, src = p.cam;
    // not every frame needs a new one: the shaders look each point up where this picture has it. A cut or a jerk of the eye does.
    const eye = src.getWorldPosition(new THREE.Vector3()), look = src.getWorldDirection(new THREE.Vector3()); if (this.n % this.every && eye.distanceToSquared(this.from) < .3 && look.dot(this.way) > .99 && Math.abs(src.fov - this.wide) < 3) { this.n++; return; } this.n = 1; this.from.copy(eye); this.way.copy(look); this.wide = src.fov;
    const W = Math.max(8, Math.round(p.W * this.k)), H = Math.max(8, Math.round(p.H * this.k)); const t = this.rtB; this.rtB = this.rt; this.rt = t; if (t.width !== W || t.height !== H) t.setSize(W, H); (mirrorTex.size as any).value.set(W, H); // wet walls in the mirror read last frame's mirror
    const c = this.cam; c.fov = src.fov; c.aspect = src.aspect; c.near = src.near; c.far = src.far; c.zoom = src.zoom; c.coordinateSystem = p.r.coordinateSystem; c.updateProjectionMatrix(); c.layers.mask = src.layers.mask;
    const pos = eye.clone(), dir = look.clone(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(src.getWorldQuaternion(new THREE.Quaternion())); pos.y = 2 * y - pos.y; dir.y *= -1; up.y *= -1; c.position.copy(pos); c.up.copy(up); c.lookAt(pos.clone().add(dir)); c.updateMatrixWorld();
    // looking up through the surface: cut the world off at the water with an oblique near plane
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + .015).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = c.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); const gpu = (p.r.backend as any).isWebGPUBackend; cp.multiplyScalar((gpu ? 1 : 2) / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + (gpu ? 0 : 1); e[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const hid = this.hide.filter(o => o.visible); hid.forEach(o => o.visible = false); const r = p.r, v = (U.camPos as any).value, sv = v.clone(); v.copy(pos); r.setMRT(this.only); r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.render(p.scene, c); r.setMRT(null); this.tex.value = this.rt.texture; (mirrorTex.mat as any).value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); v.copy(sv); hid.forEach(o => o.visible = true);
  }
}
