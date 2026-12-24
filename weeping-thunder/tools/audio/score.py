"""The score of Weeping Thunder, written as code and played by the GeneralUser GS soundfont through tinysoundfont.
     python tools/audio/score.py <GeneralUser-GS.sf2> [cue ...]
   Two tunes run through everything: Hina's (a counting song, F major leaning on D minor) and Kaito's (the same first
   three notes, turned into a march). Each boss has one of their own. Loops fold their reverb back onto the start."""
import sys, os, math, json, random, subprocess, numpy as np, tinysoundfont as tsf
SR = 44100; OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'audio'); NN = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
P = dict(piano=0, epiano=4, celesta=8, mbox=10, vibes=11, bells=14, dulcimer=15, organ=19, accordion=21, guitar=24, steel=25, muted=28, od=29, dist=30, abass=32, bass=33, pick=34, slap=36, violin=40, viola=41, cello=42, cb=43, trem=44, pizz=45, harp=46, timp=47, str=48, slow=49, choir=52, ooh=53, hit=55, tpt=56, tbn=57, horn=60, brass=61, oboe=68, clar=71, picc=72, flute=73, pan=75, shaku=77, whistle=78, saw=81, warm=89, poly=90, cpad=91, halo=94, sweep=95, sham=106, koto=107, taiko=116, wood=115)
def nk(s):
    n = NN[s[0]]; i = 1
    while s[i] in '#b': n += 1 if s[i] == '#' else -1; i += 1
    return n + 12 * (int(s[i:]) + 1)
def tune(s):
    o = []; t = 0.
    for w in s.replace('|', ' ').split():
        n, d = w.split(':'); d = float(d)
        if n != '-': o.append((t, nk(n), d))
        t += d
    return o, t
QU = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), 'sus': (0, 5, 7), 'dim': (0, 3, 6), 'add9': (0, 4, 7, 14), 'madd9': (0, 3, 7, 14)}
def chord(s):
    b = None
    if '/' in s: s, b = s.split('/')
    i = 1 + (len(s) > 1 and s[1] in '#b'); r = nk(s[:i] + '3'); return r, [r + q for q in QU[s[i:]]], nk(b + '2') if b else r - 12
class Sc:
    def __init__(s, bpm, bars, beats=4, tr=0, seed=1): s.bpm, s.bars, s.B, s.tr = bpm, bars, beats, tr; s.ev = []; s.cc = []; s.ins = {}; s.r = random.Random(seed); s.nx = 0
    def ch(s, prog, vol=100, pan=64, rev=40, drums=False):
        c = 9 if drums else [x for x in range(16) if x != 9][s.nx]; s.nx += 0 if drums else 1; s.ins[c] = (P.get(prog, prog), vol, pan, rev, drums); return c
    def n(s, c, t, k, v, d): s.ev.append((t + s.r.gauss(0, .006), c, int(k + (0 if c == 9 else s.tr)), int(max(1, min(127, v + s.r.randint(-4, 4)))), max(.05, d)))
    def mel(s, c, t, m, v=90, up=0, leg=.96, dyn=True, k=1.):
        for a, n, d in tune(m)[0]: s.n(c, t + a * k, n + up, v + (6 if dyn and a % 4 == 0 else 0) + (4 if d >= 1.5 else 0), d * k * leg)
    def sw(s, c, t0, t1, a, b):
        for i in range(17): u = i / 16; s.cc.append((t0 + (t1 - t0) * u, c, 11, int(a + (b - a) * (.5 - .5 * math.cos(math.pi * u)))))
    def pad(s, c, t, prog, v=66, bl=4., up=12, lead=True):
        pv = None
        for i, x in enumerate(prog):
            _, k, _ = chord(x); k = [q + up for q in k[:4]]
            if pv and lead:
                k = [min((q + 12 * o for o in (-2, -1, 0, 1)), key=lambda z: min(abs(z - w) for w in pv)) for q in k]
            pv = k
            for q in sorted(set(k)): s.n(c, t + i * bl, q, v, bl * .99)
    def bassl(s, c, t, prog, pat, v=92, bl=4., up=0):
        for i, x in enumerate(prog):
            r, _, b = chord(x)
            for a, d, o in pat:
                if a < bl: s.n(c, t + i * bl + a, b + o + up, v + (8 if a == 0 else 0), d)
    def arp(s, c, t, prog, pat, v=64, step=.5, bl=4., up=12, dur=1.):
        for i, x in enumerate(prog):
            _, k, _ = chord(x); k = k + [k[0] + 12, k[1] + 12, k[2] + 12]
            for j in range(int(bl / step)):
                p = pat[j % len(pat)]
                if p is not None: s.n(c, t + i * bl + j * step, k[p] + up, v + (9 if j == 0 else 0), dur)
    def dr(s, c, t, bars, pat, B=None):
        """pat: {key: 'x...' sixteenths over one or more bars; X loud, x mid, o soft}"""
        B = B or s.B
        for k, p in pat.items():
            p = p.replace(' ', ''); L = len(p)
            for j in range(int(bars * B * 4)):
                q = p[j % L]
                if q != '.': s.n(c, t + j / 4, k, {'X': 118, 'x': 96, 'o': 62, '-': 40}[q], .2)
