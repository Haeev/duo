"""Contrôle par la mesure des sons livrés (écoute impossible ici).

Pour chaque OGG de `assets/commun/son/`: durée, sonie intégrée et momentanée maximale (ebur128 de
ffmpeg), crête, et pour les boucles le saut au raccord comparé aux sauts ordinaires.
Écrit `assets-src/son/mesures.csv`. Échoue si une crête dépasse -1 dBFS, si une boucle a un
raccord audible, ou si les pas sont inégaux: d'une variante à l'autre d'un même sol, ou d'un sol à
l'autre une fois le `volumeDb` de `sons.json` ajouté (même règle: tests/pas-niveaux.test.ts). Usage: duo-python assets-src/son/controler.py
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))

import numpy as np  # noqa: E402

import dsp  # noqa: E402

RACINE = Path(__file__).resolve().parents[2]
SONS = RACINE / "assets" / "commun" / "son"
DONNEES = RACINE / "src" / "audio" / "donnees"
ECART_VARIANTES_LU = 1.0
ECART_SOLS_LU = 3.0


def ebur128(fichier: Path) -> dict[str, float]:
    sortie = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(fichier), "-af", "apad=pad_dur=1,ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True, check=True).stderr
    bloc = sortie[sortie.rindex("Summary:"):]
    integre = float(re.search(r"I:\s+(-?[\d.]+) LUFS", bloc).group(1))
    crete = float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", bloc).group(1))
    momentanee = max(float(m) for m in re.findall(r"M:\s*(-?[\d.]+)", sortie))
    return {"integree": integre, "momentanee_max": momentanee, "crete": crete}


def raccord(x: np.ndarray) -> float:
    """Saut fin vers début, rapporté au 99,9e centile des sauts ordinaires de la boucle."""
    saut = abs(float(x[0] - x[-1]))
    return saut / (float(np.percentile(np.abs(np.diff(x)), 99.9)) + 1e-12)


def controler_pas(momentanees: dict[str, float]) -> int:
    """Nombre de fautes: variantes inégales d'un sol, sols trop éloignés entre eux en jeu."""
    sons = json.loads((DONNEES / "sons.json").read_text(encoding="utf-8"))
    surfaces = json.loads((DONNEES / "reglages.json").read_text(encoding="utf-8"))["steps"]["surfaces"]
    fautes = 0
    en_jeu = {}
    for son in sorted(set(surfaces.values())):
        niveaux = [momentanees[f] for f in sons[son]["files"]]
        en_jeu[son] = sum(niveaux) / len(niveaux) + sons[son]["volumeDb"]
        if max(niveaux) - min(niveaux) > ECART_VARIANTES_LU:
            print("PAS INEGAUX", son, niveaux)
            fautes += 1
    if max(en_jeu.values()) - min(en_jeu.values()) > ECART_SOLS_LU:
        print("SOLS INEGAUX", {son: round(n, 1) for son, n in en_jeu.items()})
        fautes += 1
    return fautes


def main() -> int:
    momentanees: dict[str, float] = {}
    lignes = ["fichier;duree_s;integree_lufs;momentanee_max_lufs;crete_dbfs;raccord"]
    erreurs = 0
    for f in sorted(SONS.rglob("*.ogg")):
        m = ebur128(f)
        x = dsp.mono(dsp.decoder(f, 2))
        boucle = f.parent.name == "ambiances"
        r = raccord(x) if boucle else None
        rel = f.relative_to(SONS).as_posix()
        momentanees[rel] = m["momentanee_max"]
        lignes.append(f"{rel};{len(x) / dsp.SR:.2f};{m['integree']:.1f};{m['momentanee_max']:.1f};{m['crete']:.1f};"
                      f"{'' if r is None else f'{r:.2f}'}")
        if m["crete"] > -1.0:
            print("CRETE TROP HAUTE", rel)
            erreurs += 1
        if r is not None and r > 1.5:
            print("RACCORD AUDIBLE", rel, r)
            erreurs += 1
    erreurs += controler_pas(momentanees)
    (Path(__file__).parent / "mesures.csv").write_text("\n".join(lignes) + "\n", encoding="utf-8")
    print("\n".join(lignes))
    return 1 if erreurs else 0


if __name__ == "__main__":
    sys.exit(main())
