# Figures de nuit de la Gare (pour le lot Foule)

`foule.json` ne connaît que des couloirs et des terrasses: le plan ne peut pas encore y poser quelqu'un qui reste sur place. Ce tableau dit qui garde chaque feu (`FEUX_DE_NUIT` de `dessiner_plan.py`). Chaque feu brûle exactement aux heures de sa figure (`dehors/conditions.json`): aucun ne reste seul une fois les figures posées. D'ici là, les feux brûlent sans gardien. Repère du lieu, en mètres.

## La dette du lot Foule, par ordre d'importance

1. **La rue s'épuise en un jour.** Rue de la Lampisterie, à midi: 54 % des cadres tiennent le matin d'un premier jour, 25 % quand les joueurs ont tout pris une fois. Presque tout ce qu'on y fait est un ramassage quotidien. *Proposition*: des gestes qui reviennent dans la journée, portés par des gens et non par des meubles: le crieur change de une à midi et à 18 h (lire), le fleuriste rapporte des fleurs à 14 h (cueillir une seconde fois), un joueur d'orgue passe de rue en rue toutes les deux heures (écouter, jouer avec), un passant perdu demande son chemin à chaque pointe (E03 du cahier).
2. **Le dimanche ressemble au mardi.** Seul le marché ferme plus tôt; presque aucune boutique n'a d'heures du dimanche. *Proposition*: un dimanche qui a sa vie propre. Le matin, le marché déborde sur la place jusqu'à 13 h; les boutiques de la Lampisterie ferment, sauf le tabac, la boulangerie jusqu'à midi et le café; de 15 h à 18 h, un kiosque à musique au bord de l'eau (le pupitre et les bancs y sont déjà) et une foule qui se promène au lieu de se presser, sur le boulevard et le halage; le soir, la brasserie seule.
3. **Le porche se vide de 18 h 15 à 19 h** (JA02), en pleine pointe: Paulette est partie, Bastien n'a pas encore allumé. *Proposition*: un crieur des dernières éditions, debout sous le porche de 17 h 30 à 19 h, qu'on lit et à qui l'on achète; il passe la place à Bastien.
4. **Dix feux sans gardien** (JA03, GM05, JY03): le tableau plus bas dit qui manque. Le feu du marché et celui de la Lampisterie ne sont plus seuls (Honoré).
5. **Hors de la rue de la Lampisterie, les rideaux tombent encore ensemble à 19 h** (JA04). *Proposition*: rue de l'Horloge et rue des Voyageurs, une pharmacie jusqu'à 20 h et un café jusqu'à minuit, chacun avec son commerçant dehors.
6. **Le creux de 20 h 45**, rue de la Lampisterie: voir plus bas.

**Déjà là (2026-12-29)**, comme habitants du lieu (`habitants/`): Bastien au feu des porteurs (`porteur-de-nuit`), Honoré au feu de la Lampisterie de 19 h à 21 h 10, puis au feu du marché de 21 h 55 à 5 h (`veilleur-du-marche`): entre les deux il marche, et aucun des deux ne brûle, Yvonne au feu de la Cité (`cheminote-de-nuit`), Paulette à son étal du soir (`tourtiere`). Le tableau dit ceux qui manquent encore.

