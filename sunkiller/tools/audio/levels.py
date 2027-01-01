# levels.py [names…] : how loud every effect really is to an ear (K-weighted, the loudest 0.4 s, and the loudest 50 ms), so that a mix can be set
# by what is heard and not by guessing. Prints them loudest first.
import json,os,subprocess,sys,numpy as np
from concurrent.futures import ThreadPoolExecutor
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/audio/'); J=json.load(open(R+'sfx.json')); B=open(R+'sfx.bin','rb').read(); SR=48000
from scipy.signal import lfilter
b1,a1=[1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,0.73248077421585]; b2,a2=[1,-2,1],[1,-1.99004745483398,0.99007225036621]
def one(n):
    out=[]
    for o,l in J[n]['t']:
        p=subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-f','f32le','-ac','2','-ar',str(SR),'pipe:1'],input=B[o:o+l],capture_output=True).stdout; x=np.frombuffer(p,np.float32).reshape(-1,2)
        if not len(x): continue
        k=lfilter(b2,a2,lfilter(b1,a1,x,axis=0),axis=0); e=(k**2).sum(1); c=np.concatenate([[0],np.cumsum(e)])
        def top(w): w=int(w*SR); return (c[w:]-c[:-w]).max()/w if len(c)>w else c[-1]/w
        f=lambda v:-0.691+10*np.log10(max(v,1e-9)); w=int(.4*SR); lvl=e.copy(); m=top(.4); q=int(.05*SR); r=np.add.reduceat(e,np.arange(0,len(e),q))/q; loud=(r>m/10).sum()*.05
        out.append((f(m),f(top(.05)),20*np.log10(max(1e-5,abs(x).max())),len(x)/SR,loud))
    return n,np.mean(out,0) if out else None
names=sys.argv[1:] or list(J)
with ThreadPoolExecutor(4) as P: T=[r for r in P.map(one,names) if r[1] is not None]
T.sort(key=lambda r:-r[1][0]); print('sound            loudest 0.4 s  50 ms   peak   length  loud for')
for n,(m,s,p,d,l) in T: print(f'{n:18s}{m:7.1f}{s:11.1f}{p:8.1f}{d:8.2f}{l:8.2f}')
