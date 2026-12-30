"""Allège le GLB du tramway après l'export de Blender (glTF 2.0, `KHR_mesh_quantization`).

Quatre gestes, l'image ne change pas:
- noms: Blender refuse deux objets du même nom. Les parties mobiles s'exportent en
  `<modèle>@<partie>`; ici chaque nœud reprend son nom exact (`portes-gauche` dans les DEUX
  caisses), et chaque maillage garde le nom long (il ne prend ainsi la place d'aucun nœud);
- normales: des flottants (ou des entiers de 16 bits) aux octets signés (4 octets par sommet). Les faces d'une
  caisse regardent presque toutes le long d'un axe: exactes; les autres à moins d'un demi-degré;
- places: des flottants aux entiers de 16 bits, au pas de 1/4096 m (12 octets ramenés à 8, écart
  d'un huitième de millimètre). L'échelle qui les ramène en mètres est portée par un nœud sans nom
  glissé SOUS chaque nœud nommé: les nœuds que le jeu déplace ou étire gardent une échelle de 1;
- doublons: portières et marchepieds de la motrice et de la remorque sont les mêmes maillages,
  écrits une seule fois.
"""

from __future__ import annotations

import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

from quantifier_couleurs import _ecrire, _lire  # noqa: E402

BYTE, SHORT, FLOAT = 5120, 5122, 5126
SOURCES = {FLOAT: ("<f4", 4), SHORT: ("<i2", 2)}  # `quantifier_couleurs.py` a pu passer avant
PAS = 1 / 4096
TAILLES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
NOMBRES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
SEPARATEUR = "@"


def compacter(chemin: str) -> None:
    gltf, binaire = _lire(chemin)
    normales = {p["attributes"]["NORMAL"] for m in gltf["meshes"] for p in m["primitives"]}
    places = {p["attributes"]["POSITION"] for m in gltf["meshes"] for p in m["primitives"]}
    blocs: dict[tuple, bytearray] = {}
    rang_bloc: dict[tuple, int] = {}
    accesseurs: list[dict] = []
    rang_acc: dict[tuple, int] = {}
    nouveau: dict[int, int] = {}
    for i, acc in enumerate(gltf["accessors"]):
        vue = gltf["bufferViews"][acc["bufferView"]]
        element = TAILLES[acc["componentType"]] * NOMBRES[acc["type"]]
        pas = vue.get("byteStride", element)
        debut = vue.get("byteOffset", 0) + acc.get("byteOffset", 0)
        brut = binaire[debut:debut + pas * (acc["count"] - 1) + element]
        acc = {k: v for k, v in acc.items() if k not in ("bufferView", "byteOffset")}
        if i in normales and acc["componentType"] in SOURCES:
            genre_lu, large = SOURCES[acc["componentType"]]
            n = np.ndarray((acc["count"], 3), genre_lu, brut, strides=(pas, large)).astype(float)
            n /= np.linalg.norm(n, axis=1, keepdims=True)
            octets = np.zeros((acc["count"], 4), np.int8)
            octets[:, :3] = np.round(n * 127)
            brut, pas, element = octets.tobytes(), 4, 3
            acc["componentType"], acc["normalized"] = BYTE, True
            acc.pop("min", None)
            acc.pop("max", None)
        elif i in places and acc["componentType"] == FLOAT:
            v = np.ndarray((acc["count"], 3), "<f4", brut, strides=(pas, 4)).astype(float)
            entiers = np.zeros((acc["count"], 4), "<i2")
            entiers[:, :3] = np.round(v / PAS)
            brut, pas, element = entiers.tobytes(), 8, 6
            acc["componentType"] = SHORT
            acc["min"], acc["max"] = entiers[:, :3].min(0).tolist(), entiers[:, :3].max(0).tolist()
        # Une vue par sorte de données (pas, destination), les accesseurs s'y suivent.
        genre = (pas, element, vue.get("target"))
        octets_vus = blocs.setdefault(genre, bytearray())
        cle_bloc = (genre, brut)
        if cle_bloc not in rang_bloc:
            octets_vus += b"\0" * (-len(octets_vus) % 4)
            rang_bloc[cle_bloc] = len(octets_vus)
            octets_vus += brut + b"\0" * (-len(brut) % pas)
        acc["bufferView"] = list(blocs).index(genre)
        acc["byteOffset"] = rang_bloc[cle_bloc]
        cle = tuple(sorted((k, str(v)) for k, v in acc.items()))
        if cle not in rang_acc:
            rang_acc[cle] = len(accesseurs)
            accesseurs.append(acc)
        nouveau[i] = rang_acc[cle]
    vues, morceaux, fin = [], [], 0
    for (pas, element, cible), octets_vus in blocs.items():
        octets_vus += b"\0" * (-len(octets_vus) % 4)
        v = {"buffer": 0, "byteOffset": fin, "byteLength": len(octets_vus)}
        if pas != element:
            v["byteStride"] = pas
        if cible is not None:
            v["target"] = cible
        vues.append(v)
        morceaux.append(bytes(octets_vus))
        fin += len(octets_vus)
    maillages: list[dict] = []
    rang_maillage: dict[str, int] = {}
    place: dict[int, int] = {}
    for i, m in enumerate(gltf["meshes"]):
        for p in m["primitives"]:
            p["attributes"] = {nom: nouveau[a] for nom, a in p["attributes"].items()}
            if "indices" in p:
                p["indices"] = nouveau[p["indices"]]
        cle = str(m["primitives"])
        if cle not in rang_maillage:
            rang_maillage[cle] = len(maillages)
            maillages.append(m)
        place[i] = rang_maillage[cle]
    for noeud in list(gltf["nodes"]):
        noeud["name"] = noeud["name"].split(SEPARATEUR)[-1]
        if "mesh" in noeud:
            noeud["children"] = [len(gltf["nodes"]), *noeud.get("children", [])]
            gltf["nodes"].append({"mesh": place[noeud.pop("mesh")], "scale": [PAS] * 3})
    gltf.update(accessors=accesseurs, bufferViews=vues, meshes=maillages, buffers=[{"byteLength": fin}])
    for champ in ("extensionsUsed", "extensionsRequired"):
        gltf[champ] = sorted({*gltf.get(champ, []), "KHR_mesh_quantization"})
    _ecrire(chemin, gltf, b"".join(morceaux))
