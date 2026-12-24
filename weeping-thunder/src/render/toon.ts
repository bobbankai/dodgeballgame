// Characters: anime cel shading. Two drawn tones with a coloured edge between them, clean faces, a hair light band
// that follows the eye, stepped lamp light, and an ink shell whose width stays steady on screen. Cloth, hair and lacquer
// carry painted relief, so folds, seams and strands turn with the light instead of being fixed in the picture.
import * as THREE from 'three/webgpu';
import { Fn, If, bool, vec2, vec3, vec4, float, uniform, texture, uv, attribute, normalWorld, normalView, normalViewGeometry, positionWorld, positionView, positionLocal, normalLocal, cameraPosition, normalize, dot, exp, mix, smoothstep, step, saturate, max, min, abs, round, pow, mrt, select, length, sin, screenCoordinate, fract, modelWorldMatrix, modelWorldMatrixInverse, floor, frontFacing, fwidth, varying, atan, cross } from './tsl';
import { U } from './env'; import { ambient, lampLight, throughAir, tilt, inSight } from './lit'; import { SunShadow } from './shadow'; import { sane, painted, nz, brush, within } from './noise'; import { ID, gbuf } from './gbuf';
const eq = (r: any, k: number) => float(1).sub(step(.5, abs(r.sub(k))));
export type CharUniforms = ReturnType<typeof charUniforms>;
/** Each figure carries its own state; the materials read it from the object being drawn, so every copy shares one shader. */
export function charUniforms() {
  const v = <T,>(value: T) => ({ value });
  return { flash: v(new THREE.Vector4(1, 1, 1, 0)), dissolve: v(0), /** hands that turn to light: where in the world each one leaves from, and how far it has come (w, metres; 0: whole) */ ebbL: v(new THREE.Vector4()), ebbR: v(new THREE.Vector4()), disCol: v(new THREE.Color(0x66aaff)), glow: v(new THREE.Vector4(.4, .7, 1, 0)), tint: v(new THREE.Color(1, 1, 1)), ink: v(new THREE.Color(0x120a1c)), inkW: v(1), shade: v(0), /** which way the head is turned: its +x side, and where its nose points */ headR: v(new THREE.Vector4(1, 0, 0, 0)), headF: v(new THREE.Vector4(0, 0, 1, 0)), emis: v(new THREE.Color(0x66bbff)), emisPow: v(1), ghost: v(0), fade: v(1), lining: v(new THREE.Color(0x888888)), /** 1 for giants: they open where they would hide the hero, and a blow only lights their edges */ big: v(0), /** 0..1, for anybody else who has stepped between the eye and the hero: only their outlines stay */ way: v(0), /** faces: how wet the eyes are, how much runs down, how red the cheeks, and the time */ cry: v(new THREE.Vector4()), /** ears that give a lie away */ ears: v(0), /** where an eye is before anything moves: x, its lower lid, half its width, the chin */ eyeAt: v(new THREE.Vector4(.044, 1.587, .024, 1.496)) };
}
/** How light goes round a face, the same picture for everybody (tools/chars/facemap.py): how far a lamp may go round and how far it may climb before a spot goes dark, and the soft form. */
export const faceLight = { value: new THREE.DataTexture(new Uint8Array([140, 200, 255, 255]), 1, 1) as THREE.Texture };
const DEFU = charUniforms();
const u: any = Object.fromEntries(Object.entries(DEFU).map(([k, d]: any) => [k, uniform(typeof d.value === 'object' ? d.value.clone() : d.value).onObjectUpdate(({ object }: any, self: any) => { const cu = object.userData.cu || DEFU, x = cu[k].value; if (typeof x === 'object') self.value.copy(x); else self.value = x; })]));
/** While playing, whoever is pressed against the lens is not drawn, a giant opens like torn ink where he would hide the hero, and anybody else who steps in front of them falls back to outlines. */
const atLens = () => smoothstep(1.25, .7, length(positionWorld.sub(cameraPosition))).mul(u.fade.greaterThan(.99).select(float(1), float(0))).mul(U.sight.w);
const giveWay = () => max(max(inSight(positionWorld, 1.15, .7).mul(u.big), u.way).mul(U.sight.w), atLens());
/** The outlines: like a drawing not yet painted, so that it is still clear who stands there. */
const ebbing = (vc: any) => { const one = (h: any) => saturate(h.w.sub(length(positionWorld.sub(h.xyz))).div(h.w.mul(.62).add(1e-4))); return max(one(u.ebbL), one(u.ebbR)).mul(eq(round(vc.r.mul(12.75)), 0)); };
const outlines = () => abs(dot(normalize(normalView), normalize(positionView))).lessThan(.38).and(u.way.greaterThan(.01)).and(max(u.dissolve, atLens()).lessThan(.02));
/** Inner layers of clothing sit a little further along the view ray: same place on screen, always behind what covers them. */
const layered = (p: any, vc: any) => { const c = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz; const d = normalize(p.sub(c)); return p.add(d.mul(float(1).sub(vc.a).mul(.08).add(saturate(dot(normalize(normalLocal), d)).mul(.014)))); }; // the far wall of a thin fold is also set back a little, so it never shows through the near one
/** The full material asks of every dot whether it is there at all (holes in the picture, dissolving, giving way). As long as nothing of that is going on, a figure is drawn with `quick` instead: one for the
 *  triangles without holes, which lets nothing through, so that a phone's chip works out only the nearest of several layers; and one for the last few with holes (see tools/chars/solid.py, `Figure.plain`). */
