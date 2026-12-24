"""What people leave lying about: the things a room needs before one believes that somebody lives in it."""
from kit import *
from shapely.geometry import Polygon  # noqa: F401  (used by callers that cut shapes)
LACQ, GOLD, PAPER = 0x1d1518, 0xd9a848, 0xf1e7cf


def flat(z=0.): return lambda x, y: [x, y, z]
def pot(g, prof, at, layer='ceramic', tint=0x8a5a3a, n=16, **k): g.lathe(prof, at, n, layer, tint, **k)
def bowl(g, at, tint, k=1.): pot(g, [(0, .026 * k), (.044 * k, .054 * k), (.05 * k, .07 * k), (.055 * k, .07 * k), (.05 * k, .046 * k), (.024 * k, .004), (0, .004)], at, tint=tint, n=14)
def round_box(g, w, h, d, at, tint, layer='cloth', bev=.03, rot=None, seg=9): g.box(w, h, d, at, layer, tint, bev, rot=rot, seg=seg)
def kaki_fruit(g, at, r=.036, tint=0xd8641e, sway=0.): g.lathe([(0, r * .80), (r * .30, r * .86), (r * .72, r * .66), (r, .0), (r * .82, -r * .58), (r * .35, -r * .86), (0, -r * .84)], at, 12, 'ceramic', tint, sway=sway); g.lathe([(0, r * 1.02), (r * .10, r * .98), (r * .52, r * .84), (r * .10, r * .80)], at, 6, 'cloth', 0x5a5a2c, sway=sway)
def person(fill, line, dot, x, y, k, coat, hair, girl=False, arm=None):
    """Somebody the way a child paints them: a head, a coat, two legs, and a smile."""
    line([(x - .010 * k, y), (x - .008 * k, y + .024 * k)], .005 * k, 0x3a3440, .1, 2); line([(x + .010 * k, y), (x + .008 * k, y + .024 * k)], .005 * k, 0x3a3440, .1, 2); fill([(x - .022 * k, y + .022 * k), (x + .022 * k, y + .022 * k), (x + .010 * k, y + .062 * k), (x - .010 * k, y + .062 * k)], coat, 2); line([(x - .008 * k, y + .055 * k), (x - .030 * k, y + .036 * k)], .0065 * k, coat, .2, 3); line([(x + .008 * k, y + .055 * k), arm or (x + .030 * k, y + .036 * k)], .0065 * k, coat, .2, 3)
    dot(x, y + .079 * k, .0215 * k, .022 * k, hair, n=14, z=3); dot(x, y + .076 * k, .0165 * k, .0165 * k, 0xf4cfae, n=14, z=4); [dot(x + s * .0062 * k, y + .078 * k, .0018 * k, .0026 * k, 0x201820, n=6, z=5) for s in (-1, 1)]; line([(x - .0055 * k, y + .0710 * k), (x, y + .0675 * k), (x + .0055 * k, y + .0710 * k)], .0026 * k, 0xa83a2c, .2, 5)
    if girl: [dot(x + s * .023 * k, y + .086 * k, .0075 * k, .0075 * k, hair, n=8, z=2) for s in (-1, 1)]
