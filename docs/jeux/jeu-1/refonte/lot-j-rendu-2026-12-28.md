# Lot J: performances du rendu à Aubrune (28 décembre 2026)

Constats C27, C67, C68, C70 et C71 de `audit-aubrune-2026-12-28.md`. Aucun changement d'apparence voulu ni constaté. Les durées viennent du rendu logiciel de l'environnement cloud: elles comparent avant et après, elles ne disent pas celles du PC.

## Mesure

`games/la-petite-ligne-2/outils/mesure-rendu/` (mode d'emploi en tête de `banc.ts`): images de l'Atelier avec le vent figé (deux captures du même code sont identiques au point près), compteurs du vrai moteur, points opaques calculés (sonde additive), durée de chaque image à l'arrivée du train et à la sortie d'une pièce, géométries et textures tour après tour.

## Ce qui a changé

- **C27, C67** (`src/rendu/table.ts`, `tuile.ts`): le sol des tuiles puis la table se dessinent après les volumes qui les cachent.
- **C70** (`src/rendu/lieu/tri-exemplaires.ts`): la végétation d'une tuile reste un seul appel, mais seuls partent les triangles des arbres dans le champ, ou dont l'ombre y tombe. Le tri se fait au moment du dessin, avec 3 m de marge, et n'est refait que quand la vue sort de cette marge. Ni la densité des arbres ni leurs formes n'ont bougé (`reglages-recoltes.ts` inchangé).
- **C71** (`meubles-fusionnes.ts`, `fusion.ts`, `lieu.ts`): les meubles fixes du dehors sont réunis par carré de 32 m. Un meuble visé, à demi effacé, animé ou changé d'état reprend son objet à lui, à la même place. Restent à part: lampes, feux, parties mobiles.
- **C68** (`grand-lieu.ts` `prepare`, `sorties.ts`): les tuiles du quai d'arrivée pendant le trajet, et celles des portes de sortie quand on est dans une pièce, se construisent d'avance dans la limite de 4 ms par image, cachées jusqu'à la première image dehors. Un carré de meubles réuni par image. Le programme des volumes instanciés se compile pendant l'attente.

## Résultats (vrai moteur, 1536 x 864)

| Vue | Écrans calculés | Triangles | Appels | Points différents (sur 1 327 104) | Écart maximal (sur 255) |
|---|---|---|---|---|---|
| Place, 14 m | 2,70 puis 1,79 | 109 265 puis 115 369 | 40 puis 36 | 218 | 3 |
| Quai, 14 m | 3,06 puis 2,13 | 146 547 puis 137 499 | 51 puis 48 | 1 | 1 |
| Ferme, 28 m | 2,13 puis 1,11 | 156 185 puis 154 158 | 80 puis 39 | 0 | 0 |
| Rivière, 28 m | 2,51 puis 1,24 | 199 112 puis 207 775 | 101 puis 60 | 68 | 142 |
| Centre du bourg, 28 m | 2,77 puis 1,63 | 251 736 puis 255 877 | 189 puis 89 | 6 | 43 |
| Voie à l'ouest, 28 m | 3,05 puis 1,48 | 445 285 puis 222 555 | 59 puis 56 | 7 | 30 |
| Café, dedans | 1,32 puis 1,32 | 9 540 puis 9 564 | 60 puis 62 | 0 | 0 |
| Nuit, lampes, 28 m | 2,72 puis 1,73 | 224 830 puis 217 741 | 103 puis 82 | 99 | 125 |

« Écrans calculés »: points opaques passés au nuanceur, divisés par la taille de l'image. Les points différents sont isolés, au bord d'un trait: arrondis de position d'un meuble recopié à sa place, et égalités de profondeur que l'ordre de dessin tranche autrement. Quatre vues de plus (pluie, neige, matin, soir, caméra tournée): 25 points différents au plus. Images: `captures/2026-12-28-aubrune-lot-j/`.

Quelques milliers de triangles de plus sur la place, la rivière et le centre du bourg: le tri garde une marge de 3 m et l'ombre d'un carré de meubles s'écarte moins finement que celle de chaque meuble.

Sur les 138 points du graphe de la carte (trois heures, vue de 28 m, compte dans Node), le lot faisait passer la pire vue de 502 056 à 279 669 triangles et de 198 à 102 appels. Ce compte oubliait des ombres: une seule mise à jour par vue laissait des tuiles en attente (JR09). Relevé refait avec toutes les tuiles (`pnpm test:longues budget-points-de-vue`, versionné):

| Lieu | Points | Pire vue, triangles | Pire vue, appels | Points au-dessus de 200 000 triangles |
|---|---|---|---|---|
| Aubrune | 138 | 297 057 (n1, 7 h 30) | 103 | 69 |
| Hautefonte | 120 | 288 697 (bout du quai 9, 18 h) | 73 | 17 |

Le total de 350 000 triangles est tenu par le décor seul, hors personnages. La part réservée au décor (200 000, technique 3.10) ne l'est pas: à la moitié des points d'Aubrune, elle est dépassée. Avec les 120 000 triangles réservés aux personnages, la pire vue irait jusqu'à 417 000. Les tests bornent maintenant le décor à 300 000 triangles à Aubrune et 292 000 à Hautefonte (`tests/rendu/plafonds.ts`), des plafonds qui ne peuvent que descendre. À un même point, le compte varie de quelques pour cent selon le chemin suivi (tuiles gardées, marge du tri).

À Hautefonte, le bout du quai 9 montrait 242 598 triangles avant que la ville continue derrière les palissades (516a049a).

Une part de la hausse est attribuée à S01 (par comparaison avec le code d'avant, sans l'isoler): un immeuble se charge dès que son emprise approche, donc plus de tuiles portent leur ombre (point porte-ecole à 18 h: 255 754 puis 277 786).

L'audit comptait 715 993 triangles et 228 appels. Son essai prenait une caméra à 35 et 30 degrés de plongée, celle de l'ancien rendu, au lieu de 50 (27,5 m de sol en profondeur au lieu de 20,6 à 28 m de large), gardait les 96 tuiles porteuses d'ombre, et parcourait 167 points au lieu des 138 du graphe. Ces écarts vont tous vers un compte trop haut; leur part exacte n'a pas été mesurée.

| Plus longue image (deux essais) | Avant | Après |
|---|---|---|
| Arrivée du train | 201 et 158 ms, dont tuiles 143 et 122 | 54 et 32 ms, dont tuiles 0 |
| Première sortie d'une pièce | 268 et 236 ms, dont tuiles 59 et 54 | 39 et 19 ms, dont tuiles 0 à 3 |
| Pendant le trajet | 98 et 166 ms | 168 et 159 ms |
| Dans la pièce, avant de sortir | 59 et 45 ms | 163 et 45 ms |

La compilation des programmes du dehors n'a pas disparu, ni été étalée: elle est déplacée dans l'attente, d'un bloc par programme. Mesurée avec la vraie durée des images (le banc imposait 1/30 s), la plus longue image tombe à la onzième du trajet (172 ms, premier essai; 37 ms au second), quand le fondu de 0,35 s finit: elle n'est donc pas toujours cachée. Une partie reprise dans une pièce n'a pas de fondu (194 puis 42 ms). La première image du trajet, dessinée à pleine lumière avant le fondu, est maintenant noire.

Géométries et textures du moteur après huit tours entre Aubrune et un autre lieu, pièces comprises (`banc.ts fuites 8`): 51, 65, 63, 63, 66, 63, 67, 63 géométries, 13 puis 17 textures. Rien ne monte.

## Reste

- Les étapes de construction trop longues sont découpées (`etapes.ts`): aucune ne passe 2 ms dans Node, meilleur temps de six passages (32,9 ms à l'origine).
- Une partie reprise dehors construit toujours ses tuiles en vue d'un bloc, au chargement: rien n'y laisse le temps de les préparer.
- Sortir d'une pièce dans la seconde qui suit un chargement peut trouver la préparation inachevée: les tuiles en vue manquantes se finissent alors d'un bloc, comme avant (pas de trou à l'écran).
- Le dallage se recouvre lui-même (fond des joints sous les dalles): 1,3 écran de sol calculé sur la place et le quai.

## À relever chez le client (PC, touche F9, bouton du relevé)

Vingt secondes sans bouger à chaque endroit, même fenêtre, même qualité, avec la 0.24.0 puis avec la version qui contient ce lot. Noter: images par seconde au premier centile, passe « scène » et passe d'ombre en millisecondes, échelle interne et ses changements.

1. Milieu de la place, vue de départ, midi.
2. Quai d'arrivée, vue de départ, le matin.
3. Rue du bourg entre le café et la forge, zoom le plus large, midi.
4. Voie vers le poste, à l'ouest, zoom le plus large: à l'arrêt, puis en marchant et en tournant la caméra (le tri des arbres se refait).
5. Bois près du poste, zoom le plus large.
6. Place à 22 h, lampes allumées, zoom le plus large.
7. Arrivée du train (partie neuve): « pire » image du panneau ouvert avant la fin du trajet.
8. Partie reprise dans la maison, dix secondes d'attente, puis première sortie: « pire » image.

À regarder aussi: un banc ou un tonneau que l'on vise puis que l'on quitte (liseré, rebond, retour à la normale), et une clôture qui s'efface devant le personnage puis revient.
