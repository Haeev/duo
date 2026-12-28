# La ville à venir autour de la Gare (2026-12-28)

Vrai rendu du jeu par l'Atelier, 28 m de large, 12 h 15 et 22 h. À gauche le socle de la ville (eebd2fd), à droite la zone « ville à venir » (acte 9, personne n'y va), écrite par `../../hautefonte/plan/dessiner_plan.py` (section 12).

| Image | Où | Ce qui change |
| --- | --- | --- |
| `est-*` | rue du Terminus (219; 420) | palissade droite en travers de la rue, le dépôt et l'îlot entiers derrière, la rue file vers le quai de la Mirande |
| `sud-*`, `sud-aiguilleurs-jour` | rues de la Lampisterie (121; 443) et des Aiguilleurs (48; 443) | palissade droite; les îlots coupés à y 448 continuent jusqu'à la rue des Lampistes, avec leurs vitrines, leurs réverbères, une voiture |
| `sud-boulevard-jour` | boulevard (198; 443) | la même palissade, et une grille en travers des rails de la Ceinture: une palissade ne barre pas une ligne qui roule |
| `nord-siege-*` | cour du siège (46,5; 288) | le faisceau des voies continue, plus de bois |
| `rame-6h32-et-6h36` | au nord du siège (58; 288) | la rame de 6 h 31 roule sur ses rails jusqu'au bout visible (SR04); à 6 h 36 elle est passée |

Pourquoi ces bâtiments: ce sont ceux du plan de la ville, pas un décor inventé; le quartier bâti les reprendra et la zone reculera. Hors de la Gare, aucune case ne se marche (0, contre 58 avant).

À voir encore:

- la palissade est la clôture de bois du kit, sur une bande d'herbe que le moteur peint sous elle: il manque une vraie palissade de planches de chantier;
- derrière la grille, les rails du tram courent sur du ballast et non sous le pavé: le sol d'un rail n'est pavé que le long d'un chemin à pied;
- côté ouest, la Gare touche le bord de la carte: rien n'y a changé, ses deux rues n'ont pas de palissade.
