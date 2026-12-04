# Le bourg qui change au fil des actes (chantier 4.4)

Auteur: level-designer, 2026-12-04. Sources: `ecriture-actes-2-3.md` (section 6, faits du décor), `ecriture-acte-1.md`, `plan-fin-aubrune.md`. Intention: au début, Aubrune est à moitié endormie (herbe au pied des portes, cours vides); à la fin de l'acte 2 puis de l'acte 3, chaque lieu que l'histoire rouvre change à l'image, là où le joueur passe le plus (Grand-Route, place de la gare, quai).

## Ce que le moteur sait déjà faire

- **Meuble du dehors conditionné, en données**: champ `quand` d'une ligne de `plan/dehors/mobilier.json`, qui nomme une condition de `plan/dehors/conditions.json` (`remembered` sur un fait, `not`, `any`, `event_is`, `time_is`). Le rendu et la simulation retirent le meuble tant que la condition est fausse. C'est la brique utilisée ici.
- **Fenêtres éclairées**: un commerce s'éclaire à ses heures, une maison selon le planning de ses habitants. Mais le café et l'école sont déjà éclairés le soir de l'acte 1, fermés et sans Colette ni Armand (captures `grand-route-soir-*`).
- **Ce qui manque**: un bâtiment n'a qu'un modèle. Volets clos ou ouverts, vitrine vide ou garnie, fumée de cheminée ne dépendent d'aucun fait (voir « Briques à demander »).

## Changements, lieu par lieu (les plus vus d'abord)

Faits vérifiés dans les données (effet `remember` d'une étape ou d'une scène). « Friche »: touffes d'`herbes-hautes` (non solides, sans récolte) qui disent l'abandon et disparaissent au fait.

