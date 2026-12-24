"""The cast. python tools/chars/cast.py [name ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import vrmlib as V
from vrmlib import REGION
from outfit import *
import dye as D, paint
from dye import Sheet, tup, smooth
from build import base, FACE, MORPHS, OUT
SZ = {'_Body_': (512, 512), 'HAIRB': (256, 512), 'HAIR': (512, 1024), 'Hair': (512, 1024), 'Shoes': (256, 256), 'coat': (1024, 1024), 'sleeve': (512, 512), 'lapel': (512, 64), 'collar': (512, 64), 'board': (64, 128), 'suit': (256, 256), 'hak': (512, 512), 'obi': (512, 128), 'scarf_loop': (512, 128), 'scarf_tail': (256, 512), 'wrap': (128, 256), 'bell': (64, 64), 'capx': (512, 256), 'capb': (1024, 96), 'capr': (256, 128), 'capm': (128, 128), 'skirt': (1024, 1024), 'rib': (128, 512), 'Tops': (1024, 1024), 'Bottoms': (512, 512), 'Accessory': (128, 128)}

SIZES = dict(father={'collar': (1024, 128)}, hina={'Tops': (512, 512)}, mio={'collar': (1024, 128), 'HairBack': (256, 512), 'HAIR_03': (256, 512), 'HAIR_02': (512, 512)})


def drop(c, *subs): c.parts = [p for p in c.parts if not any(s in p.name for s in subs)]
def recol(c, sub, fn):
    done = {}
    for p in c.parts:
        if sub in p.name: p.image = done.setdefault(id(p.image), None) or done.update({id(p.image): fn(p.image)}) or list(done.values())[-1]


def recolor(c, sub, fn):
    cache = {}
    for p in c.parts:
        if sub in p.name:
            if id(p.image) not in cache: cache[id(p.image)] = fn(p.image)
            p.image = cache[id(p.image)]


def cloth(w, h, base, dark=None, light=None, seed=0, kind=None, k=1., weave=.03, sheen=None, **kw):
    """Plain cloth, folded the way that part of a garment folds."""
    kind = kind or {(1024, 1024): 'coat', (512, 512): 'hak', (512, 128): 'obi', (512, 64): 'lapel', (256, 512): 'strip', (128, 512): 'strip', (256, 256): 'suit', (128, 256): 'wrap'}.get((w, h), 'plain'); return Sheet(w, h, base, kind, seed, dark, light).drape(k).twill(weave).done(sheen=sheen)


def haori(base, dark, light, hem, bolt, cloud, mark, seed, n=10, tear=.06, trim=None, edge=None, crack=0., h=(.62, 1.06), size=(.10, .34), sheen=.12, woven='rain', pattern=(.036, .15, .30)):
    """The school's coat: storm cloud along the hem, lightning standing out of it, the mark between the shoulders."""
    s = Sheet(1024, 1024, base, 'coat', seed, dark, light, mw=1.35, mh=1.05).drape(); W, H = s.mw, s.mh; r = np.random.default_rng(seed + 5); s.grad(H * h[0], H * h[1], hem, .92, .05, 1.25).twill(.03)
    if woven: s.figured(woven, *pattern)
    if cloud: s.art(lambda d, kx, ky: [D.swirl_cloud(d, kx, ky, (i + .5 + r.uniform(-.2, .2)) / 7 * W, H * (.90 - .07 * (i % 2) + r.uniform(-.02, .02)), r.uniform(.046, .070), tup(cloud), .0105, r, 1 if i % 2 else -1) for i in range(7)], .0006, sheen)
    s.art(lambda d, kx, ky: [D.lightning(d, kx, ky, (i + .5 + r.uniform(-.32, .32)) / n * W, H * r.uniform(.98, 1.04), H * r.uniform(*size), -np.pi / 2 + r.uniform(-.22, .22), r.uniform(.010, .017), tup(bolt), r) for i in range(n)], .0010, .35)
    if mark: s.art(lambda d, kx, ky: D.crest(d, kx * 1.95, ky, W / 2 / 1.95, H * .232, .088, tup(mark)), .0012, .4)
    if crack: s.art(lambda d, kx, ky: [D.lightning(d, kx, ky, r.uniform(0, W), H * r.uniform(.05, .6), r.uniform(.08, .2), r.uniform(0, TAU), .006, tup(bolt), r) for _ in range(int(crack))], .0004, .4)
    s.seam(x=W / 2).seam(x=W * .25).seam(x=W * .75).seam(y=.045)
    if trim: s.band(H * .925, H * .962, trim, edge, .55); s.art(lambda d, kx, ky: [d.line([((i + a) * .045 * kx, (H * .9435 + b * H * .012) * ky) for a, b in ((.1, .9), (.1, -.9), (.8, -.9), (.8, .5), (.35, .5), (.35, -.2), (.58, -.2))], fill=tup(edge), width=max(1, int(.0032 * ky))) for i in range(int(W / .045) + 1)], .0005, .5)
    return s.tear(tear, seed, edge if not trim else None).done() if tear else s.done()


def sode(base, dark, light, hem, bolt, seed, n=6, tear=.05, cuff=None, edge=None, crack=0., mark=None, woven='rain', pattern=(.036, .15, .30)):
    """A sleeve of the same coat: u round the arm, v down it."""
    s = Sheet(512, 512, base, 'sleeve', seed, dark, light).drape(); W, H = s.mw, s.mh; r = np.random.default_rng(seed + 5); s.grad(H * .52, H * 1.05, hem, .9, .03, 1.2).twill(.03).figured(woven, *pattern); s.art(lambda d, kx, ky: [D.lightning(d, kx, ky, (i + .5 + r.uniform(-.3, .3)) / n * W, H * 1.02, H * r.uniform(.22, .50), -np.pi / 2 + r.uniform(-.25, .25), .010, tup(bolt), r) for i in range(n)], .0009, .35)
    if crack: s.art(lambda d, kx, ky: [D.lightning(d, kx, ky, r.uniform(0, W), H * r.uniform(.05, .6), r.uniform(.05, .12), r.uniform(0, TAU), .005, tup(bolt), r) for _ in range(int(crack))], .0004, .4)
    s.seam(x=W / 2)
    if cuff: s.band(H * .925, H * .985, cuff, edge, .5)
    return s.tear(tear, seed).done() if tear else s.done()


def flames(w, h, kind, base, dark, light, seed, cols, n, top=.38):
    s = Sheet(w, h, base, kind, seed, dark, light, **(dict(mw=1.35, mh=1.14) if kind == 'coat' else {})).drape().twill(.03); W, H = s.mw, s.mh; r = np.random.default_rng(seed)
    for q, c in enumerate(cols): f = 1 - q * .24; s.art(lambda d, kx, ky: [D.flame(d, kx, ky, (i + .5 + r.uniform(-.2, .2)) / n * W, H * 1.03, W / n * (1.45 - .22 * q), H * top * f * r.uniform(.62, 1.1), tup(c), r, r.uniform(-.2, .2)) for i in range(n)], .0007, .2)
    s.figured('dust', .020, -.13, .20, None, H * .62)
    if kind == 'coat': s.art(lambda d, kx, ky: D.crest(d, kx * 1.95, ky, W / 2 / 1.95, H * .215, .086, tup(cols[0])), .0012, .4); s.seam(x=W / 2).seam(x=W * .25).seam(x=W * .75)
    return s.done()


def bands(w, h, base, line, n=7, seed=0, dark=None, kind=None, sheen=None, slant=.035):
    """Wound cloth or lacquered rows: every band laps the next."""
    kind = kind or ('wrap' if (w, h) == (128, 256) else 'obi' if (w, h) == (512, 128) else 'plain'); s = Sheet(w, h, base, kind, seed, dark); r = s.r; Y = s.Y[:, None] / s.mh + slant * np.sin(s.X[None] / s.mw * TAU + seed) + .012 * np.sin(s.X[None] / s.mw * TAU * 3 + 1); f = (Y * n) % 1; s.H += (f - .5) * .0042 + D.noise(w, h, 7, n * 2, r, 2) * .0012; s.ink = np.clip(1 - np.minimum(f, 1 - f) * s.mh / n / .0022, 0, 1) * .8; s.C += (hexc(line) - s.C) * (np.clip(1 - np.abs(f - .5) / .10, 0, 1) * .55)[..., None]; s.C *= (1 + .10 * D.noise(w, h, 3, n, r, 2))[..., None]; return s.twill(.04).done(sheen=sheen)


def sash(base, cord, line, seed=3, mark=None, woven='silk'):
    """A woven belt with a twisted cord tied over it."""
    s = Sheet(512, 128, base, 'obi', seed).drape().twill(.05, 'basket').figured(woven, .024, -.16, .34); W, H = s.mw, s.mh
    def f(d, kx, ky):
        for y in (.10, .16, .84, .90): d.line([(0, H * y * ky), (W * kx, H * y * ky)], fill=tup(line), width=max(1, int(.0022 * ky)))
        for i in range(int(W / .036) + 1): x = i * .036; [d.polygon([((x + a) * kx, (H * (q + b)) * ky) for a, b in ((0, .0), (.012, .085), (.024, .0), (.012, -.085))], outline=tup(line), fill=None) for q in (.30, .70)]
    s.art(f, .0004, .2); s.art(lambda d, kx, ky: d.rectangle([0, H * .42 * ky, W * kx, H * .58 * ky], fill=tup(cord)), .0035, .3); s.art(lambda d, kx, ky: [d.line([(i * .011 * kx, H * .58 * ky), ((i + 1) * .011 * kx, H * .42 * ky)], fill=tup(int(cord), 255) if False else tuple(int(v * .55) for v in hexc(cord)) + (255,), width=max(1, int(.0022 * kx))) for i in range(int(W / .011) + 1)]); return s.done()


def muffler(base, dark, light, stripe, seed, end=False, tear=.08):
    s = Sheet(*((256, 512) if end else (512, 128)), base, 'strip' if end else 'scarf', seed, dark, light, **(dict(mw=.12, mh=.72) if end else {})).drape(1.25).twill(.05, 'basket')
    if end: s.grad(.45, .74, dark, .45, .02)
    if end and stripe: [s.band(y, y + .010, stripe, None, .25, .0006) for y in (.575, .600)]
    return s.tear(tear, seed).done() if end else s.done()


def ribbon(base, seed, dark=None, light=None, stripe=None, tear=.05):
    s = Sheet(128, 512, base, 'strip', seed, dark, light).drape().twill(.05)
    if stripe: s.band(.350, .358, stripe, None, .2, .0004); s.band(.366, .370, stripe, None, .2, .0004)
    return s.tear(tear, seed).done() if tear else s.done()


