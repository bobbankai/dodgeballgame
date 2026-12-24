"""The six places. python tools/env/levels.py l1 [l2 ...] -> public/env/<name>.bin"""
import sys, os
from kit import *
from kit2 import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/env/')


def l1():
    """Lantern Rain: a forest road, a bridge, a drowned street of lanterns, a square, and the shrine above."""
    g = Geo(11); r = g.r; road = [(0, 14), (0, -6), (4, -20), (0, -34), (0, -52), (0, -94), (0, -112)]
    def h(X, Z):
        d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .05, 4); rise = smooth(5, 26, d) * (5 + 5 * n) + smooth(20, 60, d) * 9; base = 2.2 * smooth(-30, -8, Z); y = base + rise
        st = smooth(-51, -54, Z) * smooth(-108, -100, Z); flat = smooth(17, 11.5, np.abs(X)); y = y * (1 - st * flat) + st * flat * (-.02 + .05 * n); sq = np.hypot(X, Z + 101); y = np.where(sq < 14, y * smooth(11.5, 14, sq) + (-.03 + .04 * n) * (1 - smooth(11.5, 14, sq)), y)
        cy = np.hypot(X, Z + 141); up = 1 - smooth(18, 24, cy); up = np.maximum(up, smooth(-113, -124, Z) * smooth(-150, -141, Z) * (1 - smooth(5, 9, np.abs(X)))); y = y * (1 - up) + 4.6 * up; pad = (1 - smooth(7.5, 12, np.abs(X))) * (1 - smooth(6, 10, np.abs(Z + 162.5))); y = y * (1 - pad) + 4.6 * pad; hill = smooth(-114, -128, Z) * smooth(19, 40, cy) * (1 - pad); y = y + hill * 5
        ch = np.exp(-((Z + 43.5 - 2.5 * np.sin(X * .08)) / 3.1) ** 4); y = y * (1 - ch) + (-1.7 + .4 * n) * ch
        dd = np.minimum(d, 99); y += .10 * n * (1 - st * flat) * smooth(0, 4, dd); return y
    T = Terrain(210, 281, h, 0, -72); X, Z = T.X, T.Z; d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .11, 3); W = T.W
    st = (Z < -51) & (Z > -111) & (np.abs(X) < 13); cy = np.hypot(X, Z + 141); W[..., 1] = np.clip(np.where(st, 1, 0) + (1 - smooth(1.5, 2.6, d + n)) * (Z < -34) + (1 - smooth(15, 17.5, cy + n * 2)) + (np.abs(X) < 6.6) * (np.abs(Z + 162.5) < 5) + (1 - smooth(1.7, 2.5, np.abs(X) + .5 * n)) * (Z < -117) * (Z > -128), 0, 1); W[..., 2] = np.clip((1 - smooth(1.6, 3.6, d + n * 1.6)) * (Z >= -40), 0, 1); W[..., 0] = np.clip(smooth(2.2, 4.5, d + n * 2) * (1 - W[..., 1]), 0, 1); W[..., 3] = np.clip(smooth(7, 15, d + n * 6) * .8 * (1 - W[..., 1]), 0, 1); T.C[:] = .5
    G = lambda x, z: float(T.at(np.array(x, float), np.array(z, float)))
    # road through the cedars
    with g.at(0, G(0, 2), 2): torii(g, 4.6, 5.0); c = g.at(0, 3.62, .2); c.__enter__(); shimenawa(g, 3.9, .09, .28); c.__exit__()
    for i, (x, z) in enumerate([(-2.9, -1), (-3.1, -2.2), (-3.0, -3.4), (-3.2, -4.6), (3.6, -13.5), (3.4, -14.7)]):
        with g.at(x, G(x, z) - .02, z, .9 if x < 0 else -1.2, k=r.uniform(.85, 1.1)): jizo(g)
        if i % 2 == 0:
            with g.at(x + (.0), G(x, z), z + .02, r.uniform(0, 6)): c = g.at(-.25, .0, -.12); c.__enter__(); kasa(g, .5, [0xa8342c, 0x35508a, 0xd0a040][i % 3], tilt=.12); c.__exit__()
    for x, z in [(2.7, 4.5), (-2.7, -9), (6.6, -19.5), (-1.9, -30.5), (2.6, -33)]:
        with g.at(x, G(x, z) - .03, z, r.uniform(0, 6)): toro(g, r.uniform(1.7, 2.0))
    with g.at(-2.4, G(-2.4, 8), 8, .3): doll_post(g); mark(g, 'doll0', 1.4, 0, .4)
    for p in scatter(74, (-46, -40, 46, 24), 3, lambda x, z: seg_d(np.array(x), np.array(z), road)[0] > 5.2, 3.1):
        with g.at(p[0], G(*p) - .2, p[1], r.uniform(0, 6)): cedar(g, r.uniform(11, 18), dens=.8 if abs(p[0]) < 20 else .5)
    for p in scatter(40, (-14, -38, 14, 14), 5, lambda x, z: 2.9 < seg_d(np.array(x), np.array(z), road)[0] < 9 and level(T, x, z), 1.1):
        with g.at(p[0], G(*p) - .05, p[1], r.uniform(0, 6)): (hydrangea(g) if r.uniform() < .6 else bush(g, r.uniform(.5, .9)) if r.uniform() < .7 else g.rock((r.uniform(.8, 2), r.uniform(.6, 1.3), r.uniform(.8, 1.8))))
    for p in scatter(120, (-26, -40, 26, 16), 51, lambda x, z: seg_d(np.array(x), np.array(z), road)[0] > 3.2 and level(T, x, z), 1.0):
        with g.at(p[0], G(*p), p[1], r.uniform(0, 6)): ferns(g, int(r.integers(1, 4)), r.uniform(.6, .95), [0x3a6a3a, 0x4a7a3c, 0x2f6048][int(r.integers(0, 3))])
    # river and bridge
    with g.at(0, .1, -43.5): bridge(g, 13.5, 3.4, 1.25)
    for p in scatter(26, (-40, -50, 40, -37), 8, lambda x, z: abs(x) > 3.4, 2.0): g.rock((r.uniform(1, 3), r.uniform(.8, 1.8), r.uniform(1, 2.6)), (p[0], G(*p) - .1, p[1]))
    for sx in (-1, 1):
        with g.at(sx * 2.7, G(sx * 2.7, -35.6), -35.8): lantern_post(g); c = g.at(.55 * 1, 2.55, 0); c.__enter__(); chochin(g, 0, .2, .5, pw=4.5, rad=9); c.__exit__()
    # the drowned street
    z = -56.5; cloths = [0x2c3f78, 0x8a2a2a, 0x3a5a4a, 0x5a3a6a, 0xa8702c]; k = 0
    for side in (-1, 1):
        z = -56 - (side > 0) * 1.2
        while z > -91:
            w = r.uniform(5.2, 7.4); d_ = 6.; 
            with g.at(side * (5.1 + d_ / 2 + r.uniform(-.15, .25)), -.12, z - w / 2, -side * np.pi / 2): machiya(g, w, d_, 2 if r.uniform() < .72 else 1, rgb(WOOD) * r.uniform(.75, 1.1), lit=1. if r.uniform() < .8 else 0, cloth=cloths[k % 5], back=False, roof_t=[0x4b5262, 0x444c58, 0x56504e][k % 3], h2=r.uniform(1.9, 2.4), wait=-64.68 if side < 0 else None); k += 1
            z -= w + r.uniform(.5, 1.5)
    for i, zz in enumerate(np.arange(-58, -92, -6.4)): rope_lights(g, (-4.7, 4.3 + .3 * (i % 2), zz), (4.7, 4.5 - .3 * (i % 2), zz - r.uniform(-1.5, 1.5)), 5, .30, [0xff9a58, 0xff8248, 0xffb070][i % 3], r=.19, pw=3.0)
    for i in range(26):
        s_ = r.choice([-1, 1]); x, zz = s_ * r.uniform(3.7, 4.7), r.uniform(-92, -57)
        with g.at(x, -.03, zz, r.uniform(0, 6)): [barrel, crate, jar, sacks, crate][int(r.integers(0, 5))](g)
    for x, zz in [(-3.6, -63), (3.8, -71), (-3.9, -84), (3.5, -89)]:
        with g.at(x, -.02, zz, r.uniform(0, 6)): kasa(g, .7, [0xb8372a, 0x35508a, 0xe0b060, 0x7a3a6a][int(abs(zz)) % 4], tilt=1.25)
    for x, zz in [(4.75, -66), (-4.75, -78), (4.75, -86)]:
        with g.at(x, 0, zz, 0): pole(g, 7.4, 2, False)
    wires(g, (4.75, 7.0, -66), (-4.75, 7.0, -78)); wires(g, (-4.75, 7.0, -78), (4.75, 7.0, -86)); wires(g, (4.75, 7, -66), (12, 9, -40))
    with g.at(3.4, 0, -55.2, -.5): doll_post(g); mark(g, 'doll1', -1.4, 0, .4)
    # square
    with g.at(-4.6, -.05, -101.5): well(g)
    with g.at(6.6, -.1, -103.5): ends = tree(g, 8.5, 'maple', 0x5a1f1c, 0xb04a30, blobs=11, spread=1.25)
    for a in np.linspace(0, TAU, 15)[:-1]:
        x, zz = np.sin(a) * 13.6, -101 + np.cos(a) * 13.2
        if abs(x) > 5: 
            with g.at(x * 1.18, -.1, zz * 1. + (zz + 101) * .15, a + np.pi): machiya(g, r.uniform(5, 6), 5, 1 if r.uniform() < .5 else 2, rgb(WOOD) * r.uniform(.7, 1.1), lit=1. if r.uniform() < .7 else 0, back=False, cloth=cloths[k % 5]); k += 1
    rope_lights(g, (-9.5, 4.4, -96), (6.4, 5.2, -103), 6, .45, pw=2.8); rope_lights(g, (6.4, 5.2, -103), (-9, 4.4, -108), 6, .5, pw=2.8)
    with g.at(4.4, 0, -108.6, -.7): doll_post(g); mark(g, 'doll2', -1.2, 0, .6)
    for i in range(12):
        a = r.uniform(0, TAU); x, zz = np.sin(a) * 9.6, -101 + np.cos(a) * 9.6
        if abs(x) > 4.5: 
            with g.at(x, -.03, zz, a): [barrel, crate, jar, sacks][i % 4](g)
    # stairs under red gates, then the court
    with g.at(0, -.02, -112.4): steps(g, 5.0, 4.62 / 26, .42, 26, 0x858992)
    for i in range(5):
        zz = -113.4 - i * 2.35; y = max(0, (-112.4 - zz) / .42 * 4.62 / 26)
        with g.at(0, y, zz): torii(g, 5.2, 4.5, r=.17)
    for sx in (-1, 1):
        for i in range(4): zz = -113 - i * 3.3; y = (-112.4 - zz) / .42 * 4.62 / 26; c = g.at(sx * 3.5, max(0, y) - .1, zz, 0); c.__enter__(); toro(g, 1.9); c.__exit__()
    with g.at(0, 4.6, -162.5): shrine(g, 11, 8)
    for a in np.linspace(0, TAU, 17)[:-1]:
        x, zz = np.sin(a) * 17.0, -141 + np.cos(a) * 17.0
        if abs(x) < 4: continue
        with g.at(x, 4.55, zz, a): toro(g, 2.0, lit=True)
    for a in np.linspace(.35, TAU - .35, 18):
        x, zz = np.sin(a) * 19.4, -141 + np.cos(a) * 19.4
        if zz < -156 and abs(x) < 9: continue
        with g.at(x, 4.45, zz, a): fence(g, 6.0, 1.9, 0x7a3a2c)
    for i in range(34):  # umbrellas people left behind
        a = r.uniform(0, TAU); R = r.uniform(14.2, 18.4); x, zz = np.sin(a) * R, -141 + np.cos(a) * R
        if abs(x) < 4 and zz > -141: continue
        with g.at(x, 4.6 + (.45 if i % 3 else 0), zz, r.uniform(0, 6)): kasa(g, r.uniform(.5, .75), [0xb8372a, 0x35508a, 0xe0b060, 0x7a3a6a, 0x3a6a5a, 0xe8dcc8][i % 6], tilt=1.3 if i % 3 else .1, handle=i % 3 == 0)
    for sx in (-1, 1):
        with g.at(sx * 11.5, 4.5, -156): tree(g, 11, 'broad', 0x1d3d38, 0x4c7a54, blobs=12, spread=1.2)
    for p in scatter(80, (-60, -172, 60, -48), 9, lambda x, z: abs(x) > 17 + (z < -112) * 5 and np.hypot(x, z + 141) > 23, 3.6):
        with g.at(p[0], G(*p) - .2, p[1], r.uniform(0, 6)): (cedar(g, r.uniform(10, 17), dens=.5) if r.uniform() < .8 else bamboo(g, 8))
    for p in scatter(26, (-26, -165, 26, -120), 12, lambda x, z: np.hypot(x, z + 141) > 19 and abs(x) > 4.5 and level(T, x, z, .35), 1.4):
        with g.at(p[0], G(*p) - .05, p[1]): hydrangea(g, 6)
    for p in scatter(34, (-30, -176, 30, -159), 61, lambda x, z: np.hypot(x, z + 141) > 20.5, 3.0):
        with g.at(p[0], G(*p) - .4, p[1], r.uniform(0, 6)): cedar(g, r.uniform(12, 19), dens=.6)
    for p in scatter(60, (-30, -168, 30, -118), 62, lambda x, z: np.hypot(x, z + 141) > 18.4 and abs(x) > 4.5 and level(T, x, z), 1.2):
        with g.at(p[0], G(*p), p[1], r.uniform(0, 6)): ferns(g, 3, r.uniform(.6, .95), 0x3a6a3a)
    mark(g, 'start', 0, 0, 9, np.pi); mark(g, 'f1', 1, 0, -8, np.pi, r=9); mark(g, 'f2', 1, 0, -27, np.pi, r=8); mark(g, 'bridge', 0, 0, -43.5, np.pi, r=5); mark(g, 'f3', 0, 0, -66, np.pi, r=9); mark(g, 'f4', 0, 0, -82, np.pi, r=9); mark(g, 'f5', 0, 0, -101, np.pi, r=10); mark(g, 'stairs', 0, 0, -113, np.pi, r=4); mark(g, 'boss', 0, 0, -141, np.pi, r=15); mark(g, 'altar', 0, 0, -151, 0)
    mask = lambda X, Z: ((np.where(Z > -34, seg_d(X, Z, road)[0] < 5.0, True)) & (np.where((Z < -111) & (Z > -126), np.abs(X) < 2.6, True)) & (np.where(Z <= -125.5, np.hypot(X, Z + 141) < 16.6, True)) & (Z < 12) & (np.where((Z < -34) & (Z > -53), np.abs(X) < 1.55 + 4 * ((Z > -36.4) | (Z < -50.6)), True)))
    finish(g, OUT + 'l1.bin', T, walk=walkgrid((-16, -160, 16, 14), .25, seeds=[(0, 9)], water=-.5, mask=mask), extra=dict(water=dict(y=-.045, size=260, z=-60, deep=0x0c1626, shallow=0x1c2c3c, calm=.82, foam=.10, clear=.8), ground=dict(layers=['grass', 'paving', 'dirt', 'litter'], tints=[0x2f4a2c, 0x5a6070, 0x54483e, 0x4a3c2c], scales=[3, 3.4, 3, 2.6], base='dirt', baseTint=0x4a4038), grass=dict(root=0x1e3320, tip=0x5c8a52, h=.42, count=70000, radius=22)))

