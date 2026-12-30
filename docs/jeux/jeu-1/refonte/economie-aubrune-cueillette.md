# Économie d'Aubrune: ce que rapporte la cueillette

Étude du 2026-12-29. L'étude ne change rien au jeu. **Suite**: le 29 décembre 2026, le client a tranché (question 71 du suivi): « Le cahier suit le jeu (19 et 32) »; le cahier (4.6) retient ces jours. **Correction du 30 décembre** (question 78): le script ne compte plus une chose qu'à partir de l'acte où l'on peut l'atteindre, et la troisième pièce passe au jour 20 (tranquille 25, appliqué 19), l'étage reste au jour 32; les chiffres ci-dessous sont ceux d'avant cette correction. Chiffres: `python3 -I docs/jeux/jeu-1/simulations/economie_aubrune.py --avec-cueillette` (`--help` pour les réglages d'essai, `--jeu <dossier>` pour une autre version de la carte). Sans l'option, la sortie du script ne change pas.

**Réponse courte.** Avec la cueillette, le duo médian paie sa troisième pièce au jour **19** (cahier d'alors: 21) et son étage au jour **32** (cahier d'alors: 34). La friche neuve n'y change rien: 19 et 32 avec ou sans elle.

## 1. Ce que le script oubliait

Points comptés dans la carte, en euros par jour, duo médian, acte 3. « Au mieux »: tout ramassé et vendu au meilleur prix. « Réel »: gain de la ressource ajoutée seule, une fois comptés le temps et les plafonds des marchands. Les gains réels ne s'additionnent pas: elles se partagent les mêmes plafonds.

| Ressource | Points (0.24.0, puis avec la friche) | Repousse | Meilleur rachat | Au mieux | Réel |
|---|---|---|---|---|---|
| Coquilles de la grève | 3 | 1 jour | 1,20 (Solange) | 4,43 à 5,53 | 4,00 |
| Ronces à mûres (été, automne) | 3, puis 7 | 1 jour | 0,50 (Achille) | 3,75, puis 8,75 | 3,75, puis 5,40 |
| Coquelicots (printemps, été) | 2, puis 5 | 1 jour | 0,60 (Solange) | 1,80, puis 4,50 | 1,80, puis 3,97 |
| Laisse de crue (bois flotté) | 3 | 1 jour | 0,70 (Solange) | 2,58 à 3,23 | 2,58 à 3,23 |
| Plumes (6 h à 9 h) | 3 | 1 jour | 0,80, rare 2,40 (Solange) | 2,91 | 2,91 |
| Branches mortes | 2 | 1 jour | bûche 1,40 (Basile) | 2,80 | 2,80 |
| Gros chênes (hache forgée) | 2 | 7 jours | bûche 1,40 (Basile) | 2,72 | 2,72 |
| Pommiers (automne) | 1, puis 2 | 1 jour | 0,70 (Achille) | 2,10, puis 4,20 | 2,10, puis 4,20 |
| Mulettes de l'anse | 2 | 2 jours | 1,20, perle rare 6,00 (Solange) | 2,00 | 2,00 |
| Bouleau de la friche | 0, puis 1 | 3 jours | bûche 1,40 (Basile) | 1,63 | 1,63 |
| Escargots d'eau (sauf hiver) | 2 | 1 jour | 0,40 (Solange) | 1,43 à 1,49 | 1,43 à 1,49 |
| Galets veinés | 2 | 2 jours | 0,90 (Solange) | 0,90 | 0,90 |
| Girolles (été, automne, 6 h à 12 h) | 2 | 2 jours | 1,60 (Colette) | 2,87 à 2,97 | 0 à 1,79 |
| Tessons du lavoir | 2 | 2 jours | 1,00 (Colette) | 1,00 | 0 (plafond du café déjà atteint) |
| Planche du cantonnier | 0, puis 1 | 3 jours | poireau 1,20 (hiver); violette et capucine invendables | 0,40 | 0,30 |

