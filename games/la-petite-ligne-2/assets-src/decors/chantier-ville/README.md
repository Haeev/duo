# Chantier de l'ouest et boîte à livres (Hautefonte)

Suite de `../mobilier-ville-2/`: mêmes outils et mêmes nuanciers, repris par import, sortie à part (`assets/commun/decors/ville-chantier.glb`, `source: "chantier-ville"` dans `decors.json`).

```text
bash games/la-petite-ligne-2/assets-src/decors/chantier-ville/construire.sh
```

- **Treuils** (`site-winch`, `site-winch-stone`): chèvre à trois perches, à centrer sur la fouille (4 m de large); les manivelles sont au sud. Le seau remonte la terre, l'autre descend la pierre. Places: `docs/jeux/jeu-1/refonte/hautefonte/plan/dessiner_chantier.py`.
- **Lanterne rouge** (`red-lantern`): elle éclaire à 2,6 m, seulement la nuit, comme les autres lanternes.
- **Boîte à livres** (`book-box`, état `bare`: `book-box-bare`): des livres des deux côtés. Fiche `boite-a-livres`, ressource `livres-a-prendre` à `after: "bare"`: vidée, elle reste sur le trottoir.

Ajouter un modèle: copier une entrée du toml, écrire sa forme si elle est neuve (`SORTES`), construire, puis `pnpm atelier arreter`.
