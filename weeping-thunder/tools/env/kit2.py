"""Bigger pieces: the stage on the water, the station, the last train, the citadel, and home."""
from kit import *
IRON, GREEN, CREAM, BRASS = 0x2c3038, 0x24453a, 0xd8c79a, 0xc09a48


def bench(g, w=1.7, tint=0x7a5236): g.box(w, .06, .38, (0, .42, 0), 'planks', tint, .012); [g.box(.07, .42, .32, (x, 0, 0), 'beam', DARK, .012) for x in (-w * .4, w * .4)]
def maple_shape(c, s, a):
    """One maple leaf, drawn in seven pointed fingers."""
    from shapely.geometry import Polygon
    F = [(0, 1.0), (.62, .92), (1.22, .74), (1.98, .42)]; fs = [(t, l) for t, l in F] + [(-t, l) for t, l in F[1:]]; fs.sort(); pts = []
    for i, (t, l) in enumerate(fs):
        pts += [(t - .16, l * .55), (t - .10, l * .62), (t, l), (t + .10, l * .62), (t + .16, l * .55)]
        if i < len(fs) - 1: pts.append(((t + fs[i + 1][0]) / 2, .26))
    pts += [(2.7, .16), (3.09, .05), (3.14, .52), (3.19, .05), (-2.7, .16)]; P = np.array([(np.sin(t + a) * l, np.cos(t + a) * l) for t, l in pts]) * s + c; return Polygon(P).buffer(0)
def floor_paint(g, R, y, bw, n):
    """A ring and nine maple leaves painted on the boards, one for each day she danced: worn thin where feet have been."""
    from shapely.geometry import Point, box as rect
    from shapely.ops import unary_union
    from trimesh.creation import triangulate_polygon
    ring = lambda a, b: Point(0, 0).buffer(b, 96).difference(Point(0, 0).buffer(a, 96)); S = [(ring(9.0, 9.42), 0xa82a20), (ring(8.74, 8.86), 0xd8a848), (ring(3.10, 3.22), 0xd8a848), (ring(2.62, 2.98), 0xa82a20)]
    S.append((unary_union([maple_shape(np.array([np.sin(a), np.cos(a)]) * 6.0, 1.75, a + (.25 if i % 2 else -.2)) for i, a in enumerate(np.arange(9) * TAU / 9)]), 0xb8402a)); S.append((unary_union([maple_shape(np.array([np.sin(a), np.cos(a)]) * .78, 1.45, a) for a in np.arange(3) * TAU / 3 + .3]), 0xc8902e))
    for i in range(n):
        x0 = -R + i * bw + .016; strip = rect(x0, -R, x0 + bw - .032, R)
        for sh, col in S:
            q = sh.intersection(strip)
            for p in getattr(q, 'geoms', [q]):
                if p.is_empty or p.geom_type != 'Polygon' or p.area < .0015: continue
                p = p.segmentize(.5); V, F = triangulate_polygon(p, engine='earcut'); k = NZ(np.array([[p.centroid.x, 0, p.centroid.y]]), .5, 2)[0]; P3 = np.stack([V[:, 0], np.full(len(V), y + .0045), V[:, 1]], 1); a, b, c = P3[F[:, 0]], P3[F[:, 1]], P3[F[:, 2]]; up = np.cross(b - a, c - a)[:, 1] > 0; F = np.where(up[:, None], F, F[:, ::-1]); w = np.clip(.30 + .35 * k, .06, .6)
                g.add(P3, np.tile([0, 1., 0], (len(V), 1)), V[:, [0, 1]] / SC['planks'], F, rgb(col) * (1 - w) + rgb(0x9a6a44) * w, 'planks', 0., 0., .05)
