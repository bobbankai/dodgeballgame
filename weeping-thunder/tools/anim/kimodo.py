"""Motions from words, with NVIDIA Kimodo (Kimodo-SOMA-RP-v1.1, NVIDIA Open Model License), on the processor alone.
     python tools/anim/kimodo.py jobs.json <out dir> [shard/shards]      jobs: [{id, prompt, t (seconds), seed, cons?, steps?}]   (perform.py jobs writes them)
   Needs: KIMODO = a checkout of github.com/nv-tlabs/kimodo, CHECKPOINT_DIR = where the model lies, EMB = an .npz with every prompt already encoded (prompt -> 4096
   floats: the text encoder is an 8B Llama 3, run once for all prompts with the C++ port github.com/localai-org/kimodo.cpp; Built with Meta Llama 3), TH = threads.
   Skips what is there. Six seconds of motion take about half a minute on two cores."""
import os, sys, json, time, types; K = os.environ['KIMODO']; os.environ['HF_HUB_OFFLINE'] = '1'; sys.path[:0] = [K, K + '/MotionCorrection']
import numpy as np, torch; torch.set_num_threads(int(os.environ.get('TH', '2')))
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, **k: (f if f else (lambda g: g))  # gone from newer versions; it only made things faster
_q = types.ModuleType('kimodo.model.llm2vec'); _q.LLM2VecEncoder = object; sys.modules['kimodo.model.llm2vec'] = _q
from kimodo.model.load_model import load_model; from kimodo.tools import seed_everything; from kimodo.constraints import load_constraints_lst
E = np.load(os.environ['EMB'])


def main():
    J = json.load(open(sys.argv[1])); out = sys.argv[2]; i, n = map(int, sys.argv[3].split('/')) if len(sys.argv) > 3 else (0, 1); os.makedirs(out, exist_ok=True); m = load_model('Kimodo-SOMA-RP-v1.1', device='cpu', text_encoder=lambda T: (torch.from_numpy(np.stack([E[t] for t in T])[:, None].astype(np.float32)), [1] * len(T))); fw = m.denoiser.forward
    def fast(*a, **k):
        with torch.autocast('cpu', dtype=torch.bfloat16): return fw(*a, **k).float()
    m.denoiser.forward = fast
    for j in J[i::n]:
        p = f"{out}/{j['id']}.npz"
        if os.path.exists(p): continue
        t = time.time(); seed_everything(j.get('seed', 1)); cons = load_constraints_lst(j['cons'], m.skeleton) if j.get('cons') else []
        with torch.inference_mode(): o = m([j['prompt']], int(round(j['t'] * m.fps)), num_denoising_steps=j.get('steps', 50), multi_prompt=False, constraint_lst=cons, cfg_type='separated' if cons else 'regular', cfg_weight=[2., 2.] if cons else 2., num_samples=1, num_transition_frames=5, post_processing=True, return_numpy=True, progress_bar=lambda x, **k: x)
        o = {k: (v[0] if v.ndim and v.shape[0] == 1 else v) for k, v in o.items()}; np.savez_compressed(p + '.part.npz', **{k: o[k] for k in ('local_rot_mats', 'global_rot_mats', 'posed_joints', 'root_positions', 'smooth_root_pos', 'foot_contacts')}); os.replace(p + '.part.npz', p); print(j['id'], round(time.time() - t, 1), 's', flush=True)


main()
