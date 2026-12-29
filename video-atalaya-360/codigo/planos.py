from escena import *
HOLO=(.80,1,.50)
E=lambda a:a*a*(3-2*a)
def lerp(a,b,t):return tuple(x+(y-x)*t for x,y in zip(a,b))
DUR={'S1':5.6,'S2':5.2,'S3':6.4,'S4':7.4,'S5':6.8,'S6':8.0,'S7':7.0,'S8':6.6,'S9':9.5}
# (pos0,look0,pos1,look1,focal,fstop,foco)
C={'S1':((-1.5,-4.9,1.35),(.5,4,1.75),(-.75,-3.0,1.42),(.55,4,1.72),32,2.8,8.3),
'S2':((-.52,.34,1.33),(.02,1.12,.99),(-.10,.30,1.27),(.20,1.12,1.0),35,5.6,.9),
'S3':((2.55,2.55,1.42),(-.1,.25,1.34),(2.1,2.35,1.4),(-.12,.2,1.36),48,4,3.3),
'S4':((-2.5,-2.5,1.85),(.15,1.3,1.28),(1.55,-2.75,1.75),(-.1,1.3,1.3),33,5.6,4),
'S5':((0,-6,1.5),(0,20,1.75),(0,58,2.0),(0,84,2.1),24,0,0),
'S6':((-.40,.30,1.24),(.0,1.10,1.072),(-.20,.36,1.20),(.03,1.10,1.066),34,5.6,.72),
'S7':((-1.7,4.3,1.35),(.05,.5,1.72),(.55,4.0,1.32),(.0,.5,1.68),30,5.6,3.9),
'S8':((-.95,-1.7,1.52),(.55,4,1.75),(-.3,.4,1.58),(.62,4,1.74),34,4,5),
'S9':((8,19,2.6),(0,3,2.3),(25,58,3.2),(-14.5,6.3,6.0),34,0,0)}
def camera(k,t):
    a=max(0,min(1,t/DUR[k]));p0,l0,p1,l1,f,fs,fo=C[k]
    e=a if k in('S1','S2','S8') else (.35*a+.65*E(a))
    if k=='S4':   # orbita
        an=math.radians(-133+63*e);r=4.55-.35*e;p=(math.cos(an)*r+.15,1.2+math.sin(an)*r,1.95-.2*e);l=lerp(l0,l1,e)
    elif k=='S9':e=E(a)*.5+a*.5;p=lerp(p0,p1,e);l=lerp(l0,l1,e)
    elif k=='S5':e=.55*a+.45*a*a;p=lerp(p0,p1,e);p=(math.sin(e*5)*.35,p[1],p[2]);l=(0,p[1]+26,p[2]+.25)
    else:p=lerp(p0,p1,e);l=lerp(l0,l1,e)
    c=cam(p,l,f,fs or None,fo)
    return c
def lever(t):  # posicion x de la palanca
    a=max(0,min(1,(t-3.6)/2.0));return -.17+.34*E(a)
def ambiente(noche,k):
    if noche:
        city(True);world(st=1.0)
        area((0,-3.5,3.4),(0,0,0),4,(1,.78,.55),45);area((-6,3,3.3),(0,2,0),3,(.45,.62,1),40)
        for x in(-6,-3,0,3,6):area((x,-5.3,3.5),(x,-6.0,1.2),.25,(1,.66,.38),20)
    else:
        rot=C_ROT.get(k,0);city(False);world('cielo',rot,.55)
