"""Construit les modèles de la ferme À PART, pour les regarder et les peser: rien n'est livré.

    duo-python etude_ferme.py --sortie <dossier> [--poses | --livrable]

Écrit `aubrune-ferme.glb` (un nœud par modèle; la vache et le veau, une fois par robe) et `ferme.json`,
leurs entrées de manifeste. `--poses`: en plus, la tête baissée quatre temps du pas, les oreilles couchées et une ruche ouverte, cuits. `--livrable`: une seule
vache, pour peser ce que le jeu chargerait. Échoue sur un budget dépassé ou un modèle qui descend sous le sol.
"""

from __future__ import annotations

import json
import math
import os
import sys
import tomllib

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.insert(0, os.path.join(ICI, "..", "recoltables-aubrune"))
sys.path.insert(0, os.path.join(ICI, ".."))

import numpy as np  # noqa: E402

from construire import exporter, objet, vider  # noqa: E402  (chaîne des récoltables)
from ferme import ALLURE, SORTES, Robe  # noqa: E402
from ville import Teintes  # noqa: E402


def poser(s, sorte: str, foulee: float | None, tete: float, queue: float = 0.0):
    """Cuit une pose dans les triangles, pour la planche: la tête et la queue tournent à leur pivot, les
    jambes suivent la même loi que `poseGait` (`src/rendu/circulation/allure.ts`), allure établie.
    `foulee`: place dans la foulée (0 à 1), `None` à l'arrêt."""
    a = ALLURE[sorte]
    dans = {}
    for nom, debut, fin, pivot, reglages in s.noeuds:
        angle = math.radians(tete if nom.endswith("tete") else queue)
        for i in range(debut, fin):
            dans[i] = (pivot, reglages["axe"], angle)
    # Arrière gauche, avant gauche, arrière droit, avant droit: un pied levé à la fois.
    jambes = [(-a["x"], a["arriere"], 0.0), (-a["x"], a["avant"], 0.75), (a["x"], a["arriere"], 0.5), (a["x"], a["avant"], 0.25)]
    # Une jambe à la fois: au sol les trois quarts du temps, en l'air le dernier quart.
    demi, sol = a["foulee"] * 0.75 / 2, 0.75
    for i, (mat, p, n, c) in enumerate(s.tris):
        q, m = p.copy(), n.copy()
        if i in dans:
            pivot, axe, angle = dans[i]
            co, si = math.cos(angle), math.sin(angle)
            u, v = (1, 2) if axe == "x" else (0, 1)
            r = q - np.array(pivot)
            q[:, u] = pivot[u] + r[:, u] * co - r[:, v] * si
            q[:, v] = pivot[v] + r[:, u] * si + r[:, v] * co
            m[:, u], m[:, v] = n[:, u] * co - n[:, v] * si, n[:, u] * si + n[:, v] * co
        elif foulee is not None:
            centre = p.mean(0)
            for x, z, phase in jambes:
                if abs(centre[0] - x) > 0.13 or abs(centre[2] - z) > 0.16 or p[:, 1].max() > a["hanche"] + 0.03:
                    continue
                u = (foulee + phase) % 1.0
                if u < sol:
                    hanche, genou = math.atan2(demi * (1 - 2 * u / sol), a["hanche"]), 0.0
                else:
                    t = (u - sol) / (1 - sol)
                    hanche = math.atan2(demi, a["hanche"]) * (2 * t * t * (3 - 2 * t) - 1)
                    genou = -0.8 * math.sin(math.pi * t)
                for j in range(3):
                    y, zz = p[j, 1], p[j, 2] - z
                    if p[j, 1] < a["genou"] - 1e-6:
                        dy = y - a["genou"]
                        y, zz = a["genou"] + dy * math.cos(genou) + zz * math.sin(genou), -dy * math.sin(genou) + zz * math.cos(genou)
                    dy = y - a["hanche"]
                    q[j, 1] = max(0.0, a["hanche"] + dy * math.cos(hanche) + zz * math.sin(hanche))
                    q[j, 2] = z - dy * math.sin(hanche) + zz * math.cos(hanche)
                k = np.cross(q[1] - q[0], q[2] - q[0])
                m[:] = k / (np.linalg.norm(k) + 1e-12)
                break
        s.tris[i] = (mat, q, m, c)
    s.noeuds = []


