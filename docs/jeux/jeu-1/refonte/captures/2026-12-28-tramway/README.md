# Le tramway d'Hautefonte (2026-12-28)

Vrai rendu du jeu. 01 à 03: Atelier (`pnpm atelier voir hautefonte`). 04 à 10: parcours à deux navigateurs `tests/e2e/tramway.spec.ts`, caméra de face, écran de 1536x864 points, prénoms inventés.

- 01, 02: rame de la Ceinture à quai, 10 h 07 et 21 h 40. Girouette A, phares, vitres et lanterneau allumés la nuit; la Rapide (B) derrière son butoir.
- 03-1 à 03-4: la rame de près sous quatre angles. Portes ouvertes du côté du quai, marchepieds sortis, archet au fil, fil tenu par les consoles de façade.
- 04, 05: montée, vue de celui qui monte (la caisse s'efface à 42 %) et vue du quai.
- 06, 07: scène de voyage, jour et nuit. La motrice s'ouvre en coupe sur les deux joueurs.
- 08: panneau de l'arrêt « Gare ».
- 09, 10: l'Indicateur du carnet au même instant ou presque: chaque joueur n'a que sa moitié du billet.

Mesures: rame de 2,3 m de large et 3,05 m de haut, deux caisses; 2 800 triangles par rame. À l'écran de l'arrêt, trois rames, le fil et les portails ajoutent 11 000 à 12 600 triangles (sur 92 000) et 35 à 40 appels de dessin (sur 59), ombres comprises.

## Demandes au plan d'Hautefonte (rien n'y a été touché)

Coordonnées d'avant le décalage de la Gare: ajouter 280 à chaque y.

- Bord du quai de l'arrêt: le passer de x 208 à x 207,4 (axe de la voie: x 206). Les 85 cm d'écart sont comblés aujourd'hui par le marchepied des rames, à 13 cm près.
- Passage piéton de l'arrêt (y 86): la rame à quai le barre 8 minutes sur 12. Le mettre au sud du quai (y 94 ou plus) et relier `bd-arret` à `bd-o-arret` dans le graphe des piétons.
- `rampe-tram`: un bâtiment fermé à toit plat. Il faut une vraie rampe; les portails posés par le rendu en masquent la tête. Pour la Rapide, seule la porte avant dépasse.
- Grille du tram (x 204 à 208, y 448): le plan dit qu'elle s'ouvre devant la rame, le rendu en fait une grille fixe avec son muret de pierre. La rame de la Ceinture passe au travers à chaque départ. Il faut un portail à deux vantaux, sans muret sur les rails. `tests/tramway.test.ts` ne voit pas les lisières: il n'en dit rien.
- `ville-suite-bd-caisse` (206,5; 470,5): posée sur la voie `tram-ceinture-sud`. La déplacer, puis allonger `exit` dans `gare.json`: la rame disparaît aujourd'hui quelques mètres derrière la grille, à la vue de qui s'y tient.
- Poteaux ou consoles du fil: absents du plan, dessinés par le rendu sur les façades.
- `ville-depot-lanterne-1`: devant le vantail de la halle 1 du dépôt, à déplacer.

## Écarts au dossier

- Le rendez-vous d'Isma demande les Quais: remplacé par « Neuf secondes », qui tient dans le quartier de la Gare.
- Aide: la tolérance du rendez-vous s'élargit; les attentes ne sont pas réduites. Pas de filature.
- La Rapide roule mais reste fermée: rien ne donne encore les visas complets, donc le badge.
- Jo ne parle à quai qu'entre 14 h et 15 h, et remercie le lendemain.
- Foule: elle monte à une rame toutes les 6 minutes (`tests/foule-ville.test.ts`), l'horaire en donne une toutes les 12: une fois sur deux, elle attend.