def tear(im, amount=.06, seed=0, edge=None):
    r = getattr(im, 'relief', None); a = np.asarray(im).astype(np.float32); s = Sheet(im.width, im.height, 0x808080, 'plain', seed); s.C = a[..., :3].copy(); s.A = a[..., 3].copy(); s.light = np.clip(a[..., :3].mean((0, 1)) * 1.4 + 20, 0, 255); s.tear(amount, seed, edge); o = Image.fromarray(np.concatenate([np.clip(s.C, 0, 255), s.A[..., None]], -1).astype(np.uint8), 'RGBA'); o.relief = r; return o


def hakama_cloth(base, dark, light, stripe, seed):
    s = Sheet(512, 512, base, 'hak', seed, dark, light).drape(); W, H = s.mw, s.mh; s.art(lambda d, kx, ky: [d.line([((i + .5) * .022 * kx, 0), ((i + .5) * .022 * kx, H * ky)], fill=tup(stripe, 120), width=max(1, int(.0022 * kx))) for i in range(int(W / .022))]); return s.twill(.03).done()


def hero_base(c, T, hair, streak, eyes=None):
    recolor(c, 'HAIR', lambda im: gradmap(im, hair, .12)); split_hair(c, lambda m, lo, hi: m[2] > .035 and .004 < m[0] < .062 and lo[1] < T.H + .115 and m[1] > T.H + .07, lambda im: gradmap(im, streak))
    if eyes: recolor(c, 'EyeIris', lambda im: gradmap(im, eyes, .25))


def swordsman(c, coat, sleeve, lapel, suit, hak, obi, wrap, shoes, scarf=None, scarf_t=None, hem=.40, obi_off=.03, coatkw={}, sash=None, bell=True):
    drop(c, 'Tops', 'Bottoms', 'Accessory'); T = Tailor(c); k = T.k; c.springs = [s for s in c.springs if s['kind'] == 'hair']
    T.undersuit('suit', suit, ('hips', 'spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'neck'), lim=lambda q: q[:, 1] < T.neck[1] + .034 * k); T.neckband('suit_rib', suit)
    T.hakama('hak', hak, hem=.36, puff=.062, ao=.92); T.limb_wrap('wrap_leg', wrap, None, .085, .39, off=.008); T.limb_wrap('wrap_arm', wrap, None, .35, .97, off=.007, arm=True)
    T.ring_band('obi', obi, T.hip[1] + .015 * k, T.hip[1] + .115 * k, off=obi_off)
    T.coat('coat', coat, hem=hem, off=.03, flare=.15, open=(.34, .62), cut='open', **coatkw); T.hide(); band = T.lapel('lapel', lapel, width=.036, lift=.005)
    if scarf is not None: q = band.pos[band.tris].mean(1); band.tris = band.tris[(q[:, 1] < T.neck[1] - .024 * k) & (q[:, 2] > T.cz)]  # beneath a scarf the band round the neck only pokes through
    T.sleeves('sleeve', sleeve, x0=-.02, x1=.70, drop=(.08, .20), off=.020, width=(.012, .040))
    if sash: T.strips('rib', sash, 'hips', [(.10 * k, T.hip[1] + .06 * k, T.cz + .13 * k), (.125 * k, T.hip[1] + .05 * k, T.cz + .10 * k)], [(.12, -1, .22), (.25, -1, .1)], .42, .055, taper=.25)
    if scarf is not None: T.scarf('scarf', scarf, scarf_t if scarf_t is not None else scarf)
    recolor(c, 'Shoes', lambda im: gradmap(im, shoes))
    if bell:
        Vb, Tb, uv = lathe([(0, .021), (.006, .021), (.012, .017), (.017, .008), (.0185, 0), (.0195, -.002), (.0185, -.004), (.016, -.012), (.009, -.018), (0, -.019)], 14); T.solid('bell', place(Vb, (.135 * k, T.hip[1] - .01 * k, T.cz + .115 * k), scale=1.15), Tb, Image.new('RGBA', (64, 64), (232, 178, 74, 255)), 'hips', 'metal')
    keep_leg = lambda q, d: ~(((d == 'leftUpperLeg') | (d == 'rightUpperLeg') | (d == 'hips')) | (np.isin(d, ('leftLowerLeg', 'rightLowerLeg')) & (q[:, 1] > .10 * k)) | (np.isin(d, ('leftLowerArm', 'rightLowerArm'))))
    T.cut_body(keep_leg); return T


def kaito():
    c = base('HairSample_Male'); T0 = Tailor(c)
    hero_base(c, T0, [(0, 0x0a0d1c), (.5, 0x1b2342), (1, 0x5a78b8)], [(0, 0x7fb4e6), (.4, 0xd6ecff), (1, 0xffffff)])
    N = (0x27325f, 0x0d1230, 0x4c62a8); coat = haori(*N, 0x2f86d0, 0xe2f8ff, 0x5aa6e8, 0xd6ecff, 4, n=9, tear=.055)
    swordsman(c, coat, sode(*N, 0x2f86d0, 0xe2f8ff, 8, n=5, tear=.04), cloth(512, 64, 0xd9e2f4, dark=0x8a97c0, seed=2), cloth(256, 256, 0x191b28, light=0x3a3f5c), hakama_cloth(0x1b2038, 0x0a0c1a, 0x3c4674, 0x39426c, 6), sash(0xeae2ce, 0xc4342f, 0x6a7ab0), bands(128, 256, 0xaab4cc, 0x7a86a6, 9, 2), [(0, 0x14141c), (1, 0x4a4a5c)],
              muffler(0xc8262e, 0x5c0c24, 0xff6a5c, None, 5), muffler(0xc8262e, 0x5c0c24, 0xff6a5c, 0xffd9a0, 7, True, .09), sash=ribbon(0xeae2ce, 9, 0x9a8f96, stripe=0xc4342f), coatkw=dict(hemvar=.02))
    return c, dict(lining=0x2e8fd0)



CR = Image.new
def flat(h, w=64, hh=64): return Image.new('RGBA', (w, hh), tuple(int(x) for x in hexc(h)) + (255,))


def itsuki(dark=False):
    c = base('Sakurada_Fumiriya'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x5a6278), (.45, 0xb9c4d6), (1, 0xffffff)] if not dark else [(0, 0x17121c), (.5, 0x8d8a9c), (1, 0xe8e6f2)], .05)); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x2a1004), (.5, 0xc4761a), (1, 0xffe08a)] if not dark else [(0, 0x2a0008), (.5, 0xc41a2a), (1, 0xff9a8a)], .2)); recolor(c, 'FaceBrow', lambda im: gradmap(im, [(0, 0x4a5064), (1, 0x6a7088)]))
    if not dark: N = (0xe4e8f1, 0x8791ba, 0xffffff); A = haori(*N, 0xd8c48c, 0xd89a26, 0xc9b98a, 0xc98f24, 14, n=7, tear=0, trim=0x262b44, edge=0xe2b04a, h=(.72, 1.2), size=(.08, .22), woven='steam', pattern=(.044, -.13, .34)); B = sode(*N, 0xd8c48c, 0xd89a26, 18, n=4, tear=0, cuff=0x262b44, edge=0xe2b04a, woven='steam', pattern=(.044, -.13, .34))
    else: N = (0x1d1626, 0x08050c, 0x4a3860); A = haori(*N, 0x7c1030, 0xff5a62, 0x5a1830, 0xd02a44, 14, n=11, tear=.13, crack=16); B = sode(*N, 0x7c1030, 0xff5a62, 18, n=6, tear=.12, crack=6)
    swordsman(c, A, B, cloth(512, 64, 0x2a2f46 if not dark else 0x7a1230, seed=2), cloth(256, 256, 0x1e2030, light=0x40455e), hakama_cloth(0x2c3350, 0x10142a, 0x5a68a0, 0x4a5684, 6) if not dark else hakama_cloth(0x17121f, 0x060408, 0x3a2c50, 0x4a1a30, 6), sash(0x23283e, 0xd8a640 if not dark else 0xd82444, 0x5a6490 if not dark else 0x5a2038), bands(128, 256, 0x343850, 0x1a1c2c, 9, 2), [(0, 0x14141c), (1, 0x4a4a5c)], sash=ribbon(0x23283e, 9, stripe=0xd8a640 if not dark else 0xd82444), bell=False, coatkw=dict(hemvar=.01 if not dark else .05))
    return c, dict(lining=0xc89038 if not dark else 0x8a1230)


def kagari():
    c = base('Darkness_Shibu'); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x2a0a04), (.5, 0xc83a1a), (1, 0xffc05a)], .15)); w = (0xf0ebe6, 0x9c8296, 0xffffff); F = [0xb81f1c, 0xee5a20, 0xffb43a, 0xfff0a0]
    T = swordsman(c, flames(1024, 1024, 'coat', *w, 24, F, 9), flames(512, 512, 'sleeve', *w, 28, F, 7, .42), cloth(512, 64, 0x33161e, seed=2), cloth(256, 256, 0x1e1820, light=0x46343f), hakama_cloth(0x2a1e2a, 0x0e080e, 0x5a4058, 0x4a2a34, 6), sash(0xa8281e, 0xf0c050, 0xe8a040), bands(128, 256, 0x342832, 0x180e16, 9, 2), [(0, 0x1a1014), (1, 0x5a3a3c)], sash=ribbon(0xa8281e, 9, stripe=0xf0c050, tear=0), bell=False, hem=.30, coatkw=dict(hemvar=.0))
    return c, dict(lining=0xb8281c)


def raincoat(sleeve=False):
    """Yellow oilcloth: welted seams, flap pockets, a white hem."""
    s = Sheet(512, 512, 0xf7bd22, 'sleeve', 33, 0xc26e14, 0xfff08a) if sleeve else Sheet(1024, 1024, 0xf7bd22, 'coat', 31, 0xc26e14, 0xfff08a, mw=1.3, mh=.62); s.drape(.85); s.sheen[:] = .42; W, H = s.mw, s.mh
    if sleeve: s.band(H * .90, H * .99, 0xffffff, 0xe0a018, .4); s.stitch(H * .88, 0xb06a10); s.seam(x=W / 2)
    else:
        s.band(H * .945, H * 1.0, 0xffffff, 0xe0a018, .4); s.stitch(H * .93, 0xb06a10)
        for x in (.14, .86): s.art(lambda d, kx, ky: (d.rounded_rectangle([(W * x - .055) * kx, H * .60 * ky, (W * x + .055) * kx, H * .80 * ky], .010 * kx, outline=tup(0xc67a12), width=max(1, int(.0024 * kx))), d.rounded_rectangle([(W * x - .060) * kx, H * .585 * ky, (W * x + .060) * kx, H * .655 * ky], .012 * kx, fill=tup(0xffcb3a), outline=tup(0xc67a12), width=max(1, int(.0024 * kx)))), .0016, .5)
        for y in (.14, .30, .46): s.art(lambda d, kx, ky: d.rounded_rectangle([.012 * kx, (H * y - .008) * ky, .040 * kx, (H * y + .008) * ky], .006 * kx, fill=tup(0x8a4a1c)), .004, .5)
        s.seam(x=W / 2).seam(x=W * .27).seam(x=W * .73).seam(y=H * .11); s.stitch(H * .13, 0xc67a12)
    return s.done()


