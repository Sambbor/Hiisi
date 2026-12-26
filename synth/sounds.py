# HIISI sound design: kicks, bass, drums, fx one-shots.
from lib import *
from functools import lru_cache
K=4; KS=SR*K
@lru_cache(None)
def kick(f0,dur=.375,style='euph',seed=1):
    """Hardstyle kick: pitch-swept punch -> gap -> multi-stage distorted tail tuned to f0. Rendered 4x oversampled."""
    r=np.random.default_rng(seed); n=int(dur*KS); t=np.arange(n)/KS; raw=style=='raw'; intro=style=='intro'
    f=f0+(2900 if raw else 2500)*np.exp(-t/.0032)+(430 if raw else 360)*np.exp(-t/.0135)+(80 if raw else 60)*np.exp(-t/.024)
    ph=TAU*np.cumsum(f)/KS; x=np.sin(ph)+np.where(t<.07,0,.42)*np.sin(2*ph+.9)
    # punch / gap / tail level before distortion
    g0,g1=(.056,.082); gap=1-(.86 if not raw else .93)*np.exp(-((t-.066)/.0125)**2)
    tail=np.where(t<g0,0,np.clip((t-g0)/(g1-g0+.03),0,1))
    pre=(1-tail)*np.exp(-t/.075)+tail
    hiss=lp(hp(r.standard_normal(n),900,2,KS),5200,2,KS)
    x=x*pre+hiss*(.05*tail+.25*np.exp(-t/.004))*(1.5 if raw else 1)
    # stage 1: warm asymmetrical saturation
    y=np.tanh((7 if raw else 4.6)*x+.35)-np.tanh(.35)
    y=hp(y,28,2,KS); y=allpass(y,170,.6,KS); y=allpass(y,620,.8,KS)
    y=peak(y,330,-4,.9,KS); y=peak(y,1500,14 if raw else 12,.6,KS); y=lp(y,9000,2,KS)
    # stage 2: crunch with a moving formant (the "yaah" of the tail)
    fc=(620+2300*np.exp(-np.maximum(t-.07,0)/.085)) if not raw else (480+3000*np.exp(-np.maximum(t-.07,0)/.06)+500*np.sin(np.pi*np.clip((t-.2)/.18,0,1))**2)
    y=svf(y,fc,2.2 if not raw else 3.4,'pk',1.5 if not raw else 2.8,KS)
    y=np.tanh((3.2 if raw else 2.3)*y-.12)
    y=peak(y,260,-2.5,1.,KS); y=allpass(y,1100,.7,KS); y=peak(y,2300,8 if raw else 7,.6,KS); y=shelf(y,5200,-2,True,KS)
    # stage 3: hard clip
    y=np.clip((2.4 if raw else 1.75)*y,-1,1); y=lp(y,11500,3,KS)
    y=peak(y,2*f0,2.5,1.4,KS)
    top=hp(y,max(82,f0*1.6),2,KS)
    # clean sub keeps weight and tuning solid
    sub=np.tanh(1.5*np.sin(ph))*(np.exp(-t/.09)*(1-tail)+tail*(.98 if not raw else .9)); sub=lp(sub,120,2,KS)
    tl=1. if not intro else np.exp(-np.maximum(t-.09,0)/.06)
    top=shelf(top,700,3.5,True,KS)
    pm=np.where(t<.06,1,0)*np.exp(-t/.05); top=top+pm*bp(top,220,1600,1,KS)*1.1
    out=(top*(.82 if not raw else .9)+sub*(.55 if not raw else .62))*gap*tl
    # click
    c=np.exp(-t/.0011)*np.sin(TAU*4200*t)*.35+np.exp(-t/.0022)*lp(hiss,9000,1,KS)*.22; out=out+c
    out=np.tanh(out*1.35)/np.tanh(1.35)
    y=resample_poly(out,1,K); y=hp(y,24,2)
    y=fades(y,.0002,.014 if dur>.2 else .008); return y/np.abs(y).max()
@lru_cache(None)
def revbass(f0,dur=.30,seed=3):
    """Offbeat reverse bass: swelling distorted saw/square, filter opens towards the next kick."""
    n=int(dur*KS); t=np.arange(n)/KS; u=t/dur
    x=np.sin(TAU*f0*t)+.6*(2*((f0*t)%1)-1)+.4*np.sign(np.sin(TAU*2*f0*1.003*t))
    env=np.minimum(1,.12+u**1.3*1.05)
    y=np.tanh(3.5*x*env); y=svf(y,260+1900*u**2,1.6,'lp',0,KS); y=peak(y,900,7,.8,KS); y=np.tanh(2.4*y)
    y=peak(y,320,-5,1,KS); y=lp(y,7500,2,KS); s=lp(np.sin(TAU*f0*t),130,2,KS)
    y=(hp(y,80,2,KS)*.62+s*.8)*env; y=resample_poly(np.tanh(1.2*y),1,K); y=fades(hp(y,26),.006,.012); return y/np.abs(y).max()
