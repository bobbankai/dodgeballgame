"""python tools/fx/board.py <judged.json> [--png board.png]   marks out of ten from what dev/fx.ts __judge measured, and what is weakest about each effect.
What a number cannot tell (does it look good?) stays with the eye: the sheets from __fx. These marks only catch what goes wrong in a measurable way."""
import json, sys
import numpy as np
D = json.load(open(sys.argv[1])); KEYS = ['timing', 'phases', 'motion', 'layers', 'readable', 'light', 'ground', 'colour', 'own look', 'cost']
def band(x, lo, a, b, hi):  # 1 inside a..b, falling to 0 at lo and hi
    return float(np.clip(min((x - lo) / max(a - lo, 1e-9), (hi - x) / max(hi - b, 1e-9), 1), 0, 1))
def sig(r):  # the shape of an effect: how its light rises and falls, how big, which colours, which pieces
    v = r['v'][0]; E = np.array(v['E']); t = np.array(r['t']); g = np.interp(np.linspace(0, min(2.2, t[-1]), 24), t, E); g = g / (g.max() + 1e-6); h = np.array(r['hue']); h = h / (h.sum() + r['grey'] + 1e-6); kinds = ['ring', 'shell', 'flare', 'burst', 'dust', 'light', 'warp', 'mark', 'bolt', 'strand', 'rupture', 'rubble', 'shed', 'blast', 'flip', 'boom', 'beam']; c = np.array([min(3, sum(1 for k, _ in r['calls'] if k == q)) for q in kinds]) / 3; a = np.interp(np.linspace(0, 1.2, 8), t, v['area']); return np.concatenate([g / 24 ** .5, h * 1.2, c * 0.55, a * 1.5])
