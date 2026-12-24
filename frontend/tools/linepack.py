"""Build the line worker's pack. Run blender -b --factory-startup -P tools/linepack.py from frontend."""
import os
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
navy, trim, gold, amber, tape, steel, cord = '15243d','31445b','ffb222','d36615','ecfff6','9cbbc7','17b09d'


def paint(colour):
    ob = bpy.context.object
    attr = ob.data.color_attributes.new(name='Dye',type='BYTE_COLOR',domain='POINT')
    rgba = tuple(int(colour[i:i+2],16)/255 for i in [0,2,4])+(1,)
    for vertex in attr.data:
        vertex.color_srgb = rgba


def pouch(x,y,z,w,d,h,colour,r=.004):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    ob=bpy.context.object
    ob.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    edge=ob.modifiers.new('Bound edge','BEVEL')
    edge.width=r
    edge.segments=2 if r > .02 else 1
    bpy.ops.object.modifier_apply(modifier=edge.name)
    paint(colour)


def pipe(a,b,r,colour):
    delta = Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=r, depth=delta.length,
        location=(Vector(a)+Vector(b))/2, rotation=delta.to_track_quat('Z','Y').to_euler())
    paint(colour)


# Relative to the chest joint. Blender +Y is behind the player.
pouch(0,.145,-.07,.315,.132,.42,navy,.045)
pouch(0,.189,-.07,.32,.10,.383,amber,.04)
pouch(0,.205,-.065,.305,.094,.378,gold,.038)
pouch(0,.236,-.115,.264,.084,.20,navy,.027)
pouch(0,.264,-.113,.243,.036,.174,trim,.015)
pouch(0,.255,.058,.236,.016,.029,tape)
pouch(0,.254,.089,.211,.01,.009,navy)
pouch(.077,.263,.081,.014,.012,.034,steel)
# Sling, shoulder straps, reflective bands, quick-release buckles
pipe((-.06,.145,.123),(-.045,.145,.172),.012,trim)
pipe((.06,.145,.123),(.045,.145,.172),.012,trim)
pipe((-.045,.145,.172),(.045,.145,.172),.012,trim)
for s in [-1,1]:
    x=s*.114
    pouch(x,.055,.158,.044,.173,.022,navy)
    pouch(x,.112,.126,.044,.022,.075,navy)
    pouch(x,-.061,.145,.044,.088,.032,navy)
    pouch(x,-.103,.066,.044,.022,.156,navy)
    pouch(x,-.116,.042,.036,.01,.041,gold)
    pouch(x,-.103,-.058,.026,.017,.112,trim)
    pipe((x,-.103,-.109),(s*.15,.094,-.176),.011,trim)
    pouch(x,.23,-.228,.032,.038,.086,navy)
    pouch(x,.249,-.228,.037,.015,.029,steel)
    pouch(x,.258,-.228,.02,.007,.01,navy)
    pouch(s*.154,.155,-.168,.057,.103,.16,trim,.013)
    pouch(s*.154,.155,-.116,.063,.11,.021,cord)
    pipe((s*.155,.155,-.094),(s*.155,.155,.017),.021,navy)
    pipe((s*.155,.155,-.036),(s*.155,.155,.019),.023,cord)
    pipe((s*.155,.155,.019),(s*.155,.155,.027),.019,steel)

# Raised lightning patch
mesh=bpy.data.meshes.new('Lightning')
outline=[(-.018,.066),(.03,.066),(-.003,.014),(.042,.014),(-.024,-.071),(-.005,-.008),(-.045,-.008)]
mesh.from_pydata([(x,.285,z-.112) for x,z in outline],[],[list(range(7))])
mesh.update()
patch=bpy.data.objects.new('Bolt',mesh)
bpy.context.collection.objects.link(patch)
bpy.context.view_layer.objects.active=patch
paint(gold)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.context.object.name='Linepack'
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/world/models/linepack.glb'),
    export_format='GLB',export_vertex_color='ACTIVE',export_materials='NONE')
