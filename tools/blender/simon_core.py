"""Regenerate with blender -b --factory-startup -P tools/blender/simon_core.py.

Keep the XY face plane and Z travel axis in the GLB. The five moving
switches are separate nodes. All fixed hardware is batched by finish.
"""
from math import cos, sin, radians, pi, tau
from pathlib import Path
import bpy

out = Path(__file__).resolve().parents[2] / "frontend/public/games/simon-core.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def finish(name, rgb, metal, rough, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    slot = mat.node_tree.nodes.get("Principled BSDF").inputs
    slot["Base Color"].default_value = (*rgb, 1)
    slot["Metallic"].default_value = metal
    slot["Roughness"].default_value = rough
    if glow:
        slot["Emission Color"].default_value = (*rgb, 1)
        slot["Emission Strength"].default_value = glow
    return mat


def xy(r, angle):
    return r * cos(angle), r * sin(angle)


class Part:
    def __init__(self, name, material):
        self.name = name
        self.material = material
        self.verts, self.faces = [], []

    def lathe(self, profile, n=96, start=0, span=tau, shift=(0, 0), gap=0):
        """Turn a clockwise (radius, height) section. Gap is an edge inset."""
        closed = span == tau
        count = len(profile)
        first = len(self.verts)
        for i in range(n + int(not closed)):
            for radius, z in profile:
                a = start + gap / radius + (span - 2 * gap / radius) * i / n
                x, y = xy(radius, a)
                self.verts.append((x + shift[0], y + shift[1], z))
        for i in range(n):
            a = first + i * count
            b = first if closed and i == n - 1 else a + count
            for j in range(count):
                k = (j + 1) % count
                self.faces.append((a+j, a+k, b+k, b+j))
        if not closed:
            self.faces.extend([tuple(reversed(range(first, first + count))),
                               tuple(range(first + n * count, first + (n+1) * count))])

    def band(self, inner, outer, bottom, top, **kwargs):
        self.lathe([(inner, top), (outer, top), (outer, bottom), (inner, bottom)], **kwargs)

    def build(self, bevel=0):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(self.material)
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=radians(36))
        if bevel:
            mod = obj.modifiers.new("Rolled edge", "BEVEL")
            mod.use_clamp_overlap = False
            mod.width = bevel
            mod.segments = 4
            mod.angle_limit = radians(30)
            mod.harden_normals = True


shell = Part("Chassis", finish("Midnight", (.026, .033, .086), .54, .27))
shell.lathe([(.012, .016), (.913, .016), (.913, .062), (.922, .075),
             (.982, .075), (1, .058), (1, -.038), (.971, -.069),
             (.966, -.235), (.989, -.258), (.989, -.301), (.946, -.336), (.89, -.35), (.012, -.35)])
shell.band(.315, .363, 0, .108)
trim = Part("Bezels", finish("Titanium", (.26, .32, .50), .68, .24))
trim.lathe([(.981, .076), (.991, .074), (1.001, .059), (1.001, .041), (.981, .041)])
trim.band(.352, .365, .078, .11)
trim.band(.917, .925, .062, .076)
light = Part("LightGuides", finish("Ion", (.33, .65, 1), .12, .26, 1.15))
light.band(.986, .991, -.286, -.264)
trim.band(.966, .973, -.10, -.076)
light.band(.337, .345, .095, .111)
vents = Part("Intakes", finish("Carbon", (.004, .006, .013), .16, .42))
# Slotted cooling collar and recessed lower light pipe.
vents.band(.961, .971, -.224, -.109)
for slot in range(120):
    shell.band(.968, .978, -.218, -.115, n=2, start=slot*tau/120, span=.033)
trim.band(.977, .992, -.305, -.293)
for q in range(4):
    a = q * pi / 2
    light.band(.943, .965, .074, .077, n=5, start=a+radians(40), span=radians(10))
    for j in range(5):
        for side in (-1, 1):
            vents.band(.935, .974, .074, .078, n=1, start=a+radians(side*(5+j*3)-.8), span=radians(1.6))
    shift = xy(.953, a)
    trim.band(.009, .022, .074, .08, n=6, shift=shift)
    vents.band(.001, .01, .074, .079, n=6, shift=shift)

for hardware in (shell, trim, light, vents):
    hardware.build()

for quadrant, (name, rgb) in enumerate([
    ("cyan", (.004, .38, 1)), ("red", (.95, .009, .016)),
    ("yellow", (1, .55, .009)), ("green", (.002, .61, .16)),
]):
    pad = Part(name, finish(name + " resin", rgb, .055, .22, .065))
    pad.lathe([(.375,.184),(.504,.199),(.676,.202),(.805,.197),(.895,.181),(.895,.009),(.375,.009)], n=19, start=quadrant*pi/2, span=pi/2, gap=.028)
    pad.build(.026)

center = Part("purple", finish("Obsidian", (.038, .018, .105), .22, .24, .1))
center.lathe([(.001, .215), (.17, .21), (.267, .20), (.302, .186),
              (.318, .135), (.326, .119), (.326, .012), (.001, .012)], n=64)
center.build()
bpy.ops.export_scene.gltf(filepath=str(out), export_yup=False, export_apply=True,
                          export_animations=False, export_texcoords=False)
