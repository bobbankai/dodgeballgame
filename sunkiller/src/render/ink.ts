// Ink: every drawn line in the picture, and how it stays black while light is poured over everything else.
//
// Two kinds of line. People, cloth and creatures carry theirs with them: their back faces pushed outwards (OutlineMaterial
// in cel.ts), thick or thin as painted into the body. Scenery gets its lines from the finished picture's depth, wherever a
// thing ends in front of something farther away, or a surface turns a corner. Those are found here.
//
// The scene's fourth channel says what each point belongs to (KIND). Smoke and other see-through things pull that number
// towards 1 by as much as they cover, so the lines behind them fade by themselves; light that is only added leaves it
// alone. Out of it post.ts reads which points are ink, and holds glow, mist and shafts of light off them: in a drawing
// the light goes on under the line, never over it.
import * as THREE from 'three/webgpu';
import { G } from './globals';
import { noise } from './noise';
import { Fn, abs, dot, float, floor, length, max, min, mix, normalize, saturate, select, smoothstep, sqrt, step, texture, uv, vec2, vec3, vec4, type N } from './tsl';

/** what a point of the picture belongs to */
export const KIND = {
  sky: 0,
  /** grass, smoke, water, light: nothing is drawn round it */ plain: 1,
  /** people and creatures: they bring their own lines, and the air keeps a little away from them */ figure: 2,
  /** the ground: only its ridges against what lies behind them */ ground: 4.6,
  /** things with edges: drawn lines */ solid: 8,
  /** a line */ ink: 64,
};
/** 0..1: how much of this point is a line that a figure brought along */ export const inkIn = (a: N): N => saturate(a.sub(KIND.solid).div(KIND.ink - KIND.solid));
/** 0..1: is this a person or a creature (or their line)? */ export const figureIn = (a: N): N => max(saturate(float(1).sub(abs(a.sub(KIND.figure)))), smoothstep(KIND.solid + 2, KIND.solid + 12, a));
/** 0..1: may lines be drawn round this? */ const drawable = (a: N): N => saturate(a.sub(3.2).div(4.2)).mul(step(a, KIND.solid + 4));

/** the width of one line unit as seen from a point `z` metres away, in metres. Multiply by 1.5 for a normal line */
export const lineAt = (z: N, p11: N): N => z.mul(2).div(p11).mul(G.line);

/** how wide a line is, in points of the picture, for a picture of this size: the same share of a phone's picture, of a small film's and of a big screen's, only a little finer on the big one */
export const lineUnit = (w: number, h: number, smoothed: boolean) => Math.max(smoothed ? 0.62 : 0.9, Math.pow(Math.min(w, h) / 585, 0.85));

/**
 * How hard the pen presses. A drawn line is never the same all the way: it is a hair where the light falls on the edge and
 * heavy on the side in the shade and underneath, and it swells and runs thin as the hand moves. `n` is which way the
 * surface faces in the world, `at` two numbers that run along the thing, so that the swelling stays where it was drawn.
 */
export const press = (n: N, at: N): N => mix(float(1.55), float(0.46), smoothstep(-0.55, 0.62, dot(n, G.sunDir).mul(0.72).add(n.y.mul(0.28)))).mul(noise(at, float(0)).r.mul(1.1).add(0.45));

export interface InkView { near: N; far: N; /** the picture's axes at one metre, as long as half the picture */ right: N; up: N; fwd: N; pos: N }

/**
 * The lines of the scenery: how much a thing ends here (r), how much a surface turns a corner here (g), how black a line
 * may be here (b) and how much of that a corner gets (a). Shape and strength stay apart, so that a faint line is still a
 * whole one: the shape is smoothed over its neighbours and drawn firm first (`inkAt`). How hard the pen presses goes into
 * the shape, so it makes the line thick or thin, never grey: heavy on the side in the shade and close to the camera, a hair
 * where light falls on the edge. People get a second stroke here, outside their own line, where they stand clear of what is
 * behind them: the outer contour of a figure is always the heaviest line of a drawing.
 * Works on 1/distance, which runs dead straight across any flat surface however steeply it is seen, so only real corners
 * and real gaps leave a mark: no lines crawl over a floor that runs to the horizon.
 */
