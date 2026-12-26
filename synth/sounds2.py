# Round 2 sound design: harder kicks, screeches, kantele, elk bellow, frame drum.
from sounds import *
def moving(x,fc,q,mode='bp',g=0,sr=SR): return svf(x,np.maximum(30,fc),q,mode,g,sr)
@lru_cache(None)
def kick2(f0,dur=.39,style='drop',seed=1):
    """punch (0-70 ms) and tail are built separately, so the punch keeps its own peak above the tail.
    style: drop | raw | zaag (long saw tail) | piep (high screaming tail) | thud (intro, no tail)"""
    if dur<.24 and style!='thud': y=kick2(f0,.39,'raw' if style=='zaag' else style,seed)[:int(dur*SR)]; return fades(y,.0002,.008)   # rolls: same kick, cut short
    r=np.random.default_rng(seed); n=int(dur*KS); t=np.arange(n)/KS; hard=style in('raw','zaag','piep')
    # --- punch
    f=f0*1.15+(6200 if hard else 5200)*np.exp(-t/.0014)+(760 if hard else 640)*np.exp(-t/.0085)+190*np.exp(-t/.026); ph=TAU*np.cumsum(f)/KS
    p=np.tanh(8.5*np.sin(ph)*np.exp(-t/.060)); p=peak(p,215,6,.8,KS); p=peak(p,3300,8,.7,KS); p=np.tanh(2.4*p); p=peak(p,480,-4,1,KS); p=np.tanh(1.7*p+.1)
    nz=hp(r.standard_normal(n),1800,2,KS); p=p+nz*(.55*np.exp(-t/.0018)+.10*np.exp(-t/.016)); p=lp(p,14000,2,KS)*np.exp(-(t/.066)**2.4)
    if style=='thud':
        s=np.sin(TAU*np.cumsum(f0+150*np.exp(-t/.03))/KS)*np.exp(-t/.10); o=np.tanh(1.5*(p*1.0+s*.9))
    else:
        # --- tail
        g0=.074; v=np.maximum(t-g0,0); u=np.clip(v/max(.05,dur-g0),0,1); ft=f0*(1+.42*np.exp(-v/.020))*(1-(.10 if hard else .0)*u**4)
        if style=='piep': ft=ft*1.0
        pt=TAU*np.cumsum(ft)/KS; saw=2*((pt/TAU)%1)-1
        x=np.sin(pt)+.45*np.sin(2*pt+.7)+(.55 if style=='zaag' else .16 if hard else .0)*saw; x=x+.05*lp(nz,5000,1,KS)*(1+.8*np.sin(2*pt))*(1.6 if hard else 1)
        y=np.tanh((6 if hard else 4)*x+.3)
        if style=='zaag': mv=700+1900*(.5+.5*np.sin(TAU*(v/.2)-1.6))
        elif style=='piep': mv=1500+2600*np.exp(-v/.11)
        elif hard: mv=520+3400*np.exp(-v/.050)+900*np.sin(np.pi*np.clip((u-.45)/.55,0,1))**2
        else: mv=640+2500*np.exp(-v/.075)+260*u
        for i,(b,db,d) in enumerate([(240,-5,2.4),(1250,10,2.3),(2500,9,1.9)]+([(900,7,2.0),(3400,8,1.6)] if hard else [(3000,5,1.5)])):
            y=peak(hp(y,34,2,KS),b,db,.75,KS)
            if i in(1,2,3): y=moving(y,mv*(1,1,1.45,.7,1)[i],3.2 if hard else 2.2,'pk',2.6 if hard else 1.6,KS)
            if i==1: y=allpass(y,420,.6,KS)
            y=np.tanh(d*y+(.16 if i%2 else -.12))
        if style=='zaag': y=moving(y,mv*1.9,1.6,'pk',-.62,KS)
        if style=='piep': y=y*.75+.75*np.tanh(5*moving(y,mv*1.2,14,'bp',0,KS))
        y=lp(peak(y,320,-3,1,KS),11500,3,KS); y=hp(y,max(80,f0*1.7),2,KS)
        ramp=np.clip((t-g0)/.030,0,1)**.8; y=y*ramp; y=y/(y[int(.12*KS):].std()+1e-9)
        sub=lp(np.tanh(1.7*np.sin(pt)),115,2,KS)*ramp*(.62-.10*u)+np.sin(TAU*np.cumsum(f0*1.05+170*np.exp(-t/.022))/KS)*np.exp(-(t/.07)**2)*1.5
        o=peak(p,2600,4,.6,KS)*1.75+y*(.46 if hard else .40)+sub*(.36 if hard else .38); o=np.clip(o,-1.9,1.9); o=np.tanh(o*.85)
    y=resample_poly(o,1,K); y=hp(y,25,2); y=fades(y,.0002,.012 if dur>.2 else .007); return y/np.abs(y).max()
