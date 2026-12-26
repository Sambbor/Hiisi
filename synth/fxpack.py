# Crowd + SFX pack -> /tmp/hs/fx.npy + list of regions
from sounds import *
import json
r=np.random.default_rng(99)
def voices(sec,nv,kind,seed,wrap=False,spread=1.):
    """sum of many shouting voices at random times; kind: roar|cheer"""
    r=np.random.default_rng(seed); n=int(sec*SR); o=np.zeros((2,n))
    for v in range(nv):
        d=r.uniform(.5,2.4)*(1.2 if kind=='cheer' else 1); m=int(d*SR); t=np.arange(m)/SR; u=t/d; fem=r.random()<.45
        typ=r.choice(['woo','aah','yeah','whistle'],p=[.40,.38,.18,.04]); b=(330 if fem else 185)*2**(r.normal(0,3.5)/12)
        if typ=='whistle':
            f=r.uniform(1900,2700)*(1+.25*np.sin(np.pi*u**.6)); y=np.sin(TAU*np.cumsum(f)/SR)*.16+.02*bp(r.standard_normal(m),1800,3500); 
        else:
            arc={'woo':.45*np.sin(np.pi*u**.7),'aah':.18*np.sin(np.pi*u)-.12*u,'yeah':.30*np.sin(np.pi*u**.5)-.2*u}[typ]
            f=b*(1.2 if typ=='woo' else 1)*(1+arc)*(1+.012*np.sin(TAU*r.uniform(4,7)*t)+.015*lp(r.standard_normal(m),30,1)*6)
            s=supersaw(f,1.,1,0,0)[0]+.30*r.standard_normal(m); k=(1.16 if fem else 1)*r.uniform(.92,1.08)
            F={'woo':((370,1),(880,.45),(2500,.12)),'aah':((800,1),(1250,.7),(2850,.35)),'yeah':((560,1),(1700,.7),(2650,.35))}[typ]
            y=sum(svf(s,f0*k*(1+.12*(1-u)),5,'bp')*g for f0,g in F); y=np.tanh(1.6*y)*.5
        y*=np.minimum(1,t/.09)*np.clip((1-u)/.45,0,1)**1.2; dist=r.uniform(0,1); y=lp(y,7000-5200*dist,1)*(1-.75*dist); p=pan(y,r.uniform(-1,1))
        if wrap: i=int(r.random()*n); idx=(i+np.arange(m))%n; o[:,idx]+=p
        else:
            i=int(min(sec-.3,abs(r.normal(0,.28))*spread+r.random()**3*sec*.45)*SR); q=min(m,n-i); o[:,i:i+q]+=p[:,:q]
    return o
def loopnoise(n,lo,hi,seed):  # periodic coloured noise via FFT
    r=np.random.default_rng(seed); f=np.fft.rfftfreq(n,1/SR); X=(r.standard_normal((2,len(f)))+1j*r.standard_normal((2,len(f))))
    H=1/np.sqrt(1+(lo/np.maximum(f,1))**4)/np.sqrt(1+(f/hi)**3); y=np.fft.irfft(X*H,n); return y/y.std()
IR=make_ir(1.3,.02,200,7000,.7,77)
def wrapverb(y,g):
    z=np.concatenate([y,y,],1); w=verb(z,IR)[:,y.shape[1]:]; return y+w*g
LOOP=8.; nL=int(LOOP*SR)
def norm(x,p): return x/np.abs(x).max()*p
bed=voices(LOOP,75,'roar',1,True)*.5; bed=bed/bed.std()+.55*loopnoise(nL,250,1500,2); bed=norm(wrapverb(bed,.06),.55)
roar=voices(LOOP,330,'cheer',3,True); roar=roar/roar.std()+.45*loopnoise(nL,500,2600,4); roar=norm(np.tanh(.42*wrapverb(roar,.06)),.8)
n=int(4.2*SR); t=np.arange(n)/SR; ch=voices(4.2,210,'cheer',5); ch=ch/ch[:,:SR*2].std()+.5*loopnoise(n,600,3000,6)*np.minimum(1,t/.15)*np.exp(-t/1.1)
cheer=norm(fades(np.tanh(.45*(ch+verb(ch,IR)*.07)),.005,.5),.85)
hh=np.zeros((2,int(1.5*SR))); 
for i,(sp,b,g) in enumerate([(.014,165,1.),(.028,150,.8),(.05,185,.6)]): y=hey(.40,60,70+i,sp,b); hh[:,:y.shape[1]]+=y*g
hh=norm(fades(np.tanh(1.4*(norm(hh,1)+norm(verb(hh,IR),.35))),.001,.3),.9)
# flame: whoosh with rumble and crackle
t=tt(1.7); e=np.minimum(1,t/.05)*np.where(t<.55,1,np.exp(-(t-.55)/.28)); fl=[]
for c in (0,1):
    z=r.standard_normal(len(t)); y=svf(z,250+1700*np.minimum(1,t/.07)*np.exp(-t/.8),.6,'lp')*1.6+lp(z,110,2)*4.5; cr=(r.random(len(t))<.0012)*r.uniform(-1,1,len(t))*7; y+=bp(cr,900,5000,1); fl.append(y*(1+.35*lp(r.standard_normal(len(t)),18,1)*14)*e)
