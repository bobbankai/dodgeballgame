"""Things to build places from. Every piece is centred on its foot, front toward +Z, and drawn a little by hand:
nothing is quite straight, nothing is quite the same twice."""
from geo import *
WOOD, DARK, RED, STONE, SLATE, PLASTER, PAPER, ROPE, STRAW = 0x7a5236, 0x47301f, 0xb8372a, 0x8b8e96, 0x4b5262, 0xd9cdb6, 0xffdba6, 0xc9a76a, 0xb59a5e
CELL = dict(broad=0, maple=1, sakura=2, conifer=3, bamboo=4, hydrangea=5, lily=6, tuft=7, fern=8, wild=9, bough=10, susuki=11); ROWS = 3


def lamp(g, x, y, z, col=0xffb060, pw=5., rad=9.): g.lights.append((g.world([x, y, z]), col, pw, rad))
def mark(g, name, x=0, y=0, z=0, yaw=0., **k): M, T, K = g.st[-1]; f = M @ np.array([np.sin(yaw), 0, np.cos(yaw)]); g.marks[name] = dict(p=[round(float(v), 3) for v in g.world([x, y, z])], ry=round(float(np.arctan2(f[0], f[2])), 3), **k)


# ---------------------------------------------------------------- leaves
def cards(g, C, N, size, cell, tint, ao=None, sway=.5, up=None, aspect=1., spin=None, base=False, vary=.16, cross=False, glow=0.):
    """Painted cards at C with shading normals N. `up` keeps cards upright (grass, flowers); `base` stands them on C."""
    C = np.atleast_2d(np.asarray(C, float)); n = len(C); N = nrm(np.broadcast_to(np.asarray(N, float), (n, 3)) + 1e-6); r = g.r; size = np.broadcast_to(size, (n,)) * r.uniform(.82, 1.2, n)
    if up is None:
        F = nrm(N + r.normal(size=(n, 3)) * .55); X = nrm(np.cross(F, r.normal(size=(n, 3)))); a = 0
    else:
        a = r.uniform(0, TAU, n) if spin is None else np.broadcast_to(spin, (n,)); X = np.stack([np.cos(a), 0 * a, np.sin(a)], 1); F = np.stack([-np.sin(a), 0 * a, np.cos(a)], 1)
    Y = np.cross(F, X) if up is None else nrm(np.broadcast_to(np.asarray(up, float), (n, 3)) + (r.normal(size=(n, 3)) * .12))
    cs = np.broadcast_to(np.asarray([CELL[cell]] if isinstance(cell, str) else cell), (n,)); q = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * .5; oy = .5 if base else 0.; h = size[:, None] / 2 * 2
    P = C[:, None] + X[:, None] * (q[None, :, :1] * h[:, None] * aspect) + Y[:, None] * ((q[None, :, 1:] + oy) * h[:, None]); e = .006; uv = np.stack([(cs[:, None] % 4 + np.clip(q[None, :, 0] + .5, e, 1 - e)) / 4, (cs[:, None] // 4 + 1 - np.clip(q[None, :, 1] + .5, e, 1 - e)) / ROWS], -1)
    T = (np.arange(n)[:, None, None] * 4 + np.array([[0, 1, 2], [0, 2, 3]])).reshape(-1, 3); t = rgb(tint) if isinstance(tint, int) else np.asarray(tint, float); t = np.broadcast_to(t, (n, 3)) * (1 + r.uniform(-vary, vary, (n, 1))) * (1 + r.uniform(-vary * .4, vary * .4, (n, 3)))
    A = np.ones(n) if ao is None else np.broadcast_to(ao, (n,)); sw = np.broadcast_to(np.asarray(sway, float), (n,))[:, None] * (np.array([.0, .0, 1, 1]) if base else np.array([.7, .7, 1, 1])); K = g.group; g.group = 'leaf'
    g.add(P.reshape(-1, 3), np.repeat(N, 4, 0), uv.reshape(-1, 2), T, np.repeat(t, 4, 0), 0, sw.reshape(-1), glow, 0., np.repeat(A, 4)); g.group = K


def blob(g, c, r, n, size, cell, tint, tip=None, ycut=-.45, sway=.5, shade=.42):
    """A mass of leaves: cards on an uneven ball, lit as one volume, dark underneath and inside."""
    q = g.r; d = nrm(q.normal(size=(n * 2, 3))); d = d[d[:, 1] > ycut][:n]; n = len(d); r = np.broadcast_to(np.asarray(r, float), (3,)); k = q.uniform(.62, 1.05, n) * (1 + .22 * NZ(d * 1.7 + np.asarray(c) * .7, 1., 2)); P = np.asarray(c) + d * r * k[:, None]; ao = np.clip(shade + (1 - shade) * (.55 * (d[:, 1] * .5 + .5) + .45 * np.clip((k - .6) / .45, 0, 1)), 0, 1); t = rgb(tint)[None] if isinstance(tint, int) else np.asarray(tint)[None]
    if tip is not None: w = np.clip((d[:, 1:2] * .5 + .5) * k[:, None] + q.normal(size=(n, 1)) * .18, 0, 1); t = t * (1 - w) + rgb(tip)[None] * w
    cards(g, P, nrm(d * [1, 1, 1] + [0, .25, 0]), size, cell, t, ao, sway)


def tree(g, h=6., cell='broad', tint=0x3f6b2c, tip=0x9cc04a, trunk=0x5b4638, spread=1., dens=1., lean=.25, size=1.15, blobs=9, bare=False, layer='bark', cl=None):
    r = g.r; a = r.uniform(0, TAU); L = np.array([np.cos(a), 0, np.sin(a)]) * h * lean * .5; R = h * .042 + .05; pts = [np.zeros(3), L * .25 + [0, h * .18, 0] + r.normal(size=3) * h * .012, L * .6 + [0, h * .36, 0] + r.normal(size=3) * h * .02, L + [0, h * .52, 0]]
    g.tube(pts, [R * 1.55, R, R * .82, R * .55], 9, layer, trunk, 5)
    for i in range(5): b = i * TAU / 5 + r.uniform(-.4, .4); g.tube([[0, R * 1.5, 0], [np.cos(b) * R * 1.8, R * .5, np.sin(b) * R * 1.8], [np.cos(b) * R * 3.6, -.12, np.sin(b) * R * 3.6]], [R * .8, R * .5, R * .16], 6, layer, trunk, 3)
    top = pts[-1]; ends = []
    for i in range(blobs):
        b = i * 2.39996 + r.uniform(-.3, .3); k = (i + .5) / blobs; e = top + np.array([np.cos(b), 0, np.sin(b)]) * h * .34 * spread * (1.05 - .45 * k) * r.uniform(.75, 1.1) + [0, h * (.02 + .40 * k), 0]; s = pts[2] * (1 - k) + top * k; m = (s + e) / 2 + [0, -h * .02, 0] + r.normal(size=3) * h * .025; g.tube([s, m, e], [R * .46, R * .28, R * .08], 6, layer, trunk, 3, sway=[0, .1, .3]); ends.append(e)
        if bare: 
            for _ in range(3): f = e + r.normal(size=3) * h * .10 + [0, h * .06, 0]; g.tube([m * .4 + e * .6, (m + f) / 2 + r.normal(size=3) * h * .03, f], [R * .18, R * .12, R * .03], 4, layer, trunk, 3, sway=[0, .2, .5])
    if not bare:
        for e in ends: q = h * .19 * r.uniform(.8, 1.25) * (cl or 1); blob(g, e, [q * 1.2, q * .82, q * 1.2], int(62 * dens), size * (h / 6) ** .6 * .72, cell, tint, tip)
    return ends


def limb(g, P, R, n=8, layer='bark', tint=0x3a3036, flute=0., twist=.3, ribs=5, rough=0., sway=0., uvk=1.):
    """Something grown: a tube along a curve, its skin in folds that turn about it as they climb."""
    P, R = np.asarray(P, float), np.asarray(R, float); m = len(P); D = nrm(np.gradient(P, axis=0)); x = nrm(np.cross(D[0], [.3, .1, 1.])); X = []
    for q in range(m): x = nrm(x - D[q] * (x @ D[q])); X.append(x)
    X = np.array(X); Y = np.cross(D, X); th = np.linspace(0, TAU, n + 1); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); r = R[:, None] * np.ones((1, n + 1)); e = g.r.uniform(0, 50, 3)
    if flute: r = r * (1 + flute * (np.abs(np.sin((th[None] + twist * L[:, None]) * ribs / 2)) * 1.5 - .95))
    if rough: r = r * (1 + rough * NZ(np.stack(np.broadcast_arrays(np.cos(th)[None], np.sin(th)[None], L[:, None] * .7), -1) * 1.4 + e, 1., 2))
    V = P[:, None] + r[..., None] * (np.cos(th)[None, :, None] * X[:, None] + np.sin(th)[None, :, None] * Y[:, None]); uv = np.stack(np.broadcast_arrays(th[None] * R.mean(), L[:, None]), -1) / SC[layer] * uvk; sw = np.repeat(np.broadcast_to(np.interp(np.linspace(0, 1, m), np.linspace(0, 1, np.size(sway)), np.atleast_1d(sway)), (m,)), n + 1)
    return g.grid(V, uv, layer, tint, sway=sw, flip=True)
def grown(r, p, d, L, k, wander, lift, low=-1e9):
    """The way a branch goes: every step a little off the last one, and `lift` along its length towards the light or the ground. Never below `low`."""
    P, d, b = [np.asarray(p, float)], nrm(np.asarray(d, float)), np.zeros(3)
    for i in range(k): b = b * .55 + r.normal(size=3) * wander; d = nrm(d + b + [0, np.interp((i + .5) / k, [0, .5, 1], lift), 0]); d = nrm(d * [1, 0, 1] + [0, .10 + abs(d[1]) * .5, 0]) if P[-1][1] + d[1] * L * 2 / k < low else d; P.append(P[-1] + d * L / k)
    return np.array(P)
def cherry(g, h=15., trunk=0x3a3036, wide=6, up=3, n2=7, n3=5, n4=3, lean=(.10, 0, .16), prop=None, ground=None):
    """A very old cherry: a short trunk in folds, limbs that go wide before they go up, twigs like lace against the sky, and posts where a limb has grown too heavy for it. Gives the places where it would flower."""
    r = g.r; big = n4 > 0; ends = []; k = 12 if big else 6; tip = lambda R, t, e: R * (1 - t) ** .8 + e; T = grown(r, [0, -.5, 0], [lean[0], 1, lean[2]], h * .30 + .5, k, .06, [0, 0, 0]); tu = np.linspace(0, 1, k + 1); R = np.interp(tu, [0, .10, .24, .6, 1], [.096, .070, .054, .045, .040]) * h; limb(g, T, R, 20 if big else 9, 'bark', trunk, .15, .32, 6, .12 if big else .06)
    at = lambda P, u: np.array([np.interp(u * (len(P) - 1), np.arange(len(P)), P[:, i]) for i in range(3)]); way = lambda P, u: nrm(at(P, min(1, u + .04)) - at(P, max(0, u - .04)))
    for i in range(8 if big else 4): a = i * TAU / (8 if big else 4) + r.uniform(-.3, .3); m = 8 if big else 4; P = grown(r, [np.cos(a) * h * .040, h * .040, np.sin(a) * h * .040], [np.cos(a), -.22, np.sin(a)], h * r.uniform(.17, .30), m, .13, [-.06, -.02, -.22]); q = np.linspace(.034, .006, m + 1) * h; w = np.clip(np.linspace(0, 1, m + 1) / .40, 0, 1); P[:, 1] = P[:, 1] * (1 - w) + w * ((np.array([ground(x, z) for x, z in P[:, [0, 2]]]) if ground else 0) + q * .35 - np.linspace(0, 1, m + 1) ** 3 * h * .03); limb(g, P, q, 8 if big else 5, 'bark', trunk, .12, .5, 4, .1)
    def off(P, u, side, spread, roll): d = way(P, u); s = nrm(np.cross(d, [0, 1., 0]) + 1e-6) * side; q = nrm(s * np.cos(roll) + np.cross(s, d) * np.sin(roll) * side); q = q if q[1] > -.35 else q * [1, -.3, 1]; return nrm(d * np.cos(spread) + q * np.sin(spread))
    with g.mode('over'):
        for i in range(wide + up):
            low = i < wide; b = i * 2.39996 + r.uniform(-.25, .25); s = .56 + .40 * (i + .5) / (wide + up); k1 = 14 if big else 6; L1 = h * (r.uniform(.52, .68) if low else r.uniform(.44, .54)); P1 = grown(r, at(T, s), [np.cos(b), r.uniform(.30, .62) if low else r.uniform(1.0, 1.9), np.sin(b)], L1, k1, .085, [-.05, -.03, .11] if low else [-.02, 0, .04], h * .20); t1 = np.linspace(0, 1, k1 + 1); R1 = tip(h * (.030 if low else .026), t1, h * .0022); limb(g, P1, R1, 10 if big else 6, 'bark', trunk, .10, .5, 4, .10, [0, .02, .10])
            if prop and low: prop(at(P1, .60), R1[int(.6 * k1)], way(P1, .60))
            for j in range(n2):
                u = .20 + .76 * (j + .5) / n2; k2 = 8 if big else 4; r2 = .62 * np.interp(u, t1, R1) + h * .0006; P2 = grown(r, at(P1, u), off(P1, u, 1 if j % 2 else -1, r.uniform(.60, 1.05), r.uniform(-.1, .9)), h * r.uniform(.18, .30) * (1.12 - .5 * u), k2, .10, [.01, .04, .09], h * .15); t2 = np.linspace(0, 1, k2 + 1); R2 = tip(r2, t2, h * .0012); limb(g, P2, R2, 6 if big else 4, 'bark', trunk, .06 if big else 0, .6, 4, 0, [.02, .10, .22])
                for m in range(n3):
                    v = .24 + .74 * (m + .5) / n3; k3 = 5 if big else 2; r3 = .50 * np.interp(v, t2, R2) + h * .0003; P3 = grown(r, at(P2, v), off(P2, v, 1 if m % 2 else -1, r.uniform(.45, .85), r.uniform(-.2, 1.1)), h * r.uniform(.09, .17), k3, .11, [.03, .05, .06], h * .13); t3 = np.linspace(0, 1, k3 + 1); R3 = tip(r3, t3, h * .0006); limb(g, P3, R3, 4 if big else 3, 'bark', trunk, sway=[.12, .3]); ends.append(at(P3, .55)); ends.append(P3[-1])
                    for q in range(n4): w = .30 + .66 * (q + .5) / n4; P4 = grown(r, at(P3, w), off(P3, w, 1 if q % 2 else -1, r.uniform(.35, .70), r.uniform(-.3, 1.2)), h * r.uniform(.045, .085), 3, .11, [.04, .07, .05]); limb(g, P4, tip(.42 * np.interp(w, t3, R3) + h * .0002, np.linspace(0, 1, 4), h * .0003), 3, 'bark', trunk, sway=[.2, .5]); ends.append(P4[-1])
    return np.array(ends), T, R
def crutch(g, p, r, d, foot):
    """A forked post under a limb that is too old to hold itself, padded with straw where it touches."""
    d = nrm(np.asarray(d, float) * [1, 0, 1]); s = np.array([d[2], 0, -d[0]]); y = p[1] - r * .9
    for k in (-1, 1): q = p + s * k * .85; f = foot(q[0], q[2]); g.beam([q[0], f - .3, q[2]], [p[0] + s[0] * k * .10, y + .30, p[2] + s[2] * k * .10], .13, .13, 'beam', 0x6a5644, .02)
    g.beam(p - s * .42 + [0, y - p[1] - .02, 0], p + s * .42 + [0, y - p[1] - .02, 0], .12, .12, 'beam', 0x6a5644, .02); g.tube([p - d * .22, p, p + d * .22], [r * 1.25, r * 1.35, r * 1.25], 9, 'thatch', ROPE, 2)
def girdle(g, T, R, y=1.9, r=.09, n=7, tint=ROPE):
    """A straw rope round an old tree that somebody once thought holy, with paper in it; it hangs lower on one side by now."""
    i = np.argmin(np.abs(T[:, 1] - y)); c = np.array([np.interp(y, T[:, 1], T[:, 0]), y, np.interp(y, T[:, 1], T[:, 2])]); Q = float(np.interp(y, T[:, 1], R)) * 1.10; t = np.linspace(0, TAU, 41); C = np.stack([c[0] + np.cos(t) * Q, y + np.sin(t + .6) * .16, c[2] + np.sin(t) * Q], 1); O = np.stack([np.cos(t), 0 * t, np.sin(t)], 1)
    for s in range(3): a = t * 14 + s * TAU / 3; g.tube(C + O * (np.cos(a) * r * .55)[:, None] + np.array([0, 1., 0]) * (np.sin(a) * r * .55)[:, None], r * .62, 6, 'thatch', tint, 1)
    for j in range(n):
        a = j * TAU / n + .2; o = np.array([np.cos(a), 0, np.sin(a)]); s = np.array([-o[2], 0, o[0]]); b = c + o * (Q + r * .9) + [0, np.sin(a + .6) * .16, 0]; V = []
        for k in range(5): dx = .07 if k % 2 else -.02; q = b - np.array([0, .04 + k * .12, 0]) + o * .02 * (-1) ** k; V.append([q + s * (dx - .07), q + s * (dx + .07) + [0, .03, 0]])
        g.grid(np.array(V), None, 'plaster', 0xe9e4da, two=True, sway=np.repeat(np.linspace(.1, .9, 5), 2))


def cedar(g, h=13., tint=0x1f4038, tip=0x4c7a54, dens=1., low=.16):
    """Tiers of drooping boughs. Each is a bent strip with a raised spine, dark by the trunk and light at its fingertips."""
    r = g.r; R = h * .021 + .06; kx, kz = r.normal(size=2) * h * .012; axis = lambda y: np.array([kx * (y / h) ** 2, y, kz * (y / h) ** 2]); g.tube([[0, -.25, 0], axis(h * .3), axis(h * .7), axis(h * .97)], [R * 1.55, R, R * .55, .02], 9, 'bark', 0x5a3e33, 4)
    for i in range(4): b = i * TAU / 4 + r.uniform(-.4, .4); g.tube([[0, R * 2.2, 0], [np.cos(b) * R * 1.7, R * .8, np.sin(b) * R * 1.7], [np.cos(b) * R * 3.4, -.15, np.sin(b) * R * 3.4]], [R * .75, R * .5, R * .14], 6, 'bark', 0x5a3e33, 2)
    fine = dens >= .7; tiers = int((6 + h * .82) * (.60 + .40 * dens)); seg = 4 if fine else 3; O, D, Ln, Dr, Rl, Tt, Cl = [], [], [], [], [], [], []; a0 = r.uniform(0, TAU)
    for i in range(tiers):
        t = (i + r.uniform(-.18, .18)) / (tiers - .4); t = min(max(t, 0), .96); L = h * .215 * (1 - t) ** .82 * (1 - .22 * np.exp(-(t / .10) ** 2)) + .50; n = max(4, int((8.6 - 3.8 * t) * (.58 + .42 * dens)))
        for j in range(n): a = a0 + i * 2.4 + j * TAU / n + r.uniform(-.26, .26); O.append(axis(h * (low + (.97 - low) * t) + r.uniform(-.12, .12) * h / tiers)); D.append([np.cos(a), 0, np.sin(a)]); Ln.append(L * r.uniform(.74, 1.16)); Dr.append((.86 - .44 * t) * r.uniform(.75, 1.25)); Rl.append(r.normal() * .16); Tt.append(t); Cl.append(3 if r.uniform() < .55 else 10)
    O, D, Ln, Dr, Rl, Tt, Cl = map(np.array, (O, D, Ln, Dr, Rl, Tt, Cl)); m = len(O); u = np.linspace(0, 1, seg + 1); up = np.array([0, 1., 0]); C = O[:, None] + D[:, None] * (Ln[:, None] * u)[..., None] + up * (Ln[:, None] * (.10 * u - Dr[:, None] * u ** 1.25 + .16 * u ** 3.2))[..., None]
    Tg = nrm(np.gradient(C, axis=1)); X = nrm(np.cross(Tg, up) + 1e-6); X = nrm(X + up * Rl[:, None, None]); Nn = nrm(np.cross(X, Tg)); Nn = np.where(Nn[..., 1:2] < 0, -Nn, Nn); W = Ln[:, None] * .43 * (.72 + .28 * np.sin(np.pi * np.minimum(u * 1.1, 1)))
    k = np.array([-1., 0, 1.]); P = C[:, :, None] + X[:, :, None] * (W[..., None] * k)[..., None] - Nn[:, :, None] * (W[..., None] * .42 * np.abs(k))[..., None]; e = .008; vx = np.broadcast_to(np.clip(k * .5 + .5, e, 1 - e)[None, None], P.shape[:3]); vy = np.broadcast_to(np.clip(1 - u, e, 1 - e)[None, :, None], P.shape[:3]); cs = Cl[:, None, None]; uv = np.stack([(cs % 4 + vx) / 4, (cs // 4 + vy) / ROWS], -1)
    N = nrm(D[:, None, None] * .62 + up * (.62 + .25 * Tt)[:, None, None, None] + X[:, :, None] * k[None, None, :, None] * .30 + D[:, None, None] * u[None, :, None, None] * .35); q = np.arange((seg + 1) * 3).reshape(seg + 1, 3); a, b, c, d = q[:-1, :-1].ravel(), q[:-1, 1:].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel(); T1 = np.concatenate([np.stack([a, b, c], 1), np.stack([b, d, c], 1)]); T = (np.arange(m)[:, None, None] * q.size + T1).reshape(-1, 3)
    w = np.clip(u[None, :] ** 1.3 * (.55 + .5 * Tt[:, None]) + r.normal(size=(m, 1)) * .10, 0, 1)[..., None]; t = (rgb(tint) * (1 - w) + rgb(tip) * w) * (1 + r.uniform(-.14, .14, (m, 1, 1))); ao = np.clip((.30 + .70 * u[None, :] ** .8) * (.72 + .28 * Tt[:, None]) + r.normal(size=(m, 1)) * .05, .12, 1); sw = np.broadcast_to(.04 + .55 * u[None, :] ** 1.5, (m, seg + 1)); rep = lambda x: np.repeat(np.broadcast_to(x, (m, seg + 1))[..., None], 3, -1).reshape(-1)
    K = g.group; g.group = 'leaf'; g.add(P.reshape(-1, 3), N.reshape(-1, 3), uv.reshape(-1, 2), T, np.repeat(t[:, :, None], 3, 2).reshape(-1, 3), 0, rep(sw), 0, 0., rep(ao)); g.group = K
    cards(g, np.repeat([axis(h * .92)], 2, 0), [0, .8, .3], h * .085 + .45, 'bough', rgb(tint) * .85 + rgb(tip) * .15, .8, .5, [0, 1, 0], aspect=.36, spin=np.array([a0, a0 + np.pi / 2]), base=True)


def ferns(g, n=3, size=.75, tint=0x4a7a3a, spread=.5): P = np.stack([g.r.normal(size=n) * spread, np.zeros(n) - .04, g.r.normal(size=n) * spread], 1); cards(g, P, nrm(g.r.normal(size=(n, 3)) * .25 + [0, 1, 0]), size, 'fern', tint, .85, .22, [0, 1, 0], base=True, vary=.16, aspect=1.25)
def flowers(g, P, size=.42): P = np.asarray(P); n = len(P); cards(g, P, nrm(g.r.normal(size=(n, 3)) * .25 + [0, 1, 0]), size, 'wild', 0xffffff, 1., .45, [0, 1, 0], base=True, vary=.08, aspect=1.15)
def susuki(g, P, size=1.25): P = np.asarray(P); n = len(P); cards(g, P, nrm(g.r.normal(size=(n, 3)) * .25 + [0, 1, 0]), size, 'susuki', 0xffffff, 1., .75, [0, 1, 0], base=True, vary=.10)
def bamboo(g, n=9, h=8., rad=1.4, tint=0x5f8a3a, leaf=0x86b04a):
    r = g.r
    for i in range(n):
        a, d = r.uniform(0, TAU), rad * np.sqrt(r.uniform(0, 1)); x, z = np.cos(a) * d, np.sin(a) * d; hh = h * r.uniform(.75, 1.15); L = r.normal(size=2) * hh * .07; pts = [[x, -.1, z], [x + L[0] * .2, hh * .4, z + L[1] * .2], [x + L[0] * .6, hh * .75, z + L[1] * .6], [x + L[0] * 1.5, hh, z + L[1] * 1.5]]; g.tube(pts, [.055, .05, .036, .01], 6, 'ceramic', rgb(tint) * r.uniform(.8, 1.15), 4, sway=[0, .15, .5, .9])
        k = 13; t = r.uniform(.5, 1, k); P = np.array([np.array(pts[1]) * (1 - (u - .4) / .6) + np.array(pts[3]) * ((u - .4) / .6) for u in t]) + r.normal(size=(k, 3)) * [.5, .25, .5]; cards(g, P, nrm((P - [x, hh * .6, z]) * [1, .5, 1] + [0, .6, 0]), 1.25, 'bamboo', leaf, np.clip(.5 + .5 * t, 0, 1), .8)


def bush(g, r=.7, cell='broad', tint=0x35602c, tip=0x86ad48, n=26, size=.7): blob(g, [0, r * .55, 0], [r, r * .75, r], n, size, cell, tint, tip, -.2, .25, .35)
def hydrangea(g, n=5, r=.6): P = np.stack([g.r.normal(size=n) * r * .5, np.zeros(n), g.r.normal(size=n) * r * .5], 1); cards(g, P, [0, .8, .5], .95, 'hydrangea', 0xffffff, .9, .18, [0, 1, 0], base=True, vary=.10)
def lilies(g, P, size=.62, sway=.5): P = np.asarray(P); n = len(P); cards(g, P, nrm(g.r.normal(size=(n, 3)) * .3 + [0, 1, 0]), size, 'lily', 0xffffff, 1., sway, [0, 1, 0], base=True, vary=.08)


# ---------------------------------------------------------------- stone
def torii(g, w=4.2, h=4.6, tint=RED, layer='planks', stone=False, r=None):
    """Two leaning pillars, a tie beam and the great lintel that lifts at its ends."""
    r = r or w * .052; t = STONE if stone else tint; ly = 'rock' if stone else layer; H = h * .80
    for s in (-1, 1):
        g.tube([[s * w * .5, 0, 0], [s * w * .485, H * .5, 0], [s * w * .455, H, 0]], [r * 1.12, r, r * .92], 14, ly, t, 3); g.lathe([(0, .42), (r * 1.38, .42), (r * 1.5, .36), (r * 1.55, 0)], (s * w * .5, 0, 0), 14, 'rock' if stone else 'metal', STONE if stone else 0x1c1c24); g.box(r * 2.6, r * .7, r * 2.6, (s * w * .455, H - .02, 0), ly, t, .02)
    with g.mode('over'):
        g.box(w * 1.16, r * 1.7, r * 1.15, (0, H * .80, 0), ly, t, .02)
        def bar(y, W, hh, d, lift, tn, l, ov=0.):
            n = 13; u = np.linspace(-1, 1, n); yy = y + lift * np.abs(u) ** 2.4; x = u * W / 2; sec = [(-d / 2, 0), (d / 2, 0), (d / 2 + ov, hh), (-d / 2 - ov, hh), (-d / 2, 0)]; V = np.array([[(x[i] + np.sign(u[i]) * abs(u[i]) ** 8 * sy * .35, yy[i] + sy, sz) for i in range(n)] for sz, sy in sec]); 
            for a, b in zip(range(4), range(1, 5)): g.grid(np.stack([V[a], V[b]]), None, l, tn, flip=False)
            for e in (0, -1): q = V[:4, e]; g.mesh(np.concatenate([q, q]), [[0, 1, 2], [0, 2, 3]] if e == 0 else [[0, 2, 1], [0, 3, 2]], np.zeros((8, 2)), l, tn)
        bar(H + r * .6, w * 1.30, r * 1.6, r * 1.9, h * .035, t, ly); bar(H + r * 2.2, w * 1.40, r * 1.5, r * 2.3, h * .045, t if stone else 0x23242e, ly if stone else 'metal', r * .25); g.box(r * 2.4, H * .20 - r * 1.0, r * .9, (0, H * .80 + r * 1.6, 0), ly, t if stone else 0x23242e, .015); g.box(r * 1.9, H * .20 - r * 1.8, r * .3, (0, H * .80 + r * 2.0, r * .5), 'metal', 0xc9a24a, .01) if not stone else None


def shimenawa(g, w, r=.11, sag=.25, n=5):
    """Twisted straw rope with paper streamers."""
    t = np.linspace(-1, 1, 25); C = np.stack([t * w / 2, -sag * (1 - t * t), 0 * t], 1); k = np.sin((t + 1) / 2 * np.pi) ** .5 * .75 + .3
    with g.mode('over'):
        for s in range(3): a = t * w * 3.2 + s * TAU / 3; g.tube(C + np.stack([0 * t, np.cos(a), np.sin(a)], 1) * (r * .55 * k)[:, None], r * .62 * k, 7, 'thatch', ROPE, 2, sway=.05)
        for i in range(n):
            u = -1 + 2 * (i + .5) / n; x, y = u * w / 2, -sag * (1 - u * u); V = []; 
            for j in range(5): dx = (.07 if j % 2 else -.02); V += [[(x - .075 + dx, y - .06 - j * .13, .02 * (-1) ** j), (x + .075 + dx, y - .06 - j * .13 + .03, .02 * (-1) ** j)]]
            g.grid(np.array(V), None, 'plaster', 0xf4f0e8, two=True, sway=np.repeat(np.linspace(.1, .9, 5), 2))
            g.tube([[x + .28, y, 0], [x + .28, y - .25, 0], [x + .28, y - .42, 0]], [.02, .035, .055], 6, 'thatch', ROPE, 2, sway=[0, .2, .5])


def toro(g, h=1.9, lit=True, col=0xffb468, tint=0x8a8d94):
    """Stone lantern."""
    k = h / 1.9; L = 'rock'; g.lathe([(0, .24), (.30, .24), (.38, .16), (.42, .0)], (0, 0, 0), 6, L, tint, flat=True, uvk=.6)
    with g.at(k=k):
        g.lathe([(0, .95), (.12, .95), (.125, .85), (.155, .82), (.155, .76), (.125, .73), (.135, .30), (.21, .24), (.21, .2)], n=12, layer=L, tint=tint); g.lathe([(0, 1.12), (.31, 1.12), (.33, 1.08), (.26, 1.0), (.14, .94)], n=6, layer=L, tint=tint, flat=True)
        for i in range(6): a = i * TAU / 6 + TAU / 12; g.box(.055, .30, .055, (np.sin(a) * .215, 1.12, np.cos(a) * .215), L, tint, .01, rot=ry(a))
        if lit: g.lathe([(.15, 1.41), (.165, 1.27), (.15, 1.13)], n=8, layer='plaster', tint=PAPER if col == 0xffb468 else col, glow=1.); lamp(g, 0, 1.3, 0, col, 3.2, 7)
        g.lathe([(0, 1.66), (.07, 1.66), (.13, 1.58), (.30, 1.50), (.46, 1.42), (.47, 1.38), (.2, 1.40), (0, 1.41)], n=6, layer=L, tint=tint, flat=True); g.lathe([(0, 1.90), (.035, 1.87), (.085, 1.77), (.095, 1.71), (.06, 1.66), (.1, 1.64)], n=10, layer=L, tint=tint)


def steps(g, w, rise, run, n, tint=STONE, layer='masonry', cheeks=True):
    """Stairs climbing toward -z. Origin at the foot; returns the top (y, z)."""
    for i in range(n): g.box(w, rise + .4, run + .06, (g.r.uniform(-.02, .02), i * rise - .4, -(i + .5) * run), 'rock', rgb(tint) * g.r.uniform(.90, 1.08), .035, wob=.012, seg=.8)
    g.box(w * .98, .6, n * run, (0, -.7, -n * run / 2), 'masonry', tint, .02) if n < 2 else None; a = np.arctan2(rise, run); L = np.hypot(n * rise, n * run)
    if cheeks:
        for s in (-1, 1): g.box(.42, L + .3, .62, (s * (w / 2 + .20), -.30, .1), 'masonry', rgb(tint) * .92, .05, rot=rx(-(np.pi / 2 - a)), wob=.02, seg=1.)
    return n * rise, -n * run


def wall(g, L, h=1.6, d=.9, tint=0x868a92, batter=.12, cap=True):
    """Dry stone wall (ishigaki) along x."""
    n = max(2, int(L / 1.)); m = 4; u, v = np.meshgrid(np.linspace(-L / 2, L / 2, n + 1), np.linspace(0, 1, m + 1))
    for s in (1, -1): z = s * (d / 2 + batter * (1 - v) * h + .045 * NZ(np.stack([u, v * h, u * 0 + s * 5], -1), 1.1, 2)); g.grid(np.stack([u, v * h - .05, z], -1), np.stack([u, v * h], -1) / SC['masonry'], 'masonry', tint, flip=s > 0)
    for s in (1, -1): g.grid(np.array([[[s * L / 2, -.05, s * (d / 2 + batter * h)], [s * L / 2, -.05, -s * (d / 2 + batter * h)]], [[s * L / 2, h, s * d / 2], [s * L / 2, h, -s * d / 2]]]), None, 'masonry', tint, flip=True)
    if cap:
        x = -L / 2
        while x < L / 2 - .1: w = min(g.r.uniform(.7, 1.3), L / 2 - x); g.box(w - .02, .16, d + .1, (x + w / 2, h - .03, 0), 'rock', rgb(tint) * g.r.uniform(.95, 1.12), .035, wob=.012); x += w


def jizo(g, k=1., bib=0xc0392b, tint=0x9a9da2):
    """A little stone guardian with a red bib and cap."""
    with g.at(k=k): g.lathe([(0, .10), (.17, .10), (.19, .02), (.19, 0)], n=10, layer='rock', tint=tint); g.lathe([(0, .60), (.09, .59), (.145, .50), (.155, .36), (.17, .12), (.15, .08)], n=12, layer='rock', tint=tint); g.lathe([(0, .90), (.07, .885), (.118, .82), (.125, .74), (.095, .645), (.05, .60)], n=14, layer='rock', tint=tint); g.lathe([(.05, .645), (.125, .58), (.168, .46), (.172, .43)], n=12, layer='cloth', tint=bib); g.lathe([(0, .925), (.08, .905), (.130, .83), (.133, .79)], n=12, layer='cloth', tint=bib)


# ---------------------------------------------------------------- light and small things
def chochin(g, y=0., r=.20, h=.5, tint=0xff9a58, col=0xff9a50, pw=3.2, rad=7., light=True, band=None):
    """Paper lantern hanging from the origin."""
    n = 11; t = np.linspace(0, 1, n * 2 + 1); pr = [(r * (np.sin(np.pi * (.12 + .76 * u)) ** .6) * (1 - .045 * (i % 2)), y - .10 - h * u) for i, u in enumerate(t)]
    with g.mode('over'):
        g.lathe(pr, n=12, layer='plaster', tint=tint, glow=.95, sway=.12); q = pr[0][0]
        for yy in (y - .10, y - .10 - h - .05): g.lathe([(0, yy + .05), (q * 1.02, yy + .05), (q * 1.05, yy), (q * .9, yy - .01), (0, yy - .01)], n=12, layer='metal', tint=0x1a1618, sway=.12)
        g.tube([[0, y, 0], [0, y - .08, 0]], .008, 4, 'metal', 0x1a1618, 1)
        if band: g.lathe([(r * 1.02, y - .10 - h * .62), (r * 1.03, y - .10 - h * .5), (r * 1.02, y - .10 - h * .38)][::-1], n=12, layer='ceramic', tint=band, glow=.35, sway=.12)
    if light: lamp(g, 0, y - .10 - h * .5, 0, col, pw, rad)


def lantern_post(g, h=2.7, col=0xffa050, **k): g.box(.11, h, .11, layer='beam', tint=DARK, bev=.012); g.beam([-.05, h - .25, 0], [.62, h - .12, 0], .07, tint=DARK); g.box(.28, .3, .28, (0, -.05, 0), 'rock', STONE, .04); 
def rope_lights(g, p0, p1, n=6, sag=.6, tint=0xff9a58, col=0xff9a50, r=.16, every=2, pw=2.2):
    p0, p1 = np.array(p0, float), np.array(p1, float); t = np.linspace(0, 1, 13); C = p0 + (p1 - p0) * t[:, None] - np.array([0, sag * 4, 0]) * (t * (1 - t))[:, None]
    with g.mode('over'): g.tube(C, .014, 4, 'metal', 0x1a1618, 1, sway=.1)
    for i in range(n): u = (i + .5) / n; c = p0 + (p1 - p0) * u - np.array([0, sag * 4 * u * (1 - u), 0]); 
    for i in range(n):
        u = (i + .5) / n; c = p0 + (p1 - p0) * u - np.array([0, sag * 4 * u * (1 - u), 0])
        with g.at(*c): chochin(g, 0, r, r * 2.3, tint, col, pw * (every if i % every == 0 else 0), 6.5, i % every == 0)


def barrel(g, h=.8, r=.36, tint=0x8a6440): g.lathe([(0, h), (r * .9, h), (r * .92, h), (r * 1.02, h * .5), (r * .9, 0)], n=16, layer='planks', tint=tint); [g.lathe([(r * k + .012, h * v + .03), (r * k + .016, h * v), (r * k + .012, h * v - .03)], n=16, layer='thatch', tint=ROPE) for v, k in ((.84, .945), (.18, .955))]; g.box(.02, .02, .02, (0, h * .4, 0)) if False else None
def crate(g, w=.7, h=.55, d=.55, tint=0x94704a):
    g.box(w, h, d, layer='planks', tint=tint, bev=.015)
    for sx in (-1, 1): [g.box(.06, h + .02, .03, (sx * (w / 2 - .04), -.01, sz * d / 2), 'beam', DARK, .006) for sz in (-1, 1)]
def jar(g, h=.7, tint=0x5a4a44): g.lathe([(h * .26, h), (h * .30, h * .98), (h * .25, h * .90), (h * .42, h * .66), (h * .40, h * .4), (h * .24, 0)], n=16, layer='ceramic', tint=tint); g.lathe([(0, h * .93), (h * .26, h * .93)], n=12, layer='ceramic', tint=0x1a1414)
def sacks(g, n=3, tint=0xc0a878): [g.lathe([(0, .36), (.12, .35), (.24, .26), (.27, .13), (.2, 0)], (g.r.uniform(-.4, .4), 0 if i < 2 else .3, g.r.uniform(-.2, .2)), 10, 'thatch', tint, uvk=1.4) for i in range(n)]
def noren(g, w, h=.7, tint=0x2c3f78, n=3, crest=0xf0ead8):
    """Split shop curtain hung from the origin along x."""
    with g.mode('over'):
        g.beam([-w / 2 - .1, 0, 0], [w / 2 + .1, 0, 0], .035, tint=DARK)
        for i in range(n):
            x0, x1 = -w / 2 + w * i / n + .012, -w / 2 + w * (i + 1) / n - .012; u, v = np.meshgrid(np.linspace(x0, x1, 5), np.linspace(0, 1, 5)); z = .035 * np.sin(u * 9 + v * 2 + i) * v + .02; g.grid(np.stack([u, -v * h * (1 + .02 * np.sin(u * 7)), z], -1), None, 'cloth', tint, two=True, sway=v.ravel() * .55)
            if crest: a = np.linspace(0, TAU, 17); c = (x0 + x1) / 2; R = min((x1 - x0) * .26, h * .22); P = np.concatenate([[[c, -h * .5, .062]], np.stack([c + np.cos(a) * R, -h * .5 + np.sin(a) * R, 0 * a + .062], 1)]); g.mesh(P, np.array([[0, k, k + 1] for k in range(1, 17)]), None, 'cloth', crest, sway=.28)
def nobori(g, h=3.2, tint=0xb8372a, w=.55):
    """Festival banner on a pole."""
    g.tube([[0, 0, 0], [0, h * .5, 0], [.02, h, 0]], .024, 6, 'ceramic', 0xd8cfae, 2)
    with g.mode('over'): g.beam([0, h - .06, 0], [w, h - .06, 0], .025, tint=DARK); u, v = np.meshgrid(np.linspace(.03, w, 4), np.linspace(0, 1, 10)); g.grid(np.stack([u, h - .08 - v * h * .72, .06 * np.sin(v * 7 + u * 3)], -1), None, 'cloth', tint, two=True, sway=(u / w * .6 * (.3 + v)).ravel()); [g.box(.26, .20, .01, (w * .52, h - .5 - i * .36, .075), 'plaster', 0xf4ecd8, .004, sway=.4, wob=.02) for i in range(4)]
def fence(g, L, h=1.7, tint=WOOD, roof=True):
    n = max(1, round(L / 1.8)); s = L / n
    for i in range(n + 1): g.box(.12, h, .12, (-L / 2 + i * s, 0, 0), 'beam', DARK, .012)
    x = -L / 2
    while x < L / 2 - .05: w = min(g.r.uniform(.16, .26), L / 2 - x); g.box(w - .008, h - .16 + g.r.uniform(-.02, .02), .03, (x + w / 2, .04, .02), 'planks', rgb(tint) * g.r.uniform(.78, 1.1), .006, uvk=2, seg=9); x += w
    for y in (.35, h - .35): g.box(L, .07, .05, (0, y, -.02), 'beam', DARK, .008)
    if roof: 
        with g.mode('over'): [g.box(L + .16, .03, .30, (0, h - .02, s_ * .13), 'planks', rgb(tint) * .75, .008, rot=rx(s_ * .5), seg=2) for s_ in (-1, 1)]; g.box(L + .2, .07, .10, (0, h + .06, 0), 'beam', DARK, .012)
def railing(g, L, h=.85, tint=RED, n=None):
    n = n or max(1, round(L / 1.5)); s = L / n
    for i in range(n + 1): g.box(.13, h + .14, .13, (-L / 2 + i * s, 0, 0), 'planks', tint, .018); g.lathe([(0, .17), (.02, .14), (.062, .085), (.052, .03), (.07, 0)], (-L / 2 + i * s, h + .14, 0), 10, 'metal', 0xb98d3e)
    for y, t in ((h - .02, .085), (h * .52, .055), (h * .16, .055)): g.box(L, t, t, (0, y, 0), 'planks', tint, .012, seg=2)


# ---------------------------------------------------------------- roofs and houses
def roof(g, w, d, y, H=1.6, over=.65, eave=.7, sag=.30, lift=.10, tint=SLATE, ribs=.27, layer='kawara', rafters=True, thick=.13, wood=DARK, ridge=True, side=(1, -1), thatch=False):
    """Gabled roof, ridge along x, with a swayback curve and tiles you can count against the sky."""
    W = w / 2 + over; D = d / 2 + eave
    def S(u, v, s): e = np.abs(u); yy = y + H * ((1 - v) * (1 - sag) + sag * (1 - v) ** 2) + lift * e ** 3 * (.35 + .65 * v) + .012 * np.sin(u * 5 + v * 3); return np.stack([u * W, yy, s * v * D], -1)
    n = max(4, int(W * 1.1)); m = 6
    with g.mode('over'):
        for s in side:
            u, v = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(0, 1, m + 1)); P = S(u, v, s); sl = np.hypot(D, H); g.grid(P, np.stack([u * W, v * sl], -1) / SC[layer], layer, tint, flip=s < 0, vary=.03); B = P - [0, thick, 0]; g.grid(B, np.stack([v * sl, u * W], -1) / SC['planks'], 'planks', wood, flip=s > 0); g.grid(np.stack([P[-1], B[-1]]), None, layer if thatch else 'beam', rgb(tint) * .8 if thatch else rgb(wood) * 1.1, flip=s < 0)
            for e, i in ((-1, 0), (1, -1)): g.grid(np.stack([P[:, i], B[:, i] - [0, .10, 0]]), None, 'beam', rgb(wood) * 1.15, flip=(e * s > 0)); 
            if ribs:
                k = int(2 * W / ribs); th = np.linspace(-.15, np.pi + .15, 5); vv = np.linspace(0, 1, m + 1)
                for i in range(k + 1):
                    uu = -1 + 2 * i / k; C = S(np.full(m + 1, uu * .995), vv, s); r = .052 if 0 < i < k else .075; V = C[:, None] + np.stack([np.cos(th) * r, np.sin(th) * r, 0 * th], -1)[None]; V[-1, :, 2] += s * .02; g.grid(V, np.stack(np.broadcast_arrays(th[None] * .06, vv[:, None] * sl), -1) / SC['barrel'], 'barrel', rgb(tint) * g.r.uniform(.92, 1.10), flip=s > 0); c = C[-1]; a = np.linspace(0, TAU, 9); g.mesh(np.concatenate([[c + [0, .0, s * .03]], c + np.stack([np.cos(a) * r * 1.25, np.sin(a) * r * 1.25, 0 * a + s * .03], 1)]), np.array([[0, j, j + 1] if s > 0 else [0, j + 1, j] for j in range(1, 9)]), None, 'ceramic', rgb(tint) * .85)
            if rafters:
                for x in np.linspace(-W * .96, W * .96, max(3, int(W * 2 / .5))): a, b = S(np.array(x / W), np.array(.45), s) - [0, thick + .05, 0], S(np.array(x / W), np.array(.975), s) - [0, thick + .05, 0]; g.beam(a, b, .06, .08, tint=wood, bev=.002, seg=9)
        if ridge:
            u = np.linspace(-1, 1, n + 1); C = S(u, 0 * u, 1); hh = .26 if not thatch else .2; sec = [(-.15, -.06), (-.13, hh * .7), (-.07, hh), (.07, hh), (.13, hh * .7), (.15, -.06)]; V = np.array([[c + [0, b, a] for c in C] for a, b in sec]); g.grid(V, None, 'ceramic' if not thatch else 'bark', rgb(tint) * .82 if not thatch else wood, flip=True)
            for e in (0, -1): c = C[e]; x = 1 if e else -1; g.box(.10, hh + .22, .42, (c[0] + x * .03, c[1] - .12, 0), 'ceramic' if not thatch else 'beam', rgb(tint) * .75 if not thatch else wood, .03); g.lathe([(0, .05), (.10, .04), (.13, 0)], (c[0] + x * .08, c[1] + .10, 0), 10, 'ceramic', rgb(tint) * .9, rot=rz(-x * np.pi / 2)) if not thatch else None
    return S


def washi(g, w, h, z, tint, lit, nx, ny, draws=4, both=False, at=None):
    """Paper with a lamp somewhere behind it: nearly white where the lamp stands, sinking into amber toward the edges, darkest in the corners.
    `at` = (x, y, reach, rest): a room with only one small light in it, and how much is left of it at the far end."""
    if at: nx, ny = 14, 9
    back = own(g, w, h, draws=draws); r = g.r; lit = lit * r.uniform(.78, 1.); cx, cy = r.uniform(-.24, .24) * w, r.uniform(.42, .66) * h; X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1), np.linspace(h, 0, ny + 1)); k = np.exp(-1.25 * (((X - cx) / (w * .60)) ** 2 + ((Y - cy) / (h * .58)) ** 2)) * (1 - .22 * (np.abs(X) / (w / 2)) ** 6) * (1 - .22 * (np.abs(Y / h - .5) * 2) ** 6); rest = .52
    if at: k = np.exp(-(((X - at[0]) / at[2]) ** 2 + ((Y - at[1]) / at[2]) ** 2)); rest = at[3]
    g.grid(np.stack([X, Y, 0 * X + z], -1), None, 'cloth', (rgb(tint) * (np.array([1., .74, .46]) * (1 - k[..., None]) + np.array([1., 1.02, 1.08]) * k[..., None])).reshape(-1, 3).clip(0, 1), glow=(lit * (rest + (1 - rest) * k)).ravel(), vary=.03, two=False)
    if both: g.grid(np.stack([X, Y, 0 * X + z - .015], -1), None, 'cloth', rgb(0xf0dcb4), glow=(lit * .55 * (.6 + .4 * k)).ravel(), vary=.03, flip=True)
    back()
def shoji(g, w, h, lit=.8, tint=0xffd9a0, nx=3, ny=5, d=.035, frame=DARK, dark=0x2a2c3a, both=False, at=None):
    """Paper screen; lit from behind when someone is home."""
    if lit: washi(g, w, h, .008, tint, lit, nx, ny, both=both, at=at)
    else: g.r.uniform(); g.box(w, h, .015, (0, 0, 0), 'plaster', dark, .002, seg=.5, vary=.1)
    for i in range(nx + 1): g.box(.026 if 0 < i < nx else .05, h, d, (-w / 2 + w * i / nx, 0, .012), 'beam', frame, .002, seg=9)
    for j in range(ny + 1): g.box(w, .022 if 0 < j < ny else .05, d * .9, (0, (h - .03) * j / ny, .012), 'beam', frame, .002, seg=9)
def lattice(g, w, h, gap=.085, tint=DARK, lit=.7, col=0xffc888):
    n = int(w / gap); washi(g, w, h, -.043, col, lit, 2, 3, 3) if lit else g.box(w, h, .012, (0, 0, -.05), 'plaster', 0x141620, .002, seg=.5)
    for i in range(n + 1): g.box(.032, h, .045, (-w / 2 + w * i / n, 0, 0), 'beam', tint, .002, seg=9)
    for y in (0, h * .5, h - .05): g.box(w, .05, .055, (0, y, 0), 'beam', tint, .006, seg=9)


def machiya(g, w=6., d=6., floors=2, tint=WOOD, plaster=PLASTER, roof_t=SLATE, lit=.8, sign=None, cloth=0x2c3f78, core=True, h1=2.6, h2=2.1, lamps=True, back=True, seed=None, wait=None):
    """A merchant's house: lattice and paper below, plaster above, tiled eaves over the street. Front +z. `wait`: the z (in the world) of the one window where somebody waits up."""
    r = g.r; g.box(w + .2, .5, d + .2, (0, -.2, 0), 'masonry', 0x7c7f88, .03); n = max(2, round(w / 1.9)); s = w / n; zf = d / 2; H = .3 + h1 + (h2 if floors > 1 else 0)
    if core: g.box(w - .16, H - .1, d - .16, (0, .1, 0), 'plaster', rgb(plaster) * .85, .01, seg=1.2)
    for z in ((zf, -zf) if back else (zf,)):
        for i in range(n + 1): g.box(.16, H, .16, (-w / 2 + i * s, .1, z), 'beam', DARK, .014)
        for y in (.3, .3 + h1 - .16) + ((H - .12,) if floors > 1 else ()): g.box(w, .16, .14, (0, y, z), 'beam', DARK, .014)
    for x in (-w / 2, w / 2):
        for z in np.linspace(-zf, zf, 4): g.box(.14, H, .14, (x, .1, z), 'beam', DARK, .012)
        for y in (.3 + h1 - .16, H - .1): g.box(.12, .15, d, (x, y, 0), 'beam', DARK, .012)
        with g.at(x + np.sign(x) * .0, .32, 0, np.pi / 2 * np.sign(x)): k = 0; q = -zf + .1; g.box(d - .16, 1.0, .05, (0, 0, .0), 'planks', rgb(tint) * .72, .01, seg=9)
    door = int(r.integers(0, n))
    for i in range(n):
        x = -w / 2 + (i + .5) * s; b = s - .18
        with g.at(x, .46, zf - .02):
            if i == door: shoji(g, b, h1 - .42, lit * .9, nx=4, ny=6); 
            elif r.uniform() < .62: lattice(g, b, h1 - .9, lit=lit * r.choice([1, 1, .0]) * .8); g.box(b, .1, .1, (0, h1 - .88, 0), 'beam', DARK, .01)
            else: g.box(b, .8, .05, (0, 0, .0), 'planks', rgb(tint) * r.uniform(.7, 1), .01); [None for _ in [0]]; g_ = g.at(0, .84, 0); g_.__enter__(); one = wait is not None and abs(g.world([0, 0, 0])[2] - wait) < .2; shoji(g, b, h1 - 1.3, lit * r.choice([1, 0]), ny=3, at=(-.62, .20, .62, .24) if one else None); waiting(g, b, h1 - 1.3) if one else None; g_.__exit__()
        if i == door and cloth:
            with g.at(x, .3 + h1 - .2, zf + .12): noren(g, b, .75, cloth)
        if floors > 1:
            with g.at(x, .3 + h1 + .55, zf - .03):
                if r.uniform() < .7: lattice(g, b * .8, h2 - 1.0, .10, lit=lit * r.choice([1, .0, .6]))
    if floors > 1:
        g_ = g.at(0, 0, zf - .05); g_.__enter__(); roof(g, w, .1, .3 + h1 - .02, .42, .25, 1.05, .1, .04, roof_t, side=(1,), ridge=False); g_.__exit__()
    with g.at(0, 0, 0):
        roof(g, w, d, H + .02, d * .27, tint=roof_t)
        for x in (-1, 1): t = [[x * (w / 2 - .03), H - .02, zf], [x * (w / 2 - .03), H - .02, -zf], [x * (w / 2 - .03), H + d * .25, 0]]; g.mesh(np.array(t), [[0, 1, 2]] if x > 0 else [[1, 0, 2]], np.array(t)[:, [2, 1]] / 2.6, 'plaster', plaster, two=True)
    if lamps:
        for x in ((-w / 2 + (door + .5) * s - s * .62), (-w / 2 + (door + .5) * s + s * .62)):
            if abs(x) < w / 2 + .1 and lit:
                with g.at(x, .3 + h1 - .28, zf + .42): chochin(g, 0, .17, .42, 0xffa05c if not sign else sign, 0xff9c50, 3.0, 7.5, light=x < (-w / 2 + (door + .5) * s) or door == 0)
    if lit: lamp(g, -w / 2 + (door + .5) * s, 1.3, zf + .7, 0xffb468, 1.8, 6)


def minka(g, w=8., d=6., lit=.8, h=2.4, thatch=0x8d7a52, back=True):
    """Farmhouse with a deep thatched roof and a veranda."""
    g.box(w, .45, d, (0, -.05, 0), 'planks', 0x6a4c36, .02); zf = d / 2; g.box(w - .5, h, d - 1.6, (0, .4, -.5), 'plaster', 0xcbbd9f, .01, seg=1.); n = round(w / 1.9); s = (w - .5) / n
    for i in range(n + 1): g.box(.17, h + .1, .17, (-w / 2 + .25 + i * s, .35, zf - 1.3), 'beam', DARK, .015); g.box(.14, h + .2, .14, (-w / 2 + .25 + i * s, .1, zf - .1), 'beam', DARK, .015)
    for i in range(n):
        with g.at(-w / 2 + .25 + (i + .5) * s, .42, zf - 1.27): shoji(g, s - .18, h - .5, lit * g.r.choice([1, 1, .6]), nx=3, ny=5)
    g.box(w - .3, .16, .16, (0, h + .3, zf - 1.3), 'beam', DARK, .015); g.box(w, .14, .14, (0, h + .3, zf - .1), 'beam', DARK, .015); g.box(1.4, .22, .5, (0, -.0, zf + .35), 'rock', STONE, .04)
    roof(g, w, d, h + .42, d * .52, .55, .7, .12, .06, thatch, 0, 'thatch', thick=.34, thatch=True); [g.beam([x, h + .42 + d * .52 + .1, -.5], [x, h + .42 + d * .52 + .1, .5], .1, tint=DARK) for x in np.linspace(-w * .42, w * .42, 6)]
    for x in (-1, 1): t = [[x * (w / 2 - .22), h + .3, zf - .4], [x * (w / 2 - .22), h + .3, -zf + .1], [x * (w / 2 - .22), h + .4 + d * .48, 0]]; g.mesh(np.array(t), [[0, 1, 2]] if x > 0 else [[1, 0, 2]], np.array(t)[:, [2, 1]] / 2.6, 'plaster', 0xcbbd9f, two=True)
    if lit: lamp(g, 0, 1.6, zf + .2, 0xffb468, 4.5, 9)


def shrine(g, w=8., d=6.5, lit=1., tint=RED, h=3., base=1.):
    """Hall of worship: raised floor, red pillars, a great curved roof with crossed finials."""
    zf = d / 2; g.box(w + 2.4, base, d + 2.4, (0, -.0, 0), 'masonry', 0x858992, .05); g.box(w + 1.6, .16, d + 1.6, (0, base, 0), 'planks', 0x7a5236, .02, seg=2); n = 4; Y = base + .16
    for i in range(n + 1):
        for z in (zf, zf - 1.8, -zf): x = -w / 2 + w * i / n; g.lathe([(.17, h), (.18, 0)], (x, Y, z), 12, 'planks', tint); g.box(.52, .14, .3, (x, Y + h - .12, z), 'planks', tint, .02); g.box(.8, .12, .22, (x, Y + h + .02, z), 'planks', 0xd8b45a if z == zf else tint, .02)
    g.box(w - .2, h, d - 2., (0, Y, -.9), 'plaster', 0xe2d6bd, .01, seg=1.)
    for i in range(n):
        with g.at(-w / 2 + w * (i + .5) / n, Y + .1, zf - 1.86): shoji(g, w / n - .42, h - .7, lit, 0xffcf90, 3, 5, frame=0x8a2a20)
    for z in (zf, zf - 1.8): g.box(w + .5, .22, .2, (0, Y + h - .32, z), 'planks', tint, .02); 
    with g.at(0, Y + h - .42, zf + .06): shimenawa(g, w * .62, .13, .32, 5)
    with g.at(0, Y + h + .1, 0): roof(g, w, d, 0, d * .42, 1.1, 1.5, .42, .42, 0x3c4a50, .3)
    ry_ = Y + h + .1 + d * .42
    with g.mode('over'):
        for x in (-w / 2 - .6, w / 2 + .6): [g.beam([x, ry_ - .3, s * .55], [x, ry_ + 1.25, -s * .55], .13, .2, 'planks', 0xc9a24a) for s in (-1, 1)]
        for x in np.linspace(-w * .36, w * .36, 5): g.lathe([(0, .52), (.10, .48), (.14, 0), (.10, -.48), (0, -.52)], (x, ry_ + .42, 0), 10, 'planks', tint, rot=rx(np.pi / 2))
        for x in (-1, 1): t = [[x * (w / 2 + .2), Y + h, zf], [x * (w / 2 + .2), Y + h, -zf], [x * (w / 2 + .2), Y + h + d * .40, 0]]; g.mesh(np.array(t), [[0, 1, 2]] if x > 0 else [[1, 0, 2]], np.array(t)[:, [2, 1]] / 2.6, 'plaster', 0xe2d6bd, two=True); g.box(.12, .5, .5, (x * (w / 2 + 1.12), Y + h + d * .30, 0), 'metal', 0xd8b45a, .05, rot=rx(np.pi / 4))
    with g.at(0, 0, zf + 1.2): steps(g, 3.2, base / 5 + .03, .34, 5) if False else None
    for i in range(5): g.box(3.4, .24, .38, (0, (4 - i) * (Y / 5), zf + 1.35 + i * .36), 'planks', 0x7a5236, .02)
    g.box(1.7, .8, .7, (0, Y, zf + .15), 'planks', 0x6a4632, .02); [g.box(.06, .05, .72, (x, Y + .8, zf + .15), 'beam', DARK, .008) for x in np.linspace(-.75, .75, 9)]
    with g.at(0, Y + h - .5, zf + .35): g.lathe([(0, .06), (.12, .05), (.2, -.04), (.21, -.12), (.12, -.24), (0, -.27)][::1], n=14, layer='metal', tint=0xd8b45a); g.tube([[0, -.2, 0], [.03, -1.0, .02], [0, -1.75, 0]], [.05, .055, .06], 8, 'thatch', 0xc8442e, 3, sway=[0, .2, .6])
    if lit:
        for x in (-w * .3, w * .3):
            with g.at(x, Y + h - .35, zf + .5): chochin(g, 0, .34, .85, 0xffb070, 0xffa050, 6., 11)
        lamp(g, 0, Y + 1.4, zf - 1., 0xffb468, 5, 9)


def stall(g, w=2.6, cloth=(0xc8372c, 0xf2e8d0), goods='mask', col=0xffa858):
    """Festival stall with a striped awning."""
    d = 1.5
    for x in (-w / 2, w / 2): [g.box(.08, 2.3 if z > 0 else 2.6, .08, (x, 0, z), 'beam', WOOD, .01) for z in (-d / 2, d / 2)]
    g.box(w, .06, .7, (0, .86, d / 2 - .3), 'planks', 0xa87c50, .012); g.box(w - .04, .82, .04, (0, .04, d / 2 - .02), 'planks', 0x8a5a3a, .01); n = 8
    with g.mode('over'):
        for i in range(n): x0, x1 = -w / 2 - .15 + (w + .3) * i / n, -w / 2 - .15 + (w + .3) * (i + 1) / n; V = np.array([[[x0, 2.68, -d / 2 - .1], [x1, 2.68, -d / 2 - .1]], [[x0, 2.45, .1], [x1, 2.45, .1]], [[x0, 2.24, d / 2 + .4], [x1, 2.24, d / 2 + .4]], [[x0, 1.98, d / 2 + .44], [x1, 1.98, d / 2 + .44]], ]); g.grid(V, None, 'cloth', cloth[i % 2], two=True, sway=np.repeat([0, .02, .06, .3], 2))
        for x in (-w * .36, w * .36):
            with g.at(x, 2.2, d / 2 + .2): chochin(g, 0, .15, .36, 0xffa860, col, 2.6, 6.5, light=x < 0)
    lamp(g, 0, 1.7, .1, 0xffc078, 2.4, 5); r = g.r
    if goods == 'mask':
        g.box(w - .2, 1.2, .03, (0, 1.0, -d / 2 + .1), 'planks', 0x5a3a2a, .01)
        for i in range(12): x, y = -w * .38 + (i % 6) * w * .15, 1.3 + (i // 6) * .42; c = [0xf4ece0, 0xd8443a, 0x3a3f5a, 0xf0c060][int(r.integers(0, 4))]; g.lathe([(0, .055), (.07, .045), (.115, .01), (.12, 0)], (x, y, -d / 2 + .13), 10, 'ceramic', c, rot=rx(np.pi / 2)); [g.lathe([(0, .10), (.03, .02), (.035, 0)], (x + s * .07, y + .09, -d / 2 + .15), 5, 'ceramic', c) for s in (-1, 1)]; [g.box(.035, .012, .01, (x + s * .045, y + .01, -d / 2 + .185), 'metal', 0x1a1014, .002) for s in (-1, 1)]
    elif goods == 'fruit':
        for i in range(26): g.lathe([(0, .075), (.05, .06), (.072, 0), (.05, -.05), (0, -.06)], (r.uniform(-w * .42, w * .42), .99 + r.uniform(0, .06), d / 2 - .3 + r.uniform(-.22, .22)), 8, 'ceramic', [0xe8642c, 0xd8322a, 0xf0b040][int(r.integers(0, 3))])
    else:
        for i in range(9): x = -w * .4 + i * w * .1; g.tube([[x, .92, d / 2 - .3], [x, 1.25, d / 2 - .3]], .008, 4, 'beam', 0xd8c090, 1); g.lathe([(0, .09), (.05, .07), (.06, 0), (.04, -.06), (0, -.07)], (x, 1.27, d / 2 - .3), 8, 'ceramic', [0xf6a0b8, 0xf6f0e8, 0x9cc870][i % 3])


def bridge(g, L=12., w=3.2, rise=1.1, tint=RED, rail=True, n=None):
    """Arched bridge along z, centred."""
    n = n or int(L / .32); f = lambda t: rise * (1 - (2 * t - 1) ** 2)
    for i in range(n): t = (i + .5) / n; a = np.arctan2(f(t + .01) - f(t - .01), .02 * L); g.box(w + g.r.uniform(-.03, .03), .09, L / n - .012, (0, f(t) - .09, L * (t - .5)), 'planks', rgb(WOOD) * g.r.uniform(.85, 1.15), .012, rot=rx(-a), seg=9)
    m = 9
    for s in (-1, 1):
        for i in range(m): a, b = i / m, (i + 1) / m; g.beam([s * w * .42, f(a) - .28, L * (a - .5)], [s * w * .42, f(b) - .28, L * (b - .5)], .2, .3, 'planks', tint)
        if rail:
            k = 7
            for i in range(k + 1): t = i / k; g.box(.14, 1.1, .14, (s * w * .47, f(t) - .05, L * (t - .5)), 'planks', tint, .018); g.lathe([(0, .19), (.02, .16), (.07, .09), (.055, .03), (.08, 0)], (s * w * .47, f(t) + 1.05, L * (t - .5)), 10, 'metal', 0xb98d3e)
            for yy, th in ((.92, .09), (.52, .06), (.2, .06)): [g.beam([s * w * .47, f(i / 14) + yy, L * (i / 14 - .5)], [s * w * .47, f((i + 1) / 14) + yy, L * ((i + 1) / 14 - .5)], th, layer='planks', tint=tint, bev=.008) for i in range(14)]
    for t in (.24, .76): [g.box(.26, 3.2, .26, (s * w * .4, f(t) - 3.4, L * (t - .5)), 'beam', DARK, .02) for s in (-1, 1)]; g.box(w, .2, .2, (0, f(t) - .62, L * (t - .5)), 'beam', DARK, .02)


def well(g): g.lathe([(.55, .8), (.72, .8), (.74, .74), (.76, 0)], n=16, layer='masonry', tint=0x868a92); g.lathe([(.55, .8), (.53, .1)][::-1], n=16, layer='masonry', tint=0x4a4e58); g.lathe([(0, .3), (.55, .3)], n=12, layer='metal', tint=0x101622); [g.box(.13, 2.3, .13, (x, 0, 0), 'beam', DARK, .014) for x in (-.8, .8)]; g.box(1.9, .13, .13, (0, 2.05, 0), 'beam', DARK, .014); g.st.append(g.st[-1]); roof(g, 1.4, .8, 2.3, .5, .3, .35, .2, .05, 0x7a5236, 0, 'planks', rafters=False, thick=.05); g.st.pop(); g.tube([[0, 2.0, .0], [0, .9, 0]], .018, 5, 'thatch', ROPE, 1); g.lathe([(.16, .26), (.14, 0), (0, 0)], (0, .72, 0), 10, 'planks', 0x8a6440)
def grave(g, h=1.3, tint=0x868a92, tilt=0.):
    with g.at(roll=tilt): g.box(.9, .2, .9, (0, -.05, 0), 'rock', tint, .03); g.box(.62, .25, .62, (0, .15, 0), 'rock', tint, .03); g.box(.36, h - .4, .34, (0, .4, 0), 'rock', rgb(tint) * 1.05, .03, wob=.006); g.box(.03, h * .4, .01, (0, .55, .172), 'metal', 0x2a2c34, .003); [g.lathe([(.045, .2), (.05, .1), (.035, 0)], (s * .24, .4, .24), 8, 'ceramic', 0x6a7480) for s in (-1, 1)]
def kite(g, s=1.):
    """A boy's kite: paper on two sticks, a red sun painted on it by hand, and a tail of knotted rags for the wind to play with. Its foot is the origin, its face looks to +z."""
    H, W, k = .74 * s, .29 * s, .64; hw = lambda v: np.where(v < k, v / k, (1 - v) / (1 - k)) * W; bow = lambda x, v: .16 * s * (hw(v) ** 2 - x ** 2) / (W + 1e-6) * .9
    with g.mode('over'):
        for v0, v1, c in ((0., .24, 0x2f5cae), (.24, .28, 0xf6ecd4), (.28, .32, 0x2f5cae), (.32, .64, 0xf3e6c8), (.64, 1., 0xf3e6c8)):
            u, v = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(v0, v1, 5)); x = u * hw(v); g.grid(np.stack([x, v * H, bow(x, v)], -1), None, 'cloth', c, two=True, vary=.02)
        a = np.linspace(0, TAU, 25)[:-1]; R = .098 * s * (1 + .035 * np.sin(a * 3 + 1)); P = np.concatenate([[[0, .49, 0]], np.stack([np.cos(a) * R, .49 + np.sin(a) * R / H, 0 * a], 1)]); P[:, 2] = bow(P[:, 0], P[:, 1]) + .007; P[:, 1] *= H; i = np.arange(24); g.mesh(P, np.stack([0 * i, i + 1, (i + 1) % 24 + 1], 1), None, 'cloth', 0xd23a24, vary=.02)
        g.tube([[0, -.012, -.006], [0, H * .5, .004], [0, H + .012, -.006]], .0065 * s, 5, 'planks', 0xb98a4a, 2); g.tube([[-W, k * H, -.006], [0, k * H, .030 * s], [W, k * H, -.006]], .006 * s, 5, 'planks', 0xb98a4a, 3)
        t = np.linspace(0, 1, 15); C = np.stack([.20 * t + .055 * np.sin(t * 9.) * t, -.62 * t + .10 * t * t, .05 + .16 * t + .03 * np.sin(t * 7 + 1) * t], 1) * s; N = np.array([.55, .1, .8]); X = nrm(np.cross(np.gradient(C, axis=0), N)) * .013 * s; g.grid(np.stack([C - X, C + X], 1), None, 'cloth', 0xe8dcc0, two=True, sway=np.repeat(t ** 1.3 * .75, 2))
        for q, c in ((.22, 0xc8342a), (.44, 0x3a66b4), (.66, 0xe0a43a), (.88, 0xc8342a)):
            c0 = np.array([np.interp(q, t, C[:, m]) for m in range(3)]); w = q ** 1.3 * .75
            for e in (-1, 1): d = nrm(np.array([e * .9, .28, .2])) * .062 * s; h = np.array([-.25 * e, 1, 0.]) * .026 * s; g.grid(np.array([[c0 - h * .18, c0 + h * .18], [c0 + d * .6 - h * .8, c0 + d * .6 + h * .8], [c0 + d - h, c0 + d + h]]) + [0, 0, .004], None, 'cloth', c, two=True, sway=w)
def sotoba(g, h=1.8): g.box(.12, h, .02, (0, -.1, 0), 'planks', 0xb79a70, .004, rot=rz(g.r.normal() * .06)); [g.box(.05, .03, .004, (0, h * .4 + i * .13, .013), 'metal', 0x2a2420, .001) for i in range(6)]
def planted_sword(g, tilt=.2, L=1., wrap=0x3a3f52, cloth=None, yaw=None):
    """A sword left standing for somebody: a curved blade in the earth, guard, wrapped grip, sometimes a strip of cloth tied round it that the wind has not finished with."""
    r = g.r if yaw is None else np.random.default_rng(int(abs(yaw) * 1e5) + 7); a = r.uniform(0, TAU) if yaw is None else yaw; b = r.uniform(0, TAU); d = nrm(np.array([np.sin(a) * tilt, 1, np.cos(a) * tilt])); W = nrm(np.cross(d, [np.cos(b), 0, np.sin(b)])); N = np.cross(W, d); k = .055 * L
    t = np.linspace(0, 1, 6); top = L * .66; C = d * (-.12 + (top + .12) * t)[:, None] + W * (k * ((1 - t) ** 2 - 1))[:, None]; w = .036 + .010 * t
    for q in (-1, 1): e = C + W * (w * .5)[:, None]; m = C - W * (w * .16)[:, None] + N * q * .0062; u = C - W * (w * .5)[:, None] + N * q * .0030; g.grid(np.stack([e, m, u], 1), None, 'metal', 0xc2c8d4, flat=True, flip=q > 0)
    e = nrm(C[-1] - C[-2]); X = nrm(np.cross(e, [0, 0, 1.])); R = np.stack([X, e, np.cross(X, e)], 1); O = C[-1]; g.lathe([(0, .008), (.054, .006), (.054, -.006), (0, -.008)], O, 10, 'metal', 0x7a6438, rot=R); g.lathe([(.013, .004), (.024, .004), (.022, -.034), (.013, -.036)], O, 6, 'metal', 0xc89a48, rot=R)
    g.lathe([(0, .325), (.017, .322), (.020, .300), (.0175, .16), (.021, .035), (.021, .006)], O, 7, 'thatch', wrap, rot=R, uvk=3); g.lathe([(0, .330), (.021, .326), (.021, .300)], O, 7, 'metal', 0x4a4436, rot=R)
    if cloth:
        K = O + e * .075; g.lathe([(.017, .030), (.027, .022), (.028, -.016), (.018, -.026)], K, 7, 'cloth', cloth, rot=R); base = 2.3 + r.uniform(-.55, .55); v = np.linspace(0, 1, 8)
        for q, ln in ((-1, .56), (1, .40)):
            f = base + q * .28; D = np.array([np.cos(f), 0, np.sin(f)]); H = np.array([-D[2], 0, D[0]]); lift = r.uniform(.35, .75); P = K + D * (.022 + ln * lift * v ** 1.15)[:, None] - np.array([0, 1, 0]) * (ln * (1 - lift * .45) * v + .05 * v * v)[:, None] + H * (.045 * np.sin(4.4 * v + q + f) * v)[:, None]; G_ = nrm(np.gradient(P, axis=0)); B = nrm(np.cross(H, G_)); th = .5 * q + 1.5 * v * q; Wd = H * np.cos(th)[:, None] + B * np.sin(th)[:, None]; hw = (.016 + .018 * np.minimum(1, v * 3.5))[:, None]
            g.grid(np.stack([P - Wd * hw, P + Wd * hw], 1), None, 'cloth', cloth, two=True, sway=np.repeat(v * .75, 2))


def pole(g, h=7.2, arms=2, lamp_=True, wood=0x6a5a4c):
    g.tube([[0, -.2, 0], [.02, h * .5, 0], [0, h, 0]], [.15, .125, .10], 10, 'beam', wood, 2)
    with g.mode('over'):
        for i in range(arms): y = h - .4 - i * .6; g.box(1.5 - i * .3, .09, .09, (0, y, .08), 'beam', DARK, .01); [g.lathe([(0, .13), (.03, .12), (.045, .08), (.03, .05), (.045, .03), (.03, 0)], (x, y + .09, .08), 8, 'ceramic', 0xe6e8ea) for x in (-.6 + i * .12, .6 - i * .12)]
        if lamp_: g.beam([0, h * .62, 0], [0, h * .66, .75], .04, layer='metal', tint=0x3a3d44); g.lathe([(0, .10), (.05, .09), (.20, -.02), (.21, -.03), (.0, -.0)], (0, h * .66, .75), 12, 'metal', 0x3a5a4c); g.lathe([(0, -.13), (.05, -.10), (.06, -.04), (.04, 0)][::-1], (0, h * .66, .75), 8, 'plaster', 0xffe0a8, glow=1.); lamp(g, 0, h * .66 - .2, .75, 0xffd090, 5.5, 11)
def wires(g, p0, p1, sag=.6, n=2):
    for i in range(n): o = np.array([(i - (n - 1) / 2) * .9, 0, 0]); a, b = np.array(p0) + o, np.array(p1) + o; t = np.linspace(0, 1, 9)[:, None]; m = g.mode('over'); m.__enter__(); g.tube(a + (b - a) * t - np.array([0, sag * 4, 0]) * t * (1 - t), .012, 3, 'metal', 0x15161c, 1); m.__exit__()


def scatter(n, area, seed=0, keep=None, sep=0.):
    r = np.random.default_rng(seed); x0, z0, x1, z1 = area; out = []; i = 0
    while len(out) < n and i < n * 60:
        i += 1; p = np.array([r.uniform(x0, x1), r.uniform(z0, z1)])
        if keep is not None and not keep(p[0], p[1]): continue
        if sep and any(np.hypot(*(p - q)) < sep for q in out): continue
        out.append(p)
    return np.array(out)


def level(T, x, z, k=.5, e=.7): return abs(float(T.at(np.array(x + e), np.array(z))) - float(T.at(np.array(x - e), np.array(z)))) + abs(float(T.at(np.array(x), np.array(z + e))) - float(T.at(np.array(x), np.array(z - e)))) < k * 2 * e  # gentle enough for things to stand on
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def seg_d(X, Z, pts):
    """Distance to a polyline and how far along it: roads, rivers, ridges."""
    P = np.array(pts, float); best = np.full(np.shape(X), 1e9); s = np.zeros(np.shape(X)); L = 0
    for a, b in zip(P[:-1], P[1:]):
        d = b[:2] - a[:2]; l = np.hypot(*d); t = np.clip(((X - a[0]) * d[0] + (Z - a[1]) * d[1]) / l ** 2, 0, 1); q = np.hypot(X - a[0] - d[0] * t, Z - a[1] - d[1] * t); m = q < best; best = np.where(m, q, best); s = np.where(m, L + t * l, s); L += l
    return best, s


def kasa(g, r=.62, tint=0xb8372a, h=.0, tilt=0., yaw=0., glow=0., inner=0xd8c8a0, handle=True, sway=0.):
    """Open paper umbrella; the origin is where the handle ends."""
    with g.at(yaw=yaw, pitch=tilt):
        L = r * 1.45; pr = [(0, L), (.03, L - .005), (r * .5, L - r * .13), (r, L - r * .40)]; n = 16
        with g.mode('over'):
            # oiled paper over bamboo: a dark crown, the old white ring, a rim, and a fold at every rib
            nr = 12; e = .16; th = np.concatenate([[(i - e) * TAU / nr, i * TAU / nr, (i + e) * TAU / nr] for i in range(nr)] + [[TAU - e * TAU / nr]]); rib = np.concatenate([[0., 1., 0.]] * nr + [[0.]]); c0 = rgb(tint) if isinstance(tint, int) else np.asarray(tint, float); cream = rgb(0xf2e8d4); dark = c0 * .30
            rings = [(0, dark), (.05, dark), (.055, c0 * .82), (.40, c0 * .92), (.405, cream), (.60, cream), (.605, c0), (.955, c0 * 1.08), (.96, dark), (1., dark)]
            V = np.array([[[np.sin(t) * u * r, L - r * .40 * u ** 1.6 - (1 - k) * .030 * r * u, np.cos(t) * u * r] for t, k in zip(th, rib)] for u, _ in rings]); C = np.array([[c * (1 - .55 * k * min(1, u * 6)) for k in rib] for u, c in rings]); uv = np.stack(np.broadcast_arrays(th[None] * r * .6, np.array([u * r for u, _ in rings])[:, None]), -1) / 1.4
            g.grid(V, uv, 'cloth', C.reshape(-1, 3), sway=sway, glow=glow, flip=True)
            g.grid(V * [.985, 1, .985] - [0, .012, 0], uv, 'cloth', (C * .55 + rgb(inner) * .34 * (1 - .4 * rib)[None, :, None]).reshape(-1, 3), sway=sway, glow=glow * .8)  # and the light comes through it
            [g.beam([0, L - .04, 0], [np.sin(i * TAU / 8) * r * .98, L - r * .405, np.cos(i * TAU / 8) * r * .98], .012, tint=0x8a6a40, bev=.001, seg=9, sway=sway) for i in range(8)]
            if handle: g.tube([[0, 0, 0], [0, L, 0]], .013, 6, 'beam', 0x6a4a2c, 1, sway=sway)
def own(g, *key, draws=0):
    """A generator of its own for one thing, so that whatever is built after it stays where it stood. `draws`: how many numbers the thing used to take from the common one."""
    old = g.r; w = np.concatenate([np.ravel(g.world([0, 0, 0])), key]); g.r = np.random.default_rng([int(abs(v) * 1000) % 2 ** 31 for v in w])
    def back(): g.r = old; [old.uniform() for _ in range(draws)]
    return back
def andon(g):
    """A small standing lamp, and on its paper what two children painted, so that somebody would know the house by it."""
    from kit3 import person
    w, h, wood = .20, .29, 0x3a241c; g.box(w + .05, .022, w + .05, (0, 0, 0), 'planks', wood, .004); X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, 5), np.linspace(h, 0, 6)); k = np.exp(-((X / .075) ** 2 + ((Y - .105) / .115) ** 2))
    for i in range(4):
        with g.at(0, .022, 0, i * np.pi / 2): g.grid(np.stack([X, Y, 0 * X + w / 2 - .004], -1), None, 'cloth', (rgb(0xffcf92) * (1 - k[..., None]) + rgb(0xfff4da) * k[..., None]).reshape(-1, 3), glow=(.62 + .50 * k).ravel(), vary=.02, two=False); g.box(.015, h, .015, (w / 2, 0, w / 2), 'beam', wood, .001, seg=9); g.box(w, .013, .013, (0, h - .013, w / 2), 'beam', wood, .001, seg=9); g.box(w, .010, .011, (0, 0, w / 2), 'beam', wood, .001, seg=9)
    g.grid(np.stack([X, 0 * X + .022 + h * .90, (Y / h - .5) * w], -1), None, 'cloth', 0xffe2b0, glow=1., vary=.02, flip=True); a = np.linspace(0, np.pi, 11); g.tube(np.column_stack([np.cos(a) * w * .5, .022 + h + np.sin(a) * .085, 0 * a]), .0052, 6, 'beam', wood, 1)
    with g.at(0, .022, 0):
        fill, line, dot = pen(g, lambda x, y: [x, y, w / 2 - .004]); b = .030; line([(-.082, b), (-.02, b - .004), (.05, b), (.082, b - .003)], .0055, 0x3a2430, .3); person(fill, line, dot, -.033, b, 1.12, 0x3f62b0, 0x27305c, arm=(.002, b + .046)); person(fill, line, dot, .034, b, .88, 0xe0a020, 0x6a4030, True); line([(.002, b + .036), (.002, b + .128)], .0050, 0x4a3028, .1, 4); u = np.linspace(0, np.pi, 13); fill(np.column_stack([.002 + np.cos(u) * .078, b + .112 + np.sin(u) * .052]), 0xd2301f, 5, .42); [line([(.002, b + .162), (.002 + s * .031, b + .144), (.002 + s * .046, b + .114)], .0036, 0xffe9c8, .3, 6) for s in (-1, 1)]
    lamp(g, 0, .20, .30, 0xffb060, 1.7, 3.4)
