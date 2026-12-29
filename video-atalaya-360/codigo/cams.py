from planos import *
import json
reset();cfg(1920,804,1);o={}
for k in DUR:
    o[k]=[]
    for i in range(round(DUR[k]*24)):
        c=camera(k,i/24);bpy.context.view_layer.update();o[k].append({'m':[list(r) for r in c.matrix_world.inverted()],'f':c.data.lens/36*1920})
json.dump({'cams':o,'lever':[lever(i/24)-lever(0) for i in range(192)],'dur':DUR,'mundos':[(m[0],m[1],m[2],m[3]) for m in MUNDOS]},open('cams.json','w'))
