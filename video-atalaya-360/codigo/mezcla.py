import numpy as np,soundfile as sf,json,subprocess
from scipy.signal import butter,sosfilt
sr=48000;D=json.load(open('cams.json'))['dur'];O={};t=0
for k in D:O[k]=t;t+=D[k]
n=int(t*sr);V=np.zeros(n);F=np.zeros((n,2));r=np.random.default_rng(1)
INI=dict(S1=1.0,S2=.5,S3=.6,S4=.7,S5=.7,S6=.7,S7=.6,S8=.8,S9=1.6)
for i,k in enumerate(D):
    v,_=sf.read(f'voz/out/voz-{i}.wav');v=v if v.ndim==1 else v[:,0];a=int((O[k]+INI[k])*sr);V[a:a+len(v)]+=v[:n-a]
def lp(x,c,b='low'):return sosfilt(butter(2,c,b,fs=sr,output='sos'),x)
def add(x,t,g,p=0):
    a=int(t*sr);x=x[:n-a];F[a:a+len(x),0]+=x*g*(1-p)/1;F[a:a+len(x),1]+=x*g*(1+p)/1
N=lambda d:r.normal(size=int(d*sr))
amb=lp(N(t),160);amb/=np.abs(amb).max();e=np.ones(n);e[int(O['S5']*sr):int(O['S6']*sr)]=.2;add(amb*e,0,.05)
w=lp(N(D['S9']+D['S8']),[250,900],'band');T=np.arange(len(w))/sr;w*=(.6+.4*np.sin(T*.9))*np.clip(T/2,0,1);add(w/np.abs(w).max(),O['S8'],.05)
for j in range(4):x=lp(N(.25),[1800,7000],'band')*np.sin(np.linspace(0,np.pi,int(.25*sr)))**2;add(x/np.abs(x).max(),O['S2']+[.2,1.9,3.4,4.5][j],.05,.3)
# puertas del corredor
import planos_t as P
last=None
for y in range(0,60,3):
    tt=P.cruce(2.0*y)
    if tt is None:continue
    x=lp(N(.5),[300,1600],'band')*np.sin(np.linspace(0,np.pi,int(.5*sr)))**3;add(x/np.abs(x).max(),max(0,O['S5']+tt-.25),.085,.5*(-1)**y)
for x0 in np.linspace(3.7,5.5,14):x=np.exp(-np.arange(int(.03*sr))/sr*260)*np.sin(2*np.pi*2100*np.arange(int(.03*sr))/sr);add(x,O['S6']+x0,.09,.2)
q=np.arange(int(1.4*sr))/sr;x=(np.sin(2*np.pi*587*q)+.6*np.sin(2*np.pi*880*q)+.3*np.sin(2*np.pi*1174*q))*np.exp(-q*3.2);add(x,O['S6']+5.6,.07)
for j in range(4):x=(np.sin(2*np.pi*[294,440,587,740][j]*q))*np.exp(-q*3);add(x,O['S7']+.4+.45*j,.09,.5-.33*j)
M,_=sf.read('voz/musica.wav');M=M[:n]
env=np.sqrt(sosfilt(butter(1,5,fs=sr,output='sos'),V**2).clip(0));duck=1-.58*np.clip(env/.05,0,1);duck=sosfilt(butter(1,2.5,fs=sr,output='sos'),duck-1)+1
S=np.stack([V,V],1)*1.0+M*duck[:,None]*.46+F*1.0;S*=np.clip((t-np.arange(n)/sr)/1.2,0,1)[:,None]
sf.write('voz/mix0.wav',S/max(1,np.abs(S).max()*1.02),sr)
e=subprocess.run('ffmpeg -i voz/mix0.wav -af ebur128 -f null -',shell=True,capture_output=True,text=True).stderr;I=float(e.split('Integrated loudness:')[-1].split('I:')[1].split('LUFS')[0]);subprocess.run(f'ffmpeg -v error -y -i voz/mix0.wav -af volume={-15.5-I}dB,alimiter=limit=0.87:level=disabled -ar 48000 voz/mezcla.wav',shell=True,check=True);print('total',t)
