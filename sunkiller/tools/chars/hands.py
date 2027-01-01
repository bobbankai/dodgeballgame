"""hands.py: arms and hands, sculpted as distance fields, for people whose hands are seen from near.

  A, B = arms(b, HL, build, skin)     b = cast.Build after tone(): takes the old hands away, puts the finger joints where a hand of
                                      length HL (wrist to the tip of the middle finger, m) has them, adds a joint in the middle of
                                      each forearm that shares the wrist's twist, and returns both arms, painted

A hand is not a mitten with sausages: the knuckles lie on an arch, the palm is hollow between the ball of the thumb and the edge,
every finger thins towards its tip and has a pad on every link, the web between two fingers reaches a third up the first link. The
fingers are sculpted fanned out, so that none of them sticks to the next, and are laid side by side afterwards.
Everything is in hand lengths: a along the arm, b up (the back of the hand), c towards the thumb."""
import math, os, numpy as np
from charlib import *
from sculpt import Clay, ellipsoid, segment, unwrap, painted, tidy, A3
from scipy.ndimage import gaussian_filter

NAMES = ('index', 'middle', 'ring', 'little')
KNUCKLE = dict(index=(0.500, 0.010, 0.162), middle=(0.525, 0.018, 0.054), ring=(0.507, 0.012, -0.051), little=(0.466, -0.004, -0.148))
LINKS = dict(index=(0.215, 0.130, 0.100), middle=(0.240, 0.148, 0.104), ring=(0.226, 0.138, 0.103), little=(0.176, 0.098, 0.092))
LIE = dict(index=2.5, middle=0.3, ring=-1.8, little=-5.0)          # degrees off the arm at rest, towards the thumb
FAN = dict(index=8.0, middle=2.0, ring=-4.0, little=-10.0)         # and this much further while they are sculpted
THICK = dict(index=0.0505, middle=0.0515, ring=0.0485, little=0.0425)
TC, TD, TL = A3(0.055, -0.040, 0.092), unit(A3(0.68, -0.07, 0.73)), (0.250, 0.172, 0.135)

def sminv(a, b, k):
    k = np.maximum(k, 1e-6); h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def turn(v, deg): r = math.radians(deg); c, s = math.cos(r), math.sin(r); return A3(v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c)
class Shape:
    """where everything is. young 1 = a small child (short, round, dimpled) .. 0 = grown; slim < 1 = thinner fingers"""
    def __init__(self, young=0.0, slim=1.0, fan=1.0, bony=0.0):
        self.young, self.bony = young, bony; self.k, self.d, self.j, self.r = {}, {}, {}, {}; short = 1 - 0.07 * young
        for n in NAMES:
            k = A3(*KNUCKLE[n]); d = turn(A3(1, 0, 0), LIE[n] + FAN[n] * fan); L = np.array(LINKS[n]) * short; self.k[n], self.d[n], self.r[n] = k, d, THICK[n] * slim * (1 + 0.05 * young); self.j[n] = [k, k + d * L[0], k + d * (L[0] + L[1]), k + d * L.sum()]
        L = np.array(TL) * short; self.t = [TC, TC + TD * L[0], TC + TD * (L[0] + L[1]), TC + TD * L.sum()]; self.tr = 0.053 * slim * (1 + 0.05 * young)
        side = unit(np.cross(TD, A3(0, 1, 0))); self.tn = unit(A3(0, 1, 0) * 0.62 + (side if side[2] > 0 else -side) * 0.78)       # where the thumb's nail looks