AUT = [(0xa03418, 0xf08a34), (0xb82c1c, 0xe8602c), (0xc86a1c, 0xf6c04a), (0x8a2a20, 0xd84a30), (0xb8781c, 0xf0c850)]
def maple(g, h, k=None, blobs=9, **o): a, b = AUT[int(g.r.integers(0, 5)) if k is None else k]; return tree(g, h, 'maple', a, b, trunk=0x4a3a34, blobs=blobs, spread=o.pop('spread', 1.2), **o)


def l2():
    """Nine Days' Dance: a maple valley at the golden hour, an empty festival, a stage on still water."""
    g = Geo(22); r = g.r; road = [(0, 14), (0, -12), (-4, -32), (0, -46), (0, -70), (0, -92)]; PZ = -121.
    def h(X, Z):
        d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .05, 4); base = 3.0 * smooth(-44, -8, Z); y = base + smooth(5.5, 24, d) * (4 + 5 * n) + smooth(20, 60, d) * 12
        c1 = np.hypot(X, Z + 12); y = np.where(c1 < 14, y * smooth(9, 14, c1) + (3.0 * smooth(-44, -8, Z) + .1 * n) * (1 - smooth(9, 14, c1)), y); c2 = np.hypot(X + 4, Z + 32); y = np.where(c2 < 13, y * smooth(8, 13, c2) + base * (1 - smooth(8, 13, c2)), y)
        fest = smooth(-41, -46, Z) * (1 - smooth(-90, -93, -np.abs(Z)) * 0) * smooth(15, 10, np.abs(X)) * smooth(-94, -90, Z); y = y * (1 - fest) + fest * (.02 + .05 * n); pl = np.hypot(X, Z + 82); y = np.where(pl < 15, y * smooth(11.5, 15, pl) + (.02 + .05 * n) * (1 - smooth(11.5, 15, pl)), y)
        po = np.hypot(X * .86, (Z - PZ) * 1.0); k = 1 - smooth(25, 33 + 17 * smooth(-112, -128, Z), po + 3 * n); y = y * (1 - k) + (-1.9 + .4 * n) * k; hill = smooth(34, 70, po) * smooth(-108, -150, Z); y = np.where((np.abs(X) < 5) & (Z > -92.6), np.maximum(y, .0), y); return y + hill * 13
    T = Terrain(220, 287, h, 0, -76); X, Z = T.X, T.Z; d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .11, 3); W = T.W; fest = (Z < -45) & (Z > -92) & (np.abs(X) < 9.5 + 2 * n)
    W[..., 1] = np.clip(np.where(fest, 1, 0) + (1 - smooth(9.5, 11.5, np.hypot(X, Z + 82) + n)), 0, 1); W[..., 2] = np.clip((1 - smooth(1.7, 3.8, d + n * 2)) * (Z > -48), 0, 1); W[..., 3] = np.clip(smooth(-.25, .25, n) * .8 * (1 - W[..., 1] * .75) * smooth(1.2, 3., d), 0, 1); W[..., 0] = np.clip(1 - W[..., 1] - W[..., 2] - W[..., 3] * .6, 0, 1); T.C[:] = .5; G = lambda x, z: float(T.at(np.array(x, float), np.array(z, float)))
    with g.at(0, G(0, 3), 3): torii(g, 4.8, 5.2); c = g.at(0, 3.8, .2); c.__enter__(); shimenawa(g, 4.1, .1, .3); c.__exit__()
    for x, z in [(2.9, 6), (-2.9, 6), (-8.4, -10), (8.2, -15), (-1.6, -22), (-9.6, -29), (1.6, -36)]:
        with g.at(x, G(x, z) - .03, z, r.uniform(0, 6)): toro(g, r.uniform(1.7, 2.0))
    with g.at(-2.5, G(-2.5, 7.5), 7.5, .3): doll_post(g); mark(g, 'doll0', 1.4, 0, .4)
    for i in range(6): 
        x, z = -9.8 + i * .85, -37.2 - (i % 2) * .4
        with g.at(x, G(x, z), z, .1): jizo(g, r.uniform(.85, 1.1))
    ph = lambda x, z: np.hypot(x * .86, z - PZ)
    for i, p in enumerate(scatter(92, (-52, -165, 52, 24), 3, lambda x, z: seg_d(np.array(x), np.array(z), road)[0] > (11.5 if -96 < z < -42 else 5.4) and np.hypot(x, z + 12) > 10.5 and np.hypot(x + 4, z + 32) > 9.5 and np.hypot(x, z + 82) > 13 and ph(x, z) > 30, 3.6)):
        near = abs(p[0]) < 24; far_ = seg_d(p[0], p[1], road)[0] > 26
        with g.at(p[0], G(*p) - .15, p[1], r.uniform(0, 6)): (maple(g, r.uniform(7, 11), blobs=8 if near and not far_ else 5, dens=.85 if not far_ else .55) if r.uniform() < .82 else cedar(g, r.uniform(11, 16), 0x2c4030, 0x6a7a44, dens=.5))
    for p in scatter(74, (-62, -182, 62, -116), 41, lambda x, z: ph(x, z) > (34 if z > -126 else 29.5), 4.0):
        with g.at(p[0], G(*p) - .15, p[1], r.uniform(0, 6)): maple(g, r.uniform(7, 10), blobs=6, dens=.6)
    for p in scatter(150, (-58, -178, 58, -128), 43, lambda x, z: ph(x, z) > 31, 2.6):
        a, b = AUT[int(r.integers(0, 5))]; q = r.uniform(1.4, 2.8)
        with g.at(p[0], G(*p) - .5, p[1], r.uniform(0, 6)): bush(g, q, 'maple', a, b, 22, q * .95)
    # the valley closes in behind the stage: crowns shoulder to shoulder, dark cedars standing among them
    for p in scatter(210, (-74, -196, 74, -118), 47, lambda x, z: ph(x, z) > (37 if z > -126 else 33.5), 3.7):
        a, b = AUT[int(r.integers(0, 5))]; q = r.uniform(2.2, 3.7); hh = r.uniform(1.6, 4.6)
        with g.at(p[0], G(*p) - .3, p[1], r.uniform(0, 6)): g.tube([[0, -.3, 0], [.1, hh * .6, 0], [0, hh + .3, 0]], [.24, .17, .08], 6, 'bark', 0x4a3830, 2); blob(g, [0, hh + q * .45, 0], [q * 1.1, q * .74, q * 1.1], 40, q * .80, 'maple', a, b, sway=.4)
    for p in scatter(44, (-76, -198, 76, -124), 49, lambda x, z: ph(x, z) > 38, 6.):
        with g.at(p[0], G(*p) - .2, p[1], r.uniform(0, 6)): cedar(g, r.uniform(12, 19), 0x24403c, 0x5a7a54, dens=.42)
    for p in scatter(70, (-24, -92, 24, 14), 5, lambda x, z: 3.0 < seg_d(np.array(x), np.array(z), road)[0] < 12 and not (abs(x) < 9.8 and z < -42) and np.hypot(x, z + 12) > 9.4 and np.hypot(x + 4, z + 32) > 8.4 and level(T, x, z), 1.2):
        with g.at(p[0], G(*p) - .05, p[1], r.uniform(0, 6)): (bush(g, r.uniform(.5, .9), 'maple', 0xb03c1c, 0xf0a040, 18) if r.uniform() < .5 else g.rock((r.uniform(.8, 2), r.uniform(.6, 1.3), r.uniform(.8, 1.8))))
    S_ = [(p[0] + dx, G(p[0] + dx, p[1] + dz) - .06, p[1] + dz) for p in scatter(34, (-20, -46, 20, 12), 71, lambda x, z: 3.4 < seg_d(np.array(x), np.array(z), road)[0] < 14 and np.hypot(x, z + 12) > 9.8 and np.hypot(x + 4, z + 32) > 9 and level(T, x, z), 2.0) for dx, dz in r.normal(size=(4, 2)) * .5]; susuki(g, S_, 1.15)
    # the festival nobody came to
    clo = [(0xc8372c, 0xf2e8d0), (0x2c4a8a, 0xf2e8d0), (0xd8902c, 0x7a2a20), (0x3a6a4a, 0xf2e8d0), (0x7a3a6a, 0xf0d8a0)]; k = 0
    for sx in (-1, 1):
        for i in range(6):
            z = -48.4 - i * 3.9 - (sx > 0) * .8
            with g.at(sx * 6.5, 0, z, -sx * np.pi / 2 + r.uniform(-.05, .05)): stall(g, 3.0, clo[k % 5], ['mask', 'fruit', 'sweet'][k % 3]); k += 1
        for i in range(5):
            with g.at(sx * 5.0, 0, -47 - i * 5.8): nobori(g, 3.6, [0xb8372a, 0x2c3f78, 0xd8a040][i % 3])
    for i, zz in enumerate(np.arange(-48, -72, -4.8)): rope_lights(g, (-6.5, 4.2, zz), (6.5, 4.4, zz - 1.2), 7, .5, [0xff9a58, 0xff8248, 0xffc070][i % 3], r=.2, pw=2.6)
    for sx in (-1, 1):
        for zz in (-48, -52.8, -57.6, -62.4, -67.2, -72): g.box(.10, 4.6, .10, (sx * 6.5, 0, zz), 'beam', DARK, .012)
    with g.at(0, 0, -73.2): torii(g, 6.4, 6.2, r=.24); c = g.at(0, 4.7, .3); c.__enter__(); shimenawa(g, 5.6, .16, .4, 5); c.__exit__()
    for a in np.linspace(.5, TAU - .5, 9):
        x, zz = np.sin(a) * 11.6, -82 + np.cos(a) * 11.4
        if abs(x) < 4: continue
        with g.at(x, 0, zz, a + np.pi): (toro(g, 2.1) if r.uniform() < .5 else jar(g, .9))
    with g.at(-8.6, 0, -84, .9): # the big drum
        [g.box(.2, 1.5, .2, (x, 0, z), 'planks', RED, .02) for x in (-.6, .6) for z in (-.7, .7)]; g.lathe([(0, .82), (.66, .82), (.70, .78), (.86, .3), (.88, 0), (.86, -.3), (.70, -.78), (.66, -.82), (0, -.82)], (0, 1.75, 0), 22, 'planks', 0x7a2a1c, rot=rx(np.pi / 2)); [g.lathe([(0, .012), (.62, .01)], (0, 1.75, s * .82), 20, 'plaster', 0xe8dcc0, rot=rx(np.pi / 2 * s)) for s in (1, -1)]
    with g.at(5.6, 0, -90.2, -.5): doll_post(g); mark(g, 'doll1', -1.2, 0, .6)
    # over the water
    with g.at(0, .53, -99.6, pitch=.0534): bridge(g, 17.7, 3.6, .75)
    with g.at(0, 0, PZ): stage(g, 12.6, 1.0)
    with g.at(0, -.4, PZ - 20.5): shrine(g, 10, 7, h=3.4, base=1.2)
    g.box(4.0, .12, 7.6, (0, .88, PZ - 14.6), 'planks', 0x9a6a44, .012, seg=2); g.box(3.6, .3, 7.4, (0, .55, PZ - 14.6), 'planks', RED, .02)
    for sx in (-1, 1):
        for i, a in enumerate((.62, 1.18, 1.96, 2.52)):
            x, zz = sx * np.sin(a) * 12.9, PZ + np.cos(a) * 12.9
            with g.at(x, 1.0, zz): g.box(.13, 3.6, .13, (0, 0, 0), 'planks', RED, .015); g.beam([0, 3.4, 0], [-sx * .6, 3.55, 0], .07, tint=DARK); c = g.at(-sx * .55, 3.5, 0); c.__enter__(); chochin(g, 0, .3, .74, 0xffb070, pw=5.4, rad=11); c.__exit__()
        with g.at(sx * 20, -1.6, PZ - 8, -sx * .5): torii(g, 6, 7.4, r=.26)
        with g.at(sx * 5.4, .92, PZ + 10.9, sx * .46): bench(g, 2.2)  # turned to the stage, its seat .40 over the boards: what Kaito's pose needs (ch2, b67)
    for i in range(26):
        a, R = r.uniform(0, TAU), r.uniform(14.5, 25); x, zz = np.sin(a) * R, PZ + np.cos(a) * R
        if abs(x) < 3 and zz > PZ: continue
        with g.at(x, -.26, zz, r.uniform(0, 6)): g.box(.42, .05, .42, (0, 0, 0), 'planks', 0x8a6a4a, .01); g.box(.30, .34, .30, (0, .05, 0), 'plaster', 0xffb870, .01, glow=1.); [lamp(g, 0, .5, 0, 0xffa858, 1.6, 5) for _ in range(1) if i % 3 == 0]
    for p in scatter(34, (-34, -152, 34, -92), 9, lambda x, z: 26 < ph(x, z) < 31 and abs(x) > 5 and level(T, x, z, .6), 1.5): g.rock((r.uniform(1, 2.8), r.uniform(.8, 1.8), r.uniform(1, 2.4)), (p[0], G(*p) - .1, p[1]))
    mark(g, 'start', 0, 0, 9, np.pi); mark(g, 'f1', 0, 0, -12, np.pi, r=9); mark(g, 'f2', -4, 0, -32, np.pi, r=8); mark(g, 'f3', 0, 0, -58, np.pi, r=9.5); mark(g, 'f4', 0, 0, -82, np.pi, r=10); mark(g, 'bridge', 0, 0, -93, np.pi); mark(g, 'boss', 0, 0, PZ, np.pi, r=11.6); mark(g, 'seat', 5.4, 0, PZ + 10.2, np.pi)
    mask = lambda X, Z: (np.where(Z > -44, (seg_d(X, Z, road)[0] < 5.) | (np.hypot(X, Z + 12) < 9.6) | (np.hypot(X + 4, Z + 32) < 8.6), True)) & (np.where((Z <= -44) & (Z > -72), np.abs(X) < 4.9, True)) & (np.where((Z <= -72) & (Z > -92), np.hypot(X, Z + 82) < 11, True)) & (np.where((Z < -91.4) & (Z > -109), np.abs(X) < 1.6, True)) & (np.where(Z < -108.6, np.maximum(np.maximum(np.abs(X), np.abs(Z - PZ)), (np.abs(X) + np.abs(Z - PZ)) * .7071) < np.where(np.abs(X) < 1.6, 13, 12.1), True)) & (Z < 12)
    finish(g, OUT + 'l2.bin', T, walk=walkgrid((-16, -136, 16, 14), .25, seeds=[(0, 9)], water=-.2, mask=mask), extra=dict(steps='step_wood', water=dict(y=-.28, size=300, z=-90, deep=0x1c2a34, shallow=0x5a4a38, calm=.9, foam=.10, clear=.7), ground=dict(layers=['grass', 'paving', 'dirt', 'litter'], tints=[0x7a7a34, 0x9a8a78, 0x8a6a4a, 0xb05a28], scales=[3, 3.4, 3, 2.4], base='dirt', baseTint=0x7a5a40), grass=dict(root=0x6a5a24, tip=0xd8a848, h=.40, count=64000, radius=22)))


