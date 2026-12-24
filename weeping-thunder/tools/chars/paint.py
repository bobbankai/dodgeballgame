"""The last hand on every figure, after it is dressed: eyes with something in them, lashes and brows drawn in one stroke, hair in locks, and how heavy each outline is.
A drawn line inside a figure (a crease, a lock's edge, a lid) lives in the fourth number of its picture: full where there is none, .55 in the middle of a line. The shader draws it sharp at any size,
broader in the shade, in the colour of what it lies on (`inner lines` in src/render/toon.ts). An image carries its lines as `im.ink` (0..1, same size)."""
import numpy as np; from PIL import Image, ImageDraw; from scipy.ndimage import gaussian_filter, gaussian_filter1d, maximum_filter; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
import dye as D; from vrmlib import REGION; from dye import hexc, smooth
TAU = np.pi * 2; L3 = np.array([.3, .59, .11], np.float32)
to = lambda a, b, k: a + (b - a) * k

# ------------------------------------------------------------------------------------------------------------------------ eyes
#            rim       deep      middle    low       spark     what lives in it
EYES = dict(kaito=(0x060818, 0x101f5c, 0x2b55cc, 0x78c0ff, 0xe4f8ff, 'storm'), kaito_young=(0x060818, 0x14246a, 0x3460d8, 0x86c8ff, 0xf0fbff, 'plain'), haru=(0x180b05, 0x482610, 0x8c5628, 0xdca058, 0xfff2d8, 'plain'), father=(0x0a0d18, 0x1b2848, 0x3d5888, 0x86aed8, 0xe4f2ff, 'plain'),
            itsuki=(0x261004, 0x6c3c0c, 0xc8861f, 0xffd470, 0xfff6cc, 'ring'), itsuki_dark=(0x160004, 0x560512, 0xb4182a, 0xff6c5c, 0xffd8c8, 'slit'), kagari=(0x200303, 0x64100a, 0xc43816, 0xffa242, 0xffee9c, 'flame'), hina=(0x061632, 0x16548e, 0x379fd2, 0x9cf2ee, 0xf4ffff, 'petal'),
            shigure=(0x08202e, 0x1a546e, 0x459fbc, 0xb6f0f6, 0xffffff, 'ripple'), tsubaki=(0x341002, 0x864606, 0xd6961a, 0xffe26c, 0xfffcd4, 'slit'), mio=(0x080f30, 0x263792, 0x477cdc, 0xa0e2ff, 0xfff8d8, 'star'))


def ring_noise(n, r):
    """A value that wanders round a circle: n bumps, no seam."""
    v = r.uniform(-1, 1, n); return lambda a: (lambda q: (lambda i, f: v[i % n] + (v[(i + 1) % n] - v[i % n]) * f * f * (3 - 2 * f))(np.floor(q).astype(int), q - np.floor(q)))((a / TAU % 1) * n)


