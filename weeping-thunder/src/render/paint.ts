// Places: painted surfaces, ground, leaves. Two texture arrays hold twenty hand-painted layers (colour + height, relief +
// crevice + gloss), tinted per vertex, with occlusion and lantern light traced offline; moss, snow, damp and puddles are
// decided here from the shape itself.
import * as THREE from 'three/webgpu';
import { screenCoordinate, Fn, If, vec2, vec3, vec4, float, int, common, texture, uv, attribute, normalWorld, normalView, positionWorld, positionView, positionLocal, cameraPosition, normalize, dot, cross, mix, smoothstep, saturate, max, min, abs, round, pow, exp2, mrt, sin, dFdx, dFdy, fwidth, length, reflect, modelWorldMatrix, sign, sqrt, log2, screenUV, step, floor, fract, inverseSqrt, select, output, varying } from './tsl';
import { U } from './env'; import { ambient, lampLight, lampShape, throughAir, airAt, tilt, inSight } from './lit'; import { handOver } from './keep'; import { SunShadow } from './shadow'; import { sane, painted, nz, brush, hash12, within, ANISO } from './noise'; import { ID, gbuf } from './gbuf'; import { skyColor } from './sky'; import { grabImage } from '../core/net';
export const LAYERS = ['planks', 'beam', 'bark', 'ceramic', 'plaster', 'rock', 'masonry', 'paving', 'dirt', 'grass', 'moss', 'thatch', 'metal', 'snow', 'litter', 'gravel', 'kawara', 'tatami', 'barrel', 'cloth'];
const LI = (n: string) => LAYERS.indexOf(n), COLS = 5;
/** An attribute with something packed in its fourth number. three shares attributes by name, so without a name of its own `normal` as xyz anywhere in the shader would cut the w off everywhere. */
const packed = (n: string) => { const a: any = attribute(n, 'vec4'); a.getHash = () => n + '.xyzw'; return a; };
export const lin = (c: any) => c.mul(c).mul(c.mul(.305306).add(.682171)).add(c.mul(.012523));
let paint: THREE.DataArrayTexture, relief: THREE.DataArrayTexture, leaves: THREE.Texture, sun: SunShadow; export const mirrorTex = { node: null as any, on: common(0), size: common(new THREE.Vector2(4, 4)), /** the eye the picture was made for */ mat: common(new THREE.Matrix4()) };
const array = (d: Uint8Array, s: number, n: number) => { const t = new THREE.DataArrayTexture(d as any, s, s, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO(8); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
export async function paintInit(s: SunShadow, size = 512) {
  sun = s; if (paint) return; const dir = size > 512 ? 'hi' : 'lo', n = LAYERS.length, B = size * size * 4;
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true })!; const A = new Uint8Array(B * n), R = new Uint8Array(B * n);
  // one sheet at a time, so a phone never holds them all decoded at once
  const read = async (url: string, fn: (i: number, p: Uint8ClampedArray) => void) => { const b = await grabImage(url), w = b.width / COLS; for (let i = 0; i < n; i++) { x.drawImage(b, (i % COLS) * w, Math.floor(i / COLS) * w, w, w, 0, 0, size, size); fn(i * B, x.getImageData(0, 0, size, size).data); } b.close(); };
  await read(`env/${dir}/paint.webp`, (o, p) => { for (let k = 0; k < B; k += 4) { A[o + k] = p[k]; A[o + k + 1] = p[k + 1]; A[o + k + 2] = p[k + 2]; } });
  await read(`env/${dir}/relief.jpg`, (o, p) => { for (let k = 0; k < B; k += 4) { R[o + k] = p[k]; R[o + k + 1] = p[k + 1]; R[o + k + 2] = p[k + 2]; } });
  await read('env/lo/form.jpg', (o, p) => { for (let k = 0; k < B; k += 4) { A[o + k + 3] = p[k]; R[o + k + 3] = p[k + 1]; } });
  paint = handOver(array(A, size, n)); relief = handOver(array(R, size, n)); c.width = c.height = 0;
  const [l, la] = await Promise.all(['env/leaves.webp', 'env/leaves_a.webp'].map(grabImage)); const lc = document.createElement('canvas'); lc.width = l.width; lc.height = l.height; const lx = lc.getContext('2d', { willReadFrequently: true })!; lx.drawImage(l, 0, 0); const L = lx.getImageData(0, 0, l.width, l.height); lx.drawImage(la, 0, 0); const M = lx.getImageData(0, 0, l.width, l.height).data; for (let k = 0; k < M.length; k += 4) L.data[k + 3] = M[k]; l.close(); la.close();
  const T = leaves = new THREE.DataTexture(new Uint8Array(L.data.buffer), l.width || lc.width, l.height || lc.height, THREE.RGBAFormat); T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.anisotropy = ANISO(4); T.needsUpdate = true; handOver(T); lc.width = lc.height = 0;
}
/** Colour (times two) and height. */
export const pt = (p: any, layer: any) => texture(paint, p).depth(int(layer));
/** Tilt xy, crevice..edge, gloss. */
export const rl = (p: any, layer: any) => texture(relief, p).depth(int(layer));
export const leafTex = () => leaves;
/** Wind as it crosses the land: long gusts with a shiver on top. */
export const windAt = (P: any, s: any) => { const w = U.wind, g = nz(P.xz.mul(.021).sub(vec2(w.x, w.y).mul(U.time.mul(.075).mul(w.z.mul(.5).add(.5))))).r; const k = smoothstep(.3, .8, g).mul(1.25).add(.12); const sh = sin(U.time.mul(5.3).add(P.x.mul(1.9)).add(P.y.mul(2.3)).add(P.z.mul(1.7))).mul(.10).add(sin(U.time.mul(2.1).add(P.x.mul(.6)).add(P.z.mul(.8))).mul(.16)); const f = k.add(sh).mul(w.z).mul(s); return vec3(w.x.mul(f), f.abs().mul(-.22), w.y.mul(f)); };
/** Rings where drops land. */
const drops = (p: any, t: any) => { const q = p.mul(2.6), i = floor(q), f = fract(q).sub(.5), h = hash12(i), a = fract(t.mul(h.mul(.5).add(.9)).add(h.mul(7))), c = vec2(hash12(i.add(3.1)), hash12(i.add(9.7))).sub(.5).mul(.5), d = f.sub(c), r = length(d); const w = sin(r.sub(a.mul(.42)).mul(62)).mul(smoothstep(.09, 0, abs(r.sub(a.mul(.42))))).mul(float(1).sub(a)); return d.div(r.add(.01)).mul(w); };
const rings2 = (p: any) => drops(p, U.time).add(drops(p.mul(1.37).add(.43), U.time.add(.5)));
/** Slopes of the rings in xy. Further off they are drawn larger, and give way before they are finer than the picture (z: how much is left). */
export const rainRipple = (p: any, where: any = null) => Fn(() => {
  const a = dFdx(p), b = dFdy(p), f = sqrt(max(dot(a, a), dot(b, b))).toVar(), k = smoothstep(.034, .016, f).toVar(), sum = vec2(0).toVar(), some = k.greaterThan(0).and(U.rain.greaterThan(0));
  If(where ? some.and(where) : some, () => { const big = smoothstep(.006, .014, f).toVar(); If(big.lessThan(1), () => { sum.addAssign(rings2(p).mul(big.oneMinus())); }); If(big.greaterThan(0), () => { sum.addAssign(rings2(p.mul(.42)).mul(.8).mul(big)); }); });
  return vec3(sum.mul(k), k).mul(U.rain);
})();
/** The mirrored world as a point of the surface shows it. The mirror's picture may be a frame or two old, so the point is looked up
 *  where that picture has it; otherwise reflections swim whenever the eye turns. Rough water smears it, mostly downwards; where ripples bend it faster than
 *  there are pixels to show it, the smaller copies answer, so it never breaks into specks. */
