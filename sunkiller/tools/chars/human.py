"""One human being for everybody in the game: MakeHuman's base mesh (CC0, "hm08") shaped by its targets (CC0) into any age, build
and face, always with the same points in the same order. So one set of face movements, one set of weights and one picture layout
fit all of them: a girl of six and the same girl at thirteen are the same points at two ages.

    h = Human(DATA)                                   DATA = folder with 3dobjs/ targets/ rigs/ (mpfb's data)
    h.macro(male=1, age=.42, muscle=.6, weight=.4)    0 baby .. .1875 child .. .5 young grown-up .. 1 old, as MakeHuman counts
    h.add('nose/nose-hump-incr', .3)                  any target, any strength; names with l-/r- are set on both sides by both()
    P = h.points()                                    metres, y up, facing +z, feet on the ground (the character's left is +x)
    h.units('faceunits')                              the 52 movements of the face as {name: offsets in metres}
Only the numbers of MakeHuman are used here, none of its program."""
import os, gzip, json, itertools
import numpy as np

class Human:
    def __init__(s, data, more=()):
        s.data, s.more = data, list(more); V, T, F, FT, G = [], [], [], [], []; g = 'body'
        for L in open(os.path.join(data, '3dobjs/base.obj')):
            q = L.split()
            if not q: continue
            if q[0] == 'v': V.append(q[1:4])
            elif q[0] == 'vt': T.append(q[1:3])
            elif q[0] == 'g': g = q[1]
            elif q[0] == 'f': a = [x.split('/') for x in q[1:]]; F.append([int(x[0]) - 1 for x in a]); FT.append([int(x[1]) - 1 for x in a]); G.append(g)
        s.base = np.array(V, float); s.uv = np.array(T, float); s.F = np.array([f if len(f) == 4 else f + f[-1:] for f in F]); s.FT = np.array([f if len(f) == 4 else f + f[-1:] for f in FT]); s.G = np.array(G); s.mix = {}; s.cache = {}
    # ── shapes ──
    def target(s, name):
        """offsets of a target, in the base's own unit (a tenth of a metre)"""
        if name not in s.cache:
            for root in [os.path.join(s.data, 'targets')] + s.more:
                for e in ('.target.gz', '.target'):
                    f = os.path.join(root, name + e)
                    if os.path.exists(f):
                        D = np.zeros_like(s.base)
                        for L in (gzip.open(f, 'rt') if e.endswith('gz') else open(f)):
                            q = L.split()
                            if len(q) == 4 and q[0][0] != '#': D[int(q[0])] = [float(x) for x in q[1:]]
                        s.cache[name] = D; return D
            raise FileNotFoundError(name)
        return s.cache[name]
    def add(s, name, k): s.mix[name] = s.mix.get(name, 0) + k; return s
    def both(s, name, k):
        """'eyes/eye-scale-incr' -> the left and the right one"""
        d, n = name.split('/'); s.add(f'{d}/l-{n}', k); return s.add(f'{d}/r-{n}', k)
    def macro(s, male=1.0, age=0.5, muscle=0.5, weight=0.5, proportions=0.5, height=0.5, race=(0, 0, 1)):
        """the big ones, mixed as MakeHuman mixes them. race: african, asian, caucasian"""
        two = lambda x, L: next(([(a, (hi - x) / (hi - lo)), (b, (x - lo) / (hi - lo))] for lo, hi, a, b in L if lo <= x <= hi))
        g = [('male', male), ('female', 1 - male)]; A = two(age, [(0, .1875, 'baby', 'child'), (.1875, .5, 'child', 'young'), (.5, 1, 'young', 'old')]); M = two(muscle, [(0, .5, 'minmuscle', 'averagemuscle'), (.5, 1, 'averagemuscle', 'maxmuscle')]); W = two(weight, [(0, .5, 'minweight', 'averageweight'), (.5, 1, 'averageweight', 'maxweight')]); d = 'macrodetails/'
        for (r, a), (n, b), (o, c) in itertools.product(zip(('african', 'asian', 'caucasian'), race), g, A):
            if a * b * c > 1e-6: s.add(f'{d}{r}-{n}-{o}', a * b * c)
        for (n, b), (o, c), (m, e), (w, f) in itertools.product(g, A, M, W):
            k = b * c * e * f
            if k < 1e-6: continue
            s.add(f'{d}universal-{n}-{o}-{m}-{w}', k)
            if abs(proportions - .5) > 1e-6: s.add(f'{d}proportions/{n}-{o}-{m}-{w}-' + ('idealproportions' if proportions > .5 else 'uncommonproportions'), k * abs(proportions - .5) * 2)
            if abs(height - .5) > 1e-6: s.add(f'{d}height/{n}-{o}-{m}-{w}-' + ('maxheight' if height > .5 else 'minheight'), k * abs(height - .5) * 2)
        return s
    def raw(s): P = s.base.copy(); [P.__iadd__(s.target(n) * k) for n, k in s.mix.items() if abs(k) > 1e-6]; return P
    def points(s): P = s.raw() * .1; b = np.unique(s.F[s.G == 'body']); P[:, 1] -= P[b, 1].min(); return P
    def units(s, folder, scale=None):
        """every target of a folder as offsets in metres (as large as this face is, not as large as the one they were made on)"""
        k = .1 * (scale or 1); out = {}
        for root in [os.path.join(s.data, 'targets')] + s.more:
            d = os.path.join(root, folder)
            if os.path.isdir(d):
                for f in sorted(os.listdir(d)): n = f.replace('.gz', '').replace('.target', ''); out[n] = s.target(folder + '/' + n) * k
        return out
    def joint(s, name, P=None): """middle of a joint's little box""" ; P = s.points() if P is None else P; return P[np.unique(s.F[s.G == 'joint-' + name])].mean(0)
    def part(s, *names): return np.isin(s.G, names)