def stage(g, R=12.6, y=1.0, tint=0x9a6a44):
    """An eight-sided dancing floor standing in the water, boards running to the back."""
    n = int(2 * R / .42); co = np.cos(TAU / 16)
    for i in range(n):
        x = -R + (i + .5) * 2 * R / n; ax = abs(x) / R; L = R if ax < np.tan(TAU / 16) else R * (1 + np.tan(TAU / 16)) - abs(x)
        if L > .3: # boards butt together, never level with their neighbours
            z = -L; ends = [-L]
            while z < L - 3.2: z += g.r.uniform(2.6, 5.2) if len(ends) > 1 else g.r.uniform(1.2, 4.6); ends.append(z)
            ends = [e for e in ends if e < L - .9] + [L]; bw = 2 * R / n - .012
            for z0, z1 in zip(ends[:-1], ends[1:]):
                g.box(bw, .12, z1 - z0 - .010, (x, y - .12 + g.r.uniform(-.003, .003), (z0 + z1) / 2), 'planks', rgb(tint) * g.r.uniform(.78, 1.18) * (1 + g.r.uniform(-.05, .05, 3)), .010, seg=1.6)
                for zz in (z0 + .10, z1 - .10):
                    for sx in (-1, 1): g.lathe([(0, .008), (.016, .006), (.020, 0)], (x + sx * bw * .32, y + .001, zz), 6, 'metal', 0x2c2624)
    floor_paint(g, R, y, 2 * R / n, n)
    P = [np.array([np.sin(a), 0, np.cos(a)]) * R / co * .995 for a in np.linspace(0, TAU, 9) + TAU / 16]
    for a, b in zip(P[:-1], P[1:]):
        g.beam(a + [0, y - .34, 0], b + [0, y - .34, 0], .26, .3, 'planks', RED); front = abs((a + b)[0]) < 1 and (a + b)[2] > 0; back = abs((a + b)[0]) < 1 and (a + b)[2] < 0
        g.box(.24, 5.4, .24, a + [0, y - 5., 0], 'planks', RED, .02); g.lathe([(0, .24), (.03, .2), (.10, .1), (.07, .03), (.11, 0)], a + [0, y + .4, 0], 10, 'metal', BRASS)
        if front: continue
        d = b - a; Lr = np.linalg.norm(d); yaw = np.arctan2(-d[2], d[0])
        with g.at(*(a * .5 + b * .5 + np.array([0, y, 0])), yaw): railing(g, Lr - .3, .7)
    for a in np.linspace(0, TAU, 25)[:-1]: g.box(.2, 4.6, .2, (np.sin(a) * R * .7, y - 4.8, np.cos(a) * R * .7), 'beam', DARK, .01)


def rail_track(g, L, z0=0., step=.62, bed=True):
    for i in range(int(L / step)): g.box(2.3, .14, .22, (0, -.08, z0 - i * step), 'beam', rgb(0x4a3c34) * g.r.uniform(.8, 1.1), .012, seg=9)
    for s in (-1, 1): g.box(.07, .13, L, (s * .62, .06, z0 - L / 2), 'metal', 0x7a7f8a, .008, seg=6)
def bogie(g, z):
    for zz in (-.75, .75):
        for s in (-1, 1): g.lathe([(0, .06), (.12, .07), (.14, .04), (.36, .035), (.40, .05), (.42, -.04), (0, -.04)], (s * .66, .46, z + zz), 16, 'metal', IRON, rot=rz(-s * np.pi / 2))
    for s in (-1, 1): g.box(.10, .22, 2.2, (s * .84, .42, z), 'metal', 0x3a3d44, .02)
def coupling(g, z0, z1): g.box(.9, .10, abs(z1 - z0) + .3, (0, 1.10, (z0 + z1) / 2), 'planks', 0x5a4434, .012); g.box(.16, .16, abs(z1 - z0) + .4, (0, .78, (z0 + z1) / 2), 'metal', IRON, .02); [g.tube([[s * .5, 1.9, z0], [s * .5, 1.7, (z0 + z1) / 2], [s * .5, 1.9, z1]], .02, 5, 'metal', IRON, 2) for s in (-1, 1)]
def car_flat(g, L=16., w=5., rail=True, lamps=True):
    """An open deck. Origin at its middle, floor at y=1.2."""
    n = int(L / .34); [g.box(w - .04, .11, L / n - .014, (0, 1.09, -L / 2 + (i + .5) * L / n), 'planks', rgb(0x7d5a40) * g.r.uniform(.82, 1.15), .012, seg=2.4) for i in range(n)]
    for s in (-1, 1): g.box(.20, .34, L, (s * (w / 2 - .08), .82, 0), 'metal', GREEN, .03, seg=2); g.box(.05, .05, L, (s * (w / 2 + .03), 1.04, 0), 'metal', BRASS, .01, seg=4)
    for z in (-L / 2, L / 2): g.box(w, .34, .20, (0, .82, z), 'metal', GREEN, .03)
    for z in (-L * .33, L * .33): bogie(g, z)
    if rail:
        for s in (-1, 1):
            for z in np.linspace(-L / 2 + .1, L / 2 - .1, int(L / 2) + 1): g.box(.07, .62, .07, (s * (w / 2 - .06), 1.2, z), 'metal', IRON, .01)
            for yy in (.34, .6): g.box(.045, .05, L, (s * (w / 2 - .06), 1.2 + yy, 0), 'metal', IRON if yy < .5 else BRASS, .008, seg=4)
    if lamps:
        for s in (-1, 1):
            for z in (-L * .42, 0, L * .42):
                with g.at(s * (w / 2 - .02), 1.2, z, -s * np.pi / 2 + np.pi): g.box(.09, 2.5, .09, (0, 0, 0), 'metal', IRON, .012); g.beam([0, 2.4, 0], [0, 2.5, -.5], .05, layer='metal', tint=IRON); c = g.at(0, 2.5, -.5); c.__enter__(); chochin(g, 0, .17, .4, 0xffc070, 0xffb060, pw=4.5, rad=8.5, light=z == 0 or s > 0); c.__exit__()
