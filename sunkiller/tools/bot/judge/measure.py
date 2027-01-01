"""What can be measured in one picture about its light, shadows, air, materials, detail, colour and composition.
   Every picture is treated the same: 1280x720 out of its middle, without black bars. A public model (Depth Anything V2 small) says what is
   near and what is far, because most of what makes light look rich can only be seen together with depth: mist is a matter of distance, soft
   darkness sits in hollows, cast shadows lie on surfaces that go on without a step.
   usage: measure.py <out.npz> <list.json: [[name, path], ...]>   (JUDGE = folder with models/)"""
import sys, os, io, json
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, uniform_filter as U, sobel, median_filter
LUM = np.array([.2126, .7152, .0722], np.float32)
KEYS = dict(
    light=['split', 'warm', 'mid', 'large', 'tones', 'range', 'dark', 'pools'],
    shadow=['under', 'crevice', 'cast', 'soft', 'deep'],
    air=['layers', 'veilfar', 'fade', 'pale', 'glow', 'bands'],
    material=['kinds', 'gloss', 'glint', 'sheen', 'grainvar'],
    detail=['bare', 'floor', 'fine', 'near', 'far', 'clutter'],
    colour=['sat', 'hues', 'spread', 'accent', 'shift', 'clean'],
    frame=['pop', 'frontdark', 'focus', 'balance', 'sizes'])

