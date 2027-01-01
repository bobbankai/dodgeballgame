// The surface shader. Everything solid in the game goes through here: a painted two-tone light with a soft inner
// gradient, coloured shadows, a warm band where light turns on skin, art-directed rim light, up to eight point
// lights, contact shadows, height fog that takes its colour from the sky, and the gold that runs up Lior's arm.
import * as THREE from 'three/webgpu';
import { DEV, G, MAX_BLOBS, MAX_LIGHTS, poolTex, view } from './globals';
import { nook } from './nook';
import { dimmed } from './shade';
import { around } from './daylight';
import { told } from './motion';
import { noise, triNoise } from './noise';
import { KIND, lineAt, press } from './ink';
import { Loop } from 'three/tsl';
import { aglow, hidden, horizon, veiled } from './sky';
import { puddle } from './water';
import {
  Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cross, dFdx, dFdy, diffuseColor, distance, dot, exp, float, fwidth, length, luminance, max, min, mix, modelViewMatrix, modelWorldMatrix, normalLocal, normalWorld, normalize, positionLocal, positionView, positionWorld, pow, reflect,
  saturate, screenSize, select, sin, smoothstep, sqrt, step, tangentWorld, texture, uniform, uniformArray, uv, vec2, vec3, vec4, frontFacing, output, type N,
} from './tsl';

