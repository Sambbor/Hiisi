// Hot loops for the HIISI synth. gcc -O3 -march=native -ffast-math -shared -fPIC dsp.c -o dsp.so -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
static inline double blep(double t,double dt){ if(t<dt){t/=dt;return t+t-t*t-1.;} if(t>1.-dt){t=(t-1.)/dt;return t*t+t+t+1.;} return 0.; }
// nv detuned saws following freq[], constant-power panned
void supersaw(int n,double sr,const double*f,const double*amp,int nv,const double*ratio,const double*gain,const double*pan,double*ph,double*L,double*R){
  for(int v=0;v<nv;v++){ double p=ph[v],gl=gain[v]*cos((pan[v]+1)*M_PI/4),gr=gain[v]*sin((pan[v]+1)*M_PI/4),r=ratio[v]/sr;
    for(int i=0;i<n;i++){ double dt=f[i]*r; p+=dt; if(p>=1.)p-=1.; double a=amp[i]; if(a>0){ double s=(2.*p-1.-blep(p,dt))*a; L[i]+=s*gl; R[i]+=s*gr; } } ph[v]=p; } }
// TPT state variable filter with per-sample cutoff. mode 0 lp 1 bp(unity peak) 2 hp 3 peak-boost (x + g*bp)
void svf(int n,double sr,const double*x,const double*fc,double q,int mode,double g,double*y){
  double a=0,b=0,k=1./q; for(int i=0;i<n;i++){ double f=fc[i]; if(f>sr*.45)f=sr*.45; double w=tan(M_PI*f/sr),d=1./(1.+w*(w+k)); double hp=(x[i]-(w+k)*a-b)*d,bp=w*hp+a,lp=w*bp+b; a=w*hp+bp; b=w*bp+lp;
    y[i]= mode==0?lp: mode==1?bp*k: mode==2?hp: x[i]+g*bp*k; } }
// stereo look-ahead peak limiter
void limiter(int n,double*L,double*R,double thr,int look,double rel){
  double*g=malloc(sizeof(double)*(n+look)); for(int i=0;i<n;i++){ double p=fabs(L[i]),q=fabs(R[i]); if(q>p)p=q; g[i]=p>thr?thr/p:1.; } for(int i=n;i<n+look;i++)g[i]=1.;
  int*dq=malloc(sizeof(int)*(n+look)); int h=0,t=0; double*m=malloc(sizeof(double)*n);
  for(int i=0;i<n+look;i++){ while(t>h&&g[dq[t-1]]>=g[i])t--; dq[t++]=i; int s=i-look; if(s>=0){ while(dq[h]<s)h++; m[s]=g[dq[h]]; } }
  double c=1.; for(int i=0;i<n;i++){ c = m[i]<c? m[i] : c+(1.-c)*rel; if(c>m[i])c=m[i]; m[i]=c; }
  double sum=look*m[0]; double*o=malloc(sizeof(double)*n); for(int i=0;i<n;i++){ sum+=m[i]-(i>=look?m[i-look]:m[0]); o[i]=sum/look; }
  for(int i=0;i<n;i++){ L[i]*=o[i]; R[i]*=o[i]; } free(g);free(dq);free(m);free(o); }
