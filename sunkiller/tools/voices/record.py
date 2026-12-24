#!/usr/bin/env python3
"""Record every line of the script with VoxCPM2 (Apache-2.0, runs locally on the CPU).

  record.py <workdir> [refs|lines] [id-prefix ...]

<workdir> holds lines.json (from lines.mjs) and the VoxCPM2 weights. Two stages:
  refs   designs one voice per character from a written description (several takes, the one whose pitch sits
         best in the wanted range is kept) -> refs/<speaker>.wav
  lines  speaks each line in that voice, steered by the line's stage direction -> out/<id>.wav
Every take is transcribed (Whisper) and compared with the script; bad takes are done again. Resumable: finished
files are skipped, so changing one line only means deleting its wav.
No real person's voice is cloned: every reference is itself synthesised from the description below.
"""
import json, os, re, sys, time, difflib
import numpy as np, soundfile as sf, torch, librosa

W = sys.argv[1]; stage = sys.argv[2] if len(sys.argv) > 2 else 'all'; prefixes = sys.argv[3:]
os.chdir(W); os.makedirs('refs', exist_ok=True); os.makedirs('out', exist_ok=True)
torch.set_num_threads(int(os.environ.get('THREADS', '4')))

# speaker: (description, reference text, wanted median pitch in Hz)
VOICES = {
  'lior':    ('A seventeen year old boy, soft husky tenor voice, weary, gentle, British accent, speaking quietly and close',
              "I used to sit on the roof and watch it come up. You could feel it on your face before you could see it. I think about that more than I should.", 135),
  'liorc':   ('A ten year old boy, clear bright unbroken child voice, earnest and kind, British accent',
              "Hold on tight, all right? It's only a little bit further, and then I promise we can stop and have the bread.", 255),
  'orli':    ('A six year old little girl, tiny high childish voice, sweet, slightly hoarse, British accent',
              "I counted all the steps but then I forgot. There was a bird on the wall and it looked at me. Can we have a bird?", 310),
  'hesper':  ('A woman in her late forties, low smoky alto voice, controlled, hard, tired, Northern English accent',
              "I have walked every tunnel under this mountain. I know what the dark sounds like when it is empty. This was not empty.", 175),
  'pim':     ('An eight year old child, quick, scratchy, cheeky street kid voice, London accent',
              "I got three left and they're all good ones. That one's a bit wonky but Gran says the real one was wonky too, sometimes.", 280),
  'mother':  ('A woman in her early thirties, warm, low, amused, tender voice, British accent',
              "Come here and hold the string for me. Not like that. Like you're holding something asleep.", 205),
  'soldier': ('A young man in his twenties, tense, breathless soldier, Northern English accent',
              "We saw it from the east wall, sir. It lit the whole valley. Nobody's seen the valley in years.", 145),
  'oldwoman':('An old woman of eighty, dry, wry, cracked voice, Irish accent',
              "I've lit these lamps since before you were born, and I'll tell you what I tell everyone. Mind the step.", 180),
  'lostw':   ('A woman in her thirties, soft clear voice, gentle, wistful, Scottish accent, speaking close and quietly',
              "I left the window open for you. I thought you might come back that way. You always did like the window.", 205),
  'lostm':   ('A man in his thirties, soft-spoken, tired, kind tenor voice, Welsh accent, speaking close and quietly',
              "We used to walk up there on Sundays, the three of us. I'd carry her the last bit. She always said she wasn't tired.", 130),
  'losto':   ('An old man of eighty, thin, warm, cracked voice, Yorkshire accent, speaking close and quietly',
              "There's bread if you want it. It's yesterday's, but it's good. Sit down, sit down. You look done in.", 125),
  'man':     ('A middle aged man, deep, gravelly, friendly working man, Scottish accent',
              "You get used to it, they say. I never got used to it. I still look up, every morning, like a fool.", 110),
  'woman':   ('A woman in her fifties, hushed, wary, plain spoken, Welsh accent',
              "You keep to the middle of the street and you'll be fine. It's the edges you want to watch.", 195),
  'nadir':   ('An ancient, enormous, very deep slow male voice, cold, calm, like a cave speaking',
              "There was dark before there was anything to be afraid of it. We were patient. We are patient still.", 75),
  'whisper': ('A soft breathy androgynous whisper, slow, hypnotic, intimate',
              "Close your eyes. Nobody is asking you to carry it. Set it down here with us, where it is quiet.", 180),
  'orli13':  ('A thirteen year old girl, warm, soft, clear young voice, calm and happy, British accent',
              "I come up here most days. You get the best of it before anyone else is awake. I bring the bread.", 240),
}
SAME = {'hespery': 'hesper', 'lure': 'orli'}

