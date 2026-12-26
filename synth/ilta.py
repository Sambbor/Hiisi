# Music and ambience of the "Koko ilta" mode -> site/audio/ilta.{mp3,json}
# The idea: the bass line of the warm-up IS the main theme M1 (its 3+3+2 rhythm and its contour, three octaves down), so it is already audible through the
# forest as a low hum. The warm-up never finishes the theme; the song does, and at sunrise it comes back slowly and ends in G major.
# python3 ilta.py            render everything      python3 ilta.py warm2 hush   re-render only these, take the rest from /tmp/hs
import lib; import hiisi3 as H3; import hiisi as H; from hiisi import *; from sounds2 import *; from pack import enc
from fxpack import loopnoise, norm
OUT=HERE+'/../site/audio/'; U_=lambda s:np.arange(s.n)/SR/BAR; G0=48.9994
FAR=make_ir(4.6,.045,190,6500,.72,17)                     # long dark outdoor tail for dub echoes, choir and sunrise
def swing(b,a=.03): return b+(a if int(round(b*4))%2 else 0)   # late off-sixteenths (12 ms)
def far(s,k,g): return verb(s.bus(k),FAR)*g

# ================= warm-up instruments
@lru_cache(None)
def wkick(h):
    """deep round club kick; h 0..1 adds bite, so the three warm-up parts walk towards the song's own kick"""
    n=int(.37*KS); t=np.arange(n)/KS; r=np.random.default_rng(4); f=G0+(185+95*h)*np.exp(-t/.024)+(900+2200*h)*np.exp(-t/.0030); ph=TAU*np.cumsum(f)/KS
    y=np.tanh((1.9+3.2*h)*np.sin(ph)*np.exp(-(t/(.128+.03*h))**1.5)); y=peak(y,140,4.,.9,KS); y=peak(y,300,-4,.8,KS)
    c=lp(hp(r.standard_normal(n),1400,2,KS),5200+4000*h,2,KS)*np.exp(-t/.0026)*(.10+.16*h); y=y+c+h*.30*bp(np.tanh(5*np.sin(ph)*np.exp(-t/.05)),700,4200,1,KS)
    y=hp(resample_poly(np.tanh(1.15*y),1,K),27,2)
    if h>.6: k=H.kick(G0,.37,'intro'); m=min(len(y),len(k)); y=y[:m]; y=y+(h-.45)*.75*hp(k[:m],150,2)
    y=fades(y,.0003,.03); return y/np.abs(y).max()
def beat(s,h,v,skip=()):
    for b in range(s.bars*4):
        if b in skip: continue
        s.put('kick',wkick(h),b,v); s.kicks.append((float(b),round(.62+.25*h,2)))
def riff_steps(bar):
    """'G2 3,D2 3,...' -> [(step,len,midi)]"""
    p=0; o=[]
    for a in bar.split(','):
        n,l=a.split(); o.append((p,int(l),nm(n) if n!='-' else None)); p+=int(l)
    assert p==16,bar; return o
def rolling(s,bars,ghost,cut,q=1.9,gv=.5,drive=1.7,at=0):
    """mono bass: accented riff notes that slide + quiet rolling ghost notes on the root between them. cut = filter Hz per sample"""
    f=np.zeros(s.n); a=np.zeros(s.n); e=np.zeros(s.n); last=G0; ev=[]
    for b,bar in enumerate(bars):
        used=set()
        for p,l,m in riff_steps(bar):
            if m is None: used|=set(range(p,p+l)); continue
            d=min(l,3 if p%8==0 else 2); ev.append((b*16+p,d,midi(m),1.)); used|=set(range(p,p+d))
        g=ghost[b%len(ghost)]
        if g: ev+=[(b*16+i,1,float(g),gv*(1 if i%4==2 else .8)) for i in range(16) if i%4 and i not in used]
    ev.sort(); f[:]=G0
    for k,(p,l,fr,v) in enumerate(ev):
        i=int((at*16+p)*S16+(.012*SR if p%2 else 0)); j=int((at*16+(ev[k+1][0] if k+1<len(ev) else p+l))*S16+.014*SR); n=min(j,s.n)-i; t=np.arange(n)/SR; m=int(l*S16*.90)
        if n<=0: continue
        f[i:i+n]=fr*(last/fr)**np.exp(-t/(.018 if v==1 else .006)); z=np.minimum(1,t/.004)*np.exp(-t/(.34 if v==1 else .10)); z[m:]*=np.exp(-(t[m:]-t[m-1])/.014); a[i:i+n]=z*v; e[i:i+n]=np.exp(-t/(.085 if v==1 else .035))*v; last=fr
    k=int(.002*SR); a=np.convolve(a,np.ones(k)/k,'same'); ph=TAU*np.cumsum(f)/SR; saw=2*((ph/TAU+.5)%1)-1; x=.58*np.sin(ph)+.42*np.sin(2*ph+.5)+.95*saw
    y=svf(np.tanh(1.2*x),cut*(1+2.4*e),q,'lp')*a; y=os_dist(y*drive,1.,3)/np.tanh(drive); y=peak(y,310,-3.5,.9); y=lp(y,3400,2); return np.stack([y,y])
VC={'Gm9':(58,62,65,69),'Eb9':(55,58,62,65),'Bb9':(53,58,60,62),'F69':(55,57,60,65),'Cm9':(55,58,62,63),'D7':(54,57,60,62),'Gm11':(58,60,65,69)}
@lru_cache(None)
def dub(ch,fc,q=2.2,oct=0,dec=.15):
    """dub techno chord: filtered, saturated minor ninth, short; the echoes do the rest"""
    n=int(.9*SR); t=np.arange(n)/SR; x=sum(supersaw(np.full(n,midi(m+oct)),1.,5,.010,.9) for m in VC[ch])*.5
    y=svf2(x,fc*(.35+1.3*np.exp(-t/.07)),q,'lp'); y=np.stack([hp(c,190,2) for c in y]); y=np.tanh(1.3*y)*np.exp(-t/dec); return fades(y,.0025,.08)
def tom(f,dec=.09,slap=.3,seed=1):                        # tuned hand-drum tone
    t=tt(dec*5+.03); r=np.random.default_rng(seed); y=np.sin(TAU*np.cumsum(f*(1+.35*np.exp(-t/.012)))/SR)*np.exp(-t/dec)+.22*np.sin(TAU*f*1.59*t)*np.exp(-t/(dec*.4))+slap*bp(r.standard_normal(len(t)),900,3800,1)*np.exp(-t/.007)
    return fades(y,.0006,.02)
