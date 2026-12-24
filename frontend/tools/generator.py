"""Run from frontend with blender -b --factory-startup -P tools/generator.py."""
import bpy
import math
import os
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = []
black, steel, red, white, brass = "252734", "818a91", "db3823", "f0ebe0", "ffc252"


def part(color, bevel=0):
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new('Edge highlights', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    layer = obj.data.color_attributes.new(name='Paint', type='BYTE_COLOR', domain='POINT')
    rgb = tuple(int(color[i:i+2], 16)/255 for i in (0, 2, 4))
    for vertex in layer.data:
        vertex.color_srgb = (*rgb, 1)
    parts.append(obj)


def box(x, y, z, w, d, h, color, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z))
    bpy.context.object.dimensions = (w,d,h)
    part(color, bevel)


def tube(a, b, radius, color, sides=8):
    v = Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=v.length,
        location=(Vector(b)+Vector(a))/2, rotation=v.to_track_quat('Z','Y').to_euler())
    part(color)


# Square tubular crash cage, vibration pads, fuel tank and filler cap.
for x in [-.31,.31]:
    for y in [-.215,.215]:
        box(x,y,.025,.08,.08,.05,black,.008)
        tube((x,y,.04),(x,y,.55),.019,black)
    for z in [.055,.55]:
        tube((x,-.215,z),(x,.215,z),.019,black)
for y in [-.215,.215]:
    for z in [.055,.55]:
        tube((-.31,y,z),(.31,y,z),.018,black)
box(0,0,.10,.59,.39,.06,steel,.009)
box(0,0,.495,.58,.38,.11,red,.023)
box(0,0,.475,.596,.397,.012,"962a20")
tube((-.11,0,.545),(-.11,0,.58),.054,black,16)
box(.11,-.06,.553,.15,.08,.005,brass)
# Alternator, flywheel grille, motor fins and exhaust.
tube((0,0,.26),(.27,0,.26),.137,steel,16)
box(-.12,.02,.27,.24,.29,.26,black,.02)
for i in range(6):
    box(-.13,0,.28+i*.024,.255,.31,.009,steel)
tube((-.14,-.12,.26),(-.14,-.19,.26),.127,red,20)
tube((-.14,-.19,.26),(-.14,-.20,.26),.097,black,20)
tube((-.14,-.20,.26),(-.14,-.21,.26),.043,white,12)
for i in range(12):
    a = i*math.pi/6
    tube(*[(-.14+r*math.cos(a),-.204,.26+r*math.sin(a)) for r in (.046,.096)],.005,steel,5)
tube((.17,.14,.31),(.20,.205,.58),.027,black)
# Recessed control panel, outlets, voltmeter and rocker switch.
box(.145,-.158,.31,.274,.09,.214,red,.012)
box(.145,-.205,.31,.25,.01,.18,black)
for x in [.094,.193]:
    tube((x,-.21,.28),(x,-.23,.28),.04,steel,12)
    for dx in [-.012,.012]:
        box(x+dx,-.232,.28,.009,.005,.02,black)
box(.084,-.213,.36,.073,.01,.04,white)
box(.185,-.217,.36,.034,.018,.043,red)
box(.24,-.213,.36,.024,.01,.024,brass)
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
obj = bpy.context.object
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
obj.name = "Genset"
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/world/models/roadside-generator.glb'),
    export_format='GLB',export_vertex_color='ACTIVE',export_materials='NONE',export_normals=True)
