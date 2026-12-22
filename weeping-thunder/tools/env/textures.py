"""Every surface of the places, painted from nothing: planks with knots, chiselled stone, thatch, leaf litter. A layer is
its drawing only: colour averages to one so the vertex tint decides the hue. python tools/env/textures.py [sheet.png] [names]
-> public/env/{hi,lo}/{paint.webp (colour / 2), relief.jpg (normal xy, cavity)}, lo/form.jpg (height, gloss), as 5-column sheets"""
import os, sys, time
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
from brushes import *
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../public/env')
LAYERS = ['planks', 'beam', 'bark', 'ceramic', 'plaster', 'rock', 'masonry', 'paving', 'dirt', 'grass', 'moss', 'thatch', 'metal', 'snow', 'litter', 'gravel', 'kawara', 'tatami', 'barrel', 'cloth']
W3 = lambda a: np.repeat(a[..., None], 3, -1)
def hue(k, warm=(1.07, 1.0, .89), cool=(.93, 1.0, 1.10)): k = np.clip(k, -1, 1)[..., None]; return np.where(k > 0, 1 + (np.array(warm) - 1) * k, 1 - (np.array(cool) - 1) * k)


def grain(seed, u, w, F, knots=(), asp=1.):
    """Wood grain: lines that run up the board, crowd and open, and part around knots. Returns tone, groove, knot mask."""
    g = u.copy(); km = np.zeros((S, S)); rings = np.zeros((S, S))
    for (ku, kv, R) in knots:
        dx = (U - ku + .5) % 1 - .5; dy = ((V - kv + .5) % 1 - .5); e = np.exp(-(dy / (R * 3.4)) ** 2); g = g + np.sign(dx) * (np.sqrt(dx * dx + (R * e) ** 2 * 1.3) - np.abs(dx)) * np.exp(-(dx / (R * 5)) ** 2); rr = np.hypot(dx, dy * .55) / R; m = sm(1.05, .85, rr); km = np.maximum(km, m); rings = np.where(m > .02, np.cos(rr * 15) * .5 + .5, rings)
    lo = noise(seed, 2, 14, 1.4, 1, .16); G0 = g * F + lo * .35 + noise(seed + 1, 4, 60, 1.4, 1, .05) * .12; s = G0 % 1; line = np.exp(-((s - .5) / .13) ** 2) * sm(-1.1, .6, noise(seed + 2, 3, 40, 1.2, 1, .12)); late = sm(.05, .5, s) * sm(.98, .55, s); st = noise(seed + 3, 24, 500, .6, 1, .035); return .5 * late + st * .16 + lo * .16, line * (1 - km), km, rings


def planks():
    r = np.random.default_rng(11); w = np.array([.19, .235, .165, .215, .195]); w = w / w.sum(); e = np.concatenate([[0], np.cumsum(w)]); k = np.searchsorted(e, U[0], 'right') - 1; k = np.clip(k, 0, 4); K = np.broadcast_to(k, (S, S)); lu = (U - e[K]) / w[K]; d = np.minimum(lu, 1 - lu) * w[K] * S
    jv = np.array([.12, .62, .35, .86, .50])[K]; dj = np.abs((V - jv + .5) % 1 - .5) * S; wob = noise(3, 3, 24, 1.6, 1, .2) * 1.5; d = d + wob; dj = dj + noise(4, 6, 60, 1.4) * 1.0
    kn = [(e[0] + .10, .42, .017), (e[1] + .13, .20, .021), (e[2] + .06, .72, .015), (e[3] + .09, .55, .023), (e[4] + .12, .08, .016), (e[1] + .07, .78, .012)]; tone, line, km, rings = grain(20, U + r.uniform(0, 1, 5)[K] * .7, w, 34, kn)
    edge = np.minimum(d, dj); gap = sm(4.5, 1.2, edge); bev = sm(1.5, 13, edge); cup = 1 - ((lu - .5) * 2) ** 4 * .25; base = np.array([1.06, .86, 1.16, .94, 1.02])[K] * (1 + .10 * np.cos(((V - jv) % 1) * TAU)); h = (.45 + .42 * bev) * cup + tone * .05 - line * .10 - km * .06 + rings * km * .05; h = h * (1 - gap) + .05 * gap
    c = base * (1 + tone * .42 - line * .42) * (1 - km * (.46 - rings * .26)); chip = sm(1.0, 1.7, noise(31, 5, 34, 1.3, 1, .35)) * sm(16, 3, edge); h -= chip * .16; c = c * (1 + chip * .35)
    for i in range(5):  # nails either side of each joint
        for sv in (-1, 1):
            for fu in (.2, .8): cu, cv = e[i] + w[i] * fu, ([.12, .62, .35, .86, .50][i] + sv * .022) % 1; q = np.hypot((U - cu + .5) % 1 - .5, (V - cv + .5) % 1 - .5) * S; c = c * (1 - .62 * sm(7.5, 5.5, q)) * (1 - .25 * sm(20, 6, q)); h = h + sm(7, 4, q) * .05 - sm(11, 7, q) * .03
    c = c * (1 - gap * .82); a, cv = paint(W3(c) * hue(noise(41, 1, 12, 1.6, 1, .3) * .5 + r.uniform(-.6, .6, 5)[K]), h, .55); return a, h, cv, .30 + tone * .08 - line * .1, 1.15