def bobbles(c, T, at, r=.0165):
    """Hair ties of a small girl: two glossy red beads on each side, held by a dark elastic. `at`: where a tie sits, the head's middle is (0, at.y - .07, 0)."""
    im = Image.new('RGBA', (256, 128), tup(0xe02430)); d = ImageDraw.Draw(im); d.rectangle([0, 84, 256, 128], fill=tup(0xb4101e)); d.rectangle([0, 104, 256, 128], fill=tup(0x8a0a18)); [(d.ellipse([x, 22, x + 38, 50], fill=tup(0xfff4f0)), d.ellipse([x + 44, 44, x + 56, 54], fill=tup(0xffd0cc))) for x in (72, 200)]; im = im.resize((128, 64), Image.LANCZOS)
    a = np.linspace(0, np.pi, 13); Vb, Tb, Ub = lathe([(max(1e-4, np.sin(x)) * r, np.cos(x) * r) for x in a], 22); Vt, Tt, _ = lathe([(max(1e-4, np.sin(x)) * r * .62, np.cos(x) * r * .5) for x in a[::2]], 12)
    for i, p in enumerate(at):
        sg = 1 if p[0] > 0 else -1; n = np.array([sg * .72, .69, .06]); n /= np.linalg.norm(n); f = np.array([0, -.10, 1.]); f -= n * (f @ n); f /= np.linalg.norm(f); T.solid(f'bob{i}t', place(Vt, p + n * .003), Tt, flat(0x5a1420), 'head', 'cloth', outline=.4)
        for j in (-1, 1): T.solid(f'bob{i}{j + 1}', place(Vb, p + n * .010 + f * j * r * .93 + np.array([0, -.003, 0]) * (j < 0), rot=[('y', -.55 + .3 * (sg < 0))]), Tb, im, 'head', 'leather', uv=Ub, outline=.75)


def hina():
    c = base('Vivi', 1.); q = [p for p in c.parts if 'HAIR_03' in p.name][0].pos; tie = [np.asarray(q[q[:, 0] * s > 0].mean(0), float) for s in (1, -1)]; drop(c, 'HAIR_03'); recolor(c, 'Tops', lambda im: gradmap(im, [(0, 0x3a4a78), (.5, 0xb8c6e6), (1, 0xffffff)], .12)); recolor(c, 'Shoes', lambda im: gradmap(im, [(0, 0x7a1a14), (1, 0xff6a4a)])); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x0a1a3a), (.5, 0x3a86d8), (1, 0xc8f0ff)], .2)); T = Tailor(c, ('Tops',)); y = raincoat()
    T.undersuit('tights', cloth(256, 256, 0x2c3a68, dark=0x1a2446), ('hips', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg'), off=.003)
    T.coat('coat', y, hem=.62, off=.022, flare=.13, open=(.05, .34), hipout=.05, fold=.010, chains=7, joints=3, cut='shut', rise=.026); T.under(); c.springs = [q for q in c.springs if 'Sleeve' not in q['bones'][0]]; T.lapel('lapel', cloth(512, 64, 0xffffff, dark=0xb0b8d8), width=.034, lift=.004); T.sleeves('sleeve', raincoat(True), x0=-.02, x1=.80, drop=(.05, .07), off=.018, width=(.006, .016), chain=False, bend=.17)
    Vb, Tb, uv = lathe([(0, .021), (.006, .021), (.012, .017), (.017, .008), (.0185, 0), (.0195, -.002), (.0185, -.004), (.016, -.012), (.009, -.018), (0, -.019)], 14); T.solid('bell', place(Vb, (0, T.neck[1] - .035, T.neck[2] + .085), scale=.8), Tb, flat(0xe8b24a), 'upperChest', 'metal'); bobbles(c, T, tie)
    reshape(c, scale=.80, stretch=dict(leftUpperLeg=.92, rightUpperLeg=.92, leftLowerLeg=.92, rightLowerLeg=.92)); return c, dict(lining=0xffd860)


def rain_cloth(w, h, top, bottom, seed, blossom, kind='coat', n=170):
    """A robe the colour of a wet evening: rain ruled down it, rings on dark water, hydrangeas heavy at the hem."""
    s = Sheet(w, h, top, kind, seed, None, 0x6a7cc0, **(dict(mw=1.35, mh=1.35) if kind == 'coat' else dict(mw=.9, mh=.42))).drape(); W, H = s.mw, s.mh; r = np.random.default_rng(seed); q = kind == 'coat'; s.grad(H * .22, H * .95, bottom, 1., .04, 1.2).twill(.03).figured('waves', .075, .13, .24)
    def rain(d, kx, ky):
        for _ in range(n): x, y, L = r.uniform(0, W), r.uniform(-.1, H), r.uniform(.03, .11); D.path(d, [(x, y), (x - L * .10, y + L)], kx, ky, [.0008, .0026], tup(0xd6ecff, int(r.uniform(90, 210))))
    def rings(d, kx, ky):
        for _ in range(12 if q else 5):
            x, y, R = r.uniform(0, W), H * r.uniform(.62, .98), r.uniform(.03, .075)
            for k in (1, .66, .34): d.ellipse([(x - R * k) * kx, (y - R * k * .42) * ky, (x + R * k) * kx, (y + R * k * .42) * ky], outline=tup(0xbfe4ff, 170), width=max(1, int(.0022 * kx)))
    s.art(rain, .0003, .3).art(rings, .0004, .3)
    if blossom: s.art(lambda d, kx, ky: [D.hydrangea(d, kx, ky, (i + .5 + r.uniform(-.3, .3)) / m * W, H * (1 - r.uniform(.02, .30) if i % 3 else 1 - r.uniform(.30, .52)), r.uniform(.040, .070), blossom, r, tup(0x2c6a78)) for m in ((13 if q else 7),) for i in range(m)], .0012, .25)
    return s.seam(x=W / 2).tear(.045, seed).done() if q else s.tear(.045, seed).done()


def leaf_cloth(w, h, a, b, seed, kind='coat'):
    """A dancer's robe: a gold river through falling maple."""
    s = Sheet(w, h, a, kind, seed, 0xa88a9c, 0xffffff, **(dict(mw=1.35, mh=1.35) if kind == 'coat' else dict(mw=.9, mh=.42))).drape(); W, H = s.mw, s.mh; r = np.random.default_rng(seed); q = kind == 'coat'; s.grad(H * .30, H * .92, b, 1., .05, 1.3).twill(.03).figured('silk', .050, -.09, .26)
    def river(d, kx, ky):
        for i in range(9): t = np.linspace(0, 1, 90); y = H * (.60 + .025 * i) + .055 * np.sin(t * TAU + 1) + .016 * np.sin(t * TAU * 3 + i * .5); D.path(d, np.stack([t * W, y], 1), kx, ky, .0034 * (1 + .8 * np.sin(t * TAU * 2 + i)), tup(0xffd878, 230))
    s.art(river, .0007, .6)
    def leaves(d, kx, ky):
        for i in range(40 if q else 16): x, y = r.uniform(0, W), H * (1 - r.uniform(0, .86) ** 1.4); c = [0xf6b23a, 0xffd97a, 0xb81e1a, 0xf0702a, 0xfff0d8][int(r.integers(5))]; D.maple(d, kx, ky, x, y, r.uniform(.026, .058), r.uniform(0, TAU), tup(c), tuple(int(v * .62) for v in hexc(c)) + (255,))
    s.art(leaves, .0009, .3)
    return s.seam(x=W / 2).done() if q else s.band(H * .955, H * 1.0, 0xe8b23a, 0xfff0c0, .6).done()


def robe(c, img, simg, lap, obi, under=0xf6f4fa, hem=.05, flare=.10, sdrop=(.10, .44), sx=.86, obiw=(.0, .16), bow=None, extra=(), fold=.012, back=.5, chains=10):
    drop(c, 'Tops', 'Bottoms', 'Accessory'); T = Tailor(c, extra); k = T.k; c.springs = [s for s in c.springs if s['kind'] == 'hair']
    T.undersuit('suit', cloth(256, 256, 0xe8e4ee), ('hips', 'spine', 'chest', 'upperChest', 'leftUpperArm', 'rightUpperArm', 'leftShoulder', 'rightShoulder'), lim=lambda q: q[:, 1] < T.neck[1] - .035 * k)
    T.coat('coat', img, hem=hem, off=.020, flare=flare, wrap=True, rows=38, cols=64, fold=fold, chains=chains, joints=5, hipout=.015, back=back, stiff=.25, cut='v'); T.hide(); T.ring_band('obi', obi, T.hip[1] + obiw[0] * k, T.hip[1] + obiw[1] * k, off=.036, rows=6)
    T.eri('lapel2', cloth(512, 64, under, dark=0xb4b4d4), width=.042, lift=.002, upto=14, shift=-.011, nape=.2); T.eri('lapel', lap, width=.044, lift=.0075, upto=15); T.sleeves('sleeve', simg, x0=-.02, x1=sx, drop=sdrop, off=.016, width=(.010, .030), joints=4)
    if bow is not None: r = (0, T.hip[1] + .11 * k, T.cz - .165 * k); T.strips('rib', bow, 'spine', [(.05 * k, r[1], r[2]), (-.05 * k, r[1], r[2]), (.10 * k, r[1] + .02, r[2]), (-.10 * k, r[1] + .02, r[2])], [(.12, -1, -.3), (-.12, -1, -.3), (.9, -.5, -.5), (-.9, -.5, -.5)], .55, .11, taper=.2)
    T.limb_wrap('wrap_leg', bands(128, 256, 0xeceaf4, 0xc4c2d8, 7, 2), None, .06, .50, off=.007); T.cut_body(lambda q, d: ~np.isin(d, ('leftUpperLeg', 'rightUpperLeg', 'hips', 'leftLowerLeg', 'rightLowerLeg'))); return T


def shigure():
    c = base('Sendagaya_Shino'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x05070f), (.6, 0x16223c), (1, 0x5c86b0)], .1)); recolor(c, 'HairBack', lambda im: gradmap(im, [(0, 0x05070f), (1, 0x16223c)])); recolor(c, '_Body_', lambda im: gradmap(im, [(0, 0x6a7490), (.5, 0xb8c4d6), (1, 0xe6eef6)], .12)); recolor(c, '_Face_', lambda im: gradmap(im, [(0, 0x5a6484), (.4, 0xb0bed2), (1, 0xe8f0f8)], .25)); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x1a4a6a), (.5, 0x8ad8f0), (1, 0xffffff)]))
    B = [0x93a8f2, 0xc0a8f4, 0x74c0f0, 0xe2e4ff]; T = robe(c, rain_cloth(1024, 1024, 0x1f2852, 0x4f86ba, 41, B), rain_cloth(512, 512, 0x1f2852, 0x4f86ba, 43, B, 'sleeve', 70), cloth(512, 64, 0xe0e6f8, dark=0x8a94c4), sash(0x8290d0, 0xf2f4ff, 0xc8d4ff, 4, woven='waves'), bow=ribbon(0x8290d0, 3, stripe=0xf2f4ff, tear=.07), back=.9)
    return c, dict(lining=0x8a94d8)


