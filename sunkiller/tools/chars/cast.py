"""Everyone who is not Lior.   python cast.py <raw dir> <out dir> <who...>
Bases are VRoid sample models (free to modify and redistribute): heads and clothes are swapped between them, proportions
changed, every texture repainted, hoods, masks, belts and scarves modelled on top."""
import sys, glob; from charlib import *
RAW, OUT, WHO = sys.argv[1], sys.argv[2], sys.argv[3:]
isface = lambda p: p.name.startswith('Face'); ishair = lambda p: p.name.startswith('Hair') or 'HairBack' in p.name; isskin = lambda p: 'Body_00_SKIN' in p.name

def load(n):
    sk, P = load_vrm(glob.glob(f'{RAW}/{n}/*.vrm')[0]); hy = sk.p('head')[1]
    P = [p for p in P if 'EyeExtra' not in p.name and not (isskin(p) and p.V[:, 1].min() > hy - 0.03)]                          # the scalp is always under hair
    if n == 'hairsample_female': P = [p for p in P if not (ishair(p) and len(p.F) <= 60 and p.V[:, 1].max() > 1.655)]            # cat ears
    return sk, P
def scaled(sk, P, s=1.0, head=1.0, leg=1.0, arm=1.0, hands=1.0, torso=(1, 1, 1), skirt=None):
    kids = set(); 
    for i, n in enumerate(sk.names):
        if n == 'head' or (sk.parent[i] in kids): kids.add(i)
    S = {}
    for i, n in enumerate(sk.names):
        if i in kids: S[n] = s * head
        elif 'Leg' in n and not n.startswith('sec'): S[n] = (s, s * leg, s)
        elif n.startswith(('upperArm', 'lowerArm')): S[n] = (s * arm, s, s)
        elif n.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'little')): S[n] = s * hands
        elif 'Skirt' in n and skirt: S[n] = tuple(s * k for k in skirt)
        elif n in ('spine', 'chest', 'upperChest'): S[n] = tuple(s * k for k in torso)
        else: S[n] = s
    reproportion(sk, P, S)
def swap_head(sk, P, sk2, P2, k=1.0):
    """give this body somebody else's face and hair"""
    P = [p for p in P if not (isface(p) or ishair(p))]
    for i, n in enumerate(sk.names):
        if n.startswith('hair'): sk.names[i] = 'sec_old' + n
    sk.chains = [c for c in sk.chains if not c['root'].startswith('hair')]; d0, d1 = sk2.p('head'), sk.p('head'); m = np.zeros(len(sk2.names), int)
    for i, n in enumerate(sk2.names):
        if n in ('eyeL', 'eyeR'): sk.pos[sk.i(n)] = (sk2.pos[i] - d0) * k + d1
        if n.startswith('hair'): sk.names.append('hairB' + n[4:]); sk.parent.append(int(m[sk2.parent[i]])); sk.pos.append((sk2.pos[i] - d0) * k + d1); m[i] = len(sk.names) - 1
        else: m[i] = sk.names.index(n) if n in sk.names else sk.i('head')
    for c in sk2.chains:
        if c['root'].startswith('hair'): sk.chains.append(dict(c, root='hairB' + c['root'][4:]))
    for p in P2:
        if isface(p) or ishair(p): p.V = (p.V - d0) * k + d1; p.morphs = {a: b * k for a, b in p.morphs.items()}; p.J = m[p.J]; P.append(p)
    return P

SW = 256
def swatch(fn, n=SW): g = np.stack(np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n)), -1); return im(np.concatenate([np.clip(fn(g[..., 0], g[..., 1]), 0, 1), np.ones((n, n, 1))], -1))
P3 = lambda u, v, k, s=0.0: np.stack([u * k, v * k, u * 0 + s], -1)
def sw_leather(a='#1c1210', b='#5a3a28', e='#a4774a'):
    def f(u, v): c = mixc(hexc(a), hexc(b), np.clip(fbm(P3(u, v, 27), 5) * 1.3 - 0.15, 0, 1)); ed = np.minimum(v, 1 - v); c = mixc(c, hexc(e) * np.ones_like(c), sstep(0.10, 0.0, ed) * 0.55); st = (np.abs(ed - 0.16) < 0.022) & ((u * 40) % 1 < 0.6); return np.where(st[..., None], hexc(e) * 1.2, c)
    return swatch(f)
def sw_metal(a='#4a2f12', b='#e3b04e'): return swatch(lambda u, v: mixc(mixc(hexc(a), hexc(b), np.clip(0.25 + 0.75 * v + (fbm(P3(u, v, 24, 3), 4) - 0.5) * 0.5, 0, 1)), hexc('#2b2417') * np.ones((*u.shape, 3)), sstep(0.62, 0.72, fbm(P3(u, v, 24, 3), 4)) * 0.6))
def sw_cloth(a, b): return swatch(lambda u, v: mixc(hexc(a), hexc(b), np.clip(0.15 + fbm(P3(u, v, 8, 7), 4) * 0.9, 0, 1)) * (0.88 + 0.06 * np.sin(u * 200) + 0.06 * np.sin(v * 200))[..., None])
def sw_knit(a='#7a4a0c', b='#ffc33c'):
    def f(u, v): ru, rv = u * 14, v * 34; k = np.abs((ru % 1) - 0.5) * 2; st = np.abs(((rv + k * 0.9) % 1) - 0.5) * 2; sh = 0.55 + 0.45 * np.clip(1.15 - k ** 2, 0, 1) * (0.55 + 0.45 * st); return mixc(hexc(a), hexc(b), np.clip(sh * (0.75 + 0.5 * fbm(P3(u, v, 6, 1), 3)), 0, 1))
    return swatch(f)
def cells(p):
    """which patch a point belongs to (0..1 hash) and how near its seam"""
    q = np.floor(p); best = np.full(p.shape[:-1], 9.0); sec = best.copy(); ident = np.zeros_like(best)
    h = lambda a, k: (np.sin((a * [12.9898, 78.233, 37.719]).sum(-1) * (1 + k * 0.37) + k * 5.1) * 43758.5453) % 1.0
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = q + [dx, dy, dz]; j = c + np.stack([h(c, 1), h(c, 2), h(c, 3)], -1); d = np.linalg.norm(p - j, axis=-1); near = d < best; sec = np.where(near, best, np.minimum(sec, d)); ident = np.where(near, h(c, 4), ident); best = np.where(near, d, best)
    return ident, sec - best
