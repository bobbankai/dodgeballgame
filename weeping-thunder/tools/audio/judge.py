"""How good is a take? The words a recognizer hears (Parakeet TDT 0.6b v2, CC-BY-4.0, through onnx-asr), how natural it sounds (UTMOS22 strong), pitch, pace,
silence in the middle. MODELS holds asr/ (the ONNX files) and mos/ (github.com/tarepan/SpeechMOS with utmos22_strong.pt); TH = threads."""
import sys, os, re, json, warnings, logging; warnings.filterwarnings('ignore'); logging.disable(logging.WARNING)
import numpy as np


def main(a):
    import soundfile as sf, torch, librosa, onnx_asr, onnxruntime as ort; M = os.environ['MODELS']; T = int(os.environ.get('TH', '1')); torch.set_num_threads(T); so = ort.SessionOptions(); so.intra_op_num_threads = T
    known = {l['id'] for l in json.load(open(a[0]))}; i, n = map(int, a[3].split('/')) if len(a) > 3 else (0, 1); F = []
    for d in a[1].split(','): F += sorted(f'{d}/{f}' for f in os.listdir(d) if f.endswith('.wav') and f.rsplit('_', 1)[0] in known)
    out = a[2] if n == 1 else f'{a[2]}.{i}'; done = {o['file']: o for o in json.load(open(out))} if os.path.exists(out) else {}; F = [f for f in F[i::n] if f not in done]
    if F:
        asr = onnx_asr.load_model('nemo-parakeet-tdt-0.6b-v2', f'{M}/asr', quantization='int8', sess_options=so); sys.path.insert(0, f'{M}/mos/src'); from speechmos.utmos22.strong.model import UTMOS22Strong; net = UTMOS22Strong(); net.load_state_dict(torch.load(f'{M}/mos/utmos22_strong.pt', map_location='cpu')); net.eval()
    for f in F:
        x, r = sf.read(f, dtype='float32'); x = x if x.ndim == 1 else x.mean(1); y = librosa.resample(x, orig_sr=r, target_sr=16000); h = asr.recognize(y, sample_rate=16000)
        with torch.no_grad(): m = float(net(torch.from_numpy(y)[None], 16000)[0])
        p, v, _ = librosa.pyin(y, fmin=65, fmax=800, sr=16000, frame_length=1024, hop_length=256); p = p[~np.isnan(p)]; e = np.sqrt((y[:len(y) // 320 * 320].reshape(-1, 320) ** 2).mean(1)); on = np.where(e > .012 * e.max())[0]; gap = np.diff(on).max() * .02 if len(on) > 1 else 0
        done[f] = dict(id=os.path.basename(f).rsplit('_', 1)[0], file=os.path.abspath(f), dur=round((on[-1] - on[0]) * .02, 2) if len(on) else 0, mos=round(m, 2), f0=round(float(np.median(p))) if len(p) > 5 else 0, range=round(float(np.percentile(p, 90) / np.percentile(p, 10)), 2) if len(p) > 5 else 0, hole=round(max(0, float(gap) - 1.1), 2), heard=h); json.dump(list(done.values()), open(out, 'w'))
    print(len(done), 'takes judged')
