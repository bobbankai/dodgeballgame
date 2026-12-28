// Everyone else. Each is loaded once, dressed (capes, scarves, lamps, lances) and lent out by name.
import { movers } from '../render/motion';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Actor } from './actor';
import { bodyCaps, ragged, scarfCloth } from './lior';
import { loadGlb, url } from '../core/assets';
import { Cloth } from '../anim/dynamics';
import { CelMaterial, OutlineMaterial } from '../render/cel';
import { noise } from '../render/noise';
import { Fn, abs, cameraPosition, dot, float, fract, mix, normalWorld, normalize, positionWorld, saturate, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4, type N } from '../render/tsl';

export type Who = 'hesper' | 'hespery' | 'vigil' | 'orli' | 'orli13' | 'liorc' | 'pim' | 'mother' | 'man' | 'woman' | 'oldwoman';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rgb = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };

// ── things they carry ──
interface Part { g: THREE.BufferGeometry; c: string }
/** several plain shapes in one mesh with an ink line */
export function made(parts: Part[], gloss = 0.35) {
  const L = parts.map(({ g, c }) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); const n = q.attributes.position.count, a = new Float32Array(n * 4), k = new THREE.Color(c); for (let i = 0; i < n; i++) { a[i * 4] = k.r; a[i * 4 + 1] = k.g; a[i * 4 + 2] = k.b; a[i * 4 + 3] = 1; } q.setAttribute('color', new THREE.BufferAttribute(a, 4)); return q; });
  const g = mergeGeometries(L)!, G = new THREE.Group(), m = new THREE.Mesh(g, (solidM ??= new Map()).get(gloss) ?? solidM.set(gloss, new CelMaterial({ kind: 'world', vc: true, gloss, detail: 0.15, rim: 1.0 })).get(gloss)!), ink = new THREE.Mesh(g, (inkM ??= new OutlineMaterial({ width: 1.1, data: false } as any))); m.castShadow = true; for (const x of [m, ink]) x.frustumCulled = false; G.add(m, ink); return G;
}
let solidM: Map<number, CelMaterial>, inkM: OutlineMaterial | undefined;
/** glass with a flame behind it. `k` is a uniform: 0 dark .. 1 lit */
export function glassLamp(g: THREE.BufferGeometry, col = '#ffb04a') { const k = uniform(0) as N, m = new THREE.NodeMaterial(); m.name = 'lampglass'; m.lights = false; (m as any).fog = false; m.fragmentNode = Fn(() => { const f = saturate(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld)))); return vec4(mix(vec3(0.05, 0.06, 0.08).add(vec3(0.12).mul(smoothstep(0.7, 0.95, f))), rgb(col).mul(1.2).add(rgb('#fff1cc').mul(f.mul(f)).mul(2.6)), k), 1); })(); const x = new THREE.Mesh(g, m); x.frustumCulled = false; return { mesh: x, k }; }
const cyl = (a: number, b: number, h: number, y: number, n = 10) => new THREE.CylinderGeometry(a, b, h, n).translate(0, y, 0);
export interface Staff { group: THREE.Group; lamp: N; tip: THREE.Object3D }
/** a lantern on a staff with a blade above it: the First Lantern's, or a soldier's plainer one */
export function lance(fine: boolean): Staff {
  const B = fine ? '#b98a3c' : '#7d6536', W = fine ? '#17161c' : '#3b2c22', D = '#4a3a20', S = fine ? '#c9d2de' : '#8d95a3', L = fine ? 1.15 : 1.0, P: Part[] = [{ g: cyl(0.016, 0.019, 1.62 + L * 0.1, 0.02, 10), c: W }, { g: new THREE.ConeGeometry(0.02, 0.12, 8).rotateX(Math.PI).translate(0, -0.88, 0), c: B }]; for (const y of [-0.55, 0.0, 0.42]) P.push({ g: cyl(0.023, 0.023, 0.05, y), c: B });
  const y0 = 0.92; P.push({ g: cyl(0.055, 0.03, 0.05, y0 - 0.02, 12), c: B }, { g: cyl(0.072, 0.072, 0.02, y0 + 0.01, 12), c: D }, { g: cyl(0.03, 0.078, 0.06, y0 + 0.26, 12), c: B }, { g: cyl(0.078, 0.078, 0.016, y0 + 0.225, 12), c: D }); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; P.push({ g: new THREE.CylinderGeometry(0.005, 0.005, 0.21, 5).translate(Math.cos(a) * 0.064, y0 + 0.12, Math.sin(a) * 0.064), c: B }); }
  if (fine) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.17 : 0.21; P.push({ g: new THREE.ConeGeometry(0.012, r - 0.08, 4).rotateZ(-Math.PI / 2).translate(0.08 + (r - 0.08) / 2, 0, 0).rotateZ(a).translate(0, y0 + 0.12, 0), c: B }); }
  const bl = new THREE.Shape(); const h = fine ? 0.62 : 0.40, w = fine ? 0.048 : 0.040; bl.moveTo(-0.014, 0); bl.quadraticCurveTo(-w, h * 0.28, -w * 0.72, h * 0.5); bl.quadraticCurveTo(-w * 0.4, h * 0.85, 0, h); bl.quadraticCurveTo(w * 0.4, h * 0.85, w * 0.72, h * 0.5); bl.quadraticCurveTo(w, h * 0.28, 0.014, 0); P.push({ g: new THREE.ExtrudeGeometry(bl, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 1, curveSegments: 6 }).translate(0, y0 + 0.29, -0.002), c: S });
  const group = made(P, 0.6), gl = glassLamp(cyl(0.052, 0.052, 0.19, y0 + 0.12, 12)); group.add(gl.mesh); gl.k.value = 1; const tip = new THREE.Object3D(); tip.position.set(0, y0 + 0.29 + h, 0); group.add(tip); return { group, lamp: gl.k, tip };
}
/** the small lamp Hesper has kept burning since that day */
export function beltLamp() { const B = '#a87c38', D = '#4d3b22', P: Part[] = [{ g: cyl(0.030, 0.034, 0.012, -0.088), c: D }, { g: cyl(0.010, 0.034, 0.024, -0.008), c: B }, { g: new THREE.TorusGeometry(0.014, 0.003, 5, 12).translate(0, 0.012, 0), c: B }]; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; P.push({ g: new THREE.CylinderGeometry(0.003, 0.003, 0.066, 4).translate(Math.cos(a) * 0.027, -0.05, Math.sin(a) * 0.027), c: B }); } const g = made(P, 0.6), l = glassLamp(cyl(0.022, 0.022, 0.062, -0.05)); g.add(l.mesh); l.k.value = 1; return { group: g, lamp: l.k }; }
/** put a thing in a hand the way a blade lies across a palm; `along` turns its long axis to where the blade would point */
export function hold(a: Actor, side: 'L' | 'R', o: THREE.Object3D, y = 0) { const s = side === 'R' ? -1 : 1, g = new THREE.Group(); g.position.set(s * 0.078, -0.028, 0.012); g.rotation.y = s * 0.42; o.rotation.x = Math.PI / 2; o.position.set(0, 0, y); g.add(o); movers(o); a.bone('hand' + side).add(g); return g; }

