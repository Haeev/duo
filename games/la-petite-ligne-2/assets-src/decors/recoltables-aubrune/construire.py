"""Construit les récoltables d'Aubrune depuis `recoltables.toml` (Blender 5.2).

    duo-python construire.py --sortie <dossier des GLB> --cultures <donnees/commun/cultures>
        [--gabarits <fichier.toml>] [--blend <fichier.blend>]

Un GLB par fichier de `[fichiers]`: un nœud racine par modèle, nommé par son identifiant, une
primitive par matériau (noms stables), teinte dans `COLOR_0`, normales imposées (à plat, ou
rayonnantes pour le feuillage). Le manifeste commun `decors.json` du dossier de sortie reçoit les
entrées de cette chaîne (`source: "recoltables-aubrune"`), la table `materials` et les cultures
(`crops`); les entrées des autres chaînes sont gardées telles quelles. Un autre fichier de gabarits
qui porte sa propre `source` (`../reperes-communs/`) n'écrit que ses entrées et ses GLB.

La géométrie vient de `familles.py` (numpy seul): Blender ne fait que l'écrire en glTF.
"""

from __future__ import annotations

import json
import os
import sys
import tomllib

import bpy
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.insert(0, os.path.dirname(ICI))
sys.path.insert(0, os.path.join(ICI, "..", ".."))

import manifestes  # noqa: E402  (`assets-src/`)
from elagage import elaguer  # noqa: E402
from familles import FAMILLES, Contexte  # noqa: E402
from formes import MATERIAUX, Atelier  # noqa: E402
from quantifier_couleurs import quantifier  # noqa: E402  (teintes en 16 bits, `assets-src/decors/`)

SOURCE = "recoltables-aubrune"


def vider():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for bloc in (bpy.data.meshes, bpy.data.materials):
        for item in list(bloc):
            bloc.remove(item)


def materiau(nom: str):
    mat = bpy.data.materials.get(nom)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(nom)
    mat.use_backface_culling = True
    arbre = mat.node_tree
    bsdf = arbre.nodes.get("Principled BSDF")
    couleur = arbre.nodes.new("ShaderNodeVertexColor")
    couleur.layer_name = "Col"
    arbre.links.new(couleur.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.9
    return mat


def _lineaire(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def objet(s: Atelier, nom: str):
    """Un objet Blender depuis un atelier. Repère: Blender (x, y, z) = jeu (x, -z, y).

    Les parties mobiles de l'atelier (`Atelier.noeud`) deviennent des objets enfants, nommés et
    posés à leur pivot: l'export en fait des nœuds enfants du modèle, que le jeu fait tourner."""
    dans = set()
    for _, debut, fin, _, _ in s.noeuds:
        dans.update(range(debut, fin))
    ob = _objet([t for i, t in enumerate(s.tris) if i not in dans], nom)
    for nom_noeud, debut, fin, pivot, _ in s.noeuds:
        enfant = _objet(s.tris[debut:fin], nom_noeud, decale=np.array(pivot), carte=s.cartes.get(nom_noeud))
        if enfant.name != nom_noeud:
            raise SystemExit(f"{nom}: nom de partie mobile « {nom_noeud} » déjà pris par un autre objet")
        enfant.parent = ob
        enfant.location = (pivot[0], -pivot[2], pivot[1])
    return ob


def _objet(tris, nom: str, decale=None, carte=None):
    employes = [m for m in MATERIAUX if any(t[0] == m for t in tris)]
    rang = {m: i for i, m in enumerate(employes)}
    n = len(tris)
    pos = np.concatenate([t[1] for t in tris])
    uv = None
    if carte is not None:
        # Projection sur la face, avant le décalage au pivot: (0, 0) au coin bas gauche, (1, 1) en haut
        # à droite (v vers le haut, convention Blender; l'export glTF met le haut de l'image à v = 0).
        o, u, v = (np.asarray(c, dtype=float) for c in carte)
        uv = np.stack([(pos - o) @ u / (u @ u), (pos - o) @ v / (v @ v)], axis=1)
    if decale is not None:
        pos = pos - decale
    nor = np.concatenate([t[2] for t in tris])
    col = np.concatenate([t[3] for t in tris])
    sommets = np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], axis=1)
    normales = np.stack([nor[:, 0], -nor[:, 2], nor[:, 1]], axis=1)
    # Coins identiques (même place, même normale, même teinte): un seul sommet. Le GLB s'allège
    # d'autant (une touffe aux normales rayonnantes partage presque tous ses sommets).
    cle = np.concatenate([np.round(sommets, 5), np.round(normales, 3), np.round(col, 4)], axis=1)
    _, premiers, indices = np.unique(cle, axis=0, return_index=True, return_inverse=True)
    indices = np.asarray(indices).reshape(-1)
    me = bpy.data.meshes.new(nom)
    me.from_pydata(sommets[premiers].tolist(), [], indices.reshape(n, 3).tolist())
    me.polygons.foreach_set("material_index", [rang[t[0]] for t in tris])
    me.polygons.foreach_set("use_smooth", [True] * n)
    attribut = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    rgba = np.ones((3 * n, 4), dtype=np.float32)
    rgba[:, :3] = _lineaire(col.astype(np.float64))
    attribut.data.foreach_set("color", rgba.ravel())
    if uv is not None:
        couche = me.uv_layers.new(name="UVMap")
        couche.data.foreach_set("uv", uv.astype(np.float32).ravel())
    for m in employes:
        me.materials.append(materiau(m))
    me.update()
    # from_pydata garde l'ordre des coins: une normale par coin, telle que l'atelier l'a voulue.
    me.normals_split_custom_set(normales.tolist())
    ob = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def exporter(objets, chemin: str):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objets:
        ob.select_set(True)
        for enfant in ob.children:
            enfant.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=chemin, export_format="GLB", use_selection=True, export_extras=False, export_yup=True,
        export_apply=True, export_vertex_color="MATERIAL", export_normals=True, export_texcoords=True,
        export_animations=False, export_skins=False, export_morph=False,
    )
    # Blender écrit les teintes en flottants: on les range en 16 bits (budget de poids des décors).
    quantifier(chemin)


