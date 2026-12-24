"""Cloth, painted: folds as height first, then colour laid over them the way an animator paints a garment (a clean base,
a darker hue pooled in the creases, light on the ridges, seams, stitches, trims, drawn motifs). Every sheet carries its
relief (r, g = tilt; b = sheen) so the game's own light moves over the same folds. Sizes are in metres where it matters."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
TAU = np.pi * 2
hexc = lambda h: np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32)
tup = lambda h, a=255: tuple(int(x) for x in hexc(h)) + (a,)
SIZE = dict(coat=(1.25, .92), sleeve=(.62, .42), hak=(.62, .60), obi=(.86, .11), lapel=(1.9, .05), strip=(.10, .42), scarf=(.50, .12), suit=(.9, .9), wrap=(.30, .28), plain=(.5, .5))
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def noise(w, h, fx, fy, r, oct=3, wrap=True):
    o = np.zeros((h, w), np.float32); a = 1.
    for k in range(oct):
        g = r.uniform(-1, 1, (max(2, int(fy * 2 ** k) + 2), max(2, int(fx * 2 ** k)))).astype(np.float32); gx = g.shape[1]; x = np.linspace(0, gx, w, endpoint=False); y = np.linspace(0, g.shape[0] - 1.001, h); Y, X = np.meshgrid(y, x, indexing='ij'); o += a * map_coordinates(g, [Y, X], order=1 if min(fx, fy) > 40 else 3, mode='grid-wrap' if wrap else 'nearest'); a *= .5
    return o / 1.5


class Sheet:
    def __init__(s, w, h, base, kind, seed=0, dark=None, light=None, alpha=255, mw=None, mh=None):
        s.w, s.h, s.kind = w, h, kind; m = SIZE[kind]; s.mw, s.mh = mw or m[0], mh or m[1]; s.r = np.random.default_rng(seed); s.base = hexc(base); s.dark = np.clip(s.base * np.array([.42, .42, .56]) + np.array([2, 0, 10]), 0, 255) if dark is None else hexc(dark); s.light = np.clip(s.base * 1.32 + 16, 0, 255) if light is None else hexc(light)
        s.H = np.zeros((h, w), np.float32); s.ink = np.zeros((h, w), np.float32); s.X = (np.arange(w) + .5) / w * s.mw; s.Y = (np.arange(h) + .5) / h * s.mh; s.sheen = np.full((h, w), .06, np.float32); s.A = np.full((h, w), alpha, np.float32); s.C = np.broadcast_to(s.base, (h, w, 3)).astype(np.float32).copy(); s.over = []

    def fold(s, x0, y0, x1, y1, w0, w1, d, bend=0., line=1., tail=.55):
        """One fold from (x0, y0) to (x1, y1): a ridge with a crease drawn down one side. Round the seam, too."""
        L = np.hypot(x1 - x0, y1 - y0) + 1e-6; tx, ty = (x1 - x0) / L, (y1 - y0) / L; pad = max(w0, w1) * 2.6 + abs(bend) * L; ox = [0] if s.kind in ('lapel', 'strip') else [-s.mw, 0, s.mw]
        for o in ox:
            i0, i1 = np.searchsorted(s.X, [min(x0, x1) + o - pad, max(x0, x1) + o + pad]); j0, j1 = np.searchsorted(s.Y, [min(y0, y1) - pad, max(y0, y1) + pad])
            if i1 <= i0 or j1 <= j0: continue
            X = s.X[i0:i1][None] - x0 - o; Y = s.Y[j0:j1][:, None] - y0; t = (X * tx + Y * ty) / L; q = np.clip(t, 0, 1); e = (-X * ty + Y * tx) - bend * L * np.sin(q * np.pi) * np.sign(1); wd = w0 + (w1 - w0) * q; a = np.clip(t / .10, 0, 1) * smooth(1.04, 1 - tail, t) * (t > 0) * (t < 1.04); z = e / wd
            s.H[j0:j1, i0:i1] += d * a * (np.exp(-z * z * 1.6) - .75 * np.exp(-((z - 1.15) * 1.5) ** 2)); s.ink[j0:j1, i0:i1] = np.maximum(s.ink[j0:j1, i0:i1], line * a * np.clip(1.15 - np.abs(z - 1.02) * wd / (.0016 + .0022 * q * (1 - q) * 4), 0, 1))
        return s

    def drape(s, k=1.):
        r, W, H = s.r, s.mw, s.mh; U = r.uniform
        if s.kind == 'coat':
            belt = .36 * H
            for i in range(13): x = (i + U(-.3, .3)) / 13 * W; s.fold(x, belt + U(.0, .03), x + U(-.05, .05), H * U(.72, 1.02), U(.007, .012), U(.026, .044), U(.006, .011) * k, U(-.05, .05), U(.35, 1), .35)
            for i in range(16): x = (i + U(-.4, .4)) / 16 * W; s.fold(x, belt - .012, x + U(-.05, .05), belt - U(.06, .19), U(.005, .008), U(.012, .022), U(.0035, .007) * k, U(-.12, .12), U(.3, .9), .8)
            for sg in (-1, 1):  # drawn from the shoulders toward the small of the back, and round under the arms
                for i in range(4): s.fold(W * (.5 + sg * U(.19, .25)), H * (.05 + .035 * i), W * (.5 + sg * U(.02, .10)), H * U(.20, .33), .008, U(.016, .026), U(.004, .007) * k, sg * U(.04, .14), U(.4, .9), .7)
                for i in range(3): s.fold(W * (.5 + sg * .26), H * (.09 + .05 * i), W * (.5 + sg * U(.36, .44)), H * U(.17, .30), .007, .018, .005 * k, -sg * U(.05, .15), U(.4, .8), .7)
        elif s.kind == 'sleeve':  # u runs round the arm (0 = top), v along it
            k = k * .58; U0 = U; U = lambda a, b: U0(a, b) * (.55 if (a, b) == (.4, 1) else 1)
            for i in range(9): y = H * (.10 + .80 * i / 8) + U(-.012, .012); x = W * U(.04, .16); s.fold(x, y, x + W * U(.28, .42), y + U(-.03, .05), .005, U(.012, .022), U(.004, .008) * k, U(-.12, .12), U(.4, 1), .7)
            for i in range(9): y = H * (.12 + .78 * i / 8) + U(-.012, .012); x = W * U(.84, .96); s.fold(x, y, x - W * U(.28, .42), y + U(-.03, .05), .005, U(.012, .022), U(.004, .008) * k, U(-.12, .12), U(.4, 1), .7)
            for i in range(5): x = W * U(.36, .64); s.fold(x, H * U(.45, .6), x + U(-.04, .04), H * 1.02, .006, .022, .006 * k, U(-.08, .08), .7, .3)
        elif s.kind == 'hak':
            for i in range(9): x = (i + U(-.2, .2)) / 9 * W; s.fold(x, H * U(.0, .05), x + U(-.02, .02), H * U(.66, .84), .008, U(.024, .034), U(.006, .010) * k, U(-.04, .04), U(.5, 1), .5)
            for i in range(14): x = U(0, W); y = H * U(.70, .93); s.fold(x, y, x + U(.06, .13) * r.choice([-1, 1]), y + U(-.03, .05), .005, .013, U(.004, .007) * k, U(-.2, .2), U(.4, .9), .7)
            for i in range(5): x = U(0, W); s.fold(x, H * U(.38, .5), x + U(.08, .16) * r.choice([-1, 1]), H * U(.44, .62), .006, .018, .005 * k, U(-.15, .15), .6, .7)
        elif s.kind in ('scarf', 'obi'):
            for i in range(11): x = U(0, W); y = H * U(.05, .95); s.fold(x, y, x + W * U(.22, .5), y + H * U(-.28, .28), .003, U(.007, .013), U(.003, .006) * k * (1 if s.kind == 'scarf' else .35), U(-.06, .06), U(.4, 1) * (1 if s.kind == 'scarf' else .5), .7)
        elif s.kind == 'strip':
            for i in range(5): x = W * (.12 + .19 * i) + U(-.008, .008); s.fold(x, H * U(0, .06), x + U(-.02, .02), H * U(.6, 1.02), .003, U(.006, .010), U(.002, .004) * k, U(-.04, .04), U(.4, .9), .5)
        elif s.kind in ('suit', 'plain'):
            for i in range(16): x, y = U(0, W), U(0, H); s.fold(x, y, x + U(-.14, .14), y + U(-.10, .14), .005, U(.010, .02), U(.003, .005) * k, U(-.15, .15), U(.3, .7), .7)
        s.H += noise(s.w, s.h, W / .16, H / .22, r, 3) * .0022 * k; return s

    # ---------------------------------------------------------------- what is sewn on or dyed in
    def grad(s, y0, y1, col, amt=1., wob=.03, p=1.4):
        n = noise(s.w, s.h, s.mw / .12, 1.2, s.r, 3) * wob; g = np.clip((s.Y[:, None] + n - y0) / (y1 - y0), 0, 1) ** p * amt; s.C += (hexc(col) - s.C) * g[..., None]; return s

    def art(s, fn, raise_=.0, sheen=0., S=3, blur=0.):
        """fn draws on a canvas in metres through (d, k): multiply metres by k."""
        im = Image.new('RGBA', (s.w * S, s.h * S)); fn(ImageDraw.Draw(im), s.w * S / s.mw, s.h * S / s.mh); im = im.resize((s.w, s.h), Image.LANCZOS); a = np.asarray(im).astype(np.float32); m = a[..., 3] / 255
        if blur: m = gaussian_filter(m, blur)
        s.over.append((a[..., :3] / np.maximum(m[..., None] if blur else 1., 1e-3) if False else a[..., :3], m)); s.H += gaussian_filter(m, .7) * raise_; s.sheen = np.maximum(s.sheen, m * sheen); return s

    def band(s, y0, y1, col, edge=None, sheen=.25, raise_=.0012):
        def f(d, kx, ky):
            d.rectangle([0, y0 * ky, s.mw * kx, y1 * ky], fill=tup(col))
            if edge is not None: t = max(1, .0022 * ky); [d.rectangle([0, y * ky - t, s.mw * kx, y * ky + t], fill=tup(edge)) for y in (y0, y1)]
        return s.art(f, raise_, sheen)

    def stitch(s, y, col, dash=.007, x=None):
        def f(d, kx, ky):
            if x is None: [d.line([(q * dash * 2 * kx, y * ky), ((q * 2 + 1.1) * dash * kx, y * ky)], fill=tup(col, 220), width=max(1, int(.0016 * ky))) for q in range(int(s.mw / dash / 2) + 1)]
            else: [d.line([(x * kx, q * dash * 2 * ky), (x * kx, (q * 2 + 1.1) * dash * ky)], fill=tup(col, 220), width=max(1, int(.0016 * kx))) for q in range(int(s.mh / dash / 2) + 1)]
        return s.art(f, .0004)

    def seam(s, x=None, y=None, d=.0018):
        if x is not None: q = np.exp(-((s.X - x) / .0028) ** 2)[None]
        else: q = np.exp(-((s.Y - y) / .0028) ** 2)[:, None]
        s.H -= q * d; s.ink = np.maximum(s.ink, q * .55); return s

    def twill(s, a=.035, kind='twill'):
        i, j = np.meshgrid(np.arange(s.w), np.arange(s.h)); p = ((i + j) % 5 < 2) if kind == 'twill' else ((i // 2 + j // 2) % 2 == 0); s.C *= (1 + a * (p.astype(np.float32) - .45))[..., None]; return s

    def figured(s, kind, size=.034, k=.12, glint=.26, y0=None, y1=None):
        """A pattern woven into the cloth in its own colour; it shows as light slides over it. rain: slanting drops; waves: ring behind ring; steam: lines that swell and close; wool: herringbone; silk: a lattice with a bud in every eye; dust: rows of fine dots."""
        n = max(2, int(round(s.mw / size))); n += n % 2; c = s.mw / n; u, v = np.meshgrid(s.X / c, s.Y / c); px = s.mw / s.w / c; edge = lambda d, w: np.clip((w - d) / px + .5, 0, 1); f = lambda x: x - np.floor(x)
        if kind == 'rain': r = np.floor(v / 1.15); y = f(v / 1.15); x = f(u + .5 * (r % 2)) - .5 + .13 * (y - .5); t = np.clip((y - .14) / .62, 0, 1); P = edge(np.abs(x), .016 + .070 * t ** 1.6) * (y > .14) * (np.hypot(x, (y - .72) * 1.15) < .5) * edge(y, .80)
        elif kind == 'waves':
            P = np.zeros_like(u); done = np.zeros_like(u, bool)
            for q in (2, 1, 0): r = np.floor(v / .28) + q; cx = np.round(u - .5 * (r % 2)) + .5 * (r % 2); d = np.hypot(u - cx, v - r * .28 - .16); hit = (d < .5) & (v - r * .28 - .16 < .02) & ~done if q else (d < .5) & ~done; P = np.where(hit, np.maximum.reduce([edge(np.abs(d - R), .030) for R in (.46, .32, .18)]), P); done |= hit
        elif kind == 'steam': i = np.round(u); P = np.maximum.reduce([edge(np.abs(u - j - np.where(j % 2, 1, -1) * .23 * np.sin(v / 2.2 * TAU)), .034) for j in (i - 1, i, i + 1)])
        elif kind == 'wool': P = edge(np.abs(f((v + np.abs(f(u) - .5) * 1.4) * 3.) - .5), .26)
        elif kind == 'silk': a, b = f(u + v) - .5, f(u - v) - .5; P = np.maximum(edge(np.minimum(np.abs(a), np.abs(b)), .030), edge(np.hypot(f(u + v + .5) - .5, f(u - v + .5) - .5) * (1 + .22 * np.cos(4 * np.arctan2(f(u - v + .5) - .5, f(u + v + .5) - .5))), .17)); P = np.maximum(edge(.5 - np.maximum(np.abs(a), np.abs(b)), .030), edge(np.hypot(a, b) * (1 + .24 * np.cos(4 * np.arctan2(b, a))), .19))
        else: r = np.floor(v * 1.6); P = edge(np.hypot(f(u * 1.6 + .5 * (r % 2)) - .5, f(v * 1.6) - .5), .15)
        P = P.astype(np.float32)
        if y0 is not None: P *= smooth(y0, y0 + .05, s.Y)[:, None]
        if y1 is not None: P *= smooth(y1, y1 - .05, s.Y)[:, None]
        s.C *= (1 + k * (P - .25))[..., None]; s.sheen = np.maximum(s.sheen, P * glint); return s

    def tear(s, amount=.06, seed=0, edge=None, thread=.35):
        """A ragged hem with a few loose threads."""
        r = np.random.default_rng(seed + 77); x = np.arange(s.w); n1 = noise(s.w, 2, 9, 1, r, 4)[0] * .5 + .5; sp = np.clip(noise(s.w, 2, 26, 1, r, 2)[0], 0, 1) ** 2; nk = np.clip(noise(s.w, 2, 90, 1, r, 1)[0], 0, 1) ** 2 * .22; cut = s.h * (1 - amount * n1 - amount * 1.6 * sp - amount * nk) - 1; y = np.arange(s.h)[:, None]; s.A = np.where(y > cut, 0, s.A); e = np.clip(1 - (cut - y) / (s.h * .014), 0, 1) * (y <= cut); s.C += ((hexc(edge) if edge is not None else s.light) - s.C) * (e * thread)[..., None]; s.H += gaussian_filter(e, 1.2) * .001; return s

    def done(s, paint=1., sheen=None):
        px = s.mw / s.w; py = s.mh / s.h; sg = (.011 / py, .011 / px); hb = gaussian_filter(s.H, sg, mode=('nearest', 'wrap')); d = (s.H - hb) / .0042; gy, gx = np.gradient(s.H, py, px); t = np.clip(d * .62 - gx * .55 - gy * .30, -1, 1) * paint
        cel = smooth(.16, .25, np.abs(t)) * .46 + smooth(.50, .60, np.abs(t)) * .40; t = np.sign(t) * (cel * .72 + np.abs(t) * .34); C = s.C; lum = C.mean(-1, keepdims=True) / max(s.base.mean(), 1); dk = s.dark * lum; lt = np.clip(s.light * lum, 0, 255); T = t[..., None]; out = np.where(T > 0, C + (lt - C) * T * .85, C + (dk - C) * np.clip(-T * 1.25, 0, 1))
        for a, m in s.over: q = np.clip(1 + t * .34, .55, 1.25)[..., None]; out += (a * q - out) * m[..., None]
        k = (np.clip(s.ink, 0, 1) * .34 * paint)[..., None]; out += (out * np.array([.42, .38, .54]) - out) * k
        im = Image.fromarray(np.concatenate([np.clip(out, 0, 255), s.A[..., None]], -1).astype(np.uint8), 'RGBA'); im.ink = np.clip(s.ink * paint, 0, 1) * (1 - np.clip(sum((m for _, m in s.over), np.zeros((s.h, s.w), np.float32)), 0, 1) * .75); hs = gaussian_filter(s.H, .8); gy, gx = np.gradient(hs, py, px); im.relief = Image.fromarray((np.clip(np.stack([-gx * .5 + .5, -gy * .5 + .5, s.sheen if sheen is None else np.maximum(s.sheen, sheen)], -1), 0, 1) * 255).astype(np.uint8), 'RGB'); return im


# -------------------------------------------------------------------- things to draw (metres; pass through kx, ky)
def path(d, P, kx, ky, w, col):
    """A brush line whose width changes along it."""
    P = np.asarray(P, float); n = len(P); w = np.broadcast_to(w, n); t = np.gradient(P, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); q = np.stack([-t[:, 1], t[:, 0]], 1) * (np.asarray(w) / 2)[:, None]; K = np.array([kx, ky]); d.polygon([tuple(x) for x in np.concatenate([(P + q) * K, ((P - q) * K)[::-1]])], fill=col)


def lightning(d, kx, ky, x, y, L, ang, w, col, r, depth=0):
    """A drawn bolt: long straight runs, hard corners, forks thinning to nothing."""
    pts = [(x, y)]; n = int(r.integers(4, 7)); s = r.choice([-1, 1]); seg = r.uniform(.5, 1.5, n); seg *= L / seg.sum()
    for i in range(n): a = ang + s * r.uniform(.25, .75) * (.6 if i % 2 else 1); s = -s; x += np.cos(a) * seg[i]; y += np.sin(a) * seg[i]; pts.append((x, y))
    P = np.array(pts); W = w * (1 - np.linspace(0, 1, n + 1) ** 1.3 * .92)
    for i in range(n):
        t = P[i + 1] - P[i]; t /= np.linalg.norm(t) + 1e-9; q = np.array([-t[1], t[0]]); a, b = W[i] / 2, W[i + 1] / 2; K = np.array([kx, ky]); d.polygon([tuple(v * K) for v in (P[i] + q * a - t * a * .6, P[i + 1] + q * b + t * b * .6, P[i + 1] - q * b + t * b * .6, P[i] - q * a - t * a * .6)], fill=col)
    if depth < 2:
        for i in range(1, n):
            if r.uniform() < .72: lightning(d, kx, ky, *P[i], L * r.uniform(.24, .42), ang + r.choice([-1, 1]) * r.uniform(.5, 1.0), W[i] * .62, col, r, depth + 1)


def drop_shape(cx, cy, R, n=40):
    a = np.linspace(0, TAU, n, endpoint=False); x = np.sin(a) * np.sin(a / 2) ** 1.25; y = -np.cos(a); return np.stack([cx + x * R * .80, cy + y * R], 1)


def crest(d, kx, ky, cx, cy, R, col, hole=None):
    """The school's mark: a teardrop in a ring, split by lightning."""
    K = np.array([kx, ky]); E = lambda r, f: d.ellipse([(cx - r) * kx, (cy - r) * ky, (cx + r) * kx, (cy + r) * ky], fill=f); E(R, col); E(R * .895, (0, 0, 0, 0)); E(R * .845, col); E(R * .80, (0, 0, 0, 0)); d.polygon([tuple(p * K) for p in drop_shape(cx, cy + R * .02, R * .64)], fill=col)
    b = np.array([(.10, -.50), (-.20, .10), (.00, .10), (-.12, .60), (.24, -.06), (.03, -.06), (.20, -.50)]) * R; d.polygon([tuple((np.array([cx, cy + R * .08]) + q) * K) for q in b], fill=(0, 0, 0, 0))


