import bpy,math,random,os,sys
from mathutils import Vector,Matrix
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'assets')
LIMA=(0.55,0.88,0.045)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'
    return s
def mat(n,col=(.5,.5,.5),rough=.5,metal=0,emit=None,es=0,spec=.5,coat=0):
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    b.inputs['Coat Weight'].default_value=coat;b.inputs['Specular IOR Level'].default_value=spec
    if emit: b.inputs['Emission Color'].default_value=(*emit,1);b.inputs['Emission Strength'].default_value=es
    return m
def texmat(n,tid,scale=1,rough_mul=1,tint=1,coat=0,bump=.5):
    m=mat(n,coat=coat);t=m.node_tree;N=t.nodes;b=N['Principled BSDF']
    g=N.new('ShaderNodeNewGeometry');mp=N.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(scale,)*3
    t.links.new(g.outputs['Position'],mp.inputs[0])
    def im(k,cs):
        i=N.new('ShaderNodeTexImage');i.image=bpy.data.images.load(f'{A}/t/{tid}_{k}.jpg',check_existing=True);i.image.colorspace_settings.name=cs
        t.links.new(mp.outputs[0],i.inputs[0]);return i
    d=im('Diffuse','sRGB');h=N.new('ShaderNodeHueSaturation');h.inputs['Value'].default_value=tint
    t.links.new(d.outputs[0],h.inputs['Color']);t.links.new(h.outputs[0],b.inputs['Base Color'])
    r=im('Rough','Non-Color');ml=N.new('ShaderNodeMath');ml.operation='MULTIPLY';ml.inputs[1].default_value=rough_mul
    t.links.new(r.outputs[0],ml.inputs[0]);t.links.new(ml.outputs[0],b.inputs['Roughness'])
    nm=im('nor_gl','Non-Color');nn=N.new('ShaderNodeNormalMap');nn.inputs['Strength'].default_value=bump
    t.links.new(nm.outputs[0],nn.inputs['Color']);t.links.new(nn.outputs[0],b.inputs['Normal'])
    return m
def box(n,c,s,m,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=c);o=bpy.context.object;o.name=n;o.scale=s
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
    if bevel:
        b=o.modifiers.new('b','BEVEL');b.width=bevel;b.segments=3;b.limit_method='ANGLE'
        for p in o.data.polygons:p.use_smooth=True
        o.modifiers.new('w','WEIGHTED_NORMAL')
    return o
def glass():
    m=bpy.data.materials.new('vidrio');m.use_nodes=True;t=m.node_tree;t.nodes.clear();N=t.nodes
    o=N.new('ShaderNodeOutputMaterial');mx=N.new('ShaderNodeMixShader');tr=N.new('ShaderNodeBsdfTransparent');tr.inputs[0].default_value=(.93,.96,.97,1)
    gl=N.new('ShaderNodeBsdfGlossy');gl.inputs['Roughness'].default_value=0.0
    f=N.new('ShaderNodeFresnel');f.inputs[0].default_value=1.45
    t.links.new(f.outputs[0],mx.inputs[0]);t.links.new(tr.outputs[0],mx.inputs[1]);t.links.new(gl.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],o.inputs[0]);return m
def emis(n,col,st):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;t.nodes.clear();e=t.nodes.new('ShaderNodeEmission');e.inputs[0].default_value=(*col,1);e.inputs[1].default_value=st
    o=t.nodes.new('ShaderNodeOutputMaterial');t.links.new(e.outputs[0],o.inputs[0]);return m
def area(loc,look,size,col,p,sy=None):
    l=bpy.data.lights.new('a','AREA');l.energy=p;l.color=col;l.size=size
    l.cycles.use_multiple_importance_sampling=True
    if sy:l.shape='RECTANGLE';l.size_y=sy
    o=bpy.data.objects.new('a',l);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler();o.visible_glossy=False;return o
def haze(t,shader_out,col,d,out):
    """bruma por distancia"""
    N=t.nodes;c=N.new('ShaderNodeCameraData');e=N.new('ShaderNodeMath');e.operation='MULTIPLY';e.inputs[1].default_value=-1/d
    x=N.new('ShaderNodeMath');x.operation='EXPONENT';i=N.new('ShaderNodeMath');i.operation='SUBTRACT';i.inputs[0].default_value=1
    em=N.new('ShaderNodeEmission');em.inputs[0].default_value=(*col,1);mx=N.new('ShaderNodeMixShader')
    L=t.links.new;L(c.outputs['View Distance'],e.inputs[0]);L(e.outputs[0],x.inputs[0]);L(x.outputs[0],i.inputs[1]);L(i.outputs[0],mx.inputs[0]);L(shader_out,mx.inputs[1]);L(em.outputs[0],mx.inputs[2]);L(mx.outputs[0],out.inputs[0])