export function charMaterial(map: THREE.Texture, mask: THREE.Texture, relief: THREE.Texture | null, sun: SunShadow, isFace: boolean) { const f: any = bodyMaterial(map, mask, relief, sun, isFace, 2); f.quick = [0, 1].map(k => bodyMaterial(map, mask, relief, sun, isFace, k)); f.quick.full = f; return f; }
function bodyMaterial(map: THREE.Texture, mask: THREE.Texture, relief: THREE.Texture | null, sun: SunShadow, isFace: boolean, how: number) {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.side = THREE.DoubleSide; m.name = (isFace ? 'char-face' : 'char-body') + ['-solid', '-cut', ''][how];
  const vc = painted('color'), t = texture(map, uv());
  const d1 = positionWorld.xy.mul(.9).add(positionWorld.z.mul(.7)), d2 = positionWorld.zy.mul(3.1), disN = within(nz(d1), d1).r.mul(.7).add(within(nz(d2), d2).g.mul(.3));
  const whole = Fn(() => { const gone = max(max(u.dissolve, giveWay()), ebbing(vc)).toVar(), on = bool(true).toVar(); If(gone.greaterThan(0), () => { on.assign(disN.greaterThan(gone.mul(1.12).sub(.06)).or(outlines())); }); return on; })(); // almost nobody is dissolving
  const dith = fract(float(52.9829189).mul(fract(dot(floor(screenCoordinate.xy), vec2(.06711056, .00583715)))));
  if (how) m.maskNode = how < 2 ? t.a.greaterThan(.42) : t.a.greaterThan(.42).and(whole).and(u.fade.greaterThan(dith.mul(.98).add(.01)));
  m.positionNode = layered(positionLocal, vc);
  const raw: any = isFace ? varying(attribute('position', 'vec3')) : null;
  m.colorNode = Fn(() => {
    const reg = round(vc.r.mul(12.75)).toVar(), P = positionWorld.toVar(), V = normalize(cameraPosition.sub(P)).toVar(), Nw = normalize(normalWorld).toVar(), inner = frontFacing.select(float(0), step(0, dot(Nw, V))).toVar(); // a sliver of folded cloth seen edge-on is not its lining: shade it like the outside, or folds grow dotted lines
    const N0 = Nw.mul(frontFacing.select(float(1), inner.mul(2).sub(1))).toVar(), rl = (relief ? texture(relief, uv()).xyz : vec3(.5, .5, 0)).toVar(), N = (relief ? tilt(N0, P, uv(), rl.xy.mul(2).sub(1).mul(1.15)) : N0).toVar(), L = U.sunDir;
    const skin = max(eq(reg, 0), eq(reg, 1)).toVar(), hair = eq(reg, 5).toVar(), eye = eq(reg, 2).toVar(), line = eq(reg, 3).toVar(), metal = eq(reg, 8).toVar(), leather = eq(reg, 9).toVar(), glowR = eq(reg, 10).toVar(), paper = eq(reg, 11).toVar(), face = eq(reg, 1).toVar(), mouth = eq(reg, 4).toVar();
    const cloth = eq(reg, 6), back = inner.mul(smoothstep(.08, .30, dot(Nw, V))).toVar(); const base = mix(t.rgb, u.lining.mul(t.a.mul(.6).add(.4)).mul(mix(float(.62), float(1), smoothstep(.35, .85, dot(Nw, V)))), cloth.mul(back).mul(.9)).mul(u.tint).toVar(), mk = texture(mask, uv()).toVar(); const gloss = rl.z.mul(cloth.mul(back).oneMinus()).toVar(); base.assign(mix(mix(vec3(.016, .018, .028), vec3(1), base), base, max(eye, line))); // even black cloth keeps its drawing
    // --- a drawn face is not lit like a ball: for every spot it is known how far round a lamp may go before it lies in shadow, so the shadow comes in as one clean shape, with the wedge of the nose and the triangle under the far eye
    const fa = isFace ? texture(faceLight.value, uv().mul(2)).toVar() : null as any, fb = isFace ? texture(faceLight.value, vec2(uv().x.mul(2).oneMinus(), uv().y.mul(2))).r.toVar() : null as any, fw = isFace ? fwidth(fa.r).add(fwidth(fa.g)).mul(.6).toVar() : null as any;
    const faceLit = (to: any) => { const x = dot(to, u.headR.xyz).toVar(), z = dot(to, u.headF.xyz), y = dot(to, cross(u.headF.xyz, u.headR.xyz)), turn = atan(abs(x), z).div(Math.PI).toVar(), climb = atan(max(y, 0), length(vec2(x, z))).div(Math.PI / 2).min(.42), s1 = max(float(.014), fw), s2 = max(float(.022), fw); return smoothstep(turn.sub(s1), turn.add(s1), select(x.greaterThan(0), fa.r, fb)).mul(smoothstep(climb.sub(s2), climb.add(s2), fa.g)); };
    if (isFace) base.mulAssign(mix(vec3(1), mix(vec3(.88, .70, .68), vec3(1), fa.b), face));
    if (isFace) base.mulAssign(mix(vec3(1), vec3(1.0, .40, .36), smoothstep(.071, .088, abs(raw.x)).mul(smoothstep(.046, .020, raw.z)).mul(face).mul(u.ears)));
    // --- a face that has been crying: red round the eyes, on the nose and the cheeks (q: in half eye-widths from the middle of the lower lid, down the cheek)
    const q = isFace ? vec2(abs(raw.x).sub(u.eyeAt.x), u.eyeAt.y.sub(raw.y)).div(u.eyeAt.z).toVar() : vec2(0), sideL = isFace ? step(0, raw.x) : float(0);
    if (isFace) If(u.cry.z.greaterThan(.004), () => { const e2 = (x: any, y: any, a: number, b: number) => exp(x.div(a).pow2().add(y.div(b).pow2()).negate()), cheek = e2(q.x.sub(.18), q.y.sub(.62), .98, .5), nose = e2(raw.x.div(u.eyeAt.z), q.y.sub(1.32), .42, .34), rim = e2(q.x, q.y.sub(.02), 1.15, .26); base.mulAssign(mix(vec3(1), vec3(1.0, .60, .58), saturate(cheek.mul(.62).add(nose.mul(.55)).add(rim.mul(.55))).mul(u.cry.z).mul(face))); });
    // --- the drawn edge between light and shade
    const h0 = dot(N0, L).mul(.5).add(.5).toVar(), h1 = dot(N, L).mul(.5).add(.5).toVar(), fold = h1.sub(h0).toVar(), half = mix(h0, h1, .72).sub(float(1).sub(vc.b).mul(.42)).toVar();
    const plain = max(max(face, eye), max(line, mouth)).toVar(), soft = max(mix(relief ? float(.045) : float(.022), float(.05), skin), fwidth(h0).mul(.8)).toVar(); // on the side drawn dark anyway, only eyes and lines still ask whether the sun is there
    const sh = sun.at(P.add(L.mul(plain.mul(.42))), N0, half.greaterThan(float(.5).sub(soft)).or(max(eye, line).greaterThan(0))).toVar(); // hair does not cut a face to pieces: its shadow is drawn later, in one shape
    sh.assign(mix(sh, 1, max(eye, max(line, mouth)).mul(.6)));
    const shE = smoothstep(.32, .62, sh).toVar();
    const lit = smoothstep(float(.5).sub(soft), float(.5).add(soft), half).toVar(), deep = smoothstep(.2, .27, half.add(N.y.mul(.06))).toVar(); const kf = isFace ? float(0).toVar() : null as any; if (isFace) { const fl = faceLit(L).toVar(); If(U.key.w.greaterThan(.004), () => { kf.assign(faceLit(U.key.xyz)); const g = vec3(.3, .59, .11), sl = dot(U.sunCol, g).mul(U.sunPow), kl = dot(U.keyCol, g).mul(U.key.w); fl.mulAssign(float(1).sub(kf.mul(smoothstep(0, .3, U.key.w)).mul(smoothstep(.68, .45, sl.div(sl.add(kl)))))); }); /* the stronger lamp draws the face: a moon that also drew its triangle would leave it lying on a lit cheek like a bruise */ lit.assign(mix(lit, fl, face)); deep.assign(max(deep, face)); } lit.mulAssign(shE);
    // --- colour of the two tones: shade shifts hue instead of going grey
    const amb = ambient(N).toVar(), sunE = U.sunCol.mul(U.sunPow).toVar(), lum = dot(base, vec3(.3, .59, .11));
    const rich = mix(vec3(lum), base, 1.22).max(0);
    const warm = max(skin, mouth.mul(.6)).toVar(), shadeK = mix(U.shadeTint, vec3(1, .66, .60), warm.mul(.80)).toVar(); const ambS = mix(amb, vec3(1.10, .97, .95).mul(dot(amb, vec3(.3, .59, .11))), warm.mul(.62)); const shade = rich.mul(shadeK).mul(ambS).mul(mix(float(.7), float(1), deep)).toVar(); // blood shines through skin: its shade is rose, not grey
    const light = base.mul(amb.mul(.75).add(sunE)).toVar(); shade.assign(mix(shade, max(shade, light.mul(vec3(.62, .43, .40))), skin.mul(.8))); /* and never falls far behind its light */ const col = mix(shade, light, lit).toVar(); col.mulAssign(fold.mul(mix(float(1.5), float(.85), lit)).clamp(-.42, .34).add(1)); // folds read in shade as well as in light
    const edge = lit.mul(float(1).sub(lit)).mul(4).mul(mix(float(1), shE, .6));
    col.addAssign(base.mul(mix(U.shadeTint.mul(.2), vec3(1, .22, .1).mul(.55), skin)).mul(sunE).mul(edge).mul(.55));
    // --- lamps, lightning, and a soft key that follows the camera so nobody is lost in the dark
    const lamp = lampLight(P, N, V, float(.8), mix(float(.25), float(.5), skin), max(metal, max(leather.mul(.35), gloss.mul(.55))), float(40)).toVar(); { const pk = max(lamp.r, max(lamp.g, lamp.b)), lk = float(1.32).div(pk.mul(.62).add(1)); lamp.assign(vec4(mix(vec3(dot(lamp.rgb, vec3(.3, .59, .11))), lamp.rgb, .74).mul(lk), lamp.a.mul(lk))); } /* under a hundred lanterns blue cloth is still blue */ col.addAssign(rich.mul(lamp.rgb).add(lamp.rgb.div(max(lamp.r, max(lamp.g, lamp.b)).add(.001)).mul(lamp.a).mul(.5)));
    const camK = smoothstep(.38, .72, dot(N, normalize(V.add(vec3(0, .35, 0)))).mul(.5).add(.5)); col.addAssign(rich.mul(U.fill).mul(U.fillPow).mul(camK.mul(.75).add(.25)));
    // --- in a scene, two lamps the way a film would set them: one from the side shapes the face, one from behind draws its edge
    const form = float(1).toVar(); If(U.key.w.add(U.back.w).greaterThan(.004), () => {
      const kh = dot(N, U.key.xyz).mul(.5).add(.5).toVar(), ks = mix(float(.05), float(.085), skin), kk = smoothstep(float(.56).sub(ks), float(.56).add(ks), kh).toVar(), nv = saturate(dot(N, V)).toVar(); if (isFace) kk.assign(mix(kk, kf, face)); form.assign(max(kk, lit.mul(.9))); const kl = U.keyCol.mul(U.key.w).mul(float(1).sub(lit.mul(.72))).toVar();
      col.addAssign(rich.mul(kl).mul(kk)); col.addAssign(base.mul(mix(vec3(.2), vec3(1, .30, .16), skin)).mul(kl).mul(kk).mul(float(1).sub(kk)).mul(1.6)); // the edge of that light is warm on skin
      const edgeB = smoothstep(.50, .74, float(1).sub(nv)).mul(smoothstep(-.05, .42, dot(N, U.back.xyz))).mul(inner.oneMinus()).mul(max(eye, max(line, mouth)).oneMinus()).toVar(); col.addAssign(U.backCol.mul(U.back.w).mul(edgeB).mul(rich.mul(1.5).add(.16)));
      col.addAssign(hair.mul(U.backCol).mul(U.back.w).mul(smoothstep(.55, .95, dot(N, normalize(U.back.xyz.add(V.mul(.55)))))).mul(rich.mul(.9).add(.05)).mul(.55)); // and shines in the hair
    });
    // --- hair band, metal, leather
    const ring = pow(saturate(dot(N, normalize(V.add(vec3(0, .55, 0)).add(L.mul(.3))))), 9);
    const open = smoothstep(.06, .66, ring).mul(.90).toVar(), gw = max(fwidth(mk.r).mul(.7), .035), belt = (k: any) => smoothstep(k.sub(gw), k.add(gw), mk.r), shine = belt(float(1).sub(open)).mul(.72).add(belt(float(1.22).sub(open)).mul(.62)).mul(step(.03, open)); // each thread of the ring grows as the head turns into the light
    col.addAssign(hair.mul(shine).mul(mix(vec3(1), base.div(max(base.r, max(base.g, base.b)).add(.04)).mul(1.1), .62)).mul(sunE.mul(lit.mul(.8).add(.1)).add(amb.mul(.4)).add(lamp.rgb.mul(.5))).mul(.5));
    const H = normalize(L.add(V)), nh = saturate(dot(N, H)); const bq = uv().mul(5), gl = smoothstep(.35, .75, pow(nh, 90).mul(within(brush(bq), bq).b.mul(.7).add(.6))).mul(metal).mul(.55).add(smoothstep(.4, .7, pow(nh, 22)).mul(leather).mul(.22));
    If(max(metal, leather).greaterThan(0), () => { col.addAssign(sunE.mul(gl).mul(lit).mul(mix(vec3(1), base.mul(3), .6))); });
    col.addAssign(sunE.mul(lit).add(amb.mul(.5)).mul(smoothstep(.30, .62, pow(nh, 14)).mul(.34).add(pow(nh, 60).mul(.5))).mul(gloss).mul(mix(vec3(1), base.mul(2.4).add(.2), .6))); // oilcloth, silk thread, lacquer
    col.addAssign(metal.mul(mix(U.ambBot, U.skyMid, smoothstep(-.2, .35, V.negate().reflect(N).y))).mul(base).mul(U.ambPow).mul(.9));
    // --- eyes and lines keep their drawing
    const flat = mix(base, mix(vec3(lum), base, 1.45).max(0), eye.mul(smoothstep(.75, .4, min(base.r, min(base.g, base.b))))).mul(max(dot(amb, vec3(.333)).mul(.9).add(dot(sunE, vec3(.333)).mul(mix(float(.35), float(.75), shE))).add(U.fillPow.mul(.6)).add(dot(lamp.rgb, vec3(.2))), .12)); col.assign(mix(col, flat, max(eye, line.mul(.7))));
    // --- tears: they gather on the lower lid until the eyes swim, spill over, and run down in drops with a bright edge
    // --- the light that stands in an eye: a large spot high up, a small one across from it, and the lower half of the iris lit from within
    if (isFace) { const glow = dot(amb, vec3(.333)).mul(.5).add(dot(sunE, vec3(.333)).mul(.4)).add(U.fillPow.mul(.4)).add(dot(lamp.rgb, vec3(.2))).add(.06).toVar(), sx = raw.x.sub(u.eyeAt.x.mul(sideL.mul(2).sub(1))).div(u.eyeAt.z).toVar(), h = raw.y.sub(u.eyeAt.y).div(u.eyeAt.z).toVar(), dot2 = (cx: number, cy: number, a: number, b: number) => smoothstep(1.12, .78, length(vec2(sx.sub(cx).div(a), h.sub(cy).div(b)))); const dark = smoothstep(.80, .35, max(base.r, max(base.g, base.b))); col.addAssign(vec3(1, .985, .96).mul(glow.mul(1.25)).mul(eye).mul(dot2(-.20, .80, .135, .16).add(dot2(.21, .34, .066, .075).mul(.7)))); col.addAssign(base.mul(glow).mul(eye).mul(dark).mul(smoothstep(.62, .12, h)).mul(1.35)); }
    if (isFace) If(u.cry.x.greaterThan(.004), () => {
      const T = u.cry.w, glow = dot(amb, vec3(.333)).mul(.55).add(dot(sunE, vec3(.333)).mul(.55)).add(U.fillPow.mul(.35)).add(dot(lamp.rgb, vec3(.25))).add(.05).toVar(), h = raw.y.sub(u.eyeAt.y).div(u.eyeAt.z).toVar(), xs = raw.x.mul(sideL.mul(2).sub(1)).sub(u.eyeAt.x).div(u.eyeAt.z).toVar();
      const swim = sin(xs.mul(5).add(T.mul(2.1))).mul(.035).add(sin(xs.mul(9).sub(T.mul(3.3))).mul(.02)), pool = smoothstep(.035, -.035, h.sub(float(.17).mul(u.cry.x).add(swim)).sub(.03)), brim = smoothstep(.05, .0, abs(h.sub(float(.17).mul(u.cry.x).add(swim)).sub(.03))), spark = (cx: number, cy: number, r: number, k: number) => smoothstep(r, r * .55, length(vec2(xs.sub(cx).add(sin(T.mul(k)).mul(.03)), h.sub(cy).add(sin(T.mul(k * 1.3).add(1)).mul(.03))))); 
      col.addAssign(vec3(.75, .9, 1).mul(glow).mul(eye).mul(u.cry.x).mul(pool.mul(.30).add(brim.mul(.75)).add(spark(-.30, .52, .15, 5.1).mul(.85)).add(spark(.34, .38, .10, 6.7).mul(.7))));
      const v = q.y.toVar(), len = u.eyeAt.y.sub(u.eyeAt.w).div(u.eyeAt.z).toVar(), track = (x0: number, wide: number, off: number, first: number) => { const reach = saturate(u.cry.y.mul(1.7).sub(first)).mul(len.mul(.94)).toVar(), path = q.x.sub(float(x0).add(sin(v.mul(1.5).add(off * 3).add(sideL)).mul(.075)).sub(v.mul(.045))), head = smoothstep(.55, 0, abs(v.sub(reach).add(.16))), w = float(wide).mul(head.mul(.55).add(.8)), d = abs(path).div(w).toVar(), on = smoothstep(1, .82, d).mul(step(-.12, v)).mul(smoothstep(reach, reach.sub(.10), v)).toVar(), f = fract(v.mul(.42).sub(T.mul(.34)).add(off).add(sideL.mul(.37))), drop = smoothstep(.10, .02, abs(f.sub(.5))).mul(smoothstep(.9, .3, d)); return on.mul(smoothstep(.45, .86, d).mul(.62).add(.16).add(drop.mul(.95)).add(smoothstep(.34, .12, abs(path.div(w).add(.38))).mul(.35))); };
      col.addAssign(vec3(.80, .93, 1).mul(glow).mul(face).mul(track(.30, .115, 0, 0).add(track(-.38, .08, .45, .55))));
    });
    // --- inner lines: creases, seams, the edges of locks. The picture's fourth number dips where one runs (tools/chars/paint.py), so it stays sharp at any size; broader in the shade, in the colour of what it lies on, and pale on what is nearly black
    if (!isFace) { const lw = fwidth(uv()).x.add(fwidth(uv()).y).mul(2048 * .085).clamp(.045, .26), at = mix(float(.90), float(.82), lit), ln = saturate(at.sub(t.a).div(lw.mul(2)).add(.5)).mul(cloth.mul(back).oneMinus()).mul(max(glowR, paper).oneMinus()).mul(smoothstep(.10, .34, abs(dot(N0, V)))).toVar(), top = max(base.r, max(base.g, base.b)).max(.012), e = dot(amb.add(sunE.mul(.35)), vec3(.333)).mul(.55).add(U.key.w.mul(.05)).add(.06), deepL = pow(base.div(top), vec3(1.9)).mul(mix(vec3(1), vec3(1, .40, .30), skin)).mul(min(top.mul(.42), mix(mix(float(.12), mix(float(.17), float(.34), hair), smoothstep(.34, .72, lum)), float(.30), skin))).add(u.ink.mul(.1)).mul(e).toVar(); deepL.assign(mix(deepL, max(deepL, col.mul(vec3(.52, .47, .60))), hair.mul(smoothstep(.34, .72, lum)))); /* on white hair a line is a soft grey violet, never black */ col.assign(mix(col, mix(deepL, col.mul(1.9).add(rich.mul(e).mul(.5)), smoothstep(.055, .022, lum)), ln.mul(.88))); }
    // --- a face in full sun stays a drawing: brightness is folded over, never burnt out
    const pk = max(col.r, max(col.g, col.b)).add(1e-4).toVar(); const k0 = mix(float(.72), float(.55), skin).toVar(), k1 = mix(float(.5), float(.27), skin); col.mulAssign(mix(pk, k0.add(k1.mul(float(1).sub(exp(pk.sub(k0).mul(-1.5))))), step(k0, pk)).div(pk));
    // --- and for the camera the painter lays the shade on last, over the finished colour: one clear shape on cheek and coat, however much light lies about
    { const w = saturate(U.key.w.mul(2.6)).mul(max(max(eye, line), max(mouth, max(glowR, paper))).oneMinus()), sk = mix(vec3(.70, .47, .49), vec3(.62, .52, .72), saturate(U.shadeN.b.sub(U.shadeN.r).mul(.8))), cl = mix(U.shadeN.min(1.25).mul(.58), vec3(.60), .4); col.mulAssign(mix(vec3(1), mix(mix(cl, sk, skin), mix(vec3(1), vec3(.96, .88, .84), skin), form), w)); }
    col.addAssign(glowR.mul(u.emis).mul(u.emisPow).mul(base.r.add(.2)));
    // --- a paper lantern is lit by the flame inside it: gold where the paper bulges toward the eye, deep red at its rim, dark along its wires
    If(paper.greaterThan(0), () => { const pq = positionLocal.xy.mul(2.3).add(positionLocal.z.mul(1.1)), sq = saturate(dot(N0, V)), G = mix(vc.b.mul(mix(float(.30), float(1), sq.mul(sq))), vc.b.mul(.45).add(.75), inner).mul(within(nz(pq), pq).r.mul(.34).add(.83)).toVar(); const hot = smoothstep(.42, .98, G); col.assign(mix(col, col.mul(.42).add(mix(base, vec3(1, .60, .20).mul(base.r.mul(.95).add(.05)), hot.mul(.62)).mul(u.emis).mul(u.emisPow).mul(G).mul(1.75)), paper)); });
    // --- states: charged, struck, dissolving, ghostly
    const fr = pow(float(1).sub(saturate(dot(N, V))), 2.4).toVar(); If(u.glow.a.greaterThan(0), () => { const zap = nz(P.xy.mul(1.7).add(vec2(U.time.mul(1.9), U.time.mul(-2.7)))).b, zz = smoothstep(.8, .93, zap.add(fr.mul(.12))); col.addAssign(u.glow.rgb.mul(u.glow.a).mul(fr.mul(1.6).add(zz.mul(2.2)))); });
    col.assign(mix(col, vec3(.012, .01, .022).add(fr.mul(U.rimCol).mul(.14)), u.shade.mul(float(1).sub(max(glowR, paper)))));
    col.assign(mix(col, u.flash.rgb.mul(fr.mul(.8).add(1)), u.flash.a.mul(mix(float(1), fr.mul(1.1).add(.05).min(.8), u.big))));
    if (how > 1) { const eb = ebbing(vc).toVar(), away = max(u.dissolve, eb).toVar(); If(away.greaterThan(0), () => { const dE = float(1).sub(smoothstep(0, .09, disN.sub(away.mul(1.12).sub(.06)))).mul(step(.001, away)); col.addAssign(u.disCol.mul(dE).mul(5)); col.addAssign(u.disCol.mul(smoothstep(0, .5, eb)).mul(.55)); }); }
    if (how > 1) col.assign(mix(col, u.emis.mul(fr.mul(1.8).add(.25)).add(base.mul(.35)), u.ghost));
    return vec4(sane(throughAir(col, P)), 1);
  })();
  m.mrtNode = mrt({ aux: gbuf(normalView, isFace ? ID.face : ID.body) });
  return m;
}
export function inkMaterial(map: THREE.Texture) { const f: any = shell(map, 2); f.quick = [0, 1].map(k => shell(map, k)); f.quick.full = f; return f; }
function shell(map: THREE.Texture, how: number) {
  const m: any = new THREE.MeshBasicNodeMaterial(); m.side = THREE.BackSide; m.name = 'ink' + ['-solid', '-cut', ''][how];
  const vc = painted('color'), t = texture(map, uv());
  // a line drawn by hand has weight: broad where the form turns from the light and underneath, thin where light falls on it, running out at the tips (painted into the figure), and never quite even
  const wp = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, d = length(cameraPosition.sub(wp)), dot1 = d.mul(U.projInfo.y).mul(2).div(U.res.y), nw = normalize(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz), film = saturate(U.key.w.mul(1.6)), to = normalize(mix(U.sunDir, U.key.xyz, film)), heavy = mix(float(1.42), float(.60), smoothstep(-.55, .70, dot(nw, to).mul(.8).add(nw.y.mul(.35)))), p0 = positionLocal.mul(61), uneven = sin(p0.x.add(p0.y.mul(.71))).mul(sin(p0.y.mul(1.13).sub(p0.z.mul(.83)))).mul(.17).add(1);
  const want = min(d.mul(.00132), .0095).mul(vc.g.mul(2)).mul(u.inkW).mul(heavy).mul(uneven), w = max(want, dot1.mul(1.05)); // about a pixel wide at least: thinner, a line falls to dots. What should be thinner still is paler instead
  const pale = varying(saturate(want.div(dot1.mul(1.05))).pow(.8)), nv = varying(nw);
  // an outline lies behind what it surrounds: where cloth is folded over and turned inside out it would come out in front, a black stain on the coat. Such corners are pushed back behind the cloth
  const eyeL = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, n = normalize(normalLocal), away = normalize(positionLocal.sub(eyeL)), wrong = smoothstep(.24, .40, dot(n, away).negate());
  const near = away.mul(eq(round(vc.r.mul(12.75)), 5).mul(-.0035)); // strands lie close together: their lines come forward a little, or the next strand swallows them
  m.positionNode = how < 2 ? layered(positionLocal.add(n.mul(w.mul(wrong.oneMinus()))).add(away.mul(wrong.mul(.035))).add(near), vc) : layered(positionLocal.add(n.mul(w)).add(near), vc);
  const dith = fract(float(52.9829189).mul(fract(dot(floor(screenCoordinate.xy), vec2(.06711056, .00583715)))));
  const behind = dot(normalViewGeometry, normalize(positionView)).greaterThan(-.3);
  if (how === 1) m.maskNode = t.a.greaterThan(.42).and(vc.g.greaterThan(.02)); else if (how) m.maskNode = t.a.greaterThan(.42).and(vc.g.greaterThan(.02)).and(behind).and(max(max(u.dissolve, giveWay()), ebbing(vc)).lessThan(.02)).and(u.fade.greaterThan(dith.mul(.98).add(.01))).and(u.ghost.lessThan(.5));
  m.colorNode = Fn(() => {
    // the line takes the colour of what it bounds, only deeper: red brown round skin, midnight round blue cloth. On the side where light comes from behind it burns through the line
    const e = dot(ambient(vec3(0, 1, 0)).add(U.sunCol.mul(U.sunPow).mul(.35)), vec3(.333)).mul(.55).add(U.key.w.mul(.05)).add(.09), reg = round(vc.r.mul(12.75)), skin = max(eq(reg, 0), eq(reg, 1)), fill = t.rgb.toVar(), top = max(fill.r, max(fill.g, fill.b)).max(.012).toVar(), N = normalize(nv);
    const hue = pow(fill.div(top), vec3(1.9)).mul(mix(vec3(1), vec3(1, .40, .30), skin)), deep = hue.mul(min(top.mul(.42), mix(mix(float(.12), float(.22), eq(reg, 5)), float(.30), skin))); const c = mix(u.ink.mul(.8), deep, .9).mul(e).toVar();
    const thru = smoothstep(.15, .85, dot(N, U.back.xyz)).mul(saturate(U.back.w.mul(.8))).toVar(); c.addAssign(U.backCol.mul(hue.mul(.8).add(.2)).mul(thru).mul(.10)); c.assign(mix(fill.mul(e).mul(.55), c, pale)); return vec4(throughAir(mix(c, u.flash.rgb, u.flash.a.mul(mix(float(.85), float(.4), u.big))).add(u.glow.rgb.mul(u.glow.a).mul(.5)), positionWorld), 1); })();
  m.mrtNode = mrt({ aux: gbuf(normalView, ID.body) });
  return m;
}
void sin; void select;
