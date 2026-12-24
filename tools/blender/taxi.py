"""Lagos yellow cab. Blender -b -P taxi.py -- /path/to/taxi --export-only"""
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
# Cut out the actual cabin so the body paint never covers hands or laps.
cut = box("cabVolume",(1.55,1.91,1.16),(0,.045,1.025),"trim")
mod = shell.modifiers.new("cab opening", "BOOLEAN")
mod.operation="DIFFERENCE"
mod.object=cut
bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.data.objects.remove(cut,do_unlink=True)
box("chassis",(1.16,3.91,.12),(0,0,.33),"trim",body,bevel=.03)
box("carpet",(1.54,1.9,.016),(0,.045,.454),"liner",body)
mat("saddle","#935735")
mat("piping","#ddad77")
mat("vinyl","#1a2027")
mat("dashLight","#76e7bb")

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
# Padded dashboard, instrument binnacle and twin vents above the radio.
box("dash",(1.52,.355,.20),(0,-.791,.901),"vinyl",body,bevel=.055)
box("binnacle",(.435,.242,.118),(.36,-.734,1.009),"liner",body,bevel=.056)
box("dashBand",(1.40,.021,.022),(0,-.61,.899),"saddle",body)
for x in (.275,.445):
    cyl("dial",.049,.024,(x,-.607,.987),"vinyl",body,rot=(math.pi/2,0,0),seg=10)
    beam((x,-.591,.987),(x+.022,-.591,1.011),.006,"dashLight")
for x in (-.618,-.065,.065,.625):
    box("vent",(.115,.026,.055),(x,-.61,.945),"liner",body)
    box("louvre",(.1,.01,.014),(x,-.596,.945),"chrome",body)
box("console",(.177,.491,.198),(0,-.42,.669),"liner",body,bevel=.034)
box("radio",(.151,.065,.101),(0,-.591,.831),"vinyl",body)
box("display",(.10,.012,.037),(0,-.555,.842),"dashLight",body)
beam((0,-.355,.755),(0,-.301,.887),.035,"chrome")
sphere("shifter",.042,(0,-.301,.887),"vinyl",body)
# Tilt the steering column and set the grips at the driver's wrist positions.
hub = Vector((.36,-.42,.975))
beam((.36,-.65,.858),hub,.068,"liner")
def grip(angle):
    return hub+Vector((.161*math.cos(angle),-.063*math.sin(angle),.149*math.sin(angle)))
for i in range(20):
    beam(grip(i*math.pi/10),grip((i+1)*math.pi/10),.026,"vinyl")
for i in (0,10,15):
    beam(hub,grip(i*math.pi/10),.026,"liner")
box("horn",(.127,.048,.093),hub,"vinyl",body,bevel=.018)
box("hubBadge",(.052,.006,.021),(.36,-.393,.975),"chrome",body)
beam((0,-.568,1.46),(0,-.504,1.351),.023,"trim")
box("rearView",(.255,.043,.078),(0,-.504,1.35),"vinyl",body,bevel=.016)
box("silvering",(.225,.008,.055),(0,-.481,1.35),"chrome",body)
box("headliner",(1.29,1.57,.015),(0,.21,1.448),"liner",body)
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
    box("doorCard",(.055,1.79,.487),(side*.756,.04,.711),"vinyl",body)
    box("armrest",(.104,.63,.075),(side*.706,-.157,.778),"saddle",body,bevel=.015)
    box("doorTrim",(.015,1.68,.021),(side*.724,.04,.908),"piping",body)
    box("cushion",(.512,.454,.117),(side*.36,-.11,.518),"saddle",body,bevel=.044)
    box("backrest",(.515,.127,.635),(side*.36,.19,.905),"saddle",body,bevel=.052)
    box("inset",(.351,.037,.489),(side*.36,.125,.896),"vinyl",body,bevel=.015)
    for dx in (-.186,.186):
        box("stitch",(.011,.01,.465),(side*.36+dx,.121,.909),"piping",body)
    box("headrest",(.277,.132,.181),(side*.36,.18,1.281),"saddle",body,bevel=.036)
    box("rearSeat",(.704,.14,.65),(side*.352,.926,.896),"saddle",body,bevel=.045)
    box("rearPad",(.509,.042,.46),(side*.352,.855,.917),"vinyl",body,bevel=.017)
    box("rearRest",(.24,.12,.15),(side*.36,.93,1.254),"saddle",body,bevel=.025)
    beam((side*.683,.839,1.203),(side*.21,.82,.696),.038,"trim")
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
