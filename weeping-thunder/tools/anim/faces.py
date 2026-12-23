"""Faces that say what is heard. Every recorded line goes through NVIDIA Audio2Face-3D v3 (speech in, a moving face out), together with the feelings
the line is played with (tools/anim/acting.txt). What comes out is brought down to what a drawn face has: five mouths (A I U E O) thirty times a second, and
fifteen times a second how much it smiles or frowns, what each brow does, how the eyes narrow or open, where the voice leans on a word, and where it sobs.
     python tools/anim/faces.py <Audio2Face-3D-v3.0 dir> <wav dir> <out dir> [shard/shards]        wavs: <line id>.wav
   One .npy per line: uint8, 5 * n30 mouth values followed by 12 * n15 of the rest (tools/audio/record.py packs them behind the voice)."""
import numpy as np, json, os, sys, time, re
EMO = 'amazement anger cheekiness disgust fear grief joy outofbreath pain sadness'.split(); IDS = ['Claire', 'James', 'Mark']; HERE = os.path.dirname(os.path.abspath(__file__))
# what the model should feel for each of the game's faces
FEEL = {'neutral': {}, 'calm': {'joy': .12}, 'soft': {'joy': .25, 'sadness': .15}, 'smile': {'joy': .6}, 'joy': {'joy': 1.}, 'laugh': {'joy': 1., 'amazement': .2}, 'smirk': {'cheekiness': .8}, 'sad': {'sadness': .75}, 'cry': {'grief': .9, 'sadness': .4}, 'tearsmile': {'joy': .45, 'grief': .5}, 'worried': {'fear': .45, 'sadness': .25}, 'plead': {'fear': .4, 'grief': .6}, 'lost': {'fear': .3, 'sadness': .4}, 'bitter': {'disgust': .4, 'sadness': .4},
        'pout': {'disgust': .3, 'sadness': .3}, 'tired': {'sadness': .35, 'outofbreath': .3}, 'angry': {'anger': .8}, 'shout': {'anger': 1.}, 'scream': {'anger': .5, 'grief': .7}, 'pain': {'pain': .9}, 'shock': {'amazement': .6, 'fear': .5}, 'resolve': {'anger': .35}, 'closed': {'sadness': .4}, 'sleep': {'outofbreath': .2}}
WIDE = dict(shout=1., scream=1.1, joy=.72, laugh=.8, angry=.74, cry=.66, pain=.7, shock=.68, plead=.66, smile=.6, resolve=.54, soft=.46, sad=.46, closed=.42, tired=.4, calm=.5, bitter=.5, sleep=.3)
CH = 'smileL smileR frown inner downL downR outerL outerR squint wide beat sob'.split()


class A2F:
    def __init__(s, d, th=1):
        import onnxruntime as ort; so = ort.SessionOptions(); so.intra_op_num_threads = th; s.d = d; s.net = ort.InferenceSession(d + '/network.onnx', so); s.rig = {}
    def basis(s, who):
        if who not in s.rig:
            b = np.load(f'{s.d}/bs_skin_{who}.npz'); c = json.load(open(f'{s.d}/bs_skin_config_{who}.json'))['blendshape_params']; m = b['frontalMask']; names = [n.decode() for n in b['poseNames']][1:]; B = np.stack([b[n][m].reshape(-1) for n in names], 1).astype(np.float64); act = np.array(c['bsSolveActivePoses'], bool); sym = np.array(c['bsSolveSymmetryPoses']); s.rig[who] = (m, names, B, act, sym)
        return s.rig[who]
    def raw(s, x, emo, who='Claire', seed=0):
        """x: 16 kHz mono; emo: (frames at 60/s, 10). The face, 60 times a second."""
        x = np.concatenate([np.zeros(16000, np.float32), x.astype(np.float32), np.zeros(24000, np.float32)]); idn = np.zeros((1, 3), np.float32); idn[0, IDS.index(who)] = 1; r = np.random.default_rng(seed); lat = np.zeros((2, 2, 1, 256), np.float32); out = []; noise = r.standard_normal((1, 3, 60, 88831), dtype=np.float32)
        for w in range((len(x) - 16000) // 8000 + 1):
            t = w * 30 + np.arange(0, 60, 2) - 60; p, lat = s.net.run(None, dict(window=x[w * 8000:w * 8000 + 16000][None], identity=idn, emotion=emo[np.clip(t, 0, len(emo) - 1)][None].astype(np.float32), input_latents=lat, noise=noise)); out.append(p[0, 15:45].copy())
            noise = np.concatenate([noise[:, :, 30:], r.standard_normal((1, 3, 30, 88831), dtype=np.float32)], 2)  # the same grain for the same moment, so that windows meet without a seam
        return np.concatenate(out)[45:]
    def solve(s, P, who='Claire'):
        """How much of each of the 52 shapes a face is made of."""
        m, names, B, act, sym = s.basis(who); skin = P[:, :72006].reshape(len(P), -1, 3)[:, m].reshape(len(P), -1).astype(np.float64); A = B[:, act]; k = np.sqrt((B ** 2).sum(0)).mean() ** 2; G = A.T @ A + k * .02 * np.eye(A.shape[1]); q = np.where(act)[0]
        for g in range(13):
            i = [j for j, o in enumerate(q) if sym[o] == g]
            if len(i) == 2: v = np.zeros(A.shape[1]); v[i[0]] = 1; v[i[1]] = -1; G += k * .05 * np.outer(v, v)
        R = skin @ A; W = np.zeros((len(P), A.shape[1])); L = 1 / np.linalg.eigvalsh(G)[-1]; Y = W; t = 1.
        for _ in range(160): Z = np.clip(Y - L * (Y @ G - R), 0, 1); u = (1 + np.sqrt(1 + 4 * t * t)) / 2; Y = Z + (t - 1) / u * (Z - W); W = Z; t = u
        o = np.zeros((len(P), 52)); o[:, q] = W; return {n: o[:, i] for i, n in enumerate(names)}


def feelings(keys, F, fps=60, fade=.45):
    """(frames, 10): one feeling grows into the next. keys: [(name, where 0..1)]"""
    T = np.arange(F) / max(F - 1, 1); E = np.zeros((F, 10)); vec = lambda n: np.array([FEEL[n].get(e, 0.) for e in EMO]); w = fade * fps / max(F, 1); E[:] = vec(keys[0][0])
    for n, at in keys[1:]: k = np.clip((T - at + w / 2) / w, 0, 1)[:, None]; k = k * k * (3 - 2 * k); E = E * (1 - k) + vec(n) * k
    return E


def gauss(x, s):
    r = max(1, int(s * 3)); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); return np.convolve(np.pad(x, r, mode='edge'), k, 'valid')


