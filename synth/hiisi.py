# HIISI - original euphoric/raw hardstyle track, 150 BPM G minor. Renders all segments -> site/audio/hiisi.{mp3,json}
import sys, json, subprocess, time
from sounds import *
from scipy.io import wavfile
BPM=150; BEAT=.4; BAR=1.6; S16=4410; TAIL=2; SB=int(BEAT*SR)
N={'C':0,'C#':1,'D':2,'Eb':3,'E':4,'F':5,'F#':6,'G':7,'Ab':8,'A':9,'Bb':10,'B':11}
def nm(s): return 12*(int(s[-1])+1)+N[s[:-1]]
def mel(s): return [(nm(a.split()[0]),int(a.split()[1])) for a in s.split(',')]
CH={'Gm':('G','Bb','D'),'Eb':('Eb','G','Bb'),'Bb':('Bb','D','F'),'F':('F','A','C'),'Cm':('C','Eb','G'),'D':('D','F#','A')}
ROOT={'Gm':48.9994,'Eb':38.8909,'Bb':58.2705,'F':43.6535,'Cm':65.4064,'D':73.4162}
PROG=['Gm','Eb','Bb','F','Gm','Eb','Cm','D']
M1=['G5 3,D5 3,Bb5 2,A5 3,G5 3,D5 2','Eb5 3,G5 3,Bb5 2,A5 4,G5 4','F5 3,D5 3,Bb5 2,C6 3,Bb5 3,F5 2','A5 3,C6 3,A5 2,F5 4,G5 2,A5 2',
    'Bb5 3,G5 3,D6 2,C6 3,Bb5 3,G5 2','Bb5 3,G5 3,Eb6 2,D6 4,C6 4','Eb6 3,D6 3,C6 2,G5 3,C6 3,D6 2','D6 6,C6 2,A5 4,F#5 4']
M1b=M1[:7]+['D6 3,Eb6 3,D6 2,C6 2,A5 2,F#5 4']
M2=M1[:4]+['D6 3,Bb5 3,G6 2,F6 3,D6 3,Bb5 2','Eb6 3,G6 3,F6 2,Eb6 4,D6 4','Eb6 3,D6 3,C6 2,G5 3,C6 3,Eb6 2','D6 6,Eb6 2,D6 4,F#6 4']
def notes(bars): # -> [(pos16, len16, midi, chord)]
    out=[]
    for b,s in enumerate(bars):
        p=0
        for m,l in mel(s): out.append((b*16+p,l,m,PROG[b%8])); p+=l
        assert p==16,(b,s)
    return out
def under(m,ch): # nearest chord tone 3..9 semitones below
    pcs=[N[c] for c in CH[ch]]
    return next(m-d for d in range(3,12) if (m-d)%12 in pcs)
IRL=make_ir(3.0,.028,260,11000,.8,1); IRS=make_ir(.55,.006,350,12000,.86,2); IRH=make_ir(5.0,.04,220,9000,.76,3)

class Seg:
    def __init__(s,name,bars): s.name,s.bars=name,bars; s.n=int((bars+TAIL)*BAR*SR); s.b={}; s.kicks=[]; s.end=int(bars*BAR*SR)
    def bus(s,k): return s.b.setdefault(k,np.zeros((2,s.n)))
    def put(s,k,x,beat,g=1.,p=0.,cut=True):
        i=int(round(beat*SB)); x=np.asarray(x); x=pan(x,p) if x.ndim==1 else x
        if i<0: x=x[:,-i:]; i=0
        m=min(x.shape[1],s.n-i)
        if m>0: s.bus(k)[:,i:i+m]+=g*x[:,:m]
    def kick(s,beat,f0,nxt=1.,style='euph',v=1.):
        """nxt = beats to the following kick: tail stops just before it"""
        d=min(.392,nxt*BEAT-.010); s.put('kick',kick(f0,round(d,4),style),beat,v); s.kicks.append((round(beat,4),round(v,2)))
    def pump(s,depth=.95,rel=.17,hold=.045):
        """sidechain gain curve from the kick list"""
        g=np.ones(s.n); m=int(.42*SR); t=np.arange(m)/SR; ks=sorted(s.kicks)
        c=np.where(t<hold,0,np.clip((t-hold)/rel,0,1)**1.25)
        for b,v in ks:
            i=int(b*SB); e=min(s.n,i+m); g[i:e]=1-depth*min(1,v)*(1-c[:e-i])
        k=int(.003*SR); return np.convolve(np.pad(g,(k,k),'edge'),np.ones(k)/k,'same')[k:-k]
