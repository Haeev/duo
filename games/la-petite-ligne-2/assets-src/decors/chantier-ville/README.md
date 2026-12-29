# Chantier de l'ouest et dons de la rue de la Lampisterie (Hautefonte)

Suite de `../mobilier-ville-2/`: mêmes outils et mêmes nuanciers, repris par import, sortie à part (`assets/commun/decors/ville-chantier.glb`, `source: "chantier-ville"` dans `decors.json`).

```text
bash games/la-petite-ligne-2/assets-src/decors/chantier-ville/construire.sh
```

- **Treuils** (`site-winch`, `site-winch-stone`): chèvre à trois perches, à centrer sur la fouille (4 m de large); les manivelles sont au sud. Le seau remonte la terre, l'autre descend la pierre. Places: `docs/jeux/jeu-1/refonte/hautefonte/plan/dessiner_chantier.py`.
- **Lanterne rouge** (`red-lantern`): elle éclaire à 2,6 m, seulement la nuit, comme les autres lanternes.
- **Boîte à livres** (`book-box`, état `bare`: `book-box-bare`): des livres des deux côtés. Fiche `boite-a-livres`, ressource `livres-a-prendre` à `after: "bare"`: vidée, elle reste sur le trottoir.
- **Dons** (`don`: seau de fleurs, demi-tonneau, cagette, caisse de bobines, table d'invendus): toujours par deux, garni et `-bare`. Le contenant ne change pas, seul son contenu part.

Le fichier passe par `../tramway-ville/compacter.py` (places sur 16 bits, normales sur 8): 40 % de poids en moins, même image. Garde propre au fichier: `POIDS_MAX`, 115 000 octets; elle était de 100 000 pour cinq modèles, les dix contenants (garnis et vides) l'ont portée là le 2026-12-29. Le plafond qui compte est celui des `ville-*` (`tests/poids-paquet.test.ts`).

Ajouter un modèle: copier une entrée du toml, écrire sa forme si elle est neuve (`SORTES`), construire, puis `pnpm atelier arreter`.
