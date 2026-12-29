# comp.py plano inicio fin [salida]  : reproyeccion + hologramas + acabado
import sys,os,json,math,glob;os.environ["OPENCV_IO_ENABLE_OPENEXR"]="1"
import numpy as np,cv2,OpenEXR,PyOpenColorIO as O
from PIL import Image,ImageDraw,ImageFont
cv2.setNumThreads(1)
W,H=1920,804;J=json.load(open('cams.json'));DUR=J['dur'];OFF={};t=0
for k in DUR:OFF[k]=t;t+=DUR[k]
LIMA=np.array([.50,.92,.05]);ROJO=np.array([1,.07,.03]);HIELO=np.array([.55,.75,1.]);AZUL=np.array([.08,.32,1.]);AMB=np.array([1,.45,.06]);BL=np.array([1,1,.95])
ESC=[HIELO*.7,AZUL,LIMA,AMB,ROJO]
def E(a):a=min(1,max(0,a));return a*a*(3-2*a)
def ram(t,a,b):return E((t-a)/(b-a))
class Cam:
    def __init__(s,k,i):c=J['cams'][k][i];s.m=np.array(c['m']);s.f=c['f'];s.pos=np.linalg.inv(s.m)[:3,3];s.R=s.m[:3,:3]
    def pj(s,P):
        P=np.asarray(P,float);q=P@s.R.T+s.m[:3,3];d=-q[...,2];dd=np.where(d<.02,np.nan,d)
        return np.stack([W/2+s.f*q[...,0]/dd,H/2-s.f*q[...,1]/dd],-1),d
_f={}
def font(n,sz,wg=None):
    k=(n,sz,wg)
    if k not in _f:
        f=ImageFont.truetype(f'fonts/{n}.ttf',sz)
        if wg:
            ax=f.get_variation_axes();f.set_variation_by_axes([100,wg] if n=='Archivo' and 'idth' in str(ax[0].get('name')) else ([wg,100] if len(ax)>1 else [wg]))
        _f[k]=f
    return _f[k]
_t={}
def timg(s,f,tr=0):
    k=(s,id(f),tr)
    if k not in _t:
        w=int(sum(f.getlength(c)+tr for c in s))+20;a,d=f.getmetrics();im=Image.new('L',(w,a+d+10));dr=ImageDraw.Draw(im);x=10
        if tr==0:dr.text((10,5),s,font=f,fill=255)
        else:
            for c in s:dr.text((x,5),c,font=f,fill=255);x+=f.getlength(c)+tr
        _t[k]=np.asarray(im).copy()
    return _t[k]