def city(night=True,base=-190,seed=4,hz=None,hd=None,r0=70):
    random.seed(seed);V=[];F=[]
    def b(x,y,w,d,z0,z1):
        k=len(V);V.extend([(x-w,y-d,z0),(x+w,y-d,z0),(x+w,y+d,z0),(x-w,y+d,z0),(x-w,y-d,z1),(x+w,y-d,z1),(x+w,y+d,z1),(x-w,y+d,z1)])
        F.extend([(k,k+1,k+5,k+4),(k+1,k+2,k+6,k+5),(k+2,k+3,k+7,k+6),(k+3,k,k+4,k+7),(k+4,k+5,k+6,k+7)])
    for i in range(-32,33):
        for j in range(-32,46):
            x=i*46+random.uniform(-3,3);y=j*46+random.uniform(-3,3);r=math.hypot(x,y)
            if r<r0 or r>2100:continue
            if i%5==0 or j%6==0: continue
            c=math.exp(-((x+300)**2+(y+640)**2)/(2*170**2))+.9*math.exp(-((x-260)**2+(y+820)**2)/(2*200**2))+.9*math.exp(-((x+620)**2+(y+230)**2)/(2*200**2))+math.exp(-((x-170)**2+(y-560)**2)/(2*230**2))+.8*math.exp(-((x+330)**2+(y-850)**2)/(2*260**2))
            h=random.uniform(14,42)+c*random.uniform(20,190)
            if r<230:h=min(h,85)
            w=random.uniform(11,18);d=random.uniform(11,18);b(x,y,w,d,base,base+h)
            if h>70:b(x,y,w*.72,d*.72,base+h,base+h*1.1);
            if h>150:b(x,y,.7,.7,base+h*1.1,base+h*1.32)
    me=bpy.data.meshes.new('ciudad');me.from_pydata(V,[],F);o=bpy.data.objects.new('ciudad',me);bpy.context.collection.objects.link(o)
    m=bpy.data.materials.new('edif');m.use_nodes=True;t=m.node_tree;N=t.nodes;L=t.links.new;bs=N['Principled BSDF'];out=N['Material Output']
    bs.inputs['Base Color'].default_value=(.045,.05,.06,1) if night else (.16,.15,.15,1);bs.inputs['Roughness'].default_value=.28
    g=N.new('ShaderNodeNewGeometry');sp=N.new('ShaderNodeSeparateXYZ');L(g.outputs['Position'],sp.inputs[0]);sn=N.new('ShaderNodeSeparateXYZ');L(g.outputs['True Normal'],sn.inputs[0])
    def M(op,a,b=None,c=None):
        q=N.new('ShaderNodeMath');q.operation=op
        for k,v in enumerate((a,b,c)):
            if v is None:continue
            if hasattr(v,'links'):L(v,q.inputs[k])
            else:q.inputs[k].default_value=v
        return q.outputs[0]
    ax=M('ABSOLUTE',sn.outputs[0]);az=M('ABSOLUTE',sn.outputs[2]);isx=M('GREATER_THAN',ax,.5)
    u=M('ADD',M('MULTIPLY',sp.outputs[1],isx),M('MULTIPLY',sp.outputs[0],M('SUBTRACT',1,isx)))
    ri=g.outputs['Random Per Island'];wu=M("ADD",1.2,M("MULTIPLY",ri,1.3))
    uu=M('DIVIDE',u,wu);vv=M('DIVIDE',sp.outputs[2],3.4);fu=M('FLOOR',uu);fv=M('FLOOR',vv)
    cx=N.new('ShaderNodeCombineXYZ');L(fu,cx.inputs[0]);L(fv,cx.inputs[1]);L(M('ADD',M('MULTIPLY',ri,97),isx),cx.inputs[2])
    wn=N.new('ShaderNodeTexWhiteNoise');L(cx.outputs[0],wn.inputs[0])
    cx2=N.new('ShaderNodeCombineXYZ');L(M('FLOOR',M('DIVIDE',uu,6)),cx2.inputs[0]);L(fv,cx2.inputs[1]);L(M('MULTIPLY',ri,53),cx2.inputs[2])
    wn2=N.new('ShaderNodeTexWhiteNoise');L(cx2.outputs[0],wn2.inputs[0])
    on=M('GREATER_THAN',M('ADD',M('MULTIPLY',wn.outputs[0],.55),M('MULTIPLY',wn2.outputs[0],.45)),.66 if night else .8)
    a=M('FRACT',uu);bb=M('FRACT',vv)
    inn0=1;inn=M('MULTIPLY',M('MULTIPLY',M('GREATER_THAN',a,.14),M('LESS_THAN',a,.86)),M('MULTIPLY',M('GREATER_THAN',bb,.2),M('LESS_THAN',bb,.82)))
    e=M('MULTIPLY',M('MULTIPLY',on,inn),M('LESS_THAN',az,.5))
    if not night:
        w1=M('MULTIPLY',inn,M('LESS_THAN',az,.5));mc=N.new('ShaderNodeMix');mc.data_type='RGBA';L(w1,mc.inputs[0]);tone=N.new('ShaderNodeValToRGB');L(ri,tone.inputs[0]);tone.color_ramp.elements[0].color=(.10,.10,.11,1);tone.color_ramp.elements[1].color=(.34,.31,.28,1);L(tone.outputs[0],mc.inputs[6]);mc.inputs[7].default_value=(.025,.035,.05,1);L(mc.outputs[2],bs.inputs['Base Color'])
        L(M('SUBTRACT',.6,M('MULTIPLY',w1,.52)),bs.inputs['Roughness'])
    bb2=N.new('ShaderNodeBlackbody');L(M('ADD',2700,M('MULTIPLY',M('POWER',wn2.outputs[0],3),4200)),bb2.inputs[0]);L(bb2.outputs[0],bs.inputs['Emission Color'])
    sepc=N.new('ShaderNodeSeparateColor');L(wn.outputs[1],sepc.inputs[0])
    L(M('MULTIPLY',e,M('ADD',.25,M('MULTIPLY',M('POWER',sepc.outputs[0],2),1.6 if night else .7))),bs.inputs['Emission Strength'])
    hz=hz or ((.012,.018,.032) if night else (.40,.33,.29));hd=hd or (1500 if night else 2300)
    haze(t,bs.outputs[0],hz,hd,out);me.materials.append(m)
    # suelo con calles
    bpy.ops.mesh.primitive_plane_add(size=9000,location=(0,0,base));p=bpy.context.object;p.name='calles'
    m=bpy.data.materials.new('calle');m.use_nodes=True;t=m.node_tree;N=t.nodes;L=t.links.new;bs=N['Principled BSDF'];out=N['Material Output'];bs.inputs['Base Color'].default_value=(.02,.022,.026,1) if night else (.09,.085,.085,1)
    g=N.new('ShaderNodeNewGeometry');sp=N.new('ShaderNodeSeparateXYZ');L(g.outputs['Position'],sp.inputs[0])
    def line(c,per,w):
        return M('LESS_THAN',M('ABSOLUTE',M('SUBTRACT',M('MULTIPLY',M('FRACT',M('ADD',M('DIVIDE',c,per),.5)),per),per/2)),w)
    big=M('MAXIMUM',line(sp.outputs[0],230,9),line(sp.outputs[1],276,9));no=N.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=.12;L(g.outputs['Position'],no.inputs[0])
    small=M('MULTIPLY',M('MAXIMUM',line(M('ADD',sp.outputs[0],23),46,2.5),line(M('ADD',sp.outputs[1],23),46,2.5)),.3)
    k=M('MULTIPLY',M('MAXIMUM',big,small),M('POWER',M('MULTIPLY',no.outputs[0],1.6),4));bs.inputs['Emission Color'].default_value=(1,.5,.16,1);L(M('MULTIPLY',k,1.5 if night else .25),bs.inputs['Emission Strength'])
    haze(t,bs.outputs[0],hz,hd,out);p.data.materials.append(m)
