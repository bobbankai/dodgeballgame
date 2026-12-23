// Edges, smoothed and enlarged. First the stairs are taken out of near-level and near-upright lines (after T. Lottes'
// FXAA); then a sharp enlargement, after AMD FidelityFX Super Resolution 1 (MIT licence): a resample whose kernel turns to
// follow the edge it is on, and sharpening that stops where it would ring.
import { Fn, any, mix, uv, vec2, vec3, vec4, float, ivec2, int, floor, abs, min, max, clamp, saturate, sqrt, select, texture, textureLoad, If, smoothstep, dot } from './tsl';
/** Walks along an edge both ways to find where the stair begins and ends, and slides the look-up to where a true line would lie. */
export const smooth = (tex: any, px: any, steps = [1, 1.5, 2, 2, 4, 8]) => Fn(() => {
  const p = uv().toVar(), at = (q: any) => texture(tex, q).level(0), Y = (q: any) => dot(at(q).rgb, vec3(.299, .587, .114)), off = (x: number, y: number) => p.add(vec2(x, y).mul(px));
  const c = at(p).toVar(), m = dot(c.rgb, vec3(.299, .587, .114)).toVar(), n = Y(off(0, -1)).toVar(), s = Y(off(0, 1)).toVar(), w = Y(off(-1, 0)).toVar(), e = Y(off(1, 0)).toVar();
  const hi = max(max(max(n, s), max(w, e)), m).toVar(), range = hi.sub(min(min(min(n, s), min(w, e)), m)).toVar(), out = c.rgb.toVar();
  If(range.greaterThan(max(hi.mul(.13), .045)), () => {
    const nw = Y(off(-1, -1)).toVar(), ne = Y(off(1, -1)).toVar(), sw = Y(off(-1, 1)).toVar(), se = Y(off(1, 1)).toVar();
    const flat = abs(nw.add(sw).sub(w.mul(2))).add(abs(n.add(s).sub(m.mul(2))).mul(2)).add(abs(ne.add(se).sub(e.mul(2)))), tall = abs(nw.add(ne).sub(n.mul(2))).add(abs(w.add(e).sub(m.mul(2))).mul(2)).add(abs(sw.add(se).sub(s.mul(2)))), H = flat.greaterThanEqual(tall).toVar();
    const a = select(H, n, w).toVar(), b = select(H, s, e).toVar(), ga = abs(a.sub(m)).toVar(), gb = abs(b.sub(m)).toVar(), first = ga.greaterThanEqual(gb).toVar(), step1 = select(H, px.y, px.x).mul(select(first, -1, 1)).toVar(), g = max(ga, gb).mul(.25).toVar(), mid = select(first, a, b).add(m).mul(.5).toVar();
    const o = select(H, vec2(0, step1.mul(.5)), vec2(step1.mul(.5), 0)), along = select(H, vec2(px.x, 0), vec2(0, px.y)).toVar(), P = p.add(o).toVar(), N = p.add(o).toVar(), eP = float(0).toVar(), eN = float(0).toVar(), dP = float(0).toVar(), dN = float(0).toVar();
    for (const k of steps) { // both ends at once; an end that has been found stays where it is
      const goP = abs(eP).lessThan(g).toVar(), goN = abs(eN).lessThan(g).toVar();
      If(goP.or(goN), () => { P.assign(select(goP, P.add(along.mul(k)), P)); N.assign(select(goN, N.sub(along.mul(k)), N)); dP.assign(select(goP, dP.add(k), dP)); dN.assign(select(goN, dN.add(k), dN)); eP.assign(select(goP, Y(P).sub(mid), eP)); eN.assign(select(goN, Y(N).sub(mid), eN)); });
    }
    const near = dP.lessThan(dN), end = select(near, eP, eN), right = end.lessThan(0).notEqual(m.sub(mid).lessThan(0)), slide = select(right, float(.5).sub(min(dP, dN).div(dP.add(dN))), 0);
    const all = n.add(s).add(w).add(e).mul(2).add(nw).add(ne).add(sw).add(se).div(12), lone = smoothstep(0, 1, saturate(abs(all.sub(m)).div(range))), k = max(slide, lone.mul(lone).mul(.42)); // a lone bright or dark pixel is eased too
    out.assign(at(p.add(select(H, vec2(0, step1.mul(k)), vec2(step1.mul(k), 0)))).rgb);
  });
  return vec4(out, 1);
})();
const luma = (s: any) => s.r.mul(.5).add(s.g).add(s.b.mul(.5));
/** `size` is the size of the small picture in pixels. */
export const easu = (tex: any, size: any) => Fn(() => {
  const pp = uv().mul(size).sub(.5).toVar(), fp = floor(pp).toVar(), f = pp.sub(fp).toVar(), hi = ivec2(size).sub(1), at = ivec2(int(fp.x), int(fp.y));
  const tap = (x: number, y: number) => textureLoad(tex, clamp(at.add(ivec2(x, y)), ivec2(0, 0), hi)).rgb.toVar();
  const F = tap(0, 0), g = tap(1, 0), j = tap(0, 1), k = tap(1, 1), low = min(min(F, g), min(j, k)).toVar(), top = max(max(F, g), max(j, k)).toVar(), out = mix(mix(F, g, f.x), mix(j, k, f.x), f.y).toVar();
  // The answer always lies between these four. Where they are the same but for the grain, as in sky, mist and shade, there is no edge to follow.
  If(any(top.sub(low).greaterThan(vec3(2.5 / 255))), () => {
  const b = tap(0, -1), c = tap(1, -1), e = tap(-1, 0), h = tap(2, 0), i = tap(-1, 1), l = tap(2, 1), n = tap(0, 2), o = tap(1, 2);
  const [bL, cL, eL, fL, gL, hL, iL, jL, kL, lL, nL, oL] = [b, c, e, F, g, h, i, j, k, l, n, o].map(s => luma(s).toVar());
  const dir = vec2(0).toVar(), len = float(0).toVar();
  const edge = (w: any, A: any, B: any, C: any, D: any, E: any) => {
    const lx = max(abs(D.sub(C)), abs(C.sub(B))), dx = D.sub(B), sx = saturate(abs(dx).div(max(lx, 1 / 65536))), ly = max(abs(E.sub(C)), abs(C.sub(A))), dy = E.sub(A), sy = saturate(abs(dy).div(max(ly, 1 / 65536)));
    dir.addAssign(vec2(dx, dy).mul(w)); len.addAssign(sx.mul(sx).add(sy.mul(sy)).mul(w));
  };
  const u = f.x.oneMinus(), v = f.y.oneMinus(); edge(u.mul(v), bL, eL, fL, gL, jL); edge(f.x.mul(v), cL, fL, gL, hL, kL); edge(u.mul(f.y), fL, iL, jL, kL, nL); edge(f.x.mul(f.y), gL, jL, kL, lL, oL);
  const d2 = dir.x.mul(dir.x).add(dir.y.mul(dir.y)).toVar(), flat = d2.lessThan(1 / 32768); dir.assign(select(flat, vec2(1, 0), dir.div(sqrt(max(d2, 1 / 32768))))); len.assign(len.mul(.5)); len.mulAssign(len);
  const stretch = float(1).div(max(abs(dir.x), abs(dir.y))), l2 = vec2(stretch.sub(1).mul(len).add(1), len.mul(-.5).add(1)).toVar(), lob = len.mul(.25 - .04 - .5).add(.5).toVar(), clp = float(1).div(lob).toVar();
  const aC = vec3(0).toVar(), aW = float(0).toVar();
  for (const [s, x, y] of [[b, 0, -1], [c, 1, -1], [e, -1, 0], [F, 0, 0], [g, 1, 0], [h, 2, 0], [i, -1, 1], [j, 0, 1], [k, 1, 1], [l, 2, 1], [n, 0, 2], [o, 1, 2]] as [any, number, number][]) {
    const q = vec2(x, y).sub(f), w0 = vec2(q.x.mul(dir.x).add(q.y.mul(dir.y)), q.y.mul(dir.x).sub(q.x.mul(dir.y))).mul(l2), r2 = min(w0.x.mul(w0.x).add(w0.y.mul(w0.y)), clp), wB = r2.mul(.4).sub(1), wA = r2.mul(lob).sub(1), w = wB.mul(wB).mul(25 / 16).sub(9 / 16).mul(wA.mul(wA)).toVar(); aC.addAssign(s.mul(w)); aW.addAssign(w);
  }
  out.assign(clamp(aC.div(aW), low, top)); });
  return vec4(out, 1);
})();
/** Both at once, for screens finer than the eye: a wave-shaped kernel over twelve dots, drawn out along the edge it is on, pushes the brightness of the plain enlargement to where a sharp picture would have
 *  it, and never past its neighbours. One pass instead of three, so the picture goes to memory once instead of three times. (After Snapdragon GSR 1 by Qualcomm, BSD-3-Clause.) `k` 0..1, `gather`: four dots can be asked for in one go. */
