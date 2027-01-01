"""Teaches the picture judge and tests it on games it has never seen.
   Three groups of games, in order: cheap, mid-size, AAA. Three kinds of evidence:
     look    what two public picture models see (SigLIP 2, DINOv2), the whole picture and three parts of it
     craft   what measure.py measured: light, shadow, air, material, detail, colour, frame
     words   how much better words about good rendering fit than words about bad rendering
   Rules against fooling oneself:
     - games of one series are never split between learning and testing
     - every game counts the same however many pictures it has, every group the same
     - a fifth of all games is locked away (games.json) and only opened with --final, after everything is decided
     - store pictures of big games show fewer bars and menus and more people than those of small ones. That is no quality, so the pictures are
       weighed until bars, people and a drawn look are spread the same over all groups; what is left of it is held at the mean when judging
   usage: JUDGE=<folder> learn.py [--final] [--save judge.npz]"""
import sys, os, json
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from study import load, GAMES, RANK, CRIT
from measure import KEYS
SIDE = ['hud', 'people', 'style']   # what a picture shows, not how well it is made
MARKS = [c for c in CRIT if c != 'frame']
sig = lambda x: 1 / (1 + np.exp(-np.clip(x, -30, 30)))

def folds(fam, cls, k=6, seed=0):
    """families into k parts, every part with the same share of each group"""
    r = np.random.default_rng(seed); part = {}
    for c in np.unique(cls):
        f = np.unique(fam[cls == c]); r.shuffle(f)
        for i, x in enumerate(f): part.setdefault(x, i % k)
    return np.array([part[f] for f in fam])

def weigh(cls, game, groups, Z=None):
    """each game the same, each group the same; and with Z (what a picture shows) spread the same over the groups"""
    w = np.zeros(len(cls))
    for c in groups:
        m = cls == c; g, n = np.unique(game[m], return_counts=True); d = dict(zip(g, n)); w[m] = [1 / d[x] for x in game[m]]; w[m] /= w[m].sum()
    w *= len(cls) / len(groups)
    if Z is not None:
        q = LogisticRegression(C=0.3, max_iter=500).fit(np.c_[Z, Z * Z], cls, sample_weight=w); p = q.predict_proba(np.c_[Z, Z * Z]); at = {c: i for i, c in enumerate(q.classes_)}; own = np.array([p[i, at[c]] for i, c in enumerate(cls)])
        w = w * np.clip(1 / (len(groups) * np.maximum(own, 1e-3)), 0.15, 5)
        for c in groups: m = cls == c; w[m] *= len(cls) / len(groups) / w[m].sum()
    return w

class Small:
    """the many numbers of the picture models turned into a few hundred, once, without knowing what is good (locked games take no part)"""
    def __init__(s, B, dim=128):
        s.b = []
        for X in B: mu = X.mean(0); A = X - mu; v, U = np.linalg.eigh(A.T @ A / len(A)); o = np.argsort(-v)[:dim]; s.b.append((mu.astype(np.float32), (U[:, o] / np.sqrt(v[o] + v[o][0] * 1e-3)).astype(np.float32)))
    def __call__(s, B): return np.concatenate([(X - mu) @ U for X, (mu, U) in zip(B, s.b)], 1)

class Tidy:
    """measured numbers: holes filled, outliers held, squares added (too much is as wrong as too little)"""
    def fit(s, X, w): s.med = np.nanmedian(X, 0); X = np.where(np.isnan(X), s.med, X); s.lo, s.hi = np.percentile(X, 1.5, axis=0), np.percentile(X, 98.5, axis=0); Y = np.clip(X, s.lo, s.hi); q = w / w.sum(); s.mu = q @ Y; s.sd = np.sqrt(q @ (Y - s.mu) ** 2) + 1e-6; return s
    def __call__(s, X): X = np.where(np.isnan(X), s.med, X); Z = (np.clip(X, s.lo, s.hi) - s.mu) / s.sd; return np.concatenate([Z, (Z * Z - 1) * 0.5], 1)

TOPS = [(('aaa', 'mid'), ('cheap',)), (('aaa',), ('mid',))]   # two questions, one after the other: is it more than cheap? and if so, is it AAA or mid-size? (cheap games have no say in the second one)
BELOW = 0.25   # how much the cheap games may say in the second question, next to the mid-size ones
def ask(A, cls, w, C, tops=TOPS):
    """straight rules, one for each question; both answers weigh the same"""
    out = []
    for n, (top, low) in enumerate(tops):
        m = np.isin(cls, top + low + (('cheap',) if n and BELOW else ())); y = np.isin(cls[m], top).astype(int); u = w[m] * (np.where(cls[m] == 'cheap', BELOW, 1) if n else 1); v = u * np.where(y == 1, 0.5 * len(y) / (u * y).sum(), 0.5 * len(y) / (u * (1 - y)).sum()); q = LogisticRegression(C=C[n] if isinstance(C, tuple) else C, max_iter=800).fit(A[m], y, sample_weight=v); out.append((q.coef_[0], q.intercept_[0]))
    return out