def finger(X, J, r, up, young, bony):
    """one finger: three tapering links, a pad under each, a little more at the joints, a round end"""
    K, P, D, T = J; d = unit(P - K); L = [np.linalg.norm(b - a) for a, b in zip(J, J[1:])]; k = 0.20 * r; w = unit(np.cross(d, up)); M = np.stack([d, up, w], 1)
    def pad(c, rad): q = (X - c) @ M; n = np.linalg.norm(q / rad, axis=-1); return (n - 1) * n / np.maximum(np.linalg.norm(q / np.square(rad), axis=-1), 1e-6)
    g = segment(X, K - d * 0.03, P, r * 1.06, r * 0.93); g = sminv(g, segment(X, P, D, r * 0.93, r * 0.82), k); g = sminv(g, segment(X, D, T - d * r * 0.70, r * 0.82, r * 0.68), k)
    f = 1 + 0.10 * young; g = sminv(g, pad(K + d * L[0] * 0.55 - up * r * 0.30, A3(0.40 * L[0], 0.80 * r * f, 0.84 * r * f)), k * 1.6); g = sminv(g, pad(P + d * L[1] * 0.50 - up * r * 0.26, A3(0.42 * L[1], 0.74 * r * f, 0.76 * r * f)), k * 1.4); g = sminv(g, pad(D + d * L[2] * 0.50 - up * r * 0.20, A3(0.48 * L[2], 0.68 * r * f, 0.68 * r * f)), k * 1.4)
    g = sminv(g, np.linalg.norm(X - P - up * r * 0.10, axis=-1) - r * (0.93 + 0.07 * bony), k); g = sminv(g, np.linalg.norm(X - D - up * r * 0.06, axis=-1) - r * (0.82 + 0.05 * bony), k)
    n0, n1 = D + d * L[2] * 0.40, T + d * 0.02; t = np.clip(((X - n0) @ d) / np.linalg.norm(n1 - n0), 0, 1); on = sstep(0, 0.12, t); return np.maximum(g, ((X - n0) @ up - r * (0.80 - 0.16 * t)) * on + (1 - on) * -1)          # the nail lies flat

def field(X, S, arm):
    """the whole arm at points X. Returns the field and its parts"""
    y = S.young; zs = lambda q: np.stack([q[..., 0], q[..., 1] / 0.74, q[..., 2]], -1); c0 = dict(index=(0.06, 0.004, 0.066), middle=(0.04, 0.010, 0.026), ring=(0.04, 0.008, -0.018), little=(0.055, 0.000, -0.060)); palm = None
    for n in NAMES: q = segment(X, c0[n], S.k[n] + A3(0.012, -0.012, 0), 0.080, 0.060 + 0.006 * y); palm = q if palm is None else sminv(palm, q, 0.055)
    palm = sminv(palm, segment(X, (0.07, -0.038, -0.088), (0.37, -0.034, -0.128), 0.062, 0.046), 0.05)                                         # the edge of the hand
    for n in NAMES: palm = sminv(palm, ellipsoid(X, S.k[n] + A3(0.030, -0.040, 0), (0.062, 0.034 + 0.005 * y, 0.050)), 0.035)                   # a cushion before every finger
    th = sminv(segment(X, S.t[0], S.t[1], 0.072, S.tr * 1.08), segment(X, S.t[0] + A3(0.02, -0.022, -0.022), S.t[1] + A3(-0.045, -0.018, -0.012), 0.066, 0.052 + 0.006 * y), 0.05)                       # its ball
    body = sminv(palm, th, 0.062); body = -sminv(-body, ellipsoid(X, (0.290, -0.112, 0.004), (0.165, 0.052, 0.076)), 0.045)                      # and the hollow
    fs = {n: finger(X, S.j[n], S.r[n], A3(0, 1, 0), y, S.bony) for n in NAMES}; allf = None
    for n in NAMES: a = (X - S.k[n]) @ S.d[n]; k = 0.004 + 0.045 * (1 - sstep(0.055, 0.12, a)); allf = fs[n] if allf is None else sminv(allf, fs[n], k)
    g = sminv(body, allf, 0.036); tip = finger(X, [S.t[1] - TD * 0.02, S.t[1] + TD * 0.0, S.t[2], S.t[3]], S.tr, S.tn, y, S.bony); g = sminv(g, tip, 0.032)
    if y > 0.2:
        for n in NAMES: g = -sminv(-g, np.linalg.norm(X - S.k[n] - A3(0.006, 0.098, 0), axis=-1) - 0.030, 0.026 * y)                              # dimples where others have knuckles
    else:
        for n in NAMES: g = sminv(g, np.linalg.norm(X - S.k[n] - A3(-0.004, 0.020, 0), axis=-1) - 0.052, 0.03)
        if S.bony:
            for n in NAMES: g = sminv(g, segment(X, A3(0.10, 0.052, S.k[n][2] * 0.45), S.k[n] + A3(-0.01, 0.034, 0), 0.030, 0.034), 0.02 * S.bony)
    E = arm; W = zs(A3(-0.02, 0, 0)); m = E + (A3(0, 0, 0) - E) * 0.42; far = segment(zs(X), zs(E), zs(m), 0.200 + 0.02 * y, 0.198 + 0.012 * y); far = sminv(far, segment(zs(X), zs(m), W, 0.194 + 0.012 * y, 0.128 + 0.012 * y), 0.06); far = sminv(far, segment(zs(X), W, zs(A3(0.09, 0, 0.006)), 0.130 + 0.012 * y, 0.118), 0.06)
    if y < 0.5: far = sminv(far, np.linalg.norm(X - A3(-0.045, 0.045, -0.098), axis=-1) - 0.040, 0.03)                                            # the bone at the wrist
    return sminv(g, far, 0.075), fs, tip, th, palm, far

