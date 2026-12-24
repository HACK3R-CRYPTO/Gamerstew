"""From frontend run blender -b --factory-startup -P tools/transformer.py.

Metres, front is Blender -Y (glTF +Z). Each moving part has a local pivot.
"""
import bpy
import math
import os
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = []
tank, edge, shadow, black = "658587", "95b0a9", "34454a", "18212b"
yellow, white, steel, copper = "ffb825", "f3e9cf", "b9bcba", "c37a4a"


def paint(color, bevel=0):
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new("Chamfer", "BEVEL")
        mod.width, mod.segments = bevel, 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    layer = obj.data.color_attributes.new(name="Enamel", type="BYTE_COLOR", domain="POINT")
    rgb = tuple(int(color[i:i+2], 16)/255 for i in (0, 2, 4))
    for vertex in layer.data:
        vertex.color_srgb = (*rgb, 1)
    parts.append(obj)


def box(x, y, z, w, d, h, color, bevel=0, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    bpy.context.object.dimensions = (w, d, h)
    bpy.context.object.rotation_euler.y = tilt
    paint(color, bevel)


def pipe(a, b, r, color, sides=8):
    v = Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=r, depth=v.length,
        location=(Vector(b)+Vector(a))/2, rotation=v.to_track_quat("Z","Y").to_euler())
    paint(color)


def assemble(name):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.object.name = name
    parts.clear()


# Aggregate pad and black/yellow crash markings. Recessed foot rails.
box(0, 0, .11, 1.32, 1.02, .22, "99938b", .027)
box(0, -.507, .114, 1.23, .012, .13, black)
for i in range(-5, 6):
    box(.108*i, -.515, .114, .058, .008, .117, yellow, tilt=.47)
for x in (-.29, .29):
    box(x, 0, .275, .125, .8, .11, shadow, .012)
    for y in (-.365, .365):
        pipe((x, y, .325), (x, y, .35), .028, steel, 6)

# Oil tank, bolted seal and double skin. Deep fin gaps on both sides.
box(0, 0, .81, .88, .67, .98, tank, .045)
for z in (.35, 1.26):
    box(0, 0, z, .94, .73, .057, shadow, .012)
box(0, 0, 1.322, .992, .778, .073, edge, .016)
for y in (-.34, .34):
    for i in range(-2, 3):
        x = i * .21
        pipe((x, y, 1.35), (x, y, 1.38), .023, steel, 6)
for sign in (-1, 1):
    box(sign*.45, 0, .8, .05, .6, .768, shadow)
    for i in range(-4, 5):
        box(sign*.526, .071*i, .8, .16, .026, .75, tank, .009)
    for z in (.48, 1.12):
        box(sign*.61, 0, z, .022, .638, .048, edge)
    # Return loops in insulated cable from rear terminals to the tank.
    points = [(sign*.275, .14, 1.77), (sign*.275, .22, 1.827),
              (sign*.275, .377, 1.82), (sign*.275, .452, 1.69),
              (sign*.275, .45, 1.08), (sign*.275, .30, .96)]
    for a, b in zip(points, points[1:]):
        pipe(a, b, .019, black)
# Glazed porcelain sheds with copper terminals.
for x in (-.275, 0, .275):
    pipe((x,.14,1.35), (x,.14,1.42), .097, shadow, 10)
    pipe((x,.14,1.42), (x,.14,1.716), .043, "a94f2b", 10)
    for i in range(4):
        z = 1.423 + .069*i
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.09-.005*i,
            radius2=.058-.005*i, depth=.042, location=(x,.14,z))
        paint("dc7541")
    pipe((x,.14,1.7), (x,.14,1.776), .032, copper)
    pipe((x,.14,1.718), (x,.14,1.75), .05, steel, 6)
# Disconnect door and lockout, two hinges and voltmeter.
box(0, -.34, .803, .78, .057, .786, shadow, .016)
box(0, -.373, .803, .739, .042, .744, edge, .014)
for z in (.566, 1.03):
    pipe((-.37,-.395,z-.066), (-.37,-.395,z+.066), .023, steel)
box(0, -.399, .86, .30, .018, .574, black, .008)
for x in (-.118, .118):
    pipe((x, -.398, .87), (x, -.472, .87), .053, shadow)
for y, r, c in ((.401,.103,shadow), (.414,.081,white)):
    pipe((.254,-y,1.035), (.254,-y-.021,1.035), r, c, 16)
pipe((.254,-.438,1.035), (.296,-.438,1.074), .009, black)
for z in (.53,.58,.63,.68):
    box(.252, -.401, z, .148, .019, .022, shadow)
box(-.257,-.405,1.02,.16,.027,.21,black,.01)
box(-.257,-.422,1.02,.14,.01,.19,yellow)
for a,b in [((-.24,-.431,1.094),(-.287,-.431,1.018)),
            ((-.287,-.431,1.018),(-.226,-.431,1.032)),
            ((-.226,-.431,1.032),(-.276,-.431,.951))]:
    pipe(a,b,.013,black,5)
box(-.253,-.4,.714,.171,.022,.111,shadow)
for z in (.687,.713,.739):
    box(-.253,-.413,z,.125,.007,.009,steel)
# Status strip, lid lamp base and identifying rings.
box(0,-.372,1.233,.524,.031,.084,black,.01)
pipe((0,-.205,1.35), (0,-.205,1.406), .122, black, 12)
assemble("Cabinet")

# Moving yoke, centered at the axle. Ribbed red insulated grip.
pipe((-.155,0,0),(.155,0,0),.037,steel,12)
for s in (-1,1):
    box(.108*s, 0, .131, .032, .046, .262, steel, .007)
    pipe((.152*s,0,0),(.169*s,0,0),.026,copper,6)
pipe((-.172,0,.27),(.172,0,.27),.05,"f03d22",12)
for x in (-.165,-.098,.098,.165):
    pipe((x-.007,0,.27),(x+.007,0,.27),.055,"8a201a",12)
assemble("Disconnect")
bpy.ops.export_scene.gltf(filepath=os.path.abspath("public/world/models/transformer.glb"),
    export_format="GLB",export_vertex_color="ACTIVE",export_materials="NONE",export_normals=True,
    export_texcoords=False)