def rider(g, kind, k=1.):
    """Somebody at a lit window: only a shadow with a soft edge. Stands on the sill (y=0) and looks along +z."""
    def shape(p):
        p = np.array(p, float) * k; c = p.mean(0); q = p - c; l = np.linalg.norm(q, axis=1, keepdims=True); n = len(p)
        for grow, z, tint, gl in ((.013, 0., 0xb0662a, .40), (0., .004, 0x2a150c, 0.)): e = c + q * (1 + grow / np.maximum(l, 1e-6)); g.mesh(np.concatenate([[[c[0], c[1], z]], np.column_stack([e, np.full(n, z)])]), [[0, i + 1, (i + 1) % n + 1] for i in range(n)], None, 'plaster', tint, glow=gl, nor=np.tile([0, 0, 1.], (n + 1, 1)), vary=0.)
    def disc(x, y, a, b, t=0., n=14): th = np.linspace(0, TAU, n + 1)[:-1]; X, Y = np.cos(th) * a, np.sin(th) * b; shape(np.column_stack([x + X * np.cos(t) - Y * np.sin(t), y + X * np.sin(t) + Y * np.cos(t)]))
    body = lambda w, h: shape([(-w, 0), (w, 0), (w * .98, h - .10), (w * .72, h - .025), (.05, h), (-.05, h), (-w * .72, h - .025), (-w * .98, h - .10)]); neck = lambda h: shape([(-.032, h - .04), (.032, h - .04), (.032, h + .08), (-.032, h + .08)])
    if kind == 'child': body(.135, .17); neck(.17); disc(0, .275, .076, .088); disc(0, .292, .088, .084); return
    if kind == 'girl': body(.130, .15); neck(.15); disc(0, .255, .078, .088); disc(0, .272, .090, .082); [disc(s * .118, .245, .024, .062, s * .3) for s in (-1, 1)]; return
    if kind == 'old': body(.20, .29); disc(.030, .395, .084, .098, -.2); disc(.034, .425, .094, .080, -.2); return
    h = dict(woman=.32, long=.32, scarf=.31).get(kind, .35); body(.21 if h > .33 else .185, h); neck(h); disc(0, h + .145, .081, .102)
    if kind == 'cap': shape([(-.104, h + .185), (.104, h + .185), (.092, h + .255), (0, h + .280), (-.092, h + .255)])
    if kind == 'man': disc(0, h + .172, .090, .084)
    if kind == 'woman': disc(0, h + .165, .096, .098); disc(0, h + .282, .046, .042)
    if kind == 'long': shape([(-.108, h - .08), (.108, h - .08), (.114, h + .17), (.072, h + .262), (-.072, h + .262), (-.114, h + .17)])
    if kind == 'scarf': disc(0, h + .150, .112, .126); shape([(-.07, h - .03), (.07, h - .03), (.05, h + .07), (-.05, h + .07)])
    if kind == 'kasa': shape([(-.225, h + .165), (.225, h + .165), (.03, h + .325), (-.03, h + .325)])
    if kind == 'fedora': disc(0, h + .225, .165, .020); shape([(-.086, h + .225), (.086, h + .225), (.074, h + .325), (0, h + .306), (-.074, h + .325)]); shape([(.066, h + .235), (.092, h + .235), (.142, h + .395), (.120, h + .402)])  # his terrible hat