def waiting(g, w, h):
    """The sill of the window where two children wait up: their lamp, and a doll that has been asked to stop the rain."""
    back = own(g, w, h); g.box(w + .10, .045, .27, (0, -.050, .115), 'planks', 0x5a3a2a, .010, seg=6); [g.beam([x, -.05, .20], [x, -.21, .01], .040, tint=DARK) for x in (-w * .42, w * .42)]
    with g.at(-.62, -.005, .115, .22): andon(g)
    with g.at(.66, h + .13, .10): g.tube([[0, 0, 0], [0, -.33, 0]], .0032, 4, 'ceramic', 0xc9b9a0, 1); doll(g, -.33, 'brave', .95, -.25)
    back()
def pen(g, on, layer='plaster', sway=0., lift=.0012):
    """A child's brush on any surface: on(x, y) is the point of the surface. Gives fill(points), line(points, width) and dot(x, y, a, b); `z` is how many coats lie underneath (a place keeps its corners to about half a millimetre, so coats are a good millimetre apart)."""
    def out(x, y, z): p, q, r = (np.array(on(a, b), float) for a, b in ((x, y), (x + 1e-3, y), (x, y + 1e-3))); return p + nrm(np.cross(q - p, r - p)) * (lift * z)
    def fill(pts, tint, z=1, glow=0.): p = np.array(pts, float); q = np.roll(p, -1, 0); p = p if (p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum() > 0 else p[::-1]; n = len(p); p = np.vstack([p.mean(0), p]); g.mesh([out(*v, z) for v in p], [[0, k + 1, (k + 1) % n + 1] for k in range(n)], p * .12, layer, tint, sway=sway, glow=glow, vary=.02)
    def line(pts, w, tint, taper=.6, z=1):
        p = np.array(pts, float); m = max(4, (len(p) - 1) * 4 + 1); u = np.linspace(0, len(p) - 1, m); k = np.clip(u.astype(int), 0, len(p) - 2); f = (u - k)[:, None]; e = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); a, b, c, d = e[k], e[k + 1], e[k + 2], e[k + 3]; C = .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3) if len(p) > 2 else p[0] + (p[1] - p[0]) * np.linspace(0, 1, m)[:, None]
        t_ = nrm(np.gradient(C, axis=0)); h = w / 2 * (1 - taper * np.abs(np.linspace(-1, 1, m)) ** 3)[:, None]; s_ = np.stack([-t_[:, 1], t_[:, 0]], 1) * h; V = np.array([[out(*(C[q] - s_[q]), z), out(*(C[q] + s_[q]), z)] for q in range(m)]); g.grid(V, np.stack([C - s_, C + s_], 1) * .12, layer, tint, sway=sway, vary=.02)
    def dot(x, y, a, b, tint, rot=0., n=10, z=1, glow=0.): th = np.linspace(0, TAU, n + 1)[:-1]; X, Y = np.cos(th) * a, np.sin(th) * b; fill(np.column_stack([x + X * np.cos(rot) - Y * np.sin(rot), y + X * np.sin(rot) + Y * np.cos(rot)]), tint, z, glow)
    return fill, line, dot
