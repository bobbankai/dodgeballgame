"""The everyday command: how does a picture of our game stand next to hundreds of pictures of real games?
   usage: JUDGE=<folder with the models> judge.py [name=]picture … [--near sheet.jpg] [--json out.json]
   For every picture: the whole mark and one for light, shadow, air, material, detail and colour, each as its place among the AAA pictures
   (50 = as good as the middle one, below 25 = falls out of the group), and the same among mid-size games. `side` says how unusual the picture is
   in what does not count (bars, people, drawn look): the further out, the less the marks are worth.
   The two picture models are public (SigLIP 2, DINOv2) and stay outside the repository; what was learned is judge.npz next to this file."""
import io, json, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
os.environ.setdefault('TRANSFORMERS_VERBOSITY', 'error'); os.environ.setdefault('HF_HUB_DISABLE_PROGRESS_BARS', '1'); os.environ.setdefault('TQDM_DISABLE', '1')
import measure as M
from learn import Judge, Small, Tidy, table, MARKS, SIDE
from study import CRIT, words

BOX = [(40, 20, 1240, 700), (150, 90, 650, 590), (630, 90, 1130, 590), (390, 150, 890, 650)]   # the whole picture and three parts of it
_net = None
def nets():
    global _net
    if _net is None:
        import torch; from transformers import AutoModel; torch.set_num_threads(int(os.environ.get('TH', '3'))); R = os.environ['JUDGE'] + '/models/'
        _net = [AutoModel.from_pretrained(R + n, local_files_only=True, use_safetensors=True).eval() for n in ('siglip2', 'dinov2')]
    return _net
def look(a):
    """what the two picture models see in a picture that went through measure.norm"""
    import torch; sig, din = nets(); cut = lambda s: np.stack([np.asarray(a.crop(b).resize((s, s), Image.BICUBIC), np.float32) / 255 for b in BOX]); mu, sd = np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32); t = lambda x: torch.from_numpy(x.astype(np.float32)).permute(0, 3, 1, 2)
    with torch.inference_mode(): s = sig.vision_model(pixel_values=t((cut(256) - .5) / .5)).pooler_output; d = din(pixel_values=t((cut(224) - mu) / sd)).last_hidden_state; d = torch.cat([d[:, 0], d[:, 1:].mean(1)], 1)
    return s.numpy().astype(np.float32), d.numpy().astype(np.float32)

def keep(T, J, v, path):
    """everything learned, as one small file; v = the marks each picture got from a judge that had not seen its game"""
    o = {}; c = lambda x: np.asarray(x, np.float32)
    for i, (mu, U) in enumerate(T['maker'].b): o[f'small.mu{i}'], o[f'small.U{i}'] = mu.astype(np.float16), U.astype(np.float16)
    for k, q in J.r.items():
        for n, (a, b) in enumerate(q): o[f'rule.{k}.{n}'] = np.r_[c(a), c(b)]
    for n, (a, b) in enumerate(J.mix): o[f'mix.{n}'] = np.r_[c(a), c(b)]
    for k, t in list(J.tc.items()) + [('words', J.tw)]: o[f'tidy.{k}'] = np.stack([c(t.med), c(t.lo), c(t.hi), c(t.mu), c(t.sd)])
    o['zs'] = np.stack([c(T['zs'][0]), c(T['zs'][1])]); W = np.load(os.environ['JUDGE'] + '/words.npz')
    for k in W.files: o['word.' + k] = W[k].astype(np.float16)
    for k, a in v.items():
        for g in ('cheap', 'mid', 'aaa'): m = T['cls'] == g; o[f'place.{k}.{g}'] = c(np.percentile(a[m].mean(1), np.arange(0, 101, 2))) if m.any() else np.zeros(0, np.float32)
    np.savez_compressed(path, **o); return os.path.getsize(path)

class Kept:
    def __init__(s, path=HERE + '/judge.npz'):
        z = np.load(path); s.z = z; s.small = Small.__new__(Small); s.small.b = [(z[f'small.mu{i}'].astype(np.float32), z[f'small.U{i}'].astype(np.float32)) for i in range(6)]
        s.J = Judge(); rule = lambda k: [(z[f'{k}.{n}'][:-1], z[f'{k}.{n}'][-1]) for n in range(2)]; s.J.r = {k: rule('rule.' + k) for k in ['look', 'craft', 'words'] + ['m_' + g for g in MARKS]}; s.J.mix = rule('mix')
        def tidy(k): t = Tidy(); t.med, t.lo, t.hi, t.mu, t.sd = z['tidy.' + k]; return t
        s.J.tc = {g: tidy(g) for g in CRIT}; s.J.tw = tidy('words')
        class W: files = [k[5:] for k in z.files if k.startswith('word.')]; __getitem__ = lambda _, k: z['word.' + k].astype(np.float32)
        s.W = W()
    def __call__(s, pics):
        """pics: pictures (PIL) or paths -> one dict of marks each"""
        A = [M.norm(p) for p in pics]; F = [look(a) for a in A]; x, k = M.table([M.measure(a) for a in A]); T = dict(s=np.stack([f[0] for f in F]), d=np.stack([f[1] for f in F]), x=x, k=k, zs=(s.z['zs'][0], s.z['zs'][1])); T['words'] = words(T['s'], s.W); T['cls'] = np.array(['?'] * len(A)); table(T, s.small); v = s.J(T, np.arange(len(A))); out = []
        for i in range(len(A)):
            r = {}
            for q, a in v.items():
                for g in ('aaa', 'mid', 'cheap'):
                    p = s.z[f'place.{q}.{g}']
                    if len(p): r[f'{q}.{g}'] = float(np.interp(a[i].mean(), p, np.arange(0, 101, 2)))
                r[q] = float(a[i].mean())
            r['side'] = {n: float(T['z'][i, j]) for j, n in enumerate(SIDE)}; r['numbers'] = {n: float(y) for n, y in zip(k, x[i])}; out.append(r)
        return out

if __name__ == '__main__':
    a = sys.argv[1:]; opt = {k: a[a.index(k) + 1] for k in ('--json',) if k in a}; P = [x for i, x in enumerate(a) if not x.startswith('--') and (i == 0 or a[i - 1] not in ('--json',))]; N = [x.split('=', 1)[0] if '=' in x else os.path.splitext(os.path.basename(x))[0] for x in P]; P = [x.split('=', 1)[-1] for x in P]
    R = Kept()(P); print(f"{'picture':22s} | place among AAA pictures (100 best, 50 the middle one)                    | among mid | score | side"); print(' ' * 22, '| whole ' + ' '.join(f'{m:>8s}' for m in MARKS) + ' |  whole    |')
    for n, r in zip(N, R): print(f'{n[:22]:22s} | {r["all.aaa"]:5.0f} ' + ' '.join(f'{r["m_" + m + ".aaa"]:8.0f}' for m in MARKS) + f' | {r.get("all.mid", float("nan")):5.0f}     | {r["all"]:+5.1f} | ' + ' '.join(f'{k} {x:+.1f}' for k, x in r['side'].items()))
    if '--json' in opt: json.dump(dict(zip(N, R)), open(opt['--json'], 'w'), indent=0)
