# Sauvegarde de la version 0.24.0

`beche-et-ombre.json`: état du monde (`DATA_SCHEMA` 2) écrit par le code de la 0.24.0 (commit `a8a240a`), à partir de `../sauvegardes-0.22.0/milieu.json` rechargé: Aubrune, jour 6, une case du potager commencée d'un vrai coup de bêche (`field.work`, une seule avance par potager à cette version) et une ombre du ponton partie sous son ancien nom sans coin (`fishing.taken`). Rien de personnel: deux joueurs fictifs. Lu par `tests/potager-a-deux.test.ts` et `tests/peche-coins.test.ts`.

Ne pas la régénérer avec le code actuel: elle doit rester celle de la 0.24.0.

Six états pris en pleine histoire, écrits par le même code (`a8a240a`), histoire écartée sauf l'étape citée, deux joueurs fictifs. Lus par `tests/sauvegarde-0-24-scenes.test.ts`.

- `draisine-en-attente`: jour 3, 4 h 50, étape `veillee` ouverte; « La draisine » attend au temps 0 et tient l'unique place des scènes.
- `autorail-attente`, `autorail-controleur`: « L'autorail crème » aux temps 2 (les deux postes) et 9 (le Contrôleur parle).
- `concert-geste`: « Le concert du quai » au temps 7 (triangle et cymbales), `aubrune.train.en-gare` vrai.
- `rosalie-a-quai`: après « La pendule repart », étape `rosalie` ouverte, `aubrune.train.en-gare` vrai, sans rame.
- `leviers-nid`: « Les leviers » au temps 7 (le nid).