class Holo:
    """capa aditiva en espacio 3D, con prueba de profundidad y reflejo plano"""
    def __init__(s,cam,P,sky,ref_z=None,ref_mask=None,ref=.3,blur=4):
        s.c=cam;s.D=np.where(sky,1e9,-( (P@cam.R.T)[...,2]+cam.m[2,3])).astype(np.float32);s.L=np.zeros((H,W,3),np.float32);s.rz=ref_z;s.rm=ref_mask;s.r=ref;s.RL=np.zeros((H,W,3),np.float32);s.blur=blur
    def _ln(s,P,th):
        m=np.zeros((H,W),np.uint8);p,d=s.c.pj(P);ok=np.isfinite(p).all(-1)&(np.abs(p)<12000).all(-1)
        for a in range(len(p)):
            seg=p[a][ok[a]] if p.ndim==3 else None
            if seg is not None and len(seg)>1:cv2.polylines(m,[np.round(seg*16).astype(np.int32)],False,255,th,cv2.LINE_AA,4)
        return m,np.nanmedian(d)
    def put(s,m,d,col,a,off=0):
        x=m.astype(np.float32)/255*a;s.L+=(x*(s.D>d-off))[...,None]*col.astype(np.float32)
    def lines(s,P,col,a=1,th=2,off=.02,refl=True):
        P=np.asarray(P,float)
        if a<=0 or len(P)==0:return
        if P.ndim==2:P=P[None]
        m,d=s._ln(P,th);s.put(m,d,col,a,off)
        if s.rz is not None and refl:
            Q=P.copy();Q[...,2]=2*s.rz-Q[...,2];m,d=s._ln(Q,th);s.RL+=(m.astype(np.float32)/255*a)[...,None]*col.astype(np.float32)
    def pts(s,P,col,a,r=2,off=.02,refl=True):
        P=np.asarray(P,float);a=np.broadcast_to(a,(len(P),))
        for z in((0,1) if s.rz is not None and refl else (0,)):
            Q=P.copy()
            if z:Q[:,2]=2*s.rz-Q[:,2]
            p,d=s.c.pj(Q);m=np.zeros((H,W),np.float32);X=np.round(p);ok=np.isfinite(X).all(1);ok&=(np.nan_to_num(X[:,0],nan=-1)>=2)&(np.nan_to_num(X[:,0],nan=-1)<W-2)&(np.nan_to_num(X[:,1],nan=-1)>=2)&(np.nan_to_num(X[:,1],nan=-1)<H-2)
            x=X[ok].astype(int);dd=d[ok];aa=a[ok]
            if not z:aa=aa*(s.D[x[:,1],x[:,0]]>dd-off)
            np.add.at(m,(x[:,1],x[:,0]),aa);m=cv2.GaussianBlur(m,(0,0),r*.5)*(r*r*1.6)
            m=np.minimum(m,1.6)
            if z:s.RL+=m[...,None]*col.astype(np.float32)
            else:s.L+=m[...,None]*col.astype(np.float32)
    def poly(s,P,col,a,off=.02,refl=True):
        """lista de poligonos (n,k,3) rellenos"""
        P=np.asarray(P,float)
        for z in((0,1) if s.rz is not None and refl else (0,)):
            Q=P.copy()
            if z:Q[...,2]=2*s.rz-Q[...,2]
            p,d=s.c.pj(Q);m=np.zeros((H,W),np.uint8)
            for q in p:
                if np.isfinite(q).all() and (np.abs(q)<12000).all():cv2.fillPoly(m,[np.round(q*16).astype(np.int32)],255,cv2.LINE_AA,4)
            if z:s.RL+=(m/255*a)[...,None].astype(np.float32)*col.astype(np.float32)
            else:s.put(m,np.nanmedian(d),col,a,off)
    def text(s,txt,c,rt,up,h,col,a=1,f=None,anchor=.5,tr=0,off=.05,refl=True):
        if a<=0:return
        im=timg(txt,f or font('Archivo',90,700),tr);hh,ww=im.shape;rt=np.array(rt,float);up=np.array(up,float);w=h*ww/hh;c=np.array(c,float)-rt*w*anchor
        for z in((0,1) if s.rz is not None and refl else (0,)):
            q=np.array([c+up*h,c+rt*w+up*h,c+rt*w,c])
            if z:q[:,2]=2*s.rz-q[:,2]
            p,d=s.c.pj(q)
            if not np.isfinite(p).all():return
            M=cv2.getPerspectiveTransform(np.float32([[0,0],[ww,0],[ww,hh],[0,hh]]),np.float32(p));m=cv2.warpPerspective(im,M,(W,H),flags=cv2.INTER_AREA)
            if z:s.RL+=(m/255*a)[...,None].astype(np.float32)*col.astype(np.float32)
            else:s.put(m,d.mean(),col,a,off)
    def out(s,g=1):
        L=s.L
        if s.rz is not None:L=L+cv2.GaussianBlur(s.RL,(0,0),s.blur*.6,sigmaY=s.blur*1.6)*s.rm[...,None]*s.r
        return L*g
def ring(r,c=(0,1.2,.95),n=181,a0=0,a1=2*math.pi):
    a=np.linspace(a0,a1,n);return np.stack([c[0]+r*np.cos(a),c[1]+r*np.sin(a),np.full(n,c[2])],-1)
def ticks(r0,r1,n,c=(0,1.2,.95),rot=0,every=1):
    a=np.arange(0,n,every)/n*2*math.pi+rot;f=lambda r:np.stack([c[0]+r*np.cos(a),c[1]+r*np.sin(a),np.full(len(a),c[2])],-1);return np.stack([f(r0),f(r1)],1)
rng=np.random.default_rng(7)
def caja(u,x):
    """liquidez a 60 meses en miles de euros (caso de ejemplo): x=0 sin corregir, x=1 con palancas"""
    m=u*60;s0=420-705*np.exp(-((m-16)/7.5)**2)-160*(1-np.exp(-m/9))*np.exp(-((m-16)/20)**2)*0+480*np.clip((m-20)/40,0,1)**1.2-0*m
    s1=420-349*np.exp(-((m-15)/9)**2)+1780*np.clip((m-14)/46,0,1)**1.35
    return s0*(1-x)+s1*x
def curvas(u):
    b=.12+.10*np.sin(u*9)*np.exp(-u)-.16*np.exp(-((u-.27)/.08)**2)
    return [b+g*u**1.25+.02*np.sin(u*17+j) for j,g in enumerate((.62,.44,.28,.10,-.10))]
