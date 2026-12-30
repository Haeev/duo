# Sauvegardes de la version 0.24.0

## Le robot de l'histoire

États du monde (`WorldState`) écrits par le commit `a8a240a`; il porte le numéro 0.24.0 mais suit de quelques semaines le passage en 0.24.0 (`523a3587`); `DATA_SCHEMA` 2 des deux côtés, et les champs ajoutés entre les deux sont facultatifs. Relus par `tests/commande-de-radis-aubrune.test.ts` et `tests/potager-sans-impasse.test.ts`. Joueurs fictifs (Ada, Bob). Fabriqués par le robot de l'histoire (`tests/longues/partie.ts`, `saveOf` à chaque étape franchie) dans un arbre de travail de cette version: ne pas les régénérer avec le code actuel.

| Fichier | Où en est le duo |
|---|---|
| `jour-1-nuit-pension.json` | Jour 2, souper pris, « Dors à la pension »: les outils ne sont pas encore ouverts |
| `souper-ouvert.json` | Jour 2, toilette faite, « Va souper chez Odette » |
| `acte-1-graines-recues.json` | Jour 3, six graines de radis en poche, potager vide |
| `poules-ouvert.json` | Jour 3, potager semé, « Odette a deux poules de trop » |
| `nuit-du-train.json` | Acte 3, « Le train des cinq est annoncé pour demain: va dormir » |
| `acte-1-ventes.json` | Jour 3, potager semé, poules reçues, œufs vendus à Odette |
| `commande-avant.json` | Acte 2, cuisine refaite: la commande n'est pas ouverte |
| `commande-pendant.json` | Jour 5, commande ouverte, aucun radis en poche |
| `commande-apres.json` | Jour 7, six radis et quatre œufs livrés |

## Potager commencé et ombre pêchée

`beche-et-ombre.json`: état du monde (`DATA_SCHEMA` 2) écrit par le commit `a8a240a`, qui porte le numéro 0.24.0 mais suit de quelques semaines le passage en version (`523a3587`), à partir de `../sauvegardes-0.22.0/milieu.json` rechargé: Aubrune, jour 6, une case du potager commencée d'un vrai coup de bêche (`field.work`, une seule avance par potager à cette version) et une ombre du ponton partie sous son ancien nom sans coin (`fishing.taken`). Rien de personnel: deux joueurs fictifs. Lu par `tests/potager-a-deux.test.ts` et `tests/peche-coins.test.ts`.

Ne pas la régénérer avec le code actuel: elle doit rester celle de la 0.24.0.

Six états pris en pleine histoire, écrits par le même code (`a8a240a`), histoire écartée sauf l'étape citée, deux joueurs fictifs. Lus par `tests/sauvegarde-0-24-scenes.test.ts`.

- `draisine-en-attente`: jour 3, 4 h 50, étape `veillee` ouverte; « La draisine » attend au temps 0 et tient l'unique place des scènes.
- `autorail-attente`, `autorail-controleur`: « L'autorail crème » aux temps 2 (les deux postes) et 9 (le Contrôleur parle).
- `concert-geste`: « Le concert du quai » au temps 7 (triangle et cymbales), `aubrune.train.en-gare` vrai.
- `rosalie-a-quai`: après « La pendule repart », étape `rosalie` ouverte, `aubrune.train.en-gare` vrai, sans rame.
- `leviers-nid`: « Les leviers » au temps 7 (le nid).

## Scènes interrompues, un temps après l'autre

`scenes/<scène>.json`: les treize scènes d'Aubrune dont les temps ont changé de numéro après la 0.24.0. Écrites par le commit publié (`523a3587`, étiquette `jeu-la-petite-ligne-2-v0.24.0`), deux joueurs fictifs. `beats`: les temps de la scène dans cette version; `base`: l'état du monde au premier temps relevé; `stops`: pour chaque temps où une partie peut se fermer, ce qui change depuis `base` (`path`, `value`; sans `value`, le champ s'efface). Lues par `tests/scenes-interrompues-0-24.test.ts`.

- Fabriquées par le robot de l'histoire (`tests/longues/partie.ts`), l'état écrit après chaque pas qui ouvre un temps neuf; les suites secondaires, à partir de la fin de l'acte 3.
- « La pendule repart » 4 et « Les leviers » 7: le robot, déjà sur place, les passe sans s'y arrêter; relevés les deux joueurs restés loin.
- « L'appel du registre » (fête d'hiver): la partie de fin d'acte 3 avancée à ce jour. Ses temps 5 à 7 manquent: même écart que 2 à 4.
- Manquent aussi les temps instantanés (effets, caméra), où une partie ne se ferme pas.

Ne pas les régénérer avec le code actuel.