def riders(g, s, i, z, x, rr, ren):
    """Who is waiting behind window i of side s. Somebody looks out of nearly every one."""
    if ren == (s, i): who = [('fedora', .02)]
    elif rr.uniform() < .20: return
    else: a = rr.choice(['man', 'cap', 'woman', 'old', 'scarf', 'long', 'kasa', 'child', 'girl'], p=[.16, .15, .18, .13, .11, .13, .04, .05, .05]); q = rr.uniform(-.14, .14); who = [(a, q)] + ([(rr.choice(['child', 'girl', 'old']), q + (.30 if q < 0 else -.30))] if a not in ('child', 'girl') and rr.uniform() < .34 else [])
    with g.mode('riders'), g.at(x, 2.135, z, s * np.pi / 2):
        for a, q in who:
            with g.at(q, 0, 0): rider(g, a, rr.uniform(1.06, 1.18))
def car_pass(g, L=16., w=3.5, lit=1., roofwalk=True, folk=0, ren=None, lamps=True):
    """A passenger carriage, all its windows lit; `folk` (a seed) puts the waiting behind them. Roof at about 4.05."""
    rr = np.random.default_rng(folk)
    hw = w / 2; g.box(w, 1.05, L, (0, .95, 0), 'planks', GREEN, .04, seg=1.6); g.box(w + .06, .07, L + .02, (0, 2.0, 0), 'metal', BRASS, .012, seg=4); g.box(w - .3, 1.3, L - .3, (0, 2.0, 0), 'plaster', 0x4a3828, .01, seg=2); n = int(L / 1.45); g.box(w, .5, L, (0, 3.2, 0), 'planks', CREAM, .03, seg=1.6); g.box(w + .05, .06, L + .02, (0, 3.2, 0), 'metal', BRASS, .012, seg=4)
    for s in (-1, 1):
        for i in range(n + 1): g.box(.09, 1.2, .26, (s * (hw - .045), 2.05, -L / 2 + .13 + i * (L - .26) / n), 'planks', CREAM, .012)
        for i in range(n if folk else 0): riders(g, s, i, -L / 2 + .13 + (i + .5) * (L - .26) / n, s * (hw - .1085), rr, ren)
        for i in range(n): z = -L / 2 + .13 + (i + .5) * (L - .26) / n; g.box(.02, 1.0, L / n - .34, (s * (hw - .12), 2.12, z), 'plaster', 0xffd48c if lit else 0x1a2030, .002, glow=lit * g.r.uniform(.75, 1), seg=.7); g.box(.05, .05, L / n - .3, (s * (hw - .07), 2.72, z), 'metal', IRON, .006)
    for e in (-1, 1):
        g.box(w, 1.25, .1, (0, 2.0, e * (L / 2 - .05)), 'planks', CREAM, .02); g.box(.8, 2., .06, (0, 1.2, e * (L / 2 + .01)), 'planks', 0x6a4630, .02); g.box(.5, .7, .03, (0, 2.3, e * (L / 2 + .04)), 'plaster', 0xffd48c, .002, glow=lit)
    a = np.linspace(-1, 1, 11); zz = np.linspace(-L / 2 - .25, L / 2 + .25, 9); V = np.array([[[x * (hw + .12), 3.68 + .36 * (1 - x * x) ** .8, z] for x in a] for z in zz]); g.grid(V, None, 'metal', 0x4a525c, flip=False); g.grid(V[:, ::-1] * [1, 1, 1] - [0, .06, 0], None, 'metal', 0x2a2e36, flip=False)
    for s in (-1, 1): g.box(.05, .10, L + .5, (s * (hw + .11), 3.60, 0), 'metal', BRASS, .01, seg=4)
    for z in np.linspace(-L * .4, L * .4, 5): g.box(w * .92, .02, .07, (0, 4.035, z), 'metal', IRON, .004)
    for z in (-L * .33, L * .33): bogie(g, z)
    if lit and lamps:
        for z in np.linspace(-L * .36, L * .36, 3): [lamp(g, s * (hw + .5), 2.2, z, 0xffc880, 2.6, 7) for s in (-1, 1)]