def metal(t,base,seed=0):
    r=np.random.default_rng(seed); f=base*np.array([1,1.342,1.483,1.798,2.216,2.53,3.13]); return sum(np.sign(np.sin(TAU*q*t+r.random()*6)) for q in f)/7
@lru_cache(None)
def hat(dec=.09,seed=5):
    t=tt(dec*4.5); r=np.random.default_rng(seed); ch=[]
    for c in range(2): x=.55*r.standard_normal(len(t))+1.1*metal(t,2310+40*c,seed); ch.append(peak(hp(x,7200,4),10500,3,1)*(np.exp(-t/dec)))
    y=fades(np.stack(ch),.0006,.02); return np.tanh(y*1.6)/1.2
@lru_cache(None)
def ride(seed=8):
    t=tt(.55); ch=[]; r=np.random.default_rng(seed)
    for c in range(2): x=metal(t,1740+25*c,seed)*1.2+.2*r.standard_normal(len(t)); ch.append(bp(x,4800,14000,2)*(.6*np.exp(-t/.05)+.4*np.exp(-t/.22)))
    return fades(np.stack(ch),.0005,.03)*1.5
@lru_cache(None)
def crash(seed=11,dec=1.1):
    t=tt(dec*3.4); r=np.random.default_rng(seed); ch=[]
    for c in range(2): x=r.standard_normal(len(t))+1.0*metal(t,2670+60*c,seed); ch.append(hp(x,2600,2)*(np.exp(-t/dec)*.6+.5*np.exp(-t/.13)))
    y=np.stack(ch); return fades(lp(y,15500,2),.001,.1)*.55
@lru_cache(None)
def clap(seed=21):
    t=tt(.34); r=np.random.default_rng(seed); ch=[]
    env=sum(np.where(t>=d,np.exp(-np.maximum(t-d,0)/.0045),0) for d in (0,.0095,.019))*.8+np.where(t>=.028,np.exp(-np.maximum(t-.028,0)/.062),0)
    for c in range(2): x=r.standard_normal(len(t)); ch.append((bp(x,850,3600,2)*1.6+hp(x,5000)*.35)*env)
    return fades(np.tanh(np.stack(ch)*1.5),.0003,.03)
@lru_cache(None)
def snare(seed=31,p=1.):
    t=tt(.24); r=np.random.default_rng(seed); b=np.sin(TAU*np.cumsum(195*p+160*np.exp(-t/.011))/SR)*np.exp(-t/.055)
    ch=[np.tanh(1.8*(b*.9+hp(r.standard_normal(len(t)),1500)*np.exp(-t/.065)*.65)) for c in range(2)]; return fades(np.stack(ch),.0003,.03)
@lru_cache(None)
def impact(seed=41):
    t=tt(3.2); r=np.random.default_rng(seed); s=np.sin(TAU*np.cumsum(34+75*np.exp(-t/.12))/SR)*np.exp(-t/.75)
    n=np.stack([svf(r.standard_normal(len(t)),200+7000*np.exp(-t/.22),.7,'lp')*np.exp(-t/.5) for c in (0,1)])
    return fades(np.tanh(1.7*(np.stack([s,s])*.9+hp(n,120)*.5)),.0005,.2)
@lru_cache(None)
def subboom(f=49.):
    t=tt(2.6); s=np.sin(TAU*np.cumsum(f*(1+.8*np.exp(-t/.05)))/SR)*np.exp(-t/.7); return fades(np.tanh(1.6*s),.004,.2)
def sweep(sec,up=True,seed=51,f0=300,f1=11000,q=1.1):
    """white-noise riser / downlifter, widening"""
    t=tt(sec); u=t/sec if up else 1-t/sec; r=np.random.default_rng(seed); fc=f0*(f1/f0)**(u**1.1)
    e=u**1.9 if up else (u**2.2)
    a=np.stack([svf(r.standard_normal(len(t)),fc,q,'bp') for c in (0,1)]); m=a.mean(0); w=.25+.75*u
    return fades((m+(a-m)*w)*e*1.6,.004,.01)
def tonerise(sec,f0,octs=2,trem=True,seed=3):
    t=tt(sec); u=t/sec; s=supersaw(f0*2**(octs*u**1.6),u**1.4,7,.02,1.); s=svf2(s,400+9000*u**2,.9,'lp')
    if trem: rate=np.cumsum(5+10*u**2)*TAU/SR; s=s*(.62+.38*np.sin(rate))
    return fades(s,.01,.008)
