"""Salle d'eau de la maison du garde (2026-12-04): la douche et le porte-serviette.

Famille `salle-d-eau` (fichier `aubrune-salle-d-eau.glb`), branchée dans `familles.py` comme les
autres familles; entrées dans `recoltables.toml` (`sorte`: `douche` ou `porte-serviette`).

Repère des meubles: origine au pied, au centre de la case, dos vers le mur (z = -0,5), façade vers +z.

Raisons d'être:
- douche: l'eau arrive par le tuyau de cuivre qui sort du sol derrière le bac (il vient de la
  pompe du jardin), le robinet est à hauteur de main (1,05 m), la pomme d'arrosoir au-dessus du
  milieu du bac; le bac de zinc retient l'eau et la rend par sa bonde (sous le caillebotis); la
  tringle est portée par deux montants plantés dans le rebord arrière (le mur du fond n'est pas
  dessiné à la caméra du jeu: rien n'y est accroché), le rideau pend dedans, au-dessus du rebord,
  tiré sur le côté gauche pour qu'on voie l'intérieur;
- porte-serviette: un valet sur pied (même raison: pas de mur dessiné où l'accrocher), deux patins,
  deux montants, deux barres enfoncées dans les montants, la serviette pliée sur la barre du haut
  (un pan devant, un pan derrière), à 1 m: on la prend en sortant du bac.
"""

from __future__ import annotations

from amenagements import _modele, barre, boite, colonne
from formes import Atelier, at, ton

def _douche(s: Atelier, ctx) -> None:
    zinc = ctx.tons("zinc")
    cuivre = ctx.un("cuivre")
    laiton = ctx.un("laiton")
    bois = ctx.tons("bois_clair")
    rideau = ctx.un("creme")
    pli = ton(rideau, 0.86)
    # Bac de zinc: un fond et quatre rebords (joints de 1 mm, aucune face confondue).
    boite(s, -0.399, 0.399, 0.0, 0.04, -0.419, 0.379, "metal", ton(zinc[0], 0.85), tremble=0.0)
    boite(s, -0.44, 0.44, 0.0, 0.12, 0.38, 0.42, "metal", zinc[1], tremble=0.0, dessus=zinc[0])
    boite(s, -0.44, 0.44, 0.0, 0.12, -0.46, -0.42, "metal", zinc[1], tremble=0.0, dessus=zinc[0])
    for x0, x1 in ((-0.44, -0.401), (0.401, 0.44)):
        boite(s, x0, x1, 0.0, 0.12, -0.419, 0.379, "metal", zinc[0], tremble=0.0, dessus=zinc[1])
    # Caillebotis de lattes posées sur le fond: on ne marche pas dans l'eau qui s'écoule.
    for k in range(5):
        z = -0.34 + k * 0.165
        boite(s, -0.36, 0.36, 0.04, 0.062, z - 0.05, z + 0.05, "bois", bois[k % len(bois)], tremble=0.0, sans="")
    # Tuyau d'arrivée: il sort du sol contre le mur (le mur sud n'est pas dessiné à la caméra du
    # jeu: rien n'est accroché à lui), derrière le bac.
    x_t, z_t = 0.3, -0.478
    colonne(s, x_t, z_t, 0.0, 1.93, 0.014, 6, "metal", cuivre)
    # Robinet à hauteur de main, croisillon devant.
    barre(s, (x_t, 1.05, z_t), (x_t, 1.05, -0.42), 0.01, 5, "metal", laiton)
    s.octa(0.035, 0.012, 0.035, at(x_t, 1.05, -0.412), "metal", ctx.un("peint_bleu"), dessus=ctx.un("peint_bleu"))
    # Col de la pomme, puis la pomme d'arrosoir au-dessus du milieu du bac.
    s.tube([(x_t, 1.92, z_t, 0.012), (x_t, 1.99, z_t + 0.02, 0.012), (0.04, 1.99, -0.12, 0.012)], 6, "metal", cuivre, bouts=(True, True))
    colonne(s, 0.04, -0.12, 1.905, 1.982, 0.075, 10, "metal", laiton, r1=0.026, dessus=laiton)
    # Tringle en U à 2,05 m, portée par deux montants plantés dans le rebord arrière du bac.
    r = 0.012
    for x in (-0.4, 0.4):
        colonne(s, x, -0.44, 0.1, 2.056, 0.011, 6, "metal", laiton)
    s.tube([(-0.4, 2.05, -0.44, r), (-0.4, 2.05, 0.38, r), (0.4, 2.05, 0.38, r), (0.4, 2.05, -0.44, r)], 6, "metal", laiton, bouts=(True, True))
    # Rideau tiré à gauche: un pan sur le côté, un pan replié sur le devant, au-dessus du rebord.
    boite(s, -0.406, -0.394, 0.17, 2.044, -0.05, 0.37, "etoffe", rideau, tremble=0.0, sans="")
    boite(s, -0.39, -0.16, 0.17, 2.044, 0.374, 0.386, "etoffe", rideau, tremble=0.0, sans="")
    for z in (0.02, 0.12, 0.22, 0.31):
        boite(s, -0.4075, -0.4055, 0.18, 2.03, z - 0.008, z + 0.008, "etoffe", pli, tremble=0.0, sans="")
    for x in (-0.33, -0.24):
        boite(s, x - 0.008, x + 0.008, 0.18, 2.03, 0.3855, 0.3875, "etoffe", pli, tremble=0.0, sans="")