def tsubaki():
    c = base('HairSample_Female'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x9a8aa0), (.4, 0xe2d8e6), (1, 0xffffff)], .03)); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x3a1002), (.5, 0xe08a1a), (1, 0xfff09a)], .15)); recolor(c, 'FaceBrow', lambda im: gradmap(im, [(0, 0x8a4040), (1, 0xb06060)]))
    robe(c, leaf_cloth(1024, 1024, 0xf6f0ea, 0xcf2a1e, 51), leaf_cloth(512, 512, 0xf6f0ea, 0xcf2a1e, 53, 'sleeve'), cloth(512, 64, 0xc8281c, light=0xff8a5a), sash(0xe6ac34, 0xb81e1a, 0xfff2c8, 3), bow=ribbon(0xd02c1e, 3, light=0xff8a5a, stripe=0xffd878, tear=0), sdrop=(.09, .40), back=.3, flare=.16)
    return c, dict(lining=0xf2b63a)


def uniform(navy, gold, sleeve=False):
    """A railwayman's coat: two rows of brass, piped edges, a strap at the back."""
    s = Sheet(512, 512, navy, 'sleeve', 63, 0x090d24, 0x4a62b0).drape(.8) if sleeve else Sheet(1024, 1024, navy, 'coat', 61, 0x090d24, 0x4a62b0, mw=1.35, mh=1.14).drape(.8); s.figured('wool', .030, .13, .05); W, H = s.mw, s.mh; G2 = 0xfff2c0
    def button(d, kx, ky, x, y, R=.0125, ax=1.25): d.ellipse([(x - R * ax) * kx, (y - R) * ky, (x + R * ax) * kx, (y + R) * ky], fill=tup(0x6a4a18)); d.ellipse([(x - R * .88 * ax) * kx, (y - R * .92) * ky, (x + R * .88 * ax) * kx, (y + R * .84) * ky], fill=tup(gold)); d.ellipse([(x - R * .55 * ax) * kx, (y - R * .62) * ky, (x + R * .05 * ax) * kx, (y - R * .05) * ky], fill=tup(G2))
    if sleeve: s.band(H * .815, H * .845, gold, 0x7a5a20, .7); s.band(H * .875, H * .890, gold, 0x7a5a20, .7); s.seam(x=W / 2); s.art(lambda d, kx, ky: [button(d, kx, ky, W * .62, H * y, .008, 1.) for y in (.76, .70, .64)], .003, .9); return s.done()
    s.seam(x=W / 2).seam(x=W * .26).seam(x=W * .74).seam(y=H * .16).seam(x=.10); s.stitch(H * .172, 0x5a72b8); s.stitch(0, 0x5a72b8, x=.106); s.band(H * .958, H * .976, gold, 0x7a5a20, .7)
    s.art(lambda d, kx, ky: d.rectangle([W * .40 * kx, H * .345 * ky, W * .60 * kx, H * .385 * ky], fill=tup(0x26346a), outline=tup(0x0b1028), width=max(1, int(.003 * kx))), .003, .2); s.art(lambda d, kx, ky: [button(d, kx, ky, x * W, H * .365) for x in (.42, .58)] + [button(d, kx, ky, x, H * y) for x in (.052, W - .052) for y in (.10, .18, .26, .34, .42)], .004, .9)
    for x in (.17, .83): s.art(lambda d, kx, ky: d.rounded_rectangle([(W * x - .070) * kx, H * .52 * ky, (W * x + .070) * kx, H * .565 * ky], .008 * kx, fill=tup(0x23306a), outline=tup(0x0b1028), width=max(1, int(.003 * kx))), .003, .15)
    return s.done()


def piped(navy, gold, tabs=False, w=512, h=64):
    """A strip of uniform cloth with a gold cord along its edges; tabs adds the two brass wheels of a soldier's collar."""
    im = cloth(w, h, navy, dark=0x0c1130, light=0x46609c); d = ImageDraw.Draw(im)
    for y in ((.10,) if tabs else (.10, .90)): d.rectangle([0, (y - .055) * h, w, (y + .055) * h], fill=tup(0x6a4a18)); d.rectangle([0, (y - .040) * h, w, (y + .030) * h], fill=tup(gold)); d.rectangle([0, (y - .034) * h, w, (y - .012) * h], fill=tup(0xfff2c0))
    if tabs:
        for x in (.075, .925): r = .24 * h; cx, cy = x * w, .54 * h; d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=tup(0x6a4a18)); r *= .86; d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=tup(gold)); r *= .56; d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=tup(0x8a6420)); r *= .5; d.ellipse([cx - r, cy - r * 1.1, cx + r * .8, cy + r * .7], fill=tup(0xfff2c0))
    return im


def shoulder_board(navy, gold, w=128, h=256):
    im = cloth(w, h, navy, dark=0x0c1130, light=0x46609c); d = ImageDraw.Draw(im); d.rectangle([3, 3, w - 4, h - 4], outline=tup(0x6a4a18), width=15); d.rectangle([5, 5, w - 6, h - 6], outline=tup(gold), width=10); d.rectangle([7, 7, w - 8, h - 8], outline=tup(0xfff2c0), width=2)
    for y in (.70, .80): d.rectangle([14, (y - .022) * h, w - 15, (y + .022) * h], fill=tup(gold)); d.rectangle([14, (y - .018) * h, w - 15, (y - .004) * h], fill=tup(0xfff2c0))
    d.ellipse([w * .32, h * .14, w * .68, h * .32], fill=tup(0x6a4a18)); d.ellipse([w * .35, h * .15, w * .65, h * .30], fill=tup(gold)); d.ellipse([w * .40, h * .165, w * .54, h * .23], fill=tup(0xfff2c0)); return im


def cap_top(navy):
    """The crown of the cap: eight panels of wool, a button, a corded edge."""
    s = Sheet(512, 256, navy, 'plain', 66, 0x090d24, 0x4a62b0, mw=.80, mh=.40); s.figured('wool', .020, .12, .05); s.C *= (1 + .10 * D.noise(512, 256, 8, 2, s.r, 2))[..., None]
    for i in range(8): s.seam(x=s.mw * (i + .5) / 8, d=.0012)
    for y, d in ((.030, .002), (.36, .0016), (.60, .0016)): s.seam(y=s.mh * y, d=d)
    s.stitch(s.mh * .33, 0x5a72b8); s.stitch(s.mh * .63, 0x5a72b8); return s.done()


def cap_band(gold):
    """Braid round the cap: two twisted cords, and a flat plait running between them."""
    s = Sheet(1024, 96, 0x6e4a14, 'plain', 67, 0x3c2408, 0xfff2c0, mw=.76, mh=.030); W, H = s.mw, s.mh; X, Y = s.X[None], s.Y[:, None]; g, lt, dk = hexc(gold), hexc(0xfff0b4), hexc(0x7a5012)
    def strands(y0, hw, pitch, turn, plait=False):
        n = round(W / pitch); v = (Y - y0) / hw; on = np.clip((1 - np.abs(v)) * hw / .0007 + .5, 0, 1); ph = X * n / W + (np.abs(v) * turn if plait else np.sin(np.clip(v, -1, 1) * 1.35) * turn); q = np.abs(ph % 1 - .5) * 2; body = np.sqrt(np.clip(1 - v * v, 0, 1)); hi = np.clip(1 - np.abs(v + .30) / .34, 0, 1) * np.clip(1 - q / .62, 0, 1); C = dk + (g - dk) * (smooth(1.02, .55, q) * (.45 + .55 * body))[..., None]; C = C + (lt - C) * (hi * .9)[..., None]; s.C += (C - s.C) * on[..., None]; s.ink = np.maximum(s.ink, np.broadcast_to(on * smooth(.80, 1.0, q) * .55, s.ink.shape))
    strands(H * .23, H * .165, .0105, .95); strands(H * .77, H * .165, .0105, -.95); strands(H * .50, H * .070, .0085, .8, True)
    for y in (.055, .405, .595, .945): s.ink = np.maximum(s.ink, np.exp(-((s.Y - H * y) / .0007) ** 2)[:, None])
    return s.done(sheen=.5)

def cap_peak():
    """Lacquered leather, stitched along its edge, with a bound rim."""
    s = Sheet(256, 128, 0x12151f, 'plain', 68, 0x05060a, 0x5a6a92, mw=.30, mh=.060); H = s.mh; s.C *= (1 + .25 * D.noise(256, 128, 5, 3, s.r, 3))[..., None]; s.C += (hexc(0x3c4a70) - s.C) * (np.exp(-((s.Y / H - .42 - .10 * np.cos((s.X / s.mw - .5) * 3)[:, None].mean()) / .10) ** 2) * .55)[:, None, None]; s.stitch(H * .80, 0xd8b45a, .0035); s.band(H * .90, H * 1.0, 0x2a3250, None, .6); s.ink = np.maximum(s.ink, np.exp(-((s.Y - H * .885) / .0012) ** 2)[:, None]); return s.done(sheen=.7)