def comb(x,base,depth,rate,mixg=.7,ph=0.):
    """flanger: moving comb gives the screech its hollow scream"""
    n=len(x); i=np.arange(n); d=(base+depth*np.sin(TAU*rate*i/SR+ph))*SR; return x+mixg*np.interp(i-d,i,x,left=0)
VOW={'i':(330,2500,3300),'e':(520,1950,2900),'a':(820,1300,2800),'o':(480,860,2700),'u':(330,680,2500),'y':(320,1900,2500)}
def scr2(notes,beats,kind='yoi',vowels='oai',rate=0,seed=0,drive=1.,beat=.4,gate=None):
    """Hard screech. notes=[(u,midi)]; vowels morph over the note; rate = vowel wobbles per beat; gate = 16th pattern string like 'x.xx'"""
    n=int(beats*beat*SR); t=np.arange(n)/SR; u=t/t[-1]; r=np.random.default_rng(seed+99)
    m=np.interp(u,[a for a,_ in notes],[b for _,b in notes]); k=int(.016*SR); m=np.convolve(np.pad(m,(k,k),'edge'),np.ones(2*k+1)/(2*k+1),'valid')[:n]
    m=m-9*np.exp(-t/.013)+.35*np.sin(TAU*7*t)*np.clip((t-.18)/.2,0,1); f=midi(m); ph=TAU*np.cumsum(f)/SR; saw=supersaw(f,1.,3,.05,0)[0]
    if kind=='scream': x=np.sin(ph+3.6*np.sin(ph*1.5+.6*np.sin(ph*3))+1.2*np.sin(ph*.5)); x=.6*x+.5*saw; x=x*(1+.5*np.sin(TAU*83*t))
    elif kind=='zaag': x=saw+.8*supersaw(f*.5,1.,3,.09,0)[0]
    elif kind=='metal': x=np.sin(ph+4.5*np.sin(ph*2.76)*np.exp(-t/.25)+2*np.sin(ph*.5)); x=x+.5*np.sign(np.sin(ph*1.007))
    else: x=.75*saw+.75*np.sin(ph+2.8*np.sin(ph))+.35*np.sin(ph*.5+2*np.sin(ph))
    pos=(.5-.5*np.cos(TAU*rate*t/beat))*(len(vowels)-1) if rate else u**.75*(len(vowels)-1)
    V=np.array([VOW[v] for v in vowels],float); F=[np.exp(np.interp(pos,np.arange(len(vowels)),np.log(V[:,j]))) for j in range(3)]
    x=np.tanh(1.6*x+.06*r.standard_normal(n)); y=1.1*svf(x,F[0],5,'bp')+1.7*svf(x,F[1],8,'bp')+1.0*svf(x,F[2],8,'bp')+.10*x
    y=os_dist(y,5.5*drive,4,.2); y=svf(y,F[1]*1.04,5,'pk',2.2); y=os_dist(hp(y,260),2.6*drive,4,-.1); y=comb(y,.0011,.0008,.6/beat/2,.62,seed)
    y=svf(peak(y,3000,3,.8),F[2],4,'pk',1.1); y=os_dist(hp(y,330,2),1.9,4); y=lp(peak(y,5200,-3,1.2),10500,3)
    e=np.minimum(1,t/.003)*np.minimum(1,(t[-1]-t)/.02)*(.86+.14*np.exp(-t/.05))
    if gate:
        g=np.zeros(n); st=beat*SR/4
        for i in range(int(np.ceil(n/st))):
            if gate[i%len(gate)]!='.': a=int(i*st); b=min(n,int((i+.82)*st)); g[a:b]=1
        g=np.convolve(g,np.ones(90)/90,'same'); e=e*g
    y=y*e; d=int(.0085*SR); w=np.stack([y+.35*hp(np.pad(y,(d,0))[:n],700),y-.35*hp(np.pad(y,(d,0))[:n],700)]); return fades(w/np.abs(w).max(),.001,.004)