def rim(): t=tt(.09); return fades((np.sin(TAU*1720*t)*.7+np.sin(TAU*2480*t)*.4)*np.exp(-t/.011)+np.sin(TAU*430*t)*np.exp(-t/.014)*.4,.0003,.01)
@lru_cache(None)
def shk(seed): t=tt(.10); r=np.random.default_rng(seed); x=bp(r.standard_normal(len(t)),4200,9800,1); return fades(x*np.minimum(1,t/.012)*np.exp(-t/.026),.001,.01)
@lru_cache(None)
def snap(seed=4): t=tt(.16); r=np.random.default_rng(seed); return fades(np.stack([(bp(r.standard_normal(len(t)),1500,2900,2)*1.8+.4*np.sin(TAU*2150*t))*np.exp(-t/.018) for c in (0,1)]),.0004,.02)
def perc(s,a,b,sh=0.,cg=0.,rm=0.,cl=0.,oh=0.,ch=0.,rd=0.):
    """shaker, conga-like toms in G and D, rim, clap+snap, open hat, closed hats, ride; patterns change every bar and turn round every fourth"""
    for bar in range(a,b):
        o=bar*4; v4=bar%4
        for i in range(16):
            t=swing(o+i*.25)
            if sh: s.put('shk',shk(20+(i*7+bar)%5),t,sh*(.45,.28,.85,.40)[i%4]*(1.1 if i in(6,14) else 1),.35)
            if ch and i%4!=2: s.put('hat',hat(.020,6+i%3),t,ch*(.16,.26,0,.32)[i%4],(-.45,.1,0,.45)[i%4])
        if oh:
            for q in range(4): s.put('hat',hat(.060),o+q+.5,oh*(.9 if q%2 else .75))
        if cl:
            for q in(1,3): s.put('clap',clap(),o+q,cl*.8); s.put('clap',snap(),o+q+.012,cl)
        if rm:
            for i,v in ((3,1.),(6,.55),(11,.8)) if v4!=3 else ((3,1.),(6,.55),(9,.4),(11,.8),(14,.9)): s.put('rim',rim(),swing(o+i*.25),rm*v,-.4)
        if cg:
            P=((2,1,.5),(5,0,.7),(7,2,1.),(10,1,.45),(13,0,.6),(15,2,.8)) if v4%2==0 else ((1,0,.4),(3,2,.8),(6,1,.6),(7,2,1.),(10,2,.5),(13,0,.8),(14,1,.5))
            for i,k,v in P: s.put('cga',tom((147.,196.,220.)[k],(.10,.075,.055)[k],(.1,.2,.45)[k],i),swing(o+i*.25),cg*v,(.35,.1,-.25)[k])
        if rd:
            for q in range(4): s.put('hat',ride(),o+q+.5,rd*.6); s.put('hat',ride(9),o+q,rd*.25)
def mouth(line,vow,dr=1.3,glide=.035,q=8,seed=0,br=4200):
    """talking bass-voice: the vowel screech of the song before it wakes up. line=[(beat,len,midi)] relative, vow = one vowel pair per note"""
    end=max(b+l for b,l,_ in line)+.4; n=int(end*BEAT*SR); f=np.full(n,midi(line[0][2])); a=np.zeros(n); F=np.ones((3,n)); last=None; r=np.random.default_rng(seed)
    for k,(b,l,m) in enumerate(line):
        i=int(b*SB); j=int(line[k+1][0]*SB) if k+1<len(line) else n; t=np.arange(j-i)/SR; fr=midi(m); f[i:j]=fr*((last or fr*.84)/fr)**np.exp(-t/glide); last=fr; u=np.clip(t/(l*BEAT),0,1); w=vow[k%len(vow)]; p=u**.8*(len(w)-1)
        for c in range(3): F[c,i:j]=np.exp(np.interp(p,np.arange(len(w)),[np.log(VOW[v][c]) for v in w]))
        a[i:j]=np.minimum(1,t/.012)*np.clip((l*BEAT-t)/.05+.02,0,1)
    k=int(.012*SR); F=np.stack([np.convolve(np.pad(z,(k,k),'edge'),np.ones(2*k+1)/(2*k+1),'valid')[:n] for z in F]); a=np.convolve(a,np.ones(200)/200,'same')
    f*=1+.006*np.sin(TAU*5.3*np.arange(n)/SR); ph=TAU*np.cumsum(f)/SR; x=supersaw(f,1.,3,.03,0)[0]+.4*np.sin(ph+1.8*np.sin(ph)); x=np.tanh(1.5*x+.03*r.standard_normal(n))
    y=1.0*svf(x,F[0],q*.7,'bp')+1.25*svf(x,F[1],q,'bp')+.6*svf(x,F[2],q,'bp')+.05*x; y=os_dist(y*dr,1.5,3); y=lp(hp(y,170,2),br,2)*a; d=int(.011*SR); z=np.pad(y,(d,0))[:n]
    return fades(np.stack([y+.22*hp(z,900),y-.22*hp(z,900)]),.002,.02)
def wash(s,chs,fc,g=1.,bus='pad'):
    """slow chord bed, one entry = one bar, equal neighbours are held together"""
    b=0; o=np.zeros((2,s.n))
    while b<len(chs):
        e=b
        while e<len(chs) and chs[e]==chs[b]: e+=1
        n=int((e-b)*BAR*SR+.5*SR); i=int(b*BAR*SR); y=sum(supersaw(np.full(n,midi(m)),1.,5,.011,1.) for m in VC[chs[b]]); y=fades(y,.35 if b else .02,.5); m=min(n,s.n-i); o[:,i:i+m]+=y[:,:m]; b=e
    s.bus(bus)[:]+=np.stack([hp(c,210,2) for c in svf2(o,fc,.9,'lp')])*g
def rev(x,sec): x=x[:,:int(sec*SR)]; return fades(x[:,::-1],.05,.004)
def tease(s,bar,k,sh,br,g,dec=.2):                        # the first k notes of the main theme, muted, never finished
    pluck(s,[x for x in notes(M1)][:k],bar,sh,br,dec,g)
def dubs(s,chs,fcs,pats,g=1.,bars=None):
    for b in bars or range(s.bars):
        for i,v in pats[b%len(pats)]: s.put('stab',dub(chs[b],int(fcs[b])),swing(b*4+i*.25),g*v)
def throw(s,b,ch,fc,g=1.,oct=0): s.put('thr',dub(ch,fc,3.,oct,.11),b,g)   # one chord into a long echo