def medal(gold):
    """The line's badge: a wheel with a falling drop at its hub."""
    s = Sheet(128, 128, gold, 'plain', 69, 0x6a4412, 0xfff2c0, mw=.0424, mh=.0424); c = s.mw / 2
    def f(d, kx, ky):
        E = lambda r, col: d.ellipse([(c - r) * kx, (c - r) * ky, (c + r) * kx, (c + r) * ky], fill=col); E(.0165, tup(0x7a5216)); E(.0150, tup(0xf4cf6e)); E(.0118, tup(0x7a5216))
        for i in range(8): a = i * TAU / 8 + TAU / 16; D.path(d, [(c + np.cos(a) * .004, c + np.sin(a) * .004), (c + np.cos(a) * .0135, c + np.sin(a) * .0135)], kx, ky, .0022, tup(0xf4cf6e))
        E(.0078, tup(0x7a5216)); d.polygon([(x * kx, y * ky) for x, y in D.drop_shape(c, c, .0066)], fill=tup(0xfff6d0))
    s.art(f, .0010, .9); return s.done(sheen=.7)


def conductor(c, hem=.30, cap=True, off=.024):
    k0 = None; navy, gold = 0x1b2650, 0xe0b048; im, s = uniform(navy, gold), uniform(navy, gold, True)
    drop(c, 'Tops', 'Bottoms', 'Accessory'); T = Tailor(c); k = T.k; c.springs = [q for q in c.springs if q['kind'] == 'hair']; T.undersuit('suit', cloth(256, 256, 0xf0ece4), ('hips', 'spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm'), lim=lambda q: q[:, 1] < T.neck[1] + .01 * k)
    T.hakama('hak', hakama_cloth(0x1a1f38, 0x080a18, 0x3c4674, 0x222848, 6), hem=.30, puff=.02, off=.012, ao=.85); T.coat('coat', im, hem=hem, off=off, flare=.15, open=(.018, .42), fold=.010, joints=4, stiff=.5, cut='shut', rise=.022); T.hide(); T.lapel('lapel', piped(navy, gold), width=.026, lift=.003, upto=None); T.stand('collar', piped(navy, gold, tabs=True, w=1024, h=128)); T.sleeves('sleeve', s, x0=-.02, x1=.93, drop=(.05, .055), off=.016, width=(.004, .014), chain=False); T.ring_band('obi', bands(512, 128, 0x3a2414, gold, 1, 3), T.hip[1] + .055 * k, T.hip[1] + .095 * k, off=.036, region='leather')
    T.boards('board', shoulder_board(navy, gold))
    if cap:
        top = max(p.pos[:, 1].max() for p in c.parts if p.region == REGION['hair'] and 'coat' not in p.name); hd = c.bp('head'); y = hd[1] + .166 * k
        Vc, Tc, Uc = lathe([(0, .0875), (.012, .0865), (.013, .0845), (.10, .0815), (.138, .069), (.1455, .061), (.1475, .0575), (.146, .052), (.118, .030), (.114, .0), (.112, -.014), (.09, -.012)], 40); T.solid('capx', place(Vc, (hd[0], y, hd[2] + .012 * k), rot=[('x', -.12)], scale=k * 1.10), Tc, cap_top(navy), 'head', 'cloth', uv=Uc)
        Vb, Tb, Ub = lathe([(.1145, .030), (.1205, .0285), (.1215, .026), (.1205, .0145), (.1215, .003), (.1205, .0005), (.1145, -.001)], 40); T.solid('capb', place(Vb, (hd[0], y, hd[2] + .012 * k), rot=[('x', -.12)], scale=k * 1.10), Tb, cap_band(gold), 'head', 'metal', uv=Ub); P, Tr = visor(cols=25); g = np.stack(np.meshgrid(np.linspace(0, 1, 25), (0, .5, 1)), -1).reshape(-1, 2); T.solid('capr', place(P, (hd[0], y + .002 * k, hd[2] + .012 * k), rot=[('x', -.12)], scale=k * 1.10), Tr, cap_peak(), 'head', 'leather', uv=np.concatenate([g, g * [1, .02]]))
        Ve, Te, _ = lathe([(0, .0075), (.010, .0072), (.0165, .0060), (.0172, .0074), (.0200, .0070), (.0212, .0040), (.0205, -.004), (0, -.004)], 26); T.solid('capm', place(Ve, (hd[0], y + .045 * k, hd[2] + .152 * k), rot=[('x', 1.2)], scale=k), Te, medal(gold), 'head', 'metal', uv=np.stack([.5 + Ve[:, 0] / .0424, .5 + Ve[:, 2] / .0424], 1))
    T.cut_body(lambda q, d: ~(np.isin(d, ('leftUpperLeg', 'rightUpperLeg', 'hips', 'leftLowerArm', 'rightLowerArm')) | (np.isin(d, ('leftLowerLeg', 'rightLowerLeg')) & (q[:, 1] > .34 * T.hip[1])))); return T


def mio():
    c = base('Victoria_Rubin', .9); drop(c, 'HAIR_03')  # two flat green slats
    recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x0a1440), (.5, 0x4a7ae0), (1, 0xd8f0ff)], .3)); recolor(c, 'Shoes', lambda im: gradmap(im, [(0, 0x14141c), (1, 0x5a5a70)])); conductor(c, off=.030); return c, dict(lining=0xb83a4a)


def father():
    c = base('Sakurada_Fumiriya'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x12131c), (.6, 0x2e3448), (1, 0x7a86a4)], .08)); conductor(c, hem=.32); return c, dict(lining=0x2a3050)


def haru():
    c = base('HairSample_Male'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x120c0a), (1, 0x6a4a38)], .05)); recolor(c, 'Tops', lambda im: gradmap(im, [(0, 0x2a5048), (.5, 0x5a9a86), (1, 0xb8e0d0)], .05)); recolor(c, 'Shoes', lambda im: gradmap(im, [(0, 0x7a5a10), (1, 0xf0c040)])); reshape(c, scale=.78, stretch=dict(leftUpperLeg=.9, rightUpperLeg=.9, leftLowerLeg=.9, rightLowerLeg=.9)); return c, {}


def kaito_young():
    c = base('HairSample_Male'); T = Tailor(c); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x0a0d1c), (.5, 0x1b2342), (1, 0x5a78b8)], .12)); recolor(c, 'Tops', lambda im: gradmap(im, [(0, 0x1a2448), (.5, 0x4a68a8), (1, 0xb8ccf0)], .05)); reshape(c, scale=.92); return c, {}


def cracks(im, base_stops, glow, seed, n=26, w=.004):
    """Glowing fissures; base_stops None keeps the cloth as it is, otherwise hard muscle or lacquer is painted under them."""
    W, H = im.size; r = np.random.default_rng(seed)
    if base_stops is None: s = Sheet(W, H, 0x808080, 'suit', seed); a = np.asarray(im).astype(np.float32); s.C = a[..., :3].copy(); s.drape(1.)
    else:
        a = np.asarray(gradmap(im, base_stops, .0)).astype(np.float32); s = Sheet(W, H, base_stops[0][1], 'suit', seed); nn = D.noise(W, H, 9, 9, r, 4); s.C = hexc(base_stops[0][1]) + (hexc(base_stops[-1][1]) - hexc(base_stops[0][1])) * np.clip(nn * .55 + .5, 0, 1)[..., None]; s.dark = s.C.mean((0, 1)) * .4; s.light = np.clip(s.C.mean((0, 1)) * 1.9 + 18, 0, 255); s.base = s.C.mean((0, 1)); s.H = nn * .0052 + D.noise(W, H, 34, 34, r, 2) * .0012; s.sheen[:] = .3
    s.art(lambda d, kx, ky: [D.lightning(d, kx, ky, r.uniform(0, s.mw), r.uniform(0, s.mh), s.mw * r.uniform(.06, .2), r.uniform(0, TAU), s.mw * w * 2.4, tup(glow), r) for _ in range(n)], -.0016, .2); return s.done()


def kokurai():
    c = base('HairSample_Male'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x8fa4c8), (.4, 0xe4eefc), (1, 0xffffff)], .02)); sk = [(0, 0x05060c), (.6, 0x10131f), (1, 0x1e2436)]; recolor(c, '_Body_', lambda im: cracks(im, sk, 0x9fe8ff, 3, 60)); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x9fe8ff), (1, 0xffffff)])); recolor(c, 'EyeWhite', lambda im: gradmap(im, [(0, 0x05060c), (1, 0x10131f)])); recolor(c, 'FaceBrow', lambda im: gradmap(im, [(0, 0xcfe4ff), (1, 0xffffff)])); recolor(c, 'Mouth', lambda im: gradmap(im, [(0, 0x203050), (1, 0x9fe8ff)]))
    def face(im):
        im = gradmap(im, sk); d = ImageDraw.Draw(im); r = np.random.default_rng(8); W, H = im.size
        for x, y, a, L in ((.33, .60, 1.7, .22), (.67, .60, 1.45, .20), (.27, .42, -1.9, .16), (.72, .40, -1.3, .2), (.62, .62, 1.9, .12)): bolt(d, W * x, H * y, W * L, a, W * .010, (170, 236, 255, 255), r)
        return im
    recolor(c, '_Face_', face)
    N = (0x11131f, 0x030409, 0x333c5c)
    swordsman(c, haori(*N, 0x1f4a80, 0xe6faff, 0x2a4a78, 0x9fdcff, 74, n=13, tear=.20, crack=26, size=(.14, .46)), sode(*N, 0x1f4a80, 0xe6faff, 78, n=8, tear=.18, crack=9), cloth(512, 64, 0xa8ccec, dark=0x4a6a98), cracks(cloth(256, 256, 0x0c0e17), None, 0x9fe8ff, 5, 20), hakama_cloth(0x0f111d, 0x030409, 0x2c3450, 0x24304e, 6), sash(0x232c46, 0xb8ecff, 0x5a80b0), bands(128, 256, 0x141826, 0x9fe8ff, 5, 2), [(0, 0x05060c), (1, 0x20243a)], muffler(0xe4eefa, 0x6a80b0, 0xffffff, None, 5), muffler(0xe4eefa, 0x5a70a8, 0xffffff, 0x6ab8f0, 7, True, .18), sash=ribbon(0x232c46, 9, stripe=0xb8ecff, tear=.18), coatkw=dict(hemvar=.06))
    return c, dict(lining=0x4aa8e8)


