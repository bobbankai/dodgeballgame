// The one lighting model. Characters, places, grass and water all call it, so they sit in the same light.
import { Fn, vec2, vec3, vec4, float, dot, normalize, mix, smoothstep, clamp, saturate, max, min, pow, Loop, int, length, U_ } from './tslx';
import { U, MAX_LIGHTS } from './env';
export const ambient = (n: any) => mix(U.ambBot, U.ambTop, smoothstep(-.7, .9, n.y)).mul(U.ambPow);
export const lightAtt = (d2: any, rad: any) => { const k = saturate(float(1).sub(d2.div(rad.mul(rad)))); return k.mul(k).div(float(1).add(d2.mul(.35))); };
/** Lamps: `band` > 0 gives a drawn, stepped edge; `wrap` lets light curl round the form. */
export const lampLight = (P: any, N: any, V: any, band: any, wrap: any, gloss: any, specPow: any, skipBaked = false) => Fn(() => {
  const dif = vec3(0).toVar(), spc = vec3(0).toVar();
  Loop({ start: int(0), end: int(U.lightN), type: 'int', condition: '<' }, ({ i }: any) => {
    const lp = (U.lightPos as any).element(i), lc = (U.lightCol as any).element(i); const d = lp.xyz.sub(P).toVar(), d2 = dot(d, d).toVar(), l = d.div(d2.sqrt().max(1e-3)).toVar();
    const a = lightAtt(d2, lp.w).toVar(), nl = dot(N, l).add(wrap).div(float(1).add(wrap)).toVar();
    const k = mix(saturate(nl), smoothstep(.12, .34, nl), band); dif.addAssign(lc.rgb.mul(skipBaked ? a.mul(k).mul(float(1).sub(lc.w)) : a.mul(k)));
    const h = saturate(dot(N, normalize(l.add(V)))); spc.addAssign(lc.rgb.mul(a.mul(gloss).mul(pow(h, specPow)).mul(saturate(nl.mul(4)))));
  });
  dif.addAssign(U.flashCol.mul(U.flash).mul(smoothstep(-.1, .25, dot(N, U.flashDir)).mul(1.6).add(.25)));
  return vec4(dif, max(spc.x, max(spc.y, spc.z))).toVar();
})();
export { MAX_LIGHTS, vec2, min, clamp, length, U_ };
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