const Q = () => new THREE.Quaternion(), M = () => new THREE.Matrix4(), frame = (u: THREE.Vector3, w: THREE.Vector3) => { const y = u.clone().normalize(), z = w.clone().addScaledVector(y, -w.dot(y)).normalize(); return M().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z); };
/** carry the staff upright beside them, butt near the ground. `lean` tips it [ahead, outward] in degrees, `dir` says outright where it points [left, up, ahead]; null lets the arm go */
export function carry(a: Extra, o: { x?: number; y?: number; z?: number; lean?: [number, number]; dir?: [number, number, number]; w?: number; slide?: number } | null = {}) {
  if (!o || !a.lance) { delete a.hands.R; return; } const g = a.lance.group, s = g.parent!, k = a.body.hipH / 0.95; g.position.set(0, 0, o.slide ?? -0.14); const L = s.quaternion.clone().multiply(g.quaternion), up = V(0, 1, 0).applyQuaternion(L), [f, w] = o.lean ?? [3, 3], d = (o.dir ? V(...o.dir) : V(-Math.sin(w * 0.01745), 1, Math.sin(f * 0.01745))).normalize(), src = frame(up, V(-1, 0, 0)), dst = frame(d, V(0.28, 0, 1));
  const h = (a.hands.R ??= { pos: V(), w: 1 }); h.pos.set(o.x ?? -0.30, (o.y ?? 1.10) * k, o.z ?? 0.17); h.rot = Q().setFromRotationMatrix(dst.multiply(src.transpose())); h.w = o.w ?? 1; h.world = false; h.pole = V(-0.5, -1, -0.5); h.fingers = 'grip'; return h;
}

