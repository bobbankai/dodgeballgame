"""gate.py fight|quiet <clip.mp4> [from] [to] [--cam path.json@seconds into the scene where the film begins]: does this scene go into the game?
 Everything is measured on the finished film the way it is measured on professional ones, and has to fall where theirs fall. The limits below are not taste: they are what 13 fights and 7 quiet scenes from five
 professional animated films measure (Sintel, Tears of Steel, Agent 327, Charge, Spring), and the same films spoiled on purpose (every second picture held, pictures at the wrong moment, a trembling camera,
 movement that stops dead) fall outside. What it cannot see - whether a pose is strong, a face believable, a story told - somebody has to look at."""
import sys, os, json, subprocess
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import gauge, moments
#          name                              what it says                                   fight            quiet          professionals (lowest - middle - highest)
LIMITS=[('smooth','movement carries on from picture to picture',          (None,0.40),    (None,0.40),    '0.12 - 0.25 - 0.38'),
        ('rough', 'its worst moments',                                     (None,0.80),    (None,0.99),    '0.34 - 0.61 - 0.78'),
        ('camj',  'the camera moves like something with weight',           (None,0.36),    (None,0.46),    '0.05 - 0.15 - 0.30'),
        ('dup',   'no picture is shown twice',                             (None,0.01),    (None,0.08),    '0'),
        ('energy','how much of the picture is alive',                      (0.11,0.75),    (0.02,None),    '0.07 - 0.30 - 0.46'),
        ('camv',  'the camera takes part',                                 (0.02,None),    (0.002,None),   '0.01 - 0.09 - 0.27'),
        ('accent','loud moments stand out from the rest',                  (2.2,None),     (None,None),    '2.3 - 4.6 - 9.0'),
        ('shot',  'length of a shot, s',                                   (0.6,5.5),      (1.5,9.0),      '1.0 - 1.7 - 5.2'),
        ('contrast','from the darkest to the brightest part',              (0.28,None),    (0.28,None),    '0.29 - 0.57 - 0.90')]
def main():
    A=[x for x in sys.argv[1:]]; cam=None
    if '--cam' in A: i=A.index('--cam'); cam=A[i+1]; del A[i:i+2]
    kind,f=A[0],A[1]; a=float(A[2]) if len(A)>2 else 0; b=float(A[3]) if len(A)>3 else None; k=2 if kind=='fight' else 3; r=gauge.job([f,a,b,os.path.basename(f)])
    if 'error' in r: print(r['error']); return 2
    if cam: # the real camera, frame by frame, in place of what can be guessed from the pictures (dust, flashes and fog that fill the frame fool the guess)
        import campath, numpy as np
        p,_,t0=cam.partition('@'); J=json.load(open(p)); J=json.loads(J) if isinstance(J,str) else J; fps=J['fps']; i0=round((float(t0 or 0)+a)*fps); V=campath.path(J['d'][i0:i0+round(r['sec']*fps)],fps); cv=np.hypot(V[:,0],V[:,1]); cj=np.abs(np.diff(V[:,:2],n=2,axis=0)).sum(1)
        r['camv']=float(np.nanmedian(cv)); r['camj']=float(np.nanmedian(cj)/max(np.nanmean(cv),0.02))
    bad=[]; print(f"{r['name']}  {r['sec']} s, {r['cuts']} cuts, judged as a {kind} scene")
    for row in LIMITS:
        v=r.get(row[0]); lo,hi=row[k]
        if v is None or (lo is None and hi is None): continue
        ok=(lo is None or v>=lo) and (hi is None or v<=hi); bad+=[] if ok else [row[0]]; print(f"  {'pass' if ok else 'FAIL'}  {row[0]:<9}{v:>7.3f}   {('' if lo is None else f'at least {lo}'):<14}{('' if hi is None else f'at most {hi}'):<14} professionals {row[4]:<20} {row[1]}")
    print('PASSED' if not bad else 'NOT GOOD ENOUGH YET: '+', '.join(bad))
    if bad or '-v' in A: subprocess.run([sys.executable,os.path.join(os.path.dirname(os.path.abspath(__file__)),'moments.py'),f,str(a)]+([str(b)] if b else []))
    return 1 if bad else 0
if __name__=='__main__': sys.exit(main())