def drawing(g, kind, w=.30, h=.215):
    """A sheet of paper with a pin in it, painted by a child of seven. The pin is the origin, the picture looks along +z."""
    r = g.r; a0 = r.uniform(.6, 1.); on = lambda x, y: [x, y, .004 + .16 * a0 * max(0., -.02 - y) ** 2 + .05 * a0 * x * x]; X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, 5), np.linspace(.012, .012 - h, 5)); V = np.array([[on(x, y) for x, y in zip(a, b)] for a, b in zip(X, Y)]); g.grid(V, np.stack([X, Y], -1) * .15, 'plaster', rgb(PAPER), vary=.04); fill, line, dot = pen(g, on); b = .012 - h
    if kind == 'umbrella':
        fill([(-w * .48, b + .006), (w * .48, b + .006), (w * .48, b + .030), (.02, b + .036), (-w * .48, b + .028)], 0x7ab06a); [line([(x, y), (x - .004, y - .020)], .0032, 0x6fa4d8, .3) for x, y in [(-.125, -.02), (-.10, -.075), (-.075, -.035), (.125, -.03), (.108, -.085), (.082, -.02), (-.13, -.115), (.13, -.13)]]
        person(fill, line, dot, -.030, b + .026, 1.12, 0x3f62b0, 0x27305c, arm=(.004, b + .070)); person(fill, line, dot, .034, b + .026, .88, 0xf0c23a, 0x6a4030, True); line([(.004, b + .062), (.004, b + .150)], .0046, 0x5a4030, .1, 4); th = np.linspace(0, np.pi, 13); fill(np.column_stack([.004 + np.cos(th) * .076, b + .136 + np.sin(th) * .042]), 0xd23a2c, 5); [line([(.004, b + .176), (.004 + s * .030, b + .160), (.004 + s * .044, b + .138)], .0034, 0xf4e6d0, .3, 6) for s in (-1, 1)]
    if kind == 'sun':
        dot(.085, -.045, .026, .026, 0xf08a28, n=14); [line([(.085 + np.cos(a) * .033, -.045 + np.sin(a) * .033), (.085 + np.cos(a) * .047, -.045 + np.sin(a) * .047)], .0045, 0xf08a28, .3) for a in np.arange(9) * TAU / 9]; line([(-.055, .006), (-.055, -.030)], .0022, 0x8a7a60, .1); fill([(-.018, b + .040), (-.092, b + .040), (-.066, -.080), (-.044, -.080)], 0xffffff, 1); [line([(-.055 + s * .010, -.083), (-.055 + s * .034, b + .042)], .0034, 0x8a94b0, .3, 2) for s in (-1.05, -.1, 1.05)]; line([(-.090, b + .040), (-.055, b + .035), (-.020, b + .040)], .0034, 0x8a94b0, .3, 2); dot(-.055, -.054, .0295, .0285, 0x8a94b0, n=18, z=2); dot(-.055, -.054, .0262, .0252, 0xffffff, n=18, z=3); [dot(-.055 + s * .0095, -.051, .0030, .0045, 0x201820, n=8, z=4) for s in (-1, 1)]; line([(-.066, -.063), (-.055, -.070), (-.044, -.063)], .0036, 0xb03024, .2, 4); line([(-.070, -.081), (-.055, -.084), (-.040, -.081)], .0056, 0xc22a24, .2, 4)
        fill([(-w * .48, b + .006), (w * .48, b + .006), (w * .48, b + .026), (.0, b + .020), (-w * .48, b + .028)], 0x8cba62); [(line([(x, b + .024), (x, b + .046)], .0030, 0x5a9a4a, .1, 2), dot(x, b + .050, .0085, .0085, c, n=8, z=3), dot(x, b + .050, .0034, .0034, 0xf6d84a, n=6, z=4)) for x, c in ((.030, 0xe87a9a), (.062, 0x7a8ae0), (.098, 0xe87a9a), (.126, 0xf0a040))]
    if kind == 'kite':
        fill([(-w * .48, b + .006), (w * .48, b + .006), (w * .48, b + .034), (.03, b + .046), (-w * .48, b + .022)], 0xb0c46a); person(fill, line, dot, -.078, b + .024, 1.05, 0x3f62b0, 0x27305c, arm=(-.044, b + .100)); line([(-.044, b + .100), (.012, b + .122), (.070, -.074)], .0026, 0x7a6a58, .1); K = np.array([(.070, -.088), (.040, -.046), (.074, -.004), (.108, -.040)]); fill(K, 0xffffff, 2); dot(.075, -.046, .0145, .0145, 0xd23a24, n=12, z=3); line([K[0], K[2]], .0028, 0x8a6a40, .1, 4); line([K[1], K[3]], .0028, 0x8a6a40, .1, 5); line([(.070, -.088), (.086, -.108), (.078, -.126), (.094, -.146)], .0040, 0xd23a24, .3); [line([(x - .016, y), (x, y + .006), (x + .016, y)], .0040, 0x9ab8dc, .5) for x, y in ((-.105, -.020), (-.040, -.034), (.125, -.080))]
    if kind == 'four':
        fill([(-w * .48, b + .006), (w * .48, b + .006), (w * .48, b + .026), (-w * .48, b + .030)], 0x9ac070); person(fill, line, dot, -.090, b + .022, 1.45, 0x4a5a48, 0x2a2430, arm=(-.052, b + .066)); person(fill, line, dot, -.028, b + .022, 1.05, 0x3f62b0, 0x27305c); person(fill, line, dot, .026, b + .022, .82, 0xf0c23a, 0x6a4030, True); dot(.098, -.040, .020, .020, 0xf08a28, n=14)
        dot(.094, -.112, .019, .009, 0xc8d4ea, n=12, z=1); dot(.112, -.106, .015, .009, 0xc8d4ea, n=10, z=1); person(fill, line, dot, .098, -.106, .78, 0xe8b8c8, 0x6a4030)  # she stands on a cloud
    g.lathe([(0, .012), (.0055, .010), (.0060, .006), (.002, .003)], (0, 0, 0), 8, 'ceramic', 0xc23a2c, rot=rx(np.pi / 2))