HIN = 'A4:1.5 C5:.5 D5:1 C5:1 | A4:1 G4:.5 F4:.5 G4:2 | A4:1.5 C5:.5 D5:1 F5:1 | E5:.5 D5:.5 C5:3 | D5:1.5 E5:.5 F5:1 D5:1 | C5:1 A4:1 F4:1 A4:1 | G4:1.5 A4:.5 Bb4:1 G4:1 | '
HMAJ = HIN + 'F4:4'; HMIN = HIN + 'A4:4'; HP = ['BbM7', 'C', 'Dm7', 'Am7', 'BbM7', 'F/A', 'Gm7', 'C']; HE = ['BbM7', 'C', 'Dm7', 'Am7', 'BbM7', 'F/A', 'Gm7', 'F']
H2 = 'F5:1.5 E5:.5 D5:1 C5:1 | D5:1 F5:1 A5:2 | G5:1.5 F5:.5 E5:1 C5:1 | D5:3 C5:1 | Bb4:1 D5:1 F5:1 A5:1 | G5:1 F5:.5 E5:.5 F5:1 C5:1 | D5:1 Bb4:1 G4:1 E5:1 | F5:4'; H2P = ['BbM7', 'F/A', 'C', 'Dm7', 'BbM7', 'F/A', 'Gm7', 'F']
KAI = 'A4:.5 C5:.5 D5:1.5 E5:.5 F5:1 | E5:.5 D5:.5 C5:1 A4:2 | Bb4:.5 D5:.5 F5:1.5 G5:.5 A5:1 | G5:.5 F5:.5 E5:2 C5:1 | A4:.5 C5:.5 D5:1.5 E5:.5 F5:1 | G5:1 A5:.5 G5:.5 E5:1 C5:1 | F5:1.5 E5:.5 D5:1 C#5:1 | D5:4'; KP = ['Dm', 'Am', 'Bb', 'C', 'Dm', 'C', 'Bb', 'A']
KB = 'D5:.5 D5:.5 F5:1 E5:.5 D5:.5 C5:1 | D5:1.5 A4:.5 A4:2 | Bb4:.5 C5:.5 D5:1 F5:1 D5:1 | E5:1.5 C5:.5 G4:2 | F5:.5 F5:.5 A5:1 G5:.5 F5:.5 E5:1 | F5:1.5 D5:.5 D5:2 | G5:1 F5:1 E5:1 D5:1 | E5:1 C#5:1 A4:2'; KBP = ['Bb', 'F', 'Gm', 'C', 'Bb', 'F', 'Gm', 'A']
K_, SN, CH_, OH, CR, RD, TM, TL, TH = 36, 40, 42, 46, 49, 51, 47, 43, 50
ROCK = {K_: 'X..x..X. ..x...x.', SN: '....X....... X..o'.replace(' ', ''), CH_: 'x-o-x-o-x-o-x-o-'}; DRIVE = {K_: 'X.x.X.x.X.x.X.xx', SN: '....X.......X...', RD: 'x.o.x.o.x.o.x.o.'}; HALF = {K_: 'X.....x...X.....', SN: '........X.......', CH_: 'x-o-x-o-x-o-x-o-'}
FILL = {SN: '........xxxxXXXX', TH: 'x.x.........', TM: '....x.x.....', K_: 'X.......X.......'}
TAI = 'X..x..x.X.x.xxx.'
def battle(tr, bpm, lead, arp, col, seed, organ=False):
    s = Sc(bpm, 40, tr=tr, seed=seed); d = s.ch(16, 112, 64, 20, True); b = s.ch('pick', 104, 64, 8); g1 = s.ch('dist', 62, 22, 22); g2 = s.ch('dist', 62, 106, 22); st = s.ch('str', 92, 50, 55); l = s.ch(lead, 112, 70, 50); a = s.ch(arp, 88, 88, 45); t = s.ch('taiko', 112, 58, 45); br = s.ch('brass', 88, 80, 50); cq = s.ch(col, 78, 50, 60); hv = s.ch('violin', 74, 78, 50)
    B16 = [(i * .5, .42, 0) for i in range(8)]; R = [(0, .4, 0), (.5, .2, 0), (.75, .2, 0), (1.5, .4, 0), (2, .4, 0), (2.5, .2, 0), (2.75, .2, 0), (3.5, .4, 0)]
    def riff(t0, prog, v=84):
        for i, x in enumerate(prog):
            r, _, bb = chord(x)
            for (q, dd, _) in R:
                for g in (g1, g2): s.n(g, t0 + i * 4 + q, bb + 12, v, dd); s.n(g, t0 + i * 4 + q, bb + 19, v, dd)
    def ost(t0, prog, v=70):
        for i, x in enumerate(prog):
            _, k, _ = chord(x); q = [k[0] + 12, k[2] + 12, k[0] + 24, k[2] + 12, k[1] + 24, k[0] + 24, k[2] + 12, k[1] + 12]
            for j in range(8): s.n(st, t0 + i * 4 + j * .5, q[j], v + (10 if j % 4 == 0 else 0), .4)
    I = ['Dm', 'Dm', 'Bb', 'C']; T = 0; s.n(d, T, CR, 120, 1); riff(T, I); s.bassl(b, T, I, B16); s.dr(d, T, 3, DRIVE); s.dr(d, T + 12, 1, FILL); s.dr(t, T, 4, {38: TAI}); s.arp(a, T, I, [0, 2, 3, 2, 4, 3, 2, 1], 78, .5); T = 16
    for z, (m, pr) in enumerate([(KAI, KP), (KAI, KP)]):
        s.n(d, T, CR, 120, 1); s.dr(d, T, 7, ROCK if z == 0 else DRIVE); s.dr(d, T + 28, 1, FILL); s.bassl(b, T, pr, B16); riff(T, pr, 72 if z == 0 else 84); ost(T, pr, 58 if z == 0 else 68); s.mel(l, T, m, 100, 0); s.pad(cq, T, pr, 58)
        if z: s.mel(br, T, m, 88, -12); s.mel(hv, T, m, 74, 12); s.dr(t, T, 8, {38: TAI})
        else: s.arp(a, T, pr, [None, 2, 3, None, 4, None, 3, 2], 66, .5)
        T += 32
    s.n(d, T, CR, 120, 1); s.dr(t, T, 4, {38: 'X..x..X...x.x.x.', 45: '....X.......X...'}); s.pad(cq, T, KP[:4], 72); s.pad(st, T, KP[:4], 64); s.sw(st, T, T + 16, 60, 118); s.arp(a, T, KP[:4], [0, 1, 2, 3, 4, 3, 2, 1], 80, .25, dur=.4); s.bassl(b, T, KP[:4], [(0, 3.8, 0)]); s.dr(d, T + 12, 1, {SN: 'ooooooooxxxxXXXX', K_: 'x...x...x.x.xxxx'}); T += 16
    s.n(d, T, CR, 124, 1); s.dr(d, T, 7, DRIVE); s.dr(d, T + 28, 1, FILL); s.bassl(b, T, KBP, B16); riff(T, KBP, 88); ost(T, KBP, 66); s.mel(l, T, KB, 104); s.mel(br, T, KB, 90, -12); s.mel(hv, T, KB, 78, 12); s.pad(cq, T, KBP, 70); s.dr(t, T, 8, {38: TAI}); T += 32
    s.n(d, T, CR, 120, 1); s.dr(d, T, 7, ROCK); s.dr(d, T + 28, 1, FILL); riff(T, KP, 80); s.bassl(b, T, KP, B16); ost(T, KP, 70); s.mel(cq, T, KAI, 84, 0); s.arp(a, T, KP, [0, 2, 4, 3, 5, 4, 3, 2], 80, .25, dur=.4); return s
def explore(tr, bpm, lead, arp, pad_, seed, m=HMIN, prog=HP, spark='bells', sparse=False):
    s = Sc(bpm, 32, tr=tr, seed=seed); p = s.ch(pad_, 84, 64, 70); a = s.ch(arp, 80, 46, 60); l = s.ch(lead, 96, 74, 70); c = s.ch('cb', 80, 64, 40); k = s.ch(spark, 54, 92, 80); o = s.ch('ooh', 48, 40, 80); s.pad(p, 0, prog * 4, 58)
    for i in range(16): s.sw(p, i * 8, i * 8 + 8, 74 if i % 2 else 100, 100 if i % 2 else 74)
    s.bassl(c, 0, prog * 4, [(0, 3.6, 0)] if sparse else [(0, 2.4, 0), (2.5, 1.4, 0)], 66); pat = [0, None, 2, None, 4, None, 2, None] if sparse else [0, 2, 3, 4, 3, 2, 1, 2]
    for q in range(4): s.arp(a, q * 32, prog, pat if q % 2 == 0 else ([0, None, 3, 2, None, 4, 3, None] if not sparse else [None, 2, None, 3, None, 4, None, None]), 52 + 5 * (q == 2), .5, dur=1.6)
    s.mel(l, 32, m, 80); s.mel(l, 96, H2, 82); s.pad(o, 96, H2P, 44, up=24)
    for i in range(32):
        if s.r.random() < .4: _, kk, _ = chord((prog * 4)[i]); s.n(k, i * 4 + s.r.choice([1.5, 2.5, 3]), s.r.choice(kk) + 36, 50, 2)
    return s
