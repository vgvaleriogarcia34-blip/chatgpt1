# rk.py plano estado paso desde salto  -> fotogramas clave lineales
import os
from planos import *
k,est,step,off,mod=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]);W=int(sys.argv[6]) if len(sys.argv)>6 else 1920;spp=int(sys.argv[7]) if len(sys.argv)>7 else 24
D=f'fr/{k}';os.makedirs(D,exist_ok=True);N=round(DUR[k]*24);build(k,est);cfg(W,round(W*804/1920/2)*2,spp)
s=bpy.context.scene;im=s.render.image_settings;im.file_format='OPEN_EXR';im.color_depth='16';im.exr_codec='DWAA';im.color_mode='RGB'
ks=list(range(0,N,step))
if ks[-1]!=N-1:ks.append(N-1)
import time
for i in ks[off::mod]:
    f=f'{D}/k_{est}_{i:04d}.exr'
    if os.path.exists(f):continue
    t=time.time();camera(k,i/24)
    if k=='S6':
        dx=lever(i/24)-lever(0)
        for n in('palanca','palanca_l'):bpy.data.objects[n].delta_location.x=dx
    s.render.filepath=os.path.abspath(f)+'.tmp.exr';bpy.ops.render.render(write_still=True);os.replace(s.render.filepath,f);print('KF',k,i,round(time.time()-t,1),flush=True)