def sculpt(S, arm, tris, res=200):
    st = 1 / res; lo, hi = A3(arm[0] - 0.24, -0.26, min(-0.30, arm[2] - 0.26)), A3(1.08, 0.24, 0.52); c = Clay(lo, hi, st); n = c.dim[0]; out = np.empty(c.dim, np.float32)
    for i in range(0, n, 40): out[i:i + 40] = field(c.X[i:i + 40], S, arm)[0]
    c.G = out.astype(float); c.even(); c.smooth(0.0035); V, F = c.mesh(tris); s = gaussian_filter(c.G, 0.006 / st); N = np.stack([c.at(V + e * st) - c.at(V - e * st) for e in np.eye(3)], 1); N2 = np.stack([c.at(V + e * st, s) - c.at(V - e * st, s) for e in np.eye(3)], 1); return V, F, unit(unit(N) + 0.6 * unit(N2)), c

def weigh(V, S, arm):
    """how much of every point belongs to which joint: names -> weight"""
    g, fs, tip, th, palm, far = field(V, S, arm); W = {}; T = np.stack([fs[n] for n in NAMES], 1); sh = np.exp(-np.maximum(T - T.min(1, keepdims=True), 0) / 0.010); sh /= sh.sum(1, keepdims=True); left = np.ones(len(V))
    thumb = np.minimum(th, tip); tt = (V - S.t[0]) @ TD; wt = sstep(-0.020, 0.055, np.minimum(palm, T.min(1)) - thumb) * sstep(-0.03, 0.13, tt); L1, L2 = [np.linalg.norm(S.t[i + 1] - S.t[i]) for i in (0, 1)]; a = sstep(L1 - 0.040, L1 + 0.040, tt); b = sstep(L1 + L2 - 0.030, L1 + L2 + 0.030, tt); W['thumb1'] = wt * (1 - a); W['thumb2'] = wt * a * (1 - b); W['thumb3'] = wt * a * b; left -= wt
    for i, n in enumerate(NAMES):
        q = V - S.k[n]; t = q @ S.d[n]; under = sstep(0.02, -0.04, q[:, 1]); L = [np.linalg.norm(S.j[n][k + 1] - S.j[n][k]) for k in (0, 1)]; w = sh[:, i] * sstep(-0.045 + 0.02 * under, 0.060 + 0.045 * under, t) * (1 - wt); a = sstep(L[0] - 0.034, L[0] + 0.034, t); b = sstep(L[0] + L[1] - 0.028, L[0] + L[1] + 0.028, t); W[n + '1'] = w * (1 - a); W[n + '2'] = w * a * (1 - b); W[n + '3'] = w * a * b; left -= w
    left = np.clip(left, 0, 1); h = sstep(-0.095, 0.055, V[:, 0]); fl = np.clip(-V[:, 0] / -arm[0], 0, 1.2); mid = sstep(1.0, 0.45, fl) if arm[0] < 0 else 0; W['hand'] = left * h; W['twist'] = left * (1 - h) * mid; W['lowerArm'] = left * (1 - h) * (1 - mid); return W

