// An old round floor of laid stone, painted into the ground itself instead of being built from blocks: rings of slabs around a
// sun whose gold was taken out long ago, so that only its bed is left. Worn, uneven, half under ash. Every slab ends in a rounded
// edge that turns the light, so a sword carried past it wakes the whole pattern; far away the joints melt into one calm tone.
import * as THREE from 'three/webgpu';
import { noise } from '../render/noise';
import { STONE, painted } from '../render/stone';
import { floorRelief } from '../render/relief';
import { abs, atan, cos, dFdx, dFdy, dot, float, floor, fract, int, length, max, min, mix, mod, normalize, positionWorld, saturate, sin, smoothstep, texture, vec2, vec3, type N } from '../render/tsl';

export interface PlazaOpts {
  x: number; z: number; r: number; /** width of one ring of slabs, metres */ w?: number; /** radius of the sun in the middle */ sun?: number;
  /** how much of it lies under ash, about 0.4 (nearly bare) .. 0.6 (nearly gone) */ ash?: number; /** [joint, stone, bed of the sun] */ color?: [string, string, string];
}
const col = (h: string): N => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
/** two numbers in, one number 0..1 out, always the same */
const hash = (a: N, b: N): N => { const p = fract(vec3(a, b, a).mul(0.1031)), k = dot(p, p.yzx.add(33.33)), q = p.add(k); return fract(q.x.add(q.y).mul(q.z)); };
/** how much of a pixel a line covers: `d` metres from its middle, half as wide as `h`, the pixel being `px` metres wide */
const line = (d: N, h: N | number, px: N): N => { const w = px.mul(1.25); return smoothstep(w.add(h), max(w.negate().add(h), 0), d).mul(min(float(h).mul(2.2).div(w), 1)); };

