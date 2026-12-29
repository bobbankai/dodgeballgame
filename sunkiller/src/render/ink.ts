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
import { Fn, If, abs, dot, float, floor, length, max, min, mix, normalize, pow, saturate, select, smoothstep, sqrt, step, texture, uv, vec2, vec3, vec4, type N } from './tsl';

/** what a point of the picture belongs to */
export const KIND = {
  sky: 0,
  /** grass, smoke, water, light: nothing is drawn round it */ plain: 1,
  /** people and creatures: they bring their own lines, and the air keeps a little away from them */ figure: 2,
  /** the ground: only its ridges against what lies behind them */ ground: 4.6,
  /** ground where water stands: what is round it lies in it upside down (post.ts) */ pool: 5.9,
  /** things with edges: drawn lines */ solid: 8,
  /** a line */ ink: 64,
};
/** 0..1: how much of this point is a line that a figure brought along */ export const inkIn = (a: N): N => saturate(a.sub(KIND.solid).div(KIND.ink - KIND.solid));
/** 0..1: is this a person or a creature (or their line)? */ export const figureIn = (a: N): N => max(saturate(float(1).sub(abs(a.sub(KIND.figure)))), smoothstep(KIND.solid + 2, KIND.solid + 12, a));
/** 0..1: does water stand here? */ export const poolIn = (a: N): N => saturate(float(1.5).sub(abs(a.sub(KIND.pool)).mul(1.9)));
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
 * The lines of the scenery. People are drawn with a lively pen; what they walk among is built, so its lines are calm: thin,
 * straight, and only where they tell something about the form. Three things are found, each at its own scale:
 *
 *  contour  a thing ends in front of something well behind it. One steady line outside the edge, a hair where the edge faces
 *           the light, firmer in the shade. How far apart the two are decides how strong it is, over a wide range, so a line
 *           fades out instead of breaking up.
 *  crevice  two broad faces meet in an inner corner: a soft dark line.
 *  edge     two broad faces meet in an outer corner. That is never drawn dark: a worn edge catches the light.
 *
 * Corners are measured, not guessed: the flat faces on both sides are laid through points one and six steps away, and the
 * line runs exactly where they cut each other. A face narrower than six points is no face, so window bars, roof tiles and
 * far steps stay clean by themselves instead of clogging. Everything works on 1/distance, which runs dead straight across any
 * flat surface however steeply it is seen: no lines crawl over a floor that runs to the horizon.
 *
 * Contours are as smooth as the picture itself. A point on the edge is part thing, part background; how much of each is read
 * back from its colour, lying somewhere between the pure colours on either side. The line then takes the place of the
 * background in just that share, so a slanting line is one even stroke and not a row of dots.
 *
 * Figures get a second stroke here, outside their own line, on the side in the shade where they stand clear of what is behind.
 *
 * What comes out is a factor for the colour under it (rgb, as sqrt(factor / 2)), and in the fourth channel how much of a line it
 * is, for the air to keep off.
 */
