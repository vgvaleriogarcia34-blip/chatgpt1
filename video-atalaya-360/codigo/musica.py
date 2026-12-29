import numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve
sr=48000;D=63.0;n=int(sr*D);L=np.zeros(n);R=np.zeros(n);rng=np.random.default_rng(3)
IGN=14.3;C=[0,5.6,10.8,17.2,24.6,31.4,39.4,46.4,53.0,62.5]
def f(m):return 440*2**((m-69)/12)
def add(x,t,g=1,p=0):
    i=int(t*sr);x=x[:max(0,n-i)];L[i:i+len(x)]+=x*g*np.cos((p+1)*np.pi/4)*1.4;R[i:i+len(x)]+=x*g*np.sin((p+1)*np.pi/4)*1.4
def lp(x,c,b='low',o=2):return sosfilt(butter(o,c,b,fs=sr,output='sos'),x)
def pad(m,d,cut=900,a=1.5,r=2):
    t=np.arange(int((d+r)*sr))/sr;x=0
    for k in range(5):
        fr=f(m)*(1+(k-2)*.0022);ph=rng.random();x=x+2*((t*fr+ph)%1)-1
    e=np.clip(t/a,0,1)*np.clip((d+r-t)/r,0,1);return lp(x/5*e,cut)
def sub(m,d):
    t=np.arange(int(d*sr))/sr;return np.sin(2*np.pi*f(m)*t)*np.clip(t/.4,0,1)*np.clip((d-t)/.6,0,1)
def pluck(m,d=1.6,b=1):
    t=np.arange(int(d*sr))/sr;return sum(np.sin(2*np.pi*f(m)*k*t)*np.exp(-t*(3+2.2*k))/k**1.5 for k in range(1,1+int(6*b)))*np.clip(t/.004,0,1)
def boom(g=1):
    t=np.arange(int(3.2*sr))/sr;return np.sin(2*np.pi*(38*t+26*(1-np.exp(-t*9))/9*4))*np.exp(-t*1.7)+.25*lp(rng.normal(size=len(t)),240)*np.exp(-t*5)
def riser(d):
    t=np.arange(int(d*sr))/sr;x=rng.normal(size=len(t));y=np.zeros_like(x);h=int(.05*sr)
    s=lp(x,[300,900],'band')*(1-t/d)+lp(x,[1500,6000],'band')*(t/d);return s*(t/d)**2.4+.25*np.sin(2*np.pi*(110*t+220*t**3/(3*d*d)))*(t/d)**2
def kick():
    t=np.arange(int(.4*sr))/sr;return np.sin(2*np.pi*(46*t+9*(1-np.exp(-t*32))/3.2))*np.exp(-t*10)
def hat():
    t=np.arange(int(.07*sr))/sr;return lp(rng.normal(size=len(t)),7000,'high')*np.exp(-t*70)
# acto 1: tension en re menor
for m in(38,45,50):add(pad(m,IGN-1,420,3,1.2),0,.17,(m%3-1)*.4)
add(sub(26,IGN-.4),0,.22)
for i,t in enumerate(np.arange(1.0,IGN-1.2,1.0)):add(kick(),t,.18);add(pluck([62,65,64,57][i%4],2,.5),t+.5,.045,.3*(-1)**i)
for t in np.arange(5.6,10.7,.5):add(hat(),t,.05,.5)   # reloj
add(riser(3.4),IGN-3.4,.34);add(boom(),IGN,.75)
# acto 2: compas 96 bpm, 2.5 s por compas ; Bb F C Dm -> luego D mayor
ch=[(34,[58,62,65,70]),(41,[57,60,65,69]),(36,[55,60,64,67]),(38,[57,62,65,69])]
b=60/96;t0=IGN;k=0
while t0+k*4*b<53.0-.01:
    t=t0+k*4*b;d=min(4*b,53-t);root,ns=ch[k%4];inten=min(1,.45+k*.05)
    for j,m in enumerate(ns):add(pad(m,d,900+1500*inten,.5,1.2),t,.075*inten+.03,(j-1.5)*.45)
    add(sub(root,d),t,.26);add(lp(pad(root+12,d,700,.05,.3),500),t,.12)
    for s in range(int(d/(b/2))):
        m=ns[[0,2,1,3,2,1,3,2][s%8]]+12;add(pluck(m,1.4,.8),t+s*b/2,.075*inten,.6*np.sin(s*1.3))
        if t>24.5:add(hat(),t+s*b/2,.045*(1+(s%2)),-.3)
    if t>17:
        for s in range(int(d/b)):add(kick(),t+s*b,.3*inten)
    k+=1
for t in C[4:8]:add(boom(),t,.4)
for t in(24.6,46.4,53.0):add(riser(1.8),t-1.8,.16)
# final: re mayor abierto
add(boom(),53.0,.8)
for j,m in enumerate([38,45,50,57,62,66,69,74]):add(pad(m,7.4,2200,.25,2.6),53.0,.085,(j-3.5)*.22)
add(sub(26,9.4),53,.26)
for s,m in enumerate([74,78,81,86,81,78,74,69,74,78,81,86]):add(pluck(m,2.4),53.6+s*b/2*1.5,.06,.5*(-1)**s)
# reverberacion
t=np.arange(int(2.8*sr))/sr;ir=lambda:lp(rng.normal(size=len(t))*np.exp(-t*2.3),5200);
mix=[]
for x in(L,R):
    w=fftconvolve(x,ir())[:n];w/=np.abs(w).max()+1e-9;mix.append(x+w*np.abs(x).max()*.28)
S=np.stack(mix,1);S*=np.clip((D-np.arange(n)/sr)/1.6,0,1)[:,None]**1.4;S=np.tanh(S/np.abs(S).max()*1.5)*.8
sf.write('voz/musica.wav',S,sr);print('ok')
