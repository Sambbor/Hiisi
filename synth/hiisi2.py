# HIISI "Hirvenhuuto" - original track. A five-beat runo-song phrase (Kalevala metre: 6 eighths + 2 quarters) runs over the four-beat kick,
# so the accents keep shifting. Kantele, birch horn and frame drum against hard kicks; the hook is played by a screech.
import hiisi as H
from hiisi import *
from sounds2 import *
H.CEIL=.86
_m=H.master
def tone(x): return _m(np.stack([shelf(peak(shelf(c,58,-1.8,False),3400,1.8,.7),6500,2.6) for c in x]))
H.master=tone
G=ROOT['Gm']; RT={'G':G,'Ab':51.9131,'Eb':38.8909*1.0,'F':43.6535,'Db':34.6478*2,'Bb':58.2705,'C':65.4064,'D':36.7081*2}
def ph(s): return [(nm(a.split()[0]),int(a.split()[1])) for a in s.split(',')]
A1=ph('Bb4 2,A4 2,G4 2,A4 2,Bb4 2,C5 2,D5 4,D5 4'); B1=ph('C5 2,Bb4 2,A4 2,G4 2,A4 2,Bb4 2,G4 4,G4 4')
A2=ph('D5 2,Eb5 2,D5 2,C5 2,Bb4 2,C5 2,D5 4,G5 4'); C1=ph('Eb5 2,D5 2,C5 2,Bb4 2,Ab4 2,Bb4 2,G4 4,Ab4 4')
A3=ph('G5 2,F5 2,D5 2,F5 2,G5 2,Ab5 2,G5 4,D5 4'); C2=ph('Ab5 2,G5 2,F5 2,Eb5 2,D5 2,C5 2,Ab4 4,G4 4')
SONG=[A1,B1,A1,C1,A2,B1,A2,C1,A3,B1,A3,C2]; ROOTS=['G','G','Eb','Ab','Bb','G','Eb','Ab','G','F','Eb','Ab']
def runo(phr,start=0,limit=256,step=20):
    out=[]; p=start
    for f in phr:
        q=p
        for m,l in f:
            if q+l<=limit: out.append((q,l,m,'Gm'))
            q+=l
        p+=step
    return out