def doll(g, y=0., kind=None, k=1., yaw=0.):
    """Teru-teru-bozu, hung by a thread from the origin and looking along +z: a square of washed-out cloth over a ball of cotton, tied off with red thread, and a face that a child has painted on it (`kind`: smile, sad, sleep, brave)."""
    back = own(g, y, draws=3); r = g.r; kind = kind or r.choice(['smile', 'smile', 'smile', 'sleep', 'brave', 'sad'])
    with g.mode('over'), g.at(0, y, 0, yaw + r.uniform(-.30, .30), r.uniform(-.05, .05), r.uniform(-.07, .07), k):
        g.tube([[0, 0, 0], [.003, -.12, 0], [0, -.226, 0]], .0032, 4, 'ceramic', 0xc9b9a0, 2, sway=[0, .12, .28])
        # one sheet from the crown over the ball, in at the neck, and out into folds; its four corners hang lower than the rest
        pr = np.array([(.002, -.2205, 0), (.022, -.2230, .02), (.042, -.2330, .01), (.057, -.2490, 0), (.0655, -.2690, 0), (.0675, -.2890, 0), (.0630, -.3090, .01), (.0505, -.3270, .03), (.0330, -.3410, .07), (.0215, -.3520, .10), (.0290, -.3630, .13), (.0430, -.3880, .16), (.0570, -.4240, .17), (.0720, -.4650, .17), (.0880, -.5060, .17), (.1010, -.5380, .16)]); n = 27; th = np.linspace(0, TAU, n + 1); a0, a1 = r.uniform(0, TAU, 2); L = np.clip((-pr[:, 1] - .352) / .186, 0, 1)[:, None]
        f = np.cos(th * 7 + a0 + .5 * np.sin(th * 2 + a1)); R = pr[:, :1] * (1 + pr[:, 2:] * f); X = [np.sin(th) * R, pr[:, 1:2] - .030 * L ** 2 * (.5 + .5 * np.cos(th * 4 + a1)) + .010 * L * f, np.cos(th) * R]; V = np.stack(X, -1)
        c = rgb(0xf3ecdc) * (.80 + .20 * np.clip(.5 + .5 * f, 0, 1))[None, :, None] ** (2.2 * L[..., None]) * (1 - .16 * L[..., None] ** 3 * np.array([.5, .8, 1.])); c = np.broadcast_to(c, V.shape); sw = np.repeat(.28 + .25 * L[:, 0], n + 1); g.grid(V, None, 'cloth', c.reshape(-1, 3), sway=sw, glow=.06, vary=.02)
        q = slice(9, None); g.grid(V[q] * [.97, 1, .97] - [0, .002, 0], None, 'cloth', (c[q] * [.46, .42, .50]).reshape(-1, 3), sway=sw.reshape(V.shape[:2])[q].ravel(), flip=True, vary=.02)  # what is seen from below
        red = 0xb4261f; g.lathe([(.020, -.3455), (.0265, -.3490), (.0270, -.3545), (.0200, -.3580)], n=10, layer='ceramic', tint=red, sway=.30)
        for s in (-1, 1): g.tube([[0, -.352, .025], [s * .014, -.341, .034], [s * .030, -.349, .033], [s * .016, -.358, .031], [0, -.352, .026]], .0024, 4, 'ceramic', red, 2, sway=.32); g.tube([[0, -.353, .027], [s * .009, -.372, .036], [s * (.013 + r.uniform(0, .008)), -.398 - r.uniform(0, .012), .049]], .0022, 4, 'ceramic', red, 2, sway=[.32, .36, .42])
        on = lambda x, v: [x, -.287 + v, np.sqrt(max(1e-6, .0668 ** 2 - x * x - (v * 1.02) ** 2))]; fill, line, dot = pen(g, on, sway=.29, lift=.0011); ink = 0x201820; j = lambda: r.uniform(-.0012, .0012); e = .0215
        for s in (-1, 1):
            if kind == 'sleep': line([(s * e - .0085, .004 + j()), (s * e, -.0008), (s * e + .0085, .004 + j())], .0034, ink)
            else: dot(s * e + j(), .005 + j(), .0062, .0088, ink)
            if kind in ('brave', 'sad'): m = 1 if kind == 'brave' else -1; line([(s * (e + .010), .0215 + m * .003), (s * (e - .009), .0215 - m * .003)], .0034, ink)
            dot(s * .0385, -.0125 + j(), .0088, .0062, 0xe79a92)
        m = {'smile': [(-.0165, -.0125), (-.007, -.0215), (.007, -.0215), (.0165, -.0125)], 'sad': [(-.0125, -.0235), (0, -.0155), (.0125, -.0235)], 'sleep': [(-.0060, -.0175), (0, -.0200), (.0060, -.0175)], 'brave': [(-.0115, -.0190), (.002, -.0205), (.0125, -.0135)]}[kind]; line([(a + j(), b + j()) for a, b in m], .0036, ink)
        if kind == 'sad': fill([(-.0262, -.0095), (-.0212, -.0095), (-.0195, -.0175), (-.0237, -.0215), (-.0279, -.0175)], 0x7fb2dc)
    back()
def doll_post(g, col=0xffc070): g.box(.10, 2.3, .10, (0, 0, 0), 'beam', DARK, .012); g.beam([-.1, 2.15, 0], [.7, 2.22, 0], .06, tint=DARK); g.box(.34, .3, .34, (0, -.06, 0), 'rock', STONE, .04); c = g.at(.55, 2.2, 0); c.__enter__(); doll(g); c.__exit__(); c = g.at(-.0, 1.35, .17); c.__enter__(); chochin(g, 0, .13, .34, 0xffc890, col, 3.4, 7); c.__exit__()