def lay(V, N, S, R, W):
    """from the fan to rest: every finger turned back about its knuckle"""
    V, N = V.copy(), N.copy(); O, M = V.copy(), N.copy()
    for n in NAMES:
        w = W[n + '1'] + W[n + '2'] + W[n + '3']; a = np.radians(-FAN[n]) * w; c, s = np.cos(a), np.sin(a); q = O - S.k[n]; d = np.stack([q[:, 0] * c - q[:, 2] * s, q[:, 1], q[:, 0] * s + q[:, 2] * c], 1) - q; V += d * (w > 0)[:, None]; r = np.stack([M[:, 0] * c - M[:, 2] * s, M[:, 1], M[:, 0] * s + M[:, 2] * c], 1) - M; N += r * (w > 0)[:, None]
    return V, unit(N)

def paint(R, S, skin, nails=None, old=0.0, dirt=0.0):
    """colours for points in hand lengths (at rest). R = the resting shape"""
    skin = np.asarray(skin, float); blood = np.clip(skin * A3(1.03, 0.74, 0.70), 0, 1); line = skin * A3(0.80, 0.56, 0.50); pale = np.clip(skin * A3(1.02, 0.97, 0.95), 0, 1); y = R.young
    def dist(p, L):
        d = np.full(len(p), 9.0); at = np.zeros(len(p)); n = len(L) - 1
        for i in range(n): a, b = A3(*L[i]), A3(*L[i + 1]); t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); q = np.linalg.norm(p - a - t[:, None] * (b - a), axis=1); m = q < d; d = np.where(m, q, d); at = np.where(m, (i + t) / n, at)
        return d, at
    def curve(L, n=24):
        L = np.array(L, float); t = np.linspace(0, len(L) - 1, n); i = np.clip(t.astype(int), 0, len(L) - 2); f = (t - i)[:, None]; p = lambda k: L[np.clip(k, 0, len(L) - 1)]; a, b, c, d = p(i - 1), p(i), p(i + 1), p(i + 2); return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
    PALM = [(curve([(0.455, 0.150), (0.375, 0.085), (0.255, 0.052), (0.120, 0.058), (0.040, 0.066)]), 1.0), (curve([(0.450, 0.158), (0.385, 0.075), (0.320, -0.010), (0.262, -0.095)]), 0.8), (curve([(0.392, -0.178), (0.415, -0.095), (0.450, -0.010), (0.500, 0.070)]), 0.9)]
    def fn(P, N):
        c = np.tile(skin, (len(P), 1)); mott = fbm(P * 9, 3) - 0.5; under = sstep(0.05, 0.75, -N[:, 1]) * sstep(-0.10, 0.05, P[:, 0]); c = mixc(c, pale * A3(1.0, 0.95, 0.94), under * 0.55); warm = np.zeros(len(P)); lines = np.zeros(len(P)); nail = np.zeros(len(P)); edge = np.zeros(len(P)); white = np.zeros(len(P)); shine = np.zeros(len(P))
        warm += np.exp(-(np.linalg.norm((P - A3(0.17, -0.07, 0.12)) / A3(0.13, 0.08, 0.07), axis=1)) ** 2) * under * 0.55 + np.exp(-(np.linalg.norm((P - A3(0.23, -0.06, -0.13)) / A3(0.19, 0.08, 0.045), axis=1)) ** 2) * under * 0.45
        for n in NAMES + ('thumb',):
            th = n == 'thumb'; J = R.t if th else R.j[n]; d = TD if th else R.d[n]; r = R.tr if th else R.r[n]; up = R.tn if th else A3(0, 1, 0); K, A, D, T = J; q = P - K; side = unit(np.cross(d, up)); t = q @ d; u = q @ side; v = q @ up; L = [np.linalg.norm(b - a) for a, b in zip(J, J[1:])]; end = L[0] + L[1] + L[2]; near = (np.hypot(u, v) < r * 1.55) & (t > -0.05) & (t < end + 0.05); top = sstep(0.0, 0.6, N @ up); bot = sstep(0.0, 0.6, -(N @ up))
            warm += near * (np.exp(-((t - end + 0.03) / 0.045) ** 2) * 0.75 + top * (np.exp(-((t - L[0] - L[1]) / 0.022) ** 2) * 0.35 + np.exp(-((t - L[0]) / 0.030) ** 2) * 0.50) + bot * (np.exp(-((t - L[0] * 0.55) / (0.30 * L[0])) ** 2) * 0.15) * (not th)); warm += (not th) * top * np.exp(-((t - 0.0) / 0.036) ** 2 - (u / 0.036) ** 2) * (0.55 if not y else 0.40)
            for at, k, w in (((0.105, 0.9, 0.0045),) if not th else ()) + ((L[0], 1.0, 0.0042), (L[0] + L[1], 0.85, 0.0040)): lines = np.maximum(lines, near * bot * k * np.exp(-((t - at - 0.10 * u * u / r) / w) ** 2)); lines = np.maximum(lines, near * bot * k * 0.5 * np.exp(-((t - at - 0.016) / (w * 0.8)) ** 2) * (1 - 0.6 * y))
            for o in (-0.013, 0.0, 0.012): lines = np.maximum(lines, near * top * (0.30 + 0.45 * old - 0.22 * y) * np.exp(-((t - L[0] - o - 0.25 * o * (u / r) ** 2) / 0.0032) ** 2) * sstep(0.9, 0.3, np.abs(u) / r))
            n0, n1 = L[0] + L[1] + L[2] * 0.42, end - r * 0.10; nw = r * 0.60; m = (t - n0) / (n1 - n0); s = np.abs(u) / nw; sd = np.maximum(s - 1, np.maximum(-(m - 0.28 * s * s), (m - 1.02 + 0.22 * s * s))); on = near & (N @ up > 0.25); a = on * sstep(0.03, -0.05, sd); nail = np.maximum(nail, a); edge = np.maximum(edge, on * np.exp(-(sd / 0.075) ** 2) * (0.5 + 0.5 * sstep(0.9, 0.2, m))); white = np.maximum(white, a * sstep(0.84, 0.93, m + 0.10 * s * s)); white = np.maximum(white, a * sstep(0.20, 0.10, np.hypot(m - 0.02, s * 0.32)) * 0.45); shine = np.maximum(shine, a * np.exp(-((u / nw + 0.35) / 0.14) ** 2) * sstep(0.16, 0.30, m) * sstep(0.80, 0.62, m))
        for L, k in PALM: d, at = dist(P[:, [0, 2]], L); lines = np.maximum(lines, under * k * np.exp(-(d / (0.0036 + 0.0028 * np.sin(math.pi * np.clip(at, 0.05, 0.95)))) ** 2) * sstep(0, 0.10, at) * sstep(1, 0.86, at))
        c = mixc(c, blood, np.clip(warm * (0.42 + 0.12 * y) * (1 + mott * 0.9), 0, 0.8)); c = c * (1 + mott[:, None] * 0.05); c = mixc(c, line, np.clip(lines, 0, 1) * 0.46); nc = np.clip((nails if nails is not None else mixc(skin, A3(1.0, 0.80, 0.76), 0.50)), 0, 1); c = mixc(c, nc, nail * 0.85); c = mixc(c, A3(1.0, 0.95, 0.91), white * 0.75); c = mixc(c, A3(1, 1, 1), shine * 0.42); c = mixc(c, line * 0.86, np.clip(edge, 0, 1) * 0.72)
        if dirt: n = fbm(P * 14, 4); c = mixc(c, A3(0.16, 0.13, 0.12), np.clip(dirt * (sstep(0.45, 0.75, n) * 0.55 + edge * 0.5 + lines * 0.4), 0, 0.8))
        return c
    return fn

