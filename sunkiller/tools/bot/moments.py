"""moments.py <clip> [from] [to] [--png out.png]: where a film is uneven. For every picture: how fast the camera goes (dx, dy in picture widths a second, turn, zoom), how much of the picture moves, how badly each picture's movement fits the one before.
Prints a table by shot (cuts found by the same rule as gauge.py) and the worst moments."""
import sys, numpy as np, cv2; sys.path.insert(0,__file__.rsplit('/',1)[0]); import gauge
from gauge import read
def run(f,a=0,b=None):
    X,fps=read(f,a,b); n,H,W=X.shape[:3]; G=[cv2.cvtColor(x,cv2.COLOR_BGR2GRAY) for x in X]; hs=[cv2.calcHist([cv2.resize(x,(120,68))],[0,1,2],None,[6,6,6],[0,256]*3).ravel()/8160 for x in X]
    d=np.array([np.abs(G[i+1].astype(np.int16)-G[i]).mean() for i in range(n-1)]); hd=np.array([np.abs(hs[i+1]-hs[i]).sum() for i in range(n-1)]); med=lambda x,k: np.array([np.median(np.r_[x[max(0,i-k):i],x[i+1:i+k+1]]) for i in range(len(x))])
    cut=[i for i in range(n-1) if hd[i]>0.30 and d[i]>2.2*med(d,5)[i]+2]; cut=[c for k,c in enumerate(cut) if k==0 or c-cut[k-1]>2]
    D=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST); K=fps/W; yy,xx=np.mgrid[0:H:8,0:W:8]; pts=np.stack([xx.ravel(),yy.ravel()],1).astype(np.float32); prev=None; R=[]
    for i in range(n-1):
        if i in cut: prev=None; R.append([np.nan]*6); continue
        F=D.calc(G[i],G[i+1],None); m=np.linalg.norm(F,axis=-1); q=F[::8,::8].reshape(-1,2); M,_=cv2.estimateAffinePartial2D(pts,pts+q,ransacReprojThreshold=0.6,maxIters=300)
        if M is None: c=[np.nan]*4
        else: v=M@np.array([W/2,H/2,1])-[W/2,H/2]; c=[v[0]*K,v[1]*K,np.degrees(np.arctan2(M[1,0],M[0,0]))*fps,(np.hypot(M[0,0],M[1,0])-1)*fps]
        s=np.nan
        if prev is not None:
            mp=np.linalg.norm(prev,axis=-1); w=(m+mp)>W*0.004
            if w.sum()>W*H*0.01: s=np.linalg.norm(F-prev,axis=-1)[w].sum()/(m+mp)[w].sum()
        R.append(c+[m.mean()*K,s]); prev=F
    return np.array(R),cut,fps,n
if __name__=='__main__':
    A=[x for x in sys.argv[1:] if not x.startswith('--')]; f=A[0]; a=float(A[1]) if len(A)>1 else 0; b=float(A[2]) if len(A)>2 else None; R,cut,fps,n=run(f,a,b); e=[-1]+cut+[n-1]
    print(f'{"shot":>5} {"from":>6} {"sec":>5} {"energy":>7} {"uneven":>7} {"cam v":>6} {"cam jit":>7}  worst pictures (time: unevenness)')
    for k in range(len(e)-1):
        r=R[e[k]+1:e[k+1]]
        if len(r)<4: continue
        cv=np.hypot(r[:,0],r[:,1]); cj=np.abs(np.diff(r[:,:2],n=2,axis=0)).sum(1); s=r[:,5]; o=np.argsort(-np.nan_to_num(s))[:3]; w=np.nan_to_num(r[:,4])
        print(f'{k+1:>5} {a+(e[k]+1)/fps:>6.2f} {len(r)/fps:>5.2f} {np.nanmean(r[:,4]):>7.3f} {np.nansum(s*w)/max(1e-6,np.nansum(w[~np.isnan(s)])):>7.3f} {np.nanmedian(cv):>6.3f} {np.nanmedian(cj)/max(np.nanmean(cv),0.02):>7.3f}  '+' '.join(f'{a+(e[k]+1+j)/fps:.2f}:{s[j]:.2f}' for j in o))
