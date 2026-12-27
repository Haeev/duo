# ADR 0029: Budgets de poids par lieu pour les sons et les décors (La Petite Ligne)

| Champ | Valeur |
|---|---|
| Statut | acceptée (décision du client du 2026-12-27: « Budget par lieu ») |
| Date | 2026-12-27 |
| Rédacteur | session « Petites tâches » |
| Jeu | `games/la-petite-ligne-2`; garde-fou `tests/poids-paquet.test.ts` |

## Contexte

Le test de poids avait un seul budget pour les sons et un seul pour les décors, posés pour Aubrune (1,8 Mo et 150 fichiers; 8,5 Mo et 22 fichiers). Avec les sons de rue d'Hautefonte, la famille des sons atteignait 1,99 Mo le 2026-12-27 et le test échouait.

## Options

1. Relever le budget commun: simple, mais un lieu peut alors consommer la marge d'un autre sans que cela se voie.
2. Un budget par lieu, les fichiers reconnus par un début de chemin déclaré dans le test: aucun fichier déplacé, aucune référence à changer.
3. Un budget par lieu, les fichiers rangés dans un dossier par lieu: plus lisible, mais déplace des assets et touche les données, les manifestes et les scripts sources.

## Décision

Option 2 (la première écartée par le client, la troisième plus lourde pour le même résultat).

- Aubrune garde ses limites à l'identique. Tout fichier qu'aucun autre lieu ne réclame compte chez elle.
- Hautefonte: préfixes `son/effets/rue-` et `decors/ville-` (sous `assets/commun/`).

| Famille | Relevé du 2026-12-27 | Budget |
|---|---|---|
| sons hautefonte | 0,20 Mo, 10 fichiers | 0,8 Mo, 40 fichiers |
| décors hautefonte | 0,31 Mo, 1 fichier | 2,5 Mo, 6 fichiers |

Marge: seuls la place de la gare et ses cinq briques de rue sont livrés. Les sons ont droit à quatre fois le relevé, soit trois autres lots de même taille. Les décors ont droit à environ huit fois le relevé (un GLB par famille de mobilier, cinq familles de plus), moins du tiers du budget d'Aubrune. Ces chiffres se revoient, en le disant, quand le contenu d'Hautefonte sera chiffré.

## Conséquences

- Combe-Veilleuse ajoutera son entrée dans `PLACES` avec ses premiers fichiers, budget posé sur son relevé.
- Un fichier propre à un lieu porte son préfixe, ou le préfixe est ajouté à l'entrée du lieu; sinon il compte chez Aubrune.
- Le total du paquet (56 Mo) et les autres familles ne changent pas, et restent communs à tous les lieux.

## À vérifier

- Aubrune n'a plus que 5 Ko de marge sur les sons (1 881 875 octets sur 1 887 436): son prochain effet sonore demandera une décision.
- Les bâtiments d'Hautefonte, quand ils arriveront dans `assets/lieux`, compteront dans la famille commune « bâtiments » (33 fichiers sur 34): hors de cette décision.