def shigure():
    s = Sc(172, 64, 3, seed=5); s.n_ = 0; M = 'D5:2 A4:1 | F4:3 | G4:1 A4:1 Bb4:1 | A4:3 | D5:2 E5:1 | F5:2 E5:1 | D5:1 C5:1 Bb4:1 | A4:3 | Bb4:2 D5:1 | G5:3 | A4:2 C5:1 | F5:3 | E5:1 F5:1 G5:1 | E5:2 C#5:1 | D5:3 | D5:3'; PR = ['Dm', 'F', 'Gm', 'A', 'Dm', 'C', 'Bb', 'A', 'Gm', 'C', 'F', 'Bb', 'A7', 'A7', 'Dm', 'Dm']; d = s.ch(16, 108, 64, 25, True); mb = s.ch('mbox', 104, 80, 70); st = s.ch('str', 96, 48, 55); vn = s.ch('violin', 92, 76, 50); cq = s.ch('choir', 88, 60, 70); b = s.ch('pick', 98, 64, 10); g = s.ch('dist', 58, 30, 25); g2 = s.ch('dist', 58, 98, 25); h = s.ch('harp', 84, 90, 60); br = s.ch('brass', 84, 70, 50); t = s.ch('taiko', 110, 60, 45)
    for z in range(4):
        T = z * 48; s.pad(cq if z else st, T, PR, 62 + 6 * z, 3.); s.arp(h, T, PR, [0, 2, 3, 4, 3, 2], 66, .5, 3., dur=.9)
        if z == 0: s.mel(mb, T, M, 92, 12); s.dr(t, T, 16, {38: 'X.......x...'}, 3); s.bassl(b, T, PR, [(0, 2.8, 0)], 80, 3.)
        else:
            s.bassl(b, T, PR, [(0, .9, 0), (1, .45, 0), (1.5, .45, 0), (2, .9, 0)], 96, 3.); s.dr(d, T, 15, {K_: 'X.....x.x...', SN: '....X...X...', CH_: 'x-o-x-o-x-o-'}, 3); s.n(d, T, CR, 118, 1); s.dr(d, T + 45, 1, {SN: 'xxxxXXXXXXXX', K_: 'X...X...X...'}, 3); s.dr(t, T, 16, {38: 'X..x..x.x.x.'}, 3); s.mel(vn, T, M, 94, 12 if z == 3 else 0)
            for i, x in enumerate(PR):
                _, _, bb = chord(x)
                for q in (0, 1.5, 2): [s.n(gg, T + i * 3 + q, bb + 12 + iv, 78 + 4 * z, .45 if q else 1.3) for gg in (g, g2) for iv in (0, 7)]
            if z >= 2: s.mel(br, T, M, 86, -12); s.mel(mb, T, M, 88, 12)
            if z == 3: s.arp(st, T, PR, [0, 2, 3, 2, 4, 3], 74, .5, 3., 12, .4)
    return s
def tsubaki():
    s = Sc(158, 40, seed=6); A = 'E5:1 F5:.5 E5:.5 D5:1 Bb4:1 | A4:2 Bb4:1 D5:1 | E5:1.5 A5:.5 F5:1 E5:1 | D5:.5 Bb4:.5 A4:3 | E5:1 F5:.5 E5:.5 D5:1 Bb4:1 | D5:1.5 E5:.5 F5:1 A5:1 | Bb5:1 A5:.5 F5:.5 E5:1 D5:1 | E5:4'; PA = ['Am', 'Bb', 'Dm', 'Am', 'Am', 'Dm', 'Bb', 'E']; C2 = 'A5:1 G5:.5 F5:.5 E5:1 F5:1 | D5:2 A4:2 | Bb4:1 D5:1 F5:1 E5:1 | C5:2 G4:2 | A4:1 C5:1 E5:1 D5:1 | F5:1.5 E5:.5 D5:2 | Bb4:1 D5:1 F5:1 Bb5:1 | A5:2 G#5:2'; PC = ['Dm', 'Dm', 'Gm', 'C', 'F', 'Dm', 'Bb', 'E']
    d = s.ch(16, 108, 64, 22, True); t = s.ch('taiko', 122, 56, 45); w = s.ch('wood', 78, 90, 30); sh = s.ch('sham', 106, 40, 30); sh2 = s.ch('sham', 90, 92, 30); fl = s.ch('picc', 92, 72, 60); sk = s.ch('shaku', 104, 64, 60); b = s.ch('slap', 98, 64, 10); g = s.ch('dist', 60, 26, 22); g2 = s.ch('dist', 60, 102, 22); st = s.ch('str', 88, 56, 55); cq = s.ch('choir', 78, 64, 70); ko = s.ch('koto', 92, 84, 45)
    RF = [69, 69, 70, 69, 74, 69, 76, 74, 69, 69, 70, 69, 77, 76, 74, 70]; Bp = [(0, .4, 0), (.75, .2, 0), (1.5, .4, 12), (2, .4, 0), (2.75, .2, 0), (3.5, .4, 12)]
    def rf(T, pr, v, c): [s.n(c, T + i * 4 + j / 4, k - 12 + (0 if chord(x)[0] % 12 in (9, 2) else 0), v + (14 if j % 4 == 0 else 0), .2) for i, x in enumerate(pr) for j, k in enumerate(RF)]
    for z, (m, pr) in enumerate([(None, ['Am', 'Am', 'Bb', 'Am'] * 2), (A, PA), (A, PA), (C2, PC), (A, PA)]):
        T = z * 32; s.dr(t, T, 8, {38: 'X..X..X.X.X.XXX.', 45: '....x..x....x..x'}); s.dr(w, T, 8, {76: 'x...x...x..xx.x.'}); s.n(d, T, CR, 118, 1)
        if z != 3: rf(T, pr, 74, sh)
        else: s.arp(ko, T, pr, [0, 2, 3, 4, 5, 4, 3, 2], 80, .25, dur=.5); s.pad(cq, T, pr, 70)
        if z: s.bassl(b, T, pr, Bp, 98); s.dr(d, T, 7, {K_: 'X..X..X.X...X.x.', SN: '....X.......X..o', OH: '..x...x...x...x.'}); s.dr(d, T + 28, 1, FILL)
        if z in (2, 3, 4): [s.n(gg, T + i * 4 + q, chord(x)[2] + 12 + iv, 82, .35) for i, x in enumerate(pr) for q in (0, .75, 1.5, 2, 2.75, 3.5) for gg in (g, g2) for iv in (0, 7)]
        if m: s.mel(sk if z in (1, 3) else fl, T, m, 100, 0 if z in (1, 3) else 0); s.pad(st, T, pr, 60)
        if z in (2, 4): s.mel(sk, T, m, 92, 0); s.mel(sh2, T, m, 88, -12)
        if z == 4: s.mel(cq, T, m, 80, -12)
    return s
