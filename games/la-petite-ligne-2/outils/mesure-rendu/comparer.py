"""Écart point à point de deux dossiers d'images du banc (`banc.ts images`).

    duo-python outils/mesure-rendu/comparer.py <avant> <apres>

Par image: nombre de points différents, leur part (%), l'écart maximal d'un canal (0 à 255) et
l'écart moyen sur toute l'image.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def lire(chemin: Path) -> np.ndarray:
    return np.asarray(Image.open(chemin).convert("RGB"), dtype=np.int16)


def main() -> None:
    avant, apres = Path(sys.argv[1]), Path(sys.argv[2])
    sortie = {}
    for chemin in sorted(avant.glob("*.png")):
        ecart = np.abs(lire(chemin) - lire(apres / chemin.name)).max(axis=2)
        sortie[chemin.stem] = {
            "differents": int((ecart > 0).sum()),
            "part": round(float((ecart > 0).mean() * 100), 4),
            "maximum": int(ecart.max()),
            "moyen": round(float(ecart.mean()), 5),
        }
    print("\n".join(f"{nom}: {json.dumps(v)}" for nom, v in sortie.items()))


main()