def l3():
    """The Last Train, first half: a mountain halt in the snow."""
    g = Geo(33); r = g.r; road = [(0, 16), (0, -8), (0, -24)]
    def h(X, Z): d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .05, 4); y = smooth(8, 26, np.minimum(d, 99)) * (3 + 4 * n) * smooth(-24, -12, Z) + smooth(24, 70, np.abs(X)) * 8 * (.6 + n) + smooth(-52, -80, Z) * 14 * (.8 + .4 * n); sq = np.hypot(X * .8, Z + 14); y = np.where(sq < 16, y * smooth(11, 16, sq), y); y = y * smooth(-24, -20, Z) + (1 - smooth(-24, -20, Z)) * (y * smooth(26, 40, np.abs(X)) + smooth(-52, -80, Z) * 14 * (.8 + .4 * n)); y = y * (1 - smooth(29, 33, X) * smooth(-34, -38, Z) * smooth(-50, -46, Z)) + 9.5 * smooth(34.9, 38.5, X) * smooth(-62, -50, Z) * smooth(-24, -35, Z); return y + .10 * n
    T = Terrain(190, 255, h, 0, -26); X, Z = T.X, T.Z; d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .11, 3); W = T.W; W[..., 1] = np.clip((1 - smooth(1.2, 3.0, d + n * 1.4)), 0, 1) * .8; W[..., 2] = np.clip(smooth(-41.0, -41.8, Z) * smooth(-48.6, -47.8, Z), 0, 1); W[..., 0] = np.clip(1 - W[..., 1] - W[..., 2], 0, 1); T.C[:] = .5; G = lambda x, z: float(T.at(np.array(x, float), np.array(z, float)))
    for p in scatter(88, (-60, -78, 60, 24), 3, lambda x, z: seg_d(np.array(x), np.array(z), road)[0] > 6 and np.hypot(x * .8, z + 14) > 13 and not (-50 < z < -20 and abs(x) < 26) and not (abs(z + 43) < 6 and x < 38), 3.2):
        with g.at(p[0], G(*p) - .2, p[1], r.uniform(0, 6)): cedar(g, r.uniform(9, 16), 0x2c4a50, 0x88a8b0, dens=.75 if abs(p[0]) < 26 else .5)
    for x, z in [(3, 8), (-3, 3), (3.2, -2), (-8, -8), (8, -10), (-8.5, -19), (8.5, -19.5)]:
        with g.at(x, G(x, z) - .02, z, 0 if x < 0 else np.pi): lantern_post(g); c = g.at(.55, 2.55, 0); c.__enter__(); chochin(g, 0, .19, .46, 0xffb868, 0xffb060, pw=5, rad=9.5); c.__exit__()
    with g.at(0, 0, -27.6): station(g)
    with g.at(0, 0, -36.6): platform(g, 36, 6.4, 1.0)
    for i in range(4): g.box(3.4, .27, .42, (0, -.02 + i * .25 - .0, -31.95 - i * .42), 'masonry', 0x8a8d96, .03)
    g.box(6.8, .12, 3.4, (0, -.02, -31.6), 'paving', 0x8a8d96, .02); c = g.at(0, 0, -44.8, np.pi / 2); c.__enter__(); rail_track(g, 90, 45); c.__exit__()
    c = g.at(0, 0, -42.0 - 0.0, np.pi / 2); c.__enter__(); c.__exit__()
    with g.at(0, -.1, -42.1, np.pi / 2):
        rail_track(g, 90, 45)
        with g.mode('train'):  # it is not here yet; chapter three brings it in from the tunnel
            L0 = len(g.lights)
            with g.at(0, 0, -4.6): car_pass(g, 16, folk=5, ren=(-1, 9), lamps=False)
            with g.at(0, 0, 13): car_pass(g, 16, folk=8, lamps=False)
            coupling(g, 4.9, 3.5); coupling(g, -12.7, -13.8)
            with g.at(0, 0, -22.7, np.pi): loco(g)
            del g.lights[L0:]
    with g.at(34.1, -.1, -42.1, -np.pi / 2): tunnel(g)
    for x in (-16, 16): 
        with g.at(x, 0, -24.4): pole(g, 7.4, 2, True)
    wires(g, (-16, 7, -24.4), (16, 7, -24.4)); wires(g, (16, 7, -24.4), (44, 8, -24.4)); wires(g, (-16, 7, -24.4), (-44, 8, -24.4))
    for x, z, y in [(-9.5, -23.2, .2), (9.8, -23.5, -.3)]:
        with g.at(x, 0, z, y): (stall(g, 2.6, (0x2c4a8a, 0xe8e4d8), 'fruit') if x < 0 else busstop(g))
    for i in range(18): a = r.uniform(0, TAU); g.rock((r.uniform(.6, 1.8), r.uniform(.5, 1.1), r.uniform(.6, 1.6)), (np.sin(a) * 14.5, -.1, -12 + np.cos(a) * 11))
    for sx in (-1, 1):
        with g.at(sx * 12.6, 1.05, -35.2, 0): [crate(g), None]
    with g.at(-2.6, G(-2.6, 6.8), 6.8, .3): doll_post(g); mark(g, 'doll0', 1.4, 0, .4)
    with g.at(7.4, 1.05, -34.6, -2.6): doll_post(g); mark(g, 'doll1', .3, 0, .9)
    mark(g, 'start', 0, 0, 10, np.pi); mark(g, 'f1', 0, 0, -13, np.pi, r=10); mark(g, 'hall', 0, 0, -27.6, np.pi); mark(g, 'f2', 0, 0, -36.8, np.pi, r=13); mark(g, 'door', 3.5, 0, -39.0, np.pi); mark(g, 'plat', -4, 0, -37.6, np.pi)
    mask = lambda X, Z: (np.where(Z > -23.6, (seg_d(X, Z, road)[0] < 4.5) | (np.hypot(X * .9, Z + 14) < 10.6), True)) & (np.where((Z <= -23.6) & (Z > -33.0), np.abs(X) < 1.55, True)) & (np.where(Z <= -33.0, (np.abs(X) < 15) & (Z > -39.5), True)) & (Z < 13)
    finish(g, OUT + 'l3.bin', T, walk=walkgrid((-17, -42, 17, 15), .25, seeds=[(0, 9)], water=-.5, mask=mask), extra=dict(steps='step_snow', ground=dict(layers=['snow', 'snow', 'gravel', 'snow'], tints=[0xe8ecf8, 0xc4cce0, 0x6a7080, 0xe8ecf8], scales=[4, 3, 2.4, 4], base='snow', baseTint=0xdde4f4)))