/** state shared by all the materials of one actor */
/** Cuts that stay open in a hide. Each is a line drawn on the unposed body, so it goes wherever the skin goes */
export const SCARS = 8;
const row = () => uniformArray(Array.from({ length: SCARS }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4') as N;
export class Scars {
  /** its middle, and half its length */ c = row(); /** which way it runs, and how hard it burns: 1 just made, 0 cold, above 1 about to burst */ d = row(); /** square to it, along the skin, and how much of it is there yet, 0..1 */ n = row(); /** out of the body, and how deep it may reach */ o = row(); count = uniform(0, 'int') as N;
  /** cuts that went through all of it at once, in the world's space: flat ones, all through one place. xyz square to the cut, w how hard it burns */ r = row(); rays = uniform(0, 'int') as N; hub = uniform(new THREE.Vector3()) as N;
  /** the torn edges are burnt black, the inside is what was let in */
  draw(c: N, base: N, P: N): N {
    const q = attribute('position', 'vec3') as N, out = c.toVar(); (Loop as any)(this.count, ({ i }: any) => {
      const C = this.c.element(i), D = this.d.element(i), K = this.n.element(i), O = this.o.element(i), r = q.sub(C.xyz), a = dot(r, D.xyz).div(C.w), j = noise(vec2(a.mul(0.42).add(float(i).mul(0.31)), 0.37)), fine = noise(vec2(a.mul(1.9).add(float(i).mul(0.17)), 0.71)).a.sub(0.5);
      const x = abs(dot(r, K.xyz).add(j.r.sub(0.5).mul(C.w).mul(0.16)).add(fine.mul(C.w).mul(0.035))), e = pow(saturate(float(1).sub(a.mul(a))), 0.75), w = e.mul(C.w).mul(0.052), h = D.w, on = step(abs(dot(r, O.xyz)), O.w).mul(smoothstep(K.w.mul(2.06).sub(1), K.w.mul(2.06).sub(1.10), a)).mul(step(0.001, e)).toVar();
      const f = h.mul(smoothstep(1.0, 0.12, x.div(max(w, 1e-4))).mul(0.85).add(0.42)), col = mix(mix(vec3(0.50, 0.055, 0.010), vec3(2.5, 0.92, 0.17), smoothstep(0.10, 0.42, f)), vec3(4.8, 3.8, 2.3), smoothstep(0.55, 1.0, f));
      out.assign(mix(out, out.mul(0.16), smoothstep(w.mul(3.0), w.mul(1.15), x).mul(on).mul(0.85))); out.assign(mix(out, col.mul(max(h, 0.25).add(0.35)), smoothstep(w.mul(1.05), w.mul(0.62), x).mul(on))); out.addAssign(base.mul(0.75).add(0.06).mul(vec3(1.9, 0.82, 0.24)).mul(exp(x.div(C.w).mul(-5.5))).mul(e).mul(h).mul(on).mul(1.15));
    });
    (Loop as any)(this.rays, ({ i }: any) => {
      const R = this.r.element(i), j = noise(vec2(P.x.add(P.z).mul(0.23).add(float(i).mul(0.37)), P.y.mul(0.19).add(float(i).mul(0.11)))), x = abs(dot(P.sub(this.hub), R.xyz).add(j.r.sub(0.5).mul(0.26))), h = R.w.mul(mix(float(1), smoothstep(-0.35, 0.05, dot(P, G.slice.xyz).sub(G.slice.w)), G.sliceLow)), w = h.mul(0.06).add(0.045), on = step(0.001, h), f = h.mul(smoothstep(1.0, 0.12, x.div(w)).mul(0.85).add(0.42)), col = mix(mix(vec3(0.50, 0.055, 0.010), vec3(2.5, 0.92, 0.17), smoothstep(0.10, 0.42, f)), vec3(4.8, 3.8, 2.3), smoothstep(0.55, 1.0, f));
      out.assign(mix(out, out.mul(0.16), smoothstep(w.mul(3.0), w.mul(1.15), x).mul(on).mul(0.85))); out.assign(mix(out, col.mul(max(h, 0.25).add(0.35)), smoothstep(w.mul(1.05), w.mul(0.62), x).mul(on))); out.addAssign(base.mul(0.75).add(0.06).mul(vec3(1.9, 0.82, 0.24)).mul(exp(x.mul(-2.0))).mul(h).mul(on).mul(1.0));
    }); return out;
  }
}

export class Glow {
  /** how far the light has climbed: 0 none, 1 shoulder, 1.5 jaw */ power = uniform(0) as N;
  /** brightness of the cracks */ heat = uniform(1) as N; col = uniform(new THREE.Color('#ffb53a')) as N; hot = uniform(new THREE.Color('#fff3cf')) as N;
  /** iris ring 0..1 (above 1 the pupil burns too) */ eye = uniform(0) as N;
  /** struck by light: how hard, its colour, and where it went in (xyz, w = how far it reaches at full strength, metres; 0 = everywhere) */ flash = uniform(0) as N; flashCol = uniform(new THREE.Color('#ffdca0')) as N; at = uniform(new THREE.Vector4(0, 0, 0, 0)) as N;
  /** 0 solid .. 1 gone, burning away along noise */ dissolve = uniform(0) as N; edge = uniform(new THREE.Color('#ffc45a')) as N;
  /** made of light: 0 flesh .. 1 spirit */ spirit = uniform(0) as N; spiritCol = uniform(new THREE.Color('#ffd98a')) as N;
  /** extra ambient, so a face can be kept readable */ fill = uniform(1) as N; tint = uniform(new THREE.Color(1, 1, 1)) as N; /** eyes brimming, 0..1 */ wet = uniform(0) as N; /** a tear on its way down each cheek: left, right, 0 none .. 1 at the jaw */ tear = uniform(new THREE.Vector2()) as N; /** in the unposed face: middle of the left iris (x, y) and its radius */ eyeAt = uniform(new THREE.Vector3(0, -9, 0.015)) as N; opacity = uniform(1) as N;
  /** light poured into a body: where it goes in (in the unposed body, metres) and how far it has run from there; how strong; its colour */ pour = uniform(new THREE.Vector4(0, 0, 0, 0)) as N; pourK = uniform(0) as N; pourCol = uniform(new THREE.Color('#ffb648')) as N;
  /** open cuts (giants) */ scars: Scars | null = null;
  /** multiplies the scene's rim light */ rim = uniform(1) as N; /** how much the air between hides it: below 1 it stays a dark shape however far off it is */ haze = uniform(1) as N;
  /** hair marked at the tip: how much, and what colour it turns (burnt straw; a grey streak) */ tips = uniform(1) as N; tipCol = uniform(new THREE.Color('#e8b45c')) as N;
  /** where his eyes are (world); in close-ups the strands in front of them let them through, each eye as far as it looks this way (veil: left, right, 0..1) */ eyeL = uniform(new THREE.Vector3(0, -999, 0)) as N; eyeR = uniform(new THREE.Vector3(0, -999, 0)) as N; veil = uniform(new THREE.Vector2()) as N;
}

export interface CelOpts {
  kind?: 'char' | 'face' | 'hair' | 'overlay' | 'world' | 'ground' | 'giant';
  map?: THREE.Texture; emi?: THREE.Texture; color?: THREE.ColorRepresentation; glow?: Glow;
  /** vertex colours are albedo (rgb) and occlusion (a) */ vc?: boolean;
  /** people of flesh, cloth and leather, lit like the world they stand in (otherwise: drawn, in two flat tones) */ natural?: boolean;
  gloss?: number; rim?: number; side?: THREE.Side; alphaTest?: number; transparent?: boolean;
  /** replace or adjust the painted colour. gets {P, N, base} */ albedo?: (c: { P: N; N: N; base: N }) => N;
  emissive?: (c: { P: N; N: N; V: N; base: N; shadow: N }) => N;
  /** a body whose vertices rest where they were modelled: light can be poured into it (Glow.pour) */ inner?: boolean;
  position?: N; normal?: (n: N) => N; ao?: N; ramp?: [number, number]; detail?: number; fog?: boolean; foliage?: boolean; mask?: N;
  /** metres towards the camera (loose cloth over other cloth) */ bias?: number;
  /** cloth: numbers that are 0 along its edges and grow inwards. A line is drawn along them */ hem?: () => N[];
  /** how much of the light from around the things beside it take, 0..1: thin blades hold on to theirs */ /** 1 = metal: no colour of its own, it shows what stands around it in its tint (kinds world and ground) */ metal?: N; nook?: number;
  /** how smooth it is, 0 raw earth .. 1 a mirror: how sharply the sky, the sun and the lamps stand in it. Left out: a little, or what `gloss` says */ smooth?: N | number;
  /** 0..1: here water stands on it */ pool?: N;
  /** what lines are drawn round it (KIND in ink.ts); by itself: figures bring their own, the world gets them from the picture */ lines?: number | N;
}

/** 0..1 where this strand hangs between the lens and one of his eyes */
export const before = (g: Glow): N => { const v = positionWorld.sub(cameraPosition), d = length(v), dir = v.div(d), one = (E: N, w: N) => { const e = E.sub(cameraPosition), t = dot(e, dir), gap = t.sub(d); return smoothstep(w.mul(0.043).add(1e-4), w.mul(0.013), length(e.sub(dir.mul(t)))).mul(step(0.01, w)).mul(smoothstep(-0.012, 0.0, gap)).mul(smoothstep(0.12, 0.09, gap)); }; return max(one(g.eyeL, g.veil.x), one(g.eyeR, g.veil.y)); };

const col = (h: string) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
/** how much of what stands at P the air has swallowed, 0..1 */
export const hazed = (P: N, amount: N = float(1)) => { const d = length(P.sub(cameraPosition)), hgt = exp(max(P.y.sub(G.fog.w), 0).mul(G.fog.z).negate()); return float(1).sub(exp(max(d.sub(G.fog.y), 0).mul(G.fog.x).mul(hgt).negate())).mul(G.fogMix).mul(amount); };
export const fogged = (c: N, P: N, amount: N = float(1), /** how much a bank of cloud hides it */ bank: N = amount) => {
  const v = P.sub(cameraPosition), d = length(v), dir = v.div(max(d, 0.001)), f = hazed(P, amount);
  return mix(mix(c, G.mistCol, smoothstep(G.mist.x, G.mist.x.sub(G.mist.y), P.y).mul(G.mist.z).mul(bank)), horizon(dir).mul(G.fogTint), f);
};

/** what ink looks like on this colour, in this light: not black, the darkest shade of what it surrounds */
export const inkOf = (b: N): N => b.mul(b).mul(0.30).add(col('#04040a')).mul(G.up.add(G.key.mul(0.16)).mul(1.1).add(0.03));

class CelModel extends THREE.LightingModel {
  constructor(private o: CelOpts, private out: { shadow?: N }, private hem: N | null = null) { super(); }
  direct({ lightColor, reflectedLight }: any) {
    const o = this.o, g = o.glow, kind = o.kind ?? 'char', isChar = kind !== 'world' && kind !== 'ground', /** people stand in the same light as the world: soft, with the sky, the ground and the walls around them in it */ folk = isChar && kind !== 'giant' && !!o.natural, /** drawn figures and creatures: two flat tones with a crisp edge */ beast = isChar && !folk, data = isChar && kind !== 'giant' ? attribute('color', 'vec4') : vec4(1, 0, 0, 1), /** what stands close by keeps off: x of the light from around, y of the sun's. A face is never touched by it */ near: N = kind === 'face' || kind === 'overlay' || o.transparent ? null : nook(positionWorld).toVar();
    const base = diffuseColor.rgb, sun: N = float(lightColor.r).toVar(), shadow: N = near && !isChar ? min(sun, near.y).toVar() : sun, P = positionWorld, V = normalize(cameraPosition.sub(P)); let Nw: N = normalWorld; if (o.normal) Nw = o.normal(Nw);
    if (o.foliage) Nw = normalize(mix(Nw, vec3(0, 1, 0), 0.6));
    const ao = o.ao ?? (kind === 'giant' || (o.vc && !isChar) ? attribute('color', 'vec4').a : data.a), gloss = isChar && kind !== 'giant' ? data.g : float(o.gloss ?? 0), skin = isChar && kind !== 'hair' && kind !== 'giant' ? data.b : float(0);
    // key light: a crisp step for creatures, a broader brush for the world and for people
    const [r0, r1] = o.ramp ?? (beast ? [0.47, 0.545] : folk ? [0.42, 0.70] : [0.44, 0.66]), nl = dot(Nw, G.sunDir), h = nl.mul(0.5).add(0.5).sub(ao.oneMinus().mul(0.28)), turnAt: N = o.normal && !isChar ? mix(dot(normalWorld, G.sunDir).mul(0.5).add(0.5).sub(ao.oneMinus().mul(0.28)), h, 0.3) : h;
    const step1 = smoothstep(r0, r1, h).mul(shadow), soft = smoothstep(0.1, 1, h).mul(shadow), /* the world is painted a little less flat than people are: what turns its face to the sun gets more of it than what the light only brushes */ plain = step1.mul(beast ? 0.8 : nl.mul(1.1).clamp(0, 1).mul(0.72).add(0.28).mul(0.88)).add(soft.mul(0.28)), /* skin: red light runs on under it further than green and blue, so it turns into shade slowly and warmly, and the edge of a shadow on it is red */ lit: N = folk && kind !== 'hair' ? mix(vec3(plain), vec3(smoothstep(0.27, 0.74, h), smoothstep(0.38, 0.72, h), smoothstep(0.41, 0.70, h)).mul(saturate(nl.mul(1.1)).mul(0.66).add(0.42)).mul(pow(max(shadow, 1e-4), vec3(0.60, 0.92, 1.05))), skin) : plain; this.out.shadow = step1;
    const sideways = dot(Nw, G.aroundDir), wrap = (x: N) => { const w = saturate(x.mul(0.58).add(0.42)); return w.mul(w); }; let amb: N = mix(G.down, G.up, Nw.y.mul(0.5).add(0.5)).add(G.aroundCol.mul(wrap(sideways)).add(G.backCol.mul(wrap(sideways.negate()))).mul(beast ? 0.6 : 1)); const far = kind === 'overlay' ? null : around(P, Nw), sky: N = far ? far.sky.toVar() : float(1), handed: N = far ? G.key.mul(far.sun).mul(G.bounce).mul(beast ? 0.75 : 1).toVar() : vec3(0);
    // where cliffs, walls or a roof take the sky away, what they hand on of it is left; and sunlit things light their neighbours in their own colour
    if (far) amb = amb.mul(beast ? sky.mul(0.6).add(0.4) : folk ? sky.mul(0.88).add(0.12) : sky).add(G.up.mul(0.7).add(G.down.mul(0.3)).add(G.aroundCol.add(G.backCol).mul(0.5)).mul(far.hand.mul(beast ? 0.6 : 1.1).add(beast ? 0 : sky.oneMinus().mul(0.05))).mul(vec3(1, 0.86, 0.80))).add(handed).add(aglow(P).mul(isChar ? 0.12 : 0.24)); amb = amb.mul(isChar ? ao.mul(0.75).add(0.25) : ao.mul(0.85).add(0.15)); if (near) { const w = o.nook ?? (beast ? 0.5 : folk ? 0.8 : 1), k = near.x.mul(w).add(1 - w), a = base.min(0.9); /* pale things hand light on to each other, in their own colour */ amb = amb.mul(max(vec3(k), k.mul(a.mul(2.0404).sub(0.3324)).add(a.mul(-4.7951).add(0.6417)).mul(k).add(a.mul(2.7552).add(0.6903)).mul(k))); } if (isChar) amb = amb.add(G.up.mul(0.6).add(0.05).mul(G.charFill).mul(folk ? 0.45 : 1).mul(g ? g.fill : 1));
    let light: N = G.key.mul(lit).add(amb);
    // the world: how raw it is here (more so where its fine shapes are smaller than a point of the picture, or they would sparkle), and how much it mirrors, seen from this side
    const raw = beast || kind === 'hair' || kind === 'overlay' ? null : (saturate(float(1).sub(o.smooth ?? (folk ? mix(gloss.mul(0.60).add(0.20), float(0.44), skin) : gloss.mul(0.62).add(0.24)))).max(0.10).toVar() as N), /* what is finer than a point of the picture counts as roughness: a glitter of single points would crawl (after Tokuyoshi and Kaplanyan) */ turn = raw ? [dFdx(Nw), dFdy(Nw)] : null, /** the ground mirrors with its large shapes: every wet leaf and crumb with a sky of its own would look like foam */ Nm: N = raw && kind === 'ground' ? normalize(mix(normalWorld, Nw, o.pool ? o.pool.mul(0.55).add(0.45) : 0.45)).toVar() : Nw, aa = raw && turn ? sqrt(raw.mul(raw).mul(raw).mul(raw).add(dot(turn[0], turn[0]).add(dot(turn[1], turn[1])).mul(0.5).min(0.09))).toVar() : null, NV = saturate(dot(Nm, V)).toVar(), shiny = raw && aa ? (float(0.04).add(max(sqrt(aa).oneMinus(), 0.04).sub(0.04).mul(pow(NV.oneMinus(), 5))).mul(o.pool ? o.pool.oneMinus() : 1).add(o.pool ? o.pool.mul(puddle(NV)) : 0).toVar() as N) : null, sharp = aa ? (max(float(0.5).div(aa.mul(aa)).sub(0.5), 1.5).toVar() as N) : null;
    // skin and thin cloth glow warm where the light turns
    const band = smoothstep(r0 - 0.13, r0 + 0.02, h).mul(smoothstep(r1 + 0.13, r1 - 0.02, h)).mul(shadow.mul(0.8).add(0.2)); light = light.add(vec3(1, 0.30, 0.16).mul(band).mul(skin).mul(G.key).mul(beast ? 0.42 : 0.08));
    if (!isChar) light = light.add(G.term.mul(max(smoothstep(0.34, 0.47, turnAt).mul(smoothstep(0.66, 0.50, turnAt)).mul(shadow), shadow.mul(shadow.div(max(dimmed.oneMinus(), 0.01)).oneMinus().max(0)).mul(3.2).mul(smoothstep(0.40, 0.6, h))))); // where it turns into shade (of the large shape: on every scratch of a relief it would be a red speckle), and round every shadow
    // the part of the world where day has come back
    const dr = distance(P.xz, G.day.xz), inside = smoothstep(G.day.w, G.day.w.sub(1.6), dr), rimDay = exp(abs(dr.sub(G.day.w)).mul(-1.6)).mul(step(0.01, G.day.w)); light = light.add(G.dayCol.mul(inside.mul(smoothstep(0.35, 0.7, h)).mul(0.9).add(rimDay.mul(2.4))));
    // point lights
    let pl: N = vec3(0), specCol: N = vec3(0), from: N = vec3(0); const R = reflect(V.negate(), Nw);
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const L4 = G.lp.element(i), C4 = G.lc.element(i), d = L4.xyz.sub(P), q = length(d), k = saturate(float(1).sub(q.div(L4.w).pow(2))).toVar(), att = k.mul(k).div(q.mul(q).mul(0.18).add(1)), ld = d.div(max(q, 0.01)), n2 = dot(Nw, ld).sub(ao.oneMinus().mul(0.35)); /* one of them throws shadows */ if (near) k.mulAssign(select(abs(G.castI.sub(i)).lessThan(0.5), sqrt(mix(float(1), near.z, G.castK.mul(isChar ? 0.55 : 1))), float(1)));
      const w = beast ? smoothstep(-0.06, 0.16, n2).mul(0.72).add(smoothstep(-0.5, 1, n2).mul(0.36)) : folk ? smoothstep(-0.28, 0.80, n2) : smoothstep(-0.12, 0.6, n2); pl = pl.add(C4.rgb.mul(att.mul(w)).mul(vec3(1).add(vec3(0.5, 0.06, -0.04).mul(skin).mul(smoothstep(0.35, 0.0, abs(n2)))))); if (kind === 'hair') from = from.add(ld.mul(att).mul(C4.r.add(C4.g).add(C4.b))); else specCol = specCol.add(C4.rgb.mul(att).mul(pow(saturate(dot(R, ld)), sharp ?? 22)));
    }
    { // the lamps that stand still, all of them at once
      const T = texture(poolTex, P.xz.sub(G.pool.xy).mul(G.pool.zw)), inv = float(1).div(max(T.r, 1e-4)), dy = T.a.mul(inv).sub(P.y), L = vec3(T.g.mul(inv), dy, T.b.mul(inv)), D2 = L.x.mul(L.x).add(L.z.mul(L.z)), win = saturate(float(1).sub(dy.mul(dy).div(81))), n2 = dot(Nw, L.div(max(length(L), 0.05))).sub(ao.oneMinus().mul(0.35));
      if (sharp) specCol = specCol.add(G.poolCol.mul(T.r.mul(G.poolK).mul(win.mul(win)).mul(step(T.a.mul(inv), G.poolTop)).mul(pow(saturate(dot(R, L.div(max(length(L), 0.05)))), sharp)).mul(0.5)));
      const w = beast ? smoothstep(-0.06, 0.16, n2).mul(0.72).add(smoothstep(-0.5, 1, n2).mul(0.36)) : smoothstep(-0.25, 0.7, n2); pl = pl.add(G.poolCol.mul(T.r.mul(G.poolK).mul(win.mul(win)).mul(w).mul(step(T.a.mul(inv), G.poolTop)).div(dy.mul(dy).mul(0.18).div(D2.mul(0.18).add(2.1)).add(1))));
    }
    if (isChar && kind !== 'giant') { const m = max(max(pl.r, max(pl.g, pl.b)), 0.0001), K = 0.62, R0 = 0.62; pl = pl.mul(select(m.greaterThan(K), float(K).add(float(1).sub(exp(m.sub(K).div(-R0))).mul(R0)).div(m), float(1))); } // a lamp held to a face lights it, it does not bleach it
    light = light.add(pl);
    // feet on the ground
    if (!isChar) { let bl: N = float(1); for (let i = 0; i < MAX_BLOBS; i++) { const b = G.blobs.element(i), dx = P.sub(b.xyz), dd = length(vec3(dx.x, dx.y.mul(1.6), dx.z)).div(b.w); bl = bl.mul(float(1).sub(smoothstep(1, 0.1, dd).mul(0.62))); } light = light.mul(bl); }
    let c: N = base.mul(light);
    if (raw && aa && shiny && sharp && far) {
      // the sky stands in everything, faintly in raw stone, clearly in what is worn smooth or wet, and most of all where one looks along a surface. Where houses or cliffs stand in the way it is they that stand in it
      const D = normalize(mix(kind === 'ground' ? reflect(V.negate(), Nm) : R, Nm, aa)).toVar(), open = far.to(D), things = amb.mul(0.42).add(handed.mul(0.5)), mirror = mix(things, mix(G.down.mul(0.7).add(handed.mul(0.6)), folk ? mix(horizon(D), G.up.mul(1.1), smoothstep(0.25, 0.75, D.y)) : veiled(D, hidden(P, D)), smoothstep(-0.12, 0.10, D.y)), open), held = near ? near.x.mul(0.85).add(0.15).mul(ao) : ao;
      // the sun in it: a long path of light when it stands low before us
      const L = G.sunDir, H = normalize(L.add(V)), /* on the ground it is one broad wet path that the leaves and stones break up, not a spark on each of them */ earth = kind === 'ground', Ns: N = Nm, nh = saturate(dot(Ns, H)), lh = saturate(dot(L, H)), q = nh.mul(nh).mul(aa.mul(aa).sub(1)).add(1), glint = aa.mul(aa).div(q.mul(q).mul(max(lh.mul(lh), 0.06)).mul(raw.mul(4).add(2))).mul(0.04).mul(saturate(nl)).min(earth ? 2.2 : 6);
      const metal: N = o.metal ? max(smoothstep(0.75, 0.95, gloss), o.metal) : smoothstep(0.75, 0.95, gloss), F = mix(vec3(shiny), base.mul(0.9).add(shiny.mul(0.3)), metal); c = c.mul(mix(shiny.oneMinus(), float(0.35), metal)).add(mirror.mul(F).mul(held)).add(G.key.mul(shadow).mul(glint).mul(mix(vec3(1), base.mul(12), metal))).add(specCol.mul(sharp.add(2).mul(0.5)).mul(F).mul(held));
    }
    // highlights: hair ring, wet and metal
    const sp = pow(saturate(dot(R, G.sunDir)), 26).mul(shadow);
    if (kind === 'hair') { // light lies across the strands, in a bright band and a wider one in the hair's own colour, broken up because every lock stands a little differently. The sky does the same in the shade, so black hair is never a black hole
      const w = uv(), lock = noise(vec2(w.x.mul(3.1), w.y.mul(0.07))).r, fine = noise(vec2(w.x.mul(9.7), w.y.mul(0.16))).a.toVar(), T = normalize(tangentWorld), sway = lock.sub(0.5).mul(0.32).add(fine.sub(0.5).mul(0.30)).toVar(), streak = fine.mul(0.9).add(0.45), pale = (k: number) => mix(base.mul(1.5), vec3(1), k), over = (L: N, p: number, at: number) => { const H = normalize(L.add(V)), t = normalize(T.add(Nw.mul(sway.add(at)))), k = dot(t, H); return pow(sqrt(max(float(1).sub(k.mul(k)), 0.0001)), p).mul(smoothstep(-0.25, 0.35, dot(Nw, L))); };
      c = c.mul(mix(0.78, 1.17, fine)).mul(mix(0.88, 1.05, w.y)); c = c.add(amb.mul(mix(0.040, 0.165, smoothstep(0.30, 0.72, fine.mul(0.62).add(lock.mul(0.38)))))); const day = G.sunDir, sky2 = normalize(G.aroundDir.mul(0.6).add(vec3(0, 0.8, 0)));
      c = c.add(G.key.mul(shadow).mul(smoothstep(0.40, 0.62, over(day, 72, 0.10).mul(streak)).mul(pale(0.30)).mul(0.50).add(over(day, 13, -0.16).mul(base).mul(0.42)))); c = c.add(G.aroundCol.add(G.up.mul(0.55)).mul(smoothstep(0.42, 0.80, over(sky2, 30, 0.06).mul(streak))).mul(pale(0.20)).mul(ao).mul(sky.mul(0.7).add(0.3)).mul(0.62));
      const lamp = length(from); c = c.add(pl.mul(smoothstep(0.50, 0.74, over(from.div(max(lamp, 0.001)), 64, 0.08).mul(streak))).mul(pale(0.24)).mul(0.46).mul(smoothstep(0.02, 0.2, lamp)));
    }
    else {
      if (o.inner && kind === 'char') { const q = attribute('position', 'vec3') as N, t = triNoise(q, attribute('normal', 'vec3'), 7.3), wool = smoothstep(0.32, 0.08, gloss).mul(skin.oneMinus()), turn = pow(float(1).sub(saturate(dot(Nw, V))), 3); c = c.mul(t.r.sub(0.5).mul(0.14).add(t.a.sub(0.5).mul(0.26)).sub(smoothstep(0.66, 0.90, t.b).mul(0.17)).mul(skin.oneMinus()).add(1)); c = c.add(base.mul(0.8).add(0.03).mul(G.key.mul(step1).mul(0.32).add(amb.mul(0.42))).mul(turn).mul(wool)); }
      if (beast) { const env = mix(G.down.mul(0.55), mix(horizon(R).mul(1.15).add(G.aroundCol.mul(wrap(dot(R, G.aroundDir)))), G.up.mul(0.75), smoothstep(0.30, 0.62, R.y)), smoothstep(-0.07, 0.05, R.y)).add(G.key.mul(0.10)), metal = smoothstep(0.75, 0.95, gloss); c = mix(c, base.mul(light.mul(0.45).add(env.mul(1.6)).add(G.key.mul(sp).mul(2.6)).add(specCol.mul(3))), metal.mul(0.8)); c = c.add(G.key.mul(smoothstep(0.35, 0.6, sp)).add(specCol).mul(gloss).mul(0.22).mul(metal.oneMinus())); } }
    // rim
    if (isChar) {
      const f = float(1).sub(saturate(dot(Nw, V))), dirn = smoothstep(-0.1, 0.55, dot(Nw, G.rimDir)), r0 = kind === 'face' ? 0.66 : 0.55, /* where the edge turns away within a point or two, the light on it is spread over them instead of sparkling */ fw = fwidth(f).toVar(), e: N = beast ? smoothstep(float(r0).sub(fw.mul(0.5)), float(r0 + 0.15).add(fw.mul(0.5)), f).mul(float(1).sub(smoothstep(0.14, 0.50, fw).mul(kind === 'hair' ? 0.85 : 0.5))).mul(dirn).mul(ao) : /* people: no drawn band, the light from behind creeps round the edge */ pow(smoothstep(0.28, 1.0, f), 1.7).mul(dirn).mul(ao).mul(sky.mul(0.6).add(0.4)).mul(float(1).sub(smoothstep(0.20, 0.60, fw).mul(0.6))).mul(0.85); c = c.add(G.rim.mul(e).mul((kind === 'hair' ? vec3(luminance(base)) : base).mul(0.6).add(0.4)).mul(o.rim ?? 1).mul(g ? g.rim : 1));
    }
    if (o.emissive) c = c.add(o.emissive({ P, N: Nw, V, base, shadow }));
    if (g && kind === 'face') { // water: a trembling line along the lower lid, a second glint, and what runs over
      const q = attribute('position', 'vec3') as N, r = g.eyeAt.z, sd = step(0, q.x), ux = abs(q.x).sub(g.eyeAt.x).div(r), uy = q.y.sub(g.eyeAt.y).div(r), iris = step(0.5, uv().x).mul(step(uv().y, 0.5)), tr = sin(G.time.mul(7.3).add(ux.mul(6)).add(sd)).mul(0.035), wl = light.mul(0.55).add(0.30);
      const pool = smoothstep(0.15, 0.02, abs(length(vec2(ux.mul(0.92), uy.sub(0.04))).sub(0.80).add(tr))).mul(smoothstep(-0.12, -0.42, uy)), dot2 = smoothstep(0.20, 0.13, length(vec2(ux.add(sd.mul(2).sub(1).mul(0.36)).add(tr), uy.add(0.36).add(tr.mul(0.7))))); c = c.add(wl.mul(pool.mul(0.9).add(dot2)).mul(iris).mul(g.wet));
      const k = mix(g.tear.y, g.tear.x, sd), L = float(4.3), y0 = float(-0.90), s = y0.sub(uy).div(L), cx = sin(s.mul(3.1).add(0.35)).mul(0.24).sub(0.10).add(sin(s.mul(17).add(sd.mul(2))).mul(0.022)), dx = ux.sub(cx), w = float(0.062).add(smoothstep(0.35, 0.0, abs(s.sub(k))).mul(0.034)), in01 = smoothstep(-0.004, 0.012, s).mul(smoothstep(k.add(0.004), k.sub(0.006), s)), tip = k.mul(L).negate().add(y0), dy = uy.sub(tip.add(0.06)), drop = length(vec2(ux.sub(sin(k.mul(3.1).add(0.35)).mul(0.24).sub(0.10)), dy.mul(select(dy.greaterThan(0), float(0.62), float(1))))).sub(0.140);
      const run = abs(dx).sub(w), on = smoothstep(0.01, 0.05, k).mul(iris.oneMinus()), body = max(smoothstep(0.022, -0.012, run).mul(in01), smoothstep(0.022, -0.012, drop)).mul(on), edge = max(smoothstep(0.035, 0.0, abs(run.add(0.004))).mul(in01).mul(step(0, dx)), smoothstep(0.040, 0.0, abs(drop.add(0.006))).mul(step(dy, 0.03))).mul(on), hl = max(smoothstep(0.022, 0.004, abs(dx.add(w.mul(0.45)))).mul(in01).mul(0.55), smoothstep(0.050, 0.022, length(vec2(ux.sub(sin(k.mul(3.1).add(0.35)).mul(0.24).sub(0.10)).add(0.030), dy.sub(0.035))))).mul(on);
      c = mix(c, c.mul(vec3(0.94, 0.97, 1.03)).add(wl.mul(0.10)), body); c = c.mul(edge.mul(0.42).oneMinus()); c = c.add(wl.mul(hl).mul(0.95));
    }
    { // where Lior's cut went through everything that stood in its way: a burning line that eats into both sides
      const sd = abs(dot(P, G.slice.xyz).sub(G.slice.w)), w = G.sliceAt.w, tn = noise(vec2(P.x.add(P.z).mul(0.35), P.y.mul(0.2).sub(G.time.mul(0.12)))).a.sub(0.5), near = smoothstep(G.sliceAt.z, G.sliceAt.z.mul(0.75), distance(P.xz, G.sliceAt.xy)).mul(G.sliceK), a = sd.div(max(w, 0.001)).add(tn.mul(1.3));
      c = mix(c, vec3(1.6, 0.52, 0.09), smoothstep(2.6, 2.2, a).mul(near)); c = mix(c, vec3(2.8, 1.5, 0.42), smoothstep(1.7, 1.45, a).mul(near)); c = mix(c, vec3(4.2, 3.6, 2.5), smoothstep(1.0, 0.8, a).mul(near)); c = c.add(base.mul(vec3(1.7, 0.8, 0.25)).mul(exp(a.max(0).mul(-0.16))).mul(near).mul(0.9));
    }
    // the light in him
    if (g) {
      const nn = noise(P.xy.mul(0.9).add(G.time.mul(0.05))).r, pulse = G.time.mul(3.1).sub(P.x.abs().mul(5)).sin().mul(0.12).add(0.95);
      if (o.emi) {
        const e = texture(o.emi, uv()).toVar();
        if (kind === 'face') {
          const iris = step(0.5, uv().x).mul(step(uv().y, 0.5)), th = float(1.55).sub(e.b.mul(0.55)), on = smoothstep(th.sub(0.06), th.add(0.04), g.power);
          c = c.add(mix(g.col, g.hot, on.mul(0.4)).mul(e.r).mul(on).mul(iris.oneMinus()).mul(g.heat).mul(pulse).mul(3.4));
          c = c.add(mix(col('#ff9a1c'), g.hot, saturate(g.eye.sub(0.6))).mul(e.r).mul(g.eye).mul(iris).mul(3.6)).add(g.hot.mul(e.b).mul(saturate(g.eye.sub(0.9))).mul(iris).mul(5));
        } else {
          const th = e.g, on = smoothstep(th.sub(0.10), th.add(0.02), g.power).mul(step(0.002, g.power)), front = exp(abs(g.power.sub(th)).mul(-14)).mul(step(0.02, g.power)).mul(step(g.power, 1.05));
          c = c.add(mix(g.col, g.hot, front.mul(0.8).add(saturate(g.heat.sub(1.5).mul(0.4)))).mul(e.r).mul(on.mul(pulse.mul(nn.mul(0.7).add(0.6))).add(front.mul(1.5))).mul(g.heat).mul(3.0));
        }
      }
      if (o.inner) { // a hand on the sun: it runs in under the skin and through the clothes, a bright front with a glow behind it
        const q = attribute('position', 'vec3') as N, nq = attribute('normal', 'vec3') as N, w = g.pour.w, on = step(0.001, w).mul(g.pourK), d = distance(q, g.pour.xyz).add(triNoise(q, nq, 4.6).r.sub(0.5).mul(0.14)), see = kind === 'face' ? step(uv().x, 0.5) : kind === 'hair' ? float(0.02) : mix(float(0.12), float(1), skin);
        const face = kind === 'face', bare: N = face ? float(1) : skin, thin = pow(float(1).sub(saturate(dot(Nw, V))), 2), inn = smoothstep(w, w.sub(face ? 0.36 : 0.17), d).mul(on).mul(see), fr = exp(d.sub(w).div(face ? 0.075 : 0.032).pow(2).negate()).mul(on), vein = smoothstep(0.60, 0.76, triNoise(q, nq, 6.5).b);
        // cloth is painted with it. Skin lets it through: it keeps its own shading, burns red where it is thin, and glows by itself only in the dark
        c = mix(c, mix(base.mul(g.pourCol).mul(2.0).add(g.pourCol.mul(0.20)), max(c.mul(vec3(1.13, 0.99, 0.82)), base.mul(g.pourCol).mul(1.25)).add(vec3(1, 0.30, 0.09).mul(thin).mul(face ? 0.30 : 0.95)), bare), inn.mul(mix(float(0.62), float(0.94), bare)).min(1));
        if (!face) c = c.add(g.pourCol.mul(vein).mul(inn).mul(pulse).mul(skin.oneMinus().mul(0.25).add(skin.mul(0.12)))); c = c.add(mix(g.pourCol, g.hot, 0.55).mul(fr).mul(see.mul(face ? 0.22 : 1.7).mul(skin.mul(face ? 0 : -0.45).add(1)).add(kind === 'hair' ? 0 : 0.06)));
      }
      if (g.scars) c = g.scars.draw(c, base, P);
      { // it burns white round the wound, and from there the light runs along every edge of the body
        const fk = saturate(g.flash), near = select(g.at.w.greaterThan(0.01), exp(distance(P, g.at.xyz).div(max(g.at.w, 0.01)).pow(2).negate()), float(1)), ed = pow(float(1).sub(saturate(dot(Nw, V))), 2.2), lines = triNoise(P, Nw, 0.9).b; const eat = triNoise(P, Nw, 2.6).r.sub(0.5), sh = near.mul(fk).mul(1.25).add(eat.mul(0.55)).toVar(); /* a drawn burn, not a glow: two flat steps with a torn edge that shrink back to where it went in */ c = mix(c, vec3(1.9, 0.62, 0.12), smoothstep(0.33, 0.38, sh).mul(smoothstep(0, 0.04, fk)).mul(0.85)); c = mix(c, g.flashCol.mul(1.25), smoothstep(0.42, 0.48, sh).mul(0.95)); c = mix(c, vec3(3.0, 2.75, 2.2), smoothstep(0.74, 0.82, sh)); c = c.add(g.flashCol.mul(fk).mul(near.oneMinus()).mul(ed.mul(1.5).add(smoothstep(0.62, 0.70, lines).mul(0.20)))); }
      const fr = pow(float(1).sub(saturate(dot(Nw, V))), 1.6), sw = noise(P.xy.mul(0.55).add(vec2(0, G.time.mul(-0.10)))).r.mul(0.5).add(0.75);
      c = mix(c, base.mul(0.25).add(0.12).mul(g.spiritCol).add(g.spiritCol.mul(fr.mul(2.0).add(0.16)).mul(sw)), g.spirit);
      const dn = triNoise(P, Nw, 0.55).r.mul(0.6).add(triNoise(P, Nw, 1.7).g.mul(0.4)), cut = g.dissolve.mul(1.15).sub(0.08); c = c.add(g.edge.mul(smoothstep(cut.add(0.09), cut, dn)).mul(step(0.001, g.dissolve)).mul(6));
    }
    // title beats: silhouettes with one burning edge
    const sf = float(1).sub(saturate(dot(Nw, V))), se = smoothstep(0.52, 0.78, sf).mul(smoothstep(0.0, 0.5, dot(Nw, G.rimDir))); const fig = isChar && kind !== 'giant'; if (fig) { const near = pl.r.add(pl.g).add(pl.b).mul(0.16), e2 = smoothstep(0.80, 0.92, sf).mul(0.10); const lit = near.mul(base.r.add(base.g).add(base.b).mul(0.5).add(0.25)); /* weak light falls off through ember red into black, not through olive */ c = mix(c, kind === 'overlay' ? vec3(0) : G.silCol.mul(vec3(smoothstep(0.42, 0.72, sf).mul(smoothstep(0.0, 0.45, dot(Nw, G.rimDir))).mul(2.3).add(e2)).add(mix(mix(vec3(1.0, 0.30, 0.12), vec3(1.0, 0.60, 0.30), smoothstep(0.04, 0.22, lit)), vec3(1), smoothstep(0.25, 0.8, lit)).mul(lit).mul(smoothstep(0.03, 0.40, near).mul(1.5)))), G.sil); } else c = mix(c, G.silBg, G.silW);
    const clear = (fig ? G.sil : G.silW).oneMinus().mul(g ? g.haze : 1); if (o.fog !== false) c = fogged(c, P, clear);
    if (this.hem) c = mix(c, fogged(mix(inkOf(base), vec3(0), G.sil), P, clear.mul(0.55), clear), this.hem);
    c = select(G.survey.greaterThan(0.5), base, c); // (not a mix: seen from up there the rest may be no number at all)
    if (DEV) { const show = (i: number, x: N) => { c = select(view.equal(i), x, c); }, d = (x: N) => pow(max(x, 0), vec3(1 / 2.2)); show(1, d(base)); show(2, Nw.mul(0.5).add(0.5)); show(3, d(G.key.mul(lit).mul(0.6))); show(4, d(amb)); show(5, vec3(shadow)); show(6, vec3(ao)); show(7, d(pl)); show(8, vec3(hazed(P, clear))); show(9, vec3(raw ? raw.oneMinus() : gloss)); show(10, d(o.emissive ? o.emissive({ P, N: Nw, V, base, shadow }) : vec3(0))); if (near) show(12, vec3(near.x, near.x, near.y)); show(13, vec3(sky)); show(14, d(handed)); show(11, isChar ? vec3(1, 0.5, 0.2) : kind === 'ground' ? vec3(0.3, 0.7, 0.3) : vec3(0.3, 0.4, 0.9)); }
    (reflectedLight.directDiffuse as N).assign(c);
  }
  indirect() {}
}

/** loose cloth is simulated in world space: nudge it at the camera so it never sinks into the layer under it */
const toward = (p: N, m: number) => p.add(normalize(cameraPosition.sub(p)).mul(m));

export class CelMaterial extends THREE.NodeMaterial {
  static get type() { return 'CelMaterial'; }
  o: CelOpts; private hem: N | null = null;
  constructor(o: CelOpts) {
    super(); this.o = o; this.lights = true; (this as any).fog = false; this.side = o.side ?? THREE.FrontSide; this.name = 'cel-' + (o.kind ?? 'char'); const kind = o.kind ?? 'char', g = o.glow; if (kind === 'world') this.shadowSide = THREE.DoubleSide;
    let c: N = o.map ? texture(o.map, uv()) : vec4(1); if (o.color !== undefined) { const k = new THREE.Color(o.color); c = c.mul(vec4(k.r, k.g, k.b, 1)); } if (o.vc) c = c.mul(vec4(attribute('color', 'vec4').rgb, 1));
    let rgb: N = c.rgb; if (g) rgb = rgb.mul(g.tint);
    if (kind === 'hair') { const tip = attribute('color', 'vec4').b, n = noise(uv().mul(vec2(1.7, 0.35))).r; rgb = mix(rgb, (g ? g.tipCol : col('#e8b45c')).mul(rgb.r.mul(2.2).add(0.65)), smoothstep(0.74, 1.02, tip.add(n.sub(0.5).mul(0.34))).mul(g ? g.tips : 1)); }
    if (o.albedo) rgb = o.albedo({ P: positionWorld, N: normalWorld, base: rgb });
    if (o.detail) { const n = triNoise(positionWorld, normalWorld, 0.35).r.mul(0.6).add(triNoise(positionWorld, normalWorld, 1.9).b.mul(0.4)); rgb = rgb.mul(mix(float(1), n.mul(1.5).add(0.25), o.detail)); }
    if (kind === 'world' || kind === 'ground') { const P = positionWorld, n = noise(vec2(P.x.add(P.y.mul(0.7)), P.z.sub(P.y.mul(0.5))).mul(0.052)); rgb = rgb.mul(mix(vec3(1), mix(G.localA, G.localB, smoothstep(0.34, 0.66, n.r.mul(0.75).add(n.b.mul(0.25)))), G.localK)); }
    this.colorNode = vec4(rgb, c.a);
    if (o.position) this.positionNode = told(o.position); else if (o.bias) this.positionNode = toward(positionLocal, o.bias);
    if (o.alphaTest) this.alphaTest = o.alphaTest;
    if (kind === 'overlay' || o.transparent) { this.transparent = true; this.depthWrite = false; this.blending = THREE.CustomBlending; this.blendSrc = THREE.SrcAlphaFactor; this.blendDst = THREE.OneMinusSrcAlphaFactor; /* it belongs to whatever it lies on */ this.blendSrcAlpha = THREE.ZeroFactor; this.blendDstAlpha = THREE.OneFactor; }
    else { const own = o.lines ?? (kind === 'ground' ? KIND.ground : kind === 'world' ? (o.foliage ? KIND.plain : KIND.solid) : o.natural && kind !== 'giant' ? G.folkInk : KIND.figure); if (o.hem) { const px = G.line.div(G.pixel).mul(noise(uv().mul(vec2(0.45, 1.1))).r.mul(1.4).add(0.55)), d = o.hem().map((x) => x.div(max(fwidth(x), 1e-5))).reduce((a, b) => min(a, b)); this.hem = smoothstep(px.add(0.6), px.sub(0.6), d).mul(min(G.outline, 1)); } this.outputNode = vec4(output.rgb, mix(this.hem ? mix(float(own), float(KIND.ink), this.hem) : float(own), positionView.z.negate(), G.survey)); }
    if (g) { const P = positionWorld, N0 = normalWorld, dn = triNoise(P, N0, 0.55).r.mul(0.6).add(triNoise(P, N0, 1.7).g.mul(0.4)); this.maskNode = g.dissolve.lessThan(0.001).or(dn.greaterThan(g.dissolve.mul(1.15).sub(0.08))); if (kind === 'overlay') this.opacityNode = g.opacity.mul(g.spirit.mul(0.5).oneMinus()); }
    if (o.mask) this.maskNode = this.maskNode ? (this.maskNode as N).and(o.mask) : o.mask;
    void frontFacing; void select; void min; void cross;
  }
  setupLightingModel() { return new CelModel(this.o, {}, this.hem) as any; }
}

/** ink line: the back faces, pushed out along the normal by a constant width on screen */
export class OutlineMaterial extends THREE.NodeMaterial {
  static get type() { return 'OutlineMaterial'; }
  constructor(o: { map?: THREE.Texture; glow?: Glow; width?: number; data?: boolean; color?: string; maxWorld?: number; bias?: number; mask?: N; /** the other face of a sheet */ flip?: boolean }) {
    super(); this.side = o.flip ? THREE.FrontSide : THREE.BackSide; this.lights = false; (this as any).fog = false; this.name = 'ink';
    const w = o.data === false ? float(1) : attribute('color', 'vec4').r, p = positionLocal, z = modelViewMatrix.mul(vec4(p, 1)).z.negate(), p11 = cameraProjectionMatrix.element(1).element(1), /* seen from close by the pen is broad; a whole figure in the landscape gets a finer one */ px = lineAt(z, p11).mul(mix(float(1), float(0.62), smoothstep(1.5, 4.0, z.mul(2).div(p11))));
    const n = normalize(normalLocal).mul(o.flip ? -1 : 1), rest = attribute('position', 'vec3') as N, at = o.flip === undefined ? vec2(rest.x.add(rest.z.mul(0.8)).mul(1.35), rest.y.add(rest.z.mul(0.5)).mul(1.35)) : uv().mul(vec2(0.45, 1.1));
    this.positionNode = p.add(n.mul(min(px.mul(o.width ?? 1.5), o.maxWorld ?? 0.014).mul(press(normalize(modelWorldMatrix.mul(vec4(n, 0)).xyz), at)).mul(w).mul(G.outline))); if (o.bias) this.positionNode = toward(this.positionNode as N, o.bias);
    const b = o.map ? texture(o.map, uv()).rgb : col(o.color ?? '#0a0a10'), g = o.glow; let c: N = inkOf(b);
    if (g) c = mix(c, g.spiritCol.mul(1.8), g.spirit);
    c = mix(c, vec3(0), G.sil); let mask: N = null;
    if (g) { const P = positionWorld, dn = triNoise(P, normalWorld, 0.55).r.mul(0.6).add(triNoise(P, normalWorld, 1.7).g.mul(0.4)); mask = g.dissolve.lessThan(0.001).or(dn.greaterThan(g.dissolve.mul(1.15).add(0.02))); }
    if (o.map && o.data !== false) { const a = texture(o.map, uv()).a.greaterThan(0.5); mask = mask ? mask.and(a) : a; } if (o.mask) mask = mask ? mask.and(o.mask) : o.mask;
    this.fragmentNode = Fn(() => { if (mask) mask.not().discard(); const clear = max(G.sil, G.silW).oneMinus().mul(g ? g.haze : 1); /* far off, a line stays a little darker than what it belongs to */ return vec4(fogged(c, positionWorld, clear.mul(0.55), clear), KIND.ink); })();
    void screenSize;
  }
}
