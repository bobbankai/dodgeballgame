"""Tailoring: garments cut from the cross-sections of the body they are worn on.

Every garment is a sheet (grid of points) with its own painted cloth, skin weights borrowed from the
nearest body surface, and optional chains of cloth bones. Angles: 0 = front (+Z), +90 deg = character's left (+X).
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from vrmlib import Part, REGION, smooth_normals
TAU = 2 * np.pi
TORSO = ('hips', 'spine', 'chest', 'upperChest', 'neck', 'leftShoulder', 'rightShoulder', 'leftUpperLeg', 'rightUpperLeg')
rng = np.random.default_rng(5)


def noise1(x, seed=0, oct=3):
    r = np.random.default_rng(seed); o = np.zeros_like(x, dtype=float); a = 1
    for k in range(oct):
        g = r.uniform(-1, 1, 64); u = x * (2 ** k); i = np.floor(u).astype(int); f = u - i; f = f * f * (3 - 2 * f); o += a * (g[i % 64] * (1 - f) + g[(i + 1) % 64] * f); a *= .5
    return o


class Body:
    def __init__(s, c, extra=()):
        ps = [p for p in c.parts if p.region == REGION['skin'] and p.group == 'body'] + [p for p in c.parts if any(e in p.name for e in extra)]
        # corner points plus points spread over every triangle, so thin rings always find the surface
        BC = [(1, 0, 0), (.5, .5, 0), (0, .5, .5), (.5, 0, .5), (.34, .33, .33), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7)]
        s.c = c; s.pos = np.concatenate([sum(p.pos[p.tris[:, k]] * b[k] for k in range(3)) for p in ps for b in BC]); near = [int(np.argmax(b)) for b in BC]
        s.j = np.concatenate([p.joints[p.tris[:, k]] for p in ps for k in near]); s.w = np.concatenate([p.weights[p.tris[:, k]] for p in ps for k in near])
        nm = np.array(['upperChest' if 'Bust' in b[0] else b[0] for b in c.bones]); s.dom = nm[s.j[np.arange(len(s.j)), s.w.argmax(1)]]
        sk = np.array([n.startswith(('s_', 'h_')) for n in nm]); s.ok = ~sk[s.j[np.arange(len(s.j)), s.w.argmax(1)]]

    def ring(s, y, th, bones=TORSO, cz=0., cx=0., dy=.014, wedge=.30, xmax=.17, axis='y'):
        m = np.isin(s.dom, bones) & (np.abs(s.pos[:, 1] - y) < dy) & (np.abs(s.pos[:, 0]) < xmax)
        if bones is not TORSO: m = np.isin(s.dom, bones) & (np.abs(s.pos[:, 1] - y) < dy)
        while m.sum() < 24 and dy < .2: dy *= 1.5; m = np.isin(s.dom, bones) & (np.abs(s.pos[:, 1] - y) < dy) & ((np.abs(s.pos[:, 0]) < xmax) if bones is TORSO else True)
        q = s.pos[m]; a = np.arctan2(q[:, 0] - cx, q[:, 2] - cz); r = np.hypot(q[:, 0] - cx, q[:, 2] - cz)
        d = np.abs((a[None] - th[:, None] + np.pi) % TAU - np.pi); v = np.where(d < wedge, r[None] * np.cos(d), 0); return v.max(1)

    def weights(s, p, bones=None, k=8, prefix=None):
        ok = s.ok if bones is None else np.isin(s.dom, bones); src = np.where(ok)[0]; P = s.pos[src]
        J = np.zeros((len(p), 4), int); W = np.zeros((len(p), 4), np.float32); nb = len(s.c.bones)
        for i in range(0, len(p), 256):
            d = ((p[i:i + 256, None] - P[None]) ** 2).sum(-1); idx = np.argpartition(d, k, 1)[:, :k]; dd = np.take_along_axis(d, idx, 1); w = 1 / (dd + 2e-4)
            acc = np.zeros((len(d), nb)); jj = s.j[src[idx]]; ww = s.w[src[idx]] * w[..., None]
            for q in range(len(d)): np.add.at(acc[q], jj[q].ravel(), ww[q].ravel())
            top = np.argsort(-acc, 1)[:, :4]; tw = np.take_along_axis(acc, top, 1); J[i:i + 256] = top; W[i:i + 256] = tw / tw.sum(1, keepdims=True)
        return J, W


def mixw(J1, W1, J2, W2, t):
    """Blend two weight sets (t = share of the second), keep the strongest four."""
    n = len(J1); J = np.zeros((n, 4), int); W = np.zeros((n, 4), np.float32)
    for i in range(n):
        d = {}
        for j, w in zip(J1[i], W1[i]): d[j] = d.get(j, 0) + w * (1 - t[i])
        for j, w in zip(J2[i], W2[i]): d[j] = d.get(j, 0) + w * t[i]
        it = sorted(d.items(), key=lambda x: -x[1])[:4]; s = sum(w for _, w in it) or 1
        for k, (j, w) in enumerate(it): J[i, k] = j; W[i, k] = w / s
    return J, W


def sheet(c, name, G, image, J, W, region='cloth', closed=False, outline=1., ao=1., uv=None, flip=False):
    """G: [rows, cols, 3]. Rows run down, columns run with the angle; the outside faces out."""
    R, C = G.shape[:2]; pos = G.reshape(-1, 3).astype(np.float32); i = np.arange(R * C).reshape(R, C)
    a, b, cc, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
    T = np.concatenate([np.stack([a, cc, b], 1), np.stack([b, cc, d], 1)])
    if flip: T = T[:, ::-1].copy()
    if uv is None: uv = np.stack(np.meshgrid(np.linspace(0, 1, C), np.linspace(0, 1, R)), -1).reshape(-1, 2)
    aoA = np.full(len(pos), ao, np.float32) if np.isscalar(ao) else np.asarray(ao, np.float32).ravel()
    ol = outline if np.isscalar(outline) else np.asarray(outline, np.float32).ravel()
    p = Part(name, pos, smooth_normals(pos, T), uv.astype(np.float64), J, W.astype(np.float32), T, image, REGION[region], outline=ol, ao=aoA); c.parts.append(p); return p


# ------------------------------------------------------------------ cloth
def hexc(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32)


def cloth(w, h, base, dark=None, light=None, streak=.10, hem=.25, seed=0, alpha=None):
    """Hand-painted cloth: long soft folds, a deeper hem, a little warmth in the light parts."""
    r = np.random.default_rng(seed); base = hexc(base); dark = base * .55 if dark is None else hexc(dark); light = np.clip(base * 1.25 + 10, 0, 255) if light is None else hexc(light)
    n = np.zeros((h, w), np.float32)
    for sx, sy, a in ((w // 6, h // 3, 1.), (w // 14, h // 5, .7), (w // 40, h // 9, .45), (w // 90, h // 40, .3)):
        g = r.uniform(-1, 1, (h // sy + 2, w // sx + 2)).astype(np.float32); g[:, -1] = g[:, 0]; n += a * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC))
    n = n / 1.6; v = np.linspace(0, 1, h)[:, None]; t = np.clip(n * streak * 3 - hem * v ** 1.6, -1, 1)[..., None]
    o = np.where(t > 0, base + (light - base) * t, base + (dark - base) * -t); o = np.concatenate([np.clip(o, 0, 255), np.full((h, w, 1), 255 if alpha is None else alpha, np.float32)], -1)
    return Image.fromarray(o.astype(np.uint8), 'RGBA')


def bolt(d, x, y, L, ang, w, col, r, depth=0):
    """A drawn lightning bolt."""
    pts = [(x, y)]; n = 7
    for i in range(n): a = ang + r.uniform(-.75, .75); x += np.cos(a) * L / n; y += np.sin(a) * L / n; pts.append((x, y))
    for i in range(n): d.line([pts[i], pts[i + 1]], fill=col, width=max(1, int(w * (1 - i / n * .8))))
    if depth < 2:
        for i in range(1, n, 2): bolt(d, *pts[i], L * .4, ang + r.choice([-1, 1]) * r.uniform(.5, 1.0), w * .5, col, r, depth + 1)


def tear(im, amount=.06, seed=0, edge=None):
    """Cut a ragged hem along the bottom."""
    a = np.asarray(im).copy(); h, w = a.shape[:2]; x = np.linspace(0, 12, w); n = (noise1(x, seed, 4) * .5 + .5); sp = np.clip(noise1(x * 3.3, seed + 1, 2), 0, 1) ** 2; cut = h * (1 - amount * n - amount * 1.6 * sp)
    y = np.arange(h)[:, None]; a[..., 3] = np.where(y > cut, 0, a[..., 3])
    if edge is not None: m = (y > cut - h * .012) & (y <= cut); a[m, :3] = hexc(edge)
    return Image.fromarray(a, 'RGBA')


def gradmap(im, stops, keep=0.):
    """Repaint by brightness: stops = [(level 0..1, hex), ...]."""
    a = np.asarray(im).astype(np.float32); l = (a[..., :3] @ np.array([.3, .59, .11], np.float32)) / 255; lo, hi = np.percentile(l[a[..., 3] > 30], [2, 98]); t = np.clip((l - lo) / max(hi - lo, 1e-3), 0, 1)
    xs = [s[0] for s in stops]; cs = np.stack([hexc(s[1]) for s in stops]); o = np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1); o = o * (1 - keep) + a[..., :3] * keep
    return Image.fromarray(np.concatenate([o, a[..., 3:]], -1).astype(np.uint8), 'RGBA')


# ------------------------------------------------------------------ garments
class Tailor:
    def __init__(s, c, extra=()):
        s.c = c; s.b = Body(c, extra); s.hip = c.bp('hips'); s.H = c.bp('head')[1]; s.k = s.H / 1.545  # scale to the reference figure
        s.sh = c.bp('leftUpperArm'); s.neck = c.bp('neck'); s.cz = float(s.b.pos[(np.abs(s.b.pos[:, 1] - s.neck[1] * .93) < .02) & (np.abs(s.b.pos[:, 0]) < .1)][:, 2].mean())
        s.knee = c.bp('leftLowerLeg'); s.ank = c.bp('leftFoot')

    def chains(s, prefix, parent, roots, dirs, n, seg, **sp):
        """Cloth bones: n joints per chain. Returns bone index table [chain][joint]."""
        out = []
        for q, (r, d) in enumerate(zip(roots, dirs)):
            row = []; names = []; pr = parent if isinstance(parent, str) else parent[q]
            for i in range(n):
                nm = f'{prefix}{q}_{i}'; row.append(s.c.add_bone(nm, pr, np.array(r) + np.array(d) * seg * i)); names.append(nm); pr = nm
            s.c.springs.append(dict(bones=names, stiffness=sp.get('stiff', .5), drag=sp.get('drag', .35), gravity=sp.get('grav', .6), radius=sp.get('rad', .03), kind=sp.get('kind', 'cloth'), tip=[round(float(x) * seg, 4) for x in d]))
            out.append(row)
        return np.array(out)

    def torso(s, y, th, off):
        return s.b.ring(y, th, cz=s.cz) + off

    def coat(s, name, image, hem, top=None, off=.022, flare=.16, open=(.30, .5), rows=34, cols=52, fold=.014, chains=9, joints=4, stiff=.35, drag=.4, grav=.8, region='cloth', wrap=False, hemvar=.0, seed=1, ao=1., waist=None, back=0., out=.0, hipout=.02, cut=None, rise=.032, belt=.13):
        """Open or wrapped body panel from the neck to `hem` (fraction of hip height). Below the hips it hangs on chains.
        cut: how the front is cut. 'v' crosses over the chest (robes), 'open' falls straight from the sides of the neck,
        'shut' closes down to the belt; with a cut the neckline climbs `rise` toward the nape and sits close to the neck."""
        k = s.k; ytop = (s.neck[1] + .012 * k) if top is None else top; yh = s.hip[1] - .02 * k; yb = hem * s.hip[1]; ym = s.sh[1] - .05 * k; lv = np.concatenate([np.linspace(ytop, ym, 9)[:-1], np.linspace(ym, yh, 9)[:-1], np.linspace(yh, yb, rows - 16)] if ytop > ym else [np.linspace(ytop, yh, 17)[:-1], np.linspace(yh, yb, rows - 16)])
        R = len(lv); G = np.zeros((R, cols, 3)); TH = np.zeros((R, cols)); hipR = None
        full = np.linspace(-np.pi, np.pi, 73)
        prof = np.stack([s.torso(max(y, yh), full, off) for y in lv]);
        for _ in range(2): prof[1:-1] = (prof[:-2] + prof[1:-1] * 2 + prof[2:]) / 4
        prof = np.stack([np.convolve(np.concatenate([p[-4:-1], p, p[1:4]]), [.1, .2, .4, .2, .1], 'same')[3:-3] for p in prof]); raw = np.stack([s.torso(max(y, yh), full, off * .75) for y in lv]); prof = np.maximum(prof, raw)
        if cut:  # the same body measured on a fine grid, so the neckline may rise and fall
            yg = np.arange(yh - .02 * k, ytop + .075 * k, .010 * k); pg = np.stack([s.torso(max(y, yh), full, off) for y in yg]); rg = pg - off * .25
            for _ in range(4): pg[1:-1] = (pg[:-2] + pg[1:-1] * 2 + pg[2:]) / 4
            pg = np.stack([np.convolve(np.concatenate([p[-4:-1], p, p[1:4]]), [.1, .2, .4, .2, .1], 'same')[3:-3] for p in pg]); pg = np.maximum(pg, rg)
            def rad(y, a):
                a = (np.asarray(a, float) + np.pi) % TAU - np.pi; fy = np.clip((np.asarray(y, float) - yg[0]) / (yg[1] - yg[0]), 0, len(yg) - 1.001); fa = (a + np.pi) / TAU * 72; i0 = fy.astype(int); j0 = np.clip(fa.astype(int), 0, 71); u, v = fy - i0, fa - j0
                return (pg[i0, j0] * (1 - v) + pg[i0, j0 + 1] * v) * (1 - u) + (pg[i0 + 1, j0] * (1 - v) + pg[i0 + 1, j0 + 1] * v) * u
            def at_x(y, x):  # the angle at which the cloth stands x to the side of the middle
                a = np.arcsin(np.clip(x / .1, -.9, .9))
                for _ in range(12): a = a * .5 + .5 * np.arcsin(np.clip(x / float(rad(y, a)), -.97, .97))
                return float(a)
            yw = s.hip[1] + belt * k; x0 = float(rad(ytop + rise * .3 * k, 1.2)) * np.sin(1.2)
        wide = (-.62, TAU + .52)
        for i, y in enumerate(lv):
            t = np.clip((yh - y) / max(yh - yb, 1e-3), 0, 1); up = np.clip((ytop - y) / (ytop - yh), 0, 1); o = open[0] + (open[1] - open[0]) * (t if cut == 'shut' else max(up * .35, t)) if not wrap else 0
            a0, a1 = (o, TAU - o) if not wrap else (-.55 - .15 * (1 - up), TAU + .18 + .1 * (1 - up)); yy = np.full(cols, y)
            if cut in ('v', 'open'):
                q = np.clip((ytop - y) / (ytop - (yw if cut == 'v' else ytop - .16 * k)), 0, 1); e = 1 - (1 - q) ** 1.5
                if cut == 'v': a0, a1 = (-.58, TAU + .48) if q >= 1 else (at_x(y, x0 + (float(rad(yw, -.58)) * np.sin(-.58) - x0) * e), TAU + at_x(y, -x0 + (float(rad(yw, .48)) * np.sin(.48) + x0) * e))
                elif q < 1: xe = float(rad(ytop - .16 * k, o)) * np.sin(o); a0 = at_x(y, x0 + (xe - x0) * e); a1 = TAU - a0
            th = np.linspace(a0, a1, cols); TH[i] = th
            if cut: yy = y + rise * k * (.5 - .5 * np.cos(th)) ** .8 * np.clip(1 - i / 8, 0, 1) ** 1.5; r = rad(np.maximum(yy, yh), th)
            else: r = np.interp((th + np.pi) % TAU - np.pi, full, prof[i])
            if waist and y < s.sh[1] - .1 * k: wv = np.exp(-((y - (s.hip[1] + .07 * k)) / (.07 * k)) ** 2); r = r * (1 - wv) + (r - off + waist) * wv
            if wrap: r = r + (.013 if cut else .010) * k * np.clip(((th - np.pi) / np.pi), -1, 1) * (1 + t)
            r = r + hipout * k * np.clip((s.hip[1] + .06 * k - y) / (.12 * k), 0, 1) + flare * k * t ** 1.15 * (1 + back * np.cos(th - np.pi).clip(0)) + out * up
            f = fold * k * (t ** .8 + .12 * up) * (np.sin(th * 9 + seed + 1.2 * np.sin(t * 2.2)) + .55 * np.sin(th * 17 + seed * 2.3 + t)); r = r + f
            yy = yy + hemvar * k * t ** 3 * noise1(th * 1.3, seed)
            G[i] = np.stack([r * np.sin(th), np.full(cols, 0) + yy, s.cz + r * np.cos(th)], 1)
        P = G.reshape(-1, 3); q = P.copy(); q[:, 1] = np.maximum(q[:, 1], yh - .03); J, W = s.b.weights(q, bones=[b for b in TORSO if 'UpperLeg' not in b])
        if yb < yh - .12:
            ca = np.linspace(open[1] if not wrap else 0, TAU - (open[1] if not wrap else 0), chains, endpoint=not wrap); seg = (yh - yb) / joints; rr = [np.interp((a + np.pi) % TAU - np.pi, full, prof[16]) for a in ca]
            sl = flare * k / (yh - yb); d = np.array([[np.sin(a) * sl, -1, np.cos(a) * sl] for a in ca]); L = np.linalg.norm(d, axis=1, keepdims=True); d /= L
            B = s.chains(name + '_c', 'hips', [((r + hipout * k) * np.sin(a), yh, s.cz + (r + hipout * k) * np.cos(a)) for a, r in zip(ca, rr)], d, joints, seg * float(L.mean()), stiff=stiff, drag=drag, grav=grav, rad=.035 * k)
            tt = np.clip((yh - P[:, 1]) / (yh - yb), 0, 1).reshape(-1); th = TH.ravel(); n = len(P); J2 = np.zeros((n, 4), int); W2 = np.zeros((n, 4), np.float32)
            if wrap: u = (th % TAU) / TAU * chains; i0 = np.floor(u).astype(int) % chains; i1 = (i0 + 1) % chains
            else: u = np.clip((th - ca[0]) / (ca[-1] - ca[0]), 0, 1) * (chains - 1); i0 = np.minimum(np.floor(u).astype(int), chains - 2); i1 = i0 + 1
            f = u - np.floor(u); f = np.where(u >= chains - 1, 1., f) if not wrap else f; g = np.clip(tt * joints - .5, 0, joints - 1.001); g0 = g.astype(int); gf = g - g0
            for q2, (ch, fw) in enumerate(((i0, 1 - f), (i1, f))): J2[:, q2 * 2] = B[ch, g0]; W2[:, q2 * 2] = fw * (1 - gf); J2[:, q2 * 2 + 1] = B[ch, np.minimum(g0 + 1, joints - 1)]; W2[:, q2 * 2 + 1] = fw * gf
            J, W = mixw(J, W, J2, W2, np.clip(tt * joints * 1.1, 0, 1))
        occ = np.ones((R, cols)) * ao; uu = np.clip((TH - wide[0]) / (wide[1] - wide[0]), 0, 1).ravel() if cut == 'v' else np.tile(np.linspace(0, 1, cols), R)
        p = sheet(s.c, name, G, image, J, W, region, outline=1.15, ao=occ, uv=np.stack([uu, np.repeat((lv[0] - lv) / (lv[0] - lv[-1]), cols)], 1)); s.last = dict(part=p, G=G, J=J.reshape(R, cols, 4), W=W.reshape(R, cols, 4), N=p.nrm.reshape(R, cols, 3), TH=TH, lv=lv); return p

    def hide(s, low=None, gap=.034):
        """Drop what the coat always covers: a body that is not there cannot poke through its clothes."""
        G, TH, k = s.last['G'], s.last['TH'], s.k; ys = G[..., 1].mean(1); R = len(ys); nm = np.array(['upperChest' if 'Bust' in b[0] else b[0] for b in s.c.bones]); low = s.hip[1] - .01 * k if low is None else low
        for p in s.c.parts:
            if not (p.name == 'suit' or (p.region == REGION['skin'] and p.group == 'body')): continue
            d = np.isin(nm[p.joints[np.arange(len(p.pos)), p.weights.argmax(1)]], ('hips', 'spine', 'chest', 'upperChest'))[p.tris].all(1); P = p.pos[p.tris]; ok = np.zeros(len(P), int)
            for v in range(3):
                x, y, z = P[:, v, 0], P[:, v, 1], P[:, v, 2] - s.cz; th = np.arctan2(x, z) % TAU; i = np.clip(np.round(np.interp(-y, -ys, np.arange(R))), 0, R - 1).astype(int); m = gap * k / np.maximum(np.hypot(x, z), .03); a, b = TH[i, 0] + m, TH[i, -1] - m; top = np.array([np.interp(t, TH[0], G[0, :, 1]) for t in th]) - .045 * k
                ok += ((((th > a) & (th < b)) | ((th + TAU > a) & (th + TAU < b)) | ((th - TAU > a) & (th - TAU < b))) & (y < top) & (y > low))
            m = d & (ok == 3)
            if m.any() and not m.all(): p.keep(~m)
        return s

    def under(s, pick='Skirt', gap=.014, thigh=.42):
        """A dress worn under the coat hangs from the coat's own cloth bones, a little inside it, and its front rides on the
        thighs. Left on springs of its own, the two skirts swing through each other."""
        G, J, W = s.last['G'], s.last['J'], s.last['W']; c = s.c; R, C = G.shape[:2]; dead = [i for i, b in enumerate(c.bones) if pick in b[0]]; rad = np.hypot(G[..., 0], G[..., 2] - s.cz); th = np.arctan2(G[..., 0], G[..., 2] - s.cz) % TAU; ys = G[..., 1].mean(1)
        for p in c.parts:
            m = (np.isin(p.joints, dead) & (p.weights > .01)).any(1)
            if not m.any(): continue
            v = np.where(m)[0]; P = p.pos[v].astype(float); x, z = P[:, 0], P[:, 2] - s.cz; r = np.hypot(x, z); t = np.arctan2(x, z) % TAU; ri = np.clip(np.round(np.interp(-P[:, 1], -ys, np.arange(R))), 0, R - 1).astype(int); o, e = th[ri, 0], th[ri, -1]; hole = (t < o) | (t > e); ci = np.round(np.clip((t - o) / np.maximum(e - o, 1e-3), 0, 1) * (C - 1)).astype(int)
            J1, W1, lim = J[ri, ci].copy(), W[ri, ci].copy(), rad[ri, ci].copy(); a = np.where(t > np.pi, t - TAU, t); u = np.clip((a + TAU - e) / np.maximum(o + TAU - e, 1e-3), 0, 1); Jg, Wg = mixw(J[ri, C - 1], W[ri, C - 1], J[ri, 0], W[ri, 0], u); J1[hole], W1[hole] = Jg[hole], Wg[hole]; lim[hole] = (rad[ri, C - 1] * (1 - u) + rad[ri, 0] * u)[hole]
            q = np.minimum(r, np.maximum(lim - gap, .02)) / np.maximum(r, 1e-4); P[:, 0] = x * q; P[:, 2] = z * q + s.cz; p.pos[v] = P; f = np.clip((s.hip[1] - .03 - P[:, 1]) / .16, 0, 1) * np.clip(1.15 - np.abs(a) / 1.1, 0, 1) * thigh; k = np.clip(P[:, 0] / .10 + .5, 0, 1); n = len(v)
            Jt = np.tile([c.bi('leftUpperLeg'), c.bi('rightUpperLeg'), 0, 0], (n, 1)); Wt = np.stack([k, 1 - k, k * 0, k * 0], 1); p.joints[v], p.weights[v] = mixw(J1, W1, Jt, Wt, f)
        c.springs = [q for q in c.springs if pick not in q['bones'][0]]; return s

    def lapel(s, name, image, width=.045, lift=.006, upto=None):
        """The collar band that runs up one front edge, round the neck and down the other. It follows a smoothed line, so it
        turns the corner at the neck the way folded cloth does, and both its edges tuck into the coat."""
        if s.last.get('N') is not None: return s.eri(name, image, width, lift, upto)
        G, J, W = s.last['G'], s.last['J'], s.last['W']; R, C = G.shape[:2]; n = R if upto is None else upto; k = s.k
        eL = [(i, 0) for i in range(n - 1, -1, -1)]; top = [(0, j) for j in range(1, C - 1, 2)]; eR = [(i, C - 1) for i in range(n)]; path = eL + top + eR; P = np.array([G[a] for a in path])
        inn = np.array([G[min(i + (0 if j in (0, C - 1) else 2), R - 1), (min(3, C - 1) if j == 0 else C - 4 if j == C - 1 else j)] for i, j in path]); d = inn - P; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-5)
        nn = np.stack([P[:, 0], P[:, 1] * 0, P[:, 2] - s.cz], 1); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-5); up = np.array([0 if a[1] in (0, C - 1) else 1. for a in path])[:, None]
        rows = [P + nn * lift * k + np.array([0, .018 * k, 0]) * up * 1.2, P + nn * lift * 1.8 * k + d * width * k * .5, P + nn * lift * k + d * width * k]; Q = np.stack(rows, 0)
        JJ = np.array([J[a] for a in path]); WW = np.array([W[a] for a in path])
        return sheet(s.c, name, Q, image, np.tile(JJ, (3, 1, 1)).reshape(-1, 4), np.tile(WW, (3, 1, 1)).reshape(-1, 4), outline=.9, uv=np.stack([np.tile(np.linspace(0, 1, len(path)), 3), np.repeat([0, .5, 1], len(path))], 1))

    def eri(s, name, image, width=.045, lift=.006, upto=None, inner=.34, shift=0., nape=.6, thick=1.):
        G, J, W, N = (s.last[q] for q in 'GJWN'); R, C = G.shape[:2]; n = R if upto is None else upto; k = s.k; TH = s.last['TH']; n1 = next((i + 1 for i in range(n) if TH[i, -1] - TH[i, 0] > TAU + .5), n)  # under the other panel nobody sees it, and it could poke through
        ids = [(i, 0) for i in range(n1 - 1, -1, -1)] + [(0, j) for j in range(1, C - 1)] + [(i, C - 1) for i in range(n)]; P = np.array([G[a] for a in ids]); Q = np.array([N[a] for a in ids]); JJ = np.array([J[a] for a in ids]); WW = np.array([W[a] for a in ids])
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; m = max(30, int(L[-1] / (.013 * k))); f = np.interp(np.linspace(0, L[-1], m), L, np.arange(len(L))); a = np.minimum(f.astype(int), len(L) - 2); f = f - a; p = P[a] * (1 - f[:, None]) + P[a + 1] * f[:, None]; q = Q[a] * (1 - f[:, None]) + Q[a + 1] * f[:, None]
        for it in range(14):
            if it < 7: p[1:-1] = p[1:-1] * .5 + (p[:-2] + p[2:]) * .25
            q[1:-1] = q[1:-1] * .5 + (q[:-2] + q[2:]) * .25
        nz = lambda v: v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9); t = nz(np.gradient(p, axis=0)); b = nz(np.cross(t, q))
        for _ in range(4): b[1:-1] = b[1:-1] * .5 + (b[:-2] + b[2:]) * .25
        b = nz(b); h = nz(np.cross(b, t)); back = np.clip((s.cz + .01 * k - p[:, 2]) / (.05 * k), 0, 1)[:, None]; w = width * k; l = lift * k * (1 + back * nape)
        if not shift:  # the raw edge of the coat is drawn in under the band, or slivers of it show where the band rounds a corner
            at = np.interp(L, np.linspace(0, L[-1], m), np.arange(m)); i0 = np.minimum(at.astype(int), m - 2); g = (at - i0)[:, None]; s.last['part'].pos[[i * C + j for i, j in ids]] = ((p[i0] + b[i0] * w * .22 - h[i0] * .001) * (1 - g) + (p[i0 + 1] + b[i0 + 1] * w * .22 - h[i0 + 1] * .001) * g).astype(np.float32)
        prof = [(-inner, -.4), (-inner + .03, .75 * thick), (-inner + .16, 1.15 * thick), (.5 - inner, 1.2 * thick), (1 - inner - .12, 1.05 * thick), (1 - inner - .02, .7 * thick), (1 - inner, -.5)]; Gn = np.stack([p + b * (o * w + shift * k) + h * (z * l) for o, z in prof]); K = len(prof)
        j, ww = mixw(JJ[a], WW[a], JJ[a + 1], WW[a + 1], f); return sheet(s.c, name, Gn, image, np.tile(j, (K, 1)), np.tile(ww, (K, 1)), outline=.9, uv=np.stack([np.tile(np.linspace(0, 1, m), K), np.repeat([.0, .06, .2, .5, .82, .95, 1.], m)], 1))

    def stand(s, name, image, h=.036, off=.004, lean=.006, thick=.005):
        """A soldier's collar: a stiff band standing on the neckline, its two rounded ends nearly meeting at the throat."""
        G, J, W = s.last['G'], s.last['J'], s.last['W']; k = s.k; p = G[0].copy(); C = len(p); u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; d = np.minimum(u, u[-1] - u)
        for _ in range(5): p[1:-1] = p[1:-1] * .5 + (p[:-2] + p[2:]) * .25
        o = np.stack([p[:, 0], p[:, 1] * 0, p[:, 2] - s.cz], 1); o /= np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-6); y = np.array([0, 1., 0]); e = np.clip(d / (.014 * k), 0, 1); hh = (h * k * (1 - .42 * (1 - np.sqrt(1 - (1 - e) ** 2))))[:, None]; T = thick * k; L = lean * k
        Gn = np.stack([p + o * (off * k + T) - y * .010 * k, p + o * (off * k + T) + y * hh * .1, p + o * (off * k + T + L * .5) + y * hh * .55, p + o * (off * k + T + L) + y * hh * .93, p + o * (off * k + T * .5 + L) + y * hh, p + o * (off * k + L) + y * hh * .93, p + o * (off * k + L * .4) + y * hh * .4, p + o * (off * k) - y * .004 * k]); K = len(Gn)
        return sheet(s.c, name, Gn, image, np.tile(J[0], (K, 1)), np.tile(W[0], (K, 1)), outline=.8, uv=np.stack([np.tile(u / u[-1], K), np.repeat([1, .9, .5, .12, .02, .02, .5, .9], C)], 1))

    def boards(s, name, image, x0=.068, x1=.150, width=.052, lift=.007, thick=.006):
        """Shoulder boards laid on the cloth itself: every point finds the coat below it."""
        k = s.k; T = np.concatenate([p.pos[p.tris] for p in s.c.parts if p.name.startswith(('coat', 'sleeve'))]).astype(float); A, B, C = T[:, 0], T[:, 1], T[:, 2]; D = (B[:, 2] - C[:, 2]) * (A[:, 0] - C[:, 0]) + (C[:, 0] - B[:, 0]) * (A[:, 2] - C[:, 2]); D = np.where(np.abs(D) < 1e-12, 1e-12, D)
        def top(x, z):
            a = ((B[:, 2] - C[:, 2]) * (x - C[:, 0]) + (C[:, 0] - B[:, 0]) * (z - C[:, 2])) / D; b = ((C[:, 2] - A[:, 2]) * (x - C[:, 0]) + (A[:, 0] - C[:, 0]) * (z - C[:, 2])) / D; m = (a > -1e-6) & (b > -1e-6) & (a + b < 1 + 1e-6); y = a * A[:, 1] + b * B[:, 1] + (1 - a - b) * C[:, 1]; y = y[m & (y > s.sh[1] - .04 * k)]; return y.max() if len(y) else np.nan
        n = 9; zz = s.sh[2]
        for side, sg in (('left', 1), ('right', -1)):
            us = np.linspace(0, 1, n); H = np.array([max((v for v in (top(sg * (x0 + (x1 - x0) * u) * k, zz + v * width * k) for v in (-.5, -.25, 0, .25, .5)) if v == v), default=np.nan) for u in us]); ok = ~np.isnan(H); H = np.interp(us, us[ok], H[ok])
            for _ in range(2): H[1:-1] = np.maximum(H[1:-1], (H[:-2] + H[2:]) / 2)
            row = []
            for v, up in ((-.5, -1.4), (-.5, .6), (-.42, 1), (0, 1.25), (.42, 1), (.5, .6), (.5, -1.4)): row.append(np.stack([sg * (x0 + (x1 - x0) * us) * k, H + (lift + thick * up) * k, zz + v * width * k * np.where(us < .12, .55 + us / .12 * .45, 1)], 1))
            G = np.stack(row, 1); end = G[-1:].copy(); end[..., 1] = np.minimum(end[..., 1], H[-1] + (lift - thick * 1.4) * k); beg = G[:1].copy(); beg[..., 1] = np.minimum(beg[..., 1], H[0] + (lift - thick * 1.4) * k); G = np.concatenate([beg, G, end]); r, c2 = G.shape[:2]; J, W = s.b.weights(G.reshape(-1, 3) - np.array([0, .02 * k, 0]), bones=(side + 'Shoulder', 'upperChest')); vv = np.r_[0, us, 1]
            sheet(s.c, f'{name}_{side}', G, image, J, W, 'cloth', outline=.8, flip=sg < 0, uv=np.stack([np.tile([0, .02, .08, .5, .92, .98, 1], r), np.repeat(vv, c2)], 1))

    def sleeves(s, name, image, x0=.0, x1=.78, drop=(.07, .17), off=.016, width=(.0, .03), rows=20, cols=30, fold=.006, chain=True, joints=3, puff=0., stiff=.3, ao=1., root=.16, bend=0.):
        """Wide sleeves: tight over the arm, falling below it. x0/x1 are fractions from shoulder to wrist. The first rings lie
        inside the coat and stay with the shoulder (`root`), so a lowered arm never opens a hole at the top. `bend`: over how much of
        the arm loose cloth goes round the elbow; an arm bends at a point, a sleeve in a curve."""
        c = s.c; k = s.k; n0 = 4 if root else 0; rows0 = rows; rows = rows + n0
        for side, sg in (('left', 1), ('right', -1)):
            A, H = c.bp(side + 'UpperArm'), c.bp(side + 'Hand'); E = c.bp(side + 'LowerArm'); ax = np.concatenate([np.linspace(x0 - root, x0, n0 + 1)[:-1], np.linspace(x0, x1, rows0)]) if n0 else np.linspace(x0, x1, rows); bones = (side + 'UpperArm', side + 'LowerArm', side + 'Shoulder', side + 'Hand'); m = np.isin(s.b.dom, bones); Q = s.b.pos[m]; G = np.zeros((rows, cols, 3)); ph = np.linspace(0, TAU, cols)
            for i, t in enumerate(ax):
                o = A + (H - A) * t; near = Q[np.abs(Q[:, 0] - o[0]) < .016 * k]; rad = np.percentile(np.hypot(near[:, 1] - o[1], near[:, 2] - o[2]), 85) if len(near) > 5 else .035 * k; u = max((t - x0) / (x1 - x0), 0); g = max((x0 - t) / max(root, 1e-6), 0)
                w = rad + off * k + (width[0] + (width[1] - width[0]) * u) * k + puff * np.sin(u * np.pi) * k; dr = (drop[0] + (drop[1] - drop[0]) * u ** 1.2) * k; w = w * (1 - .26 * g); o = o - np.array([0, .016 * k * g, 0]) if g else o
                cy, sz = np.cos(ph), np.sin(ph); y = np.where(cy > 0, cy * w, -np.abs(cy) ** .8 * max(dr, w)); z = np.sign(sz) * np.abs(sz) ** .85 * w * np.where(cy < 0, 1 - .45 * np.abs(cy) * min(1, dr / w / 3), 1); f = fold * k * (.3 + u) * np.sin(ph * 7 + u * 5 + (sg > 0)) + fold * k * .8 * np.sin(u * 19 + ph * 2)
                if bend: q = np.exp(-((t - (E[0] - A[0]) / (H[0] - A[0])) / .17) ** 2) * np.clip(sz * 1.6, 0, 1); z = z - np.maximum(z - (rad + .004 * k), 0) * q * .92; f = f * (1 - .8 * q)  # little cloth in the crook of the elbow, or it crosses itself when the arm bends; the slack is behind
                G[i] = np.stack([np.full(cols, o[0]) + sg * .006 * k * np.sin(ph * 3) * u, o[1] + y + f * np.sign(y), o[2] + z + f * np.sign(z) * .5], 1)
            P = G.reshape(-1, 3); q = P.copy(); q[:, 1] = np.maximum(q[:, 1], A[1] - .05 * k); J, W = s.b.weights(q, bones=bones[:3])
            if bend:
                e = (E[0] - A[0]) / (H[0] - A[0]); v = np.clip((np.repeat(ax, cols) - e) / bend * .5 + .5, 0, 1); v = v * v * (3 - 2 * v); ids = [c.bi(b) for b in bones[:3]]; ws = np.where(J == ids[2], W, 0).sum(1); J = np.zeros((len(P), 4), int); J[:, 0], J[:, 1], J[:, 2] = ids; W = np.stack([(1 - ws) * (1 - v), (1 - ws) * v, ws, ws * 0], 1).astype(np.float32)
            if chain and drop[1] > .1:
                xc = A[0] + (H[0] - A[0]) * (x0 + (x1 - x0) * .72); L = drop[1] * k; B = s.chains(f'{name}_{side[0]}', side + 'LowerArm', [(xc, A[1] - .045 * k, A[2])], [(0, -1, 0)], joints, L / joints, stiff=stiff, drag=.4, grav=1.2, rad=.02 * k)
                t = np.clip((A[1] - .05 * k - P[:, 1]) / (L - .03 * k), 0, 1); uu = np.repeat(np.clip((ax - x0) / (x1 - x0), 0, 1), cols); g = np.clip(t * joints - .3, 0, joints - 1.001); g0 = g.astype(int); gf = g - g0; J2 = np.zeros((len(P), 4), int); W2 = np.zeros((len(P), 4), np.float32); J2[:, 0] = B[0][g0]; W2[:, 0] = 1 - gf; J2[:, 1] = B[0][np.minimum(g0 + 1, joints - 1)]; W2[:, 1] = gf
                J, W = mixw(J, W, J2, W2, np.clip(t * 1.6, 0, 1) * np.clip(uu * 1.8, 0, 1))
            sheet(c, f'{name}_{side}', G, image, J, W, outline=1.1, flip=sg > 0, ao=ao, uv=np.stack([np.tile(np.linspace(0, 1, cols), rows), np.repeat(np.clip((ax - x0) / (x1 - x0), 0, 1), cols)], 1))

    def neckband(s, name, image, y0=.018, y1=.046, off=.005):
        """The rib of a high-necked shirt: a clean edge where cloth ends and skin begins."""
        k = s.k; th = np.linspace(-np.pi, np.pi, 33); nz = s.neck[2] + .006 * k; G = []
        for y, o in ((y0, .4), (y0 + .004, 1.3), ((y0 + y1) / 2, 1.5), (y1 - .004, 1.35), (y1, .9), (y1 + .001, .1), (y1 - .006, -.6)):
            tilt = -.012 * k * np.cos(th); r = np.stack([s.b.ring(s.neck[1] + y * k + d, th, bones=('neck', 'head', 'upperChest') if y < .03 else ('neck', 'head'), cz=nz, wedge=.4) for d in (-.012 * k, 0, .012 * k)]); r = np.array([np.interp(q, (-.012 * k, 0, .012 * k), r[:, i]) for i, q in enumerate(tilt)]); r = np.convolve(np.concatenate([r[-4:-1], r, r[1:4]]), np.ones(5) / 5, 'same')[3:-3]; r = np.clip(r, .03 * k, .072 * k) + off * o * k; G.append(np.stack([r * np.sin(th), s.neck[1] + y * k + tilt, nz + r * np.cos(th)], 1))
        G = np.stack(G); J, W = s.b.weights(G.reshape(-1, 3), bones=('neck', 'upperChest')); return sheet(s.c, name, G, image, J, W, outline=.7, uv=np.stack([np.tile(np.linspace(0, 1, 33) * 3 % 1.0001, len(G)), np.repeat(np.linspace(0, .3, len(G)), 33)], 1))

    def ring_band(s, name, image, y0, y1, off=.03, cols=48, rows=5, region='cloth', bulge=.004, flare=0., ao=1.):
        th = np.linspace(-np.pi, np.pi, cols); G = []
        for i, y in enumerate(np.linspace(y1, y0, rows)): r = s.torso(y, th, off * s.k); r = np.convolve(np.concatenate([r[-4:-1], r, r[1:4]]), np.ones(5) / 5, 'same')[3:-3] + bulge * s.k * np.sin(i / (rows - 1) * np.pi) + flare * i / (rows - 1); G.append(np.stack([r * np.sin(th), np.full(cols, y), s.cz + r * np.cos(th)], 1))
        G = np.stack(G); J, W = s.b.weights(G.reshape(-1, 3), bones=('hips', 'spine', 'chest', 'upperChest')); return sheet(s.c, name, G, image, J, W, region, ao=ao)

    def hakama(s, name, image, hem=.34, puff=.055, cuff=.012, off=.016, top=None, wide=0., ao=1., rows=22, cols=30, fold=.008):
        """Loose trousers gathered at the shin (hem as a fraction of hip height); wide > 0 leaves them open."""
        k = s.k; c = s.c; yt = top or s.hip[1] + .06 * k; yc = c.bp('leftUpperLeg')[1] - .09 * k
        th = np.linspace(-np.pi, np.pi, 45); G = []
        for i, y in enumerate(np.linspace(yt, yc - .02 * k, 8)): r = s.torso(y, th, off * k + .012 * k * i / 7); r = np.convolve(np.concatenate([r[-4:-1], r, r[1:4]]), np.ones(5) / 5, 'same')[3:-3]; G.append(np.stack([r * np.sin(th), np.full(45, y), s.cz + r * np.cos(th)], 1))
        G = np.stack(G); J, W = s.b.weights(G.reshape(-1, 3)); sheet(c, name + '_top', G, image, J, W, ao=ao)
        for side, sg in (('left', 1), ('right', -1)):
            U, K, F = c.bp(side + 'UpperLeg'), c.bp(side + 'LowerLeg'), c.bp(side + 'Foot'); y1 = hem * s.hip[1]; ys = np.linspace(yc + .06 * k, y1, rows); ph = np.linspace(-np.pi, np.pi, cols); G = np.zeros((rows, cols, 3)); bones = (side + 'UpperLeg', side + 'LowerLeg', side + 'Foot', 'hips')
            for i, y in enumerate(ys):
                o = U + (K - U) * np.clip((U[1] - y) / (U[1] - K[1]), 0, 1) if y > K[1] else K + (F - K) * (K[1] - y) / (K[1] - F[1]); u = i / (rows - 1); r = s.b.ring(y, ph, bones=bones[:3], cz=o[2], cx=o[0], wedge=.5) ; r = np.convolve(np.concatenate([r[-6:-1], r, r[1:6]]), np.ones(7) / 7, 'same')[5:-5]
                pf = puff * k * np.sin(min(u * 1.12, 1) * np.pi * .86) ** .8 if not wide else wide * k * u; tail = np.clip((u - .86) / .14, 0, 1) if not wide else 0; inner = np.clip(-np.sin(ph) * sg, 0, 1); r = (r + off * k + pf * (1 - .62 * inner * (1 - u * .4))) * (1 - tail) + (r + cuff * k) * tail
                f = fold * k * np.sin(ph * 8 + sg + u * 2) * np.sin(u * np.pi) ** .5 + fold * .9 * k * np.sin(u * 26 + ph * 2) * np.clip((u - .55) * 3, 0, 1) * (1 - tail); r = r + f; G[i] = np.stack([o[0] + r * np.sin(ph), np.full(cols, y) - (.02 * k * np.sin(u * np.pi) if not wide else 0), o[2] + r * np.cos(ph)], 1)
            J, W = s.b.weights(G.reshape(-1, 3), bones=bones); sheet(c, f'{name}_{side}', G, image, J, W, ao=ao)

    def limb_wrap(s, name, image, bone, y0=None, y1=None, off=.006, arm=False, region='cloth', rows=8, cols=20):
        c = s.c; k = s.k
        for side in ('left', 'right'):
            ph = np.linspace(-np.pi, np.pi, cols)
            if arm:
                A, H = c.bp(side + 'LowerArm'), c.bp(side + 'Hand'); G = np.zeros((rows, cols, 3)); m = np.isin(s.b.dom, (side + 'LowerArm', side + 'Hand')); Q = s.b.pos[m]
                for i, t in enumerate(np.linspace(y0, y1, rows)): o = A + (H - A) * t; q = Q[np.abs(Q[:, 0] - o[0]) < .014 * k]; r = np.percentile(np.hypot(q[:, 1] - o[1], q[:, 2] - o[2]), 90) + off * k; G[i] = np.stack([np.full(cols, o[0]), o[1] + r * np.sin(ph), o[2] + r * np.cos(ph)], 1)
                # a bandage bends as a whole: every turn of it goes with the arm or the hand by the same share, or the edge would fray into teeth when the wrist bends
                ts = list(np.linspace(y0, y1, rows))
                if y1 > .9:  # its last turns go over the wrist, where the skin of the hand begins, and fold in there
                    for t, f in ((1.03, 1.0), (1.075, .97), (1.085, .86), (1.05, .74)):
                        o = A + (H - A) * t; q = Q[np.abs(Q[:, 0] - o[0]) < .010 * k] - o; a = np.arctan2(q[:, 1], q[:, 2]); d = np.hypot(q[:, 1], q[:, 2]); r = np.array([np.percentile(d[np.abs(np.angle(np.exp(1j * (a - p)))) < .6], 92) if (np.abs(np.angle(np.exp(1j * (a - p)))) < .6).any() else d.max() for p in ph]); r[-1] = r[0]; r = (r * .5 + np.roll(r[:-1], 1)[np.r_[0:cols - 1, 0]] * .25 + np.roll(r[:-1], -1)[np.r_[0:cols - 1, 0]] * .25 + .0045 * k) * f
                        G = np.concatenate([G, np.stack([np.full(cols, o[0]), o[1] + r * np.sin(ph), o[2] + r * np.cos(ph)], 1)[None]]); ts.append(t)
                n = len(G); h = np.clip((np.array(ts) - .90) / .15, 0, 1); h = h * h * (3 - 2 * h); J = np.zeros((n * cols, 4), int); W = np.zeros((n * cols, 4), np.float32); J[:, 0] = c.bi(side + 'LowerArm'); J[:, 1] = c.bi(side + 'Hand'); W[:, 0] = np.repeat(1 - h, cols); W[:, 1] = np.repeat(h, cols); sheet(c, f'{name}_{side}', G, image, J, W, region, flip=side == 'right')
            else:
                K, F = c.bp(side + 'LowerLeg'), c.bp(side + 'Foot'); G = []
                for y in np.linspace(y1 * s.hip[1], y0 * s.hip[1], rows): t = (K[1] - y) / (K[1] - F[1]); o = K + (F - K) * t; r = s.b.ring(y, ph, bones=(side + 'LowerLeg', side + 'Foot'), cz=o[2], cx=o[0], wedge=.5) + off * k; G.append(np.stack([o[0] + r * np.sin(ph), np.full(cols, y), o[2] + r * np.cos(ph)], 1))
                G = np.stack(G); J, W = s.b.weights(G.reshape(-1, 3), bones=(side + 'LowerLeg', side + 'Foot')); sheet(c, f'{name}_{side}', G, image, J, W, region)

    def scarf(s, name, image, tail_image, r=.074, thick=.036, tails=2, length=.72, width=.10, joints=7, out=.05, seed=0, turns=1):
        k = s.k; c = s.c; n = 40; m = 12; th = np.linspace(0, TAU, n); ph = np.linspace(0, TAU, m); y0 = s.neck[1] + .004 * k; C = np.array([0, y0, s.neck[2] + .004 * k])
        for q in range(turns + 1):
            G = np.zeros((m, n, 3)); rr = (r + .008 * q) * k; tk = thick * k * (1 - .12 * q)
            for j, a in enumerate(th):
                w = 1 + .22 * np.sin(a * 3 + q * 2 + seed) + .12 * np.sin(a * 7 + q); lean = -.016 * np.cos(a) + .012 * np.sin(a + q * 2.4) - (q - .5) * .040; ctr = C + np.array([np.sin(a) * rr, lean * k + .006 * k * np.sin(a * 2 + 1), np.cos(a) * rr * 1.02 + (.012 * k if np.cos(a) > 0 else 0)]); G[:, j] = ctr + np.stack([np.sin(a) * np.cos(ph) * tk * .8 * w, np.sin(ph) * tk * 1.05 * w, np.cos(a) * np.cos(ph) * tk * .8 * w], 1)
            J, W = s.b.weights(G.reshape(-1, 3), bones=('neck', 'upperChest')); sheet(c, f'{name}_loop{q}', G, image, J, W, flip=True, uv=np.stack([np.tile(np.linspace(0, 1, n), m), np.repeat(np.linspace(0, 1, m), n)], 1))
        for q in range(tails):
            a = np.pi * (.80 if q == 0 else 1.16); L = length * k * (1 - .22 * q); root = C + np.array([np.sin(a) * (r + .03) * k, -.01 * k, np.cos(a) * (r + .035) * k]); d = np.array([.10 * np.sin(a), -1, -.34]); d /= np.linalg.norm(d); B = s.chains(f'{name}_t{q}', 'upperChest', [root], [d], joints, L / joints, stiff=.12, drag=.28, grav=.45, rad=.03 * k, kind='scarf')
            R = 22; co = 7; G = np.zeros((R, co, 3)); J = np.zeros((R * co, 4), int); W = np.zeros((R * co, 4), np.float32); sd = np.array([1, 0, 0.])
            for i in range(R):
                u = i / (R - 1); wd = width * k * (.45 + .55 * min(1, u * 3)) * (1 + .12 * np.sin(u * 9 + q)); ctr = root + d * L * u
                for j in range(co): v = j / (co - 1) - .5; G[i, j] = ctr + sd * v * wd + np.array([0, 0, 1]) * (.012 * k * np.sin(v * 9 + q) * (1 - u * .6) + .008 * k * np.sin(u * 14)); g = np.clip(u * joints - .5, 0, joints - 1.001); g0 = int(g); J[i * co + j, :2] = B[0][g0], B[0][min(g0 + 1, joints - 1)]; W[i * co + j, :2] = 1 - (g - g0), g - g0
            J[:, 2] = c.bi('upperChest'); u = np.repeat(np.linspace(0, 1, R), co); f = np.clip(1 - u * 8, 0, 1); W[:, :2] *= (1 - f)[:, None]; W[:, 2] = f; sheet(c, f'{name}_tail{q}', G, tail_image, J, W, flip=True)

    def strips(s, name, image, parent, root, dirs, length, width, joints=4, rows=14, taper=.0, stiff=.3, grav=.8, side=(1, 0, 0), curl=.0, cup=.006):
        """Hanging ribbons, sash ends, talismans."""
        k = s.k; c = s.c
        for q, d in enumerate(dirs):
            d = np.array(d, float); d /= np.linalg.norm(d); r = np.array(root[q] if np.ndim(root[0]) else root, float); L = length * k; B = s.chains(f'{name}{q}_', parent, [r], [d], joints, L / joints, stiff=stiff, drag=.35, grav=grav, rad=.02 * k); co = 5; G = np.zeros((rows, co, 3)); J = np.zeros((rows * co, 4), int); W = np.zeros((rows * co, 4), np.float32); sd = np.array(side, float); nn = np.cross(sd, d)
            for i in range(rows):
                u = i / (rows - 1); w = width * k * (1 + taper * u)
                for j in range(co): v = j / (co - 1) - .5; G[i, j] = r + d * L * u + sd * v * w + nn * (cup * k * np.cos(v * 6) + curl * k * np.sin(u * 3)); g = np.clip(u * joints - .4, 0, joints - 1.001); g0 = int(g); J[i * co + j, :2] = B[0][g0], B[0][min(g0 + 1, joints - 1)]; W[i * co + j, :2] = 1 - (g - g0), g - g0
            sheet(c, f'{name}_{q}', G, image, J, W)

    def solid(s, name, V, T, image, bone, region='metal', uv=None, outline=1.):
        """A hard piece fixed to one bone."""
        V = np.asarray(V, np.float32); T = np.asarray(T, int); f = V[T].reshape(-1, 3); t = np.arange(len(f)).reshape(-1, 3); sm = smooth_normals(V, T)[T].reshape(-1, 3); fn = np.cross(f[1::3] - f[::3], f[2::3] - f[::3]); fn = np.repeat(fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9), 3, 0); n = np.where((sm * fn).sum(1, keepdims=True) > .72, sm, fn).astype(np.float32)
        J = np.zeros((len(f), 4), int); J[:, 0] = s.c.bi(bone); W = np.zeros((len(f), 4), np.float32); W[:, 0] = 1; p = Part(name, f, n, (wrap_uv(f) if uv is None else np.asarray(uv)[T].reshape(-1, 2)), J, W, t, image, REGION[region], outline=outline); s.c.parts.append(p); return p

    def cut_body(s, fn):
        """Drop body triangles that clothes hide: fn(centre [n,3], dominant bone) -> keep mask."""
        nm = np.array([b[0] for b in s.c.bones])
        for p in s.c.parts:
            if p.region == REGION['skin'] and p.group == 'body': d = nm[p.joints[np.arange(len(p.pos)), p.weights.argmax(1)]]; p.keep(fn(p.pos[p.tris].mean(1), d[p.tris[:, 0]]))

    def undersuit(s, name, image, bones, off=.004, region='cloth', lim=None, ao=.9):
        """Turn covered skin into fitted cloth."""
        nm = np.array([b[0] for b in s.c.bones])
        for p in [q for q in s.c.parts if q.region == REGION['skin'] and q.group == 'body']:
            d = nm[p.joints[np.arange(len(p.pos)), p.weights.argmax(1)]]; ce = p.pos[p.tris].mean(1); m = np.isin(d[p.tris], bones).all(1)
            if lim is not None: m &= lim(ce)
            if not m.any(): continue
            T = p.tris[m]; us = np.unique(T); re = np.full(len(p.pos), -1); re[us] = np.arange(len(us)); sm = smooth_normals(p.pos, p.tris); v = p.pos[us] + sm[us] * off; uv = np.stack([np.arctan2(v[:, 0], v[:, 2] - s.cz) / TAU + .5, 1 - (v[:, 1] - .7 * s.k) / (1.0 * s.k)], 1); arm = np.abs(v[:, 0]) > .17 * s.k; uv[arm] = np.stack([(np.abs(v[arm, 0]) - .17 * s.k) / (.5 * s.k), np.arctan2(v[arm, 1] - s.sh[1], v[arm, 2]) / TAU + .5], 1)
            q = Part(name, v.astype(np.float32), p.nrm[us], np.clip(uv, 0, 1), p.joints[us], p.weights[us], re[T], image, REGION[region], outline=1., ao=ao); s.c.parts.append(q); p.keep(~m)