def tourner(s, debut, fin, pivot, matrice, vers=None):
    """Tourne une pièce autour de son pivot, puis la pose en `vers` (à défaut, sur place)."""
    m = np.array(matrice)
    for i in range(debut, fin):
        mat, p, n, c = s.tris[i]
        s.tris[i] = (mat, (p - np.array(pivot)) @ m.T + np.array(vers or pivot), n @ m.T, c)


def en_y(degres):
    c, s = math.cos(math.radians(degres)), math.sin(math.radians(degres))
    return [[c, 0, s], [0, 1, 0], [-s, 0, c]]


def en_x(degres):
    c, s = math.cos(math.radians(degres)), math.sin(math.radians(degres))
    return [[1, 0, 0], [0, c, -s], [0, s, c]]


# Oreilles couchées: l'angle vers l'arrière (degrés), `EAR_BACK` de `src/rendu/lieu/oreilles.ts`, et
# jusqu'où l'oreille peut rester plantée dans la tête (m). Au-delà de 80 degrés, son bout la retraverse.
COUCHEES, PLANTEE = 45, 0.035


def traverse(a, b):
    """Le triangle `a` coupe-t-il le triangle `b` ? Une arête de l'un perce l'autre."""
    for p, q in ((a, b), (b, a)):
        n = np.cross(q[1] - q[0], q[2] - q[0])
        for k in range(3):
            d0, d1 = np.dot(p[k] - q[0], n), np.dot(p[(k + 1) % 3] - q[0], n)
            if d0 * d1 >= 0:
                continue
            x = p[k] + (p[(k + 1) % 3] - p[k]) * d0 / (d0 - d1)
            if all(np.dot(np.cross(q[(i + 1) % 3] - q[i], x - q[i]), n) >= 0 for i in range(3)):
                yield x


def coucher_oreilles(s, angle=COUCHEES):
    """Oreilles en arrière: elle va bouger. Rend jusqu'où une oreille entre dans la tête (m, depuis sa
    racine): elle y est plantée, elle ne doit pas la retraverser plus loin."""
    dans = {i for debut, fin, _, _ in s.oreilles for i in range(debut, fin)}
    pire = 0.0
    for debut, fin, racine, cote in s.oreilles:
        tourner(s, debut, fin, racine, en_y(angle * cote))
        for i in range(debut, fin):
            for j, (_, p, _, _) in enumerate(s.tris):
                if j not in dans:
                    pire = max([pire, *(float(np.linalg.norm(x - np.array(racine))) for x in traverse(s.tris[i][1], p))])
    s.noeuds = []
    return pire


def ouvrir_ruche(s):
    """La ruche du milieu ouverte: son toit appuyé contre le pied du banc, derrière, à droite."""
    for nom, debut, fin, pivot, _ in s.noeuds:
        if nom.endswith("-toit-2"):
            tourner(s, debut, fin, pivot, np.array(en_x(70)) @ np.array(en_y(-45)), (-0.6, 0.23, -0.35))
    s.noeuds = []