export function plaza(o: PlazaOpts) {
  const W = o.w ?? 1.6, S = o.sun ?? 4.8, ash = o.ash ?? 0.5, [cj, cs, cb] = (o.color ?? ['#1b1a20', '#77747a', '#25232b']).map(col);
  const P = positionWorld, q = P.xz.sub(vec2(o.x, o.z)), d = max(length(q), 0.02), rad = q.div(d), tan = vec2(rad.y, rad.x.negate()), dx = dFdx(P.xz), dy = dFdy(P.xz);
  const pr = max(abs(dot(dx, rad)).add(abs(dot(dy, rad))), 0.002), pt = max(abs(dot(dx, tan)).add(abs(dot(dy, tan))), 0.002), wob = noise(P.xz.mul(0.62)).r.sub(0.5).mul(0.07);
  // rings of slabs, each ring turned by its own amount so that joints never line up
  const v = d.add(wob).div(W), k = floor(v), fv = fract(v), n = floor(k.add(0.5).mul((Math.PI * 2 * W) / 2.05)), u = atan(q.x, q.y).div(Math.PI * 2).add(hash(k, float(3.7))).mul(n), i = mod(floor(u).add(n.mul(2)), n), fu = fract(u), arc = d.mul(Math.PI * 2).div(n);
  const dv = min(fv, fv.oneMinus()).mul(W), du = min(fu, fu.oneMinus()).mul(arc).add(wob.mul(0.5)), rings = smoothstep(S - 0.02, S + 0.02, d), own = hash(i, k), own2 = hash(k.add(11.3), i.add(5.1));
  // the sun: a round bed, sixteen rays long and short, a thin groove around it all
  const sa = atan(q.x, q.y).div(Math.PI * 2).mul(16), ray = floor(sa.add(0.5)), long = mod(ray.add(32), 2), tip = mix(float(0.70), 0.90, long).mul(S), root = S * 0.37, along = d.sub(root).div(tip.sub(root)), half = along.oneMinus().mul(0.36), rd = abs(fract(sa.add(0.5)).sub(0.5)), inRay = half.sub(rd).mul(d.mul((Math.PI * 2) / 16)), bedR = min(inRay, min(d.sub(root), tip.sub(d))), bedD = float(S * 0.31).sub(d), bed = max(bedR, bedD), pb = max(pr, pt), hollow = saturate(bed.div(pb).add(0.5)).mul(rings.oneMinus());
  const grooves = max(line(abs(d.sub(S - 0.12)), 0.035, pr), line(abs(d.sub(S * 0.955 - 0.12)), 0.018, pr));
  const joint = max(max(line(dv, 0.024, pr), line(du, 0.022, pt)).mul(rings), grooves);
  // ash: drifts in from the rim, lies thickest where slabs have sunk, fills the joints first
  const far = smoothstep(o.r * 0.58, o.r * 0.98, d), drift = noise(P.xz.mul(0.045).add(vec2(0.13, 0.41))).r.mul(0.62).add(noise(P.xz.mul(0.17)).b.mul(0.26)).add(noise(P.xz.mul(0.9)).r.mul(0.12)), cover = saturate(smoothstep(ash, ash + 0.10, drift.add(far.mul(0.42)).add(own.sub(0.5).mul(0.10)).add(joint.mul(0.03))));
  // worn stone, every slab cut from another place of the same rock
  const an = own2.mul(6.283), c = cos(an), s = sin(an), uv = vec2(P.x.mul(c).sub(P.z.mul(s)), P.x.mul(s).add(P.z.mul(c))).div(3.4).add(vec2(own.mul(7.1), own2.mul(5.3))), rock = texture(STONE, uv).depth(int(0)).rgb, cut = floorRelief(0, uv, vec2(c, s.negate()));
  const flat = smoothstep(0.32, 0.06, pb), tone = own.sub(0.5).mul(0.36).add(1), stone = painted(cs.mul(tone).mul(mix(vec3(1.03, 1, 0.95), vec3(0.95, 0.99, 1.05), own2)), rock, 1, 0.8);
  const edgeV = smoothstep(0.11, 0.012, dv).mul(rings).mul(smoothstep(0.085, 0.022, pr)), edgeU = smoothstep(0.11, 0.012, du).mul(rings).mul(smoothstep(0.085, 0.022, pt)), sv = fv.sub(0.5).sign(), su = fu.sub(0.5).sign(), lip = smoothstep(0.10, 0, abs(bed)).mul(rings.oneMinus()).mul(smoothstep(0.12, 0.03, pb));
  // where rain stays: in slabs that have sunk, on the low side of those that tilt, in the joints, and first of all in the empty bed of the sun
  const off = rad.mul(fv.sub(0.5).mul(W)).add(tan.mul(fu.sub(0.5).mul(arc))), low = own.sub(0.5).mul(-0.95).add(dot(vec2(own.sub(0.5), own2.sub(0.5)), off).mul(0.62)).mul(rings).add(joint.mul(0.30)).add(hollow.mul(1.5)).sub(rock.x.sub(0.5).mul(0.35)).mul(cover.oneMinus()).toVar() as N;
  const lean = rad.mul(edgeV.mul(sv)).add(tan.mul(edgeU.mul(su))).mul(0.75).add(vec2(own.sub(0.5), own2.sub(0.5)).mul(0.15).mul(rings)).add(rad.mul(lip.mul(0.5).mul(bedD.sign())));
  return {
    x: o.x, z: o.z, r: o.r, low,
    /** how smooth it is, `earth` being what lies on it */ smooth: (earth: N): N => mix(float(0.40).add(cut.smooth.sub(0.36).mul(0.9)).add(own2.sub(0.5).mul(0.12)), earth, cover),
    albedo: ({ base }: { base: N }): N => { const f = mix(mix(stone, cb.mul(rock.x.mul(0.8).add(0.6)), hollow), cj, joint.mul(flat.mul(0.75).add(0.25)).mul(0.9)); return mix(f, base, cover); },
    normal: (nw: N, under: N = float(0)): N => normalize(nw.add(vec3(lean.x, 0, lean.y).mul(flat).add(cut.by.mul(0.8)).mul(cover.oneMinus()).mul(under.oneMinus()))),
  };
}
export type Plaza = ReturnType<typeof plaza>;