# ------------------------------------------------------------ hologramas por plano
def nucleo(h,t,k,g):
    """el modelo de la empresa sobre la mesa"""
    OL,OP,OY=h.lines,h.pts,h.poly
    class _:pass
    hh_=h;h=_();h.c=hh_.c;h.lines=lambda *a,**k:OL(*a,**{**k,'off':1.0});h.pts=lambda *a,**k:OP(*a,**{**k,'off':1.0});h.poly=lambda *a,**k:OY(*a,**{**k,'off':1.0})
    c=(0,1.2,.952);rot=t*.12
    for r,a,th in((.80,.9,2),(.78,.25,1),(.62,.4,1),(.44,.3,1)):h.lines(ring(r*g,c),LIMA,a,th)
    h.lines(ticks(.80*g,.845*g,180,c,rot),LIMA,.55,1);h.lines(ticks(.80*g,.89*g,12,c,rot),BL,.8,2)
    h.lines([ring(.93*g,c,60,rot*-2+q*2.09,rot*-2+q*2.09+1.2) for q in range(3)],LIMA,.8,3)
    # 60 columnas = 60 meses
    a=np.arange(60)/60*2*math.pi+rot;v=caja(np.arange(60)/59,1)/2200;x=c[0]+.70*g*np.cos(a);y=c[1]+.70*g*np.sin(a);hh=(.05+.42*np.clip(v,0,1))*np.clip(g*1.3-np.arange(60)/200,0,1)*(1+.04*np.sin(t*2+np.arange(60)))
    da=.036;pol=[]
    for i in range(60):
        dx,dy=-math.sin(a[i])*da/2,math.cos(a[i])*da/2;pol.append([(x[i]-dx,y[i]-dy,c[2]),(x[i]+dx,y[i]+dy,c[2]),(x[i]+dx,y[i]+dy,c[2]+hh[i]),(x[i]-dx,y[i]-dy,c[2]+hh[i])])
    pol=np.array(pol);h.poly(pol,LIMA,.12 if k=='S3' else .2);h.lines(pol[:,2:4],LIMA,1,2);h.lines(pol[:,[1,2]],LIMA,.28,1)
    # esfera central de datos
    n=900;i=np.arange(n);ph=np.arccos(1-2*(i+.5)/n);th=i*2.39996+t*.35;R=.235*g*(1+.10*np.sin(ph*5+t*1.7)*np.sin(th*3-t));cz=c[2]+.52
    S=np.stack([c[0]+R*np.sin(ph)*np.cos(th),c[1]+R*np.sin(ph)*np.sin(th),cz+R*np.cos(ph)],-1);h.pts(S,LIMA,.55*g,2,off=.4)
    for q in range(5):
        aa=np.linspace(0,2*math.pi,90);inc=.5+q*.45+t*.1;rr=(.30+.03*q)*g;o=np.stack([rr*np.cos(aa),rr*np.sin(aa)*math.cos(inc),rr*np.sin(aa)*math.sin(inc)],-1)+[c[0],c[1],cz];h.lines(o,ESC[q],.6,1,off=.4)
        s=o[int((t*22+q*17)%90)];h.pts([s],BL,1.5,5,off=.4)
    # datos que entran
    n=520;sd=np.arange(n);u=((sd*.618+t*.33)%1);a0=sd*2.39996;r=(1.75*(1-u)**1.3+.16);z=c[2]+.015+.5*u**3+.02*np.sin(sd)
    Q=np.stack([c[0]+r*np.cos(a0+u*1.6)*.92,c[1]+r*np.sin(a0+u*1.6)*.45,z],-1);h.pts(Q,HIELO,.7*g*np.sin(np.pi*u),2,off=.1)
def S1(h,t):pass
def S2(h,t):pass
def S3(h,t):
    ti=t-3.5
    if ti<-.9:return
    c=(0,1.2,.952)
    if ti<0:h.pts([c],LIMA,1.6*ram(ti,-.9,0),7);h.lines([[c,(0,1.2,.952+.02)]],LIMA,1,2);return
    g=1-math.exp(-ti*2.3);nucleo(h,t,'S3',g)
    for q in range(3):
        r=(ti-.12*q)*1.6
        if 0<r<1.0:h.lines(ring(r*.84,c),LIMA,2*(1-r),3,off=1)
    n=700;s=np.arange(n);a=s*2.39996;v=.4+1.3*((s*.7548)%1);r=v*(1-math.exp(-ti*1.8))*.62;z=.95+v*.95*(1-math.exp(-ti*1.6))-.12*ti*ti*v
    h.pts(np.stack([r*np.cos(a),1.2+r*np.sin(a),np.maximum(z,.955)],-1),LIMA,1.3*math.exp(-ti*1.1),2,off=1)
