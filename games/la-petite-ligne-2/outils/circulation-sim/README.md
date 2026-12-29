# Simulateur de circulation (ADR 0026, amendement proposé)

Les voitures d'Hautefonte et la vraie foule du jeu, sans rendu, sans réseau. **Aucun code du jeu ne s'en sert**: il dit, avant qu'on l'écrive, si les règles tiennent.

```text
pnpm circulation                       une journée: 8 h, 12 h, 18 h, 23 h (30 s)
pnpm circulation --jours 5             cinq journées
pnpm circulation --joueurs plantes     deux joueurs qui se plantent sur les files, 1 à 2 min à la fois
pnpm circulation --joueurs occupes     les mêmes en dialogue: on ne les écarte pas
```

- `tours.json`: les tours, fabriqués par `docs/jeux/jeu-1/refonte/hautefonte/plan/dessiner_circulation.py`. Ne pas y toucher à la main.
- `plan.ts`: la file à pas constant, et les blocs (zones et passages qu'une voiture réserve d'un coup).
- `voitures.ts`: ce que l'hôte ferait. Il ne lit aucun passant.
- `passants.ts`: ce que l'écran montrerait, les passants retenus au bord puis rattrapant leur heure.
- `gabarit.ts`: ce que le lieu pose à moins de 0,3 m du flanc d'une voiture, le long de chaque file. L'essai le refuse; les véhicules immobiles que le plan lèvera (`aLever`) ne comptent pas.
- `reglages.ts`: toutes les valeurs de l'amendement.
- `simuler.ts`: la journée et le relevé. Les passages se trouvent seuls: là où la foule coupe une file.

## Ce qu'il ne dit pas

- Les millisecondes sont celles de la machine où il tourne, compilation et ramasse-miettes compris.
- Le tram et ses passagers suivent l'horaire de repli de `foule.json`, pas les vraies rames.
- Les habitants de l'histoire n'y sont pas, ni la collision du joueur, ni l'invité.
- La place prise au bord se déduit du nombre (0,4 m² par personne, 3 m de bordure par coin).
