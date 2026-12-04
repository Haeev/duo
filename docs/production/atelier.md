# L'Atelier: les outils de conception du studio

Demande du client du 2026-12-04: « développe-toi tous les outils [...] pour avoir un meilleur contrôle du world building, des outils de playtest, des outils de conception comme l'assemblage de meubles en intérieur [...] une vraie vision temps réel du jeu pour que ta conception se passe comme des game dev normaux qui placent au visuel des choses sans deviner ni calculer ».

## Le constat

- Aubrune entière (320 x 208 m, 28 bâtiments, 20 intérieurs, 260 meubles de lieu) est composée **en code**, dans `docs/jeux/jeu-1/refonte/carte-aubrune/construire_plan.py` (2 600 lignes de coordonnées tapées à la main; retiré le 4 décembre, voir B1). Personne ne voit ce qu'il pose avant d'avoir relancé toute la chaîne et fait une capture.
- Résultats constatés en séance par le client: un baquet posé au milieu de la seule pièce, un personnage assis à côté de son tabouret, un objectif de quête qui envoie au mauvais endroit, une étape infranchissable au printemps. Chaque fois la donnée était « valide » et fausse à l'œil ou en jeu.
- Les tests prouvaient les règles, pas la partie: ils offraient les objets au lieu de les faire gagner.

## Le principe

1. **Voir avant de décider.** Tout membre qui pose, déplace ou règle quelque chose le regarde dans le vrai rendu du jeu, sous plusieurs angles, avant de rendre sa mission.
2. **Les données sont la source, le code ne compose plus.** Le plan d'un lieu est un dossier de fichiers de données, modifié par l'Atelier; les scripts ne font plus que contrôler, calculer et dessiner. La règle du client reste: le plan vu du dessus d'abord, la 3D en découle.
3. **Un pilote pour les membres.** Les membres sont des agents sans souris: l'Atelier se pilote en ligne de commande. Une commande, une image et un diagnostic en retour en une ou deux secondes. C'est leur « temps réel ».
4. **Ce qui est incohérent se détecte.** Chaque meuble déclare comment il se pose (dos au mur, dégagement devant, sur une surface, regarde vers); chaque pièce déclare ce qu'elle doit contenir. Un contrôle le vérifie, l'éditeur aimante.
5. **Jouer pour de vrai, tôt.** Un robot joue l'histoire par de vrais gestes; n'importe quel moment de la partie se rouvre en une commande.

## Les outils (état au fil de la journée dans la section « Avancement »)

| # | Outil | À quoi il sert | Commande visée |
|---|---|---|---|
| A1 | **La vue**: page de l'Atelier, vrai rendu, tout lieu ou intérieur, à n'importe quel acte, jour, heure, saison, météo; caméras du jeu, libre, du dessus, à hauteur d'œil; calques (grille, emprises, collisions, cases où l'on marche, portes et dégagements, assises, portées d'action, zones, chemins, repères de quêtes, habitants à l'heure choisie) | regarder | `pnpm atelier` (navigateur) |
| A2 | **Le pilote**: session persistante (Vite et Chromium sans écran) commandée en ligne; chaque commande renvoie une image et un diagnostic | regarder et agir sans souris | `pnpm atelier voir`, `planche`, `etat` |
| A3 | **L'édition**: poser, déplacer, tourner, retirer, dupliquer, avec aimantation à la grille, aux murs et aux surfaces, annulation, « pourquoi » demandé à chaque pose, enregistrement dans la source | construire au visuel | `pnpm atelier poser`, `deplacer`, `tourner`, `retirer`, `enregistrer` |
| B1 | **Le plan en données**: le plan du lieu devient la source (dossier de fichiers), `construire_plan.py` ne compose plus; la chaîne plan vers lieu se relance en une commande et à chaque enregistrement | arrêter de calculer des coordonnées | `pnpm lieu aubrune` |
| C1 | **Règles de pose et ensembles**: chaque fiche de meuble dit comment elle se pose; des ensembles réutilisables (table et chaises, coin cuisine, lit et chevet); un contrôle de cohérence par pièce | des intérieurs meublés avec sens | `pnpm atelier controler <intérieur>` |
| C2 | **Le catalogue**: tous les meubles et modèles à la même échelle avec une silhouette humaine, leur emprise et leurs ancres, en planches et en index cherchable | choisir à l'œil | `pnpm atelier catalogue` |
| D1 | **Le robot de l'histoire**: joue Aubrune par de vrais gestes depuis le jour 1; à chaque blocage il consigne pourquoi et comment corriger, se donne l'objet, continue | trouver les blocages avant le client | `pnpm test:longues` |
| D2 | **Instantanés**: sauvegardes nommées à chaque moment clé (début de chaque acte, fête, veillée), produites par le robot | rouvrir la partie n'importe où | `pnpm atelier jouer --depuis acte-2` |
| D3 | **Jouer piloté**: le vrai jeu, hôte et invité, commandé en ligne (touches, aller à, agir, capture, état) | essayer une nouveauté en vrai | `pnpm atelier jouer` |
| E1 | **Analyses statiques**: tout objet demandé par une quête s'obtient au moment où on le demande (saison, commerce, heure); toute cible s'atteint; tout don a une place | attraper « les ronces » sans jouer | `pnpm analyser quetes` |
| E2 | **Vues du monde**: journée des habitants en accéléré (qui est où à quelle heure), graphe des quêtes, courbes d'argent et de besoins du robot | maîtriser le monde | `pnpm atelier journee`, `graphe` |