S = {n: sig(r) for n, r in D.items()}; out = {}
for n, r in D.items():
    t = np.array(r['t']); hit = r['hit']; V = r['v']; E = np.mean([v['E'] for v in V], 0); light = r['kind'] == 'light'; hold = r.get('hold', 0)
    if not light:  # dark things are not bright: there, the peak is where the most is happening
        mv0 = np.mean([v['mv'] for v in V], 0); dt = np.maximum(np.diff(t, prepend=t[0] - 1 / 30), 1 / 60); act = mv0 / dt; act[0] = max(act[0], E[0] * 30); E = np.convolve(np.pad(act, 1, mode='edge'), [0.25, 0.5, 0.25], 'valid')
    pk = int(E.argmax()); P = E[pk]; m = {}; say = []; major = r['major']
    # timing: the brightest moment sits on the blow (never before it, at most two frames after)
    off = t[pk] - hit; m['timing'] = 10 * band(off, -0.10, -0.02, 0.075 if light else 0.14 + hold, 0.30 if light else 0.5 + hold)
    if off < -0.02 or off > (0.075 if light else 0.14 + hold): say.append(f'brightest {off * 1000:+.0f} ms from the blow')
    # phases: something before it, a fast rise, a quick fall, a long tail
    pre = E[t < hit - 0.02]; ant = (pre.max() / P if len(pre) else 0); after = t >= t[pk]; half = next((x for x, e in zip(t[after], E[after]) if e < 0.5 * P), t[-1]) - t[pk]; tail = max([x for x, e in zip(t, E) if e > 0.03 * P] + [t[pk]]) - t[pk]
    rise = [ant > 0.03 and ant < 0.75] if hit > 0.05 and major else []; parts = rise + [0.02 <= half <= 0.45 + hold, tail >= (0.8 if major else 0.25), tail / max(half, 0.03) > (1.5 if hold else 3)]; m['phases'] = 10 * np.mean(parts)
    if rise and not rise[0]: say.append(f'build-up is {ant * 100:.0f}% of the peak')
    if half > 0.45 + hold: say.append(f'stays bright for {half:.2f} s')
    if tail < (0.8 if major else 0.25): say.append(f'gone after {tail:.2f} s')
    # motion: after the peak nothing may vanish between two frames; while it is there it keeps moving
    dE = -np.diff(E) / np.maximum(np.diff(t), 1 / 30) / P; late = t[1:] > t[pk] + 0.45 + hold; pop = dE[late].max() if late.any() else 0; mv = np.mean([v['mv'] for v in V], 0); al = (np.mean([v['E'] for v in V], 0) > 0.004) & (t > hit) & (t < hit + 0.9); still = np.mean((mv / np.maximum(np.mean([v['E'] for v in V], 0), 1e-6))[al] < 0.03) if al.any() else 0; m['motion'] = 10 * band(pop, -1, 0, 1.6, 5) * (1 - 0.7 * still)
    if pop > 1.6: say.append(f'something vanishes at once late on ({pop:.1f} peaks a second)')
    if still > 0.2: say.append(f'{still * 100:.0f}% of the time it stands still')
    # layers: how many different things make it, and whether they come and go at different times
    K = {k for k, _ in r['calls']}; at = np.array([x for _, x in r['calls']]) if r['calls'] else np.zeros(1); want = 6 if major else 4; m['layers'] = 10 * min(1, len(K) / want) * (0.8 + 0.2 * (at.std() > 0.02))
    if len(K) < want: say.append(f'only {len(K)} kinds of layer: ' + ', '.join(sorted(K)))
    # readable: it may hide the figure for a few frames, no longer; the figure keeps standing off the background
    cov = np.nanmean([[np.nan if x is None else x for x in v['cover']] for v in V], 0) if any(x is not None for v in V for x in v['cover']) else np.zeros(len(t)); hid = np.trapezoid(np.nan_to_num(cov) > 0.30, t); ed = [np.mean([v['edge'][i][0] for v in V if v['edge'][i]]) / max(1e-3, np.mean([v['edge'][i][1] for v in V if v['edge'][i]])) if any(v['edge'][i] for v in V) else 1 for i in range(len(t))]; lost = np.trapezoid(np.array(ed) < 0.6, t); m['readable'] = 10 * band(hid, -1, 0, 0.10, 0.5) * band(lost, -1, 0, 0.12, 0.6)
    if hid > 0.10: say.append(f'hides the figure for {hid:.2f} s')
    if lost > 0.12: say.append(f'figure melts into the background for {lost:.2f} s')
    # light: his light falls on what is around it, and burns out almost nothing
    Ls = [x for v in V for x in v['L'] if x]; La = max((x[1] for x in Ls), default=0); bl = np.max([v['blown'] for v in V], 0); bt = np.trapezoid(bl > 0.006, t); m['light'] = 10 * (band(La, -0.02, 0.10, 1, 2) if light else 0.6 + 0.4 * band(La, -0.02, 0.03, 1, 2)) * band(bl.max(), -1, 0, 0.02, 0.10) * band(bt, -1, 0, 0.09, 0.4)
    if light and La < 0.10: say.append(f'lights only {La * 100:.0f}% of the picture round it')
    if bl.max() > 0.02: say.append(f'{bl.max() * 100:.1f}% of the picture burnt out to white')
    if bt > 0.09: say.append(f'burnt out for {bt * 1000:.0f} ms')
    # ground: it leaves something behind and pushes on the world
    env = K & {'mark', 'dust', 'rubble', 'rupture', 'blast', 'warp', 'shed'}; need = 4 if major else 1; m['ground'] = 10 * min(1, len(env) / need)
    if len(env) < need: say.append('touches the world only with ' + (', '.join(sorted(env)) or 'nothing'))
    # colour: gold to ember for light, black and a cold rim for the Hush; nothing garish
    h = np.array(r['hue']); dk = r.get('dark', 0); tot = h.sum() + r['grey'] + dk + 1e-6; warm = h[0:7].sum() + h[35]; cold = h[20:28].sum(); ok = (warm + r['grey'] + dk) / tot if light else (cold + r['grey'] + dk) / tot; sat = np.max([v['sat'] for v in V], 0).max(); m['colour'] = 10 * band(ok, 0.4, 0.85, 1, 2) * band(sat, -1, 0, 0.015, 0.08)
    if ok < 0.85: say.append(f'{(1 - ok) * 100:.0f}% of it is outside its colours')
    if sat > 0.015: say.append(f'{sat * 100:.1f}% of the picture garish')
    # its own look: how far from the nearest other effect
    o = sorted((float(np.linalg.norm(S[n] - S[q])), q) for q in S if q != n); m['own look'] = 10 * (band(o[0][0], 0.05, 0.42, 9, 10) if o else 1)
    if o and o[0][0] < 0.30: say.append(f'much like "{o[0][1]}"')
    dr = max(r['draws']); m['cost'] = 10 * band(dr, -1, 0, 70, 160) * band(r['cpu'], -1, 0, 4, 14)
    if dr > 70: say.append(f'{dr} more draw calls')
    out[n] = (m, say, np.mean(list(m.values())))
W = max(len(n) for n in out); print(' ' * W, *(f'{k:>8}' for k in KEYS), '    all'); tot = []
for n, (m, say, a) in sorted(out.items(), key=lambda x: x[1][2]): print(n.ljust(W), *(f'{m[k]:8.1f}' for k in KEYS), f'{a:7.2f}'); tot.append(a)
print('average'.ljust(W), *(f'{np.mean([o[0][k] for o in out.values()]):8.1f}' for k in KEYS), f'{np.mean(tot):7.2f}\n')
for n, (m, say, a) in sorted(out.items(), key=lambda x: x[1][2]):
    if say: print(f'{n}: ' + '; '.join(say))
if '--json' in sys.argv: json.dump({n: dict(marks=o[0], say=o[1], all=o[2]) for n, o in out.items()}, open(sys.argv[sys.argv.index('--json') + 1], 'w'))
