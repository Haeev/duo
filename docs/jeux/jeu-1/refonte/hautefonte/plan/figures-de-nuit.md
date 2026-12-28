# Figures de nuit de la Gare (pour le lot Foule)

`foule.json` ne connaît que des couloirs et des terrasses: le plan ne peut pas encore y poser quelqu'un qui reste sur place. Ce tableau dit qui veille près de chaque feu (`FEUX_DE_NUIT` de `dessiner_plan.py`, allumés de 20 h à 5 h). Repère du lieu, en mètres; le regard va de la place vers le feu ou l'étal.

| Identifiant | Qui | Place | Tourné vers | Heures | Geste | Pourquoi |
| --- | --- | --- | --- | --- | --- | --- |
| `nuit-porteur-1`, `nuit-porteur-2` | deux porteurs | (129,7; 332,5), (128,5; 331,3) | feu (128,5; 332,5) | 20 h à 0 h 30 | se chauffe les mains | ils attendent les malles des derniers trains |
| `nuit-veilleur-marche` | veilleur du marché | (198,3; 383,5) | feu (199,5; 383,5) | 20 h à 5 h | debout, mains au feu | il garde les étals bâchés |
| `nuit-cocher-1`, `nuit-cocher-2` | deux cochers | (199,5; 339,7), (198,3; 338,5) | feu (199,5; 338,5) | 21 h à 3 h | parle, se chauffe | leurs voitures sont à côté; après 23 h il n'y a plus de tram |
| `nuit-gardien-chantier` | gardien de Belair | (199,5; 432,8) | feu (199,5; 434) | 20 h à 5 h | se chauffe les mains | Belair craint pour ses planches |
| `nuit-garde-voie` | garde-voie | (86,7; 321,5) | feu (85,5; 321,5) | 20 h à 5 h | debout, regarde la voie par moments | il attend le premier autorail |
| `nuit-rempailleur` | rempailleur | chaise `chaise-rempailleur-2` (52,5; 397,5) | feu (52,5; 401,5) | 20 h à 22 h 30 | assis, rempaille | il finit sa journée à la lueur de ses chutes |
| `nuit-voisin-1`, `nuit-voisin-2` | deux voisins de la cour | chaises de la cour (69,5; 391,5), (69,5; 393,5) | feu (71,5; 393,5) | 20 h à 23 h | assis, parle | la soirée de la cour |
| `nuit-balayeur` | balayeur | (95,5; 421,1) | feu (95,5; 420) | 23 h à 5 h | appuyé sur son balai | sa pause au milieu du carrefour |
| `nuit-cheminot` | cheminot de la Cité | (126,3; 439,7) | feu (127,5; 439,7) | 21 h à 5 h | se chauffe les mains | il rentre de service, le dortoir est à deux pas |
| `nuit-chef-manoeuvre` | chef de manœuvre | banc `ville-banc-quai-9-voie-1` (160; 304,5) | feu (162; 304) | 21 h à 5 h | assis, sa lanterne aux pieds | les wagons se trient la nuit |
| `nuit-tourtes` | marchande de tourtes | (127,5; 408,1), derrière l'étal | la rue (sud) | 20 h à 23 h | sert | l'étal du parvis, déplacé le soir |
| `nuit-laitier` | laitier | (185,9; 410) | la charrette (184,4; 410) | 3 h à 6 h | décharge | le lait arrive avant les voyageurs |

À fabriquer ailleurs: une fenêtre d'imprimerie éclairée et un kiosque aux affiches allumées demandent le rendu (façade et bâtiment), pas le plan.
