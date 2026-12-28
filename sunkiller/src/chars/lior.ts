import * as THREE from 'three/webgpu';
import { Actor } from './actor';
import { loadGlb } from '../core/assets';
import { Cloth, skinPin, type Capsule, type Pin } from '../anim/dynamics';
import { CelMaterial } from '../render/cel';
import { noise } from '../render/noise';
import { abs, float, floor, fract, max, min, mix, smoothstep, step, uv, vec2, vec3, type N } from '../render/tsl';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), rgb = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
export const bodyCaps = (a: Actor, k = 1): Capsule[] => { const b = (n: string) => a.bone(n), c = (p: string, q: string, r: number, oa?: THREE.Vector3, ob?: THREE.Vector3): Capsule => ({ a: b(p), b: b(q), r: r * k, oa, ob, A: V(0, 0, 0), B: V(0, 0, 0) });
  return [c('hips', 'upperChest', 0.142, V(0, -0.06, 0), V(0, 0.10, -0.01)), c('upperChest', 'upperChest', 0.125, V(0.075, 0.13, -0.02), V(-0.075, 0.13, -0.02)), c('head', 'head', 0.105, V(0, 0.02, 0), V(0, 0.12, 0)), c('upperLegL', 'lowerLegL', 0.088), c('upperLegR', 'lowerLegR', 0.088), c('lowerLegL', 'footL', 0.072), c('lowerLegR', 'footR', 0.072), c('upperArmL', 'lowerArmL', 0.066), c('upperArmR', 'lowerArmR', 0.05), c('lowerArmL', 'handL', 0.05), c('lowerArmR', 'handR', 0.04)]; };

/** knitted wool with a fringe; the ends are scorched */
export const scarfCloth = (glow: any, bias = 0) => new CelMaterial({ kind: 'char', bias, side: THREE.DoubleSide, glow, hem: () => { const u: N = uv(); return [min(u.x, float(1).sub(u.x))]; }, albedo: () => { const u: N = uv(), kx = abs(fract(u.x.mul(9)).sub(0.5)).mul(2), ky = abs(fract(u.y.mul(58).add(kx.mul(0.9))).sub(0.5)).mul(2), sh = float(0.62).add(float(1).sub(kx.mul(kx)).mul(ky.mul(0.4).add(0.35))), n = noise(u.mul(vec2(0.6, 2.2))).r, st = smoothstep(0.02, 0.0, abs(fract(u.y.mul(7)).sub(0.5)).sub(0.05)); let c: N = mix(rgb('#8a5208'), rgb('#ffbf33'), sh.mul(n.mul(0.5).add(0.72)).clamp(0, 1)); c = mix(c, rgb('#fff0c4').mul(sh), st.mul(step(0.55, u.y)).mul(0.65)); return mix(c, rgb('#2a130a'), smoothstep(0.86, 1.02, u.y.add(n.sub(0.5).mul(0.22))).mul(0.85)); },
  mask: (() => { const u: N = uv(), f = smoothstep(0.955, 0.965, u.y), g = step(0.42, fract(u.x.mul(11))), n = noise(vec2(floor(u.x.mul(11)).mul(0.137), 0.3)).a; return float(1).sub(f.mul(float(1).sub(g))).sub(step(n.mul(0.022).add(0.976), u.y)).greaterThan(0.5); })() });
/** how the lower edge of old wool wanders */ export const ragged = (u: N): N => noise(vec2(u.x.mul(0.9), 0.17)).r.mul(0.07).add(noise(vec2(u.x.mul(4.3), 0.61)).a.mul(0.035));
/** heavy dark wool, gold sun-ray hem, ragged edge */
export const cloakCloth = (glow: any) => new CelMaterial({ kind: 'char', side: THREE.DoubleSide, glow, hem: () => { const u: N = uv(); return [min(u.x, float(1).sub(u.x)), float(1.045).sub(u.y.add(ragged(u)))]; }, albedo: () => { const u: N = uv(), n = noise(u.mul(vec2(1.3, 1.6))).r, w = noise(u.mul(vec2(14, 14))).a; let c: N = mix(rgb('#0c1220'), rgb('#26324c'), n.mul(0.9).add(w.mul(0.22))); const y = u.y, k = abs(fract(u.x.mul(13)).sub(0.5)).mul(2), band = smoothstep(0.785, 0.79, y).mul(smoothstep(0.90, 0.895, y)), line = max(smoothstep(0.008, 0.003, abs(y.sub(0.79))), smoothstep(0.008, 0.003, abs(y.sub(0.893)))), rays = smoothstep(0.07, 0.03, abs(y.sub(0.80).div(0.085).sub(k))).mul(band), edge = max(smoothstep(0.030, 0.022, u.x), smoothstep(0.970, 0.978, u.x)); c = mix(c, rgb('#b8842f').mul(w.mul(0.5).add(0.72)), max(max(line, rays), edge).mul(smoothstep(0.2, 0.42, noise(u.mul(2.3)).g)).mul(0.9)); return mix(c, rgb('#4b4136'), smoothstep(0.88, 1.05, y.add(n.sub(0.5).mul(0.3))).mul(0.6)); },
  mask: (() => { const u: N = uv(); return u.y.add(ragged(u)).lessThan(1.045); })() });

