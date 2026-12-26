import sys,subprocess,json,re; from lib import *; from scipy.io import wavfile
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
B=[(20,45),(45,120),(120,200),(200,400),(400,1000),(1000,2000),(2000,5000),(5000,10000),(10000,18000)]
names=sys.argv[1:] or ['intro','break','build','drop','raw','drop2']; fig,ax=plt.subplots(len(names),1,figsize=(18,4*len(names)),squeeze=False)
print('band dB rel total',B)
for i,k in enumerate(names):
    y=np.load(f'/tmp/hs/{k}.npy').astype(float); e=y.shape[1]-int(3.2*SR); m=y[:,:e].mean(0); X=np.abs(np.fft.rfft(m))**2; f=np.fft.rfftfreq(e,1/SR)
    wavfile.write(f'/tmp/hs/{k}.wav',SR,(y.T*32767).astype(np.int16)); wavfile.write('/tmp/hs/_.wav',SR,(y[:,:e].T*32767).astype(np.int16))
    r=subprocess.run(['ffmpeg','-hide_banner','-i','/tmp/hs/_.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr[-700:]
    lu=re.findall(r'I:\s+(-?[\d.]+)',r)[-1]; tp=re.findall(r'Peak:\s+(-?[\d.]+)',r)[-1]; S=(y[0]-y[1])/2; lo=lp(S[:e],100).std()/lp(m,100).std()
    print(k.ljust(6),'LUFS',lu,'TP',tp,'crest %.1f'%(20*np.log10(np.abs(m).max()/m.std())),'dc %.5f'%m.mean(),'side/mid %.2f lowside %.3f'%(S[:e].std()/m.std(),lo),[round(float(10*np.log10(X[(f>=a)&(f<b)].sum()/X.sum())),1) for a,b in B])
    a=ax[i,0]; a.specgram(y.mean(0)+1e-9,NFFT=4096,Fs=SR,noverlap=2048,cmap='magma',vmin=-130,vmax=-30); a.set_yscale('log'); a.set_ylim(30,20000); a.set_title(k); a.set_xticks(np.arange(0,y.shape[1]/SR,1.6))
plt.tight_layout(); plt.savefig('/tmp/spec.png',dpi=55)