def paper(w, h, ink, seed, kind):
    """The paper over a husk's face: creased, water-stained, one thing written on it in a hurry."""
    s = Sheet(w, h, 0xece2ca, 'plain', seed, 0xa08a68, 0xfffaea, mw=.155, mh=.27); r = np.random.default_rng(seed); W, H = s.mw, s.mh
    for y in (.33, .66): s.H -= np.exp(-((s.Y - H * y) / .0016) ** 2)[:, None] * .0012
    s.H -= np.exp(-((s.X - W * .5) / .0016) ** 2)[None] * .0010; s.H += D.noise(w, h, 5, 8, r, 4) * .0016; st = np.clip(D.noise(w, h, 2, 3, r, 4) * 2.2 - .5, 0, 1); s.C += (hexc(0xb09468) - s.C) * (st * .45)[..., None]; s.grad(H * .7, H * 1.05, 0x8a7458, .55, .05)
    def f(d, kx, ky):
        c = tup(ink); P = lambda pts, wd: D.path(d, np.array(pts) * [W, H], kx, ky, np.array(wd) * W, c); b = lambda n: .5 + .5 * np.sin(np.linspace(.2, np.pi, n))
        if kind == 'eye':
            t = np.linspace(-.3, TAU - .1, 60); P(np.stack([.5 + np.cos(t) * .36, .45 + np.sin(t) * .155], 1), .075 * (.55 + .45 * np.sin(t * .5 + .6))); d.ellipse([W * .37 * kx, H * .375 * ky, W * .63 * kx, H * .525 * ky], fill=c); d.ellipse([W * .42 * kx, H * .395 * ky, W * .50 * kx, H * .432 * ky], fill=tup(0xece2ca))
            for q in range(5): x = .20 + .15 * q; P([(x, .655), (x + .012, .72), (x + .004, .76 + .05 * (q * 7 % 3))], [.045, .03, .004])
        if kind == 'tear':
            for x, y in ((.28, .80), (.72, .68)): P([(x, .33), (x + .01, .5), (x + .02, y - .06), (x + .015, y)], [.085, .06, .075, .004])
            P([(.14, .325), (.27, .29), (.43, .34)], [.01, .07, .02]); P([(.57, .34), (.73, .29), (.86, .325)], [.02, .07, .01]); P([(.38, .84), (.5, .80), (.62, .845)], [.01, .05, .008])
        if kind == 'spiral': t = np.linspace(0, 6 * np.pi, 140); P(np.stack([.5 + np.cos(t) * t * .0205, .47 + np.sin(t) * t * .0205 * W / H * 1.05], 1), .075 * (1 - t / t[-1] * .75))
        for q in range(7): P([(.09 + r.uniform(-.01, .01), .80 + q * .026), (.09 + r.uniform(.03, .07), .80 + q * .026 + r.uniform(-.01, .01))], [.022, .006])
        d.rectangle([W * .74 * kx, H * .82 * ky, W * .90 * kx, H * .915 * ky], outline=tup(0xb8281c), width=max(1, int(W * .02 * kx))); P([(.78, .845), (.86, .89)], [.02, .012])
    return s.art(f).tear(.05, seed).done()


def rags(kind, tone, hemc, seed, tear_amt):
    """A robe rained on for a hundred years: stains climbing from the hem, patches sewn on in the wrong thread."""
    q = kind == 'coat'; s = Sheet(*((1024, 1024) if q else (512, 512)), tone, kind, seed, hemc, None, **(dict(mw=1.35, mh=1.0) if q else {})).drape(1.35); W, H = s.mw, s.mh; r = np.random.default_rng(seed); s.grad(H * .35, H * 1.0, hemc, .85, .10, 1.1); st = np.clip(D.noise(s.w, s.h, 5, 5, r, 4) * 1.8 - .3, 0, 1); s.C *= (1 - .30 * st)[..., None]
    def patch(d, kx, ky):
        for _ in range(9 if q else 4):
            x, y, a, b = r.uniform(0, W), r.uniform(.1, .7) * H, r.uniform(.04, .09), r.uniform(.04, .08); t = r.uniform(-.3, .3); R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]); c = np.clip(hexc(tone) * r.uniform(.75, 1.5) + r.uniform(-12, 14, 3), 0, 255); Q = np.array([(-a, -b), (a, -b * .9), (a * .9, b), (-a, b * .95)]) @ R.T + [x, y]; d.polygon([(p[0] * kx, p[1] * ky) for p in Q], fill=tuple(int(v) for v in c) + (255,))
            for i in range(4):
                p0, p1 = Q[i], Q[(i + 1) % 4]; m = int(np.hypot(*(p1 - p0)) / .013); nn = np.array([-(p1 - p0)[1], (p1 - p0)[0]]); nn = nn / (np.hypot(*nn) + 1e-9) * .0055
                for j in range(m): o = p0 + (p1 - p0) * (j + .5) / m; D.path(d, [o - nn, o + nn], kx, ky, .0024, tup(0xc9bda0, 230))
    return s.art(patch, .0014).seam(x=W / 2).twill(.07, 'basket').tear(tear_amt, seed, None, .5).done()


def rope(base, dark, n, seed):
    s = Sheet(512, 128, base, 'obi', seed, dark); u = s.X[None] / .034; f = ((s.Y[:, None] / s.mh * n) % 1); a = ((u + f * .9) % 1); s.H += (np.sin(f * np.pi) * .009 + np.sin(a * np.pi) ** .7 * .004); s.ink = np.clip(1 - np.minimum(a, 1 - a) / .10, 0, 1) * .7 + np.clip(1 - np.minimum(f, 1 - f) / .10, 0, 1); s.C *= (1 + .22 * D.noise(512, 128, 60, 30, s.r, 2))[..., None]; return s.done()


def straw(base, dark, seed):
    """A sedge hat: v runs from the crown out to the brim."""
    s = Sheet(512, 512, base, 'plain', seed, dark, mw=1., mh=.3); f = (s.Y[:, None] / s.mh * 13) % 1; s.H += (1 - f) * .0040; s.ink = np.clip(1 - np.minimum(f, 1 - f) / .12, 0, 1) * .8; s.C *= (1 + .34 * D.noise(512, 512, 120, 5, s.r, 2))[..., None]; s.grad(s.mh * .75, s.mh, dark, .4, .05); return s.tear(.03, seed).done()


def lamellar(plate_c, lace, trim, seed=5, rows=6):
    """Small lacquered plates laced in rows, the silk standing proud of them."""
    s = Sheet(512, 512, plate_c, 'plain', seed, 0x07080e, 0x9aa6cc, mw=.44, mh=.44); W, H = s.mw, s.mh; r = s.r; s.sheen[:] = .8; n = rows; f = (s.Y[:, None] / H * n) % 1; g = (s.X[None] / W * 22 + .5 * (np.floor(s.Y[:, None] / H * n) % 2)) % 1; s.H += (1 - f) * .006 + np.sin(g * np.pi) ** .5 * .0014; s.ink = np.clip(np.clip(1 - np.minimum(f, 1 - f) / .06, 0, 1) + np.clip(1 - np.minimum(g, 1 - g) / .07, 0, 1) * .6, 0, 1); s.C *= (1 + .16 * D.noise(512, 512, 8, 8, r, 4))[..., None]
    def silk(d, kx, ky):
        for i in range(n):
            for j in range(11): x = (j + .5) / 11 * W; [D.path(d, [(x + q * .0055, H * (i + .18) / n), (x + q * .0055 * .6, H * (i + .74) / n)], kx, ky, .0062, tup(lace)) for q in (-1, 1)]
            d.line([(0, H * (i + .80) / n * ky), (W * kx, H * (i + .80) / n * ky)], fill=tup(lace), width=int(.0075 * ky))
    s.art(silk, .0028, .15); s.art(lambda d, kx, ky: [d.line([(0, H * y * ky), (W * kx, H * y * ky)], fill=tup(trim), width=int(.010 * ky)) for y in (.012, .988)], .003, .9)
    s.art(lambda d, kx, ky: [D.path(d, [(x, y), (x + r.uniform(-.05, .05), y + r.uniform(-.03, .03))], kx, ky, [.0016, .0004], tup(0xc8d2ec, 190)) for x, y in zip(r.uniform(0, W, 26), r.uniform(0, H, 26))], -.0006, .9); return s.done()


def metal(h, seed=0, wear=0xd8e0f0):
    """Forged and lacquered: a few bright scratches, tarnish in the hollows."""
    s = Sheet(256, 256, h, 'plain', seed, np.clip(hexc(h) * .3, 0, 255).astype(int) @ [65536, 256, 1], np.clip(hexc(h) * 1.5 + 24, 0, 255).astype(int) @ [65536, 256, 1], mw=.2, mh=.2); s.sheen[:] = .9; r = s.r; s.H += D.noise(256, 256, 7, 7, r, 4) * .0012; s.C *= (1 + .22 * D.noise(256, 256, 5, 5, r, 4))[..., None]; s.art(lambda d, kx, ky: [D.path(d, [(x, y), (x + r.uniform(-.03, .03), y + r.uniform(-.03, .03))], kx, ky, [.0014, .0004], tup(wear, 200)) for x, y in zip(r.uniform(0, .2, 18), r.uniform(0, .2, 18))], -.0004, .9); return s.done()