def swirl_cloud(d, kx, ky, x, y, R, col, w, r, flip=1):
    """A cloud as it is drawn on old screens: curling scrolls on a long tail."""
    for q, (ox, oy, s) in enumerate(((0, 0, 1.), (.95, .22, .72), (-.85, .28, .60), (.25, -.62, .62))):
        t = np.linspace(0, 1, 36); a = t * 2.5 * np.pi + (1.2 if flip > 0 else 1.9); rr = R * s * (1 - t * .80); path(d, np.stack([x + flip * ox * R + flip * np.cos(a) * rr, y + oy * R - np.sin(a) * rr * .82], 1), kx, ky, w * (1 - t * .55), col)
    t = np.linspace(0, 1, 24); path(d, np.stack([x + flip * (-1.4 + t * 4.6) * R, y + (.86 + .10 * np.sin(t * 6)) * R], 1), kx, ky, w * np.sin(t * np.pi) ** .5, col)


def maple(d, kx, ky, x, y, R, a0, col, vein=None):
    P = []; K = np.array([kx, ky])
    for a, l in ((0, 1), (.62, .92), (1.22, .74), (1.85, .46), (np.pi, .06), (-1.85, .46), (-1.22, .74), (-.62, .92)): P.append((a, l))
    out = []
    for i in range(8): (a, l), (b, m) = P[i], P[(i + 1) % 8]; c = a + ((b - a + np.pi) % TAU - np.pi) / 2; out += [(a - .10, l * .66), (a - .07, l * .80), (a, l), (a + .07, l * .80), (a + .10, l * .66), (c, min(l, m) * .36 + .06)]
    Q = np.array([(np.sin(a + a0) * l, -np.cos(a + a0) * l) for a, l in out]) * R + [x, y]; d.polygon([tuple(q * K) for q in Q], fill=col)
    if vein:
        for a, l in P[:4] + P[5:]: path(d, [(x, y), (x + np.sin(a + a0) * l * R * .82, y - np.cos(a + a0) * l * R * .82)], kx, ky, [R * .05, R * .015], vein)
        path(d, [(x, y), (x - np.sin(a0) * R * .7, y + np.cos(a0) * R * .7)], kx, ky, [R * .06, R * .03], vein)