**Tout ensemble, avec la friche**: +10,18 € (hiver) à +12,90 € (automne) par jour pour le duo médian, soit 8 à 10 % de 124,37 €; environ +2 € pour le duo tranquille, qui manque de temps; +10,59 à +24,58 € pour le duo appliqué. Mûres, bois mort et coquelicots seuls donnent la troisième pièce au jour 20: les trouvailles de berge comptent autant qu'eux. Le frein principal est le plafond: Solange a 10 € par jour, dont 6 € partent déjà en vieilles pièces.

## 2. Les jours des cinq pièces (ordre conseillé, carte avec la friche)

| Pièce | Tranquille: cahier, avec cueillette | Médian: cahier, avec cueillette | Appliqué: cahier, avec cueillette |
|---|---|---|---|
| Cuisine | 6, 6 | 6, **5** | 6, 5 |
| Salle d'eau | 9, 8 | 8, **7** | 8, 7 |
| Chambre | 15, 15 | 13, **12** | 13, 12 |
| Troisième pièce | 25, 24 | 21, **19** | 21, 19 |
| Étage | 42, 41 | 34, **32** | 34, 30 |

**Hypothèses.** 30 s de marche par point (la tournée des 39 points mesurée sur les chemins de la carte donne 17 s en courant sans s'arrêter), tous les points visités chaque jour, trouvailles rares comprises, points fermés tant que leur verrou l'est, hache forgée à l'acte 3. **Sensibilité** (duo médian, troisième pièce et étage): 19 et 31 à 20 s, 20 et 32 à 45 s, 20 et 32 si le duo ne visite qu'un point sur deux.

**Limite du modèle de base.** Il vend d'abord ce qui rapporte le plus à la seconde et remplit ainsi le plafond du café. Un duo médian qui répartirait ses ventes au mieux (calcul d'optimisation à part, non versionné) aurait déjà sa troisième pièce au jour 19 sans rien cueillir, et au jour 19 aussi en cueillant (étage: 31, puis 30). Le « 21 » du cahier est donc prudent, même sans la cueillette.

## 3. Propositions

| Proposition | Réglage | Médian (cinq pièces) | Tranquille (cinq pièces) | Ce que ça coûte |
|---|---|---|---|---|
| A. Deux plafonds | Basile 35 à 30 €, café 85 à 75 € par jour | **6, 8, 13, 21, 34** (cahier exact) | 6, 8, 15, 25, 42 | Un duo médian qui ne cueille pas ralentit: 22 et 37. Environ deux poissons de moins vendus par jour. Aucun prix ni aucune trouvaille ne baisse |
| B. Prix des pièces | cuisine 160, salle d'eau 140, chambre 330, troisième 490, étage 870 € | **6, 8, 13, 21, 34** (cahier exact) | 6, 9, 16, 26, 44 | Punit le duo tranquille, qui cueille peu; contredit la décision de ne pas toucher à ces prix |
| C. Le cahier suit le jeu | aucun; CA-13 compare la sortie avec cueillette | 5, 7, 12, 19, 32 | 6, 8, 15, 24, 41 | Cahier et essai à mettre à jour; la maison va un à deux jours plus vite |

**Écartés, car sans effet suffisant** (duo médian, troisième pièce et étage): baisser d'un tiers à la moitié le rachat des mûres, pommes, coquelicots et girolles (19 et 32); repousses doublées ou triplées (20 et 32), qui videraient en plus la carte; la moitié des trouvailles gardée pour la cuisine et les cadeaux (20 et 32). Ce dernier point reste bon pour le plaisir: la violette et la capucine n'ont encore aucun usage.

**Recommandation: C.** L'écart est d'un à deux jours, le client avait trouvé « la maison trop lente » et a déjà tranché un cas semblable (Q55: on garde le jeu, le cahier suit). **Si les jours du cahier doivent être tenus, prendre A**: deux nombres à changer et toutes les trouvailles gardent leur valeur. Avec A, l'essai CA-13 devrait aussi lire la sortie avec cueillette, car la sortie par défaut passerait à 22 et 37.
