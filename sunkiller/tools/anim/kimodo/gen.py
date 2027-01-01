"""Human performances from text (NVIDIA Kimodo). gen.py <jobs.json> <out dir>
   jobs: [{name, text, sec, n takes, steps, seed, cfg:[text, pose], head: degrees, keys: [...]}]  -> <out>/<name>_<k>.npz (global rotations of 30 joints, hips, contacts, 30 a second)"""
import os, sys, json, time, types
HOME=os.environ['KIMODO_HOME']  # a folder with ck/ (weights), te/ (text encoder) and code/ (github.com/nv-tlabs/kimodo)
os.environ['CHECKPOINT_DIR']=HOME+'/ck'
sys.path.insert(0,HOME+'/code'); sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import warnings; warnings.filterwarnings('ignore')
import torch, numpy as np
if not hasattr(torch.jit,'script'): torch.jit.script=lambda f=None,*a,**k:f
from te import Encoder, embed
from kimodo.model.load_model import load_model
from kimodo.sanitize import sanitize_texts
def main():
    J=json.load(open(sys.argv[1])); out=sys.argv[2]; os.makedirs(out,exist_ok=True); J=[j for j in J if not all(os.path.exists(f"{out}/{j['name']}_{k}.npz") for k in range(j.get('n',2)))]
    if not J: print('nothing to do'); return
    torch.set_num_threads(int(os.environ.get('TH','4'))); t0=time.time(); embed(sanitize_texts([j['text'] for j in J])); print('texts ready %.0f s'%(time.time()-t0),flush=True)
    M=load_model('Kimodo-SOMA-RP-v1.2',device='cpu',text_encoder=Encoder()); print('model %.0f s'%(time.time()-t0),flush=True)
    if os.environ.get('AMP','1')=='1': # the network in half precision, everything around it in full
        f0=M.denoiser.forward
        def fwd(*a,**k):
            with torch.autocast('cpu',dtype=torch.bfloat16): r=f0(*a,**k)
            return r.float()
        M.denoiser.forward=fwd
    for j in J:
        t1=time.time(); n=j.get('n',2); fr=int(round(j['sec']*30)); torch.manual_seed(j.get('seed',1)); np.random.seed(j.get('seed',1)); con=[]
        if j.get('keys'): from cons import build; con=[build(M.skeleton,j['keys'],fr) for _ in range(n)]
        if True:
            o=M([j['text']]*n,fr,j.get('steps',50),constraint_lst=con if con else [],cfg_weight=j.get('cfg',[2.0,2.0]),num_samples=n,return_numpy=True,first_heading_angle=torch.tensor([np.radians(j.get('head',0.0))]*n,dtype=torch.float32),progress_bar=lambda x,**k:x)
        for k in range(n): np.savez_compressed(f"{out}/{j['name']}_{k}.npz",R=o['global_rot_mats'][k].astype(np.float32),P=o['posed_joints'][k].astype(np.float32),root=o['root_positions'][k].astype(np.float32),con=o['foot_contacts'][k],text=j['text'])
        print(j['name'],'%.0f s'%(time.time()-t1),{k:tuple(v.shape) for k,v in o.items() if hasattr(v,'shape')} if j is J[0] else '',flush=True)
main()