def wrap_uv(f):
    """Loose triangles wrapped as if round a post, so painted metal has somewhere to sit."""
    c = (f.min(0) + f.max(0)) / 2; e = np.maximum(f.max(0) - f.min(0), 1e-4); u = (np.arctan2(f[:, 0] - c[0], f[:, 2] - c[2]) / TAU + .5).reshape(-1, 3); lo = u.min(1, keepdims=True); u = np.where((u.max(1, keepdims=True) - lo > .5) & (u < .5), u + 1, u); u = np.abs((u.ravel() * 1. + 1) % 2 - 1); return np.stack([u, np.clip((f[:, 1] - f[:, 1].min()) / e[1], 0, 1)], 1)


def lathe(prof, n=16, axis='y'):
    """prof: [(radius, height)...] -> verts, tris, uv"""
    prof = np.array(prof, float); th = np.linspace(0, TAU, n + 1); V = np.stack([prof[:, None, 0] * np.sin(th), np.repeat(prof[:, None, 1], n + 1, 1), prof[:, None, 0] * np.cos(th)], -1); R, C = V.shape[:2]; i = np.arange(R * C).reshape(R, C); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
    uv = np.stack(np.meshgrid(np.linspace(0, 1, C), np.linspace(0, 1, R)), -1).reshape(-1, 2); return V.reshape(-1, 3), np.concatenate([np.stack([a, b, c], 1), np.stack([b, d, c], 1)]), uv


