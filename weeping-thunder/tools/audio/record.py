"""The voices. Every line is acted by VoxCPM2 (Apache-2.0, 48 kHz), which is told how to play it (direct.txt) in a voice of the game's own: the cast was designed
from descriptions, no real person is imitated. It runs on the processor alone with the C++ port github.com/0xShug0/audio.cpp.
     node tools/audio/lines.mjs > lines.json                                          the lines (id, who, text, face)
     python tools/audio/record.py ask    lines.json <refs> <out.json> <seed,..> [ids]   requests:  audiocpp_cli --task tts --family voxcpm2 --request-sequence out.json ...
     python tools/audio/record.py judge  lines.json <takes> <report.json> [i/n]         what is heard in every take, how natural it sounds, how high, how fast
     python tools/audio/record.py choose lines.json <report.json,..> <chosen.json>      the best take of every line; says which should be spoken again
     python tools/audio/record.py master lines.json <chosen.json> <wavs>                cut, levelled, warmed: <wavs>/<id>.wav (faces.py makes their faces)
     python tools/audio/record.py pack   lines.json <wavs> <faces>                      public/audio/v_<set>.bin and voices.json
   In a pack every voice is an mp3 with the track of its face right behind it. voices.json: [set, offset, bytes, seconds, loudness 30/s in base 36, face bytes]."""
import os, sys, re, json, subprocess, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); SR = 48000; FPS = 60; HOP = SR // FPS
# names as an English mouth would have to read them to say them right
SAY = [(r'\bNii-chan', 'Nee-chan'), (r'\bnii-chan', 'nee-chan'), (r'\bUrei\b', 'Oo-ray'), (r'\bHina\b', 'Heena'), (r'\bItsuki\b', 'Eetsuki'), (r'\bHaru\b', 'Haroo'), (r'\bMinase\b', 'Minaseh')]
# lips that move without a voice: whose words they shape, and the pack they belong to
MIME = {'p3h': ('e78', 'p'), 'mc7h': ('mc5', 'c')}
# how loud a feeling is: a film is not one level from end to end
LOUD = dict(scream=3.2, shout=3, angry=1, joy=1, laugh=1, shock=.8, pain=.5, resolve=.4, cry=0, plead=0, sad=-1, bitter=-.6, lost=-1.2, tearsmile=-1.4, soft=-1.8, calm=-.6, tired=-1.4, closed=-1.8, sleep=-3)


def lines(p): return {l['id']: l for l in json.load(open(p))}


def direct():
    D = {}
    for q in open(HERE + '/direct.txt'):
        if q.startswith('#') or '|' not in q: continue
        p = [x.strip() for x in q.split('|')]; D[p[0]] = (p[1], p[2] if len(p) > 2 else None)
    return D


def words(id, L, D):
    t = D[id][1] or L[id]['text']
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def ask(a):
    L, D = lines(a[0]), direct(); refs, out = a[1], a[2]; seeds = [int(x) for x in a[3].split(',')]; ids = a[4].split(',') if len(a) > 4 else [i for i in L if i in D]
    json.dump([dict(id=f'{i}~{s}', text=f'({D[i][0]}){words(i, L, D)}', seed=s, voice_ref=f"{refs}/{'K' if L[i]['who'] == 'X' else L[i]['who']}.wav") for s in seeds for i in ids], open(out, 'w')); print(len(ids) * len(seeds), 'takes')


def plain(t):
    t = re.sub(r'\[[^\]]*\]', ' ', t).lower().replace('’', "'"); t = re.sub(r'\bnee[- ]?chan\b|\bnii[- ]?chan\b|\bneechan\b', 'niichan', t); t = re.sub(r"[^a-z0-9' ]", ' ', t.replace('-', ' ')); return t.replace("'", '').split()


def missed(a, b):
    """How many of the words that should be there are not (names count little: a recognizer never met these people)."""
    a, b = plain(a), plain(b); odd = {'niichan', 'heena', 'eetsuki', 'haroo', 'minaseh', 'oo', 'ray', 'kaito', 'kagari', 'mio', 'shigure', 'tsubaki', 'ren', 'obon', 'yukata', 'ah', 'oh', 'hm', 'hmm', 'mm', 'uhm'}; d = np.arange(len(b) + 1, dtype=float)
    for i, w in enumerate(a, 1):
        p = d.copy(); d[0] = i; c = .25 if w in odd else 1.
        for j, u in enumerate(b, 1): d[j] = min(p[j] + c, d[j - 1] + (.3 if u in odd else 1.), p[j - 1] + (0 if w == u else .15 if w[:3] == u[:3] and abs(len(w) - len(u)) < 2 else c))
    return float(d[-1])