def clock(g, r=.15):
    """A wall clock with a pendulum, its back to the wall at z=0."""
    g.box(r * 1.15, r * 1.95, .050, (0, -r * 2.75, .025), 'planks', 0x4a2a1a, .012); g.box(r * .78, r * 1.35, .008, (0, -r * 2.50, .052), 'ceramic', 0x1a1412, .002); g.beam([0, -r * 1.15, .060], [0, -r * 2.0, .060], .006, tint=0xc09a48, bev=.001); g.lathe([(0, .006), (.026, .004), (.030, 0)], (0, -r * 2.1, .060), 14, 'metal', 0xe0b450, rot=rx(np.pi / 2))
    g.lathe([(r * .84, .070), (r * .90, .088), (r * 1.02, .080), (r * 1.10, .050), (r * 1.10, .0)], (0, 0, 0), 28, 'planks', 0x5a3420, rot=rx(np.pi / 2)); g.lathe([(0, .068), (r * .88, .068)], (0, 0, 0), 28, 'ceramic', 0xf2ead4, rot=rx(np.pi / 2), glow=.03); fill, line, dot = pen(g, flat(.068)); ink = 0x231c22
    for i in range(12): a = i * TAU / 12; l = .16 if i % 3 == 0 else .09; line([(np.sin(a) * r * .78, np.cos(a) * r * .78), (np.sin(a) * r * (.78 - l), np.cos(a) * r * (.78 - l))], .0085 if i % 3 == 0 else .005, ink, .05)
    for a, l, w, z in ((TAU * (7 + 1 / 6) / 12, .42, .012, 2), (TAU / 6, .66, .008, 3)): line([(-np.sin(a) * r * .10, -np.cos(a) * r * .10), (np.sin(a) * r * l, np.cos(a) * r * l)], w, ink, .5, z)
    dot(0, 0, .010, .010, 0xb08a3c, n=10, z=4)
def calendar(g, w=.25, h=.36):
    """The month the rain began. One day has a ring round it."""
    g.box(w, h, .012, (0, -h, .006), 'plaster', PAPER, .002, seg=9, uvk=.15); fill, line, dot = pen(g, flat(.012)); fill([(-w / 2, -.002), (w / 2, -.002), (w / 2, -h * .30), (-w / 2, -h * .30)], 0x8ab0c8); fill([(-w / 2, -h * .30), (w / 2, -h * .30), (w / 2, -h * .22), (.03, -h * .17), (-.04, -h * .235), (-w / 2, -h * .19)], 0x3e6a7e, 2); dot(w * .26, -h * .11, .020, .020, 0xe8664a, n=14, z=2)
    for i in range(31): c, q = (i + 2) % 7, (i + 2) // 7; dot(-w * .39 + c * w * .13, -h * .42 - q * h * .115, .0068, .0062, 0xc23a2c if c == 0 else 0x3a3440, n=6)
    th = np.linspace(0, TAU, 17); c, q = 6, 2; line(np.column_stack([-w * .39 + c * w * .13 + np.cos(th) * .0165, -h * .42 - q * h * .115 + np.sin(th) * .0165]), .0052, 0xd8301f, .0, 2)
def altar(g):
    """A small house altar with its doors open: gold inside, a photograph of a woman, a brass bowl to ring, a stick of incense, rice, and the first persimmon of the year."""
    W, H, D = .50, .60, .27; g.box(W + .06, .035, D + .06, (0, 0, 0), 'planks', LACQ, .008); g.box(W, H - .035, .02, (0, .035, -D / 2 + .01), 'plaster', 0xc8902f, .002, glow=.10, uvk=.3); [g.box(.022, H - .035, D, (s * (W / 2 - .011), .035, 0), 'planks', LACQ, .004) for s in (-1, 1)]; g.box(W, .03, D, (0, H, 0), 'planks', LACQ, .006); g.box(W + .08, .035, D + .08, (0, H + .03, 0), 'planks', LACQ, .010); g.box(W + .02, .03, D + .02, (0, H + .065, 0), 'planks', 0x3a2420, .010)
    for s in (-1, 1):
        with g.at(s * W / 2, .035, D / 2, s * 1.95): g.box(W / 2 - .01, H - .04, .016, (-s * (W / 4), 0, 0), 'planks', LACQ, .004); g.box(W / 2 - .06, H - .12, .006, (-s * (W / 4), .04, -.009), 'plaster', 0xc8902f, .002, uvk=.3); g.lathe([(0, .008), (.009, .004), (.009, 0)], (-s * (W / 2 - .035), H * .46, .008), 8, 'metal', GOLD, rot=rx(np.pi / 2))
    g.box(W - .05, .11, .11, (0, .035, -D / 2 + .075), 'planks', 0x5a2620, .006); g.box(.150, .190, .014, (0, .148, -D / 2 + .075), 'planks', LACQ, .004, rot=rx(-.10)); c = g.at(0, .148, -D / 2 + .0835, 0, -.10); c.__enter__(); g.box(.118, .158, .002, (0, .016, 0), 'plaster', 0xe6dabc, .0005, seg=9, uvk=.15, glow=.03); fill, line, dot = pen(g, flat(.0010)); th = np.linspace(0, np.pi, 11)
    fill([(-.052, .018), (.052, .018), (.046, .050), (.018, .072), (-.018, .072), (-.046, .050)], 0x6f6a74); fill([(-.016, .070), (0, .040), (.016, .070)], 0xf4ead4, 2); dot(0, .108, .030, .033, 0x2c2630, n=18, z=2); dot(.004, .143, .014, .011, 0x2c2630, n=12, z=2); dot(0, .100, .0215, .0265, 0xe6d2b8, n=18, z=3); fill([(-.022, .112), (-.012, .128), (.004, .131), (.022, .118), (.016, .118), (.0, .121), (-.014, .114)], 0x2c2630, 4); [line([(s * .0125, .1010), (s * .0085, .0992), (s * .0045, .1008)], .0022, 0x2c2630, .3, 4) for s in (-1, 1)]; line([(-.0065, .0862), (0, .0838), (.0065, .0862)], .0024, 0x7a3a34, .3, 4); c.__exit__()
    pot(g, [(.026, .034), (.028, .036), (.030, .028), (.024, .008), (.012, 0), (0, 0)], (-.155, .035, .055), 'metal', 0xe0b048, 14); pot(g, [(0, .034), (.018, .030), (.0245, .036), (.027, .034), (.022, .010), (.013, 0), (0, 0)], (.055, .035, .065), tint=0xe6e2d8, n=12); pot(g, [(.020, .030), (.023, .032), (.024, .008), (.020, 0), (0, 0)], (-.050, .035, .070), tint=0x3a6a70, n=12); g.tube([[-.050, .055, .070], [-.047, .150, .070]], .0016, 4, 'planks', 0x5a7a48, 1); g.lathe([(0, .006), (.0026, .003), (0, 0)], (-.047, .150, .070), 6, 'plaster', 0xff7030, glow=1.); kaki_fruit(g, [.155, .066, .058]); lamp(g, 0, .47, .10, 0xffc070, .42, 1.3)
