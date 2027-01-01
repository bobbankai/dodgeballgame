// Many people at once. Somebody from the cast performs a few things off stage; every frame of it (skin, hair, the cape in the wind,
// the lance in the hand) is written into a texture, and then any number of them are drawn from it in one call, each at their own
// moment, each free to go over to something else. Bodies come from public/chars/low.bin (tools/chars/low.mjs): about 2,200 triangles.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadBin } from '../core/assets';
import { Rng, clamp } from '../core/math';
import { CelMaterial, OutlineMaterial, hazed } from '../render/cel';
import { loose } from '../render/shade';
import { lineAt, press } from '../render/ink';
import { G } from '../render/globals';
import { Fn, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, cos, float, floor, int, ivec2, length, min, mix, modelViewMatrix, normalLocal, normalize, positionGeometry, pow, saturate, select, sin, smoothstep, step, texture, textureLoad, uv, varying, vec2, vec3, vec4, type N } from '../render/tsl';
import { carry, person, type Extra } from './cast';
import type { Clip } from '../anim/clip';
import type { Move } from '../anim/pose';

export interface Take { name: string; clip: Clip | Move | string; /** where in the clip it starts, s */ from?: number; /** how long it is, s (default: to the end) */ dur?: number; /** goes round (the seam is blended away) */ loop?: boolean; /** stay in the pose at `from`, only breathing */ hold?: boolean; speed?: number; /** before it is recorded */ set?: (a: Extra) => void }
interface Shot { row: number; n: number; loop: boolean; dur: number }
export interface Reel { geo: THREE.BufferGeometry; tex: THREE.DataTexture; takes: Record<string, Shot>; fps: number; maps: Record<string, THREE.Texture>; /** the vertex in the middle of the lamp, or -1 */ lamp: number; /** how long it took */ ms: number }

let LOW: Promise<{ head: Record<string, Record<string, [number, number]>>; ix: Uint16Array }> | null = null;
const low = () => (LOW ??= loadBin('chars/low.bin').then((b) => { const n = new Uint32Array(b, 0, 1)[0]; return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), ix: new Uint16Array(b, 4 + n) }; }));
const v = () => new THREE.Vector3(), a0 = v(), a1 = v(), STEP = 1 / 60;
/** what a vertex is painted with */
const PAINT = { body: 0, face: 1, hair: 2, plain: 3, lamp: 4, cape: 5 };

/** a soldier's lance with as few triangles as it can have, in the same place as the real one */
function staff() { const P: [THREE.BufferGeometry, string, number][] = [[new THREE.CylinderGeometry(0.018, 0.02, 1.8, 5, 1, true).translate(0, 0.02, 0), '#3b2c22', PAINT.plain], [new THREE.CylinderGeometry(0.058, 0.03, 0.05, 6).translate(0, 0.90, 0), '#7d6536', PAINT.plain], [new THREE.CylinderGeometry(0.056, 0.056, 0.2, 6, 1, true).translate(0, 1.04, 0), '#ffb04a', PAINT.lamp], [new THREE.CylinderGeometry(0.025, 0.08, 0.07, 6).translate(0, 1.18, 0), '#7d6536', PAINT.plain], [new THREE.OctahedronGeometry(1, 0).scale(0.042, 0.21, 0.012).translate(0, 1.41, 0), '#8d95a3', PAINT.plain]]; const L = P.map(([g, c, k]) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, t = new Float32Array(n * 4), o = new THREE.Color(c); for (let i = 0; i < n; i++) t.set([o.r, o.g, o.b, k], i * 4); q.setAttribute('tone', new THREE.BufferAttribute(t, 4)); q.deleteAttribute('uv'); return q; }); return mergeGeometries(L)!; }

