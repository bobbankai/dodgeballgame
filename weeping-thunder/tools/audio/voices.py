"""Record every line with Kokoro-82M (Apache 2.0), run locally through kokoro-onnx.
     python tools/audio/voices.py rec lines.json <kokoro dir> <wav dir> [shard/shards]
     python tools/audio/voices.py pack lines.json <wav dir>
   <kokoro dir> has model/model.onnx and voices/*.bin from onnx-community/Kokoro-82M-v1.0-ONNX.
   `rec` skips lines already recorded with the same words, voice and delivery. `pack` writes public/audio/v_<set>.bin
   (mp3 clips end to end) and voices.json: [set, offset, bytes, seconds, loudness 30/s in base 36] per line."""
import sys, os, json, re, hashlib, subprocess, numpy as np
SR = 24000; FPS = 30
# blend, accent, pace, size (pitch and formants together)
VO = {
    'K': ({'am_puck': .55, 'am_michael': .45}, 'en-us', .97, 1.05), 'Y': ({'am_puck': .7, 'am_michael': .3}, 'en-us', 1.02, 1.17),
    'H': ({'af_bella': .55, 'af_heart': .25, 'af_nicole': .2}, 'en-us', .98, 1.27), 'R': ({'af_heart': .6, 'af_nicole': .4}, 'en-us', .86, 1.36), 'B': ({'af_bella': .5, 'am_puck': .5}, 'en-us', .98, 1.33),
    'G': ({'bf_emma': .7, 'af_sarah': .3}, 'en-gb', .95, .95), 'I': ({'am_liam': .5, 'am_echo': .5}, 'en-us', 1.0, 1.0), 'S': ({'bf_emma': .45, 'af_heart': .55}, 'en-us', .84, .97),
    'T': ({'af_bella': .5, 'af_sky': .5}, 'en-us', .98, 1.08), 'M': ({'bf_isabella': .6, 'bf_lily': .4}, 'en-gb', .92, 1.03), 'F': ({'am_adam': .4, 'am_eric': .6}, 'en-us', .93, .93), 'X': ({'am_puck': .55, 'am_michael': .45}, 'en-us', .72, .86),
}
FEEL = {'neutral': (1, 1), 'calm': (.95, .99), 'soft': (.92, 1.0), 'sad': (.87, .98), 'cry': (.86, 1.015), 'tearsmile': (.87, 1.01), 'smile': (1.0, 1.02), 'joy': (1.06, 1.04), 'smirk': (1.0, 1.0), 'angry': (1.05, 1.0), 'shout': (1.12, 1.05), 'scream': (1.06, 1.05), 'pain': (.95, .98), 'shock': (1.05, 1.03), 'resolve': (.97, .98), 'closed': (.9, .97), 'sleep': (.8, .98)}
FIX = {'k_light': 'Hah!', 'k_heavy': 'Haah!', 'k_hurt': 'Ugh!', 'a28x': ''}
SAY = [(r'Nii-chan', 'Nee-chahn'), (r'nii-chan', 'nee-chahn'), (r'\bUrei\b', 'Oo-ray'), (r'\bHina\b', 'Heena'), (r'\bItsuki\b', 'Eetskee'), (r'\bKaito\b', 'Kaito'), (r'\bMinase\b', 'Meenahsay'), (r'\bKagari\b', 'Kahgahree'), (r'\bHaru\b', 'Hahroo'), (r'\bRen\b', 'Ren'), (r'Hm\.', 'Hmm.')]
def text(id, t):
    t = FIX.get(id, t)
    for a, b in SAY: t = re.sub(a, b, t)
    return re.sub(r'\s*\.\.\.\s*', '... ', t).strip()
def level(s, db=-19.5):
    h = SR // 50; f = s[:len(s) // h * h].reshape(-1, h); r = np.sqrt((f ** 2).mean(1) + 1e-12); a = r[r > .1 * r.max()]; s = s * (10 ** (db / 20) / max(np.sqrt((a ** 2).mean()), 1e-6)); p = np.abs(s).max(); return np.tanh(s / p * 1.4) / np.tanh(1.4) * .89 if p > .89 else s
def shift(s, k):
    n = int(len(s) / k); return np.interp(np.arange(n) * k, np.arange(len(s)), s).astype(np.float32) if abs(k - 1) > .001 else s
