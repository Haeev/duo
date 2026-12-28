# Tests longs

Fichiers `*.longue.ts`, hors de `pnpm test`: parties de plus d'une journée de jeu, bancs de mesure. À lancer à la demande: `pnpm test:longues`.

`commande-radis.longue.ts`: actes 1 et 2 par de vrais gestes, potager arrosé ou non. Côte à côte: `RADIS_ARROSE=0` et `RADIS_ARROSE=1`; `RADIS_ACTE_1=1` pour les premiers jours seulement. Échoue si les temps morts des jours 2 et 3 (rien au carnet avant 15 h) atteignent 10 minutes réelles. Journaux: `.atelier/robot/radis-*.txt`.
