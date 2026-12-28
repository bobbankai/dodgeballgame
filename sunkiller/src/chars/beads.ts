// Four letter beads on a cord. Start on the O and it is her name; start on the L and it is his.
import * as THREE from 'three/webgpu';
import { small } from '../world/lod';
import { CelMaterial, OutlineMaterial } from '../render/cel';
import type { Glow } from '../render/cel';
import { uniform, vec3, type N } from '../render/tsl';

export const LETTERS = ['O', 'R', 'L', 'I'] as const; export type Letter = (typeof LETTERS)[number];
const geo = (() => { let g: THREE.BufferGeometry | null = null; return () => { if (g) return g; // a cube with soft corners, a hole bored through x
  const q = new THREE.BoxGeometry(1, 1, 1, 8, 8, 8), P = q.attributes.position, n = q.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3(), r = 0.20; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P as any, i); c.copy(v).clampScalar(-0.5 + r, 0.5 - r); v.sub(c).normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(c); P.setXYZ(i, v.x, v.y, v.z); }
  const U = q.attributes.uv; for (let i = 0; i < P.count; i++) if (Math.floor(i / 81) !== 2) U.setXY(i, 0.04 + U.getX(i) * 0.03, 0.04 + U.getY(i) * 0.03); // the letter only on the side that looks away from the wrist: one word, once
  return (g = q); }; })();
const pics = new Map<string, THREE.Texture>();
function pic(l: string) { let t = pics.get(l); if (t) return t; const s = 256, c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d')!, g = x.createRadialGradient(s * 0.42, s * 0.36, 10, s / 2, s / 2, s * 0.8); g.addColorStop(0, '#fff8ea'); g.addColorStop(0.7, '#f3e0c0'); g.addColorStop(1, '#d9bd90'); x.fillStyle = g; x.fillRect(0, 0, s, s); x.strokeStyle = '#c9602c'; x.lineWidth = 9; x.beginPath(); x.arc(s / 2, s / 2, s * 0.415, 0, 7); x.stroke(); x.fillStyle = '#8a2f12'; x.font = `700 ${s * 0.60}px Cinzel, Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const m = x.measureText(l), h = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; x.fillText(l, s / 2, s / 2 + h); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; pics.set(l, t); return t; }
/** one bead, `s` metres across, its letter on top */
export class Bead { group = new THREE.Group(); lit = uniform(0) as N; constructor(public letter: Letter, public s = 0.0145) { const m = new CelMaterial({ kind: 'world', map: pic(letter), gloss: 0.55, rim: 1, detail: 0, emissive: ({ base }: any) => base.mul(vec3(1.0, 0.62, 0.22)).mul(this.lit.mul(2.6)) } as any), a = new THREE.Mesh(geo(), m), ink = new THREE.Mesh(geo(), new OutlineMaterial({ width: 1.1, data: false, color: '#3a1c0c' } as any)); a.castShadow = true; this.group.add(a, ink); this.group.scale.setScalar(s); for (const x of [a, ink]) x.frustumCulled = false; } }
/** the cord and the beads on it, for a wrist that points along +x */
export class Bracelet {
  group = new THREE.Group(); beads: Record<Letter, Bead>; turn = 0; private ring = new THREE.Group();
  /** `r` across the wrist, `r * flat` through it: a wrist is not round. Whoever wears it, looking down at her own wrist, reads O R L I */
  constructor(public r = 0.0245, s = 0.0145, flat = 0.72, glow?: Glow) {
    const cord = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0013, 6, 48).rotateY(Math.PI / 2).scale(1, flat, 1), new CelMaterial({ kind: 'world', color: '#b0452a', detail: 0.1 })); cord.castShadow = true; this.ring.add(cord); const B: any = {}; let a = 0; const step = (t: number) => (s * 1.06) / (r * Math.hypot(Math.cos(t), flat * Math.sin(t))), at = [0, 0, 0, 0]; a = step(0) / 2; at[1] = a; at[2] = -a; a += step(a); at[0] = a; at[3] = -a;
    LETTERS.forEach((l, i) => { const b = (B[l] = new Bead(l, s)), t = at[i], ny = Math.cos(t) / flat, nz = Math.sin(t); b.group.position.set(0, Math.cos(t) * r * flat, Math.sin(t) * r); b.group.rotation.set(Math.atan2(nz, ny), Math.PI / 2, 0); this.ring.add(b.group); }); this.beads = B; this.group.rotation.y = Math.PI; this.group.add(this.ring); void glow;
  }
  /** roll it round the wrist */ roll(a: number) { this.turn = a; this.ring.rotation.x = a; }
  wear(arm: THREE.Object3D, side: 'L' | 'R', x: number, y = 0, z = 0) { this.group.position.set(side === 'L' ? x : -x, y, z); arm.add(this.group); small(this.group, 0.03); return this; }
}