def patchwork(T, pos, m, pal, k=9.0, seam='#cdb98c'):
    l = np.clip((T[..., :3] @ [0.3, 0.55, 0.15]), 0, 1); lo, hi = np.percentile(l[m], [3, 97]); l = np.clip((l - lo) / (hi - lo + 1e-3), 0, 1); ident, e = cells(pos * k + (fbm(pos * 7, 2) - 0.5)[..., None] * 0.7); cs = np.array([hexc(c) for c in pal]); c = cs[(ident * 0.999 * len(pal)).astype(int)]; w = fbm(pos * 60, 3); c = c * (0.42 + 0.72 * l + 0.25 * (w - 0.5))[..., None]; st = (sstep(0.10, 0.05, e) * (np.sin(pos[..., 0] * 600 + pos[..., 1] * 700) > -0.2))[..., None]; c = c * (1 - 0.45 * sstep(0.16, 0.0, e))[..., None]; c = mixc(c, hexc(seam) * np.ones_like(c), st[..., 0] * 0.65); T[..., :3] = np.where(m[..., None], c, T[..., :3]); return T

def iris(p, dark, mid, bright, rim='#120804', ring=0.0):
    ia = arr(p.img); al = ia[..., 3]; H, W = al.shape; out = np.zeros_like(ia); em = np.zeros((H, W, 3), np.float32); yy, xx = np.mgrid[0:H, 0:W]
    for lo, hi in ((0, W // 2), (W // 2, W)):
        mm = al[:, lo:hi] > 0.5
        if not mm.any(): continue
        ys, xs = np.where(mm); cx, cy, rx, ry = xs.mean() + lo, ys.mean(), (np.ptp(xs)) / 2, (np.ptp(ys)) / 2; u, v = (xx - cx) / rx, (yy - cy) / ry; r = np.hypot(u, v); a = np.arctan2(v, u); sel = (xx >= lo) & (xx < hi); fib = fbm(np.stack([np.cos(a) * 5, np.sin(a) * 5, r * 1.5], -1) * 1.6, 4)
        c = mixc(hexc(dark), hexc(mid), sstep(-0.65, 0.75, v + (fib - 0.5) * 0.7)); c = mixc(c, hexc(bright) * np.ones_like(c), sstep(0.35, 0.95, v) * sstep(1.0, 0.72, r) * 0.9); c = mixc(c, hexc(rim) * np.ones_like(c), np.maximum(sstep(0.80, 0.98, r), sstep(-0.30, -0.95, v) * 0.85)); c = mixc(c, hexc('#0c0605') * np.ones_like(c), sstep(0.34, 0.26, np.hypot(u, v * 0.86)))
        ry2 = 0.5 + 0.5 * np.cos(a * 12); g = np.clip(sstep(0.075, 0.02, np.abs(r - 0.46)) + sstep(0.50, 0.56, r) * sstep(0.62 + 0.26 * ry2, 0.56 + 0.22 * ry2, r) * 0.9, 0, 1); c = mixc(c, hexc('#ffb52e') * np.ones_like(c), g * ring); em[..., 0] = np.where(sel, g, em[..., 0]); em[..., 2] = np.where(sel, sstep(0.30, 0.22, r), em[..., 2]); out[..., :3] = np.where(sel[..., None], c, out[..., :3])
    out[..., 3] = al; p.img, p.emi = im(out), im(em)
def make_hood(surf, sk, y0, y1, yc, h, op, lift=0.02, peak=0.03, n=34, m=18, drape=0.0):
    """a hood drawn from one edge of its opening, round the back, to the other; and the rolled rim"""
    hd = sk.p('head'); V, UV, L, R = [], [], [], []; ys = np.linspace(y0, y1, m); rows = []
    for y in ys:
        a0 = max(op * math.sqrt(max(0, 1 - ((y - yc) / h) ** 2)), 0.02); a = np.linspace(a0, 2 * math.pi - a0, n); D = np.stack([np.sin(a), a * 0, np.cos(a)], 1); c = np.array([0, y, hd[2] + 0.005]); r = 0.4 - surf.hit(c + D * 0.4, -D); bad = np.isnan(r) | (r < 0.02); r = np.where(bad, 0.02, r); rows.append((a, c, D, r))
    M = np.array([q[3] for q in rows])
    for _ in range(4): Q = M.copy(); Q[1:-1] = 0.25 * M[:-2] + 0.5 * M[1:-1] + 0.25 * M[2:]; Q[:, 1:-1] = 0.25 * Q[:, :-2] + 0.5 * Q[:, 1:-1] + 0.25 * Q[:, 2:]; M = np.maximum(Q, M * 0.985)
    for k, (a, c, D, _) in enumerate(rows):
        t = k / (m - 1); fold = 0.006 * np.sin(a * 7 + t * 5) * (1 - t); r = M[k] + lift + fold + peak * np.exp(-((a - math.pi) / 0.7) ** 2) * sstep(0.35, 0.85, t) + drape * (1 - t) ** 3; top = 1 - sstep(0.86, 1.0, t) * 0.55; pts = c + D * (r * top)[:, None]; pts[:, 1] += 0.012 * sstep(0.8, 1, t); V += list(pts); UV += [[i / (n - 1), t] for i in range(n)]; L.append(pts[0]); R.append(pts[-1])
    b = len(V); V.append(np.array([0, y1 + lift * 0.9 + 0.012, hd[2] - 0.012])); UV.append([0.5, 1]); V = np.array(V); F = grid_faces(m, n); F = np.vstack([F, [[b, b - n + i, b - n + i + 1] for i in range(n - 1)] + [[b, b - 1, b - n]]]); F = outward(V, F, np.tile([0, hd[1] + 0.08, hd[2]], (len(F), 1))); keep = [k for k in range(m) if abs(ys[k] - yc) <= h * 1.02]; path = np.array([L[k] for k in keep] + [R[k] for k in reversed(keep)]); return V, F, np.array(UV), path
def weight_hood(sk, V): hd, nk = sk.p('head'), sk.p('neck'); w = sstep(nk[1] - 0.01, hd[1] + 0.05, V[:, 1]); n = len(V); return np.tile([sk.i('head'), sk.i('neck'), sk.i('upperChest'), 0], (n, 1)), np.stack([w, (1 - w) * 0.35, (1 - w) * 0.65, w * 0], 1)

def lengthen(sk, P, k, flare=0.0):
    y0 = sk.p('hips')[1] - 0.02
    for p in P:
        if isface(p) or ishair(p) or isskin(p) or 'Shoes' in p.name: continue
        d = np.clip(y0 - p.V[:, 1], 0, None); p.V[:, 1] -= d * (k - 1); p.V[:, 0] *= 1 + flare * d; p.V[:, 2] *= 1 + flare * d; p.N = p.calc_normals()
    for i, n in enumerate(sk.names):
        if 'Skirt' in n: d = max(0, y0 - sk.pos[i][1]); sk.pos[i][1] -= d * (k - 1)

class Build:
    def __init__(self, sk, P): self.sk, self.P, self.pieces, self.lay = sk, P, [], {}; self.face = [p for p in P if isface(p)]; self.hair = [p for p in P if ishair(p)]; self.skin = [p for p in P if isskin(p)]; self.cloth = [p for p in P if p not in self.face + self.hair + self.skin]; self.tipc = None
    def f(self, k): return [p for p in self.face if k in p.name]
    def c(self, k): return [p for p in self.cloth if k in p.name]
    def paint(self, p, fn, n=1024): T = arr(p.img.resize((n, n), Image.LANCZOS)); pos, nrm, m = bake_maps(p, n, n); p.img = im(fn(T, pos, m))
    def tone(self, k=(1, 1, 1), n=1024, more=None):
        T = arr(self.skin[0].img.resize((n, n), Image.LANCZOS)); T[..., :3] = np.clip(T[..., :3] * np.array(k), 0, 1); T[..., 3] = 1
        if more:
            for p in self.skin: pos, _, m = bake_maps(p, n, n); T = more(T, pos, m)
        g = im(T); [setattr(p, 'img', g) for p in self.skin]
        for p in self.skin: p.C[:, 2] = 1; p.C[:, 1] = 0.12
    def hands(self, HL, **k):
        """sculpted arms and hands instead of the old ones (hands.py). They get the best place in the picture, the rest of the skin a small one"""
        import hands; A = hands.arms(self, HL, **k); self.HL = HL; assert len({id(p.img) for p in self.cloth}) <= 4
        for p in self.skin: p.rect = (1536, 1024, 512, 512)
        for p in A: p.rect = (0, 0, 1024, 1024)
        self.skin += A
    def bare(self, collar, hem=-1.0, sole=-1.0):
        """only skin that can ever be seen stays: the neck above `collar`, legs between `sole` and `hem`, and sculpted arms. The rest goes, out of the model and out of the picture"""
        old = [q for q in (p.keep((p.V[:, 1] > collar) | ((p.V[:, 1] < hem) & (p.V[:, 1] > sole)), 'any') for p in self.skin if not p.name.startswith('arm')) if len(q.F)]; self.skin = old + [p for p in self.skin if p.name.startswith('arm')]
        if not old: return
        T = arr(old[0].img).copy(); n = T.shape[0]; m = np.zeros((n, n), bool)
        for p in old: m |= bake_maps(p, n, n)[2]
        near = dilate(np.where(m[..., None], T[..., :3], 0), m, 10); T[..., :3] = np.where((np.abs(near).sum(-1) > 0)[..., None], near, np.median(T[m][:, :3], 0)); g = im(T); [setattr(p, 'img', g) for p in old]
    def cull(self, near=0.02):
        """drop skin that tight clothes hide"""
        s = Surface(self.cloth); out = []
        el, wr = abs(self.sk.p('lowerArmL')[0]), abs(self.sk.p('handL')[0])
        for p in self.skin: t = s.hit(p.V - p.N * 0.004, p.N); hid = (t < near) & (~np.array(p.name.startswith('arm')) | (np.abs(p.V[:, 0]) < el + 0.45 * (wr - el))); q = p.keep(~hid, 'any'); out += [q] if len(q.F) else []
        self.skin = out
    def surf(self, extra=()): return Surface(self.skin + self.cloth + list(extra))
    def add(self, name, V, F, UV, img, gloss=0.1, bone=None, sf=None, w=None, outline=1.0, tile=(1, 1)):
        UV = np.stack([(UV[:, 0] * tile[0]) % 1.0001, (UV[:, 1] * tile[1]) % 1.0001], 1); J, W = w if w else (rigid(self.sk, len(V), bone) if bone else (sf or self._sf()).weights(V, 6)); p = Part(name, V, F, UV, J, W, img=img); p.C[:, 0] = outline; p.C[:, 1] = gloss; self.pieces.append(p); return p
    def _sf(self):
        if not getattr(self, '_s', None): self._s = self.surf()
        return self._s
    def belt(self, y, w=0.045, img=None, tilt=(0.03, 1, 0.05), lift=0.004): self.add('belt', *band(self._sf(), (0, y, 0), tilt, (0, 0, 1), w, 0.009, lift=lift), img, 0.35)
    def facepaint(self, tint=(1, 1, 1), fn=None, brow='#1a1518', lash=None):
        ps = self.f('Face_00_SKIN'); n = 1024; T = arr(ps[0].img.resize((n, n), Image.LANCZOS)); pos = np.zeros((n, n, 3), np.float32); m = np.zeros((n, n), bool)
        for p in ps: q, _, mm = bake_maps(p, n, n); pos[mm] = q[mm]; m |= mm
        T[..., :3] = np.clip(T[..., :3] * np.array(tint), 0, 1); T[..., 3] = 1
        if fn: T = fn(T, pos - self.sk.p('head').astype(np.float32), m)
        g = im(T); black = Image.new('RGB', (64, 64)); [(setattr(p, 'img', g), setattr(p, 'emi', black)) for p in ps]
        for p in self.f('FaceBrow'): a = arr(p.img); a[..., :3] = hexc(brow); p.img = im(a)
        if lash:
            for k in ('FaceEyeline', 'FaceEyelash'):
                for p in self.f(k): a = arr(p.img); a[..., :3] = mixc(a[..., :3], hexc(lash) * np.ones_like(a[..., :3]), a[..., 0] * 0 + 0.6); p.img = im(a)
    def haircol(self, stops, contrast=1.1, tips=0.0, streak=None):
        src = [p for p in self.hair if 'HairBack' not in p.name]; src = src[-1] if src else self.hair[-1]; a = arr(src.img); h = regrade(a, stops, contrast); h[..., 3] = a[..., 3]; self.hairimg = im(h); solo = len({id(p.img) for p in self.hair}) == 1
        for p in self.hair:
            back = 'HairBack' in p.name; p.C[:, 1] = 0.6; p.C[:, 0] = 0 if back else 0.9; p.C[:, 2] = 0
            if not back and tips: p.C[:, 2] = strand_tips(p) * tips
            if back and src is not p: p.UV = np.tile([0.3, 0.02], (len(p.V), 1))
            if streak and not back and streak(p): p.C[:, 2] = 1
    def save(self, name, size=1024, extras=None):
        sk = self.sk; k = {}; order = []; extras = {**(extras or {}), **({'HL': self.HL} if hasattr(self, 'HL') else {})}
        for p in self.skin: p.slot = 'skin'
        for i, p in enumerate(self.cloth): p.slot = 'c%d' % [id(q.img) for q in self.cloth].index(id(p.img))
        ids = {id(p.img): p for p in self.pieces}; names = {q: 's%d' % i for i, q in enumerate(ids)}
        for p in self.pieces: p.slot = names[id(p.img)]
        bod = self.skin + self.cloth + self.pieces; own = {}
        for p in bod:
            if hasattr(p, 'rect'): p.slot = 'at%d_%d' % p.rect[:2]; own[p.slot] = p.rect                                              # a place of its own in the picture
        cl = sorted({p.slot for p in self.cloth}, key=lambda s: -next(p.img.size[0] for p in self.cloth if p.slot == s)); lay = {}
        if self.skin: lay['skin'] = (0, 0, 1024, 1024)
        x = 0
        for i, s in enumerate(cl):
            if i == 0: lay[s] = (1024, 0, 1024, 1024)
            else: lay[s] = (x, 1024, 512, 512); x += 512
        for i, s in enumerate(names.values()): lay[s] = ((i % 8) * 256, 1536 + (i // 8) * 256, 256, 256)
        lay.update(own); fc = self.f('Face_00_SKIN'); ir, wt, mo = self.f('EyeIris')[0], self.f('EyeWhite')[0], self.f('FaceMouth')[0]; opaque = fc + [wt, mo, ir]; black = Image.new('RGB', (64, 64)); wt.emi = mo.emi = black
        for p in opaque: p.C[:, 2] = 1
        for p in (ir, wt, mo): p.C[:, 0] = 0
        for p in fc: p.slot = 'face'; p.C[:, 0] = 0.8
        wt.slot, mo.slot, ir.slot = 'white', 'mouth', 'iris'; ov = []
        for k_, s in (('FaceEyeline', 'line'), ('FaceEyelash', 'lash'), ('FaceBrow', 'brow'), ('EyeHighlight', 'high')):
            for p in self.f(k_)[:1]: p.slot = s; p.emi = None; p.C[:, 0] = 0; p.C[:, 1] = 1 if s == 'high' else p.C[:, 1]; ov.append(p)
        allp = bod + opaque + ov + self.hair; bake_ao(allp, 28)
        for p in ov + [ir, wt]: p.C[:, 3] = 1
        A, _ = pack(bod, lay); [A.paste(g, at) for g, at in getattr(self, 'paste', ())]; FA, FE = pack(opaque, dict(face=(0, 0, 1024, 1024), iris=(1024, 0, 1024, 512), white=(1024, 512, 512, 256), mouth=(1024, 768, 256, 256))); FA, FE = FA.crop((0, 0, 2048, 1024)), FE.crop((0, 0, 1024, 512)); [setattr(p, 'UV', p.UV * [1, 2]) for p in opaque]
        OA, _ = pack(ov, dict(line=(0, 0, 512, 256), lash=(512, 0, 512, 256), brow=(0, 256, 512, 256), high=(512, 256, 512, 256)), 1024); OA = OA.crop((0, 0, 1024, 512)); [setattr(p, 'UV', p.UV * [1, 2]) for p in ov]
        if size != 2048: A = A.resize((size, size), Image.LANCZOS)
        nb = write_char(f'{OUT}/{name}.glb', sk, [('body', bod, 'body'), ('face', opaque, 'face'), ('face_overlay', ov, 'overlay'), ('hair', self.hair, 'hair')], dict(body=A, body_emi=Image.new('RGB', (4, 4)), face=FA.resize((1024, 512), Image.LANCZOS) if size < 2048 else FA, face_emi=FE.resize((512, 256), Image.LANCZOS), overlay=OA, hair=self.hairimg.resize((256, 512), Image.LANCZOS)), extras)
        if "-v" in sys.argv: print(sorted(((len(p.F), p.name) for p in allp), reverse=True)[:40])
        print(name, nb // 1024, 'KB tris', sum(len(p.F) for p in allp), 'height', round(max(p.V[:, 1].max() for p in allp), 2), flush=True)

def scarf(b, s=1.0, img=None, drop=0.0):
    sk = b.sk; nk = sk.p('neck'); img = img or sw_knit(); up = 0
    for name, r0, y0, droop, r1, seed in (('scarf_low', 0.094, 0.004, 0.030, 0.037, 0.0), ('scarf_high', 0.077, 0.034, 0.026, 0.030, 2.1)):
        th = np.linspace(math.pi, 3 * math.pi, 53); pth = np.array([[math.sin(a) * (r0 + 0.004 * math.sin(2 * a + seed)) * s, nk[1] - drop + (y0 - droop * math.cos(a) + 0.005 * math.sin(2 * a + 1 + seed)) * s, nk[2] + (0.014 + math.cos(a) * (r0 + (0.020 if name == 'scarf_low' else 0.010))) * s] for a in th]); rad = np.array([r1 * s * (1 + 0.10 * math.sin(2 * a + seed) + 0.06 * math.sin(5 * a + seed)) for a in th]); pth[-1] = pth[0]; rad[-1] = rad[0]; V, F, U = sweep(pth, rad, 12, squash=0.78, caps=False)
        n = len(V); lift = sstep(nk[1] - 0.02, nk[1] + 0.07, V[:, 1]); W = np.stack([0.35 + 0.25 * lift, 0.65 - 0.40 * lift, 0.15 * lift, 0 * lift], 1); p = b.add(name, V, F, U, img, 0.0, w=(np.tile([sk.i('neck'), sk.i('upperChest'), sk.i('head'), 0], (n, 1)), W / W.sum(1, keepdims=True)), tile=(1, 3)); a = U[:, 0] * 2 * math.pi; p.V = p.V + p.N * ((0.006 * (fbm(V * 30, 3) - 0.5) * 2 + 0.0022 * np.sin(a * 5 + U[:, 1] * 6 * math.pi)) * s)[:, None]; p.N = p.calc_normals(2e-4)
def bracelet(b, side='L', img=None, s=1.0):
    sk = b.sk; la, lw = sk.p('lowerArm' + side), sk.p('hand' + side); ax = unit(lw - la); sf = Surface(b.skin) if b.skin else b._sf(); c = lw - ax * 0.008; up = np.array([0, 1.0, 0]); V, F, U = band(b.surf(), c, ax, (0, 1, 0), 0.004, 0.0035, lift=0.002, n=22, rmax=0.12); b.add('cord', V, F, U, img or sw_leather(), 0, 'hand' + side, outline=0.3); bead = sw_cloth('#b7a071', '#fff3cf'); sf = b.surf()
    for a in (0.62, 0.22, -0.18, -0.58):
        d = up * math.cos(a) + np.cross(ax, up) * math.sin(a); t = sf.hit([c + d * 0.12], [-d])[0]; q = c + d * (0.12 - (t if t == t else 0.09) + 0.007 * s); M = np.stack([ax, np.cross(d, ax), d], 1); V, F, U = rbox((0.013 * s, 0.013 * s, 0.012 * s), 0.3); b.add('bead', V @ M.T + q, F, U, bead, 0.4, 'hand' + side, outline=0.3)
def blush(k=0.35, c='#e8806a'):
    def f(T, q, m): g = np.exp(-(((np.abs(q[..., 0]) - 0.040) / 0.017) ** 2 + ((q[..., 1] - 0.030) / 0.011) ** 2)) * (q[..., 2] > 0.02) * m; T[..., :3] = mixc(T[..., :3], T[..., :3] * hexc(c) * 1.35, g * k); return T
    return f
def freckles(T, q, m): e = np.random.default_rng(5); d = np.full(q.shape[:2], 1.0); 
def tired(k=0.6):
    def f(T, q, m): g = np.exp(-(((np.abs(q[..., 0]) - 0.034) / 0.022) ** 2 + ((q[..., 1] - 0.047) / 0.007) ** 2)) * (q[..., 2] > 0.03) * m; T[..., :3] = mixc(T[..., :3], T[..., :3] * [0.80, 0.70, 0.78], g * k); return T
    return f
def aged(T, q, m):
    T = tired(0.8)(T, q, m); x = np.abs(q[..., 0]); fr = (q[..., 2] > 0.02) & m
    for (x0, y0, x1, y1, w, k) in ((0.020, 0.030, 0.031, 0.008, 0.0011, 0.45), (0.052, 0.056, 0.064, 0.062, 0.0009, 0.4), (0.052, 0.051, 0.065, 0.050, 0.0009, 0.4)): t = np.clip(((x - x0) * (x1 - x0) + (q[..., 1] - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1); d = np.hypot(x - x0 - t * (x1 - x0), q[..., 1] - y0 - t * (y1 - y0)); T[..., :3] = mixc(T[..., :3], T[..., :3] * [0.72, 0.55, 0.52], np.exp(-(d / w) ** 2) * fr * k * np.sin(np.clip(t, 0.06, 0.94) * math.pi))
    d = np.abs((q[..., 0] + 0.036) * 1.0 + (q[..., 1] - 0.060) * 0.35); sc = np.exp(-(d / 0.0011) ** 2) * sstep(0.030, 0.036, q[..., 1]) * sstep(0.094, 0.086, q[..., 1]) * fr; T[..., :3] = mixc(T[..., :3], hexc('#c98a7c') * np.ones_like(T[..., :3]), sc * 0.85); return T
CREAM = [(0, '#7d6a58'), (0.35, '#c9b797'), (0.7, '#efe4cc'), (1, '#fffaf0')]; BLOND = [(0, '#8f7446'), (0.35, '#cdb27a'), (0.75, '#f3e4ba'), (1, '#fffdf2')]; INK = [(0, '#07070b'), (0.5, '#15151d'), (0.85, '#33343f'), (1, '#6a6c7a')]

def orli6():
    sk, P = load('avatarsample_e'); scaled(sk, P, 0.80, 1.17, 0.94, 0.95, 1.0, skirt=(0.94, 1.22, 0.94)); b = Build(sk, P); b.tone((1.0, 0.975, 0.985)); b.hands(0.104, young=1.0); dress = b.c('Onepice')[0]; hem = dress.V[:, 1].min()
    def d(T, q, m):
        T = regrade(T, CREAM, 0.72); n = fbm(q * 26, 4); T[..., :3] *= (0.92 + 0.16 * n)[..., None]; y = q[..., 1] - hem; a = np.arctan2(q[..., 0], q[..., 2]); k = np.abs((a * 11 / math.pi) % 1 - 0.5) * 2; g = np.clip(sstep(0.004, 0.001, np.abs(y - 0.016)) + sstep(0.004, 0.001, np.abs(y - 0.050)) + sstep(0.0035, 0.001, np.abs(y - 0.021 - 0.024 * k)), 0, 1) * (y < 0.06); T[..., :3] = mixc(T[..., :3], hexc('#d59a35') * np.ones_like(T[..., :3]), g * 0.75 * m)
        for sg in (-1, 1): r = np.linalg.norm(q - np.array([sg * 0.2875, 0.8625, 0.0130]), axis=-1); T[..., :3] = np.where((r < 0.0125)[..., None] & m[..., None], np.median(T[(r > 0.0125) & (r < 0.018) & m][:, :3], 0), T[..., :3])   # the drawn buttons make room for real ones
        return T
    b.paint(dress, d); dress.C[:, 1] = 0.03; horn = sw_cloth('#d9a866', '#f6dcae')
    for sg in (-1, 1): n = unit(np.array([sg * 0.18, 0.93, 0.30])); o = np.array([sg * 0.2875, 0.8625, 0.0130]); o = o + n * (0.05 - Surface([dress]).hit([o + n * 0.05], [-n])[0] + 0.0012); X = unit(np.cross([0, 0, 1.0], n)); V, F, U = lathe([(0, 0.0012), (0.0042, 0.0011), (0.0050, 0.0019), (0.0064, 0.0017), (0.0070, 0.0002), (0.0, -0.0014)], 14); b.add('button', V @ np.stack([X, n, np.cross(X, n)], 0) + o, F, U * 0.3 + 0.3, horn, 0.35, outline=0.15)
    for p in b.c('Shoes'): p.img = im(regrade(arr(p.img), [(0, '#4b3a2c'), (0.5, '#95785a'), (1, '#dcc6a0')], 1)); p.C[:, 1] = 0.05
    b.bare(sk.p('neck')[1] - 0.050, hem + 0.07); b.cull(); b.facepaint((1.0, 0.98, 0.99), blush(0.45), '#b59a66', '#6b4a34'); iris(b.f('EyeIris')[0], '#5a2f0c', '#d08a26', '#ffe08a', '#3a1a08'); b.haircol(BLOND, 1.0); scarf(b, 0.82, drop=0.004); b.save('orli6')
def orli13():
    sk, P = load('hairsample_female'); scaled(sk, P, 0.905, 1.03, 0.98); b = Build(sk, P); b.tone((1.0, 0.985, 0.98)); b.hands(0.146, young=0.35, slim=0.94); dress = b.c('Tops')[0]; k = b.cloth.index(dress); dress = b.cloth[k] = dress.keep(np.abs(dress.V[:, 0]) < abs(sk.p('handL')[0]) - 0.024, 'all'); hem = dress.V[:, 1].min()
    def d(T, q, m): T = regrade(T, [(0, '#a07a34'), (0.35, '#e6c069'), (0.7, '#fbe7ad'), (1, '#fffbe8')], 0.8); y = q[..., 1] - hem; a = np.arctan2(q[..., 0], q[..., 2]); k = np.abs((a * 13 / math.pi) % 1 - 0.5) * 2; g = np.clip(sstep(0.005, 0.001, np.abs(y - 0.02)) + sstep(0.005, 0.001, np.abs(y - 0.07)) + sstep(0.004, 0.001, np.abs(y - 0.026 - 0.036 * k)), 0, 1) * (y < 0.09); T[..., :3] = mixc(T[..., :3], hexc('#fffdf5') * np.ones_like(T[..., :3]), g * 0.8 * m); return T
    b.paint(dress, d)
    for p in b.c('Shoes'): p.img = im(regrade(arr(p.img), [(0, '#3f2a1c'), (0.5, '#8a5f3c'), (1, '#cfa777')], 1))
    b.bare(sk.p('neck')[1] - 0.060, hem + 0.07); b.cull(); b.facepaint((1.0, 0.985, 0.98), blush(0.35), '#8f6f3e', '#5a3a28'); iris(b.f('EyeIris')[0], '#5a2f0c', '#cf8a26', '#ffe08a', '#3a1a08', 0.35); b.haircol([(0, '#6b4a22'), (0.4, '#b58a48'), (0.8, '#e6c67e'), (1, '#fff3cc')], 1.0); scarf(b, 0.86, drop=0.006); bracelet(b, 'L', s=0.9); b.save('orli13')
def lior10():
    sk, P = load('hairsample_male'); scaled(sk, P, 0.745, 1.19, 0.93, 0.95, 1.0, (0.97, 1, 0.97)); b = Build(sk, P); b.tone((1.0, 0.98, 0.965)); b.hands(0.126, young=0.55, dirt=0.10); t = b.c('Tops')[0]
    def d(T, q, m): T = regrade(T, [(0, '#6b5a45'), (0.35, '#b49c78'), (0.7, '#ddcaa6'), (1, '#f7ecd4')], 0.95); n = fbm(q * 34, 4); w = 0.5 + 0.25 * np.sin(q[..., 0] * 900) + 0.25 * np.sin(q[..., 1] * 900); T[..., :3] *= (0.84 + 0.22 * n + 0.08 * w)[..., None]; return T
    b.paint(t, d); t.C[:, 1] = 0.02
    for p in b.c('Bottoms'): p.img = im(regrade(arr(p.img), [(0, '#1e1713'), (0.45, '#4a3a2e'), (1, '#8d745a')], 1.05))
    for p in b.c('Shoes'): p.img = im(regrade(arr(p.img), [(0, '#1f120b'), (0.5, '#553320'), (1, '#a5744a')], 1.05))
    b.bare(sk.p('neck')[1] - 0.075); b.cull(); b.facepaint((1.0, 0.98, 0.965), blush(0.30), '#1a1518'); iris(b.f('EyeIris')[0], '#2c1407', '#8a531c', '#e0a654', '#170a04'); b.haircol(INK); b.belt(sk.p('hips')[1] + 0.01, 0.03, sw_leather()); b.save('lior10')
def pim():
    sk, P = load('avatarsample_e'); scaled(sk, P, 0.885, 1.09, 0.97, 0.98, 1.0); b = Build(sk, P); b.tone((0.97, 0.93, 0.90)); b.hands(0.114, young=0.85, dirt=0.5); dress = b.c('Onepice')[0]; hem = dress.V[:, 1].min(); PAL = ['#3f6b62', '#8a5a34', '#5b6f4a', '#a8803c', '#4a5368', '#7c4540', '#8f8259']; b.paint(dress, lambda T, q, m: patchwork(T, q, m, PAL, 9.5)); dress.C[:, 1] = 0.02
    for p in b.c('Shoes'): p.img = im(regrade(arr(p.img), [(0, '#160f0b'), (0.5, '#3f2b1f'), (1, '#8a6544')], 1.05))
    b.bare(sk.p('neck')[1] - 0.055, hem + 0.07); b.cull(); rng = np.random.default_rng(4); fr = [(rng.uniform(-0.05, 0.05), rng.uniform(0.026, 0.046), rng.uniform(0.0007, 0.0013)) for _ in range(34)]
    def f(T, q, m):
        T = blush(0.35)(T, q, m); g = np.zeros(q.shape[:2]); 
        for x, y, r in fr: g = np.maximum(g, np.exp(-((q[..., 0] - x) ** 2 + (q[..., 1] - y) ** 2) / r ** 2))
        T[..., :3] = mixc(T[..., :3], T[..., :3] * [0.78, 0.58, 0.45], g * (q[..., 2] > 0.03) * m * 0.7); return T
    b.facepaint((0.98, 0.93, 0.90), f, '#4a2415', '#2a1710'); iris(b.f('EyeIris')[0], '#12311f', '#3f8f5c', '#b9e6a0', '#0a1a10'); b.haircol([(0, '#2b0f08'), (0.4, '#6b2c16'), (0.8, '#a9552b'), (1, '#e79a5f')])
    hd, nk = sk.p('head'), sk.p('neck'); top = max(p.V[:, 1].max() for p in b.hair); sf = Surface(b.hair + b.face); n = 512; g = np.stack(np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n)), -1); th = g[..., 0] * 6.283; q = np.stack([np.sin(th) * 0.13, g[..., 1] * 0.32, np.cos(th) * 0.13], -1); base = np.concatenate([np.repeat((0.45 + 0.5 * fbm(q * 20, 4))[..., None], 3, -1), np.ones((n, n, 1))], -1); HI = im(patchwork(base, q, np.ones((n, n), bool), PAL, 15.0))
    V, F, U, path = make_hood(sf, sk, nk[1] - 0.045, top - 0.004, hd[1] + 0.045, 0.092, 1.02, 0.013, 0.055, drape=0.045); b.add('hood', V, F, U, HI, 0.0, w=weight_hood(sk, V)); V, F, U = sweep(path, 0.010, 8, squash=0.9); b.add('rim', V, F, U, sw_cloth('#8a7440', '#dcc58a'), 0, w=weight_hood(sk, V), tile=(1, 6)); b.belt(sk.p('hips')[1] + 0.055, 0.03, sw_leather()); b.save('pim')
def hesper():
    sk, P = load('avatarsample_d_darkness'); s2, P2 = load('sendagaya_shino'); P = swap_head(sk, P, s2, P2, 0.985); scaled(sk, P, 1.0, 0.955, 1.055, 1.02, 1.0, (1.03, 1.0, 1.02)); lengthen(sk, P, 1.42, -0.18); b = Build(sk, P); hands = [p for p in b.skin if len(p.F) > 1500 and p.V[:, 1].min() > 1.2]; b.skin = [p for p in b.skin if p not in hands]
    legs = [q for q in (p.copy('legs').keep(p.V[:, 1] < 0.86, 'any') for p in b.skin) if len(q.F)]; b.tone((0.97, 0.90, 0.87)); g = arr(b.skin[0].img); 
    b.skin = [q for q in (p.keep((p.V[:, 1] > sk.p('neck')[1] - 0.10) & (np.abs(p.V[:, 0]) < 0.12), 'any') if (p.V[:, 1] > sk.p('neck')[1] - 0.05).any() else p.keep(p.V[:, 1] < -9, 'any') for p in b.skin) if len(q.F)]
    coat = b.c('Tops')[0]; hem = coat.V[:, 1].min(); LE = sw_leather('#0c0a0c', '#2a242a', '#8a6a3c'); BR = sw_metal()
    def d(T, q, m):
        l = T[..., :3] @ [0.3, 0.55, 0.15]; T = regrade(T, [(0, '#050507'), (0.45, '#15141b'), (0.8, '#2f2c38'), (1, '#54505f')], 1.05, 0.0, 0.42); hot = sstep(0.45, 0.62, l) * m; up = sstep(sk.p('neck')[1] - 0.21, sk.p('neck')[1] - 0.18, q[..., 1]) * (np.abs(q[..., 0]) < 0.16); T[..., :3] = mixc(T[..., :3], hexc('#d9a441') * (0.55 + 0.6 * l)[..., None], hot * (1 - up)); T[..., :3] = mixc(T[..., :3], hexc('#a79c8b') * (0.45 + 0.6 * l)[..., None], hot * up); n = fbm(q * 24, 4); y = q[..., 1] - hem; T[..., :3] = mixc(T[..., :3], hexc('#5b5144') * (0.6 + 0.7 * n)[..., None], sstep(0.20, 0.0, y) * n * 0.7 * m); a = np.arctan2(q[..., 0], q[..., 2]); k = np.abs((a * 10 / math.pi) % 1 - 0.5) * 2; yy = y - 0.05; g = np.clip(sstep(0.005, 0.0015, np.abs(yy)) + sstep(0.005, 0.0015, np.abs(yy - 0.05)) + sstep(0.005, 0.0015, np.abs(yy - 0.008 - 0.034 * k)), 0, 1) * (np.abs(yy - 0.025) < 0.035); T[..., :3] = mixc(T[..., :3], hexc('#b8842f') * np.ones_like(T[..., :3]), g * 0.7 * m * (0.5 + n * 0.6)); return T
    b.paint(coat, d); coat.C[:, 1] = 0.06
    for p in b.c('Shoes'): p.img = im(regrade(arr(p.img), [(0, '#0a0809'), (0.5, '#231c1c'), (1, '#6a543c')], 1)); p.C[:, 1] = 0.4
    LG = im(regrade(g, [(0, '#08080b'), (0.5, '#17161c'), (1, '#3b3842')], 1.0))
    for p in legs: p.img = LG; p.C[:, 1] = 0.08; p.C[:, 2] = 0; b.cloth.append(p)
    kn = sk.p('lowerLegL'); shaft = [p.copy('shaft').keep((p.V[:, 1] < kn[1] - 0.02) & (p.V[:, 1] > 0.12)) for p in legs]; shaft = [p for p in shaft if len(p.F)]
    for p in shaft: p.V = p.V + p.calc_normals(2e-4) * 0.012; p.img = LE; p.C[:, 1] = 0.4; p.UV = np.stack([(np.arctan2(p.V[:, 0] - np.sign(p.V[:, 0]) * abs(kn[0]), p.V[:, 2]) / 6.283 + 0.5) * 0.4 + 0.3, 0.25 + 0.5 * np.clip((p.V[:, 1] - 0.1) / 0.4, 0, 1)], 1); b.pieces.append(p)
    for p in hands: p.img = im(regrade(g, [(0, '#0a0809'), (0.6, '#1f1a1c'), (1, '#4c423e')], 1)); p.C[:, 1] = 0.35; p.V = p.V + p.N * 0.0012; b.cloth.append(p)
    b.facepaint((0.97, 0.90, 0.87), aged, '#1d1716'); iris(b.f('EyeIris')[0], '#1c242c', '#5d7384', '#c4d6dd', '#0c1116'); b.haircol([(0, '#0c0909'), (0.5, '#231a18'), (0.85, '#4b3a34'), (1, '#8a7468')], 1.1, streak=lambda p: 0.028 < p.V[:, 0].mean() < 0.075 and p.V[:, 2].max() > 0.05)
    y = sk.p('hips')[1] + 0.055; b.belt(y, 0.052, LE); b.belt(y - 0.045, 0.026, LE, (-0.22, 1, 0.05), 0.012); sf = b._sf()
    t = sf.hit([[0.0, y, 0.5]], [[0, 0, -1]])[0]; V, F, U = lathe([(0, 0.010), (0.014, 0.009), (0.018, 0.005), (0.027, 0.005), (0.030, 0.0), (0.0, -0.004)], 20, 2); b.add('buckle', V + [0, y, 0.5 - t + 0.012], F, U, BR, 0.9, 'hips')
    for sd in ('L', 'R'):
        la, lw = sk.p('lowerArm' + sd), sk.p('hand' + sd); ax = unit(lw - la)
        for o in (0.10, 0.19): b.add('strap', *band(sf, la + ax * o, ax, (0, 1, 0), 0.022, 0.006, lift=0.002, n=22, rmax=0.2), LE, 0.35)
    b.save('hesper', extras=dict(lamp=[0.17, float(y - 0.02), 0.02]))
def vigil():
    """one of the city's soldiers. All he wears is sculpted (vigil.py); of the base only hands, trousers and shoes are left, and eyes behind the mask"""
    import vigil as W
    sk, P = load('base_male'); scaled(sk, P, 1.02, 0.93, 1.05, 1.0, 1.04, (1.05, 1, 1.05)); b = Build(sk, P); b.cloth = [p for p in b.cloth if 'Tie' not in p.name]; wr = abs(sk.p('handL')[0]); LE = sw_leather('#140d0a', '#4a3020', '#a4774a')
    def glove(T, q, m): n = fbm(q * 30, 4); fold_ = 0.5 + 0.5 * np.sin(np.abs(q[..., 0]) * 230); c = mixc(hexc('#120c0a'), hexc('#4a3426'), np.clip(n * 0.9 + fold_ * 0.12, 0, 1)); T[..., :3] = np.where(m[..., None], c, T[..., :3]); return T
    b.tone((1, 1, 1), more=glove); [p.C.__setitem__((slice(None), 2), 0.0) for p in b.skin]; [p.C.__setitem__((slice(None), 1), 0.2) for p in b.skin]; low = b.c('Bottoms')[0]
    def d(T, q, m): T = regrade(T, [(0, '#0e0c0c'), (0.5, '#2a2523'), (1, '#5c5048')], 1.05); n = fbm(q * 20, 4); T[..., :3] *= (0.78 + 0.44 * n)[..., None]; dust = sstep(0.75, 0.35, q[..., 1]) * np.clip(n * 1.6 - 0.5, 0, 1) * 0.35; T[..., :3] = mixc(T[..., :3], hexc('#5f5a50') * np.ones_like(T[..., :3]), dust); return T
    b.paint(low, d)
    for p in b.c('Shoes'): p.img = im(regrade(arr(p.img), [(0, '#0c0806'), (0.5, '#2c1d14'), (1, '#6a4c32')], 1.05)); p.C[:, 1] = 0.35
    worn = W.dress(b, (LE, swatch(W.plate), swatch(W.quilt), swatch(W.knee), swatch(W.sunface))); b.skin = [q for q in (p.keep(np.abs(p.V[:, 0]) > wr - 0.035, 'any') for p in b.skin) if len(q.F)]; b.cloth = [q for q in ((p.keep((p.V[:, 1] < b.vig['yb']) & (p.V[:, 1] > 0.25), 'any') if p is low else p) for p in b.cloth if 'Tops' not in p.name and 'Shoes' not in p.name) if len(q.F)]; b.pieces += list(worn.values()); b.facepaint((0.10, 0.09, 0.10)); iris(b.f('EyeIris')[0], '#1a1410', '#4a3a2c', '#8a7258'); b.haircol(INK); b.hair = [p for p in b.hair if 'HairBack' in p.name] or b.hair
    for p in b.skin: p.rect = (640, 1024, 384, 384)
    for p in b.cloth: p.rect = (1024, 1024, 512, 512)
    worn['hood'].rect, worn['mask'].rect = (0, 0, 1024, 1024), (0, 1024, 640, 640); worn['tabard'].rect = (1024, 0, 640, 640); worn['bootL'].rect = worn['bootR'].rect = (1536, 1024, 512, 512); k = {}
    for p in b.pieces:
        if not hasattr(p, 'rect'): i = k.setdefault(id(p.img), len(k)); p.rect = (640 + 256 * (i % 5), 1536 + 256 * (i // 5), 256, 256)
    b.paste = [(W.panel(384, 640), (1664, 0))]; b.save('vigil', 2048, dict(coat=dict(b.vig['coat'], rect=[1664 / 2048, 0, 384 / 2048, 640 / 2048])))
def folk(name, base, head=None, hk=1.0, cols=None, hair=None, tone=(0.96, 0.89, 0.85), eye=('#1a1410', '#5a4632', '#a89070'), s=1.0, face=None, brow='#2a1d16', long=1.0, hood=None, apron=None, wrap=None, hand=(0.165, {})):
    sk, P = load(base)
    if head: s2, P2 = load(head); P = swap_head(sk, P, s2, P2, hk)
    scaled(sk, P, s, 0.97, 1.0); (lengthen(sk, P, long, -0.12) if long != 1 else None); b = Build(sk, P); b.cloth = [p for p in b.cloth if 'Tie' not in p.name and 'Accessory' not in p.name]; b.tone(tone)
    for p in b.cloth:
        st = next((v for k, v in cols.items() if k in p.name), None)
        if st is None: continue
        def d(T, q, m, st=st): T = regrade(T, st, 1.0); n = fbm(q * 24, 4); T[..., :3] *= (0.78 + 0.42 * n)[..., None]; return T
        b.paint(p, d); p.C[:, 1] = 0.03
    b.hands(hand[0], **hand[1]); b.bare(sk.p('neck')[1] - 0.075, min(p.V[:, 1].min() for p in b.cloth if 'Shoes' not in p.name) + 0.06); b.cull(); b.facepaint(tone, face, brow); iris(b.f('EyeIris')[0], *eye); b.haircol(hair)
    if apron: b.belt(sk.p('hips')[1] + 0.06 * s, 0.035, sw_leather())
    if wrap:
        sf = b._sf(); nk = sk.p('neck'); C = sw_cloth(*wrap)
        for r0, dy, r1 in ((0.115, -0.055, 0.050), (0.10, -0.012, 0.038)): th = np.linspace(0, 2 * math.pi, 33); pth = np.array([[math.sin(a) * r0 * 1.12, nk[1] + dy - 0.030 * math.cos(a), nk[2] + 0.012 + math.cos(a) * r0] for a in th]); V, F, U = sweep(pth, r1, 12, squash=0.72, caps=False); p = b.add('shawl', V, F, U, C, 0, sf=sf, tile=(1, 4)); p.V = p.V + p.N * (0.008 * (fbm(V * 22, 3) - 0.5) * 2)[:, None]; p.N = p.calc_normals(2e-4)
    if hood: hd, nk = sk.p('head'), sk.p('neck'); top = max(p.V[:, 1].max() for p in b.hair); V, F, U, path = make_hood(Surface(b.hair + b.face), sk, nk[1] - 0.06, top - 0.004, hd[1] + 0.045, 0.100, 1.05, 0.012, 0.03, drape=0.06); C = sw_cloth(*hood); b.add('hood', V, F, U, C, 0, w=weight_hood(sk, V), tile=(3, 2)); V, F, U = sweep(path, 0.010, 8); b.add('rim', V, F, U, C, 0, w=weight_hood(sk, V), tile=(1, 6))
    b.save(name)
GREY = [(0, '#4a4a50'), (0.4, '#8f8f96'), (0.8, '#cfcfd2'), (1, '#ffffff')]; BROWN = [(0, '#120b08'), (0.5, '#3a2418'), (0.85, '#6b4a32'), (1, '#a98660')]
def man(): folk('man', 'base_male', None, 1, {'Tops': [(0, '#1b1410'), (0.32, '#5a4330'), (0.62, '#a08a68'), (1, '#d8c7a2')], 'Bottoms': [(0, '#12100f'), (0.5, '#332a26'), (1, '#6b5a4a')], 'Shoes': [(0, '#120b07'), (0.5, '#3a281b'), (1, '#7d5c3c')]}, BROWN, (0.93, 0.84, 0.78), s=1.0, face=tired(0.5), apron=True, wrap=('#3c4a44', '#8fa08c'), hand=(0.176, dict(bony=0.6, dirt=0.4)))
def woman(): folk('woman', 'hairsample_female', 'base_female', 1, {'Tops': [(0, '#14201d'), (0.4, '#2f4a42'), (0.75, '#577a68'), (1, '#9db89a')], 'Shoes': [(0, '#120b07'), (0.5, '#3a281b'), (1, '#7d5c3c')]}, BROWN, (0.92, 0.83, 0.77), s=1.0, face=tired(0.5), long=2.0, hood=('#5a3428', '#b8795a'), apron=True, hand=(0.158, dict(slim=0.93, bony=0.25, dirt=0.25)))
def oldwoman(): folk('oldwoman', 'hairsample_female', 'sendagaya_shino', 1, {'Tops': [(0, '#1a1018'), (0.4, '#3d2a3a'), (0.75, '#6b5064'), (1, '#a48a98')], 'Shoes': [(0, '#120b07'), (0.5, '#3a281b'), (1, '#7d5c3c')]}, GREY, (0.93, 0.85, 0.80), s=0.93, face=aged, brow='#9a9a9e', long=2.0, apron=True, wrap=('#6a5a34', '#c9b478'), hand=(0.150, dict(slim=0.92, bony=1.0, old=1.0, dirt=0.15)))
def mother(): folk('mother', 'hairsample_female', 'sendagaya_shino', 1, {'Tops': [(0, '#2c3a4c'), (0.35, '#5f7d97'), (0.7, '#a9c0cc'), (1, '#eaf2f2')], 'Shoes': [(0, '#2a1a10'), (0.5, '#5c402b'), (1, '#a07c56')]}, [(0, '#7a5a30'), (0.4, '#bf9a5c'), (0.8, '#ecd49a'), (1, '#fff7dc')], (0.99, 0.95, 0.93), ('#4a260c', '#b87a2c', '#f4cf86'), s=1.05, face=blush(0.3), brow='#8a6a3c', long=2.05, apron=True, hand=(0.164, dict(slim=0.92, bony=0.15)))
for w in WHO: w != '-v' and globals()[w]()