def world(hdri=None,rot=0,st=1,col=(.01,.014,.026),grad=None):
    w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True;t=w.node_tree;N=t.nodes;b=N['Background'];b.inputs[1].default_value=st
    if hdri:
        tc=N.new('ShaderNodeTexCoord');mp=N.new('ShaderNodeMapping');mp.inputs['Rotation'].default_value=(0,0,math.radians(rot));e=N.new('ShaderNodeTexEnvironment');e.image=bpy.data.images.load(f'{A}/hdri/{hdri}.hdr')
        t.links.new(tc.outputs['Generated'],mp.inputs[0]);t.links.new(mp.outputs[0],e.inputs[0]);mx=N.new('ShaderNodeMix');mx.data_type='RGBA';mx.blend_type='MULTIPLY';mx.inputs[0].default_value=1;mx.inputs[7].default_value=(1.12,.93,.76,1);t.links.new(e.outputs[0],mx.inputs[6]);t.links.new(mx.outputs[2],b.inputs[0])
    else:
        tc=N.new('ShaderNodeTexCoord');sp=N.new('ShaderNodeSeparateXYZ');cr=N.new('ShaderNodeValToRGB');t.links.new(tc.outputs['Generated'],sp.inputs[0]);t.links.new(sp.outputs[2],cr.inputs[0]);t.links.new(cr.outputs[0],b.inputs[0])
        g=grad or [(0,(.03,.034,.05)),(.06,(.022,.028,.05)),(.3,(.006,.01,.024)),(1,(.002,.003,.009))]
        while len(cr.color_ramp.elements)<len(g):cr.color_ramp.elements.new(.5)
        for el,(p,c) in zip(cr.color_ramp.elements,g):el.position=p;el.color=(*c,1)