def hydrangea(d, kx, ky, x, y, R, cols, r, leaf=None):
    K = lambda a, b: (a * kx, b * ky)
    if leaf:
        for a in (2.4, .7): path(d, [(x, y), (x + np.cos(a) * R * .9, y + np.sin(a) * R * .8), (x + np.cos(a) * R * 1.7, y + np.sin(a) * R * 1.25)], kx, ky, [R * .4, R * .8, 0], leaf)
    P = [(0, 0)] + [(np.cos(q * TAU / 6 + .3) * .46, np.sin(q * TAU / 6 + .3) * .46) for q in range(6)] + [(np.cos(q * TAU / 12) * .86, np.sin(q * TAU / 12) * .86) for q in range(12)]
    for ax, ay in sorted(P, key=lambda p: -np.hypot(*p)):
        c = tup(cols[int(r.integers(len(cols)))]); a0 = r.uniform(0, 1.5); px, py, s = x + ax * R, y + ay * R, R * .25
        for q in range(4): a = a0 + q * TAU / 4; X, Y = px + np.cos(a) * s * .62, py + np.sin(a) * s * .62; d.ellipse([*K(X - s * .56, Y - s * .56), *K(X + s * .56, Y + s * .56)], fill=c)
        d.ellipse([*K(px - s * .17, py - s * .17), *K(px + s * .17, py + s * .17)], fill=(250, 246, 220, 255))


def flame(d, kx, ky, x, y, W, H, col, r, lean=0.):
    """One tongue of fire rising from the hem."""
    t = np.linspace(0, 1, 18); w = W * (1 - t) ** .8 * (1 + .35 * np.sin(t * 7 + r.uniform(0, 6))); cx = x + lean * H * t ** 1.6 + W * .35 * np.sin(t * 5.5 + r.uniform(0, 6)) * t; path(d, np.stack([cx, y - t * H], 1), kx, ky, w, col)