def beam():
    """Hewn timber: long flat bites of the adze, splits that ran as it dried."""
    f = facets(51, 46, .9, .34, .006); tone, line, km, rings = grain(52, U, None, 26, [(.28, .30, .026), (.72, .74, .020)]); r = np.random.default_rng(5); sp = np.zeros((S, S)); side = np.zeros((S, S))
    for i in range(9): u0, v0, L, w = r.uniform(), r.uniform(), r.uniform(.22, .55), r.uniform(2.2, 5.5); t = ((V - v0) % 1) / L; path = u0 + (noise(60 + i, 2, 30, 1.7, 1, 1)[:, 0] * .006)[:, None]; dx = ((U - path + .5) % 1 - .5) * S; ww = w * np.sin(np.pi * np.clip(t, 0, 1)) ** .6 * (t < 1); sp = np.maximum(sp, sm(ww + 1.2, ww - 1.2, np.abs(dx)) * (ww > .3)); side = np.maximum(side, sm(5, 1, np.abs(dx - ww - 3)) * (ww > .6))
    h = .55 + f * .10 + tone * .05 - line * .07 - sp * .55 - km * .05 + rings * km * .05; c = (1 + f * .10 + tone * .32 - line * .24) * (1 - km * (.40 - rings * .25)) * (1 - sp * .72) * (1 + side * .28); a, cv = paint(W3(c) * hue(noise(55, 1, 10, 1.6, 1, .3) * .5), h, .55); return a, h, cv, .28 + f * .05, 1.1


def bark():
    P = points(71, 58, 4, .26); w = noise(72, 3, 26, 1.7, 1, .4) * .009; i, e, du, dv = cells(P, w, noise(73, 3, 20, 1.7) * .018, .26); r = np.random.default_rng(7); e = e * S + noise(74, 8, 60, 1.3, 1, .3) * 1.8; pl = sm(.5, 13, e) ** .8; fib = noise(75, 20, 400, .7, 1, .05); lo = noise(76, 6, 60, 1.2, 1, .12); ti = r.normal(size=(58, 2)); h = .12 + pl * (.62 + .06 * r.uniform(-1, 1, 58)[i] + (du * ti[i, 0] * 1.6 + dv * ti[i, 1] * .5)) + fib * .035 * pl + lo * .05 * pl; h = np.clip(h, 0, 1.1)
    c = r.uniform(.86, 1.16, 58)[i] * (.58 + .46 * pl) * (1 + fib * .11 + lo * .12); a, cv = paint(W3(c) * hue(r.uniform(-.8, .8, 58)[i] * pl - (1 - pl) * .4), h, .6); lich = sm(1.2, 1.9, noise(77, 3, 60, 1.3)) * pl; a = a * (1 - lich[..., None] * .5) + np.array([1.25, 1.42, 1.22]) * lich[..., None] * .5; return a, h, cv, .16 + 0 * h, 1.5


def ceramic():
    n = noise(81, 2, 60, 1.5); f = noise(82, 30, 300, .8); sp = sm(2.4, 3.1, noise(83, 24, 90, .9)); h = .5 + n * .04 + f * .008 - sp * .10; run = noise(84, 3, 40, 1.4, 1, .25); c = 1 + n * .07 + run * .06 - sp * .3; a, cv = paint(W3(c) * hue(noise(85, 1, 8, 1.6) * .6), h, .4); return a, h, cv, .62 + n * .05 - sp * .3, .8


def plaster():
    """Earth plaster: arcs of the trowel, straw showing, a few hair cracks and a patch where the coat has gone."""
    r = np.random.default_rng(9); q = Sheet(1.)
    for i in range(260): L, W = r.uniform(130, 300), r.uniform(20, 52); al, t, w = stroke(L, W, r.normal() * .5 + (np.pi if r.random() < .5 else 0), r.uniform(-.5, .5), 3, .2, 14); k = r.normal() * .05; q.stamp(r.uniform(), r.uniform(), al * .55, np.ones(3) * (1 + k + (w[..., None] * .04)), .5 + k * .8 + w * .05)
    h = .5 + (q.h - .5) * .8 + noise(91, 40, 400, .7) * .012; c = q.c[..., 0] + noise(92, 2, 20, 1.6) * .05
    P = points(93, 9, 2); wx = noise(94, 4, 34, 1.6) * .020; _, e, _, _ = cells(P, wx, noise(95, 4, 34, 1.6) * .020); ck = sm(2.4, .4, e * S) * sm(-.1, .9, noise(96, 1, 8, 1.4)); h -= ck * .16; c = c * (1 - ck * .45)
    ch = sm(1.7, 1.95, noise(97, 2, 26, 1.7)); h -= ch * .13; c = c * (1 - ch * .20)
    for i in range(420): al, t, w = stroke(r.uniform(10, 30), 1.1, r.uniform(0, TAU), 0, 3); q2 = r.uniform(size=2); ix = np.ix_((int(q2[1] * S) + np.arange(al.shape[0])) % S, (int(q2[0] * S) + np.arange(al.shape[1])) % S); c[ix] *= 1 + al * .16
    drip = np.clip(noise(98, 6, 120, 1., 1, .05), 0, 3) * .035; a, cv = paint(W3(c - drip) * hue(noise(99, 1, 6, 1.6) * .5), h, .45); return a, h, cv, .10 + 0 * h, .8