RG=['G2 3,D2 3,A#2 2,A2 3,G2 3,D2 2'.replace('A#','Bb'),'G2 3,D2 3,Bb2 2,C3 3,Bb2 3,F2 2']                             # theme bar 1 and a variation
RM=['G2 3,D2 3,Bb2 2,A2 3,G2 3,D2 2','Eb2 3,G2 3,Bb2 2,A2 4,G2 4','F2 3,D2 3,Bb2 2,C3 3,Bb2 3,F2 2','A2 3,C3 3,A2 2,F2 4,G2 2,A2 2']   # M1 bars 1-4, three octaves down
RT=RM[:3]+['A2 3,C3 3,D3 2,C3 3,A2 3,F#2 2']
def warm1():                                              # hypnotic, almost empty; everything hangs on the bass riff
    s=Seg('warm1',16); u=U_(s); beat(s,.0,.95,(31,63))
    bars=[RG[0],'G2 3,D2 3,- 2,A2 3,G2 3,- 2']*2+[RG[0],RG[1]]*2+[RG[0],RG[1],RG[0],'G2 3,D2 3,Bb2 2,C3 3,D3 3,- 2']+[RG[0],RG[1],RG[0],'G2 3,D2 3,Bb2 2,A2 8']
    s.bus('bass')[:]+=rolling(s,bars,[G0],np.interp(u,[0,4,8,12,15,16,18],[240,300,400,520,720,320,300]))*np.interp(u,[0,3.9,4.1,18],[.92,.92,1,1])
    chs=['Gm9']*4+['Gm9','Gm9','Eb9','Gm11']+['Gm9','Gm11','Eb9','F69']+['Gm9','Gm9','Eb9','F69']
    dubs(s,chs,np.interp(np.arange(16),[0,8,15],[1000,1600,2700]),[((6,1.),),((3,.45),),((6,.9),(13,.5)),((3,.8),(10,.6))],1.,[0,2,3]+list(range(4,16)))
    perc(s,0,4,sh=.45); perc(s,4,8,sh=.7,oh=.45,rm=.8); perc(s,8,12,sh=.75,oh=.6,rm=.8,cl=.55,cg=.55); perc(s,12,16,sh=.85,oh=.7,rm=.9,cl=.7,cg=.8,ch=.6)
    wash(s,chs,np.interp(u,[0,4,8,14,15.9,16.2,18],[260,300,480,1000,1500,500,300]),1.)
    V=[(0,.62,55),(.75,.62,50),(1.5,.45,58),(2,.7,57),(2.75,1.1,55)]                                                    # "o-a-i" on the theme's first five notes
    s.put('vox',mouth(V,('oa','ao','oai','ao','oau'),1.1),13*4+0,.9); s.put('vox',mouth(V[:3],('uo','ou','uoa'),1.),9*4+0,.55,-.1)
    throw(s,7*4+3.5,'Gm9',1500); throw(s,11*4+3,'F69',1700); throw(s,62.5,'Eb9',2400,1.); s.put('thr',rev(dub('Gm9',2600,2.2,0,.4),.8),62,.8)
    for i,(x,k) in enumerate(((31,196),(31.25,147),(31.5,196),(31.75,220),(63,220),(63.25,196),(63.5,147),(63.75,147))): s.put('cga',tom(k,.09,.35,i),x,.9,.3*(-1)**i)
    s.put('fx',crash(12,.9),0,.30); s.put('fx',subboom(G0),0,.35); s.put('fx',sweep(3.2,True,71,300,5000),24,.16); s.put('fx',crash(13,.9),32,.32); s.put('fx',sweep(6.4,True,72,300,6000),48,.20)
    air(s,np.interp(u,[0,8,16,17],[.25,.5,1.,0])); return done(s,.0,{},.67)
def air(s,g): s.bus('air')[:]+=loopnoise(s.n,900,3800,44)*.12*g      # breath that the kick pushes aside
def done(s,h,m,dr):
    s.b['thr']=s.b.get('thr',np.zeros((2,s.n))); s.b['thr']=s.b['thr']+pingpong(s.b['thr'],.3,.62,10,350,3200)*.9
    s.b['far']=far(s,'thr',.05)+far(s,'stab',.035)+(verb(s.b['vox'],FAR)*.03 if 'vox' in s.b else 0)
    mix=dict(kick=(.40,0,0,0,0),bass=(.27,.72,0,0,0),stab=(1.10,.50,.25,.45,.42),thr=(.62,.45,.2,.5,0),far=(2.2,.5,0,0,0),shk=(1.35,.25,.1,.05,0),cga=(.46,.35,.35,.15,0),rim=(1.0,.2,.4,.3,.22),clap=(.80,0,.5,.35,0),
        hat=(.80,.25,.1,.05,0),pad=(.135,.85,0,.5,0),vox=(.85,.45,.25,.55,.30),pluck=(.47,.55,.3,.8,.42),air=(.42,.92,0,0,0),fx=(.44,.35,.1,.5,0),elk=(.9,.3,0,1.2,0),scr=(.55,.6,.3,.6,.25),hum=(.42,.75,.2,.8,.2)); mix.update(m)
    return s,mix,dr,()
def warm2():                                              # the harmony starts to move and the bass now plays the theme's first four bars
    s=Seg('warm2',16); u=U_(s); beat(s,.40,.95,(31,63)); P=['Gm9','Eb9','Bb9','F69']; chs=P*4; gh=[G0,38.8909,58.2705,43.6535]
    bars=RM+RM+RM+RM[:3]+['A2 3,C3 3,A2 2,F2 8']
    s.bus('bass')[:]+=rolling(s,bars,gh,np.interp(u,[0,4,8,12,15.4,16,18],[380,480,560,740,1200,380,300]),2.2,.55,1.9)
    A_=[((6,1.),(13,.5)),((3,.8),(10,.6)),((6,1.),(14,.7)),((3,.9),(6,.6),(11,.8))]; dubs(s,chs,np.interp(np.arange(16),[0,7,8,15],[1500,2400,1900,3600]),A_)
    perc(s,0,4,sh=.8,oh=.7,rm=.8,cl=.7,cg=.5); perc(s,4,8,sh=.8,oh=.8,rm=.9,cl=.75,cg=.85,ch=.6); perc(s,8,11,sh=.75,oh=.8,cl=.8,cg=.6,ch=.8,rm=.5); perc(s,11,12,sh=.5,rm=.9,cg=.4); perc(s,12,16,sh=.9,oh=.9,cl=.85,cg=.95,ch=1.,rm=.9,rd=.5)
    wash(s,chs,np.interp(u,[0,4,8,14,15.9,16.2,18],[420,650,800,1600,2200,600,300]),1.05)
    tease(s,4,3,-12,.35,.9); tease(s,6,3,-12,.45,.6); tease(s,8,6,-12,.45,.95); tease(s,10,3,-12,.6,.6); tease(s,12,11,-12,.55,1.); tease(s,12,11,0,.35,.35)   # 3 notes, 6 notes, two bars ... and then it stops
    V=[(0,.62,55),(.75,.62,51),(1.5,.45,58),(2,.7,57),(2.75,1.1,55)]; W=[(0,.7,53),(.75,.7,57),(1.5,.45,60),(2,1.,57),(3,.9,53)]
    s.put('vox',mouth([(0,.62,55),(.75,.62,50),(1.5,.45,58),(2,.7,57),(2.75,1.1,55)],('oa','ao','oai','ao','oau'),1.35),0,.75); s.put('vox',mouth(W,('oa','oa','ai','ao','oau'),1.4),7*4,.9); s.put('vox',mouth(V,('oa','ao','oai','ao','oau'),1.4,seed=2),9*4,.7,.1); s.put('vox',mouth(W[:4],('oa','oa','ai','aoai'),1.7,br=5200),15*4,1.)
    e=bellow(2.6,23,.80); s.put('elk',np.stack([lp(c,900,2) for c in e]),10*4+2,.55,)                                    # something answers from far behind the stage
    throw(s,3*4+3.5,'F69',2200); throw(s,31,'F69',2600,1.,12); throw(s,11*4+3.5,'F69',2400); s.put('thr',rev(dub('Gm9',3000,2.2,0,.4),.8),30,.8); s.put('thr',rev(dub('Gm9',3200,2.2,12,.4),.8),62,.7)
    for i,(x,k) in enumerate(((31,220),(31.5,196),(31.75,147),(63,196),(63+1/3,220),(63+2/3,147))): s.put('cga',tom(k,.09,.35,i),x,1.,.3*(-1)**i)
    s.put('clap',clap(),63.5,.5); s.put('clap',clap(),63.75,.7)
    s.put('fx',crash(12,1.),0,.42); s.put('fx',crash(13,1.),32,.40); s.put('fx',subboom(G0),32,.35); s.put('fx',sweep(3.2,True,73,300,7000),24,.22); s.put('fx',sweep(6.4,True,74,300,8000),48,.26); s.put('fx',sweep(1.6,False,75),0,.25)
    air(s,np.interp(u,[0,8,8.1,16,17],[.5,.9,.6,1.2,0])); return done(s,.4,{},.58)
