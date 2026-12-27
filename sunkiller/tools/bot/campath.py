"""campath.py <path.json> [more.json ...]: the road a scene's camera takes, without drawing a single picture (made by campath.sh). For every shot: how fast the picture goes by, how rough that is, and from what.
 rough = how much the speed changes from picture to picture, against the speed itself. Shots in professional films: 0.1 - 0.7 while something is followed, up to 2.5 for an impact."""
import json, sys, numpy as np
def rot(q,v):
    x,y,z,w=q; u=np.array([x,y,z]); return v+2*np.cross(u,np.cross(u,v)+w*v)
def path(D,fps):
    n=len(D); V=np.full((n,3),np.nan)
    for i in range(1,n):
        a,b=D[i-1],D[i]
        if a[9]!=b[9]: continue
        d=max(2.0,a[8]*1.6); X=np.array(a[1:4])+rot(a[4:8],np.array([0,0,-d])); q=np.array(b[4:8])*[-1,-1,-1,1]; p=rot(q,X-np.array(b[1:4])); w=2*np.tan(np.radians(b[10])/2)*b[11]; U=np.array(a[1:4])+rot(a[4:8],np.array([0,1,-d])); r=rot(q,U-np.array(b[1:4]))-p
        V[i]=[p[0]/max(-p[2],.1)/w*fps,p[1]/max(-p[2],.1)/w*fps,np.degrees(np.arctan2(r[0],r[1]))*fps]
    return V
def table(f):
    J=json.load(open(f)); J=json.loads(J) if isinstance(J,str) else J; D=J['d']; fps=J['fps']; V=path(D,fps); S=[x[9] for x in D]; out={}
    for s in sorted(set(S)):
        I=[i for i in range(len(D)) if S[i]==s]; v=V[I][1:]
        if len(v)<4: continue
        sp=np.hypot(v[:,0],v[:,1]); j=np.abs(np.diff(v[:,:2],n=2,axis=0)).sum(1); out[s]=(D[I[0]][0],len(I)/fps,float(np.median(sp)),float(np.median(j)/max(sp.mean(),0.02)),float(np.abs(np.diff(v[:,2],n=2)).mean()))
    return out
if __name__=='__main__':
    T=[table(f) for f in sys.argv[1:]]; print(f"{'shot':>4} {'at':>6} {'sec':>5} "+' '.join(f'{"speed":>6}{"rough":>7}{"roll":>6} |' for _ in T))
    for s in T[0]: print(f'{s+1:>4} {T[0][s][0]:>6.2f} {T[0][s][1]:>5.2f} '+' '.join(f'{t[s][2]:>6.2f}{t[s][3]:>7.2f}{t[s][4]:>6.0f} |' if s in t else ' '*21 for t in T))