def rock():
    """A cliff blocked in with a wide brush: big planes, then small ones, then cracks with light on their lower lip."""
    a1, a2, a3 = facets(101, 13, 1.1, 1, .012), facets(103, 60, 1.1, 1, .008), facets(105, 280, 1., 1, .004); P = points(107, 16, 1); _, e, _, _ = cells(P, noise(108, 3, 26, 1.7) * .030, noise(109, 3, 26, 1.7) * .030); ck = sm(4.5, 1, e * S + noise(110, 4, 16, 1.4) * 1.6) * sm(-.3, .8, noise(111, 1, 7, 1.5)); st = noise(112, 5, 60, 1.3, .22, 1)
    h = .52 + a1 * .13 + a2 * .055 + a3 * .016 + st * .02 - ck * .30; c = 1 + a1 * .10 + a2 * .07 + a3 * .035 + st * .05 - ck * .5; a, cv = paint(W3(c) * hue(a2 * .35 + noise(113, 1, 9, 1.5) * .5), h, .62, .10); li = sm(1.1, 1.8, noise(114, 3, 80, 1.25)) * sm(-.4, .4, a1); a = a * (1 - li[..., None] * .5) + np.array([1.20, 1.30, 1.08]) * li[..., None] * .5; return a, h, cv, .22 + a2 * .05, 1.3


def stones(seed, n, asp, gap, bev, wob, tilt, tone=(.80, 1.22), round_=.5):
    r = np.random.default_rng(seed); P = points(seed + 1, n, 5, asp); i, e, du, dv = cells(P, noise(seed + 2, 3, 20, 1.8) * wob, noise(seed + 3, 3, 20, 1.8) * wob, asp); e = e * S + noise(seed + 4, 8, 46, 1.4) * 1.8 - sm(1.3, 2.4, noise(seed + 5, 6, 30, 1.2)) * 9; g = sm(gap + 1.5, gap - 1.5, e); b = np.clip((e - gap) / bev, 0, 1); b = b ** round_ * (1 - (1 - b) ** 3 * .2); t = r.normal(size=(n, 2)) * tilt * np.sqrt(n); lift = r.uniform(-1, 1, n)[i]; return r, i, e, g, b, du * t[i, 0] + dv * t[i, 1], lift, r.uniform(*tone, n)[i], r.uniform(-1, 1, n)[i]


def masonry():
    """Dry stone wall: big fitted blocks, each with a face of its own; moss and dark in the joints."""
    r, i, e, g, b, t, lift, tone, hu = stones(121, 27, 1.45, 5., 26, .012, .10); f1, f2 = facets(125, 120, 1.1, 1, .006), facets(127, 520, 1., 1, .003); pit = sm(2.1, 2.8, noise(128, 18, 90, 1.)); h = (.20 + b * (.55 + t * .5 + lift * .06 + f1 * .06 + f2 * .018) - pit * b * .08) * (1 - g) + g * (.06 + noise(129, 10, 200, 1.) * .015); c = tone * (.70 + .32 * b) * (1 + f1 * .10 + f2 * .05 + t * .35) * (1 - pit * .3) * (1 - g * .66); a, cv = paint(W3(c) * hue(hu * .8), h, .62, .16); ms = np.clip(sm(14, 2, e) * sm(-.2, 1., noise(130, 2, 40, 1.3)) * .85, 0, 1)[..., None]; a = a * (1 - ms) + a * np.array([.92, 1.30, .66]) * ms; return a, h, cv, .24 + f1 * .04 - g * .2, 1.4


def paving():
    r, i, e, g, b, t, lift, tone, hu = stones(141, 19, 1.0, 5., 12, .016, .03, (.86, 1.16), .6); f = facets(145, 70, .7, 1, .01); fine = noise(146, 20, 400, .8); P = points(147, 11, 0); _, e2, _, _ = cells(P, noise(148, 3, 30, 1.6) * .030, noise(149, 3, 30, 1.6) * .030); ck = sm(3, .6, e2 * S) * sm(.1, .8, noise(150, 1, 8, 1.3)) * b; pit = sm(2.2, 2.9, noise(151, 18, 90, 1.)); h = (.30 + b * (.48 + t * .35 + lift * .05 + f * .03 + fine * .006) - pit * .07 - ck * .16) * (1 - g) + g * (.10 + noise(152, 20, 300, .9) * .03); c = tone * (.74 + .28 * b) * (1 + f * .09 + fine * .025 + t * .2) * (1 - ck * .45) * (1 - pit * .3) * (1 - g * .55); a, cv = paint(W3(c) * hue(hu * .7 + f * .2), h, .6); ms = np.clip(g * sm(-.5, .6, noise(153, 2, 30, 1.3)) + sm(9, 2, e) * sm(.5, 1.5, noise(154, 3, 50, 1.2)) * .8, 0, 1)[..., None]; a = a * (1 - ms) + (a * .4 + .42) * np.array([.86, 1.36, .62]) * ms; return a, h, cv, .30 + f * .04 - g * .2, 1.15


