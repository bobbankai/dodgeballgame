"""All pictures of the study in one table: what two public picture models see in them, what measure.py measured, what words fit them.
   Nothing here holds a picture, only numbers. JUDGE = folder with the numbers (see README.md)."""
import json, os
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

def load(locked=False):
    """locked = also give the games that were locked away (only for the last test)"""
    A = json.load(open(J + '/all.json')); at = {p: n for n, p in A}; F, X = {}, {}
    for f, l in (('train.npz', 'list.json'), ('train_c.npz', 'list_c.json')):
        if not os.path.exists(f'{J}/{f}'): continue
        z = np.load(f'{J}/{f}'); L = json.load(open(f'{J}/{l}')); key = dict(L) if len(dict(L)) == len(L) else None; names = list(z['n']); s, d = z['s'], z['d']; i = 0
        for n, p in L:   # (pictures that could not be read are missing in the numbers)
            if i < len(names) and names[i] == n:
                if p in at: F[at[p]] = (s[i], d[i])
                i += 1
    for f in ('measA.npz', 'measB.npz'):
        if os.path.exists(f'{J}/{f}'): z = np.load(f'{J}/{f}'); K = list(z['k']); X.update(zip(z['n'], z['x']))
    W = np.load(J + '/words.npz'); N = sorted(n for n in F if (n in X or not X) and (locked or not GAMES[n.split('/')[1]].get('locked')))
    T = dict(n=np.array(N)); T['cls'] = np.array([n.split('/')[0] for n in N]); T['game'] = np.array([n.split('/')[1] for n in N]); T['fam'] = np.array([GAMES[g]['family'] for g in T['game']]); T['locked'] = np.array([bool(GAMES[g].get('locked')) for g in T['game']])
    s = np.stack([F[n][0] for n in N]); d = np.stack([F[n][1] for n in N]); T['s'], T['d'] = s, d; T['words'] = words(s, W)
    if X: T['x'] = np.stack([X[n] for n in N]).astype(np.float32); T['k'] = K
    T['drawn'] = np.array([GAMES[g].get('look') == 'drawn' for g in T['game']]); return T