/** record someone. They are borrowed for the moment: placed at the origin, off stage, and left without a clip */
export async function reel(a: Extra, file: string, takes: Take[], fps = 12): Promise<Reel> {
  const { head, ix } = await low(), parts = head[file]; if (!parts) throw new Error('no light body for ' + file); const t0 = performance.now(), S = staff(), src: { get: (i: number, p: THREE.Vector3, n: THREE.Vector3) => void; at: Uint32Array }[] = [], uvs: number[] = [], cols: number[] = [], tone: number[] = [], idx: number[] = []; let W = 0;
  for (const m of a.skins as THREE.SkinnedMesh[]) { // skin, face, hair: only the corners the light version still uses
    const r = parts[m.name]; if (!r) continue; const L = ix.subarray(r[0], r[0] + r[1]), g = m.geometry, map = new Map<number, number>(), keep: number[] = []; for (const i of L) { let k = map.get(i); if (k === undefined) { k = keep.length; map.set(i, k); keep.push(i); } idx.push(W + k); } const U = g.attributes.uv, D = g.attributes.color, P = g.attributes.position as THREE.BufferAttribute, Q = g.attributes.normal as THREE.BufferAttribute, k = (PAINT as any)[m.name] as number;
    for (const i of keep) { uvs.push(U.getX(i), U.getY(i)); cols.push(D ? D.getX(i) : 1, D ? D.getY(i) : 0, D ? D.getZ(i) : 0, D ? D.getW(i) : 1); tone.push(1, 1, 1, k); }
    src.push({ at: Uint32Array.from(keep), get: (i, p, n) => { n.fromBufferAttribute(Q, i).multiplyScalar(0.02).add(p.fromBufferAttribute(P, i)); m.applyBoneTransform(i, p); m.applyBoneTransform(i, n); p.applyMatrix4(m.matrixWorld); n.applyMatrix4(m.matrixWorld).sub(p).normalize(); } }); W += keep.length;
  }
  for (const m of a.clothMeshes) { // the cape, at the points that are really simulated
    const coat = m.name.startsWith('coat') ? (a.glb.extras.coat.rect as number[]) : null; if (m.name !== 'cape' && !coat) continue; const c = a.cloths[a.clothMeshes.indexOf(m)], g = c.geo, C = (c.cols - 1) * 2 + 1, keep: number[] = [], U = g.attributes.uv, P = g.attributes.position as THREE.BufferAttribute, Q = g.attributes.normal as THREE.BufferAttribute; for (let r = 0; r < c.rows; r++) for (let q = 0; q < c.cols; q++) { keep.push(r * 3 * C + q * 2); if (r && q) { const i = W + r * c.cols + q; idx.push(i - c.cols - 1, i - 1, i, i - c.cols - 1, i, i - c.cols); } } for (const i of keep) { if (coat) uvs.push(coat[0] + U.getX(i) * coat[2], coat[1] + U.getY(i) * coat[3]); else uvs.push(U.getX(i), U.getY(i)); cols.push(0.8, 0.02, 0, 1); tone.push(1, 1, 1, coat ? PAINT.body : PAINT.cape); }
    src.push({ at: Uint32Array.from(keep), get: (i, p, n) => { p.fromBufferAttribute(P, i); n.fromBufferAttribute(Q, i); } }); W += keep.length;
  }
  let lamp = -1; if (a.lance) { const g = S, P = g.attributes.position as THREE.BufferAttribute, Q = g.attributes.normal as THREE.BufferAttribute, T = g.attributes.tone, o = a.lance.group, n = P.count; for (let i = 0; i < n; i++) { idx.push(W + i); uvs.push(0, 0); cols.push(1, 0.35, 0, 1); tone.push(T.getX(i), T.getY(i), T.getZ(i), T.getW(i)); } lamp = W + n; uvs.push(0, 0); cols.push(1, 0, 0, 1); tone.push(1, 1, 1, PAINT.plain); src.push({ at: Uint32Array.from({ length: n + 1 }, (_, i) => i), get: (i, p, q) => { if (i === n) p.set(0, 1.04, 0), q.set(0, 1, 0); else p.fromBufferAttribute(P, i), q.fromBufferAttribute(Q, i); p.applyMatrix4(o.matrixWorld); q.transformDirection(o.matrixWorld); } }); W += n + 1; }
  // the performance
  const rows: Float32Array[] = [], shots: Record<string, Shot> = {}, home = a.root.position.clone(), yaw = a.yaw, gnd = a.ground; a.ground = undefined; const snap = () => { const F = new Float32Array(W * 6); let k = 0; for (const s of src) for (const i of s.at) { s.get(i, a0, a1); F.set([a0.x, a0.y, a0.z, a1.x, a1.y, a1.z], k); k += 6; } return F; };
  for (const t of takes) {
    a.at(0, 0, 0, 0); a.anim.clear(); a.loco.speed = 0; a.look.at = null; t.set?.(a); const c = a.clip(t.clip, t.name), sp = t.speed ?? 1, from = t.from ?? 0, dur = t.dur ?? (c.dur - from) / sp, n = Math.max(2, Math.round(dur * fps)), sub = Math.max(1, Math.round(1 / fps / STEP)), dt = 1 / fps / sub, T = a.play(c, { fade: 0, at: from, speed: t.loop && !t.hold ? sp : 0, loop: !!t.loop && !t.hold }); a.update(STEP); a.settle(); for (let i = 0; i < (t.loop ? 90 : 60); i++) a.update(STEP); T.speed = t.hold ? 0 : sp;
    const L: Float32Array[] = [], seam = t.loop ? Math.min(n >> 1, Math.round(0.5 * fps)) : 0; for (let i = 0; i < n + seam + (t.loop ? 0 : 1); i++) { L.push(snap()); for (let k = 0; k < sub; k++) a.update(dt); } if (t.loop) { for (let i = 0; i < seam; i++) { const k = i / seam, A = L[n + i], B = L[i]; for (let j = 0; j < B.length; j++) B[j] = A[j] * (1 - k) + B[j] * k; } L.length = n; L.push(L[0]); }
    shots[t.name] = { row: rows.length, n: L.length, loop: !!t.loop, dur }; rows.push(...L);
  }
  a.anim.clear(); a.root.position.copy(home); a.yaw = yaw; a.ground = gnd; a.settle();
  const F = rows.length, D = new Uint16Array(W * F * 8), H = THREE.DataUtils.toHalfFloat, one = H(1); rows.forEach((R, f) => { for (let i = 0; i < W; i++) { const p = (f * 2 * W + i) * 4, q = ((f * 2 + 1) * W + i) * 4, s = i * 6; D[p] = H(R[s]); D[p + 1] = H(R[s + 1]); D[p + 2] = H(R[s + 2]); D[p + 3] = one; D[q] = H(R[s + 3]); D[q + 1] = H(R[s + 4]); D[q + 2] = H(R[s + 5]); D[q + 3] = one; } });
  const tex = new THREE.DataTexture(D, W, F * 2, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true; const geo = new THREE.BufferGeometry(), at = (k: string, d: number[], n: number) => geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(d), n)); const P = new Float32Array(W * 3), N0 = new Float32Array(W * 3); for (let i = 0; i < W; i++) { P[i * 3] = i; N0.set(rows[0].subarray(i * 6 + 3, i * 6 + 6), i * 3); } /* the place says only which column of the picture it is */ geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N0, 3)); at('uv', uvs, 2); at('color', cols, 4); at('tone', tone, 4); geo.setIndex(idx); S.dispose();
  return { geo, tex, takes: shots, fps, maps: a.glb.textures, lamp, ms: performance.now() - t0 };
}