def husk(kind='eye', seed=0, arms=1.32, tone=0x3a4256, hemc=0x141824, glow=0x9fdcff):
    c = base('HairSample_Male'); drop(c, 'Tops', 'Bottoms', 'Shoes', 'HAIR', 'Brow', 'Iris', 'Highlight', 'White', 'line', 'lash', 'Mouth'); c.springs = []
    for p in c.parts: p.morphs = {}; p.group = 'body'; p.region = REGION['skin']; p.image = c.part('_Body_').image; p.outkey = None
    drk = cracks(Image.new('RGBA', (512, 512), (128, 128, 128, 255)), [(0, 0x0c0e16), (1, 0x161a26)], 0x2a3448, seed, 30); 
    for p in c.parts: p.image = drk
    reshape(c, stretch=dict(leftUpperArm=arms, rightUpperArm=arms, leftLowerArm=arms, rightLowerArm=arms, leftHand=1.35, rightHand=1.35, neck=1.5, leftLowerLeg=1.06, rightLowerLeg=1.06), bulk=dict(spine=-.012, chest=-.010, leftLowerArm=-.004, rightLowerArm=-.004)); T = Tailor(c); k = T.k
    T.coat('coat', rags('coat', tone, hemc, seed, .30), hem=.42, off=.03, flare=.10, wrap=True, fold=.016, chains=8, joints=3, hemvar=.06, cut='v'); T.eri('lapel', cloth(512, 64, hemc, dark=0x07080c, seed=seed), width=.048, lift=.006, upto=17); T.sleeves('sleeve', rags('sleeve', tone, hemc, seed + 1, .30), x0=-.02, x1=.74, drop=(.08, .20), off=.02, width=(.01, .03), joints=2); T.ring_band('obi', rope(0x8a7450, 0x3a2a18, 3, 4), T.hip[1] + .0 * k, T.hip[1] + .06 * k, off=.058)
    hd = c.bp('head'); f = max(p.pos[(p.pos[:, 1] > hd[1]) & (np.abs(p.pos[:, 0]) < .1)][:, 2].max() for p in c.parts if (p.pos[:, 1] > hd[1]).any() and 'Face' in p.name)
    T.strips('rib_mask', paper(256, 512, 0x1a1420, seed, kind), 'head', (hd[0], hd[1] + .185 * k, f - .010), [(0, -1, .07)], .27, .155, joints=2, taper=.06, stiff=1.6, grav=.4, curl=-.004, cup=-.005) # it lies over the nose
    cn, Tc, _ = lathe([(0, .175), (.03, .150), (.12, .085), (.21, .03), (.255, 0), (.25, -.006), (.12, .06), (0, .12)], 22)
    if kind != 'eye': T.solid('hak_hat', place(cn, (hd[0], hd[1] + .12 * k, hd[2] + .01), rot=[('x', .12)]), Tc, straw(0xa08a58, 0x4a3a1e, seed), 'head', 'cloth')
    # what burns in the eyes is written on the paper, so it hangs on the paper: the wind that lifts the one moves the other
    d = np.array([0, -1, .07]); d /= np.linalg.norm(d); nn = np.cross((1, 0, 0), d); L, W = .27 * k, .155 * k; ch = [c.bi(f'rib_mask0_0_{i}') for i in (0, 1)]
    for x, v, s in dict(eye=[(.5, .45, 1.)], tear=[(.27, .372, .86), (.735, .372, .86)], spiral=[(.497, .468, .9)])[kind]:
        Vb, Tb, _ = lathe([(.0118, 0), (.0104, .0012), (.0062, .0028), (0, .0034)], 12); u = x - .5; back = -.005 * k * np.cos(u * 6) - .004 * k * np.sin(v * 3)
        p = T.solid('bell_eye', place(Vb, np.array([hd[0], hd[1] + .185 * k, f - .010]) + d * L * v + np.array([1, 0, 0]) * u * W * (1 + .06 * v) + nn * (back - .0012), rot=[('x', np.arctan2(-nn[2], -nn[1]))], scale=s * k), Tb, flat(0xffffff), 'head', 'glow', outline=0.); g = np.clip(v * 2 - .4, 0, .999); p.joints[:, :2] = ch; p.weights[:, :2] = 1 - g, g
    return c, dict(lining=0x10131c, glow=glow, husk=1)


def armour(c, T, plate_c, lace, trim, horns=True, glow=0xffb060, face=True):
    k = T.k; hd = c.bp('head'); pl = lamellar(plate_c, lace, trim); T.ring_band('hak_do', pl, T.hip[1] + .06 * k, T.sh[1] - .02 * k, off=.040, rows=10, region='metal', bulge=.016)
    for i in range(6): a = i * TAU / 6 + .52; P, Tr = plate(.17, .27, .55, taper=.18); r = .175 * k; T.solid('hak_ks', place(P, (np.sin(a) * r, T.hip[1] + .07 * k, T.cz + np.cos(a) * r * .86), rot=[('x', -.20), ('y', a)], scale=k), Tr, pl, 'hips', 'metal', uv=np.stack([np.tile(np.linspace(0, 1, 9), 10), np.tile(np.repeat(np.linspace(0, 1, 5), 9), 2)], 1))
    for sg, side in ((1, 'left'), (-1, 'right')):
        A = c.bp(side + 'UpperArm'); P, Tr = plate(.17, .22, .7, taper=.1); T.solid('hak_sode', place(P, (A[0] + sg * .01 * k, A[1] + .075 * k, A[2]), rot=[('x', -1.57), ('y', sg * 1.57)], scale=k), Tr, pl, side + 'UpperArm', 'metal', uv=np.stack([np.tile(np.linspace(0, 1, 9), 10), np.tile(np.repeat(np.linspace(0, 1, 5), 9), 2)], 1))
        E, H = c.bp(side + 'LowerArm'), c.bp(side + 'Hand'); K, F = c.bp(side + 'LowerLeg'), c.bp(side + 'Foot'); P, Tr = plate(.11, .27, 1.2); T.solid('hak_sune', place(P, (K[0], K[1] - .02 * k, K[2] + .062 * k), scale=k), Tr, pl, side + 'LowerLeg', 'metal')
    T.limb_wrap('wrap_kote', bands(128, 256, plate_c, lace, 7, 3), None, .12, .98, off=.014, arm=True, region='metal'); y = hd[1] + .10 * k
    Vh, Th, _ = lathe([(0, .175), (.02, .172), (.07, .155), (.112, .112), (.132, .06), (.138, .0), (.150, -.012), (.14, -.016)], 24); T.solid('hak_kabuto', place(Vh, (hd[0], y, hd[2] + .012 * k), scale=k), Th, metal(plate_c, 3), 'head', 'metal'); a = np.linspace(-2.2, 2.2, 21); G = np.stack([np.stack([np.sin(a + np.pi) * r, np.full(21, yy), np.cos(a + np.pi) * r], 1) for r, yy in ((.140, 0), (.175, -.05), (.205, -.095), (.228, -.135))]) * k + np.array([hd[0], y, hd[2] + .01 * k]); J = np.zeros((84, 4), int); J[:, 0] = c.bi('head'); W = np.zeros((84, 4), np.float32); W[:, 0] = 1; sheet(c, 'hak_shikoro', G, pl, J, W, 'metal')
    if horns:
        for sg in (1, -1): Vq, Tq = horn(.30, .020, .9); T.solid('bell_horn', place(Vq, (hd[0] + sg * .035 * k, y + .055 * k, hd[2] + .135 * k), rot=[('z', -sg * .55), ('x', -.05)], scale=k), Tq, flat(trim), 'head', 'metal')
        Vq, Tq, _ = lathe([(0, .012), (.030, .008), (.036, 0), (.030, -.006), (0, -.006)], 14); T.solid('bell_mae', place(Vq, (hd[0], y + .06 * k, hd[2] + .150 * k), rot=[('x', 1.45)], scale=k), Tq, flat(trim), 'head', 'metal')
    if face:
        P, Tr = plate(.15, .115, 1.25, taper=-.35, bulge=.018); T.solid('hak_menpo', place(P, (hd[0], hd[1] + .045 * k, hd[2] + .112 * k), scale=k), Tr, metal(0x24242e, 4), 'head', 'metal')
        for sg in (1, -1): P, Tr = plate(.050, .014, .5); T.solid('bell_eye', place(P, (hd[0] + sg * .036 * k, hd[1] + .078 * k, hd[2] + .118 * k), rot=[('z', sg * .22)], scale=k), Tr, flat(0xffffff), 'head', 'glow', outline=0.)


def yoroi():
    c, ex = husk('tear', 11, arms=1.04, tone=0x4a2024, hemc=0x1c0c10); c.parts = [p for p in c.parts if not any(s in p.name for s in ('rib', 'hat', 'eye', 'sleeve'))]; c.springs = [s for s in c.springs if not s['bones'][0].startswith(('rib', 'sleeve'))]; T = Tailor(c); T.hakama('hak', hakama_cloth(0x342840, 0x100a16, 0x6a5078, 0x4a3450, 6), hem=.34, puff=.05); armour(c, T, 0x2c3040, 0xb0382c, 0xe0b048); reshape(c, scale=1.13); return c, dict(lining=0x1a0c10, glow=0xff7a3a, husk=1)


def fox_mask():
    """A fox's face in lacquered paper, cracked through one eye."""
    s = Sheet(256, 256, 0xf4eee6, 'plain', 12, 0xa08a94, 0xffffff, mw=.155, mh=.19); W, H = s.mw, s.mh; s.sheen[:] = .5; r = s.r; s.H += D.noise(256, 256, 4, 5, r, 3) * .0008; K, R2, G2 = tup(0x140812), tup(0xd01f4c), tup(0xe8b24a)
    def f(d, kx, ky):
        P = lambda pts, wd, c: D.path(d, np.array(pts) * [W, H], kx, ky, np.array(wd) * W, c)
        for sg in (-1, 1):
            q = lambda x: .5 + sg * x; d.polygon([(q(a) * W * kx, b * H * ky) for a, b in ((.09, .47), (.20, .39), (.37, .31), (.33, .41), (.21, .49))], fill=K); P([(q(.08), .50), (q(.22), .53), (q(.36), .44)], [.006, .028, .004], R2); P([(q(.10), .33), (q(.22), .235), (q(.35), .20)], [.01, .040, .004], R2)
            for i in range(3): P([(q(.14), .665 + .045 * i), (q(.27), .650 + .055 * i), (q(.40), .615 + .075 * i)], [.022, .016, .003], R2)
        P([(.5, .06), (.5, .15), (.5, .25)], [.004, .060, .004], G2); [P([(.5 + sg * .05, .11), (.5 + sg * .075, .17), (.5 + sg * .045, .225)], [.003, .022, .003], R2) for sg in (-1, 1)]; d.polygon([(a * W * kx, b * H * ky) for a, b in ((.44, .715), (.56, .715), (.5, .765))], fill=K); P([(.5, .76), (.5, .80)], [.014, .01], K); P([(.33, .80), (.42, .835), (.5, .805), (.58, .835), (.67, .80)], [.006, .022, .016, .022, .006], K); D.lightning(d, kx, ky, W * .80, 0, H * .62, 2.0, .0036, tup(0x2a1a24), r)
    return s.art(f).done()