def pebbles(q, seed, n, lo, hi, tone, hu=.5, sink=.0):
    r = np.random.default_rng(seed)
    for k in range(n):
        R = lo * (hi / lo) ** r.uniform() ** 1.6; m = int(R * 1.5) + 3; y, x = np.mgrid[-m:m + 1, -m:m + 1].astype(float); a = r.uniform(0, TAU); s = r.uniform(.62, .95); ca, sa = np.cos(a), np.sin(a); d = (np.abs((x * ca + y * sa) / R) ** 2.4 + np.abs((-x * sa + y * ca) / (R * s)) ** 2.4) ** (1 / 2.4); al = np.clip((1 - d) * R / 1.3 + .4, 0, 1); dome = np.sqrt(np.clip(1 - np.minimum(d, 1) ** 2.6, 0, 1)); u, v = r.uniform(size=2); t = r.uniform(*tone); kk = r.uniform(-hu, hu); sh = np.clip(1.35 - d * .9, 0, 1) * (d > .8) * .5; q.shade(u, v, sh, .75); q.stamp(u, v, al, (t * (.62 + .46 * dome) * (1 + (y / R) * -.0))[..., None] * np.array([1 + kk * .12, 1, 1 - kk * .16]), .34 + dome * (.10 + .012 * R) - sink)


def cobbles(q, seed, n, lo, hi, tone, hu=.5, groups=0, flat=.60, sink=0., sharp=9.):
    """Real stones: a flat top, chipped sides, a dark seat where each one sits in the earth. `groups`: they lie in families."""
    r = np.random.default_rng(seed); C = r.uniform(size=(max(groups, 1), 2)); L = np.array([-.55, -.83])
    for k in range(n):
        R = lo * (hi / lo) ** (r.uniform() ** 1.7); m = int(R * 1.7) + 4; y, x = np.mgrid[-m:m + 1, -m:m + 1].astype(float); K = r.integers(6, 9); an = (np.arange(K) + r.uniform(-.28, .28, K)) * TAU / K + r.uniform(0, TAU); sq = r.uniform(.66, .96); tw = r.uniform(0, np.pi); su = R * r.uniform(.80, 1.04, K) * np.sqrt(np.cos(an - tw) ** 2 + (sq * np.sin(an - tw)) ** 2)
        f = np.stack([(x * np.cos(t) + y * np.sin(t)) / z for t, z in zip(an, su)]); D = (np.clip(f, 0, None) ** sharp).sum(0) ** (1 / sharp); j = f.argmax(0); face = (np.cos(an) * L[0] + np.sin(an) * L[1])[j]; al = np.clip((1 - D) * R / 1.2 + .5, 0, 1); bev = np.clip((D - flat) / (1 - flat), 0, 1); tilt = (x * r.normal() + y * r.normal()) / R * .05
        u, v = (r.uniform(size=2) if not groups or r.random() < .25 else (C[r.integers(groups)] + r.normal(size=2) * .055)); t = r.uniform(*tone); z = r.uniform(-hu, hu); seat = np.clip(1.62 - D, 0, .62) / .62 * (D > .9); q.shade(u, v, seat, .36); col = t * (1.06 + tilt - bev ** 1.4 * .26 + face * (bev > .02) * .15 * np.minimum(bev * 6, 1)); q.stamp(u, v, al, col[..., None] * np.array([1 + z * .10, 1, 1 - z * .13]), .50 + min(R * .0085, .26) * (1 - bev ** 2.2) + tilt - sink)


