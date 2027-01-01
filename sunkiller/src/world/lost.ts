// A lantern somebody dropped. Touch it and it remembers a voice; then it goes home.
import * as THREE from 'three/webgpu';
import { PointLight } from '../render/globals';
import type { Fx } from '../vfx/fx';
import { makePiece, PIECES, pieceMesh, type Place } from './kit';
import type { Flames } from './lamp';
import { TAU, clamp, sstep } from '../core/math';

const cyl = (a: number, b: number, h: number, y: number, n = 8) => new THREE.CylinderGeometry(a, b, h, n).translate(0, y, 0);
/** a small brass hand lantern, 34 cm tall */
export function lanternPiece() {
  if (PIECES.has('lostlamp')) return; const B = '#8a6a35', D = '#4d3b22', parts: any[] = [{ g: cyl(0.10, 0.115, 0.035, 0.018, 10), color: D }, { g: cyl(0.085, 0.10, 0.02, 0.045, 10), color: B }, { g: cyl(0.02, 0.115, 0.055, 0.262, 10), color: B }, { g: cyl(0.12, 0.12, 0.012, 0.232, 10), color: D }, { g: cyl(0.016, 0.02, 0.03, 0.302, 8), color: B }, { g: new THREE.TorusGeometry(0.05, 0.007, 5, 14).translate(0, 0.35, 0), color: B }];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; parts.push({ g: new THREE.CylinderGeometry(0.006, 0.006, 0.18, 5).translate(Math.cos(a) * 0.088, 0.142, Math.sin(a) * 0.088), color: B }); } parts.push({ g: cyl(0.075, 0.075, 0.17, 0.142, 12), color: '#2b2f38' }); makePiece('lostlamp', parts);
}
export class Lost {
  p: THREE.Vector3; mesh: THREE.Group; state: 'dark' | 'lit' | 'rising' | 'gone' = 'dark'; private t = 0; private pt: PointLight; private fi: number; private y0: number; private seed: number; private acc = 0;
  constructor(public place: Place, public fx: Fx, public flames: Flames, public id: string, x: number, z: number, o: { y?: number; yaw?: number; tilt?: number } = {}) {
    lanternPiece(); this.p = new THREE.Vector3(x, o.y ?? place.ground(x, z), z); this.y0 = this.p.y; this.seed = x * 1.7 + z; this.mesh = pieceMesh('lostlamp'); this.mesh.position.copy(this.p); this.mesh.rotation.set(0, ((o.yaw ?? 40) * Math.PI) / 180, o.tilt ?? 0.32); place.group.add(this.mesh); this.pt = place.stage.lights.add({ color: new THREE.Color('#ffc27a'), intensity: 0.22, radius: 2.4, flicker: 0.3, glow: 0.5, on: true }); this.pt.pos.copy(this.p).setY(this.p.y + 0.3); this.fi = flames.add(this.at(), 0.10, 0.25); place.on.push((dt) => this.update(dt)); place.off.push(() => place.stage.lights.remove(this.pt));
  }
  private v = new THREE.Vector3(); private at() { return this.v.set(0, 0.10, 0).applyEuler(this.mesh.rotation).add(this.mesh.position); }
  /** it wakes */ light() { if (this.state !== 'dark') return; this.state = 'lit'; this.t = 0; const fx = this.fx, p = this.at().clone(), g = this.p.clone(); // quietly: the last of its light comes back to it from the ash around it, and it opens like a small flower
    fx.strand({ n: 12, p, r: [[0.5, 1.1], 0.02], y: [-0.35, 0.35], turns: [0.4, 0.9], life: [0.45, 0.8], tail: 0.26, w: 0.018, rush: 1, i: 0.9, stray: 0.14, color: ['#ffe0a0', '#ffc05a'] }); fx.mark({ kind: 'sun', p: g, r: 0.95, n: 0.9, life: 4.2, i: 0.75, delay: 0.25 }); fx.flare({ p, style: 'sun', spikes: 11, size: 0.5, life: 0.5, i: 0.75, delay: 0.55 }); fx.ring({ p: g.setY(g.y + 0.05), r: [0.1, 1.9], life: 1.3, i: 0.6, w: 0.05, n: 7, delay: 0.55 });
    fx.burst({ n: 20, p, r: 0.06, speed: [0.15, 0.8], life: [1.0, 2.6], size: [0.007, 0.016], color: '#ffd58a', bright: 4, grav: -0.35, drag: 1.2, swirl: 0.5, spr: 'ember', cool: 2, delay: [0.5, 0.9] }); }
  /** and goes */ rise() { this.state = 'rising'; this.t = 0; }
  /** already gone, before the player ever saw it */ hide() { this.state = 'gone'; this.mesh.visible = false; this.pt.on = false; this.flames.set(this.fi, 0); }
  update(dt: number) {
    if (this.state === 'gone') return; this.t += dt; const T = this.place.time, m = this.mesh; if (this.state === 'dark') { const k = 0.18 + 0.10 * Math.sin(T * 1.4 + this.seed) + 0.05 * Math.sin(T * 5.1 + this.seed); this.flames.set(this.fi, k); this.pt.intensity = 0.3 + k; return; }
    if (this.state === 'lit') { const k = sstep(0, 0.9, this.t); this.flames.set(this.fi, 0.25 + k * 0.9); this.pt.intensity = 0.35 + k * 1.5; this.pt.radius = 2.4 + k * 2.4; m.rotation.z += (0 - m.rotation.z) * Math.min(1, dt * 2.2 * k); const up = sstep(0.4, 2.6, this.t) * 0.55; m.position.y = this.y0 + up + Math.sin(T * 1.5 + this.seed) * 0.03 * k; }
    else { const h = this.t * this.t * 0.42 + this.t * 0.35; m.position.y = this.y0 + 0.55 + h; m.position.x = this.p.x + Math.sin(this.t * 0.7 + this.seed) * Math.min(1.6, this.t * 0.16); m.position.z = this.p.z + Math.cos(this.t * 0.6 + this.seed) * Math.min(1.6, this.t * 0.12); m.rotation.z = Math.sin(this.t * 1.4) * 0.12; const k = clamp((9 - this.t) / 3); this.pt.intensity = 1.9 * k; this.flames.set(this.fi, 1.15 * k); this.acc += dt * 9; while (this.acc > 1) { this.acc -= 1; this.fx.burst({ n: 1, p: this.at().clone(), r: 0.05, speed: [0.02, 0.2], life: [0.8, 2], size: [0.008, 0.016], color: '#ffd58a', bright: 3, grav: 0.4, drag: 0.8, spr: 'dot', cool: 1 }); } if (this.t > 9) this.hide(); }
    this.at(); this.flames.move(this.fi, this.v); this.pt.pos.copy(this.v).setY(this.v.y + 0.1);
  }
}
