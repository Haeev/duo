# Combe-Veilleuse: les décors de l'abandon (étude)

Artiste 3D, 2026-12-30. **Étude: rien n'est livré dans le jeu.** Sources: `games/la-petite-ligne-2/assets-src/decors/combe-veilleuse/`. Planches, prises dans le vrai rendu du jeu: `../captures/2026-12-30-combe-abandon/`.

## 1. Les maisons: par quel levier

**Recommandation: une fiche de bâtiment par maison, avec un nuancier propre à Combe et cinq pièces d'abandon ajoutées au jeu de pièces commun.** Le moteur ne sait pas qu'une maison est abandonnée: il charge un modèle, comme à Aubrune. L'étude l'a fait pour les 16 maisons.

Pourquoi elles ont l'air neuves: aucune n'a de fiche. Le jeu dessine des volumes provisoires, au toit tiré parmi quatre teintes communes (`roofColors`, `src/rendu/lieu/reglages-tuiles.ts`), dont trois rouges ou brunes. Livrer les modèles suffit à les faire disparaître.

| Levier | Pour | Contre | Avis |
|---|---|---|---|
| Teinte de lieu seule | presque gratuit | maisons grises, mais entières: aucun toit crevé, le signe numéro un (10, P1) | insuffisant seul |
| Modèles posés par-dessus | aucune fiche | deux toits l'un dans l'autre, qui ne s'effacent pas ensemble devant le joueur | écarté |
| **Fiche, nuancier, pièces d'abandon** | un champ de données, une maison reste une ligne à remplir | poids (section 3) | **retenu** |