def dirt():
    """Trodden earth in shapes that a phone can still show: a pressed crust that has cracked into plates, crumbled ground between, heel marks, stones in families."""
    n = 46; r = np.random.default_rng(16); lump = noise(162, 2, 12, 1.5); mid = noise(168, 7, 46, 1.5); fine = noise(163, 40, 400, .6); P = points(169, n, 2); i, e, du, dv = cells(P, noise(170, 3, 34, 1.65) * .026, noise(174, 3, 34, 1.65) * .026); e = e * S + noise(172, 12, 90, 1.2) * 1.1; crust = sm(-.55, .35, noise(173, 1, 6, 1.6)); run = crust * sm(-.5, .5, noise(175, 2, 12, 1.4)); ck = sm(4.6, .8, e) * run; rim = sm(3, 10, e) * sm(34, 11, e) * crust; t = r.normal(size=(n, 2)) * .045 * np.sqrt(n)
    q = Sheet(1., .44 + lump * .050 + mid * .012 + fine * .003 + (du * t[i, 0] + dv * t[i, 1]) * crust + rim * .030 + crust * .03); q.c *= (1 + lump * .075 + mid * .030 + fine * .014 + (r.uniform(.90, 1.11, n)[i] - 1) * crust + rim * .07 - (1 - crust) * .07)[..., None]
    for k in range(560):  # the flat of a wide brush, laid every way
        al, _, _ = stroke(r.uniform(46, 120), r.uniform(10, 24), r.uniform(0, TAU), r.uniform(-.3, .3), 3., .16, 2.2); g = r.normal() * .075; u, v = r.uniform(size=2); y, x = int(v * S), int(u * S); q.stamp(u, v, al * .55, q.c[y, x] * (1 + g), q.h[y, x] + g * .10)
    q.h -= ck * .11; q.c *= (1 - ck * .30)[..., None]
    for k in range(15):  # heels
        a = r.uniform(0, TAU); L, W = r.uniform(26, 36), r.uniform(12, 16); m = 58; y, x = np.mgrid[-m:m + 1, -m:m + 1].astype(float); X, Y = (x * np.cos(a) + y * np.sin(a)) / L, (-x * np.sin(a) + y * np.cos(a)) / W; d = (np.abs(X) ** 2.6 + np.abs(Y) ** 2.6) ** (1 / 2.6); u, v = r.uniform(size=2); ix = np.ix_((int(v * S) + np.arange(-m, m + 1)) % S, (int(u * S) + np.arange(-m, m + 1)) % S); pit = sm(1.05, .80, d); lip = sm(1.0, 1.12, d) * sm(1.55, 1.15, d); q.h[ix] += lip * .035 - pit * .075; q.c[ix] *= (1 - pit * .17 + lip * .11)[..., None]
    loose = 1 - crust; k = 0
    while k < 760:  # clods, mostly where the crust is gone
        u, v = r.uniform(size=2)
        if r.random() > .12 + loose[int(v * S), int(u * S)]: continue
        k += 1; R = 4 * (13 / 4) ** (r.uniform() ** 1.5); m = int(R * 1.5) + 3; y, x = np.mgrid[-m:m + 1, -m:m + 1].astype(float); a = np.arctan2(y, x); p1, p2, p3 = r.uniform(0, TAU, 3); d = np.hypot(x, y) / R * (1 + .13 * np.sin(a * 2 + p1) + .06 * np.sin(a * 3 + p2) + .05 * np.sin(a * 5 + p3)); al = np.clip((1 - d) * R / 1.4 + .4, 0, 1); q.shade(u, v, np.clip(1.4 - d, 0, .4) * 2.5 * (d > .85), .22); c = q.c[int(v * S), int(u * S)]; q.stamp(u, v, al, c * (r.uniform(1.0, 1.18) - .15 * np.clip(d, 0, 1) ** 2.4)[..., None], .45 + R * .007 * (1 - np.clip(d, 0, 1) ** 2))
    cobbles(q, 165, 230, 5, 11, (.90, 1.32), .6, 11); cobbles(q, 166, 74, 12, 23, (.90, 1.24), .7, 12); h = q.h; a, cv = paint(q.c * hue(noise(167, 1, 10, 1.5) * .5), h, .50); return a, h, cv, .12 + 0 * h, 1.0


def blades(q, seed, n, L, W, ang, tone, dark=.45, hu=.5, flow=None, lift=(.2, .9), tip=1.7):
    r = np.random.default_rng(seed)
    for i in range(n):
        k = i / n; u, v = r.uniform(size=2); a = ang(r) if flow is None else flow[int(v * S), int(u * S)] + r.normal() * .45; l, w = r.uniform(*L), r.uniform(*W); al, t, x = stroke(l, w, a, r.uniform(-.5, .5), tip, .22); T = r.uniform(*tone) * (.72 + .36 * k); z = r.uniform(-hu, hu); col = (T * (dark + (1.18 - dark) * t ** .8) * (1 + .22 * np.clip(1 - np.abs(x) * 2.2, 0, 1) - .12 * (x > .1)))[..., None] * (1 + np.array([.16, .02, -.26]) * (z + t[..., None] * .5 - .1)); q.shade(u + 3 / S, v + 3 / S, al, .28); q.stamp(u, v, al, col, lift[0] + (lift[1] - lift[0]) * (k * .7 + t * .3))


def grass():
    """Turf seen from above: tufts that lean with a slow drift, dark at the root and light at the tip."""
    q = Sheet(.34, np.full((S, S), .1)); fl = noise(171, 1, 5, 1.4) * 1.1 - 1.57; blades(q, 172, 5200, (44, 92), (3., 6.2), None, (.72, 1.0), .42, .5, fl, (.15, .55)); blades(q, 173, 4200, (40, 84), (2.6, 5.4), None, (.9, 1.34), .46, .6, fl, (.45, .95)); r = np.random.default_rng(17)
    for i in range(46):  # clover and little flowers
        u, v = r.uniform(size=2); R = r.uniform(8, 13); col = np.array([1.02, 1.10, .84]) * r.uniform(.95, 1.25)
        for j in range(3): a = j * TAU / 3 + u * 9; m = int(R) + 2; y, x = np.mgrid[-m:m + 1, -m:m + 1].astype(float); d = np.hypot(x, y) / R; q.stamp(u + np.cos(a) * R * .9 / S, v + np.sin(a) * R * .9 / S, np.clip((1 - d) * R + .4, 0, 1), (col * (1.1 - .35 * d[..., None])), .9 - d * .1)
    a = q.c * (1 + noise(174, 1, 9, 1.4) * .10)[..., None] * hue(noise(175, 1, 9, 1.4) * .6, (1.14, 1.02, .74), (.86, 1.0, 1.12)); cv = cavity(q.h, .8); return kuwahara(a, 1) * .5 + a * .5, q.h, cv, .16 + 0 * q.h, .9