def tv(g):
    """A small old set: a bulging screen, two knobs, and rabbit ears that somebody has bent toward the hills."""
    W, H, D = .62, .46, .38; g.box(W, H, D, (0, .05, 0), 'planks', 0x6a3f26, .03); [g.tube([[x * .25, .06, z * .13], [x * .29, 0, z * .16]], .012, 6, 'planks', 0x2c1c14, 1) for x in (-1, 1) for z in (-1, 1)]; g.box(W - .05, H - .06, .012, (0, .08, D / 2), 'metal', 0xb8b0a0, .008); U, Vv = np.meshgrid(np.linspace(-1, 1, 11), np.linspace(1, -1, 9)); q = np.maximum(np.abs(U), np.abs(Vv)); l = (np.abs(U) ** 4 + np.abs(Vv) ** 4 + 1e-9) ** .25; f = q / l; X, Y = U * f * .195, Vv * f * .160; g.grid(np.stack([X - .075, Y + .05 + H / 2, D / 2 + .008 + .030 * (1 - (X / .195) ** 2) * (1 - (Y / .160) ** 2)], -1), None, 'ceramic', 0x26363a, vary=.02)
    for i in range(7): g.box(.105, .006, .006, (.215, .10 + i * .018, D / 2 + .007), 'metal', 0x2a2220, .001)
    for y in (.40, .31): g.lathe([(0, .030), (.022, .028), (.026, .010), (.030, 0)], (.215, y, D / 2 + .006), 14, 'ceramic', 0xe4dcc8, rot=rx(np.pi / 2))
    [g.tube([[0, .05 + H, -.05], [s * .13, .05 + H + .20, -.07], [s * (.27 + .04 * (s > 0)), .05 + H + .36, -.08]], .0035, 5, 'metal', 0xc8ccd0, 2) for s in (-1, 1)]; pot(g, [(0, .03), (.03, .025), (.045, 0)], (0, .05 + H, -.05), 'ceramic', 0x2a2624, 12)
def satchel(g, tint=0x8e1f1d):
    """A school satchel with a tin cup tied to it."""
    round_box(g, .25, .29, .135, (0, .01, 0), tint, 'ceramic', .028); a = np.linspace(0, 1, 8); y = np.interp(a, [0, .25, .5, 1], [.30, .315, .29, .055]); z = np.interp(a, [0, .25, .5, 1], [-.055, .02, .082, .086]); V = np.array([[[x * .121, b + .004, c] for x in np.linspace(-1, 1, 5)] for b, c in zip(y, z)]); g.grid(V, None, 'ceramic', rgb(tint) * 1.12, two=True); g.box(.05, .028, .012, (0, .045, .088), 'metal', GOLD, .003); [g.tube([[s * .07, .29, -.065], [s * .085, .33, -.10], [s * .09, .17, -.115], [s * .08, .03, -.075]], .011, 5, 'ceramic', rgb(tint) * .8, 3) for s in (-1, 1)]; g.tube([[.125, .20, .03], [.15, .15, .05], [.148, .10, .055]], .003, 4, 'cloth', 0xd8c8a0, 2); pot(g, [(.030, .055), (.033, .057), (.034, .002), (0, 0)], (.150, .045, .058), 'metal', 0xaab4bc, 12)
def temari(g, at, r=.062):
    """A ball wound with coloured thread."""
    V, F = ico(3); a = np.arctan2(V[:, 2], V[:, 0]); k = np.abs(((a / TAU * 8) % 1) - .5) * 2; e = np.abs(V[:, 1]); C = np.where((k < .30)[:, None], rgb(0xf2d24a), np.where((k < .62)[:, None], rgb(0xc8302a), rgb(0x2c4a90))); C = np.where((e < .13)[:, None], rgb(0xf4ead6), C); C = np.where((e < .055)[:, None], rgb(0x2f7a5a), C); g.mesh(V * r, F, None, 'cloth', C, at, rot=rx(.7) @ rz(.5), vary=.02)