def mio():
    s = Sc(176, 40, tr=0, seed=7); M = 'B4:1.5 E5:.5 F#5:1 G5:1 | F#5:1 D5:1 B4:2 | C5:1.5 E5:.5 G5:1 F#5:1 | D5:2 B4:2 | A4:1 C5:1 E5:1 A5:1 | G5:1 F#5:1 D5:1 F#5:1 | E5:1.5 D5:.5 C5:1 B4:1 | B4:2 D#5:2'; PR = ['Em', 'D', 'C', 'G', 'Am', 'D', 'C', 'B7']; N = 'G5:2 F#5:1 E5:1 | D5:3 B4:1 | E5:2 D5:1 C5:1 | B4:4 | C5:1.5 D5:.5 E5:1 G5:1 | F#5:1.5 G5:.5 A5:2 | B5:1 A5:1 G5:1 F#5:1 | E5:2 F#5:2'; PN = ['C', 'G/B', 'Am', 'Em', 'C', 'D', 'Em', 'B7']; d = s.ch(16, 106, 64, 22, True); br = s.ch(40, 0, 64, 0); p = s.ch('piano', 104, 44, 45); ac = s.ch('accordion', 80, 84, 45); vn = s.ch('violin', 98, 72, 50); st = s.ch('str', 90, 52, 55); b = s.ch('pick', 98, 64, 10); g = s.ch('dist', 56, 26, 22); g2 = s.ch('dist', 56, 102, 22); cq = s.ch('choir', 78, 62, 70); wh = s.ch('whistle', 66, 90, 70); hn = s.ch('horn', 90, 60, 55)
    TR = {SN: 'xooxooxoxooxooxo', K_: 'X...x...X...x...', CH_: '..x...x...x...x.'}
    for z, (m, pr) in enumerate([(None, PR), (M, PR), (M, PR), (N, PN), (M, PR)]):
        T = z * 32; s.dr(d, T, 7 if z else 8, TR if z in (0, 1, 3) else {**DRIVE, SN: 'ooooXooooooXXoo'.ljust(16, 'o')}); s.n(d, T, CR, 116, 1); z and s.dr(d, T + 28, 1, FILL); s.arp(p, T, pr, [0, 3, 2, 3, 4, 3, 2, 3], 78, .5, dur=.5); s.bassl(b, T, pr, [(i * .5, .4, 0 if i % 4 else -0) for i in range(8)], 90); s.pad(ac if z < 3 else cq, T, pr, 60)
        if m: s.mel(vn, T, m, 98); s.pad(st, T, pr, 58)
        if z in (2, 4): s.mel(hn, T, m, 92, -12); [s.n(gg, T + i * 4 + q, chord(x)[2] + 12 + iv, 80, .4) for i, x in enumerate(pr) for q in (0, .5, 1.5, 2, 2.5, 3.5) for gg in (g, g2) for iv in (0, 7)]
        if z in (3, 4): s.mel(wh, T, m, 76, 12)
    return s
def itsuki():
    s = Sc(182, 48, seed=8); M = 'E5:1.5 D#5:.5 C#5:1 B4:1 | D#5:1.5 C#5:.5 B4:1 F#4:1 | G#4:1 B4:1 D#5:1 B4:1 | C#5:3 G#4:1 | E5:1.5 F#5:.5 G#5:1 E5:1 | D#5:1 F#5:1 B5:1 F#5:1 | G#5:1.5 F#5:.5 E5:1 D#5:1 | C#5:4'; PR = ['A', 'B', 'G#m', 'C#m', 'A', 'B', 'G#7', 'C#m']; N = 'C#5:.5 C#5:.5 E5:1 D#5:1 C#5:1 | B4:1.5 G#4:.5 G#4:2 | A4:1 C#5:1 E5:1 F#5:1 | G#5:2 F#5:1 E5:1 | F#5:1.5 E5:.5 D#5:1 E5:1 | C#5:2 G#4:2 | A4:1 B4:1 C#5:1 E5:1 | D#5:2 B#4:2'; PN = ['F#m', 'G#m', 'A', 'E', 'F#m', 'C#m', 'A', 'G#']; d = s.ch(16, 112, 64, 20, True); p = s.ch('piano', 112, 50, 45); st = s.ch('str', 96, 58, 55); vn = s.ch('violin', 94, 78, 50); vc = s.ch('cello', 96, 44, 50); b = s.ch('pick', 104, 64, 8); g = s.ch('dist', 66, 20, 22); g2 = s.ch('dist', 66, 108, 22); ld = s.ch('od', 82, 74, 45); cq = s.ch('choir', 74, 62, 70); t = s.ch('taiko', 104, 58, 45)
    def gt(T, pr, v): [s.n(gg, T + i * 4 + q, chord(x)[2] + 12 + iv, v, dd) for i, x in enumerate(pr) for q, dd in ((0, .9), (1, .4), (1.5, .4), (2, .4), (2.5, .9), (3.5, .4)) for gg in (g, g2) for iv in (0, 7)]
    for z, (m, pr) in enumerate([(M, PR), (M, PR), (N, PN), (M, PR), (N, PN), (M, PR)]):
        T = z * 32
        if z == 0: s.mel(p, T, m, 96); s.arp(p, T, pr, [0, 2, 3, 2, 4, 2, 3, 2], 60, .5, up=0, dur=.8); s.pad(st, T, pr, 50); s.sw(st, T, T + 32, 50, 112); s.dr(d, T + 28, 1, {SN: 'ooooxxxxxxxxXXXX', K_: 'x...x...x.x.xxxx'}); continue
        s.n(d, T, CR, 122, 1); s.dr(d, T, 7, DRIVE if z in (1, 3, 5) else ROCK); s.dr(d, T + 28, 1, FILL); s.bassl(b, T, pr, [(i * .5, .42, 0) for i in range(8)], 98); gt(T, pr, 86 if z in (1, 3, 5) else 72); s.arp(p, T, pr, [0, 3, 4, 5, 4, 3, 2, 3], 76, .25 if z in (3, 5) else .5, dur=.4); s.pad(st, T, pr, 62)
        s.mel(vn if z != 2 else p, T, m, 100, 0 if z != 5 else 0); z in (3, 5) and s.mel(ld, T, m, 88, 0); z in (1, 3, 4, 5) and s.mel(vc, T, m, 90, -12); z >= 4 and s.mel(cq, T, m, 78, 0); z == 5 and s.dr(t, T, 8, {38: TAI})
    return s