flame=norm(fades(np.tanh(.8*np.stack(fl)),.002,.15),.9)
t=tt(1.9); e=np.minimum(1,t/.012)*np.where(t<.9,1,np.exp(-(t-.9)/.16)); co2=norm(fades(np.stack([(hp(r.standard_normal(len(t)),2300,2)+.5*bp(r.standard_normal(len(t)),500,1600,1)+.8*lp(r.standard_normal(len(t)),160)*np.exp(-t/.08))*e for c in (0,1)]),.001,.1),.7)
# firework: launch-less distant thump + slap + crackle
t=tt(3.4); fw=[]; body=np.sin(TAU*np.cumsum(42+90*np.exp(-t/.03))/SR)*np.exp(-t/.22)
for c in (0,1):
    z=r.standard_normal(len(t)); y=body*1.4+svf(z,300+5000*np.exp(-t/.03),.7,'lp')*np.exp(-t/.13)*1.3; d=np.exp(-np.maximum(t-.55,0)/.6)*(t>.42)
    cr=(r.random(len(t))<.0110*d)*r.uniform(-1,1,len(t))**3*5; cr=bp(cr,1200,6500,1); y=y+cr*.8+.05*bp(z,1500,6000,1)*d; fw.append(y)
fw=np.stack(fw); fw=fw+verb(fw,make_ir(2.4,.03,60,4500,.7,78))*.10; firework=norm(fades(np.tanh(1.3*fw),.0005,.4),.92)
t=tt(.7); pop=norm(fades(np.stack([(np.sin(TAU*np.cumsum(120+500*np.exp(-t/.008))/SR)*np.exp(-t/.035)*1.2+bp(r.standard_normal(len(t)),500,6000,1)*np.exp(-t/.022)+hp(r.standard_normal(len(t)),4000)*np.exp(-t/.16)*.14*(1+lp(r.standard_normal(len(t)),60)*8)) for c in (0,1)]),.0003,.1),.85)
# festival air horn: detuned brassy reeds, triple
hsec=1.75; t=tt(hsec); f0=np.array([311.1,370,466.2]); y=np.zeros((2,len(t)))
for a,b in((0,.17),(.23,.40),(.46,1.45)):
    e=np.clip((t-a)/.012,0,1)*np.clip((b-t)/.05,0,1)
    for f in f0: y+=supersaw(f*(1-.05*np.exp(-np.maximum(t-a,0)/.03)-.03*np.clip((t-b+.1)/.1,0,1)),e,3,.006,.5)
y=np.stack([peak(lp(os_dist(c*1.6,1.,3),6500),1400,5,1) for c in y]); horn=norm(fades(y+verb(y,IR)*.09,.001,.2),.8)
from sounds2 import bellow
elk=norm(bellow(2.3,7,.95),.9)
from sounds2 import horn as reed
_a=bellow(2.0,31,2.7); _b=reed([(0,72),(.12,79),(.55,77),(1,68)],2.0,5); _n=min(_a.shape[1],_b.shape[1]); swan=norm(fades(np.tanh(1.3*(_a[:,:_n]*.55+_b[:,:_n]*.75)),.003,.1),.85)
items=[('bed',bed,1),('roar',roar,1),('cheer',cheer,0),('hey',hh,0),('flame',flame,0),('co2',co2,0),('firework',firework,0),('confetti',pop,0),('horn',horn,0),('elk',elk,0),('swan',swan,0)]
SYNC=.1; pos=int(.4*SR); W=int(.08*SR); parts=[np.zeros((2,pos))]; meta={}
i=int(SYNC*SR); parts[0][:,i:i+4]=.9
for k,y,lo in items:
    if lo: y2=np.concatenate([y[:,-W:],y,y[:,:W]],1); st=pos+W
    else: y2=y; st=pos
    meta[k]=dict(start=round(st/SR,6),dur=round(y.shape[1]/SR,6),loop=bool(lo)); g=np.zeros((2,int(.12*SR))); parts+=[y2,g]; pos+=y2.shape[1]+g.shape[1]
np.save('/tmp/hs/fx.npy',np.concatenate(parts,1).astype(np.float32)); json.dump(dict(sync=SYNC,items=meta),open('/tmp/hs/fxmeta.json','w')); print(pos/SR,meta)