def warm3():                                              # pressure: pedal G under moving chords, the voice gets teeth, two bars of air at the end
    s=Seg('warm3',16); u=U_(s); beat(s,.85,.95,(30,31)+tuple(range(56,64))); P=['Gm9','Eb9','F69','Gm11']; chs=P*3+['Cm9','Cm9','D7','D7']
    X=RG[0]; Y='G2 3,F2 3,D2 2,F2 3,G2 3,Bb2 2'; bars=[X,Y,X,RG[1]]*2+[X,Y,X,RG[1]]+['C3 3,G2 3,Eb2 2,D2 3,C3 3,G2 2','C3 3,G2 3,Eb2 2,D2 3,Eb2 3,G2 2','- 16','- 16']
    cut=np.interp(u,[0,4,8,12,14,18],[520,700,780,1150,2100,300]); s.bus('bass')[:]+=rolling(s,bars,[G0]*12+[65.4064]*2+[None,None],cut,2.6,.6,2.3)*np.where(u<14,1,0)
    A_=[((3,.7),(6,1.),(11,.7)),((3,.8),(6,.6),(14,.9)),((3,.7),(6,1.),(11,.7)),((2,.6),(6,.9),(10,.7),(14,1.))]; dubs(s,chs,np.interp(np.arange(16),[0,7,8,13,15],[2300,3400,2600,5200,5200]),A_,.95,range(14))
    perc(s,0,8,sh=.8,oh=.95,cl=.9,cg=.7,ch=1.,rm=.6,rd=.35); perc(s,8,14,sh=.85,oh=1.,cl=.95,cg=.95,ch=1.1,rm=.8,rd=.9)
    wash(s,chs,np.interp(u,[0,8,13,14,15.7,16,18],[800,1500,2600,900,3200,300,300]),1.15)
    for b,k,g in ((0,6,.8),(2,6,.7),(4,11,.9),(8,17,1.)): tease(s,b,k,-12,.6,g); tease(s,b,k,0,.5,.45*g)
    s.bus('hum')[:]+=svf2(lead_line(s,[x for x in notes(M1) if x[0]<62],-12,8),np.interp(u,[8,12,18],[380,900,900]),1.3,'lp')          # the lead of the song, still behind a wall: bars 9-12, stops before the last note
    D1=[(0,.62,55),(.75,.62,50),(1.5,.45,58),(2,.7,57),(2.75,1.1,55)]; s.put('vox',mouth(D1,('oai','aoi','oai','aoi','oaiu'),2.2,seed=3,br=6000),3*4,.8); s.put('vox',mouth([(a,b,c+12) for a,b,c in D1[:4]],('oai','aoi','oai','oaie'),2.6,seed=4,br=6500),7*4,.7); s.put('vox',mouth(D1,('oai','aoi','oai','aoi','oaiu'),2.4,seed=5,br=6000),9*4,.7,.1)
    s.put('scr',scr2([(0,55),(.2,67),(1,62)],1.7,'yoi','oai',0,3),11*4+2.05,.8); s.put('scr',scr2([(0,50),(.25,62),(1,74)],3.2,'yoi','uoa',0,4),13*4+.8,.55)
    # bars 15-16: the floor drops out, D7 hangs, the voice asks the question, heart of the kick far below
    for i in range(16): s.put('thr',dub('D7',int(900+190*i),2.6,0,.09),56+i*.5,.22+.035*i)
    s.put('vox',mouth([(0,.7,62),(.75,.7,60),(1.5,.45,57),(2,1.7,54)],('oa','oa','ao','oau'),1.6,seed=6),14*4,.68); s.put('fx',sweep(3.2,True,76,300,9000),56,.42); s.put('fx',tonerise(3.0,73.4,2),56,.14)
    for i,x in enumerate((60,61,62,62.5,63,63.25,63.5,63.75)): s.put('clap',clap(),x,.25+.07*i)
    for i,(x,k) in enumerate(((30,196),(30.5,147),(30.75,147),(31,147),(31.25,196),(31.5,220),(31.75,196))): s.put('cga',tom(k,.09,.4,i),x,1.,.3*(-1)**i)
    s.put('fx',crash(12,1.),0,.5); s.put('fx',crash(13,1.),32,.55); s.put('fx',impact(),32,.4); s.put('fx',sweep(3.2,True,77,300,8000),24,.28); s.put('fx',subboom(G0),56,.6); s.put('fx',crash(14,1.2),56,.35)
    air(s,np.interp(u,[0,8,14,14.05,16,16.2],[.8,1.1,1.5,.5,1.,0])); return done(s,.85,{},.59)