def iris(im, st, seed=0):
    A = np.asarray(im.convert('RGBA')).astype(np.float32); h, w = A.shape[:2]; S = 3; out = np.zeros((h, w, 4), np.float32); rim, deep, mid, low, spark = [hexc(c) for c in st[:5]]; kind = st[5]
    for side in (0, 1):
        x0 = side * w // 2; ys, xs = np.nonzero(A[:, x0:x0 + w // 2, 3] > 128); cx, cy, rx, ry = (xs.min() + xs.max()) / 2 + .5, (ys.min() + ys.max()) / 2 + .5, (xs.max() - xs.min()) / 2 + 1, (ys.max() - ys.min()) / 2 + 1; Y, X = np.mgrid[0:h * S, 0:(w // 2) * S]; x = ((X + .5) / S - cx) / rx * (-1 if side else 1); y = ((Y + .5) / S - cy) / ry; r = np.hypot(x, y); a = np.arctan2(y, x); rg = np.random.default_rng(seed)  # the same drawing, mirrored
        n1, n2, n3, n4 = ring_noise(9, rg), ring_noise(26, rg), ring_noise(64, rg), ring_noise(110, rg); C = to(deep, mid, smooth(-.50, .42, y + .10 * n1(a) + .05 * n2(a))[..., None]); C = to(C, low, (smooth(.10, .92, y + .07 * n2(a)) * smooth(1.02, .62, r) * .92)[..., None])
        f = np.clip(n3(a) * .7 + n4(a) * .5, -1, 1) * smooth(.34, .50, r) * smooth(1., .82, r); C = np.where((f > 0)[..., None], to(C, to(low, spark, .25), (np.clip(f, 0, 1) ** 1.4 * (.20 + .42 * smooth(-.3, .8, y)))[..., None]), to(C, rim, (np.clip(-f, 0, 1) ** 1.2 * .42)[..., None]))  # threads, light and dark
        tooth = .47 + .035 * n2(a) + .030 * np.abs(((a / TAU * 17) % 1) * 2 - 1); C = to(C, rim, (smooth(tooth + .03, tooth - .03, r) * .46)[..., None]); C = to(C, low, (np.exp(-((r - tooth - .035) / .022) ** 2) * (.22 + .5 * smooth(-.4, .7, y)))[..., None])  # the frill round the pupil
        C = to(C, to(low, spark, .55), (np.exp(-((r - .735) / .085) ** 2) * smooth(.22, .86, y) * smooth(-.2, .25, np.abs(x) + .15 + .1 * n2(a)) * .78)[..., None])  # light gathered in the lower rim
        C = to(C, to(deep, np.array([150, 120, 235.]), .42), (smooth(.55, .62, r) * smooth(.84, .77, r) * smooth(2.62, 2.44, np.abs(a + 2.2) + 2.0) * .55)[..., None])  # the sky, small, up on one side
        p = np.hypot(x, y * .86)
        if kind == 'slit': p = np.maximum(np.abs(x) / (.115 * np.clip(1 - (y / .66) ** 2, .02, 1)) * .30, np.abs(y) / .66 * .30)
        pup = smooth(.315, .275, p); C = to(C, rim * .55, pup[..., None]); C = to(C, to(deep, mid, .55), (pup * smooth(.02, .24, y) * .40)[..., None])
        def draw(fn, col, k=1., blur=.0):
            g = Image.new('L', (w // 2 * S, h * S)); fn(ImageDraw.Draw(g), lambda u, v: (((-u if side else u) * rx + cx) * S, (v * ry + cy) * S)); m = np.asarray(g).astype(np.float32) / 255; return to(C, hexc(col) if np.isscalar(col) else col, (gaussian_filter(m, .7 + blur) * k)[..., None])
        def line(d, P, pts, wd): q = np.array([P(*p) for p in pts], float); D.path(d, q, 1, 1, np.array(wd) * rx * S, 255)
        if kind == 'storm':
            for pts, wd in (([(.10, .28), (.26, .44), (.20, .50), (.40, .74)], [.030, .045, .034, .006]), ([(.26, .44), (.44, .46), (.56, .58)], [.028, .024, .004]), ([(-.16, .30), (-.22, .46), (-.34, .52), (-.36, .70)], [.022, .030, .024, .004])): C = draw(lambda d, P: line(d, P, pts, wd), spark, .85)
        if kind == 'flame':
            for i, (u, H, wd) in enumerate(((0, .92, .20), (-.27, .66, .16), (.27, .66, .16), (-.50, .42, .12), (.50, .42, .12))): t = np.linspace(0, 1, 14); C = draw(lambda d, P: line(d, P, np.stack([u + .05 * np.sin(t * 5 + i), .80 - abs(u) * .35 - t * H], 1), wd * (1 - t) ** .8 * (1 + .3 * np.sin(t * 6 + i))), to(low, spark, .35 if i else .75), .62)
            C = draw(lambda d, P: line(d, P, [(0, -.24), (0, -.02), (0, .24)], [.004, .11, .004]), spark, .95)
        if kind == 'ripple':
            for q, k in ((.44, .55), (.58, .48), (.73, .40)): C = to(C, spark, (np.exp(-((np.hypot(x, y - .06) - q) / .016) ** 2) * k * smooth(-.75, .5, y))[..., None])
        if kind == 'petal':
            m = .40 + .17 * np.abs(np.cos(a * 2.5 + np.pi / 4)) ** .7; C = to(C, to(low, spark, .5), (np.exp(-((r - m) / .026) ** 2) * .60 * smooth(-.8, .3, y))[..., None])
        if kind == 'star':
            for q in range(8): t = q * TAU / 8 + TAU / 16 * 0; R = .74 if q % 2 == 0 else .52; C = draw(lambda d, P: line(d, P, [(np.cos(t) * .20, np.sin(t) * .20), (np.cos(t) * .34, np.sin(t) * .34), (np.cos(t) * R, np.sin(t) * R)], [.05, .045, .002]), to(low, spark, .55), .62)
        if kind == 'ring': C = to(C, to(low, spark, .5), (np.exp(-((r - .60) / .020) ** 2) * .62)[..., None])
        C = to(C, rim, (smooth(.80 - .10 * smooth(.1, -1, y), .955, r + .012 * n2(a)) * .97)[..., None]); C = to(C, to(rim, deep, .5), (smooth(-.30, -.40, y - .16 * x * x) * .66)[..., None])  # the dark line round it, heavier above; and the shade of the lid, cut clean
        C = C.reshape(h, S, w // 2, S, 3).mean((1, 3)); al = np.clip((1 - r) * rx * S * .5 + .5, 0, 1).reshape(h, S, w // 2, S).mean((1, 3)); out[:, x0:x0 + w // 2, :3] = C; out[:, x0:x0 + w // 2, 3] = al * 255
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')


def lashes(im, hue, grow=1.):
    """One dark stroke with a few hairs breaking from it, in the darkest colour the person has; paler where it thins out."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32); h, w = a.shape[:2]; al = a[..., 3] / 255
    if (al > .5).sum() < 40: return im  # some heads carry an empty one
    l = a[..., :3] @ L3; top = max(np.percentile(l[al > .5], 95), 1); b = gaussian_filter(np.where(al > .5, l / top, 1.), 1.5); sy, sx = max(1, int(h * .030 * grow)) | 1, max(1, int(w * .0055 * grow)) | 1; g = np.clip((gaussian_filter(maximum_filter(al, (sy, sx)), 1.1) - .5) * 2.6 + .5, 0, 1); b = np.clip(gaussian_filter(np.where(al > .5, b, 1), 1.2), 0, 1)
    hue = np.array(hue, float); dark = hue * .16 + np.array([5, 3, 8.]); C = dark + (hue * .80 - dark) * smooth(.45, 1.0, b)[..., None]; return Image.fromarray(np.concatenate([np.clip(C, 0, 255), g[..., None] * 255], -1).astype(np.uint8), 'RGBA')


def brows(im, hue, thick=24):
    """A brow in one pull of the brush: blunt toward the nose, running out toward the temple; a shade darker along its lower edge."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32); h, w = a.shape[:2]; al = a[..., 3] / 255; S = 3; g = Image.new('L', (w * S, h * S)); d = ImageDraw.Draw(g); y = np.arange(h)[:, None]; low = np.zeros((h, w), np.float32); run = np.zeros((h, w), np.float32)
    for side in (0, 1):
        x0 = side * w // 2; m = al[:, x0:x0 + w // 2]; s = m.sum(0); xs = np.nonzero(s > .8)[0]; cy = gaussian_filter1d(((m * y).sum(0) / np.maximum(s, 1e-3))[xs], 6, mode='nearest'); t = np.linspace(0, 1, len(xs)); t = t if side else 1 - t; wd = thick * h / 256 * np.clip((.86 + .14 * smooth(0, .12, t)) * (.72 + .45 * np.sin(np.clip(t * 1.25, 0, 1) * np.pi) ** .8) * (1 - t ** 2.2), .02, 2); D.path(d, np.stack([(xs + x0 + .5), cy], 1), S, S, wd * S, 255)
        o = np.argsort(t); T, X, C, Wd = t[o], (xs + x0 + .5)[o], cy[o], wd[o]; L = np.ptp(X); f = np.sign(X[-1] - X[0])
        for off, ln, k0 in ((-.10, .085, .13), (.20, .045, .11)):  # where the brush was set down its hairs stood apart: two fine cuts from the front
            k = np.linspace(0, 1, 14); q = np.interp(.10, T, Wd); b = np.clip(-.02 + k * (ln + .02), 0, 1); D.path(d, np.stack([X[0] + f * L * (-.02 + k * (ln + .02)), np.interp(b, T, C) + off * q * (1 - .35 * k)], 1), S, S, np.maximum(k0 * q * (1 - k) ** .8, .2) * S, 0)
        cx = np.interp(np.arange(x0, x0 + w // 2) + .5, X if f > 0 else X[::-1], C if f > 0 else C[::-1]); low[:, x0:x0 + w // 2] = (y - cx[None]) / (thick * h / 256); run[:, x0:x0 + w // 2] = np.interp(np.arange(x0, x0 + w // 2) + .5, X if f > 0 else X[::-1], T if f > 0 else T[::-1])[None]
    m = np.asarray(g.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255; hue = np.array(hue, float); C = hue * (1.06 + .16 * run - .30 * smooth(.02, .30, low + .06 * np.sin(run * 40)))[..., None]; return Image.fromarray(np.concatenate([np.clip(C, 0, 255), np.clip(m, 0, 1)[..., None] * 255], -1).astype(np.uint8), 'RGBA')


def teeth(im):
    """Teeth as they are drawn: clean, in the shadow of the lip toward the gums, a fine line where they meet, and only a hint of one beside the other."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32); h, w = a.shape[:2]; V, U = (np.mgrid[0:h, 0:w] + .5) / np.array([h, w])[:, None, None]; k = np.ones((h, w), np.float32)
    for bite, gum in ((.1175, .015), (.3785, .480)):
        f = (V - bite) / (gum - bite); on = (U < .40) & (f > -.10) & (f < 1.3); gap = np.min([np.abs(U - x) for x in (.0140, .0775, .1330, .1850, .2350, .2850)], 0); s = 1 - .40 * smooth(.50, .92, f) - .34 * np.exp(-(f / .050) ** 2) - .10 * smooth(.0036, .0010, gap) * smooth(.46, .08, f) * (f > 0); k = np.where(on, s, k)
    tint = np.array([1.0, .90, .88]); C = a[..., :3] * (k[..., None] ** np.array([.80, 1.05, 1.0])) * np.where(((U < .40) & (V < .495))[..., None], tint + (1 - tint) * k[..., None], 1.); return Image.fromarray(np.concatenate([np.clip(C, 0, 255), a[..., 3:]], -1).astype(np.uint8), 'RGBA')


# ------------------------------------------------------------------------------------------------------------------------ hair
def hair(im, seed=1, tip=None, n=11):
    """Hair as it is drawn: locks of two or three clean tones, threads of light and dark in them, an edge drawn between lock and lock. The colours are the ones it came with."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32); h, w = a.shape[:2]; m = a[..., 3] > 128; rgb = a[..., :3][m]; l = rgb @ L3; r = np.random.default_rng(seed); pc = lambda k: rgb[np.abs(l - np.percentile(l, k)) <= max(2., (np.percentile(l, min(k + 5, 100)) - np.percentile(l, max(k - 5, 0))))].mean(0); dk, md, lt = pc(12), pc(48), pc(92); N = max(4, int(n * w / 512)); V = np.linspace(0, 1, h)[:, None]; U = np.linspace(0, 1, w)[None] + .010 * D.noise(w, h, 2, 4, r, 2)
    C = md + (dk - md) * (.62 * (1 - smooth(.02, .24, V)))[..., None] + ((lt * .5 + md * .5) - md) * (smooth(.55, 1., V) * .55)[..., None]
    if tip is not None: C = to(C, hexc(tip), (smooth(.58, 1.02, V) ** 1.3 * .82)[..., None])
    cut = np.sort((np.arange(N) + r.uniform(-.34, .34, N)) / N); val = r.permutation(np.resize([-1., .2, .9, -.3], N)); i = np.searchsorted(cut, U % 1) % N; C = C * (1 + .115 * val[i] * (.35 + .65 * smooth(.06, .4, V)))[..., None]; C = C * (1 + .075 * D.noise(w, h, 74 * w / 512, 2.2, r, 2))[..., None]
    ink = np.zeros((h, w), np.float32)
    def stroke(u, v0, v1, wd, col=None, k=1., line=0.):
        nonlocal C
        v = np.arange(max(0, int(v0 * h)), min(h, int(v1 * h))); t = (v / h - v0) / (v1 - v0); x = (u + .010 * np.sin(t * 3 + u * 40) * (1 if line else 1.6)) * w; ww = wd * np.sin(np.pi * np.clip(t, .015, .985)) ** .62; X = np.arange(int(np.floor(x.min() - 5)), int(np.ceil(x.max() + 6))); q = np.clip(ww[:, None] / 2 + .5 - np.abs(X[None] + .5 - x[:, None]), 0, 1); Xi = X % w
        if col is not None: C[np.ix_(v, Xi)] = to(C[np.ix_(v, Xi)], col, (q * k)[..., None])
        if line: ink[np.ix_(v, Xi)] = np.maximum(ink[np.ix_(v, Xi)], q * line)
    for _ in range(int(26 * w / 512)): stroke(r.uniform(0, 1), r.uniform(.10, .5), r.uniform(.55, 1.0), r.uniform(1.6, 3.6), lt, r.uniform(.16, .42))
    for _ in range(int(22 * w / 512)): stroke(r.uniform(0, 1), r.uniform(.02, .4), r.uniform(.5, 1.0), r.uniform(1.6, 3.4), dk * .8, r.uniform(.25, .6))
    for c in cut: stroke(c, r.uniform(-.04, .30), r.uniform(.72, 1.06), r.uniform(2.6, 3.8), None, 0, 1.)
    for _ in range(int(7 * w / 512)): stroke(r.uniform(0, 1), r.uniform(.25, .55), r.uniform(.7, 1.02), r.uniform(1.8, 2.6), None, 0, .95)
    ink *= smooth(.02, .10, V)  # a line begins a little below the parting: lines that ran into it from both sides would draw crosses there
    o = Image.fromarray(np.concatenate([np.clip(C, 0, 255), a[..., 3:]], -1).astype(np.uint8), 'RGBA'); o.ink = ink; return o


def gleam(w, h, seed=1, at=.30):
    """Where hair shines: a belt of spikes, each thread a little longer or shorter. How far it opens is up to the light (toon.ts)."""
    r = np.random.default_rng(seed); u = np.arange(w); f = lambda n: D.noise(w, 2, n * w / 512, 1, r, 1)[0]; big, small = np.clip(f(13), -1, 1), np.clip(f(70), -1, 1); c = at + .018 * big + .008 * small; H = .030 + .050 * np.clip(.5 + .5 * big, 0, 1) + .055 * np.clip(small, 0, 1) ** 1.5; V = np.linspace(0, 1, h)[:, None]; g = np.where(V < c[None], (V - c[None]) / (H[None] * .62) + 1, 1 - (V - c[None]) / H[None]); g = np.clip(g, 0, 1); o = (g * 255).astype(np.uint8); return Image.fromarray(np.stack([o, o, o], -1), 'RGB')


def ink_of(im, k=1., s=2.2):
    """Lines already painted into a picture, read back out of it: what is thin and darker than both its sides."""
    a = np.asarray(im.convert('RGB')).astype(np.float32) @ L3; d = gaussian_filter(a, s * 1.6) - gaussian_filter(a, .6); q = np.clip((d / max(6., np.percentile(a, 60) * .16) - .35) * 1.3 * k, 0, 1); return q.astype(np.float32)


# ------------------------------------------------------------------------------------------------------------------------ outlines
def widths(c):
    """How heavy the outline is, corner by corner: full round a coat, finer round fingers and small things, and a lock of hair runs out into nothing."""
    fing = [i for i, b in enumerate(c.bones) if any(k in b[0] for k in ('Thumb', 'Index', 'Middle', 'Ring', 'Little'))]
    for p in c.parts:
        if p.region == REGION['hair'] and p.outline.max() > 0 and len(p.pos) > 40:
            key = np.unique(np.round(p.pos / 1e-4).astype(int), axis=0, return_inverse=True)[1].ravel(); T = key[p.tris]; n = key.max() + 1; k, lab = connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (n, n)), False); lab = lab[key]; o = p.outline.copy()
            for i in range(k):
                s = np.nonzero(lab == i)[0]
                if len(s) < 12: continue
                q = np.round(p.uv[s, 1] * 60).astype(int); R = np.zeros(len(s))
                for v in np.unique(q): j = q == v; R[j] = np.linalg.norm(p.pos[s[j]] - p.pos[s[j]].mean(0), axis=1).mean() if j.sum() > 2 else 0
                o[s] *= np.clip(.16 + R / .0085, .16, 1.12)
            p.outline = o.astype(np.float32)
        elif p.region == REGION['skin'] and fing: p.outline = (p.outline * (1 - .42 * np.clip((p.weights * np.isin(p.joints, fing)).sum(1), 0, 1))).astype(np.float32)
        elif p.name.startswith('bell') or p.region == REGION['metal']: p.outline = (p.outline * .8).astype(np.float32)


def shades(c):
    """What always lies in shade: the neck beneath the jaw, and hair that lies under other hair."""
    hd, nk = c.bp('head'), c.bp('neck'); k = c.bp('head')[1] - c.bp('neck')[1]
    for p in c.parts:
        if p.region == REGION['skin'] and p.group == 'body': t = np.clip((p.pos[:, 1] - (nk[1] - .10 * k)) / (hd[1] - nk[1] + .10 * k), 0, 1) * (np.linalg.norm(p.pos[:, [0, 2]] - nk[[0, 2]], axis=1) < 1.1 * k); p.ao = (p.ao * (1 - .62 * smooth(.05, .62, t))).astype(np.float32)
    H = [p for p in c.parts if p.region == REGION['hair'] and p.group == 'body' and len(p.pos) > 40]
    if not H: return
    P = np.concatenate([p.pos for p in H]); o = np.array([hd[0], P[:, 1].max() - .11, hd[2]]); dirs = P - o; R = np.linalg.norm(dirs, axis=1); th, ph = np.arctan2(dirs[:, 0], dirs[:, 2]), np.arcsin(np.clip(dirs[:, 1] / np.maximum(R, 1e-6), -1, 1)); a, b = np.clip(((th + np.pi) / TAU * 40).astype(int), 0, 39), np.clip(((ph + np.pi / 2) / np.pi * 24).astype(int), 0, 23); M = np.zeros((40, 24)); np.maximum.at(M, (a, b), R); M = np.maximum(M, np.maximum(np.roll(M, 1, 0), np.roll(M, -1, 0)) * .97); q = R / np.maximum(M[a, b], 1e-6); s = 0
    for p in H: n = len(p.pos); p.ao = (p.ao * (.52 + .48 * smooth(.80, .97, q[s:s + n]))).astype(np.float32); s += n


def whites(im):
    """The white of an eye is white, and what the lashes throw on it is cool. On a peach one every look turns sallow as soon as the light is blue."""
    a = np.asarray(im.convert('RGB')).astype(float); l = a @ L3; lo, hi = np.percentile(l, 4), np.percentile(l, 96); t = np.clip((l - lo) / max(hi - lo, 1), 0, 1); o = np.stack([np.interp(t, [0, .45, .85, 1], k) for k in ([176, 206, 243, 254], [168, 201, 241, 252], [199, 223, 248, 253])], -1); r = Image.fromarray(o.astype(np.uint8)).convert('RGBA'); r.putalpha(im.convert('RGBA').split()[3]); return r


# ------------------------------------------------------------------------------------------------------------------------ everybody
def finish(c, name, tip=None, brow=None, ring=.30):
    done = {}
    def each(sub, fn):
        for p in c.parts:
            if sub in p.name:
                if id(p.image) not in done: done[id(p.image)] = fn(p.image)
                p.image = done[id(p.image)]
    H = [p for p in c.parts if p.region == REGION['hair'] and p.group == 'body' and min(p.image.size) > 100]
    if H:
        big = max(H, key=lambda p: len(p.pos)); a = np.asarray(big.image.convert('RGB')).reshape(-1, 3).astype(float); l = a @ L3; mid = a[np.abs(l - np.percentile(l, 50)) < 12].mean(0); s = mid / max(mid.max(), 1); hue = np.clip(s ** 1.6 * 92, 0, 255); white = l.mean() > 130
        for i, p in enumerate(H):
            if id(p.image) not in done: g = gleam(*p.image.size, seed=5 + i, at=ring); q = hair(p.image, seed=11 + i, tip=tip if p.image is big.image else None, n=11 if len(p.pos) > 300 or p.image.size[0] > 512 else 38); done[id(p.image)] = q; q.gleam = g  # a single broad lock shows only a sliver of the picture: more hairs for it
            p.image = done[id(p.image)]; p.mask = p.image.gleam if p.mask is not None and min(p.mask.size) > 16 else p.mask
    else: hue, white = np.array([60, 40, 40.]), False
    each('EyeHighlight', lambda im: Image.merge('RGBA', [Image.new('L', im.size, 255)] * 3 + [im.convert('RGBA').split()[3]]))
    each('FaceMouth', teeth)
    if name in EYES: each('EyeIris', lambda im: iris(im, EYES[name], sum(map(ord, name)))); each('EyeWhite', whites); lash = np.array([74, 52, 66.]) if white else hue; each('Eyeline', lambda im: lashes(im, lash)); each('Eyelash', lambda im: lashes(im, lash, .6)); th = brow or (15 if name in ('kaito', 'itsuki', 'itsuki_dark', 'father') else 12 if name in ('kaito_young', 'haru') else 10); each('FaceBrow', lambda im: brows(im, np.array([104, 96, 118.]) if white else np.clip(hue * .62, 0, 255), th))
    for p in c.parts:
        if ('Tops' in p.name or 'Shoes' in p.name or 'Accessory' in p.name) and not hasattr(p.image, 'ink'): p.image.ink = ink_of(p.image)
    widths(c); shades(c)
