# La forge de Mado: l'établi, l'étage, le logis de Barnabé (2026-12-04)

Décisions du client: « Oui, un établi où l'on peut fabriquer »; « Un étage au-dessus de la forge pour Mado, et Barnabé loge chez un voisin ». Plan avant volume: rien n'est encore modélisé. Images: `captures/forge-et-logis-2026-12-04/`.

## A. L'établi (posé par l'Atelier)

| Élément | Place | Pourquoi |
|---|---|---|
| établi (fiche `etabli`) | mur ouest, (0,5; 2), façade à l'est | sous la fenêtre ouest: le jour tombe sur l'étau; 1,5 m du foyer et du seau de trempe; dos au mur derrière lequel est l'enclume; hors de l'allée porte-foyer |
| point `mado-etabli` | (1,5; 1,5) | Mado se tient devant l'établi, à un pas du foyer (`mado-foyer`) |
| tabouret | (1,5; 2,5), tourné vers l'établi | le tabouret bas pour ferrer et limer |
| coffre (lampe, clous dessus) | mur ouest, (0,5; 3,5) | au bout de l'établi, façade vers la pièce |
| tonnelet | coin nord-ouest | la réserve d'eau à côté du seau de trempe qu'elle remplit |
| caisse des fers neufs | coin nord-est, sous l'étagère des pinces | à côté du râtelier où ils se vendent |
| râtelier | mur est, (4,5; 1,5) | face au foyer et à la pièce; plus au sud il fermerait le passage vers l'escalier |
| tonneau, balai | coin sud-ouest, à l'ouest de la porte | l'eau de pluie à deux pas du seau; le coin sud-est est pris par l'escalier |

L'exception « il manque une enclume ou un établi » ne sert plus: retirée. Fenêtre ouest fixée dans le plan (`jeu.windows`), sinon le rendu en ouvrait une au mur est, là où passe l'escalier.

Fabrication: la brique `craft` existe. La fiche `etabli` porte `station: workbench`, services `make` et `repair`. On y fabrique donc les plans « établi » du jeu: pierre à aiguiser (2 pierres donnent 2, connu dès le départ), tabouret et table de chevet (départ); bûches rangées, coffre à linge, diapason, étagère, nichoir (appris des habitants); lanterne (trouvée); et on y répare les outils. Limite: c'est le même établi que celui de la maison, des meubles de bois dans une forge. Proposition au game designer (données seulement, aucun code): une fiche « établi de forge » au poste `forge`, services `make` et `repair`, et trois plans `forge`: clous de ferrure (un vieux clou de voie redressé), fer à cheval porte-bonheur (à offrir), réparation de la serpe ou de la hache. Il manque un matériau « fer » ou « ferraille » dans les objets.

## B. L'étage de Mado (dans la source du plan: `interieurs/forge-etage.json`)

Plan coté: `etage-mado-plan-cote.webp`. Le moteur sait faire un étage: un intérieur de niveau 1 relié par un escalier, comme le grenier du moulin.

- Escalier: le jeu dessine un escalier contre un mur comme une porte dans ce mur. Le plan en fait donc une cage de 0,80 m accolée au pignon est (le vide de 3 m entre la forge et l'horloger en garde 2). Porte en bas au sud-est (4,5; 4,5), volée droite qui monte vers le nord, porte en haut au nord-est (4,5; 0,5). 16 hauteurs de 20 cm (3,20 m d'un sol à l'autre), 15 girons de 22 cm (2h + g = 62 cm), 2 m libres au-dessus de chaque nez de marche. La trémie est la cage elle-même: le plancher de la chambre s'arrête au mur est.
- Chambre de 5 x 5 m: lit tête au mur nord, flanc contre le conduit (tiède la nuit); caisse de chevet et lampe à la tête; baquet au mur est en haut de l'escalier (l'eau se monte du tonnelet d'en bas); armoire au mur est, façade vers le lit; une fenêtre au sud, sur la Grand-Route.
- Conduit du foyer: 0,90 x 0,60 m dans l'axe du mur nord, réservé par une cloison d'une case.
- Hauteur: le bâtiment n'avait qu'un niveau (3,40 m à l'égout). Fait au modèle le 2026-12-04, par la fiche `donnees/lieux/aubrune/batiments/forge.json` et l'assembleur (images `captures/forge-et-logis-2026-12-04/dehors/`): deux niveaux (plancher de l'étage à 3,20 m, `hauteurRdc`; égout à 5,80 m, faîte à 8,02 m à 35 degrés, pignon sur la route conservé); la cage d'escalier fermée de 1 m accolée au flanc est sur toute la profondeur (emprise du plan 7 x 6, il reste 2 m de passage jusqu'à l'horloger), sous un appentis qui prolonge le pan est, avec sa porte au pied de la volée (sud) et un jour à mi-volée; la fenêtre de la chambre au sud, au-dessus de la baie, avec des volets (l'étage habité se lit de la route); une souche de forge de 0,90 x 1,20 m à cheval sur le faîtage au pignon nord, à l'aplomb du conduit de la chambre, sommet à 9,60 m, d'où sort la fumée; l'ancienne cheminée adossée dehors au pignon nord est retirée (le conduit est dans la chambre); un auvent sur consoles au-dessus de l'enclume, à l'ouest. En rang avec le café et l'horloger, qui ont deux niveaux.
- Ce qui manque au rendu: une cloison se dessine en muret bas, si bien que le conduit ressemble à un banc; il lui faut un volume maçonné jusqu'au plafond (modèle ou rendu).

## C. Barnabé chez un voisin: la pension d'Odette

Proposé: le second lit de la chambre de la pension (`lit-pension-2`, déjà posé, libre dès que les joueurs ont leur toit à l'acte 1; Barnabé arrive à l'acte 3). Odette tient une épicerie-pension: loger est son métier (« Odette vous loge ce soir », quête du premier soir). Barnabé est saisonnier (« Mon Barnabé bûcheronne dans le haut pays, à la saison », Mado), et à l'acte 3 il pétrit chez Achille à cinq heures: la pension est à 40 m du fournil, sur la place. Pièce: `pension-barnabe.webp`.

Trajet du soir: de la coupe (point c2) à la forge à 18 h, où il écoute Mado taper (« Le soir, je rentre à la forge. Mado tape encore. Je m'assois, j'écoute »), puis à 21 h environ 75 m par la Grand-Route et la place jusqu'à la pension. Autre voisin possible, plus proche de l'histoire: le fournil d'Achille, mais il n'a pas d'étage dessiné.

À trancher: Barnabé est le mari de Mado dans les textes (« Le mari de Mado », « on s'est mariés pour ça »). Des répliques le font dormir à la forge (« La nuit, la forge craque en refroidissant »): à réécrire (game designer) si la décision tient.

## D. Routines

Mado: `home` `mado-lit-p`, nuit `bed: mado-lit` (étage). Barnabé: `home` `pension-lit-b`, nuit `bed: lit-pension-2`; sa soirée à la forge ne change pas. `pnpm atelier journee aubrune` (et `--acte 3`): 0 erreur, 0 alerte, personne ne dort debout.