def screech(notes,dur,seed=0,vowel=(1,0),drive=5.,glide=.05,vib=0.):
    """Raw screech: FM saw, gliding pitch, two resonant formants moving, heavy distortion. notes=[(u,midi),...] breakpoints 0..1"""
    n=int(dur*SR); t=np.arange(n)/SR; u=t/dur
    m=np.interp(u,[a for a,_ in notes],[b for _,b in notes]); k=max(2,int(glide*SR)); m=np.convolve(np.pad(m,(k,0),'edge'),np.hanning(k)/np.hanning(k).sum(),'valid')[:n]
    f=midi(m+vib*np.sin(TAU*6.5*t)); ph=TAU*np.cumsum(f)/SR; idx=2.6-1.4*u
    x=np.sin(ph+idx*np.sin(ph*2.0)+.8*np.sin(ph*.5)); s=supersaw(f*1.0,1.,3,.006,0)[0]; x=.7*x+.8*s
    a=1-vowel[0]*(1-u)-vowel[1]*u   # 0 = 'ii' bright, 1 = 'oo' dark
    F1=820-420*a+250*np.sin(np.pi*u); F2=2900-1700*a+350*np.sin(np.pi*u)
    y=svf(x,F1,4,'bp')*1.0+svf(x,F2,6,'bp')*1.35+x*.12
    y=os_dist(y,drive,4,.15); y=peak(y,2500,-3.5,1.2); y=svf(y,F2*1.05,2.5,'pk',1.2); y=os_dist(hp(y,320),1.7,4)
    y=lp(hp(y,380,2),8200,2); return fades(y*np.minimum(1,(1-u)/.06+.0),.004,.012)
FORM={'a':((750,1.),(1180,.62),(2750,.3),(3500,.16)),'o':((420,1.),(800,.5),(2500,.13),(3300,.07))}
def formant(x,v,q=7):
    y=0
    for f,g in FORM[v]: y=y+svf(x,f,q,'bp')*g
    return y
def choir(freqs,sec,seed=0,vow=('o','a'),att=.5,rel=.8):
    """choir-like pad chord"""
    r=np.random.default_rng(seed); n=int((sec+rel)*SR); t=np.arange(n)/SR; o=np.zeros((2,n))
    for f in freqs:
        for v in range(5):
            vib=2**((r.normal(0,5)+9*np.sin(TAU*(4.7+r.random())*t+r.random()*6)*np.minimum(1,t/.8))/1200)
            s=supersaw(f*vib,1.,1,0,0)[0]; p=r.uniform(-.9,.9); o+=pan(s+.05*r.standard_normal(n),p)
    u=np.clip(t/max(sec,.1),0,1); A_=np.stack([formant(c,vow[0]) for c in o]); B=np.stack([formant(c,vow[1]) for c in o]); y=A_*(1-u)+B*u
    env=np.minimum(1,t/att)*np.clip((sec+rel-t)/rel,0,1)**1.5; return y*env/len(freqs)**.6
def hey(sec=.42,nv=26,seed=5,spread=.012,base=165):
    """crowd-like 'hey' shout from glottal saws through e->i formants"""
    r=np.random.default_rng(seed); n=int((sec+.15)*SR); o=np.zeros((2,n)); t=np.arange(n)/SR
    for v in range(nv):
        d=abs(r.normal(0,spread)); tv=np.maximum(t-d,0); fem=r.random()<.35; b=base*(1.75 if fem else 1)*2**(r.normal(0,3)/12)
        u=np.clip(tv/sec,0,1); f=b*(1+.32*np.sin(np.pi*np.minimum(1,u*1.25))-.18*u); s=supersaw(f*(1+.012*np.sin(TAU*r.uniform(20,34)*t)),1.,1,0,0)[0]
        s=s+.22*r.standard_normal(n); k=1.14 if fem else 1; k*=r.uniform(.93,1.07)
        y=svf(s,(560-190*u)*k,5,'bp')+svf(s,(1750+380*u)*k,7,'bp')*.75+svf(s,(2600+250*u)*k,7,'bp')*.4+hp(r.standard_normal(n),2500)*.15*np.exp(-tv/.03)
        e=np.where(t>=d,np.minimum(1,tv/.018)*np.where(u<.55,1,np.clip((1-u)/.45,0,1)**1.3),0); o+=pan(np.tanh(2*y)*e,r.uniform(-.9,.9))
    return fades(o/np.abs(o).max(),.001,.02)