def pig(g):
    """The pig that keeps mosquitoes away: a coil smoulders in its belly."""
    n = 18; th = np.linspace(0, TAU, n + 1); pr = [(-.115, .030), (-.112, .050), (-.095, .074), (-.050, .088), (.010, .092), (.070, .084), (.105, .066), (.128, .046), (.140, .038), (.160, .036), (.163, .030), (.160, .021)]; V = np.array([[[np.cos(t) * r, .105 + np.sin(t) * r * .94, z] for t in th] for z, r in pr]); tn = 0xe9e2d0; g.grid(V[::-1], None, 'ceramic', tn); g.grid(V[-1:] * [1, 1, 1] + np.array([[[0, 0, 0]], [[0, 0, -.075]]]), None, 'ceramic', 0x4a4440, flip=False)
    g.lathe([(0, .0), (.030, .0)], (0, .105, -.115), 14, 'ceramic', 0x1c1618, rot=rx(-np.pi / 2)); [g.lathe([(.020, .045), (.021, .0), (.017, 0)], (sx * .050, .0, z), 9, 'ceramic', tn) for sx in (-1, 1) for z in (-.055, .065)]; fill, line, dot = pen(g, lambda x, y: [x, y, float(np.interp(np.hypot(x, (y - .105) / .94), [.038, .046, .066, .084, .092], [.140, .128, .105, .070, .010]))], 'ceramic', lift=.0022)
    for s in (-1, 1): g.mesh([[s * .020, .176, .070], [s * .064, .158, .062], [s * .056, .206, .082]], [[0, 1, 2]] if s > 0 else [[1, 0, 2]], None, 'ceramic', 0xd8a898, two=True); dot(s * .046, .126, .0062, .0072, 0x201820, n=8); dot(s * .050, .098, .010, .007, 0xe8a49a, n=10)
    g.tube([[0, .150, -.108], [.012, .170, -.125], [-.006, .176, -.132], [.004, .160, -.138]], .0042, 5, 'ceramic', tn, 3)
def cushion(g, x, z, yaw, tint, F):
    with g.at(x, F, z, yaw):
        n = 9; u = np.linspace(-1, 1, n); X, Z = np.meshgrid(u, u); q = np.clip(1 - np.maximum(np.abs(X), np.abs(Z)) ** 4, 0, 1); d = np.exp(-((X ** 2 + Z ** 2) / .012)); Y = .018 + .052 * q ** .5 * (1 - .55 * d); s = .285 * (1 + .035 * (np.abs(X) * np.abs(Z)) ** 2); P = np.stack([X * s, Y, Z * s], -1); g.grid(P[:, ::1], None, 'cloth', tint); B = P * [1, 0, 1] + [0, .004, 0]
        for a, b in ((P[0], B[0]), (B[-1], P[-1]), (P[:, -1], B[:, -1]), (B[:, 0], P[:, 0])): g.grid(np.stack([a, b])[:, ::-1], None, 'cloth', rgb(tint) * .8, two=True) if False else g.grid(np.stack([a, b]), None, 'cloth', rgb(tint) * .8, two=True)
        [g.tube([[sx * .285, .02, sz * .285], [sx * .315, .008, sz * .315]], [.009, .013], 5, 'cloth', GOLD, 1) for sx in (-1, 1) for sz in (-1, 1)]
def geta(g, x, y, z, yaw, k, strap):
    with g.at(x, y, z, yaw):
        for s in (-1, 1): X = s * .062 * k; g.box(.086 * k, .018 * k, .215 * k, (X, .030 * k, 0), 'planks', 0xb98a58, .006, seg=9); [g.box(.080 * k, .032 * k, .020 * k, (X, 0, q * k), 'planks', 0x9a7048, .003, seg=9) for q in (-.052, .040)]; [g.tube([[X, .050 * k, .062 * k], [X + e * .022 * k, .072 * k, .028 * k], [X + e * .036 * k, .050 * k, -.030 * k]], .0062 * k, 5, 'cloth', strap, 2) for e in (-1, 1)]
