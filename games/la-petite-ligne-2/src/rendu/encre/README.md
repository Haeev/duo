# Rendu encré (ADR 0023)

Le style « bande dessinée encrée » du jeu. `index.ts` (`InkKit`) est ce que le moteur branche; rien ici ne lit les options graphiques (un seul niveau de rendu), sauf la part des précipitations que le moteur lui passe (`setPrecipitationShare`).

| Fichier                                  | Rôle                                                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `reglages.ts`                            | tout ce qui se règle: style par défaut, caméra, trait, ombres, sol, conversion, budgets                                    |
| `ambiances.json`, `ambiances.ts`         | ambiances en données (heures, dedans, météo), schéma et interpolation                                                      |
| `couches.ts`, `textures.ts`              | couches de traits (dessinées au démarrage), natures de face, codes de pièce et de morceau                                  |
| `matiere.ts`                             | matériau partagé (`InkMaterial`), lumière encrée, contact, aplat, profondeur                                               |
| `contour.ts`                             | cible à deux sorties, image du contour, masque du trait, passe de contour hiérarchisée, teinte, vignette, mise à l'échelle |
| `echelle.ts`                             | résolution interne adaptative (paliers, hystérésis), logique pure                                                          |
| `mesure.ts`, `panneau-mesure.ts`         | outil de mesure: journal des images, relevé en texte, panneau, chronomètres                                                |
| `ombres.ts`                              | cartes d'ombre du soleil et de la lampe, mise en route étalée des programmes                                               |
| `conversion.ts`                          | pose `aInk` sur une géométrie ou un modèle livré, sans rien nommer                                                         |
| `sol.ts`, `lumieres.ts`, `particules.ts` | carte du sol d'un lieu et ses limites adoucies, lampes et fenêtres, particules de l'air                                    |
| `precipitations.ts`                      | pluie et neige qui tombent (un appel instancié), selon la météo                                                            |

Revenir à l'ancien rendu: `?rendu=aplats` dans l'adresse du jeu, ou `RenderOptions.style`.

## Ajouter une ambiance (aucun code)

1. Dans `donnees/lieux/<lieu>/climat.json`, la saison porte un identifiant `ambience` (par exemple `aubrune-automne`).
2. Dans `ambiances.json`, ajoute une fiche de ce nom sous `sheets`. Elle hérite de `defaut` (ou de `extends`).
3. N'écris que ce qui change, par heure repère (`aube`, `midi`, `apres-midi`, `crepuscule`, `nuit`), sous `dehors`, `dedans` (lieu clos sans façade: wagon) et `piece` (pièce à fenêtres d'un bâtiment: elle part du dedans; `"sun": null` y rend le soleil à l'heure, `sunShadow` à 1 le fait entrer par les seules fenêtres). Couleurs en `#rrggbb` ou en trois nombres.
4. Note l'intention dans `pourquoi`.
5. `pnpm exec vitest run tests/rendu/encre.test.ts` contrôle le fichier (un exemplaire factice y est ajouté par le test).

## Saisons et météo (aucun code)