def tunnel(g, W=7., H=6.6, R=2.45, S=2.9):
    """Where the line comes out of the mountain. The mouth looks along +z, its foot at y=0, and is simply black: a train may come through."""
    r = np.random.default_rng(12); hole = lambda x, y, e=0.: (abs(x) < R + e and y < S) or np.hypot(x, y - S) < R + e
    th = np.linspace(0, np.pi, 19); P = np.array([[R + .3, -.4]] + [[np.cos(a) * (R + .3), S + np.sin(a) * (R + .3)] for a in th] + [[-R - .3, -.4]]); n = len(P); g.mesh(np.concatenate([[[0, 1.5, -.5]], np.column_stack([P, np.full(n, -.5)])]), [[0, i + 1, (i + 1) % n + 1] for i in range(n)], None, 'plaster', 0x010102, nor=np.tile([0, 0, 1.], (n + 1, 1)), vary=0.)
    y = -.3; row = 0
    while y < H:
        x = -W + (row % 2) * -.5
        while x < W:
            w = r.uniform(.85, 1.35); c = x + w / 2
            if not hole(c, y + .3, .55 + w * .28): g.box(w - .035, .585, r.uniform(.55, .68), (c, y, -.05), 'masonry', rgb(0x5c6272) * r.uniform(.82, 1.12), .045)
            x += w
        y += .60; row += 1
    for i in range(13): a = (i + .5) / 13 * np.pi; k = 1.10 if i != 6 else 1.32; g.box(.60, .78 * k, .86, (np.cos(a) * (R - .02), S + np.sin(a) * (R - .02), .02), 'masonry', rgb(0x767c8c) * r.uniform(.9, 1.1), .05, rot=rz(a - np.pi / 2))
    for s in (-1, 1):
        for i in range(6): g.box(.80, .55, .86, (s * (R + .36), -.35 + i * .55, .02), 'masonry', rgb(0x767c8c) * r.uniform(.88, 1.08), .05)
    g.box(W * 2 + .5, .34, 1.05, (0, H + .05, .0), 'masonry', 0x6a7080, .05); g.box(W * 2 + .56, .16, 1.12, (0, H + .38, .0), 'snow', 0xe6ebf8, .06)
    for s in (-1, 1):
        with g.at(s * (R + 1.25), 3.1, .36): g.beam([0, .5, -.1], [0, .5, .34], .05, layer='metal', tint=IRON); chochin(g, 0, .15, .36, 0xffb868, 0xffa850, pw=4, rad=8)
def loco(g):
    """Steam engine; front toward +z, origin at the nose."""
    B = 'metal'; tint = 0x23272f
    with g.at(0, 0, -.6): g.lathe([(0, .0), (.62, .0), (.80, -.10), (.84, -.2), (.84, -5.4), (0, -5.4)], (0, 2.0, 0), 22, B, tint, rot=rx(np.pi / 2)); g.lathe([(0, .10), (.5, .08), (.60, 0)], (0, 2.0, 0), 18, B, 0x3a3f4a, rot=rx(np.pi / 2)); g.lathe([(.86, .05), (.88, 0), (.86, -.05)], (0, 2., -1.6), 22, B, BRASS, rot=rx(np.pi / 2)); g.lathe([(.86, .05), (.88, 0), (.86, -.05)], (0, 2., -3.6), 22, B, BRASS, rot=rx(np.pi / 2))
    g.lathe([(0, 1.05), (.26, 1.05), (.32, 1.12), (.34, 1.0), (.22, .75), (.20, .1), (.32, 0)], (0, 2.75, -1.4), 16, B, tint); g.lathe([(0, .6), (.2, .55), (.3, .4), (.32, 0)], (0, 2.72, -2.9), 16, B, BRASS); g.box(2.5, .16, 8.6, (0, 1.08, -4.6), B, IRON, .03, seg=2)
    g.box(2.7, 2.2, 2.6, (0, 1.2, -7.4), B, GREEN, .05); g.box(3.0, .14, 3.0, (0, 3.4, -7.4), B, tint, .05); [g.box(.04, .8, 1.2, (s * 1.36, 2.3, -7.2), 'plaster', 0xffc070, .004, glow=1.) for s in (-1, 1)]; [g.box(.62, .6, .04, (s * .8, 2.4, -6.08), 'plaster', 0xffc070, .004, glow=1.) for s in (-1, 1)]
    for s in (-1, 1):
        for z in (-3.0, -4.4, -5.8): g.lathe([(0, .08), (.16, .1), (.2, .04), (.58, .04), (.64, .06), (.68, -.06), (0, -.06)], (s * .74, .70, z), 20, B, 0x7a2a26, rot=rz(-s * np.pi / 2))
        g.box(.08, .13, 3.2, (s * .92, .66, -4.4), B, 0x9aa0aa, .02); g.box(.5, .5, .9, (s * .95, .72, -1.5), B, tint, .06); g.lathe([(0, .05), (.30, .04), (.33, -.05), (0, -.05)], (s * .66, .36, -.9), 14, B, IRON, rot=rz(-s * np.pi / 2))
    g.box(2.5, .5, .2, (0, .7, -.1), B, 0x8a2a24, .04); g.lathe([(0, .22), (.20, .20), (.24, .1), (.24, 0)], (0, 3.0, -.62), 14, B, BRASS, rot=rx(np.pi / 2)); g.lathe([(0, .02), (.19, .0)], (0, 3.0, -.38), 14, 'plaster', 0xfff0c0, rot=rx(np.pi / 2), glow=1.); lamp(g, 0, 2.9, .8, 0xfff0c0, 9, 16)
    for i in range(7): x = -1.1 + i * .37; g.beam([x, .62, .05], [x * .5, .16, .75], .07, layer=B, tint=IRON)