def place(V, pos, rot=None, scale=1.):
    V = np.asarray(V, float) * scale
    if rot is not None:
        for ax, a in rot: ca, sa = np.cos(a), np.sin(a); M = {'x': [[1, 0, 0], [0, ca, -sa], [0, sa, ca]], 'y': [[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]], 'z': [[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]]}[ax]; V = V @ np.array(M).T
    return V + np.array(pos)


def split_hair(c, pick, image):
    """Give chosen locks (connected pieces) their own colour. pick(centroid, bbox min, bbox max) -> bool"""
    for p in [q for q in c.parts if q.region == REGION['hair']]:
        n = len(p.pos); par = np.arange(n); key = np.round(p.pos * 1e4).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); m = inv.max() + 1; lab = np.arange(m); t = inv[p.tris]
        for _ in range(200):
            mn = lab[t].min(1); new = lab.copy(); np.minimum.at(new, t.ravel(), np.repeat(mn, 3)); new = new[new]
            if (new == lab).all(): break
            lab = new
        L = lab[inv]; sel = np.zeros(n, bool)
        for u in np.unique(L):
            q = p.pos[L == u]
            if pick(q.mean(0), q.min(0), q.max(0)): sel |= L == u
        m = sel[p.tris].all(1)
        if m.any():
            import copy
            q = copy.copy(p); q.morphs = {}; q.name = p.name.replace('HAIR', 'HAIRB'); q.image = image(p.image); q.keep(m); p.keep(~m); c.parts.append(q)


