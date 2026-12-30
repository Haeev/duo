"""Teintes et normales des décors en entiers de 16 bits, tableaux identiques écrits une seule fois.

    python3 quantifier_couleurs.py <fichier.glb | dossier> [...]

Trois gestes sur place, l'image ne change pas:
- teintes (`COLOR_0`): des flottants 32 bits aux entiers 16 bits normalisés (glTF 2.0 de base);
- normales (`NORMAL`): pareil, écart sous 0,003 degré (extension `KHR_mesh_quantization`, que le
  chargeur du jeu lit sans décodeur). Teintes et normales: pas de 8 octets par sommet (6 utiles,
  alignement de 4 octets exigé par glTF), 4 octets de moins par sommet chacune;
- doublons: deux modèles aux mêmes positions, normales, teintes ou index partagent les mêmes octets.
  Le jeu copie chaque géométrie avant de la retoucher (`mergeNamed`), il peut donc les partager.

Pourquoi 16 bits et pas 8: les teintes sont rangées en linéaire et ne tombent pas sur des valeurs
sRGB entières; en octets, 3,9 % d'entre elles bougeraient jusqu'à 2,8 pas sRGB à l'écran (les
sombres surtout). En 16 bits, l'écart reste sous 0,02 pas sRGB. Des normales en octets (comme
`tramway-ville/compacter.py`) tourneraient jusqu'à un demi-degré.

Les positions et les index gardent leurs valeurs. Un fichier déjà passé est laissé tel quel
(relançable sans risque). Appelé à la fin de chaque export par `exporter` (`recoltables-aubrune/
construire.py`, donc aussi par `mobilier-ville/`); le jeu ramène tout en flottants à l'entrée
(`floatAttributes`, `src/rendu/lieu/decors.ts`).
"""

from __future__ import annotations

import json
import os
import struct
import sys

import numpy as np

FLOAT, UNSIGNED_SHORT, SHORT = 5126, 5123, 5122
EXTENSION = "KHR_mesh_quantization"
PAS = 8  # 3 x 2 octets, arrondi au multiple de 4 exigé par glTF pour un attribut de sommet


def _lire(chemin: str) -> tuple[dict, bytes]:
    with open(chemin, "rb") as f:
        data = f.read()
    magie, version, _ = struct.unpack_from("<III", data, 0)
    if magie != 0x46546C67 or version != 2:
        raise SystemExit(f"{chemin}: pas un GLB 2.0")
    n, genre = struct.unpack_from("<II", data, 12)
    if genre != 0x4E4F534A:
        raise SystemExit(f"{chemin}: premier bloc non JSON")
    gltf = json.loads(data[20:20 + n])
    debut = 20 + n
    m, genre = struct.unpack_from("<II", data, debut)
    if genre != 0x004E4942:
        raise SystemExit(f"{chemin}: second bloc non binaire")
    return gltf, data[debut + 8:debut + 8 + m]


def _ecrire(chemin: str, gltf: dict, binaire: bytes) -> None:
    texte = json.dumps(gltf, separators=(",", ":")).encode("utf8")
    texte += b" " * (-len(texte) % 4)
    binaire += b"\0" * (-len(binaire) % 4)
    total = 12 + 8 + len(texte) + 8 + len(binaire)
    with open(chemin, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(texte), 0x4E4F534A))
        f.write(texte)
        f.write(struct.pack("<II", len(binaire), 0x004E4942))
        f.write(binaire)


def _attributs(gltf: dict, nom: str) -> list[int]:
    return sorted({
        p["attributes"][nom]
        for m in gltf.get("meshes", []) for p in m.get("primitives", []) if nom in p.get("attributes", {})
    })


def _en_entiers(valeurs: np.ndarray, nom: str) -> np.ndarray:
    if nom == "COLOR_0":
        return np.round(np.clip(valeurs, 0.0, 1.0) * 65535.0).astype("<u2")
    return np.round(np.clip(valeurs, -1.0, 1.0) * 32767.0).astype("<i2")