# ---- musical layers
def lead_line(seg,ns,shift=0,at=0,gate=.93,det=.0125,nv=9,glide=.012):
    """continuous frequency + amp curves for a mono lead"""
    f=np.zeros(seg.n); a=np.zeros(seg.n); last=None; at=int(at*16*S16)
    for p,l,m,_ in ns:
        i=at+p*S16; n=l*S16; fr=midi(m+shift); t=np.arange(n)/SR; prev=last or fr
        f[i:i+n]=fr*(prev/fr)**np.exp(-t/glide)*(1+.02*np.exp(-t/.006)); g=int(n*gate)
        e=np.minimum(1,t/.002)*(.80+.20*np.exp(-t/.09)); e[g:]*=np.exp(-(t[g:]-t[g])/.012); a[i:i+n]=e; last=fr
    f[f==0]=440.; return supersaw(f,a,nv,det)
def lead_fx(x,drive=1.7):
    x=np.stack([hp(c,230,2) for c in x]); x=np.stack([peak(peak(c,420,-2.5,1.),2300,3.5,.8) for c in x])
    y=os_dist(x*drive,1.,3); y=np.stack([shelf(peak(c,3600,-2.0,1.4),8500,2.5) for c in y]); return lp(y,16000,2)
def pingpong(x,t=.3,fb=.42,taps=6,lo=500,hi=7000):
    m=bp(x.mean(0),lo,hi,1); y=np.zeros_like(x); d=int(t*SR)
    for k in range(1,taps+1):
        if k*d<x.shape[1]: y[k%2,k*d:]+=m[:-k*d]*fb**(k-1); y[1-k%2,k*d:]+=.25*m[:-k*d]*fb**(k-1)
    return y
def chords(seg,bars,at=0,oct=4,amp=1.,pat=None,det=.014):
    """supersaw chord bed; pat=[(pos16,len16)] per bar or sustained"""
    o=np.zeros((2,seg.n))
    for v in range(4):
        f=np.full(seg.n,220.); a=np.zeros(seg.n)
        for b in range(bars):
            c=CH[PROG[b%8]]; base=[12*(oct+1)+N[x] for x in c]; base=[m if m<12*(oct+1)+9 else m-12 for m in base]; base=sorted(base)+[sorted(base)[0]+12]
            for p,l in (pat or [(0,16)]):
                i=((at+b)*16+p)*S16; n=l*S16; t=np.arange(n)/SR; f[i:i+n]=midi(base[v]); a[i:i+n]=np.minimum(1,t/.006)*np.minimum(1,(l*.1-t)/.012)
        o+=supersaw(f,a*amp,7,det,1.)
    return o*.5
def pluck(seg,ns,at=0,shift=0,bright=1.,dec=.32,g=1.,bus='pluck'):
    for p,l,m,_ in ns:
        n=int(1.1*SR); t=np.arange(n)/SR; f=np.full(n,midi(m+shift)); x=supersaw(f,1.,5,.007,.8); fm=np.sin(TAU*f*t+2.2*np.exp(-t/.09)*np.sin(TAU*2*f*t))*np.exp(-t/.5)
        x=svf2(x,500+7500*bright*np.exp(-t/.10),1.1,'lp')*np.exp(-t/dec)*.6+pan(fm,0)*.55
        seg.put(bus,fades(x,.002,.05),at*4+p/4,g*(.92 if p%4 else 1.))
def snr_roll(seg,spec,g=.7):
    """spec: list of (start_beat,end_beat,step)"""
    a=spec[0][0]; z=spec[-1][1]
    for s,e,st in spec:
        for b in np.arange(s,e-1e-6,st):
            u=(b-a)/(z-a); seg.put('snr',snare(31+int(b*8)%3,1+.35*u),b,g*(.45+.6*u)*(1 if (b/st)%2<1 else .82))