def kokurai():
    s = Sc(168, 40, tr=0, seed=9); IN = 'A4:1.5 F#4:.5 F4:1 Eb4:1 | D4:3 Eb4:1 | A4:1.5 C5:.5 Eb5:1 D5:1 | A4:4 | Bb4:1.5 A4:.5 Bb4:1 D5:1 | C#5:1 E5:1 G5:1 E5:1 | F5:1.5 Eb5:.5 D5:1 C5:1 | C#5:4'; PR = ['Dm', 'Eb', 'Cm', 'Dm', 'Gm', 'A7', 'Bb', 'A']; d = s.ch(16, 114, 64, 18, True); b = s.ch('pick', 108, 64, 6); g = s.ch('dist', 76, 18, 18); g2 = s.ch('dist', 76, 110, 18); cq = s.ch('choir', 96, 60, 70); st = s.ch('str', 92, 70, 50); br = s.ch('brass', 92, 78, 50); o = s.ch('organ', 70, 50, 60); t = s.ch('taiko', 116, 56, 45); mb = s.ch('mbox', 88, 90, 80); hi = s.ch('hit', 96, 64, 50); tr = s.ch('trem', 84, 40, 55)
    RI = [(0, 0), (.5, 0), (1, 0), (1.25, 0), (1.5, 3), (2, 0), (2.5, 1), (3, 0), (3.25, 0), (3.5, 6)]
    def rf(T, bars, v): [s.n(gg, T + i * 4 + q, 38 + iv + k, v, .3) for i in range(bars) for q, iv in RI for gg in (g, g2) for k in (0, 7)]; [s.n(b, T + i * 4 + q, 38 - 12 + iv + 12, v + 8, .35) for i in range(bars) for q, iv in RI]
    for z in range(5):
        T = z * 32; s.n(d, T, CR, 122, 1)
        if z == 2: s.mel(mb, T, HMIN, 90, 12); s.pad(tr, T, HP, 50); s.sw(tr, T, T + 32, 50, 116); s.dr(t, T, 8, {38: 'X.......x.x.....'}); s.dr(d, T + 28, 1, {SN: 'ooooxxxxXXXXXXXX', K_: 'X.X.X.X.XXXXXXXX'}); continue
        s.dr(d, T, 7, {K_: 'X.xxX.x.X.xxX.xx', SN: '....X.......X...', CH_: 'x.o.x.o.x.o.x.o.'}); s.dr(d, T + 28, 1, FILL); s.dr(t, T, 8, {38: TAI})
        if z in (0, 1): rf(T, 8, 88)
        else: [s.n(gg, T + i * 4 + q, chord(x)[2] + 12 + iv, 88, .4) for i, x in enumerate(PR) for q in (0, .5, 1, 1.5, 2, 2.5, 3, 3.5) for gg in (g, g2) for iv in (0, 7)]; s.bassl(b, T, PR, [(i * .5, .42, 0) for i in range(8)], 102)
        z and s.mel(cq, T, IN, 92, 0); z and s.pad(o, T, PR, 60); z >= 3 and s.mel(br, T, IN, 94, -12); z >= 3 and s.arp(st, T, PR, [0, 2, 3, 4, 3, 2, 3, 2], 76, .25, dur=.3)
        for q in (0, 16): s.n(hi, T + q, 50, 90, .6)
    return s
def storm():
    s = Sc(150, 56, seed=10); d = s.ch(16, 112, 64, 25, True); b = s.ch('pick', 102, 64, 8); g = s.ch('dist', 66, 20, 25); g2 = s.ch('dist', 66, 108, 25); cq = s.ch('choir', 104, 60, 75); st = s.ch('str', 98, 52, 60); vn = s.ch('violin', 96, 80, 55); br = s.ch('brass', 96, 74, 55); hn = s.ch('horn', 96, 48, 60); t = s.ch('taiko', 120, 60, 50); ti = s.ch('timp', 100, 64, 50); p = s.ch('piano', 92, 90, 50); be = s.ch('bells', 90, 64, 70); M8 = [(i * .5, .42, 0) for i in range(8)]
    def big(T, pr, m, full, bl=8.):
        n = int(len(pr) * bl / 4); s.n(d, T, CR, 124, 1); s.dr(d, T, n - 1, DRIVE if full else HALF); s.dr(d, T + (n - 1) * 4, 1, FILL); s.dr(t, T, n, {38: TAI if full else 'X..x..X...x.x.x.'}); s.pad(st, T, pr, 66, bl); s.mel(cq, T, m, 96, 0, k=bl / 4); s.mel(br if full else hn, T, m, 92, -12, k=bl / 4); full and s.mel(vn, T, m, 92, 12, k=bl / 4)
        for i, x in enumerate(pr):
            r, k, bb = chord(x); [s.n(b, T + i * bl + j * .5, bb, 96, .42) for j in range(int(bl * 2))]; [s.n(gg, T + i * bl + q, bb + 12 + iv, 84, .9) for q in np.arange(0, bl, 1.) for gg in (g, g2) for iv in (0, 7)]; s.n(ti, T + i * bl, bb, 100, 1); s.n(be, T + i * bl, k[0] + 24, 70, 4)
        s.arp(p, T, [x for x in pr for _ in range(int(bl / 4))], [0, 3, 4, 5, 4, 3, 2, 3], 72, .25 if full else .5, dur=.5)
    I = ['Dm', 'Bb', 'Gm', 'A']; s.pad(cq, 0, I, 84, 8.); s.pad(st, 0, I, 70, 8.); s.sw(st, 0, 32, 60, 120); s.dr(t, 0, 8, {38: 'X..x..X...x.x.x.', 45: '........X.......'}); [s.n(ti, i * 8 + q, chord(x)[2], 100, 1) for i, x in enumerate(I) for q in (0, 3, 6)]; s.mel(vn, 0, 'D5:4 F5:4 | E5:2 D5:6 | Bb4:4 D5:4 | C#5:8', 88); s.dr(d, 28, 1, FILL)
    big(32, HP, HMIN, False); big(96, KP, KAI, True, 4.); big(128, HP, HMIN, True, 8.); return s
def kaito_quiet():
    s = explore(-2, 70, 'cello', 'piano', 'slow', 12, KAI, KP, sparse=True); return s
def memory():
    s = Sc(68, 32, seed=13); mb = s.ch('mbox', 104, 74, 80); p = s.ch('piano', 92, 54, 65); st = s.ch('slow', 66, 60, 75); fl = s.ch('flute', 78, 80, 70); s.pad(st, 32, HP + H2P + HE, 46); s.arp(p, 0, HP, [0, None, 2, None, 3, None, 2, None], 50, .5, dur=2); s.mel(mb, 0, HMIN, 82, 12); s.arp(p, 32, HE, [0, 2, 3, 4, 3, 2, 3, 2], 48, .5, dur=2); s.mel(p, 32, HMAJ, 74); s.arp(p, 64, H2P, [0, 2, 3, 4, 5, 4, 3, 2], 48, .5, dur=2); s.mel(fl, 64, H2, 76); s.arp(p, 96, HE, [0, None, 2, None, 3, None, None, None], 44, .5, dur=2); s.mel(mb, 96, HMAJ, 74, 12); return s
def hush():
    s = Sc(58, 16, seed=14); p = s.ch('piano', 84, 60, 80); st = s.ch('slow', 72, 64, 80); ce = s.ch('cello', 74, 50, 70); s.pad(st, 0, ['Dm', 'BbM7', 'Gm7', 'A', 'Dm', 'C', 'BbM7', 'A'] * 2, 44); s.mel(p, 0, 'A5:3 D5:1 | F5:4 | D5:3 Bb4:1 | C#5:4 | A4:2 D5:2 | E5:3 C5:1 | D5:4 | -:4', 58); s.mel(ce, 32, 'D4:3 E4:1 | F4:4 | G4:3 F4:1 | E4:4 | F4:2 A4:2 | G4:3 E4:1 | F4:2 D4:2 | C#4:4', 66); return s
