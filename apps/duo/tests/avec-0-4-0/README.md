# Essais avec le vrai Duo 0.4.0

Le code de la 0.4.0 est tiré de l'étiquette git `v0.4.0` dans un dossier temporaire, puis chargé à côté de celui d'aujourd'hui. Ces essais ne font pas partie de `pnpm test`: ils demandent l'historique du dépôt.

Depuis `apps/duo`:

- `node scripts/essais-0-4-0.mjs`: un seul ordinateur mis à jour, une soirée entière avec un 0.4.0 en face, puis la mise à jour du second. Dans les deux sens de mise à jour, c'est Camille, qui a la partie, qui héberge.
- `node scripts/essais-0-4-0.mjs fabriquer-dossiers`: refait les dossiers de `tests/unit/donnees/dossiers-0-4-0.json` et compare leur forme à ceux qui sont figés. Pour les garder: `DUO_DOSSIERS=<fichier>` devant la commande.

Durée relevée dans l'environnement cloud: 6 s pour la première commande (trois essais), 3 s pour la seconde (un essai).

Ce qu'ils ne jouent pas:

- Sacha hôte, donc une partie commencée chez celui qui n'a aucune sauvegarde;
- une soirée à deux après un retour à la 0.4.0 (l'essai du retour ne porte que sur les sauvegardes);
- un vrai réseau, une coupure pendant la soirée, les fenêtres d'Electron, Windows et macOS.

Étiquette absente: `git fetch origin tag v0.4.0`. À relancer avant de publier un Duo qui change la liaison, le salon ou les sauvegardes. Un vrai 0.4.0 installé en face reste à essayer chez le client.