Un toit crevé montre un vrai grenier (plancher, envers du pan d'en face, tuiles et panne tombées). Les états existants (`etats`) serviront à l'Éveil pour rouvrir les volets. **Limite:** un état ne sait pas encore refaire un toit; le fournil G7, que l'on relève, demandera qu'un état puisse aussi changer `abandon`.

### Ce qu'il faudrait toucher (rien de tout cela n'est à moi)

| Fichier | Changement | À qui |
|---|---|---|
| `assets-src/decors/batiments-aubrune/` (`pieces.py`, `toits.py`, `assembleur.py`) | y verser les fonctions d'`abandon.py`; `fenetre-etoile` rejoint les baies sans volets | équipe de la fabrication des GLB |
| même dossier, `construire.py` | le nuancier en option (il lit toujours celui d'Aubrune) | la même |
| `src/donnees/schemas/batiment.ts` | trois baies (`fenetre-pendue`, `fenetre-guingois`, `fenetre-etoile`), deux portes (`condamnee`, `beante`), le champ `abandon` | dev gameplay 3D |
| `src/rendu/lieu/grand-lieu.ts` | **bloquant:** un bâtiment livré n'est pas monté à l'altitude de son étage; il est dessiné à 0 m, sous la rue. Il perd aussi le socle qui comble la pente | équipe du relief |
| `donnees/lieux/combe-veilleuse/batiments/`, `plan/dehors/batiments.json` | les 16 fiches, et `"base": "fiche"` au gabarit | équipe du contenu |
| `plan/dehors/batiments.json`, G7b | emprise de 5,5 m: une fiche veut des mètres entiers. Proposition: `[131, 157, 6, 5]` | équipe du contenu |
| `tests/poids-paquet.test.ts` | budgets de Combe (section 3) | décision du client |

## 2. Les objets

Poids: données de sommets, compactées comme le tramway (places sur 16 bits, normales sur 8). Triangles: mesurés, budget entre parenthèses.

| Objet | Raison d'être | Taille (l x p x h, m) | Triangles | Ko | Modèle proche |
|---|---|---|---|---|---|
| Charrette, une roue en moins | le dernier déménagement s'est arrêté là | 1,95 x 1,13 x 0,75 | 590 (640) | 21 | `delivery-cart`: chargée, à deux roues pleines; non dérivée |
| La même, remontée | l'état d'après la réparation à deux | 1,95 x 1,10 x 0,83 | 898 (900) | 30 | la précédente |
| Roue seule | ce que l'on cherche dans la friche | 0,79 x 0,79 x 0,21 | 326 (340) | 11 | la roue de la charrette |
| Enseigne FRUITI | sur le bandeau de la devanture; ERE reste en ombre | 2,3 x 0,08, bas à 2,3 | 124 (330) | 4 | aucun |
| Enseigne TAB | même chose; AC en ombre | 2,3 x 0,08, bas à 2,3 | 102 (220) | 4 | aucun |
| Enseigne AUBERGE DU REL | crochet de droite lâché, elle porte sur sa patte du bas | 1,7 x 0,11, de 2,5 à 3,5 | 242 (560) | 8 | aucun |
| Panneau de gare (deux poses) | le seul nom du village qu'on lit en entier | 1,1 x 0,13 x 2,8 | 334 (640) | 11 | `platform-sign`, refait: ses poteaux passaient devant les lettres au dos |
| Tableau des habitants, Porte basse | 31 emplacements: 4 plaques (ARNAUD, BASTIDE, deux à l'émail sauté), 27 paires de trous | 1,06 x 0,22 x 2,05 | 544 (800) | 24 | `chalk-board`, à remplacer dans la fiche `combe-tableau-des-habitants` par `residents-board` |
| Samovar, table, deux tasses | le seul signe de vie de l'arrivée | 0,84 x 0,68 x 1,18 | 585 (800) | 22 | aucun |
| Pont-bascule | tablier à 3 cm: on roule et on marche dessus | 3 x 2 x 0,04 | 160 (200) | 6 | aucun |
| Guérite de pesée | cadran et levier au bord de la baie, sinon le toit les cache | 1,5 x 1,65 x 2,2 | 625 (900) | 28 | aucun |
| Vanne du lavoir | volant à 1,05 m, à hauteur de main | 1,0 x 0,41 x 1,2 | 242 (380) | 9 | aucun |
| Bassin, à sec puis plein | l'eau revenue est la récompense | 3 x 2 x 0,5 | 178 et 176 (300) | 8 et 7 | aucun |
| Chatte grise, et endormie | une vie qui n'est pas partie | 0,14 x 0,51; en rond 0,34 | 313 (420), 136 (260) | 12 et 7 | tronc et jambes de la ferme |
| Chèvre Cabriole | elle explique le grelot lointain | 0,36 x 1,17 x 0,97 | 410 (480) | 17 | tronc et jambes de la ferme |

Écarts avec la demande: les enseignes FRUITI et TAB font 2,3 m au lieu de 1,5, pour tenir le bandeau; même ainsi, à la caméra du jeu on devine l'enseigne sans bien la lire. L'enseigne de l'auberge se lit. Leurs fiches se dupliquent de `enseigne-de-forge.json`, en ne changeant que l'identité et l'encombrement (`extent` et `depth`: auberge 1,72 et 0,16; les deux autres 2,32 et 0,21); essayé: les trois se posent, `pnpm atelier catalogue --controle` sans erreur. Les bêtes ont tête et queue mobiles et leur allure, au format de la ferme; elles attendent le même code que les vaches.

**Plus tard, à dériver:** étendoir (`clothesline`), banc renversé (`bench-platform`), fontaine (`well`), tilleul mourant (`linden-tree-winter`); chariot à bagages: `luggage-cart` tel quel. À faire: bidons à lait, marelle.

## 3. Le poids

| | Triangles | Tel quel | Compacté | Budget aujourd'hui |
|---|---|---|---|---|
| 17 objets, un fichier | 5 985 | 0,45 Mo | 0,30 Mo | aucun pour Combe (ADR 0029: posé sur son relevé) |
| 16 maisons, 16 fichiers | 66 248 | 6,05 Mo | 4,51 Mo | famille « bâtiments », commune à tous les lieux: 14,1 Mo sur 16, 33 fichiers sur 34 |

**Les maisons ne tiennent pas dans le budget commun**, même compactées (18,6 Mo sur 16, 49 fichiers sur 34). Une maison pèse ce que pèse une maison d'Aubrune (4 140 triangles en moyenne).

## 4. À décider

1. **Budget des bâtiments par lieu**, comme les décors. Recommandation: 6 Mo et 24 fichiers pour Combe (Terminus compris), GLB compactés; 1 Mo et 3 fichiers pour ses décors.
2. **Sol et herbe.** À côté des maisons éteintes, le pavé jaune et l'herbe vert vif restent gais: c'est maintenant ce qui empêche le lugubre de jour. Recommandation: passer l'ambiance du lieu (10, P3) avant de juger la rue.
3. **Veilleuse devant la fruitière.** Vu de la rue, son poteau coupe l'enseigne FRUITI. Recommandation: la décaler de 2 m vers l'est.