def l3b():
    """The Last Train, second half: across a sea like a mirror, and the shallows where she makes her stand."""
    g = Geo(34); r = g.r; h = lambda X, Z: -.16 + .03 * NZ(np.stack([X, 0 * X, Z], -1), .06, 3); T = Terrain(260, 131, h, 10, -40); T.W[..., 0] = 1; T.C[:] = .5
    with g.mode('move'): # what slides past: sleepers just under the water, poles and wires, little lamps on stakes
        for k in range(-3, 9):
            z = 24 - k * 24.; g.tube([[-6.2, -.4, z], [-6.2, 3.6, z], [-6.2, 7.6, z]], [.14, .12, .10], 8, 'beam', 0x4a4048, 1); g.box(1.6, .1, .1, (-6.2, 7.0, z), 'beam', DARK, .01)
            for o in (-.6, .6): t = np.linspace(0, 1, 7)[:, None]; g.tube(np.array([-6.2 + o, 7.1, z]) + np.array([0, 0, -24.]) * t - np.array([0, 3.2, 0]) * t * (1 - t), .014, 3, 'metal', 0x15161c, 1)
            for zz in (0, -12): g.box(.07, 1.3, .07, (6.4, -.4, z + zz), 'beam', DARK, .008); g.box(.22, .28, .22, (6.4, .85, z + zz), 'plaster', 0xffc878, .01, glow=1.)
    c = g.at(0, -.05, 0); c.__enter__(); rail_track(g, 240, 60, 1.2); c.__exit__(); Z0 = 9
    def deck(z0, L, w=5.2): 
        with g.at(0, 0, z0 - L / 2): car_flat(g, L, w)
        return z0 - L
    a = deck(12, 16); coupling(g, a, a - 1.5)     # A 12 .. -4
    with g.at(-1.4, 1.2, 9.5): crate(g); 
    with g.at(1.6, 1.2, 10.4, .4): bench(g)
    with g.at(1.7, 1.2, 2.2, -1.2): doll_post(g); mark(g, 'doll0', -.9, 0, .9)
    b = deck(-5.5, 17, 5.6); coupling(g, b, b - 1.5) # B -5.5 .. -22.5
    for x, z in [(-2.2, -7), (2.2, -8.4), (2.2, -20.6), (-2.1, -21.4)]:
        with g.at(x, 1.2, z, r.uniform(0, 6)): [crate, barrel, sacks][int(r.integers(0, 3))](g)
    # C: the carriage whose roof you cross  -24 .. -41
    with g.at(0, 0, -33.5): car_pass(g, 17, 4.6, folk=3, ren=(1, 5))
    for q, z0, sgn in ((0, -20.4, 1), (1, -46.6, -1)):
        with g.at(0, 1.2, z0, 0 if sgn > 0 else np.pi): 
            n = 11
            for i in range(n): g.box(1.7, .10, .34, (0, (i + 1) * .262 - .1, -(i + .5) * .33), 'planks', 0x8a6040, .012); 
            for s in (-1, 1): g.beam([s * .88, -.05, .1], [s * .88, n * .262, -n * .33], .08, .24, 'planks', GREEN); g.beam([s * .88, .9, .1], [s * .88, n * .262 + .9, -n * .33], .05, .05, 'metal', BRASS)
    coupling(g, -42, -43.4); g.box(1.5, .08, 1.3, (0, 3.99, -24.4), 'planks', 0x8a6040, .012); g.box(1.5, .08, 1.3, (0, 3.99, -42.6), 'planks', 0x8a6040, .012)
    d_ = deck(-43.4, 18, 5.8) # D -43.4 .. -61.4
    for i, zz in enumerate(np.arange(-49.5, -60, -2.6)):
        for s in (-1, 1): g.box(.08, 3.2, .08, (s * 2.7, 1.2, zz), 'metal', IRON, .01)
        rope_lights(g, (-2.7, 4.35, zz), (2.7, 4.35, zz), 5, .35, [0xffc070, 0xffa858][i % 2], r=.14, pw=2.4)
    with g.at(-2.1, 1.2, -60.2, 1.4): doll_post(g); mark(g, 'doll1', .7, 0, .9)
    coupling(g, d_, d_ - 1.5)
    with g.at(0, 0, -71.4): car_pass(g, 17, 3.6, folk=11)
    coupling(g, -80, -81.1)
    with g.at(0, 0, -90., np.pi): loco(g)
    # the shallows
    BX, BZ = 40., -40.
    for a in np.linspace(0, TAU, 17)[:-1]:
        x, z = BX + np.sin(a) * 17.2, BZ + np.cos(a) * 17.2; g.box(.10, 1.6, .10, (x, -.4, z), 'beam', DARK, .01); g.box(.26, .34, .26, (x, 1.15, z), 'plaster', 0xffc878, .012, glow=1.); lamp(g, x, 1.3, z, 0xffb868, 3.6, 8)
    with g.at(BX + 27, -.6, BZ - 14, -1.1): torii(g, 9, 10, r=.36)
    with g.at(BX - 3, -.35, BZ - 30, .25): platform(g, 12, 3.4, .8)
    with g.at(BX + 16, -.4, BZ + 22, 2.4): busstop(g)
    mark(g, 'start', 0, 0, 8.5, np.pi); mark(g, 'f1', 0, 0, -13.5, np.pi, r=7.6); mark(g, 'f2', 0, 0, -33.5, np.pi, r=7.6); mark(g, 'f3', 0, 0, -52.5, np.pi, r=8); mark(g, 'end', 0, 0, -60, np.pi); mark(g, 'boss', BX, 0, BZ, np.pi, r=15)
    mask = lambda X, Z: np.where(np.abs(X) < 6, (np.abs(X) < np.where((Z < -20.2) & (Z > -24.9) | (Z < -42.1) & (Z > -46.8), .62, np.where((Z <= -24.9) & (Z >= -42.1), 1.95, 2.35))) & (Z < 11.4) & (Z > -60.9), np.hypot(X - BX, Z - BZ) < 16.4)
    finish(g, OUT + 'l3b.bin', T, walk=walkgrid((-4, -64, 58, 14), .2, seeds=[(0, 8.5), (BX, BZ)], water=-.6, mask=mask, step=.6), extra=dict(steps='step_wood', water=dict(y=-.03, size=900, x=0, z=-40, deep=0x0a1430, shallow=0x16285a, calm=1., foam=.0, clear=.35), ground=dict(layers=['gravel', 'gravel', 'gravel', 'gravel'], tints=[0x2a3a5a] * 4, scales=[4] * 4, base='gravel', baseTint=0x2a3a5a)))