export async function makeLior(file = 'chars/lior.glb') {
  const a = new Actor(await loadGlb(file), { name: 'Lior', walk: true }), caps = bodyCaps(a), nk = a.bone('neck'), uc = a.bone('upperChest'), sh = a.bone('shoulderL'), wp = (b: THREE.Object3D, x: number, y: number, z: number) => b.worldToLocal(V(x, y, z)); if (a.hair) a.hair.limit = 0.42; a.root.updateMatrixWorld(true); const ny = a.worldPos('neck').y;
  // the two ends of the scarf come out over the rim of the hood, gathered, and open as they fall
  const body = a.model.getObjectByName('body') as THREE.SkinnedMesh, rim = (x: number) => 1.610 - 4.6 * x * x, out = (x: number, y: number) => (y > 1.52 ? -0.151 + (y - 1.52) * 0.27 : -0.151 + (1.52 - y) * 0.25) + (6.2 + 35 * Math.max(0, y - 1.52)) * x * x;
  for (const [x, len, s] of [[0.050, 15, 0], [-0.040, 12, 1]] as const) {
    const K = [0, 1, 2, 3], e = s * 0.003, g = s ? -1 : 1, mid = V(x, 1.572, out(x, 1.572)), row = (gap: number, dx: number, y: (x: number) => number, up: number) => { const at = (q: number) => V(q, y(q), out(q, y(q)) - up); return K.map((k) => skinPin(body, at(x + dx + (k - 1.5) * gap), mid, /neck|head/i)); };
    const lead = [row(0.012, 0, (q) => rim(q) - 0.055, -0.036), row(0.0135, 0, (q) => rim(q) + 0.001, -0.018), row(0.0145, 0, (q) => rim(q) + 0.005 + e, 0.006 + e), row(0.0175, 0.002 * g, (q) => rim(q) - 0.036, 0.013 + e), row(0.021, 0.006 * g, () => 1.545, 0.014 + e)];
    const c = new Cloth(4, len, row(0.023, 0.011 * g, () => 1.505, 0.014 + e), 0.072, (r) => 1 + Math.min(r, 7) * 0.085, caps, V(g * 0.15, 0, -0.55), 1, [4, 3], { lead, fold: (u, v) => (0.0105 - 0.0065 * v) * (0.22 + 0.78 * Math.min(1, Math.max(0, (v - 0.05) / 0.16))) * Math.cos(6.283 * (1.5 * u + 0.16 * Math.sin(v * 7 + s * 2.1) + s * 0.25)) }); c.wind = 1.1; c.rise = -0.10; a.addCloth(c, scarfCloth(a.glow, 0.045), 1.0, 0.045).name = 'scarf' + s;
  }
  const arc: [number, number, number, THREE.Object3D][] = [[0.055, 1.395, 0.135, uc], [0.088, 1.425, 0.122, uc], [0.122, 1.458, 0.092, uc], [0.150, 1.480, 0.048, sh], [0.158, 1.486, 0.000, sh], [0.146, 1.482, -0.048, sh], [0.112, 1.462, -0.092, uc], [0.066, 1.440, -0.124, uc], [0.016, 1.420, -0.140, uc], [-0.034, 1.405, -0.142, uc]];
  const cl = new Cloth(arc.length, 11, arc.map(([x, y, z, b]) => ({ bone: b, o: wp(b, x, y, z) })), 0.066, (r) => 1 + r * 0.085, caps, V(0.10, 0, -0.10), 1, [3, 3]); cl.wind = 0.5; cl.rise = -0.42; cl.leash = 0.78; cl.slope = 0.24; cl.margin = 0.022; cl.stiff = 1.4; a.addCloth(cl, cloakCloth(a.glow), 1.2).name = 'cloak'; return a;
}
