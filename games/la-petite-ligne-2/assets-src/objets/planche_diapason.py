"""Planche de contrôle du diapason: taille réelle sur une table à côté d'un mannequin de 1,80 m,
puis de près, avec une règle de 10 cm.

Usage: duo-python planche_diapason.py <dossier des GLB d'objets> <sortie-echelle.png> <sortie-pres.png>
"""
import math
import os
import sys

import bpy

DOSSIER, SORTIE_ECHELLE, SORTIE_PRES = (os.path.abspath(a) for a in sys.argv[-3:])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(DOSSIER, "instrument.glb"))
objs = {o.name: o for o in bpy.data.objects if o.type == "MESH"}
for nom in list(objs):
    if nom != "diapason":
        bpy.data.objects.remove(objs[nom], do_unlink=True)
dia = objs["diapason"]
dia.rotation_mode = "XYZ"


def gris(nom, teinte):
    m = bpy.data.materials.new(nom)
    m.diffuse_color = (*teinte, 1)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*teinte, 1)
    return m


def boite(nom, centre, taille, teinte):
    bpy.ops.mesh.primitive_cube_add(location=centre)
    o = bpy.context.active_object
    o.name = nom
    o.scale = (taille[0] / 2, taille[1] / 2, taille[2] / 2)
    o.data.materials.append(gris(nom, teinte))
    return o


# Mannequin de 1,80 m (corps cylindre + tête), table de 75 cm, diapason posé dessus à plat.
bpy.ops.mesh.primitive_cylinder_add(radius=0.16, depth=1.55, location=(-0.55, 0, 0.775))
bpy.context.active_object.data.materials.append(gris("mannequin", (0.55, 0.62, 0.7)))
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.11, location=(-0.55, 0, 1.69))
bpy.context.active_object.data.materials.append(gris("tete", (0.85, 0.7, 0.58)))
boite("table", (0.15, 0, 0.7), (0.7, 0.5, 0.05), (0.62, 0.46, 0.3))
for sx in (-1, 1):
    for sy in (-1, 1):
        boite("pied", (0.15 + sx * 0.3, sy * 0.2, 0.34), (0.05, 0.05, 0.68), (0.5, 0.36, 0.24))
dia.location = (0.15, 0.03, 0.725)
dia.rotation_euler = (0, 0, math.radians(20))

# Règle de 10 cm, graduée au centimètre, posée à côté pour la vue de près (hors de la vue d'échelle).
for i in range(11):
    h = 0.012 if i % 5 == 0 else 0.007
    boite("grad", (2.0 + i * 0.01, -0.07, 0.0), (0.0012, 0.003 + h, 0.002), (0.1, 0.1, 0.1))
boite("regle", (2.05, -0.06, -0.001), (0.1, 0.016, 0.002), (0.93, 0.88, 0.7))

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.device = "CPU"
scene.world = bpy.data.worlds.new("w")
bg = scene.world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.93, 0.9, 0.84, 1)
bg.inputs[1].default_value = 0.9
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3.0
sun.rotation_euler = (math.radians(40), math.radians(10), math.radians(-40))
scene.collection.objects.link(sun)
scene.view_settings.view_transform = "Standard"
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = "ORTHO"
cible = bpy.data.objects.new("cible", None)
scene.collection.objects.link(cible)
suit = cam.constraints.new("TRACK_TO")
suit.target = cible


def rendre(centre, echelle, sortie, w, h, el=25, az=15):
    cible.location = centre
    cam.data.ortho_scale = echelle
    d = 20
    e, a = math.radians(el), math.radians(az)
    cam.location = (centre[0] - d * math.cos(e) * math.sin(a), centre[1] - d * math.cos(e) * math.cos(a), centre[2] + d * math.sin(e))
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.filepath = sortie
    bpy.ops.render.render(write_still=True)


rendre((0.0, 0, 0.95), 2.1, SORTIE_ECHELLE, 900, 900, el=12, az=20)
# De près: diapason ramené sur la règle, 1:1 (la règle de 10 cm fait un tiers de l'image).
dia.location = (2.05, 0.0, 0.004)
dia.rotation_euler = (0, 0, math.radians(90))
rendre((2.05, 0, 0.0), 0.32, SORTIE_PRES, 900, 600, el=60, az=10)
print("PLANCHE", SORTIE_ECHELLE, SORTIE_PRES)
