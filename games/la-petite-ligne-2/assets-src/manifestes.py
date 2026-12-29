"""Écriture des manifestes fabriqués que le jeu embarque: une fiche par ligne.

Ces fichiers comptent tels quels dans le budget « données » (ADR 0029), indentation comprise.
Une fiche par ligne garde un diff par fiche sans payer un retour à la ligne par champ.
Personne ne les édite à la main: ce sont les générateurs voisins qui les écrivent.
"""

from __future__ import annotations

import json


def _une_ligne(valeur: object) -> str:
    return json.dumps(valeur, ensure_ascii=False)


def texte(manifeste: dict[str, object]) -> str:
    """Le même contenu, dans le même ordre: seuls les blancs changent d'un `json.dump` ordinaire."""
    champs = []
    for cle, valeur in manifeste.items():
        if isinstance(valeur, dict) and any(isinstance(v, (dict, list)) for v in valeur.values()):
            fiches = ",\n".join(f"{_une_ligne(k)}: {_une_ligne(v)}" for k, v in valeur.items())
            champs.append(f"{_une_ligne(cle)}: {{\n{fiches}\n}}")
        elif isinstance(valeur, list) and any(isinstance(v, (dict, list)) for v in valeur):
            fiches = ",\n".join(_une_ligne(v) for v in valeur)
            champs.append(f"{_une_ligne(cle)}: [\n{fiches}\n]")
        else:
            champs.append(f"{_une_ligne(cle)}: {_une_ligne(valeur)}")
    return "{\n" + ",\n".join(champs) + "\n}\n"


def ecrire(chemin: str, manifeste: dict[str, object], trier: bool = False) -> None:
    if trier:
        manifeste = json.loads(json.dumps(manifeste, ensure_ascii=False, sort_keys=True))
    with open(chemin, "w", encoding="utf-8", newline="\n") as f:
        f.write(texte(manifeste))