C_ROT={'S8':-139,'S9':66}
def build(k,estado='on'):
    s=reset();s.camera=None
    noche=k not in('S8','S9')
    if k=='S5':
        world(grad=[(0,(.004,.006,.012)),(1,(.001,.0015,.004))])
        fl=mat('agua',(.006,.007,.01),.13);b=fl.node_tree.nodes['Principled BSDF'];no=fl.node_tree.nodes.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=1.6;g=fl.node_tree.nodes.new('ShaderNodeNewGeometry');bu=fl.node_tree.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.06
        fl.node_tree.links.new(g.outputs['Position'],no.inputs[0]);fl.node_tree.links.new(no.outputs[0],bu.inputs['Height']);fl.node_tree.links.new(bu.outputs[0],b.inputs['Normal'])
        box('suelo',(0,60,-.05),(120,260,.1),fl);st=mat('acero',(.10,.105,.115),.3,1);w,h=3.3,4.3
        li=emis('lima',LIMA,9);ro=emis('rojo',(1,.05,.025),16);bl=emis('bl',(.55,.68,.9),1.6)
        for i in range(60):
            y=2.0*i;m=ro if i==15 else(li if i%12==11 else bl)
            for x in(-w,w):box('p',(x,y,h/2),(.22,.42,h),st,.02);box('l',(x-.115*(1 if x>0 else -1),y,h/2),(.012,.05,h-.1),m)
            if i%6==3:area((0,y,h-.2),(0,y,0),3,(.5,.65,1),26,.6)
            box('v',(0,y,h),(2*w+.22,.42,.2),st,.02);box('l',(0,y,h-.105),(2*w-.2,.05,.012),m)
        return
    ambiente(noche,k)
    if k!='S9':room(noche,1.0 if noche else .25)
    if k!='S9':table()
    if k in('S1','S8'):man('pie',(.75,4.35,0),180-(14 if k=='S1' else 8))
    if k=='S8':
        l=bpy.data.lights.new('sol','SUN');l.energy=2.2;l.angle=.02;l.color=(1,.66,.4);o=bpy.data.objects.new('sol',l);bpy.context.collection.objects.link(o);o.rotation_euler=(Vector((.0,-1,-.25))).to_track_quat('-Z','Y').to_euler()
        area((0,-3.5,3.4),(0,2,0),5,(.75,.82,1),40)
    if k=='S2':
        z=.94;pm=[]
        for i in range(3):
            m=mat(f'pap{i}',rough=.75);n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(f'{A}/papel{i}.png');m.node_tree.links.new(n.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs['Base Color']);pm.append(m)
        random.seed(5)
        for j,(x,y,r,i,lev) in enumerate([(-.02,.98,-9,0,0),(.27,1.10,11,1,1),(-.30,1.16,-24,2,2),(.60,.95,22,2,0),(-.62,.98,16,1,1),(.12,1.34,4,0,1),(.45,1.45,-17,1,2),(-.25,1.52,9,2,0)]):
            bpy.ops.mesh.primitive_grid_add(x_subdivisions=16,y_subdivisions=20,size=1,location=(x,y,z+.002+lev*.004));o=bpy.context.object;o.scale=(.21,.297,1);o.rotation_euler=(0,0,math.radians(r))
            for v in o.data.vertices:v.co.z=.010*max(0,v.co.x*2+v.co.y*.8-.35)**2*(1+j%3)+.0012*math.sin(v.co.y*9+j)
            for p in o.data.polygons:p.use_smooth=True
            o.data.materials.append(pm[i])
        gltf('desk_lamp_arm_01',(.72,1.42,z),200);gltf('office_notepads',(-.55,1.42,z),20);gltf('stationery_supplies',(.0,1.75,z),0);gltf('book_encyclopedia_set_01',(-1.0,1.65,z),12)
        area((.42,1.25,1.46),(.08,1.05,.94),.07,(1,.74,.46),11)
    if k=='S3':man('mesa',(-.15,-.02,0),180);area((-1.6,1.2,2.6),(-.15,0,1.5),.6,(1,.72,.48),9);area((-1.5,-1.8,2.4),(-.15,0,1.4),.6,(.5,.68,1),26)
    if k=='S4':man('mesa',(-1.0,-.05,0),180-14);area((-2.6,-2.6,2.9),(-1,0,1.4),.7,(.6,.75,1),22)
    if k in('S3','S4','S7') and estado=='on':
        for x in(-.9,0,.9):
            o=area((x,1.2,1.12),(x,1.2,3),.9,LIMA,11,.9)
            o=area((x,1.05,1.32),(x*.6,-1.5,1.55),.6,HOLO,2.0 if k=='S7' else 4.2,.35);o=area((x,1.4,1.3),(x,5,1.4),.6,LIMA,4,.35)
    if k=='S7':
        man('pie',(0,-.35,0),180);area((0,-3.2,3.2),(0,-.35,1.6),1,(1,.8,.6),60)
        area((2.4,1.5,2.9),(0,-.35,1.6),.8,(.75,.85,1),22)
        for (x,y,zz,r,c) in MUNDOS:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=48,radius=r,location=(x,y,zz));o=bpy.context.object;bpy.ops.object.shade_smooth()
            m=mat('mundo',(.03,.032,.036),.16,.0,coat=1);t=m.node_tree;N=t.nodes;b=N['Principled BSDF'];tc=N.new('ShaderNodeTexCoord');no=N.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=2.6;no.inputs['Detail'].default_value=9
            cr=N.new('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.5;cr.color_ramp.elements[1].position=.72;cr.color_ramp.elements[0].color=(0,0,0,1);cr.color_ramp.elements[1].color=(*c,1)
            t.links.new(tc.outputs['Object'],no.inputs[0]);t.links.new(no.outputs[0],cr.inputs[0]);t.links.new(cr.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=3.2;o.data.materials.append(m)
            l=bpy.data.lights.new('pl','POINT');l.energy=3.5;l.color=c;l.shadow_soft_size=r;q=bpy.data.objects.new('pl',l);bpy.context.collection.objects.link(q);q.location=(x,y,zz-r*1.3);q.visible_glossy=False
    if k=='S6':
        z=.94;al=mat('alu',(.55,.56,.58),.24,1);ne=mat('neg',(.01,.01,.012),.3,.5);an=mat('anod',(.05,.052,.058),.33,1)
        box('consola',(0,1.0,z+.011),(.62,.34,.022),an,.006)
        for j in range(3):
            y=1.0+(j-1)*.095;box('ranura',(0,y,z+.0222),(.44,.012,.002),ne)
            for q in range(23):box('tick',(-.22+q*.02,y+.022,z+.0225),(.0012,.008 if q%11 else .014,.0008),emis('t',(.6,.65,.7),1.2))
            if j==0:continue
            x=(-.02,.09)[j-1];box('kn',(x,y,z+.040),(.034,.05,.034),al,.006);box('kl',(x,y,z+.0576),(.0025,.046,.0008),emis('kl',(.7,.75,.8),2))
        y=1.0-.095;x=lever(0)
        a=box('palanca',(x,y,z+.044),(.042,.058,.042),al,.007);b=box('palanca_l',(x,y,z+.0656),(.0035,.053,.001),emis('pl',LIMA,14))
        for o in(a,b):o.pass_index=7
        area((.5,1.7,1.7),(0,1,.95),.35,(.75,.85,1),20);area((-.7,.9,1.35),(0,1,.95),.25,HOLO,5);area((0,2.3,1.9),(0,1.1,.95),.8,(1,.85,.65),9)
    if k=='S9':
        dk=mat('oscuro',(.03,.032,.036),.35,.8);vd=glass();cl=mat('clad',(.10,.105,.115),.3,.7);fe=mat('fach',(.05,.06,.075),.12,.2)
        box('losa',(0,0,-.2),(18.8,12.8,.4),cl,.03);box('cubierta',(0,0,3.85),(19.2,13.2,.5),cl,.04);box('cub2',(0,0,4.6),(12,7,1.1),dk,.04)
        for i,r in enumerate((.12,.08,.045)):bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=4,location=(0,0,7+4*i));bpy.context.object.data.materials.append(dk)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.16,location=(0,0,17));bpy.context.object.data.materials.append(emis('baliza',LIMA,60))
        box('fuste',(0,0,-95.4),(17,11,190),fe)
        for n in range(1,46):
            z=-.4-3.6*n
            box('forjado',(0,0,z),(17.2,11.2,.35),cl)
        for x in range(-8,9,2):
            for y in(-5.6,5.6):box('mt',(x,y,-95),(.12,.2,190),dk)
        for y in range(-4,5,2):
            for x in(-8.6,8.6):box('mt',(x,y,-95),(.2,.12,190),dk)
        for x in range(-9,10,3):
            for y in(-6,6):box('m',(x,y,1.8),(.07,.14,3.6),dk)
        for y in(-6,-3,0,3,6):
            for x in(-9,9):box('m',(x,y,1.8),(.14,.07,3.6),dk)
        for (sx,sy,c,r) in((18,1,(0,6,1.8),0),(18,1,(0,-6,1.8),0),(12,1,(9,0,1.8),1),(12,1,(-9,0,1.8),1)):
            bpy.ops.mesh.primitive_plane_add(size=1,location=c,rotation=(math.pi/2,0,math.pi/2*r));o=bpy.context.object;o.scale=(sx,3.6,1);o.data.materials.append(vd);o.name='vidrio'
        box('techoint',(0,0,3.57),(17.6,11.6,.03),emis('ti',(1,.72,.42),1.5));table(c=(0,1.2));man('pie',(.75,4.35,0),0)
        for x in(-.9,.9):area((x,1.2,1.1),(x,1.2,3),.9,LIMA,60,.9)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.55,location=(0,1.2,1.85));bpy.context.object.data.materials.append(emis('nucleo',LIMA,3))
        l=bpy.data.lights.new('sol','SUN');l.energy=2.6;l.angle=.02;l.color=(1,.62,.36);o=bpy.data.objects.new('sol',l);bpy.context.collection.objects.link(o);o.rotation_euler=(Vector((.42,.9,-.25))).to_track_quat('-Z','Y').to_euler()
MUNDOS=[(1.42,1.0,1.60,.25,LIMA),(.78,.35,2.28,.22,(.05,.25,.95)),(-.78,.35,2.28,.22,(1,.42,.05)),(-1.42,1.0,1.60,.25,(.85,.82,.72))]
if __name__=='__main__':
    k=sys.argv[1];W=int(sys.argv[2]);spp=int(sys.argv[3]);build(k);ts=[float(x) for x in sys.argv[4:]] or [DUR[k]*.5]
    for t in ts:
        camera(k,t);cfg(W,int(W*804/1920),spp);s=bpy.context.scene;s.render.filepath=f'/tmp/t_{k}_{t:.1f}.png';bpy.ops.render.render(write_still=True)
