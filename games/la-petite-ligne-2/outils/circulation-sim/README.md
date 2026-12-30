# Simulateur de circulation (ADR 0026, amendement proposé)

Les voitures d'Hautefonte et la vraie foule du jeu, sans rendu, sans réseau. **Aucun code du jeu ne s'en sert**: il dit, avant qu'on l'écrive, si les règles tiennent.

**Dette (2026-12-30): la cible du boulevard n'a pas encore son essai.** Un véhicule doit rouler dans le cadre deux tiers du temps à 8 h; on en est à 43 % (67 voulus), trams compris. L'essai viendra avec le boulevard à deux sens. L'autre moitié de la cible tient déjà: jamais plus de 30 s de vide (17 s au pire de jour).

```text
pnpm circulation                                 une journée de 24 h, sans joueur
pnpm circulation --jours 2 --graines 7,11,23     deux journées enchaînées, nuit comprise, trois foules
pnpm circulation --joueurs plantes               aucun, plantes, relais, marchent, parlent, occupes, dedans (`joueurs.ts`)
pnpm circulation --cas fige                      normal, fige (une scène à 18 h), file (l'heure douze fois plus vite)
pnpm circulation --de 8 --duree 60               une heure de jeu, comme après un chargement à 8 h
pnpm circulation --delais                        refait `delais.json`, si la foule ou un tour change
```

- `tours.json`: les tours, fabriqués par `docs/jeux/jeu-1/refonte/hautefonte/plan/dessiner_circulation.py`. Ne pas y toucher à la main.
- `plan.ts`: la file à pas constant, et les blocs (zones et passages qu'une voiture réserve d'un coup).
- `voitures.ts`: ce que l'hôte ferait. Il ne lit aucun passant.
- `passants.ts`: ce que l'écran montrerait, les passants retenus au bord puis rattrapant leur heure.
- `delais.json`: combien de temps avant une voiture la foule est prévenue, par passage. Fabriqué, sur trois foules.
- `joueurs.ts`: deux personnes qui gênent, de cinq façons; et `dedans`, posées de force dans une voiture, pour prouver que le relevé voit un contact.
- `cadres.ts`: ce qui roule dans l'image, à la caméra du jeu, vraies rames du tram comprises.
- `gabarit.ts`: ce que le lieu pose à moins de 0,3 m du flanc d'une voiture, le long de chaque file. L'essai le refuse; les véhicules immobiles que le plan lèvera (`aLever`) ne comptent pas.
- `reglages.ts`: toutes les valeurs de l'amendement.
- `simuler.ts`: la journée et le relevé. Les passages se trouvent seuls: là où la foule coupe une file.

## Les attentes

- `attentes`: plus de 45 s immobile, sans compter les arrêts, le repos, la scène qui fige l'heure et les secondes dues à un joueur occupé. Ces secondes seules sortent du compte: une fois le joueur parti, l'attente reprend.
- `occupeePire`: les secondes dues à un joueur occupé, au pire. L'essai les borne à 2 min, le temps qu'il reste au même endroit.
- Une voiture que l'arrêt retient au-delà de son temps, parce que celle de devant est arrêtée par un joueur occupé, transmet elle aussi ce temps dû.
- **Pas encore tenu (2026-12-30)**: deux jours, foules 7, 101 et 202, dix cas sur douze tiennent (aucune attente de plus de 45 s, route libre en moins de 60 s). Restent, foule 202: un joueur qui marche (une attente de 47 s; route libre en 84 s, derrière un joueur qui longe la file à pied: la voiture roule au pas, elle n'est pas bloquée) et deux joueurs occupés (deux attentes, 51 s au pire). `tests/longues/` les marque `it.fails`: ils rougiront le jour où ils tiendront.
- **Trois foules ne suffisent pas**: en jouer huit de plus a montré une attente de 122 s qu'aucune des trois ne voyait. Après un changement de règle, en essayer d'autres.

## Ce qui a changé le 30 décembre 2026 (à porter dans l'ADR 0026)

- **Le carrefour**: les tours A et B ne s'y croisent pas, ils s'y rejoignent. La zone réservée s'arrête où ils sont sur la même file, et une voiture qui roule devant ne bouche plus la sortie. Trois voitures au plus sur le tour B (quatre avant, aux pointes); une voiture reste à son arrêt quand deux attendent déjà au carrefour et que personne ne la suit.
- **La rue se souvient**: qui vient d'être poussé est prévenu; la voiture suivante lui laisse 2 s, pas dix.
- **Un joueur coincé** entre un meuble et la caisse sort vers la place libre la plus proche, jamais vers l'avant. Tant qu'il n'est pas sorti, elle freine.
- **Derrière un joueur qui marche**, la patience court comme à l'arrêt. Quand elle a roulé 10 m à son pas sans s'arrêter, le compte s'efface: `depasse` mesure donc jusqu'à la route libre **ou** jusqu'à ce pas-là, plus jusqu'au bout de sa promenade.
- **Aux passages**, une voiture arrêtée depuis plus de 20 s suit dans la même fermeture jusqu'à 20 s, au lieu de 10, et n'attend plus les 5 s laissées aux piétons.

## Ce qu'il ne dit pas

- Les millisecondes sont celles de la machine où il tourne, après une minute de chauffe. Rien n'est mesuré sur le PC.
- Les habitants de l'histoire n'y sont pas, ni l'invité.
- Les passants au bord se comptent; leur place les uns à côté des autres est simplifiée.
- L'hôte ne lit aucun passant: sans joueur, les voitures font exactement la même chose avec les trois foules. Seuls les passants changent.