def lire_cultures(dossier: str) -> dict[str, dict]:
    out = {}
    for nom in sorted(os.listdir(dossier)):
        if nom.endswith(".json"):
            with open(os.path.join(dossier, nom), encoding="utf8") as f:
                fiche = json.load(f)
            out[fiche["id"]] = fiche
    return out


def batir(gabarits: dict, cultures: dict[str, dict]):
    """Tous les modèles: (liste de fiches de modèle, cultures du manifeste)."""
    ctx = Contexte(gabarits, cultures)
    modeles, recoltes, vus = [], {}, set()
    for entree in gabarits["modeles"]:
        famille = entree["famille"]
        if famille not in FAMILLES:
            raise SystemExit(f"{entree['id']}: famille inconnue « {famille} »")
        for m in FAMILLES[famille](entree, ctx.repeint(entree["repeint"]) if "repeint" in entree else ctx):
            if "culture" in m:
                recoltes[m["culture"]] = {"crop": m["fiche"], "stages": m["stages"], "thirsty": m["thirsty"]}
                continue
            if m["id"] in vus:
                raise SystemExit(f"identifiant en double: {m['id']}")
            vus.add(m["id"])
            # `elaguer = true`: les faces que personne ne voit partent (`elagage.py`, quelques
            # secondes par modèle). Pour les gros modèles faits de boîtes collées (trains).
            if entree.get("elaguer"):
                elaguer(m["atelier"])
            # `pose` d'une entrée: écarts de pose propres (taille lue à la caméra de jeu), à la
            # place de ceux de la famille, pour le modèle et ses variantes. Des états, `bare` seul les
            # reçoit: un meuble peut le montrer pour lui-même (les ronces à arracher, sans mûres).
            if "pose" in entree and m.get("etat") in (None, "bare"):
                m["jitter"] = {"yaw": bool(entree["pose"].get("cap", True)), "scale": list(entree["pose"]["echelle"])}
            m["famille"] = famille
            m["budget"] = entree.get("budget", gabarits["budgets"][m.pop("famille_budget", famille)])
            m["fichier"] = gabarits["fichiers"][famille]
            modeles.append(m)
    return modeles, recoltes