def etiqueta(h,P,txt,col,a,rt,up,sz=.062):
    P=np.array(P,float);Q=P+np.array(up)*.13;h.lines([[P,Q]],col,a*.7,1,refl=False);h.pts([P],col,1.2*a,5,refl=False);h.text(txt,Q+np.array(up)*.012,rt,up,sz,BL,a,font('Mono',60),.5,6,refl=False)
def S4(h,t):
    nucleo(h,t+6.4,'S4',1);rt=h.c.R[0]*[1,1,0];rt/=np.linalg.norm(rt);up=(0,0,1)
    for j,(x,an) in enumerate((('VENTAS',.5),('COBROS',1.7),('CAJA',2.9),('EQUIPO',4.4),('CLIENTES',5.6))):
        an=an+.12*(t+6.4);etiqueta(h,(1.12*math.cos(an),1.2+.8*math.sin(an),1.36+.16*(j%2)),x,LIMA,ram(t,1.0+.35*j,1.5+.35*j),rt,up)
    # el futuro se despliega hacia la ciudad
    g=ram(t,3.4,6.6)
    if g>0:
        u=np.linspace(0,1,160)*g
        for j,z in enumerate(curvas(u)):
            X=(j-2)*(-1)*(.10+1.9*u);Y=1.2+.2+22*u**1.5;h.lines(np.stack([X,Y,1.42+z*(1+4*u)],-1),ESC[j],1.2 if j==2 else .7,3 if j==2 else 2,off=3,refl=False)
def S5(h,t):
    cy=h.c.pos[1];y=np.arange(max(0,cy+1.1),119,.5);u=y/118;cv=curvas(u)
    cols=[HIELO*.8,AZUL*1.1,LIMA,AMB,ROJO]
    for j,z in enumerate(cv):
        X=(j-2)*(.62+.45*u);Z=.72+z*2.9;nf=0
        P=np.stack([X,y,Z],-1);h.lines(P,cols[j],.85,4 if j==2 else 3,off=200);
        w=.10;q=np.stack([np.stack([X-w,y,Z],-1)[:-1],np.stack([X+w,y,Z],-1)[:-1],np.stack([X+w,y,Z],-1)[1:],np.stack([X-w,y,Z],-1)[1:]],1);h.poly(q[:80],cols[j],.13,off=200)
        s=(np.arange(40)*3.1+t*26)%118;ok=s>cy+1;s=s[ok];zz=np.interp(s/118,u,z) if len(s) else s
        if len(s):h.pts(np.stack([(j-2)*(.62+.45*s/118),s,.72+zz*2.9],-1),BL,.9,4,off=200)
    for m in (6,16,24,36,48,60):
        yy=2.0*(m-1)
        if yy>cy+3:
            a=ram(48-(yy-cy),0,22)*ram(yy-cy,3,6);cr=ROJO if m==16 else LIMA
            h.text(f'MES {m}',(0,yy,3.52),(1,0,0),(0,0,1),.52,cr*1.0 if m==16 else BL*.7,.9*a,font('Archivo',110,800),.5,4,off=.5)
def S6(h,t):
    x=(J['lever'][min(191,int(round(t*24)))])/.34;u=np.linspace(0,.6,140);k=.36/1365
    X=lambda u:-.25+1.70*u/.6;yb=2.3;z0=.985;Z=z0+caja(u,x)*k;P=np.stack([X(u),np.full(140,yb),Z],-1);g=ram(t,.0,1.3);n=max(2,int(140*g))
    vmin=caja(u,x).min();mal=1-ram(x,.35,.8);col=ROJO*mal+LIMA*(1-mal)
    h.lines([[(-.25,yb,z0),(1.45,yb,z0)]],HIELO,.55*g,1,off=3,refl=False);h.lines(np.stack([np.stack([X(np.arange(0,37,3)/60),np.full(13,yb),np.full(13,z0-.009)],-1),np.stack([X(np.arange(0,37,3)/60),np.full(13,yb),np.full(13,z0+.009)],-1)],1),HIELO,.5*g,1,off=3,refl=False)
    q=np.stack([P[:-1],P[1:],P[1:]*[1,1,0]+[0,0,z0],P[:-1]*[1,1,0]+[0,0,z0]],1)[:n-1];neg=caja(u,x)[:n-1]<0
    if (~neg).any():h.poly(q[~neg],LIMA*(1-mal*.6)+HIELO*mal*.3,.13,off=3,refl=False)
    if neg.any():h.poly(q[neg],ROJO,.45,off=3,refl=False)
    h.lines(P[:n],col*.75+HIELO*.25*mal,1.35,4,off=3,refl=False)
    if x>.02:
        P0=np.stack([X(u),np.full(140,yb),z0+caja(u,0)*k],-1);h.lines([P0[i:i+3] for i in range(0,137,6)],ROJO,.35,1,off=3,refl=False)
    i=int(np.argmin(caja(u,x)[:100]));a=ram(t,1.1,1.6);p=P[i];h.lines([ring(.02,(0,0,0),30)[:,[0,2,1]]+p],col,1.3*a,2,off=3,refl=False)
    rt=(1,0,0);h.text('MES 16',(p[0]+.05,yb,p[2]-.06),rt,(0,0,1),.055,BL*.8,a*.9,font('Mono',60),0,5,off=3,refl=False)
    # la palanca emite un hilo de luz hacia la curva
    kx=-.17+.34*x;L=np.array([kx,.905,1.012]);uu=np.linspace(0,1,50)[:,None];B=(1-uu)**2*L+2*uu*(1-uu)*np.array([kx,1.4,1.0])+uu**2*p;ac=ram(t,3.2,3.8)*(1-.6*ram(t,6,7));h.lines(B,LIMA,.6*ac,1,off=3,refl=False);s=((np.arange(10)/10+t*.6)%1);h.pts(np.stack([np.interp(s,uu[:,0],B[:,j]) for j in range(3)],-1),LIMA,ac,3,off=3,refl=False)