def quantifier(chemin: str) -> tuple[int, int]:
    """Réécrit le fichier si besoin; rend (taille avant, taille après)."""
    avant = os.path.getsize(chemin)
    gltf, binaire = _lire(chemin)
    accesseurs, vues = gltf.get("accessors", []), gltf.get("bufferViews", [])
    a_faire = [
        (nom, i) for nom in ("COLOR_0", "NORMAL") for i in _attributs(gltf, nom)
        if accesseurs[i]["componentType"] == FLOAT
    ]
    usages: dict[int, int] = {}
    for acc in accesseurs:
        if "bufferView" in acc:
            usages[acc["bufferView"]] = usages.get(acc["bufferView"], 0) + 1
    nouvelles: dict[int, bytes] = {}
    for nom, i in a_faire:
        acc = accesseurs[i]
        vue = vues[acc["bufferView"]]
        if acc["type"] != "VEC3" or usages[acc["bufferView"]] != 1 or "sparse" in acc:
            raise SystemExit(f"{chemin}: {nom} {i} de forme imprévue ({acc['type']}, vue partagée ou creuse)")
        pas = vue.get("byteStride", 12)
        debut = vue.get("byteOffset", 0) + acc.get("byteOffset", 0)
        brut = np.frombuffer(binaire, dtype=np.uint8, count=pas * (acc["count"] - 1) + 12, offset=debut)
        lignes = np.lib.stride_tricks.as_strided(brut, shape=(acc["count"], 12), strides=(pas, 1))
        valeurs = np.ascontiguousarray(lignes).view("<f4").reshape(-1, 3).astype(np.float64)
        entiers = _en_entiers(valeurs, nom)
        rangees = np.zeros((acc["count"], 4), dtype=entiers.dtype)
        rangees[:, :3] = entiers
        nouvelles[acc["bufferView"]] = rangees.tobytes()
        acc["componentType"] = UNSIGNED_SHORT if nom == "COLOR_0" else SHORT
        acc["normalized"] = True
        # min et max sont facultatifs hors POSITION; en flottants ils seraient faux ici.
        acc.pop("min", None)
        acc.pop("max", None)
        acc.pop("byteOffset", None)
        vue["byteStride"] = PAS
        if nom == "NORMAL":
            for champ in ("extensionsUsed", "extensionsRequired"):
                gltf[champ] = sorted({*gltf.get(champ, []), EXTENSION})
    # Tampon reconstruit vue par vue, chaque vue alignée sur 4 octets; deux vues de mêmes octets et
    # de même usage n'en font qu'une.
    morceaux, decalage = [], 0
    gardees: list[dict] = []
    rangs: dict[tuple, int] = {}
    place: dict[int, int] = {}
    for j, vue in enumerate(vues):
        if vue.get("buffer", 0) != 0:
            raise SystemExit(f"{chemin}: tampon externe inattendu")
        octets = nouvelles.get(j)
        if octets is None:
            o = vue.get("byteOffset", 0)
            octets = binaire[o:o + vue["byteLength"]]
        cle = (octets, vue.get("byteStride"), vue.get("target"))
        if cle in rangs:
            place[j] = rangs[cle]
            continue
        place[j] = rangs[cle] = len(gardees)
        gardees.append(vue)
        bourrage = -decalage % 4
        morceaux.append(b"\0" * bourrage)
        decalage += bourrage
        vue["byteOffset"] = decalage
        vue["byteLength"] = len(octets)
        morceaux.append(octets)
        decalage += len(octets)
    if not a_faire and len(gardees) == len(vues):
        return avant, avant
    for porteur in [*accesseurs, *gltf.get("images", [])]:
        if "bufferView" in porteur:
            porteur["bufferView"] = place[porteur["bufferView"]]
    gltf["bufferViews"] = gardees
    neuf = b"".join(morceaux)
    gltf["buffers"][0]["byteLength"] = len(neuf)
    _ecrire(chemin, gltf, neuf)
    return avant, os.path.getsize(chemin)


def main(chemins: list[str]) -> None:
    fichiers = []
    for c in chemins:
        if os.path.isdir(c):
            fichiers += [os.path.join(c, n) for n in sorted(os.listdir(c)) if n.endswith(".glb")]
        else:
            fichiers.append(c)
    if not fichiers:
        raise SystemExit("usage: quantifier_couleurs.py <fichier.glb | dossier> [...]")
    for f in fichiers:
        avant, apres = quantifier(f)
        print(f"ENTIERS {os.path.basename(f)} {avant} -> {apres}")


if __name__ == "__main__":
    main(sys.argv[1:])
