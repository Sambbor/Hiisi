# HIISI v3, built from the user's listening-test picks: kick C (old body + new hard punch), screech 4 (vowel screech), the original melody.
import hiisi as H; from hiisi import *; from sounds2 import *
_old=H.kick; H.CEIL=.86
@lru_cache(None)
def kick_c(f0,dur=.375,style='euph'):
    a=_old(f0,dur,'intro' if style=='intro' else 'euph'); b=kick2(f0,dur,'drop'); n=len(a); b=np.pad(b[:n],(0,max(0,n-len(b)))); t=np.arange(n)/SR; x=np.clip((t-.058)/.018,0,1)
    y=np.tanh(1.15*(b*(1-x)*1.25+a*x*.80)); return y/np.abs(y).max()
H.kick=lambda f0,dur=.375,style='euph',seed=1: kick_c(f0,dur,style)
def scream(notes,dur,seed=0,vowel=(1,0),drive=5.,glide=.05,vib=0.):
    b=dur/BEAT; return scr2(notes,b,'yoi','oaoai' if b>2 else 'oai',0,seed)
H.screech=scream
STOP={'raw':[(30,32)],'drop2':[(30,32)]}; _k=H.Seg.kick
def kstop(s,beat,*a,**k):
    if not any(x<=beat<y for x,y in STOP.get(s.name,[])): _k(s,beat,*a,**k)
H.Seg.kick=kstop
def tw(f,**m):   # run an original section, then change mix entries
    s,mix,dr,gp=f(); mix.update(m); return s,mix,dr,gp
def SC(s,b,n,l,v='oai',g=.9,i=0): s.put('scr',scr2(n,l,'yoi',v,0,int(b)%11),b,g)
U=[(0,67),(.15,79),(1,77)]; D_=[(0,82),(.3,79),(1,67)]
def drop(big):
    s,mix,dr,gp=H.drop(big); mix.update(kick=(.72,0,0,0,0),lead=(.70,.91,.40,.65,.20),scr=(.48,.7,.3,.5,.22))
    for b,n,l in ((14.1,U,1.7),(29.1 if not big else 30.05,D_,1.6 if not big else 1.85),(46.1,U,1.7)): SC(s,b,n,l)
    if big: SC(s,60.1,[(0,79),(.4,86),(1,91)],3.6,'oaoai'); SC(s,38.1,[(0,79),(1,79)],.45); SC(s,39.1,[(0,82),(1,82)],.45)
    return s,mix,dr,gp
def raw():
    s,mix,dr,gp=H.raw(); mix.update(kick=(.64,0,0,0,0),scr=(.70,.72,.3,.42,.16)); return s,mix,dr,gp
SEGS=dict(intro=lambda:tw(H.intro,kick=(.62,0,0,0,0)),**{'break':H.brk},build=H.build,drop=lambda:drop(False),raw=raw,drop2=lambda:drop(True))
if __name__=='__main__':
    for k,f in SEGS.items():
        s,mix,dr,gp=f(); y=finish(s,mix,None,dr,gp); np.save(f'/tmp/hs/{k}.npy',y.astype(np.float32)); json.dump(dict(bars=s.bars,kicks=sorted(s.kicks)),open(f'/tmp/hs/{k}.json','w')); print('\n',k,'peak %.3f'%np.abs(y).max(),'rms %.1f'%(20*np.log10(y[:,:s.end].std())),'kicks',len(s.kicks),flush=True)