def reshape(c, stretch={}, bulk={}, scale=1.):
    """Change proportions. stretch: {bone: factor along the bone}; bulk: {bone: metres outward}."""
    names = [b[0] for b in c.bones]; old = np.array([b[2] for b in c.bones]); par = [b[1] for b in c.bones]; kids = {}
    for i, q in enumerate(par): kids.setdefault(q, []).append(i)
    new = old.copy()
    for i in range(len(old)):
        if par[i] >= 0: q = par[i]; f = stretch.get(names[q], 1.); new[i] = new[q] + (old[i] - old[q]) * f
    ax = np.zeros_like(old); fac = np.ones(len(old))
    for n, f in stretch.items(): i = names.index(n); ch = [k for k in kids.get(i, []) if not names[k].startswith(('s_', 'h_'))]; d = old[ch[0]] - old[i] if ch else np.array([0, 1., 0]); ax[i] = d / np.linalg.norm(d); fac[i] = f
    for p in c.parts:
        if bulk:
            sm = smooth_normals(p.pos, p.tris); am = sum((np.where(p.joints == names.index(b), p.weights, 0).sum(1) * v for b, v in bulk.items())); p.pos = (p.pos + sm * am[:, None]).astype(np.float32)
        o = np.zeros_like(p.pos, dtype=float)
        for k in range(4): j = p.joints[:, k]; d = p.pos - old[j]; o += p.weights[:, k:k + 1] * (new[j] + d + ax[j] * ((d * ax[j]).sum(1) * (fac[j] - 1))[:, None])
        p.pos = (o * scale).astype(np.float32)
        p.morphs = {k: v * scale for k, v in p.morphs.items()}
    dy = min(p.pos[:, 1].min() for p in c.parts)
    for p in c.parts: p.pos[:, 1] -= dy
    for i, b in enumerate(c.bones): b[2] = new[i] * scale - np.array([0, dy, 0])


