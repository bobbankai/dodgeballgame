#!/usr/bin/env python3
"""pack.py <recorded wav dir> <public/audio dir>   trims, levels and packs every line into voices.bin + voices.json
Each line is its own small MP3 in the pack; the index has its length and a 50-per-second loudness curve for the lips."""
import sys, os, json, subprocess, glob, tempfile
import numpy as np
from scipy.io import wavfile
src, out = sys.argv[1], sys.argv[2]; idx, blob = {}, bytearray(); tmp = tempfile.mkdtemp()
def rms(x, n): p = np.concatenate([[0], np.cumsum(x * x)]); return np.sqrt(np.maximum(0, (p[n:] - p[:-n]) / n))
for f in sorted(glob.glob(src + '/*.wav')):
    sr, x = wavfile.read(f); x = x.astype(np.float64); x = x / (32768 if np.abs(x).max() > 1.5 else 1); x = x.mean(1) if x.ndim > 1 else x
    w = int(sr * 0.02); e = rms(x, w); th = max(0.006, e.max() * 0.035); on = np.nonzero(e > th)[0]
    if not len(on): print('silent', f); continue
    a, b = max(0, on[0] - int(sr * 0.04)), min(len(x), on[-1] + w + int(sr * 0.12)); x = x[a:b]; e = rms(x, w); loud = np.sqrt(np.mean(np.sort(e)[len(e) // 2:] ** 2)); g = min(0.115 / max(1e-4, loud), 0.94 / max(1e-4, np.abs(x).max()) * 1.6)
    x = np.tanh(x * g * 1.05) / 1.02; n = len(x); k = int(sr * 0.012); x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k)
    env = [float(np.sqrt(np.mean(x[i:i + w] ** 2))) for i in range(0, n - w, w)]; m = np.percentile(env, 95) or 1; name = os.path.basename(f)[:-4]
    wavfile.write(tmp + '/a.wav', sr, (np.clip(x, -1, 1) * 32767).astype(np.int16)); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp + '/a.wav', '-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '64k', tmp + '/a.mp3'], check=True)
    d = open(tmp + '/a.mp3', 'rb').read(); idx[name] = [len(blob), len(d), round(n / sr, 3), ''.join(chr(48 + int(min(1, v / m) ** 0.7 * 40)) for v in env)]; blob += d
os.makedirs(out, exist_ok=True); open(out + '/voices.bin', 'wb').write(blob); json.dump(idx, open(out + '/voices.json', 'w')); print(len(idx), 'lines', round(len(blob) / 1048576, 2), 'MB', round(sum(v[2] for v in idx.values())), 's of speech')
