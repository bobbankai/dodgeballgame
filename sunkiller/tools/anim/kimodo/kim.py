"""Kimodo takes -> this game's 22 bones (+ fingers).  load(npz) -> dict of world rotations (xyzw, n x 4), hips path in hip heights, contacts.  main: npz... -> recording json for stick.py / critic"""
import sys, os, json, numpy as np
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(H, '..'))
from retarget import BONES, PAR, qm, qi, qv
B22=['hips','spine','chest','upperChest','neck','head']
SRC={'hips':'Hips','spine':'Spine1','chest':'Spine2','upperChest':'Chest','neck':'Neck1','head':'Head'}
for s,S_ in (('L','Left'),('R','Right')):
    for a,b in (('shoulder','Shoulder'),('upperArm','Arm'),('lowerArm','ForeArm'),('hand','Hand'),('upperLeg','Leg'),('lowerLeg','Shin'),('foot','Foot'),('toes','ToeBase')): SRC[a+s]=S_+b
    for a,b in (('thumb','Thumb'),('index','Index'),('middle','Middle'),('ring','Ring'),('little','Pinky')):
        for k in (1,2,3): SRC[f'{a}{k}{s}']=f'{S_}Hand{b}{k}'
N77=json.load(open(os.path.join(H,'names77.json')))
H0=1.012 # height of the hips in the rest pose of the model's skeleton
def m2q(M):
    m=M.reshape(-1,3,3); t=np.stack([1+m[:,0,0]-m[:,1,1]-m[:,2,2],1-m[:,0,0]+m[:,1,1]-m[:,2,2],1-m[:,0,0]-m[:,1,1]+m[:,2,2],1+m[:,0,0]+m[:,1,1]+m[:,2,2]],1); k=t.argmax(1); q=np.empty((len(m),4)); i=np.arange(len(m)); s=0.5/np.sqrt(np.maximum(t[i,k],1e-12))
    A=[(t[:,0],m[:,0,1]+m[:,1,0],m[:,0,2]+m[:,2,0],m[:,2,1]-m[:,1,2]),(m[:,0,1]+m[:,1,0],t[:,1],m[:,1,2]+m[:,2,1],m[:,0,2]-m[:,2,0]),(m[:,0,2]+m[:,2,0],m[:,1,2]+m[:,2,1],t[:,2],m[:,1,0]-m[:,0,1]),(m[:,2,1]-m[:,1,2],m[:,0,2]-m[:,2,0],m[:,1,0]-m[:,0,1],t[:,3])]
    for j in range(4):
        w=k==j
        for c in range(4): q[w,c]=A[j][c][w]*s[w]
    return q.reshape(M.shape[:-2]+(4,))
def cont(q): s=np.where((q[1:]*q[:-1]).sum(1)<0,-1,1); q=q.copy(); q[1:]*=np.cumprod(s)[:,None]; return q
def load(path):
    d=np.load(path,allow_pickle=False); R=d['R']; I={n:i for i,n in enumerate(N77)}; W={b:cont(m2q(R[:,I[SRC[b]]])) for b in BONES if SRC[b] in I}; return W,d['root']/H0,d['con'],str(d['text'])