def horn(L, r, bend=.5, n=9, m=9, twist=0.):
    V = []; th = np.linspace(0, TAU, m); p = np.zeros(3); a = 0
    for i in range(n):
        u = i / (n - 1); rr = r * (1 - u) ** .8 + 1e-4; V.append(p + np.stack([rr * np.cos(th), rr * np.sin(th) * np.sin(-a) , rr * np.sin(th) * np.cos(a)], 1)); a += bend / n; p = p + np.array([0, np.cos(a), np.sin(a)]) * L / n
    V = np.array(V); i = np.arange(n * m).reshape(n, m); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); return V.reshape(-1, 3), np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, d], 1)])


def visor(r=.118, w=.052, half=1.0, drop=.42, thick=.005, cols=17):
    """The peak of a cap: a crescent round the front of a band of radius r, sloping down."""
    a = np.linspace(-half, half, cols); ww = w * np.maximum(.04, np.cos(a / half * np.pi / 2)) ** .6; rows = [0., .5, 1.]; F = np.stack([np.stack([np.sin(a) * (r + ww * t), -ww * t * (drop + .25 * t), np.cos(a) * (r + ww * t)], 1) for t in rows]); B = F.copy(); B[..., 1] -= thick; R, C = 3, cols; i = np.arange(R * C).reshape(R, C); p, q, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); T = np.concatenate([np.stack([p, c, q], 1), np.stack([q, c, d], 1)]); N = R * C; T2 = T[:, ::-1] + N; ring = list(i[0]) + list(i[1:, -1]) + list(i[-1, -2::-1]) + list(i[-2:0:-1, 0]); E = []
    for k in range(len(ring)): x, y = ring[k], ring[(k + 1) % len(ring)]; E += [[x, y, x + N], [y, y + N, x + N]]
    return np.concatenate([F, B]).reshape(-1, 3), np.concatenate([T, T2, np.array(E)])