def verb(s, t=1.4, wet=.3, seed=1, pre=.02):
    r = np.random.default_rng(seed); n = int(t * SR); ir = r.normal(size=n) * np.exp(-np.arange(n) / SR * 5 / t); k = np.exp(-np.arange(60) / 9); ir = np.convolve(ir, k / k.sum())[:n]; ir /= np.sqrt((ir ** 2).sum()); L = len(s) + n; N = 1 << (L - 1).bit_length(); w = np.fft.irfft(np.fft.rfft(s, N) * np.fft.rfft(ir, N), N)[:L]; o = np.zeros(L + int(pre * SR)); o[:len(s)] += s; o[int(pre * SR):] += w * wet; return o.astype(np.float32)
def sig(l): return hashlib.md5(json.dumps([text(l['id'], l['text']), l['face'], VO[l['who']], FEEL[l['face']], 3]).encode()).hexdigest()[:10]
def rec(a):
    import onnxruntime as ort; from kokoro_onnx import Kokoro
    L = json.load(open(a[0])); kd, out = a[1], a[2]; i, n = map(int, a[3].split('/')) if len(a) > 3 else (0, 1); os.makedirs(out, exist_ok=True); vz = f'{out}/voices{i}.npz'; np.savez(vz, **{f[:-4]: np.fromfile(f'{kd}/voices/{f}', np.float32).reshape(-1, 1, 256) for f in os.listdir(f'{kd}/voices')})
    so = ort.SessionOptions(); so.intra_op_num_threads = 2; se = ort.InferenceSession(f'{kd}/model/model.onnx', so, providers=['CPUExecutionProvider']); k = Kokoro.from_session(se, vz); sty = {w: sum(x * k.get_voice_style(v) for v, x in b[0].items()) for w, b in VO.items()}
    for l in L[i::n]:
        p = f"{out}/{l['id']}.{sig(l)}.npy"
        if os.path.exists(p): continue
        _, lang, rate, sz = VO[l['who']]; fr, fl = FEEL[l['face']]; z = sz * fl; s, _ = k.create(text(l['id'], l['text']), voice=sty[l['who']], speed=max(.5, rate * fr / z), lang=lang); s = s.astype(np.float32); on = np.where(np.abs(s) > .012 * np.abs(s).max())[0]; s = s[max(0, on[0] - 700):on[-1] + 2400]; s = level(shift(s, z))
        if l['who'] == 'X': d = shift(s, .84); o = np.zeros(max(len(s), len(d))); o[:len(s)] += s * .55; o[:len(d)] += d * .7; s = level(verb(o, 2.2, .8))
        np.save(p, s); print(l['id'], round(len(s) / SR, 2), flush=True)
def pack(a):
    L = json.load(open(a[0])); wd = a[1]; O = 'public/audio'; os.makedirs(O, exist_ok=True); from concurrent.futures import ThreadPoolExecutor
    def enc(l):
        f = f"{wd}/{l['id']}.{sig(l)}.npy"; m = f[:-4] + '.mp3'; s = np.load(f)
        if not os.path.exists(m): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '56k', '-write_xing', '0', '-id3v2_version', '0', m], input=s.astype(np.float32).tobytes(), check=True)
        h = SR // FPS; n = int(np.ceil(len(s) / h)); q = np.zeros(n * h); q[:len(s)] = s; r = np.sqrt((q.reshape(n, h) ** 2).mean(1)); v = np.clip(r / (np.percentile(r, 95) + 1e-6), 0, 1) ** .7; return l['id'], open(m, 'rb').read(), len(s) / SR, ''.join(np.base_repr(int(round(x * 35)), 36).lower() for x in v)
    R = list(ThreadPoolExecutor(4).map(enc, L)); idx = {}; packs = {}
    for id, b, d, e in R: g = re.match(r'[a-z]*', id)[0]; g = g[-1] if g[0] == 'm' and len(g) == 2 and g != 'mi' else 'x' if '_' in id else g[0]; q = packs.setdefault(g, bytearray()); idx[id] = [g, len(q), len(b), round(d, 2), e]; q += b
    for g, b in packs.items(): open(f'{O}/v_{g}.bin', 'wb').write(b); print(g, len(b) // 1024, 'KB')
    json.dump(idx, open(f'{O}/voices.json', 'w'), separators=(',', ':')); print(len(idx), 'lines', round(sum(v[3] for v in idx.values()) / 60, 1), 'min')
{'rec': rec, 'pack': pack}[sys.argv[1]](sys.argv[2:])