from voxcpm import VoxCPM
from faster_whisper import WhisperModel
asr = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=2)
model = VoxCPM.from_pretrained('VoxCPM2', load_denoiser=False, optimize=False)
SR = model.tts_model.sample_rate

def norm(t):
    t = re.sub(r"[^a-z' ]+", ' ', t.lower().replace('’', "'")); return re.sub(r'\s+', ' ', t).strip()

def hear(wav):
    x = librosa.resample(wav.astype(np.float32), orig_sr=SR, target_sr=16000)
    seg, _ = asr.transcribe(x, beam_size=3, language='en', condition_on_previous_text=False)
    return ' '.join(s.text for s in seg)

def score(text, heard):
    a, b = norm(text).split(), norm(heard).split()
    return difflib.SequenceMatcher(None, a, b).ratio() if a else 0

def pitch(wav):
    f = librosa.yin(wav.astype(np.float32), fmin=60, fmax=520, sr=SR, frame_length=4096)
    e = librosa.feature.rms(y=wav.astype(np.float32), frame_length=4096)[0][:len(f)]
    f = f[:len(e)][e > 0.35 * e.max()]
    return float(np.median(f)) if len(f) else 0

def say(text, seed, **k):
    torch.manual_seed(seed); np.random.seed(seed)
    return np.asarray(model.generate(text=text, cfg_value=k.pop('cfg', 2.0), inference_timesteps=10, **k), dtype=np.float32)

log = json.load(open('log.json')) if os.path.exists('log.json') else {}
def note(k, v): log[k] = v; json.dump(log, open('log.json', 'w'), indent=0)

if stage in ('refs', 'all'):
    for who, (desc, text, want) in VOICES.items():
        out = f'refs/{who}.wav'
        if os.path.exists(out): continue
        best = None
        for seed in range(3 if who in ('lior', 'liorc', 'orli', 'hesper', 'pim') else 2):
            w = say(f'({desc}){text}', 100 + seed); h = hear(w); s = score(text, h); p = pitch(w)
            cost = abs(np.log2(max(p, 1) / want)) + 2.5 * (1 - s)
            print(f'ref {who} seed {seed} pitch {p:.0f} (want {want}) match {s:.2f} cost {cost:.2f} dur {len(w)/SR:.1f}', flush=True)
            if best is None or cost < best[0]: best = (cost, w, p, s)
        sf.write(out, best[1], SR); note('ref:' + who, dict(pitch=best[2], match=best[3]))

if stage in ('lines', 'all'):
    lines = json.load(open('lines.json'))
    for L in lines:
        if prefixes and not any(L['id'].startswith(p) for p in prefixes): continue
        out = f"out/{L['id']}.wav"
        if os.path.exists(out): continue
        who = SAME.get(L['who'], L['who']); best = None; t0 = time.time()
        words = len(L['say'].split()); letters = L['say'] != L['text']
        for take in range(3):
            style = L['direction'] if take < 2 else L['direction'].split(',')[0]
            w = say(f"({style}){L['say']}" if style else L['say'], 7 + take * 31, reference_wav_path=f'refs/{who}.wav')
            d = len(w) / SR; h = hear(w); s = score(L['say'], h)
            if letters: s = max(s, 0.86 if 1.5 < d < 9 else 0)      # spelled letters: Whisper writes them many ways
            if d > 1.6 + words * 0.85 or d < 0.12 * words: s *= 0.5  # rambling or clipped
            if best is None or s > best[0]: best = (s, w, h, d)
            if s >= 0.85: break
        sf.write(out, best[1], SR); note(L['id'], dict(match=round(best[0], 2), heard=best[2].strip(), dur=round(best[3], 2)))
        print(f"{L['id']} {L['who']} match {best[0]:.2f} dur {best[3]:.1f}s took {time.time()-t0:.0f}s takes {take+1} | {L['text']} | heard: {best[2].strip()}", flush=True)
print('all done', flush=True)