interface One { a: Shot; ta: number; b: Shot; tb: number; k: number; fade: number; speed: number; sb: number; wait: number }
const ST = 16;
/** `n` copies of someone who has been recorded */
export class Crowd {
  group = new THREE.Group(); private D: Float32Array; private ib: THREE.InstancedInterleavedBuffer; private L: One[] = []; private geos: THREE.InstancedBufferGeometry[] = []; private r = new Rng(5);
  constructor(public reel: Reel, public n: number, o: { ink?: number; shadow?: boolean; /** light on the ground under each lamp, metres */ pool?: number; lamp?: string } = {}) {
    this.D = new Float32Array(n * ST); this.ib = new THREE.InstancedInterleavedBuffer(this.D, ST); this.ib.setUsage(THREE.DynamicDrawUsage); const first = Object.values(reel.takes)[0], M = reel.maps; for (let i = 0; i < n; i++) { this.L.push({ a: first, ta: 0, b: first, tb: 0, k: 1, fade: 0.3, speed: 1, sb: 1, wait: 0 }); this.D.set([0, -900, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, this.r.range(0, 60), 0], i * ST); }
    const inst = (src: THREE.BufferGeometry) => { const g = new THREE.InstancedBufferGeometry(); for (const [k, x] of Object.entries(src.attributes)) g.setAttribute(k, x as THREE.BufferAttribute); g.setIndex(src.index); 'ABCD'.split('').forEach((k, i) => g.setAttribute('i' + k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4))); g.instanceCount = n; this.geos.push(g); return g; };
    const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), C = attribute('iC', 'vec4'), E = attribute('iD', 'vec4'), T = reel.tex, row = (id: N, f: N, c: number): N => { const f0 = floor(f), at = (r: N): N => textureLoad(T, ivec2(id, int(r).mul(2).add(c))).xyz; return mix(at(f0), at(f0.add(1)), f.sub(f0)); }, both = (id: N, c: number): N => mix(row(id, B.x, c), row(id, B.y, c), B.z), turn = (q: N): N => { const c = cos(A.w), s = sin(A.w); return vec3(q.x.mul(c).add(q.z.mul(s)), q.y, q.z.mul(c).sub(q.x.mul(s))); }, vid = int(positionGeometry.x.add(0.5));
    const place = (ink: number): N => Fn(() => { const nn = normalize(turn(both(vid, 1))).toVar(), q = turn(both(vid, 0)).mul(B.w).add(A.xyz).toVar(); normalLocal.assign(nn); if (!ink) return q; const z = modelViewMatrix.mul(vec4(q, 1)).z.negate(), px = lineAt(z, cameraProjectionMatrix.element(1).element(1)); return q.add(nn.mul(min(px.mul(ink), 0.014).mul(press(nn, q.xy.mul(1.3)))).mul(G.outline)); })();
    const tone = attribute('tone', 'vec4'), kind = tone.w, rgb = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
    const mat = new CelMaterial({ kind: 'char', side: THREE.DoubleSide, position: place(0), rim: 1, albedo: () => { const u = uv(), t = (k: string): N => (M[k] ? texture(M[k], u).rgb : vec3(0.5)), y = u.y, line = smoothstep(0.022, 0.008, abs(y.sub(0.955))).add(smoothstep(0.022, 0.008, abs(y.sub(0.885)))).add(smoothstep(0.03, 0.018, u.x)).add(smoothstep(0.97, 0.982, u.x)).min(1), cape = mix(rgb('#15151c'), rgb('#7d6536'), line.mul(0.85)), skin = attribute('color', 'vec4').b, c = select(kind.lessThan(0.5), t('body'), select(kind.lessThan(1.5), t('face'), select(kind.lessThan(2.5), t('hair'), select(kind.greaterThan(4.5), cape, tone.rgb)))); return c.mul(mix(varying(C.rgb), vec3(1), step(0.5, skin))); },
      emissive: () => { const k = varying(C.w); return mix(rgb('#ffb04a'), rgb('#fff1cc'), 0.35).mul(k).mul(3.4).mul(step(3.5, kind)).mul(step(kind, 4.5)); } });
    const body = new THREE.Mesh(inst(reel.geo), mat); body.castShadow = o.shadow !== false; body.receiveShadow = true; body.frustumCulled = false; body.name = 'crowd'; if (body.castShadow) loose(body); this.group.add(body);
    if (o.ink !== 0) { const m = new OutlineMaterial({ width: 1, data: false }); m.positionNode = place(o.ink ?? 1.2); const k = new THREE.Mesh(this.geos[0], m); k.frustumCulled = false; k.name = 'crowd_ink'; this.group.add(k); }
    if (reel.lamp >= 0) { // the flame's glow, and the light it lays on the ground
      const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); const id = int(reel.lamp), col = rgb(o.lamp ?? '#ffa845'), flick = varying(sin(G.time.mul(9.1).add(E.z.mul(7))).mul(0.06).add(sin(G.time.mul(23.7).add(E.z.mul(3))).mul(0.05)).add(0.95).mul(C.w)), r = length(varying(positionGeometry.xy));
      const glow = (ground: boolean) => { const m = new THREE.NodeMaterial(); m.name = ground ? 'crowd-pool' : 'crowd-glow'; m.transparent = true; m.depthWrite = false; m.lights = false; (m as any).fog = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
        const X = positionGeometry, w = ground ? A.xyz.add(vec3(X.x, X.x.mul(E.x).add(X.y.mul(E.y)), X.y).mul(o.pool ?? 2)).add(vec3(0, 0.06, 0)) : turn(both(id, 0)).mul(B.w).add(A.xyz), vp = cameraViewMatrix.mul(vec4(w, 1)).xyz, far = varying(hazed(w).oneMinus()); m.vertexNode = cameraProjectionMatrix.mul(vec4(ground ? vp : vp.add(vec3(X.xy.mul(0.62), 0)).mul(float(1).sub(float(0.12).div(length(vp).max(0.3)))), 1));
        m.fragmentNode = ground ? vec4(col.mul(pow(saturate(r.oneMinus()), 1.8)).mul(0.20).mul(flick).mul(far), 0) : vec4(mix(col, vec3(1, 0.93, 0.75), smoothstep(0.30, 0.06, r)).mul(smoothstep(0.20, 0.03, r).mul(1.6).add(pow(saturate(r.oneMinus()), 3).mul(0.34))).mul(flick).mul(far), 0); return m; };
      for (const g of [true, false]) { const m = new THREE.Mesh(inst(quad), glow(g)); m.frustumCulled = false; m.renderOrder = g ? 3 : 21; m.name = g ? 'crowd_pool' : 'crowd_glow'; this.group.add(m); }
    }
    void vec2;
  }
  /** stand someone somewhere; `slope` is how the ground rises toward +x and +z */
  put(i: number, x: number, y: number, z: number, yaw: number, s = 1, slope: [number, number] = [0, 0]) { const D = this.D, k = i * ST; D[k] = x; D[k + 1] = y; D[k + 2] = z; D[k + 3] = yaw; D[k + 7] = s; D[k + 12] = slope[0]; D[k + 13] = slope[1]; return this; }
  tint(i: number, c: string) { const k = new THREE.Color(c); this.D.set([k.r, k.g, k.b], i * ST + 8); }
  lamp(i: number, k: number) { this.D[i * ST + 11] = k; }
  /** go over to another take. `at` 0..1 is where in it to come in, `wait` how long to stay as they are first */
  play(i: number, name: string, o: { at?: number; fade?: number; speed?: number; wait?: number } = {}) { const t = this.reel.takes[name], s = this.L[i]; if (!t) throw new Error('no take ' + name); if (s.k >= 0.5) { s.a = s.b; s.ta = s.tb; s.speed = s.sb; } s.b = t; s.tb = (o.at ?? 0) * (t.n - 1); s.sb = o.speed ?? 1; s.k = o.fade === 0 ? 1 : 0; s.fade = o.fade || 0.35; s.wait = o.wait ?? 0; return this; }
  update(dt: number) {
    const D = this.D, fps = this.reel.fps, run = (t: Shot, f: number, s: number) => { f += dt * fps * s; return t.loop ? f % (t.n - 1) : Math.min(f, t.n - 1.001); };
    for (let i = 0; i < this.n; i++) { const s = this.L[i], k = i * ST; s.ta = run(s.a, s.ta, s.speed); if (s.wait > 0) s.wait -= dt; else { s.tb = run(s.b, s.tb, s.sb); if (s.k < 1) s.k = clamp(s.k + dt / s.fade); } D[k + 4] = s.a.row + Math.min(s.ta, s.a.n - 1.001); D[k + 5] = s.b.row + Math.min(s.tb, s.b.n - 1.001); D[k + 6] = s.k * s.k * (3 - 2 * s.k); } this.ib.needsUpdate = true;
  }
  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); this.group.traverse((x: any) => x.material?.dispose?.()); }
}

let guard: Promise<Reel> | null = null;
/** the Vigil's soldiers: kneeling asleep on their lances, getting up, standing, marching */
export const soldiers = () => (guard ??= person('vigil', 7).then((a) => { a.feel('neutral', 1, 0); const lance = (x: Extra) => { carry(x); }, bow = (x: Extra) => { carry(x, { y: 1.02, z: 0.30, lean: [2, 2] }); }; return reel(a, 'vigil', [{ name: 'kneel', clip: 'KneelTo', from: 3.1, dur: 3, loop: true, hold: true, set: bow }, { name: 'rise', clip: 'KneelRise', speed: 1.25, set: bow }, { name: 'stand', clip: 'Idle', dur: 5, loop: true, set: lance }, { name: 'march', clip: 'WalkM', loop: true, set: lance }]); }));
