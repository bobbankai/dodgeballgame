"""gauge.py: measures a finished film the way a viewer would feel it.  measure(file, a, b) -> dict.   python gauge.py jobs.json out.json   jobs: [[file, from, to, name, spoil?], ...]
 smooth   how evenly things travel from picture to picture (0 = perfectly even, higher = stuttering)      dup      share of pictures that are copies of the one before
 blur     how much fast things are smeared along their path (1 = crisp stills, below 1 = real shutter)    energy   how much of the picture moves, screen widths a second
 camv     camera speed      camj  camera roughness      shot  length of the shots      accent  how strongly the loud moments stand out      dark, light, contrast, colour: the picture itself"""
import sys, json, subprocess, numpy as np, cv2
cv2.setNumThreads(1); VER='4'
def read(f,a,b,W=480):
    j=json.loads(subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,avg_frame_rate:format=duration','-of','json',f],capture_output=True,text=True).stdout); s=j['streams'][0]; n,d=s['avg_frame_rate'].split('/'); fps=float(n)/float(d); H=int(round(W*s['height']/s['width']/2)*2)
    raw=subprocess.run(['ffmpeg','-v','error','-threads','2','-ss',str(a)]+['-i',f]+(['-t',str(b-a)] if b else [])+['-vf',f'scale={W}:{H}:flags=area','-f','rawvideo','-pix_fmt','bgr24','-'],capture_output=True).stdout; return np.frombuffer(raw,np.uint8).reshape(-1,H,W,3),fps
def cuts(G,hd,d):
    """Where one picture does not continue the one before: a cut, a flash, an impact frame. The road from picture to picture is followed there and back again; where it does not lead home there is no road.
    (Tried on a film of our own with 17 known cuts: 16 found, and every other place it names is an impact frame.)"""
    n=len(G); k=240/G[0].shape[1]; g=[cv2.GaussianBlur(cv2.resize(x,None,fx=k,fy=k,interpolation=cv2.INTER_AREA),(5,5),0) for x in G]; D=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST); H,W=g[0].shape; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); m=np.zeros(n-1)
    for i in range(n-1):
        if d[i]<0.3: continue
        F=D.calc(g[i],g[i+1],None); B=D.calc(g[i+1],g[i],None); m[i]=np.median(np.linalg.norm(cv2.remap(B,xx+F[...,0],yy+F[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)+F,axis=-1))
    near=lambda x,i,k: np.median(np.r_[x[max(0,i-k):i],x[i+1:i+k+1]]); return [i for i in range(n-1) if (m[i]>2.4 and m[i]>2.5*(near(m,i,4)+0.25)) or (hd[i]>0.45 and d[i]>3.0*near(d,i,5)+3)]
def spoil(X,kind):
    """what bad work does to a film, done to a good one on purpose: a judge that does not notice is no judge"""
    n,H,W=X.shape[:3]; r=np.random.default_rng(5)
    if kind=='held': return X[(np.arange(n)//2)*2]                                             # every picture shown twice: half the pictures
    if kind=='uneven': return X[np.clip(np.arange(n)+r.integers(-1,2,n),0,n-1)]                # the right pictures at the wrong moments
    if kind=='dropped': return X[[i for i in range(n) if i%7!=3]]                              # one in seven missing
    if kind=='shiver': return np.stack([cv2.warpAffine(x,np.float32([[1,0,r.normal(0,W*.0035)],[0,1,r.normal(0,W*.0035)]]),(W,H),borderMode=cv2.BORDER_REPLICATE) for x in X])   # a camera that trembles
    if kind=='frozen': return X[np.minimum(np.arange(n),(np.arange(n)//24)*24+11)]             # stops dead for half of every second
    raise ValueError(kind)
def measure(f,a=0,b=None,_=None,bad=None):
    X,fps=read(f,a,b); X=spoil(X,bad) if bad else X; n,H,W=X.shape[:3]; G=[cv2.cvtColor(x,cv2.COLOR_BGR2GRAY) for x in X]; hs=[cv2.calcHist([cv2.resize(x,(120,68))],[0,1,2],None,[6,6,6],[0,256]*3).ravel()/8160 for x in X]
    d=np.array([np.abs(G[i+1].astype(np.int16)-G[i]).mean() for i in range(n-1)]); hd=np.array([np.abs(hs[i+1]-hs[i]).sum() for i in range(n-1)]); cut=cuts(G,hd,d); cs=set(cut); cut=[c for k,c in enumerate(cut) if k==0 or c-cut[k-1]>3]; D=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST); prev=None; A=[]; E=[]; S=[]; Bf=[]; Bs=[]; dup=0; cam=[]; K=fps/W; yy,xx=np.mgrid[0:H:8,0:W:8]; pts=np.stack([xx,yy],-1).reshape(-1,2).astype(np.float32)
    for i in range(n-1):
        if d[i]<0.02: dup+=1
        if i in cs: prev=None; E.append(np.nan); cam.append([np.nan]*4); continue
        F=D.calc(G[i],G[i+1],None); m=np.linalg.norm(F,axis=-1); E.append(m.mean()*K); q=F[::8,::8].reshape(-1,2); M,_=cv2.estimateAffinePartial2D(pts,pts+q,ransacReprojThreshold=0.6,maxIters=300)
        if M is None: cam.append([np.nan]*4)
        else: c=M@np.array([W/2,H/2,1])-[W/2,H/2]; cam.append([c[0]*K,c[1]*K,np.degrees(np.arctan2(M[1,0],M[0,0]))*fps,(np.hypot(M[0,0],M[1,0])-1)*fps])
        gx=cv2.Sobel(G[i],cv2.CV_32F,1,0,ksize=3); gy=cv2.Sobel(G[i],cv2.CV_32F,0,1,ksize=3); u=F/np.maximum(m,1e-3)[...,None]; al=(gx*u[...,0]+gy*u[...,1])**2; ac=(-gx*u[...,1]+gy*u[...,0])**2
        for lo,hi,L in ((W*0.012,W*0.12,Bf),(0.25,W*0.003,Bs)):
            k=(m>lo)&(m<hi)&(al+ac>1500)
            if k.sum()>150: L.append((al[k].sum(),ac[k].sum(),k.sum()))
        if prev is not None:
            mp=np.linalg.norm(prev,axis=-1); w=(m+mp)>W*0.004
            if w.sum()>W*H*0.01: S.append((np.linalg.norm(F-prev,axis=-1)[w].sum(),(m+mp)[w].sum()))
        prev=F
    E=np.array(E); cam=np.array(cam); S=np.array(S) if S else np.zeros((0,2)); r=lambda L: (sum(x[0] for x in L)/max(1e-6,sum(x[1] for x in L))) if L else np.nan
    e=E[~np.isnan(E)]; k=max(1,int(round(fps*0.12))); es=np.convolve(e,np.ones(k)/k,'same') if len(e)>k else e; cj=np.abs(np.diff(cam[:,:2],n=2,axis=0)).sum(1); cv=np.hypot(cam[:,0],cam[:,1]); hsv=np.array([cv2.cvtColor(x[::4,::4],cv2.COLOR_BGR2HSV) for x in X[::6]]); L=np.array([g[::4,::4] for g in G[::6]]).astype(float)/255
    b=[-1]+cut+[n-1]; sh=np.diff(b)/fps; x=X[::6,::4,::4].astype(float); rg=x[...,2]-x[...,1]; yb=0.5*(x[...,2]+x[...,1])-x[...,0]
    return dict(fps=round(fps,2),sec=round(n/fps,2),cuts=len(cut),shot=round(float(np.mean(sh)),2),smooth=round(float(S[:,0].sum()/max(S[:,1].sum(),1e-6)),3) if len(S) else None,rough=round(float(np.percentile(S[:,0]/S[:,1],95)),3) if len(S) else None,dup=round(dup/max(1,n-1),3),blur=round(r(Bf)/max(r(Bs),1e-6),3) if Bf and Bs else None,fast=len(Bf),
        energy=round(float(np.nanmean(E)),3),accent=round(float(np.percentile(es,95)/max(np.median(es),1e-4)),2),camv=round(float(np.nanmedian(cv)),3),camj=round(float(np.nanmedian(cj)/max(np.nanmean(cv),0.02)),3),dark=round(float((L<0.04).mean()),3),light=round(float((L>0.96).mean()),3),mean=round(float(L.mean()),3),contrast=round(float(np.percentile(L,95)-np.percentile(L,5)),3),colour=round(float(np.hypot(rg.std(),yb.std())+0.3*np.hypot(rg.mean(),yb.mean())),1),sat=round(float(hsv[...,1].mean()/255),3))
def job(j):
    import os, hashlib; k=hashlib.sha1((j[0]+str(j[1:3])+str(j[4:])+str(os.path.getmtime(j[0]))+VER).encode()).hexdigest()[:16]; c=os.environ.get('GAUGE_CACHE','/tmp/gauge')+'/g_'+k+'.json'
    if os.path.exists(c): r=json.load(open(c)); r['name']=j[3] if len(j)>3 else j[0].split('/')[-1]; return r
    try: r={k:(v if v is None or isinstance(v,(int,str)) else float(v)) for k,v in measure(*j).items()}; os.makedirs(os.path.dirname(c),exist_ok=True); json.dump(r,open(c,'w'))
    except Exception as e: r={'error':repr(e)}
    r['name']=j[3] if len(j)>3 else j[0].split('/')[-1]; return r
if __name__=='__main__':
    from multiprocessing import Pool; import os
    J=json.load(open(sys.argv[1]))
    with Pool(int(os.environ.get('PAR','3'))) as p: R=p.map(job,J,chunksize=1)
    json.dump(R,open(sys.argv[2],'w')); K=['name','sec','cuts','shot','smooth','rough','dup','blur','fast','energy','accent','camv','camj','dark','light','mean','contrast','colour','sat']; print(' '.join(f'{k[:8]:>8}' if k!='name' else f'{k:<22}' for k in K))
    for r in R: print(' '.join(f"{str(r.get(k,'-')):>8}" if k!='name' else f"{r[k][:22]:<22}" for k in K) if 'error' not in r else f"{r['name']} {r['error']}")