def last():
    s = Sc(64, 24, seed=15); p = s.ch('piano', 100, 60, 75); st = s.ch('slow', 82, 60, 80); vn = s.ch('violin', 78, 80, 75); o = s.ch('ooh', 58, 48, 85); mb = s.ch('mbox', 70, 80, 90); s.arp(p, 0, HE, [0, 2, 3, 4, 3, 2, 3, 2], 48, .5, dur=2.2); s.mel(p, 0, HMAJ, 80, 12); s.pad(st, 0, HE + H2P + HE, 46); s.sw(st, 0, 40, 50, 112); s.arp(p, 32, H2P, [0, 2, 3, 4, 5, 4, 3, 2], 54, .5, dur=2); s.mel(vn, 32, H2, 84); s.pad(o, 32, H2P, 50, up=24); s.arp(p, 64, HE, [0, None, 2, None, 3, None, None, None], 46, .5, dur=2); s.mel(mb, 64, HMAJ, 66, 12); return s
def clearsky():
    s = Sc(76, 40, seed=16); p = s.ch('piano', 100, 56, 65); gt = s.ch('guitar', 84, 40, 50); st = s.ch('slow', 84, 62, 75); fl = s.ch('flute', 84, 78, 70); vn = s.ch('violin', 80, 84, 70); b = s.ch('abass', 84, 64, 20); o = s.ch('ooh', 56, 50, 80); ha = s.ch('harp', 72, 90, 70); T = 0
    for z, (m, pr, c) in enumerate([(HMAJ, HE, p), (HMAJ, HE, fl), (H2, H2P, vn), (HMAJ, HE, p), (H2, H2P, vn)]):
        s.arp(gt if z else p, T, pr, [0, 2, 3, 4, 3, 2, 4, 3], 54, .5, dur=1.6); s.mel(c, T, m, 80, 12 if c == p else 0); z and s.pad(st, T, pr, 48); z and s.bassl(b, T, pr, [(0, 1.9, 0), (2, 1.4, 0), (3.5, .5, 7)], 68); z >= 2 and s.pad(o, T, pr, 46, up=24); z >= 3 and s.arp(ha, T, pr, [0, 1, 2, 3, 4, 5, 4, 3], 50, .5, up=24, dur=1); T += 32
    return s
def ending():
    s = Sc(88, 56, seed=17); d = s.ch(0, 88, 64, 35, True); p = s.ch('piano', 104, 54, 55); gt = s.ch('steel', 82, 36, 45); gt2 = s.ch('steel', 74, 96, 45); st = s.ch('str', 82, 60, 65); vn = s.ch('violin', 90, 80, 60); fl = s.ch('flute', 80, 74, 65); b = s.ch('bass', 94, 64, 15); o = s.ch('ooh', 62, 50, 75); mb = s.ch('mbox', 74, 86, 80); hn = s.ch('horn', 76, 46, 60); SL = {K_: 'x.....x.x.......', SN: '....x.......x...', CH_: 'o-o-o-o-o-o-o-o-'}; BG = {K_: 'X.....x.X.x.....', SN: '....X.......X..o', RD: 'x.o.x.o.x.o.x.o.'}; T = 0
    for z, (m, pr, c) in enumerate([(HMAJ, HE, p), (HMAJ, HE, fl), (H2, H2P, vn), (KB, KBP[:7] + ['C'], p), (HMAJ, HE, vn), (H2, H2P, vn), (HMAJ, HE, mb)]):
        if z == 6: s.mel(mb, T, m, 78, 12); s.arp(p, T, pr, [0, None, 2, None, 3, None, None, None], 48, .5, dur=2); s.pad(st, T, pr, 42); T += 32; continue
        s.arp(gt if z else p, T, pr, [0, 2, 3, 4, 3, 2, 4, 3], 56 + 4 * z, .5, dur=1.2); s.mel(c, T, m, 84 + 2 * z, 12 if c == p else 0); z and s.pad(st, T, pr, 48 + 4 * z); z and s.bassl(b, T, pr, [(0, 1.4, 0), (1.5, .5, 0), (2, 1.4, 0), (3.5, .5, 7)], 80)
        if z == 1: s.dr(d, T + 16, 4, SL)
        if z in (2, 3): s.dr(d, T, 8, SL); s.n(d, T, CR, 84, 1)
        if z in (4, 5): s.dr(d, T, 7, BG); s.dr(d, T + 28, 1, FILL if z == 4 else {SN: '....X.....', K_: 'X.......'}); s.n(d, T, CR, 104, 1); s.pad(o, T, pr, 60, up=24); s.mel(hn, T, m, 78, -12); s.mel(p, T, m, 80, 12); s.arp(gt2, T, pr, [2, 0, 3, 2, 4, 3, 2, 0], 60, .5, dur=1)
        T += 32
    return s