def moss():
    P = points(181, 210, 2); i, e, du, dv = cells(P, noise(182, 4, 60, 1.4) * .012, noise(183, 4, 60, 1.4) * .012); r = np.random.default_rng(18); m = np.sqrt(np.clip(e * S / 26, 0, 1)); q = Sheet(1., .18 + m * .5); q.c = W3(.46 + .52 * m)
    for k in range(15000): u, v = r.uniform(size=2); y, x = int(v * S), int(u * S); l = r.uniform(7, 15); al, t, w = stroke(l, r.uniform(1.8, 3.4), r.uniform(0, TAU), 0, 1.6, .3); z = r.uniform(-1, 1); q.stamp(u, v, al * .9, ((.42 + .66 * m[y, x]) * r.uniform(.78, 1.3) * (.75 + .4 * t))[..., None] * np.array([1 + z * .14, 1.02, 1 - z * .22]), .2 + m[y, x] * .5 + r.uniform(0, .12))
    cv = cavity(q.h, .7); a = q.c * hue(r.uniform(-.7, .7, 210)[i], (1.16, 1.02, .72), (.84, 1., 1.05)); return kuwahara(a, 1) * .4 + a * .6, q.h, cv, .10 + 0 * q.h, .9


def thatch():
    """Reed laid in courses; v runs down the slope, so each course ends in a dark cut edge."""
    r = np.random.default_rng(19); q = Sheet(.5, np.full((S, S), .1)); n = 4
    for c in range(n):
        for i in range(2600): k = i / 2600; v = (c + .20 + r.uniform(-.55, .30)) / n; l = r.uniform(120, 260); al, t, w = stroke(l, r.uniform(1.8, 3.4), np.pi / 2 + r.normal() * .06, r.uniform(-.06, .06), 6, .05); T = r.uniform(.62, 1.42) * (.72 + .3 * k); z = r.uniform(-1, 1); q.stamp(r.uniform(), v, al, (T * (.70 + .5 * t) * (1.12 - .3 * np.abs(w)))[..., None] * np.array([1 + z * .08, 1, 1 - z * .16]), .22 + .3 * k + t * .28)
    f = (V * n) % 1; lip = sm(.80, .98, f) * sm(1.0, .985, f); under = sm(.0, .02, f) * sm(.26, .02, f); h = q.h + lip * .10 - under * .16; c = q.c * (1 + lip * .16 - under * .55)[..., None]; cv = cavity(h, .7); return c * hue(noise(191, 1, 10, 1.4) * .6), h, cv, .12 + 0 * h, 1.


def metal():
    """Painted iron: rubbed bright on its high places, rust where water sat, long scratches."""
    n = noise(201, 2, 40, 1.4); ru = sm(.55, 1.5, noise(202, 3, 160, 1.15) + noise(203, 2, 20, 1.4) * .5); bub = noise(204, 20, 200, .9); r = np.random.default_rng(20); sc = np.zeros((S, S))
    for i in range(150): al, t, w = stroke(r.uniform(40, 190), r.uniform(.8, 1.7), r.normal() * .5 + (1.57 if r.random() < .3 else 0), r.uniform(-.1, .1), 2, .4); u, v = r.uniform(size=2); ix = np.ix_((int(v * S) + np.arange(al.shape[0])) % S, (int(u * S) + np.arange(al.shape[1])) % S); sc[ix] = np.maximum(sc[ix], al * r.uniform(.3, 1))
    h = .5 + n * .02 + ru * (.03 + bub * .03) - sc * .06 - sm(.45, .6, noise(202, 3, 160, 1.15)) * .02; c = W3(1 + n * .06 + sc * .4 * (1 - ru)); c = c * (1 - ru[..., None]) + np.array([1.18, .76, .46]) * (1 + bub * .16)[..., None] * ru[..., None]; a, cv = paint(c, h, .5); return a, h, cv, .58 - ru * .45 + sc * .15, 1.


def snow():
    n = noise(211, 2, 24, 1.7); m = noise(212, 8, 90, 1.5, .5, 1); cr = noise(213, 60, 500, .5); h = .5 + n * .13 + m * .035 + cr * .006; c = W3(1 + n * .045 + m * .03) * hue(n * .7 + .1, (1.02, 1.0, .98), (.93, .98, 1.06)); sp = sm(2.9, 3.4, cr); a, cv = paint(c, h, .22); return a + sp[..., None] * .35, h, cv, .30 + sp * .6, 1.0