## Règle d'usage (à inscrire dans les fiches des membres quand A2 est livré)

Aucune pose ni réglage visuel n'est rendu sans: la planche de l'endroit (dessus, quatre angles, caméra du jeu), le contrôle de cohérence vert, et le « pourquoi » de chaque élément.

## Avancement

- 2026-12-04, 08 h 18: vision écrite. Premiers chantiers lancés: A1 et A2 (la vue et le pilote), B1 (le plan en données), D1 et D2 (le robot de l'histoire et les instantanés).
- 2026-12-04, 09 h 12: **B1 livré** (ADR 0024). La source du plan d'Aubrune est `games/la-petite-ligne-2/donnees-src/lieux/aubrune/plan/` (un fichier par intérieur, un élément par ligne, « pourquoi » obligatoire). `pnpm lieu aubrune` refabrique le lieu en une seconde (`--verifier`, `--dessins`, `--creer`); opérations `poser`, `deplacer`, `tourner`, `retirer` et `enregistrer()` dans `outils/lieu/`. Le script de composition est retiré; Python ne garde que les dessins et les contrôles. Lancé ensuite: C1 (règles de pose, contrôle de cohérence, ensembles).
- 2026-12-04, 09 h 23: **A1 et A2 livrés**. Page `games/la-petite-ligne-2/atelier.html` sur le vrai moteur encré (hors fabrication et hors paquet): quatre caméras (jeu, dessus à l'échelle, libre, élévation à hauteur d'œil), dix-huit calques, témoins debout, assis et couché. Pilote `pnpm atelier voir|planche|objets|fiche|appliquer|operations|temoin|etat|arreter|aide` (mode d'emploi: `games/la-petite-ligne-2/outils/atelier/README.md`): une image et un diagnostic en 0,5 s pour un intérieur, 1 s pour le bourg, 1,3 s pour une planche d'intérieur, 3,9 s pour une planche du dehors (cible: moins de 2 s). Premiers défauts vus à l'œil, notés pour la revue: baquet rendu comme une grande baignoire au pied du lit, rails qui se chevauchent à gauche du quai, table à manger avec une assise à la hauteur du plateau, trois objets posés sur des cases pleines. Lancé ensuite: A3 (l'édition au visuel, jonction avec `enregistrer` du plan).
- 2026-12-04, 10 h 02: **C1 livré**. Chaque fiche de meuble (146 sur 146) porte sa règle de pose (`placement`: une famille parmi 24 et ses exceptions); les 34 pièces des 20 intérieurs d'Aubrune déclarent leur fonction. `pnpm coherence <lieu> [intérieur] [--json] [--releve] [--strict]` applique 26 règles réglables (`donnees-src/pose/regles.json`) en moins d'une demi-seconde, accepte des exceptions écrites et propose la pose correcte la plus proche. Huit ensembles (`donnees-src/ensembles/`) et l'opération `poser-ensemble`. Relevé d'Aubrune: 16 erreurs et 28 alertes (`docs/jeux/jeu-1/refonte/coherence-aubrune.md`), rien n'est corrigé avant la revue. Limite: la règle des fenêtres ne connaît en ligne de commande que les fenêtres déclarées au plan; la page de l'Atelier doit lui passer celles que le rendu déduit des façades. Lancé ensuite: E1 (analyses statiques des quêtes).
- 2026-12-04, 10 h 16: **A3 livré, et branché sur C1**. Édition au visuel: `pnpm atelier poser|deplacer|tourner|retirer` avec des places dites en relations (`--contre-mur`, `--le-long`, `--a-cote-de`, `--face-a`, `--sur`, `--piece`, `--coin`, `--decaler`), `places` (où peut-on le mettre, classé par la règle de pose du jeu), `comparer` (avant et après côte à côte), `annuler`, `abandonner`, `enregistrer` (écrit dans la source du plan, refabrique, recharge). Le mobilier de départ d'un logement s'écrit dans son fichier. `comparer` et `enregistrer` lancent le contrôle de cohérence avant et après les opérations: une erreur nouvelle refuse l'enregistrement (sauf `--malgre "raison"`), une erreur déjà là s'affiche sans bloquer. Latences: poser et voir 1,4 s, comparer 2,3 s, enregistrer 5 s. Non essayé: le glisser à la souris dans la page. Reste de la limite des fenêtres (voir C1).