def roll(seg,start,n,span,f0,style='euph',v=1.,rise=0.):
    for i in range(n): seg.kick(start+i*span/n,f0*2**(rise*i/12),span/n,style,v)

def finish(seg,mix,sc=None,drive=1.,gaps=(),fade=True):
    """mix: bus->(gain, sidechain depth 0..1, short verb, long verb, delay)"""
    pump=seg.pump(); out=np.zeros((2,seg.n)); sS=np.zeros((2,seg.n)); sL=np.zeros((2,seg.n)); 
    midk=lambda x:bp(x[0,:seg.end],600,5000).std()
    for k,(g,d,vs,vl,dl) in mix.items():
        if k not in seg.b: continue
        x=seg.b[k]*g
        if dl: x=x+dl*pingpong(x)
        _y=x*(1-d*(1-pump)); print('   %s %.1f/%.1f'%(k,20*np.log10(_y[:,:seg.end].std()*drive+1e-9),20*np.log10(midk(_y)*drive+1e-9)),end='')
        sS+=x*vs; sL+=x*vl; out+=x*(1-d*(1-pump))
    wet=verb(sS,IRS)*.16+verb(sL,IRL)*.12; wet=np.stack([hp(c,180,2) for c in wet]); wetp=wet*(1-.85*(1-pump))
    if gaps:
        g=np.ones(seg.n)
        for a,b,lv in gaps: i,j=int(a*SB),int(b*SB); f=int(.03*SR); g[i:j]=lv; g[i:i+f]=np.linspace(1,lv,f)
        out*=g; wetp*=g
    out+=wetp
    if 'post' in seg.b: out+=seg.b['post']+verb(seg.b['post']*.5,IRL)*.12
    # mono lows
    mid=(out[0]+out[1])/2; side=(out[0]-out[1])/2; side=hp(side,140,2); mid=hp(mid,25,2); out=np.stack([mid+side,mid-side])
    k=seg.b.get('kick'); 
    if k is not None: out+=k*mix['kick'][0]
    out=np.stack([shelf(peak(c,270,-1.5,.9),9500,1.5) for c in out]); out*=drive
    if fade: f=seg.n-seg.end; out[:,seg.end:]*=np.cos(np.linspace(0,np.pi/2,f))**1.5
    return master(out)
CEIL=.79
def master(x):
    y=resample_poly(x,4,1,axis=1); a=np.abs(y); y=np.where(a<.72,y,np.sign(y)*(.72+.26*np.tanh((a-.72)/.26)))   # soft clip, 4x oversampled
    y=resample_poly(resample_poly(y,1,4,axis=1),4,1,axis=1); y=np.stack([hp(c,22,2,4*SR) for c in y]); y=limiter(y,CEIL,.0018*4,.045*4); return resample_poly(y,1,4,axis=1)      # true-peak aware limiter

# ---- drums helper
def groove(seg,a,b,hats=True,claps=True,rides=False,hg=1.,cg=1.):
    for bar in range(a,b):
        for q in range(4):
            t=bar*4+q
            if hats: seg.put('hat',hat(.085),t+.5,.75*hg)
            if hats and hg>.8: seg.put('hat',hat(.022,6),t+.25,.28*hg,-.3); seg.put('hat',hat(.022,7),t+.75,.32*hg,.3)
            if claps and q%2: seg.put('clap',clap(),t,.8*cg)
            if rides: seg.put('hat',ride(),t+.5,.5); seg.put('hat',ride(9),t,.22)

