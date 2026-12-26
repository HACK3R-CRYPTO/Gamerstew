"""Run blender -b --factory-startup -P tools/blender/ring_fighters.py from the repo.
The street avatar supplies only the skeleton. Build new rigid-weighted arcade fighters.
"""
from pathlib import Path
import math
import bpy

public = Path(__file__).resolve().parents[2] / "frontend/public"
out = public / "games/challenge-ai-v2/models"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(public/"world/models/player.glb"),
                          bone_heuristic="BLENDER",guess_original_bind_pose=False)
rig = next(o for o in bpy.context.scene.objects if o.type=="ARMATURE")
for obj in list(bpy.context.scene.objects):
    if obj.type=="MESH":
        bpy.data.objects.remove(obj,do_unlink=True)
prefix=rig.data.bones[0].name.split(":")[0]+":"
pieces=[]
materials={}

def material(color):
    if color in materials:
        return materials[color]
    m=bpy.data.materials.new(color)
    m.use_nodes=True
    rgb=tuple((int(color[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    m.diffuse_color=rgb
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=rgb
    bs.inputs["Metallic"].default_value=.48 if color==gold else .08
    bs.inputs["Roughness"].default_value=.29 if color in (gold,red,blue) else .56
    if color==light:
        bs.inputs["Emission Color"].default_value=rgb
        bs.inputs["Emission Strength"].default_value=2.3
    materials[color]=m
    return m

def part(bone,c,x,y,z,w,d,h,angle=0,box=False,tilt=0):
    # Coordinates in game space (right, forward, height). Dimensions are radii.
    if box:
        bpy.ops.mesh.primitive_cube_add(size=2)
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16 if w>.14 else 12,ring_count=10 if w>.14 else 7)
    o=bpy.context.object
    o.scale=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if box:
        bevel=o.modifiers.new("Edge radius","BEVEL")
        bevel.width=min(w,d,h)*.64
        bevel.segments=3
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    for f in o.data.polygons:
        f.use_smooth=True
    o.location=(x,-y,z)
    o.rotation_euler=(tilt,angle,0)
    o.data.materials.append(material(c))
    assert prefix+bone in rig.data.bones
    o.vertex_groups.new(name=prefix+bone).add(list(range(len(o.data.vertices))),1,"REPLACE")
    pieces.append(o)

ink,white,gold,red,blue,light,skin="131933","f5f8ff","ffae13","ef2439","108be9","fff075","9c4a2d"
for bot in [False,True]:
    name="markov" if bot else "challenger"
    glove=red if bot else blue
    trim=gold if bot else white
    body=gold if bot else skin
    part("Hips",ink,0,0,.973,.205,.15,.146,box=True)
    part("Spine",ink,0,0,1.12,.175,.127,.19)
    part("Spine1",gold if bot else blue,0,0,1.21,.183,.148,.166)
    part("Spine2",gold if bot else blue,0,.013,1.35,.253,.166,.186)
    part("Hips",trim,0,0,1.067,.21,.155,.038,box=True)
    part("Hips",ink,0,.15,1.069,.065,.026,.046,box=True)
    part("Hips",gold,0,.17,1.069,.034,.012,.031)
    part("Neck",ink if bot else skin,0,0,1.524,.103,.103,.11)
    if bot:
        # Chest reactor, faceted jaw, wraparound visor and cooling fins.
        for radius,depth,c in [(.106,.151,ink),(.076,.173,gold),(.049,.19,light)]:
            part("Spine2",c,0,depth,1.36,radius,.034,radius)
        part("Head",gold,0,0,1.713,.234,.218,.229)
        part("Head",ink,0,.089,1.707,.239,.188,.105,box=True)
        part("Head",light,0,.113,1.711,.242,.177,.027,box=True)
        part("Head",gold,0,.108,1.603,.167,.136,.074,box=True)
        part("Head",ink,0,.239,1.615,.085,.014,.014,box=True)
        part("Head",ink,0,0,1.889,.028,.154,.058,box=True)
    else:
        # Short twist fade, knotted headband, broad eyebrows and focused eyes.
        part("Head",skin,0,.023,1.701,.193,.188,.209)
        part("Head",skin,0,.201,1.686,.044,.044,.036)
        part("Head",ink,0,-.046,1.795,.217,.195,.163)
        for i in range(13):
            a=i*2.4
            r=math.sqrt(i/13)*.172
            part("Head",ink,r*math.cos(a),r*math.sin(a)-.025,1.94-r*.43,.067,.071,.082,angle=math.sin(a)*.37)
        part("Head",blue,0,.001,1.814,.222,.214,.053)
        for i in (-1,1):
            part("Head",blue,.05*i,-.227,1.76,.032,.045,.092,angle=.52*i,box=True,tilt=-.62)
        part("Head",ink,0,.196,1.622,.056,.011,.012,angle=.13)
    for sign,side in [(1,"Left"),(-1,"Right")]:
        def add(bone,c,x,y,z,w,d,h,**args):
            part(side+bone if bone!="Head" else bone,c,sign*x,y,z,w,d,h,**args)
        if bot:
            for x,r,c in [(.213,.092,ink),(.238,.069,gold),(.256,.035,light)]:
                add("Head",c,x,.002,1.718,.034,r,r)
        else:
            add("Head",skin,.182,.005,1.696,.041,.034,.052)
            add("Head",gold,.201,.013,1.663,.017,.017,.017)
            add("Head",white,.081,.176,1.716,.052,.031,.057)
            add("Head",ink,.085,.201,1.712,.032,.019,.04)
            add("Head",white,.093,.219,1.727,.009,.006,.011)
            add("Head",ink,.082,.177,1.768,.067,.018,.016,angle=-sign*.22)
        # Split trunks, knee pads and high-top boots.
        add("UpLeg",ink if bot else skin,.109,.012,.722,.101,.106,.252,angle=-sign*.09)
        add("UpLeg",ink,.111,.018,.834,.115,.138,.147,box=True)
        add("UpLeg",glove,.112,.018,.72,.116,.134,.026,box=True)
        add("Leg",ink if bot else skin,.135,-.018,.347,.081,.085,.199)
        add("Leg",gold if bot else ink,.127,.032,.508,.085,.076,.088)
        add("Leg",ink if bot else blue,.146,-.028,.213,.098,.101,.146,box=True)
        add("Leg",trim,.144,-.027,.32,.101,.104,.026,box=True)
        add("Foot",trim,.155,.04,.092,.103,.161,.084,box=True)
        add("Foot",ink,.155,.04,.035,.106,.165,.029,box=True)
        add("Foot",glove,.155,.132,.097,.107,.083,.059)
        # Shoulder shells, forearm wraps and padded gloves with separate thumbs.
        add("Arm",body,.327,-.032,1.424,.182,.089,.091)
        add("Arm",gold if bot else skin,.229,-.026,1.428,.126,.127,.124)
        add("ForeArm",ink if bot else skin,.556,-.04,1.416,.158,.081,.082)
        add("ForeArm",trim,.636,-.04,1.42,.055,.096,.097,box=True)
        add("Hand",glove,.682,-.032,1.424,.069,.116,.118,box=True)
        add("Hand",trim,.687,-.032,1.424,.016,.119,.12,box=True)
        add("Hand",glove,.829,-.029,1.429,.168,.148,.153)
        add("Hand",glove,.776,.084,1.379,.097,.078,.087)
    bpy.ops.object.select_all(action="DESELECT")
    for o in pieces:
        o.select_set(True)
    bpy.context.view_layer.objects.active=pieces[0]
    bpy.ops.object.join()
    suit=bpy.context.object
    suit.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    suit.parent=rig
    suit.modifiers.new("Skeleton","ARMATURE").object=rig
    rig.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/(name+".glb")),use_selection=True,
        export_animations=False,export_texcoords=False,export_yup=True,export_skins=True)
    bpy.data.objects.remove(suit,do_unlink=True)
    pieces.clear()