def bellow(sec=2.2,seed=7,p=1.):
    """the elk of Hiisi: huge distorted roar with a rising call and a rattling end"""
    n=int(sec*SR); t=np.arange(n)/SR; u=t/sec; r=np.random.default_rng(seed); f=p*np.interp(u,[0,.12,.45,.7,1],[70,118,205,150,58])*(1+.03*np.sin(TAU*5.5*t)+.012*np.cumsum(r.standard_normal(n))/60*0)
    rat=1+.55*np.sin(TAU*np.cumsum(np.interp(u,[0,.6,1],[31,27,17]))/SR); o=[]
    for c in range(2):
        s=supersaw(f*(1+.004*c),1.,5,.35,0)[0]+.6*supersaw(f*.5,1.,2,.1,0)[0]+.35*r.standard_normal(n); s=s*rat; y=svf(s,np.interp(u,[0,.4,1],[330,720,300]),4,'bp')+.8*svf(s,np.interp(u,[0,.4,1],[900,1500,700]),6,'bp')+.35*svf(s,2700,6,'bp'); y=os_dist(y,3.6); y=os_dist(peak(hp(y,60),1200,4,.7),1.8); o.append(lp(y,7000,2))
    e=np.minimum(1,t/.09)*np.clip((1-u)/.35,0,1)**.8; return fades(np.stack(o)*e,.002,.05)
@lru_cache(None)
def kantele(m,dec=1.5,bright=1.,seed=0):
    """steel-string kantele: Karplus-Strong with two slightly detuned strings and a wooden body"""
    f=float(midi(m)); n=int(SR*2.6); r=np.random.default_rng(int(m)*7+seed); out=[]
    for c,dt in enumerate((-.0011,.0013)):
        P_=SR/(f*(1+dt)); L=int(P_-.5); fr=P_-.5-L; ex=r.uniform(-1,1,L); ex=lp(np.concatenate([ex,np.zeros(200)]),2500+6500*bright,1)[:L]; ex-=np.roll(ex,max(1,L//7))*.9
        x=np.zeros(n); x[:L]=ex; g=10**(-3/(dec*2.2*f)); a=(1-fr)/(1+fr)
        # loop: averaging filter + fractional all-pass, solved as an IIR filter
        b=np.zeros(L+3); b[L]=g*.5*a; b[L+1]=g*.5*(1+a); b[L+2]=g*.5; den=np.zeros(L+3); den[0]=1; den[1]=a; y=lfilter(np.array([1,a]),den-b,x); out.append(y)
    y=np.stack(out); t=np.arange(n)/SR; y=np.stack([peak(peak(hp(c,120),310,4,2),2600,3.5,.8) for c in y])+pan(np.sin(TAU*f*2*t)*np.exp(-t/.05),0)*.12
    return fades(y/np.abs(y).max()*np.exp(-t/dec),.0006,.1)
@lru_cache(None)
def drum(p=1.,seed=3):
    """big frame drum"""
    t=tt(1.1); r=np.random.default_rng(seed); s=np.sin(TAU*np.cumsum(p*(62+70*np.exp(-t/.018)))/SR)*np.exp(-t/.26)+.4*np.sin(TAU*p*141*t)*np.exp(-t/.10); n=lp(r.standard_normal(len(t)),1500,1)*np.exp(-t/.018); return fades(np.tanh(1.8*(s+.5*n)),.0004,.1)
def horn(notes,sec,seed=1):
    """birch-bark horn call"""
    n=int(sec*SR); t=np.arange(n)/SR; u=t/sec; m=np.interp(u,[a for a,_ in notes],[b for _,b in notes]); k=int(.05*SR); m=np.convolve(np.pad(m,(k,k),'edge'),np.ones(2*k+1)/(2*k+1),'valid')[:n]; f=midi(m)*(1+.004*np.sin(TAU*4.6*t)); r=np.random.default_rng(seed); o=[]
    for c in range(2): s=supersaw(f*(1+.0015*(c-.5)),1.,3,.08,0)[0]; y=svf(s,300+f*3.2*(.55+.45*np.sin(np.pi*u)),1.1,'lp')+.03*bp(r.standard_normal(n),600,3000); o.append(np.tanh(1.6*peak(y,720,4,1)))
    return fades(np.stack(o)*np.minimum(1,t/.07)*np.clip((1-u)/.18,0,1),.004,.06)