def opening():
    """The song of the opening film: 160 beats a minute, so a beat is nine pictures of twenty-four a second and a bar is a second and a half. It starts Hina's tune, is torn away from it, and only at the very end lets it finish."""
    s = Sc(160, 29, seed=31); d = s.ch(16, 116, 64, 26, True); b = s.ch('pick', 106, 64, 10); g1 = s.ch('dist', 70, 18, 22); g2 = s.ch('dist', 70, 110, 22); ld = s.ch('od', 84, 72, 45); st = s.ch('str', 98, 50, 58); vn = s.ch('violin', 100, 78, 55); cq = s.ch('choir', 92, 60, 72); br = s.ch('brass', 90, 80, 52); mb = s.ch('mbox', 104, 70, 88); p = s.ch('piano', 96, 54, 60); t = s.ch('taiko', 120, 58, 48); ti = s.ch('timp', 108, 64, 50); sk = s.ch('shaku', 112, 66, 58); be = s.ch('bells', 84, 64, 80); T8 = [(i * .5, .42, 0) for i in range(8)]
    def gt(T, pr, pat, v, up=0): [s.n(gg, T + i * 4 + q, chord(x)[2] + 12 + iv + up, v + (8 if q == 0 else 0), dd) for i, x in enumerate(pr) for q, dd in pat for gg in (g1, g2) for iv in (0, 7, 12)]
    def ost(T, pr, v, up=0):
        for i, x in enumerate(pr):
            k = chord(x)[1]; q = [k[0] + 12, k[2] + 12, k[0] + 24, k[2] + 12, k[1] + 24, k[0] + 24, k[2] + 12, k[1] + 12]
            for j in range(16): s.n(st, T + i * 4 + j * .25, q[j % 8] + up, v + (12 if j % 4 == 0 else 0), .22)
    V = [(0, .9), (1, .4), (1.5, .4), (2, .4), (2.5, .9), (3.5, .4)]; W = [(0, .4), (.5, .2), (.75, .2), (1, .4), (1.5, .4), (2, .4), (2.5, .2), (2.75, .2), (3, .4), (3.5, .4)]
    # her song, in the rain
    s.mel(mb, 0, 'A4:1.5 C5:.5 D5:1 C5:1 | A4:1 G4:.5 F4:.5 G4:2 | A4:1.5 C5:.5 D5:1 F5:1 | E5:.5 D5:.5 C5:1', 92, 12); s.arp(p, 0, ['BbM7', 'C', 'Dm7'], [0, None, 2, None, 3, None, 2, None], 52, .5, dur=2.4); s.pad(cq, 4, ['C', 'Dm7'], 40, up=12); s.sw(cq, 4, 14, 30, 96); s.n(b, 12, nk('A1'), 60, 3.4)
    s.dr(d, 12, 1, {SN: '......oooxxxXXXX', TM: '..........x.x...', K_: '............X.X.'}); s.n(ti, 14, nk('A2'), 70, .5); [s.n(ti, 14 + i / 8, nk('A2'), 60 + 4 * i, .12) for i in range(15)]
    # the sky breaks
    A = ['Dm', 'Bb', 'C', 'A']; T = 16; s.n(d, T, CR, 127, 1); s.n(d, T, 57, 120, 1); s.n(d, T + 8, CR, 120, 1); gt(T, A, W, 92); s.bassl(b, T, A, T8, 104); s.dr(d, T, 3, DRIVE); s.dr(d, T + 12, 1, FILL); s.dr(t, T, 4, {38: TAI}); ost(T, A, 74); s.mel(ld, T, 'D5:.75 F5:.75 A5:1.5 G5:.5 F5:.5 | F5:.75 D5:.75 Bb4:2.5 | E5:.75 G5:.75 C6:1.5 Bb5:.5 G5:.5 | A5:2 C#6:2', 104); s.mel(vn, T, 'D5:.75 F5:.75 A5:1.5 G5:.5 F5:.5 | F5:.75 D5:.75 Bb4:2.5 | E5:.75 G5:.75 C6:1.5 Bb5:.5 G5:.5 | A5:2 C#6:2', 92, 12); s.pad(cq, T, A, 78); s.mel(br, T, 'D4:4 | Bb3:4 | C4:4 | C#4:2 E4:2', 96); s.n(be, T, nk('D5'), 96, 4); s.n(ti, T, nk('D2'), 118, 2)
    # five who mourn
    T = 32; s.n(d, T, CR, 120, 1); s.dr(d, T, 7, ROCK); s.dr(d, T + 28, 1, FILL); s.bassl(b, T, KP, T8, 100); gt(T, KP, V, 76); s.mel(sk, T, KAI, 108); s.mel(vn, T + 16, KAI.split('|', 4)[4], 82, 12); s.arp(p, T, KP, [0, 3, 4, 5, 4, 3, 2, 3], 74, .5, dur=.45); s.pad(st, T, KP, 58); s.dr(t, T + 16, 4, {38: TAI}); [s.n(be, T + i * 4, nk('D6'), 58, 1.5) for i in range(8)]; s.mel(cq, T + 16, KAI.split('|', 4)[4], 74)
    # everything at once
    T = 64; s.n(d, T, CR, 127, 1); s.n(d, T, 57, 120, 1); s.dr(d, T, 7, DRIVE); s.n(d, T + 16, CR, 124, 1); s.dr(d, T + 28, 1, {**FILL, SN: 'x.x.xxxxXXXXXXXX'}); s.bassl(b, T, KBP, T8, 106); gt(T, KBP, W, 90); ost(T, KBP, 72); s.mel(vn, T, KB, 106, 12); s.mel(ld, T, KB, 96); s.mel(br, T, KB, 94, -12); s.mel(cq, T, KB, 90); s.dr(t, T, 8, {38: TAI}); s.arp(p, T, KBP, [0, 2, 4, 3, 5, 4, 3, 2], 78, .25, dur=.35); [s.n(ti, T + i * 4, chord(x)[2], 112, 1) for i, x in enumerate(KBP)]; s.mel(sk, T + 16, 'A5:4 | A5:2 F5:2 | Bb5:2 G5:2 | A5:1 G5:1 E5:2', 84)
    # and her song is let finish
    T = 96; E = ['BbM7', 'F/A', 'Gm7', 'F']; s.n(d, T, CR, 122, 1); s.n(d, T, K_, 120, 1); s.n(ti, T, nk('Bb1'), 110, 3); s.pad(st, T, E, 66); s.sw(st, T, T + 20, 112, 34); s.pad(cq, T, E, 56); s.sw(cq, T, T + 20, 104, 20); s.arp(p, T, E, [0, 2, 3, 4, 5, 4, 3, 2], 60, .5, dur=2.2); s.mel(vn, T, 'D5:1.5 E5:.5 F5:1 D5:1 | C5:1 A4:1 F4:1 A4:1', 78, 12); s.mel(mb, T, 'D5:1.5 E5:.5 F5:1 D5:1 | C5:1 A4:1 F4:1 A4:1 | G4:1.5 A4:.5 Bb4:1 G4:1 | F4:4', 96, 12); s.n(b, T, nk('Bb1'), 90, 3.9); s.n(b, T + 4, nk('A1'), 76, 3.9); s.n(b, T + 8, nk('G1'), 66, 3.9); s.n(b, T + 12, nk('F1'), 58, 6); s.n(mb, T + 16, nk('F6'), 66, 3); s.n(be, T + 16, nk('F5'), 40, 3); return s
def title():
    s = explore(0, 60, 'piano', 'harp', 'slow', 18, HMIN, HP, 'celesta', sparse=True); return s
def dance():
    s = Sc(120, 9, seed=19); M = 'E5:1 F5:.5 E5:.5 D5:1 Bb4:1 | A4:2 Bb4:1 D5:1 | E5:1.5 A5:.5 F5:1 E5:1 | D5:.5 Bb4:.5 A4:3 | D5:1.5 E5:.5 F5:1 A5:1 | Bb5:1 A5:.5 F5:.5 E5:1 D5:1 | E5:1.5 F5:.5 E5:1 D5:1 | A4:4 | A5:4'; PR = ['Am', 'BbM7', 'Dm7', 'Am', 'Dm7', 'BbM7', 'Esus', 'Am', 'A']; k = s.ch('koto', 98, 44, 65); f = s.ch('shaku', 100, 70, 75); t = s.ch('taiko', 84, 60, 60); st = s.ch('slow', 82, 62, 75); be = s.ch('bells', 58, 88, 80); o = s.ch('ooh', 62, 50, 80); s.arp(k, 0, PR, [0, 2, 3, 4, 3, 2, 4, 3], 66, .5, dur=1.4); s.mel(f, 0, M, 90); s.pad(st, 0, PR, 54); s.sw(st, 0, 30, 60, 118); s.pad(o, 16, PR[4:], 54, up=24); s.dr(t, 0, 8, {38: 'x.......o..o....'}); [s.n(be, i * 4 + 2, 81, 50, 2) for i in range(9)]; return s
