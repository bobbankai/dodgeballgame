"""All pictures of the study in one table: what two public picture models see in them, what measure.py measured, what words fit them.
   Nothing here holds a picture, only numbers. JUDGE = folder with the numbers (see README.md)."""
import glob, json, os
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); J = os.environ.get('JUDGE', '')
GAMES = json.load(open(HERE + '/games.json')); RANK = dict(cheap=0, mid=1, aaa=2)
CRIT = ['light', 'shadow', 'air', 'material', 'detail', 'colour', 'frame']
unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-9)

def describe(s, d):
    """four looks (the whole picture and three parts) -> one row: the whole counts as much as the parts together"""
    s, a, b = unit(s), unit(d[..., :768]), unit(d[..., 768:]); f = lambda x: (x[:, 0] + x[:, 1:].mean(1)) / 2
    return np.concatenate([f(s) * 3.0, f(a), f(b)], 1).astype(np.float32)   # (SigLIP's numbers lie closer together)

def words(s, W):
    """how much better the good words fit than the bad ones, for each criterion"""
    e = unit(s); full = e[:, 0]; parts = e.mean(1); return {k: 50 * ((full @ W[k][0] - full @ W[k][1]) + (parts @ W[k][0] - parts @ W[k][1])) for k in W.files}

def load(locked=False, only=None):
    """locked = also give the games that were locked away (only for the last test). JUDGE/look*.npz: n = 'group/game/number', s = [pictures, 4 looks, 768] from SigLIP 2, d = [pictures, 4, 1536] from DINOv2; JUDGE/craft/*.npz: n, x, k from measure.py"""
    F = [np.load(f, mmap_mode='r') for f in sorted(glob.glob(J + '/look*.npz'))]; C = [np.load(f) for f in sorted(glob.glob(J + '/craft/*.npz'))]; X = {}
    for z in C: K = list(z['k']); X.update(zip(z['n'], z['x']))
    N, s, d = [], [], []; seen = set()
    for z in F:
        n = [str(x) for x in z['n']]; own = lambda x: GAMES[x.split('/')[1]]; keep = [i for i, x in enumerate(n) if x not in seen and x.split('/')[1] in GAMES and (locked or not own(x).get('locked')) and (x in X or not X) and (only is None or own(x)['group'] in only)]; seen.update(n[i] for i in keep); N += [n[i] for i in keep]; s.append(z['s'][keep].astype(np.float32)); d.append(z['d'][keep].astype(np.float32))
    s, d = np.concatenate(s), np.concatenate(d); o = np.argsort(N); N = [N[i] for i in o]; s, d = s[o], d[o]; W = np.load(J + '/words.npz')
    T = dict(n=np.array(N), s=s, d=d); T['game'] = np.array([x.split('/')[1] for x in N]); T['cls'] = np.array([GAMES[g]['group'] for g in T['game']]); T['fam'] = np.array([GAMES[g]['family'] for g in T['game']]); T['locked'] = np.array([bool(GAMES[g].get('locked')) for g in T['game']]); T['words'] = words(s, W)
    if X: T['x'] = np.stack([X[n] for n in N]).astype(np.float32); T['k'] = K
    T['drawn'] = np.array([GAMES[g].get('look') == 'drawn' for g in T['game']]); return T