def choose(a):
    L, D = lines(a[0]), direct(); R = {}
    for f in a[1].split(','):
        for o in json.load(open(f)): R.setdefault(o['id'], []).append(o)
    base = {}; [base.setdefault(L[i]['who'], []).append(o['f0']) for i, q in R.items() if i in L for o in q if o['f0'] > 0]; mid = {w: float(np.median(v)) for w, v in base.items()}; out = {}; bad = []
    for i, q in R.items():
        if i not in L: continue
        t = words(i, L, D); n = max(1, len(plain(t)))
        for o in q:
            m = missed(t, o['heard']); k = o['f0'] / mid[L[i]['who']] if o['f0'] else 1; pace = len(re.sub(r'\[[^\]]*\]', '', t)) / max(.3, o['dur']); o['score'] = round(o['mos'] - 2.2 * m / np.sqrt(n) - max(0, abs(np.log2(k)) - .45) * 2.2 - max(0, pace - 21) * .15 - max(0, 5.5 - pace) * (.3 if n > 3 else 0) - o.get('hole', 0) * .8, 2); o['miss'] = round(m, 2)
        b = max(q, key=lambda o: o['score']); out[i] = b
        if b['score'] < 2.75 or b['miss'] > .9: bad.append(i)
    json.dump(out, open(a[2], 'w')); print(len(out), 'lines'); print('again:', ','.join(sorted(bad)))
    for i in sorted(bad, key=lambda i: out[i]['score'])[:60]: o = out[i]; print(f"  {i:7} {o['score']:5} mos {o['mos']:.2f} f0 {o['f0']} {o['dur']}s missed {o['miss']}: {words(i, L, D)[:70]} | {o['heard'][:70]}")


def band(x, lo=None, hi=None, order=2):
    from scipy.signal import butter, sosfiltfilt; return sosfiltfilt(butter(order, [lo, hi] if lo and hi else lo or hi, 'bandpass' if lo and hi else 'highpass' if lo else 'lowpass', fs=SR, output='sos'), x)


def env(x, a, r, h=48):
    """How loud it is from moment to moment, rising fast and falling slowly (one value per h samples)."""
    p = np.sqrt((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1) + 1e-12); ka, kr = 1 - np.exp(-h / SR / a), 1 - np.exp(-h / SR / r); e = np.empty_like(p); s = 0.
    for i, v in enumerate(p): s += (v - s) * (ka if v > s else kr); e[i] = s
    return np.interp(np.arange(len(x)) / h - .5, np.arange(len(e)), e)


def loud(x):
    """Level of the spoken parts, in dB."""
    h = SR // 50; r = np.sqrt((band(x, 90, 8000)[:len(x) // h * h].reshape(-1, h) ** 2).mean(1) + 1e-12); a = r[r > .12 * np.percentile(r, 97)]; return 20 * np.log10(np.sqrt((a ** 2).mean()))


def room(x, t, wet, seed=1, pre=.02):
    from scipy.signal import fftconvolve; r = np.random.default_rng(seed); n = int(t * SR); ir = band(r.normal(size=n), 160, 5200) * np.exp(-np.arange(n) / SR * 5.5 / t); ir /= np.sqrt((ir ** 2).sum()); w = fftconvolve(x, ir); o = np.zeros(len(w) + int(pre * SR)); o[:len(x)] += x; o[int(pre * SR):] += w * wet; return o


def slower(x, k): n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x)