def S7(h,t):
    N=np.array([0,.45,1.02])
    for j,(x,y,z,r) in enumerate(J['mundos']):
        c=np.array([x,y,z]);a=ram(t,.3+.45*j,1.0+.45*j);aa=np.linspace(0,2*math.pi,100);col=[LIMA,AZUL,AMB,BL*.8][j]
        for q,(rr,inc) in enumerate(((1.35,.35),(1.5,-.5))):
            inc+=.1*math.sin(t*.5+j);o=np.stack([rr*r*np.cos(aa),rr*r*np.sin(aa)*math.cos(inc),rr*r*np.sin(aa)*math.sin(inc)],-1)+c
            h.lines([o[i:i+2] for i in range(int(99*a))],col,.9-.4*q,2-q,off=-.02);s=o[int((t*14*(1-2*q)+j*23)%100)];h.pts([s],BL,1.4*a,5,off=0)
        nx=np.array(J['mundos'][(j+1)%4][:3]);u=np.linspace(0,1,60)[:,None];mid=(c+nx)/2+[0,-.1,.18];B=(1-u)**2*c+2*u*(1-u)*mid+u*u*nx
        if j in(0,1,2):h.lines(B[9:-9],HIELO,.5*ram(t,2.2,3.2),1,off=.02)
        c0=c-[0,0,r*1.03];B=(1-u)**2*c0+2*u*(1-u)*np.array([x*.7,1.0,1.0])+u*u*np.array([0,1.2,.952]);h.lines(B,col,.45*a,1,off=.02);s=(np.arange(7)/7+t*.28)%1;h.pts(np.stack([np.interp(s,u[:,0],B[:,i]) for i in range(3)],-1),col,1.1*a,3)
        rt=h.c.R[0];h.text(['INVERSIÓN','ESTRATEGIA','PERSONAS','AUDITORÍA'][j],c-np.array([0,0,1])*(r+.17),rt,(0,0,1),.085,BL,.62*ram(t,.6+.45*j,1.2+.45*j),font('Archivo',90,700),.5,8,off=.3,refl=False)
    c=(0,1.2,.952);h.lines(ring(.8,c),LIMA,.8,2,off=1);h.lines(ticks(.8,.84,120,c,t*.12),LIMA,.5,1,off=1);h.lines([ring(1.0,c,60,-t*.3+q*2.09,-t*.3+q*2.09+1.1) for q in range(3)],LIMA,.8,2,off=1)
def S8(h,t):
    g=ram(t,.4,4.6);u=np.linspace(0,1,200)*g;y=7.5;X=-4.5+10.5*u;Z=1.52+.95*u**2.2+.10*np.sin(u*7)-.16*np.exp(-((u-.27)/.07)**2)
    P=np.stack([X,np.full(200,y),Z],-1);h.lines(P,LIMA*.9,1.5,4,off=1);h.pts([P[-1]],BL,2.2,8,off=1)
    m=np.arange(0,60)/60;m=m[m<g];Xm=-4.5+10.5*m;Zm=np.interp(m,u,Z);h.lines(np.stack([np.stack([Xm,np.full(len(m),y),Zm-.03],-1),np.stack([Xm,np.full(len(m),y),Zm+.03],-1)],1) if len(m) else [],LIMA,.8,1,off=1)
    for m,tx in((16,'MES 16'),(36,'MES 36'),(60,'MES 60')):
        if m/60<=g:
            xx=-4.5+10.5*m/60;zz=np.interp(m/60,u,Z);h.text(tx,(xx,y,zz+.12),(1,0,0),(0,0,1),.13,BL,.95*ram(g*60,m,m+3),font('Mono',70),.5 if m<60 else 1,5,off=1)