def gtrain():
    """The train that goes through the arena. Nose at the origin, facing +z."""
    g = Geo(35); loco(g)
    with g.at(0, 0, -18.4): car_pass(g, 16, folk=21)
    finish(g, OUT + 'gtrain.bin')


def gbench():
    """A festival bench under red felt, and a tray of persimmons, for the afternoon two boys shared one."""
    g = Geo(77); r = g.r; bench(g, 1.96, 0x7a5236)
    u = np.linspace(-1.03, 1.03, 49); pr = np.array([(.245, .235), (.245, .30), (.243, .38), (.236, .468), (.222, .484), (.10, .487), (-.02, .487), (-.14, .487), (-.192, .484), (-.206, .468), (-.213, .38), (-.215, .30), (-.215, .25)]); lo = np.clip((.47 - pr[:, 1]) / .235, 0, 1)
    U, K = np.meshgrid(u, np.arange(len(pr)), indexing='ij'); wav = .016 * np.sin(U * 17 + 1.3) + .010 * np.sin(U * 31); Z = pr[K, 0] + wav * lo[K] * np.sign(pr[K, 0]); Y = pr[K, 1] + .006 * np.sin(U * 9) * lo[K]; V = np.stack([U, Y, Z], -1); L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pr, axis=0).T))])
    g.grid(V, uv=np.stack([U / SC['cloth'], L[K] / SC['cloth']], -1), layer='cloth', tint=0xb42c26, two=True)
    for i, z in ((0, 1), (len(pr) - 1, -1)): e = V[:, i]; W = np.stack([e + [0, .030, .0035 * z], e + [0, .016, .0035 * z]], 1); g.grid(W, layer='cloth', tint=0xe0b050, two=True)
    with g.at(.0, .487, .03, .12): # between them
        g.box(.30, .014, .22, (0, 0, 0), 'planks', 0x3a2620, .004); [g.box(*q, 'planks', 0x3a2620, .003) for q in ((.30, .024, .010, (0, .012, .108)), (.30, .024, .010, (0, .012, -.108)), (.010, .024, .22, (.146, .012, 0)), (.010, .024, .22, (-.146, .012, 0)))]
        for x, z, y in ((-.072, -.03, 0), (.008, -.045, 0), (-.03, .042, 0), (-.034, -.008, .052)):
            g.lathe([(0, .056), (.018, .060), (.034, .054), (.0405, .036), (.036, .014), (.020, .003), (0, .003)], (x, y + .013, z), n=14, layer='ceramic', tint=[0xf07a1e, 0xea6a18, 0xf58a2a][int(r.integers(0, 3))])
            [g.box(.020, .003, .012, (x + np.cos(a) * .011, y + .072, z + np.sin(a) * .011), 'cloth', 0x5a7a34, .001, rot=ry(-a)) for a in np.arange(4) * TAU / 4 + .4]; g.box(.005, .012, .005, (x, y + .072, z), 'bark', 0x4a3a28, .001)
        g.lathe([(.034, .058), (.040, .058), (.037, .030), (.022, .004), (.020, 0), (0, 0)], (.098, .014, .045), n=16, layer='ceramic', tint=0x44624a)
    finish(g, OUT + 'gbench.bin')