def lookup(p, U):
    """which vertex of U every vertex of the unwrapped part came from"""
    from scipy.spatial import cKDTree; return cKDTree(U).query(p.V)[1]

def arms(b, HL, young=0.0, slim=1.0, bony=0.0, tris=2900, res=int(os.environ.get('HANDS', 200)), size=1024, skin=None, old=0.0, dirt=0.0, from_=0.30, save=None):
    """both arms from the elbow to the fingertips. The old hands go; whatever is left of the old arm ends `from_` of the way down the forearm"""
    sk = b.sk; E, H = sk.p('lowerArmL'), sk.p('handL'); arm = (E - H) / HL
    if skin is None: # the colour the old hands had
        q = [p for p in b.skin if (np.abs(p.V[:, 0]) > abs(H[0]) + 0.35 * HL).any()]; c = []
        for p in q: T = arr(p.img)[..., :3]; m = (np.abs(p.V[:, 0]) > abs(H[0]) + 0.1 * HL) & (np.abs(p.V[:, 0]) < abs(H[0]) + 0.5 * HL); u = p.UV[m]; c.append(T[np.clip((u[:, 1] * T.shape[0]).astype(int), 0, T.shape[0] - 1), np.clip((u[:, 0] * T.shape[1]).astype(int), 0, T.shape[1] - 1)])
        skin = np.median(np.concatenate(c), 0)
    S, R = Shape(young, slim, 1.0, bony), Shape(young, slim, 0.0, bony); V, F, N, clay = sculpt(S, arm, tris, res); W = weigh(V, S, arm); V, N = lay(V, N, S, R, W)
    cut = abs(E[0]) + from_ * (abs(H[0]) - abs(E[0])); b.skin = [q for q in (p.keep(np.abs(p.V[:, 0]) < cut, 'any') for p in b.skin) if len(q.F)]; out = []
    for sd, g in (('L', 1), ('R', -1)):
        h = sk.p('hand' + sd); m = A3(g, 1, 1)
        for n in NAMES: [sk.pos.__setitem__(sk.i(f'{n}{i + 1}{sd}'), h + R.j[n][i] * m * HL) for i in range(3)]
        [sk.pos.__setitem__(sk.i(f'thumb{i + 1}{sd}'), h + R.t[i] * m * HL) for i in range(3)]; e = sk.p('lowerArm' + sd); sk.add('twist' + sd, 'lowerArm' + sd, e + (h - e) * 0.5)
    ids = {k: sk.i(k + 'L') for k in W}; M = np.stack(list(W.values()), 1); J = np.tile(np.array(list(ids.values())), (len(V), 1)); o = np.argsort(-M, 1)[:, :4]; J, w = np.take_along_axis(J, o, 1), np.take_along_axis(M, o, 1); w[w < 0.02] = 0; w /= w.sum(1, keepdims=True); U = V.copy(); far = np.clip(-0.12 - V[:, 0], 0, None); thin = 1 - 0.55 * sstep(0.10, 0.35, -V[:, 0]); U[:, 0] += far * 0.55; U[:, 1:] *= thin[:, None]; p = unwrap('armL', U, F, J, w, pad=6, res=size, N=N); p.V = V[lookup(p, U)]; painted(p, size, size, paint(R, S, skin, old=old, dirt=dirt)); flip = {sk.i(k + 'L'): sk.i(k + 'R') for k in W}
    for sd, g in (('L', 1), ('R', -1)):
        q = p if g > 0 else p.copy('armR'); q.V = p.V.copy() if g < 0 else p.V; out.append(q)
    r = out[1]; r.V = r.V * A3(-1, 1, 1); r.N = p.N * A3(-1, 1, 1); r.F = r.F[:, ::-1]; r.J = np.vectorize(lambda i: flip.get(i, i))(p.J); r.img = p.img
    for q, sd in zip(out, 'LR'): q.V = q.V * HL + sk.p('hand' + sd); q.C[:, 0] = 0.9; q.C[:, 1] = 0.12; q.C[:, 2] = 1
    if save: import pickle; pickle.dump(dict(V=p.V, F=p.F, N=p.N, UV=p.UV, J=p.J, W=p.W, img=np.asarray(p.img.convert('RGB')), names=sk.names, parent=sk.parent, pos=np.array(sk.pos), HL=HL), open(save, 'wb'))
    return out