def kage():
    c = base('Sendagaya_Shino'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x0a0612), (1, 0x4a2c6a)], .05)); recolor(c, 'HairBack', lambda im: gradmap(im, [(0, 0x0a0612), (1, 0x2a1840)])); drop(c, 'Tops', 'Bottoms', 'Accessory', 'Iris', 'Highlight', 'White', 'Mouth', 'Brow', 'line', 'lash'); c.springs = [s for s in c.springs if s['kind'] == 'hair']
    for p in c.parts:
        p.morphs = {}; p.outkey = None; p.group = 'body'
        if p.region in (REGION['skin'], REGION['face']): p.region = REGION['skin']; p.image = c.part('_Body_').image
    drk = cracks(Image.new('RGBA', (512, 512), (128, 128, 128, 255)), [(0, 0x120c1c), (1, 0x1e1430)], 0x6a3a9a, 4, 24)
    for p in c.parts:
        if p.region == REGION['skin']: p.image = drk
    reshape(c, stretch=dict(leftUpperLeg=1.08, rightUpperLeg=1.08, leftLowerLeg=1.1, rightLowerLeg=1.1, leftUpperArm=1.1, rightUpperArm=1.1, leftLowerArm=1.15, rightLowerArm=1.15)); T = Tailor(c); k = T.k; T.undersuit('suit', cloth(256, 256, 0x2a1e40, light=0x5a4484), ('hips', 'spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'neck')); T.hakama('hak', hakama_cloth(0x241a38, 0x0a0614, 0x52407c, 0x34244e, 6), hem=.34, puff=.035); T.limb_wrap('wrap_leg', bands(128, 256, 0x5a4c78, 0x2a2040, 9, 2), None, .085, .36, off=.007); T.limb_wrap('wrap_arm', bands(128, 256, 0x5a4c78, 0x2a2040, 9, 2), None, .1, .97, off=.006, arm=True); T.ring_band('obi', sash(0x8a2c5a, 0xf07aa4, 0xd85a90, 3), T.hip[1] + .01 * k, T.hip[1] + .09 * k, off=.024)
    T.coat('coat', haori(0x2c1f46, 0x0c0618, 0x5e4690, 0x6a2050, 0xff7ab0, 0x5a2a5c, None, 9, n=8, tear=.26, size=(.08, .24)), hem=.52, off=.022, flare=.12, open=(.42, .85), chains=7, joints=3, cut='open'); T.hide(); T.scarf('scarf', muffler(0xa83068, 0x3a0c30, 0xff86b4, None, 5), muffler(0xa83068, 0x3a0c30, 0xff86b4, 0xffd0e4, 7, True, .2), length=.9); hd = c.bp('head'); f = max(p.pos[(p.pos[:, 1] > hd[1]) & (np.abs(p.pos[:, 0]) < .06)][:, 2].max() for p in c.parts if 'Face' in p.name and 'HAIR' not in p.name)
    P, Tr = plate(.155, .19, 1.25, taper=-.45, bulge=.022); m = fox_mask(); uv = np.stack([np.tile(np.linspace(0, 1, 9), 10), np.tile(np.repeat(np.linspace(0, 1, 5), 9), 2)], 1); T.solid('wrap_mask', place(P, (hd[0], hd[1] + .155 * k, f + .012), scale=k), Tr, m, 'head', 'cloth', uv=uv)
    for sg in (1, -1): Vb, Tb, _ = lathe([(0, .008), (.010, .004), (.012, 0), (0, -.006)], 8); T.solid('bell_eye', place(Vb, (hd[0] + sg * .038 * k, hd[1] + .078 * k, f + .012), rot=[('x', 1.4)]), Tb, flat(0xffffff), 'head', 'glow', outline=0.)
    T.cut_body(lambda q, d: ~(np.isin(d, ('leftUpperLeg', 'rightUpperLeg', 'hips')))); return c, dict(lining=0x6a2048, glow=0xff5a9a, husk=1)


def tiger():
    s = Sheet(1024, 1024, 0xe0a848, 'coat', 7, 0x8a4a18, 0xffe8a8, mw=1.35, mh=.5); W, H = s.mw, s.mh; r = s.r; s.H += D.noise(1024, 1024, 170, 26, r, 2) * .0022; s.C *= (1 + .26 * D.noise(1024, 1024, 200, 22, r, 2))[..., None]
    def f(d, kx, ky):
        for i in range(9):
            for sg in (-1, 1):
                for j in range(6): x = (i + .5) / 9 * W + sg * .062; y = H * (j + r.uniform(.2, .6)) / 6; t = np.linspace(0, 1, 14); D.path(d, np.stack([x - sg * t * r.uniform(.05, .075), y + .030 * np.sin(t * 2.6) + r.uniform(-.01, .01)], 1), kx, ky, r.uniform(.014, .022) * np.sin(t * np.pi * .92 + .1) ** .7, tup(0x2a160e))
    return s.art(f, .0006).tear(.20, 4, 0x6a3a18).done()


def oni():
    c = base('Sakurada_Fumiriya'); drop(c, 'Tops', 'Bottoms', 'Shoes', 'Accessory', 'Iris', 'Highlight', 'White', 'Mouth', 'Brow', 'line', 'lash'); c.springs = [s for s in c.springs if s['kind'] == 'hair']; recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x1a0a0c), (.5, 0xb8a090), (1, 0xfff0e0)], .0))
    for p in c.parts:
        p.morphs = {}; p.outkey = None; p.group = 'body'
        if p.region in (REGION['skin'], REGION['face']): p.region = REGION['skin']
    sk = cracks(Image.new('RGBA', (512, 512), (128, 128, 128, 255)), [(0, 0x4a1218), (1, 0x7a2426)], 0xff8a3a, 6, 34)
    for p in c.parts:
        if p.region == REGION['skin']: p.image = sk
    reshape(c, stretch=dict(leftUpperArm=1.18, rightUpperArm=1.18, leftLowerArm=1.22, rightLowerArm=1.22, leftHand=1.6, rightHand=1.6, leftUpperLeg=.86, rightUpperLeg=.86, leftLowerLeg=.86, rightLowerLeg=.86, leftShoulder=1.5, rightShoulder=1.5, upperChest=1.08), bulk=dict(leftUpperArm=.042, rightUpperArm=.042, leftLowerArm=.034, rightLowerArm=.034, leftHand=.010, rightHand=.010, chest=.045, upperChest=.045, spine=.06, hips=.045, leftUpperLeg=.040, rightUpperLeg=.040, leftLowerLeg=.030, rightLowerLeg=.030, leftShoulder=.045, rightShoulder=.045, neck=.03, leftFoot=.012, rightFoot=.012)); T = Tailor(c); k = T.k; T.b.ok[:] = True
    for p in c.parts:
        if p.region == REGION['skin']: p.bias = .05
    T.coat('coat', tiger(), top=T.hip[1] + .06 * k, hem=.50, off=.05, flare=.12, wrap=True, chains=8, joints=3); T.ring_band('obi', rope(0xb09a68, 0x3a2c18, 3, 4), T.hip[1] + .02 * k, T.hip[1] + .12 * k, off=.05); T.limb_wrap('wrap_arm', bands(128, 256, 0x5a4634, 0x2a1a10, 7, 2, sheen=.3), None, .55, .95, off=.012, arm=True, region='leather'); hd = c.bp('head')
    for sg in (1, -1): Vq, Tq = horn(.24, .030, .8); T.solid('bell_horn', place(Vq, (hd[0] + sg * .058, hd[1] + .175 * k, hd[2] + .055), rot=[('z', -sg * .38), ('x', .15)]), Tq, flat(0xe8d8b8), 'head', 'leather'); Vq, Tq = horn(.055, .010, .3); f = max(p.pos[(p.pos[:, 1] > hd[1]) & (np.abs(p.pos[:, 0]) < .06)][:, 2].max() for p in c.parts if 'Face' in p.name and 'HAIR' not in p.name); T.solid('bell_tusk', place(Vq, (hd[0] + sg * .022, hd[1] - .012 * k, f - .008), rot=[('z', -sg * .1)]), Tq, flat(0xf4ecd8), 'head', 'leather'); P, Tr = plate(.042, .013, .5); T.solid('bell_eye', place(P, (hd[0] + sg * .036, hd[1] + .066 * k, f - .002), rot=[('z', sg * .32)]), Tr, flat(0xffffff), 'head', 'glow', outline=0.)
    nk = c.bp('neck'); Vb, Tb, _ = lathe([(0, .030), (.018, .026), (.028, .012), (.030, 0), (.028, -.012), (.018, -.026), (0, -.030)], 10)
    for i in range(15): a = i / 15 * TAU; T.solid('bell_bead', place(Vb, (nk[0] + np.sin(a) * .150 * k, nk[1] - (.030 + .085 * (.5 + .5 * np.cos(a))) * k, nk[2] + .012 + np.cos(a) * .135 * k), scale=1.35 if i == 0 else 1.), Tb, metal(0x5a1a14, 9, 0xffc8a0), 'upperChest', 'leather')
    for sg, side in ((1, 'left'), (-1, 'right')): A = c.bp(side + 'UpperArm'); P, Tr = plate(.24, .22, .9, taper=.1, bulge=.02); T.solid('hak_sode', place(P, (A[0] + sg * .02 * k, A[1] + .110 * k, A[2]), rot=[('x', -1.45), ('y', sg * 1.57)], scale=k), Tr, lamellar(0x2a2228, 0x8a2a1c, 0xd8a040, 6, 4), side + 'UpperArm', 'metal', uv=np.stack([np.tile(np.linspace(0, 1, 9), 10), np.tile(np.repeat(np.linspace(0, 1, 5), 9), 2)], 1))
    reshape(c, scale=1.62); return c, dict(lining=0x4a2c18, glow=0xffc050)


CAST = dict(kaito=kaito, itsuki=itsuki, itsuki_dark=lambda: itsuki(True), kagari=kagari, hina=hina, shigure=shigure, tsubaki=tsubaki, mio=mio, father=father, haru=haru, kaito_young=kaito_young, kokurai=kokurai, shizuku=lambda: husk('eye', 2), shizuku_b=lambda: husk('tear', 5, 1.2, 0x5a4a3a, 0x241a14, 0xffc070), shizuku_c=lambda: husk('spiral', 8, 1.25, 0x4a3a5a, 0x1c1428, 0xd0a0ff), yoroi=yoroi, kage=kage, oni=oni)
LAST = dict(kaito=dict(tip=0x3a62b8, ring=.38), itsuki=dict(ring=.38), itsuki_dark=dict(ring=.38), father=dict(ring=.38), haru=dict(ring=.38), kagari=dict(tip=0xe8602c), shigure=dict(tip=0x6aa8d8), mio=dict(tip=0xf0b0c8), kaito_young=dict(tip=0x34549c, ring=.38))  # what the ends of the hair turn to
if __name__ == '__main__':
    for n in (sys.argv[1:] or CAST):
        try: c, ex = CAST[n](); paint.finish(c, n, **LAST.get(n, {})); V.write_char(c, OUT + n + '.glb', FACE, {**SIZES.get(n, {}), **{k: v for k, v in SZ.items() if k not in SIZES.get(n, {})}}, body_atlas=2048, morph_keep=MORPHS, extras=ex)
        except Exception as e: import traceback; print('FAILED', n, ''.join(traceback.format_exc().splitlines(True)[-3:]))