def plate(w, h, bend=.5, rows=5, cols=9, taper=0., bulge=.0, thick=.008):
    """A curved armour plate hanging down from its origin, facing +Z, as a closed shell."""
    u = np.linspace(-1, 1, cols); v = np.linspace(0, 1, rows); F = np.zeros((rows, cols, 3))
    for i, y in enumerate(v): ww = w * .5 * (1 + taper * y); a = u * bend; F[i] = np.stack([ww * np.sin(a) / np.sin(max(bend, 1e-3)), np.full(cols, -h * y), ww * (np.cos(a) - 1) / np.sin(max(bend, 1e-3)) + bulge * np.sin(y * np.pi)], 1)
    B = F.copy(); B[..., 2] -= thick; i = np.arange(rows * cols).reshape(rows, cols); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); T = np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, d], 1)]); N = rows * cols; T2 = T[:, ::-1] + N
    ring = list(i[0]) + list(i[1:, -1]) + list(i[-1, -2::-1]) + list(i[-2:0:-1, 0]); E = []
    for q in range(len(ring)): x, y = ring[q], ring[(q + 1) % len(ring)]; E += [[x, y, x + N], [y, y + N, x + N]]
    return np.concatenate([F, B]).reshape(-1, 3), np.concatenate([T, T2, np.array(E)])
