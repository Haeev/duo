# Tests longs

Fichiers `*.longue.ts`, hors de `pnpm test`: parties de plus d'une journée de jeu, bancs de mesure. À lancer à la demande: `pnpm test:longues`.

`budget-points-de-vue.longue.ts`: triangles et appels du décor à chaque point du graphe d'Aubrune et d'Hautefonte (30 s).

`commande-radis.longue.ts`: actes 1 et 2 par de vrais gestes, potager arrosé ou non. Côte à côte: `RADIS_ARROSE=0` et `RADIS_ARROSE=1`; `RADIS_ACTE_1=1` pour les premiers jours seulement. Échoue si le temps mort (rien au carnet avant 15 h) atteint 4 minutes réelles le jour de l'arrivée, 10 le lendemain. Journaux: `.atelier/robot/radis-*.txt`.

`musique-decalage.longue.ts`: silences de la musique sur deux machines décalées, dix cas et quarante-cinq graines (1 min). La suite rapide en joue cinq.

`reprise-0-24.longue.ts`: deux parties de la 0.24.0 menées au bout de l'acte 1 et de l'acte 3. Journaux: `.atelier/robot/reprise-*.txt`.

`tramway-passants.longue.ts`: l'heure figée à chacune des 44 minutes de pointe d'Hautefonte, la rame finit d'arriver sans traverser un passant (45 s). La suite rapide en joue une sur six.

`visa-service.longue.ts`: le premier service de la brasserie joué jusqu'à son heure de fin (20 s). La suite rapide en compte trois d'avance et le ferme au sixième.

`fetes-aubrune.longue.ts`: les quatre fêtes et la veillée du quai de bout en bout dans le bourg entier, regardé 170 s après l'heure dite (75 s). La suite rapide allège le décor et regarde dix secondes après le dernier arrivé.

`heure-arretee.longue.ts`: l'heure arrêtée devant un geste ou un choix, dans Aubrune entière (25 s). La suite rapide joue les mêmes cas sur un décor allégé.

`file-de-scenes.longue.ts`: combien de scènes passent par la file dans une partie entière du robot, derrière quoi et combien de temps. Relevé: `.atelier/robot/file-de-scenes.json`.

`sans-etages.longue.ts`: la marche des joueurs et des habitants et tous les maillages d'Aubrune et d'Hautefonte, égaux au dernier bit près d'une version du code à l'autre (ADR 0028). Ne se lance que par `bash outils/comparer-sans-etages.sh <avant> [<après>]` (depuis `games/la-petite-ligne-2`; deux copies jetables, les données d'`<avant>` des deux côtés). À jouer avant d'accepter un lot qui touche à la marche ou au rendu du sol. Un écart n'est une faute que si le lot ne devait rien changer. L’empreinte des maillages compte depuis le 2026-12-30 la visibilité, les exemplaires dessinés et leur teinte, la matière, l’ombre reçue et la part dessinée: un relevé gardé d’avant ne se compare plus à un nouveau, refaire les deux côtés.

`musique-descente.longue.ts`: la régie de l’invité à travers une longue pause, session entière. La suite rapide en joue une courte.

`reprise-tram.longue.ts`: reprise d’une partie prise au tram, jusqu’à la fin du trajet. La suite rapide s’arrête après vingt secondes de roulage.