| Identifiant | Qui | Place | Tourné vers | Heures | Geste | Pourquoi |
| --- | --- | --- | --- | --- | --- | --- |
| `nuit-porteur-2` | second porteur | debout, (130,7; 332,5) | feu (129,5; 332,5) | 19 h à 23 h 30 | se chauffe les mains | ils attendent les derniers voyageurs; la dernière banlieue arrive vers 23 h |
| `matin-livreur-1`, `matin-livreur-2` | deux livreurs, leur charrette à côté | debout, (126,7; 434,5), (126,4; 433,4) | feu (125,5; 434,5) | 6 h à 9 h, pas le dimanche | parle, se chauffe | ils attendent que les boutiques ouvrent; à 9 h ils roulent, et le feu s'éteint |
| `nuit-cocher-1`, `nuit-cocher-2` | deux cochers | debout, (199,5; 341,1), (198,3; 339,9) | feu (199,5; 339,9) | 21 h à 3 h | parle, se chauffe | leurs voitures sont à côté; après 23 h il n'y a plus de tram |
| `nuit-gardien-chantier` | gardien de Belair | debout, (198,3; 434) | feu (199,5; 434) | 19 h à 5 h | se chauffe les mains | Belair craint pour ses planches |
| `nuit-veilleur-siege` | veilleur du siège | debout, (36,9; 320,5) | la porte du siège (40; 320), feu à côté | 19 h à 5 h | debout, sa lanterne à la main | dix étages de dossiers, un seul homme; du feu il ne voit pas le quai 9 bis, caché par le siège |
| `nuit-rempailleur` | rempailleur | debout, (52,7; 403,8) | feu (51,5; 403,8) | 20 h à 22 h 30 | jette ses chutes au feu | il finit sa journée; ses deux chaises sont à vendre, il ne s'y assoit pas |
| `nuit-voisin-1`, `nuit-voisin-2` | deux voisins de la cour | assis, chaises `ville-chaise-cour-loge-n2` (69,5; 391,5) et `ville-chaise-cour-loge-s2` (69,5; 393,5) | l'un vers l'autre, la table entre eux, le feu à côté | 20 h à 23 h | parle | la soirée de la cour |
| `nuit-balayeur` | balayeur | debout, (102,7; 424,5) | feu (101,5; 424,5) | 23 h à 5 h | appuyé sur son balai | sa pause, sur le trottoir, à côté du passage |
| `nuit-chef-manoeuvre` | chef de manœuvre | debout, (163,2; 304) | feu (162; 304) | 21 h à 5 h | sa lanterne aux pieds | les wagons se trient la nuit |
| `nuit-chasseur` | chasseur de la Brasserie, en livrée | debout, (168,3; 353,5) | feu (169,5; 353,5), la chaussée devant lui | 19 h à 23 h 30 | lève le bras vers les fiacres | il appelle les voitures pour ceux qui sortent de table |
| `nuit-receveur` | receveur des tramways | debout, (197,5; 362,7) | feu (197,5; 361,5) | 20 h à 23 h 30 | se chauffe les mains, regarde sa montre | les rames s'espacent: il dit aux derniers voyageurs combien il reste à attendre |

**Dette du lot Foule: dix feux brûlent encore seuls** (`GM05`). Leur figure est au tableau, pas encore en jeu: cochers, chantier de Belair, siège, rempailleur, cour de la loge, balayeurs, chef de manœuvre du quai 9, chasseur de la Brasserie, receveur des tramways, et le matin les livreurs de la Lampisterie (JY03: leur feu brûlait de 6 h à 19 h, il s'éteint maintenant à 9 h). Les quatre autres ont la leur (Bastien, Honoré à deux feux, Yvonne). De jour, le marchand de marrons de la place manque aussi à son brasero: il ne brûle plus que de 8 h à 20 h, ses heures. Si une figure ne vient pas, son feu s'en va.

**Autre dette du lot Foule: 20 h 45.** Rue de la Lampisterie, 22 % seulement des cadres tiennent, entre le dernier rideau (20 h 30) et la nuit: il y manque des gens arrêtés, pas des meubles.

Un laitier (3 h à 6 h, rue du Buffet) attend son modèle de charrette à bidons: avec la charrette du livreur, au même endroit, on ne voyait pas de différence.

## Le dortoir

Nanou en parle dans deux réponses sur trois de son accueil: qui répond « Plus tard, les nouvelles » ne l'entend pas. C'est accepté: les deux avis (sortie de la gare, porte du 14) et la carte du carnet suffisent.

## Le milieu des carrefours, la nuit

Posés le 28 décembre: la fontaine (127; 381) et son candélabre au bas de la place, le refuge de 2 m au carrefour de la Lampisterie (121; 420) et son candélabre à trois lanternes (2 m et non 3: il reste 3 m de chaussée de chaque côté, de quoi passer en voiture).

Puis un candélabre à l'angle de huit autres carrefours dont le milieu restait noir (`CARREFOURS_ECLAIRES` de `dessiner_plan.py`, chacun avec sa raison). Une lanterne suspendue entre deux façades ferait plus métropole: il lui faut un modèle, donc de la place dans le budget des décors.

À venir: un kiosque de cocher et une vespasienne, dont la demande est écrite dans `demande-3d-nuit.md`.

Deux horloges de rue à quatre cadrans, dont les aiguilles suivent l'heure du monde, se lisent à la lumière d'un candélabre voisin qui reste en place: (190,5; 426,5) au coin du boulevard et de la rue du Terminus, (127,5; 432,5) contre la façade de la Cité, entre le banc et la boîte aux lettres.
