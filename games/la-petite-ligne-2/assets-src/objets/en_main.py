"""Outils tenus en main pendant un geste: `assets/commun/objets/en-main.glb` et son manifeste `en-main.json`.

    duo-python en_main.py <dossier de sortie>            (lancé par construire_en_main.sh)

Lit `en_main.toml` (un outil par entrée: forme et couleurs) et `../personnages/prise.py` (prise de la main,
recopiée dans le manifeste pour le rendu). Chaque outil est construit dans le repère de la prise, en
coordonnées Blender: origine au milieu du poing, +Z le long du manche côté pouce, -Y vers le bout des
doigts (après export glTF: +Y côté pouce, +Z côté doigts). Couleurs de sommets, un seul matériau, normales
lisses avec arêtes vives au-delà de 70 degrés, moins de 150 triangles par outil.
"""
import json
import math
import os
import sys
import tomllib

import bpy  # noqa: I001 (bpy avant bmesh, sinon bmesh est introuvable)
import bmesh
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, "..", "personnages"))
from prise import GRIP, HANDS  # noqa: E402

OUT = os.path.abspath(sys.argv[-1])
MAX_TRIANGLES = 150

with open(os.path.join(ICI, "en_main.toml"), "rb") as fh:
    SPEC = tomllib.load(fh)
with open(os.path.join(ICI, "gabarits.toml"), "rb") as fh:
    LIEU = tomllib.load(fh)["couleurs_lieu"]
with open(os.path.join(ICI, "..", "personnages", "nuancier.json"), encoding="utf-8") as fh:
    NUANCIER = json.load(fh)


def palette():
    """Mêmes noms que les objets du sac (construire_objets.palette): nuancier, puis couleurs d'Aubrune."""
    out = {}
    for fam in ("tissus", "fixes", "cheveux", "cheveux_joueurs"):
        for name, hexa in NUANCIER.get(fam, []):
            out.setdefault(name, hexa)
    for name, hexa in LIEU.items():
        out.setdefault(name, hexa)
    return out


PAL = palette()


def V(x, y, z):
    return Vector((x, y, z))


class Part:
    """Sommets, faces (indices) et couleur (nom) de chaque face."""

    def __init__(self):
        self.verts, self.faces, self.colors = [], [], []

    def ring(self, center, u, v, rx, ry, n, phase=0.0):
        out = []
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            self.verts.append(center + u * (rx * math.cos(a)) + v * (ry * math.sin(a)))
            out.append(len(self.verts) - 1)
        return out

    def points(self, pts):
        base = len(self.verts)
        self.verts += pts
        return list(range(base, base + len(pts)))

    def loft(self, rings, colors, cap0=True, cap1=True):
        """Relie des anneaux de même taille (bandes de quadrilatères); `colors`: une couleur par bande ou une seule."""
        n = len(rings[0])
        for k in range(len(rings) - 1):
            a, b = rings[k], rings[k + 1]
            c = colors if isinstance(colors, str) else colors[k]
            for i in range(n):
                j = (i + 1) % n
                self.faces.append((a[i], a[j], b[j], b[i]))
                self.colors.append(c)
        first = colors if isinstance(colors, str) else colors[0]
        last = colors if isinstance(colors, str) else colors[-1]
        if cap0:
            self.faces.append(tuple(reversed(rings[0])))
            self.colors.append(first)
        if cap1:
            self.faces.append(tuple(rings[-1]))
            self.colors.append(last)

    def tube(self, path, radii, n, color, up=V(1, 0, 0), cap0=True, cap1=True, phase=0.0):
        """Tube le long d'une ligne brisée (anneaux perpendiculaires à la tangente)."""
        rings = []
        for i, p in enumerate(path):
            t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            u = (up - t * up.dot(t)).normalized()
            v = t.cross(u)
            r = radii[i] if isinstance(radii, (list, tuple)) else radii
            rx, ry = (r, r) if not isinstance(r, tuple) else r
            rings.append(self.ring(p, u, v, rx, ry, n, phase))
        self.loft(rings, color, cap0, cap1)


X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)