def polish(x, who, feel):
    x = x - x.mean(); x = band(x, 105 if who in 'HRTB' else 85 if who in 'YGSM' else 65); e = env(x, .002, .03); top = np.percentile(e, 99); on = np.where(e > top * .009)[0]; a, b = max(0, on[0] - int(.03 * SR)), min(len(x), on[-1] + int(.10 * SR)); x = x[a:b].copy()
    f = int(.012 * SR); x[:f] *= np.linspace(0, 1, f) ** 2; f = min(len(x) // 3, int(.09 * SR)); x[-f:] *= np.linspace(1, 0, f) ** 2
    s = band(x, 5600, 11000); q = env(s, .001, .04); m = env(x, .004, .08); k = np.clip(q / np.maximum(m * .40, 1e-5), 1, 3.); x = x - s * (1 - 1 / k) * .8  # an s must not hiss through a phone's speaker
    x = x + band(x, 2400, 5200, 1) * .16 + band(x, 9000, None, 1) * .14 + band(x, None, 210, 1) * (.10 if who in 'KIFX' else .05)  # near, clear, warm
    x = x * 10 ** ((-20 - loud(x)) / 20); m = env(x, .006, .14); d = 20 * np.log10(np.maximum(m, 1e-4)); g = -np.maximum(0, d + 21) * .38 + np.clip((-34 - d) * .12, 0, 2.5) * (d > -52); x = x * 10 ** (g / 20)  # what is whispered can still be heard, what is shouted does not hurt
    if who == 'X': d = slower(x, .84); o = np.zeros(max(len(x), len(d))); o[:len(x)] += x * .6; o[:len(d)] += d * .75; x = room(o, 2.2, .7)
    x = x * 10 ** ((-19 + LOUD.get(feel, 0) - loud(x)) / 20); p = np.abs(x); lim = .80; x = np.where(p > lim, np.sign(x) * (lim + (.97 - lim) * np.tanh((p - lim) / (.97 - lim))), x); n = int(np.ceil(len(x) / HOP)); return np.concatenate([x, np.zeros(n * HOP - len(x))]).astype(np.float32)


def master(a):
    import soundfile as sf; from scipy.signal import resample_poly; sys.path.insert(0, HERE + '/../anim'); from faces import acting; from concurrent.futures import ProcessPoolExecutor
    L, C, out = lines(a[0]), json.load(open(a[1])), a[2]; os.makedirs(out, exist_ok=True); A = acting(); jobs = [(i, o['file'], L[i]['who'], (A[i][1][0][0] if i in A and A[i][1] else L[i].get('face') or 'neutral'), f'{out}/{i}.wav') for i, o in C.items()]
    with ProcessPoolExecutor(int(os.environ.get('TH', '2'))) as P: n = sum(P.map(_one, jobs))
    json.dump({i: 1 for i in C}, open(f'{out}/chosen.json', 'w')); json.dump(list(L.values()), open(f'{out}/lines.json', 'w')); print(len(C), 'voices,', round(n / 60, 1), 'minutes')


def _one(j):
    import soundfile as sf; from scipy.signal import resample_poly; i, f, who, feel, out = j; x, r = sf.read(f, dtype='float64'); x = x if x.ndim == 1 else x.mean(1); x = x if r == SR else resample_poly(x, SR, r); y = polish(x, who, feel); sf.write(out, y, SR, subtype='PCM_16'); return len(y) / SR


def pack(a):
    import soundfile as sf; from concurrent.futures import ThreadPoolExecutor; L, wd, fd = lines(a[0]), a[1], a[2]; O = HERE + '/../../public/audio'
    def enc(i):
        w = f'{wd}/{i}.wav'; m = w[:-4] + '.mp3'
        if not os.path.exists(m) or os.path.getmtime(m) < os.path.getmtime(w): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '72k', '-write_xing', '0', '-id3v2_version', '0', m], check=True)
        s = sf.read(w)[0]; F = round(len(s) / HOP); h = SR // 30; n = int(np.ceil(len(s) / h)); q = np.zeros(n * h); q[:len(s)] = s; r = np.sqrt((q.reshape(n, h) ** 2).mean(1)); v = np.clip(r / (np.percentile(r, 95) + 1e-6), 0, 1) ** .7; t = f'{fd}/{i}.npy'; face = np.load(t).tobytes() if os.path.exists(t) else b''; assert not face or len(face) == 5 * (F // 2 + 1) + 12 * (F // 4 + 1), (i, len(face), F)
        return i, open(m, 'rb').read(), np.floor(F / 60 * 1e4) / 1e4, ''.join(np.base_repr(int(round(x * 35)), 36).lower() for x in v), face
    R = list(ThreadPoolExecutor(4).map(enc, [i for i in L if os.path.exists(f'{wd}/{i}.wav')])); idx = {}; packs = {}; have = {}
    for i, b, d, e, face in R: g = i[1] if i[0] == 'm' and i[1:2].isalpha() and not i.startswith('mi') else 'x' if '_' in i else i[0]; q = packs.setdefault(g, bytearray()); idx[i] = [g, len(q), len(b), round(d, 4), e, len(face)]; q += b + face; have[i] = (d, e, face)
    for i, (src, g) in MIME.items():
        if src in have and have[src][2]: d, e, face = have[src]; q = packs[g]; idx[i] = [g, len(q), 0, round(d, 4), e, len(face)]; q += face
    for g, b in packs.items(): open(f'{O}/v_{g}.bin', 'wb').write(b); print(g, len(b) // 1024, 'KB')
    json.dump(idx, open(f'{O}/voices.json', 'w'), separators=(',', ':')); print(len(idx), 'lines', round(sum(v[3] for v in idx.values()) / 60, 1), 'min,', sum(1 for v in idx.values() if v[5]), 'with a face; without a voice:', ' '.join(i for i in L if i not in idx))


if __name__ == '__main__': {'ask': ask, 'choose': choose, 'master': master, 'pack': pack, 'judge': lambda a: __import__('judge').main(a)}[sys.argv[1]](sys.argv[2:])