say = lambda A, q: np.stack([A @ a + b for a, b in q], 1)

class Judge:
    """look, craft and words, each with its own rules; then how much each of them is worth, learned from pictures that none of them had seen"""
    def __init__(s, C=(0.004, 0.004), Cc=(0.03, 0.01), fair=True): s.C, s.Cc, s.fair = C, Cc, fair
    def inputs(s, T, i, fit=None, w=None):
        Z = T['z'][i]; look = T['small'][i]; W = T['w'][i]
        if fit: s.tc = {g: Tidy().fit(np.c_[T['craft'][g][i], T['wd'][g][i]], w) for g in CRIT}; s.tw = Tidy().fit(W, w)
        c = {g: s.tc[g](np.c_[T['craft'][g][i], T['wd'][g][i]]) for g in CRIT}; return dict(look=look, craft=np.concatenate([c[g] for g in CRIT], 1), words=s.tw(W), **{'m_' + g: c[g] for g in MARKS}), Z
    def fit(s, T, i, deep=True):
        cls, game, fam = T['cls'][i], T['game'][i], T['fam'][i]; keep = np.isin(cls, list(RANK)); i, cls, game, fam = i[keep], cls[keep], game[keep], fam[keep]; g3 = [c for c in RANK if (cls == c).any()]
        w = weigh(cls, game, g3, T['z'][i] if s.fair else None); X, Z = s.inputs(T, i, True, w); s.zm = (w[:, None] * Z).sum(0) / w.sum(); nz = Z.shape[1]
        s.r = {k: ask(np.c_[A, Z - s.zm], cls, w, s.C if k == 'look' else s.Cc) for k, A in X.items()}   # (what is left of bars, people and a drawn look gets its own weight here, and is left out when judging)
        s.r = {k: [(a[:-nz], b) for a, b in q] for k, q in s.r.items()}
        if deep:   # how much each kind of evidence is worth
            f = folds(fam, cls, 4, 11); V = None
            for k in range(4):
                a, b = f != k, f == k; J = Judge(s.C, s.Cc, s.fair).fit(T, i[a], False); v = J.parts(T, i[b]); V = {q: np.zeros((len(i), 2)) for q in v} if V is None else V
                for q in v: V[q][b] = v[q]
            s.mix = []
            for n, (top, low) in enumerate(TOPS):
                m = np.isin(cls, top + low); y = np.isin(cls[m], top).astype(int); u = w[m]; A = np.stack([V[k][m][:, n] for k in ('look', 'craft', 'words')], 1); g = game[m]; G = np.unique(g)   # (weighed game by game: single pictures say little)
                A = np.array([A[g == x].mean(0) for x in G]); y = np.array([y[g == x][0] for x in G]); q = LogisticRegression(C=0.5, max_iter=500, class_weight='balanced').fit(A, y); a = np.maximum(q.coef_[0], 0); t = A @ a; cut = sorted(t); best = max(cut, key=lambda c: ((t[y == 1] >= c).mean() + (t[y == 0] < c).mean(), -abs(c + q.intercept_[0]))); s.mix.append((a, 0.5 * q.intercept_[0] - 0.5 * best))
        return s
    def parts(s, T, i): X, _ = s.inputs(T, i); return {k: say(A, s.r[k]) for k, A in X.items()}
    def __call__(s, T, i):
        v = s.parts(T, i); v['all'] = np.stack([np.stack([v[k][:, n] for k in ('look', 'craft', 'words')], 1) @ a + b for n, (a, b) in enumerate(s.mix)], 1); return v

def table(T, small=None):
    """everything the judge needs, from what study.py loads"""
    S, D = T['s'], T['d']; u = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-9); B = [u(S[:, 0]), u(S[:, 1:]).mean(1), u(D[:, 0, :768]), u(D[:, 0, 768:]), u(D[:, 1:, :768]).mean(1), u(D[:, 1:, 768:]).mean(1)]; small = small or Small(B); T['small'] = small(B); T['maker'] = small
    K = list(T['k']); T['craft'] = {g: T['x'][:, [K.index(k) for k in KEYS[g]]] for g in CRIT}; W = T['words']; T['wd'] = {g: np.stack([W[g if g in W else 'overall']], 1) for g in CRIT}; T['w'] = np.stack([W[k] for k in ['overall'] + MARKS], 1); z = np.stack([W[k] for k in SIDE], 1); T['zs'] = T['zs'] if 'zs' in T else (z.mean(0), z.std(0)); T['z'] = (z - T['zs'][0]) / T['zs'][1]; return T