def station(g, w=13., d=5.6, lit=1.):
    """A country station: two rooms, a passage between them, a clock over the door. Front +z."""
    s = (w - 3.4) / 2; H = 3.0; r = g.r
    for q in (-1, 1):
        x = q * (1.7 + s / 2); g.box(s, H, d - .4, (x, .1, 0), 'plaster', 0xe0d2b0, .02, seg=1.2); g.box(s + .1, 1.0, d - .3, (x, .1, 0), 'planks', 0x6a4a34, .02, seg=2)
        for xx in (x - s / 2, x + s / 2):
            for z in (-d / 2, d / 2): g.box(.17, H + .2, .17, (xx, 0, z), 'beam', DARK, .015)
        for z in (d / 2 - .16, -d / 2 + .16):
            for k in (-.25, .25):
                with g.at(x + k * s, 1.2, z, 0 if z > 0 else np.pi): lattice(g, s * .34, 1.25, .14, 0x4a2e22, lit)
        lamp(g, x, 1.9, d / 2 + .6, 0xffc880, 3.2, 7); lamp(g, x, 1.9, -d / 2 - .6, 0xffc880, 3.2, 7)
    with g.mode('over'): g.box(3.4, .24, .2, (0, 2.75, d / 2), 'beam', DARK, .02); g.box(3.4, .24, .2, (0, 2.75, -d / 2), 'beam', DARK, .02)
    roof(g, w, d, H + .15, 1.7, .7, 1.1, .16, .06, 0x55483f, .3)
    with g.at(0, H + .6, d / 2 + .75):
        g.lathe([(0, .10), (.46, .10), (.52, .04), (.54, -.06), (0, -.06)], (0, 0, 0), 24, 'beam', 0x4a2e22, rot=rx(np.pi / 2)); g.lathe([(0, .115), (.43, .11)], (0, 0, 0), 24, 'plaster', 0xfff0cc, rot=rx(np.pi / 2), glow=.8); [g.box(.03, .07, .01, (np.sin(a) * .36, np.cos(a) * .36 - .035, .12), 'metal', 0x20242c, .002) for a in np.linspace(0, TAU, 13)[:-1]]; g.box(.035, .24, .012, (0, 0, .125), 'metal', 0x20242c, .002, rot=rz(.9)); g.box(.025, .34, .012, (0, 0, .13), 'metal', 0x20242c, .002, rot=rz(-.2)); lamp(g, 0, 0, .7, 0xffe0a0, 3., 7)
    for x in (-1.3, 1.3):
        with g.at(x, 2.7, d / 2 + .5): chochin(g, 0, .18, .44, 0xffb070, pw=4, rad=8)