def room(night=True,ceil=1.0):
    fl=texmat('suelo','brushed_concrete',.28,.42,.32,coat=.25,bump=.25);box('suelo',(0,0,-.1),(18,14,.2),fl)
    dk=mat('oscuro',(.02,.021,.024),.38,.7);tec=mat('techo',(.028,.029,.033),.6)
    box('techo',(0,0,3.75),(18,14,.3),tec);wood=texmat('madera','oak_veneer_01',.5,.8,.16)
    box('fondo',(0,-6.05,1.8),(18,.1,3.6),wood)
    for i in range(-22,23):box('lama',(i*.4,-5.96,1.8),(.05,.08,3.6),dk)
    for x in range(-9,10,3):box('mont',(x,6.0,1.8),(.055,.14,3.6),dk)
    for sx in(-9,9):
        for y in(-6,-3,0,3):box('mont',(sx,y,1.8),(.14,.055,3.6),dk)
        bpy.ops.mesh.primitive_plane_add(size=1,location=(sx,0,1.8),rotation=(0,math.pi/2,0));o=bpy.context.object;o.scale=(3.6,12,1);o.data.materials.append(bpy.data.materials.get('vidrio') or glass());o.name='vidrio'
    bpy.ops.mesh.primitive_plane_add(size=1,location=(0,6,1.8),rotation=(math.pi/2,0,0));o=bpy.context.object;o.scale=(18,3.6,1);o.data.materials.append(bpy.data.materials.get('vidrio') or glass());o.name='vidrio'
    box('zoc',(0,6,.04),(18,.2,.08),dk);box('din',(0,6,3.55),(18,.2,.1),dk)
    if ceil:
        for y in(-3.2,3.6):box('led',(0,y,3.595),(15,.035,.012),emis('led',(1,.86,.68),7*ceil))
def table(z=.94,c=(0,1.2)):
    top=mat('tablero',(.012,.013,.015),.09,0,coat=1);ed=mat('canto',(.3,.31,.33),.22,1)
    box('mesa',(c[0],c[1],z-.03),(3.6,1.7,.06),top,.012);box('canto',(c[0],c[1],z-.075),(3.5,1.6,.03),ed,.006)
    box('pie',(c[0],c[1],z/2-.05),(2.3,.62,z-.1),mat('pie',(.02,.021,.024),.35,.8),.02)
def gltf(i,loc,rz=0,sc=1):
    k=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=f'{A}/m/{i}/{i}.gltf');new=[o for o in bpy.data.objects if o not in k]
    e=bpy.data.objects.new(i,None);bpy.context.collection.objects.link(e)
    for o in new:
        if o.parent is None:o.parent=e
    e.location=loc;e.rotation_euler=(0,0,math.radians(rz));e.scale=(sc,)*3;return e
def cam(loc,look,f=35,fs=None,foc=None):
    s=bpy.context.scene;c=s.camera
    if not c:
        c=bpy.data.objects.new('cam',bpy.data.cameras.new('cam'));bpy.context.collection.objects.link(c);s.camera=c;c.data.sensor_width=36;c.data.clip_end=20000;c.data.clip_start=.01
    c.location=loc;c.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler();c.data.lens=f
    if fs:c.data.dof.use_dof=True;c.data.dof.aperture_fstop=fs;c.data.dof.focus_distance=foc or (Vector(look)-Vector(loc)).length
    return c
def cfg(w,h,spp):
    s=bpy.context.scene;r=s.render;r.resolution_x=w;r.resolution_y=h;r.resolution_percentage=100;c=s.cycles;c.samples=spp;c.use_adaptive_sampling=True;c.adaptive_threshold=.03
    c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE';c.max_bounces=5;c.diffuse_bounces=2;c.glossy_bounces=3;c.transparent_max_bounces=8;c.caustics_reflective=False;c.caustics_refractive=False;c.sample_clamp_indirect=4;c.blur_glossy=.5
    s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast';r.use_persistent_data=True
def man(modo,loc=(0,0,0),rz=0,glow=0):
    with bpy.data.libraries.load(f'{A}/hombre_{modo}.blend') as(a,b):b.collections=a.collections
    e=bpy.data.objects.new('hombre',None);bpy.context.collection.objects.link(e)
    for o in b.collections[0].objects:
        bpy.context.collection.objects.link(o);o.parent=e;o.visible_glossy=True
        for sl in o.material_slots:
            m=sl.material
            if 'suit' in o.name and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type=='BSDF_PRINCIPLED':n.inputs['Roughness'].default_value=.78;n.inputs['Sheen Weight'].default_value=.25
    e.location=loc;e.rotation_euler=(0,0,math.radians(rz));return e