export const mirrored = (P: any, bend: any, smear: any, sky: any, much: any) => Fn(() => {
  const seen = vec3(sky).toVar(), sm = float(smear).toVar(), mu = float(much).toVar();
  If(mirrorTex.on.greaterThan(0), () => {
    const c = mirrorTex.mat.mul(vec4(P.x, U.waterY.mul(2).sub(P.y), P.z, 1)).toVar(), at = c.xy.div(c.w).mul(vec2(.5, -.5)).add(.5), p = at.add(vec2(bend.x.negate(), bend.y)).toVar(), a = dFdx(p).mul(mirrorTex.size), b = dFdy(p).mul(mirrorTex.size), lod = log2(max(max(dot(a, a), dot(b, b)), 1e-4)).mul(.5).add(.35).max(sm.mul(3.2)).clamp(0, 5).toVar();
    const out = max(abs(p.x.sub(.5)), abs(p.y.sub(.5))).sub(.5), k = smoothstep(.06, 0, out).mul(mirrorTex.on).mul(mu).toVar(); // past the edge of that picture only the sky is known
    If(k.greaterThan(0), () => { const o = vec2(0, sm.mul(.030)); seen.assign(mix(seen, mirrorTex.node(p, lod).mul(.44).add(mirrorTex.node(p.add(o), lod.add(.5)).mul(.28)).add(mirrorTex.node(p.sub(o), lod.add(.5)).mul(.28)), k)); });
  });
  return seen;
})();
/** What a wet or still surface gives back. */
export const reflection = (P: any, N: any, V: any, rough: any, smear: any = float(.25)) => { const R = reflect(V.negate(), N), s = skyColor(normalize(vec3(R.x, max(R.y, .02), R.z))); return mirrorTex.node ? mirrored(P, N.xz.mul(rough), smear, s, smoothstep(.55, .1, abs(P.y.sub(U.waterY)))) : s; };
/** Shared last step: light a painted surface. `cav` runs from crevice (-1) to worn edge (+1). */
function light(o: { base: any; N: any; N0: any; P: any; V: any; ao: any; cav: any; baked: any; gloss: any }) {
  const { N, N0, P, V, cav } = o, gloss = saturate(o.gloss).toVar(), dark = max(cav.negate(), 0).toVar(), edge = max(cav, 0).toVar(); const base = o.base.mul(edge.mul(.30).add(1)).toVar();
  const ao = o.ao.mul(float(1).sub(dark.mul(.45))).toVar(), nl = dot(N, U.sunDir).toVar(), sh = smoothstep(.12, .88, sun.at(P, N0, nl.greaterThan(-.03))).toVar();
  // light keeps climbing as a face turns to the sun, so carving shows on the bright side too
  const lit = mix(saturate(nl.mul(1.12)), smoothstep(-.03, .46, nl), .42).mul(sh).toVar(), sunE = U.sunCol.mul(U.sunPow).toVar();
  const lum = dot(base, vec3(.3, .59, .11)), rich = mix(vec3(lum), base, 1.10).max(0).toVar();
  const occ = pow(ao, 1.15).toVar(), amb = ambient(N).mul(mix(U.shadeN.mul(.26), vec3(1), occ)).toVar();
  const col = rich.mul(amb).mul(mix(mix(vec3(1), U.shadeN, .34), vec3(1), lit)).add(base.mul(sunE).mul(lit).mul(occ.mul(.35).add(.65))).toVar();
  col.addAssign(base.mul(sunE).mul(vec3(1, .42, .18)).mul(sh.mul(float(1).sub(sh))).mul(saturate(nl)).mul(.9)); // the warm seam where shadow ends
  col.addAssign(base.mul(U.fogSun).mul(U.sunPow).mul(saturate(N.y.negate().mul(.5).add(.5))).mul(occ).mul(.06));
  const sp = exp2(gloss.mul(7).add(2.5)).toVar(), L = lampShape(P, N, N0, V, sp), bk = o.baked.mul(U.lampK).mul(L.shape).toVar(); bk.divAssign(max(bk.r, max(bk.g, bk.b)).mul(.30).add(1)); // near a lamp the eye closes a little
  const dy = L.dyn; dy.divAssign(max(dy.r, max(dy.g, dy.b)).mul(dot(rich, vec3(.21, .71, .08)).mul(.55).add(.28)).add(1)); // a flash lights snow up, it does not wipe it out
  col.addAssign(rich.mul(bk.add(dy)).mul(occ.mul(.4).add(.6)));
  const g2 = gloss.mul(gloss).toVar(), nh = saturate(dot(N, normalize(U.sunDir.add(V)))); col.addAssign(sunE.mul(pow(nh, sp)).mul(sh).mul(saturate(nl.mul(3))).mul(g2.mul(1.5).add(.012))); col.addAssign(L.spc.mul(g2.mul(1.3).add(.01)).mul(occ));
  // bright worn edges catch whatever light there is
  col.addAssign(rich.add(.03).mul(edge).mul(amb.mul(.5).add(sunE.mul(sh).mul(.22)).add(bk.mul(.4))).mul(.5));
  return { col, occ, gloss, bk };
}
const auxOf = (id: number, much?: any) => mrt({ aux: gbuf(normalView, id, much) });
const SNOW = vec3(.82, .87, .95);
/** `hung`: what hangs overhead (roofs, banners, awnings, lanterns) dissolves where it comes between the eye and the hero. Kept apart from the walls, which stay solid and cheap. */
export function paintMaterial(hung = false) {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = hung ? 'hung' : 'paint'; if (hung) m.maskNode = fract(fract(dot(screenCoordinate.xy.floor(), vec2(.06711056, .00583715))).mul(52.9829189)).greaterThanEqual(inSight(positionWorld, .62, .7).mul(U.sight.w).mul(1.02)); const nA = packed('normal'), pA = packed('position'), cA = painted('color'), lA = painted('lit');
  const R = modelWorldMatrix.mul(vec4(1, 0, 0, 0)).x; m.positionNode = positionLocal.add(windAt(modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, pA.w.mul(pA.w).mul(.55)).div(R));
  m.colorNode = Fn(() => {
    const P = positionWorld.toVar(), N0 = normalize(normalWorld).toVar(), V = normalize(cameraPosition.sub(P)).toVar(), layer = round(nA.w.mul(127)).toVar(), q = uv();
    const s = pt(q, layer).toVar(), r = rl(q, layer).toVar(), big = nz(P.xz.mul(.043).add(P.y.mul(.031))).toVar(), dab = brush(q.mul(3.7)).toVar(), glow = lA.w.toVar(), lamp = smoothstep(.02, .2, glow).toVar();
    // paper and lit glass keep only a whisper of the wall's relief
    const t = r.xy.mul(2).sub(1).add(dab.rg.sub(.5).mul(.16)).mul(mix(float(1), float(.25), lamp)).toVar(), cav = r.z.mul(2).sub(1).mul(mix(float(1), float(.2), lamp)).toVar(), N = tilt(N0, P, q, t).toVar();
    const base = lin(cA.rgb).mul(mix(s.rgb.mul(2), vec3(1), lamp.mul(.7))).toVar(); base.mulAssign(dab.b.sub(.5).mul(.16).add(1)); base.mulAssign(mix(vec3(.86, .90, 1.08), vec3(1.12, 1.03, .88), big.r));
    base.mulAssign(mix(vec3(.70, .66, .70), vec3(1), smoothstep(.2, .75, cA.a.add(big.g.sub(.5).mul(.3))))); // grime where things meet
    // moss starts in the joints and where things meet, and spreads from there in patches
    const ms = float(0).toVar(), sn = float(0).toVar(); // a place without moss or snow does not ask for them
    If(U.moss.greaterThan(0), () => { const mp = nz(P.xz.mul(.17).add(P.y.mul(.11))).r.add(float(.5).sub(s.a).mul(.42)).add(float(1).sub(cA.a).mul(.40)); ms.assign(smoothstep(.58, .92, N0.y.mul(.6).add(N.y.mul(.4))).mul(smoothstep(.50, .68, mp)).mul(U.moss).mul(float(1).sub(lamp))); base.assign(mix(base, U.mossCol.mul(pt(P.xz.mul(.42), LI('moss')).rgb.mul(2)), ms.mul(.85))); });
    If(U.snow.greaterThan(0), () => { sn.assign(smoothstep(.42, .60, N0.y.add(s.a.sub(.5).mul(.30)).add(big.g.sub(.5).mul(.55))).mul(U.snow).mul(smoothstep(.12, .45, cA.a))); base.assign(mix(base, SNOW.mul(pt(P.xz.mul(.2), LI('snow')).rgb.mul(2)), sn)); N.assign(normalize(mix(N, N0, sn.mul(.7)))); });
    cav.mulAssign(float(1).sub(max(sn, ms.mul(.6)).mul(.8)));
    const wet = U.wet.mul(float(1).sub(sn)).mul(smoothstep(-.3, .6, N0.y).mul(.55).add(.45)).toVar(); base.mulAssign(mix(1, .70, wet)); const gloss = mix(r.w, float(.74).sub(s.a.mul(.22)), wet.mul(.85)).mul(float(1).sub(sn.mul(.6))).mul(float(1).sub(ms.mul(.6))).toVar();
    const L = light({ base, N, N0, P, V, ao: cA.a, cav, baked: lA.rgb.mul(lA.rgb).mul(2), gloss }), col = L.col;
    const fr = pow(float(1).sub(saturate(dot(N, V))), 4).mul(.9).add(.05); col.addAssign(reflection(P, N, V, float(.05)).mul(fr).mul(L.gloss).mul(L.occ).mul(.62));
    If(glow.greaterThan(0), () => { const gq = vec2(P.x.add(P.z), P.y).mul(.21); col.addAssign(lin(cA.rgb).mul(vec3(1, .86, .68)).mul(pow(vec3(1, .90, .78), glow.mul(1.2))).mul(glow.mul(glow)).mul(s.r.mul(.7).add(.65)).mul(within(nz(gq), gq).g.mul(.5).add(.87)).mul(dab.a.sub(.5).mul(.10).add(1)).mul(2.15).mul(pow(saturate(dot(N0, V)).mul(.55).add(.45), 1.4))); });
    return vec4(sane(throughAir(col, P)), 1);
  })();
  m.mrtNode = auxOf(ID.env); return m;
}
export function leafMaterial() {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = 'leaf'; m.side = THREE.DoubleSide; m.alphaToCoverage = true; const pA = packed('position'), cA = painted('color'), lA = painted('lit');
  const wp = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, R = modelWorldMatrix.mul(vec4(1, 0, 0, 0)).x; const flut = sin(U.time.mul(7).add(wp.x.mul(7)).add(wp.y.mul(9)).add(wp.z.mul(8))).mul(.022).mul(pA.w).mul(U.wind.z.add(.3)); m.positionNode = positionLocal.add(windAt(wp, pA.w.mul(.42)).add(vec3(flut, flut.mul(.6), flut.negate())).div(R));
  const t = texture(leaves, uv()), lod = max(0, log2(length(fwidth(uv().mul(vec2(2048, 1536)))).max(1e-4))), a = t.a.mul(lod.mul(.2).add(1)); m.maskNode = a.greaterThan(inSight(positionWorld, .30, .4).mul(1.3).add(.30));
  // lamps and air change slowly: at the corners of a card is often enough, and there are many cards behind each other
  const lampV = varying(lA.rgb.mul(lA.rgb).mul(2.4).mul(U.lampK).add(lampLight(positionWorld, normalize(packed('normal').xyz), normalize(cameraPosition.sub(positionWorld)), float(0), float(.7), float(0), float(20), true).rgb)), airV = varying(airAt(positionWorld, U.camPos));
  m.colorNode = Fn(() => {
    const P = positionWorld.toVar(), N = normalize(packed('normal').xyz).toVar(), V = normalize(cameraPosition.sub(P)).toVar(), L = U.sunDir; const cell = floor(uv().x.mul(4)).add(floor(uv().y.mul(3)).mul(4)), own = [2, 5, 6, 9, 11].map(k => smoothstep(.5, 0, abs(cell.sub(k)))).reduce((a: any, b: any) => max(a, b)); // blossoms and plumes carry their own colour
    const drawn = lin(t.rgb).toVar(), val = dot(drawn, vec3(.3, .59, .11)).toVar(), base = lin(cA.rgb).mul(mix(vec3(1), drawn.mul(mix(1.8, .95, own)), .94)).toVar(), br = brush(P.xz.add(P.y).mul(.23)).b.sub(.5).toVar(); base.mulAssign(br.mul(.3).add(1));
    N.assign(normalize(N.add(vec3(br, val.sub(.35).mul(1.1), br.negate()).mul(.42)))); // each painted leaf leans its own way
    const sh = smoothstep(.2, .8, sun.at(P, N, null, 4)).toVar(), nl = dot(N, L).mul(.5).add(.5), lit = smoothstep(.36, .82, nl).mul(sh).toVar(), ao = cA.a.toVar(), occ = ao.mul(ao.mul(.35).add(.65)).toVar();
    const sn = U.snow.mul(smoothstep(.62, .92, N.y.mul(.62).add(val.mul(.55)).add(br.mul(.3)))).toVar(); base.assign(mix(base, SNOW.mul(val.mul(.35).add(.72)), sn.mul(.92)));
    const amb = ambient(N).mul(mix(U.shadeN.mul(.30), vec3(1), occ)).toVar(), sunE = U.sunCol.mul(U.sunPow).toVar(); const tip = mix(vec3(.90, .98, 1.10), vec3(1.16, 1.06, .74), lit); const col = base.mul(tip).mul(amb.mul(mix(mix(vec3(1), U.shadeN, .30), vec3(1), lit)).add(sunE.mul(lit).mul(occ.mul(.6).add(.4)))).toVar();
    const back = pow(saturate(dot(V, L.negate()).mul(.6).add(.45)), 3).mul(sh); col.addAssign(base.mul(vec3(1.3, 1.15, .5)).mul(sunE).mul(back).mul(occ).mul(float(.9).sub(own.mul(.62))));
    col.addAssign(base.mul(lampV).mul(occ.mul(.5).add(.5)));
    const rim = pow(float(1).sub(saturate(dot(N, V))), 3); col.addAssign(skyColor(vec3(0, 1, 0)).mul(U.wet.mul(.16).add(.03)).mul(rim).mul(ao)); return vec4(sane(mix(col, airV.rgb, airV.a)), saturate(a.sub(.46).div(max(fwidth(a), .05)).add(.5)));
  })();
  m.mrtNode = auxOf(ID.foliage, output.a); return m;
}
/** Flowers on a tree that has had none for years: painted clusters at the points `P`, each of which knows its middle, which way it looks and when its turn comes (those next to the trunk
 *  first). `open` goes from 0, none, to 1, all; whatever opens shines for a moment, as if light had got into it. */
