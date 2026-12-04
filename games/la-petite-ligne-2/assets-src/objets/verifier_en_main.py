"""Contrôle des outils tenus en main, sans Blender: `python3 verifier_en_main.py <assets/commun/objets>`.

Chaque modèle du manifeste a son nœud dans le GLB, des normales et des couleurs de sommets (COLOR_0), au
plus 150 triangles, un seul matériau commun, une taille plausible (de 5 cm à 1,2 m, sauf exception écrite et motivée dans TAILLES_ACCEPTEES), et la prise passe
par lui (origine du nœud dans sa boîte englobante, à 2 cm près).
"""
import json
import os
import struct
import sys

DIR = sys.argv[1]
MAX_TRIANGLES = 150
MAX_TAILLE = 1.2
# Exceptions au plafond de taille, chacune avec sa raison (décision du manager, 2026-12-04).
TAILLES_ACCEPTEES = {
    "held-rod": (2.4, "une canne à pêche au coup fait 2,2 m"),
    "held-net": (1.4, "une épuisette à long manche fait 1,3 m"),
}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path):
    data = open(path, "rb").read()
    jl = struct.unpack("<I", data[12:16])[0]
    g = json.loads(data[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack("<I", data[off:off + 4])[0]
    return g, data[off + 8:off + 8 + bl]


def positions(g, binary, index):
    a = g["accessors"][index]
    bv = g["bufferViews"][a["bufferView"]]
    start = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride", 12)
    return [struct.unpack_from("<3f", binary, start + i * stride) for i in range(a["count"])]


def main():
    manifest = json.load(open(os.path.join(DIR, "en-main.json"), encoding="utf-8"))
    g, binary = read_glb(os.path.join(DIR, manifest["file"]))
    errors = []
    if len(g.get("materials", [])) != 1:
        errors.append(f"{len(g.get('materials', []))} matériaux (un seul attendu)")
    nodes = {n.get("name"): n for n in g["nodes"]}
    for hand in ("right", "left"):
        if hand not in manifest["hands"]:
            errors.append(f"main {hand} absente du manifeste")
    for mid, model in manifest["models"].items():
        node = nodes.get(model["node"])
        if node is None or "mesh" not in node:
            errors.append(f"{mid}: nœud absent du GLB")
            continue
        if any(abs(c) > 1e-6 for c in node.get("translation", [0, 0, 0])) or "rotation" in node or "scale" in node:
            errors.append(f"{mid}: nœud déplacé (la prise doit rester à l'origine)")
        tris = 0
        lo, hi = [1e9] * 3, [-1e9] * 3
        for prim in g["meshes"][node["mesh"]]["primitives"]:
            attrs = prim["attributes"]
            for need in ("POSITION", "NORMAL", "COLOR_0"):
                if need not in attrs:
                    errors.append(f"{mid}: {need} manquant")
            tris += g["accessors"][prim["indices"]]["count"] // 3
            for pt in positions(g, binary, attrs["POSITION"]):
                lo = [min(a, b) for a, b in zip(lo, pt)]
                hi = [max(a, b) for a, b in zip(hi, pt)]
        if tris != model["triangles"] or tris > MAX_TRIANGLES:
            errors.append(f"{mid}: {tris} triangles (manifeste {model['triangles']}, plafond {MAX_TRIANGLES})")
        plafond = TAILLES_ACCEPTEES.get(mid, (MAX_TAILLE, ""))[0]
        if not 0.05 <= max(model["size"]) <= plafond:
            errors.append(f"{mid}: taille {model['size']} hors de 0,05 à {plafond} m")
        if any(a > 0.02 or b < -0.02 for a, b in zip(lo, hi)):
            errors.append(f"{mid}: la prise (origine) est hors du modèle")
    print(f"VERIFICATION en main: {len(manifest['models'])} outils, {len(errors)} erreur(s)")
    for e in errors:
        print("  -", e)
    sys.exit(1 if errors else 0)


main()
