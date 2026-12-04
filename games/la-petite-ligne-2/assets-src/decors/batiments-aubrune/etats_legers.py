"""États légers: un état d'un bâtiment ne livre que ce qui diffère du modèle de base.

    python3 etats_legers.py <base.glb> <etat-complet.glb>      (diagnostic: ce qui change)

Le modèle complet d'un état (`assembleur.assembler(..., etat)`, écrit par Blender) n'est plus
livré. On compare, matériau par matériau, ses triangles à ceux du modèle de base dans l'ordre du
fichier: les tranches identiques restent au modèle de base, seules les tranches qui changent
(volets clos, panneaux, planches clouées) vont dans une surcouche `<id>--<état>.glb`. Le manifeste
reçoit les `retouches`: par matériau, `[debut, fin, ajoutDebut, ajoutFin]` en triangles: les
triangles `debut..fin` du modèle de base sont remplacés par les triangles `ajoutDebut..ajoutFin`
de la surcouche (même matériau), à la même place. Le rendu (`src/rendu/lieu/batiments.ts`,
`composeState`) recompose l'état au chargement: même géométrie fusionnée qu'avant, un appel de
dessin par bâtiment, mais quelques Ko au lieu d'une copie entière du bâtiment.

Sans Blender ni dépendance autre que numpy: les GLB sont lus et la surcouche écrite ici.
"""

from __future__ import annotations

import difflib
import json
import struct
import sys

import numpy as np

ATTRIBUTS = ("POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0")
LARGEURS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
TYPES = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}


def lire(chemin: str) -> tuple[dict, bytes]:
    """Le JSON et le bloc binaire d'un GLB."""
    with open(chemin, "rb") as f:
        donnees = f.read()
    magie, _version, _taille = struct.unpack_from("<4sII", donnees, 0)
    if magie != b"glTF":
        raise ValueError(f"{chemin}: pas un GLB")
    longueur, _genre = struct.unpack_from("<I4s", donnees, 12)
    js = json.loads(donnees[20:20 + longueur])
    debut = 20 + longueur
    binaire = b""
    if debut < len(donnees):
        lb, _g = struct.unpack_from("<I4s", donnees, debut)
        binaire = donnees[debut + 8:debut + 8 + lb]
    return js, binaire


def _accesseur(js: dict, binaire: bytes, i: int) -> np.ndarray:
    a = js["accessors"][i]
    vue = js["bufferViews"][a["bufferView"]]
    n = LARGEURS[a["type"]]
    dtype = TYPES[a["componentType"]]
    debut = vue.get("byteOffset", 0) + a.get("byteOffset", 0)
    pas = vue.get("byteStride", 0)
    taille = np.dtype(dtype).itemsize * n
    if pas and pas != taille:
        raise ValueError("attributs entrelacés non pris en charge")
    return np.frombuffer(binaire, dtype=dtype, count=a["count"] * n, offset=debut).reshape(a["count"], n)


def primitives(chemin: str) -> dict[str, dict[str, np.ndarray]]:
    """Par nom de matériau: les attributs des sommets et les triangles (indices, n x 3)."""
    js, binaire = lire(chemin)
    sortie: dict[str, dict[str, np.ndarray]] = {}
    for maillage in js.get("meshes", []):
        for prim in maillage["primitives"]:
            nom = js["materials"][prim["material"]]["name"]
            if nom in sortie:
                raise ValueError(f"{chemin}: deux primitives du matériau « {nom} »")
            p = {cle: _accesseur(js, binaire, prim["attributes"][cle]).astype(np.float32) for cle in ATTRIBUTS}
            p["indices"] = _accesseur(js, binaire, prim["indices"]).reshape(-1, 3).astype(np.int64)
            sortie[nom] = p
    return sortie


def _sommets(p: dict[str, np.ndarray]) -> np.ndarray:
    return np.concatenate([p[cle] for cle in ATTRIBUTS], axis=1)


def _cles(p: dict[str, np.ndarray] | None) -> list[bytes]:
    """Un triangle = les valeurs exactes de ses trois sommets (tous attributs)."""
    if p is None:
        return []
    s = _sommets(p)
    return [s[t].tobytes() for t in p["indices"]]


def comparer(base: dict, etat: dict) -> tuple[dict[str, list[list[int]]], dict[str, np.ndarray]]:
    """Retouches par matériau et, par matériau, les triangles ajoutés (sommets n x 3 x 12)."""
    retouches: dict[str, list[list[int]]] = {}
    ajouts: dict[str, np.ndarray] = {}
    for nom in sorted(set(base) | set(etat)):
        cb, ce = _cles(base.get(nom)), _cles(etat.get(nom))
        ops, pris = [], []
        for genre, b0, b1, e0, e1 in difflib.SequenceMatcher(None, cb, ce, autojunk=False).get_opcodes():
            if genre == "equal":
                continue
            debut = sum(len(x) for x in pris)
            ops.append([b0, b1, debut, debut + (e1 - e0)])
            if e1 > e0:
                p = etat[nom]
                pris.append(_sommets(p)[p["indices"][e0:e1]])
        if ops:
            retouches[nom] = ops
        if pris:
            ajouts[nom] = np.concatenate(pris)
    return retouches, ajouts


def recomposer(base: dict, retouches: dict, ajouts: dict) -> dict[str, np.ndarray]:
    """Les triangles de l'état (sommets n x 3 x 12) rebâtis depuis la base: le contrôle."""
    sortie = {}
    for nom in sorted(set(base) | set(ajouts) | set(retouches)):
        p = base.get(nom)
        add = ajouts.get(nom)
        largeur = (_sommets(p) if p is not None else add).shape[-1]
        tris = _sommets(p)[p["indices"]] if p is not None else np.zeros((0, 3, largeur), np.float32)
        if add is None:
            add = np.zeros((0, 3, largeur), np.float32)
        morceaux, curseur = [], 0
        for b0, b1, a0, a1 in retouches.get(nom, []):
            morceaux += [tris[curseur:b0], add[a0:a1]]
            curseur = b1
        morceaux.append(tris[curseur:])
        r = np.concatenate(morceaux)
        if len(r):
            sortie[nom] = r
    return sortie