def spade(c):
    """Bêche: poing en haut du manche, poignée en T juste au-dessus; fer plat (face vers les doigts) à 1 m."""
    p = Part()
    p.tube([V(0, 0, -0.70), V(0, 0, 0.07)], 0.016, 6, c["manche"], phase=math.pi / 6)
    p.tube([V(-0.055, 0, 0.085), V(0.055, 0, 0.085)], 0.014, 6, c["manche"], up=Z, phase=math.pi / 6)
    p.tube([V(0, 0, -0.745), V(0, 0, -0.66)], [(0.03, 0.014), 0.019], 6, c["virole"], phase=0.0)
    rings = []
    for z, w, t in ((-0.745, 0.095, 0.010), (-0.87, 0.09, 0.007), (-0.985, 0.072, 0.004)):
        rings.append(p.points([V(w, 0, z), V(w * 0.5, t, z), V(-w * 0.5, t, z), V(-w, 0, z), V(-w * 0.5, -t, z), V(w * 0.5, -t, z)]))
    p.loft(rings, c["tete"])
    return p


def axe(c):
    """Hache à deux mains: tête au-dessus du poing côté pouce, tranchant vers les doigts, manche ovale."""
    p = Part()
    p.tube([V(0, 0, -0.20), V(0, 0, -0.16), V(0, 0, 0.43)], [(0.017, 0.022), (0.014, 0.018), (0.013, 0.017)], 6, c["manche"])
    rings = []
    for y, hx, z0, z1 in ((0.035, 0.017, 0.355, 0.425), (-0.02, 0.020, 0.35, 0.43), (-0.09, 0.009, 0.33, 0.448), (-0.135, 0.0015, 0.312, 0.462)):
        rings.append(p.points([V(hx, y, z0), V(hx, y, z1), V(-hx, y, z1), V(-hx, y, z0)]))
    p.loft(rings, [c["tete"], c["tete"], c["tranchant"]])
    return p


def hammer(c):
    """Marteau: tête à 0,25 au-dessus du poing, face (côté doigts) à 0,045, panne de l'autre côté.
    La tête est un tiers plus grosse que d'abord (lisibilité en jeu): la face reste à 0,045, là où
    le geste frappe, et la panne s'allonge vers l'arrière."""
    p = Part()
    g = 4 / 3
    p.tube([V(0, 0, -0.06), V(0, 0, 0.24)], [(0.012, 0.015), (0.011, 0.013)], 6, c["manche"])
    p.tube([V(0, -0.045, 0.25), V(0, -0.045 + 0.012 * g, 0.25), V(0, -0.045 + 0.075 * g, 0.25), V(0, -0.045 + 0.107 * g, 0.25)],
           [0.019 * g, 0.017 * g, 0.015 * g, (0.004 * g, 0.012 * g)], 6, c["tete"], up=Z, phase=math.pi / 6)
    return p


def can(c):
    """Arrosoir pendu par son anse (dans le poing, le long du pouce); corps vers les doigts, bec côté pouce."""
    p = Part()
    rings = [p.ring(V(0, y, 0), Z, X, r, r, 8, math.pi / 8) for y, r in ((-0.07, 0.072), (-0.09, 0.088), (-0.32, 0.088))]
    p.loft(rings, c["corps"])
    p.tube([V(0, -0.085, -0.074), V(0, -0.004, -0.05), V(0, -0.004, 0.05), V(0, -0.085, 0.074)], 0.009, 4, c["anse"], cap0=False, cap1=False,
           phase=math.pi / 4)
    base, tip = V(0, -0.28, 0.07), V(0, -0.135, 0.29)
    d = (tip - base).normalized()
    p.tube([base, tip], [0.017, 0.010], 5, c["bec"], up=X, cap0=False, cap1=False)
    u = X
    v = d.cross(u)
    p.loft([p.ring(tip, u, v, 0.010, 0.010, 5), p.ring(tip + d * 0.028, u, v, 0.026, 0.026, 5)], c["bec"], cap0=False, cap1=True)
    return p


def pouch(c):
    """Sachet de graines tenu par le col (pouce en haut): la toile pend sous le poing, l'ouverture au-dessus."""
    p = Part()
    rings = [p.ring(V(0, 0, z), X, Y, r, r * 0.9, 6, math.pi / 6)
             for z, r in ((0.078, 0.026), (0.058, 0.017), (-0.04, 0.032), (-0.09, 0.058), (-0.15, 0.056), (-0.19, 0.032))]
    p.loft(rings, [c["lien"], c["toile"], c["toile"], c["toile"], c["toile"]])
    return p