export function blossoms(P: number[], open: any, k = 1) {
  const all = P.length / 3, n = Math.round(all * 4 * k), A = new Float32Array(n * 4), W = new Float32Array(n * 4), m0 = [0, 1, 2].map(a => { let s = 0; for (let i = a; i < P.length; i += 3) s += P[i]; return s / all; }); let s = 77; const r = () => (s = s * 16807 % 2147483647) / 2147483647, j = (a: number) => (r() - .5) * a;
  for (let i = 0; i < n; i++) { const q = Math.floor(i * all / n) % all * 3, x = P[q] - m0[0], y = P[q + 1] - m0[1] + 2.5, z = P[q + 2] - m0[2], far = Math.hypot(x, y, z) || 1; A.set([P[q] + j(.62), P[q + 1] + j(.62), P[q + 2] + j(.62), .34 + r() * .34], i * 4); W.set([x / far + j(1.1), y / far + .3 + j(1.1), z / far + j(1.1), Math.min(1, far / 11 * .72 + r() * .28)], i * 4); }
  const b = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.setAttribute('position', b.getAttribute('position')); g.setAttribute('uv', b.getAttribute('uv')); g.setAttribute('spot', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('way', new THREE.InstancedBufferAttribute(W, 4)); g.instanceCount = n;
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = 'bloom'; m.side = THREE.DoubleSide; m.alphaToCoverage = true; const at = attribute('spot', 'vec4'), way = attribute('way', 'vec4'), u = saturate(open.mul(1.26).sub(way.w).div(.24)), size = u.mul(u).mul(float(3).sub(u.mul(2))).mul(sin(u.mul(Math.PI)).mul(.18).add(1)), N0 = normalize(way.xyz), h = way.w.mul(91.7), /* a bunch is round: it never shows its edge */ F = normalize(N0.add(normalize(U.camPos.sub(at.xyz)).mul(1.15))), X = normalize(cross(F, vec3(sin(h), sin(h.mul(1.7).add(2)), sin(h.mul(2.3).add(1))))), Y = cross(F, X);
  const wp = at.xyz.add(windAt(at.xyz, float(.20))).add(X.mul(positionLocal.x).add(Y.mul(positionLocal.y)).mul(at.w).mul(size)); m.positionNode = wp; const vN = varying(N0), vu = varying(u), vh = varying(fract(h)), /* one of four bunches */ vq = varying(floor(fract(vec2(h.mul(3.7), h.mul(7.3))).mul(1.999))), air = varying(airAt(wp, U.camPos));
  const q = uv().mul(.97).add(.015), T = vec2(q.x.add(vq.x).mul(.5).add(2).div(4), float(1).sub(q.y).add(vq.y).mul(.5).div(3)), t = texture(leaves, T), lod = max(0, log2(length(fwidth(T.mul(vec2(2048, 1536)))).max(1e-4))), a = t.a.mul(lod.mul(.2).add(1)); m.maskNode = a.greaterThan(inSight(positionWorld, .30, .4).mul(1.3).add(.30));
  m.colorNode = Fn(() => {
    const V = normalize(cameraPosition.sub(positionWorld)).toVar(), L = U.sunDir, drawn = lin(t.rgb).toVar(), val = dot(drawn, vec3(.3, .59, .11)).toVar(), N = normalize(vN.add(vec3(val.sub(.4).mul(.7)))).toVar(), base = mix(drawn, vec3(1, .90, .93), .42).mul(vh.mul(.18).add(.91)).toVar(), sunE = U.sunCol.mul(U.sunPow).toVar();
    const lit = smoothstep(.34, .80, dot(N, L).mul(.5).add(.5)), back = pow(saturate(dot(V, L.negate()).mul(.6).add(.45)), 2.2); const col = base.mul(ambient(N).mul(val.mul(.5).add(.72)).add(sunE.mul(lit).mul(.85)).add(sunE.mul(vec3(1.1, .78, .74)).mul(back).mul(.26))).toVar(); // the sun comes through them
    col.addAssign(drawn.mul(vec3(1, .66, .40)).mul(vu.mul(float(1).sub(vu)).mul(4))); return vec4(sane(min(mix(col, air.rgb, air.a), vec3(1.5))), saturate(a.sub(.46).div(max(fwidth(a), .05)).add(.5)));
  })();
  m.mrtNode = auxOf(ID.foliage, output.a); const mesh = new THREE.Mesh(g, m); mesh.name = 'bloom'; mesh.frustumCulled = false; return mesh;
}
export type Ground = { layers: string[]; tints: number[]; scales?: number[]; base?: string; baseTint?: number };
/** Four things can lie on the ground; the taller stones of each push through first. */
export function groundMaterial(g: Ground) {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = 'ground'; const cA = painted('color'), lA = painted('lit'), wA = painted('weight'); const T = g.tints.map(c => { const q = new THREE.Color(c); return vec3(q.r, q.g, q.b); }), bT = new THREE.Color(g.baseTint ?? 0x6a5a48);
  m.colorNode = Fn(() => {
    const P = positionWorld.toVar(), N0 = normalize(normalWorld).toVar(), V = normalize(cameraPosition.sub(P)).toVar(), d = length(cameraPosition.sub(P)).toVar(), q0 = P.xz.toVar(), big = nz(q0.mul(.037)).toVar(), wide = nz(q0.mul(.0093).add(.4)).toVar(), br = brush(q0.mul(.27)).toVar(), dab = brush(q0.mul(1.6)).toVar();
    const q = q0.add(nz(q0.mul(.021)).rg.sub(.5).mul(1.4)).toVar(); // a slow drift, so no tile ever quite repeats
    const L0 = LI(g.base || 'dirt'), b0 = pt(q.div(3.1), L0).toVar(); const col0 = vec3(bT.r, bT.g, bT.b).mul(b0.rgb.mul(2)).toVar(), h = b0.a.mul(.8).toVar(), top = b0.a.mul(.55).add(.30).toVar(), lay = float(L0).toVar(), sc = float(3.1).toVar(), of = float(0).toVar(); const ws = [wA.x, wA.y, wA.z, wA.w];
    g.layers.forEach((l, i) => { const S = g.scales?.[i] ?? 3, w0 = ws[i].add(br.b.sub(.5).mul(.35).mul(ws[i].mul(float(1).sub(ws[i])).mul(4))).toVar();
      If(w0.greaterThan(.02), () => { const lq = q.div(S).add(i * .37), s = within(pt(lq, LI(l)), lq).toVar(), hi = s.a.mul(.6).add(w0.mul(1.5)).sub(.25).toVar(); const k = smoothstep(-.07, .07, hi.sub(top)).mul(smoothstep(.02, .12, w0)).toVar(), on = k.greaterThan(.5).toVar(); col0.assign(mix(col0, T[i].mul(s.rgb.mul(2)), k)); h.assign(mix(h, s.a, k)); top.assign(max(top, mix(top, hi, k))); lay.assign(select(on, LI(l), lay)); sc.assign(select(on, S, sc)); of.assign(select(on, i * .37, of)); }); });
    const r = texture(relief, q.div(sc).add(of)).depth(int(lay)).grad(dFdx(q).div(sc), dFdy(q).div(sc)).toVar(), cav = r.z.mul(2).sub(1).toVar(), t = r.xy.mul(2).sub(1).add(dab.rg.sub(.5).mul(.14)).mul(1.15).toVar();
    const base = col0.mul(lin(cA.rgb).mul(4.67)).toVar(); base.mulAssign(br.b.sub(.5).mul(.16).add(dab.b.sub(.5).mul(.12)).add(1)); base.mulAssign(mix(vec3(.84, .90, 1.10), vec3(1.14, 1.03, .84), big.r).mul(wide.r.mul(.5).add(.75)));
    const N = normalize(vec3(t.x, 0, t.y).add(N0.mul(max(float(1).sub(dot(t, t)), .1).sqrt()))).toVar();
    const sn = float(0).toVar(), snG = float(0).toVar();
    If(U.snow.greaterThan(0), () => { sn.assign(U.snow.mul(smoothstep(.2, .5, big.g.mul(.5).add(.5).add(h.mul(-.35)).add(cA.a.sub(.6)))).mul(float(1).sub(wA.y.mul(.55)))); const sr = rl(q.mul(.23), LI('snow')).toVar(); snG.assign(sr.w.mul(sn).mul(.8)); base.assign(mix(base, SNOW.mul(pt(q.mul(.23), LI('snow')).rgb.mul(2)), sn)); const st = sr.xy.mul(2).sub(1).mul(1.7); N.assign(normalize(mix(N, vec3(st.x, 1, st.y).add(N0.sub(vec3(0, 1, 0))), sn))); cav.mulAssign(float(1).sub(sn.mul(.8))); });
    const wet = U.wet.mul(float(1).sub(sn)).toVar(); const pud = float(0).toVar(); If(U.puddle.greaterThan(0), () => { pud.assign(smoothstep(.62, .40, h.add(big.g.sub(.5).mul(.7)).add(nz(q0.mul(.013)).r.sub(.5).mul(.9))).mul(smoothstep(.96, .995, N0.y)).mul(U.puddle).mul(float(1).sub(sn))); }); base.mulAssign(mix(1, .66, wet)); base.assign(mix(base, base.mul(.55), pud)); cav.mulAssign(pud.oneMinus());
    const rp = rainRipple(q0, pud.greaterThan(0)).toVar(); N.assign(normalize(mix(N, normalize(vec3(rp.x.mul(.32), 1, rp.y.mul(.32))), pud)));
    const gloss = max(mix(r.w, float(.70).sub(h.mul(.25)), wet.mul(.8)).mul(sn.oneMinus()).add(snG), pud.mul(.94)).toVar(); const L = light({ base, N, N0, P, V, ao: cA.a, cav, baked: lA.rgb.mul(lA.rgb).mul(2), gloss }), col = L.col;
    // fresh snow glitters: single crystals that flash as the eye moves past them
    If(sn.greaterThan(0), () => { const cr = hash12(floor(q0.mul(74))), tw = fract(cr.mul(19.7).add(dot(V, vec3(7.1, 4.3, 5.9)))); col.addAssign(U.sunCol.mul(U.sunPow).mul(.6).add(L.bk).add(.12).mul(smoothstep(.93, 1, tw).mul(step(.86, cr)).mul(smoothstep(11, 3, d)).mul(sn).mul(2.4))); });
    const fr = pow(float(1).sub(saturate(dot(N, V))), 4).mul(.86).add(.05); col.assign(mix(col, reflection(P, N, V, float(.10), mix(float(.8), U.rain.sub(rp.z).mul(.26).add(.10), pud)), fr.mul(max(pud.mul(.95), L.gloss.mul(.34).mul(L.occ))))); return vec4(sane(throughAir(col, P)), 1);
  })();
  m.mrtNode = auxOf(ID.env); return m;
}
void min; void step;