def rootat(beat): return RT[ROOTS[int(beat//5)%12]]
def kick(s,beat,f0,nxt=1.,style='drop',v=1.,cap=.392):
    d=min(cap,nxt*BEAT-.008); s.put('kick',kick2(round(f0,4),round(d,4),style),beat,v); s.kicks.append((round(beat,4),round(v,2)))
def pattern(s,ev,style='drop',cap=.392):
    """ev=[(beat,f0[,style])], tails run until the next kick"""
    for i,e in enumerate(ev):
        nx=(ev[i+1][0] if i+1<len(ev) else s.bars*4)-e[0]; st=e[2] if len(e)>2 else style; kick(s,e[0],e[1],nx,st,1.,.79 if st=='zaag' else cap)
def scr(s,beat,notes,beats,kind='yoi',vow='oai',rate=0,g=1.,gate=None,drive=1.,p=0,bus='scr'):
    x=scr2(notes,beats,kind,vow,rate,int(beat*4)%17,drive,BEAT,gate); s.put(bus,x*(1-abs(p)*.3),beat,g)
def scr_hook(s,ns,at=0,shift=0,g=.8,kinds=('yoi',)):
    """the runo melody as a screech lead: every note gets its own vowel movement"""
    V=['oa','ai','oi','ae','ya','oe']
    for i,(p,l,m,_) in enumerate(ns): L=l/4*(.92 if l<4 else .96); scr(s,at*4+p/4,[(0,m+shift),(1,m+shift)] if l<4 else [(0,m+shift),(.55,m+shift),(1,m+shift+(2 if i%16==15 else 0))],L,kinds[i%len(kinds)],V[i%6] if l<4 else 'oaia',0 if l<4 else 2,g,None,.9,0,'hook')
def kant(s,ns,at=0,shift=0,g=1.,dec=1.5,br=1.,bus='kan'):
    for i,(p,l,m,_) in enumerate(ns): s.put(bus,kantele(m+shift,dec,br,i%3),at*4+p/4+(.012*((i*7)%5-2)/2),g*(1. if i%8 in(0,6) else .74),.25*((i%5)-2)/2)
def drone(s,oct=3,bars=None):
    k=int(.05*SR); g=np.ones(s.n); g[s.end-k:s.end]=np.linspace(1,0,k); g[s.end:]=0; return g*(H.supersaw(np.full(s.n,midi(12*(oct+1)+7)),.5,7,.018,1.)+H.supersaw(np.full(s.n,midi(12*(oct+1)+14)),.35,5,.014,1.))
def fifths(s,ns,shift=0,det=.013): return lead_line(s,ns,shift,det=det)+.6*lead_line(s,ns,shift+7,det=.012,nv=7)+.6*lead_line(s,ns,shift-12,det=.010,nv=7)

def intro():
    s=Seg('intro',16); u=np.arange(s.n)/SR/BAR
    for b,(n,l) in {0:([(0,55),(.15,62),(.7,62),(1,55)],5.5),8:([(0,62),(.2,67),(.6,65),(.8,62),(1,62)],6.5),16:([(0,67),(.12,74),(.5,72),(.75,67),(1,68)],7)}.items(): s.put('horn',horn(n,l*BEAT),b,.9)
    s.put('fx',bellow(2.6,7),24,1.1); s.put('fx',bellow(2.2,9,1.12),56,1.)
    for i in range(12): # frame drum in fives
        for x,v in((0,1.),(2,.55),(3,.8),(4,.5)): s.put('drm',drum(1. if v>.7 else 1.35),i*5+x,v)
    kant(s,runo(SONG[:6],0,256),0,0,.7,1.1,.6); kant(s,runo([A2,B1,A3,C2],120,250),0,0,.9,1.2,1.)
    for b in range(16):
        for q in range(4):
            t=b*4+q
            if b in(7,15) and q>=2: continue
            if b<8: kick(s,t,G,1,'thud',.95)
            elif b<12: kick(s,t,rootat(t),1,'thud' if q%2 else 'drop',1.); 
            else: kick(s,t,rootat(t))
            if 4<=b<12: s.put('bass',revbass(G if b<8 else rootat(t),.27),t+.30,.7)
        if b==7: [kick(s,b*4+2+x,G,w,'raw') for x,w in((0,.5),(.5,.5),(1,1/3),(1+1/3,1/3),(1+2/3,1/3))]
    pattern_roll(s,62,[(0,'raw'),(.75,'raw'),(1,'raw'),(1.25,'raw'),(1.5,'raw'),(1.75,'raw')],G)
    groove(s,8,16,claps=True,hg=.55); groove(s,12,16,hats=False,claps=False,rides=True)
    for b,k in((35,'yoi'),(43,'zaag'),(51,'yoi')): scr(s,b,[(0,67),(.3,79),(1,74)],1.6,k,'oai',0,.7)
    x=drone(s,2); s.bus('pad')[:]+=svf2(x,np.interp(u,[0,8,15.5,16],[240,520,2400,300]),1.3,'lp')*np.interp(u,[0,1,8,15.8,16,18],[.2,.6,.7,1,0,0])
    s.put('fx',impact(),0,.9); s.put('fx',subboom(49),0,.8); s.put('fx',impact(),32,.7); s.put('fx',crash(),32,.6); s.put('fx',sweep(6.4),16,.3); s.put('fx',sweep(6.4),48,.45)
    return s,dict(kick=(.66,0,0,0,0),bass=(.70,.2,.1,0,0),drm=(.55,.3,.3,.5,0),horn=(.42,.35,.2,1.2,.2),kan=(.95,.45,.4,.7,.35),scr=(.48,.7,.3,.5,.2),hat=(.26,.25,.12,.05,0),clap=(.36,0,.5,.2,0),pad=(.34,.7,0,.5,0),fx=(.5,.35,.15,.7,0)),.80,()
def pattern_roll(s,at,ev,f0,rise=0):
    for i,(x,st) in enumerate(ev): nx=(ev[i+1][0] if i+1<len(ev) else 2)-x; kick(s,at+x,f0*2**(rise*i/12),nx,st)

def brk():
    s=Seg('break',16); u=np.arange(s.n)/SR/BAR; S1=runo(SONG[:6]); S2=runo(SONG[4:10],120)
    kant(s,S1,0,0,1.,2.0,.8); kant(s,S1[::8],0,-12,.6,2.4,.5); kant(s,S2,0,0,.9,1.8,1.); kant(s,S2,0,12,.35,1.2,1.)
    rs=[(0,'G','m'),(5,'G','m'),(10,'Eb',''),(15,'Ab',''),(20,'Bb',''),(25,'G','m'),(30,'Eb',''),(35,'Ab',''),(40,'G','m'),(45,'F',''),(50,'Eb',''),(55,'Ab','')]
    for i,(b,r,q) in enumerate(rs):
        m=43+(N[r]-7)%12; m=m-12 if m>50 else m; third=3 if q=='m' else 4; fr=[midi(m+12),midi(m+19),midi(m+24),midi(m+12+third+(12 if i>5 else 0))]+([midi(m+31)] if i>5 else [])
        s.put('choir',choir(fr,5*BEAT,i,('u' if 0 else 'o','a') if i%2 else ('o','o'),.5,1.1),b,.7+.4*(i>5)); t=tt(5*BEAT+.05); s.put('sub',fades(np.tanh(1.4*np.sin(TAU*midi(m-0 if m<44 else m-12)*t)),.03,.1),b,.55 if i<6 else .8)
    for i in range(12):
        for x,v in(((0,.7),) if i<4 else ((0,1.),(3,.6)) if i<8 else ((0,1.),(2,.5),(3,.9),(4,.6))): s.put('drm',drum(1. if v>.6 else 1.35),i*5+x,v)
    s.put('horn',horn([(0,62),(.2,67),(.6,65),(1,62)],5*BEAT),30,.6); s.put('horn',horn([(0,67),(.15,74),(.6,72),(1,67)],6*BEAT),40,.7); s.put('horn',horn([(0,67),(.1,79),(.6,77),(1,74)],8*BEAT),50,.7)
    l=lead_line(s,S2)+.6*lead_line(s,S2,-12)+.4*lead_line(s,S2,7); s.bus('lead')[:]+=svf2(l,np.interp(u,[7,12,16],[380,1500,8000]),1.3,'lp')*np.interp(u,[7.5,9,16],[.2,.6,1.])
    s.put('fx',subboom(49),0,1.); s.put('fx',impact(),0,.8); s.put('fx',crash(12,1.6),0,.6); s.put('fx',sweep(4.8,False,54),0,.4); s.put('fx',subboom(49),30,.8); s.put('fx',sweep(6.4,True,56),48,.4); s.put('fx',bellow(3.,11,.9),60,.7)
    s.b['choir']=np.stack([shelf(peak(c,560,-3.5,.7),2200,4.) for c in s.b['choir']])
    return s,dict(choir=(.60,0,.2,1.1,0),sub=(.46,0,0,0,0),kan=(1.15,0,.35,.9,.35),drm=(.52,0,.3,.7,0),horn=(.40,0,.2,1.3,.25),lead=(.36,0,.4,.9,.25),fx=(.5,0,.1,.7,0)),.62,()

def build():
    s=Seg('build',8); u=np.arange(s.n)/SR/BAR; ns=runo([A3,B1,A3,C2,A3,A3],0,120); ns=[x for x in ns if x[0]<112]
    l=fifths(s,ns); s.bus('lead')[:]+=svf2(l,np.interp(u,[0,4,7],[1500,5500,14000]),1.,'lp'); kant(s,ns,0,0,.8,.7,1.)
    snr_roll(s,[(0,16,1),(16,22,.5),(22,26,.25),(26,28,.125)],.9)
    for b in range(0,16): kick(s,b,G,1,'thud',.6+.015*b)
    for b in np.arange(16,22,.5): kick(s,b,G,.5,'thud',.75)
    for i,b in enumerate(np.arange(22,26,.25)): kick(s,b,G*2**(i/20),.25,'thud',.8)
    for i,b in enumerate(np.arange(26,28,.25)): kick(s,b,G*2**((16+i*1.5)/20),.25,'drop',.8)
    s.put('fx',sweep(11.2,True,57,250,13000),0,.75); s.put('fx',tonerise(11.2,98,2.5),0,.36); s.put('fx',crash(14),0,.45)
    # beats 28-32: silence, the elk roars, one word from the crowd
    s.put('post',bellow(1.45,13,1.05),28.1,.85); s.put('post',hey(.4,34,5,base=150),31,1.0); s.put('post',np.tanh(impact()[:,:int(.5*SR)]*np.exp(-tt(.5)/.12)),31,.6)
    return s,dict(kick=(.76,0,0,0,0),lead=(.46,.45,.4,.7,.25),kan=(.35,.4,.3,.5,.2),snr=(.46,0,.5,.35,0),fx=(.55,.1,.1,.5,0)),.60,((28.0,40,.03),)

def drop(big=False):
    s=Seg('drop2' if big else 'drop',16); u=np.arange(s.n)/SR/BAR
    S=SONG if not big else [A2,B1,A3,C1,A3,B1,A3,C2,A3,A2,A3,C2]; ns=runo(S,0,240)+[(240,4,79,''),(244,4,80,''),(248,2,79,''),(250,2,77,''),(252,4,74,'')]
    ev=[]
    for b in range(64):
        bar,q=divmod(b,4); r=rootat(b)
        if bar==15 and q>=2: ev+= [(b+i/4,r*2**((i+4*(q-2))/14),'raw') for i in range(4)]; continue
        if bar==7 and q>=2: ev+=[(b+i/3,r,'raw') for i in range(3)]; continue
        ev.append((b,r)); 
        if b%5==4 and (big or bar>=4): ev.append((b+.5,r)); 
        if big and bar%4==3 and q==3: ev.append((b+.75,r))
    pattern(s,sorted(set(ev)))
    # hook: screech sings the runo melody; the saw layer doubles it low so it stays musical
    first=[x for x in ns if x[0]<128]; second=[x for x in ns if x[0]>=128]
    scr_hook(s,ns if big else first+second,0,0 if not big else 0,.85,('yoi','yoi','zaag'))
    l=fifths(s,ns,0); s.bus('lead')[:]+=l*(np.where(u>=8,1.,.45) if not big else 1.)
    if big: s.bus('lead')[:]+=.35*lead_line(s,ns,12,det=.009,nv=7)
    kant(s,second if not big else ns,0,12,.7,.55,1.)
    # calls at the end of every second phrase
    for i in range(1,12,2): scr(s,i*5+3.5,[(0,86),(.2,91),(1,80)],1.4,'scream','iai',0,.55,None,1.1,0,'scr')
    if big:
        for i in range(0,12,4): scr(s,i*5,[(0,67),(1,67)],2.,'zaag','oa',2,.5,'x.xx',1.,0,'scr')
        for b in(15,35,55): s.put('hey',hey(.36,34,9+b%3),b,.55)
    s.bus('pad')[:]+=svf2(drone(s,3),1900,.8,'lp')
    groove(s,0,16,hg=.9); groove(s,0 if big else 8,16,hats=False,claps=False,rides=True)
    for i in range(12): s.put('drm',drum(1.2),i*5,.8)
    s.put('fx',impact(),0,1.); s.put('fx',crash(),0,.95); s.put('fx',crash(12),20,.5); s.put('fx',crash(13),32,.9); s.put('fx',impact(),32,.7); s.put('fx',bellow(1.9,17,1.1),28,.8); s.put('fx',sweep(3.2,False,60),0,.45); s.put('fx',sweep(3.2,True,62),56,.4)
    carve(s,-1.5); s.b['lead']=lead_fx(s.b['lead'],1.5)
    return s,dict(kick=(.90,0,0,0,0),hook=(.54,.86,.25,.40,.14),lead=(.32,.94,.40,.6,.18),kan=(.75,.7,.3,.5,.3),scr=(.46,.6,.3,.55,.25),pad=(.12,.95,0,.3,0),drm=(.30,.5,.2,.3,0),hat=(.33,.2,.1,.05,0),clap=(.42,0,.45,.15,0),fx=(.44,.45,.1,.5,0),hey=(.55,.2,.3,.6,0)),.80 if big else .78,()

def raw():
    s=Seg('raw',16); E=RT['Eb']; Ab=RT['Ab']; Db=RT['Db']; F=RT['F']
    # gallop, triplets, stops. (beat offset, root, style)
    P0=[(0,G),(1,G),(2,G),(2.75,G),(3,G)]; P1=[(0,G),(.75,G),(1.5,G),(2,G),(3,Ab),(3.5,Ab)]; P2=[(0,G),(1,G),(1+1/3,G),(1+2/3,G),(2,G),(3,G)]; P3=[(0,E),(1,E),(2,F),(2+1/3,F),(2+2/3,F),(3,G,'piep'),(3.5,G,'piep')]
    Z=[(0,G,'zaag'),(2,Ab,'zaag')]; ZZ=[(0,G,'zaag'),(2,G,'piep'),(2.5,G,'piep'),(3,Db/1.0,'piep'),(3.25,Db,'piep'),(3.5,Db,'piep'),(3.75,Db,'piep')]; R=[(i/4,G*2**(i/16),'raw') for i in range(12)]+[(3,G*2,'piep')]
    bars=[P0,P1,P0,P3, P0,P1,P2,ZZ, 'H','H2',P1,P3, Z,P2,Z,R]; ev=[]
    for b,pt in enumerate(bars):
        if pt=='H': ev+=[(b*4,G,'zaag'),(b*4+2.5,G,'raw')]           # half-time: room for the roar
        elif pt=='H2': ev+=[(b*4,Ab,'zaag'),(b*4+3,G,'piep'),(b*4+3.5,G,'piep')]
        else: ev+=[(b*4+e[0],)+tuple(e[1:]) for e in pt]
    pattern(s,ev,'raw')
    U=[(0,67),(.12,79),(1,75)]; D_=[(0,82),(.2,80),(1,67)]; F_=[(0,79),(1,79)]
    call=[ # beat, notes, beats, kind, vowels, wobble/beat, gate
      (.25,U,1.6,'yoi','oai',0,None),(4.25,F_,1.5,'zaag','oaoa',2,None),(6.5,[(0,80),(1,80)],.45,'scream','i',0,None),(8.25,U,1.6,'yoi','oai',0,None),(12.25,[(0,74),(1,74)],1.5,'metal','ae',0,'x.x'),
      (16.25,U,1.6,'yoi','oai',0,None),(20.25,[(0,79),(.5,79),(.51,85),(1,85)],1.6,'zaag','oaoa',2,None),(22.5,[(0,91),(1,79)],1.3,'scream','iae',0,None),(26.25,[(0,86),(1,74)],1.4,'yoi','iyo',0,None),(28.3,[(0,91),(.15,94),(1,55)],3.,'scream','iao',0,None),
      (34.6,D_,1.3,'yoi','iao',0,None),(36.5,[(0,68),(.3,80),(1,92)],2.4,'zaag','uoai',0,None),(40.25,F_,1.5,'zaag','oaoa',4,None),(42.5,[(0,85),(1,79)],1.2,'scream','iae',0,None),(44.25,[(0,75),(1,87)],2.4,'yoi','oaoai',0,None),
      (48.3,[(0,79),(1,79)],1.6,'zaag','ao',3,None),(50.3,[(0,80),(1,80)],1.6,'scream','ia',3,None),(52.25,U,1.5,'yoi','oai',0,None),(54.25,D_,1.5,'metal','iao',0,'xx.x'),(56.3,[(0,79),(1,91)],1.6,'zaag','oai',3,None),(58.3,[(0,80),(1,68)],1.6,'scream','iao',4,None),(60.2,[(0,67),(1,96)],2.7,'scream','uoai',0,None)]
    for b,n,l,k,v,r,g in call: scr(s,b,n,l,k,v,r,.95 if k!='scream' else .8,g,1.15)
    s.put('fx',bellow(3.2,21,.92),32.2,1.25)
    ns=[x for x in runo([A1,C1,A1,C2],0,256)]; kant(s,[(p+160,l,m,c) for p,l,m,c in ns if p<80],0,0,.7,.5,1.2)
    s.bus('pad')[:]+=svf2(drone(s,2),520,1.6,'lp')
    groove(s,0,8,hg=.7,claps=True,cg=.9); groove(s,10,16,hg=.8,claps=True,cg=.9); groove(s,4,8,hats=False,claps=False,rides=True); groove(s,10,16,hats=False,claps=False,rides=True)
    s.put('fx',impact(),0,1.); s.put('fx',crash(),0,.8); s.put('fx',impact(),32,1.); s.put('fx',crash(12),40,.8); s.put('fx',crash(13),48,.6); s.put('fx',sweep(3.2,True,64),24,.3); s.put('fx',sweep(3.2,True,65),56,.4)
    s.put('hey',hey(.35,34,12),31,.6); s.put('hey',hey(.35,34,13),39,.6); s.put('hey',hey(.35,34,14),63,.6)
    return s,dict(kick=(.90,0,0,0,0),scr=(.62,.62,.25,.40,.16),kan=(.85,.6,.3,.5,.3),pad=(.24,.9,0,.4,0),hat=(.28,.2,.1,.05,0),clap=(.40,0,.45,.15,0),fx=(.5,.4,.15,.6,0),hey=(.55,.2,.3,.6,0)),.80,()
SEGS=dict(intro=intro,**{'break':brk},build=build,drop=drop,raw=raw,drop2=lambda:drop(True))
if __name__=='__main__':
    only=sys.argv[1:]; import os; os.makedirs('/tmp/hs',exist_ok=True)
    for k,f in SEGS.items():
        if only and k not in only: continue
        t0=time.time(); s,mix,dr,gp=f(); y=finish(s,mix,None,dr,gp); np.save(f'/tmp/hs/{k}.npy',y.astype(np.float32)); json.dump(dict(bars=s.bars,kicks=sorted(s.kicks)),open(f'/tmp/hs/{k}.json','w'))
        print('\n',k,'peak %.3f'%np.abs(y).max(),'rms %.1f'%(20*np.log10(y[:,:s.end].std())),'kicks',len(s.kicks),'%.1fs'%(time.time()-t0),flush=True)