def rod(c):
    """Canne à pêche au coup: poing sur la poignée de liège, talon 0,30 m sous le poing, scion à 1,9 m côté
    pouce; un anneau au bout (d'où part la ligne)."""
    p = Part()
    p.tube([V(0, 0, -0.30), V(0, 0, -0.18), V(0, 0, 0.12), V(0, 0, 0.14)], [0.019, 0.021, 0.019, 0.013], 6, c["poignee"], phase=math.pi / 6)
    p.tube([V(0, 0, 0.14), V(0, 0, 0.9), V(0, 0, 1.9)], [0.012, 0.008, 0.004], 4, c["brin"], cap0=False, phase=math.pi / 4)
    p.tube([V(0, 0, 1.88), V(0, -0.02, 1.9)], 0.006, 4, c["anneau"], up=Z, phase=math.pi / 4)
    return p


def net(c):
    """Épuisette: poing au bout du manche, le cercle (rayon 0,17) à 1,05 m côté pouce, la poche de filet
    pend sous le cercle (côté des doigts du poing droit tourné vers le sol)."""
    p = Part()
    p.tube([V(0, 0, -0.06), V(0, 0, 0.88)], [0.016, 0.014], 6, c["manche"], phase=math.pi / 6)
    centre, r = V(0, 0, 1.05), 0.17
    ring = [centre + V(r * math.sin(2 * math.pi * i / 10), 0, -r * math.cos(2 * math.pi * i / 10)) for i in range(11)]
    p.tube(ring, 0.009, 4, c["cercle"], up=Y, cap0=False, cap1=False, phase=math.pi / 4)
    rings = [p.ring(centre + V(0, -d, 0), Z, X, rr, rr, 8, math.pi / 8) for d, rr in ((0.0, r * 0.97), (0.12, r * 0.75), (0.22, r * 0.3))]
    p.loft(rings, c["filet"], cap0=False, cap1=True)
    return p


def spoon(c):
    """Cuillère de bois tenue en poignard: le manche dans le poing, le cuilleron 0,25 m sous le poing (côté
    petit doigt), son creux tourné vers les doigts."""
    p = Part()
    p.tube([V(0, 0, 0.05), V(0, 0, -0.19)], [0.011, 0.009], 5, c["bois"], phase=math.pi / 5)
    rings = [p.ring(V(0, 0, z), X, Y, w, t, 6, math.pi / 6) for z, w, t in ((-0.19, 0.012, 0.006), (-0.215, 0.026, 0.012), (-0.255, 0.024, 0.011), (-0.275, 0.010, 0.006))]
    p.loft(rings, c["bois"])
    return p


def saw(c):
    """Scie égoïne: la poignée dans le poing, la lame file dans le prolongement de la main (côté des doigts,
    -Y), dents côté petit doigt (-Z); 0,46 m de lame, plus haute près de la poignée."""
    p = Part()
    # Poignée fermée: un cadre de bois autour du poing.
    p.tube([V(0, 0.03, -0.07), V(0, 0.03, 0.08), V(0, -0.04, 0.09), V(0, -0.06, -0.08), V(0, 0.03, -0.07)], 0.014, 4, c["poignee"], up=X,
           cap0=False, cap1=False, phase=math.pi / 4)
    t = 0.003
    blade = [V(t, -0.06, -0.09), V(t, -0.06, 0.04), V(t, -0.52, -0.03), V(t, -0.52, -0.09)]
    a = p.points(blade)
    b = p.points([V(-t, v.y, v.z) for v in blade])
    p.faces += [tuple(a), tuple(reversed(b)), (a[0], b[0], b[1], a[1]), (a[1], b[1], b[2], a[2]), (a[2], b[2], b[3], a[3]), (a[3], b[3], b[0], a[0])]
    p.colors += [c["lame"]] * 4 + [c["dents"]] * 2
    return p


def clarinet(c):
    """Clarinette: le corps passe dans le poing droit le long du pouce; le bec à 0,30 m côté pouce (aux
    lèvres), le pavillon à 0,32 m de l'autre côté."""
    p = Part()
    p.tube([V(0, 0, 0.32), V(0, 0, 0.28), V(0, 0, 0.26)], [0.006, 0.012, 0.014], 6, c["bec"], phase=math.pi / 6)
    p.tube([V(0, 0, 0.26), V(0, 0, -0.24)], [0.015, 0.016], 6, c["corps"], cap0=False, phase=math.pi / 6)
    p.tube([V(0, 0, 0.05), V(0, 0, 0.035)], 0.018, 6, c["bagues"], phase=math.pi / 6)
    p.tube([V(0, 0, -0.24), V(0, 0, -0.30), V(0, 0, -0.33)], [0.017, 0.026, 0.04], 6, c["corps"], cap0=False, cap1=False, phase=math.pi / 6)
    return p