# Poses de la planche: (nom, foulée, tête, queue). Tête positive: elle descend.
POSES = [("broute", None, 74.0, 8.0), ("pas-1", 0.0, 12.0, 0.0), ("pas-2", 0.25, 16.0, 10.0), ("pas-3", 0.5, 12.0, 0.0), ("pas-4", 0.75, 16.0, -10.0)]


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    sortie = args[args.index("--sortie") + 1]
    with open(os.path.join(ICI, "ferme.toml"), "rb") as f:
        gabarits = tomllib.load(f)
    t = Teintes(gabarits["teintes"])
    robes = gabarits["robes"]
    vider()
    objets, fiches, erreurs = [], {}, 0
    for e in gabarits["modeles"]:
        # `--livrable`: une seule vache, comme le jeu la chargera; il lui donnera ses robes.
        vaches = ["duchesse"] if "--livrable" in args else [r for r in robes if r != "veau"]
        habits = {"vache": vaches, "veau": ["veau"]}.get(e["sorte"], [None])
        for r in habits:
            ident = e["id"] if r is None or r == "veau" else f"{e['id']}-{r}"
            s = SORTES[e["sorte"]]({**e, "ident": ident}, t, None if r is None else Robe(robes[r], t))
            bas, haut = s.boite()
            fautes = []
            if s.triangles > e["budget"]:
                fautes.append(f"{s.triangles} triangles pour un budget de {e['budget']}")
            if bas[1] < -1e-6 and not e.get("tenu"):
                fautes.append(f"descend sous le sol ({bas[1]:.3f} m)")
            erreurs += bool(fautes)
            taille = {"w": round(float(haut[0] - bas[0]), 3), "d": round(float(haut[2] - bas[2]), 3), "h": round(float(haut[1] - (bas[1] if e.get("tenu") else 0.0)), 3)}
            print(f"FERME {ident:<16} {s.triangles:>4} tri (budget {e['budget']})  {taille}  {'; '.join(fautes) or 'ok'}")
            objets.append(objet(s, ident))
            fiche = {"file": "aubrune-ferme.glb", "family": "mobilier", "size": taille, "bottom": 0.0, "triangles": s.triangles, "budget": e["budget"], "trianglesParMateriau": s.triangles_par_materiau(), "source": "ferme-aubrune", "pourquoi": e["pourquoi"]}
            if s.noeuds:
                fiche["nodes"] = {nom: {"pivot": [round(c, 4) for c in pivot], **reglages} for nom, _, _, pivot, reglages in s.noeuds}
            fiches[ident] = fiche
            if "--poses" in args and r is not None:
                for nom, foulee, tete, queue in POSES:
                    pose = SORTES[e["sorte"]]({**e, "ident": f"{ident}-{nom}"}, t, Robe(robes[r], t))
                    poser(pose, e["sorte"], foulee, tete, queue)
                    objets.append(objet(pose, f"{ident}-{nom}"))
                    fiches[f"{ident}-{nom}"] = {k: v for k, v in fiche.items() if k != "nodes"}
            autre = {"vache": ("inquiete", coucher_oreilles), "ruches": ("ouvertes", ouvrir_ruche)}.get(e["sorte"])
            if "--poses" in args and autre is not None:
                nom, changer = autre
                pose = SORTES[e["sorte"]]({**e, "ident": f"{ident}-{nom}"}, t, None if r is None else Robe(robes[r], t))
                entre = changer(pose)
                if entre is not None:
                    print(f"OREILLES {ident}: plantées dans la tête jusqu'à {entre * 100:.1f} cm de leur racine")
                    erreurs += entre > PLANTEE
                objets.append(objet(pose, f"{ident}-{nom}"))
                fiches[f"{ident}-{nom}"] = {k: v for k, v in fiche.items() if k != "nodes"}
    os.makedirs(sortie, exist_ok=True)
    chemin = os.path.join(sortie, "aubrune-ferme.glb")
    exporter(objets, chemin)
    with open(os.path.join(sortie, "ferme.json"), "w", encoding="utf8") as f:
        json.dump({"models": fiches, "allure": ALLURE}, f, ensure_ascii=False, indent=1)
    print(f"ETUDE ferme-aubrune: {len(fiches)} modèles, {os.path.getsize(chemin)} octets, {erreurs} erreur(s)")
    if erreurs:
        raise SystemExit(1)


main()
