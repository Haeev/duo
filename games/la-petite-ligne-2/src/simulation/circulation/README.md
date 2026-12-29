# Circulation (ADR 0026, amendement du 2026-12-29)

Des véhicules qui font des tours fermés selon l'heure, et qui cèdent. Rien n'est sauvegardé ni transmis. **Pas encore branché sur un lieu**: ni le chargement, ni `pnpm lieu`, ni le rendu ne l'appellent.

- `trace.ts`: le tour en ligne fermée (coins arrondis, demi-tours), un point et un sens à `s` mètres.
- `horaire.ts`: où serait chaque véhicule si rien ne le gênait, fonction pure du temps; service, arrêts, places de repos.
- `file.ts`: `Traffic.step`, une décision tous les `TRAFFIC.everyTicks` pas. Chaque véhicule a son propre temps, en retard sur l'horloge tant que la voie est prise.
- `controles.ts`: `trafficProblems`, un cycle entier à chaque palier d'heures (véhicules trop près, roue hors de la chaussée, arrêt ou repos sur le chemin des passants).
- `reglages.ts`: distances, rattrapage, cadence.

Règles tenues par `tests/circulation.test.ts`: jamais un saut ni une naissance sur deux jours; un joueur planté 60 s arrête la file, sans contact, et le retard se résorbe; l'heure figée ne laisse personne en pleine rue; deux machines aux mêmes entrées donnent les mêmes images.

Pièges: un véhicule n'en dépasse jamais un autre de son tour (l'ordre changé, l'un des deux ne retrouverait jamais son heure); engagé sur un passage, il ne s'arrête que pour qui est devant lui.