def l4():
    """The One Who Couldn't Let Go: a hill of planted swords, a fallen citadel, a dead cherry against the storm."""
    g = Geo(44); r = g.r; road = [(0, 16), (0, -14), (3, -34), (0, -52), (0, -68), (0, -90), (-2, -108), (0, -128)]
    lv = lambda Z: 1.2 * smooth(4, -30, Z) + 2.2 * smooth(-34, -46, Z) + 3.6 * smooth(-65.8, -73.4, Z) + 3.0 * smooth(-100, -116, Z)
    def h(X, Z):
        d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .045, 4); b = lv(Z); y = b + smooth(9, 40, d) * (3 + 6 * n) - smooth(26, 90, np.abs(X)) * 10 * smooth(-20, -60, Z); 
        for cx, cz, R in ((0, -14, 10.5), (0, -52, 11.5), (0, -88, 12.5), (0, -128, 16.5)): c = np.hypot(X - cx, Z - cz); k = 1 - smooth(R, R + 5, c); y = y * (1 - k) + (lv(np.maximum(np.minimum(Z, cz + R * .5), cz - R * .5) * 0 + cz) if cz not in (-88,) else 7.0 + 0 * Z) * k
        st = smooth(3.4, 2.4, np.abs(X)) * smooth(-63.5, -65, Z) * smooth(-76, -74, Z); y = y * (1 - st) + st * (3.4 + 3.6 * np.clip((-65.6 - Z) / 7.6, 0, 1) - .15); return y + .12 * n * smooth(1, 5, d)
    T = Terrain(230, 301, h, 0, -66); X, Z = T.X, T.Z; d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .10, 3); W = T.W; ct = np.minimum(np.hypot(X, Z + 52) - 9, np.hypot(X, Z + 88) - 10); W[..., 1] = np.clip(1 - smooth(-2, 1.6, ct + n * 5), 0, 1) * smooth(-.35, .05, n); W[..., 2] = np.clip(1 - smooth(1.1, 2.6, d + n * 2.4), 0, 1) * (1 - W[..., 1]); W[..., 0] = np.clip(1 - W[..., 1] - W[..., 2], 0, 1); W[..., 3] = np.clip(smooth(.18, .5, n), 0, 1) * .4; T.C[:] = .5; G = lambda x, z: float(T.at(np.array(x, float), np.array(z, float)))
    for i, p in enumerate(scatter(150, (-34, -150, 34, 16), 4, lambda x, z: 2.6 < seg_d(np.array(x), np.array(z), road)[0] and not (np.hypot(x, z + 52) < 11.5 or np.hypot(x, z + 88) < 12.5 or np.hypot(x, z + 128) < 15.5 or np.hypot(x, z + 14) < 9.6), 1.5)):
        with g.at(p[0], G(*p), p[1]): planted_sword(g, r.uniform(.05, .35), r.uniform(1.4, 1.9), [0x3a3f52, 0x5a2a2a, 0x2a4a5a][i % 3], [0x9a2a2a, None, 0xd8d0c0, None, 0x2c3f78, None][i % 6])
    # closer to the road they stand like people watching a procession
    r2 = np.random.default_rng(9)
    for i, p in enumerate(scatter(120, (-15, -33, 15, 11), 23, lambda x, z: 2.9 < seg_d(np.array(x), np.array(z), road)[0] < 13 and np.hypot(x, z + 14) > 10.2 and not (x < -2 and -34.5 < z < -28), 1.35)):
        with g.at(p[0], G(*p), p[1]): planted_sword(g, r2.uniform(.03, .30), r2.uniform(1.35, 2.0), [0x3a3f52, 0x5a2a2a, 0x2a4a5a, 0x7a2430][i % 4], [None, 0x9a2a2a, None, None, 0xd8d0c0, None, None, 0x2c3f78][i % 8], yaw=r2.uniform(0, TAU))
    # and the nine since the spring: a row by the gate, still upright, white cloth
    for i in range(9):
        x, z = -2.9 - i * .72, -31.2 - 1.5 * np.sin(i / 8 * np.pi)
        with g.at(x, G(x, z), z): planted_sword(g, r2.uniform(.01, .05), 1.72 - .05 * (i % 3), 0x7a2430, 0xe2dacb, yaw=r2.uniform(0, TAU))
    L = []
    for cx, cz, R, m in [(-6, 2, 4, 40), (7, -8, 5, 60), (-9, -24, 5, 60), (8, -34, 5, 50), (-5.8, -31.6, 2.6, 26), (-13, -52, 3, 30), (13, -60, 4, 40), (-9, -104, 6, 120), (9, -110, 6, 80), (-14, -122, 5, 80), (15, -130, 5, 80), (0, -146, 7, 110), (-13, -140, 5, 70)]:
        for _ in range(m): a, q = r.uniform(0, TAU), R * np.sqrt(r.uniform()); L.append([cx + np.sin(a) * q, 0, cz + np.cos(a) * q])
    L = np.array(L); L = L[(seg_d(L[:, 0], L[:, 2], road)[0] > 1.6) & (np.hypot(L[:, 0], L[:, 2] + 128) > 11) & (np.hypot(L[:, 0] - 4.4, L[:, 2] + 35.9) > 2.1)]; L[:, 1] = T.at(L[:, 0], L[:, 2]); lilies(g, L, .62)
    Q = [(p[0] + dx, p[1] + dz) for p in scatter(70, (-32, -140, 32, 12), 72, lambda x, z: 2.8 < seg_d(np.array(x), np.array(z), road)[0] < 26 and min(np.hypot(x, z + 14) - 10.4, np.hypot(x, z + 52) - 11.5, np.hypot(x, z + 88) - 12.5, np.hypot(x, z + 128) - 16) > 0, 2.2) for dx, dz in r.normal(size=(4, 2)) * .55]; susuki(g, [(x, G(x, z) - .06, z) for x, z in Q], 1.2)
    # the first gate, broken
    for sx in (-1, 1):
        with g.at(3 * .8 + sx * 7.4, G(3 + sx * 7.4, -37), -37.4, sx * .1): ruin(g, 9, 3.8, 5 + sx)
        g.box(.6, 5.4 if sx < 0 else 3.2, .6, (2.4 + sx * 2.7, G(2.4, -37) - .2, -37.4), 'beam', 0x4a3a34, .04, rot=rz(sx * .03))
    with g.mode('over'): g.beam([-1., G(2, -37) + 5.0, -37.4], [5.6, G(2, -37) + 2.9, -37.0], .5, .55, 'beam', 0x4a3a34)
    # court of the citadel
    for a in (.55, 1.15, 1.95, 2.6, 3.75, 4.35, 5.1, 5.75):
        with g.at(np.sin(a) * 13.4, G(np.sin(a) * 13.4, -52 + np.cos(a) * 13.4), -52 + np.cos(a) * 13.4, a): ruin(g, r.uniform(6, 9), r.uniform(1.8, 4.2), int(a * 100))
    with g.at(0, 3.40, -65.6): steps(g, 5.4, 3.62 / 20, .38, 20, 0x7a7e88)
    for sx in (-1, 1):
        with g.at(sx * 11.5, G(sx * 9, -76) - .3, -72.8, 0): ruin(g, 16, 5.4, 60 + sx, crown=-sx, red=1)
        for z in (-66.4, -73.8):
            with g.at(sx * 3.7, G(sx * 4.4, z), z): toro(g, 2.0, lit=z < -70, tint=0x6f747e)
    # upper court: what is left of the keep
    for a, L_, H_, cr in ((.9, 8, 3, 0), (1.6, 9, 5, 0), (2.35, 9, 6.0, -1), (3.95, 9, 6.2, 1), (4.7, 9, 4.4, 0), (5.4, 7, 2.6, 0)):
        with g.at(np.sin(a) * 15, 6.8, -88 + np.cos(a) * 14.6, a): ruin(g, L_, H_, int(a * 90), crown=cr)
    for i, (x, z, hh, t) in enumerate([(-8, -80, 6, .05), (8.6, -83, 4.6, -.12), (-9.4, -92, 7.4, .02), (9, -96, 6.6, -.04)]): g.box(.5, hh, .5, (x, 6.7, z), 'beam', 0x4a3a34, .035, rot=rz(t))
    m = g.mode('over'); m.__enter__(); g.beam([-9.4, 13.6, -92], [9, 12.8, -96], .42, .5, 'beam', 0x4a3a34)
    for i in range(7): x = -9 + i * 1.5; g.beam([x, 13.4, -92.1 - i * .3], [x + r.uniform(-.6, .6), 15.6 - abs(i - 3) * .3, -95.5], .16, .2, 'beam', 0x4a3a34)
    m.__exit__()
    for x, z, c in [(-5.6, -78.6, 0x7a2a24), (6.4, -99, 0x7a2a24), (-10, -86, 0x2c3458)]:
        with g.at(x, 6.9, z): nobori(g, 4.2, c, .7)
    # a small grave, tended
    gx, gz = -8.4, -105.; gy = G(gx, gz)
    with g.at(gx, gy, gz, .7): grave(g, 1.0); c = g.at(.19, .43, .205, .10, -.05, -.20); c.__enter__(); kite(g, .80); c.__exit__(); c = g.at(.0, 0, 1.0); c.__enter__(); mark(g, 'grave', 0, 0, .3, np.pi + .7); c.__exit__(); c = g.at(-.7, 0, .5); c.__enter__(); toro(g, 1.2); c.__exit__(); c = g.at(.62, .0, .35, .3); c.__enter__(); g.lathe([(0, .16), (.05, .15), (.075, .1), (.05, 0)], (0, 0, 0), 10, 'planks', 0xc8442e); g.lathe([(0, .19), (.02, .18), (.02, .15)], (0, 0, 0), 6, 'beam', DARK); c.__exit__()
    # the hilltop
    top = lv(np.array(-128.))
    foot = G(0, -149.5) - .35
    with g.at(0, foot, -149.5):
        ground = lambda x, z: G(x, -149.5 + z) - foot; posts = []
        def prop(p, r_, d):
            if len(posts) < 3 and (p[2] < 1 or abs(p[0]) > 5.5) and p[1] > 2.4: posts.append((p, r_, d))
        E, T_, R_ = cherry(g, 16.5, prop=prop, ground=ground); girdle(g, T_, R_)
        for p, r_, d in posts: crutch(g, p, r_, d, ground)
        bloom = np.round(E + [0, foot, -149.5], 2)
    for a in np.linspace(.4, TAU - .4, 14):
        x, z = np.sin(a) * 17.4, -128 + np.cos(a) * 17.4
        if abs(x) < 4 and z > -128: continue
        with g.at(x, G(x, z), z, a): (ruin(g, 3.6, 1.7, int(a * 77)) if r.uniform() < .4 else sotoba(g, r.uniform(1.6, 2.3)))
    for i in range(40): a, R = r.uniform(0, TAU), r.uniform(15.6, 22); x, z = np.sin(a) * R, -128 + np.cos(a) * R; c = g.at(x, G(x, z), z); c.__enter__(); planted_sword(g, r.uniform(.05, .4), 1.7, 0x3a3f52, [0x9a2a2a, None, None][i % 3]); c.__exit__()
    for p in scatter(60, (-80, -160, 80, 20), 11, lambda x, z: seg_d(np.array(x), np.array(z), road)[0] > 14, 3): g.rock((r.uniform(1, 5), r.uniform(.8, 3), r.uniform(1, 4)), (p[0], G(*p) - .2, p[1]), tint=0x6a6e7a)
    for p in scatter(20, (-60, -150, 60, 10), 12, lambda x, z: seg_d(np.array(x), np.array(z), road)[0] > 20, 6):
        with g.at(p[0], G(*p) - .2, p[1]): cherry(g, r.uniform(6, 9), wide=3, up=2, n2=4, n3=3, n4=0, ground=lambda x, z, p=p: G(p[0] + x, p[1] + z) - G(*p) + .2)
    with g.at(-2.4, G(-2.4, 7), 7, .3): doll_post(g); mark(g, 'doll0', 1.4, 0, .4)
    with g.at(4.6, 6.95, -78.4, -.8): doll_post(g); mark(g, 'doll1', -.6, 0, 1.)
    with g.at(3.4, G(3.4, -112), -112, -.6): doll_post(g); mark(g, 'doll2', -1.2, 0, .7)
    mark(g, 'start', 0, 0, 10, np.pi); mark(g, 'f1', 0, 0, -14, np.pi, r=10); mark(g, 'gate', 2.4, 0, -36, np.pi); mark(g, 'f2', 0, 0, -52, np.pi, r=10.5); mark(g, 'stairs', 0, 0, -64.6, np.pi); mark(g, 'f3', 0, 0, -88, np.pi, r=11.5); mark(g, 'boss', 0, 0, -128, np.pi, r=15); mark(g, 'tree', 0, 0, -141.5, 0)
    mask = lambda X, Z: (Z < 13) & (Z > -145) & ((seg_d(X, Z, road)[0] < np.where((Z < -63) & (Z > -75), 2.5, 5.5)) | (np.hypot(X, Z + 14) < 10.5) | (np.hypot(X, Z + 52) < 11) | (np.hypot(X, Z + 88) < 11.8) | (np.hypot(X, Z + 128) < 15.8) | (np.hypot(X - gx, Z - gz) < 4))
    finish(g, OUT + 'l4.bin', T, walk=walkgrid((-19, -147, 19, 15), .25, seeds=[(0, 10)], mask=mask), extra=dict(steps='step_grass', bloom=bloom.reshape(-1).tolist(), ground=dict(layers=['grass', 'paving', 'dirt', 'gravel'], tints=[0x5a6a3c, 0x767a84, 0x6a5a48, 0x6a6c74], scales=[3, 3.4, 3, 2.6], base='dirt', baseTint=0x5a4c40), grass=dict(root=0x3a4a28, tip=0xc0b468, h=.62, count=90000, radius=24)))