def S9(h,t):
    c=np.array([0,1.2,1.85]);n=1100;i=np.arange(n);ph=np.arccos(1-2*(i+.5)/n);th=i*2.39996+t*.35;R=.55*(1+.06*np.sin(ph*5+t*1.7)*np.sin(th*3-t))
    h.pts(c+np.stack([R*np.sin(ph)*np.cos(th),R*np.sin(ph)*np.sin(th),R*np.cos(ph)],-1),LIMA,.55,1,off=.8)
    for q in range(5):
        aa=np.linspace(0,2*math.pi,90);inc=.5+q*.45+t*.1;rr=.66+.07*q;h.lines(np.stack([rr*np.cos(aa),rr*np.sin(aa)*math.cos(inc),rr*np.sin(aa)*math.sin(inc)],-1)+c,ESC[q],.8,1,off=.9)
    for q in range(5):
        r=((t*.16+q/5)%1);R=9+75*r;h.lines(ring(R,(0,0,1.8),240),LIMA,1.1*(1-r)**1.3*min(1,r*8)*ram(t,0,1),3 if r<.4 else 2,off=0)
    h.lines(ticks(12,12.6,180,(0,0,1.8),t*.05),LIMA,.5,1);n=220;s=np.arange(n);a=s*2.39996+t*.05;r=12+58*((s*.618)%1);h.pts(np.stack([r*np.cos(a),r*np.sin(a),1.8+6*np.sin(s*1.7)],-1),LIMA,.5*(.5+.5*np.sin(t*2+s)),3)
# ------------------------------------------------------------ rotulos y subtitulos
SUB={'S1':[(1.0,4.9,'Cada día, un empresario toma decisiones que no se pueden deshacer.')],
'S2':[(.5,4.6,'Y casi siempre las toma con papeles que solo cuentan lo que ya pasó.')],
'S3':[(.6,3.5,'¿Y si pudiera ver lo que todavía no ha ocurrido?')],
'S4':[(.7,3.6,'Atalaya 360° convierte los datos de su empresa'),(3.6,6.6,'en un futuro que se puede recorrer.')],
'S5':[(.7,2.65,'Sesenta meses por delante.'),(2.65,4.8,'Cinco escenarios a la vez.')],
'S6':[(.7,3.0,'El mes en que puede faltar caja.'),(3.0,5.3,'Y la palanca que cambia el rumbo.')],
'S7':[(.6,3.75,'Inversión, estrategia, personas y auditoría.'),(3.75,6.2,'Toda la empresa, en una sola mirada.')],
'S8':[(.8,3.0,'Decidir ya no es adivinar.'),(3.0,5.2,'Es haber estado allí antes.')],'S9':[]}
def rot(img,txt,x,y,f,col,a,anc=0,tr=0,sh=.55):
    if a<=.003:return
    m=timg(txt,f,tr);h,w=m.shape;x=int(x-w*anc);y=int(y)
    X0,Y0,X1,Y1=max(0,x),max(0,y),min(1920,x+w),min(1080,y+h);mm=np.zeros((1080,1920),np.float32);mm[Y0:Y1,X0:X1]=m[Y0-y:Y1-y,X0-x:X1-x]/255.
    if sh:
        s=cv2.GaussianBlur(mm,(0,0),9)*1.5;img*=(1-np.clip(s,0,1)*sh*a)[...,None]
    img[:]=img*(1-mm[...,None]*a)+mm[...,None]*a*np.array(col,np.float32)