| Lieu | Fait déclencheur (où il est écrit) | Ce qui change | Pourquoi là | État |
|---|---|---|---|---|
| Café de la Halte, Grand-Route | `aubrune.decor.cafe-ouvert` (fin de l'acte 2, `la-minute-d-ecart`) | avant: friche sur l'herbe en face de la porte; après: terrasse (tonneau-table existant, deux chaises, ardoise du plat du jour face à la rue) | la seule herbe de plain-pied en face de la porte; la façade est sur la chaussée, rien ne s'y pose | posé |
| École-mairie, Grand-Route | `aubrune.decor.ecole-ouverte` (même étape) | avant: trois touffes dans la cour en terre battue; après: banc au fond de la cour, panneau des affiches de la mairie au coin, face à la rue | la cour (238-244, 100-105) est la sienne; le panneau se lit depuis la Grand-Route, à 4 m de la porte | posé |
| Maison de Lucie, Grand-Route | `aubrune.acte2.train` (scène `la-pendule-repart`, son arrivée) | avant: herbe au pignon; après: son banc contre le pignon ouest, face à l'ouest | sa porte donne sur la chaussée; le pignon est l'herbe qui lui reste, au soleil de l'après-midi | posé (caché depuis le sud par sa maison) |
| Quai | `aubrune.decor.horaire-5h12` (scène `la-veillee-du-premier-train`) | le tableau des horaires revient, à côté de la commande de la semaine | « la ligne à la craie au tableau des horaires » (section 6); troisième rangée, hors du bord | posé |
| Quai, herbe au sud | `aubrune.decor.veillee` (même scène) | les guirlandes de lampions des veillées restent à demeure (condition `lampions-du-quai`) | « les lampions du quai » (section 6); même décor que les fêtes, rien de nouveau à poser | posé |
| Lavoir | `aubrune.acte2.fini` | baquet et panier de linge au soleil devant le lavoir | avec les arrivants du premier train, le lavoir resert; seule herbe libre (le lavoir est plein) | posé |
| Maison du garde | `aubrune.maison.chambre` (scène `la-trappe`, acte 3) | baquet de lessive sous le bec de la pompe du jardin, panier à côté | on dort enfin dans des draps; la pompe du jardin est l'eau de la maison | posé |
| Moulin de la Vanne | `aubrune.decor.moulin-tourne` (acte 3) | avant: herbe au pied de la porte; après: deux caisses de farine et un tonnelet de son contre la façade | la cour du moulin est le chemin de la charrette; à l'ouest de la porte, qui reste libre | posé |
| Café, école, Lucie, moulin, ferme | mêmes faits | volets clos puis ouverts, vitrine vide puis garnie, fumée à la cheminée, fenêtres noires puis éclairées le soir | le vrai signe de vie d'une maison, vu de loin | posé (état `endormi` et fumée, 2026-12-04; ferme réveillée par `aubrune.decor.gue-refait`; vitrines garnies: artiste 3D) |

Deux retouches de l'existant, par la seule condition: `tonneau-cafe` ne paraît qu'avec la terrasse (`cafe-ouvert`) (abandonnée à la fusion du 2026-12-04: le tonneau est devenu celui du jeu de quilles, acte 1, toujours là); les quatre pièces de la file de lampions du quai (`fete-quai-*`) passent de `veillees-et-barrieres` à `lampions-du-quai` (mêmes fêtes, plus la suite). `lanterne-cafe` reste fixe: elle est au mur, sur le nœud de la porte, et le contrôle des fêtes refuse un décor conditionné là.

## Briques à demander (je ne les code pas)

1. **Bâtiment à états** (moteur et assembleur): dans la fiche `batiments/<id>.json`, des `etats` nommés qui surchargent des ouvertures et des options (`fenetre` en `fenetre-close`, vitrine vide, enseigne absente); l'assembleur en tire `<id>--<etat>.glb`; dans la carte, `buildings[id].states: [{ when, model }]`, le premier état vrai l'emporte, réévalué comme les meubles conditionnés. Emprise et collisions inchangées. Le gabarit `fenetre-close` existe déjà (`assembleur.py`).
2. **Fumée de cheminée**: un effet posé au sommet de l'option `cheminee`, avec `when` (fait) et plage d'heures; budget en pixels pour le PC (quelques sprites, pas de particules plein écran).
3. **Éclairage conditionné**: un commerce ou une maison ne s'allume que si son habitant est arrivé (`life.arrives`) ou si un `when` de la fiche est vrai.
4. **Atelier** (fait le 2026-12-04): `poser` et `deplacer` acceptent `--quand <condition>` et l'écrivent dans la source, à l'identique des lignes ajoutées à la main (test `atelier-edition`).
5. **Contrôles à adapter** (fait le 2026-12-04, règle dans `coherence-aubrune.md`: décor de fête ou décor d'histoire, chaque fait cité écrit par une donnée; ce qui suit est l'état d'avant): `controler_plan.py`, `controler_fetes`, tient tout objet du dehors à `when` pour un décor de fête et exige un événement: 24 erreurs « sa condition ne cite aucun événement », donc `pnpm lieu aubrune` sort en erreur. Proposition: ne demander l'événement qu'aux objets à champ `fete`, garder pour tous les règles de place (ni point, ni porte, ni voie, rien de solide sur un chemin). `tests/meubles-conditionnes.test.ts` (ligne 110) compte les absents d'un jour ordinaire et doit écarter ce décor d'histoire comme il écarte `fete-`.

## Modèles à commander (artiste 3D, tech-artist)

| Modèle | Cotes (m) | Pour |
|---|---|---|
| Variante « endormie » des façades (aucun modèle neuf: gabarits de l'assembleur) | fenêtre 0,95 x 1,25, volets clos | café, école, maison de Lucie, logis de la ferme, moulin |
| Fond de vitrine garnie (bouteilles, tasses, bocaux) et fond vide (rideau tiré) | 1,6 x 0,25 x 1,2, derrière la vitre de 1,7 | deux vitrines du café |
| Fumée de cheminée (planche de sprites) | colonne de 0,4 de diamètre, 2,5 de haut | toutes les cheminées des maisons rouvertes |
| Pot de fleurs d'extérieur (la fiche `pot-de-fleurs-essai` n'a pas de modèle) | pot 0,35 x 0,35, géraniums jusqu'à 0,6 | seuils de Lucie, du café, de la maison du garde |
| Jardinière d'appui de fenêtre | 0,9 x 0,2 x 0,25, posée à 1,0 | fenêtres du rez-de-chaussée rouvertes |
| Corde à linge avec draps | deux poteaux de 1,8 à 3 d'écart, draps 0,9 x 1,2; emprise 4 x 1 | jardin de la maison du garde (remplacerait le baquet seul) |
| Sacs de farine en pile | sac 0,45 x 0,3 x 0,7, pile de trois | cour du moulin (les caisses en tiennent lieu) |

## Captures (`captures/bourg-qui-change-2026-12-04/`)

Même cadrage par lieu, 11 h, printemps: `grand-route-1-debut`, `-2-apres-acte-2`, `-3-apres-acte-3` (café, école, Lucie); `place-1..3` (quai, place, lavoir); `moulin-1..3` (vu du nord). Soir, 20 h 30: `grand-route-soir-1-debut` et `-2-apres-acte-2` (le défaut d'éclairage de la brique 3). Faits passés par `--faits` en plus de `--acte` (1, 3, 4).

## Spécification des deux briques du moteur (architecte, 2026-12-04; codées le même jour, recette dans `assets-src/decors/batiments-aubrune/README.md`, captures dans `captures/bourg-qui-change-2026-12-04/etats/`)

**Bâtiment à états.** Données: dans la fiche source `assets-src/decors/batiments-aubrune/<id>.json`, `etats: {<nom>: {ouvertures?: {<façade>: [...]}, options?: [...], sans?: ["enseigne"]}}`, surcharges des seules ouvertures et options (emprise, niveaux, toit et porte inchangés, donc collisions, portes et pièces aussi). L'assembleur (`assembleur.py`) fabrique `<id>--<etat>.glb` en plus de `<id>.glb` et les inscrit au manifeste `batiments.json` (`etats: {<nom>: {fichier, fenetres}}`), car les fenêtres éclairées changent avec les volets. Dans la carte: `buildings[<id>].etats: [{when, etat}]` (schéma `BuildingSchema` de `src/donnees/schemas/lieu.ts`, conditions validées comme celles des meubles, faits contrôlés par `checkMapFacts` et `controler_plan.py`), le premier `when` vrai l'emporte, sinon le modèle de base. Rendu: `presents.ts` calcule l'état de chaque bâtiment avec `isObjectPresent` (rien de plus sur le réseau); `batiments.ts` charge les variantes avec le modèle de base; la scène (`lieu.ts`, `setStates`) remplace la géométrie du maillage du bâtiment (un appel de dessin, comme avant) et ses `windows` dans `eclairage.ts`. Lampe du soir: le même mécanisme, un état `eteint` dont les fenêtres sont déclarées sans lumière. Coût: pixels et lectures de texture identiques (même façade, même matière); mémoire: une géométrie de plus par état chargé (de l'ordre de 5 bâtiments x 1 état à Aubrune); aucun coût par image hors du changement d'état.

**Fumée de cheminée liée à un fait.** Données: sur l'option `cheminee` de la fiche source, `fumee: {quand: <condition nommée>, heures?: [de, à]}`; l'assembleur écrit au manifeste le sommet du conduit (`fumees: [{x, y, z}]`, repère du bâtiment). Rendu: un module `src/rendu/lieu/fumees.ts` (comme `trains.ts` ou `vehicules.ts`), branché dans `lieu.ts`: par cheminée active, une colonne de 3 à 4 quads face caméra, une texture de 64 x 128 commune à toutes, animée par le temps de rendu (décalage d'UV, aucune allocation par image, géométrie et matériau créés une fois et libérés avec la scène). Présence: `isObjectPresent` sur sa condition, réévaluée avec les meubles. Coût: mélange alpha, une lecture de texture par pixel; budget de 6 cheminées visibles et 8 000 pixels couverts au total à 1536 x 864 (0,6 % de l'écran), à mesurer sur le PC (relevé F9). Le vent et la météo (pluie: fumée rabattue) restent hors de la première version.

