// Particles. Everything a particle will ever do is decided when it is born, and the vertex shader works out where it
// is now, so thousands cost almost nothing and any moment of a cutscene can be reproduced exactly.
import * as THREE from 'three/webgpu';
import { G } from '../render/globals';
import { fogged } from '../render/cel';
import { Fn, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, exp, float, floor, length, max, mix, normalize, positionGeometry, saturate, select, sin, smoothstep, step, texture, uv, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import { Rng, TAU } from '../core/math';

export const SPR = { dot: 0, spark: 1, streak: 2, smoke: 3, petal: 4, star: 5, feather: 6, ash: 7, ring: 8, dust: 9, shard: 10, ember: 11, leaf: 12, hex: 13, sun: 14, flare: 15 } as const;
export type Sprite = keyof typeof SPR;
/** sixteen hand-drawn sprites: r = shade, a = shape */
function atlas() {
  const S = 1024, C = S / 4, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, rng = new Rng(5);
  const cell = (i: number, f: () => void) => { g.save(); g.beginPath(); g.rect((i % 4) * C, Math.floor(i / 4) * C, C, C); g.clip(); g.translate((i % 4) * C + C / 2, Math.floor(i / 4) * C + C / 2); f(); g.restore(); };
  const glow = (r: number, st: [number, number][], x = 0, y = 0) => { const k = g.createRadialGradient(x, y, 0, x, y, r); for (const [p, a] of st) k.addColorStop(p, `rgba(255,255,255,${a})`); g.fillStyle = k; g.fillRect(-C / 2, -C / 2, C, C); };
  const poly = (p: number[][], fill = '#fff') => { g.fillStyle = fill; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  cell(0, () => glow(118, [[0, 1], [0.12, 0.85], [0.3, 0.34], [0.6, 0.08], [1, 0]]));
  cell(1, () => { glow(60, [[0, 0.5], [1, 0]]); poly([[0, -108], [13, 0], [0, 108], [-13, 0]]); poly([[-44, 0], [0, -11], [44, 0], [0, 11]]); });
  cell(2, () => { for (let i = 0; i < 12; i++) { g.globalAlpha = 0.17; g.beginPath(); g.ellipse(0, i * 2.5, 13 - i, 116 - i * 6, 0, 0, TAU); g.fillStyle = '#fff'; g.fill(); } });
  cell(3, () => { for (let i = 0; i < 26; i++) { const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 58, R = rng.range(24, 44), x = Math.cos(a) * r, y = Math.sin(a) * r, l = Math.round(205 - y * 0.85 + rng.range(-12, 12)); const k = g.createRadialGradient(x - 8, y - 12, R * 0.2, x, y, R); k.addColorStop(0, `rgba(${l + 30},${l + 30},${l + 30},.95)`); k.addColorStop(0.72, `rgba(${l},${l},${l},.72)`); k.addColorStop(1, `rgba(${l - 40},${l - 40},${l - 40},0)`); g.fillStyle = k; g.fillRect(-C / 2, -C / 2, C, C); } });
  cell(4, () => { g.beginPath(); g.moveTo(0, 92); g.bezierCurveTo(-70, 40, -58, -66, -8, -92); g.quadraticCurveTo(2, -78, 14, -90); g.bezierCurveTo(62, -58, 66, 44, 0, 92); const k = g.createLinearGradient(0, -90, 0, 92); k.addColorStop(0, '#fff'); k.addColorStop(1, '#b0b0b0'); g.fillStyle = k; g.fill(); g.strokeStyle = 'rgba(120,120,120,.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 86); g.quadraticCurveTo(-8, 0, 2, -66); g.stroke(); });
  cell(5, () => { glow(80, [[0, 0.7], [0.4, 0.16], [1, 0]]); const p: number[][] = []; for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 - TAU / 4, r = i % 2 ? 15 : 112; p.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(p); });
  cell(6, () => { g.fillStyle = '#e8e8e8'; g.beginPath(); g.moveTo(0, 110); g.bezierCurveTo(-54, 40, -44, -70, 6, -110); g.bezierCurveTo(44, -60, 40, 50, 0, 110); g.fill(); g.strokeStyle = '#8a8a8a'; g.lineWidth = 3; for (let i = -9; i < 9; i++) { g.beginPath(); g.moveTo(0, i * 11 + 16); g.lineTo(38, i * 11 - 12); g.moveTo(0, i * 11 + 16); g.lineTo(-40, i * 11 - 12); g.stroke(); } g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 118); g.quadraticCurveTo(-6, 0, 5, -104); g.stroke(); });
  cell(7, () => { const p: number[][] = []; for (let i = 0; i < 9; i++) { const a = (i * TAU) / 9, r = rng.range(36, 92); p.push([Math.cos(a) * r, Math.sin(a) * r * 0.7]); } poly(p, '#c9c9c9'); });
  cell(8, () => { g.lineWidth = 9; g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 24; g.beginPath(); g.arc(0, 0, 88, 0, TAU); g.stroke(); });
  cell(9, () => { for (let i = 0; i < 40; i++) { const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 78; g.globalAlpha = 0.16; glow(rng.range(16, 42), [[0, 1], [1, 0]], Math.cos(a) * r, Math.sin(a) * r * 0.7); } });
  cell(10, () => { poly([[-34, 84], [-62, -30], [10, -98], [58, 22]], '#cfcfcf'); poly([[-34, 84], [10, -98], [58, 22]], '#fff'); });
  cell(11, () => { glow(110, [[0, 0.8], [0.22, 0.3], [1, 0]]); poly([[-16, 24], [-26, -8], [0, -30], [24, -6], [12, 26]]); });
  cell(12, () => { g.beginPath(); g.moveTo(0, 104); g.quadraticCurveTo(-52, 12, 0, -104); g.quadraticCurveTo(52, 12, 0, 104); g.fillStyle = '#ddd'; g.fill(); g.strokeStyle = '#888'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 104); g.lineTo(0, -92); g.stroke(); });
  cell(13, () => { const p: number[][] = []; for (let i = 0; i < 6; i++) p.push([Math.cos((i * TAU) / 6) * 76, Math.sin((i * TAU) / 6) * 76]); g.globalAlpha = 0.35; poly(p); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); });
  cell(14, () => { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.fill(); for (let i = 0; i < 12; i++) { g.save(); g.rotate((i * TAU) / 12); poly([[-10, -50], [10, -50], [0, i % 2 ? -84 : -108]]); g.restore(); } });
  cell(15, () => { glow(120, [[0, 1], [0.07, 0.8], [0.2, 0.22], [1, 0]]); for (const [w, h] of [[4, 124], [124, 4]]) { const k = g.createRadialGradient(0, 0, 0, 0, 0, 124); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(-w, -h, w * 2, h * 2); } });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; return t;
}

export type R2 = number | [number, number];
export interface Spawn {
  p: THREE.Vector3; v?: THREE.Vector3; life?: number; size?: [number, number]; rot?: number; spin?: number; color?: THREE.Color; alpha?: number; drag?: number; grav?: number; swirl?: number; stretch?: number; to?: THREE.Vector3 | null; pull?: number; spr?: number; add?: number; fadeIn?: number; cool?: number; delay?: number;
}
export interface Burst {
  n: number; p: THREE.Vector3 | (() => THREE.Vector3); /** start inside a sphere, box half-size or ring */ r?: number; box?: THREE.Vector3; ring?: number; dir?: THREE.Vector3; /** 0 straight along dir .. 1 every direction */ cone?: number; speed?: R2; out?: number; life?: R2; size?: R2; grow?: number; color?: string | string[]; bright?: number; alpha?: number; drag?: number; grav?: number; swirl?: number; stretch?: number; to?: THREE.Vector3; pull?: number; spr?: Sprite; add?: number; fadeIn?: number; cool?: number; spin?: R2; delay?: R2; rot?: R2;
}
const STRIDE = 28, rg = (r: Rng, x: R2 | undefined, d: number) => (x === undefined ? d : typeof x === 'number' ? x : r.range(x[0], x[1]));

export class Particles {
  mesh: THREE.Mesh; private a: Float32Array; private ib: any; private head = 0; private used = 0; rng = new Rng(77); quality = 1; private lo = 1e9; private hi = -1; private colors = new Map<string, THREE.Color>();
  constructor(public cap = 7000) {
    this.a = new Float32Array(cap * STRIDE); for (let i = 0; i < cap; i++) this.a[i * STRIDE + 3] = -1e4; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.ib = new THREE.InstancedInterleavedBuffer(this.a, STRIDE); this.ib.setUsage(THREE.DynamicDrawUsage); 'ABCDEFG'.split('').forEach((k, i) => g.setAttribute('p' + k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4))); g.instanceCount = 0;
    const m = new THREE.NodeMaterial(); m.name = 'particles'; m.transparent = true; m.depthWrite = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true;
    const [A, B, C, D, E, F_, H] = 'ABCDEFG'.split('').map((k) => attribute('p' + k, 'vec4')), t = G.time.sub(A.w), u = clamp(t.div(B.w), 0, 1), alive = step(0, t).mul(step(t, B.w)), k = max(E.x, 0.001);
    const at = (tt: N) => { const s = max(tt, 0), q = saturate(s.div(B.w)), ex = float(1).sub(exp(k.mul(s).negate())).div(k), seed = A.xyz.mul(3.1).add(B.xyz); let p: N = A.xyz.add(B.xyz.mul(ex)).add(vec3(0, E.y.mul(-0.5).mul(s).mul(ex), 0)).add(vec3(G.wind.x, 0, G.wind.z).mul(s).mul(E.x.mul(0.10)).mul(step(0.01, E.x)));
      p = p.add(vec3(sin(s.mul(2.1).add(seed.x.mul(2))).add(sin(s.mul(3.7).add(seed.y.mul(3))).mul(0.5)), sin(s.mul(1.7).add(seed.z.mul(2.3))).mul(0.7), cos(s.mul(2.3).add(seed.z.mul(1.7))).add(sin(s.mul(3.1).add(seed.x.mul(2.9))).mul(0.5))).mul(E.z).mul(s.mul(1.4).min(1))); return mix(p, F_.xyz, q.mul(q).mul(q.mul(0.4).add(0.6)).mul(F_.w)); };
    const P = at(t), vp = cameraViewMatrix.mul(vec4(P, 1)).xyz, vq = cameraViewMatrix.mul(vec4(at(t.sub(0.018)), 1)).xyz, d = vp.xy.sub(vq.xy), L = length(d), ax = select(L.greaterThan(1e-5), d.div(max(L, 1e-5)), vec2(0, 1)), size = mix(C.x, C.y, float(1).sub(float(1).sub(u).mul(float(1).sub(u)))).mul(alive), an = C.z.add(C.w.mul(t)), q = positionGeometry.xy;
    const flat = vec2(q.x.mul(cos(an)).sub(q.y.mul(sin(an))), q.x.mul(sin(an)).add(q.y.mul(cos(an)))).mul(size), len = L.div(0.018).mul(E.w).mul(0.02), st = vec2(ax.y, ax.x.negate()).mul(q.x.mul(size)).add(ax.mul(q.y.mul(size.add(len.mul(alive)))));
    const off = select(E.w.greaterThan(0.001), st, flat); m.vertexNode = cameraProjectionMatrix.mul(vec4(vp.add(vec3(off, 0)), 1));
    const spr = varying(H.x), vu = varying(u), vc = varying(D), vh = varying(H), vP = varying(P), tex = atlas(), cu = uv().mul(0.96).add(0.02);
    m.fragmentNode = Fn(() => { const s = texture(tex, vec2(spr.mod(4).round(), floor(spr.add(0.01).div(4))).add(cu).mul(0.25)), a = s.a.mul(vc.a).mul(smoothstep(0, max(vh.z, 0.001), vu)).mul(smoothstep(1, 0.55, vu)); a.lessThan(0.003).discard(); const hot = vc.rgb.mul(mix(vec3(1), vec3(1, float(1).sub(vu.mul(0.65)), float(1).sub(vu.mul(0.95))), vh.w)), lit = vc.rgb.mul(s.r).mul(G.up.mul(1.1).add(G.key.mul(0.55)).add(0.02)); const c = mix(fogged(lit, vP), hot, vh.y), dim = mix(G.sil.oneMinus(), float(1), vh.y); return vec4(c.mul(a).mul(dim), a.mul(vh.y.oneMinus())); })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.name = 'particles';
  }
  col(h: string) { let c = this.colors.get(h); if (!c) this.colors.set(h, (c = new THREE.Color(h))); return c; }
  spawn(o: Spawn, bright = 1) {
    const i = this.head, j = i * STRIDE, a = this.a, c = o.color; this.head = (this.head + 1) % this.cap; this.used = Math.max(this.used, i + 1); const p = o.p, v = o.v; a[j] = p.x; a[j + 1] = p.y; a[j + 2] = p.z; a[j + 3] = G.time.value + (o.delay ?? 0); a[j + 4] = v ? v.x : 0; a[j + 5] = v ? v.y : 0; a[j + 6] = v ? v.z : 0; a[j + 7] = o.life ?? 1; a[j + 8] = o.size?.[0] ?? 0.05; a[j + 9] = o.size?.[1] ?? 0; a[j + 10] = o.rot ?? 0; a[j + 11] = o.spin ?? 0; a[j + 12] = (c?.r ?? 1) * bright; a[j + 13] = (c?.g ?? 1) * bright; a[j + 14] = (c?.b ?? 1) * bright; a[j + 15] = o.alpha ?? 1; a[j + 16] = o.drag ?? 0; a[j + 17] = o.grav ?? 0; a[j + 18] = o.swirl ?? 0; a[j + 19] = o.stretch ?? 0; a[j + 20] = o.to?.x ?? 0; a[j + 21] = o.to?.y ?? 0; a[j + 22] = o.to?.z ?? 0; a[j + 23] = o.to ? (o.pull ?? 1) : 0; a[j + 24] = o.spr ?? 0; a[j + 25] = o.add ?? 1; a[j + 26] = o.fadeIn ?? 0.05; a[j + 27] = o.cool ?? 0; this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }
  private P = new THREE.Vector3(); private V = new THREE.Vector3(); private D = new THREE.Vector3();
  burst(o: Burst) {
    const r = this.rng, n = o.n < 4 ? o.n : Math.max(1, Math.round(o.n * this.quality)), c0 = typeof o.p === 'function' ? o.p() : o.p, cols = o.color === undefined ? ['#ffc45a'] : typeof o.color === 'string' ? [o.color] : o.color;
    for (let i = 0; i < n; i++) {
      const p = this.P.copy(c0), D = this.D; if (o.r) p.addScaledVector(r.sphere(D), o.r * Math.cbrt(r.next())); if (o.box) p.x += r.range(-1, 1) * o.box.x, (p.y += r.range(-1, 1) * o.box.y), (p.z += r.range(-1, 1) * o.box.z); if (o.ring) { const a = r.range(0, TAU), q = o.ring * r.range(0.85, 1.1); p.x += Math.cos(a) * q; p.z += Math.sin(a) * q; }
      const v = this.V.set(0, 0, 0), cone = o.cone ?? 1; r.sphere(D); if (o.dir) D.multiplyScalar(cone).add(o.dir).normalize(); v.copy(D).multiplyScalar(rg(r, o.speed, 0)); if (o.out) { D.copy(p).sub(c0); if (D.lengthSq() > 1e-8) v.addScaledVector(D.normalize(), o.out * r.range(0.7, 1.2)); }
      const s = rg(r, o.size, 0.05); this.spawn({ p, v, life: rg(r, o.life, 1), size: [s, s * (o.grow ?? 0.2)], rot: rg(r, o.rot, r.range(0, TAU)), spin: rg(r, o.spin, 0) * r.sign(), color: this.col(r.pick(cols)), alpha: o.alpha, drag: o.drag, grav: o.grav, swirl: o.swirl, stretch: o.stretch, to: o.to ?? null, pull: o.pull, spr: SPR[o.spr ?? 'dot'], add: o.add, fadeIn: o.fadeIn, cool: o.cool, delay: rg(r, o.delay, 0) }, o.bright ?? 2);
    }
  }
  clear() { for (let i = 0; i < this.used; i++) this.a[i * STRIDE + 3] = -1e4; this.lo = 0; this.hi = Math.max(0, this.used - 1); this.head = 0; this.rng = new Rng(77); }
  /** send what changed */ flush() { if (this.hi < 0) return; (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.used; this.ib.clearUpdateRanges(); this.ib.addUpdateRange(this.lo * STRIDE, (this.hi - this.lo + 1) * STRIDE); this.ib.needsUpdate = true; this.lo = 1e9; this.hi = -1; }
}