def furin(g):
    """A glass bell in the eaves with a strip of paper for the wind to pull. Hangs from the origin."""
    with g.mode('over'):
        g.tube([[0, 0, 0], [0, -.10, 0]], .0025, 4, 'ceramic', 0xd8d0c0, 1, sway=[0, .15]); g.lathe([(.006, -.098), (.030, -.104), (.049, -.124), (.055, -.150), (.050, -.172), (.040, -.182)], n=18, layer='ceramic', tint=0x9fd0dc, sway=.18, glow=.05); g.lathe([(.0395, -.182), (.047, -.170), (.050, -.150)], n=18, layer='ceramic', tint=0x5a8aa0, sway=.18); on = lambda x, y: [x, -.146 + y, np.sqrt(max(1e-6, .0560 ** 2 - x * x - y * y * .7))]; fill, line, dot = pen(g, on, 'ceramic', .18, .0016)
        for a, b, c in ((-.016, .004, 0xd8342a), (.014, -.006, 0xe8683a)): fill([(a - .011, b), (a - .004, b + .0065), (a + .007, b + .003), (a + .015, b + .009), (a + .013, b), (a + .015, b - .008), (a + .006, b - .004), (a - .004, b - .0065)], c)
        g.tube([[0, -.15, 0], [0, -.27, 0]], .002, 4, 'ceramic', 0xd8d0c0, 1, sway=[.2, .45]); t = np.linspace(0, 1, 6); V = np.array([[[s * .021 * np.cos(.5 * q), -.265 - .165 * q, s * .021 * np.sin(.5 * q) + .010 * np.sin(q * 3)] for s in (-1, 1)] for q in t]); g.grid(V, None, 'cloth', np.repeat(np.array([rgb(0xf4ead2)] * 4 + [rgb(0x5a90c0)] * 2), 2, 0), two=True, sway=np.repeat(.45 + .5 * t, 2))
def drying(g, n=5, L=.95):
    """Persimmons peeled and strung to dry under the eaves."""
    with g.mode('over'): g.tube([[0, 0, 0], [0, -L, 0]], .0035, 4, 'thatch', ROPE, 2, sway=[0, .35]); [kaki_fruit(g, [.012 * (-1) ** i, -.14 - (L - .16) * i / (n - 1), .012 * (i % 3 - 1)], .033 * (1 - .05 * (i % 2)), [0xd0601c, 0xb84c1a, 0xc8561c][i % 3], .05 + .30 * i / n) for i in range(n)]
def closed_umbrella(g, x, z, lean, yaw, tint, L=.78, y=.02):
    with g.at(x, y, z, yaw, 0, lean): n = 16; th = np.linspace(0, TAU, n + 1); pr = [(.012, L * .98), (.020, L * .90), (.036, L * .66), (.044, L * .46), (.040, L * .33)]; f = np.where(np.arange(n + 1) % 2, .80, 1.10); V = np.array([[[np.sin(t) * r * q, y_, np.cos(t) * r * q] for t, q in zip(th, f)] for r, y_ in pr]); C = np.array([[rgb(tint if i != 3 else 0xf0e6d2) * (.62 if k % 2 else 1.)] * 1 for i in range(5) for k in range(n + 1)]).reshape(-1, 3); g.grid(V, None, 'cloth', C, vary=.02); g.tube([[0, L * .36, 0], [0, .02, 0]], .0085, 6, 'planks', 0x7a5230, 1); g.lathe([(0, L * 1.05), (.007, L), (.011, L * .97)], n=8, layer='metal', tint=0x2a2024)
def fusuma(g, x0, x1, h, n=2):
    """Sliding doors with hills in mist painted across them, faded by a good many summers."""
    W = (x1 - x0) / n; hill = lambda x, a, b, c: a + b * np.sin(x * 2.1 + c) + b * .45 * np.sin(x * 5.3 + c * 2.3)
    for i in range(n):
        a = x0 + i * W; c = a + W / 2; z = .012 * (i % 2); xs = np.linspace(a + .02, a + W - .02, 13); ys = np.linspace(h - .02, .02, 5); X, Y = np.meshgrid(xs, ys); f = Y / h; g.grid(np.stack([X, Y, 0 * X + z], -1), None, 'cloth', (rgb(0xe9dcb8) * f[..., None] + rgb(0xdcc79a) * (1 - f[..., None])).reshape(-1, 3), vary=.02)
        for q, (lo, a_, b_, c_, t0, t1) in enumerate([(.62, 1.02, .16, .4, 0xb9bfae, 0xe2d5b0), (.36, .74, .13, 2.2, 0x8fa39c, 0xd6cdaa), (.12, .44, .10, 4.1, 0x5f7f7c, 0xc4c29e)]): top = np.clip(hill(xs, a_, b_, c_), .1, h - .1); V = np.stack([np.stack([xs, top - (top - lo) * u, 0 * xs + z + .0016 * (q + 1)], -1) for u in (0, .10, 1.)]); g.grid(V, None, 'cloth', np.concatenate([np.repeat(rgb(t)[None], 13, 0) for t in (t0, t0, t1)]), vary=.02)
        fill, line, dot = pen(g, flat(z + .0056)); r = g.r
        for _ in range(7): u = r.uniform(a + .10, a + W - .10); k = r.uniform(.25, .55); b = r.uniform(-.10, .14); line([(u, .05), (u + b * .3, .05 + k * .6), (u + b, .05 + k)], .010, 0x4c625a, .9)
        for bx, by, bw, bh in ((c, 0, W, .035), (c, h - .035, W, .035), (a + .014, 0, .028, h), (a + W - .014, 0, .028, h)): g.box(bw, bh, .034, (bx, by, z + .004), 'planks', LACQ, .005, seg=9)
        g.lathe([(0, .012), (.026, .012), (.033, .020), (.037, .014), (.037, 0)], (a + (W - .10 if i == 0 else .10), h * .47, z + .004), 16, 'metal', 0x2c2420, rot=rx(np.pi / 2)); g.lathe([(0, .0145), (.022, .0145)], (a + (W - .10 if i == 0 else .10), h * .47, z + .004), 14, 'metal', GOLD, rot=rx(np.pi / 2))