- **Une saison**: une fiche de saison (`printemps`, `ete`, `automne`, `hiver`) porte ses heures (lumière, teinte, saturation) et ses `surfaces`: teinte de l'herbe et des tiges (`grass`), deux teintes du feuillage réparties d'un arbre à l'autre (`leaves`), neige qui tient au sol, sur les toits, les dallages et le dessus des touffes (`snow`, de 0 à 1, et `snowColor`), sol mouillé (`wet`). Une teinte: la couleur visée à clarté égale, sa part (`share`) et un gain de clarté (`gain`); une couleur presque grise (pétales, pierre) la garde pour elle. Ce qui manque vient de la fiche mère. La fiche d'un lieu étend celle de sa saison: `"aubrune-hiver": { "extends": "hiver" }`.
- **Un temps**: sous `weather`, la clé de la météo de la simulation (`clear`, `overcast`, `rain`, `mist`, `snow`, `storm`): facteurs et planchers sur l'ambiance (`scale`, `atLeast`), planchers des surfaces (`surfaces`: `snow`, `wet`) et ce qui tombe (`precipitation`: le nom d'une entrée de `precipitations` et sa part).
- **Une précipitation**: sous `precipitations`, une forme (`streak`: trait de pluie, `flake`: flocon), le nombre de particules dans le volume suivi autour du point visé (`count`, `span`, `height`), la vitesse de chute, la longueur et l'épaisseur à l'écran, la part du vent, le balancement, la couleur (multipliée par le ton clair de l'heure) et l'opacité. Lisibilité, facultative: `night` (couleur plancher quand l'heure est sombre: le trait reste plus clair que la nuit), `glow` (part de la lumière des lampes proches qu'il accroche), `splash` (durée en secondes d'un petit impact au sol ou sur un toit). Le tampon d'instances tient `INK_SETTINGS.precipitation.maxCount` particules.
- **Abri**: la carte d'abri (`abri.ts`, `INK_SETTINGS.shelter`) dit, vue d'en haut, la hauteur du dessus de ce qui est bâti autour du point visé (toits, auvents, bancs, murs; ni sol, ni semis, ni feuillage). Sous elle, ni neige ni sol mouillé, et ce qui tombe s'arrête sur le toit (la pluie y laisse son impact). Rien à déclarer: tout le décor fixe du lieu abrite. Une culture (volume `seasonless`, posé par `fieldVolumes`) ne prend ni teinte ni neige de saison: sa couleur dit sa pousse.
- Ce qui ne change pas d'une saison à l'autre (part de neige par couche de sol, pente des toits enneigés, plaques des dallages, clarté d'un sol détrempé) est dans `INK_SETTINGS.seasons`.
- `pnpm exec vitest run tests/rendu/saisons.test.ts` contrôle les fiches (une saison, une précipitation et un temps factices y sont ajoutés par le test). Regarder: `pnpm atelier voir aubrune --saison hiver --meteo neige ...`.

Coût (machine de référence): aucune passe plein écran. Sans neige au sol, sol mouillé ni rien qui tombe, aucune lecture de plus. Avec: une lecture de la carte d'abri par point de sol ou de volume (petite cible de 512 x 512 à un canal, 1,5 Mo avec sa profondeur), et la carte elle-même, redessinée seulement quand le point visé s'éloigne d'environ 6 m ou qu'une tuile arrive (mesuré à Aubrune: 69 appels et 69 000 triangles cette image-là, aucun les autres). Les plaques de neige d'un dallage sont deux bruits calculés, seulement quand il neige. Les précipitations sont un appel de dessin instancié de plus, seulement quand quelque chose tombe, sans ombre portée, une lecture de la carte par sommet (aucune par point): la pluie couvre environ 2 % de l'écran (impacts compris), la neige 1 %, mêlées une seule fois. Elles se coupent dès l'entrée dans une pièce (dès le début du fondu) et avec l'option basse (effets réduits, `GRAPHICS_RENDER_SETTINGS.precipitation`).

Un lieu clos (wagon) donne en plus la teinte de ses lampes et du dehors dans son `lieu.json` (`ambience`); à l'arrivée, la vue se cadre sur son plancher (`INK_SETTINGS.camera.closedShare`, `cadrage.ts`).

L'heure d'allumage du dehors est un seul réglage (`INK_SETTINGS.lamps`): les lampes s'allument l'une après l'autre, puis les fenêtres, jamais avant la dernière lampe (`windowShare` de `ambiances.ts`).

## Ajouter un objet ou une lampe (aucun code)

- Un modèle livré dans `assets/commun/decors/` passe seul au matériau encré: ses morceaux d'un seul tenant deviennent des morceaux de contour, leur couche de traits vient de leur teinte (`INK_SETTINGS.models.rules`). Une famille à vitres (`INK_SETTINGS.models.glass`: paroi et porte de voiture) fait de ses morceaux bleus des vitres qui suivent l'heure, et n'a pas de feuillage.
- Une famille de modèles qui éclaire s'inscrit dans `INK_SETTINGS.lampFamilies` (hauteur du foyer, rayon de la flaque, ombre ou non).
- Feux vivants (`INK_SETTINGS.fire`): un morceau en matériau `flamme` qui finit en pointe est une langue de feu (nature `KIND.fire`): elle ondule et s'étire selon sa hauteur au-dessus de son pied, à la phase de sa place et de son numéro, en trois aplats (jaune au cœur, orangé en pointe), sans ombre portée. Un morceau `flamme` qui ne finit pas en pointe reste un verre de lampe. `braise` (`KIND.ember`) rougeoie lentement. Allumé ou non: un objet qui porte une lampe brûle quand elle est allumée (ou toute la journée si sa famille le dit, `fire.families`), un objet sans lampe brûle toujours (son état sans feu est un autre modèle, `states`). La lampe d'un objet à flamme vacille au même battement (`fireBeat` de `couches.ts`); mouvement réduit: langues à 30 %, lampes fixes. Aucun programme ni passe de plus.

## Outil de mesure (dans le jeu)

- Ouvrir ou fermer: `F9` (sur un Mac portable: `fn` + `F9`), ou `Ctrl` + `Maj` + `M`, ou `?mesure=1` dans l'adresse. Fermé, il ne mesure rien.
- Il affiche: images par seconde (moyenne et premier centile), temps par image, temps du jeu sur le processeur, échelle interne et tailles des tampons, appels et triangles de chaque passe (ombre du soleil, ombre de la lampe, scène, contour), temps de chaque passe sur le processeur graphique quand `EXT_disjoint_timer_query_webgl2` existe, programmes.
- « Copier le relevé » met dans le presse-papiers un texte à coller au studio (il reste affiché et sélectionné si la copie est refusée). Il ajoute la machine (processeur graphique, navigateur, écran, gamme de couleurs, plage dynamique), l'espace de couleur du canevas et la mire de couleurs: cinq tons connus passés par la chaîne du jeu et relus dans le canevas (écart de 0 ou 1 sur 255: le jeu sort bien les valeurs sRGB prévues).
- Ce que les passes ne disent pas (relevé): la somme des passes sur le processeur graphique et le reste du temps par image (présentation, composition de la page, attente de l'écran), le rythme des images (part qui tient en un, deux, trois battements de l'écran), la page (canevas opaque ou mêlé à la page, nombre de flous d'arrière-plan CSS affichés) et le plafond de départ sur un processeur graphique intégré.
- « Remettre à zéro » relance la mesure; « Échelle » passe d'adaptative à chaque palier figé (100, 85, 75, 70 %) pour mesurer chacun.
- Aucune donnée personnelle: ni nom, ni chemin, ni adresse, ni contenu de la partie (seulement l'heure du jeu et l'ambiance).

## Coût par point (ADR 0023, point 18)

- Image du contour (`AUX_PACKING` de `contour.ts`): morceau, normale, pièce et profondeur d'un point tiennent dans deux nombres à virgule de 32 bits (cible `RG32F`). Tout nuanceur qui dessine dans la cible l'écrit par `packAux` (`AUX_GLSL`), ou écrit `vec4(0.0)` en mélange pour garder ce qui est dessous. La profondeur y est comptée dans une fenêtre autour du point visé (`depthWindow`, `outline.depthSpan`): un pas vaut un millimètre et demi. Extensions requises: `EXT_color_buffer_float`, `EXT_float_blend`, `OES_texture_float_linear` (`inkSupported`; sans elles le moteur revient aux aplats).
- Masque du trait: deux petites passes au quart de la définition disent, par carré de quatre points de côté, si quelque chose change à portée de prise (`maskSetup`). Hors du masque, le contour lit la couleur et le masque, rien d'autre. Le masque est prudent: l'image est la même qu'en cherchant partout (réglages et raisons dans `outline.mask`). Il se retire seul quand la profondeur est trop grossière (vue d'ensemble) ou le trait très épais.
- Scène: les deux dernières lectures d'une ombre (soleil, lampe) ne se font que près d'un bord d'ombre; les hachures ne se lisent que là où elles se voient; la carte du sol une fois au lieu de trois loin d'une limite de sol; le bruit des plages d'herbe sur l'herbe seulement.
- Ce qui reste à payer: partout où un trait est possible (pavés, lames d'un plancher, feuillages), le contour fait ses huit prises. Mesurer avant de retirer quoi que ce soit: une sonde hors dépôt compte les lectures exécutées en chaque point (voir le carnet du technical artist).

## Résolution interne adaptative

Sur un processeur graphique intégré (`resolution.integrated`: nom contenant « Intel »), l'échelle adaptative part d'au plus 1600 x 900 points internes, et ses paliers s'appliquent à ce départ (elle sait descendre, mais à 30 images par seconde calées sur l'écran elle ne remonte pas: d'où un départ sûr). Le canevas est opaque, sans profondeur ni pochoir (`inkContext`). La scène et le contour se calculent à une échelle interne (`INK_SETTINGS.resolution`: paliers 100, 85, 75, 70 %), puis l'image finie est mise à l'échelle du canevas (bicubique bornée, cinq lectures). Elle descend d'un palier quand la moyenne des images dépasse 30 images par seconde de budget, remonte quand le palier du dessus tiendrait avec de la marge, et une remontée ratée double l'attente de la suivante. Figer: `mode: 'fixed'` et `fixedScale`, ou `?echelle=1` (de 0,5 à 1, ou `auto`). En rendu logiciel (tests, banc) elle reste à 100 %.

Ce n'est pas un second niveau de rendu: mêmes passes, mêmes effets. Les seuils de détail, les rangs du trait, le pas des hachures des personnages et la taille des particules se comptent en points du canevas, pas de la cible interne: l'image garde la même composition à tous les paliers, seule sa finesse varie.

## Captures et mesures dans le vrai jeu

`pnpm exec vite build`, puis `pnpm exec playwright test --config tests/rendu-encre/playwright.config.ts` (banc à deux vues, hors de la suite rapide). `LPL2_CAPTURES` choisit le dossier; `mesures.json` y relève appels, triangles, programmes et textures de chaque vue, et le contrôle de fuite compare les compteurs après un aller et retour en train.

`mesure.spec.ts` (ajouter `mesure` à la commande) ouvre l'outil de mesure par sa touche et relève les compteurs de chaque passe au quai (jour, nuit), dans le wagon, à chaque échelle interne et sur un écran dense; il écrit `mesure.json` et `releve.txt`.
