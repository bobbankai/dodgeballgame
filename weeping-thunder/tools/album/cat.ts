// Posed for the photograph only (tools/album.cjs): what he found when he went back and looked. The cat of the first village on a barrel beside the noodle woman's door, and a dish of its own.
import * as THREE from 'three/webgpu'; import { cat, Shape, REG } from '../../src/chars/props';
export async function pose(c: any) {
  const { g } = c, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z); await c.look({ place: 'l1', mood: 'rain', rain: .7, amb: null, music: null }); g.player.fig.show(false); g.cine = true;
  const B = V(-4.50, .765, -73.45), k = cat(), a = Math.PI / 2 - .30, f = V(Math.sin(a), 0, Math.cos(a)); k.position.copy(B).addScaledVector(f, -.085); k.rotation.y = a; k.scale.setScalar(1.12); k.userData.tick(1.1); g.scene.add(k); const d = dish(); d.position.copy(B).addScaledVector(f, .225).add(V(0, 0, 0)); d.rotation.y = a + .5; g.scene.add(d);
  g.cam.set({ from: B.clone().add(V(1.62, .36, 1.05)), to: B.clone().add(V(.02, .20, 0)), fov: 30, t: 1, hand: 0, raw: true });
}
/** Blue and white, with a small fish on it, and not for long. */
function dish() {
  const s = new Shape(), L = (p: number[][], c: number, r = REG.cloth) => s.add(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), 30), c, r); L([[0, .010], [.052, .010], [.078, .026], [.082, .027], [.080, .020], [.056, 0], [0, 0]], 0xe6e8ee); L([[.0725, .0250], [.0785, .0290], [.0815, .0290]], 0x2f56a8);
  s.add(new THREE.SphereGeometry(1, 20, 12), 0x9fb0c4, REG.cloth, { at: [-.006, .028, 0], scale: [.050, .013, .019] }); s.add(new THREE.SphereGeometry(1, 20, 12), 0xdfe6ea, REG.cloth, { at: [-.006, .0245, .002], scale: [.047, .012, .019] }); const t = new THREE.ConeGeometry(.018, .030, 3); s.add(t, 0x8798b0, REG.cloth, { at: [.052, .031, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, .35] }); s.add(new THREE.SphereGeometry(.0032, 8, 6), 0x1a1a26, REG.line, { at: [-.040, .033, .012], ink: 0 }); return s.mesh();
}
