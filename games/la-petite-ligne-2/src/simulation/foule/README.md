# Foule d'ambiance (ADR 0026)

Les passants d'une ville: une fonction pure de l'heure, de la graine de la partie et du fichier `donnees/lieux/<lieu>/foule.json`. Rien n'est sauvegardé ni transmis; l'hôte et l'invité calculent les mêmes passants. La simulation ne les lit pas: ils ne bloquent personne.

- `crowdAt(plan, day, minutes, rect, out)`: les passants présents dans `rect`, dans un tableau réutilisé. `prepareCrowd` prépare le lieu une fois par graine.
- `crowdDensity(crowd, zone, minutes)`: la densité d'une zone, la même pour les passants et pour la rumeur sonore.
- Rendu: `src/rendu/foule/` (une seule `InstancedMesh`, pas de côté devant les personnages). Page d'essai: `src/rendu/demo-foule/index.html` (rue de 14 m, 40 passants, `?foule=0` pour comparer).

## Ajouter une foule à un lieu (aucun code)

1. Lieu fabriqué depuis un plan: copier `donnees/_gabarits/foule.jsonc` en `donnees-src/lieux/<lieu>/foule.json` (sans les commentaires). Autre lieu: `pnpm nouveau foule foule <lieu>` écrit `donnees/lieux/<lieu>/foule.json`.
2. Une zone de densité par quartier: repères `{ minute, density }` (pointes, midi, soirée, nuit), en boucle sur minuit.
3. Un couloir par flux: des nœuds du graphe du plan (`graph` de `carte.json`), une largeur, des passants par sens, la raison de chaque bout (porte, arrêt, quai, bord), un `pourquoi`.
4. Le long d'une rue: `roadway` (chaussée, par tronçon si besoin), `sidewalk` si un arbre prend le trottoir, `sides` si un seul trottoir est libre.
5. Facultatif: `kinds` (types et allures), `windows` (vitrines), `stops` (arrêt de tram ou quai à un bout).
6. `pnpm lieu <lieu>`: le contrôle nomme un nœud absent, un type inconnu, une vitrine hors du couloir, un trottoir dans un mur ou sur une voie.
7. Regarder: `pnpm atelier voir <lieu> --vue libre --cible x,y --largeur 28 --heure 08:00`.
8. Tests: `pnpm exec vitest run tests/foule.test.ts tests/foule-ville.test.ts`.

Couloirs à trottoirs: `trottoirs.ts` (chaque passant suit sa file, tourne aux coins sur elle, change de file en biais, sort d'une porte par son seuil). Plafond: le rendu cherche jusqu'à `gatherLimit` passants dans la vue et dessine les `cap` plus proches du milieu.