def fade(t,a,b,d=.3):return ram(t,a,a+d)*(1-ram(t,b-d,b))
def rotulos(img,k,t):
    for a,b,s in SUB[k]:rot(img,s,960,982,font('Franklin',34,500),(.95,.94,.92),fade(t,a,b,.18),.5,0,0)
    lm=(.79,.95,.30);bl=(.96,.95,.93);A=font('Archivo',64,750);M=font('Mono',22)
    if k=='S5':
        a=fade(t,1.0,6.6);rot(img,'60 MESES · 5 ESCENARIOS',110,186,M,lm,a,0,5)
    if k=='S6':
        x=(J['lever'][min(191,int(round(t*24)))])/.34;v=caja(np.linspace(0,1,601)[:350],x).min();v=-285+(71+285)*float(np.clip((v+285)/(356),0,1));s=f'{abs(int(round(v))):d}.000 €' if abs(round(v))>=1 else '0 €';s=('−' if v<-.5 else '')+s;c=np.array([1,.33,.28])*(1-ram(x,.35,.8))+np.array(lm)*ram(x,.35,.8);a=fade(t,1.2,7.9)
        rot(img,'LIQUIDEZ MÍNIMA · CASO DE EJEMPLO',110,186,M,lm,a,0,4);rot(img,s,102,214,font('Archivo',104,800),c,a)
        rot(img,'Misma inversión. Otra decisión.',590,262,font('Franklin',34,500),bl,fade(t,5.9,7.9))
    if k=='S9':
        a=ram(t,1.6,2.6);d=1-a;rot(img,'ATALAYA 360°',1810,196+d*14,font('Archivo',128,800),bl,a,1,4,.85);rot(img,'Anticípese. Decida con números.',1804,348+d*14,font('Franklin',46,500),bl,ram(t,3.7,4.4),1,0,.95)
        rot(img,'Pruébelo 14 días  ·  app.businessavance.es',1804,424,font('Franklin',36,600),bl,ram(t,5.6,6.3),1,0,.95)
CFG=O.Config.CreateFromFile(glob.glob('v/lib/python3.13/site-packages/bpy/*/datafiles/colormanagement/config.ocio')[0])
def disp(look='AgX - Medium High Contrast'):
    d=O.DisplayViewTransform(src='Linear Rec.709',display='sRGB',view='AgX',looksBypass=False) if 0 else None
    g=O.GroupTransform();g.appendTransform(O.LookTransform(src='Linear Rec.709',dst='Linear Rec.709',looks=look));g.appendTransform(O.DisplayViewTransform(src='Linear Rec.709',display='sRGB',view='AgX'));return CFG.getProcessor(g).getDefaultCPUProcessor()
PR=disp();EXP={'S1':1.5,'S2':1.15,'S3':1.35,'S4':1.6,'S5':1.5,'S6':1.45,'S7':1.45,'S8':.92,'S9':.92};HG={'S3':1.5,'S4':1.5,'S5':1.5,'S6':1.3,'S7':1.5,'S8':3.2,'S9':1.7}
def rdp(k,i):
    c={n:v for p in OpenEXR.File(f'fr/{k}/p_{i:04d}.exr').parts for n,v in p.channels.items()};P=np.stack([c[f'ViewLayer.Position.{a}'].pixels for a in'XYZ'],-1).astype(np.float64);ix=c['ViewLayer.Object Index.X'].pixels;return P,ix
def kf(k,e,i,_c={}):
    q=(k,e,i)
    if q not in _c:
        if len(_c)>5:_c.pop(next(iter(_c)))
        ch=OpenEXR.File(f'fr/{k}/k_{e}_{i:04d}.exr').channels();im=(ch['RGB'].pixels if 'RGB' in ch else np.stack([ch[z].pixels for z in 'RGB'],-1)).astype(np.float32);_c[q]=im
    return _c[q]