def _porte_serviette(s: Atelier, ctx) -> None:
    """Valet de toilette sur pied: on ne l'accroche pas au mur sud, que la caméra ne montre pas."""
    bois = ctx.tons("bois_meuble")
    serviette = ctx.un("creme")
    bande = ctx.un("peint_bleu")
    z_m = -0.33
    # Deux pieds en patin, deux montants, deux barres enfoncées dans les montants.
    for sx in (-1, 1):
        x = sx * 0.22
        boite(s, x - 0.025, x + 0.025, 0.0, 0.05, -0.47, -0.19, "bois", bois[0], tremble=0.0)
        boite(s, x - 0.018, x + 0.018, 0.049, 1.0, z_m - 0.018, z_m + 0.018, "bois", bois[1], tremble=0.0, sans="")
    for y in (0.97, 0.55):
        barre(s, (-0.205, y, z_m), (0.205, y, z_m), 0.014, 6, "bois", bois[2 % len(bois)])
    # Serviette pliée sur la barre du haut: le dessus posé sur elle, un pan devant, un pan derrière.
    boite(s, -0.17, 0.17, 0.984, 0.995, z_m - 0.03, z_m + 0.03, "etoffe", serviette, tremble=0.0, sans="")
    boite(s, -0.17, 0.17, 0.6, 0.989, z_m + 0.018, z_m + 0.029, "etoffe", serviette, tremble=0.0, sans="")
    boite(s, -0.17, 0.17, 0.66, 0.989, z_m - 0.029, z_m - 0.018, "etoffe", ton(serviette, 0.9), tremble=0.0, sans="")
    for y in (0.64, 0.68):
        boite(s, -0.17, 0.17, y, y + 0.018, z_m + 0.0285, z_m + 0.0295, "etoffe", bande, tremble=0.0, sans="")


SORTES = {"douche": _douche, "porte-serviette": _porte_serviette}


def salle_d_eau(entree: dict, ctx) -> list[dict]:
    sorte = entree["sorte"]
    if sorte not in SORTES:
        raise SystemExit(f"{entree['id']}: sorte de salle d'eau inconnue « {sorte} »")
    s = Atelier(entree["graine"])
    SORTES[sorte](s, ctx)
    return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]


FAMILLES_SALLE_D_EAU = {"salle-d-eau": salle_d_eau}