def intro():
    s=Seg('intro',16); st=[(0,3.),(2.9,0)]
    P=['Gm']*6+['Eb','F']; 
    for b in range(16):
        r=ROOT[P[b%8]]; fill=b in(7,15)
        for q in range(4):
            if fill and q==3: continue
            s.kick(b*4+q,r,1,'intro' if b<8 else 'euph'if b>=12 else 'intro',1.)
            if b<12 or q%2==0 : s.put('bass',revbass(r,.27),b*4+q+.30,.62 if b<12 else .3)
        if b==7: roll(s,b*4+3,2,1,r,'euph',.95)
        if b==15: roll(s,b*4+3,3,1,r,'raw',.95)
    groove(s,4,16,claps=False,hg=.6); groove(s,8,16,hats=True,claps=True,hg=.5)
    groove(s,12,16,hats=False,claps=False,rides=True)
    scr=[(3,[(0,67),(.3,79),(1,74)],1.4,(0,1)),(7,[(0,74),(.5,82),(1,70)],1.4,(1,0)),(9,[(0,67),(.2,79),(1,79)],.75,(0,1)),(11,[(0,70),(.3,82),(1,75)],1.4,(1,0)),(13,[(0,67),(.2,79),(1,79)],.75,(0,1)),(14.5,[(0,74),(.3,86),(1,70)],1.5,(0,1))]
    for i,(b,n,l,v) in enumerate(scr): s.put('scr',screech(n,l*BEAT*1.6,i,v),b*4+.05+ (0 if l>1 else 2),.5)
    # dark drone + filtered hint of the theme in the last 8 bars
    x=chords(s,16,0,3,.8); env=np.interp(np.arange(s.n)/SR/BAR,[0,8,15.5,16,18],[.35,.5,1,0,0]); s.bus('pad')[:]+=svf2(x,np.interp(np.arange(s.n)/SR/BAR,[0,8,16],[260,420,1800]),1.,'lp')*env
    ns=notes(M1); l=lead_line(s,ns,0,8); s.bus('lead')[:]+=svf2(l,np.interp(np.arange(s.n)/SR/BAR,[0,8,15,16],[350,380,1500,2600]),1.2,'lp')
    s.put('fx',impact(),0,.8); s.put('fx',crash(),0,.6); s.put('fx',crash(12),32,.6); s.put('fx',impact(),32,.6); s.put('fx',sweep(6.4,True,52),16,.28); s.put('fx',sweep(6.4),48,.42); s.put('fx',sweep(3.2,False,53),0,.35)
    return s,dict(kick=(.56,0,0,0,0),bass=(.78,.15,.1,0,0),hat=(.26,.25,.12,.05,0),clap=(.34,0,.5,.2,0),scr=(.42,.65,.3,.6,.25),pad=(.30,.8,0,.5,0),lead=(.30,.85,.3,.8,.2),fx=(.5,.4,.1,.5,0)),.86,()

def brk():
    s=Seg('break',16)
    for b in range(16):
        c=PROG[b%8]; m=[60+N[x] if N[x]<9 else 48+N[x] for x in CH[c]]; fr=[midi(q) for q in m]+[midi(min(m)-12),midi(max(m)+(0 if b<8 else 12)) if b>=8 else midi(sorted(m)[1])]
        s.put('choir',choir(fr,1.6,b,('o','a') if b%2==0 else ('a','o'),.30,1.0),b*4,.9*(1+.25*(b>=8)))
        t=tt(1.7); s.put('sub',fades(np.tanh(1.3*np.sin(TAU*(ROOT[c] if ROOT[c]>45 else ROOT[c])*t))*np.minimum(1,(1.7-t)/.1),.03,.1),b*4,.5 if b<8 else .75)
    nn=notes(M1); pluck(s,nn,0,0,.55,.42,.9); pluck(s,nn,8,0,1.,.36,.75); pluck(s,nn,8,12,.8,.25,.25)
    # flowing 8th arpeggio
    for b in range(4,16):
        c=[60+N[x] for x in CH[PROG[b%8]]]; seq=[c[0],c[1],c[2],c[0]+12,c[2],c[1],c[2],c[0]+12]
        for i,m in enumerate(seq): pluck(s,[(b*16+i*2,2,m,'')],0,0,.5+.03*b,.2,.30,'arp')
    x=chords(s,16,0,4,1.); u=np.arange(s.n)/SR/BAR; s.bus('pad')[:]+=svf2(x,np.interp(u,[0,8,12,16],[500,900,2200,6500]),.9,'lp')*np.interp(u,[0,1,8,16,16.05,18],[.3,.5,.7,1,0,0])
    l=lead_line(s,nn,0,8); l2=lead_line(s,nn,-12,8); l=l+.5*l2; s.bus('lead')[:]+=svf2(l,np.interp(u,[8,11,14,16],[500,1300,3800,9000]),1.1,'lp')*np.interp(u,[8,9,16],[.45,.7,1.])
    s.b['choir']=np.stack([shelf(peak(c,560,-3.5,.7),2200,5.) for c in s.b['choir']]); s.b['pluck']=np.stack([shelf(peak(c,600,-2,.8),2500,4.) for c in s.b['pluck']])
    s.put('fx',subboom(49),0,1.); s.put('fx',impact(),0,.8); s.put('fx',crash(12,1.6),0,.7); s.put('fx',sweep(4.8,False,54),0,.5); s.put('fx',subboom(49),32,.9); s.put('fx',crash(13,1.4),32,.45)
    s.put('fx',sweep(3.2,True,55),24,.25); s.put('fx',sweep(6.4,True,56),48,.35); s.put('fx',subboom(38.9),4*4+0,.45)
    for b in range(12,16): 
        for q in range(4): s.put('snr',clap(),b*4+q,.10+.05*(b-12)) if q%2 else None
    return s,dict(choir=(.62,0,.2,1.1,0),sub=(.42,0,0,0,0),pluck=(.44,0,.4,1.,.35),arp=(.36,0,.3,.9,.4),pad=(.30,0,.1,.8,0),lead=(.40,0,.4,.9,.25),fx=(.5,0,.1,.7,0),snr=(.4,0,.6,1.,0)),.55,()