export const sceneryInk = (tS: THREE.Texture, tD: THREE.Texture, c: InkView, /** half a line, in whole points */ reach: N, /** strength on small pictures, where a line would be thinner than a point */ thin: N, /** how much of a place the air has swallowed, 0..1 */ air: (P: N) => N): N => Fn(() => {
  const full = vec2(texture(tS).size(0)), at0 = floor(uv().mul(full)).add(0.5), q = at0.div(full), lo = vec2(0.5).div(full), hi = vec2(1).sub(lo);
  const Q = (x: number, y: number) => at0.add(vec2(x, y).mul(reach)).div(full).clamp(lo, hi), near = float(1).div(c.near), slope = float(1).div(c.near).sub(float(1).div(c.far));
  const W = (x: number, y: number): N => near.sub(slope.mul(texture(tD, Q(x, y)).r)); // 1 / distance: a straight line in what the depth picture holds
  const m = W(0, 0).toVar(), r = W(1, 0).toVar(), l = W(-1, 0).toVar(), u = W(0, -1).toVar(), d = W(0, 1).toVar();
  const th = length(c.up), t = th.mul(2).div(full.y).mul(reach), n0 = q.mul(2).sub(1), X = n0.x.mul(length(c.right)), Y = n0.y.negate().mul(th);
  // the flat surface on either side of this point, across and upright, and how far they are bent against each other
  const xr = r.sub(m).div(t).toVar(), xl = m.sub(l).div(t).toVar(), yu = u.sub(m).div(t).toVar(), yd = m.sub(d).div(t).toVar();
  const calm = (a: N, b: N) => select(abs(a).lessThan(abs(b)), a, b), sx = calm(xr, xl), sy = calm(yu, yd), face = (a: N, b: N) => normalize(vec3(a, b, m.sub(X.mul(a)).sub(Y.mul(b))));
  const bend = max(length(face(xr, sy).sub(face(xl, sy))), length(face(sx, yu).sub(face(sx, yd)))).toVar();
  // a gap: this point and its neighbour do not lie on one surface. Measured against the nearer of them, and against how fast the surface itself runs away
  const top = max(m, max(max(r, l), max(u, d))).toVar(), gx = abs(r.add(l).sub(m.mul(2))).div(max(m, max(r, l))), gy = abs(u.add(d).sub(m.mul(2))).div(max(m, max(u, d)));
  const own = min(abs(r.sub(m)), abs(m.sub(l))).max(min(abs(u.sub(m)), abs(m.sub(d)))).div(m), thr = own.mul(0.8).add(0.012), gap = smoothstep(thr, thr.mul(3), max(gx, gy)).toVar();
  // whose edge is it? the nearer one's
  const k0 = texture(tS, q).a.toVar(), kr = texture(tS, Q(1, 0)).a.toVar(), kl = texture(tS, Q(-1, 0)).a.toVar(), ku = texture(tS, Q(0, -1)).a.toVar(), kd = texture(tS, Q(0, 1)).a.toVar();
  const who = k0.toVar(), best = m.mul(1.004).toVar(); for (const [w, k] of [[r, kr], [l, kl], [u, ku], [d, kd]] as [N, N][]) { const nearer = w.greaterThan(best); who.assign(select(nearer, k, who)); best.assign(select(nearer, w, best)); }
  const inked = max(k0, max(max(kr, kl), max(ku, kd))), free = smoothstep(KIND.solid + 9, KIND.solid + 3, inked); // a figure's own line runs here already
  // how large a metre is here, in heights of the picture: small things lose their inner lines first, their outline last
  const big = top.div(th.mul(2)).toVar(), inner = smoothstep(0.016, 0.062, big).mul(drawable(k0).greaterThan(0.6).toFloat()), outer = mix(float(0.30), float(1), smoothstep(0.004, 0.030, big));
  // a thing no wider than the line itself keeps its colour, and a twig or a railing far off is hardly outlined: it is a line already
  const lone = min(m.sub(r), m.sub(l)).max(min(m.sub(u), m.sub(d))).div(m), slit = min(r.sub(m), l.sub(m)).max(min(u.sub(m), d.sub(m))).div(top), slim = smoothstep(0.02, 0.06, lone).oneMinus().mul(smoothstep(0.004, 0.02, slit).oneMinus());
  const r3 = W(3, 0).toVar(), l3 = W(-3, 0).toVar(), u3 = W(0, -3).toVar(), d3 = W(0, 3).toVar();
  const past = (n1: N, n3: N) => step(m.mul(1.02), n1).mul(step(n3, mix(m, n1, 0.5))), twig = max(max(past(r, r3), past(l, l3)), max(past(u, u3), past(d, d3)));
  // the far side of a gap takes the full line, the near side half of it
  const side = select(m.lessThan(top.mul(0.995)), float(1), smoothstep(0.012, 0.05, big).mul(0.6));
  const P = c.pos.add(c.fwd.add(c.right.mul(n0.x)).add(c.up.mul(n0.y.negate())).div(max(m, 1e-4))), hn = noise(vec2(P.x.add(P.z.mul(0.7)).mul(0.33), P.y.add(P.z.mul(0.4)).mul(0.33))), hand = hn.r.mul(0.75).add(hn.b.mul(0.55)).add(0.35).toVar(); // the pen presses harder here than there
  // which way the edge faces on the picture: away from the nearer thing. Into the light it is a hair, away from it heavy
  const away = (g: N) => g.div(max(length(g), 1e-6)).negate(), lit = dot(away(vec2(r.sub(l), u.sub(d))), G.pen), pr = mix(float(1), float(0.30), smoothstep(-0.45, 0.60, lit)).mul(hand).toVar();
  // near things on their shaded side are worth a line three points wide
  const st = (w3: N, s: N) => { const e = m.add(s.mul(t).mul(3)); return smoothstep(thr, thr.mul(3), w3.sub(max(e, m)).div(max(w3, m))); }, wide = max(max(st(r3, sx), st(l3, sx.negate())), max(st(u3, sy), st(d3, sy.negate()))).mul(smoothstep(0.10, 0.34, big)).mul(smoothstep(0.62, 1.05, pr)).mul(drawable(k0).greaterThan(0.6).toFloat());
  // the outer contour of a figure
  const pen = (k: N, w: N) => smoothstep(KIND.solid + 8, KIND.solid + 34, k).mul(smoothstep(m.mul(1.05), m.mul(1.17), w)), fr = pen(kr, r), fl = pen(kl, l), fu = pen(ku, u), fd = pen(kd, d), clearOf = max(max(fr, fl), max(fu, fd)), shaded = smoothstep(0.30, -0.42, dot(away(vec2(fr.sub(fl), fu.sub(fd))), G.pen));
  const outerLine = clearOf.mul(smoothstep(KIND.solid + 14, KIND.solid + 4, k0)).mul(shaded).mul(hand.mul(0.9).add(0.15)).mul(smoothstep(0.10, 0.26, big)).toVar();
  const all = slim.mul(max(drawable(who), wide)).mul(free).mul(thin).mul(air(P).mul(0.75).oneMinus());
  const inside = step(reach, at0.x).mul(step(reach, at0.y)).mul(step(at0.x, full.x.sub(reach))).mul(step(at0.y, full.y.sub(reach)));
  const k = all.mul(outer).mul(max(G.sil, G.silW).oneMinus()).mul(min(G.outline, 1)); const shape = max(gap.mul(side).mul(twig.mul(0.8).oneMinus()).mul(pr), wide.mul(0.8)).mul(inside), k2 = outerLine.mul(inside).mul(thin).mul(air(P).mul(0.6).oneMinus()).mul(max(G.sil, G.silW).oneMinus()).mul(min(G.outline, 1)); return vec4(saturate(max(shape, outerLine.mul(inside))), saturate(bend.mul(0.5).mul(gap.oneMinus()).mul(inside).mul(hand.mul(0.5).add(0.6))), saturate(max(k, k2).mul(0.8)), saturate(inner)); void sqrt;
})();

/** the line at a point, smoothed over its neighbours and then drawn firm */
export const inkAt = (t: THREE.Texture, q: N): N => { const p = vec2(0.62).div(vec2(texture(t).size(0))), T = (x: number, y: number): N => texture(t, q.add(vec2(x, y).mul(p))); return firm(T(-1, -1).add(T(1, -1)).add(T(-1, 1)).add(T(1, 1)).mul(0.25)); };
/** outlines are drawn firm; the lines where a surface turns stay as faint as the corner is blunt */
export const firm = (x: N, k = 1): N => max(smoothstep(0.10, 0.34, x.x.mul(k)), saturate(x.y.mul(k).sub(0.10).mul(4.2)).mul(0.85).mul(x.w)).mul(saturate(x.z.mul(1.25)));

/** what a line leaves of the colour under it: a dark, slightly cool shade of the same colour. Fire and glare burn it away */
export const drawn = (c: N, ink: N): N => c.mul(mix(vec3(1), vec3(0.17, 0.165, 0.21), ink.mul(smoothstep(4.5, 1.6, max(c.r, max(c.g, c.b))))));