def stress(x, sr, F, crying):
    """Where the voice leans on a word, and where a breath catches; both 60 times a second."""
    import librosa
    h = sr // 60; f0 = librosa.yin(x, fmin=70, fmax=700, sr=sr, frame_length=1024, hop_length=h)[:F]; e = librosa.feature.rms(y=x, frame_length=1024, hop_length=h)[0][:F]; f0, e = (np.pad(a, (0, max(0, F - len(a))), mode='edge') for a in (f0, e)); e = e / max(np.percentile(e, 97), 1e-5); on = e > .12
    lp = np.log2(np.maximum(f0, 60)); md = np.median(lp[on]) if on.any() else 7; p = np.where(on, np.clip(lp - md, -.6, .6), 0); s = gauss(np.clip(e, 0, 1.3) * (1 + p), 4.5); base = gauss(s, 28); d = np.maximum(0, s - base); b = np.zeros(F); last = -99
    for i in range(2, F - 2):
        if d[i] > .16 and d[i] >= d[i - 1] and d[i] >= d[i + 1] and i - last > 20: a = min(1, d[i] * 1.9); b = np.maximum(b, a * np.exp(-.5 * ((np.arange(F) - i - 2) / 6.5) ** 2)); last = i
    S = np.abs(librosa.stft(x, n_fft=1024, hop_length=h)); fr = librosa.fft_frequencies(sr=sr, n_fft=1024); hi = S[(fr > 2500)].mean(0)[:F]; lo = S[(fr > 90) & (fr < 1200)].mean(0)[:F]; hi, lo = (np.pad(a, (0, max(0, F - len(a)))) for a in (hi, lo)); r = hi / (lo + 1e-4); g = np.clip((r - np.percentile(r, 60)) * 1.4, 0, 1) * (hi > .25 * np.percentile(hi, 90)) * (e < .55); return b, gauss(g, 3) * (1. if crying else .35)