def leafshape(kind, R, a):
    m = int(R * 1.15) + 3; y, x = np.mgrid[-m:m + 1, -m:m + 1].astype(float); ca, sa = np.cos(a), np.sin(a); X = (x * ca + y * sa) / R; Y = (-x * sa + y * ca) / R; th = np.arctan2(Y, X + .35); rr = np.hypot(X + .35, Y)
    if kind == 0: b = .30 + .88 * np.maximum.reduce([np.clip(1 - np.abs(((th - k * .72 + np.pi) % TAU) - np.pi) / .30, 0, 1) ** .9 * [1, .92, .72, .42][abs(k)] for k in range(-3, 4)]); d = b - rr; vein = np.minimum.reduce([np.abs(rr * np.sin(th - k * .72)) + (np.cos(th - k * .72) < 0) for k in range(-2, 3)])
    elif kind == 1: t = np.clip((X + 1) / 2, 0, 1); d = .46 * np.sin(np.pi * t ** .8) ** .9 - np.abs(Y); d = np.where(np.abs(X) < 1, d, -1); vein = np.minimum(np.abs(Y), np.abs(((X * 5 - np.abs(Y) * 4) % 1) - .5) * .22 + .03)
    else: d = np.where(np.abs(th) < 1.15, .95 - .10 * np.cos(th * 11) - .22 * np.exp(-(th / .10) ** 2) - rr, -1); d = np.minimum(d, (1.15 - np.abs(th)) * np.maximum(rr, .05) * 1.4 + .02); vein = np.abs(((th * 6) % 1) - .5) * .3 + .06
    return np.clip(d * R / 1.2 + .5, 0, 1), np.clip(vein * R / 1.1, 0, 1), X, Y


def litter():
    q = Sheet(.40, .10 + noise(221, 20, 200, 1.) * .02); r = np.random.default_rng(22)
    for i in range(2700):
        k = i / 2700; kind = [0, 0, 0, 1, 1, 2][int(r.integers(6))]; al, ve, X, Y = leafshape(kind, r.uniform(20, 36) * (1.1 if kind == 0 else .85), r.uniform(0, TAU)); u, v = r.uniform(size=2); T = r.uniform(.66, 1.4) * (.66 + .42 * k); z = r.uniform(-1, 1); tl = r.normal(size=2) * .12; q.shade(u + 4 / S, v + 5 / S, al, .42); q.stamp(u, v, al, (T * (1 + X * tl[0] + Y * tl[1]) * (.80 + .20 * ve))[..., None] * np.array([1 + z * .14, 1 - abs(z) * .05, 1 - z * .26]), .15 + .6 * k + (X * tl[0] + Y * tl[1]) * .4 - (1 - ve) * .03)
    cv = cavity(q.h, .8); return q.c, q.h, cv, .20 + 0 * q.h, 1.1


def gravel():
    q = Sheet(.42, np.full((S, S), .1)); pebbles(q, 231, 5200, 6, 11, (.58, 1.1), .6, .16); pebbles(q, 232, 3000, 7, 15, (.7, 1.35), .7, .06); pebbles(q, 233, 420, 12, 21, (.8, 1.4), .7); a, cv = paint(q.c, q.h, .4, dabs=1); return a, q.h, cv, .22 + 0 * q.h, 1.2


def kawara():
    """Flat roof tiles in staggered courses, v down the slope: each lip throws a line of shade on the next."""
    n, m = 4, 5; f = (V * m) % 1; row = (V * m).astype(int) % m; uo = U * n + (row % 2) * .5 + noise(241, 2, 20, 1.5) * .006; col = uo.astype(int) % n; lu = uo % 1; r = np.random.default_rng(24); T = r.uniform(.78, 1.24, (m, n))[row, col]; Z = r.uniform(-1, 1, (m, n))[row, col]; f = f + r.uniform(-.02, .02, (m, n))[row, col] + noise(242, 3, 40, 1.5) * .006; du = np.minimum(lu, 1 - lu) / n * S; gap = sm(3.2, .8, du); pan = -np.cos((lu - .5) * np.pi * 2) * .5; lip = sm(.86, .955, f) * sm(1.0, .975, f); under = sm(.17, .0, f % 1); chip = sm(1.5, 2.1, noise(243, 6, 90, 1.1)) * sm(.80, .97, f); n1 = noise(244, 3, 60, 1.4); h = .30 + f * .34 + pan * .05 + lip * .07 - under * .12 - gap * .16 - chip * .10 + n1 * .012; c = T * (.90 + pan * .10 + lip * .34 - under * .52 + n1 * .06) * (1 - gap * .5) * (1 - chip * .25); a, cv = paint(W3(c) * hue(Z * .6 + n1 * .2), h, .55); ms = np.clip(sm(.8, 1.7, noise(245, 3, 60, 1.2)) * (under + gap * .6 + .1), 0, 1)[..., None]; return a * (1 - ms * .7) + np.array([.78, 1.12, .60]) * ms * .7, h, cv, .52 + n1 * .05 - under * .2, 1.2


def barrel():
    """The round tiles that cover the joints: v runs down the slope, a seam every quarter."""
    m = 4; f = (V * m) % 1; row = (V * m).astype(int) % m; r = np.random.default_rng(25); T = r.uniform(.84, 1.18, m)[row]; lip = sm(.88, .95, f) * sm(1., .985, f); under = sm(.12, 0, f); n = noise(251, 3, 60, 1.4); fine = noise(252, 20, 300, .9); h = .45 + f * .16 + lip * .10 - under * .16 + n * .015; c = T * (.96 + lip * .32 - under * .55 + n * .06 + fine * .02); a, cv = paint(W3(c) * hue(r.uniform(-.6, .6, m)[row] + n * .2), h, .5); return a, h, cv, .58 + n * .05 - under * .2, 1.1


