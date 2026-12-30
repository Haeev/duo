# Combe-Veilleuse: maisons et objets de l'abandon (étude)

**Rien n'est livré.** Ces modèles se construisent à part, pour être regardés et pesés. Aucun GLB d'`assets/`, ni `decors.json`, ni fiche de `donnees/` n'est écrit. Note d'étude (raisons, poids, ce qui reste à brancher): `docs/jeux/jeu-1/refonte/combe-veilleuse/decors-abandon.md`. Planches: `docs/jeux/jeu-1/refonte/captures/2026-12-30-combe-abandon/`.

```text
duo-python assets-src/decors/combe-veilleuse/etude_maisons.py --sortie <dossier> [--seulement d1,g8b]   les 16 maisons (5 s)
duo-python assets-src/decors/combe-veilleuse/etude_objets.py --sortie <dossier> [--compact]             les 17 objets (8 s)
```

| Fichier | Rôle |
| --- | --- |
| `maisons/<id>.json` | une fiche de bâtiment par maison (format d'Aubrune), plus le champ `abandon` |
| `teintes-batiments.json` | le nuancier des maisons: ardoise et tuile éteintes, enduits gris |
| `abandon.py` | toit crevé, volets pendus, vitre en étoile, portes, gouttière; branché sur l'assembleur d'Aubrune sans le modifier |
| `combe.toml`, `combe.py` | les objets: teintes, budgets, raisons; une fonction par `sorte` |
| `teintes.py` | refuse une teinte au-dessus de L\* 66 ou de 25 % de saturation |
| `etude_maisons.py`, `etude_objets.py` | l'écriture à part et les contrôles |

Les deux scripts sortent en erreur sur un budget dépassé ou une teinte trop vive. Celui des maisons refuse aussi un trou qui sort du grenier; celui des objets, un trou dans le modèle, une pièce qui flotte ou en traverse une autre. Les seules couleurs franches sont dans `[teintes_franches]`, chacune avec sa raison.

## Le champ `abandon`

`trous`: `pan` (façade vers laquelle il descend), `u` (milieu, en mètres depuis le milieu de l'égout), `bas`, `large`, `haut` (mètres le long de la pente), `faite` (le faîtage part avec). `manque` et `glisse`: parts des tuiles tombées et glissées. `creux`: affaissement du faîtage au milieu, en mètres. `gouttiere`: la façade où elle pend. La caméra du jeu voit les façades sud et ouest: c'est là que les signes comptent.

## Recette d'ajout

1. Une maison: copier `maisons/g8b.json` (crevée) ou `maisons/g3.json` (fermée) sous l'identifiant du bâtiment dans la carte.
2. Changer `emprise` et `porte` (celles du plan), puis `detail`: ce qui la fait reconnaître, et pourquoi.
3. Baies: `fenetre-close` d'abord; une ou deux `fenetre-pendue`, `fenetre-guingois`, `fenetre-etoile` ou `fenetre-clouee`. Porte: `pleine`, `condamnee`, `beante`.
4. Régler `abandon`; côté vallée, garder le faîte sous 5,8 m au-dessus de la rue (plan, section 9).
5. Un objet: copier une entrée `[[modeles]]` de `combe.toml`, changer `id`, `graine`, `pourquoi`. Une enseigne de plus: seulement `lignes` (ce qu'on lit, ce qui est parti).
6. Une plaque revissée au tableau des habitants: une ligne de `plaques`. Une forme neuve: une fonction dans `combe.py`, son nom ajouté à `SORTES`.
7. Lancer le script: il doit finir par `0 erreur(s)`.
8. Regarder dans le rendu du jeu, sur une copie du dépôt: y copier les GLB et leurs entrées de manifeste, puis `pnpm atelier voir combe-veilleuse`.
9. Regarder de jour, à 20 h et à 23 h, à la caméra du jeu puis de près, avec un témoin à côté.

Pour les maisons, cette copie doit aussi monter les modèles à leur altitude: `src/rendu/lieu/grand-lieu.ts` les pose à 0 m, sous la rue. Les planches ont été prises avec ce contournement, sur la branche `claude/combe-relief-1` (57bb3b87f; d1ae3c02f pour le tableau et les enseignes, où le défaut est toujours là).
