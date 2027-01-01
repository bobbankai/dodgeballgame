# hear.py <x.wav> <log.json> : what a film sounds like, in numbers: level by half second, how far the voice stands above the rest, and when each sound falls
import sys,json,wave,numpy as np
w=wave.open(sys.argv[1]); sr=w.getframerate(); a=np.frombuffer(w.readframes(w.getnframes()),np.int16).reshape(-1,2)/32768.; L=json.load(open(sys.argv[2])); m=a.mean(1); T=len(m)/sr
def db(x): return 20*np.log10(max(1e-5,np.sqrt((x**2).mean())))
h=int(sr*.5); print('level each half second (dB):'); print(' '.join(f'{db(m[i:i+h]):.0f}' for i in range(0,len(m)-h,h)))
F=np.fft.rfftfreq(4096,1/sr); 
def bands(x):
    n=len(x)//4096; 
    if n<1: return [0]*4
    P=(np.abs(np.fft.rfft(x[:n*4096].reshape(n,4096)*np.hanning(4096),axis=1))**2).mean(0); return [10*np.log10(P[(F>=lo)&(F<hi)].sum()+1e-9) for lo,hi in ((30,150),(150,600),(600,3000),(3000,12000))]
import os
bed=None; bp=sys.argv[1].replace('_snd.wav','_bed.wav')
if os.path.exists(bp): x=wave.open(bp); bed=(np.frombuffer(x.readframes(x.getnframes()),np.int16).reshape(-1,2)/32768.).mean(1)
def mid(x):  # level where speech lives, 300-4000 Hz
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/sr); X[(f<300)|(f>4000)]=0; return db(np.fft.irfft(X,len(x)))
for e in L:
    if e[1]=='say' and e[0]+e[3]<=.3: continue  # spoken before this film begins
    if e[1]=='say' and bed is not None:
        i0,i1=max(0,int(e[0]*sr)),int((e[0]+e[3])*sr); i1=min(i1,len(bed),len(m)); vo=m[i0:i1]-bed[i0:i1]; print(f'line {e[2]} at {e[0]:.2f}s: voice {mid(vo):.1f} dB, everything else {mid(bed[i0:i1]):.1f} dB, clear by {mid(vo)-mid(bed[i0:i1]):+.1f} dB (6 or more is good)')
    elif e[1]=='say':
        t0,d=e[0],e[3]; v=m[int(t0*sr):int((t0+d)*sr)]; b0=m[max(0,int((t0-1.2)*sr)):max(1,int((t0-.1)*sr))]; print(f'line {e[2]} at {t0:.2f}s for {d:.1f}s: {db(v):.1f} dB, just before {db(b0):.1f} dB, voice stands {db(v)-db(b0):+.1f} dB out')
clip=(np.abs(a)>.995).sum(); print('samples at the ceiling:',int(clip),' loudest',f'{np.abs(a).max():.2f}',' left-right balance',f'{db(a[:,0])-db(a[:,1]):+.1f} dB'); print('low / low-mid / mid / high (dB):',' '.join(f'{x:.0f}' for x in bands(m)))
print('sounds:',' '.join(f'{e[0]:.2f}:{e[2]}' for e in L if e[1] in('sfx','music'))[:1800])