def ecrire_surcouche(chemin: str, noeud: str, ajouts: dict[str, np.ndarray], base_js: dict, largeurs: list[int]) -> None:
    """GLB minimal: un nœud `noeud`, une primitive par matériau ajouté, sommets dédoublonnés."""
    materiaux_base = {m["name"]: m for m in base_js.get("materials", [])}
    js: dict = {"asset": {"version": "2.0", "generator": "duo etats_legers.py"}, "scene": 0,
                "scenes": [{"nodes": [0]}], "nodes": [{"name": noeud, "mesh": 0}], "materials": [],
                "meshes": [{"name": noeud, "primitives": []}], "accessors": [], "bufferViews": [],
                "buffers": [{"byteLength": 0}]}
    binaire = bytearray()

    def vue(donnees: bytes, cible: int) -> int:
        while len(binaire) % 4:
            binaire.append(0)
        js["bufferViews"].append({"buffer": 0, "byteOffset": len(binaire), "byteLength": len(donnees), "target": cible})
        binaire.extend(donnees)
        return len(js["bufferViews"]) - 1

    bornes = np.cumsum([0, *largeurs])
    for nom in sorted(ajouts):
        tris = np.ascontiguousarray(ajouts[nom].reshape(-1, int(bornes[-1])), dtype=np.float32)
        # Sommets dédoublonnés au bit près (-0 et +0 restent distincts), dans l'ordre de leur
        # première apparition (le rendu numérote les morceaux ainsi).
        cles = tris.view(np.dtype((np.void, tris.itemsize * tris.shape[1]))).ravel()
        _u, premier, indices = np.unique(cles, return_index=True, return_inverse=True)
        ordre = np.argsort(premier, kind="stable")
        rang = np.empty_like(ordre)
        rang[ordre] = np.arange(len(ordre))
        sommets = tris[premier[ordre]]
        idx = rang[indices.ravel()]
        attributs = {}
        for k, cle in enumerate(ATTRIBUTS):
            a, b = int(bornes[k]), int(bornes[k + 1])
            col = np.ascontiguousarray(sommets[:, a:b])
            acc = {"bufferView": vue(col.tobytes(), 34962), "componentType": 5126, "count": len(col), "type": f"VEC{b - a}"}
            if cle == "POSITION":
                acc["min"] = col.min(axis=0).tolist()
                acc["max"] = col.max(axis=0).tolist()
            js["accessors"].append(acc)
            attributs[cle] = len(js["accessors"]) - 1
        petit = len(sommets) < 65536
        tab = idx.astype(np.uint16 if petit else np.uint32)
        js["accessors"].append({"bufferView": vue(tab.tobytes(), 34963), "componentType": 5123 if petit else 5125, "count": len(tab), "type": "SCALAR"})
        js["materials"].append(materiaux_base.get(nom, {"name": nom}))
        js["meshes"][0]["primitives"].append({"attributes": attributs, "indices": len(js["accessors"]) - 1, "material": len(js["materials"]) - 1})
    while len(binaire) % 4:
        binaire.append(0)
    js["buffers"][0]["byteLength"] = len(binaire)
    texte = json.dumps(js, separators=(",", ":")).encode("utf8")
    texte += b" " * ((4 - len(texte) % 4) % 4)
    with open(chemin, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(texte) + 8 + len(binaire)))
        f.write(struct.pack("<I4s", len(texte), b"JSON") + texte)
        f.write(struct.pack("<I4s", len(binaire), b"BIN\x00") + bytes(binaire))


def alleger(base_glb: str, complet_glb: str, surcouche: str | None, noeud: str) -> dict:
    """Compare l'état complet au modèle de base, écrit la surcouche (s'il y a des ajouts) et rend
    `retouches`, `triangles` (de l'état recomposé) et `ajoutes`. Lève une erreur si la
    recomposition ne redonne pas exactement l'état complet."""
    base, etat = primitives(base_glb), primitives(complet_glb)
    retouches, ajouts = comparer(base, etat)
    rebati = recomposer(base, retouches, ajouts)
    attendu = {nom: _sommets(p)[p["indices"]] for nom, p in etat.items() if len(p["indices"])}
    if set(rebati) != set(attendu) or any(not np.array_equal(rebati[n], attendu[n]) for n in attendu):
        raise ValueError(f"{complet_glb}: la recomposition ne redonne pas l'état complet")
    if ajouts and surcouche is not None:
        largeurs = [next(iter(etat.values()))[cle].shape[1] for cle in ATTRIBUTS]
        ecrire_surcouche(surcouche, noeud, ajouts, lire(base_glb)[0], largeurs)
        relu = primitives(surcouche)
        if set(relu) != set(ajouts) or any(not np.array_equal(_sommets(relu[n])[relu[n]["indices"]], t) for n, t in ajouts.items()):
            raise ValueError(f"{surcouche}: la surcouche relue ne redonne pas les triangles ajoutés")
    return {
        "retouches": retouches,
        "triangles": int(sum(len(t) for t in attendu.values())),
        "ajoutes": int(sum(len(t) for t in ajouts.values())),
    }


if __name__ == "__main__":
    b, e = primitives(sys.argv[1]), primitives(sys.argv[2])
    r, a = comparer(b, e)
    for nom, ops in r.items():
        print(nom, ops, len(a.get(nom, [])))