def tatami():
    """Two mats to a tile: rush woven in fine ribs, with a cloth border on the long sides."""
    n = 2; lu = (U * n) % 1; mat = (U * n).astype(int); d = np.minimum(lu, 1 - lu) / n * S; bd = sm(23, 21, d); wv = np.sin(V * TAU * 128 + np.sin(U * TAU * 48) * .6); rush = noise(261, 40, 400, .6, .05, 1); lo = noise(262, 2, 20, 1.5); r = np.random.default_rng(26); age = noise(263, 6, 90, 1.2, .1, 1); h = .45 + wv * .05 + rush * .02 + bd * .16 - sm(3, .5, d) * .4; c = (1 + wv * .10 + rush * .08 + lo * .04 + age * .05) * np.array([.96, 1.05])[mat]; pat = (np.abs(((V * 24) % 1) - .5) + np.abs(np.clip(d, 0, 22) / 22 - .5) < .32); cl = W3(np.where(pat, .82, .34) + noise(264, 60, 500, .4) * .03) * np.array([.86, .98, 1.12]); a = W3(c) * hue(lo * .5 + age * .3, (1.08, 1.02, .80), (.92, 1.02, .98)); a = a * (1 - bd[..., None]) + cl * bd[..., None]; a = a * (1 - sm(3.5, 1, d) * .7)[..., None]; return a, h, cavity(h, .5), .16 + 0 * h, .6


def cloth():
    wv = np.sin(U * TAU * 150) * np.sin(V * TAU * 150); fold = noise(271, 2, 16, 1.6, 1, .4); sl = noise(272, 40, 400, .6, .06, 1) + noise(273, 40, 400, .6, 1, .06); h = .5 + fold * .09 + wv * .02 + sl * .008; a, cv = paint(W3(1 + fold * .07 + wv * .04 + sl * .035), h, .3, dabs=0); return a, h, cv, .10 + 0 * h, .8


def make(n):
    t = time.time(); a, h, c, g, k = globals()[n](); a = np.clip(a, 0, None); a = a / a.mean((0, 1)) ** np.array([.92, .92, .92]); a = a / a.mean(); lo, hi = np.percentile(h, [.3, 99.7]); H = np.clip((h - lo) / (hi - lo), 0, 1); N = normals(h, 24 * k)
    col = (np.clip(a * .5, 0, 1) * 255 + .5).astype(np.uint8); rel = (np.clip(np.stack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, np.broadcast_to(c, h.shape) * .5 + .5], -1), 0, 1) * 255 + .5).astype(np.uint8); frm = (np.clip(np.stack([H, np.broadcast_to(g, h.shape), H * 0 + .5], -1), 0, 1) * 255 + .5).astype(np.uint8); print(f'{n} std {a.mean(-1).std():.3f} tilt {np.abs(N[..., :2]).mean():.3f} {time.time() - t:.1f}s', flush=True); return n, col, rel, frm


if __name__ == '__main__':
    names = sys.argv[2].split(',') if len(sys.argv) > 2 else LAYERS
    with ProcessPoolExecutor(4) as ex: R = {n: x for n, *x in ex.map(make, names)}
    if len(names) == len(LAYERS):
        for d, s, q in (('hi', 1024, (82, 74, 0)), ('lo', 512, (86, 82, 82))):
            os.makedirs(f'{OUT}/{d}', exist_ok=True); C = 5; rows = -(-len(LAYERS) // C)
            for j, (f, kw) in enumerate((('paint.webp', dict(quality=q[0], method=5)), ('relief.jpg', dict(quality=q[1], subsampling=0)), ('form.jpg', dict(quality=q[2], subsampling=0)))):
                if j == 2 and d == 'hi': continue  # height is soft enough to share the small sheet
                im = Image.new('RGB', (s * C, s * rows), (128, 128, 128))
                for i, n in enumerate(LAYERS): x = Image.fromarray(R[n][j]); im.paste(x if s == S else x.resize((s, s), Image.LANCZOS), (s * (i % C), s * (i // C)))
                im.save(f'{OUT}/{d}/{f}', **kw); print(d, f, os.path.getsize(f'{OUT}/{d}/{f}') // 1024, 'KB')
    if len(sys.argv) > 1 and sys.argv[1] != '-':  # a lit preview: how each surface reads under a low light
        c = 5; n = len(names); p = 512; im = Image.new('RGB', (p * c, p * -(-n // c)))
        for i, m in enumerate(names):
            col, rel, frm = R[m]; N = rel[..., :2] / 127.5 - 1; nz = np.sqrt(np.clip(1 - (N ** 2).sum(-1), .01, 1)); l = np.clip(N[..., 0] * -.42 + N[..., 1] * (.5 if m not in ('kawara', 'thatch', 'barrel') else -.5) + nz * .74, 0, 1); x = np.clip((col / 255.) * 2 * .30 * (l * 1.25 + .25)[..., None], 0, 1) ** (1 / 2.2); x = x[::-1] if m not in ('kawara', 'thatch', 'barrel') else x; im.paste(Image.fromarray((x * 255).astype(np.uint8)).resize((p, p), Image.LANCZOS), (p * (i % c), p * (i // c)))
        im.save(sys.argv[1])
