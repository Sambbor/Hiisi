# Short listening samples: kicks, screeches, melodies. Each 4 or 8 bars, same loudness.
import hiisi as H; from hiisi import *; from sounds2 import *; from functools import lru_cache
G=ROOT['Gm']
def norm(y): return y/np.abs(y).max()
@lru_cache(None)
def K_(name,f0,dur):
    if name=='A': return kick(f0,dur,'euph')
    if name=='B': return kick2(f0,dur,'drop')
    a=kick(f0,dur,'raw' if name in 'DF' else 'euph'); b=kick2(f0,dur,'drop'); n=len(a); t=np.arange(n)/SR; b=b[:n]; b=np.pad(b,(0,n-len(b)))
    x=np.clip((t-.058)/.018,0,1)
    if name=='C': return norm(np.tanh(1.15*(b*(1-x)*1.25+a*x*.80)))                                      # old body, new punch
    if name=='D': y=np.tanh(1.6*peak(a,1400,6,.6))*x*.80; return norm(np.tanh(1.2*(b*(1-x)*1.3+y)))       # dirtier tail
    if name=='E': y=lp(a,2600,2)*x*.9; return norm(np.tanh(1.1*(b*(1-x)*1.2+y)))                          # round and deep
    if name=='F': # short and dry: gated tail, lots of air between kicks
        g=np.clip((min(dur,.27)-t)/.03,0,1); return norm(np.tanh(1.25*(b*(1-x)*1.35+a*x*.85))*g)
class S2(Seg):
    def k(s,beat,f0=G,nxt=1.,kind='C',v=1.): d=min(.392,nxt*BEAT-.010); s.put('kick',K_(kind,f0,round(d,4)),beat,v); s.kicks.append((beat,v))
def beat4(s,kind,roots=None,fills=True):
    for b in range(s.bars):
        r=ROOT[roots[b%len(roots)]] if roots else G
        for q in range(4):
            if fills and b==s.bars-1 and q==3: [s.k(b*4+3+i/4,r,.25,kind) for i in range(4)]
            else: s.k(b*4+q,r,1,kind)
def dry_screech(notes,beats,seed=0,bright=1.,reso=5,dirt=4.):
    """classic hardstyle screech: one resonant low-pass on a distorted saw, no vowels, no flanger"""
    n=int(beats*BEAT*SR); t=np.arange(n)/SR; u=t/t[-1]; m=np.interp(u,[a for a,_ in notes],[b for _,b in notes])-12*np.exp(-t/.02); f=midi(m); x=supersaw(f,1.,3,.07,0)[0]+.5*np.sign(np.sin(TAU*np.cumsum(f)/SR)); x=np.tanh(2*x)
    fc=(500+3300*bright*np.exp(-((u-.25)/.30)**2)); y=svf(x,fc,reso,'lp'); y=os_dist(y,dirt,4); y=svf(y,fc*1.5,2.5,'pk',1.5); y=os_dist(hp(y,220),1.6,4); y=lp(peak(y,3200,-3,1),7500,3); e=np.minimum(1,t/.004)*np.minimum(1,(t[-1]-t)/.03); return norm(y*e)
def acid(notes,beats,seq,seed=0):
    """303-like growl: stepped notes with slides"""
    n=int(beats*BEAT*SR); st=BEAT*SR/4; f=np.zeros(n); e=np.zeros(n); a_=np.zeros(n)
    for i in range(int(beats*4)):
        m,ac=seq[i%len(seq)]; a=int(i*st); b=min(n,int((i+1)*st)); f[a:b]=midi(m); tt_=np.arange(b-a)/SR; a_[a:b]=(np.exp(-tt_/(.09 if ac else .05)))*(1. if ac else .55); e[a:b]=1. if m else 0
    k=int(.012*SR); f=np.convolve(np.pad(f,(k,k),'edge'),np.ones(2*k+1)/(2*k+1),'valid')[:n]; x=supersaw(f,1.,1,0,0)[0]; y=svf(x,260+4200*a_,9,'lp'); y=os_dist(y,5); y=os_dist(peak(hp(y,150),1500,4,.7),1.7); return norm(lp(y,8500,2)*np.minimum(1,(np.arange(n)[::-1])/900))
MIX=dict(kick=(.74,0,0,0,0),scr=(.46,.85,.25,.4,.15),lead=(.62,.92,.4,.65,.2),chord=(.30,.9,.1,.4,0),kan=(.8,.7,.3,.6,.3),pad=(.14,.95,0,.3,0),arp=(.2,.8,.2,.5,.3),hat=(.32,.2,.1,.05,0),clap=(.38,0,.45,.15,0),fx=(.42,.4,.1,.5,0))
def out(s,name,drive=.8):
    s.put('fx',crash(),0,.6); y=finish(s,MIX,None,drive)[:, :s.end+int(.5*SR)]; y[:,-int(.5*SR):]*=np.linspace(1,0,int(.5*SR)); g=10**((-11.5-20*np.log10(y[:,:s.end].std()))/20); y=np.clip(y*g,-.98,.98); wavfile.write('/tmp/x.wav',SR,(y.T*32767).astype(np.int16)); subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/x.wav','-c:a','libmp3lame','-b:a','192k',f'../test/a/{name}.mp3'],check=True); print('\n',name,'gain %.2f'%g)
GE=['Gm','Gm','Eb','F']
for k in 'ABCDEF':
    s=S2('k',4); beat4(s,k,GE); groove(s,0,4,hg=.7); out(s,'kick_'+k)
