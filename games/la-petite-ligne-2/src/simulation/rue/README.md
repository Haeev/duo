# Briques de la rue

Cahier de densité d'Hautefonte (`docs/jeux/jeu-1/refonte/hautefonte/12-densite.md`, section 2.1, CA-H20 à CA-H25) et de Combe-Veilleuse (`combe-veilleuse/13-densite.md`, « lire »). Cinq petites briques réutilisables partout, déclarées dans la fiche d'un meuble: aucun élément de ville n'est un cas particulier du moteur.

| Brique   | Ce qu'elle fait                                                                                                                 | État                                   | Événements                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------- |
| `read`   | carte de lecture; variante du jour tirée de la graine; fait au carnet à la 1re lecture                                          | aucun (fait `notebook` du duo)         | `read_opened`                 |
| `listen` | écouter une source à ses heures; l'air entre aux « airs entendus » de ce joueur                                                 | album des collections                  | `listened`                    |
| `feed`   | geste, un objet de `accepts` quitte le sac; une fois par jour et par joueur                                                     | `feed` (jours, pas), fait `rue.lien.*` | `fed` (`together`, `bond`)    |
| `wait`   | compte à rebours jusqu'au prochain passage; l'heure ne file que si les deux attendent                                           | `wait` (minute attendue par joueur)    | `wait_started`, `wait_ended`  |
| `browse` | vitrine du commerce: assortiment, besoin du jour, nouveauté de la semaine, envies; `held`: le commerçant derrière, on lui parle | faits `envies.<objet>.j<n>`            | `browse_opened`, `wish_noted` |

| Fichier                          | Rôle                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| `reglages.ts`                    | toutes les valeurs: plafond des gains de rue, rotation, « à deux », attente, envies        |
| `lecture.ts`                     | pur (hôte, invité, interface): variante du jour, passages, nouveauté de la semaine, envies |
| `briques.ts`                     | les cinq comportements, inscrits dans `briques/registre.ts`                                |
| `index.ts`                       | le système: fin des attentes, heure qui file à deux, intention `wish_note`                 |
| `gains.ts`                       | règle commune des petits gains de rue: `streetEarn`, 10 € par jour pour le duo au plus     |
| `densite.ts`                     | ce qu'un meuble compte dans la mesure de densité d'un cadre (VOIR, FAIRE, INTERAGIR)       |
| `valider.ts`                     | contrôles croisés (air du carnet, objets, horaire, commerce du lieu)                       |
| `evenements.ts`, `intentions.ts` | messages de ces briques                                                                    |

Schémas: `src/donnees/schemas/rue-briques.ts`. Écrans: `src/interface/rue/` (carte de lecture, vitrine, compte à rebours; modèle pur `modele.ts`). Sons: `src/audio/donnees/evenements.json` (page, clochette, choix). Gabarit: `donnees/_gabarits/meuble.jsonc`; recette: `donnees/commun/meubles/README.md`, « Un élément de rue ». Test: `tests/briques-rue.test.ts`.

## Règles

- **Mêmes textes pour les deux**: la variante d'un `read` dépend de la graine de la partie, de l'instance du meuble et de la période (jour, semaine, saison); elle avance d'un cran par période, donc jamais deux périodes de suite le même texte.
- **Attendre à deux**: l'heure file `STREET.wait.together` fois plus vite seulement quand les deux joueurs attendent le même passage (même minute, même `what`), jamais au-delà du passage. Seul, on attend en temps réel: l'autre ne voit aucun saut d'heure. Marcher ou s'éloigner de `leaveDistance` met fin à l'attente.
- **Nourrir à deux**: si l'autre a nourri le même groupe moins de `togetherSeconds` avant, `fed.together` est vrai (le rendu fait venir un groupe plus grand; la photo « envol » pourra s'y brancher). Le lien d'un animal nommé monte d'un point par jour, pas par joueur.
- **Gains de rue**: tout ce que la rue paie passe par `streetEarn`; le compteur est un fait du duo daté du jour (`rue.gains`), sauvegardé et transmis avec la progression.

## À brancher ailleurs (hors de ce dossier)

- Rendu: pose d'attente et petit cadran au-dessus de la tête, groupe animé `flock` qui accourt (`fed`), notes au-dessus d'une source écoutée (`listened`).
- Son: l'air joué en entier et la rumeur baissée de 6 dB pendant `listened`.
- Carnet: onglet des envies (faits `envies.*`) et des lectures notées.
