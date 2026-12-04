"""Salle d'eau de la maison du garde (2026-12-04): la douche et le porte-serviette.

Famille `salle-d-eau` (fichier `aubrune-salle-d-eau.glb`), branchée dans `familles.py` comme les
autres familles; entrées dans `recoltables.toml` (`sorte`: `douche` ou `porte-serviette`).

Repère des meubles: origine au pied, au centre de la case, dos vers le mur (z = -0,5), façade vers +z.

Raisons d'être:
- douche: l'eau arrive par le tuyau de cuivre qui sort du sol derrière le bac (il vient de la
  pompe du jardin), le robinet est à hauteur de main (1,05 m), la pomme d'arrosoir au-dessus du
  milieu du bac; le bac de zinc retient l'eau et la rend par sa bonde (sous le caillebotis). La
  tringle court en L sur les deux côtés libres (flanc est et façade), sur trois montants plantés
  dans les rebords du bac. Le rideau (revue visuelle 3, défaut L7: la cabine crème à plis droits se
  lisait comme une armoire) est fait dans `decors_revue3.py`: toile bleue plissée, tirée sur le flanc
  et le tiers de la façade;
- porte-serviette: un valet sur pied (même raison: pas de mur dessiné où l'accrocher), deux patins,
  deux montants, deux barres enfoncées dans les montants, la serviette pliée sur la barre du haut
  (un pan devant, un pan derrière), à 1 m: on la prend en sortant du bac.
"""

from __future__ import annotations

from amenagements import _modele, barre, boite
from decors_revue3 import douche_rideau
from formes import Atelier, ton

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


SORTES = {"douche": douche_rideau, "porte-serviette": _porte_serviette}


def salle_d_eau(entree: dict, ctx) -> list[dict]:
    sorte = entree["sorte"]
    if sorte not in SORTES:
        raise SystemExit(f"{entree['id']}: sorte de salle d'eau inconnue « {sorte} »")
    s = Atelier(entree["graine"])
    SORTES[sorte](s, ctx)
    return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]


FAMILLES_SALLE_D_EAU = {"salle-d-eau": salle_d_eau}
