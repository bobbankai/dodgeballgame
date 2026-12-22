// Grass that is only ever around you: blades live on a grid that wraps as the eye moves, bending to wind and to feet.
// Two growths: single blades set thick near the eye, and three-bladed tufts that carry the field on to the distance.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uniform, texture, attribute, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, normalize, dot, mix, smoothstep, saturate, pow, mrt, floor, sin, cos, varying, length, max, positionGeometry, abs, Loop, int } from './tsl';
import { U } from './env'; import { sane, nz, hash12 } from './noise'; import { ID, gbuf } from './gbuf'; import { ambient, lampLight, throughAir } from './lit'; import { SunShadow } from './shadow'; import { windAt, lin } from './paint';
export type GrassOpt = { root: number; tip: number; h?: number; w?: number; dry?: number; radius?: number; count?: number; flower?: number; /** Colour of the painted turf below, so blades grow out of it. */ soil?: number };
type Maps = { h: THREE.Texture; w: THREE.Texture; l: THREE.Texture; c: THREE.Texture; ext: any };
export function makeGrass(o: GrassOpt, maps: Maps, sun: SunShadow, k: number) {
  const d = (o.count ?? 60000) / 64000 * k, R = (o.radius ?? 24) * (k < .5 ? .78 : 1);
  return [growth(o, maps, sun, 40000 * d, 8.5, 1, 3), growth(o, maps, sun, 27000 * d, R, 3, 2)];
}
function growth(o: GrassOpt, maps: Maps, sun: SunShadow, count: number, R: number, blades: number, seg: number) {
  const side = Math.ceil(Math.sqrt(count)), cell = R * 2 / side, near = blades === 1; const g = new THREE.InstancedBufferGeometry(), P: number[] = [], I: number[] = [];
  for (let b = 0; b < blades; b++) { const o0 = P.length / 3; for (let i = 0; i < seg; i++) P.push(-1, i / seg, b, 1, i / seg, b); P.push(0, 1, b); for (let i = 0; i < seg - 1; i++) { const a = o0 + i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } I.push(o0 + (seg - 1) * 2, o0 + (seg - 1) * 2 + 1, o0 + seg * 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const ids = new Float32Array(side * side * 2); for (let i = 0; i < side * side; i++) { ids[i * 2] = i % side; ids[i * 2 + 1] = Math.floor(i / side); } g.setAttribute('cell', new THREE.InstancedBufferAttribute(ids, 2)); g.instanceCount = side * side;
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = 'grass'; m.side = THREE.DoubleSide; const id = attribute('cell', 'vec2'), t = positionGeometry.y, sx = positionGeometry.x, bi = positionGeometry.z; const cen = uniform(new THREE.Vector2()), S = float(side), C = float(cell);
  const base = floor(cen.div(C)), rel = id.sub(base).sub(floor(id.sub(base).div(S)).mul(S)).sub(S.mul(.5)), world = base.add(rel); const h1 = hash12(world), h2 = hash12(world.add(17.3)), h3 = hash12(world.add(41.9)), hb = hash12(world.add(bi.mul(7.31)).add(3.7)); const a = h2.mul(6.2832).add(bi.mul(2.1)), dir = vec2(cos(a), sin(a)); const xz0 = world.add(vec2(h1, h2)).mul(C), xz = near ? xz0 : xz0.add(dir.mul(hb.mul(.08).add(.02)));
  const muv = xz0.sub(maps.ext.xy).div(maps.ext.z).add(.5); const wt = texture(maps.w, muv).level(0), hy = texture(maps.h, muv).level(0).r; const clump = nz(xz0.mul(.09)).r; const inR = smoothstep(R, R * .66, length(xz0.sub(cen))); const dens = smoothstep(h3.mul(.75).add(.12), h3.mul(.75).add(.32), wt.x).mul(inR);
  const H = float(o.h ?? .34).mul((near ? h1 : hb).mul(.7).add(.55)).mul(clump.mul(.95).add(.5)).mul(dens), W = float(o.w ?? .0135).mul(h3.mul(.5).add(.8)).mul(max(1, length(vec3(xz0.x, hy, xz0.y).sub(cameraPosition)).mul(near ? .10 : .095))); const lean = dir.yx.mul(vec2(-1, 1)).mul((near ? h3 : hb).mul(.55).add(near ? .12 : .26));
  const wpos = Fn(() => {
    const p0 = vec3(xz.x, hy, xz.y).toVar(), tt = t.mul(t); const wd = windAt(p0, float(.62)); const push = vec2(0).toVar(), press = float(0).toVar(); Loop({ start: int(0), end: int(6), type: 'int', condition: '<' }, ({ i }: any) => { const b = (U.bend as any).element(i), v = xz.sub(b.xz), d = length(v), f = smoothstep(b.w, 0, d).mul(smoothstep(1.3, .2, abs(b.y.sub(hy)))); push.addAssign(v.div(d.add(.05)).mul(f)); press.assign(max(press, f)); });
    const off = lean.mul(H).add(wd.xz.mul(H).mul(1.7)).add(push.mul(H).mul(1.3)); const y = t.mul(H).mul(float(1).sub(press.mul(.6))).sub(dot(off, off).div(H.add(.02)).mul(.28).mul(tt)); const side2 = dir.mul(sx).mul(W).mul(float(1).sub(t.mul(.55))); return p0.add(vec3(off.x.mul(tt).add(side2.x), y.sub(.02), off.y.mul(tt).add(side2.y)));
  })();
  m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(wpos, 1)); const vP = varying(wpos), vT = varying(t), vH = varying(near ? h1 : hb), vL = varying(texture(maps.l, muv).level(0).rgb), vC = varying(texture(maps.c, muv).level(0)), vS = varying(clump), vX = varying(sx), vD = varying(dir), vF = varying(dens);
  // the same slow drifts of warm and cool that lie across the turf (see groundMaterial)
  const vG = varying(mix(vec3(.84, .90, 1.10), vec3(1.14, 1.03, .84), nz(xz0.mul(.037)).level(0).r).mul(nz(xz0.mul(.0093).add(.4)).level(0).r.mul(.5).add(.75)));
  const c3 = (h: number) => { const q = new THREE.Color(h); return vec3(q.r, q.g, q.b); }, root = o.soil ? mix(c3(o.root), c3(o.soil), .72) : c3(o.root), tip = c3(o.tip);
  m.colorNode = Fn(() => {
    const P = vP.toVar(), V = normalize(cameraPosition.sub(P)), N = normalize(vec3(vD.x.mul(vX).mul(.55).add(vH.sub(.5).mul(.4)), 1, vD.y.mul(vX).mul(.55).add(vS.sub(.5).mul(.4)))); const c = mix(root, tip, smoothstep(.12, 1, vT).mul(vH.mul(.42).add(.66))).mul(lin(vC.rgb).mul(4.67)).mul(vG).toVar(); c.mulAssign(mix(vec3(.90, .97, 1.05), vec3(1.14, 1.05, .82), vS)); c.mulAssign(float(1).sub(abs(vX)).mul(vT.mul(.30).add(.10)).add(.93)); // a pale vein down the middle
    c.assign(mix(c, vec3(.80, .86, .95), U.snow.mul(smoothstep(.35, .9, vT)).mul(.8)));
    const sh = smoothstep(.2, .8, sun.at(P, vec3(0, 1, 0))).toVar(), ao = mix(mix(float(1), float(near ? .56 : .50), vF), float(1.08), smoothstep(0, .75, vT)).mul(vC.a.mul(.6).add(.4)); const nl = saturate(dot(N, U.sunDir)).mul(.75).add(.30), amb = ambient(N).mul(ao), sunE = U.sunCol.mul(U.sunPow); const col = c.mul(amb).mul(mix(U.shadeTint, vec3(1), sh.mul(.6).add(.3))).add(c.mul(sunE).mul(sh).mul(nl).mul(ao).mul(.95)).toVar();
    col.addAssign(c.mul(vec3(1.3, 1.15, .5)).mul(sunE).mul(pow(saturate(dot(V, U.sunDir.negate()).mul(.6).add(.45)), 3)).mul(sh).mul(vT).mul(.9)); const gs = smoothstep(.62, .85, nz(P.xz.mul(.021).sub(vec2(U.wind.x, U.wind.y).mul(U.time.mul(.075).mul(U.wind.z.mul(.5).add(.5))))).r); col.addAssign(c.mul(sunE.mul(sh).add(amb)).mul(gs).mul(vT).mul(.38));
    col.addAssign(c.mul(vL.mul(vL).mul(2.4).mul(U.lampK).add(lampLight(P, N, V, float(0), float(.7), float(0), float(20), true).rgb)).mul(ao)); return vec4(sane(throughAir(col, P)), 1);
  })();
  m.mrtNode = mrt({ aux: gbuf(vec2(0), ID.foliage, (cameraViewMatrix as any).mul(vec4(vP, 1)).z.negate()) }); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'grass'; (mesh as any).follow = (c: THREE.Vector3, f: THREE.Vector3) => { (cen as any).value.set(c.x + f.x * R * .72, c.z + f.z * R * .72); }; return mesh as any;
}
