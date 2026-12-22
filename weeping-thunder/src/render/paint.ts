// Places: painted surfaces, ground, leaves. One texture array of paint layers, tinted per vertex, with occlusion and
// lantern light traced offline; edge wear, moss, snow, damp and puddles are decided here from the shape itself.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, uniform, texture, uv, attribute, normalWorld, normalView, positionWorld, positionView, positionLocal, cameraPosition, cameraViewMatrix, normalize, dot, cross, mix, smoothstep, saturate, max, min, abs, round, pow, mrt, sin, dFdx, dFdy, fwidth, length, reflect, modelWorldMatrix, sign, log2, screenUV, frontFacing, step, varying, faceDirection, floor, fract, sqrt } from './tsl';
import { U } from './env'; import { ambient, lampLight } from './lit'; import { SunShadow } from './shadow'; import { sane, nz, brush, hash12, ANISO } from './noise'; import { ID } from './toon'; import { skyColor } from './sky';
export const LAYERS = ['planks', 'beam', 'bark', 'ceramic', 'plaster', 'rock', 'masonry', 'paving', 'dirt', 'grass', 'moss', 'thatch', 'metal', 'snow', 'litter', 'gravel', 'kawara', 'tatami'];
const LI = (n: string) => LAYERS.indexOf(n);
export const lin = (c: any) => c.mul(c).mul(c.mul(.305306).add(.682171)).add(c.mul(.012523));
let paint: THREE.DataArrayTexture, leaves: THREE.Texture, leavesA: THREE.Texture, sun: SunShadow; export const mirrorTex = { node: null as any, on: uniform(0) };
async function bitmap(url: string) { return createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
export async function paintInit(s: SunShadow, size = 512) {
  sun = s; if (paint) return; const [a, h, l, la] = await Promise.all(['env/paint.webp', 'env/paint_h.webp', 'env/leaves.webp', 'env/leaves_a.webp'].map(f => bitmap('./' + f)));
  const n = LAYERS.length, c = document.createElement('canvas'); c.width = size; c.height = size; const x = c.getContext('2d', { willReadFrequently: true })!, d = new Uint8Array(size * size * 4 * n);
  for (let i = 0; i < n; i++) { x.drawImage(a, 0, i * 512, 512, 512, 0, 0, size, size); const p = x.getImageData(0, 0, size, size).data; x.drawImage(h, 0, i * 512, 512, 512, 0, 0, size, size); const q = x.getImageData(0, 0, size, size).data, o = i * size * size * 4; for (let k = 0; k < p.length; k += 4) { d[o + k] = p[k]; d[o + k + 1] = p[k + 1]; d[o + k + 2] = p[k + 2]; d[o + k + 3] = q[k]; } }
  const t = paint = new THREE.DataArrayTexture(d, size, size, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO(8); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  const lc = document.createElement('canvas'); lc.width = l.width; lc.height = l.height; const lx = lc.getContext('2d', { willReadFrequently: true })!; lx.drawImage(l, 0, 0); const L = lx.getImageData(0, 0, l.width, l.height); lx.drawImage(la, 0, 0); const A = lx.getImageData(0, 0, l.width, l.height).data; for (let k = 0; k < A.length; k += 4) L.data[k + 3] = A[k];
  const T = leaves = new THREE.DataTexture(new Uint8Array(L.data.buffer), l.width, l.height, THREE.RGBAFormat); T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.anisotropy = ANISO(4); T.needsUpdate = true; leavesA = T; void leavesA;
}
export const pt = (p: any, layer: any) => texture(paint, p).depth(int(layer));
export const leafTex = () => leaves;
/** Wind as it crosses the land: long gusts with a shiver on top. */
export const windAt = (P: any, s: any) => { const w = U.wind, g = nz(P.xz.mul(.021).sub(vec2(w.x, w.y).mul(U.time.mul(.075).mul(w.z.mul(.5).add(.5))))).r; const k = smoothstep(.3, .8, g).mul(1.25).add(.12); const sh = sin(U.time.mul(5.3).add(P.x.mul(1.9)).add(P.y.mul(2.3)).add(P.z.mul(1.7))).mul(.10).add(sin(U.time.mul(2.1).add(P.x.mul(.6)).add(P.z.mul(.8))).mul(.16)); const f = k.add(sh).mul(w.z).mul(s); return vec3(w.x.mul(f), f.abs().mul(-.22), w.y.mul(f)); };
const bump = (N: any, P: any, h: any, k: any) => { const px = dFdx(P.mul(256)), py = dFdy(P.mul(256)), r1 = cross(py, N), r2 = cross(N, px), det = dot(px, r1); const g = sign(det).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2))).mul(k.mul(256)); const ad = abs(det).add(1e-3); return normalize(ad.mul(N).sub(g.mul(min(1, ad.mul(.62).div(length(g).add(1e-6)))))); };
/** Rings where drops land. */
const drops = (p: any, t: any) => { const q = p.mul(2.6), i = floor(q), f = fract(q).sub(.5), h = hash12(i), a = fract(t.mul(h.mul(.5).add(.9)).add(h.mul(7))), c = vec2(hash12(i.add(3.1)), hash12(i.add(9.7))).sub(.5).mul(.5), d = f.sub(c), r = length(d); const w = sin(r.sub(a.mul(.42)).mul(62)).mul(smoothstep(.09, 0, abs(r.sub(a.mul(.42))))).mul(float(1).sub(a)); return d.div(r.add(.01)).mul(w); };
export const rainRipple = (p: any) => drops(p, U.time).add(drops(p.mul(1.37).add(.43), U.time.add(.5)));
/** What a wet or still surface gives back. */
export const reflection = (P: any, N: any, V: any, rough: any) => { const R = reflect(V.negate(), N); const s = skyColor(normalize(vec3(R.x, max(R.y, .02), R.z))); if (!mirrorTex.node) return s; const suv = vec2(screenUV.x, screenUV.y).add(vec2(N.x, N.z).mul(rough)); const near = smoothstep(.55, .1, abs(P.y.sub(U.waterY))).mul(mirrorTex.on); const m = mirrorTex.node(vec2(suv.x.oneMinus(), suv.y)); return mix(s, m, near); };
/** Shared last step: light a painted surface. */
function light(o: { base: any; N: any; N0: any; P: any; V: any; ao: any; baked: any; wet: any; gloss: any; pud?: any }) {
  const { base, N, N0, P, V, ao } = o, baked = o.baked.mul(U.lampK); const br = brush(P.xz.add(P.y.mul(vec2(.7, .4))).mul(.31)).b.sub(.5).toVar(); const nl = dot(N, U.sunDir).toVar();
  const sh = sun.at(P, N0).toVar(); sh.assign(smoothstep(.18, .82, sh.add(br.mul(.28).mul(sh.mul(float(1).sub(sh)).mul(4))))); const lit = smoothstep(-.04, .42, nl.add(br.mul(.16))).mul(sh).toVar();
  const occ = pow(ao, 1.35).toVar(), amb = ambient(N).mul(mix(U.shadeTint.mul(.32), vec3(1), occ)).toVar(); const sunE = U.sunCol.mul(U.sunPow);
  const lum = dot(base, vec3(.3, .59, .11)), rich = mix(vec3(lum), base, 1.18).max(0);
  const col = rich.mul(amb).mul(mix(U.shadeTint, vec3(1), lit.mul(.6).add(.32))).add(base.mul(sunE).mul(lit).mul(mix(float(.55), float(1), occ))).toVar();
  col.addAssign(base.mul(sunE).mul(vec3(1, .45, .2)).mul(lit.mul(float(1).sub(lit)).mul(.22)));
  col.addAssign(base.mul(U.fogSun).mul(U.sunPow).mul(saturate(N.y.negate().mul(.5).add(.5))).mul(occ).mul(.05));
  const lamp = lampLight(P, N, V, float(0), float(.15), o.gloss, float(46), true).toVar(); col.addAssign(rich.mul(baked.add(lamp.rgb))); col.addAssign(lamp.rgb.add(baked.mul(.25)).add(.02).normalize().mul(lamp.a).mul(.8));
  const H = normalize(U.sunDir.add(V)); col.addAssign(sunE.mul(pow(saturate(dot(N, H)), 60)).mul(o.gloss).mul(lit).mul(.55));
  return col;
}
const auxOf = (id: number, n: any = normalView) => mrt({ aux: vec4(n.xy, id, positionView.z.negate()) });
export function paintMaterial() {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = 'paint'; const nA = attribute('normal', 'vec4'), pA = attribute('position', 'vec4'), cA = attribute('color', 'vec4'), lA = attribute('lit', 'vec4');
  const R = modelWorldMatrix.mul(vec4(1, 0, 0, 0)).x; m.positionNode = positionLocal.add(windAt(modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, pA.w.mul(pA.w).mul(.55)).div(R));
  m.colorNode = Fn(() => {
    const P = positionWorld.toVar(), N0 = normalize(normalWorld).toVar(), V = normalize(cameraPosition.sub(P)).toVar(), layer = round(nA.w.mul(127)).toVar(), d = length(cameraPosition.sub(P)).toVar();
    const s = pt(uv(), layer).toVar(), big = nz(P.xz.mul(.043).add(P.y.mul(.031))).toVar(), br = brush(P.xz.add(vec2(P.y.mul(.8), P.y.mul(.53))).mul(.42)).toVar();
    const base = lin(cA.rgb).mul(s.rgb.mul(2)).toVar(); base.mulAssign(br.b.sub(.5).mul(.20).add(1)); base.assign(mix(base, base.mul(mix(vec3(.80, .86, 1.12), vec3(1.14, 1.02, .82), big.r)), .7));
    const N = bump(N0, P, s.a, mix(float(.022), float(0), smoothstep(9, 26, d))).toVar();
    // worn edges: where the surface turns quickly, paint is gone and the light catches
    const cur = length(fwidth(N0)).div(length(fwidth(P)).max(1e-5)); const wear = smoothstep(9, 46, cur).mul(smoothstep(.36, .62, nz(P.xz.add(P.y).mul(1.1)).g)).mul(smoothstep(22, 6, d)).toVar(); base.assign(mix(base, base.mul(1.55).add(.018), wear.mul(.75)));
    // grime where things meet the ground or each other
    base.mulAssign(mix(vec3(.62, .58, .60), vec3(1), smoothstep(.25, .8, cA.a.add(big.g.sub(.5).mul(.3)))));
    const up = N.y.add(s.a.sub(.5).mul(.5)).add(big.g.sub(.5).mul(.9)); const glow = lA.w.toVar(); const ms = smoothstep(.62, .95, up).mul(U.moss).mul(step(glow, .05)).toVar(); base.assign(mix(base, U.mossCol.mul(pt(P.xz.mul(.42), LI('moss')).rgb.mul(2)).mul(br.b.mul(.5).add(.75)), ms.mul(.85)));
    const sn = smoothstep(.42, .62, N0.y.add(s.a.sub(.5).mul(.22)).add(big.g.sub(.5).mul(.55))).mul(U.snow).mul(smoothstep(.12, .45, cA.a)).toVar(); base.assign(mix(base, vec3(.80, .86, .95).mul(pt(P.xz.mul(.2), LI('snow')).r.mul(.5).add(.75)), sn)); N.assign(normalize(mix(N, N0, sn.mul(.8))));
    const wetK = U.wet.mul(float(1).sub(sn)).mul(smoothstep(-.3, .6, N0.y).mul(.6).add(.4)).toVar(); base.mulAssign(mix(1, .62, wetK));
    const isM = smoothstep(.5, 0, abs(layer.sub(LI('metal')))); const gloss = max(wetK.mul(s.a.oneMinus().mul(.5).add(.45)), isM.mul(.5)).toVar(); const bk = lA.rgb.mul(lA.rgb).mul(2.0);
    const col = light({ base, N, N0, P, V, ao: cA.a, baked: bk, wet: wetK, gloss }).toVar();
    const fr = pow(float(1).sub(saturate(dot(N, V))), 4).mul(.8).add(.04); col.addAssign(reflection(P, N, V, float(.05)).mul(fr).mul(gloss).mul(cA.a).mul(.55));
    const g2 = glow.mul(glow); col.addAssign(lin(cA.rgb).mul(vec3(1, .86, .68)).mul(g2).mul(s.r.mul(.7).add(.65)).mul(3.4).mul(pow(saturate(dot(N0, V)).mul(.55).add(.45), 1.4)));
    return vec4(sane(col), 1);
  })();
  m.mrtNode = auxOf(ID.env); return m;
}
export function leafMaterial() {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = 'leaf'; m.side = THREE.DoubleSide; const pA = attribute('position', 'vec4'), cA = attribute('color', 'vec4'), lA = attribute('lit', 'vec4');
  const wp = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, R = modelWorldMatrix.mul(vec4(1, 0, 0, 0)).x; const flut = sin(U.time.mul(7).add(wp.x.mul(7)).add(wp.y.mul(9)).add(wp.z.mul(8))).mul(.022).mul(pA.w).mul(U.wind.z.add(.3)); m.positionNode = positionLocal.add(windAt(wp, pA.w.mul(.42)).add(vec3(flut, flut.mul(.6), flut.negate())).div(R));
  const t = texture(leaves, uv()), lod = max(0, log2(length(fwidth(uv().mul(vec2(2048, 1024)))).max(1e-4))); m.maskNode = t.a.mul(lod.mul(.22).add(1)).greaterThan(.46);
  m.colorNode = Fn(() => {
    const P = positionWorld.toVar(), N = normalize(attribute('normal', 'vec4').xyz).toVar(), V = normalize(cameraPosition.sub(P)).toVar(), L = U.sunDir; const cell = floor(uv().x.mul(4)).add(floor(uv().y.mul(2)).mul(4)), own = max(smoothstep(.5, 0, abs(cell.sub(2))), max(smoothstep(.5, 0, abs(cell.sub(5))), smoothstep(.5, 0, abs(cell.sub(6))))); const base = lin(cA.rgb).mul(mix(vec3(1), lin(t.rgb).mul(mix(1.7, .92, own)), .92)).toVar(); const br = brush(P.xz.add(P.y).mul(.23)).b.sub(.5);
    base.mulAssign(br.mul(.3).add(1)); const sh = sun.at(P, N).toVar(); const nl = dot(N, L).mul(.5).add(.5); const lit = smoothstep(.40, .68, nl.add(br.mul(.14))).mul(smoothstep(.25, .75, sh)).toVar(); const ao = cA.a.toVar();
    const sn = U.snow.mul(smoothstep(.45, .8, N.y.add(br.mul(.5)))); base.assign(mix(base, vec3(.80, .86, .95), sn.mul(.9)));
    const amb = ambient(N).mul(mix(U.shadeTint.mul(.35), vec3(1), ao)), sunE = U.sunCol.mul(U.sunPow); const col = base.mul(amb).mul(mix(U.shadeTint, vec3(1), lit.mul(.6).add(.3))).add(base.mul(sunE).mul(lit).mul(ao.mul(.6).add(.4))).toVar();
    const back = pow(saturate(dot(V, L.negate()).mul(.6).add(.45)), 3).mul(smoothstep(.2, .8, sh)); col.addAssign(base.mul(vec3(1.25, 1.1, .55)).mul(sunE).mul(back).mul(ao).mul(.75));
    const lamp = lampLight(P, N, V, float(0), float(.7), float(0), float(20), true); col.addAssign(base.mul(lA.rgb.mul(lA.rgb).mul(2.4).mul(U.lampK).add(lamp.rgb)));
    col.addAssign(skyColor(vec3(0, 1, 0)).mul(U.wet).mul(pow(float(1).sub(saturate(dot(N, V))), 3)).mul(.10)); return vec4(sane(col), 1);
  })();
  m.mrtNode = auxOf(ID.foliage); return m;
}
export type Ground = { layers: string[]; tints: number[]; scales?: number[]; base?: string; baseTint?: number };
/** Four things can lie on the ground; the taller stones of each push through first. */
export function groundMaterial(g: Ground) {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.name = 'ground'; const cA = attribute('color', 'vec4'), lA = attribute('lit', 'vec4'), wA = attribute('weight', 'vec4'); const T = g.tints.map(c => { const q = new THREE.Color(c); return vec3(q.r, q.g, q.b); }), bT = new THREE.Color(g.baseTint ?? 0x6a5a48);
  m.colorNode = Fn(() => {
    const P = positionWorld.toVar(), N0 = normalize(normalWorld).toVar(), V = normalize(cameraPosition.sub(P)).toVar(), d = length(cameraPosition.sub(P)).toVar(); const q = P.xz.toVar(), big = nz(q.mul(.037)).toVar(), br = brush(q.mul(.27)).toVar();
    const b0 = pt(q.div(3.1), LI(g.base || 'dirt')).toVar(); const col0 = vec3(bT.r, bT.g, bT.b).mul(b0.rgb.mul(2)).toVar(), h = b0.a.mul(.8).toVar(), wS = float(.0).toVar(), top = b0.a.mul(.55).add(.30).toVar(); const ws = [wA.x, wA.y, wA.z, wA.w];
    g.layers.forEach((l, i) => { const sc = g.scales?.[i] ?? 3, s = pt(q.div(sc).add(i * .37), LI(l)).toVar(); const w0 = ws[i].add(br.b.sub(.5).mul(.35).mul(ws[i].mul(float(1).sub(ws[i])).mul(4))), hi = s.a.mul(.6).add(w0.mul(1.5)).sub(.25); const k = smoothstep(-.10, .10, hi.sub(top)).mul(smoothstep(.02, .12, w0)).toVar(); const c = T[i].mul(s.rgb.mul(2)); col0.assign(mix(col0, c, k)); h.assign(mix(h, s.a, k)); top.assign(max(top, mix(top, hi, k))); wS.assign(mix(wS, i === 1 ? 1 : 0, k)); });
    const base = col0.mul(lin(cA.rgb).mul(4.67)).toVar(); base.mulAssign(br.b.sub(.5).mul(.24).add(1)); base.mulAssign(mix(vec3(.80, .88, 1.12), vec3(1.16, 1.03, .80), big.r));
    const N = bump(N0, P, h, mix(float(.026), float(0), smoothstep(10, 30, d))).toVar();
    const sn = U.snow.mul(smoothstep(.2, .5, big.g.mul(.5).add(.5).add(h.mul(-.35)).add(cA.a.sub(.6)))).mul(float(1).sub(wA.y.mul(.55))).toVar(); base.assign(mix(base, vec3(.80, .86, .95).mul(pt(q.mul(.2), LI('snow')).r.mul(.7).add(.65)), sn)); N.assign(normalize(mix(N, N0, sn.mul(.85))));
    const wetK = U.wet.mul(float(1).sub(sn)).toVar(); const pud = smoothstep(.62, .40, h.add(big.g.sub(.5).mul(.7)).add(nz(q.mul(.013)).r.sub(.5).mul(.9))).mul(smoothstep(.96, .995, N0.y)).mul(U.puddle).mul(float(1).sub(sn)).toVar(); base.mulAssign(mix(1, .56, wetK)); base.assign(mix(base, base.mul(.55), pud));
    const rp = rainRipple(q).mul(U.rain).mul(smoothstep(16, 5, d)); const Nw = normalize(vec3(rp.x.mul(.32), 1, rp.y.mul(.32))); N.assign(normalize(mix(N, Nw, pud)));
    const gloss = max(wetK.mul(.5), pud).toVar(); const col = light({ base, N, N0, P, V, ao: cA.a, baked: lA.rgb.mul(lA.rgb).mul(2), wet: wetK, gloss: gloss.mul(.8) }).toVar();
    const fr = pow(float(1).sub(saturate(dot(N, V))), 4).mul(.86).add(.06); col.assign(mix(col, reflection(P, N, V, float(.10)), fr.mul(max(pud.mul(.95), wetK.mul(.22).mul(cA.a))))); return vec4(sane(col), 1);
  })();
  m.mrtNode = auxOf(ID.env); return m;
}
void positionLocal; void cameraViewMatrix; void min; void frontFacing; void varying; void faceDirection; void sqrt; void uniform;
