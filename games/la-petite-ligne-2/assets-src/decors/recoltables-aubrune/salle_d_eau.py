"""Salle d'eau de la maison du garde (2026-12-04): la douche et le porte-serviette.

Famille `salle-d-eau` (fichier `aubrune-salle-d-eau.glb`), branchée dans `familles.py` comme les
autres familles; entrées dans `recoltables.toml` (`sorte`: `douche` ou `porte-serviette`).

Repère des meubles: origine au pied, au centre de la case, dos vers le mur (z = -0,5), façade vers +z.

Raisons d'être:
- douche: l'eau arrive par le tuyau de cuivre qui sort du sol derrière le bac (il vient de la
  pompe du jardin), le robinet est à hauteur de main (1,05 m), la pomme d'arrosoir au-dessus du
  milieu du bac; le bac de zinc retient l'eau et la rend par sa bonde (sous le caillebotis). Une
  cabine (revue visuelle 2, défaut N10, la douche n'était plus ouverte sur la pièce): la tringle
  court en L sur les deux côtés libres (flanc est et façade), sur trois montants plantés dans les
  rebords du bac; le rideau de toile, froncé au fond du flanc, couvre le flanc et les trois quarts
  de la façade; l'ouverture de 36 cm est restée du côté de la cloison, on entre par devant;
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
    # Cabine: la douche est dans un angle (dos et flanc ouest du modèle contre des cloisons), la
    # tringle court en L sur les deux côtés restés libres: le flanc est (x = +0,40) et la façade
    # (z = +0,40), à 2,05 m. Trois montants plantés dans les rebords du bac la portent: au coin
    # arrière du flanc, au coin de la façade, et au bout de la façade contre la cloison.
    r = 0.012
    for x, z in ((0.4, -0.44), (0.4, 0.4), (-0.4, 0.4)):
        colonne(s, x, z, 0.1, 2.056, 0.011, 6, "metal", laiton)
    s.tube([(0.4, 2.05, -0.44, r), (0.4, 2.05, 0.4, r), (-0.4, 2.05, 0.4, r)], 6, "metal", laiton, bouts=(True, True))
    # Rideau de toile tiré aux trois quarts: froncé au fond du flanc est, il couvre tout le flanc et
    # la façade jusqu'à x = -0,04; l'ouverture de 36 cm reste côté cloison, par où l'on entre.
    # Le bas pend à 17 cm du sol (au-dessus du rebord de 12 cm): l'eau reste dans le bac.
    haut, bas = 2.044, 0.17
    boite(s, 0.394, 0.406, bas, haut, -0.3, 0.397, "etoffe", rideau, tremble=0.0, sans="")
    boite(s, -0.04, 0.404, bas, haut, 0.394, 0.406, "etoffe", rideau, tremble=0.0, sans="")
    # Ourlet du haut, plus sombre, sous la tringle: on voit que la toile y est accrochée.
    boite(s, 0.391, 0.409, haut - 0.07, haut, -0.3, 0.399, "etoffe", pli, tremble=0.0, sans="")
    boite(s, -0.04, 0.407, haut - 0.07, haut, 0.391, 0.409, "etoffe", pli, tremble=0.0, sans="")
    # Plis verticaux, côté dehors (la caméra regarde du sud-ouest ou du sud): sur la façade et sur
    # le flanc, plus serrés et plus épais au froncé.
    for x in (0.33, 0.24, 0.15, 0.08):
        boite(s, x - 0.012, x + 0.012, bas + 0.02, haut - 0.075, 0.406, 0.416, "etoffe", pli, tremble=0.0, sans="")
    for z in (0.31, 0.16, 0.01):
        boite(s, 0.406, 0.416, bas + 0.02, haut - 0.075, z - 0.012, z + 0.012, "etoffe", pli, tremble=0.0, sans="")
    for k, z in enumerate((-0.24, -0.2, -0.16, -0.12)):
        boite(s, 0.406, 0.426 if k % 2 == 0 else 0.419, bas + 0.02, haut - 0.075, z - 0.016, z + 0.016, "etoffe", pli if k % 2 == 0 else rideau, tremble=0.0, sans="")
    # Bord libre de la façade, froncé aussi: deux plis épais qui bordent l'ouverture.
    for x in (-0.018, 0.02):
        boite(s, x - 0.014, x + 0.014, bas + 0.02, haut - 0.075, 0.406, 0.424, "etoffe", pli, tremble=0.0, sans="")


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