def main():
    k,a,b=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);out=sys.argv[4] if len(sys.argv)>4 else f'out/{k}';os.makedirs(out,exist_ok=True);n=len(J['cams'][k])
    ests=sorted({f.split('_')[1] for f in map(os.path.basename,glob.glob(f'fr/{k}/k_*'))});ks=sorted({int(f[-8:-4]) for f in glob.glob(f'fr/{k}/k_{ests[0]}_*.exr') if 'tmp' not in f})
    yy,xx=np.mgrid[0:H,0:W].astype(np.float64);zc={}
    def depthkf(q):
        if q not in zc:
            if len(zc)>2:zc.pop(next(iter(zc)))
            f=f'fr/{k}/d_{q:04d}.npy';D0=np.load(f);K=np.ones((3,3),np.uint8);ed=(cv2.dilate(D0,K)/np.maximum(cv2.erode(D0,K),.01)>1.06).astype(np.uint8);zc[q]=(D0,cv2.dilate(ed,K).astype(np.float32))
        return zc[q]
    for i in range(a,b,int(os.environ.get('PASO','1'))):
        f=f'{out}/{i:04d}.jpg'
        t=i/24;P,ix=rdp(k,i);c=Cam(k,i);sky=(np.abs(P).sum(-1)==0)
        d=np.stack([(xx+.5-W/2)/c.f,-(yy+.5-H/2)/c.f,-np.ones_like(xx)],-1)@c.R;P=np.where(sky[...,None],c.pos+d*1e6,P)
        ka=max(q for q in ks if q<=i);kb=min(q for q in ks if q>=i);acc=[0]*len(ests);wt=0
        for q,w in((ka,1.0 if ka==kb else (kb-i)/(kb-ka)),(kb,0 if ka==kb else (i-ka)/(kb-ka))):
            if w==0:continue
            w=w*w*(3-2*w)
            Q=P
            if k=='S6' and (ix==7).any():Q=P.copy();Q[...,0]+=np.where(ix==7,J['lever'][q]-J['lever'][i],0)
            cq=Cam(k,q);p,z=cq.pj(Q);p=np.nan_to_num(p,nan=-9999).astype(np.float32);D,ED=depthkf(q);mx,my=p[...,0]-.5,p[...,1]-.5
            zs=cv2.remap(D,mx,my,cv2.INTER_NEAREST,borderValue=-1);v=(np.abs(zs-z)<.03*np.abs(z)+.02)|((zs>1e5)&(z>1e5));v&=(mx>=0)&(my>=0)&(mx<W-1)&(my<H-1)
            e_=cv2.remap(ED,mx,my,cv2.INTER_LINEAR,borderValue=1);v=cv2.blur(v.astype(np.float32),(3,3))*(1-.97*np.clip(e_,0,1));ww=w*(v+.0008);wt=wt+ww
            for e,en in enumerate(ests):
                im=kf(k,en,q);sx,sy=im.shape[1]/W,im.shape[0]/H;r=cv2.remap(im,((mx+.5)*sx-.5).astype(np.float32),((my+.5)*sy-.5).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE);acc[e]=acc[e]+np.maximum(r,0)*ww[...,None]
        acc=[(x/wt[...,None]).astype(np.float32) for x in acc]
        if len(ests)==2:   # apagado/encendido
            ti=t-3.5;g=0 if ti<0 else (1-math.exp(-ti*3))*(1+.25*math.exp(-ti*2)*math.sin(ti*38));off,on=acc[ests.index('off')],acc[ests.index('on')];L=off+(on-off)*g
        else:L=acc[0]
        if k=='S9':
            m=(np.linalg.norm(P-[0,1.2,1.85],axis=-1)<.60).astype(np.float32);m=cv2.GaussianBlur(cv2.dilate(m,np.ones((3,3),np.uint8)),(0,0),.8);L=L*(1-m[...,None]*np.array([.90,.88,.86],np.float32))
        if k=='S5':rz,rm,rr,bl=0,(np.abs(P[...,2])<.02)&~sky,.5,7
        else:rz,rm,rr,bl=.94,(np.abs(P[...,2]-.94)<.004)&(np.abs(P[...,0])<1.8)&(np.abs(P[...,1]-1.2)<.85),.42,3
        if k in HG:
            h=Holo(c,P,sky,rz if k not in('S8','S9') else None,rm.astype(np.float32),rr,bl);globals()[k](h,t);X=h.out(HG[k]);gl=cv2.GaussianBlur(X,(0,0),4)*.75+cv2.resize(cv2.GaussianBlur(cv2.resize(X,(480,201),interpolation=cv2.INTER_AREA),(0,0),9),(W,H))*.9;L=L+X+gl
        s=cv2.resize(L,(480,201),interpolation=cv2.INTER_AREA);hi=np.minimum(np.maximum(s-1.0,0),12);L=L+cv2.resize(cv2.GaussianBlur(hi,(0,0),5)*.10+cv2.GaussianBlur(hi,(0,0),24)*.10,(W,H))
        L=L*EXP[k]*(1-.30*(((xx/W-.5)**2*1.5+(yy/H-.5)**2))[...,None]).astype(np.float32)
        L=np.ascontiguousarray(L.astype(np.float32));PR.applyRGB(L);L=np.clip(L,0,1)
        g=np.random.default_rng(int(OFF[k]*24)+i).normal(0,1,(H,W)).astype(np.float32);g=cv2.GaussianBlur(g,(0,0),.7)*1.6;L=L+(g*.013*(1-.5*L.mean(-1)))[...,None]
        F=np.zeros((1080,1920,3),np.float32);F[138:138+H]=L;rotulos(F,k,t)
        T=OFF[k]+t;F*=ram(T,0,1.0)*(1-ram(T,61.4,62.4))
        if k=='S7':F[138:942]*=ram(t,0,.35)
        if k=='S8':F[138:942]=F[138:942]+(1-F[138:942])*(1-ram(t,0,.8))*.85
        cv2.imwrite(f,(np.clip(F,0,1)*255+.5).astype(np.uint8)[...,::-1],[cv2.IMWRITE_JPEG_QUALITY,97]);print(k,i,flush=True)
if __name__=='__main__':main()