def build():
    s=Seg('build',8); ns=notes(M1); u=np.arange(s.n)/SR/BAR; gap=(30.5,32)
    ns=[(p,l,m,c) for p,l,m,c in ns if p+0<122]
    l=lead_line(s,ns)+.55*lead_line(s,ns,-12)+.35*lead_line(s,[(p,l_,under(m,c),c) for p,l_,m,c in ns]); s.bus('lead')[:]+=svf2(l,np.interp(u,[0,4,8],[4500,8000,15000]),.8,'lp')
    s.bus('chord')[:]+=svf2(chords(s,8,0,4,1.),np.interp(u,[0,8],[1200,9000]),.9,'lp')
    snr_roll(s,[(0,16,1),(16,24,.5),(24,28,.25),(28,30.5,.125)],.9)
    for b in range(0,16): s.kick(b,ROOT['Gm'],1,'intro',.55+.012*b)
    for b in np.arange(16,24,.5): s.kick(b,ROOT['Gm'],.5,'intro',.62+.012*(b-16))
    for i,b in enumerate(np.arange(24,28,.25)): s.kick(b,ROOT['Gm']*2**(i/24),.25,'intro',.66)
    for i,b in enumerate(np.arange(28,30.5,.25)): s.kick(b,ROOT['Gm']*2**((8+i)/18),.25,'euph',.72)
    s.put('fx',sweep(12.2,True,57,250,13000),0,.75); s.put('fx',tonerise(12.2,98,2.5),0,.34); s.put('fx',crash(14),0,.45)
    s.put('fx',sweep(6.0,True,58,900,15000,2.),30.5-15,.4)
    s.put('post',hey(),31,1.15); s.put('post',np.tanh(impact()[:,:int(.5*SR)]*np.exp(-tt(.5)/.12)),31,.6)
    s.put('post',fades(sweep(.4,True,59,1500,14000),.002,.002),31,.16)
    return s,dict(kick=(.72,0,0,0,0),lead=(.40,.45,.4,.7,.25),chord=(.26,.5,.1,.5,0),snr=(.46,0,.5,.35,0),fx=(.55,.1,.1,.5,0)),.56,((30.5,40,.035),)

def carve(s,db=-5.):
    k=s.b['kick']; k[:]=np.stack([peak(c,1700,db,.45) for c in k])
def euph_kicks(s,big=False):
    for b in range(s.bars):
        r=ROOT[PROG[b%8]]; last=b%8==7; mid=b%4==3 and not last
        for q in range(4):
            t=b*4+q
            if last and q>=2 and (b==15 or big):  # end-of-phrase roll
                if q==2: roll(s,t,2,1,r,'euph'); 
                else: roll(s,t,4 if b==15 else 3,1,r,'euph',.97,1 if b==15 else 0)
            elif last and q==3: roll(s,t,3,1,r)
            elif (mid or (big and b%2==1 and not last)) and q==3: s.kick(t,r,.5); s.kick(t+.5,r,.5)
            else: s.kick(t,r)