def riff(s,fn,kind='C'):
    beat4(s,kind,['Gm']); groove(s,0,4,hg=.6)
    for b,x in fn: s.put('scr',x,b,.95)
U=[(0,67),(.15,79),(1,77)]; D_=[(0,82),(.3,79),(1,67)]; L_=[(0,79),(.5,79),(1,80)]
def four(f): return [(.1,f(U,1.6,0)),(2.5,f([(0,79),(1,79)],.45,1)),(3.,f([(0,79),(1,79)],.45,2)),(4.1,f(D_,1.6,3)),(6.5,f([(0,82),(1,82)],.45,4)),(7.,f([(0,80),(1,80)],.45,5)),(8.1,f(U,1.6,6)),(10.5,f([(0,79),(1,79)],.45,7)),(11.,f([(0,79),(1,79)],.45,8)),(12.1,f(L_,2.7,9))]
s=S2('s',4); riff(s,four(lambda n,l,i:screech(n,l*BEAT,i,(0,1) if i%2 else (1,0),5.))); out(s,'scr_1')
s=S2('s',4); riff(s,four(lambda n,l,i:dry_screech(n,l,i))); out(s,'scr_2')
s=S2('s',4); riff(s,four(lambda n,l,i:dry_screech([(a,m-12) for a,m in n],l,i,.75,6,6))); out(s,'scr_3')
s=S2('s',4); riff(s,four(lambda n,l,i:scr2(n,l,'yoi','oai',0,i))); out(s,'scr_4')
s=S2('s',4); riff(s,four(lambda n,l,i:scr2(n,l,'zaag','oaoa' if l>1 else 'a',2 if l>1 else 0,i))); out(s,'scr_5')
s=S2('s',4); SQ=[(43,1),(43,0),(55,1),(43,0),(46,0),(43,1),(55,0),(56,1),(43,1),(43,0),(58,1),(55,0),(43,0),(56,1),(55,0),(43,0)]; riff(s,[(0,acid(None,16,SQ))]); out(s,'scr_6')
# --- melodies, 8 bars, kick C
def tune(name,bars,prog,extra=None,kant_=False,dark=False):
    H.PROG[:]=prog; s=S2('m',8); beat4(s,'C',prog); ns=notes(bars); 
    l=lead_line(s,ns)+.6*lead_line(s,ns,-12,det=.01)+.15*lead_line(s,ns,12,nv=7); s.bus('lead')[:]+=lead_fx(l,1.5)
    s.bus('chord')[:]+=chords(s,8,0,4,1.,[(0,3),(3,3),(6,2),(8,3),(11,3),(14,2)]); groove(s,0,8); groove(s,4,8,hats=False,claps=False,rides=True)
    if kant_: [s.put('kan',kantele(m+12,.7,1.,i%3),p/4,.8 if i%2 else 1.,.2*((i%3)-1)) for i,(p,l_,m,_) in enumerate(ns)]
    if extra: extra(s)
    out(s,name)
P0=list(H.PROG)
tune('mel_1',M1b,P0)
RU=['Bb4 2,A4 2,G4 2,A4 2,Bb4 2,C5 2,D5 4','C5 2,Bb4 2,A4 2,G4 2,A4 2,Bb4 2,G4 4','Bb4 2,A4 2,G4 2,A4 2,Bb4 2,C5 2,D5 4','Eb5 2,D5 2,C5 2,Bb4 2,A4 4,F4 4','G5 2,F5 2,D5 2,F5 2,G5 2,A5 2,Bb5 4','A5 2,G5 2,F5 2,D5 2,F5 4,D5 4','Eb5 2,D5 2,C5 2,D5 2,Eb5 2,F5 2,G5 4','F5 2,D5 2,C5 2,A4 2,G4 8']
tune('mel_2',[x.replace('4 ','4 ') for x in RU],['Gm','Eb','Gm','F','Gm','Bb','Eb','Gm'],None,True)
DK=['G5 6,G5 6,Bb5 4','G5 6,D5 6,Eb5 4','G5 6,G5 6,C6 4','Bb5 6,A5 6,F#5 4','G5 6,G5 6,Bb5 4','D6 6,Bb5 6,G5 4','Eb6 6,D6 6,Bb5 4','C6 6,Bb5 6,F#5 4']
tune('mel_3',DK,['Gm','Gm','Eb','D','Gm','Gm','Eb','D'],lambda s:[s.put('scr',dry_screech(U,1.6,i),i*16+14.2 if 0 else i*8+6.2,.8) for i in range(4)])
# 4: no melody at all, one-note screech riff and rolls
H.PROG[:]=P0; s=S2('m',8)
for b in range(8):
    for x,n in ({0:[(0,1),(1,1),(2,1),(3,1)],1:[(0,1),(1,.5),(1.5,.5),(2,1),(3,1/3),(3+1/3,1/3),(3+2/3,1/3)]}[b%2]): s.k(b*4+x,G if b%4<3 else ROOT['Eb'],n,'D')
    if b%2==0: s.put('scr',dry_screech(U,1.6,b),b*4+.1,.9); s.put('scr',dry_screech([(0,79),(1,79)],.45,b),b*4+2.5,.9)
    else: s.put('scr',scr2(D_,2.2,'zaag','oaoa',2,b),b*4+.6,.8)
groove(s,0,8,hg=.7); out(s,'mel_4')
