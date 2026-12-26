// The path a blade takes through a stretch of a clip, as a sheet to paint light on. Sampled from the movement itself, so the
// light is always exactly where the edge went, however few frames the screen draws.
import * as THREE from 'three/webgpu';
import { Fk, Pose, type Body } from '../anim/rig';
import { sampleClip, type Clip } from '../anim/clip';
import { floorOf } from '../anim/feet';
import { BLADE_LEN } from '../chars/blade';

export interface Sweep { geo: THREE.BufferGeometry; /** clip time -> how much of the path is behind the blade, 0..1 */ at(t: number): number; /** metres the edge travels */ len: number }
const mem = new Map<string, Sweep>(), N = 56, ROWS = 4;
/** the blade's ends in the hand's own space (see Blade) */
const O = new THREE.Vector3(-0.078, -0.028, 0.012), D = new THREE.Vector3(-Math.sin(0.42), 0, Math.cos(0.42)), UP = new THREE.Vector3(0, 0.075, 0);
export function sweep(body: Body, c: Clip, a: number, z: number, inner = 0.2): Sweep {
  const key = c.name + a + '|' + z + '|' + body.hipH; const had = mem.get(key); if (had) return had;
  const fk = new Fk(body), P = new Pose(), H = body.hipH, lift = floorOf(c, body, (t, q) => sampleClip(c, t, q, H, false)), o = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3(), tips: THREE.Vector3[] = [], base: THREE.Vector3[] = [], S = [0];
  for (let i = 0; i <= N; i++) { sampleClip(c, a + ((z - a) * i) / N, P, H, false); P.p.y -= lift; P.p.x = P.p.z = 0; fk.run(P); fk.pos('handR', o); fk.rot('handR', q); base.push(v.copy(O).addScaledVector(D, 0.10).applyQuaternion(q).add(o).clone()); tips.push(v.copy(O).addScaledVector(D, BLADE_LEN).add(UP).applyQuaternion(q).add(o).clone()); if (i) S.push(S[i - 1] + tips[i].distanceTo(tips[i - 1])); }
  const L = S[N] || 1, pos: number[] = [], uv: number[] = [], ix: number[] = [], out: number[] = [], tang: number[] = [], w = ROWS + 1, T = new THREE.Vector3(), B = new THREE.Vector3(); for (let i = 0; i <= N; i++) for (let k = 0; k <= ROWS; k++) { const f = k / ROWS; T.subVectors(tips[Math.min(N, i + 1)], tips[Math.max(0, i - 1)]).normalize(); B.subVectors(tips[i], base[i]).normalize(); tang.push(T.x, T.y, T.z); out.push(B.x, B.y, B.z); v.lerpVectors(base[i], tips[i], inner + (1 - inner) * f); pos.push(v.x, v.y, v.z); uv.push(S[i] / L, f); } for (let i = 0; i < N; i++) for (let k = 0; k < ROWS; k++) { const j = i * w + k; ix.push(j, j + 1, j + w, j + 1, j + w + 1, j + w); }
  // `normal` holds the way the blade points and `tang` the way it travels, so the stroke can keep some width when it is seen edge-on
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(out, 3)); geo.setAttribute('tang', new THREE.Float32BufferAttribute(tang, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
  const r: Sweep = { geo, len: L, at: (t) => { const x = Math.min(N, Math.max(0, ((t - a) / (z - a)) * N)), i = Math.min(N - 1, Math.floor(x)); return (S[i] + (S[i + 1] - S[i]) * (x - i)) / L; } }; mem.set(key, r); return r;
}