def drop(big=False):
    s=Seg('drop2' if big else 'drop',16); u=np.arange(s.n)/SR/BAR
    ns=notes((M2 if big else M1)+(M2 if big else M1b)); euph_kicks(s,big)
    l=lead_line(s,ns)+.62*lead_line(s,ns,-12,det=.010)
    second=np.where(u>=8,1.,0.) if not big else 1.
    l=l+lead_line(s,ns,12,det=.009,nv=7)*(.20*second+(.10 if big else .08))
    if big: l=l+.55*lead_line(s,[(p,n,under(m,c),c) for p,n,m,c in ns],0,det=.011)
    # mono square-ish body with note attack
    f=lead_line(s,ns,0,det=0.,nv=1); s.bus('lead')[:]+=l*.62+os_dist(f*2.5,1.,2)*.16
    pat=[(0,3),(3,3),(6,2),(8,3),(11,3),(14,2)]
    s.bus('chord')[:]+=chords(s,16,0,4,1.,pat)
    s.bus('pad')[:]+=svf2(chords(s,16,0,3,.8),2600,.8,'lp')
    for b in range(0 if big else 8,16):
        c=[72+N[x] for x in CH[PROG[b%8]]]; seq=[c[0],c[1],c[2],c[1]]*4
        for i,m in enumerate(seq):
            if i%4: pluck(s,[(b*16+i,1,m,'')],0,0,.9,.12,.3,'arp')
        if big: m=[60+N[x] if N[x]<9 else 48+N[x] for x in CH[PROG[b%8]]]; s.put('choir',choir([midi(q) for q in m]+[midi(max(m)+12)],1.6,b,('a','a'),.05,.3),b*4,.9)
    groove(s,0,16,hg=.95,rides=False); groove(s,0 if big else 8,16,hats=False,claps=False,rides=True)
    s.put('fx',impact(),0,1.); s.put('fx',crash(),0,.95); s.put('fx',crash(12),16,.6); s.put('fx',crash(13),32,.9); s.put('fx',crash(12),48,.6); s.put('fx',impact(),32,.7)
    s.put('fx',sweep(3.2,False,60),0,.5); s.put('fx',sweep(3.2,True,61),24,.35); s.put('fx',sweep(3.2,True,62),56,.45); s.put('fx',sweep(1.6,False,63),32,.4)
    if big:
        for b in(28,60): s.put('hey',hey(.4,30,9),b+0,.6)
        for b in(15.5,47.5): s.put('hey',hey(.3,30,10),b,.45)
    carve(s)
    s.b['lead']=lead_fx(s.b['lead'],1.5)
    return s,dict(kick=(.62,0,0,0,0),lead=(.80,.90,.40,.65,.20),chord=(.36,.9,.1,.4,0),pad=(.15,.95,0,.3,0),arp=(.20,.8,.2,.5,.3),choir=(.24,.85,0,.7,0),hat=(.36,.2,.1,.05,0),clap=(.38,0,.45,.15,0),fx=(.46,.45,.1,.5,0),hey=(.5,.2,.3,.6,0)),.81 if big else .79,()

