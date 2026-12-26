# Shared DSP helpers for the offline synth.
import numpy as np, ctypes, os
from scipy.signal import butter, sosfilt, lfilter, resample_poly, fftconvolve
SR=44100; TAU=2*np.pi; HERE=os.path.dirname(os.path.abspath(__file__))
_c=ctypes.CDLL(HERE+'/dsp.so'); D=ctypes.c_double; I=ctypes.c_int
def P(a): return a.ctypes.data_as(ctypes.POINTER(D))
rng=np.random.default_rng(666)
def A(x): return np.ascontiguousarray(x,dtype=np.float64)
def svf(x,fc,q=.7,mode='lp',g=0.,sr=SR):
    x=A(x); fc=A(np.broadcast_to(fc,x.shape)); y=np.empty_like(x)
    _c.svf(I(len(x)),D(sr),P(x),P(fc),D(q),I({'lp':0,'bp':1,'hp':2,'pk':3}[mode]),D(g),P(y)); return y
def svf2(s,*a,**k): return np.stack([svf(s[0],*a,**k),svf(s[1],*a,**k)])
def limiter(s,thr,look=.0022,rel=.06):
    L,R=A(s[0].copy()),A(s[1].copy()); _c.limiter(I(len(L)),P(L),P(R),D(thr),I(int(look*SR)),D(1-np.exp(-1/(rel*SR)))); return np.stack([L,R])
def supersaw(freq,amp,nv=9,det=.012,width=.9,mix=.75,sr=SR):
    freq=A(freq); amp=A(np.broadcast_to(amp,freq.shape)); n=len(freq); L=np.zeros(n);R=np.zeros(n)
    u=np.linspace(-1,1,nv) if nv>1 else np.zeros(1)
    ratio=A(2**(np.sign(u)*np.abs(u)**1.25*det*12/12)); gain=A(np.where(np.abs(u)<1e-6,1.,mix)); gain/=np.sqrt((gain**2).sum())
    pan=A(width*u*np.where(np.arange(nv)%2,1,-1)); ph=A(rng.random(nv))
    _c.supersaw(I(n),D(sr),P(freq),P(amp),I(nv),P(ratio),P(gain),P(pan),P(ph),P(L),P(R)); return np.stack([L,R])
def hp(x,f,o=2,sr=SR): return sosfilt(butter(o,f,'hp',fs=sr,output='sos'),x)
def lp(x,f,o=2,sr=SR): return sosfilt(butter(o,f,'lp',fs=sr,output='sos'),x)
def bp(x,a,b,o=2,sr=SR): return sosfilt(butter(o,[a,b],'bp',fs=sr,output='sos'),x)
def _bq(x,b,a): return lfilter(b/a[0],a/a[0],x)
def peak(x,f,db,q=1.,sr=SR):
    a=10**(db/40);w=TAU*f/sr;al=np.sin(w)/(2*q);c=np.cos(w)
    return _bq(x,np.array([1+al*a,-2*c,1-al*a]),np.array([1+al/a,-2*c,1-al/a]))
def shelf(x,f,db,hi=True,sr=SR):
    a=10**(db/40);w=TAU*f/sr;c=np.cos(w);al=np.sin(w)/2*np.sqrt(2);s=2*np.sqrt(a)*al;k=1 if hi else -1
    b=np.array([a*((a+1)+k*(a-1)*c+s),-2*k*a*((a-1)+k*(a+1)*c),a*((a+1)+k*(a-1)*c-s)])
    d=np.array([(a+1)-k*(a-1)*c+s,2*k*((a-1)-k*(a+1)*c),(a+1)-k*(a-1)*c-s]); return _bq(x,b,d)
def allpass(x,f,q=.7,sr=SR):
    w=TAU*f/sr;al=np.sin(w)/(2*q);c=np.cos(w); return _bq(x,np.array([1-al,-2*c,1+al]),np.array([1+al,-2*c,1-al]))
def os_dist(x,drive,k=4,bias=0.,hard=False):   # oversampled waveshaper
    y=resample_poly(x,k,1,axis=-1)*drive+bias
    y=np.clip(y,-1,1)*1.5-.5*np.clip(y,-1,1)**3 if hard else np.tanh(y)
    return resample_poly(y,1,k,axis=-1)-(0 if not bias else np.tanh(bias))
def noise(n): return rng.standard_normal(n)
def tt(sec): return np.arange(int(sec*SR))/SR
def midi(m): return 440*2**((np.asarray(m,float)-69)/12)
def make_ir(sec,predelay,lo,hi,damp,seed,early=True):   # stereo decaying noise with faster HF decay
    r=np.random.default_rng(seed); t=tt(sec*1.25); out=[]
    for ch in range(2):
        n=r.standard_normal(len(t)); y=np.zeros(len(t)); edges=[lo,400,1000,2200,4500,hi]
        for i in range(5):
            if edges[i+1]<=edges[i]: continue
            y+=bp(n,edges[i],min(edges[i+1],20000),1)*np.exp(-6.9*t/(sec*damp**i))
        y*=1-np.exp(-t/.012)
        if early:
            for k in range(9): y[int((.004+.075*r.random()**1.3)*SR)]+=r.choice([-1,1])*2.2*(1-k/12)
        out.append(np.concatenate([np.zeros(int(predelay*SR)),y]))
    ir=np.stack(out); return ir/np.sqrt((ir**2).sum(1).mean())
def verb(s,ir): return np.stack([fftconvolve(s[c],ir[c])[:s.shape[1]] for c in (0,1)])
def pan(x,p): return np.stack([x*np.cos((p+1)*np.pi/4),x*np.sin((p+1)*np.pi/4)])*1.41421
def fades(x,a=.001,b=.004):
    na,nb=max(1,int(a*SR)),max(1,int(b*SR)); x=x.copy(); x[...,:na]*=np.linspace(0,1,na); x[...,-nb:]*=np.linspace(1,0,nb); return x
