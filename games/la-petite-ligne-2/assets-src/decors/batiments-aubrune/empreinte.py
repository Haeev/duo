"""L'empreinte d'une fiche de bâtiment: la même tant que son contenu ne change pas (l'ordre des
champs et la mise en forme ne comptent pas). Lue par `construire.py` (sous Blender) et `verifier.py`."""

import hashlib
import json


def empreinte(fiche: dict) -> str:
    texte = json.dumps(fiche, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(texte.encode("utf8")).hexdigest()[:16]