def cornet(c):
    """Cornet à pistons tenu d'une main: l'embouchure à 0,30 m côté pouce (aux lèvres), la branche descend
    vers le poing, les trois pistons au-dessus du poing côté doigts, le pavillon s'ouvre au bout."""
    p = Part()
    p.tube([V(0, 0, 0.33), V(0, 0, 0.30), V(0, 0, 0.27)], [0.005, 0.011, 0.007], 4, c["embouchure"], phase=math.pi / 4)
    p.tube([V(0, 0, 0.27), V(0, 0, 0.10), V(0, -0.03, 0.04), V(0, -0.05, -0.08)], [0.009, 0.011, 0.013, 0.015], 5, c["cuivre"], cap0=False, cap1=False)
    p.loft([p.ring(V(0, -0.05, -0.08), X, Y, 0.015, 0.015, 7), p.ring(V(0, -0.055, -0.14), X, Y, 0.035, 0.035, 7), p.ring(V(0, -0.06, -0.18), X, Y, 0.066, 0.066, 7)],
           c["cuivre"], cap0=False, cap1=False)
    # Bloc des pistons sous les doigts, et la boucle de la coulisse de l'autre côté de la branche.
    p.tube([V(0, -0.075, 0.0), V(0, -0.075, 0.11)], 0.024, 6, c["pistons"], phase=math.pi / 6)
    loop = [V(0.0, -0.075 + 0.05 * math.sin(a), 0.055 + 0.07 * math.cos(a)) for a in (math.radians(d) for d in range(0, 361, 60))]
    p.tube(loop, 0.009, 4, c["cuivre"], up=X, cap0=False, cap1=False, phase=math.pi / 4)
    return p


FORMES = {"beche": spade, "hache": axe, "marteau": hammer, "arrosoir": can, "sachet": pouch,
          "canne": rod, "epuisette": net, "cuillere": spoon, "scie": saw, "clarinette": clarinet, "cornet": cornet}


def srgb(hexa):
    return tuple(int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (1.0,)


def material():
    mat = bpy.data.materials.new("objet-en-main")
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.75
    attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def build(spec, mat):
    oid = spec["id"]
    colors = {k: PAL[v] if v in PAL else sys.exit(f"{oid}: couleur « {v} » hors du nuancier") for k, v in spec["couleurs"].items()}
    part = FORMES[spec["forme"]](colors)
    me = bpy.data.meshes.new(oid)
    me.from_pydata([tuple(v) for v in part.verts], [], part.faces)
    me.validate()
    attr = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    for poly, name in zip(me.polygons, part.colors):
        for li in poly.loop_indices:
            attr.data[li].color_srgb = srgb(name)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(70))
    me.materials.append(mat)
    o = bpy.data.objects.new(oid, me)
    bpy.context.scene.collection.objects.link(o)
    tris = len(me.polygons)
    xs, ys, zs = zip(*[v.co for v in me.vertices])
    # Taille en glTF (x, y, z) = Blender (x, z, -y).
    size = [round(max(xs) - min(xs), 4), round(max(zs) - min(zs), 4), round(max(ys) - min(ys), 4)]
    return o, {"node": oid, "triangles": tris, "size": size}


def main():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    mat = material()
    models, errors = {}, []
    for spec in SPEC["outils"]:
        if spec["id"] in models:
            errors.append(f"{spec['id']}: identifiant en double")
        o, entry = build(spec, mat)
        # Port hors geste de la forme ([ports.<forme>] du toml), recopié tel quel pour le rendu.
        port = SPEC.get("ports", {}).get(spec["forme"])
        if port is not None:
            entry["carry"] = {k: port[k] for k in ("thumb", "fingers", "slide", "swing")}
        models[spec["id"]] = entry
        if entry["triangles"] > MAX_TRIANGLES:
            errors.append(f"{spec['id']}: {entry['triangles']} triangles (plus de {MAX_TRIANGLES})")
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "en-main.glb")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                              export_vertex_color="ACTIVE", export_materials="EXPORT", export_texcoords=False, export_normals=True,
                              export_animations=False)
    hands = {name: {"bone": h["bone"], "grip": list(GRIP), "thumb": list(h["thumb"])} for name, h in (("right", HANDS["R"]), ("left", HANDS["L"]))}
    with open(os.path.join(OUT, "en-main.json"), "w", encoding="utf-8") as fh:
        json.dump({"schema": 1, "file": "en-main.glb", "hands": hands, "models": models}, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print("EN_MAIN", json.dumps({k: v["triangles"] for k, v in models.items()}), os.path.getsize(path), "octets")
    if errors:
        sys.exit("EN_MAIN erreurs: " + "; ".join(errors))


main()
