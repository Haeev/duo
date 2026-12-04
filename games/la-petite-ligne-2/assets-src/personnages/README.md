# Personnages: sources du catalogue (lot L5)

Tout le catalogue sort d'un fichier de données, `gabarits.toml`, par un script unique (4 s):

```text
bash games/la-petite-ligne-2/assets-src/personnages/construire.sh
```

Sorties: `assets/commun/personnages/<emplacement>.glb` (un nœud par pièce, squelette commun `duo-24`, clips dans `body.glb`), `donnees/commun/personnages/catalogue.json` (contrat de `src/donnees/schemas/personnage.ts`) et `morphologies.json` (ce que le contrat ne porte pas encore).

## Ajouter une pièce, une coiffure ou une corpulence (aucun code)

1. Ouvre `gabarits.toml` et repère une entrée du même genre (`[[pieces]]` de même `base`, ou `[corpulences.*]`, `[[morphologies]]`).
2. Copie-la juste en dessous et change `id` (emplacement en tête: `top-`, `bottom-`, `dress-`, `shoes-`, `hair-`, `head-`, `hat-`, `accessory-`).
3. Règle la forme (champs commentés dans `gabarits.toml` au-dessus de chaque base): `torse`, `debardeur`, `veste` (gilet, cardigan, veste: V, emmanchures, boutons, poches, col et revers, couture et martingale du dos), `jambes` (`droite`, `revers` au bas), `salopette`, `jupe` et `robe` (`portee` et `profondeur` dès que l'ourlet passe sous le genou), `galet`, `sabot`, `casquette`, `chapeau`, `echarpe`, `foulard`, `tablier`, `coiffure`, `tete`. Choisis sa `couche` dans la table des couches en tête des pièces.
4. Choisis les couleurs: `zones` (famille du nuancier, couleur par défaut, liste `couleurs` pour restreindre), un `nom` et une `description` d'une ligne.
5. Ajoute des `tags` (lieu, saison, caractère) pour le tirage des habitants; `a-gagner` pour une pièce de récompense ou de boutique (cachée de l'éditeur jusqu'à l'effet `give_piece`), plus `mercerie` et `prix` (centimes) pour une pièce vendue.
6. Lance `construire.sh`: il fabrique les GLB, le catalogue, et contrôle tout (`VERIFICATION ... 0 erreur(s)`); puis `pnpm exec prettier --write` sur `catalogue.json` et `morphologies.json`.
7. Regarde la pièce dans le rendu encré du jeu: ajoute-la à `PIECES` de `planche-encre/planche_tenues.py`, puis `ECHELLE=2 bash planche-encre/planche.sh essai <dossier> <id>` (debout, quatre angles, trois silhouettes, en grand) et `ECHELLE=2 VUES_DIR=<dossier des vues> bash planche-encre/planche.sh etude <dossier> <id>` (debout, marche, course, assis, couché, cinq angles, trois silhouettes: l'examen à passer avant de rendre une pièce; les vues en grand restent dans `VUES_DIR`). Si elle se porte avec une autre, ajoute le couple à `MARIAGES` et lance le mode `mariages`. Si elle couvre les jambes, sonde-la: `LPL_SONDE="<id>:body-base/thigh-b+shin,shoes-pebble" bash construire.sh` (voir `sonde.py`).
8. Pièce de Meshy (chapeau, sac): pose son GLB dans `meshy/` avec sa fiche, puis copie l'entrée `hat-beanie-pompom` (`base = "meshy-rigide"`: `os`, `largeur`, `bas`).
9. Les sections du corps masquées (`covers`) se déduisent des longueurs; les corpulences et silhouettes s'appliquent d'office à la nouvelle pièce.
10. Preuve du 2026-11-10: le gilet `accessory-vest` a été ajouté par sa seule entrée (12 lignes), 2 s de script.

## Ajouter un geste (clip de body.glb, aucun code)

Les gestes des données (`"clip": "dig"` d'une ressource ou d'un meuble, `pickupClip` des réglages, clips des outils et des travaux) sont écrits dans `gestes.py` (liste `GESTES`), résolus par cinématique inverse (pieds plantés, mains où on les envoie) et ajoutés à `body.glb` en clips compacts par `clips_glb.py`, sans toucher aux cinq clips d'avant.

1. Dans `gestes.py`, copie une entrée de `GESTES` proche (une main, deux mains, accroupi, pointe des pieds) sous le nom du clip.
2. Garde la première et la dernière pose à `REPOS` (le geste s'enchaîne avec `idle`), 0,6 à 1,2 s à 30 i/s: anticipation, temps fort, retour.
3. Règle les poses clés: `W` (poignets visés, en m), `P` (direction des coudes), `hips` (bassin), `rot` (buste en degrés), `A`/`toe`/`K` (pieds, pointe, genoux). Geste avec un outil en main: `G` (milieu du poing visé, au lieu du poignet) et `T` (axe du pouce, que suit le manche), ou l'aide `held(...)` (deux mains sur un même manche); la prise est dans `prise.py`, les longueurs des outils en tête de `../objets/en_main.toml`. `LPL_GESTES_DEBUG=1` affiche ce qui reste hors d'atteinte.
4. Lance `construire.sh` (ligne `GESTES`: durée, reste des bras et des jambes), puis `bash planche-encre/planche_gestes.sh <dossier> <clip>` et regarde la planche (jupe et pantalon, trois quarts d'en haut et profil).
5. Dans le jeu: `pnpm atelier temoin aubrune debout 204,104 170 --geste <clip> --instant 0.5`, puis `pnpm atelier voir aubrune --cible 204,104`.
6. `tests/rendu/gestes-personnages.test.ts` vérifie que chaque clip nommé par les données existe dans `body.glb`, dure 0,6 à 1,3 s et part du repos de `idle`.

Budget: un geste coûte 1,5 à 2,5 Ko (rotations sur 16 bits); la famille des personnages a 2,2 Mio au plus (`tests/poids-paquet.test.ts`).

## Garde-robe d'Aubrune (2026-11-11)

Douze pièces à gagner (étiquette `a-gagner`), toutes faites par le script, aucun crédit Meshy:

| Id | Nom | Source |
|---|---|---|
| `top-cardigan` | Gilet de laine | mercerie, 28 € |
| `bottom-corduroy` | Pantalon de velours | mercerie, 24 € |
| `bottom-long-skirt` | Jupe de fête (au genou) | mercerie, 22 € |
| `shoes-clogs` | Sabots | mercerie, 16 € |
| `accessory-scarf` | Écharpe | mercerie, 12 € |
| `hat-cap` | Casquette | mercerie, 9 € |
| `top-work-jacket` | Veste de travail | récompense |
| `bottom-overalls` | Salopette | récompense |
| `dress-sunday` | Robe du dimanche | récompense (fête) |
| `hat-straw` | Chapeau de paille | récompense (fête) |
| `accessory-neckerchief` | Foulard | récompense |
| `accessory-apron` | Tablier | récompense |

Vente: une ligne `pieces` du commerce (`{ "piece": "<id>", "price": 2800 }`, schéma `src/donnees/schemas/commerce.ts`) met en vente une pièce `a-gagner`; l'achat l'ajoute à la garde-robe de l'acheteur seul. Le `prix` de référence des pièces `mercerie` est dans `gabarits.toml` (non exporté). Les pièces à gagner peuvent être portées par les habitants (tirage de `composeLook`), jamais par le look de départ d'un joueur.

Le gilet `accessory-vest` a été refait le 2026-11-11 (même id, trois zones au lieu d'une: les apparences qui le portent restent valides, les zones nouvelles prennent leur couleur par défaut).

## Reprise du 2026-11-11: ce qui fait une pièce juste

Toutes les pièces de la garde-robe, le gilet et le débardeur ont été reprises (mêmes ids, mêmes zones). Les règles qui en sortent valent pour toute pièce nouvelle:

- **Aplat sans bosse**: le rendu encré n'a que deux tons; une nappe à facettes se tache près de la limite d'ombre. Les coques (`Body.coque`, `anneaux`, `plaque`, `trait`) portent la normale du buste lissé (`Body.normale`), bords compris: l'ombre coupe le vêtement d'une ligne nette et aucun bout de trait ne naît le long d'un bord.
- **Les détails se lisent par la teinte, pas par le relief**: le trait du rendu ne cerne que les silhouettes et les arêtes de plus de 70 degrés; une poche en relief de 6 mm donnait un pointillé. Coutures, bords de poche, bord de col et de revers, côtes: des traits d'encre en géométrie (teinte fixe `encre_trait` du nuancier, `Body.trait` et le liseré de `Body.plaque`), larges de 7 à 8 mm.
- **Les couches** (table en tête des pièces de `gabarits.toml`): près du corps, puis gilet et bavette, puis veste, puis tablier, 4 mm d'écart au moins; une coque posée sur un tour à seize pans a des arcs fins (ou ses colonnes sur les pans).
- **Une largeur d'étoffe se compte sur l'étoffe** (`Body.meridien`): un col défini en hauteur s'étalait sur tout le plat de l'épaule.
- **Jupe au genou** (décision du client q35: la jupe de fête et la robe du dimanche s'arrêtent juste sous le genou, `bas = 0.42`): le devant, d'un seul tenant, suit les deux jambes à parts égales (`devant`, `partage`) et ne s'ouvre plus entre elles en course; côtés et dos restent portés par les jambes (`w_porte`), les côtés tombent du bassin assis (`flancs`); envers jusqu'à mi-cuisse (`doublure`), taille liée au buste (`buste`, sinon elle perce le haut en course). La jupe trapèze et la robe t-shirt, qui perçaient le haut en course et s'ouvraient en abat-jour transparent assises, ont reçu `buste`, `doublure` (jusqu'à `doublure_haut = 0.75`) et `flancs = 0.55`. L'ancienne forme sous le genou (`portee = true` seule) laissait sortir la jambe d'appui en course par une échancrure: ne plus l'employer.
- **Jambes amples** (`droite = true`): le côté de la jambe prolonge la hanche; sans cela le bassin déborde en boule au-dessus de deux jambes étroites (c'était la « couche » de la salopette). Posé aussi sur le pantalon droit et le short le 2026-11-11.
- **Soudure par distance** (`Builder.weld`): les vecteurs sont en simple précision; l'arrondi à 7 chiffres donnait des topologies différentes d'une corpulence à l'autre. En cas de refus (« n'a pas la topologie de la base »), le script nomme les sommets en cause.
- **Coiffes au lit**: le moteur ne retire aucune pièce en posture couchée (les pièces sont fusionnées à l'assemblage). Mesure avec `python3 assets-src/personnages/verifier_couche.py assets/commun/personnages/hat.glb`: le bord du chapeau de paille passe 17 cm sous le couchage, le pompon du bonnet dépasse la tête de lit. Brique à écrire côté moteur: assembler le dormeur sans son emplacement `hat` en posture `lie`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `gabarits.toml` | corpulences, silhouettes, morphologies, pièces: la seule chose à modifier pour ajouter du contenu |
| `construire_catalogue.py` | lit les gabarits, fabrique corps, vêtements, têtes, coiffures, clips du studio (`idle`, `sit`, `carry`), exporte |
| `gestes.py` | gestes des données (bêcher, couper, se laver, ramasser, cueillir, secouer, tendre le bras, semer, arroser, marteler): poses clés, cinématique inverse, une clé par image |
| `prise.py` | prise de la main (milieu du poing, axe du pouce dans l'os `RightHand`/`LeftHand`), lue par `gestes.py` et recopiée dans le manifeste des outils en main |
| `clips_glb.py` | réécrit les animations de `body.glb`: gestes compacts, clips d'avant inchangés (canaux au repos retirés) |
| `figurine.py` | volumes balayés, bords épais, zones de couleur, sections, cibles de morphose |
| `verifier_catalogue.py` | contrôle rapide (nœuds, attributs, un matériau, triangles, identifiants), sans Blender |
| `sonde.py` | sonde des traversées: triangles d'une pièce qui coupent le corps ou une autre pièce, clip par clip (`LPL_SONDE`) |
| `verifier_couche.py` | coiffes en posture couchée: dépassement sous le couchage et au-dessus de la tête |
| `nuancier.json` | copie de `docs/jeux/jeu-1/refonte/planches/source/nuancier.json` (à recopier si la bible change) |
| `source/squelette-meshy.glb` | squelette de 24 os et clips `walk` et `run` du rig de Meshy (tâche `01a1c4e7-6e4d-754d-884c-8c8d594ec9ad`), par `extraire_squelette.py` |
| `meshy/` | pièces rigides générées par Meshy et leurs fiches |
| `planche-encre/planche_gestes.sh` | planches de contact des gestes (poses clés, jupe et pantalon, WebP); `planche.mjs` accepte `plongee` (degrés) et `sonde` (positions des os) |
| `planche-encre/` | planches des tenues dans l'aperçu encré du jeu (`planche.sh`: modes `planche`, `essai`, `etude`, `mariages`, `controle`, `avant`, `ourlet-avant` et `ourlet` (course de près avant et après, planche `tenues-ourlet-genou.png`); page servie par un Vite sans rechargement, `planche_tenues.py` pour la liste des vues et le montage, `avant/` pour les vues d'avant reprise que la planche relit) |

## Conventions lues par l'assemblage (L6)

- Un matériau `figurine`, couleurs de sommets. `TEXCOORD_0.x = (zone + 0,5) / 8`: zones 0 à 2 teintables (ordre de `zones` au catalogue), 6 couleur fixe (garder `COLOR_0`), 7 peau. `TEXCOORD_0.y = (section + 0,5) / 16`, sections dans l'ordre de `regions` (`morphologies.json`); seules les sections de `body-base` se retirent.
- Corpulence et silhouette: cibles de morphose `slim`, `round`, `f`, `m` sur le corps et les vêtements, à cuire dans les positions à la fusion (`shapes.<id>.morphs`).
- Âge: `scale` sur la racine, `head` sur l'os `Head`, `legs`, `arms`, `torso` en facteur des translations de repos des os (les segments coulissent l'un dans l'autre, aucune échelle non uniforme); des clips on ne rejoue que les rotations et la translation de `Hips`, multipliée par `(0,10 + 0,80 x legs) / 0,90`.
- Tête: nœud à part, cibles `joy`, `surprise`, `thinking`, `embarrassed`, `sad`, `angry`, `sleepy`, `blink`, `talk` (une à la fois; neutre = toutes à 0). Elle reste un second maillage: 2 appels de dessin par personnage.
- Sous une coiffe dont `hair` vaut `flat`, prendre le nœud `<coiffure>--flat` du même fichier.
- Exemple d'assemblage complet: `docs/production/essais-meshy/personnage-modulaire/banc/essai3.html` (fonction `createCharacter`).