def soft(m, pr, tr, bpm, lead, arp, seed): s = Sc(bpm, 16, tr=tr, seed=seed); l = s.ch(lead, 88, 70, 75); a = s.ch(arp, 76, 46, 65); st = s.ch('slow', 72, 62, 75); s.pad(st, 0, pr * 2, 44); s.arp(a, 0, pr * 2, [0, None, 2, None, 3, None, 2, None], 50, .5, dur=1.6); s.mel(l, 0, m, 74); s.mel(l, 32, m, 70, 12 if lead in ('mbox', 'piano') else 0); return s
TA = 'E5:1 F5:.5 E5:.5 D5:1 Bb4:1 | A4:2 Bb4:1 D5:1 | E5:1.5 A5:.5 F5:1 E5:1 | D5:.5 Bb4:.5 A4:3 | E5:1 F5:.5 E5:.5 D5:1 Bb4:1 | D5:1.5 E5:.5 F5:1 A5:1 | Bb5:1 A5:.5 F5:.5 E5:1 D5:1 | E5:4'; TP = ['Am', 'BbM7', 'Dm', 'Am', 'Am', 'Dm', 'BbM7', 'E']; MA = 'B4:1.5 E5:.5 F#5:1 G5:1 | F#5:1 D5:1 B4:2 | C5:1.5 E5:.5 G5:1 F#5:1 | D5:2 B4:2 | A4:1 C5:1 E5:1 A5:1 | G5:1 F#5:1 D5:1 F#5:1 | E5:1.5 D5:.5 C5:1 B4:1 | B4:2 D#5:2'; MP = ['Em', 'D', 'CM7', 'G', 'Am7', 'D', 'CM7', 'B7']; IA = 'E5:1.5 D#5:.5 C#5:1 B4:1 | D#5:1.5 C#5:.5 B4:1 F#4:1 | G#4:1 B4:1 D#5:1 B4:1 | C#5:3 G#4:1 | E5:1.5 F#5:.5 G#5:1 E5:1 | D#5:1 F#5:1 B5:1 F#5:1 | G#5:1.5 F#5:.5 E5:1 D#5:1 | C#5:4'; IP = ['AM7', 'B', 'G#m7', 'C#m', 'AM7', 'B', 'G#7', 'C#m']
CUES = {'title': title, 'explore': lambda: explore(0, 66, 'shaku', 'koto', 'slow', 1), 'explore2': lambda: explore(2, 78, 'flute', 'koto', 'str', 2, spark='celesta'), 'explore3': lambda: explore(-3, 60, 'piano', 'celesta', 'slow', 3, sparse=True), 'train': lambda: explore(-1, 88, 'accordion', 'piano', 'slow', 4, MA, MP), 'explore4': kaito_quiet, 'explore5': lambda: explore(-4, 62, 'choir', 'mbox', 'trem', 20, HMIN, ['Dm', 'Bb', 'Gm', 'A', 'Dm', 'C', 'Bb', 'A'], 'bells', sparse=True),
    'battle': lambda: battle(0, 160, 'shaku', 'koto', 'choir', 21), 'battle2': lambda: battle(2, 164, 'violin', 'sham', 'str', 22), 'battle3': lambda: battle(-3, 166, 'saw', 'piano', 'choir', 23), 'battle4': lambda: battle(-5, 168, 'od', 'koto', 'choir', 24), 'battle5': lambda: battle(-2, 170, 'violin', 'organ', 'choir', 25),
    'shigure': shigure, 'tsubaki': tsubaki, 'mio': mio, 'itsuki': itsuki, 'kokurai': kokurai, 'storm': storm, 'memory': memory, 'hush': hush, 'last': last, 'clearsky': clearsky, 'opening': opening, 'morning': lambda: explore(0, 80, 'flute', 'guitar', 'str', 26, HMAJ, HE, 'celesta'), 'ending': ending, 'dance': dance, 'tsubaki_soft': lambda: soft(TA, TP, 0, 84, 'shaku', 'koto', 27), 'mio_soft': lambda: soft(MA, MP, 0, 80, 'accordion', 'piano', 28), 'itsuki_soft': lambda: soft(IA, IP, 0, 72, 'piano', 'harp', 29)}
ONCE = {'ending', 'dance', 'opening'}
def render(s, sf, tail):
    y = tsf.Synth(samplerate=SR, gain=-6); f = y.sfload(sf)
    for c, (p, vol, pan, rev, dr) in s.ins.items(): y.program_select(c, f, 128 if dr else 0, p, dr); y.control_change(c, 7, vol); y.control_change(c, 10, pan); y.control_change(c, 11, 110)
    q = 60 / s.bpm; E = []
    for t, c, k, v, d in s.ev: t = max(0, t); E += [(t * q, 2, c, k, v), ((t + d) * q, 0, c, k, 0)]
    E += [(t * q, 1, c, k, v) for t, c, k, v in s.cc]; E.sort(key=lambda e: e[:2]); T = s.bars * s.B * q + tail; N = int(T * SR); o = np.zeros((N, 2), np.float32); pos = 0
    for t, kd, c, a, b in E + [(T, 9, 0, 0, 0)]:
        i = min(N, int(t * SR))
        if i > pos: o[pos:i] = np.frombuffer(y.generate(i - pos), np.float32).reshape(-1, 2); pos = i
        if kd == 2: y.noteon(c, a, b)
        elif kd == 0: y.noteoff(c, a)
        elif kd == 1: y.control_change(c, a, b)
    return o
def hall(x, t=2.4, mix=.24, seed=0):
    r = np.random.default_rng(seed); L = int(t * SR); e = np.exp(-np.arange(L) / SR * 6.9 / t); N = 1 << (len(x) + L - 1).bit_length(); o = np.zeros((len(x), 2))
    for c in range(2):
        z = r.normal(size=L) * e; F = np.fft.rfft(z, N); fr = np.fft.rfftfreq(N, 1 / SR); F *= 1 / (1 + (fr / 3800) ** 2) * (fr / (fr + 160)); ir = np.fft.irfft(F, N)[:L]; ir /= np.sqrt((ir ** 2).sum())
        for dl, gg in ((.013, .4), (.023, .3), (.037, .22)): ir[int(dl * SR * (1.13 if c else 1))] += gg
        o[:, c] = np.fft.irfft(np.fft.rfft(x[:, c], N) * np.fft.rfft(ir, N), N)[:len(x)]
    return x * (1 - mix) + o * mix * 1.5
def master(x, tgt):
    w = 4096; m = np.convolve((x ** 2).mean(1), np.ones(w) / w, 'same'); r = np.sqrt(m) + 1e-6; g = np.minimum(1, (np.percentile(r, 80) / r) ** .4); x = x * g[:, None]; l = np.sqrt((x ** 2).mean()); x = x * (10 ** (tgt / 20) / l); return np.tanh(x * 1.1) / 1.1
def build(name, sf):
    s = CUES[name](); hot = name.startswith('battle') or name in ('opening', 'shigure', 'tsubaki', 'mio', 'itsuki', 'kokurai', 'storm'); x = render(s, sf, 5.); x = hall(x, 2.0 if hot else 3.4, .2 if hot else .36, len(name)); n = int(s.bars * s.B * 60 / s.bpm * SR); loop = name not in ONCE
    if loop: b = x[:n].copy(); r = x[n:]; b[:len(r)] += r; x = b
    x = master(x, -15.5 if hot else -20.5); pre = int(.25 * SR)
    if loop: x = np.concatenate([x[-pre:], x, x[:pre]])
    p = f'{OUT}/m_{name}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k' if hot else '96k', p], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), check=True); return dict(loop=loop, len=round(n / SR, 4), bpm=s.bpm, hot=hot)
if __name__ == '__main__':
    sf = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    for n in sys.argv[2:] or CUES: i = build(n, sf); json.dump(i, open(f'{OUT}/m_{n}.json', 'w')); print(n, i, os.path.getsize(f'{OUT}/m_{n}.mp3') // 1024, 'KB', flush=True)