// ── what they wear ──
const capeCloth = (glow: any, trim: string) => new CelMaterial({ kind: 'char', side: THREE.DoubleSide, glow, hem: () => { const u: N = uv(); return [u.x, float(1).sub(u.x), float(1).sub(u.y)]; }, albedo: () => { const u: N = uv(), n = noise(u.mul(vec2(1.3, 1.6))).r, w = noise(u.mul(vec2(14, 14))).a, y = u.y, line = smoothstep(0.012, 0.004, abs(y.sub(0.955))).add(smoothstep(0.012, 0.004, abs(y.sub(0.90)))).min(1), k = abs(fract(u.x.mul(15)).sub(0.5)).mul(2), rays = smoothstep(0.09, 0.03, abs(y.sub(0.90).div(0.055).sub(k))).mul(step(0.90, y)).mul(step(y, 0.955)), edge = smoothstep(0.024, 0.016, u.x).add(smoothstep(0.976, 0.984, u.x)); return mix(mix(rgb('#0b0b11'), rgb('#272731'), n.mul(0.8).add(w.mul(0.25))), rgb(trim).mul(w.mul(0.5).add(0.72)), line.max(rays).max(edge).mul(0.92)); } });
/** a cape from shoulder to shoulder; `rows` × 6.6 cm long */
function cape(a: Actor, rows: number, trim: string) {
  a.root.updateMatrixWorld(true); const uc = a.bone('upperChest'), n = a.worldPos('neck'), L = a.worldPos('upperArmL'), hw = L.x - a.root.position.x + 0.012, wp = (b: THREE.Object3D, x: number, y: number, z: number) => b.worldToLocal(V(a.root.position.x + x, y, a.root.position.z + z)), arc: [number, number, number, THREE.Object3D][] = [], K = 11; for (let i = 0; i < K; i++) { const t = (i / (K - 1)) * 2 - 1, s = Math.abs(t), y = n.y - 0.022 - 0.030 * Math.pow(s, 1.6), z = 0.045 - 0.150 * Math.cos(t * 1.42); arc.push([-t * hw * (s > 0.8 ? 0.98 : 1), y, z, s > 0.62 ? a.bone('shoulder' + (t < 0 ? 'L' : 'R')) : uc]); }
  const c = new Cloth(K, rows, arc.map(([x, y, z, b]) => ({ bone: b, o: wp(b, x, y, z) })), 0.066, (r) => 1 + r * 0.075, bodyCaps(a, 0.96), V(0, 0, -0.12)); c.wind = 0.5; c.rise = -0.38; c.leash = 0.8; c.slope = 0.2; c.margin = 0.024; c.stiff = 1.5; a.addCloth(c, capeCloth(a.glow, trim), 1.1).name = 'cape'; return c;
}
/** what a coat below the belt needs to know: where its picture is in the body's, how long it is, and where it hangs from (x y z, and how much goes with the spine) */
interface CoatDef { rect: number[]; len: number; front: number[][]; back: number[][] }
const coatCloth = (glow: any, map: THREE.Texture, r: number[]) => new CelMaterial({ kind: 'char', side: THREE.DoubleSide, glow, hem: () => { const u: N = uv(); return [u.x, float(1).sub(u.x), float(1.03).sub(u.y.add(ragged(u).mul(0.5)))]; }, albedo: () => texture(map, uv().mul(vec2(r[2], r[3])).add(vec2(r[0], r[1]))).rgb, mask: (() => { const u: N = uv(); return u.y.add(ragged(u).mul(0.5)).lessThan(1.03); })() });
/** the front and the back of a soldier's coat, from the belt to under the knee */
function coat(a: Actor, o: CoatDef, map: THREE.Texture) {
  a.root.updateMatrixWorld(true); const R = a.root.position, hip = a.bone('hips'), sp = a.bone('spine'), at = (b: THREE.Object3D, p: number[]) => b.worldToLocal(V(R.x + p[0], R.y + p[1], R.z + p[2])), knee = (s: string) => { const b = a.bone('lowerLeg' + s); return { a: b, b, r: 0.062, oa: V(0, 0.03, 0.045), ob: V(0, -0.05, 0.040), A: V(), B: V() }; }, caps = [...bodyCaps(a, 1.08), knee('L'), knee('R')], n = 9, L = o.len / (n - 1);
  return [o.front, o.back].map((P, s) => { const c = new Cloth(P.length, n, P.map((p) => ({ bone: hip, o: at(hip, p), more: [{ bone: hip, o: at(hip, p), w: 1 - p[3] }, { bone: sp, o: at(sp, p), w: p[3] }] })), L, (r) => 1 + r * 0.035, caps, V(0, 0, s ? -0.16 : 0.16), 1, [2, 3], { fold: (u, v) => 0.0085 * Math.min(1, 0.25 + v * 1.3) * Math.cos(6.283 * (3.5 * u + 0.12 * Math.sin(v * 5 + s * 2) + s * 0.3)) }); c.wind = 0.6; c.rise = 0.05; c.margin = 0.016; c.stiff = 1.3; a.addCloth(c, coatCloth(a.glow, map, o.rect), 1.0).name = 'coat' + s; return c; });
}
/** two loose ends of a scarf down the back */
function scarf(a: Actor, k: number, len: [number, number], z = -0.10) { a.root.updateMatrixWorld(true); const nk = a.bone('neck'), n = a.worldPos('neck'), wp = (x: number, y: number, zz: number) => nk.worldToLocal(V(a.root.position.x + x, y, a.root.position.z + zz)); len.forEach((L, s) => { const pins = [0, 1, 2, 3].map((i) => ({ bone: nk, o: wp((s ? -0.035 : 0.035) * k + (i - 1.5) * 0.028 * k, n.y + 0.012, z * k - s * 0.004) })), c = new Cloth(4, L, pins, 0.066 * k, (r) => 1 + Math.min(r, 4) * 0.07, bodyCaps(a, k), V((s ? -1 : 1) * 0.15, 0, -0.5), 1, [4, 3], { fold: (u, v) => k * (0.0115 - 0.007 * v) * (0.3 + 0.7 * Math.min(1, v / 0.16)) * Math.cos(6.283 * (1.5 * u + 0.16 * Math.sin(v * 7 + s * 2.1) + s * 0.25)) }); c.wind = 1.05; c.rise = -0.12; a.addCloth(c, scarfCloth(a.glow, 0.045), 1.0, 0.043).name = 'scarf' + s; }); }

