// The one lighting model. Characters, places, grass and water all call it, so they sit in the same light.
import { Fn, If, vec2, vec3, vec4, float, dot, normalize, mix, smoothstep, clamp, saturate, max, min, pow, Loop, int, length, cross, dFdx, dFdy, sign, inverseSqrt, select, cameraPosition } from './tsl';
import { U } from './env';
/** Light from the whole sky and back off the ground; the side toward the sun gets more, so shaded walls still have form. */
export const ambient = (n: any) => mix(U.ambBot, U.ambTop, smoothstep(-.85, .9, n.y)).mul(U.ambPow).mul(dot(n.xz, (U.sunDir as any).xz).mul(.34).add(1));
export const lightAtt = (d2: any, rad: any) => { const k = saturate(float(1).sub(d2.div(rad.mul(rad)))); return k.mul(k).div(float(1).add(d2.mul(.35))); };
const each = (fn: (lp: any, lc: any) => void) => Loop({ start: int(0), end: int(U.lightN), type: 'int', condition: '<' }, ({ i }: any) => fn((U.lightPos as any).element(i), (U.lightCol as any).element(i)));
const lightning = (N: any) => U.flashCol.mul(U.flash).mul(smoothstep(-.1, .25, dot(N, U.flashDir)).mul(1.6).add(.25));
/** Lamps: `band` > 0 gives a drawn, stepped edge; `wrap` lets light curl round the form. */
export const lampLight = (P: any, N: any, V: any, band: any, wrap: any, gloss: any, specPow: any, skipBaked = false) => Fn(() => {
  const dif = vec3(0).toVar(), spc = vec3(0).toVar();
  each((lp, lc) => {
    const d = lp.xyz.sub(P).toVar(), d2 = dot(d, d).toVar(), near = d2.lessThan(lp.w.mul(lp.w)); // past its reach a lamp adds exactly nothing, and most lamps are
    If(skipBaked ? near.and(lc.w.lessThan(1)) : near, () => {
      const l = d.div(d2.sqrt().max(1e-3)).toVar(), a = lightAtt(d2, lp.w).toVar(), nl = dot(N, l).add(wrap).div(float(1).add(wrap)).toVar();
      const k = mix(saturate(nl), smoothstep(.12, .34, nl), band); dif.addAssign(lc.rgb.mul(skipBaked ? a.mul(k).mul(float(1).sub(lc.w)) : a.mul(k))); if (skipBaked) return; // leaves and grass do not shine
      const h = saturate(dot(N, normalize(l.add(V)))); spc.addAssign(lc.rgb.mul(a.mul(gloss).mul(pow(h, specPow)).mul(saturate(nl.mul(4)))));
    });
  });
  dif.addAssign(lightning(N)); return vec4(dif, max(spc.x, max(spc.y, spc.z))).toVar();
})();
/** Lamps on a surface whose lamplight was traced offline. The nearest few still tell which way that light came from, so
 *  carved stone and planks keep their relief at night. Call inside a shader function. */
export const lampShape = (P: any, N: any, N0: any, V: any, sp: any) => {
  const a1 = float(.012).toVar(), a0 = float(.012).toVar(), dyn = vec3(0).toVar(), spc = vec3(0).toVar();
  each((lp, lc) => {
    const d = lp.xyz.sub(P).toVar(), d2 = dot(d, d).toVar();
    If(d2.lessThan(lp.w.mul(lp.w)), () => {
      const l = d.div(d2.sqrt().max(1e-3)).toVar(), a = lightAtt(d2, lp.w).toVar(), n1 = saturate(dot(N, l).mul(.86).add(.14)).toVar(), w = max(lc.r, max(lc.g, lc.b)).mul(a).toVar();
      a1.addAssign(w.mul(n1)); a0.addAssign(w.mul(saturate(dot(N0, l).mul(.86).add(.14)))); dyn.addAssign(lc.rgb.mul(a.mul(n1).mul(float(1).sub(lc.w)))); spc.addAssign(lc.rgb.mul(a.mul(pow(saturate(dot(N, normalize(l.add(V)))), sp)).mul(saturate(n1.mul(3)))));
    });
  });
  dyn.addAssign(lightning(N)); return { dyn, spc, shape: clamp(a1.div(a0), .35, 1.8) };
};
/** Air between the eye and a point: height fog that brightens toward the sun. Returns rgb + amount. */
export const airAt = Fn(([P, cam]: any) => {
  const d = P.sub(cam).toVar(), dist = length(d).toVar(), rd = d.div(dist.max(1e-3)).toVar();
  const h0 = cam.y.sub(U.fogBase), k = U.fogFall; const dy = rd.y.mul(dist).mul(k).toVar(), flat = dy.abs().lessThan(.02); // looking level, the integral is taken by its series: dividing there would draw a line along the horizon
  const f = select(flat, dy.mul(-.5).add(1), float(1).sub(dy.negate().exp()).div(select(flat, float(1), dy))); const den = U.fogDen.mul(h0.mul(k).negate().clamp(-6, 3).exp()).mul(f);
  const a = float(1).sub(den.mul(max(dist.sub(U.fogStart), 0)).negate().exp()).clamp(0, 1).mul(U.fogMax);
  const s = pow(saturate(dot(rd, U.sunDir).mul(.5).add(.5)), 6);
  return vec4(mix(U.fogCol, U.fogSun, s.mul(.85)), a);
});
/** What is left of a colour after the air between it and the eye. */
export const throughAir = (col: any, P: any) => { const f = airAt(P, U.camPos).toVar(); return mix(col, f.rgb, f.a); };
/** 0..1: how far something at P stands between the eye and what it looks at. `wide` is the half width of the opening there. */
export const inSight = (P: any, wide: number, gap = .5) => { const A = U.sight.xyz.sub(cameraPosition), L = length(A).max(.01), q = P.sub(cameraPosition), s = dot(q, A).div(L), r = length(q.sub(A.mul(s.div(L)))); return smoothstep(1.3, .8, r.div(s.div(L).max(0).mul(wide).add(wide * .3))).mul(smoothstep(L.sub(gap), L.sub(gap * 2.2), s)); };
/** Turn a surface normal by a painted tilt, using how position and texture run across the screen. */
export const tilt = (N: any, P: any, q: any, t: any) => { const p1 = dFdx(P.mul(64)), p2 = dFdy(P.mul(64)), u1 = dFdx(q.mul(64)), u2 = dFdy(q.mul(64)), a = cross(p2, N).toVar(), b = cross(N, p1).toVar(), s = sign(dot(p1, a)); const T = a.mul(u1.x).add(b.mul(u2.x)).mul(s).toVar(), B = a.mul(u1.y).add(b.mul(u2.y)).mul(s).toVar(), mg = max(dot(T, T), dot(B, B)).toVar(), k = inverseSqrt(max(mg, 1e-10)).mul(smoothstep(1e-10, 4e-10, mg)); return normalize(T.mul(t.x.mul(k)).add(B.mul(t.y.mul(k))).add(N.mul(max(float(1).sub(dot(t, t)), .05).sqrt()))); };
void vec2; void min;
