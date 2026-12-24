"""From frontend run blender -b --factory-startup -P tools/hardhat.py.
All dimensions below are millimetres relative to the Mixamo head bone.
"""
import bpy
import os
from math import pi, sin, cos
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
gold, honey, edge = 'ffb313', 'ff9b0b', 'd26912'
tape, navy, slate, metal = 'fffde2', '17293a', '384957', '9ebaca'
N = 40


def paint(ob, colour):
    attr = ob.data.color_attributes.new(name='Enamel',type='BYTE_COLOR',domain='POINT')
    rgba = tuple(int(colour[i:i+2],16)/255 for i in [0,2,4])+(1,)
    for vertex in attr.data:
        vertex.color_srgb = rgba


def surface(name, rings, colour, loop=True, smooth=True):
    size=len(rings[0])
    faces=[]
    for j in range(len(rings)-1):
        for i in range(size if loop else size-1):
            a=j*size+i
            b=j*size+(i+1)%size
            faces.append([a,b,b+size,a+size])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([point for ring in rings for point in ring],[],faces)
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth=smooth
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(ob)
    paint(ob,colour)
    return ob


def axle(a,b,r,colour):
    v=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=r,depth=v.length,
        location=(Vector(a)+Vector(b))/2,rotation=v.to_track_quat('Z','Y').to_euler())
    paint(bpy.context.object,colour)


# The head extends 86 mm to each side, with hair rising 220 mm above the joint.
# Give it clearance under a slightly raked visor and an oval double-lip shell.
def oval(t,r,h,visor=0):
    f=cos(t)
    return (100*r*sin(t), -27-119*r*f-visor*max(0,f)**5, h+10*f-max(0,f)**5*visor*.18)


def ring(r,h,visor=0):
    return [oval(i*2*pi/N,r,h,visor) for i in range(N)]


shell=surface('Shell',[ring(r,h) for r,h in
    [(1,107),(1,130),(.99,149),(.972,164),(.93,179),(.87,194),(.78,208),(.66,218),
     (.51,226),(.33,231),(.16,234),(.01,235)]],gold)
surface('Underside',[ring(.76,106),ring(1.04,106,36),ring(1.05,108,36)],navy)
surface('Brim',[ring(1.05,108,36),ring(1.06,111,36),ring(1.05,114,36),ring(.997,117)],honey)
surface('Seam',[ring(1.004,124),ring(1.006,128),ring(1,129)],edge)

# Raised longitudinal strengthening ribs, arcing from brow to back.
for x in [-43,0,43]:
    ribs=[]
    width=12 if x==0 else 6
    for i in range(23):
        a=.13+(pi-.26)*i/22
        ribs.append([(x+u*width, -27-(118+h)*cos(a), 151+(85+h)*sin(a)+9*cos(a)-x*x*.005)
                     for u,h in [(-1,-6),(-.8,4),(-.55,9),(.55,9),(.8,4),(1,-6)]])

    surface('Crown rib',ribs,honey,loop=False)

# Retroreflective tape, side vents and a dark patch on the forehead.
def inset(start,end,h1,h2,colour,depth=1.008,count=12):
    surface('Inlay',[[oval(start+(end-start)*i/count,depth,h)
                      for i in range(count+1)] for h in [h1,h2]],colour,loop=False)


for side in [-1,1]:
    centre=pi/2*side
    inset(centre-.76,centre+.76,132,144,tape)
    for i in range(3):
        a=centre-.2+i*.15
        inset(a,a+.075,150,160,navy,.994,2)
    axle((side*98,4,116),(side*104,4,116),6,metal)
    axle((side*103,4,116),(side*105,4,116),2.5,navy)
inset(pi-.52,pi+.52,132,144,tape)
inset(-.25,.25,125,159,navy,1.015)
# Small insignia with a yellow diagonal flash.
surface('Flash',[[(-12,-149,144),(-3,-149,144)],[(3,-149,165),(13,-149,165)]],gold,False)
surface('Flash',[[(-10,-149,139),(-3,-149,139)],[(0,-149,153),(12,-149,153)]],gold,False)
# Suspension ratchet below the rear rim.
inset(pi-.74,pi+.74,82,105,navy,.922)
axle((0,79,96),(0,102,96),16,slate)
axle((0,102,96),(0,104,96),10,navy)
axle((0,104,96),(0,105,96),4,metal)
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active=shell
bpy.ops.object.join()
shell.name='SafetyHelmet'
shell.scale=(.001,.001,.001)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/world/models/safety-helmet.glb'),
    export_format='GLB',export_vertex_color='ACTIVE',export_materials='NONE',export_texcoords=False)
