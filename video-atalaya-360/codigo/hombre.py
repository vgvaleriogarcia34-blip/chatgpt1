import bpy,sys,os,math,importlib
from mathutils import Vector,Matrix
R=os.path.dirname(os.path.abspath(__file__));X=R+'/assets/x1'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.extensions.package_install_files(filepath=R+'/assets/mpfb_ext.zip',repo='user_default',enable_on_install=True)
P='bl_ext.user_default.mpfb'
HS=importlib.import_module(P+'.services.humanservice').HumanService;TS=importlib.import_module(P+'.services.targetservice').TargetService
d=TS.get_default_macro_info_dict();d['gender']=1.0;d['age']=.68;d['muscle']=.55;d['weight']=.52;d['height']=.58;d['proportions']=.75
d['race']={'asian':0,'caucasian':1,'african':0}
h=HS.create_human(macro_detail_dict=d);print('H',h.dimensions)
rig=HS.add_builtin_rig(h,'default')
HS.set_character_skin(X+'/skins/middleage_caucasian_male/middleage_caucasian_male.mhmat',h,skin_type='ENHANCED_SSS')
def add(p,t,s=1):
    return HS.add_mhclo_asset(X+'/'+p,h,asset_type=t,subdiv_levels=s,material_type='MAKESKIN')
suit=add('clothes/male_elegantsuit01/male_elegantsuit01.mhclo','Clothes',2);add('clothes/shoes02/shoes02.mhclo','Clothes')
add('hair/short04/short04.mhclo','Hair',1);add('eyebrows/eyebrow001/eyebrow001.mhclo','Eyebrows',0);add('eyelashes/eyelashes01/eyelashes01.mhclo','Eyelashes',0);add('eyes/high-poly/high-poly.mhclo','Eyes',1)
def aim(b,v,k=1):
    bpy.context.view_layer.update();pb=rig.pose.bones[b];cur=(pb.tail-pb.head).normalized();v=Vector(v).normalized();q=cur.rotation_difference(v)
    if k<1:q=Matrix.Identity(3).to_quaternion().slerp(q,k)
    m=pb.matrix.copy();h0=pb.head.copy();pb.matrix=Matrix.Translation(h0)@q.to_matrix().to_4x4()@Matrix.Translation(-h0)@m;bpy.context.view_layer.update()
def rot(b,ax,deg):
    bpy.context.view_layer.update();pb=rig.pose.bones[b];h0=pb.head.copy();pb.matrix=Matrix.Translation(h0)@Matrix.Rotation(math.radians(deg),4,ax)@Matrix.Translation(-h0)@pb.matrix;bpy.context.view_layer.update()
def fingers(s,c):
    for f in range(2,6):
        for j in(1,2,3):
            b=f'finger{f}-{j}.{s}';pb=rig.pose.bones[b];pb.rotation_mode='XYZ';pb.rotation_euler.x=math.radians(c)
# el modelo mira a -Y ; L = +X
modo=sys.argv[1]
if modo=='pie':
    for s,k in(('L',1),('R',-1)):
        for b in('upperarm01','upperarm02'):aim(f'{b}.{s}',(k*.2,.06,-1))
        for b in('lowerarm01','lowerarm02'):aim(f'{b}.{s}',(k*.06,-.2,-1))
        aim(f'wrist.{s}',(k*.0,-.15,-1));fingers(s,14)
    rot('neck02','Z',-7);rot('head','Z',-6);rot('spine03','Z',-3)
else:
    # mano derecha extendida hacia el holograma, izquierda apoyada
    rot('spine03','X',7);rot('spine02','X',5);rot('neck01','X',4);rot('head','X',5)
    for b in('upperarm01','upperarm02'):aim(b+'.R',(-.32,-.55,-.8))
    for b in('lowerarm01','lowerarm02'):aim(b+'.R',(.04,-1,.12))
    aim('wrist.R',(.05,-1,.02));fingers('R',9)
    for b in('upperarm01','upperarm02'):aim(b+'.L',(.24,.02,-1))
    for b in('lowerarm01','lowerarm02'):aim(b+'.L',(.02,-.35,-1))
    aim('wrist.L',(0,-.3,-1));fingers('L',14)
print('OBJ',[(o.name,o.type,tuple(round(x,2) for x in o.dimensions)) for o in bpy.data.objects],rig.scale)
# hornear
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();out=[]
for o in [o for o in bpy.data.objects if o.type=='MESH']:
    e=o.evaluated_get(dg);me=bpy.data.meshes.new_from_object(e,preserve_all_data_layers=True,depsgraph=dg);me.transform(o.matrix_world);n=bpy.data.objects.new('hb_'+o.name,me)
    for p in me.polygons:p.use_smooth=True
    out.append(n)
for o in list(bpy.data.objects):
    if o not in out:bpy.data.objects.remove(o)
c=bpy.data.collections.new('hombre_'+modo)
for n in out:c.objects.link(n)
zs=[v.co.z for n in out for v in n.data.vertices];print('Z',min(zs),max(zs))
bpy.data.libraries.write(R+f'/assets/hombre_{modo}.blend',{c},path_remap='ABSOLUTE',fake_user=True)
