import * as THREE from 'three/webgpu';
import { Actor } from './actor';
import { loadGlb } from '../core/assets';
import { Cloth, type Capsule } from '../anim/dynamics';
import { CelMaterial } from '../render/cel';
import { noise } from '../render/noise';
import { abs, float, floor, fract, max, mix, smoothstep, step, uv, vec2, vec3, type N } from '../render/tsl';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), rgb = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
export const bodyCaps = (a: Actor, k = 1): Capsule[] => { const b = (n: string) => a.bone(n), c = (p: string, q: string, r: number, oa?: THREE.Vector3, ob?: THREE.Vector3): Capsule => ({ a: b(p), b: b(q), r: r * k, oa, ob, A: V(0, 0, 0), B: V(0, 0, 0) });
  return [c('hips', 'upperChest', 0.142, V(0, -0.06, 0), V(0, 0.10, -0.01)), c('upperChest', 'upperChest', 0.125, V(0.075, 0.13, -0.02), V(-0.075, 0.13, -0.02)), c('head', 'head', 0.105, V(0, 0.02, 0), V(0, 0.12, 0)), c('upperLegL', 'lowerLegL', 0.088), c('upperLegR', 'lowerLegR', 0.088), c('lowerLegL', 'footL', 0.072), c('lowerLegR', 'footR', 0.072), c('upperArmL', 'lowerArmL', 0.066), c('upperArmR', 'lowerArmR', 0.05), c('lowerArmL', 'handL', 0.05), c('lowerArmR', 'handR', 0.04)]; };

/** knitted wool with a fringe; the ends are scorched */
export const scarfCloth = (glow: any, bias = 0) => new CelMaterial({ kind: 'char', bias, side: THREE.DoubleSide, glow, albedo: () => { const u: N = uv(), kx = abs(fract(u.x.mul(9)).sub(0.5)).mul(2), ky = abs(fract(u.y.mul(58).add(kx.mul(0.9))).sub(0.5)).mul(2), sh = float(0.62).add(float(1).sub(kx.mul(kx)).mul(ky.mul(0.4).add(0.35))), n = noise(u.mul(vec2(0.6, 2.2))).r, st = smoothstep(0.02, 0.0, abs(fract(u.y.mul(7)).sub(0.5)).sub(0.05)); let c: N = mix(rgb('#8a5208'), rgb('#ffbf33'), sh.mul(n.mul(0.5).add(0.72)).clamp(0, 1)); c = mix(c, rgb('#fff0c4').mul(sh), st.mul(step(0.55, u.y)).mul(0.65)); return mix(c, rgb('#2a130a'), smoothstep(0.86, 1.02, u.y.add(n.sub(0.5).mul(0.22))).mul(0.85)); },
  mask: (() => { const u: N = uv(), f = smoothstep(0.955, 0.965, u.y), g = step(0.42, fract(u.x.mul(11))), n = noise(vec2(floor(u.x.mul(11)).mul(0.137), 0.3)).a; return float(1).sub(f.mul(float(1).sub(g))).sub(step(n.mul(0.022).add(0.976), u.y)).greaterThan(0.5); })() });
/** heavy dark wool, gold sun-ray hem, ragged edge */
export const cloakCloth = (glow: any) => new CelMaterial({ kind: 'char', side: THREE.DoubleSide, glow, albedo: () => { const u: N = uv(), n = noise(u.mul(vec2(1.3, 1.6))).r, w = noise(u.mul(vec2(14, 14))).a; let c: N = mix(rgb('#0c1220'), rgb('#26324c'), n.mul(0.9).add(w.mul(0.22))); const y = u.y, k = abs(fract(u.x.mul(13)).sub(0.5)).mul(2), band = smoothstep(0.785, 0.79, y).mul(smoothstep(0.90, 0.895, y)), line = max(smoothstep(0.008, 0.003, abs(y.sub(0.79))), smoothstep(0.008, 0.003, abs(y.sub(0.893)))), rays = smoothstep(0.07, 0.03, abs(y.sub(0.80).div(0.085).sub(k))).mul(band), edge = max(smoothstep(0.030, 0.022, u.x), smoothstep(0.970, 0.978, u.x)); c = mix(c, rgb('#b8842f').mul(w.mul(0.5).add(0.72)), max(max(line, rays), edge).mul(smoothstep(0.2, 0.42, noise(u.mul(2.3)).g)).mul(0.9)); return mix(c, rgb('#4b4136'), smoothstep(0.88, 1.05, y.add(n.sub(0.5).mul(0.3))).mul(0.6)); },
  mask: (() => { const u: N = uv(), n = noise(vec2(u.x.mul(0.9), 0.17)).r.mul(0.07).add(noise(vec2(u.x.mul(4.3), 0.61)).a.mul(0.035)); return u.y.add(n).lessThan(1.045); })() });

export async function makeLior(file = 'chars/lior.glb') {
  const a = new Actor(await loadGlb(file), { name: 'Lior', walk: true }), caps = bodyCaps(a), nk = a.bone('neck'), uc = a.bone('upperChest'), sh = a.bone('shoulderL'), wp = (b: THREE.Object3D, x: number, y: number, z: number) => b.worldToLocal(V(x, y, z)); a.root.updateMatrixWorld(true); const ny = a.worldPos('neck').y;
  for (const [x, len, s] of [[0.075, 15, 0], [0.035, 12, 1]] as const) { const pins = [0, 1, 2, 3].map((k) => ({ bone: nk, o: wp(nk, x + (s ? -0.045 : 0.045) + (k - 1.5) * 0.030 * (s ? 1 : 1), ny + 0.020 + s * 0.008, -0.118 - s * 0.004) })); const c = new Cloth(4, len, pins, 0.072, (r) => 1 + Math.min(r, 4) * 0.07, caps, V((s ? -1 : 1) * 0.15, 0, -0.55)); c.wind = 1.1; c.rise = -0.10; a.addCloth(c, scarfCloth(a.glow, 0.045), 1.0, 0.045).name = 'scarf' + s; }
  const arc: [number, number, number, THREE.Object3D][] = [[0.055, 1.395, 0.135, uc], [0.088, 1.425, 0.122, uc], [0.122, 1.458, 0.092, uc], [0.150, 1.480, 0.048, sh], [0.158, 1.486, 0.000, sh], [0.146, 1.482, -0.048, sh], [0.112, 1.462, -0.092, uc], [0.066, 1.440, -0.124, uc], [0.016, 1.420, -0.140, uc], [-0.034, 1.405, -0.142, uc]];
  const cl = new Cloth(arc.length, 11, arc.map(([x, y, z, b]) => ({ bone: b, o: wp(b, x, y, z) })), 0.066, (r) => 1 + r * 0.085, caps, V(0.10, 0, -0.10), 1, [3, 3]); cl.wind = 0.5; cl.rise = -0.42; cl.leash = 0.78; cl.slope = 0.24; cl.margin = 0.022; cl.stiff = 1.4; a.addCloth(cl, cloakCloth(a.glow), 1.2).name = 'cloak'; return a;
}