def face(net, x, sr, keys, seed=0):
    import librosa
    x16 = librosa.resample(x, orig_sr=sr, target_sr=16000) if sr != 16000 else x; x16 = x16 / max(np.abs(x16).max(), 1e-4) * .7; F = int(np.ceil(len(x) / sr * 60 - .01)); W = net.solve(net.raw(x16, feelings(keys, F + 90), seed=seed)[:F]); g = lambda n: W.get(n, np.zeros(F)); lr = lambda n: (g(n + 'Left') + g(n + 'Right')) / 2
    e = np.abs(x16); e = np.array([e[int(i * 16000 / 60):int(i * 16000 / 60) + 480].max(initial=0) for i in range(F)]); loud = np.clip(gauss(e, 1.5) / max(np.percentile(e, 95), 1e-4), 0, 1.2); talk = np.clip(gauss((e > .025).astype(float), 3) * 1.6, 0, 1)
    shut = np.clip(g('mouthClose') * 1.3 + lr('mouthPress') * .8 + (g('mouthRollLower') + g('mouthRollUpper')) * .7, 0, 1); jaw = np.clip(g('jawOpen') * 1.75 - .04, 0, 1.15); opened = jaw * (1 - .75 * shut) * (.55 + .5 * loud)
    # a drawn mouth opens further than a real one: how far, depends on what is felt; the loudest moments of a line reach it
    want = np.array([WIDE.get(k[0], .56) for k in keys]); st = np.array([k[1] for k in keys]); T = np.arange(F) / max(F - 1, 1); w = gauss(want[np.clip(np.searchsorted(st, T + .02, 'right') - 1, 0, len(st) - 1)], 9); top = max(np.percentile(opened[talk > .5], 93) if (talk > .5).sum() > 8 else opened.max(), .12); opened = np.clip(opened / top * w, 0, 1); rnd = np.clip(g('mouthPucker') * 1.05 + g('mouthFunnel') * 1.15 - .08, 0, 1); wd = lr('mouthStretch') * 1.3 + lr('mouthLowerDown') * .7 + lr('mouthUpperUp') * .6 + lr('mouthDimple') * .4; wd = np.clip((wd - .6 * gauss(wd, 40)) * 1.5, 0, 1)
    M = np.stack([opened * (1 - rnd) * (1 - .45 * wd), (1 - opened) * wd * .8 * talk, (1 - opened) * rnd * .95 * talk, opened * wd * .75 * (1 - rnd), opened * rnd * 1.1], 1); M *= np.clip(talk + .25, 0, 1)[:, None]
    sm = lambda n: g(n); up = 1.6; b, sob = stress(x16, 16000, F, any(k[0] in ('cry', 'tearsmile', 'scream', 'plead') for k in keys))
    X = np.stack([sm('mouthSmileLeft') * up + g('mouthDimpleLeft') * .5, sm('mouthSmileRight') * up + g('mouthDimpleRight') * .5, lr('mouthFrown') * up + g('mouthShrugLower') * .5, g('browInnerUp') * up, g('browDownLeft') * up, g('browDownRight') * up, g('browOuterUpLeft') * up, g('browOuterUpRight') * up, lr('eyeSquint') * 1.3 + lr('cheekSquint') * .6, lr('eyeWide') * up, b, sob], 1)
    n30, n15 = F // 2 + 1, F // 4 + 1; at = lambda A, n, st, s: np.stack([np.interp(np.arange(n) * st, np.arange(F), gauss(A[:, i], s)) for i in range(A.shape[1])], 1); u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
    return np.concatenate([u8(at(M, n30, 2, .8)).reshape(-1), u8(at(X, n15, 4, 1.7)).reshape(-1)]), (n30, n15), M, X


def acting(p=os.path.join(HERE, 'acting.txt')):
    """{id: (pose, [(feeling, at)], body)}"""
    o = {}; W = {'~ ': 'A person ', 'g~ ': 'A little girl ', 'w~ ': 'A woman ', 'm~ ': 'A man ', 'c~ ': 'A child '}
    for l in open(p, encoding='utf8'):
        if l.startswith('#') or not l.strip(): continue
        i, pose, f, b = (x.strip() for x in l.split('|')); k = [(q.split('@')[0], float(q.split('@')[1]) if '@' in q else 0.) for q in f.split(',')]
        for a, c in W.items():
            if b.startswith(a): b = c + b[len(a):]; break
        o[i] = (pose, k, b)
    return o


if __name__ == '__main__':
    import soundfile as sf
    d, wd, out = sys.argv[1:4]; i, n = map(int, sys.argv[4].split('/')) if len(sys.argv) > 4 else (0, 1); os.makedirs(out, exist_ok=True); A = acting(); L = {l['id']: l for l in json.load(open(os.path.join(wd, 'lines.json')))} if os.path.exists(os.path.join(wd, 'lines.json')) else {}; net = A2F(d, int(os.environ.get('TH', '1')))
    for f in sorted(x for x in os.listdir(wd) if x.endswith('.wav'))[i::n]:
        id = f[:-4]; p = f'{out}/{id}.npy'
        if os.path.exists(p) and os.path.getmtime(p) > os.path.getmtime(f'{wd}/{f}'): continue
        t = time.time(); x, sr = sf.read(f'{wd}/{f}', dtype='float32'); x = x if x.ndim == 1 else x.mean(1); keys = A[id][1] if id in A else [(L.get(id, {}).get('face') or 'neutral', 0.)]; v, ns, M, X = face(net, x, sr, keys); np.save(p, v); print(id, round(len(x) / sr, 1), 's of voice in', round(time.time() - t, 1), 's; mouth', M.max(0).round(2), dict(zip(CH, X.max(0).round(2))), flush=True)
