# Join rendered segments + sync pulse, encode mp3, write json. Run after hiisi.py and fxpack.py
from lib import *; import json,subprocess,os; from scipy.io import wavfile
from hiisi import ENERGY,TAIL,BPM,BAR
OUT=HERE+'/../site/audio/'; ORDER=['intro','break','build','drop','raw','drop2']; SYNC=.1
def enc(x,name,br):
    wavfile.write('/tmp/hs/m.wav',SR,(np.clip(x,-1,1).T*32767+np.random.default_rng(1).triangular(-1,0,1,x.T.shape)).astype(np.int16)); subprocess.run(['ffmpeg','-loglevel','error','-y','-i','/tmp/hs/m.wav','-c:a','libmp3lame','-b:a',br,'-map_metadata','-1','-id3v2_version','0',OUT+name],check=True); print(name,os.path.getsize(OUT+name)/1e6,'MB')
if __name__=='__main__':
    pos=int(.6*SR); p=np.zeros((2,pos)); i=int(SYNC*SR); p[:,i:i+4]=.9; parts=[p]; segs={}
    for k in ORDER:
        y=np.load(f'/tmp/hs/{k}.npy'); m=json.load(open(f'/tmp/hs/{k}.json')); n=m['bars']; a,b=ENERGY[k]
        segs[k]=dict(start=round(pos/SR,6),bars=n,tail=TAIL,energy=[round(float(a+(b-a)*(j/(n-1))**(1.5 if k=='build' else 1)),3) for j in range(n)],kicks=[q for q,_ in m['kicks']],vel=[v for _,v in m['kicks']])
        g=np.zeros((2,int(.15*SR))); parts+=[y,g]; pos+=y.shape[1]+g.shape[1]
    enc(np.concatenate(parts,1),'hiisi.mp3','192k'); fx=json.load(open('/tmp/hs/fxmeta.json')); enc(np.load('/tmp/hs/fx.npy'),'fx.mp3','128k')
    json.dump(dict(title='HIISI – Hiisi herää',bpm=BPM,sync=SYNC,rate=SR,duration=round(pos/SR,3),segments=segs,fx=fx),open(OUT+'hiisi.json','w'),separators=(',',':'),ensure_ascii=False); print('len',pos/SR,'json',os.path.getsize(OUT+'hiisi.json'))
