"""The six places. python tools/env/levels.py l1 [l2 ...] -> public/env/<name>.wt"""
import sys, os
from kit import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/env/')


def l1():
    """Lantern Rain: a forest road, a bridge, a drowned street of lanterns, a square, and the shrine above."""
    g = Geo(11); r = g.r; road = [(0, 14), (0, -6), (4, -20), (0, -34), (0, -52), (0, -94), (0, -112)]
    def h(X, Z):
        d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .05, 4); rise = smooth(5, 26, d) * (5 + 5 * n) + smooth(20, 60, d) * 9; base = 2.2 * smooth(-30, -8, Z); y = base + rise
        st = smooth(-51, -54, Z) * smooth(-108, -100, Z); flat = smooth(17, 11.5, np.abs(X)); y = y * (1 - st * flat) + st * flat * (-.02 + .05 * n); sq = np.hypot(X, Z + 101); y = np.where(sq < 14, y * smooth(11.5, 14, sq) + (-.03 + .04 * n) * (1 - smooth(11.5, 14, sq)), y)
        cy = np.hypot(X, Z + 141); up = 1 - smooth(18, 24, cy); up = np.maximum(up, smooth(-113, -124, Z) * smooth(-150, -141, Z) * (1 - smooth(5, 9, np.abs(X)))); y = y * (1 - up) + 4.6 * up; hill = smooth(-114, -128, Z) * smooth(19, 40, cy); y = y + hill * 5
        ch = np.exp(-((Z + 43.5 - 2.5 * np.sin(X * .08)) / 3.1) ** 4); y = y * (1 - ch) + (-1.7 + .4 * n) * ch
        dd = np.minimum(d, 99); y += .10 * n * (1 - st * flat) * smooth(0, 4, dd); return y
    T = Terrain(210, 281, h, 0, -72); X, Z = T.X, T.Z; d, s = seg_d(X, Z, road); n = NZ(np.stack([X, 0 * X, Z], -1), .11, 3); W = T.W
    st = (Z < -51) & (Z > -111) & (np.abs(X) < 13); cy = np.hypot(X, Z + 141); W[..., 1] = np.clip(np.where(st, 1, 0) + (1 - smooth(1.5, 2.6, d + n)) * (Z < -34) + (1 - smooth(15, 17.5, cy + n * 2)), 0, 1); W[..., 2] = np.clip((1 - smooth(1.6, 3.6, d + n * 1.6)) * (Z >= -40), 0, 1); W[..., 0] = np.clip(smooth(2.2, 4.5, d + n * 2) * (1 - W[..., 1]), 0, 1); W[..., 3] = np.clip(smooth(7, 15, d + n * 6) * .8 * (1 - W[..., 1]), 0, 1); T.C[:] = .5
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
    for p in scatter(40, (-14, -38, 14, 14), 5, lambda x, z: 2.9 < seg_d(np.array(x), np.array(z), road)[0] < 9, 1.1):
        with g.at(p[0], G(*p) - .05, p[1], r.uniform(0, 6)): (hydrangea(g) if r.uniform() < .6 else bush(g, r.uniform(.5, .9)) if r.uniform() < .7 else g.rock((r.uniform(.8, 2), r.uniform(.6, 1.3), r.uniform(.8, 1.8))))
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
            with g.at(side * (5.1 + d_ / 2 + r.uniform(-.15, .25)), -.12, z - w / 2, -side * np.pi / 2): machiya(g, w, d_, 2 if r.uniform() < .72 else 1, rgb(WOOD) * r.uniform(.75, 1.1), lit=1. if r.uniform() < .8 else 0, cloth=cloths[k % 5], back=False, roof_t=[0x4b5262, 0x444c58, 0x56504e][k % 3], h2=r.uniform(1.9, 2.4)); k += 1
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
    for p in scatter(26, (-26, -165, 26, -120), 12, lambda x, z: np.hypot(x, z + 141) > 20.5 and abs(x) > 4.5, 1.4):
        with g.at(p[0], G(*p) - .05, p[1]): hydrangea(g, 6)
    mark(g, 'start', 0, 0, 9, np.pi); mark(g, 'f1', 1, 0, -8, np.pi, r=9); mark(g, 'f2', 1, 0, -27, np.pi, r=8); mark(g, 'bridge', 0, 0, -43.5, np.pi, r=5); mark(g, 'f3', 0, 0, -66, np.pi, r=9); mark(g, 'f4', 0, 0, -82, np.pi, r=9); mark(g, 'f5', 0, 0, -101, np.pi, r=10); mark(g, 'stairs', 0, 0, -113, np.pi, r=4); mark(g, 'boss', 0, 0, -141, np.pi, r=15); mark(g, 'altar', 0, 0, -151, 0)
    mask = lambda X, Z: ((np.where(Z > -34, seg_d(X, Z, road)[0] < 5.0, True)) & (np.where((Z < -111) & (Z > -126), np.abs(X) < 2.6, True)) & (np.where(Z <= -125.5, np.hypot(X, Z + 141) < 16.6, True)) & (Z < 12) & (np.where((Z < -34) & (Z > -53), np.abs(X) < 1.55 + 4 * ((Z > -36.4) | (Z < -50.6)), True)))
    finish(g, OUT + 'l1.wt', T, walk=walkgrid((-16, -160, 16, 14), .25, seeds=[(0, 9)], water=-.5, mask=mask), extra=dict(water=dict(y=-.045, size=260, z=-60, deep=0x0c1626, shallow=0x1c2c3c, calm=.82, foam=.10, clear=.8), ground=dict(layers=['grass', 'paving', 'dirt', 'litter'], tints=[0x2f4a2c, 0x5a6070, 0x54483e, 0x4a3c2c], scales=[3, 3.4, 3, 2.6], base='dirt', baseTint=0x4a4038), grass=dict(root=0x1e3320, tip=0x5c8a52, h=.42, count=70000, radius=22)))


if __name__ == '__main__': [globals()[n]() for n in sys.argv[1:]]
