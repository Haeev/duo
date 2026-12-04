# La forge de Mado: l'établi, l'étage, le logis du couple (2026-12-04)

Décisions du client: « Oui, un établi où l'on peut fabriquer »; « Un étage au-dessus de la forge pour Mado, et Barnabé loge chez un voisin ». Puis, l'après-midi (q44, qui remplace la seconde moitié): « Un lit double à l'étage de la forge: Mado et Barnabé y logent ensemble ». Images: `captures/forge-et-logis-2026-12-04/` (lit double: sous-dossier `lit-double/`).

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
- Chambre de 5 x 5 m: d'abord un lit simple pour Mado; depuis q44, la chambre du couple (section C). Baquet au mur est en haut de l'escalier (l'eau se monte du tonnelet d'en bas); armoire au mur est, façade vers le lit; une fenêtre au sud, sur la Grand-Route.
- Conduit du foyer: 0,90 x 0,60 m dans l'axe du mur nord, réservé par une cloison d'une case.
- Hauteur: le bâtiment n'avait qu'un niveau (3,40 m à l'égout). Fait au modèle le 2026-12-04, par la fiche `donnees/lieux/aubrune/batiments/forge.json` et l'assembleur (images `captures/forge-et-logis-2026-12-04/dehors/`): deux niveaux (plancher de l'étage à 3,20 m, `hauteurRdc`; égout à 5,80 m, faîte à 8,02 m à 35 degrés, pignon sur la route conservé); la cage d'escalier fermée de 1 m accolée au flanc est sur toute la profondeur (emprise du plan 7 x 6, il reste 2 m de passage jusqu'à l'horloger), sous un appentis qui prolonge le pan est, avec sa porte au pied de la volée (sud) et un jour à mi-volée; la fenêtre de la chambre au sud, au-dessus de la baie, avec des volets (l'étage habité se lit de la route); une souche de forge de 0,90 x 1,20 m à cheval sur le faîtage au pignon nord, à l'aplomb du conduit de la chambre, sommet à 9,60 m, d'où sort la fumée; l'ancienne cheminée adossée dehors au pignon nord est retirée (le conduit est dans la chambre); un auvent sur consoles au-dessus de l'enclume, à l'ouest. En rang avec le café et l'horloger, qui ont deux niveaux.
- Ce qui manque au rendu: une cloison se dessine en muret bas, si bien que le conduit ressemble à un banc; il lui faut un volume maçonné jusqu'au plafond (modèle ou rendu).

## C. Le lit double: Mado et Barnabé à l'étage (décision q44)

Le matin, Barnabé avait reçu le second lit de la pension d'Odette (« loge chez un voisin »), décision prise sans savoir qu'il est le mari de Mado dans les textes. Le client l'a remplacée: un lit double à l'étage de la forge, ils y logent ensemble. Planches: `lit-double/chambre-avant.webp`, `lit-double/chambre-apres.webp`, `lit-double/chambre-lit-de-pres.webp`, `lit-double/pension.webp`.

| Élément | Place | Pourquoi |
|---|---|---|
| lit double `forge-etage-lit` (fiche `lit-double`, 2 x 2, deux couchages) | tête au mur ouest, de 2 à 4 m du mur nord | le seul mur plein et libre: au nord le conduit et la porte de l'escalier, à l'est la cage, au sud la fenêtre. Décollé du mur nord, il laisse un passage d'un mètre de chaque côté, ouvert vers la pièce. Remplace le lit simple `mado-lit` (retiré) |
| table de nuit de Mado `forge-etage-chevet` (la caisse de fers, sa lampe dessus) | côté nord, contre le mur ouest | son côté est celui du conduit, le plus tiède, et le plus près de l'escalier qu'elle descend à sept heures pour rallumer le foyer |
| table de nuit de Barnabé `forge-etage-chevet-barnabe` (table de chevet miel) | côté sud, contre le mur ouest | chacun la sienne; il se couche le premier, et la fenêtre le réveille au petit jour pour la coupe |
| patères `forge-etage-patere` | mur nord, entre le conduit et la porte de l'escalier | on y pend en arrivant la veste de bûcheron et le tablier de cuir, que le conduit sèche |
| armoire `forge-etage-armoire` | inchangée, mur est | devient l'armoire du ménage (le linge des deux) |
| points `mado-lit-p` et `barnabe-lit-p` | à 0,5 m du lit, au nord et au sud | chez soi de chacun, chacun de son côté |

Rien ne bouche la fenêtre sud (tables de nuit dans le coin ouest), ni le débouché de l'escalier (case nord-est libre, patères au mur), ni le conduit. La chambre n'avait pas de siège: elle n'en a pas davantage. Les points ne sont pas des meubles: posés à la main dans `plan/interieurs/forge-etage.json` (l'Atelier n'enregistre que le mobilier). Le nom de l'intérieur devient « la chambre de Mado et Barnabé ».

Pension d'Odette: `lit-pension-2` reste, redevenu un lit de voyageur (son « pourquoi » ne parle plus de Barnabé; il n'avait ni affaires ni point à lui). Textes: aucune réplique n'avait été réécrite pour la pension; celles qui le font dormir à la forge (« Chut. Mado dort », « La nuit, la forge craque ») redeviennent justes telles quelles.

## D. Routines

- Mado: `home` `mado-lit-p`, forge de 7 h à 20 h, prendre l'air sur la place de 20 h à 20 h 30, puis à l'étage de 20 h 30 à 21 h 15 (`se-debarbouiller`, devant le baquet: elle se lave de la suie de la journée, avec l'eau tiédie par le conduit), nuit de 21 h 15 à 7 h `bed: forge-etage-lit`. Pourquoi (2026-12-04): la fenêtre de la chambre s'allume parce qu'un habitant éveillé se tient à l'étage; Mado passait de la place au lit sans jamais y être debout. Relevé (`pnpm atelier journee`, village complet, et sonde de `buildingLights` à la minute): la fenêtre de l'étage s'allume à 20 h 30 et s'éteint à 21 h 56 (lueur du coucher de Mado comprise); Barnabé couché en (211; 213,5), Mado au baquet en (213,6; 211,5) puis couchée en (211; 212,5).
- Barnabé: `home` `barnabe-lit-p`. Le soir, de 18 h à 20 h 30, il rentre à la forge (porte de la forge, `indoors: forge`), puis monte se coucher à 20 h 30 dans `forge-etage-lit` jusqu'à 8 h (5 h au fournil quand il est l'apprenti d'Achille). Ses nuits de guet, de lumignons et de veillée ne changent pas.
- Pourquoi 20 h 30: le moteur donne la première place libre du lit (côté sud) au premier couché, et au chargement d'une partie la nuit il installe les habitants dans l'ordre alphabétique (Barnabé avant Mado). Barnabé se couche donc avant Mado, pour que chacun retrouve toujours son côté: Barnabé au sud, Mado au nord, à 1 m l'un de l'autre.
- Vérifié: `pnpm atelier journee aubrune` (village au complet, pas de 15 min): 0 constat; positions relevées de 20 h 30 à 8 h: Barnabé couché en (211; 213,5), Mado en (211; 212,5), jamais sur la même case.