def across(T, k=6, seed=0, **o):
    """every picture judged by a judge that never saw its game"""
    f = folds(T['fam'], T['cls'], k, seed); out = {}
    for n in range(k):
        te = np.where(f == n)[0]; v = Judge(**o).fit(T, np.where(f != n)[0])(T, te)
        for q, a in v.items(): out.setdefault(q, np.zeros((len(f), 2)))[te] = a
    return out

def per_game(v, T, m=None):
    m = np.ones(len(T['n']), bool) if m is None else m; G = np.unique(T['game'][m]); return G, np.array([v[m & (T['game'] == g)].mean(0) for g in G]), np.array([T['cls'][T['game'] == g][0] for g in G])
def auc(v, c, hi, lo): m = np.isin(c, [hi, lo]); return roc_auc_score(c[m] == hi, v[m]) if len(set(c[m])) == 2 else float('nan')
def right(v, c, hi, lo): a, b = v[c == hi], v[c == lo]; return ((a > 0).mean() + (b <= 0).mean()) / 2
PAIRS = [('aaa', 'cheap', 'both'), ('aaa', 'mid', 1), ('mid', 'cheap', 0)]
def line(v, T, m=None):
    """AAA against cheap (mean of both answers), AAA against mid-size, mid-size against cheap: how often right, by picture and by game"""
    m = np.ones(len(T['n']), bool) if m is None else m; G, g, c = per_game(v, T, m); s = []
    for hi, lo, q in PAIRS: f = (lambda x: x.mean(1)) if q == 'both' else (lambda x, q=q: x[:, q]); s.append(f"{auc(f(v[m]), T['cls'][m], hi, lo):.3f} {right(f(v[m]), T['cls'][m], hi, lo) * 100:4.1f}% / {auc(f(g), c, hi, lo):.3f} {right(f(g), c, hi, lo) * 100:4.1f}%")
    return ' | '.join(s)
def boxes(v, T, m=None):
    """into which group each game falls"""
    G, g, c = per_game(v, T, m); r = (g[:, 0] > 0).astype(int) + ((g[:, 0] > 0) & (g[:, 1] > 0)); return G, g, c, r
def report(v, T, name=''):
    n = {c: (int((T['cls'] == c).sum()), len(np.unique(T['game'][T['cls'] == c]))) for c in np.unique(T['cls'])}; print(f'{name}: pictures and games', n); head = 'AAA against cheap: picture auc right / game auc right | AAA against mid | mid against cheap'; print(' ' * 10, head)
    for k in v: print(f'{k:10s}', line(v[k], T))
    a = v['all']
    for nm, m in (('no bars', T['z'][:, 0] < np.median(T['z'][:, 0])), ('bars', T['z'][:, 0] >= np.median(T['z'][:, 0])), ('people', T['z'][:, 1] > 0), ('no people', T['z'][:, 1] <= 0), ('drawn', T['drawn']), ('real look', ~T['drawn'])): print(f'  {nm:9s}', line(a, T, m))
    G, g, c, r = boxes(a, T)
    for k in ('cheap', 'soft', 'mid', 'aaa'):
        m = c == k
        if m.any(): print(f'  {k:6s} games judged  cheap {int((r[m] == 0).sum()):3d}  mid {int((r[m] == 1).sum()):3d}  AAA {int((r[m] == 2).sum()):3d}')
    wrong = [(x, k, ['cheap', 'mid', 'AAA'][q], g[i].round(1).tolist()) for i, (x, k, q) in enumerate(zip(G, c, r)) if (k == 'aaa' and q == 0) or (k == 'cheap' and q == 2)]; print('  far off:', '; '.join(f"{GAMES[x]['name']} ({k} -> {q})" for x, k, q, _ in wrong)[:900]); return G, g, c, r

if __name__ == '__main__':
    T = table(load()); v = across(T); report(v, T, 'games it has never seen (while learning, nothing locked opened)')
    if '--fair' in sys.argv: report(across(T, fair=False), T, 'the same without weighing bars and people')
    if '--save' in sys.argv: from judge import keep; J = Judge().fit(T, np.arange(len(T['n']))); print('kept', keep(T, J, v, sys.argv[sys.argv.index('--save') + 1]), 'bytes')
    if '--final' in sys.argv:   # the locked games, once
        L = load(True); m = L['locked']; F = {k: (a[m] if isinstance(a, np.ndarray) and len(a) == len(m) else a) for k, a in L.items()}; F['words'] = {k: a[m] for k, a in L['words'].items()}; F['zs'] = T['zs']; table(F, T['maker']); J = Judge().fit(T, np.arange(len(T['n']))); report(J(F, np.arange(len(F['n']))), F, 'THE LOCKED GAMES')
