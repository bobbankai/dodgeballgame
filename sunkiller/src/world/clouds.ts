// A sea of cloud seen from above: rolling heaps lit from wherever the sun is, with a night that can sweep across it.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import { noise } from '../render/noise';
import { away, horizon } from '../render/sky';
import { Fn, cameraPosition, dot, exp, float, length, max, mix, normalize, positionLocal, positionWorld, pow, saturate, smoothstep, uniform, vec2, vec3, vec4, type N } from '../render/tsl';

const C = (h: string): N => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
export interface CloudOpts { y: number; x?: number; z?: number; /** heaps are this tall */ amp?: number; /** kept lower this near to x = 0 */ clear?: number; lit?: string; mid?: string; shade?: string; deep?: string }
export function cloudsea(o: CloudOpts) {
  const rings: number[] = [0]; for (let r = 3; r < 950; r += r < 90 ? 2.6 : (r - 90) * 0.085 + 2.6) rings.push(r); const S = 208, pos: number[] = [], ix: number[] = []; for (const r of rings) for (let i = 0; i < S; i++) { const a = (i / S) * Math.PI * 2; pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); } for (let k = 1; k < rings.length; k++) for (let i = 0; i < S; i++) { const j = (i + 1) % S, a = (k - 1) * S + i, b = (k - 1) * S + j, c = k * S + i, d = k * S + j; ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const x0 = o.x ?? 0, z0 = o.z ?? 60, sun = uniform(new THREE.Vector3(0, 40, 113)) as N, /** centre x, z; radius of the dark; how dark */ night = uniform(new THREE.Vector4(0, 113, 0, 0)) as N, lift = uniform(0) as N, amp = o.amp ?? 1, t = G.time, clr = o.clear ?? 26;
  // two sizes of round heaps; the smallest octaves are left out so the shapes stay soft
  const h = (p: N): N => { const r = length(p.sub(vec2(x0, z0))), a = noise(p.mul(0.0058).add(vec2(t.mul(0.0006), t.mul(0.0003))), float(3.2)), b = noise(p.mul(0.0190).add(vec2(t.mul(-0.0006), t.mul(0.0011))), float(2.6)), far = smoothstep(90, 330, r), c = noise(p.mul(0.0016).add(vec2(t.mul(0.0002), 0.31)), float(3.6)), dome = smoothstep(0.30, 0.86, a.g), big = smoothstep(0.34, 0.88, c.g); return dome.mul(mix(float(19), 11, far)).sub(9).add(b.g.sub(0.52).mul(mix(float(9), 2, far))).mul(smoothstep(5, clr, p.x.abs()).mul(0.70).add(0.30)).add(big.mul(big).mul(far).mul(46)).mul(amp).add(lift); };
  const m = new THREE.NodeMaterial(); m.name = 'cloud sea'; m.lights = false; (m as any).fog = false; const p2 = positionLocal.xz.add(vec2(x0, z0)); m.positionNode = vec3(positionLocal.x, h(p2), positionLocal.z);
  const cols = { lit: uniform(new THREE.Color(o.lit ?? '#fff0d4')) as N, mid: uniform(new THREE.Color(o.mid ?? '#f7c3a0')) as N, shade: uniform(new THREE.Color(o.shade ?? '#a4b9c4')) as N, deep: uniform(new THREE.Color(o.deep ?? '#7b9db0')) as N };
  m.fragmentNode = Fn(() => {
    const P = positionWorld, q = P.xz, d = length(P.sub(cameraPosition)), e = mix(float(1.4), 6, smoothstep(20, 260, d)), fine = (v: N): N => noise(v.mul(0.055).add(vec2(t.mul(0.002), 0)), float(2)).g.sub(0.5).mul(2.6).mul(smoothstep(170, 40, d)), h0 = h(q).add(fine(q)), hx = h(q.add(vec2(e, 0))).add(fine(q.add(vec2(e, 0)))), hz = h(q.add(vec2(0, e))).add(fine(q.add(vec2(0, e)))), Nw = normalize(vec3(h0.sub(hx), e.mul(1.15), h0.sub(hz)));
    const L0 = sun.sub(P), D = length(L0), L = L0.div(D), nl = dot(Nw, L).mul(0.5).add(0.5), rise = smoothstep(-9, 13, h0), tone = nl.mul(0.62).add(rise.mul(0.42)).add(noise(q.mul(0.03), float(2)).r.sub(0.5).mul(0.16));
    let c: N = mix(cols.deep, cols.shade, smoothstep(0.30, 0.52, tone)); c = mix(c, cols.mid, smoothstep(0.50, 0.70, tone)); c = mix(c, cols.lit, smoothstep(0.70, 0.90, tone));
    const V = normalize(cameraPosition.sub(P)); // seen with the sun behind us: rose where it falls, the blue of evening where it does not
    { const e = C('#6f7cb0').mul(smoothstep(0.30, 0.54, tone).mul(0.30).add(0.70)), r = mix(e, C('#b48fae'), smoothstep(0.50, 0.68, tone)), l = mix(r, C('#f0b9a4'), smoothstep(0.70, 0.92, tone)); c = mix(c, l, away(V.negate()).mul(0.88)); }
    const thin = pow(saturate(dot(V.negate(), L)), 4), glow = exp(D.mul(-0.0075)), edge0 = pow(float(1).sub(saturate(dot(Nw, V))), 3); c = c.mul(glow.mul(0.55).add(0.66)).add(C('#ffb067').mul(thin.mul(edge0).mul(0.55))).add(C('#ffbe73').mul(glow.mul(glow)).mul(smoothstep(0.55, 0.95, tone)).mul(0.40));
    const R = length(q.sub(night.xy)).add(noise(q.mul(0.012)).r.sub(0.5).mul(38)), k = smoothstep(night.z, night.z.sub(46), R).mul(night.w), edge = exp(R.sub(night.z).mul(0.11).abs().negate()).mul(night.w).mul(smoothstep(0, 20, night.z)); const dark = mix(C('#04060d'), C('#16202f'), smoothstep(0.5, 0.95, tone)); c = mix(c, dark, k).add(C('#ff5a1e').mul(edge.mul(0.10)));
    const dir = P.sub(cameraPosition).div(max(d, 0.01)), f = float(1).sub(exp(max(d.sub(40), 0).mul(-0.0030))); c = mix(c, horizon(dir), f.mul(f).mul(k.mul(0.25).oneMinus())); return vec4(mix(c, G.silBg, G.silW), 1);
  })();
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x0, o.y, z0); mesh.frustumCulled = false; mesh.name = 'cloud sea'; mesh.renderOrder = -4; return { mesh, sun, night, lift, cols };
}