export const enlarge = (tex: any, size: any, k: any, gather: boolean) => Fn(() => {
  const p = uv().mul(size).sub(.5).toVar(), b = floor(p).toVar(), f = p.sub(b).toVar(), out = texture(tex, uv()).level(0).rgb.toVar(), hi = ivec2(size).sub(1), at = ivec2(int(b.x), int(b.y));
  const four = (x: number, y: number) => { if (gather) return texture(tex, b.add(vec2(x + 1, y + 1)).div(size)).gather(1).toVar(); const t = (i: number, j: number) => textureLoad(tex, clamp(at.add(ivec2(x + i, y + j)), ivec2(0, 0), hi)).g; return vec4(t(0, 1), t(1, 1), t(1, 0), t(0, 0)).toVar(); }; // down left, down right, up right, up left
  const L = four(-1, 0), R = four(1, 0), c = out.g;
  const lo = min(min(L.y, L.z), min(R.x, R.w)).toVar(), top = max(max(L.y, L.z), max(R.x, R.w)).toVar();
  If(top.sub(lo).greaterThan(2.5 / 255), () => {
    const T = four(0, -1), B = four(0, 1), mean = L.y.add(L.z).add(R.x).add(R.w).mul(.25).toVar(); const V: [any, number, number][] = [[T.w, 0, -1], [T.z, 1, -1], [L.w, -1, 0], [L.z, 0, 0], [R.w, 1, 0], [R.z, 2, 0], [L.x, -1, 1], [L.y, 0, 1], [R.x, 1, 1], [R.y, 2, 1], [B.x, 0, 2], [B.y, 1, 2]];
    const v = V.map(([q]) => q.sub(mean).toVar()), sum = v.reduce((a: any, q: any) => a.add(abs(q)), float(0)), st = float(10.14).div(max(sum, 1e-3)).toVar(), g = vec2(R.x.add(R.w).sub(L.y).sub(L.z), L.y.add(R.x).sub(L.z).sub(R.w)).toVar(); g.mulAssign(float(1).div(sqrt(dot(g, g).add(3e-5)))); st.mulAssign(st); const S = float(0).toVar(), W = float(0).toVar();
    V.forEach(([, x, y], i) => { const d = vec2(x, y).sub(f), s = d.y.mul(g.x).sub(d.x.mul(g.y)), r = dot(d, d).add(s.mul(s).mul(saturate(v[i].mul(v[i]).mul(st)).mul(.7).sub(1))).min(4).toVar(), a = r.sub(4), w = r.sub(1).mul(a).mul(a).mul(a).toVar(); S.addAssign(w.mul(v[i])); W.addAssign(w); });
    const want = clamp(S.div(W).mul(k.add(1)), lo.sub(mean), top.sub(mean)); out.addAssign(want.sub(c.sub(mean)).clamp(-.11, .11)); out.assign(saturate(out));
  });
  return vec4(out, 1);
})();
/** Sharpened colour at this pixel; `k` 0..1. */
export const rcas = (tex: any, size: any, k: any) => Fn(() => {
  const q = floor(uv().mul(size)), at = ivec2(int(q.x), int(q.y)), hi = ivec2(size).sub(1), tap = (x: number, y: number) => textureLoad(tex, clamp(at.add(ivec2(x, y)), ivec2(0, 0), hi)).rgb.toVar();
  const e = tap(0, 0), b = tap(0, -1), d = tap(-1, 0), f = tap(1, 0), h = tap(0, 1); const mn = min(min(b, d), min(f, h)).toVar(), mx = max(max(b, d), max(f, h)).toVar();
  const lo = min(mn, e).div(max(mx.mul(4), 1e-4)), up = float(1).sub(max(mx, e)).div(min(mn.mul(4).sub(4), -1e-4)), lobe3 = max(lo.negate(), up), lobe = max(float(-.1875), min(max(lobe3.x, max(lobe3.y, lobe3.z)), 0)).mul(k).toVar();
  return b.add(d).add(f).add(h).mul(lobe).add(e).div(lobe.mul(4).add(1));
})();