def fiche_de(m: dict, source: str) -> dict:
    s: Atelier = m["atelier"]
    bas, haut = s.boite()
    fiche = {
        "file": f"{m['fichier']}.glb",
        "family": m["famille"],
        "source": source,
        "triangles": s.triangles,
        "trianglesParMateriau": s.triangles_par_materiau(),
        "budget": m["budget"],
        "size": {"w": round(float(haut[0] - bas[0]), 3), "d": round(float(haut[2] - bas[2]), 3), "h": round(float(haut[1]), 3)},
        "bottom": round(float(bas[1]), 4),
    }
    # `seat` (assise: hauteur, bord avant) et `bed` (couchage) sont lus par le jeu.
    for cle in ("states", "variants", "jitter", "collision", "plants", "pourquoi", "top", "light", "seat", "bed"):

        if m.get(cle):
            fiche[cle] = m[cle]
    # Parties mobiles: nœuds enfants du modèle dans le GLB (nom, pivot, réglages pour le jeu).
    if s.noeuds:
        fiche["nodes"] = {nom: {"pivot": [round(c, 4) for c in pivot], **reglages} for nom, _, _, pivot, reglages in s.noeuds}
    if "etat" in m:
        fiche["stateOf"] = {"model": m["de"], "state": m["etat"]}
    if m.get("case"):
        fiche["cell"] = True
    return fiche


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    opt = {args[i][2:]: args[i + 1] for i in range(0, len(args) - 1, 2) if args[i].startswith("--")}
    with open(opt.get("gabarits", os.path.join(ICI, "recoltables.toml")), "rb") as f:
        gabarits = tomllib.load(f)
    source = gabarits.get("source", SOURCE)
    sortie = opt["sortie"]
    os.makedirs(sortie, exist_ok=True)
    modeles, recoltes = batir(gabarits, lire_cultures(opt["cultures"]))
    bpy.context.preferences.filepaths.save_version = 0
    vider()
    par_fichier: dict[str, list] = {}
    fiches = {}
    erreurs = 0
    for m in modeles:
        fiche = fiche_de(m, source)
        par_plant = fiche["triangles"] / m.get("plants", 1)
        etat = "ok" if par_plant <= fiche["budget"] else "HORS BUDGET"
        erreurs += etat != "ok"
        print(f"RECOLTABLE {m['id']:<28} {fiche['triangles']:>5} tri (budget {fiche['budget']}{' par plant' if 'plants' in m else ''})  {fiche['size']}  {etat}")
        par_fichier.setdefault(m["fichier"], []).append(objet(m["atelier"], m["id"]))
        fiches[m["id"]] = fiche
    for nom, objets in par_fichier.items():
        exporter(objets, os.path.join(sortie, f"{nom}.glb"))
        print(f"FICHIER {nom}.glb: {len(objets)} modèles, {os.path.getsize(os.path.join(sortie, nom + '.glb')) // 1024} Ko")
    if "blend" in opt:
        bpy.ops.wm.save_as_mainfile(filepath=opt["blend"])
    # Manifeste commun: on y remplace les entrées de cette chaîne, les autres restent.
    chemin = os.path.join(sortie, "decors.json")
    manifeste = {"format": "duo-decors/1", "models": {}}
    if os.path.exists(chemin):
        with open(chemin, encoding="utf8") as f:
            manifeste = json.load(f)
    for ident in [i for i, e in manifeste["models"].items() if e.get("source") == source]:
        del manifeste["models"][ident]
    for ident, fiche in fiches.items():
        if ident in manifeste["models"]:
            print(f"RECOLTABLE {ident}: identifiant déjà pris par une autre chaîne du manifeste")
            erreurs += 1
            continue
        manifeste["models"][ident] = fiche
    if source != SOURCE:
        manifestes.ecrire(chemin, manifeste, trier=True)
        print(f"CONSTRUCTION {source}: {len(fiches)} modèles, {erreurs} erreur(s)")
        sys.exit(1 if erreurs else 0)
    manifeste["materials"] = {nom: {"layer": regle["couche"], **({"kind": regle["nature"]} if "nature" in regle else {})} for nom, regle in gabarits["materiaux"].items()}
    manifeste["crops"] = recoltes
    manifestes.ecrire(chemin, manifeste, trier=True)
    total = sum(f["triangles"] for f in fiches.values())
    print(f"CONSTRUCTION recoltables: {len(fiches)} modèles, {len(recoltes)} cultures, {total} triangles, {erreurs} erreur(s)")
    if erreurs:
        sys.exit(1)


if __name__ == "__main__":
    main()