def raw():
    s=Seg('raw',16); P=['Gm','Gm','Gm','Eb','Gm','Gm','F','Gm']; R=lambda b:ROOT[P[b%8]]
    pats={0:[0,1,2,3],1:[0,1,2,3,3.5],2:[0,1,2,3],3:[0,1,1.5,2,3,3+1/3,3+2/3],4:[0,1,2,3],5:[0,.5,1,2,3,3.5],6:[0,1,2,2.5,3],7:[0,1,2,2+1/3,2+2/3,3,3.25,3.5,3.75]}
    pats2={1:[0,.75,1.5,2,3,3.5],3:[0,1,1+1/3,1+2/3,2,3,3+1/3,3+2/3],5:[0,.75,1.5,2,2.5,3,3.5],7:[0,1/3,2/3,1,4/3,5/3,2,2.25,2.5,2.75,3]}
    kk=[]
    for b in range(16):
        p=dict(pats); 
        if b>=8: p.update(pats2)
        kk+=[(b*4+x,R(b)) for x in p[b%8]]
    for i,(b,r) in enumerate(kk):
        nx=(kk[i+1][0] if i+1<len(kk) else 64)-b; s.kick(b,r,nx,'raw',1.)
    call=[(0,79),(.12,91),(1,86)]; resp=[(0,86),(.25,74),(1,79)]; stab=[(0,82),(.2,82),(1,80)]
    ev=[(0,call,1.5,(0,1),.25),(4,resp,.8,(1,0),.5),(5,stab,.45,(0,0),.5),(6,stab,.45,(0,0),.5),(8,call,1.5,(0,1),.25),(12.5,[(0,75),(.2,87),(1,63)],1.4,(1,0),0),(16,call,1.5,(0,1),.25),(20,resp,.8,(1,0),.5),(21,[(0,86),(1,86)],.45,(0,0),.5),(22,[(0,89),(1,87)],.45,(0,0),.5),(24.5,[(0,77),(.2,89),(1,84)],1.4,(0,1),0),(28,[(0,91),(.1,91),(1,55)],1.9,(0,1),.1)]
    for rep in(0,32):
        for i,(b,n,l,v,o) in enumerate(ev):
            sh=0 if rep==0 else (12 if i in(4,9) else 0)
            s.put('scr',screech([(a,m-12+sh) for a,m in n],l*BEAT,i,v,6. if rep else 5.,.035,.15),b+rep+o,.62)
    # low growl under the calls, dark drone, hook stabs in the second half
    s.bus('pad')[:]+=svf2(chords(s,16,0,3,.8),700,1.4,'lp')
    for b in range(8,16):
        f={'Gm':67,'Eb':63,'F':65}[P[b%8]]
        for p in (6,14): pluck(s,[(b*16+p,2,f,'')],0,0,1.4,.16,.7,'stab'); pluck(s,[(b*16+p,2,f+7 if P[b%8]!='Eb' else f+7,'')],0,0,1.4,.16,.5,'stab')
    groove(s,0,16,hg=.7,claps=False); groove(s,4,16,hats=False,claps=True,cg=.9); groove(s,8,16,hats=False,claps=False,rides=True)
    s.put('fx',impact(),0,1.); s.put('fx',crash(),0,.8); s.put('fx',crash(12),32,.8); s.put('fx',impact(),32,.8); s.put('fx',sweep(3.2,True,64),24,.35); s.put('fx',sweep(3.2,True,65),56,.4); s.put('fx',sweep(2.4,False,66),0,.4)
    s.put('hey',hey(.35,30,12),30,.5); s.put('hey',hey(.35,30,13),62,.5)
    return s,dict(kick=(.50,0,0,0,0),scr=(.60,.72,.3,.45,.18),pad=(.25,.9,0,.4,0),stab=(.4,.7,.3,.7,.3),hat=(.28,.2,.1,.05,0),clap=(.38,0,.45,.15,0),fx=(.45,.45,.1,.5,0),hey=(.5,.2,.3,.6,0)),.76,()
SEGS=dict(intro=intro,**{'break':brk},build=build,drop=drop,raw=raw,drop2=lambda:drop(True))
ENERGY=dict(intro=(.45,.7),**{'break':(.18,.42)},build=(.45,.95),drop=(.92,.96),raw=(.86,.93),drop2=(.97,1.))
if __name__=='__main__':
    only=sys.argv[1:]; import os; os.makedirs('/tmp/hs',exist_ok=True)
    for k,f in SEGS.items():
        if only and k not in only: continue
        t0=time.time(); s,mix,dr,gp=f(); y=finish(s,mix,None,dr,gp); np.save(f'/tmp/hs/{k}.npy',y.astype(np.float32)); json.dump(dict(bars=s.bars,kicks=sorted(s.kicks)),open(f'/tmp/hs/{k}.json','w'))
        print(k,y.shape,'peak %.3f'%np.abs(y).max(),'rms %.1f'%(20*np.log10(y[:,:s.end].std())),'kicks',len(s.kicks),'%.1fs'%(time.time()-t0),flush=True)
