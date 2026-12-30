"""Contrôle des bâtiments livrés, sans Blender.

    python3 verifier.py <dossier des GLB> <dossier des fiches> [plan.json [empreintes.json]]

Par fiche: entrée au manifeste, GLB lisible, un nœud du nom de la fiche, matériaux aux noms
stables, triangles comptés dans le fichier égaux au manifeste et sous le budget, rien sous le
sol (sauf une roue déclarée), murs sur l'emprise, débords déclarés. Avec le plan: emprise et
porte (façade, point du seuil) identiques à celles du plan. États: surcouche lisible au bon nœud,
retouches dans les bornes du modèle de base et de la surcouche, triangles recomposés égaux au
manifeste et sous le budget. Total des GLB sous 25 Mo. Avec les empreintes: chaque modèle est sorti de
la fiche telle qu'elle est aujourd'hui (une fiche refusée garde sinon son ancien modèle sans rien dire).
"""

import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from empreinte import empreinte  # noqa: E402

MATERIAUX = {"pierre", "moellon", "crepi", "tuile", "bois", "bardage", "volet", "vitre", "metal", "braise"}
POIDS_MAX = 25_000_000
DEBORD_MAX = 1.3
"""Débord de toit, marche de seuil, descente d'eau: ce qui dépasse de l'emprise sans le dire."""


def lire_glb(chemin):
    with open(chemin, "rb") as f:
        donnees = f.read()
    magie, _version, _taille = struct.unpack_from("<4sII", donnees, 0)
    if magie != b"glTF":
        raise ValueError("pas un GLB")
    longueur, genre = struct.unpack_from("<I4s", donnees, 12)
    if genre != b"JSON":
        raise ValueError("premier bloc inattendu")
    return json.loads(donnees[20:20 + longueur])