def norm(p):
    """everybody the same: bars off, 1280x720 out of the middle, the same squeeze"""
    a = p if isinstance(p, Image.Image) else Image.open(p); a = a.convert('RGB'); m = np.asarray(a.resize((320, max(1, a.height * 320 // a.width)), Image.BILINEAR)).max(2); r = np.where(np.percentile(m, 98, axis=1) > 5)[0]
    if len(r) > 20 and (r[0] > 2 or r[-1] < m.shape[0] - 3): k = a.height / m.shape[0]; a = a.crop((0, int(np.ceil((r[0] + 1) * k)), a.width, int(r[-1] * k)))
    w, h = a.size; k = max(1280 / w, 720 / h); a = a.resize((max(1280, round(w * k)), max(720, round(h * k))), Image.LANCZOS); w, h = a.size; a = a.crop(((w - 1280) // 2, (h - 720) // 2, (w - 1280) // 2 + 1280, (h - 720) // 2 + 720)); b = io.BytesIO(); a.save(b, 'JPEG', quality=88); return Image.open(b).convert('RGB')

_dep = None
def depth(a):
    """1 = right in front, 0 = the sky; 320x180"""
    global _dep
    import torch
    if _dep is None:
        from transformers import AutoModelForDepthEstimation
        torch.set_num_threads(int(os.environ.get('TH', '2'))); _dep = AutoModelForDepthEstimation.from_pretrained(os.environ['JUDGE'] + '/models/depth', local_files_only=True, use_safetensors=True).eval()
    x = (np.asarray(a.resize((700, 392), Image.BICUBIC), np.float32) / 255 - np.array([.485, .456, .406], np.float32)) / np.array([.229, .224, .225], np.float32)
    with torch.inference_mode(): d = _dep(pixel_values=torch.from_numpy(x.transpose(2, 0, 1)[None].astype(np.float32))).predicted_depth[0].numpy()
    d = np.asarray(Image.fromarray(d.astype(np.float32)).resize((320, 180), Image.BILINEAR)); return np.clip(d / max(np.percentile(d, 99), 1e-6), 0, 1)

def lab(e):
    l = np.where(e <= .04045, e / 12.92, ((e + .055) / 1.055) ** 2.4); x = l @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]], np.float32) / np.array([.9505, 1, 1.089], np.float32)
    f = np.where(x > .008856, np.cbrt(np.maximum(x, 1e-9)), 7.787 * x + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)

def tiles(x, T): h, w = x.shape[0] // T, x.shape[1] // T; return x[:h * T, :w * T].reshape(h, T, w, T).transpose(0, 2, 1, 3)

def measure(a, D=None):
    a = norm(a); D = depth(a) if D is None else D; e = np.asarray(a).astype(np.float32) / 255; Y = e @ LUM; s = np.asarray(a.resize((320, 180), Image.BOX)).astype(np.float32) / 255; y = s @ LUM; L = lab(s); r = {}
    sky = D < .02; land = ~sky; far01 = np.zeros_like(D); v = D[land]; n = max(1, v.size); o = np.empty(n); o[np.argsort(-v, kind='stable')] = (np.arange(n) + .5) / n; far01[land] = o; far01[sky] = 1.2   # share of the land that is nearer
    ys = G(y, 1.6); near, midz, farz = land & (far01 < .33), land & (far01 >= .33) & (far01 < .67), land & (far01 >= .67)
    q = lambda x, p, m=None: float(np.percentile(x if m is None else x[m], p)) if (m is None or m.sum() > 50) else float('nan')
    # light: do things at the same distance stand in light and in shade, and do the two differ in colour?
    bins = [land & (far01 >= i / 6) & (far01 < (i + 1) / 6) for i in range(6)]; r['split'] = float(np.nanmean([q(ys, 85, b) - q(ys, 15, b) for b in bins])); Ls = np.stack([G(L[..., i], 1.6) for i in range(3)], -1)
    hi, lo = land & (ys > q(ys, 70, land)), land & (ys < q(ys, 30, land)); r['warm'] = float(np.linalg.norm(Ls[hi][:, 1:].mean(0) - Ls[lo][:, 1:].mean(0))) if hi.sum() > 50 and lo.sum() > 50 else np.nan
    b = [G(Y, k) for k in (.7, 1.6, 4, 9, 18, 60)]; band = lambda i, j, m=None: float(np.sqrt(((b[i] - b[j]) ** 2).mean())) * 1000; r['mid'], r['large'], r['fine'] = band(2, 3), band(4, 5), band(0, 1)
    H = np.histogram(ys, 16, (0, 1))[0] / ys.size; r['tones'] = float(np.exp(-(H * np.log(np.maximum(H, 1e-9))).sum())); r['range'] = q(ys, 97) - q(ys, 3); r['dark'] = float((ys < .12).mean()); gb = G(y, 12); r['pools'] = float(gb[land].std()) if n > 50 else np.nan
    # shadows: dark where things meet, dark in hollows, patches that lie on a surface going on without a step
    und = np.clip(b[4] * 0 + G(Y, 14) - G(Y, 3), 0, None); r['under'] = 1000 * float(np.clip(und - .02, 0, None).mean()); hollow = G(D, 5) - G(D, 1); dk = G(y, 5) - G(y, 1); m = land & (np.abs(hollow) > np.percentile(np.abs(hollow[land]), 60) if n > 50 else land); r['crevice'] = float(np.corrcoef(hollow[m], dk[m])[0, 1]) if m.sum() > 200 and hollow[m].std() > 1e-5 and dk[m].std() > 1e-5 else 0.
    gy = np.hypot(sobel(ys, 0), sobel(ys, 1)); ld = np.log(np.maximum(G(D, 1.2), .01)); gd = np.hypot(sobel(ld, 0), sobel(ld, 1)); flat = land & (gd < np.percentile(gd[land], 55) if n > 50 else land); r['cast'] = 100 * float(gy[flat].mean()) if flat.sum() > 50 else np.nan
    ge = np.hypot(sobel(G(y, .6), 0), sobel(G(y, .6), 1)); st = flat & (gy > np.percentile(gy[flat], 85) if flat.sum() > 50 else flat); r['soft'] = float((gy[st] / np.maximum(ge[st], 1e-3)).mean()) if st.sum() > 50 else np.nan; r['deep'] = q(ys, 4, near) if near.sum() > 50 else np.nan
    # air: do brightness and contrast change with distance?
    gr = [x for x in bins + [sky] if x.sum() > 150]; tot = ys.var(); mu = ys.mean(); r['layers'] = float(sum(x.sum() * (ys[x].mean() - mu) ** 2 for x in gr) / ys.size / max(tot, 1e-6)); r['veilfar'] = q(ys, 10, farz) - q(ys, 10, near)
    sd = np.sqrt(np.maximum(U(y * y, 9) - U(y, 9) ** 2, 0)); r['fade'] = float(np.log((sd[near].mean() + .004) / (sd[farz].mean() + .004))) if near.sum() > 50 and farz.sum() > 50 else np.nan; ch = np.hypot(L[..., 1], L[..., 2]); r['pale'] = float(ch[near].mean() - ch[farz].mean()) if near.sum() > 50 and farz.sum() > 50 else np.nan
    r['glow'] = float(G(y, 9)[farz].std()) if farz.sum() > 50 else np.nan; r['bands'] = float(sum(abs(ys[gr[i + 1]].mean() - ys[gr[i]].mean()) for i in range(len(gr) - 1)))
    # materials: different surfaces have different grain; glossy ones have a few bright points over a darker body
    f = Y - G(Y, 2); t = tiles(f, 40); sdt = t.std(axis=(2, 3)) + .002; r['kinds'] = float(np.log(sdt).std()); w = tiles(Y - G(Y, 6), 40); sk = ((w - w.mean((2, 3), keepdims=True)) ** 3).mean((2, 3)) / np.maximum(w.std((2, 3)) ** 3, 1e-5); r['gloss'] = float(np.median(sk)); mb = median_filter(y, 7); r['glint'] = 1000 * float((np.clip(y - mb - .06, 0, None))[land].mean()) if n > 50 else np.nan
    hb = G(y, 2.5) - G(y, 9); r['sheen'] = 1000 * float(np.clip(hb - .02, 0, None)[flat].mean()) if flat.sum() > 50 else np.nan; r['grainvar'] = float(np.std(np.log(tiles(np.abs(b[0] - b[1]), 40).mean((2, 3)) + .001)))
    # detail
    t16 = tiles(Y - G(Y, 6), 16).std(axis=(2, 3)); bare = t16 < .010; r['bare'] = float(bare.mean()); r['floor'] = float(bare[bare.shape[0] // 2:].mean()); fs = np.abs(b[0] - b[1])[::4, ::4][:180, :320] * 1000; r['near'] = float(fs[near].mean()) if near.sum() > 50 else np.nan; r['far'] = float(fs[farz].mean()) if farz.sum() > 50 else np.nan; r['clutter'] = float(np.log((r['fine'] + 1) / (r['large'] + 1)))
    # colour
    mx, mn = s.max(2), s.min(2); r['sat'] = float(np.where(mx > .06, (mx - mn) / np.maximum(mx, 1e-3), 0).mean()); hue = np.arctan2(L[..., 2], L[..., 1]); hh = np.histogram(hue, 24, (-np.pi, np.pi), weights=ch)[0]; hh = hh / max(hh.sum(), 1e-6); r['hues'] = float(np.exp(-(hh * np.log(np.maximum(hh, 1e-9))).sum())); r['spread'] = float(np.sqrt(L[..., 1].var() + L[..., 2].var()))
    mab = np.array([np.median(L[..., 1]), np.median(L[..., 2])]); da = np.hypot(L[..., 1] - mab[0], L[..., 2] - mab[1]); r['accent'] = float((da > 30).mean()); r['shift'] = float(np.linalg.norm(L[near][:, 1:].mean(0) - L[farz][:, 1:].mean(0))) if near.sum() > 50 and farz.sum() > 50 else np.nan; r['clean'] = float(((mx > .985) | (mx < .015)).mean())
    # the frame
    yy, xx = np.mgrid[0:180, 0:320]; rr = np.hypot((yy / 180 - .5), (xx / 320 - .5)); c, rim = rr < .24, rr > .42; r['pop'] = float(np.linalg.norm(L[c].mean(0) - L[rim].mean(0)) + abs(y[c].std() - y[rim].std()) * 100); r['frontdark'] = (float(ys[midz].mean() - ys[near].mean()) if midz.sum() > 50 and near.sum() > 50 else np.nan)
    dtl = U(np.abs(y - G(y, 2)), 15); r['focus'] = float(dtl[c].mean() / max(dtl[rim].mean(), 1e-4)); r['balance'] = float(abs(ys[:, :160].mean() - ys[:, 160:].mean())); r['sizes'] = float(np.std([np.log(max(band(i, i + 1), .1)) for i in range(5)]))
    return r

def table(rows): K = [k for g in KEYS.values() for k in g]; return np.array([[r.get(k, np.nan) for k in K] for r in rows], np.float32), K
if __name__ == '__main__':
    out, L = sys.argv[1], json.load(open(sys.argv[2])); N, R, DD = [], [], []
    if os.path.exists(out): z = np.load(out); old = dict(zip(z['n'], z['x'])); oldd = dict(zip(z['n'], z['d']))
    else: old, oldd = {}, {}
    K = table([])[1]
    for i, (n, p) in enumerate(L):
        if n in old: N.append(n); R.append(old[n]); DD.append(oldd[n]); continue
        try: a = norm(p); d = depth(a); r = measure(a, d)
        except Exception as x: print('skip', n, x, flush=True); continue
        N.append(n); R.append(table([r])[0][0]); DD.append((np.asarray(Image.fromarray((d * 255).astype(np.uint8)).resize((80, 45), Image.BOX))))
        if i % 100 == 0: print(i, 'of', len(L), flush=True)
        if len(N) % 300 == 0: np.savez_compressed(out, n=np.array(N), x=np.stack(R), k=np.array(K), d=np.stack(DD))
    np.savez_compressed(out, n=np.array(N), x=np.stack(R), k=np.array(K), d=np.stack(DD)); print('saved', len(N))
