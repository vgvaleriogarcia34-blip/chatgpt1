# rp.py plano inicio fin -> pase de posicion por fotograma (1 rayo exacto por pixel)
import os,time
from planos import *
k,a,b=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);D=f'fr/{k}';os.makedirs(D,exist_ok=True);build(k,'off')
for o in list(bpy.data.objects):
    if o.type=='LIGHT' or o.name.startswith('vidrio'):bpy.data.objects.remove(o)
s=bpy.context.scene;cfg(1920,804,1);c=s.cycles;c.use_denoising=False;c.use_adaptive_sampling=False;c.max_bounces=0;c.pixel_filter_type='BOX';s.render.filter_size=.01;c.filter_width=.01
vl=s.view_layers[0];vl.material_override=mat('x');vl.use_pass_position=True;vl.use_pass_object_index=True;vl.use_pass_combined=False
im=s.render.image_settings;im.media_type='MULTI_LAYER_IMAGE';im.file_format='OPEN_EXR_MULTILAYER';im.color_depth='32';im.exr_codec='NONE'
for i in range(a,b):
    t=time.time();camera(k,i/24);s.camera.data.dof.use_dof=False
    if k=='S6':
        dx=lever(i/24)-lever(0)
        for n in('palanca','palanca_l'):bpy.data.objects[n].delta_location.x=dx
    s.render.filepath=os.path.abspath(f'{D}/p_{i:04d}.exr');bpy.ops.render.render(write_still=True);print('P',i,round(time.time()-t,2),flush=True)
