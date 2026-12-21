"""The cast. python tools/chars/cast.py [name ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import vrmlib as V
from vrmlib import REGION
from outfit import *
from build import base, FACE, MORPHS, OUT
SZ = {'_Body_': (512, 512), 'HAIRB': (256, 512), 'HAIR': (512, 1024), 'Hair': (512, 1024), 'Shoes': (256, 256), 'coat': (1024, 1024), 'sleeve': (512, 512), 'lapel': (512, 64), 'suit': (256, 256), 'hak': (512, 512), 'obi': (512, 128), 'scarf_loop': (512, 128), 'scarf_tail': (256, 512), 'wrap': (128, 256), 'bell': (64, 64), 'skirt': (1024, 1024), 'rib': (128, 512), 'Tops': (1024, 1024), 'Bottoms': (512, 512), 'Accessory': (128, 128)}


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


def storm_cloth(w, h, base, bolts, hemcol, seed=3, n=9, hem=.42, tear_amt=.07, light=None, mon=None):
    r = np.random.default_rng(seed); im = cloth(w, h, base, seed=seed, light=light); a = np.asarray(im).astype(np.float32); v = np.linspace(0, 1, h)[:, None, None]; wob = noise1(np.linspace(0, 9, w), seed)[None, :, None] * .06; g = np.clip((v + wob - (1 - hem)) / hem, 0, 1) ** 1.5
    a[..., :3] = a[..., :3] * (1 - g * .85) + hexc(hemcol) * (.75 + .25 * a[..., :3].mean(-1, keepdims=True) / 90) * g * .85; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'); S = 2; big = Image.new('RGBA', (w * S, h * S)); d = ImageDraw.Draw(big)
    for i in range(n): bolt(d, (i + .5 + r.uniform(-.3, .3)) / n * w * S, h * S * r.uniform(.98, 1.02), h * S * r.uniform(.22, .5), -np.pi / 2 + r.uniform(-.25, .25), w * S * .012, tuple(int(x) for x in hexc(bolts)) + (255,), r)
    im.alpha_composite(big.resize((w, h), Image.LANCZOS))
    if mon: mon(ImageDraw.Draw(im), w, h)
    return tear(im, tear_amt, seed) if tear_amt else im


def bands(w, h, base, line, n=7, seed=0, dark=None):
    im = cloth(w, h, base, seed=seed, hem=0, dark=dark); d = ImageDraw.Draw(im)
    for i in range(n): y = (i + .5) / n * h; d.line([(0, y - h * .02), (w, y + h * .02)], fill=tuple(int(x) for x in hexc(line)) + (255,), width=max(1, int(h * .012)))
    return im


def hero_base(c, T, hair, streak, eyes=None):
    recolor(c, 'HAIR', lambda im: gradmap(im, hair, .12)); split_hair(c, lambda m, lo, hi: m[2] > .035 and .004 < m[0] < .062 and lo[1] < T.H + .115 and m[1] > T.H + .07, lambda im: gradmap(im, streak))
    if eyes: recolor(c, 'EyeIris', lambda im: gradmap(im, eyes, .25))


def swordsman(c, coat, sleeve, lapel, suit, hak, obi, wrap, shoes, scarf=None, scarf_t=None, hem=.40, obi_off=.03, coatkw={}, sash=None, bell=True):
    drop(c, 'Tops', 'Bottoms', 'Accessory'); T = Tailor(c); k = T.k; c.springs = [s for s in c.springs if s['kind'] == 'hair']
    T.undersuit('suit', suit, ('hips', 'spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'neck'), lim=lambda q: q[:, 1] < T.neck[1] + .03 * k)
    T.hakama('hak', hak, hem=.36, puff=.062, ao=.92); T.limb_wrap('wrap_leg', wrap, None, .085, .39, off=.008); T.limb_wrap('wrap_arm', wrap, None, .35, .97, off=.007, arm=True)
    T.ring_band('obi', obi, T.hip[1] + .015 * k, T.hip[1] + .115 * k, off=obi_off)
    T.coat('coat', coat, hem=hem, off=.03, flare=.15, open=(.34, .62), **coatkw); T.lapel('lapel', lapel, width=.030, lift=.004); T.sleeves('sleeve', sleeve, x0=-.02, x1=.70, drop=(.08, .20), off=.020, width=(.012, .040))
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
    coat = storm_cloth(1024, 1024, 0x232a4a, 0x9fe4ff, 0x2f7fc6, seed=4, light=0x3a4676)
    swordsman(c, coat, storm_cloth(512, 512, 0x232a4a, 0x9fe4ff, 0x2f7fc6, seed=8, n=5, hem=.35, tear_amt=.05, light=0x3a4676), cloth(512, 64, 0xcfd9ee, hem=0, seed=2), cloth(256, 256, 0x15161f, light=0x2c2f42), cloth(512, 512, 0x171a2b, light=0x2f3656, seed=6), bands(512, 128, 0xe9e2d0, 0xb0392f, 2, 3), bands(128, 256, 0x9aa3b8, 0x5a637c, 9, 2), [(0, 0x14141c), (1, 0x4a4a5c)],
              cloth(512, 128, 0xc22a30, dark=0x5e0f22, light=0xf0605a, seed=5, hem=0, streak=.2), tear(cloth(256, 512, 0xc22a30, dark=0x5e0f22, light=0xf0605a, seed=7, streak=.16), .10, 4), sash=tear(cloth(128, 512, 0xe9e2d0, dark=0x9a8f86, seed=9), .06, 5), coatkw=dict(hemvar=.02))
    return c, dict(lining=0x2e8fd0)



CR = Image.new
def flat(h, w=64, hh=64): return Image.new('RGBA', (w, hh), tuple(int(x) for x in hexc(h)) + (255,))


def itsuki(dark=False):
    c = base('Sakurada_Fumiriya'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x5a6278), (.45, 0xb9c4d6), (1, 0xffffff)] if not dark else [(0, 0x17121c), (.5, 0x8d8a9c), (1, 0xe8e6f2)], .05)); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x2a1004), (.5, 0xc4761a), (1, 0xffe08a)] if not dark else [(0, 0x2a0008), (.5, 0xc41a2a), (1, 0xff9a8a)], .2)); recolor(c, 'FaceBrow', lambda im: gradmap(im, [(0, 0x4a5064), (1, 0x6a7088)]))
    a = (0xdfe3ea, 0xe0a93a, 0xb98a3a) if not dark else (0x1a1420, 0xff3a4a, 0x7a1030)
    swordsman(c, storm_cloth(1024, 1024, *a, seed=14, light=0xffffff if not dark else 0x3a2c44, n=7, tear_amt=.02 if not dark else .12), storm_cloth(512, 512, *a, seed=18, n=4, hem=.3, tear_amt=.0 if not dark else .1, light=0xffffff if not dark else 0x3a2c44), cloth(512, 64, 0x2a2d3a if not dark else 0x6a1026, hem=0), cloth(256, 256, 0x1b1c26, light=0x3a3d50), cloth(512, 512, 0x2b2f42 if not dark else 0x15111c, light=0x4a5070 if not dark else 0x2c2238, seed=6), bands(512, 128, 0x20222e, 0xd0a040 if not dark else 0xd02040, 2, 3), bands(128, 256, 0x2b2d3a, 0x11121a, 9, 2), [(0, 0x14141c), (1, 0x4a4a5c)], sash=tear(cloth(128, 512, 0x20222e, seed=9), .06, 5), bell=False, coatkw=dict(hemvar=.01 if not dark else .05))
    return c, dict(lining=0xc89038 if not dark else 0x8a1230)


def kagari():
    c = base('Darkness_Shibu'); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x2a0a04), (.5, 0xc83a1a), (1, 0xffc05a)], .15)); w = (0xeae6e2, 0xff6a2a, 0xc2361a)
    T = swordsman(c, storm_cloth(1024, 1024, *w, seed=24, light=0xffffff, n=8, tear_amt=.0, hem=.34), storm_cloth(512, 512, *w, seed=28, n=4, hem=.3, tear_amt=.0, light=0xffffff), cloth(512, 64, 0x2a1418, hem=0), cloth(256, 256, 0x1b161c, light=0x3a2c38), cloth(512, 512, 0x221a24, light=0x43303e, seed=6), bands(512, 128, 0xa8281e, 0xe8b850, 2, 3), bands(128, 256, 0x2a2028, 0x100a10, 9, 2), [(0, 0x1a1014), (1, 0x5a3a3c)], sash=cloth(128, 512, 0xa8281e, seed=9), bell=False, hem=.30, coatkw=dict(hemvar=.0))
    return c, dict(lining=0xb8281c)


def hina():
    c = base('Vivi'); recolor(c, 'Tops', lambda im: gradmap(im, [(0, 0x3a4a78), (.5, 0xb8c6e6), (1, 0xffffff)], .12)); recolor(c, 'Shoes', lambda im: gradmap(im, [(0, 0x7a1a14), (1, 0xff6a4a)])); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x0a1a3a), (.5, 0x3a86d8), (1, 0xc8f0ff)], .2)); T = Tailor(c, ('Tops',)); y = cloth(1024, 1024, 0xf5b81e, dark=0xc06a10, light=0xffe070, seed=31, hem=.1)
    d = ImageDraw.Draw(y); d.rectangle([0, 990, 1024, 1024], fill=(255, 255, 255, 255)); T.coat('coat', y, hem=.62, off=.022, flare=.13, open=(.10, .34), hipout=.05, fold=.010, chains=7, joints=3); T.lapel('lapel', cloth(512, 64, 0xffffff, hem=0)); T.sleeves('sleeve', cloth(512, 512, 0xf5b81e, dark=0xc06a10, light=0xffe070, seed=33, hem=0), x0=-.02, x1=.80, drop=(.05, .07), off=.018, width=(.006, .016), chain=False)
    Vb, Tb, uv = lathe([(0, .021), (.006, .021), (.012, .017), (.017, .008), (.0185, 0), (.0195, -.002), (.0185, -.004), (.016, -.012), (.009, -.018), (0, -.019)], 14); T.solid('bell', place(Vb, (0, T.neck[1] - .035, T.neck[2] + .085), scale=.8), Tb, flat(0xe8b24a), 'upperChest', 'metal')
    reshape(c, scale=.80, stretch=dict(leftUpperLeg=.92, rightUpperLeg=.92, leftLowerLeg=.92, rightLowerLeg=.92)); return c, dict(lining=0xffd860)


def rain_cloth(w, h, top, bottom, seed, dots=0xbfe4ff, n=150, blossom=None):
    im = cloth(w, h, top, seed=seed, hem=0); a = np.asarray(im).astype(np.float32); v = np.linspace(0, 1, h)[:, None, None]; g = np.clip((v - .25) / .75, 0, 1) ** 1.3; b = np.asarray(cloth(w, h, bottom, seed=seed + 1, hem=0)).astype(np.float32); a = a * (1 - g) + b * g; im = Image.fromarray(a.astype(np.uint8), 'RGBA'); r = np.random.default_rng(seed); S = 2; big = Image.new('RGBA', (w * S, h * S)); d = ImageDraw.Draw(big)
    for _ in range(n): x, y, L = r.uniform(0, w * S), r.uniform(0, h * S), r.uniform(.02, .07) * h * S; d.line([(x, y), (x - L * .12, y + L)], fill=tuple(int(q) for q in hexc(dots)) + (int(r.uniform(60, 190)),), width=max(1, int(w * S * .002)))
    if blossom:
        for _ in range(34):
            x, y, R = r.uniform(0, w * S), h * S * (1 - r.uniform(0, .75) ** 1.6), r.uniform(.022, .05) * w * S
            for q in range(5): a0 = q * TAU / 5 + r.uniform(0, 1); d.ellipse([x + np.cos(a0) * R * .6 - R * .5, y + np.sin(a0) * R * .6 - R * .5, x + np.cos(a0) * R * .6 + R * .5, y + np.sin(a0) * R * .6 + R * .5], fill=tuple(int(z) for z in hexc(blossom[int(r.integers(len(blossom)))])) + (235,))
            d.ellipse([x - R * .2, y - R * .2, x + R * .2, y + R * .2], fill=(255, 240, 190, 255))
    im.alpha_composite(big.resize((w, h), Image.LANCZOS)); return im


def robe(c, img, simg, lap, obi, hem=.05, flare=.10, sdrop=(.10, .44), sx=.86, obiw=(.0, .16), bow=None, extra=(), fold=.012, back=.5, chains=10):
    drop(c, 'Tops', 'Bottoms', 'Accessory'); T = Tailor(c, extra); k = T.k; c.springs = [s for s in c.springs if s['kind'] == 'hair']
    T.undersuit('suit', cloth(256, 256, 0xe8e4ee, hem=0), ('hips', 'spine', 'chest', 'upperChest', 'leftUpperArm', 'rightUpperArm', 'leftShoulder', 'rightShoulder'), lim=lambda q: q[:, 1] < T.neck[1] - .035 * k)
    T.coat('coat', img, hem=hem, off=.020, flare=flare, wrap=True, rows=38, cols=64, fold=fold, chains=chains, joints=5, hipout=.015, back=back, stiff=.25); T.ring_band('obi', obi, T.hip[1] + obiw[0] * k, T.hip[1] + obiw[1] * k, off=.036, rows=6)
    G = T.last['G']; T.lapel('lapel', lap, width=.040, upto=14); T.sleeves('sleeve', simg, x0=-.02, x1=sx, drop=sdrop, off=.016, width=(.010, .030), joints=4)
    if bow is not None: r = (0, T.hip[1] + .11 * k, T.cz - .165 * k); T.strips('rib', bow, 'spine', [(.05 * k, r[1], r[2]), (-.05 * k, r[1], r[2]), (.10 * k, r[1] + .02, r[2]), (-.10 * k, r[1] + .02, r[2])], [(.12, -1, -.3), (-.12, -1, -.3), (.9, -.5, -.5), (-.9, -.5, -.5)], .55, .11, taper=.2)
    T.cut_body(lambda q, d: ~(np.isin(d, ('leftUpperLeg', 'rightUpperLeg', 'hips')) | (np.isin(d, ('leftLowerLeg', 'rightLowerLeg')) & (q[:, 1] > .2 * k)))); return T


def shigure():
    c = base('Sendagaya_Shino'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x05070f), (.6, 0x16223c), (1, 0x5c86b0)], .1)); recolor(c, 'HairBack', lambda im: gradmap(im, [(0, 0x05070f), (1, 0x16223c)])); recolor(c, '_Body_', lambda im: gradmap(im, [(0, 0x6a7490), (.5, 0xb8c4d6), (1, 0xe6eef6)], .12)); recolor(c, '_Face_', lambda im: gradmap(im, [(0, 0x5a6484), (.4, 0xb0bed2), (1, 0xe8f0f8)], .25)); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x1a4a6a), (.5, 0x8ad8f0), (1, 0xffffff)]))
    T = robe(c, tear(rain_cloth(1024, 1024, 0x1c2348, 0x4a78a8, 41, blossom=[0x8ea2e8, 0xb8a4ec, 0x6fb6e8, 0xd8dcff]), .05, 3), tear(rain_cloth(512, 512, 0x1c2348, 0x4a78a8, 43, blossom=[0x8ea2e8, 0xb8a4ec, 0xd8dcff], n=60), .05, 7), cloth(512, 64, 0xd8def0, hem=0), bands(512, 128, 0x7a86c0, 0xe8ecff, 3, 4), bow=tear(cloth(128, 512, 0x7a86c0, seed=3), .08, 3), back=.9)
    return c, dict(lining=0x8a94d8)


def tsubaki():
    c = base('HairSample_Female'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x9a8aa0), (.4, 0xe2d8e6), (1, 0xffffff)], .03)); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x3a1002), (.5, 0xe08a1a), (1, 0xfff09a)], .15)); recolor(c, 'FaceBrow', lambda im: gradmap(im, [(0, 0x8a4040), (1, 0xb06060)]))
    def leaf(w, h, a, b, s):
        im = rain_cloth(w, h, a, b, s, n=0); r = np.random.default_rng(s); d = ImageDraw.Draw(im)
        for _ in range(46):
            x, y, R = r.uniform(0, w), h * (1 - r.uniform(0, .8) ** 1.5), r.uniform(.018, .042) * w; t0 = r.uniform(0, TAU); pts = []
            for q in range(14): a0 = t0 + q * TAU / 14; rr = R * (1 if q % 2 == 0 else .42); pts.append((x + np.cos(a0) * rr, y + np.sin(a0) * rr))
            d.polygon(pts, fill=tuple(int(z) for z in hexc([0xf2b63a, 0xffe08a, 0xc22a1a, 0xf07a2a][int(r.integers(4))])) + (240,))
        return im
    robe(c, leaf(1024, 1024, 0xf2ece6, 0xd0281a, 51), leaf(512, 512, 0xf2ece6, 0xd0281a, 53), cloth(512, 64, 0xc8281c, hem=0), bands(512, 128, 0xe2a52e, 0xfff0c0, 3, 4), bow=cloth(128, 512, 0xd0281a, light=0xff7a4a, seed=3), sdrop=(.09, .40), back=.3, flare=.16)
    return c, dict(lining=0xf2b63a)


def conductor(c, hem=.30, cap=True, off=.024):
    k0 = None; navy, gold = 0x1b2650, 0xe0b048; im = cloth(1024, 1024, navy, light=0x3c4e90, seed=61, hem=.1); d = ImageDraw.Draw(im); g = tuple(int(x) for x in hexc(gold)) + (255,); d.rectangle([0, 985, 1024, 1003], fill=g)
    for y in range(120, 470, 78):
        for x in (52, 972): d.ellipse([x - 15, y - 13, x + 15, y + 13], fill=g); d.ellipse([x - 8, y - 8, x + 5, y + 4], fill=(255, 240, 190, 255))
    s = cloth(512, 512, navy, light=0x3c4e90, seed=63, hem=.05); ds = ImageDraw.Draw(s); ds.rectangle([0, 430, 512, 446], fill=g); ds.rectangle([0, 466, 512, 476], fill=g)
    drop(c, 'Tops', 'Bottoms', 'Accessory'); T = Tailor(c); k = T.k; c.springs = [q for q in c.springs if q['kind'] == 'hair']; T.undersuit('suit', cloth(256, 256, 0xf0ece4, hem=0), ('hips', 'spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm'), lim=lambda q: q[:, 1] < T.neck[1] + .01 * k)
    T.hakama('hak', cloth(512, 512, 0x161a2e, seed=6), hem=.30, puff=.02, off=.012, ao=.85); T.coat('coat', im, hem=hem, off=off, flare=.15, open=(.06, .42), fold=.010, joints=4, stiff=.5); T.lapel('lapel', cloth(512, 64, gold, light=0xffe8a0, hem=0), width=.03); T.sleeves('sleeve', s, x0=-.02, x1=.93, drop=(.05, .055), off=.016, width=(.004, .014), chain=False); T.ring_band('obi', bands(512, 128, 0x3a2414, gold, 1, 3), T.hip[1] + .055 * k, T.hip[1] + .095 * k, off=.036, region='leather')
    for sg in (1, -1): P, Tr = plate(.10, .07, .9, bulge=.01); side = 'left' if sg > 0 else 'right'; A = T.sh; T.solid('bell_ep', place(P, (sg * (A[0] + .012 * k), A[1] + .062 * k, A[2]), rot=[('x', -1.25), ('y', sg * 1.57)], scale=k), Tr, flat(gold), side + 'Shoulder', 'metal')
    if cap:
        top = max(p.pos[:, 1].max() for p in c.parts if p.region == REGION['hair'] and 'coat' not in p.name); hd = c.bp('head'); y = hd[1] + .166 * k
        Vc, Tc, _ = lathe([(0, .085), (.10, .083), (.142, .066), (.146, .052), (.118, .030), (.114, .0), (.112, -.014), (.09, -.012)], 28); T.solid('bell_cap', place(Vc, (hd[0], y, hd[2] + .012 * k), rot=[('x', -.12)], scale=k * 1.10), Tc, flat(navy), 'head', 'cloth')
        Vb, Tb, _ = lathe([(.1145, .028), (.121, .024), (.121, .004), (.1145, .0)], 28); T.solid('bell_capb', place(Vb, (hd[0], y, hd[2] + .012 * k), rot=[('x', -.12)], scale=k * 1.10), Tb, flat(gold), 'head', 'metal'); P, Tr = visor(); T.solid('bell_brim', place(P, (hd[0], y + .002 * k, hd[2] + .012 * k), rot=[('x', -.12)], scale=k * 1.10), Tr, flat(0x10131e), 'head', 'leather')
        Ve, Te, _ = lathe([(0, .012), (.016, .008), (.02, 0), (.016, -.004), (0, -.004)], 10); T.solid('bell_emb', place(Ve, (hd[0], y + .045 * k, hd[2] + .152 * k), rot=[('x', 1.2)], scale=k), Te, flat(0xffe08a), 'head', 'metal')
    T.cut_body(lambda q, d: ~(np.isin(d, ('leftUpperLeg', 'rightUpperLeg', 'hips', 'leftLowerArm', 'rightLowerArm')) | (np.isin(d, ('leftLowerLeg', 'rightLowerLeg')) & (q[:, 1] > .34 * T.hip[1])))); return T


def mio():
    c = base('Victoria_Rubin'); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x0a1440), (.5, 0x4a7ae0), (1, 0xd8f0ff)], .3)); recolor(c, 'Shoes', lambda im: gradmap(im, [(0, 0x14141c), (1, 0x5a5a70)])); conductor(c, off=.050); return c, dict(lining=0xb83a4a)


def father():
    c = base('Sakurada_Fumiriya'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x12131c), (.6, 0x2e3448), (1, 0x7a86a4)], .08)); conductor(c, hem=.32); return c, dict(lining=0x2a3050)


def haru():
    c = base('HairSample_Male'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x120c0a), (1, 0x6a4a38)], .05)); recolor(c, 'Tops', lambda im: gradmap(im, [(0, 0x2a5048), (.5, 0x5a9a86), (1, 0xb8e0d0)], .05)); recolor(c, 'Shoes', lambda im: gradmap(im, [(0, 0x7a5a10), (1, 0xf0c040)])); reshape(c, scale=.78, stretch=dict(leftUpperLeg=.9, rightUpperLeg=.9, leftLowerLeg=.9, rightLowerLeg=.9)); return c, {}


def kaito_young():
    c = base('HairSample_Male'); T = Tailor(c); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x0a0d1c), (.5, 0x1b2342), (1, 0x5a78b8)], .12)); recolor(c, 'Tops', lambda im: gradmap(im, [(0, 0x1a2448), (.5, 0x4a68a8), (1, 0xb8ccf0)], .05)); reshape(c, scale=.92); return c, {}


def cracks(im, base_stops, glow, seed, n=26, w=.004):
    im = gradmap(im, base_stops, .0); W, H = im.size; r = np.random.default_rng(seed); d = ImageDraw.Draw(im); g = tuple(int(x) for x in hexc(glow)) + (255,)
    for _ in range(n): bolt(d, r.uniform(0, W), r.uniform(0, H), W * r.uniform(.06, .2), r.uniform(0, TAU), W * w * 2, g, r)
    return im


def kokurai():
    c = base('HairSample_Male'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x8fa4c8), (.4, 0xe4eefc), (1, 0xffffff)], .02)); sk = [(0, 0x05060c), (.6, 0x10131f), (1, 0x1e2436)]; recolor(c, '_Body_', lambda im: cracks(im, sk, 0x9fe8ff, 3, 60)); recolor(c, 'EyeIris', lambda im: gradmap(im, [(0, 0x9fe8ff), (1, 0xffffff)])); recolor(c, 'EyeWhite', lambda im: gradmap(im, [(0, 0x05060c), (1, 0x10131f)])); recolor(c, 'FaceBrow', lambda im: gradmap(im, [(0, 0xcfe4ff), (1, 0xffffff)])); recolor(c, 'Mouth', lambda im: gradmap(im, [(0, 0x203050), (1, 0x9fe8ff)]))
    def face(im):
        im = gradmap(im, sk); d = ImageDraw.Draw(im); r = np.random.default_rng(8); W, H = im.size
        for x, y, a, L in ((.33, .60, 1.7, .22), (.67, .60, 1.45, .20), (.27, .42, -1.9, .16), (.72, .40, -1.3, .2), (.62, .62, 1.9, .12)): bolt(d, W * x, H * y, W * L, a, W * .010, (170, 236, 255, 255), r)
        return im
    recolor(c, '_Face_', face)
    swordsman(c, storm_cloth(1024, 1024, 0x0a0b12, 0xd8f6ff, 0x1c3c66, seed=74, light=0x1e2236, n=13, tear_amt=.22), storm_cloth(512, 512, 0x0a0b12, 0xd8f6ff, 0x1c3c66, seed=78, n=7, hem=.45, tear_amt=.2, light=0x1e2236), cloth(512, 64, 0x9fc4e8, hem=0), cracks(cloth(256, 256, 0x0a0b12), sk, 0x9fe8ff, 5, 20), cloth(512, 512, 0x0c0d16, light=0x1c2034, seed=6), bands(512, 128, 0x20283e, 0x9fe8ff, 2, 3), bands(128, 256, 0x0c0e16, 0x9fe8ff, 5, 2), [(0, 0x05060c), (1, 0x20243a)], cloth(512, 128, 0xdfeaf8, dark=0x6a80a8, light=0xffffff, hem=0, streak=.2), tear(cloth(256, 512, 0xdfeaf8, dark=0x4a6090, light=0xffffff, seed=7), .2, 4), sash=tear(cloth(128, 512, 0x20283e, seed=9), .2, 5), coatkw=dict(hemvar=.06))
    return c, dict(lining=0x4aa8e8)


def paper(w, h, ink, seed, kind):
    im = cloth(w, h, 0xe6dcc4, dark=0xa8967a, light=0xfff8e6, seed=seed, hem=.15, streak=.08); d = ImageDraw.Draw(im); i = tuple(int(x) for x in hexc(ink)) + (255,)
    if kind == 'eye': d.arc([w * .14, h * .30, w * .86, h * .62], 0, 360, fill=i, width=int(w * .05)); d.ellipse([w * .36, h * .36, w * .64, h * .56], fill=i); [d.line([(w * (.2 + .15 * q), h * .66), (w * (.2 + .15 * q) + (q % 2) * 6, h * (.74 + .05 * (q * 7 % 3)))], fill=i, width=int(w * .03)) for q in range(5)]
    if kind == 'tear': [d.line([(w * x, h * .3), (w * (x + .02), h * y)], fill=i, width=int(w * .07)) for x, y in ((.28, .75), (.72, .62))]; d.line([(w * .18, h * .3), (w * .4, h * .33)], fill=i, width=int(w * .05)); d.line([(w * .6, h * .33), (w * .82, h * .3)], fill=i, width=int(w * .05))
    if kind == 'spiral':
        t = np.linspace(0, 5.5 * np.pi, 90); d.line([(w * .5 + np.cos(q) * q * w * .021, h * .46 + np.sin(q) * q * w * .021) for q in t], fill=i, width=int(w * .045))
    return tear(im, .07, seed)


def husk(kind='eye', seed=0, arms=1.32, tone=0x3a4256, hemc=0x141824, glow=0x9fdcff):
    c = base('HairSample_Male'); drop(c, 'Tops', 'Bottoms', 'Shoes', 'HAIR', 'Brow', 'Iris', 'Highlight', 'White', 'line', 'lash', 'Mouth'); c.springs = []
    for p in c.parts: p.morphs = {}; p.group = 'body'; p.region = REGION['skin']; p.image = c.part('_Body_').image; p.outkey = None
    drk = cracks(Image.new('RGBA', (512, 512), (128, 128, 128, 255)), [(0, 0x0c0e16), (1, 0x161a26)], 0x2a3448, seed, 30); 
    for p in c.parts: p.image = drk
    reshape(c, stretch=dict(leftUpperArm=arms, rightUpperArm=arms, leftLowerArm=arms, rightLowerArm=arms, leftHand=1.35, rightHand=1.35, neck=1.5, leftLowerLeg=1.06, rightLowerLeg=1.06), bulk=dict(spine=-.012, chest=-.010, leftLowerArm=-.004, rightLowerArm=-.004)); T = Tailor(c); k = T.k
    im = cloth(1024, 1024, tone, dark=hemc, seed=seed, hem=.6, streak=.2); T.coat('coat', tear(im, .34, seed), hem=.42, off=.03, flare=.10, wrap=True, fold=.016, chains=8, joints=3, hemvar=.06); T.sleeves('sleeve', tear(cloth(512, 512, tone, dark=hemc, seed=seed + 1, hem=.5, streak=.2), .32, seed + 2), x0=-.02, x1=.74, drop=(.08, .20), off=.02, width=(.01, .03), joints=2); T.ring_band('obi', bands(512, 128, 0x6a5a44, 0x3a2e20, 5, 4), T.hip[1] + .0 * k, T.hip[1] + .06 * k, off=.045)
    hd = c.bp('head'); f = max(p.pos[(p.pos[:, 1] > hd[1]) & (np.abs(p.pos[:, 0]) < .1)][:, 2].max() for p in c.parts if (p.pos[:, 1] > hd[1]).any() and 'Face' in p.name)
    T.strips('rib_mask', paper(256, 512, 0x1a1420, seed, kind), 'head', (hd[0], hd[1] + .185 * k, f - .002), [(0, -1, .10)], .27, .155, joints=2, taper=.06, stiff=1.6, grav=.4, curl=.012)
    cn, Tc, _ = lathe([(0, .175), (.03, .150), (.12, .085), (.21, .03), (.255, 0), (.25, -.006), (.12, .06), (0, .12)], 22)
    if kind != 'eye': T.solid('hak_hat', place(cn, (hd[0], hd[1] + .12 * k, hd[2] + .01), rot=[('x', .12)]), Tc, bands(512, 512, 0x8a7448, 0x4a3a1e, 16, seed), 'head', 'cloth')
    for sg in (1, -1): Vb, Tb, _ = lathe([(0, .012), (.013, .006), (.016, 0), (.011, -.006), (0, -.009)], 8); T.solid('bell_eye', place(Vb, (hd[0] + sg * .036, hd[1] + .065 * k, f + .012), rot=[('x', 1.4)]), Tb, flat(0xffffff), 'head', 'glow', outline=0.)
    return c, dict(lining=0x10131c, glow=glow, husk=1)


def armour(c, T, plate_c, lace, trim, horns=True, glow=0xffb060, face=True):
    k = T.k; hd = c.bp('head'); pl = bands(512, 512, plate_c, lace, 9, 5, dark=0x0a0a10); T.ring_band('hak_do', pl, T.hip[1] + .06 * k, T.sh[1] - .02 * k, off=.040, rows=10, region='metal', bulge=.016)
    for i in range(6): a = i * TAU / 6 + .52; P, Tr = plate(.17, .27, .55, taper=.18); r = .175 * k; T.solid('hak_ks', place(P, (np.sin(a) * r, T.hip[1] + .07 * k, T.cz + np.cos(a) * r * .86), rot=[('x', -.20), ('y', a)], scale=k), Tr, pl, 'hips', 'metal', uv=np.stack([np.tile(np.linspace(0, 1, 9), 10), np.tile(np.repeat(np.linspace(0, 1, 5), 9), 2)], 1))
    for sg, side in ((1, 'left'), (-1, 'right')):
        A = c.bp(side + 'UpperArm'); P, Tr = plate(.17, .22, .7, taper=.1); T.solid('hak_sode', place(P, (A[0] + sg * .01 * k, A[1] + .075 * k, A[2]), rot=[('x', -1.57), ('y', sg * 1.57)], scale=k), Tr, pl, side + 'UpperArm', 'metal', uv=np.stack([np.tile(np.linspace(0, 1, 9), 10), np.tile(np.repeat(np.linspace(0, 1, 5), 9), 2)], 1))
        E, H = c.bp(side + 'LowerArm'), c.bp(side + 'Hand'); K, F = c.bp(side + 'LowerLeg'), c.bp(side + 'Foot'); P, Tr = plate(.11, .27, 1.2); T.solid('hak_sune', place(P, (K[0], K[1] - .02 * k, K[2] + .062 * k), scale=k), Tr, pl, side + 'LowerLeg', 'metal')
    T.limb_wrap('wrap_kote', bands(128, 256, plate_c, lace, 7, 3), None, .12, .98, off=.014, arm=True, region='metal'); y = hd[1] + .10 * k
    Vh, Th, _ = lathe([(0, .175), (.02, .172), (.07, .155), (.112, .112), (.132, .06), (.138, .0), (.150, -.012), (.14, -.016)], 24); T.solid('hak_kabuto', place(Vh, (hd[0], y, hd[2] + .012 * k), scale=k), Th, flat(plate_c), 'head', 'metal'); a = np.linspace(-2.2, 2.2, 21); G = np.stack([np.stack([np.sin(a + np.pi) * r, np.full(21, yy), np.cos(a + np.pi) * r], 1) for r, yy in ((.140, 0), (.175, -.05), (.205, -.095), (.228, -.135))]) * k + np.array([hd[0], y, hd[2] + .01 * k]); J = np.zeros((84, 4), int); J[:, 0] = c.bi('head'); W = np.zeros((84, 4), np.float32); W[:, 0] = 1; sheet(c, 'hak_shikoro', G, pl, J, W, 'metal')
    if horns:
        for sg in (1, -1): Vq, Tq = horn(.30, .020, .9); T.solid('bell_horn', place(Vq, (hd[0] + sg * .035 * k, y + .055 * k, hd[2] + .135 * k), rot=[('z', -sg * .55), ('x', -.05)], scale=k), Tq, flat(trim), 'head', 'metal')
        Vq, Tq, _ = lathe([(0, .012), (.030, .008), (.036, 0), (.030, -.006), (0, -.006)], 14); T.solid('bell_mae', place(Vq, (hd[0], y + .06 * k, hd[2] + .150 * k), rot=[('x', 1.45)], scale=k), Tq, flat(trim), 'head', 'metal')
    if face:
        P, Tr = plate(.15, .115, 1.25, taper=-.35, bulge=.018); T.solid('hak_menpo', place(P, (hd[0], hd[1] + .045 * k, hd[2] + .112 * k), scale=k), Tr, flat(0x1a1a22), 'head', 'metal')
        for sg in (1, -1): P, Tr = plate(.050, .014, .5); T.solid('bell_eye', place(P, (hd[0] + sg * .036 * k, hd[1] + .078 * k, hd[2] + .118 * k), rot=[('z', sg * .22)], scale=k), Tr, flat(0xffffff), 'head', 'glow', outline=0.)


def yoroi():
    c, ex = husk('tear', 11, arms=1.04, tone=0x4a2024, hemc=0x1c0c10); c.parts = [p for p in c.parts if not any(s in p.name for s in ('rib', 'hat', 'eye', 'sleeve'))]; c.springs = [s for s in c.springs if not s['bones'][0].startswith(('rib', 'sleeve'))]; T = Tailor(c); T.hakama('hak', cloth(512, 512, 0x2a2030, light=0x4a3850, seed=6), hem=.34, puff=.05); armour(c, T, 0x2c3040, 0xb0382c, 0xe0b048); reshape(c, scale=1.13); return c, dict(lining=0x1a0c10, glow=0xff7a3a, husk=1)


def kage():
    c = base('Sendagaya_Shino'); recolor(c, 'HAIR', lambda im: gradmap(im, [(0, 0x0a0612), (1, 0x4a2c6a)], .05)); recolor(c, 'HairBack', lambda im: gradmap(im, [(0, 0x0a0612), (1, 0x2a1840)])); drop(c, 'Tops', 'Bottoms', 'Accessory', 'Iris', 'Highlight', 'White', 'Mouth', 'Brow', 'line', 'lash'); c.springs = [s for s in c.springs if s['kind'] == 'hair']
    for p in c.parts:
        p.morphs = {}; p.outkey = None; p.group = 'body'
        if p.region in (REGION['skin'], REGION['face']): p.region = REGION['skin']; p.image = c.part('_Body_').image
    drk = cracks(Image.new('RGBA', (512, 512), (128, 128, 128, 255)), [(0, 0x120c1c), (1, 0x1e1430)], 0x6a3a9a, 4, 24)
    for p in c.parts:
        if p.region == REGION['skin']: p.image = drk
    reshape(c, stretch=dict(leftUpperLeg=1.08, rightUpperLeg=1.08, leftLowerLeg=1.1, rightLowerLeg=1.1, leftUpperArm=1.1, rightUpperArm=1.1, leftLowerArm=1.15, rightLowerArm=1.15)); T = Tailor(c); k = T.k; T.undersuit('suit', cloth(256, 256, 0x221834, light=0x40305c), ('hips', 'spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'neck')); T.hakama('hak', cloth(512, 512, 0x1c142c, light=0x3a2c58, seed=6), hem=.34, puff=.035); T.limb_wrap('wrap_leg', bands(128, 256, 0x5a4c78, 0x2a2040, 9, 2), None, .085, .36, off=.007); T.limb_wrap('wrap_arm', bands(128, 256, 0x5a4c78, 0x2a2040, 9, 2), None, .1, .97, off=.006, arm=True); T.ring_band('obi', bands(512, 128, 0x8a2c5a, 0xe05a8a, 2, 3), T.hip[1] + .01 * k, T.hip[1] + .09 * k, off=.024)
    T.coat('coat', tear(cloth(1024, 1024, 0x261a3c, light=0x483468, seed=9), .3, 5), hem=.58, off=.018, flare=.10, open=(.9, 1.1), chains=6, joints=3); T.scarf('scarf', cloth(512, 128, 0x9a2c62, dark=0x3a1030, hem=0, streak=.2), tear(cloth(256, 512, 0x9a2c62, dark=0x3a1030, light=0xf06aa0, seed=7), .2, 4), length=.9); hd = c.bp('head'); f = max(p.pos[(p.pos[:, 1] > hd[1]) & (np.abs(p.pos[:, 0]) < .06)][:, 2].max() for p in c.parts if 'Face' in p.name and 'HAIR' not in p.name)
    P, Tr = plate(.155, .19, 1.25, taper=-.45, bulge=.022); m = Image.new('RGBA', (256, 256), (238, 232, 226, 255)); d = ImageDraw.Draw(m); [d.polygon([(256 * (.5 + sg * .12), 95), (256 * (.5 + sg * .36), 70), (256 * (.5 + sg * .34), 108)], fill=(20, 8, 20, 255)) for sg in (1, -1)]; [d.line([(256 * (.5 + sg * .22), 120), (256 * (.5 + sg * .26), 200)], fill=(200, 40, 90, 255), width=9) for sg in (1, -1)]; uv = np.stack([np.tile(np.linspace(0, 1, 9), 10), np.tile(np.repeat(np.linspace(0, 1, 5), 9), 2)], 1); T.solid('wrap_mask', place(P, (hd[0], hd[1] + .155 * k, f + .012), scale=k), Tr, m, 'head', 'cloth', uv=uv)
    for sg in (1, -1): Vb, Tb, _ = lathe([(0, .008), (.010, .004), (.012, 0), (0, -.006)], 8); T.solid('bell_eye', place(Vb, (hd[0] + sg * .038 * k, hd[1] + .078 * k, f + .012), rot=[('x', 1.4)]), Tb, flat(0xffffff), 'head', 'glow', outline=0.)
    T.cut_body(lambda q, d: ~(np.isin(d, ('leftUpperLeg', 'rightUpperLeg', 'hips')))); return c, dict(lining=0x6a2048, glow=0xff5a9a, husk=1)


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
    T.coat('coat', tear(bands(1024, 1024, 0xc89a48, 0x2a1a10, 11, 7), .25, 4), top=T.hip[1] + .06 * k, hem=.50, off=.05, flare=.12, wrap=True, chains=8, joints=3); T.ring_band('obi', bands(512, 128, 0x8a7a58, 0x4a3e28, 6, 4), T.hip[1] + .02 * k, T.hip[1] + .12 * k, off=.05); T.limb_wrap('wrap_arm', bands(128, 256, 0x4a3a2c, 0x1c120c, 7, 2), None, .55, .95, off=.012, arm=True, region='leather'); hd = c.bp('head')
    for sg in (1, -1): Vq, Tq = horn(.24, .030, .8); T.solid('bell_horn', place(Vq, (hd[0] + sg * .058, hd[1] + .175 * k, hd[2] + .055), rot=[('z', -sg * .38), ('x', .15)]), Tq, flat(0xe8d8b8), 'head', 'leather'); Vq, Tq = horn(.055, .010, .3); f = max(p.pos[(p.pos[:, 1] > hd[1]) & (np.abs(p.pos[:, 0]) < .06)][:, 2].max() for p in c.parts if 'Face' in p.name and 'HAIR' not in p.name); T.solid('bell_tusk', place(Vq, (hd[0] + sg * .022, hd[1] - .012 * k, f - .008), rot=[('z', -sg * .1)]), Tq, flat(0xf4ecd8), 'head', 'leather'); P, Tr = plate(.042, .013, .5); T.solid('bell_eye', place(P, (hd[0] + sg * .036, hd[1] + .066 * k, f - .002), rot=[('z', sg * .32)]), Tr, flat(0xffffff), 'head', 'glow', outline=0.)
    reshape(c, scale=1.62); return c, dict(lining=0x4a2c18, glow=0xffc050)


CAST = dict(kaito=kaito, itsuki=itsuki, itsuki_dark=lambda: itsuki(True), kagari=kagari, hina=hina, shigure=shigure, tsubaki=tsubaki, mio=mio, father=father, haru=haru, kaito_young=kaito_young, kokurai=kokurai, shizuku=lambda: husk('eye', 2), shizuku_b=lambda: husk('tear', 5, 1.2, 0x5a4a3a, 0x241a14, 0xffc070), shizuku_c=lambda: husk('spiral', 8, 1.25, 0x4a3a5a, 0x1c1428, 0xd0a0ff), yoroi=yoroi, kage=kage, oni=oni)
if __name__ == '__main__':
    for n in (sys.argv[1:] or CAST):
        try: c, ex = CAST[n](); V.write_char(c, OUT + n + '.glb', FACE, {**SZ, 'Tops': (512, 512)} if n == 'hina' else SZ, body_atlas=2048, morph_keep=MORPHS, extras=ex)
        except Exception as e: import traceback; print('FAILED', n, ''.join(traceback.format_exc().splitlines(True)[-3:]))