def controler(ident, fiche, entree, dossier, plan):
    erreurs, notes = [], []
    chemin = os.path.join(dossier, entree["fichier"])
    if not os.path.exists(chemin):
        return [f"{entree['fichier']} manque"], notes
    g = lire_glb(chemin)
    racines = [g["nodes"][i]["name"] for i in g["scenes"][0]["nodes"]]
    if racines != [ident]:
        erreurs.append(f"nœuds racines {racines}, attendu [{ident}]")
    noms = {m["name"] for m in g.get("materials", [])}
    if not noms <= MATERIAUX:
        erreurs.append(f"matériaux inconnus: {sorted(noms - MATERIAUX)}")
    triangles = 0
    bas, haut = [1e9] * 3, [-1e9] * 3
    for maillage in g["meshes"]:
        for prim in maillage["primitives"]:
            for cle in ("POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0"):
                if cle not in prim["attributes"]:
                    erreurs.append(f"attribut {cle} absent")
            triangles += g["accessors"][prim["indices"]]["count"] // 3
            acc = g["accessors"][prim["attributes"]["POSITION"]]
            bas = [min(a, b) for a, b in zip(bas, acc["min"])]
            haut = [max(a, b) for a, b in zip(haut, acc["max"])]
    if triangles != entree["triangles"]:
        erreurs.append(f"{triangles} triangles dans le fichier, {entree['triangles']} au manifeste")
    budget = fiche.get("budget", 6000)
    if triangles > budget:
        erreurs.append(f"{triangles} triangles pour un budget de {budget}")
    options = [o for c in [fiche, *fiche.get("annexes", [])] for o in c.get("options", [])]
    enfonce = max((o.get("enfonce", 0.6) for o in options if o["piece"] == "roue"), default=0.0)
    if bas[1] < -0.03 - (enfonce + 0.3 if enfonce else 0.0):
        erreurs.append(f"géométrie sous le sol: {bas[1]:.3f} m")
    w, d = fiche["emprise"]["largeur"], fiche["emprise"]["profondeur"]
    depasse = max(-w / 2 - bas[0], haut[0] - w / 2, -d / 2 - bas[2], haut[2] - d / 2)
    declare = any(o["piece"] in ("auvent", "roue", "escalier", "cheminee") and (o["piece"] != "cheminee" or o.get("forme") == "four") for o in options)
    if depasse > DEBORD_MAX and not declare:
        erreurs.append(f"dépasse l'emprise de {depasse:.2f} m sans option qui l'explique")
    elif depasse > DEBORD_MAX:
        notes.append(f"dépasse l'emprise de {depasse:.2f} m (auvent, roue, cheminée adossée ou escalier)")
    if fiche.get("murs", "pleins") == "pleins" and not fiche.get("place") and (haut[0] - bas[0] < w or haut[2] - bas[2] < d):
        erreurs.append("le modèle ne couvre pas son emprise")
    # États: une variante par état de la fiche, même nœud, mêmes matériaux, sous le même budget.
    variantes = entree.get("etats", {})
    for etat in fiche.get("etats", {}):
        v = variantes.get(etat)
        if v is None:
            erreurs.append(f"état « {etat} » absent du manifeste (relancer construire.sh)")
            continue
        # Un état léger (`etats_legers.py`): une surcouche (ou rien) et des retouches du modèle de base.
        base_par_mat = {g["materials"][p["material"]]["name"]: g["accessors"][p["indices"]]["count"] // 3 for m in g["meshes"] for p in m["primitives"]}
        ajout_par_mat = {}
        if v.get("fichier") is not None:
            cv = os.path.join(dossier, v["fichier"])
            if not os.path.exists(cv):
                erreurs.append(f"{v['fichier']} manque")
                continue
            gv = lire_glb(cv)
            if [gv["nodes"][i]["name"] for i in gv["scenes"][0]["nodes"]] != [ident]:
                erreurs.append(f"{v['fichier']}: le nœud racine doit être « {ident} »")
            if not {m["name"] for m in gv.get("materials", [])} <= MATERIAUX:
                erreurs.append(f"{v['fichier']}: matériaux inconnus")
            ajout_par_mat = {gv["materials"][p["material"]]["name"]: gv["accessors"][p["indices"]]["count"] // 3 for m in gv["meshes"] for p in m["primitives"]}
            if v.get("octets") != os.path.getsize(cv):
                erreurs.append(f"{v['fichier']}: {os.path.getsize(cv)} octets, {v.get('octets')} au manifeste")
        tv = sum(base_par_mat.values())
        for mat, ops in v.get("retouches", {}).items():
            fin_base, fin_ajout = 0, 0
            for b0, b1, a0, a1 in ops:
                if not (fin_base <= b0 <= b1 <= base_par_mat.get(mat, 0)) or a0 != fin_ajout or a1 < a0:
                    erreurs.append(f"état « {etat} », {mat}: retouche [{b0}, {b1}, {a0}, {a1}] hors du modèle ou dans le désordre")
                fin_base, fin_ajout = b1, a1
                tv += (a1 - a0) - (b1 - b0)
            if fin_ajout != ajout_par_mat.get(mat, 0):
                erreurs.append(f"état « {etat} », {mat}: {fin_ajout} triangles retouchés, {ajout_par_mat.get(mat, 0)} dans la surcouche")
        for mat in ajout_par_mat:
            if mat not in v.get("retouches", {}):
                erreurs.append(f"état « {etat} »: la surcouche a du {mat} qu'aucune retouche ne pose")
        if tv != v["triangles"]:
            erreurs.append(f"état « {etat} »: {tv} triangles recomposés, {v['triangles']} au manifeste")
        if tv > budget:
            erreurs.append(f"état « {etat} »: {tv} triangles pour un budget de {budget}")
        if v.get("eteint") and (v["fenetres"] or v["lueurs"]):
            erreurs.append(f"état « {etat} » éteint, mais des baies éclairées au manifeste")
    for etat in variantes:
        if etat not in fiche.get("etats", {}):
            erreurs.append(f"état « {etat} » au manifeste, plus dans la fiche (relancer construire.sh)")
    if plan is not None:
        b = next((p for p in plan["batiments"] if p["id"].replace("_", "-") == ident), None)
        if b is None:
            notes.append("absent du plan")
        else:
            if (b["rect"][2], b["rect"][3]) != (w, d):
                erreurs.append(f"emprise {w} x {d}, plan {b['rect'][2]} x {b['rect'][3]}")
            if b["porte"] is not None:
                if entree.get("porte") is None:
                    erreurs.append("le plan donne une porte, la fiche non")
                else:
                    px = b["porte"][0] - (b["rect"][0] + w / 2)
                    pz = b["porte"][1] - (b["rect"][1] + d / 2)
                    if abs(px - entree["porte"]["x"]) > 0.05 or abs(pz - entree["porte"]["z"]) > 0.05:
                        erreurs.append(f"porte en ({entree['porte']['x']}, {entree['porte']['z']}), plan ({px}, {pz})")
                    if b["gabarit"].get("facade_porte") != entree["porte"]["facade"]:
                        erreurs.append(f"porte façade {entree['porte']['facade']}, plan {b['gabarit'].get('facade_porte')}")
    return erreurs, notes


def main():
    dossier, fiches = sys.argv[1], sys.argv[2]
    plan = None
    if len(sys.argv) > 3:
        with open(sys.argv[3], encoding="utf8") as f:
            plan = json.load(f)
    with open(os.path.join(dossier, "batiments.json"), encoding="utf8") as f:
        manifeste = json.load(f)
    empreintes = None
    if len(sys.argv) > 4:
        with open(sys.argv[4], encoding="utf8") as f:
            empreintes = json.load(f)
    total_erreurs, poids, triangles = 0, 0, 0
    ids = []
    for nom in sorted(os.listdir(fiches)):
        if not nom.endswith(".json"):
            continue
        with open(os.path.join(fiches, nom), encoding="utf8") as f:
            fiche = json.load(f)
        ident = fiche["id"]
        ids.append(ident)
        if nom != f"{ident}.json":
            print(f"ERREUR {nom}: l'identifiant « {ident} » n'est pas le nom du fichier")
            total_erreurs += 1
        entree = manifeste["batiments"].get(ident)
        if entree is None:
            print(f"ERREUR {ident}: absent du manifeste (relancer construire.sh)")
            total_erreurs += 1
            continue
        erreurs, notes = controler(ident, fiche, entree, dossier, plan)
        if empreintes is not None and empreintes.get(ident) != empreinte(fiche):
            erreurs.append("la fiche a changé depuis son modèle, qui est l'ancien (relancer construire.sh avec cet identifiant)")
        poids += entree["octets"] + sum(v["octets"] for v in entree.get("etats", {}).values())
        triangles += entree["triangles"]
        for e in erreurs:
            print(f"ERREUR {ident}: {e}")
        for n in notes:
            print(f"note {ident}: {n}")
        total_erreurs += len(erreurs)
    for ident in manifeste["batiments"]:
        if ident not in ids:
            print(f"ERREUR {ident}: au manifeste sans fiche")
            total_erreurs += 1
    if plan is not None:
        for b in plan["batiments"]:
            if b["porte"] is not None and b["id"].replace("_", "-") not in ids:
                print(f"note: le bâtiment « {b['id']} » du plan n'a pas de fiche")
    pieces = os.path.join(dossier, "pieces", "pieces-aubrune.glb")
    if os.path.exists(pieces):
        poids += os.path.getsize(pieces)
    if poids > POIDS_MAX:
        print(f"ERREUR: {poids / 1e6:.1f} Mo de GLB pour un budget de {POIDS_MAX / 1e6:.0f} Mo")
        total_erreurs += 1
    print(f"VERIFICATION batiments: {len(ids)} fiches, {triangles} triangles, {poids / 1e6:.1f} Mo, {total_erreurs} erreur(s)")
    sys.exit(1 if total_erreurs else 0)


if __name__ == "__main__":
    main()