def lived_in(g, w, d, F, H):
    """The room of the Minase house: three cushions, four pairs of eyes on the wall, one of them in a frame."""
    zb, xs, top = -d / 2 + .115, w / 2 - .105, F + H - .35; back = own(g, 7, draws=37)
    # the bones of the room: boards below, a beam above, a ceiling on thin battens
    L = .50; f0, f1 = -1.02, .98
    for a, b in ((-w / 2 + .1, f0 - .06), (f1 + .06, w / 2 - .1)):
        n = max(2, round((b - a) / .19)); [g.box((b - a) / n - .004, L, .022, (a + (i + .5) * (b - a) / n, F, zb + .008), 'planks', rgb(0x6d4a30) * g.r.uniform(.86, 1.1), .004, seg=9) for i in range(n)]; g.box(b - a, .045, .045, ((a + b) / 2, F + L, zb + .018), 'beam', DARK, .008, seg=2)
    for s in (-1, 1): n = 24; z0, z1 = -d / 2 + .1, d / 2 - 1.42; [g.box(.022, L, (z1 - z0) / n - .004, (s * (xs - .008), F, z0 + (i + .5) * (z1 - z0) / n), 'planks', rgb(0x6d4a30) * g.r.uniform(.86, 1.1), .004, seg=9) for i in range(n)]; g.box(.045, .045, z1 - z0, (s * (xs - .018), F + L, (z0 + z1) / 2), 'beam', DARK, .008, seg=2); g.box(.05, .11, z1 - z0, (s * (xs - .02), F + 1.80, (z0 + z1) / 2), 'beam', DARK, .010, seg=2); g.box(.13, H - .4, .13, (s * (xs - .03), F, -d / 2 + .16), 'beam', DARK, .012)
    g.box(w - .2, .11, .05, (0, F + 1.80, zb + .02), 'beam', DARK, .010, seg=2); [g.box(.09, 1.80, .07, (x, F, zb + .025), 'beam', DARK, .012) for x in (f0 - .02, f1 + .02)]; [g.box(w - .2, .032, .040, (0, top - .032, z), 'beam', 0x5a3c26, .006, seg=2.4) for z in np.arange(-d / 2 + .35, d / 2 - 1.5, .52)]
    with g.at(0, F, zb + .010): fusuma(g, f0, f1, 1.79)
    # what hangs on the walls
    for (x, y, k, rl) in ((1.52, 1.30, 'umbrella', .05), (1.93, 1.10, 'sun', -.06), (2.36, 1.36, 'four', .03), (2.74, 1.08, 'kite', -.04)):
        with g.at(x, F + y, zb, 0, 0, rl, 1.12): drawing(g, k)
    with g.at(-1.62, F + 1.52, zb): clock(g)
    with g.at(-2.28, F + 1.62, zb): calendar(g)
    # along the back wall: her altar on the chest, the satchel, the set nobody watches while it rains
    cx, cz = -w / 2 + .85, -d / 2 + .44; g.box(1.2, .92, .45, (cx, F, cz), 'planks', 0x5e3824, .018); g.box(1.26, .03, .50, (cx, F + .92, cz), 'planks', 0x6e452c, .010)
    for k in range(4):
        for s in (-1, 1) if k == 3 else (0,): ww = 1.10 if s == 0 else .535; X = cx + s * .2825; g.box(ww, .195, .020, (X, F + .035 + k * .222, cz + .226), 'planks', rgb(0x6e452c) * g.r.uniform(.92, 1.08), .006); [(g.box(.07, .030, .006, (X + q, F + .118 + k * .222, cz + .238), 'metal', 0x1e1a1c, .002), g.tube([[X + q - .024, F + .134 + k * .222, cz + .242], [X + q, F + .112 + k * .222, cz + .258], [X + q + .024, F + .134 + k * .222, cz + .242]], .0036, 5, 'metal', 0x2a2628, 2)) for q in ((-.32, .32) if s == 0 else (0,))]
    with g.at(cx, F + .95, cz - .02, .12): altar(g)
    with g.at(-2.52, F, -d / 2 + .30, .35, -.16): satchel(g)
    tx = w / 2 - .80; g.box(.92, .42, .46, (tx, F, cz), 'planks', 0x4e2e1e, .016); [g.box(.40, .32, .016, (tx + s * .212, F + .05, cz + .232), 'planks', 0x613c27, .006) for s in (-1, 1)]; [g.lathe([(0, .006), (.018, .006), (.022, 0)], (tx + s * .05, F + .21, cz + .240), 10, 'metal', 0x1e1a1c, rot=rx(np.pi / 2)) for s in (-1, 1)]
    with g.at(tx, F + .42, cz, -.22): tv(g)
    for i, (c, a, k) in enumerate([(0x3a5a86, .1, 1.), (0xb0482c, -.25, .92), (0xd8c48a, .3, .86)]): g.box(.21 * k, .024, .155 * k, (3.02, F + i * .0245, -d / 2 + .52), 'cloth', c, .003, rot=ry(a)); g.box(.20 * k, .018, .150 * k, (3.024, F + i * .0245 + .003, -d / 2 + .526), 'cloth', PAPER, .001, rot=ry(a))
    temari(g, (1.62, F + .062, -d / 2 + .72))
    # the table, laid for three
    g.box(1.3, .045, .85, (0, F + .305, -.7), 'planks', 0x7a4c30, .014, seg=2); g.box(1.12, .05, .67, (0, F + .255, -.7), 'beam', 0x4a2c1c, .006, seg=2); [g.box(.065, .28, .065, (x, F, -.7 + z), 'beam', 0x4a2c1c, .010) for x in (-.55, .55) for z in (-.34, .34)]; T = F + .35
    bowl(g, (-.40, T, -.62), 0x3a5a90); bowl(g, (.36, T, -.50), 0xe2b43c, .84); bowl(g, (.10, T, -.96), 0x6a4a3a, 1.16); [(g.tube([[x, T + .006, z], [x + a, T + .006, z + b]], .0035, 4, 'planks', c, 1), g.tube([[x + .012, T + .006, z + .004], [x + a + .010, T + .006, z + b - .003]], .0035, 4, 'planks', c, 1)) for x, z, a, b, c in ((-.52, -.47, .19, .015, 0x2a3a60), (.26, -.40, .15, -.01, 0xb03028), (.0, -1.08, .21, .01, 0x2c1c16))]
    pot(g, [(.012, .094), (.010, .084), (.030, .080), (.050, .070), (.064, .046), (.058, .016), (.040, 0), (0, 0)], (-.05, T, -.66), tint=0x7a3a26, n=18); g.lathe([(0, .108), (.010, .104), (.007, .094)], (-.05, T, -.66), 8, 'ceramic', 0x7a3a26); g.tube([[-.05 + .055, T + .045, -.66 + .015], [-.05 + .088, T + .060, -.66 + .024], [-.05 + .108, T + .082, -.66 + .030]], [.014, .010, .007], 7, 'ceramic', 0x7a3a26, 2); g.tube([[-.05 - .015, T + .050, -.66 + .060], [-.05 - .030, T + .066, -.66 + .120]], [.010, .012], 7, 'ceramic', 0x5a2a1c, 1)
    pot(g, [(0, .010), (.075, .014), (.105, .026), (.108, .024), (.080, .004), (0, 0)], (.20, T, -.76), tint=0x5a7a8a, n=20); [kaki_fruit(g, [.20 + a, T + .044 + c, -.76 + b], .036) for a, b, c in ((-.036, .018, 0), (.038, .016, 0), (0, -.040, 0), (.002, -.001, .052))]
    for x, z, a, c in ((-.42, .06, .10, 0x34507e), (.44, .10, -.14, 0xc08a2c), (.02, -1.52, .05, 0x6a3a30)): cushion(g, x, z, a, c, F)
    # the veranda: things for summer, and shoes on the stone. One pair is large, and nobody has moved it
    with g.at(1.60, F, d / 2 - .50, .5): pig(g)
    with g.at(2.46, H + .10, d / 2 - .02): furin(g)
    for i, x in enumerate((-2.62, -2.40)):
        with g.at(x, H + .10, d / 2 - .03): drying(g, 5 - i, .95 - .16 * i)
    pot(g, [(.092, .40), (.112, .42), (.118, .40), (.106, .24), (.112, .06), (.098, 0), (0, 0)], (w / 2 - .32, F, d / 2 - 1.10), tint=0x3c5a6a, n=18); pot(g, [(0, .30), (.094, .40)][::1], (w / 2 - .32, F, d / 2 - 1.10), tint=0x14181c, n=14); closed_umbrella(g, w / 2 - .36, d / 2 - 1.11, .10, .4, 0xb23428, .80, F + .04); closed_umbrella(g, w / 2 - .28, d / 2 - 1.07, -.09, 1.2, 0x2f4a80, .74, F + .04)
    geta(g, -.15, .124, d / 2 + .40, .06, 1.16, 0x23242c); geta(g, .17, .124, d / 2 + .37, -.10, .76, 0xc22c26)
    # how tall they were: knife cuts in the post between them, blue thread for him, red for her. Hers stop first
    fill, line, dot = pen(g, flat(d / 2 - .12 + .0762), 'planks'); [(line([(-.046, F + y), (-.006, F + y + .003)], .0085, 0xf0cc9c, .5), dot(-.056, F + y + .001, .0055, .0055, 0x4a86e0, n=8)) for y in (.70, .79, .87, .96, 1.05, 1.13, 1.22, 1.30)]; [(line([(.006, F + y), (.046, F + y + .003)], .0085, 0xf0cc9c, .5), dot(.056, F + y + .001, .0055, .0055, 0xe03a2c, n=8)) for y in (.56, .65, .74, .82, .90)]
    back()