export const sceneryInk = (tS: THREE.Texture, tD: THREE.Texture, c: InkView, /** half a line, in whole points */ reach: N, /** strength on small pictures, where a line would be thinner than a point */ thin: N, /** how much of a place the air has swallowed, 0..1 */ air: (P: N) => N): N => Fn(() => {
  const full = vec2(texture(tS).size(0)), at0 = floor(uv().mul(full)).add(0.5), q = at0.div(full), lo = vec2(0.5).div(full), hi = vec2(1).sub(lo), on = (o: N): N => at0.add(o).div(full).clamp(lo, hi), see = (o: N): N => texture(tS, on(o), float(0));
  const Q = (x: number, y: number) => on(vec2(x, y).mul(reach)), near = float(1).div(c.near), slope = float(1).div(c.near).sub(float(1).div(c.far));
  const W = (x: number, y: number): N => near.sub(slope.mul(texture(tD, Q(x, y)).r)); // 1 / distance: a straight line in what the depth picture holds
  const m = W(0, 0).toVar(), r = W(1, 0).toVar(), l = W(-1, 0).toVar(), u = W(0, -1).toVar(), d = W(0, 1).toVar(), r3 = W(3, 0).toVar(), l3 = W(-3, 0).toVar(), u3 = W(0, -3).toVar(), d3 = W(0, 3).toVar();
  const th = length(c.up), t = th.mul(2).div(full.y).mul(reach), n0 = q.mul(2).sub(1), X = n0.x.mul(length(c.right)), Y = n0.y.negate().mul(th), top = max(m, max(max(r, l), max(u, d))).toVar(), big = top.div(th.mul(2)).toVar(); // how large a metre is here, in heights of the picture
  const C0 = see(vec2(0)).toVar(), k0 = C0.a, cr = texture(tS, Q(1, 0)).toVar(), cl = texture(tS, Q(-1, 0)).toVar(), cu = texture(tS, Q(0, -1)).toVar(), cd = texture(tS, Q(0, 1)).toVar(), kr = cr.a, kl = cl.a, ku = cu.a, kd = cd.a;
  const free = smoothstep(KIND.solid + 9, KIND.solid + 3, max(k0, max(max(kr, kl), max(ku, kd)))).toVar(); // a figure's own line runs here already
  const P = c.pos.add(c.fwd.add(c.right.mul(n0.x)).add(c.up.mul(n0.y.negate())).div(max(m, 1e-4))), sil = max(G.sil, G.silW).oneMinus().mul(min(G.outline, 1)).toVar(), haze = air(P).toVar();
  const away = (g: N) => g.div(max(length(g), 1e-6)).negate(), inside = step(reach, at0.x).mul(step(reach, at0.y)).mul(step(at0.x, full.x.sub(reach))).mul(step(at0.y, full.y.sub(reach)));
  const to = vec3(1).toVar(), hold = float(0).toVar(), cool = (x: N): N => smoothstep(4.5, 1.6, max(x.r, max(x.g, x.b))), INK = vec3(0.36, 0.33, 0.40); // fire and glare burn a line away
  // ── contours ──
  const gx = abs(r.add(l).sub(m.mul(2))).div(max(m, max(r, l))), gy = abs(u.add(d).sub(m.mul(2))).div(max(m, max(u, d))), own = min(abs(r.sub(m)), abs(m.sub(l))).max(min(abs(u.sub(m)), abs(m.sub(d)))).div(m), thr = own.mul(0.8).add(0.012), gap = max(gx, gy).toVar();
  If(gap.greaterThan(thr).and(free.greaterThan(0.01)), () => {
    // a thing no wider than the line itself keeps its colour, and a twig or a railing far off is hardly outlined: it is a line already
    const lone = min(m.sub(r), m.sub(l)).max(min(m.sub(u), m.sub(d))).div(m), slit = min(r.sub(m), l.sub(m)).max(min(u.sub(m), d.sub(m))).div(top), slim = smoothstep(0.02, 0.06, lone).oneMinus().mul(smoothstep(0.004, 0.02, slit).oneMinus());
    const past = (n1: N, n3: N) => step(m.mul(1.02), n1).mul(step(n3, mix(m, n1, 0.5))), twig = max(max(past(r, r3), past(l, l3)), max(past(u, u3), past(d, d3)));
    // the way into the nearer thing, and what is seen there, here, and on the other side
    const back = m.lessThan(top.mul(0.995)), inw = vec2(0).toVar(), best = select(back, float(-1e9), float(1e9)).toVar(); for (const [w, x, y] of [[r, 1, 0], [l, -1, 0], [u, 0, -1], [d, 0, 1]] as [N, number, number][]) { const better = select(back, w.greaterThan(best), w.lessThan(best)); inw.assign(select(better, select(back, vec2(x, y), vec2(-x, -y)), inw)); best.assign(select(better, w, best)); }
    const Cn = see(inw.mul(reach)).toVar(), In = see(inw.mul(reach.add(1))).toVar(), Out = see(inw.mul(reach.negate())).toVar(), V = (x: N): N => vec4(x.rgb.min(6), x.a.mul(0.6)), axis = V(In).sub(V(Out)).toVar(), L2 = dot(axis, axis), sure = smoothstep(0.0008, 0.004, L2.div(dot(V(In), V(In)).add(dot(V(Out), V(Out))).add(0.02)));
    const share = (x: N, flat: N): N => mix(flat, saturate(dot(V(x).sub(V(Out)), axis).div(max(L2, 1e-6))), sure), cov = share(C0, select(back, float(0), float(1))), next = select(back, share(Cn, float(1)), float(1)); // how much of this point, and of the one before it, the nearer thing covers
    // which way the edge faces on the picture, taken over a few points so that a slanting edge is one edge and not a staircase
    const lit = dot(away(vec2(r3.sub(l3).add(r.sub(l)), u3.sub(d3).add(u.sub(d)))), G.pen), shade = smoothstep(0.55, -0.30, lit).toVar();
    const k = smoothstep(thr, thr.mul(2.2), gap).mul(twig.mul(0.8).oneMinus()).mul(slim).mul(drawable(In.a)).mul(free).mul(haze.mul(0.85).oneMinus()).mul(mix(float(0.42), float(1), smoothstep(0.004, 0.034, big))).mul(smoothstep(0.018, 0.085, gap)).mul(sil).mul(thin).mul(inside).mul(cool(Out.rgb)).toVar();
    const line = In.rgb.min(4).mul(INK).toVar(), w = float(1).sub(pow(max(min(cov.oneMinus(), next), 0).oneMinus(), 1.6)).mul(mix(float(0.46), float(1), shade)).mul(k), /* the eye takes half of it for much less than half */ body = cov.mul(back.oneMinus()).mul(smoothstep(0.12, 0.26, big)).mul(smoothstep(0.75, 1, shade)).mul(0.5).mul(k); // near ones have a little of their line inside the edge
    // a worn edge thinner than a point sparkles in dots: under a line it gets the plain colour of the thing
    const col = mix(C0.rgb, mix(Out.rgb, In.rgb, cov), k).add(line.sub(Out.rgb).mul(w)).add(line.sub(In.rgb).mul(body)); to.assign(max(col, min(line, C0.rgb)).div(max(C0.rgb, 1e-4)).clamp(0, 2)); hold.assign(max(w, body));
  });
  // ── single points much lighter or darker than all their neighbours: edges too fine for the picture. They are laid level ──
  const same = step(KIND.solid - 1.2, min(k0, min(min(kr, kl), min(ku, kd)))).mul(step(max(k0, max(max(kr, kl), max(ku, kd))), KIND.solid + 0.5)), hi4 = max(max(cr, cl), max(cu, cd)).rgb, lo4 = min(min(cr, cl), min(cu, cd)).rgb; to.assign(mix(to, C0.rgb.clamp(lo4.mul(0.92), hi4.mul(1.06).add(0.004)).div(max(C0.rgb, 1e-4)), same.mul(step(hold, 0.02))));
  // ── corners ──
  const room = smoothstep(0.012, 0.05, big).mul(drawable(k0).greaterThan(0.6).toFloat()).mul(free).mul(haze.mul(0.9).oneMinus()).mul(sil).mul(thin).mul(inside).toVar();
  If(room.greaterThan(0.01).and(hold.lessThan(0.5)), () => {
    const r6 = W(6, 0), l6 = W(-6, 0), u6 = W(0, -6), d6 = W(0, 6), calm = (a: N, b: N) => select(abs(a).lessThan(abs(b)), a, b), face = (a: N, b: N) => normalize(vec3(a, b, m.sub(X.mul(a)).sub(Y.mul(b))));
    /** -1..1 .. where the two faces cut, how far they are bent (0..2), and whether both are flat and whole. b: how the surface runs the other way */
    const corner = (a1: N, a3: N, a6: N, b1: N, b3: N, b6: N, other: N, up: boolean) => {
      const sa = a1.sub(a6).div(5).toVar(), sb = b6.sub(b1).div(5).toVar(), D = sa.sub(sb).toVar(), at = b1.sub(a1).sub(sa).sub(sb).div(select(abs(D).lessThan(1e-7), float(1e-7), D)), flat = max(abs(a3.sub(a1.sub(sa.mul(2)))), abs(b3.sub(b1.add(sb.mul(2))))).div(top), sure = smoothstep(0.0042, 0.0016, flat);
      const nA = up ? face(other.div(t), sa.negate().div(t)) : face(sa.div(t), other.div(t)), nB = up ? face(other.div(t), sb.negate().div(t)) : face(sb.div(t), other.div(t)), bend = length(nA.sub(nB)), line = smoothstep(1.15, 0.35, abs(at)).mul(sure).mul(smoothstep(0.46, 0.95, bend)); return { line, out: step(0, D), n: normalize(nA.add(nB)) };
    };
    const cx = corner(l, l3, l6, r, r3, r6, calm(u.sub(m), m.sub(d)), false), cy = corner(u, u3, u6, d, d3, d6, calm(r.sub(m), m.sub(l)), true), R = normalize(c.right), U = normalize(c.up), sunny = (n: N) => dot(R.mul(n.x).add(U.mul(n.y)).sub(c.fwd.mul(n.z)), G.sunDir).mul(0.5).add(0.5);
    const crevice = max(cx.line.mul(cx.out.oneMinus()), cy.line.mul(cy.out.oneMinus())).mul(room).mul(0.58), edge = max(cx.line.mul(cx.out).mul(sunny(cx.n)), cy.line.mul(cy.out).mul(sunny(cy.n))).mul(room).mul(cool(C0.rgb));
    to.mulAssign(edge.mul(0.5).add(1)); to.mulAssign(mix(vec3(1), INK, crevice)); hold.assign(max(hold, crevice.mul(0.6)));
  });
  // ── the outer contour of a figure ──
  const pen = (kk: N, w: N) => smoothstep(KIND.solid + 8, KIND.solid + 34, kk).mul(smoothstep(m.mul(1.05), m.mul(1.17), w)), fr = pen(kr, r), fl = pen(kl, l), fu = pen(ku, u), fd = pen(kd, d), hn = noise(vec2(P.x.add(P.z.mul(0.7)).mul(0.33), P.y.add(P.z.mul(0.4)).mul(0.33))), hand = hn.r.mul(0.75).add(hn.b.mul(0.55)).add(0.35), shaded = smoothstep(0.30, -0.42, dot(away(vec2(fr.sub(fl), fu.sub(fd))), G.pen));
  const outer = smoothstep(0.10, 0.34, max(max(fr, fl), max(fu, fd)).mul(smoothstep(KIND.solid + 14, KIND.solid + 4, k0)).mul(shaded).mul(hand.mul(0.9).add(0.15)).mul(smoothstep(0.10, 0.26, big))).mul(sil).mul(thin).mul(haze.mul(0.6).oneMinus()).mul(cool(C0.rgb)).mul(inside);
  to.assign(to.mul(mix(vec3(1), INK.mul(0.55), outer))); hold.assign(max(hold, outer));
  return vec4(sqrt(to.mul(0.5)), saturate(hold));
})();

/** what is drawn at a point: rgb = a factor for the colour under it, a = how much of it is a line */
export const inkAt = (t: THREE.Texture, q: N): N => { const s = texture(t, q); return vec4(s.rgb.mul(s.rgb).mul(2), s.a); };
