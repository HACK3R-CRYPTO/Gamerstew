"""Lagos yellow cab. Blender -b -P taxi.py -- /path/to/lagos-cab --export-only"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lowpoly import *

reset()
base_materials()
mat("paint", "#ffc21a", .38, .1)
mat("liner", "#303844")
body = empty("body")
axes = (-1.30, 1.28)

# The wheel openings follow each tyre, leaving space for suspension movement.
profile = [(-2.09,.29)]
for y in axes:
    profile += [(y+.39*math.cos(i*math.pi/12), .325+.39*math.sin(i*math.pi/12)) for i in range(12,-1,-1)]
profile.extend([(2.09,.29),(2.09,.87),(1.96,.95),(1.39,.97),(-1,.97),(-1.98,.87),(-2.09,.8)])
mesh = bpy.data.meshes.new("shell")
n = len(profile)
mesh.from_pydata([(x,y,z) for x in (-.855,.855) for y,z in profile],[],
                 [list(reversed(range(n))),list(range(n,2*n))]+
                 [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
shell = obj("shell",mesh,"paint",body)
mod = shell.modifiers.new("pressed edges","BEVEL")
mod.width=.043
mod.segments=2
bpy.context.view_layer.objects.active=shell
bpy.ops.object.modifier_apply(modifier=mod.name)
box("chassis",(1.16,3.91,.26),(0,0,.39),"trim",body,bevel=.03)

# Tapered windows and pillars share their corner coordinates.
def panel(name,verts,material):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],[(0,1,2,3)])
    obj(name,mesh,material,body)

def beam(a,b,w,material):
    delta=Vector(b)-Vector(a)
    bar=box("rail",(w,w,delta.length),(Vector(a)+Vector(b))*.5,material,body)
    bar.rotation_euler=delta.to_track_quat("Z","Y").to_euler()

box("roof",(1.38,1.66,.09),(0,.207,1.494),"paint",body,bevel=.041)
box("signBase",(.60,.22,.048),(0,-.12,1.56),"trim",body,bevel=.018)
box("sign",(.54,.185,.174),(0,-.12,1.653),"lamp",body,bevel=.024)
box("dash",(1.52,.29,.1),(0,-.796,.978),"liner",body)
box("rearShelf",(1.48,.38,.055),(0,1.1,.983),"liner",body)
for side in (-1,1):
    a=(side*.8,-1.04,.94)
    b=(side*.65,-.59,1.49)
    c=(side*.65,1.0,1.49)
    d=(side*.8,1.405,.95)
    panel("sideGlass",[a,b,c,d],"glass")
    for p,q in [(a,b),(c,d),(b,c)]: beam(p,q,.069,"paint")
    beam((side*.80,.215,.967),(side*.65,.215,1.49),.075,"trim")
    beam((side*.811,-1.06,.969),(side*.811,1.41,.969),.032,"trim")
    for y in (.18,1.02):
        box("pull",(.035,.157,.037),(side*.864,y-.1,.891),"chrome",body,bevel=.009)
    for z,height in ((.806,.068),(.744,.018)):
        box("stripe",(.016,4.03,height),(side*.856,0,z),"stripe",body)
    box("sideTrim",(.028,1.795,.065),(side*.853,0,.393),"trim",body)
    box("doorSeam",(.012,.009,.61),(side*.856,.23,.608),"trim",body)
    box("mirror",(.189,.115,.099),(side*.903,-.784,1.038),"trim",body,bevel=.027)
    box("mirrorGlass",(.144,.009,.066),(side*.918,-.726,1.041),"chrome",body)
    box("seat",(.49,.127,.55),(side*.36,.19,.974),"seat",body,bevel=.06)
    box("headrest",(.248,.125,.177),(side*.36,.18,1.244),"liner",body,bevel=.038)
    box("rearSeat",(.68,.14,.34),(side*.34,.926,1.053),"seat",body,bevel=.05)
    box("rearRest",(.24,.12,.15),(side*.36,.93,1.24),"liner",body,bevel=.025)
    for end in (-1,1):
        box("indicator",(.089,.044,.122),(side*.746,end*2.09,.677),"amber",body,bevel=.009)
    box("lampBezel",(.354,.057,.169),(side*.527,-2.094,.681),"chrome",body,bevel=.02)
    box("light",(.319,.06,.129),(side*.527,-2.101,.681),"lamp",body,bevel=.018)
    box("tail",(.427,.05,.122),(side*.491,2.09,.678),"tail",body,bevel=.014)
    box("reverse",(.088,.055,.119),(side*.31,2.094,.678),"rim",body)
    box("fog",(.163,.043,.062),(side*.594,-2.165,.389),"lamp",body,bevel=.013)
panel("windscreen",[(-.8,-1.04,.94),(.8,-1.04,.94),(.65,-.59,1.49),(-.65,-.59,1.49)],"glass")
panel("rear",[(.8,1.405,.95),(-.8,1.405,.95),(-.65,1,1.49),(.65,1,1.49)],"glass")
for x in (-.39,.31):
    beam((x-.25,-1.01,1.001),(x+.245,-.978,1.045),.021,"trim")
for end in (-1,1):
    box("bumper",(1.739,.145,.20),(0,end*2.09,.414),"trim",body,bevel=.04)
    box("rim",(1.56,.014,.02),(0,end*2.16,.478),"chrome",body)
box("grille",(.695,.053,.206),(0,-2.089,.669),"trim",body,bevel=.014)
for h in range(4):
    box("slat",(.64,.014,.013),(0,-2.12,.602+h*.044),"chrome",body)
cyl("badge",.052,.032,(0,-2.128,.665),"rim",body,rot=(math.pi/2,0,0),seg=12)
wheels = [wheel("wheel_"+str(i*2+j),s*.773,y,.324,.19,side=s,seg=20,spokes=6)
          for i,y in enumerate(axes) for j,s in enumerate((-1,1))]
finish(sys.argv[sys.argv.index("--")+1],[body]+wheels,[("cab",(4,-5,2.2))])
