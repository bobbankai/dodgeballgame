// The one lighting model. Characters, places, grass and water all call it, so they sit in the same light.
import { Fn, vec2, vec3, vec4, float, dot, normalize, mix, smoothstep, clamp, saturate, max, min, pow, Loop, int, length } from './tsl';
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
    const d = lp.xyz.sub(P).toVar(), d2 = dot(d, d).toVar(), l = d.div(d2.sqrt().max(1e-3)).toVar(); const a = lightAtt(d2, lp.w).toVar(), nl = dot(N, l).add(wrap).div(float(1).add(wrap)).toVar();
    const k = mix(saturate(nl), smoothstep(.12, .34, nl), band); dif.addAssign(lc.rgb.mul(skipBaked ? a.mul(k).mul(float(1).sub(lc.w)) : a.mul(k)));
    const h = saturate(dot(N, normalize(l.add(V)))); spc.addAssign(lc.rgb.mul(a.mul(gloss).mul(pow(h, specPow)).mul(saturate(nl.mul(4)))));
  });
  dif.addAssign(lightning(N)); return vec4(dif, max(spc.x, max(spc.y, spc.z))).toVar();
})();
/** Lamps on a surface whose lamplight was traced offline. The nearest few still tell which way that light came from, so
 *  carved stone and planks keep their relief at night. Call inside a shader function. */
export const lampShape = (P: any, N: any, N0: any, V: any, sp: any) => {
  const a1 = float(.012).toVar(), a0 = float(.012).toVar(), dyn = vec3(0).toVar(), spc = vec3(0).toVar();
  each((lp, lc) => {
    const d = lp.xyz.sub(P).toVar(), d2 = dot(d, d).toVar(), l = d.div(d2.sqrt().max(1e-3)).toVar(), a = lightAtt(d2, lp.w).toVar(), n1 = saturate(dot(N, l).mul(.86).add(.14)).toVar(), w = max(lc.r, max(lc.g, lc.b)).mul(a).toVar();
    a1.addAssign(w.mul(n1)); a0.addAssign(w.mul(saturate(dot(N0, l).mul(.86).add(.14)))); dyn.addAssign(lc.rgb.mul(a.mul(n1).mul(float(1).sub(lc.w)))); spc.addAssign(lc.rgb.mul(a.mul(pow(saturate(dot(N, normalize(l.add(V)))), sp)).mul(saturate(n1.mul(3)))));
  });
  dyn.addAssign(lightning(N)); return { dyn, spc, shape: clamp(a1.div(a0), .35, 1.8) };
};
/** Air between the eye and a point: height fog that brightens toward the sun. Returns rgb + amount. */
export const airAt = Fn(([P, cam]: any) => {
  const d = P.sub(cam).toVar(), dist = length(d).toVar(), rd = d.div(dist.max(1e-3)).toVar();
  const h0 = cam.y.sub(U.fogBase), k = U.fogFall; const dy = rd.y.mul(dist).mul(k);
  const f = float(1).sub(dy.negate().exp()).div(select0(dy)); const den = U.fogDen.mul(h0.mul(k).negate().clamp(-6, 3).exp()).mul(f);
  const a = float(1).sub(den.mul(max(dist.sub(U.fogStart), 0)).negate().exp()).clamp(0, 1).mul(U.fogMax);
  const s = pow(saturate(dot(rd, U.sunDir).mul(.5).add(.5)), 6);
  return vec4(mix(U.fogCol, U.fogSun, s.mul(.85)), a);
});
const select0 = (dy: any) => dy.abs().max(1e-4).mul(dy.greaterThanEqual(0).select(1, -1));
/** What is left of a colour after the air between it and the eye. */
export const throughAir = (col: any, P: any) => { const f = airAt(P, U.camPos).toVar(); return mix(col, f.rgb, f.a); };
void vec2; void min;