# ================= blackout
def solo(line,vow='ooa',sec_rel=1.2,seed=0,vib=1.):
    """one human-like voice, legato: line=[(beat,len,midi)]"""
    end=max(b+l for b,l,_ in line)*BEAT+sec_rel; n=int(end*SR); t=np.arange(n)/SR; r=np.random.default_rng(seed); m=np.full(n,float(line[0][2])); a=np.zeros(n); vb=np.zeros(n)
    for b,l,k in line: i=int(b*SB); m[i:]=k; q=t[i:]-t[i]; vb[i:]=np.clip((q-.25)/.5,0,1); a[i:]=1-.22*np.exp(-q/.06)
    k=int(.11*SR); w=np.hanning(k); w/=w.sum(); m=np.convolve(np.pad(m,(k//2,k-k//2-1),'edge'),w,'valid')[:n]; a=np.convolve(a,np.ones(900)/900,'same'); T=end-sec_rel; a*=np.minimum(1,t/.35)**1.3*np.clip((T+sec_rel*.7-t)/(sec_rel*.7),0,1)**1.4
    o=np.zeros((2,n)); p=np.linspace(0,len(vow)-1,n)
    for v in range(4):
        f=midi(m+.10*r.normal()+vib*.24*vb*np.sin(TAU*(5.1+.25*r.random())*t+r.random())+.05*lp(r.standard_normal(n),3,1)*30**.5); s=supersaw(f,1.,1,0,0)[0]; s=lp(s,3800,1)*1.2+.06*bp(r.standard_normal(n),900,5000,1); y=0
        for j,(q,g) in enumerate(((5,1.),(7,.85),(8,.35))): y=y+svf(s,np.exp(np.interp(p,np.arange(len(vow)),[np.log(VOW[c][j]) for c in vow])),q,'bp')*g
        o+=pan(y,(-.5,-.15,.2,.5)[v])
    return fades(o*a*.6,.01,.05)
def breath(sec,up,seed=5,f=(420,1500)):
    t=tt(sec); u=t/sec; r=np.random.default_rng(seed); e=(u**1.6*np.clip((1-u)/.12,0,1)) if up else np.minimum(1,t/.05)*(1-u)**1.7; fc=np.interp(u,[0,1],f if up else f[::-1]); rat=1+.35*np.sin(TAU*24*t)*(0 if up else 1)
    return fades(np.stack([(svf(z,fc,2.2,'bp')+.5*svf(z,fc*2.3,3,'bp')+.35*svf(z,170,2,'bp'))*e*rat for z in r.standard_normal((2,len(t)))]),.02,.03)
def heart(g=1.): t=tt(.55); return fades(np.tanh(1.5*np.sin(TAU*np.cumsum(41+72*np.exp(-t/.020))/SR)*np.exp(-t/.105))+.10*bp(np.random.default_rng(2).standard_normal(len(t)),120,500,1)*np.exp(-t/.02),.002,.1)
def hush():                                               # everything stops: heart, a choir in the dark, one voice that knows the theme, the elk breathes in, roars, and the main set lands
    s=Seg('hush',8); u=U_(s)
    im=np.stack([lp(c,1800,2) for c in impact()]); s.put('fx',im,0,.95); s.put('fx',subboom(G0),0,.9); s.put('thr',dub('Gm9',2600,2.5,0,.16),0,1.); s.put('fx',sweep(4.8,False,54,200,7000),0,.34)
    for i,b in enumerate((4,6,8,10,12,14,16,18,20,21.5,23,24.25,25.5,26.5,27.25)): v=(.62+.028*i); s.put('heart',heart(),b,v); s.put('heart',heart(),b+(.56 if b<20 else .42),v*.62)
    # choir: open fifth -> cluster over a G pedal -> D with the leading note
    for ch,b,l,v,g in (((43,50,55),3,8,('u','o'),.62),((43,51,55,58),10.5,6,('o','o'),.72),((41,48,57,60),16,5,('o','a'),.82),((38,50,57,60,62),20.5,4,('o','a'),.92),((38,50,54,60,63,69),24,3.95,('o','a'),1.02)):
        s.put('choir',choir2([midi(m) for m in ch],l*BEAT,int(b*2),v,1.0 if b<24 else .8,1.4 if b<24 else .02),b,g)
    s.put('solo',solo([(0,3,67),(3,3,62),(6,2,70),(8,3,69),(11,1.6,67)],'oao',1.4,1),8,.85); s.put('solo',solo([(0,1.5,74),(1.5,1.5,70),(3,1,75),(4,2.7,74)],'ooaa',.12,2),21,.8)   # M1 bar 1 as a lonely song, then higher and cut off
    x=supersaw(np.full(s.n,midi(38)),1.,7,.012,.8)+supersaw(np.full(s.n,midi(50)),1.,7,.010,1.); s.bus('pad')[:]+=svf2(x,np.interp(u,[0,1,5,7,8],[90,130,500,2400,2400]),1.3,'lp')*np.interp(u,[0,1,5,6.95,7],[0,.35,.6,1.,0])
    for k in range(4):                                    # endless rise: octave layers that fade in at the bottom and out at the top
        n=int(8*SR); t=np.arange(n)/n; p=(t*1.5+k/4*4)%4; f=55*2**p; w=np.sin(np.pi*p/4)**2; s.put('rise',fades(svf2(supersaw(f,w,5,.012,1.),2600,.8,'lp')*(t**1.6),.01,.012),8,.5)
    s.put('fx',sweep(9.6,True,57,220,8000),4,.42); s.put('fx',sweep(2.4,True,58,900,13000,1.8),22,.26); s.put('rise',breath(.9,True,6),25.75,1.)
    # 28-32: nothing but the animal and the space
    e=bellow(1.15,13,.80); e=np.stack([peak(lp(c,4200,2),180,4,.8) for c in e]); q=np.zeros((2,s.n)); i=int(28.12*SB); q[:,i:i+e.shape[1]]+=e*.46; j=int(30.15*SB); y=breath(.62,False,8,(300,900)); q[:,j:j+y.shape[1]]+=y*.15
    z=int(31*SB); h=heart(); h=h[:int(.95*SB)]; h=fades(h,.001,.03); q[:,z:z+len(h)]+=h*.42; s.b['post']=q+verb(q*.8,FAR)*.055*np.where(u<7.98,1,np.maximum(0,1-(u-7.98)/.02*1.))[None]
    s.b['thr']=s.b['thr']+pingpong(s.b['thr'],.4,.66,9,300,2600)*.8; s.b['far']=(verb(s.b['solo'],FAR)*.085+verb(s.b['choir'],FAR)*.05+verb(s.b['thr'],FAR)*.05)
    return s,dict(heart=(.66,0,0,.10,0),choir=(1.25,0,.1,.7,0),solo=(.72,0,.1,.6,.18),far=(1.,0,0,0,0),thr=(.45,0,0,.6,0),pad=(.15,0,0,.5,0),rise=(.42,0,.1,.5,0),fx=(.36,0,.1,.5,0)),.64,((28.0,40,.0),)
def choir2(fr,sec,seed,vow,att,rel):                      # the song's choir with its own darker or brighter vowels
    FORM.setdefault('u',((330,1.),(680,.4),(2500,.05),(3300,.03))); y=choir(fr,sec,seed,vow,att,rel); return np.stack([peak(hp(c,60),430,-3.5,.8) for c in y])

# ================= sunrise
def ep(m,l,v=.7,trem=.10):
    """electric piano: two detuned FM pairs + a tine; velocity opens the tone; slow stereo tremolo"""
    n=int((l+1.1)*SR); t=np.arange(n)/SR; dk=1.9*2**(-(m-62)/22); o=[]
    for c,d in((0,0.),(1,.035)):
        f=midi(m+d); ix=(.45+1.5*v)*np.exp(-t/.42)+.22; o.append(np.sin(TAU*f*t+ix*np.sin(TAU*f*t+.3*c))+.16*v*np.sin(TAU*2*f*t+.7*np.sin(TAU*f*t))+(.11*v*np.sin(TAU*f*13.98*t)*np.exp(-t/.05) if f*14<15000 else 0)+.06*np.sin(TAU*4*f*t)*np.exp(-t/.22))
    k=trem*np.sin(TAU*t/.8); y=np.stack([o[0]*(1+k)+.20*o[1],o[0]*(1-k)-.20*o[1]])
    e=np.minimum(1,t/.0035)*(.35*np.exp(-t/.25)+.65*np.exp(-t/dk)); r=int(l*SR); e[r:]*=np.exp(-(t[r:]-t[r])/.28); return fades(np.tanh(y*e*(.55+.45*v)*1.05),.001,.12)
def strings(ms,sec,att=.7,rel=1.3,det=.010): n=int((sec+rel)*SR); y=sum(supersaw(np.full(n,midi(m)),1.,7,det,1.) for m in ms)/len(ms)**.6; return fades(y,att,rel)
def slow(bars,sh=-12):
    """melody at half speed: [(beat,len beats,midi)]"""
    o=[]
    for b,x in enumerate(bars):
        p=0
        for m,l in mel(x): o.append((b*8+p/2,l/2,m+sh)); p+=l
        assert p==16,x
    return o
def longlead(s,ns,glide=.05):                             # the lead of the drop, remembered: same voice, far away and soft
    f=np.zeros(s.n); a=np.zeros(s.n); last=None
    for b,l,m in ns:
        i=int(b*SB); n=int(l*SB); t=np.arange(n)/SR; fr=midi(m); f[i:i+n]=fr*((last or fr)/fr)**np.exp(-t/glide); last=fr; a[i:i+n]=np.minimum(1,t/.06)*(.7+.3*np.exp(-t/.5)); a[i+n:i+n+int(.5*SR)]=.7*np.exp(-np.arange(min(int(.5*SR),s.n-i-n))/SR/.12)
    k=int(.02*SR); a=np.convolve(a,np.ones(k)/k,'same'); f[f==0]=f[f>0][-1]; return supersaw(f,a,9,.0125)
def dawn(name,last):
    s=Seg(name,16); u=U_(s); r=np.random.default_rng(3 if last else 2)
    if not last:                                          # original harmony, the melody alone at first
        V=[(50,55,58,62),(50,55,58,63),(50,53,58,65),(48,53,57,65),(50,55,58,65),(50,55,58,63),(51,55,58,62),None]; R=[43,39,46,41,43,39,36,38]; M=M1
    else:                                                 # the same theme, new light: Eb Cm Bb/D F Cm/Eb D ... G major
        V=[(50,55,58,65),(51,55,58,62),(53,58,60,65),(53,57,60,67),(55,58,60,63),None,(50,55,59),None]; R=[39,36,38,41,39,38,43,43]
        M=[M1[0],M1[1],M1[2],M1[3],M1[6],M1[7],'G5 3,D5 3,B5 2,A5 3,G5 3,D5 2','E5 3,G5 3,C6 2,B5 8']
    ns=slow(M); A=lambda b:(np.interp(b/4,[0,4,8,14,16],[.55,.62,.72,.86,.80]) if not last else np.interp(b/4,[0,6,11,12,13.9,14,16],[.72,.80,.90,.78,.72,.55,.42]))
    for b,l,m in ns:                                      # melody: electric piano, a little human in time and touch
        o=r.normal(0,.012) if b else 0; v=float(A(b))*(1 if (b%4)==0 else r.uniform(.82,.95)); hold=l*BEAT*1.05 if b<60 else 3.8 if last else 1.5      # dawn1 must not carry its F sharp into the next chord
        s.put('ep',ep(m,hold,v),b+max(0,o),1.)
        if (not last and b>=16) or (last and b<56): s.put('ep8',ep(m+12,hold,v*.6),b+.02+max(0,o),1.)
    for b in range(8):
        t0=b*8; end=last and b>=6
        # strings and choir
        if V[b] is None and not last or (last and b==5): segs=[((50,55,57,60),0,4),((50,54,57,60),4,4)]
        elif last and b==7: segs=[((52,55,60,67),0,4),((50,55,59,67),4,8)]
        else: segs=[(V[b],0,8)]
        for c,o,l in segs:
            fin=last and b==7 and o==4; sec=l*BEAT if not fin else 2.6
            s.put('str',strings(c,sec,.6 if (b or last) else 1.4,1.0 if not fin else 2.2),t0+o,1.)
            if last or b>=2 and b!=3: s.put('choir',choir2([midi(m) for m in c[:4]]+([midi(c[0]+24)] if last and b in(4,6) else []),sec,b*3+o+(40 if last else 0),('u','o') if b<4 and not last else (('o','a') if b%2==0 else ('a','o')),.8,1.2 if not fin else 2.4),t0+o,1.)
        # sub and a low piano note under every chord
        n=tt((8*BEAT)+(.1 if not (last and b==7) else 1.6)); f=midi(R[b]-(12 if R[b]>=43 else 0)); y=np.sin(TAU*f*n)+.22*np.sin(TAU*2*f*n); s.put('sub',fades(y,.12,.16 if not (last and b==7) else 2.6),t0,1.)
        s.put('low',ep(R[b],2.6,.5,.04),t0,1.); s.put('low',ep(R[b]+(7 if R[b]!=36 else 12),1.8,.35,.04),t0+3,.7)
        if last and b==7: s.put('low',ep(43,3.,.35,.04),t0+4,.8); s.put('low',ep(31,3.,.35,.04),t0+4,.6)
        # sparse high arpeggio, thinner at the edges
        c=sorted((V[b] if b!=6 or not last else (50,55,59,69)) or ((50,57,60,62) if b!=7 else (52,55,60,67)))[:4]; seq=[c[0]+24,c[1]+24,c[3]+12,c[2]+24,c[1]+24,c[3]+24]
        g=0 if (not last and b<2) or (last and b==7) else (.55 if not last else (.8 if b<6 else .6))
        for i,(p,k) in enumerate(((1,0),(2.5,1),(3.5,2),(5,3),(5.5,4),(7,5))):
            if g and not (b==3 and i>3): s.put('arp',ep(seq[k],.3,.35+.2*r.random()),t0+p+r.normal(0,.008),g*r.uniform(.7,1.),.55*(-1)**i)
    # inner voice: a cello that moves against the tune
    if last: cv=[(0,4,55),(4,4,57),(8,4,58),(12,4,55),(16,4,53),(20,4,50),(24,6,53),(30,2,51),(32,4,51),(36,4,55),(40,4,57),(44,4,54),(48,4,55),(52,4,59),(56,4,60),(60,4,59)]
    else: cv=[(32,4,58),(36,4,57),(40,4,55),(44,4,58),(48,4,55),(52,4,51),(56,4,55),(60,4,54)]
    vc=lp(longlead(s,cv,.09).mean(0),900,2); s.bus('vc')[:]+=np.stack([vc,vc])
    # the memory of the drop: rises into the second half, and leaves before the major chord
    hz=longlead(s,ns); env=np.interp(u,[0,6,10,15,16,18],[0,0,.55,1.,.7,0]) if not last else np.interp(u,[0,2,8,11,12,14.5,16],[.75,1.,.75,1.,.6,.25,0]); s.bus('mem')[:]+=svf2(hz,(700+900*env) if not last else (1000+1200*env),.8,'lp')*env
    s.b['str']=svf2(s.b['str'],np.interp(u,[0,4,10,15,18],[420,620,1100,2100,1500]) if not last else np.interp(u,[0,4,8,11,12,14,17],[2200,1900,2400,3600,4200,2600,800]),.7,'lp'); s.b['str']=np.stack([peak(hp(c,130),330,-3.5,.8) for c in s.b['str']])
    s.b['str']*=np.interp(u,[0,3,8,15,16],[.7,.75,.9,1.1,1.]) if not last else np.interp(u,[0,3.5,8,11,12,14,16],[1.,.85,.95,1.15,1.1,.9,.8])
    s.put('fx',subboom(midi(R[0]-(12 if R[0]>=43 else 0))),0,.5); s.put('fx',np.stack([lp(c,5000,1) for c in crash(12,1.8)]),0,.16 if not last else .22)
    if not last: s.put('fx',sweep(4.8,True,81,400,6000),52,.10)
    else: s.put('fx',sweep(4.8,True,82,400,7000),36,.12); s.put('fx',np.stack([lp(c,6000,1) for c in crash(13,2.)]),48,.24); s.put('fx',subboom(G0),48,.45)
    air=loopnoise(s.n,1800,5200,45)*np.interp(u,[0,8,16,18],[.02,.035,.05,.05] if not last else [.05,.06,.05,.0]); s.bus('fx')[:]+=air
    s.b['far']=verb(s.b['ep']*.8+s.b.get('ep8',0)*.6+s.b['arp']*.9+s.b['mem']*.5+s.b['choir']*.35,FAR)*.055
    return s,dict(ep=(.43,0,.15,.6,.12),ep8=(.17,0,.1,.9,.3),low=(.20,0,.1,.2,0),arp=(.20,0,.1,.8,.50),str=(.46,0,.1,.7,0),choir=(.52,0,.1,.9,0),sub=(.10,0,0,0,0),vc=(.24,0,.1,.5,0),mem=(.20,0,.2,.8,.2),far=(1.,0,0,0,0),fx=(.4,0,.1,.7,0)),(.61 if not last else .53),()

# ================= ambience
def slowp(n,seed,k0=1,k1=6):                              # smooth periodic random curve 0..1 for gusts
    r=np.random.default_rng(seed); t=np.arange(n)/n*TAU; y=sum(r.normal()/k**.6*np.sin(k*t+r.uniform(0,TAU)) for k in range(k0,k1)); y-=y.min(); return y/y.max()
def looped(ev,sec,ir,wet,bed=0.):
    """events [(stereo or mono, time, gain, pan)] placed on a ring, with a reverb that wraps too"""
    n=int(sec*SR); o=np.zeros((2,n))
    for y,t,g,p in ev: q=pan(y,p) if y.ndim==1 else y; ix=(int(t*SR)+np.arange(q.shape[1]))%n; o[0,ix]+=q[0]*g; o[1,ix]+=q[1]*g
    return o+verb(np.concatenate([o,o],1),ir)[:,n:]*wet+bed
def owl():                                                # eagle owl, a kilometre away: a low 'huu' and a falling 'hu'
    t=tt(1.05); f=np.interp(t,[0,.12,.42,.55,.62,.9],[285,318,308,290,268,250]); e=np.clip(t/.07,0,1)*np.clip((.47-t)/.10,0,1)+.6*np.clip((t-.60)/.05,0,1)*np.clip((.86-t)/.14,0,1); ph=TAU*np.cumsum(f)/SR; return (np.sin(ph)+.10*np.sin(2*ph)+.03*np.sin(3*ph))*e
def loon():                                               # black-throated diver from the lake: a rising wail
    t=tt(2.3); f=np.interp(t,[0,.35,.75,1.5,1.9,2.3],[640,690,1010,1055,930,820])*(1+.004*np.sin(TAU*6*t)); e=np.interp(t,[0,.2,.7,1.5,2.1,2.3],[0,.35,1.,.85,.2,0]); ph=TAU*np.cumsum(f)/SR; return (np.sin(ph)+.16*np.sin(2*ph)+.05*np.sin(3*ph))*e
def creak():
    t=tt(.5); r=np.random.default_rng(9); p=np.cumsum(r.uniform(.010,.034,18)); y=np.zeros(len(t))
    for q in p[p<.45]: i=int(q*SR); y[i]+=r.uniform(.4,1)
    return (svf(y,720,14,'bp')+.6*svf(y,1240,16,'bp'))*np.sin(np.pi*t/.5)
def wood():
    S_=24.; n=int(S_*SR); a,b,c=slowp(n,31),slowp(n,32,1,8),slowp(n,33,2,11)
    y=loopnoise(n,70,260,31)*(.20+.25*a)+loopnoise(n,260,900,34)*(.12+.42*a**1.5)+loopnoise(n,900,3200,32)*(.035+.20*(a*b)**1.3)+loopnoise(n,2600,6500,35)*(.006+.05*(a*c)**1.6)
    ir=make_ir(3.4,.09,180,2600,.62,92); y=norm(y,.34); w=make_ir(4.,.12,160,2200,.55,93)
    ev=[(lp(owl(),900,2),6.2,.050,-.65),(lp(owl(),900,2),9.9,.036,-.65),(lp(loon(),1800,2),17.0,.034,.7),(creak(),13.4,.25,.45)]; return y+looped(ev,S_,w,.16)
def tone(f,e,h=.10): ph=TAU*np.cumsum(f)/SR; return (np.sin(ph)+h*np.sin(2*ph)+h*.3*np.sin(3*ph))*e
def syl(d,f0,f1,bend=0.,fm=0.,rate=0.,h=.08):
    t=tt(d); u=t/d; return tone(f0*(f1/f0)**u*(1+bend*np.sin(np.pi*u)+fm*np.sin(TAU*rate*t)),np.sin(np.pi*u**.8)**.8,h)
def blackbird(r):                                         # slow fluted phrase, then a short scratchy end high up
    o=[]; base=r.uniform(1750,2150)
    for i in range(r.integers(4,7)): f=base*2**(r.choice([-3,0,2,4,5,7])/12); o+=[syl(r.uniform(.11,.30),f,f*2**(r.choice([-3,-1,0,2,4])/12),r.uniform(-.06,.08),.012*(r.random()<.4),24)*r.uniform(.7,1),np.zeros(int(r.uniform(.015,.06)*SR))]
    for i in range(r.integers(3,7)): f=r.uniform(3300,5600); o+=[syl(r.uniform(.03,.07),f,f*r.uniform(.75,1.3),0,.08,60)*.28,np.zeros(int(.012*SR))]
    return np.concatenate(o)
def robin(r):                                             # silvery falling cascades with a slow high start
    o=[]
    for i in range(r.integers(1,3)): f=r.uniform(5200,6800); o+=[syl(r.uniform(.18,.32),f,f*r.uniform(.9,1.05),0,.01,30,.02)*.6,np.zeros(int(.05*SR))]
    f=r.uniform(5000,6200)
    for i in range(r.integers(12,22)): d=r.uniform(.035,.075); o+=[syl(d,f*1.12,f*.86,0,0,0,.03)*r.uniform(.5,1),np.zeros(int(r.uniform(.006,.02)*SR))]; f=max(2300,f*r.uniform(.90,1.0)*(1.35 if r.random()<.12 else 1))
    return np.concatenate(o)
def thrush(r):                                            # song thrush: every motif two to four times
    o=[]
    for k in range(3):
        m=[(r.uniform(.05,.14),r.uniform(2100,4200),r.uniform(.7,1.4),r.uniform(0,.10)) for _ in range(r.integers(1,4))]
        for j in range(r.integers(2,5)): o+=[np.concatenate([np.concatenate([syl(d,f,f*q,0,w,45),np.zeros(int(.018*SR))]) for d,f,q,w in m]),np.zeros(int(.09*SR))]
        o.append(np.zeros(int(.28*SR)))
    return np.concatenate(o)
def cuckoo():                                             # D-B: sits in the G major of dawn2
    o=[]
    for i in range(4):
        o+=[tone(np.interp(tt(.20),[0,.03,.2],[560,590,584]),np.interp(tt(.20),[0,.03,.13,.2],[0,1,.8,0]),.12),np.zeros(int(.09*SR)),tone(np.interp(tt(.30),[0,.03,.3],[480,494,486]),np.interp(tt(.30),[0,.04,.2,.3],[0,.9,.6,0]),.12),np.zeros(int(.66*SR))]
    return np.concatenate(o)
def birds():
    S_=24.; r=np.random.default_rng(12); n=int(S_*SR); ev=[(cuckoo(),7.3,.20,-.45)]
    for t,g,p in ((.4,.40,.35),(5.2,.34,.35),(12.6,.42,.35),(17.9,.36,.35),(3.0,.12,-.9),(14.9,.14,-.9),(20.9,.12,-.9)): ev.append((blackbird(r),t+r.uniform(0,.4),g,p))
    for t,g,p in ((2.6,.13,-.35),(9.0,.10,-.35),(15.6,.14,-.35),(21.2,.12,-.35),(6.9,.05,.85),(18.6,.05,.85)): ev.append((robin(r),t+r.uniform(0,.5),g,p))
    for t,g,p in ((10.4,.16,.75),(19.8,.17,.75),(1.2,.06,-.7)): ev.append((thrush(r),t,g,p))
    g=slowp(n,41); y=looped(ev,S_,make_ir(2.6,.06,500,6500,.66,91),.085); return norm(y,.55)+norm(loopnoise(n,200,1100,33)*(.35+.65*g)+loopnoise(n,1500,4200,36)*.10*g,.022)
def step(seed):
    """gravel: a few dozen small stones, first under the heel, then under the ball of the foot, over a soft thud"""
    r=np.random.default_rng(seed); n=int(.30*SR); t=np.arange(n)/SR; o=np.zeros((2,n))
    for c,w,k,g in ((.022,.012,16,1.),(.062,.028,12,.45),(.128+.012*r.random(),.026,26,.85)):
        for q in np.abs(r.normal(c,w,k)):
            i=int(q*SR); f=np.exp(r.uniform(np.log(600),np.log(5200))); d=r.uniform(.0018,.0060)*(1200/f)**.35; m=min(n-i,int(d*9*SR)); z=np.arange(m)/SR
            if m>8: y=np.sin(TAU*f*z*(1+.12*r.normal())+r.random()*6)*np.exp(-z/d)*np.minimum(1,z/.0004)*g*r.uniform(.15,1)**1.8*(900/f)**.05; o[:,i:i+m]+=pan(y,r.uniform(-.5,.5))
    b=lp(r.standard_normal(n),170,2)*(np.exp(-((t-.020)/.016)**2)+.45*np.exp(-((t-.125)/.024)**2))*1.9; o=np.stack([lp(peak(x,900,2,.8),6800,2)+b for x in o]); return norm(fades(o,.002,.06),.7)
def beep():                                               # wristband gate: D-G in the key of the evening
    t=tt(.55); e=lambda a,b:np.clip((t-a)/.004,0,1)*np.exp(-np.maximum(t-a,0)/b); y=0
    for f,a,b,off in((1174.66,0,.09,.11),(1567.98,.11,.13,9)): y=y+(np.sin(TAU*f*t)+.18*np.sin(TAU*2*f*t)+.10*np.sin(TAU*3*f*t))*e(a,b)*np.clip((off+.006-t)/.006,0,1)
    return norm(fades(np.stack([y,y]),.001,.08),.5)

EN=dict(warm1=(.38,.48),warm2=(.48,.56),warm3=(.56,.66),hush=(.10,.35),dawn1=(.20,.26),dawn2=(.26,.10))
PARTS=dict(warm1=warm1,warm2=warm2,warm3=warm3,hush=hush,dawn1=lambda:dawn('dawn1',False),dawn2=lambda:dawn('dawn2',True))
def render(k):
    H.CEIL=.735                                            # the mp3 encoder overshoots by up to 1.5 dB on the kicks
    lib.rng=np.random.default_rng(list(PARTS).index(k)+100)           # same result whether one part or all are rendered
    s,mix,dr,gp=PARTS[k](); y=finish(s,mix,None,dr,gp); np.save(f'/tmp/hs/{k}.npy',y.astype(np.float32)); json.dump(dict(bars=s.bars,kicks=sorted(s.kicks)),open(f'/tmp/hs/{k}.json','w')); print('\n',k,'peak %.2f rms %.1f'%(np.abs(y).max(),20*np.log10(y[:,:s.end].std())),flush=True)
if __name__=='__main__':
    import os; os.makedirs('/tmp/hs',exist_ok=True); only=sys.argv[1:]
    pos=int(.6*SR); p=np.zeros((2,pos)); i=int(.1*SR); p[:,i:i+4]=.9; parts=[p]; segs={}; items={}
    for k in PARTS:
        if not only or k in only or not os.path.exists(f'/tmp/hs/{k}.json'): render(k)
        y=np.load(f'/tmp/hs/{k}.npy').astype(float); m=json.load(open(f'/tmp/hs/{k}.json')); a,b=EN[k]; n=m['bars']
        segs[k]=dict(start=round(pos/SR,6),bars=n,tail=TAIL,energy=[round(a+(b-a)*j/(n-1),3) for j in range(n)],kicks=[int(q) if q==int(q) else q for q,_ in m['kicks']],vel=[v for _,v in m['kicks']]); g=np.zeros((2,int(.15*SR))); parts+=[y,g]; pos+=y.shape[1]+g.shape[1]
    W=int(.08*SR)
    for k,y,lo in (('wood',wood(),1),('birds',birds(),1),('step1',step(1),0),('step2',step(2),0),('step3',step(5),0),('beep',beep(),0)):
        np.save(f'/tmp/hs/{k}.npy',y.astype(np.float32)); y2=np.concatenate([y[:,-W:],y,y[:,:W]],1) if lo else y; st=pos+(W if lo else 0); items[k]=dict(start=round(st/SR,6),dur=round(y.shape[1]/SR,6),loop=bool(lo)); g=np.zeros((2,int(.12*SR))); parts+=[y2,g]; pos+=y2.shape[1]+g.shape[1]
    enc(np.concatenate(parts,1),'ilta.mp3','160k'); json.dump(dict(sync=.1,segments=segs,items=items),open(OUT+'ilta.json','w'),separators=(',',':')); print(pos/SR)