const FILE: Record<Who, string> = { hesper: 'hesper', hespery: 'hesper', vigil: 'vigil', orli: 'orli6', orli13: 'orli13', liorc: 'lior10', pim: 'pim', mother: 'mother', man: 'man', woman: 'woman', oldwoman: 'oldwoman' };
export type Extra = Actor & { lance?: Staff; belt?: ReturnType<typeof beltLamp> };
const kept = new Map<string, Promise<Extra>>();
/** `n` asks for another copy (soldiers, crowds) */
export function person(who: Who, n = 0): Promise<Extra> {
  const key = who + n, had = kept.get(key); if (had) return had; const p = (async () => {
    const glb = await loadGlb(`chars/${FILE[who]}.glb`); if (who === 'hespery') { const t = glb.textures.face, y = await new THREE.TextureLoader().loadAsync(url('chars/hespery_face.webp')); y.colorSpace = t.colorSpace; y.flipY = false; y.anisotropy = t.anisotropy; y.wrapS = t.wrapS; y.wrapT = t.wrapT; glb.textures.face = y; /* before the lines and the scar */ } const a = new Actor(glb, { name: who[0].toUpperCase() + who.slice(1), walk: true }) as Extra; a.root.updateMatrixWorld(true); if (a.hair) a.hair.limit = 0.34; // a fringe is not a flag
    if (who === 'hesper' || who === 'hespery') { a.glow.tipCol.value.set('#b4b8c4'); if (who === 'hespery') a.glow.tips.value = 0; cape(a, who === 'hesper' ? 8 : 5, '#a87c38'); a.lance = lance(true); hold(a, 'R', a.lance.group); if (who === 'hesper') { const spot = glb.extras.lamp as number[] | undefined, b = (a.belt = beltLamp()), h = a.bone('hips'); if (spot) { h.add(b.group); b.group.position.copy(h.worldToLocal(V(a.root.position.x + spot[0] - 0.045, spot[1] - 0.035, a.root.position.z + spot[2] + 0.20))); } } }
    if (who === 'vigil') { coat(a, glb.extras.coat, glb.textures.body); a.lance = lance(false); hold(a, 'R', a.lance.group); }
    if (who === 'orli') scarf(a, 0.72, [13, 10]); if (who === 'orli13') scarf(a, 0.92, [13, 10]); return a;
  })(); kept.set(key, p); return p;
}
