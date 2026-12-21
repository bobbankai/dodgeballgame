"""Painted surfaces from Poly Haven scans (all CC0). Each layer keeps only its drawing: colour is divided by its own
mean so the vertex tint decides the hue, a Kuwahara filter turns photographic grain into dabs of paint, and the height
goes in alpha. python tools/env/textures.py -> public/env/paint.webp (a vertical strip of 512 px layers)"""
import os, sys, json, urllib.request
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageFilter
from scipy.ndimage import uniform_filter, gaussian_filter
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(HERE, '../../raw/ph'); OUT = os.path.join(HERE, '../../public/env')
LAYERS = [('planks', 'japanese_cedar_planks', 3), ('beam', 'rough_wood', 4), ('bark', 'japanese_cedar_bark', 4), ('ceramic', 'brushed_concrete', 4), ('plaster', 'clay_plaster', 4), ('rock', 'lichen_rock', 5), ('masonry', 'japanese_stone_wall', 3), ('paving', 'grey_stone_path', 3), ('dirt', 'brown_mud_leaves_01', 5), ('grass', 'leafy_grass', 5), ('moss', 'mossy_rock', 5), ('thatch', 'thatch_roof_angled', 3), ('metal', 'rusty_metal_02', 4), ('snow', 'snow_02', 5), ('litter', 'forest_leaves_03', 4), ('gravel', 'gravel_floor_02', 4)]
UA = {'User-Agent': 'Mozilla/5.0 texture-fetch'}


def get(url, path):
    if not os.path.exists(path): open(path, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
    return path


def fetch(n):
    f = json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + n, headers=UA), timeout=60)); d = f.get('Diffuse') or f.get('diffuse') or f.get('Color'); h = f.get('Displacement') or f.get('displacement')
    return get(d['1k']['jpg']['url'], f'{RAW}/{n}_d.jpg'), get((h['1k'].get('jpg') or h['1k'].get('png'))['url'], f'{RAW}/{n}_h.jpg') if h else None


def kuwahara(a, r):
    """Four overlapping quadrants; keep the calmest one. Wraps, so tiles stay tiles."""
    lum = a @ np.array([.3, .59, .11]); best = None
    for sy in (-1, 1):
        for sx in (-1, 1):
            f = lambda x: np.roll(uniform_filter(x, r + 1, mode='wrap'), (sy * (r // 2 + 1), sx * (r // 2 + 1)), (0, 1)); m = f(lum); v = f(lum * lum) - m * m; c = np.stack([f(a[..., k]) for k in range(3)], -1)
            w = 1 / (1e-6 + np.maximum(v, 0)) ** 2.2; best = (c * w[..., None], w) if best is None else (best[0] + c * w[..., None], best[1] + w)
    return best[0] / best[1][..., None]


def layer(n, r):
    d, h = fetch(n); a = np.asarray(Image.open(d).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(np.float64) / 255; a = kuwahara(kuwahara(a, r + 1), r); a = np.stack([gaussian_filter(a[..., k], .5, mode='wrap') for k in range(3)], -1)
    low = np.stack([gaussian_filter(a[..., k], 120, mode='wrap') for k in range(3)], -1); a = a / low; mean = a.mean((0, 1)); a /= mean; g = (a @ np.array([.3, .59, .11]))[..., None]; a = g + (a - g) * .22; s = g.std(); a = 1 + (a - 1) * min(1.9, (.12 if n in ('lichen_rock', 'forest_leaves_03') else .15) / s)  # same contrast for every layer
    a = np.floor(a * 22 + .5) / 22 * .35 + a * .65
    H = np.asarray(Image.open(h).convert('L').resize((1024, 1024), Image.LANCZOS)).astype(np.float64) / 255 if h else a.mean(-1) / 2; H = gaussian_filter(H, 2.2, mode='wrap'); lo, hi = np.percentile(H, [1, 99]); H = np.clip((H - lo) / (hi - lo), 0, 1)
    o = np.concatenate([np.clip(a * .5, 0, 1), H[..., None]], -1); o = (o * 255 + .5).astype(np.uint8); rgb = Image.fromarray(o[..., :3]).resize((512, 512), Image.LANCZOS); al = Image.fromarray(o[..., 3]).resize((512, 512), Image.LANCZOS); print(n, 'std', round(float(s), 3)); return rgb, al


def drawn(kind):
    """Two layers no scan gives cleanly: Japanese roof tile and tatami."""
    S = 512; y, x = np.mgrid[0:S, 0:S] / S; r = np.random.default_rng(5)
    if kind == 'kawara':
        n = 4; u = (x * n) % 1; v = (y * n * 1.25) % 1; cx = (x * n).astype(int); cy = (y * n * 1.25).astype(int); rnd = r.uniform(.82, 1.14, (8, 8))[cy, cx]; barrel = np.sin(np.pi * np.clip((u - .62) / .38, 0, 1)); pan = -np.sin(np.pi * np.clip(u / .62, 0, 1)) * .5; h = .5 + barrel * .5 + pan * .5 + (v - .5) * .30; c = rnd * (.80 + .35 * h) * (1 - .55 * np.exp(-((v - .985) / .03) ** 2)) * (1 - .35 * np.exp(-((v - .02) / .02) ** 2)) * (1 - .4 * np.exp(-((u - .62) / .02) ** 2))
    else:
        t = (np.sin(y * 2 * np.pi * 128) * .5 + .5); w = r.uniform(.94, 1.05, (S, 32))[:, (x * 32).astype(int)[0]]; c = (.93 + .09 * t) * w; h = t * .6; e = (np.abs(x - .5) > .485); c = np.where(e, .30, c); h = np.where(e, .8, h)
    n = gaussian_filter(r.normal(size=(S, S)), 9, mode='wrap'); c = c * (1 + n / n.std() * .035); c = c / c.mean(); a = np.clip(np.repeat(c[..., None], 3, -1) * .5, 0, 1); return Image.fromarray((a * 255).astype(np.uint8)), Image.fromarray((np.clip(h, 0, 1) * 255).astype(np.uint8))


if __name__ == '__main__':
    os.makedirs(RAW, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    with ThreadPoolExecutor(4) as ex: R = list(ex.map(lambda l: layer(l[1], l[2]), LAYERS))
    R += [drawn('kawara'), drawn('tatami')]; n = len(R)
    # two opaque strips: alpha in a webp would be premultiplied by the browser and lose the dark texels
    c, h = Image.new('RGB', (512, 512 * n)), Image.new('L', (512, 512 * n))
    for i, (a, b) in enumerate(R): c.paste(a, (0, 512 * i)); h.paste(b, (0, 512 * i))
    c.save(OUT + '/paint.webp', quality=86, method=6); h.save(OUT + '/paint_h.webp', quality=80, method=6); print([l[0] for l in LAYERS], os.path.getsize(OUT + '/paint.webp') // 1024, os.path.getsize(OUT + '/paint_h.webp') // 1024, 'KB')
    s = Image.new('RGB', (512 * 4, 512 * 5)); [s.paste(a, (512 * (i % 4), 512 * (i // 4))) for i, (a, b) in enumerate(R)]; s.resize((1120, 1400)).save(sys.argv[1]) if len(sys.argv) > 1 else None
