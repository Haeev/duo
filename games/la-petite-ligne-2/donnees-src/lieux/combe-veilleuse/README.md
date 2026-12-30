# Combe-Veilleuse: remplir le lieu

La source est dans `plan/`; elle se modifie par l'Atelier, jamais à la main. Le lieu est fermé: `pnpm lieu combe-veilleuse`, puis copier `lieu-du-jeu.json` en `donnees/lieux/combe-veilleuse/lieu.json` pour le regarder, et retirer ce dossier avant de committer.

## Règles propres à Combe

- **La nuit, Combe est noire** (décision du 2026-12-30). Au jour 1 n'éclairent que les lanternes du quai et `brasero-bas`; tout feu allumé a sa raison écrite. Les douze veilleuses et les deux autres braseros s'allument d'un geste, jusqu'à l'aube: un objet éteint (`veilleuse-2`) et sa flamme (`veilleuse-2-feu`) à la même place, chacun avec sa condition dans `conditions.json` (`tests/combe-flammes.test.ts`). L'activité des veilleuses n'aura que ces conditions à changer.
- **Provisoire: la veilleuse éteinte est un poteau nu** (modèle `lampion-pole`), qui change de forme en s'allumant. Quand le modèle attendu, `street-lantern-dead`, sera livré, il suffit de le nommer dans le champ `model` de `donnees/commun/meubles/combe-veilleuse-eteinte.json`: aucune pose ni condition à toucher.
- **Trouvailles de nuit: à moins de 5 m d'une flamme allumée** (brasero, lanterne, veilleuse), sinon on ne les voit pas. Branches, cailloux et autres ramassages restent des trouvailles de jour: aucun objectif de nuit ne s'appuie dessus.
- **Rien devant une porte, une vitrine, une enseigne, ni dans l'axe d'un passage.** `pnpm coherence combe-veilleuse` doit donner « portes et abords: 0 alerte », et `python3 -I dessiner_plan.py` (documentation du plan) aucune erreur.
- **Sur le talus, rien de large à plat**: un rocher ou une caisse montre son dessous du côté aval. Seul ce qui tient sur un pied (arbre, buisson, ronces) s'y pose.
- **Un objet à fouiller une fois** se pose en double, comme les flammes: le plein (`esca-malle`, ressource `after: gone`, `respawnDays: null`) et le vide (`esca-malle-vide`), chacun avec sa condition. `after: bare` demanderait un modèle vide que la malle et le poulailler n'ont pas.
- **Pas de meuble d'un autre lot.** Les étals, chariots et charrettes appartiennent à Hautefonte: le jeu ne les chargerait pas ici.
- **Chaque texte à lire** est écrit dans `textes-a-lire.md`, puis recopié au caractère près dans sa fiche `donnees/commun/meubles/combe-*.json`; `tests/combe-textes.test.ts` le vérifie.

## Les lampes de porte

Éteintes dans tout le lieu (`lampes_de_porte` de `plan/lieu.json`): personne n'y habite. Pour rallumer une maison: `lampe_de_porte` dans `plan/dehors/batiments.json` (recette: `donnees-src/README.md`).