def l5():
    """The House at the End of the Rain: the town as it was that night, under a black sun."""
    g = Geo(55); r = g.r; HZ = -196.
    def h(X, Z):
        n = NZ(np.stack([X, 0 * X, Z], -1), .05, 4); y = -.10 + .07 * n + 0 * X; k = smooth(20, 44, np.abs(X)) * smooth(-60, -30, Z); y = y - .9 * smooth(6.5, 10, np.abs(X)) * smooth(-136, -140, Z) * smooth(-182, -178, Z); hh = np.hypot(X, Z - HZ + 1); y = y + 1.0 * (1 - smooth(9, 14, hh)); return y + k * 0
    T = Terrain(270, 325, h, 0, -90); X, Z = T.X, T.Z; n = NZ(np.stack([X, 0 * X, Z], -1), .10, 3); W = T.W; hh = np.hypot(X, Z - HZ + 1); W[..., 1] = np.clip((Z > -136) * (np.abs(X) < 14) + (np.abs(X) < 1.7 + n) * (Z <= -136), 0, 1); W[..., 0] = np.clip(1 - smooth(10, 13, hh + 2 * n), 0, 1) * (1 - (np.abs(X) < 1.2) * .7); W[..., 2] = np.clip(1 - W[..., 1] - W[..., 0], 0, 1); T.C[:] = .5; G = lambda x, z: float(T.at(np.array(x, float), np.array(z, float))); cl = [0x2c3f78, 0x8a2a2a, 0x3a5a4a, 0x5a3a6a]; k = 0
    for sx in (-1, 1):
        z = 14.
        while z > -92:
            w = r.uniform(5.4, 7.6); gap = -48 < z - w / 2 < -34; x = sx * (r.uniform(9.5, 10.6) if not gap else 16.5) + (sx * 3 if z < -60 else 0)
            with g.at(x, r.uniform(-1.1, -.35), z - w / 2, -sx * np.pi / 2 + r.uniform(-.07, .07), roll=r.uniform(-.05, .05)): machiya(g, w, 6, 2 if r.uniform() < .8 else 1, rgb(WOOD) * r.uniform(.5, .8), plaster=0xb8b4b0, lit=0 if r.uniform() < .82 else .8, cloth=cl[k % 4], back=False, lamps=False, roof_t=0x3c4250); k += 1
            z -= w + r.uniform(.4, 2.6)
    for i, z in enumerate((10, -10, -30, -52, -74)):
        for sx in (-1, 1):
            with g.at(sx * 6.0, -.1, z, 0 if sx > 0 else np.pi, roll=r.uniform(-.12, .12)): pole(g, 7.4, 2, i % 2 == 0)
    for z0, z1 in ((10, -10), (-10, -30), (-30, -52), (-52, -74)): wires(g, (6, 7, z0), (6, 7, z1), .8); wires(g, (-6, 7, z0), (-6, 7, z1), .8)
    for i in range(44): sx = r.choice([-1, 1]); x, z = sx * r.uniform(4.8, 7.4), r.uniform(-90, 10); c = g.at(x, -.12, z, r.uniform(0, 6), roll=r.uniform(-.4, .4)); c.__enter__(); [barrel, crate, jar, sacks, crate][int(r.integers(0, 5))](g); c.__exit__()
    for i in range(16): x, z = r.uniform(-4.4, 4.4), r.uniform(-92, 8); c = g.at(x, -.04, z, r.uniform(0, 6)); c.__enter__(); kasa(g, r.uniform(.5, .7), [0xb8372a, 0xb8372a, 0x35508a, 0xe0b060][i % 4], tilt=1.3); c.__exit__()
    L = []
    for _ in range(620):
        x, z = r.uniform(-26, 26), r.uniform(-190, 8)
        if z > -96 and abs(x) < 3.4 or np.hypot(x, z + 118) < 17 or (z < -132 and abs(x) < 1.7) or (z > -96 and abs(x) > 7): continue
        if NZ(np.array([[x, 0, z]]), .09, 2)[0] < -.05: continue
        L.append([x, 0, z])
    L = np.array(L); L[:, 1] = np.maximum(T.at(L[:, 0], L[:, 2]), -.6); lilies(g, L, .66)
    with g.at(0, -1.4, -140.6): torii(g, 11, 11, r=.42)
    for a in np.linspace(0, TAU, 21)[:-1]:
        x, z = np.sin(a) * 20.5, -118 + np.cos(a) * 20.5
        if abs(x) < 6: continue
        with g.at(x, r.uniform(-1.2, -.3), z, r.uniform(0, 6), roll=r.uniform(-.2, .2)): (toro(g, 2.3, lit=r.uniform() < .5, col=0xff6a4a) if r.uniform() < .6 else grave(g, 1.6))
    # the way home
    for i in range(7):
        z = -144 - i * 5.6; sx = 1 if i % 2 else -1
        with g.at(sx * 2.6, -.05, z, 0 if sx < 0 else np.pi): lantern_post(g); c = g.at(.55, 2.55, 0); c.__enter__(); chochin(g, 0, .18, .44, 0xffb868, 0xffb060, pw=5, rad=9); c.__exit__()
    y0 = G(0, HZ)
    with g.at(0, y0 - .02, HZ - 2): home(g)
    for x, z in [(-6.5, HZ + 3), (6.6, HZ + 2.4), (-7.4, HZ - 3), (7.6, HZ - 2)]:
        with g.at(x, G(x, z) - .05, z): hydrangea(g, 8, .8)
    with g.at(-9.4, G(-9.4, HZ + 1) - .1, HZ + 1): tree(g, 7.5, 'broad', 0x24402c, 0x5a8a4a, blobs=9)
    for x in (-3.4, 3.4): 
        with g.at(x * 1.35, G(x, HZ + 7), HZ + 7.4): fence(g, 5.4, 1.5, WOOD)
    with g.at(2.6, -.08, 6.4, -.4): doll_post(g); mark(g, 'doll0', -1.3, 0, .4)
    with g.at(3.6, -.08, -60, -.4): doll_post(g); mark(g, 'doll1', -1.3, 0, .4)
    with g.at(4.2, -.08, -94.5, -.4): doll_post(g); mark(g, 'doll2', -1.3, 0, .4)
    mark(g, 'start', 0, 0, 9, np.pi); mark(g, 'f1', 0, 0, -12, np.pi, r=8); mark(g, 'f2', 0, 0, -41, np.pi, r=10); mark(g, 'f3', 0, 0, -76, np.pi, r=9.5); mark(g, 'boss', 0, 0, -118, np.pi, r=16.5); mark(g, 'walk0', 0, 0, -138, np.pi); mark(g, 'walk1', 0, 0, HZ + 9.5, np.pi); mark(g, 'garden', 0, 0, HZ + 4.6, np.pi); mark(g, 'porch', 0, 0, HZ + .5, 0)
    mask = lambda X, Z: (Z < 12) & (np.where(Z > -97, np.abs(X) < np.where((Z < -33) & (Z > -49), 11.5, np.where(Z < -62, 9.6, 5.6)), True)) & (np.where((Z <= -97) & (Z > -134), np.hypot(X, Z + 118) < np.where(Z > -103, 24, 17.4), True)) & (np.where((Z <= -134) & (Z > HZ + 9), np.abs(X) < 1.5, True)) & (np.where(Z <= HZ + 9, np.abs(X) < 5.2, True)) & (np.abs(X) < 17.6)
    finish(g, OUT + 'l5.bin', T, walk=walkgrid((-18, HZ - 5, 18, 14), .25, seeds=[(0, 9)], water=-.6, mask=mask, step=.6), extra=dict(steps='step_wet', petals=1200, water=dict(y=-.02, size=700, z=-90, deep=0x0a0610, shallow=0x1c1424, calm=.96, foam=.04, clear=.5), ground=dict(layers=['grass', 'paving', 'gravel', 'litter'], tints=[0x3a4a34, 0x4a4858, 0x3a3444, 0x4a3c3c], scales=[3, 3.4, 3, 2.6], base='dirt', baseTint=0x3a3038), grass=dict(root=0x22301e, tip=0x5a7a4a, h=.36, count=26000, radius=18)))