def platform(g, L=34., w=6., h=1.0):
    g.box(L, h, w, (0, 0, 0), 'masonry', 0x8a8d96, .05, seg=1.6); g.box(L, .05, w - .5, (0, h, -.05), 'paving', 0x9a9ca4, .02, seg=1.6); g.box(L, .012, .3, (0, h + .05, -w / 2 + .75), 'plaster', 0xe8c04a, .004, seg=2)
    for x in np.linspace(-L / 2 + 3, L / 2 - 3, 5): g.box(.2, 3.1, .2, (x, h, .8), 'beam', 0x4a2e22, .018); m = g.mode('over'); m.__enter__(); g.beam([x, h + 2.4, .8], [x, h + 3.0, -1.4], .1, tint=DARK); g.beam([x, h + 2.4, .8], [x, h + 3.0, 2.4], .1, tint=DARK); m.__exit__()
    c = g.at(0, 0, .8); c.__enter__(); roof(g, L - 2, 1.4, h + 3.1, .5, .3, 1.8, .1, .03, 0x55483f, .36); c.__exit__()
    for x in np.linspace(-L / 2 + 5, L / 2 - 5, 5):
        with g.at(x, h + 2.95, -.4): chochin(g, 0, .17, .42, 0xffb868, 0xffb060, pw=4.6, rad=8)
    for x in (-L * .3, L * .12):
        with g.at(x, h + .05, 1.6): bench(g)
def ruin(g, L=9., h=3.6, seed=0, tint=0x6f747e):
    """A castle wall with a bite out of it."""
    r = np.random.default_rng(seed); n = int(L / 1.1); hs = np.clip(h * (.55 + .5 * np.sin(np.linspace(0, 3.1, n) + r.uniform(0, 3)) + r.uniform(-.2, .2, n)), .5, h)
    for i in range(n):
        x = -L / 2 + (i + .5) * L / n; y = -.3
        while y < hs[i]: k = r.uniform(.55, .85); g.box(L / n * r.uniform(1.0, 1.08), k + .05, r.uniform(.95, 1.2), (x + r.uniform(-.05, .05), y, r.uniform(-.06, .06)), 'rock', rgb(tint) * r.uniform(.8, 1.12), .07, wob=.04, seg=.7); y += k
    for _ in range(int(L)): g.rock((r.uniform(.4, 1.1), r.uniform(.3, .7), r.uniform(.4, 1.)), (r.uniform(-L / 2, L / 2), 0, r.choice([-1, 1]) * r.uniform(.8, 2.0)), tint=tint)
def busstop(g):
    """Four posts, a tin roof, one bench, one light."""
    for x in (-1.3, 1.3): [g.box(.11, 2.5 - (z < 0) * .25, .11, (x, 0, z), 'beam', 0x5a4030, .012) for z in (-.65, .65)]
    g.box(2.7, 1.5, .05, (0, .5, -.66), 'planks', 0x7a5c44, .01); [g.box(.05, 1.5, 1.2, (x, .5, 0), 'planks', 0x7a5c44, .01) for x in (-1.34, 1.34)]
    with g.mode('over'): g.box(3.3, .06, 2.0, (0, 2.42, .05), 'metal', 0x7a4a3c, .01, rot=rx(.12)); [g.box(.04, .03, 2.0, (-1.5 + i * .3, 2.49, .05), 'metal', 0x6a3c30, .004, rot=rx(.12)) for i in range(11)]
    with g.at(0, 0, -.32): bench(g, 2.2)
    g.box(.09, 2.6, .09, (2.1, 0, .7), 'metal', 0xb8bcc4, .012); g.lathe([(0, .025), (.30, .02), (.32, 0), (.30, -.02), (0, -.025)], (2.1, 2.5, .76), 20, 'metal', 0xd8d2c0, rot=rx(np.pi / 2)); g.lathe([(0, .03), (.2, .03)], (2.1, 2.5, .76), 18, 'metal', 0x2a5a8a, rot=rx(np.pi / 2)); g.box(.36, .5, .02, (2.1, 1.55, .77), 'metal', 0xe8e4d8, .004)
    g.lathe([(0, .06), (.06, .05), (.16, -.02), (0, -.02)], (0, 2.25, .1), 12, 'metal', 0x3a5a4c); g.lathe([(0, -.10), (.04, -.07), (.05, -.02)][::-1], (0, 2.25, .1), 8, 'plaster', 0xffe0a8, glow=1.); lamp(g, 0, 2.05, .3, 0xffd890, 4.5, 8)
