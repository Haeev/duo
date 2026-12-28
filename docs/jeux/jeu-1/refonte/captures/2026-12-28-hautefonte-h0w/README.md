# Brasserie du Terminus et hall du siège: deux intérieurs de métropole (lot H0w)

Vrai rendu du jeu, par l'Atelier. `*-avant-planche` et `*-0-planche`: avant et après; `*-1` à `*-4`: caméra du jeu à midi; `*-5-soir`: 20 h 30. Le « pourquoi » de chaque meuble est dans `plan/interieurs/brasserie.json` et `siege.json`; celui de chaque modèle dans sa fiche.

## Plans et vides mesurés

`plan/`: `zones.json` (intentions, écrites avant la pose), `<pièce>-avant`, `-projet` et `-apres` (SVG et PNG), `mesures.json`. Refaire: `python3 -I plan/plan_interieurs.py`.

| Mesure | Brasserie, avant | après | Siège, avant | après |
| --- | --- | --- | --- | --- |
| Plus grand disque sans rien (m) | 7,0 | 5,0 | 6,0 | 3,5 |
| Plus grand rectangle sans rien (m²) | 60 | 30 | 44 | 30 |
| Choses à voir dans le cadre le moins garni | 5 | 12 | 8 | 14 |
| Choses à faire dans le cadre le moins fourni | 0 | 2 | 4 | 5 |

Vides voulus: le disque de 5 m de la cuisine est le trajet des cuisiniers (passe-plat, plonge, plans, feux); le rectangle de 15 x 2 m de la salle est l'allée des plats. Le service du midi est réglé dessus.

## Revue du directeur artistique (« est-ce une métropole ? »)

Verdict sur la première pose: « presque » pour les deux pièces, le siège plus près du oui. La pose corrigée n'a pas été relue par lui.

- **Traité**: tapis rouges de la salle retirés; lustre du hall remplacé par une horloge sur pied à quatre cadrans et globes; murs sans fissures; sol de la brasserie assombri; colonnes à chapiteau de laiton; lampes du bureau et du guichet de Prudence; buste contre la cloison; journaux dans l'attente; cartons d'archives; table de préparation remontée de 0,5 m (1 m aurait réduit le passage de service sous 1,2 m); rayon des lampes.
- **Écarté**: des cordons serrés aux limites des guichets (essayé: on ne tient plus devant celui de Prudence, `tests/siege-hautefonte.test.ts`); un lampadaire entre les tables 7 et 8 (deux chaises ne s'atteindraient plus); des tabourets à 0,72 m (le contrôle des fiches plafonne l'assise à 0,60 m); un quatrième tabouret (passage de moins de 1,2 m vers la table 6).
- **Plus tard**: un sol propre à la cuisine (un style vaut pour toute la pièce).

Pas de lustre: la caméra ne montre jamais le plafond, un lustre se lit comme un objet qui flotte. Pas d'habitués assis: les clients de décor n'existent que dehors, sur les terrasses.
