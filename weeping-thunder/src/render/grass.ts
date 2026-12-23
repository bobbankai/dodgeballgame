// Grass that is only ever around you: blades live on a grid laid over the world, bending to wind and to feet.
// They are drawn in square patches. A patch out of sight, out of reach or on ground where nothing grows is left out, and the nearest are drawn first, so that little is painted twice.
// Two growths: single blades set thick near the eye, and three-bladed tufts that carry the field on to the distance.
// A blade is a few dots wide. So its light is worked out at its corners, once, and not again for every dot (and every sample at its edges): between the corners there is only its pale vein to draw.
// And it is drawn with as many bends as can be seen: far off, and in the water, a blade is one triangle and there are fewer, wider ones. The change is spread over some metres, so no line can be seen in the field.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uniform, texture, attribute, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, normalize, dot, mix, smoothstep, saturate, pow, mrt, sin, cos, varying, length, max, positionGeometry, abs, Loop, int, min, step } from './tsl';
import { U } from './env'; import { sane, nz, hash12 } from './noise'; import { ID, gbuf } from './gbuf'; import { ambient, lampLight, airAt } from './lit'; import { SunShadow } from './shadow'; import { windAt, lin } from './paint';
export type GrassOpt = { root: number; tip: number; h?: number; w?: number; dry?: number; radius?: number; count?: number; flower?: number; /** Colour of the painted turf below, so blades grow out of it. */ soil?: number };
type Maps = { h: THREE.Texture; w: THREE.Texture; l: THREE.Texture; c: THREE.Texture; ext: any; /** The same heights and weights for the processor, and where the grid lies. */ at: { h: Float32Array; w: Uint8Array; n: number; x0: number; z0: number; size: number } };
/** Beyond this many metres a blade is one triangle; of a patch there is this much left, and what is left is this much wider. The change begins a third sooner. */
const FAR = 17, LEFT = .62, WIDER = 1.36;
export function makeGrass(o: GrassOpt, maps: Maps, sun: SunShadow, k: number) {
  const d = (o.count ?? 60000) / 64000 * k, R = (o.radius ?? 24) * (k < .5 ? .78 : 1);
  return [new Growth(o, maps, sun, 40000 * d, 8.5, 1), new Growth(o, maps, sun, 27000 * d, R, 3)];
}
/** T x T cells of `blades` blades each, every blade of `seg` pieces: the corners of one patch. */
function patch(T: number, order: number[], blades: number, seg: number, most: number) {
  const g = new THREE.InstancedBufferGeometry(), P: number[] = [], I: number[] = [], Q: number[] = [];
  order.forEach((c, n) => { for (let b = 0; b < blades; b++) { const o0 = P.length / 3; for (let i = 0; i < seg * 2 + 1; i++) Q.push(c % T, Math.floor(c / T), n / order.length); for (let i = 0; i < seg; i++) P.push(-1, i / seg, b, 1, i / seg, b); P.push(0, 1, b); for (let i = 0; i < seg - 1; i++) { const a = o0 + i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } I.push(o0 + (seg - 1) * 2, o0 + (seg - 1) * 2 + 1, o0 + seg * 2); } });
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('cell', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); const plot = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('plot', plot); g.instanceCount = 0; return { g, plot, per: T * T * blades * (seg * 2 - 1) * 3 };
}
export class Growth extends THREE.Group {
  material: any; /** All of it is drawn, if only as one patch, so that the graphics chip knows it (`Place.wake`). */ wake = false; /** What stands in the water in its place. */ glass: THREE.Mesh | null = null; private parts: { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; plot: THREE.InstancedBufferAttribute; per: number }[] = []; private far: Float32Array; private spots: Float32Array; private cen = uniform(new THREE.Vector2());
  private T: number; private wide: number; private cell: number; private tall: number; private most: number; private F = new THREE.Frustum(); private M = new THREE.Matrix4(); private box = new THREE.Box3();
  constructor(o: GrassOpt, private maps: Maps, sun: SunShadow, count: number, private R: number, private blades: number) {
    super(); this.name = 'grass'; const side = Math.ceil(Math.sqrt(count)), cell = this.cell = R * 2 / side, near = blades === 1, T = this.T = Math.max(4, Math.round(R / 5 / cell)), wide = this.wide = T * cell, half = side % 2 / 2; this.tall = (o.h ?? .34) * 1.82; /* the longest blade there can be */ const order = Array.from({ length: T * T }, (_, i) => i); for (let i = T * T - 1, a = 9301; i > 0; i--) { a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff; const j = (a >>> 8) % (i + 1), x = order[i]; order[i] = order[j]; order[j] = x; } // shuffled, so that drawing only the first part thins it evenly
    const most = this.most = (Math.ceil(R * 2 / wide) + 2) ** 2; this.far = new Float32Array(most); this.spots = new Float32Array(most * 2);
    const m: any = this.material = new THREE.MeshBasicNodeMaterial(); m.name = 'grass'; m.side = THREE.DoubleSide; const t = positionGeometry.y, sx = positionGeometry.x, bi = positionGeometry.z, rank = attribute('cell', 'vec3').z; const cen = this.cen, C = float(cell), world = attribute('plot', 'vec2').add(attribute('cell', 'vec3').xy).add(half); const h1 = hash12(world), h2 = hash12(world.add(17.3)), h3 = hash12(world.add(41.9)), hb = hash12(world.add(bi.mul(7.31)).add(3.7)); const a = h2.mul(6.2832).add(bi.mul(2.1)), dir = vec2(cos(a), sin(a)); const xz0 = world.add(vec2(h1, h2)).mul(C), xz = near ? xz0 : xz0.add(dir.mul(hb.mul(.08).add(.02)));
    const muv = xz0.sub(maps.ext.xy).div(maps.ext.z).add(.5); const wt = texture(maps.w, muv).level(0), hy = texture(maps.h, muv).level(0).r; const clump = nz(xz0.mul(.09)).level(0).r; const inR = smoothstep(R, R * .66, length(xz0.sub(cen))); const dens = smoothstep(h3.mul(.75).add(.12), h3.mul(.75).add(.32), wt.x).mul(inR);
    // Blades never stand between the eye and what it looks at: on that line, and right under the lens, they are only as tall as fits below it.
    const eye = cameraPosition, to = U.sight.xz.sub(eye.xz), s1 = saturate(dot(xz0.sub(eye.xz), to).div(dot(to, to).max(.01))), aside = length(xz0.sub(eye.xz).sub(to.mul(s1))), under = mix(eye.y, U.sight.y, s1).sub(hy).sub(.2).max(.03), lensD = length(xz0.sub(eye.xz)); const room = min(mix(under, float(9), smoothstep(s1.mul(.14).add(.26), s1.mul(.3).add(.6), aside)), mix(eye.y.sub(hy).sub(.16).max(.03), float(9), smoothstep(.45, 1.15, lensD)));
    const thin = near ? float(0) : smoothstep(FAR * .67, FAR * .96, lensD), gone = near ? float(1) : float(1).sub(thin.mul(step(LEFT, rank)));
    const H = float(o.h ?? .34).mul((near ? h1 : hb).mul(.7).add(.55)).mul(clump.mul(.95).add(.5)).mul(dens).mul(gone).min(room), W = float(o.w ?? .0135).mul(h3.mul(.5).add(.8)).mul(max(1, length(vec3(xz0.x, hy, xz0.y).sub(cameraPosition)).mul(near ? .10 : .095))).mul(thin.mul(WIDER - 1).add(1)); const lean = dir.yx.mul(vec2(-1, 1)).mul((near ? h3 : hb).mul(.55).add(near ? .12 : .26));
    const wpos = Fn(() => {
      const p0 = vec3(xz.x, hy, xz.y).toVar(), tt = mix(t.mul(t), t, thin).toVar(); const wd = windAt(p0, float(.62)); const push = vec2(0).toVar(), press = float(0).toVar(); Loop({ start: int(0), end: int(6), type: 'int', condition: '<' }, ({ i }: any) => { const b = (U.bend as any).element(i), v = xz.sub(b.xz), d = length(v), f = smoothstep(b.w, 0, d).mul(smoothstep(1.3, .2, abs(b.y.sub(hy)))); push.addAssign(v.div(d.add(.05)).mul(f)); press.assign(max(press, f)); });
      const pull = lean.add(wd.xz.mul(1.7)).add(push.mul(1.3)).toVar(), off = pull.div(dot(pull, pull).mul(1.1).add(1).sqrt()).mul(H).toVar(); /* a gust bends a blade, it never makes it longer */ const y = t.mul(H).mul(float(1).sub(press.mul(.74))).sub(dot(off, off).div(H.add(.02)).mul(.46).mul(tt)); const side2 = dir.mul(sx).mul(W).mul(mix(float(1).sub(t.mul(.55)), float(1).sub(t).mul(1.22), thin)); return p0.add(vec3(off.x.mul(tt).add(side2.x), y.sub(.02), off.y.mul(tt).add(side2.y)));
    })();
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(wpos, 1));
    const c3 = (h: number) => { const q = new THREE.Color(h); return vec3(q.r, q.g, q.b); }, root = o.soil ? mix(c3(o.root), c3(o.soil), .72) : c3(o.root), tip = c3(o.tip);
    const lit = varying(Fn(() => { // the colour of this corner, in its light and through the air; and how much of it a vein can lighten
      const P = wpos.toVar(), vH = near ? h1 : hb, L = texture(maps.l, muv).level(0).rgb.toVar(), C = texture(maps.c, muv).level(0).toVar(), V = normalize(U.camPos.sub(P)), N = normalize(vec3(dir.x.mul(sx).mul(.55).add(vH.sub(.5).mul(.4)), 1, dir.y.mul(sx).mul(.55).add(clump.sub(.5).mul(.4)))).toVar();
      // the same slow drifts of warm and cool that lie across the turf (see groundMaterial)
      const G = mix(vec3(.84, .90, 1.10), vec3(1.14, 1.03, .84), nz(xz0.mul(.037)).level(0).r).mul(nz(xz0.mul(.0093).add(.4)).level(0).r.mul(.5).add(.75)); const c = mix(root, tip, smoothstep(.12, 1, t).mul(vH.mul(.42).add(.66))).mul(lin(C.rgb).mul(4.67)).mul(G).toVar(); c.mulAssign(mix(vec3(.90, .97, 1.05), vec3(1.14, 1.05, .82), clump));
      c.assign(mix(c, vec3(.80, .86, .95), U.snow.mul(smoothstep(.35, .9, t)).mul(.8)));
      const sh = smoothstep(.2, .8, sun.corner(P)).toVar(), ao = mix(mix(float(1), float(near ? .56 : .50), dens), float(1.08), smoothstep(0, .75, t)).mul(C.a.mul(.6).add(.4)).toVar(); const nl = saturate(dot(N, U.sunDir)).mul(.75).add(.30), amb = ambient(N).mul(ao).toVar(), sunE = U.sunCol.mul(U.sunPow); const col = c.mul(amb).mul(mix(U.shadeTint, vec3(1), sh.mul(.6).add(.3))).add(c.mul(sunE).mul(sh).mul(nl).mul(ao).mul(.95)).toVar();
      col.addAssign(c.mul(vec3(1.3, 1.15, .5)).mul(sunE).mul(pow(saturate(dot(V, U.sunDir.negate()).mul(.6).add(.45)), 3)).mul(sh).mul(t).mul(.9)); const gs = smoothstep(.62, .85, nz(P.xz.mul(.021).sub(vec2(U.wind.x, U.wind.y).mul(U.time.mul(.075).mul(U.wind.z.mul(.5).add(.5))))).level(0).r); col.addAssign(c.mul(sunE.mul(sh).add(amb)).mul(gs).mul(t).mul(.38));
      col.addAssign(c.mul(L.mul(L).mul(2.4).mul(U.lampK).add(lampLight(P, N, V, float(0), float(.7), float(0), float(20), true).rgb)).mul(ao)); const f = airAt(P, U.camPos).toVar(), all = sane(mix(col.mul(.93), f.rgb, f.a)).toVar(), sum = vec3(1).toVar(); return vec4(all, t.mul(.30).add(.10).mul(saturate(dot(col, sum).mul(float(1).sub(f.a)).div(dot(all, sum).max(1e-4)))));
    })()), across = varying(sx);
    m.colorNode = Fn(() => vec4(max(lit.rgb.mul(saturate(float(1).sub(abs(across))).mul(lit.w).add(1)), vec3(0)), 1))(); // a pale vein down the middle
    m.mrtNode = mrt({ aux: gbuf(vec2(0), ID.foliage) });
    for (const seg of near ? [3, 2] : [2, 1]) { const q = patch(T, order, blades, seg, most), x = new THREE.Mesh(q.g, m); x.frustumCulled = false; x.name = 'grass'; this.parts.push({ m: x, ...q }); this.add(x); }
    if (!near) { const q = patch(T, order.slice(0, Math.ceil(T * T * .5)), blades, 1, most), x = this.glass = new THREE.Mesh(q.g, m); x.frustumCulled = false; x.name = 'grass'; x.visible = false; this.parts.push({ m: x, ...q }); this.add(x); }
    this.share(1);
  }
  /** The blades seen by the eye itself. */ get stand() { return this.parts.filter(p => p.m !== this.glass).map(p => p.m); }
  /** Fewer blades, evenly. */
  share(k: number) { const n = this.T * this.T, [a, b] = this.parts, part = (p: typeof a, v: number) => p.g.setDrawRange(0, Math.round(n * v) * (p.per / n)); part(a, k); part(b, this.blades === 1 ? k : k * LEFT); }
  /** Which patches there are to draw, nearest first. */
  follow(cam: THREE.PerspectiveCamera, c: THREE.Vector3, f: THREE.Vector3) {
    const { R, wide, T, cell, tall, most, far, spots: A, F, M, box } = this, half = Math.ceil(R * 2 / cell) % 2 / 2, lean0 = tall * .95 + .12, { h: high, w: grows, n, x0, z0, size } = this.maps.at, step = size / (n - 1), left = x0 - size / 2, top = z0 - size / 2, hold = (v: number) => v < 0 ? 0 : v > n - 1 ? n - 1 : v;
    const X = c.x + f.x * R * .72, Z = c.z + f.z * R * .72; (this.cen as any).value.set(X, Z); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem); let k = 0;
    for (let j = Math.floor((Z - R) / wide); j * wide < Z + R; j++) for (let i = Math.floor((X - R) / wide); i * wide < X + R; i++) {
      const x = i * wide + half * cell, z = j * wide + half * cell, dx = Math.max(x - X, 0, X - x - wide), dz = Math.max(z - Z, 0, Z - z - wide); if (dx * dx + dz * dz > R * R || k >= most) continue;
      let any = 0, lo = 1e9, hi = -1e9; const i1 = hold(Math.ceil((x + wide - left) / step)), j1 = hold(Math.ceil((z + wide - top) / step)); for (let q = hold(Math.floor((z - top) / step)); q <= j1; q++) for (let p = hold(Math.floor((x - left) / step)); p <= i1; p++) { const e = q * n + p, y = high[e]; if (grows[e * 4] > any) any = grows[e * 4]; if (y < lo) lo = y; if (y > hi) hi = y; }
      if (any < 30) continue; /* below .12 no blade stands */ box.min.set(x - lean0, lo - .1, z - lean0); box.max.set(x + wide + lean0, hi + tall, z + wide + lean0); if (!F.intersectsBox(box)) continue;
      const ex = Math.max(x - c.x, 0, c.x - x - wide), ez = Math.max(z - c.z, 0, c.z - z - wide), d = ex * ex + ez * ez; let q = k++; for (; q > 0 && far[q - 1] > d; q--) { far[q] = far[q - 1]; A[q * 2] = A[q * 2 - 2]; A[q * 2 + 1] = A[q * 2 - 1]; } far[q] = d; A[q * 2] = i * T; A[q * 2 + 1] = j * T;
    }
    const edge = this.blades === 1 ? 4.2 : FAR, full = edge * edge; let s = 0; while (s < k && far[s] < full) s++; const put = (p: typeof this.parts[0], a: number, b: number) => { (p.plot.array as Float32Array).set(A.subarray(a * 2, b * 2)); p.g.instanceCount = b - a; if (p.m !== this.glass) p.m.visible = b > a; if (b > a) { p.plot.clearUpdateRanges(); p.plot.addUpdateRange(0, (b - a) * 2); p.plot.needsUpdate = true; } };
    const [a, b, g] = this.parts; put(a, 0, s); put(b, s, k); if (g) put(g, 0, k); this.visible = k > 0; if (this.wake) { for (const p of this.parts) { p.g.instanceCount ||= 1; if (p.m !== this.glass) p.m.visible = true; } this.visible = true; }
  }
}