def l6():
    """Home, in any weather: the house, the garden, the tree with the dolls, the road and the bus stop."""
    g = Geo(66); r = g.r; road = [(-60, 17), (-14, 15.5), (14, 16.5), (60, 13)]
    def h(X, Z): d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .04, 4); y = .12 * n - smooth(20, 34, Z) * 5.5 + smooth(-8, -34, Z) * 12 * (.7 + .5 * n) + smooth(24, 60, np.abs(X)) * 5 * (.5 + n) * smooth(24, 8, Z) + smooth(70, 120, Z) * 26 * (.6 + .7 * n); return y - .22 * (1 - smooth(1.8, 3.4, d))
    T = Terrain(260, 325, h, 0, 40); X, Z = T.X, T.Z; d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .11, 3); W = T.W; W[..., 2] = np.clip(1 - smooth(1.7, 2.6, d + n * .8), 0, 1) + np.clip(1 - smooth(.7, 1.5, np.abs(X) + n), 0, 1) * (Z > 3.5) * (Z < 15); W[..., 1] = np.clip((np.abs(X) < 5.6) * (Z < 4.4) * (Z > -4), 0, 1) * .4; W[..., 0] = np.clip(1 - W[..., 1] - W[..., 2], 0, 1); T.C[:] = .5; G = lambda x, z: float(T.at(np.array(x, float), np.array(z, float)))
    with g.at(0, 0, 0): home(g)
    for x in (-3.5, 3.5):
        with g.at(x * 1.3, G(x, 11.6), 11.6): fence(g, 6.2, 1.4, 0x7a5a40)
    with g.at(0, G(0, 11.6), 11.6): g.box(.16, 2.5, .16, (-1.2, 0, 0), 'beam', DARK, .015); g.box(.16, 2.5, .16, (1.2, 0, 0), 'beam', DARK, .015); c = g.at(0, 0, 0); c.__enter__(); roof(g, 2.6, .6, 2.4, .42, .3, .5, .1, .04, 0x4a5262, .27, rafters=False); c.__exit__()
    tx, tz = -9., 6.5
    with g.at(tx, G(tx, tz) - .1, tz): tree(g, 9.5, 'broad', 0x2f6b34, 0xa0cc58, trunk=0x5b4638, blobs=16, spread=1.45, dens=1.1)
    for i in range(7): a = i * .9; x, z = tx + np.sin(a) * 2.6, tz + np.cos(a) * 2.6; c = g.at(x, G(x, z) + 2.9 + .3 * np.sin(i * 2.1), z); c.__enter__(); g.tube([[0, 1.6, 0], [0, -.02, 0]], .008, 4, 'thatch', ROPE, 1); doll(g, 0, ('smile', 'sad', 'brave', 'smile', 'sleep', 'smile', 'sad')[i], (1.1, .95, 1.05, 1.15, 1., .9, 1.1)[i], a if i != 1 else -.45); c.__exit__()  # the one that looks back at the house's gate has cried
    with g.at(6.8, G(6.8, 6), 6.4, -.9): bench(g, 2.0)
    for i in range(4): c = g.at(-3.6 + i * 2.4, G(0, 4) + 2.05, 3.05); c.__enter__(); back = own(g, i); g.mode('over').__enter__(); g.tube([[0, .56, 0], [0, 0, 0]], .0032, 4, 'ceramic', 0xc9b9a0, 1); g.group = 'solid'; back(); doll(g, 0, ('smile', 'brave', 'smile', 'sleep')[i], (1.2, 1.02, .84, 1.08)[i], (.2, .1, -.1, -.2)[i]); c.__exit__()  # one for each of them: hers is the small one
    for x, z in [(-6.4, 3.2), (6.2, 3), (-6.6, -1.4), (6.4, -1.8), (-3.4, 10.4), (3.6, 10.2), (8.4, 9.4), (-5.6, 9.8), (11, 12.4), (-12, 12)]:
        with g.at(x, G(x, z) - .05, z): hydrangea(g, 8, .8)
    with g.at(16, G(16, 13.2) - .02, 13.0): busstop(g); mark(g, 'busstop', 0, 0, .5, 0)
    with g.at(-15, G(-15, 13), 12.6): pole(g, 7.4, 2, True)
    with g.at(26, G(26, 13), 11.8): pole(g, 7.4, 2, True)
    wires(g, (-15, 7, 12.6), (26, 7, 11.8), .8); wires(g, (26, 7, 11.8), (66, 9, 9), .8); wires(g, (-15, 7, 12.6), (-58, 8, 13.4), .8)
    for i, x in enumerate(np.arange(-46, 46, 3.4)): 
        c = g.at(x, G(x, 19.6), 19.6, 0); c.__enter__(); g.box(.10, .8, .10, (0, 0, 0), 'beam', 0x8a8478, .012); g.box(3.4, .07, .05, (1.7, .62, 0), 'beam', 0x8a8478, .01); g.box(3.4, .07, .05, (1.7, .32, 0), 'beam', 0x8a8478, .01); c.__exit__()
    F = [(p[0] + dx, p[1] + dz) for p in scatter(52, (-34, -8, 34, 24), 81, lambda x, z: seg_d(np.array(x), np.array(z), road)[0] > 2.6 and not (abs(x) < 6 and z < 5) and not (abs(x) < 1.8 and z < 15) and level(T, x, z, .45), 1.8) for dx, dz in r.normal(size=(4, 2)) * .5]; flowers(g, [(x, G(x, z) - .04, z) for x, z in F if not (abs(x) < 5.4 and z < 4.4)], .46)
    for p in scatter(210, (-110, 90, 110, 166), 82, lambda x, z: True, 3.6):
        with g.at(p[0], G(*p) - .4, p[1], r.uniform(0, 6)): (cedar(g, r.uniform(9, 15), 0x2a5a48, 0x78a86a, dens=.3) if r.uniform() < .62 else tree(g, r.uniform(6, 9), 'broad', 0x357038, 0x9cc85a, blobs=5, dens=.45))
    # terraces of rice below, holding the sky
    for j in range(5):
        for i in range(-4, 5): x, z = i * 15 + (j % 2) * 5, 42 + j * 11; g.box(14.2, .3, .7, (x, -5.5, z - 5.2), 'grass', 0x5a7a3c, .06); g.box(.7, .3, 10.4, (x - 7.2, -5.5, z), 'grass', 0x5a7a3c, .06)
    for p in scatter(74, (-90, -46, 90, 10), 6, lambda x, z: (abs(x) > 16 or z < -10) and seg_d(np.array(x), np.array(z), road)[0] > 7, 3.6):
        with g.at(p[0], G(*p) - .2, p[1], r.uniform(0, 6)): (cedar(g, r.uniform(10, 16), 0x245040, 0x6a9a5c, dens=.5) if r.uniform() < .6 else tree(g, r.uniform(6, 9), 'broad', 0x2f6b34, 0x90bc50, blobs=6, dens=.7))
    with g.at(9.6, G(9.6, 2.2), 2.2, .4): well(g)
    mark(g, 'porch', 0, 0, 2.5, 0); mark(g, 'seatK', -.55, 0, 2.95, 0); mark(g, 'seatH', .5, 0, 2.95, 0); mark(g, 'room', 0, 0, -.3, 0); mark(g, 'garden', 0, 0, 6.4, np.pi); mark(g, 'gate', 0, 0, 10.4, np.pi); mark(g, 'tree', tx + 1.9, 0, tz + 1.6, -2.4); mark(g, 'road', 0, 0, 15.8, np.pi / 2); mark(g, 'road2', 9, 0, 16.1, np.pi / 2); mark(g, 'view', 4, 0, 18.7, 0); mark(g, 'far', -22, 0, 16, np.pi / 2)
    mask = lambda X, Z: ((np.abs(X) < 11.5) & (Z < 11.2) & (Z > 3.2) | (np.abs(X) < 1.0) & (Z >= 11.2) & (Z < 14) | (Z >= 13) & (Z < 19.2) & (np.abs(X) < 30) | (np.abs(X) < 4.3) & (Z <= 3.3) & (Z > -2.6) | (np.abs(X - 16) < 1.2) & (Z > 12) & (Z < 14))
    finish(g, OUT + 'l6.bin', T, walk=walkgrid((-31, -4, 31, 20), .25, seeds=[(0, 6)], mask=mask, step=.7), extra=dict(steps='step_grass', water=dict(y=-5.35, size=300, z=140, deep=0x2a4a6a, shallow=0x6a8a7a, calm=.97, foam=.02, clear=.5), ground=dict(layers=['grass', 'dirt', 'dirt', 'grass'], tints=[0x5a8a3c, 0x9a7c58, 0xa08862, 0x5a8a3c], scales=[3, 3, 3, 3], base='dirt', baseTint=0x8a6c4c), grass=dict(root=0x3a6428, tip=0xa8d060, h=.34, count=60000, radius=22)))


if __name__ == '__main__': [globals()[n]() for n in sys.argv[1:]]