def home(g, w=9.2, d=6.4, lit=1.):
    """The Minase house: one lit room open to the garden, a veranda to sit on. Front +z, floor at .5."""
    F = .5; zf = d / 2; g.box(w, .34, d - 1.3, (0, .16, -.65), 'planks', 0x7a5a40, .02, seg=2); n = int(w / .22); [g.box(w / n - .008, .06, 1.35, (-w / 2 + (i + .5) * w / n, F - .06, zf - .66), 'planks', rgb(0x9a7048) * g.r.uniform(.88, 1.12), .008, seg=9) for i in range(n)]
    g.box(w - .2, .04, d - 1.5, (0, F - .02, -.65), 'tatami', 0xb8b078, .006, seg=1.8); H = 2.45
    for x in np.linspace(-w / 2 + .1, w / 2 - .1, 5): g.box(.15, H + .15, .15, (x, .1, zf - .12), 'beam', DARK, .014); g.box(.15, H + .5, .15, (x, .1, zf - 1.36), 'beam', DARK, .014) if abs(x) > 2 else None
    for x in (-.0,): pass
    g.box(w, .16, .14, (0, F + H - .5, zf - 1.36), 'beam', DARK, .014); g.box(w, .14, .14, (0, H + .12, zf - .12), 'beam', DARK, .014); g.box(w, H, .10, (0, F - .1, -zf + .06), 'plaster', 0xd9c9a4, .01, seg=1.); [g.box(.10, H, d - 1.4, (x, F - .1, -.65), 'plaster', 0xd9c9a4, .01, seg=1.) for x in (-w / 2 + .05, w / 2 - .05)]
    for x in (-w / 2 + 1.25, w / 2 - 1.25):
        with g.at(x, F, zf - 1.34): shoji(g, 1.95, H - .55, lit * .9, nx=4, ny=5)
    with g.at(0, 0, -.0): roof(g, w, d, H + .42, 1.9, .7, .85, .22, .08, 0x4a5262, .27)
    with g.mode('over'): g.box(w - .2, .06, d - 1.4, (0, F + H - .35, -.65), 'planks', 0x8a6848, .01, seg=2)
    for x in (-1, 1): t = [[x * (w / 2 - .03), H + .4, zf], [x * (w / 2 - .03), H + .4, -zf], [x * (w / 2 - .03), H + .4 + 1.75, 0]]; g.mesh(np.array(t), [[0, 1, 2]] if x > 0 else [[1, 0, 2]], np.array(t)[:, [2, 1]] / 2.6, 'plaster', 0xd9c9a4, two=True)
    g.box(1.5, .24, .5, (0, 0, zf + .34), 'rock', STONE, .05)
    # inside: a low table, a chest, a shelf, a little altar
    g.box(1.3, .05, .85, (0, F + .30, -.7), 'planks', 0x6a4028, .012); [g.box(.06, .3, .06, (x, F, -.7 + z), 'beam', DARK, .008) for x in (-.55, .55) for z in (-.34, .34)]; g.lathe([(0, .026), (.044, .054), (.05, .07), (.055, .07), (.05, .046), (.024, .004), (0, .004)], (-.25, F + .35, -.65), 12, 'ceramic', 0xd8d4c4); g.lathe([(0, .026), (.044, .054), (.05, .07), (.055, .07), (.05, .046), (.024, .004), (0, .004)], (.28, F + .35, -.75), 12, 'ceramic', 0x6a8aa8)
    g.box(1.2, .95, .45, (-w / 2 + .85, F, -zf + .42), 'planks', 0x5a3422, .02); [g.box(1.1, .02, .02, (-w / 2 + .85, F + .25 * k, -zf + .66), 'metal', 0x2a2a30, .003) for k in (1, 2, 3)]; g.box(.9, .7, .5, (w / 2 - .8, F, -zf + .42), 'planks', 0x4a2a1c, .02); g.box(.7, .75, .4, (w / 2 - .8, F + .7, -zf + .40), 'planks', 0x3a2016, .02); g.box(.5, .5, .02, (w / 2 - .8, F + .82, -zf + .61), 'metal', 0xd8b45a, .004)
    if lit: g.lathe([(0, .05), (.05, .04), (.26, -.08), (.27, -.10), (0, -.07)], (0, F + 1.95, -.7), 16, 'ceramic', 0xe8e0cc); g.lathe([(0, -.17), (.06, -.13), (.07, -.07)][::-1], (0, F + 1.95, -.7), 8, 'plaster', 0xffe0a8, glow=1.); lamp(g, 0, F + 1.6, -.5, 0xffc880, 6.5, 9); lamp(g, 0, 1.5, zf + .6, 0xffb868, 2.4, 7)
